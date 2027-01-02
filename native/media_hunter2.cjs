// Copyright 2026 Kubik Rubik. All rights reserved.
// KRbrowser Media Hunter 2.0 — Adaptive Multi-Connection HTTP Engine & Exponential Backoff Recovery.
// Clean-room implementation on top of Chromium's native DownloadFileImpl / ParallelDownloadJob.
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, 'src');

function patch(rel, changes) {
  const file = path.join(root, rel);
  let s = fs.readFileSync(file, 'utf8');
  for (const [from, to] of changes) {
    if (s.includes(to)) continue;
    const count = s.split(from).length - 1;
    if (count !== 1) {
      throw new Error(`media_hunter2.cjs anchor mismatch (${count}) in ${rel}: ${from.slice(0, 80)}`);
    }
    s = s.replace(from, () => to);
  }
  fs.writeFileSync(file, s);
}

// 1. Enable adaptive Parallel Downloading & Backoff on Windows by default
patch('components/download/public/common/download_features.cc', [
  [
    `BASE_FEATURE(kParallelDownloading,
#if BUILDFLAG(IS_ANDROID)
             base::FEATURE_ENABLED_BY_DEFAULT
#else
             base::FEATURE_DISABLED_BY_DEFAULT
#endif
);`,
    `BASE_FEATURE(kParallelDownloading,
#if BUILDFLAG(IS_ANDROID) || BUILDFLAG(IS_WIN)
             base::FEATURE_ENABLED_BY_DEFAULT
#else
             base::FEATURE_DISABLED_BY_DEFAULT
#endif
);`
  ],
  [
    `#if BUILDFLAG(IS_WIN) || BUILDFLAG(IS_MAC)
BASE_FEATURE(kBackoffInDownloading, base::FEATURE_DISABLED_BY_DEFAULT);
#endif`,
    `#if BUILDFLAG(IS_WIN) || BUILDFLAG(IS_MAC)
BASE_FEATURE(kBackoffInDownloading, base::FEATURE_ENABLED_BY_DEFAULT);
#endif`
  ]
]);

// 2. Tune baseline thresholds for adaptive segmentation (1 MB min slice, 150 ms bandwidth probe, 1 s min remaining)
patch('components/download/internal/common/parallel_download_utils.cc', [
  [
    'const int64_t kMinSliceSizeParallelDownload = 1365333;',
    'const int64_t kMinSliceSizeParallelDownload = 1048576;'
  ],
  [
    'const int kParallelRequestCount = 3;',
    'const int kParallelRequestCount = 6;'
  ],
  [
    'const int kDefaultRemainingTimeInSeconds = 2;',
    'const int kDefaultRemainingTimeInSeconds = 1;'
  ],
  [
    `  return base::StringToInt64(finch_value, &time_ms)
             ? base::Milliseconds(time_ms)
             : base::Milliseconds(0);`,
    `  return base::StringToInt64(finch_value, &time_ms)
             ? base::Milliseconds(time_ms)
             : base::Milliseconds(150);`
  ]
]);

// 3. Adaptive per-host + global concurrency governor in ParallelDownloadJob
patch('components/download/internal/common/parallel_download_job.h', [
  [
    '  // If the download progress is canceled.\n  bool is_canceled_;',
    `  // If the download progress is canceled.
  bool is_canceled_;

  // KR Media Hunter 2.0 adaptive concurrency bookkeeping.
  std::string kr_host_;
  int kr_reserved_workers_ = 0;
  int kr_failed_workers_ = 0;
  int ComputeAdaptiveParallelCount(int64_t remaining_bytes,
                                   int64_t current_bps) const;
  void ReleaseAdaptiveBudget();`
  ]
]);

patch('components/download/internal/common/parallel_download_job.cc', [
  [
    '#include <algorithm>\n#include <optional>',
    `#include <algorithm>
#include <optional>
#include <string>
#include <unordered_map>

#include "base/no_destructor.h"
#include "base/strings/string_util.h"
#include "base/synchronization/lock.h"`
  ],
  [
    'namespace {\nconst int kDownloadJobVerboseLevel = 1;\n}  // namespace',
    `namespace {
const int kDownloadJobVerboseLevel = 1;

// Media Hunter 2.0: Adaptive global & per-host concurrency governor.
// Balances speed against server rate limits (429/503/416/no-range) and
// prevents multiple simultaneous downloads from saturating sockets or CPU.
class KrParallelGovernor {
 public:
  static constexpr int kMaxGlobalWorkers = 16;
  static constexpr int kDefaultHostCap = 8;
  static constexpr int kMaxLargeFileHostCap = 10;

  static KrParallelGovernor& Get() {
    static base::NoDestructor<KrParallelGovernor> instance;
    return *instance;
  }

  int GetHostCap(const std::string& host, int64_t total_bytes) {
    base::AutoLock guard(lock_);
    const base::TimeTicks now = base::TimeTicks::Now();
    auto it = host_states_.find(host);
    if (it != host_states_.end()) {
      if (now >= it->second.reset_at) {
        host_states_.erase(it);
      } else {
        return it->second.cap;
      }
    }
    return total_bytes >= (256LL * 1024 * 1024) ? kMaxLargeFileHostCap
                                                : kDefaultHostCap;
  }

  int ReserveWorkers(const std::string& host, int desired_extra_workers) {
    base::AutoLock guard(lock_);
    if (desired_extra_workers <= 0) return 0;
    const int active_jobs = std::max(1, active_jobs_ + 1);
    const int fair_share = std::max(2, kMaxGlobalWorkers / active_jobs);
    const int available = std::max(0, kMaxGlobalWorkers - active_workers_);
    int granted = std::min({desired_extra_workers, fair_share, available});
    if (granted > 0) {
      active_jobs_++;
      active_workers_ += granted;
    }
    return granted;
  }

  void ReleaseWorkers(int count) {
    base::AutoLock guard(lock_);
    if (count <= 0) return;
    active_workers_ = std::max(0, active_workers_ - count);
    active_jobs_ = std::max(0, active_jobs_ - 1);
  }

  void ReportHostFailure(const std::string& host, bool no_range) {
    if (host.empty()) return;
    base::AutoLock guard(lock_);
    const base::TimeTicks now = base::TimeTicks::Now();
    auto& st = host_states_[host];
    if (st.cap <= 0 || now >= st.reset_at) {
      st.cap = kDefaultHostCap;
    }
    if (no_range) {
      st.cap = 1;
      st.reset_at = now + base::Seconds(180);
    } else {
      st.cap = std::max(1, st.cap / 2);
      st.reset_at = now + base::Seconds(120);
    }
    if (host_states_.size() > 256) {
      for (auto it = host_states_.begin(); it != host_states_.end();) {
        if (now >= it->second.reset_at) it = host_states_.erase(it);
        else ++it;
      }
    }
  }

 private:
  struct HostState {
    int cap = kDefaultHostCap;
    base::TimeTicks reset_at;
  };
  base::Lock lock_;
  int active_jobs_ = 0;
  int active_workers_ = 0;
  std::unordered_map<std::string, HostState> host_states_;
};

}  // namespace`
  ],
  [
    'ParallelDownloadJob::~ParallelDownloadJob() = default;',
    `ParallelDownloadJob::~ParallelDownloadJob() {
  ReleaseAdaptiveBudget();
}

void ParallelDownloadJob::ReleaseAdaptiveBudget() {
  if (kr_reserved_workers_ > 0) {
    KrParallelGovernor::Get().ReleaseWorkers(kr_reserved_workers_);
    kr_reserved_workers_ = 0;
  }
}

int ParallelDownloadJob::ComputeAdaptiveParallelCount(
    int64_t remaining_bytes,
    int64_t current_bps) const {
  if (remaining_bytes < 2LL * 1024 * 1024) {
    return 1;
  }
  int target = 1;
  if (remaining_bytes < 8LL * 1024 * 1024) {
    target = std::clamp(static_cast<int>(remaining_bytes / (2LL * 1024 * 1024)), 2, 4);
  } else if (remaining_bytes < 32LL * 1024 * 1024) {
    target = 6;
  } else if (remaining_bytes < 128LL * 1024 * 1024) {
    target = 8;
  } else {
    target = 10;
  }
  // If single stream is already saturating a fast local/gigabit link (>60 MB/s)
  // and remaining time is short, avoid spawning unnecessary sockets.
  if (current_bps > 60LL * 1024 * 1024 && remaining_bytes < 64LL * 1024 * 1024) {
    target = std::min(target, 2);
  }
  const int host_cap =
      KrParallelGovernor::Get().GetHostCap(kr_host_, content_length_);
  return std::clamp(target, 1, host_cap);
}`
  ],
  [
    '  is_canceled_ = true;\n  DownloadJobImpl::Cancel(user_cancel);',
    `  is_canceled_ = true;
  ReleaseAdaptiveBudget();
  DownloadJobImpl::Cancel(user_cancel);`
  ],
  [
    `void ParallelDownloadJob::OnInputStreamReady(
    DownloadWorker* worker,
    std::unique_ptr<InputStream> input_stream,
    std::unique_ptr<DownloadCreateInfo> download_create_info) {
  bool success =
      DownloadJob::AddInputStream(std::move(input_stream), worker->offset());`,
    `void ParallelDownloadJob::OnInputStreamReady(
    DownloadWorker* worker,
    std::unique_ptr<InputStream> input_stream,
    std::unique_ptr<DownloadCreateInfo> download_create_info) {
  if (download_create_info &&
      download_create_info->result != DOWNLOAD_INTERRUPT_REASON_NONE) {
    const bool no_range =
        download_create_info->result == DOWNLOAD_INTERRUPT_REASON_SERVER_NO_RANGE ||
        download_create_info->result == DOWNLOAD_INTERRUPT_REASON_SERVER_CONTENT_LENGTH_MISMATCH;
    KrParallelGovernor::Get().ReportHostFailure(kr_host_, no_range);
    kr_failed_workers_++;
    // Automatically step down remaining sub-workers on server throttling/rejection;
    // preceding streams safely cover the remaining byte range without data loss.
    if (no_range || kr_failed_workers_ >= 2) {
      for (auto& kv : workers_) {
        if (kv.first > worker->offset()) {
          kv.second->Cancel(false);
        }
      }
    }
  }
  bool success =
      DownloadJob::AddInputStream(std::move(input_stream), worker->offset());`
  ],
  [
    `    if (remaining_bytes / current_bytes_per_second >
        GetMinRemainingTimeInSeconds()) {
      // Fork more requests to accelerate, only if one slice is left to download
      // and remaining time seems to be long enough.
      slices_to_download = FindSlicesForRemainingContent(
          first_slice_offset,
          content_length_ - first_slice_offset + initial_request_offset_,
          GetParallelRequestCount(), GetMinSliceSize());
    }`,
    `    kr_host_ = base::ToLowerASCII(download_item_->GetURL().host());
    const int64_t remaining_span =
        content_length_ - first_slice_offset + initial_request_offset_;
    const bool worth_splitting =
        remaining_bytes >= 2LL * 1024 * 1024 &&
        (remaining_bytes / current_bytes_per_second >=
             GetMinRemainingTimeInSeconds() ||
         remaining_bytes >= 8LL * 1024 * 1024);
    if (worth_splitting) {
      const int desired_total =
          ComputeAdaptiveParallelCount(remaining_span, current_bytes_per_second);
      const int granted_extra =
          KrParallelGovernor::Get().ReserveWorkers(kr_host_, desired_total - 1);
      kr_reserved_workers_ = granted_extra;
      const int effective_total = 1 + granted_extra;
      if (effective_total > 1) {
        slices_to_download = FindSlicesForRemainingContent(
            first_slice_offset, remaining_span, effective_total,
            GetMinSliceSize());
      }
    }`
  ]
]);

// 4. Allow parallelization for direct media/file GETs with explicit Accept-Ranges: bytes
//    while preserving strict ETag/Last-Modified validation on any resumption (received_bytes > 0).
patch('components/download/internal/common/download_job_factory.cc', [
  [
    `  if (create_info.fetch_request_mode !=
          network::mojom::RequestMode::kNavigate ||
      create_info.credentials_mode !=
          network::mojom::CredentialsMode::kInclude) {
    return false;
  }`,
    `  if ((create_info.fetch_request_mode !=
           network::mojom::RequestMode::kNavigate &&
       create_info.fetch_request_mode !=
           network::mojom::RequestMode::kNoCors &&
       create_info.fetch_request_mode !=
           network::mojom::RequestMode::kCors) ||
      create_info.credentials_mode !=
          network::mojom::CredentialsMode::kInclude) {
    return false;
  }`
  ],
  [
    `  bool is_parallelizable = has_strong_validator && range_support_allowed &&
                           has_content_length && satisfy_min_file_size &&
                           satisfy_connection_type && http_get_method &&
                           can_support_parallel_requests;`,
    `  // Fresh downloads with explicit Accept-Ranges: bytes and Content-Length >= 2 MB
  // can safely run multi-connection even if CDN omits ETag; resumptions still require
  // strong ETag/Last-Modified validators so different file versions are never merged.
  const bool fresh_explicit_range =
      download_item->GetReceivedBytes() <= 0 &&
      create_info.accept_range == RangeRequestSupportType::kSupport &&
      create_info.total_bytes >= 2LL * 1024 * 1024;
  bool is_parallelizable = (has_strong_validator || fresh_explicit_range) &&
                           range_support_allowed && has_content_length &&
                           satisfy_min_file_size && satisfy_connection_type &&
                           http_get_method && can_support_parallel_requests;`
  ]
]);

// 5. Exponential backoff auto-resume on transient network errors / disconnects / timeouts
patch('components/download/internal/common/download_item_impl.cc', [
  [
    '#include <memory>',
    '#include <array>\n#include <memory>'
  ],
  [
    'const int DownloadItemImpl::kMaxAutoResumeAttempts = 5;',
    'const int DownloadItemImpl::kMaxAutoResumeAttempts = 6;'
  ],
  [
    `  auto_resume_count_++;

  ResumeInterruptedDownload(ResumptionRequestSource::AUTOMATIC);`,
    `  auto_resume_count_++;

  // Media Hunter 2.0: exponential backoff recovery so transient network drops
  // or VPN reconnects do not exhaust all retry attempts immediately.
  static constexpr std::array<int, 6> kKrBackoffMs = {
      350, 1000, 2200, 4500, 8000, 12000};
  const size_t backoff_idx = static_cast<size_t>(std::clamp(
      auto_resume_count_ - 1, 0,
      static_cast<int>(kKrBackoffMs.size()) - 1));
  base::SequencedTaskRunner::GetCurrentDefault()->PostDelayedTask(
      FROM_HERE,
      base::BindOnce(&DownloadItemImpl::ResumeInterruptedDownload,
                     weak_ptr_factory_.GetWeakPtr(),
                     ResumptionRequestSource::AUTOMATIC),
      base::Milliseconds(kKrBackoffMs[backoff_idx]));`
  ]
]);

console.log('media_hunter2.cjs applied cleanly.');
