// Copyright 2026 Kubik Rubik. All rights reserved.
#include "chrome/browser/ui/tabs/kr_media.h"

#include "base/functional/bind.h"
#include "base/json/json_writer.h"
#include "base/strings/string_number_conversions.h"
#include "base/strings/string_util.h"
#include "base/strings/utf_string_conversions.h"
#include "base/task/single_thread_task_runner.h"
#include "base/time/time.h"
#include "base/uuid.h"
#include "chrome/common/chrome_isolated_world_ids.h"
#include "content/public/browser/page.h"
#include "content/public/common/referrer.h"
#include "third_party/blink/public/mojom/loader/resource_load_info.mojom.h"

KrMedia::KrMedia(content::WebContents* tab)
    : content::WebContentsObserver(tab),
      content::WebContentsUserData<KrMedia>(*tab) {}

KrMedia::~KrMedia() = default;

void KrMedia::PrimaryPageChanged(content::Page&) {
  CancelStream();
  items_.clear();
  changed_.Notify();
}
void KrMedia::RenderFrameDeleted(content::RenderFrameHost* deleted) {
  if (current_ && (!current_->source.AsRenderFrameHostIfValid() ||
                   current_->source.AsRenderFrameHostIfValid() == deleted)) {
    ++request_;
    current_.reset();
    state_.clear();
    variants_.clear();
  }
  if (std::erase_if(items_, [deleted](const Item& item) {
        auto* origin = item.source.AsRenderFrameHostIfValid();
        return !origin || origin == deleted;
      })) {
    changed_.Notify();
  }
}

void KrMedia::ResourceLoadComplete(content::RenderFrameHost* frame,
                          const content::GlobalRequestID&,
                          const GURL&,
                          const blink::mojom::ResourceLoadInfo& info) {
  const auto& url = info.final_url;
  const auto mime = base::ToLowerASCII(info.mime_type);
  const auto suffix = base::ToLowerASCII(url.path());
  std::string stream;
  if (mime == "application/vnd.apple.mpegurl" ||
      mime == "application/x-mpegurl" || mime == "audio/mpegurl" ||
      mime == "audio/x-mpegurl" || suffix.ends_with(".m3u8")) {
    stream = "HLS";
  } else if (mime == "application/dash+xml" || suffix.ends_with(".mpd")) {
    stream = "DASH";
  }
  std::string resolved_mime = mime;
  bool is_video = (mime == "video/mp4" || mime == "video/webm" ||
                   mime == "video/ogg" || mime == "video/quicktime");
  bool is_audio = (mime == "audio/mpeg" || mime == "audio/mp3" ||
                   mime == "audio/mp4" || mime == "audio/x-m4a" ||
                   mime == "audio/m4a" || mime == "audio/ogg" ||
                   mime == "audio/opus" || mime == "audio/wav" ||
                   mime == "audio/x-wav" || mime == "audio/wave" ||
                   mime == "audio/flac" || mime == "audio/x-flac" ||
                   mime == "audio/aac" || mime == "audio/x-aac" ||
                   mime == "audio/webm");
  if (stream.empty() && !is_video && !is_audio &&
      (mime.empty() || mime == "application/octet-stream" ||
       mime == "binary/octet-stream")) {
    if (suffix.ends_with(".mp3")) {
      resolved_mime = "audio/mpeg";
      is_audio = true;
    } else if (suffix.ends_with(".m4a")) {
      resolved_mime = "audio/x-m4a";
      is_audio = true;
    } else if (suffix.ends_with(".ogg") || suffix.ends_with(".opus")) {
      resolved_mime = "audio/ogg";
      is_audio = true;
    } else if (suffix.ends_with(".wav")) {
      resolved_mime = "audio/wav";
      is_audio = true;
    } else if (suffix.ends_with(".flac")) {
      resolved_mime = "audio/flac";
      is_audio = true;
    } else if (suffix.ends_with(".aac")) {
      resolved_mime = "audio/aac";
      is_audio = true;
    }
  }
  const uint64_t raw_bytes = info.raw_body_bytes.InBytes();
  const std::string fname_lower = base::ToLowerASCII(url.ExtractFileName());
  const std::string host_lower = base::ToLowerASCII(url.host());
  const std::string spec_lower = base::ToLowerASCII(url.spec());
  const bool is_audio_stream =
      !stream.empty() &&
      (mime.starts_with("audio/") ||
       host_lower.find("audio") != std::string::npos ||
       host_lower.find("music") != std::string::npos ||
       host_lower.find("sound") != std::string::npos ||
       suffix.find("/audio") != std::string::npos ||
       suffix.find("/music") != std::string::npos ||
       suffix.find("/track") != std::string::npos ||
       suffix.find("/song") != std::string::npos ||
       suffix.find("/ac/") != std::string::npos);
  const bool item_is_audio = is_audio || is_audio_stream;
  const bool is_noise_stub =
      (fname_lower.starts_with("sil-") || fname_lower.starts_with("silence") ||
       fname_lower == "blank.mp3" || fname_lower == "empty.mp3" ||
       fname_lower.starts_with("beep") || fname_lower.starts_with("click") ||
       fname_lower.starts_with("ding") || fname_lower.starts_with("notify") ||
       fname_lower.starts_with("notification") || fname_lower.starts_with("ringtone") ||
       fname_lower.starts_with("alert") || fname_lower.starts_with("sfx") ||
       suffix.find("/ads/") != std::string::npos ||
       suffix.find("/ad/") != std::string::npos ||
       host_lower.find("doubleclick") != std::string::npos ||
       host_lower.find("googlesyndication") != std::string::npos ||
       host_lower.find("adservice") != std::string::npos) &&
      (raw_bytes == 0 || raw_bytes < 131072);
  const bool is_fragment_path =
      stream.empty() &&
      (fname_lower.starts_with("init.") || fname_lower.starts_with("seg-") ||
       fname_lower.starts_with("seg_") || fname_lower.starts_with("chunk-") ||
       fname_lower.starts_with("chunk_") || fname_lower.starts_with("frag-") ||
       fname_lower.starts_with("part-") || fname_lower.starts_with("part_") ||
       suffix.find("/seg-") != std::string::npos ||
       suffix.find("/chunk-") != std::string::npos ||
       suffix.find("/frag-") != std::string::npos ||
       spec_lower.find("seg=") != std::string::npos ||
       spec_lower.find("chunk=") != std::string::npos ||
       spec_lower.find("frag=") != std::string::npos);
  if (!frame || !frame->IsActive() || !frame->GetPage().IsPrimary() ||
      !url.is_valid() || !url.SchemeIsHTTPOrHTTPS() || url.has_username() ||
      url.has_password() || url.spec().size() > 16384 ||
      info.method != "GET" || info.net_error != 0 ||
      (info.http_status_code != 200 && info.http_status_code != 206) ||
      suffix.ends_with(".m4s") || is_noise_stub || is_fragment_path ||
      (stream.empty() && !is_video && !is_audio) ||
      (stream.empty() && is_audio && info.http_status_code == 200 &&
       raw_bytes > 0 && raw_bytes < 32768)) {
    return;
  }
  const bool is_partial = (info.http_status_code == 206);
  const uint64_t bytes = stream.empty() && info.http_status_code == 200
                             ? raw_bytes
                             : 0;
  const int64_t now_ms =
      base::Time::Now().InMillisecondsSinceUnixEpoch();
  std::erase_if(items_, [](const Item& item) {
    return !item.source.AsRenderFrameHostIfValid();
  });
  for (auto it = items_.begin(); it != items_.end(); ++it) {
    if (it->url == url) {
      Item updated = std::move(*it);
      items_.erase(it);
      updated.source = frame->GetWeakDocumentPtr();
      updated.seen_ms = now_ms;
      if (bytes) {
        updated.body_bytes = bytes;
        updated.is_partial = false;
      }
      if (item_is_audio) updated.is_audio = true;
      // Move most recently played/loaded media to the very top of the list
      items_.insert(items_.begin(), std::move(updated));
      changed_.Notify();
      return;
    }
  }
  if (items_.size() >= 64) {
    items_.pop_back();
  }
  items_.insert(items_.begin(),
                {url, resolved_mime, frame->GetWeakDocumentPtr(), bytes, stream,
                 item_is_audio, is_partial, now_ms});
  changed_.Notify();
}

void KrMedia::Save(content::WebContents* tab, const Item& item) {
  auto* frame = item.source.AsRenderFrameHostIfValid();
  if (!frame || !frame->IsActive() || !frame->GetPage().IsPrimary() ||
      content::WebContents::FromRenderFrameHost(frame) != tab) {
    return;
  }
  // A media GET must never inherit the page's POST body.
  tab->SaveFrameWithHeaders(item.url, content::Referrer(), std::string(),
                            std::u16string(), frame, true);
}

namespace {
constexpr char kKrStreams[] = R"krjs(
// KR_STREAM_SOURCE
)krjs";
}  // namespace

void KrMedia::OpenStream(const Item& item) {
  auto* frame = item.source.AsRenderFrameHostIfValid();
  if (item.stream.empty() || !frame || !frame->IsActive() ||
      !frame->GetPage().IsPrimary() ||
      content::WebContents::FromRenderFrameHost(frame) != web_contents()) {
    return;
  }
  CancelStream();
  current_ = item;
  token_ = base::Uuid::GenerateRandomV4().AsLowercaseString();
  state_ = "loading";
  SendStreamCommand("open", 0);
  changed_.Notify();
}

void KrMedia::SelectStream(int index) {
  if (state_ != "ready" || index < 0 ||
      static_cast<size_t>(index) >= variants_.size()) {
    return;
  }
  state_ = "saving";
  variants_.clear();
  SendStreamCommand("save", index);
  changed_.Notify();
}

void KrMedia::CancelStream() {
  if (!current_) {
    return;
  }
  SendStreamCommand("cancel", 0);
  ++request_;
  current_.reset();
  token_.clear();
  variants_.clear();
  state_.clear();
  completed_ = total_ = 0;
  changed_.Notify();
}

void KrMedia::SendStreamCommand(std::string command, int index) {
  if (!current_) {
    return;
  }
  const uint64_t request = ++request_;
  auto* frame = current_->source.AsRenderFrameHostIfValid();
  if (!frame || !frame->IsActive() || !frame->GetPage().IsPrimary() ||
      content::WebContents::FromRenderFrameHost(frame) != web_contents()) {
    state_ = "expired";
    return;
  }
  base::ListValue args;
  args.Append(command);
  args.Append(token_);
  args.Append(command == "open" ? current_->url.spec() : std::string());
  args.Append(current_->stream);
  args.Append(index);
  const auto payload = base::WriteJson(args);
  if (!payload) {
    state_ = "format";
    return;
  }
  std::string script = command == "open" ? kKrStreams : "";
  script += "\n;globalThis.__krStreams(..." + *payload + ")";
  frame->ExecuteJavaScriptInIsolatedWorld(
      base::UTF8ToUTF16(script),
      base::BindOnce(&KrMedia::StreamReply, weak_.GetWeakPtr(), request),
      ISOLATED_WORLD_ID_CHROME_INTERNAL);
}

void KrMedia::Poll(uint64_t request) {
  if (request == request_ && current_) {
    SendStreamCommand("status", 0);
    if (state_ == "expired") {
      changed_.Notify();
    }
  }
}

void KrMedia::StreamReply(uint64_t request, base::Value result) {
  if (!current_ || request != request_) {
    return;
  }
  const auto* data = result.GetIfDict();
  const auto* status = data ? data->FindString("state") : nullptr;
  const auto old = state_;
  const int previous = completed_;
  state_ = status ? *status : "expired";
  if (data) {
    completed_ = data->FindInt("done").value_or(0);
    total_ = data->FindInt("total").value_or(0);
    if (state_ == "ready") {
      variants_.clear();
      if (const auto* labels = data->FindList("labels")) {
        for (const auto& raw : *labels) {
          if (raw.is_string() && raw.GetString().size() <= 120) {
            variants_.push_back(base::UTF8ToUTF16(raw.GetString()));
          } else {
            variants_.clear();
            break;
          }
        }
      }
      if (variants_.empty()) {
        state_ = "format";
      }
    }
  }
  if (state_ == "loading" || state_ == "saving") {
    base::SingleThreadTaskRunner::GetCurrentDefault()->PostDelayedTask(
        FROM_HERE, base::BindOnce(&KrMedia::Poll, weak_.GetWeakPtr(), request),
        base::Milliseconds(350));
  }
  if (previous != completed_ || old != state_) {
    changed_.Notify();
  }
}

std::u16string KrMedia::Status(bool ru) const {
  if (state_ == "loading") {
    return ru ? u"Чтение списка потоков…" : u"Reading streams…";
  }
  if (state_ == "saving") {
    return (ru ? u"Фрагменты  " : u"Segments  ") +
           base::NumberToString16(completed_) + u" / " +
           base::NumberToString16(total_);
  }
  if (state_ == "ready") {
    return ru ? u"Выбери качество или дорожку" : u"Choose quality or track";
  }
  if (state_ == "protected") {
    return ru ? u"Защищённый поток" : u"Protected stream";
  }
  if (state_ == "live") {
    return ru ? u"Эфир ещё не завершён" : u"Live stream still in progress";
  }
  if (state_ == "origin") {
    return ru ? u"Другой источник фрагментов" : u"Cross-origin segments";
  }
  if (state_ == "sent") {
    return ru ? u"Передано в загрузки" : u"Sent to downloads";
  }
  if (state_ == "network") {
    return ru ? u"Ошибка доступа к потоку" : u"Stream request failed";
  }
  return ru ? u"Поток недоступен" : u"Stream unavailable";
}
