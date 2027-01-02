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
  // Fast zero-allocation reject for ~99.5% of subresources (HTML, CSS, JS, images, fonts, XHR)
  // before allocating any lowercase strings or inspecting query parameters.
  if (!frame || info.net_error != 0 ||
      (info.http_status_code != 200 && info.http_status_code != 206) ||
      info.method != "GET") {
    return;
  }
  const auto& url = info.final_url;
  if (!url.is_valid() || !url.SchemeIsHTTPOrHTTPS() || url.has_username() ||
      url.has_password() || url.spec().size() > 16384 ||
      !frame->IsActive() || !frame->GetPage().IsPrimary()) {
    return;
  }
  const std::string_view raw_mime = info.mime_type;
  const bool maybe_media_mime =
      base::StartsWith(raw_mime, "video/", base::CompareCase::INSENSITIVE_ASCII) ||
      base::StartsWith(raw_mime, "audio/", base::CompareCase::INSENSITIVE_ASCII) ||
      base::EqualsCaseInsensitiveASCII(raw_mime, "application/vnd.apple.mpegurl") ||
      base::EqualsCaseInsensitiveASCII(raw_mime, "application/x-mpegurl") ||
      base::EqualsCaseInsensitiveASCII(raw_mime, "application/dash+xml");
  const bool maybe_octet =
      raw_mime.empty() ||
      base::EqualsCaseInsensitiveASCII(raw_mime, "application/octet-stream") ||
      base::EqualsCaseInsensitiveASCII(raw_mime, "binary/octet-stream");
  if (!maybe_media_mime && !maybe_octet) {
    const std::string_view raw_path = url.path();
    if (!base::EndsWith(raw_path, ".m3u8", base::CompareCase::INSENSITIVE_ASCII) &&
        !base::EndsWith(raw_path, ".mpd", base::CompareCase::INSENSITIVE_ASCII)) {
      return;
    }
  }
  const auto mime = base::ToLowerASCII(raw_mime);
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
  if (stream.empty() && !is_video && !is_audio && maybe_octet) {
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
  if (stream.empty() && !is_video && !is_audio) {
    return;
  }
  const uint64_t raw_bytes = info.raw_body_bytes.InBytes();
  const std::string fname_lower = base::ToLowerASCII(url.ExtractFileName());
  const std::string host_lower = base::ToLowerASCII(url.host());
  const std::string query_lower = base::ToLowerASCII(url.query());
  auto extract_query_val = [](const std::string& q, const char* key) -> std::string {
    const std::string needle = std::string(key) + "=";
    size_t pos = 0;
    while ((pos = q.find(needle, pos)) != std::string::npos) {
      if (pos == 0 || q[pos - 1] == '&') {
        size_t vs = pos + needle.size();
        size_t ve = q.find('&', vs);
        return q.substr(vs, ve == std::string::npos ? std::string::npos : ve - vs);
      }
      pos += needle.size();
    }
    return std::string();
  };
  auto extract_media_key = [&](const GURL& u) -> std::string {
    const std::string ql = base::ToLowerASCII(u.query());
    for (const char* k : {"mid", "id", "subid", "track", "audio_id", "video_id"}) {
      std::string v = extract_query_val(ql, k);
      if (v.size() >= 4) return std::string(k) + "=" + v;
    }
    return std::string();
  };
  const std::string media_key = extract_media_key(url);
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
  const bool has_fragment_query =
      stream.empty() &&
      (query_lower.find("bytes=") != std::string::npos ||
       query_lower.find("range=") != std::string::npos ||
       query_lower.find("bytestart=") != std::string::npos ||
       query_lower.find("byteend=") != std::string::npos ||
       query_lower.find("sq=") != std::string::npos ||
       query_lower.find("seg=") != std::string::npos ||
       query_lower.find("segment=") != std::string::npos ||
       query_lower.find("chunk=") != std::string::npos ||
       query_lower.find("frag=") != std::string::npos ||
       query_lower.find("part=") != std::string::npos);
  const bool is_fragment_path =
      stream.empty() &&
      (suffix.ends_with(".m4s") || suffix.ends_with(".ts") ||
       suffix.ends_with(".cmfv") || suffix.ends_with(".cmfa") ||
       suffix.ends_with(".fmp4") || suffix.ends_with(".m4v") ||
       (url.DomainIs("googlevideo.com") && suffix.find("/videoplayback") != std::string::npos) ||
       fname_lower.starts_with("init.") || fname_lower.starts_with("seg-") ||
       fname_lower.starts_with("seg_") || fname_lower.starts_with("chunk-") ||
       fname_lower.starts_with("chunk_") || fname_lower.starts_with("frag-") ||
       fname_lower.starts_with("part-") || fname_lower.starts_with("part_") ||
       suffix.find("/seg-") != std::string::npos ||
       suffix.find("/chunk-") != std::string::npos ||
       suffix.find("/frag-") != std::string::npos);
  if (!frame || !frame->IsActive() || !frame->GetPage().IsPrimary() ||
      !url.is_valid() || !url.SchemeIsHTTPOrHTTPS() || url.has_username() ||
      url.has_password() || url.spec().size() > 16384 ||
      info.method != "GET" || info.net_error != 0 ||
      (info.http_status_code != 200 && info.http_status_code != 206) ||
      is_noise_stub ||
      (stream.empty() && !is_video && !is_audio)) {
    return;
  }
  const int64_t now_ms =
      base::Time::Now().InMillisecondsSinceUnixEpoch();
  std::erase_if(items_, [](const Item& item) {
    return !item.source.AsRenderFrameHostIfValid();
  });

  // Correlate fMP4/WebM/range audio/video chunks (including HTTP 200 okcdn.ru audio/mp4
  // segments!) with their parent HLS/DASH manifest BEFORE dropping fragments. Never swallow
  // standalone complete MP3/FLAC/WAV/OGG files on the same host.
  const bool is_chunkable_container =
      (resolved_mime == "audio/mp4" || resolved_mime == "audio/x-m4a" ||
       resolved_mime == "audio/m4a" || resolved_mime == "audio/webm" ||
       resolved_mime == "audio/aac" || resolved_mime == "video/mp4" ||
       resolved_mime == "video/webm");
  const bool can_correlate_as_segment =
      stream.empty() && (is_audio || is_video) &&
      (is_chunkable_container || info.http_status_code == 206 ||
       has_fragment_query || is_fragment_path);
  if (can_correlate_as_segment) {
    auto matched = items_.end();
    for (auto it = items_.begin(); it != items_.end(); ++it) {
      if (it->stream.empty()) continue;
      if (base::ToLowerASCII(it->url.host()) != host_lower) continue;
      if (!media_key.empty()) {
        std::string item_key = extract_media_key(it->url);
        if (!item_key.empty() && item_key == media_key) {
          matched = it;
          break;
        }
      }
      if (matched == items_.end() && (now_ms - it->seen_ms) <= 30000) {
        matched = it;
      }
    }
    if (matched != items_.end()) {
      bool changed = false;
      if (is_video && !matched->has_video) {
        matched->has_video = true;
        changed = true;
      }
      if (is_audio) {
        matched->is_audio = true;
        matched->seen_ms = now_ms;
        // Bump audio-only stream to top when its segments actively play (even if MPD was cached!)
        if (!matched->has_video && matched != items_.begin()) {
          Item active = std::move(*matched);
          items_.erase(matched);
          items_.insert(items_.begin(), std::move(active));
        }
        changed = true;
      }
      const bool looks_like_segment =
          info.http_status_code == 206 || is_fragment_path || has_fragment_query ||
          (is_chunkable_container && raw_bytes > 0 && raw_bytes < 1048576);
      if (looks_like_segment) {
        if (changed) changed_.Notify();
        return;
      }
    }
  }

  if (is_fragment_path ||
      (stream.empty() && is_audio && info.http_status_code == 200 &&
       raw_bytes > 0 && raw_bytes < 32768)) {
    return;
  }

  // HTTP 200 segments (e.g. okcdn.ru audio/mp4 with &bytes= or range query) are partial too.
  const bool is_partial =
      (info.http_status_code == 206) || has_fragment_query;
  const uint64_t bytes = (stream.empty() && info.http_status_code == 200 && !is_partial)
                             ? raw_bytes
                             : (stream.empty() && raw_bytes > 0 ? raw_bytes : 0);
  bool stream_is_audio = item_is_audio;
  bool stream_has_video = is_video;

  // Reverse correlation: if an HLS/DASH manifest arrives AFTER small audio/video
  // segments from the same host, mark those segments partial and inherit audio/video tags.
  if (!stream.empty()) {
    for (auto& existing : items_) {
      if (!existing.stream.empty()) continue;
      if (base::ToLowerASCII(existing.url.host()) != host_lower) continue;
      if ((now_ms - existing.seen_ms) > 30000) continue;
      if (!media_key.empty()) {
        std::string ek = extract_media_key(existing.url);
        if (!ek.empty() && ek != media_key) continue;
      }
      if (existing.is_audio && existing.body_bytes > 0 && existing.body_bytes < 1048576) {
        existing.is_partial = true;
        stream_is_audio = true;
      } else if (existing.has_video && existing.body_bytes > 0 && existing.body_bytes < 2097152) {
        existing.is_partial = true;
        stream_has_video = true;
      }
    }
  }

  for (auto it = items_.begin(); it != items_.end(); ++it) {
    if (it->url == url) {
      Item updated = std::move(*it);
      items_.erase(it);
      updated.source = frame->GetWeakDocumentPtr();
      updated.seen_ms = now_ms;
      if (bytes && !is_partial) {
        updated.body_bytes = bytes;
        updated.is_partial = false;
      }
      if (stream_is_audio) updated.is_audio = true;
      if (stream_has_video) updated.has_video = true;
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
                 stream_is_audio, stream_has_video, is_partial, now_ms});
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
  speed_bps_ = 0;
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
    speed_bps_ = static_cast<int64_t>(data->FindDouble("bps").value_or(0.0));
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
    std::u16string s = (ru ? u"Фрагменты  " : u"Segments  ") +
                       base::NumberToString16(completed_) + u" / " +
                       base::NumberToString16(total_);
    if (speed_bps_ >= 1024 * 1024) {
      const int64_t tenths = (speed_bps_ * 10) / (1024 * 1024);
      s += u" · " + base::NumberToString16(tenths / 10) + u"." +
           base::NumberToString16(tenths % 10) + (ru ? u" МБ/с" : u" MB/s");
    } else if (speed_bps_ >= 1024) {
      s += u" · " + base::NumberToString16(speed_bps_ / 1024) +
           (ru ? u" КБ/с" : u" KB/s");
    }
    return s;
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
