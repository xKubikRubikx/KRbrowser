#include <windows.h>

#include <algorithm>
#include <cctype>
#include <cstdint>
#include <cstring>
#include <memory>
#include <optional>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

#include "base/base_paths.h"
#include "base/command_line.h"
#include "base/files/file.h"
#include "base/files/file_path.h"
#include "base/files/file_util.h"
#include "base/memory/ref_counted.h"
#include "base/path_service.h"
#include "base/process/launch.h"
#include "base/process/process.h"
#include "base/strings/escape.h"
#include "base/strings/string_number_conversions.h"
#include "base/strings/string_util.h"
#include "base/strings/utf_string_conversions.h"
#include "base/synchronization/lock.h"
#include "base/task/thread_pool.h"
#include "base/uuid.h"
#include "base/win/scoped_handle.h"
#include "chrome/browser/download/download_prefs.h"
#include "chrome/browser/platform_util.h"
#include "chrome/common/chrome_isolated_world_ids.h"
#include "content/public/common/referrer.h"
#include "net/cookies/site_for_cookies.h"
// KR_DLP_CLASS
class KrDlp final : public content::WebContentsObserver,
                    public content::WebContentsUserData<KrDlp> {
  struct SharedState;
  struct StreamSegment {
    GURL url;
    int64_t range_from = -1;
    int64_t range_to = -1;
  };
  struct StreamJob {
    uint64_t id = 0;
    GURL manifest_url;
    GURL page_url;
    base::FilePath out_dir;
    base::FilePath temp_dir;
    std::u16string safe_name;
    std::vector<StreamSegment> segments;
    size_t index = 0;
    uint64_t total_bytes = 0;
    int depth = 0;
    bool is_fmp4 = false;
    bool is_mp3 = false;
  };
  enum class SniffKind {
    kEmpty,
    kHls,
    kDash,
    kHtmlOrJson,
    kEncrypted,
    kFragment,
    kMp3,
    kM4a,
    kFlac,
    kOgg,
    kWav,
    kWebm,
    kAac,
    kTs,
    kUnknown
  };

 public:
  inline static constexpr int kUserDataKey = 0;
  explicit KrDlp(content::WebContents* tab)
      : content::WebContentsObserver(tab), content::WebContentsUserData<KrDlp>(*tab) {
    if (auto* media = KrMedia::GetOrCreateForWebContents(tab)) {
      media_sub_ = media->Subscribe(
          base::BindRepeating(&KrDlp::OnKrMediaChanged, weak_.GetWeakPtr()));
    }
  }
  ~KrDlp() override { Cancel(); }

  base::CallbackListSubscription Subscribe(base::RepeatingClosure cb) {
    return callbacks_.Add(std::move(cb));
  }
  bool busy() const { return state_ == "downloading"; }
  const std::string& state() const { return state_; }
  const std::u16string& message() const { return message_; }
  const base::FilePath& last_dir() const { return last_dir_; }

  static bool IsSupportedHost(const GURL& url) {
    if (!url.is_valid() || !url.SchemeIsHTTPOrHTTPS()) return false;
    static constexpr const char* kHosts[] = {
        "youtube.com", "youtu.be", "music.youtube.com", "rutube.ru", "vk.com",
        "vk.ru", "vkvideo.ru", "twitch.tv", "dzen.ru", "ok.ru", "vimeo.com",
        "dailymotion.com", "tiktok.com", "coub.com", "bilibili.com", "kick.com",
        "soundcloud.com", "bandcamp.com", "mixcloud.com", "suno.com",
        "udio.com", "promodj.com", "audiomack.com", "hearthis.at",
        "jamendo.com", "freesound.org"
    };
    for (const char* host : kHosts) {
      if (url.DomainIs(host)) return true;
    }
    return false;
  }

  bool SupportsPage() const {
    if (!web_contents()) return false;
    const GURL& url = web_contents()->GetLastCommittedURL();
    if (!url.is_valid() || !url.SchemeIsHTTPOrHTTPS()) return false;
    if (IsSupportedHost(url)) return true;
    if (auto* m = KrMedia::FromWebContents(web_contents())) {
      for (const auto& item : m->items()) {
        if (!item.stream.empty() || item.is_audio) return true;
      }
    }
    return false;
  }

  void PrimaryPageChanged(content::Page&) override {
    overlay_nonce_.clear();
    if (!busy()) {
      state_.clear();
      message_.clear();
    }
    callbacks_.Notify();
  }

  void DidFinishLoad(content::RenderFrameHost* frame, const GURL& url) override {
    if (web_contents() && frame == web_contents()->GetPrimaryMainFrame() &&
        url.SchemeIsHTTPOrHTTPS()) {
      if (IsSupportedHost(url)) {
        InjectOverlay(frame);
      }
      InjectSmartLayout(frame);
    }
  }

  void MediaStartedPlaying(const MediaPlayerInfo& info, const content::MediaPlayerId&) override {
    if ((info.has_video || info.has_audio) && web_contents()) {
      auto* frame = web_contents()->GetPrimaryMainFrame();
      if (frame && frame->GetLastCommittedURL().SchemeIsHTTPOrHTTPS()) {
        InjectOverlay(frame);
      }
    }
  }

  void OnDidAddMessageToConsole(
      content::RenderFrameHost* source_frame,
      blink::mojom::ConsoleMessageLevel,
      const std::u16string& message,
      int32_t,
      const std::u16string&,
      const std::optional<std::u16string>&) override {
    if (overlay_nonce_.empty() || !web_contents() ||
        source_frame != web_contents()->GetPrimaryMainFrame()) {
      return;
    }
    const std::string utf8 = base::UTF16ToUTF8(message);
    const std::string prefix = "__KR_DLP__:" + overlay_nonce_ + ":";
    if (!utf8.starts_with(prefix)) return;
    const std::string rest = utf8.substr(prefix.size());
    const size_t c1 = rest.find(':');
    if (c1 == std::string::npos) return;
    const size_t c2 = rest.find(':', c1 + 1);
    if (c2 == std::string::npos) return;
    int mode = 0;
    if (!base::StringToInt(rest.substr(0, c1), &mode)) return;
    if (mode == -1) {
      Cancel();
      return;
    }
    const bool direct = rest.substr(c1 + 1, c2 - c1 - 1) == "1";
    const size_t c3 = rest.find(':', c2 + 1);
    const std::string raw_url = c3 == std::string::npos
                                    ? rest.substr(c2 + 1)
                                    : rest.substr(c2 + 1, c3 - c2 - 1);
    const std::string raw_title =
        c3 == std::string::npos ? std::string() : rest.substr(c3 + 1);
    const auto unesc = [](const std::string& s) {
      return base::UnescapeURLComponent(
          s, base::UnescapeRule::SPACES | base::UnescapeRule::PATH_SEPARATORS |
                 base::UnescapeRule::URL_SPECIAL_CHARS_EXCEPT_PATH_SEPARATORS |
                 base::UnescapeRule::NORMAL);
    };
    const GURL target(unesc(raw_url));
    const std::string title = unesc(raw_title);
    if (!target.is_valid() || !target.SchemeIsHTTPOrHTTPS() ||
        target.has_username() || target.has_password() || target.spec().size() > 4096) {
      return;
    }
    if (mode == 6 && IsSuno() && source_frame->HasTransientUserActivation()) {
      StartSuno(target);
      return;
    }
    if (mode == 6) return;
    if (mode == 7) {
      StartStreamMp3(target, title);
      return;
    }
    if (mode == 8 && direct) {
      StartDirectAudio(target, title, /*keep_original=*/true);
      return;
    }
    if (direct && mode == 3) {
      web_contents()->SaveFrameWithHeaders(target, content::Referrer(),
                                           std::string(), std::u16string(),
                                           source_frame, true);
      const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
      NotifyOverlay("done", ru ? "Сохраняется в Загрузки" : "Saving to Downloads");
      return;
    }
    if (direct && mode == 5) {
      StartDirectAudio(target, title, /*keep_original=*/false);
      return;
    }
    StartUrl(target, mode);
  }

  void WebContentsDestroyed() override { Cancel(); }

  void Cancel() {
    ++stream_seq_;
    direct_loader_.reset();
    if (stream_job_) {
      base::FilePath to_clean = stream_job_->temp_dir;
      stream_job_.reset();
      if (!to_clean.empty()) {
        base::ThreadPool::PostTask(
            FROM_HERE, {base::MayBlock(), base::TaskPriority::BEST_EFFORT},
            base::BindOnce(base::IgnoreResult(&base::DeletePathRecursively), to_clean));
      }
    }
    if (active_state_) {
      active_state_->KillAll();
      active_state_.reset();
    }
    if (state_ == "downloading") {
      state_.clear();
      message_.clear();
      NotifyOverlay("idle", "");
      callbacks_.Notify();
    }
  }

  void OpenDownloadFolder() {
    if (!web_contents()) return;
    auto* profile = Profile::FromBrowserContext(web_contents()->GetBrowserContext());
    if (!profile) return;
    base::FilePath dir = last_dir_.empty()
        ? DownloadPrefs::FromBrowserContext(profile)->DownloadPath()
        : last_dir_;
    platform_util::OpenItem(profile, dir, platform_util::OPEN_FOLDER,
                            platform_util::OpenOperationCallback());
  }

  static std::u16string SanitizeTrackFilename(const std::string& utf8,
                                              const GURL& fallback_url) {
    std::u16string s = base::UTF8ToUTF16(utf8);
    std::u16string out;
    out.reserve(s.size());
    for (char16_t c : s) {
      if (c < 32 || c == u'\\' || c == u'/' || c == u':' || c == u'*' ||
          c == u'?' || c == u'"' || c == u'<' || c == u'>' || c == u'|') {
        out.push_back(u' ');
      } else {
        out.push_back(c);
      }
    }
    base::TrimWhitespace(out, base::TRIM_ALL, &out);
    while (!out.empty() && (out.back() == u'.' || out.back() == u' ')) {
      out.pop_back();
    }
    if (out.size() > 96) out.resize(96);
    if (out.empty()) {
      std::string stem = fallback_url.ExtractFileName();
      auto dot = stem.rfind('.');
      if (dot != std::string::npos) stem = stem.substr(0, dot);
      out = base::UTF8ToUTF16(stem.empty() ? "audio" : stem);
    }
    return out;
  }

  static bool IsSingleMediaPage(const GURL& url) {
    const std::string p = base::ToLowerASCII(url.path());
    const std::string q = base::ToLowerASCII(url.query());
    if (url.DomainIs("youtube.com") || url.DomainIs("youtu.be")) {
      return q.find("v=") != std::string::npos || p.starts_with("/shorts/") ||
             url.DomainIs("youtu.be");
    }
    if (url.DomainIs("vk.com") || url.DomainIs("vk.ru") || url.DomainIs("vkvideo.ru")) {
      return p.find("video") != std::string::npos || p.find("clip") != std::string::npos;
    }
    if (url.DomainIs("rutube.ru")) return p.find("/video/") != std::string::npos;
    if (url.DomainIs("soundcloud.com") || url.DomainIs("bandcamp.com")) {
      return p.size() > 2 && p.find("/track/") != std::string::npos;
    }
    return false;
  }

  bool IsKillSwitchLocked(Profile* profile, std::string* out_proxy) const {
    if (!profile || !profile->GetPrefs()) return false;
    const auto& pdict = profile->GetPrefs()->GetDict("proxy");
    const bool kr_vpn = pdict.FindBool("kr_enabled").value_or(false);
    const auto* pmode = pdict.FindString("mode");
    const auto* pserver = pdict.FindString("server");
    if (kr_vpn && pserver && *pserver == "https://127.0.0.1:1") {
      return true;
    }
    if (out_proxy && pmode && *pmode == "fixed_servers" && pserver && !pserver->empty()) {
      *out_proxy = *pserver;
    }
    return false;
  }

  void SetErrorMessage(const std::u16string& msg) {
    direct_loader_.reset();
    if (stream_job_) {
      base::FilePath to_clean = stream_job_->temp_dir;
      stream_job_.reset();
      if (!to_clean.empty()) {
        base::ThreadPool::PostTask(
            FROM_HERE, {base::MayBlock(), base::TaskPriority::BEST_EFFORT},
            base::BindOnce(base::IgnoreResult(&base::DeletePathRecursively), to_clean));
      }
    }
    state_ = "error";
    message_ = msg;
    NotifyOverlay("error", base::UTF16ToUTF8(message_));
    callbacks_.Notify();
  }

  // mode: 0 = best MP4, 1 = 720p MP4, 2 = audio M4A, 4 = audio MP3
  void Start(int mode) {
    if (!web_contents()) return;
    const GURL& page_url = web_contents()->GetLastCommittedURL();
    if (mode == 4 && IsSuno()) return StartSuno(page_url);
    if (mode == 4 && !IsSingleMediaPage(page_url)) {
      if (auto* media = KrMedia::FromWebContents(web_contents())) {
        const std::string title = base::UTF16ToUTF8(web_contents()->GetTitle());
        // Prefer audio-flagged direct file or audio HLS/DASH stream — never blindly pick a video/ad!
        for (const auto& item : media->items()) {
          if (item.is_audio && item.stream.empty() && !item.is_partial) {
            StartDirectAudio(item.url, title, false);
            return;
          }
        }
        for (const auto& item : media->items()) {
          if (!item.stream.empty() && item.is_audio) {
            StartStreamMp3(item.url, title);
            return;
          }
        }
        for (const auto& item : media->items()) {
          if (item.is_audio && item.stream.empty()) {
            StartDirectAudio(item.url, title, false);
            return;
          }
        }
        for (const auto& item : media->items()) {
          if (!item.stream.empty()) {
            StartStreamMp3(item.url, title);
            return;
          }
        }
      }
    }
    StartUrl(page_url, mode);
  }

  bool IsSuno() const {
    if (!web_contents()) return false;
    const auto& page = web_contents()->GetLastCommittedURL();
    return page.SchemeIs("https") && (page.host() == "suno.com" ||
                                      page.host() == "www.suno.com");
  }

  void SunoError() {
    const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    SetErrorMessage(ru
        ? u"Не удалось скачать трек Suno (сервис yadown.ru недоступен или трек приватный)."
        : u"Could not download Suno song (yadown.ru unavailable or track is private).");
  }

  void StartSuno(const GURL& song) {
    if (busy() || !IsSuno()) return;
    auto* profile = Profile::FromBrowserContext(web_contents()->GetBrowserContext());
    if (IsKillSwitchLocked(profile, nullptr)) {
      const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
      SetErrorMessage(ru
          ? u"VPN заблокирован (Kill Switch). Переподключись или отключи VPN."
          : u"VPN is locked (Kill Switch). Reconnect or disconnect VPN first.");
      return;
    }
    std::string path(song.path());
    if (path.ends_with("/")) path.pop_back();
    if (!song.SchemeIs("https") || !song.DomainIs("suno.com") ||
        !path.starts_with("/song/") ||
        !base::Uuid::ParseCaseInsensitive(path.substr(6)).is_valid()) {
      SunoError();
      return;
    }
    // Rebuild a canonical public link. Never send share parameters or credentials.
    const std::string link = "https://suno.com" + path;
    last_dir_ = DownloadPrefs::FromBrowserContext(web_contents()->GetBrowserContext())->DownloadPath();
    last_audio_ = true;
    state_ = "downloading";
    message_ = base::i18n::GetConfiguredLocale().starts_with("ru")
        ? u"Получаю MP3 через yadown.ru…" : u"Getting MP3 via yadown.ru…";
    NotifyOverlay(state_, base::UTF16ToUTF8(message_));
    callbacks_.Notify();
    SunoRequest(link, "", "");
  }

  void SunoRequest(const std::string& link, const std::string& title,
                   const std::string& token) {
    const bool resolve = title.empty();
    auto req = std::make_unique<network::ResourceRequest>();
    req->url = GURL("https://yadown.ru/api/" +
        (token.empty() ? std::string(resolve ? "resolve?lang=ru" : "prepare?lang=ru")
                       : "file/" + token));
    req->credentials_mode = network::mojom::CredentialsMode::kOmit;
    req->redirect_mode = network::mojom::RedirectMode::kError;
    req->method = token.empty() ? "POST" : "GET";
    static constexpr auto tag = net::DefineNetworkTrafficAnnotation("kr_suno_export", R"(
      semantics {
        sender: "KRbrowser Media Hunter"
        description: "Requests an MP3 of a selected public song from yadown.ru."
        trigger: "The user clicks MP3 via yadown.ru."
        data: "Canonical public song URL and temporary download identifier."
        destination: WEBSITE
      }
      policy {
        cookies_allowed: NO
        setting: "Only by explicit user action."
        policy_exception_justification: "User requested file."
      })");
    direct_loader_ = network::SimpleURLLoader::Create(std::move(req), tag);
    direct_loader_->SetTimeoutDuration(base::Minutes(3));
    auto factory = web_contents()->GetBrowserContext()->GetDefaultStoragePartition()
                       ->GetURLLoaderFactoryForBrowserProcess();
    if (!token.empty()) {
      direct_loader_->DownloadToTempFile(factory.get(),
          base::BindOnce(&KrDlp::OnDirectMp3Downloaded, weak_.GetWeakPtr(),
                         GURL(link), last_dir_, SanitizeTrackFilename(title, GURL(link)),
                         /*keep_original=*/false, /*verify_mp3=*/true, /*allow_fallback=*/false),
          256 * 1024 * 1024);
      return;
    }
    base::DictValue payload;
    payload.Set("url", link);
    if (!resolve) payload.Set("format", "mp3");
    direct_loader_->AttachStringForUpload(base::WriteJson(payload).value(), "application/json");
    direct_loader_->DownloadToString(factory.get(),
        base::BindOnce(&KrDlp::SunoReply, weak_.GetWeakPtr(), link, title), 65536);
  }

  void SunoReply(std::string link, std::string title, std::optional<std::string> body) {
    auto data = body ? base::JSONReader::ReadDict(*body, base::JSON_PARSE_RFC) : std::nullopt;
    if (!data) {
      // Independent public fallback if yadown.ru is unreachable: inspect canonical public page og:audio (no auth/DRM bypass).
      SunoPublicFallback(link);
      return;
    }
    if (title.empty()) {
      const auto* page = data->FindString("pageUrl");
      const auto* name = data->FindString("title");
      if (!page || *page != link) return SunoPublicFallback(link);
      SunoRequest(link, name && !name->empty() ? *name : "Suno", "");
    } else {
      const auto* token = data->FindString("token");
      if (!token || !base::Uuid::ParseCaseInsensitive(*token).is_valid()) return SunoPublicFallback(link);
      SunoRequest(link, title, *token);
    }
  }

  void SunoPublicFallback(const std::string& link) {
    if (!web_contents() || state_ != "downloading") return;
    auto req = std::make_unique<network::ResourceRequest>();
    req->url = GURL(link);
    req->credentials_mode = network::mojom::CredentialsMode::kOmit;
    req->redirect_mode = network::mojom::RedirectMode::kFollow;
    req->method = "GET";
    static constexpr auto tag = net::DefineNetworkTrafficAnnotation("kr_suno_public_fallback", R"(
      semantics {
        sender: "KRbrowser Media Hunter"
        description: "Fallback check for public og:audio metadata on a user-selected Suno song page when yadown.ru is unavailable."
        trigger: "yadown.ru returned an error after explicit user click."
        data: "Canonical public song URL only."
        destination: WEBSITE
      }
      policy {
        cookies_allowed: NO
        setting: "Only by explicit user action."
        policy_exception_justification: "Fallback for explicit user download."
      })");
    direct_loader_ = network::SimpleURLLoader::Create(std::move(req), tag);
    direct_loader_->SetTimeoutDuration(base::Seconds(15));
    auto factory = web_contents()->GetBrowserContext()->GetDefaultStoragePartition()
                       ->GetURLLoaderFactoryForBrowserProcess();
    direct_loader_->DownloadToString(
        factory.get(),
        base::BindOnce(&KrDlp::OnSunoPublicPage, weak_.GetWeakPtr(), link),
        512 * 1024);
  }

  void OnSunoPublicPage(std::string link, std::optional<std::string> html) {
    direct_loader_.reset();
    if (!html || html->empty() || state_ != "downloading") return SunoError();
    auto find_meta = [&](const char* prop) -> std::string {
      std::string needle = std::string("property=\"") + prop + "\"";
      size_t p = html->find(needle);
      if (p == std::string::npos) return std::string();
      size_t tag_start = html->rfind('<', p);
      size_t tag_end = html->find('>', p);
      if (tag_start == std::string::npos || tag_end == std::string::npos) return std::string();
      std::string tag = html->substr(tag_start, tag_end - tag_start);
      size_t cp = tag.find("content=\"");
      if (cp == std::string::npos) return std::string();
      cp += 9;
      size_t ce = tag.find('"', cp);
      return ce == std::string::npos ? std::string() : tag.substr(cp, ce - cp);
    };
    const std::string audio_url = find_meta("og:audio");
    const std::string title = find_meta("og:title");
    GURL u(audio_url);
    if (!u.is_valid() || !u.SchemeIs("https") || u.has_username() || u.has_password()) {
      return SunoError();
    }
    // Download the public og:audio without cookies; SniffKind will still reject any encrypted/invalid file cleanly.
    state_.clear();
    StartDirectAudio(u, title.empty() ? "Suno" : title, /*keep_original=*/false, /*omit_cookies=*/true);
  }

  // ---- Media Sniffer (inspects actual file bytes BEFORE running FFmpeg) ----
  static bool ContainsBytes(std::string_view hay, std::string_view needle) {
    return hay.find(needle) != std::string_view::npos;
  }

  static bool IsValidMp3Sync(base::span<const uint8_t> s) {
    if (s.size() < 4) return false;
    if (s[0] != 0xFF || (s[1] & 0xE0) != 0xE0) return false;
    const uint8_t version = (s[1] >> 3) & 0x03;
    const uint8_t layer = (s[1] >> 1) & 0x03;
    const uint8_t bitrate = (s[2] >> 4) & 0x0F;
    const uint8_t srate = (s[2] >> 2) & 0x03;
    return version != 1 && layer != 0 && bitrate != 0x0F && srate != 0x03;
  }

  static SniffKind SniffMediaFile(const base::FilePath& file_path) {
    base::File f(file_path, base::File::FLAG_OPEN | base::File::FLAG_READ);
    if (!f.IsValid()) return SniffKind::kEmpty;
    const int64_t total_len = f.GetLength();
    if (total_len <= 0) return SniffKind::kEmpty;
    const size_t to_read = static_cast<size_t>(std::min<int64_t>(total_len, 65536));
    std::string buf(to_read, '\0');
    auto read_res = f.Read(0, base::as_writable_byte_span(buf));
    if (!read_res || *read_res == 0) return SniffKind::kEmpty;
    buf.resize(*read_res);
    const auto bytes = base::as_byte_span(buf);
    const size_t n = bytes.size();
    const std::string_view sv(buf);

    // Trim leading UTF-8 BOM / whitespace for text manifest detection
    size_t t0 = 0;
    if (n >= 3 && bytes[0] == 0xEF && bytes[1] == 0xBB && bytes[2] == 0xBF) t0 = 3;
    while (t0 < n && (bytes[t0] == ' ' || bytes[t0] == '\t' || bytes[t0] == '\r' || bytes[t0] == '\n')) ++t0;
    std::string head_lower = base::ToLowerASCII(sv.substr(t0, std::min<size_t>(n - t0, 512)));
    if (head_lower.starts_with("#extm3u")) return SniffKind::kHls;
    if (head_lower.find("<mpd") != std::string::npos) return SniffKind::kDash;
    if (head_lower.starts_with("<!doctype") || head_lower.starts_with("<html") ||
        head_lower.starts_with("<head") || head_lower.starts_with("<body") ||
        head_lower.starts_with("<?xml") || head_lower.starts_with("{") ||
        head_lower.starts_with("[")) {
      return SniffKind::kHtmlOrJson;
    }

    // Standard audio/media container signatures
    if (sv.starts_with("ID3")) return SniffKind::kMp3;
    if (sv.starts_with("fLaC")) return SniffKind::kFlac;
    if (sv.starts_with("OggS")) return SniffKind::kOgg;
    if (n >= 12 && sv.substr(0, 4) == "RIFF" && sv.substr(8, 4) == "WAVE") {
      return SniffKind::kWav;
    }
    if (n >= 4 && bytes[0] == 0x1A && bytes[1] == 0x45 && bytes[2] == 0xDF && bytes[3] == 0xA3) {
      return SniffKind::kWebm;
    }

    // ISO BMFF (MP4 / M4A) box inspection: distinguish complete file vs moof fragment vs DRM
    if (n >= 8) {
      std::string_view box4 = sv.substr(4, 4);
      if (box4 == "moof" || box4 == "styp" || box4 == "sidx" || box4 == "mdat") {
        return SniffKind::kFragment;
      }
      if (box4 == "ftyp") {
        if (ContainsBytes(sv, "pssh") || ContainsBytes(sv, "tenc") ||
            ContainsBytes(sv, "sinf") || ContainsBytes(sv, "encv") ||
            ContainsBytes(sv, "enca")) {
          return SniffKind::kEncrypted;
        }
        return SniffKind::kM4a;
      }
    }

    // MPEG-TS (0x47 sync byte every 188 bytes)
    if (n >= 377 && bytes[0] == 0x47 && bytes[188] == 0x47 && bytes[376] == 0x47) return SniffKind::kTs;

    // ADTS AAC (0xFF 0xF1 or 0xFF 0xF9)
    if (n >= 4 && bytes[0] == 0xFF && (bytes[1] == 0xF1 || bytes[1] == 0xF9)) return SniffKind::kAac;

    // Raw MP3 frame sync at start
    if (IsValidMp3Sync(bytes)) return SniffKind::kMp3;
    return SniffKind::kUnknown;
  }

  static const wchar_t* ExtensionForSniff(SniffKind kind) {
    switch (kind) {
      case SniffKind::kMp3: return L".mp3";
      case SniffKind::kM4a: return L".m4a";
      case SniffKind::kFlac: return L".flac";
      case SniffKind::kOgg: return L".ogg";
      case SniffKind::kWav: return L".wav";
      case SniffKind::kWebm: return L".webm";
      case SniffKind::kAac: return L".aac";
      case SniffKind::kTs: return L".ts";
      default: return L".m4a";
    }
  }

  // ---- Direct Audio -> MP3 (mode 5) or Verified Original (mode 8) ----
  void StartDirectAudio(const GURL& target,
                        const std::string& title_utf8,
                        bool keep_original,
                        bool omit_cookies = false) {
    if (busy() || !web_contents()) return;
    if (!target.is_valid() || !target.SchemeIsHTTPOrHTTPS() ||
        target.has_username() || target.has_password()) {
      return;
    }
    const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    auto* profile = Profile::FromBrowserContext(web_contents()->GetBrowserContext());
    if (!profile) return;
    if (IsKillSwitchLocked(profile, nullptr)) {
      SetErrorMessage(ru
          ? u"VPN заблокирован (Kill Switch). Переподключись или отключи VPN."
          : u"VPN is locked (Kill Switch). Reconnect or disconnect VPN first.");
      return;
    }
    last_dir_ = DownloadPrefs::FromBrowserContext(profile)->DownloadPath();
    last_audio_ = true;
    state_ = "downloading";
    message_ = keep_original
                   ? (ru ? u"Скачиваю и проверяю аудиофайл…" : u"Downloading & verifying audio…")
                   : (ru ? u"Скачиваю и конвертирую в MP3…" : u"Downloading & converting to MP3…");
    NotifyOverlay("downloading", base::UTF16ToUTF8(message_));
    callbacks_.Notify();

    const GURL page_url = web_contents()->GetLastCommittedURL();
    auto req = std::make_unique<network::ResourceRequest>();
    req->url = target;
    req->method = "GET";
    req->credentials_mode = omit_cookies
        ? network::mojom::CredentialsMode::kOmit
        : network::mojom::CredentialsMode::kInclude;
    req->redirect_mode = network::mojom::RedirectMode::kFollow;
    if (!omit_cookies && page_url.is_valid() && page_url.SchemeIsHTTPOrHTTPS()) {
      req->referrer = page_url;
      req->request_initiator = url::Origin::Create(page_url);
      req->site_for_cookies = net::SiteForCookies::FromUrl(page_url);
    }
    static constexpr net::NetworkTrafficAnnotationTag kTag =
        net::DefineNetworkTrafficAnnotation("kr_media_direct_mp3", R"(
          semantics {
            sender: "KRbrowser Media Hunter"
            description: "Downloads user-selected audio track via profile network stack for local FFmpeg verification/MP3 conversion."
            trigger: "Explicit click on Download Audio/MP3 button by the user."
            data: "None."
            destination: WEBSITE
          }
          policy {
            cookies_allowed: YES
            cookies_store: "user"
            setting: "User-initiated download."
            policy_exception_justification: "Direct user action."
          })");
    direct_loader_ = network::SimpleURLLoader::Create(std::move(req), kTag);
    direct_loader_->SetTimeoutDuration(base::Minutes(5));
    auto factory = profile->GetDefaultStoragePartition()
                       ->GetURLLoaderFactoryForBrowserProcess();
    const std::u16string safe_name = SanitizeTrackFilename(title_utf8, target);
    const bool allow_fallback = !omit_cookies && !keep_original;
    direct_loader_->DownloadToTempFile(
        factory.get(),
        base::BindOnce(&KrDlp::OnDirectMp3Downloaded, weak_.GetWeakPtr(),
                       target, last_dir_, safe_name, keep_original,
                       /*verify_mp3=*/false, allow_fallback),
        256 * 1024 * 1024);
  }

  void OnDirectMp3Downloaded(GURL source_url,
                             base::FilePath out_dir,
                             std::u16string safe_name,
                             bool keep_original,
                             bool verify_mp3,
                             bool allow_fallback,
                             base::FilePath temp_path) {
    direct_loader_.reset();
    if (state_ != "downloading") {
      if (!temp_path.empty()) {
        base::ThreadPool::PostTask(
            FROM_HERE, {base::MayBlock(), base::TaskPriority::BEST_EFFORT},
            base::BindOnce(base::IgnoreResult(&base::DeleteFile), temp_path));
      }
      return;
    }
    const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    if (temp_path.empty()) {
      if (allow_fallback && TryFallbackAudio(source_url, safe_name)) return;
      SetErrorMessage(ru
          ? u"Сервер отклонил загрузку аудио (проверь авторизацию или обнови страницу)."
          : u"Server rejected audio download (check sign-in or reload the page).");
      return;
    }
    base::FilePath exe_dir;
    if (!base::PathService::Get(base::DIR_EXE, &exe_dir)) {
      base::ThreadPool::PostTask(
          FROM_HERE, {base::MayBlock(), base::TaskPriority::BEST_EFFORT},
          base::BindOnce(base::IgnoreResult(&base::DeleteFile), temp_path));
      SetErrorMessage(ru ? u"Ошибка пути программы." : u"Executable path error.");
      return;
    }
    base::FilePath ffmpeg = exe_dir.AppendASCII("Media").AppendASCII("ffmpeg.exe");
    auto shared = base::MakeRefCounted<SharedState>();
    active_state_ = shared;
    auto ui_runner = base::SingleThreadTaskRunner::GetCurrentDefault();
    base::ThreadPool::PostTask(
        FROM_HERE,
        {base::MayBlock(), base::WithBaseSyncPrimitives(), base::TaskPriority::USER_VISIBLE},
        base::BindOnce(&KrDlp::ProcessDirectAudioWorker, weak_.GetWeakPtr(), ui_runner,
                       std::move(source_url), std::move(ffmpeg), std::move(temp_path),
                       std::move(out_dir), std::move(safe_name), keep_original,
                       verify_mp3, allow_fallback, std::move(shared)));
  }

  // Run an FFmpeg command bound to SharedState Job Object; returns exit code (-2 if cancelled).
  static int RunFfmpegCommand(const base::CommandLine& cmd,
                              const scoped_refptr<SharedState>& state) {
    base::win::ScopedHandle job(::CreateJobObjectW(nullptr, nullptr));
    if (job.is_valid()) {
      JOBOBJECT_EXTENDED_LIMIT_INFORMATION info = {};
      info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
      ::SetInformationJobObject(job.get(), JobObjectExtendedLimitInformation,
                                &info, sizeof(info));
    }
    base::LaunchOptions opts;
    opts.start_hidden = true;
    base::Process proc = base::LaunchProcess(cmd, opts);
    if (!proc.IsValid()) return -1;
    if (job.is_valid()) ::AssignProcessToJobObject(job.get(), proc.Handle());
    {
      base::AutoLock guard(state->lock);
      if (state->cancelled) {
        if (job.is_valid()) ::TerminateJobObject(job.get(), 1);
        proc.Terminate(1, false);
        return -2;
      }
      state->job = std::move(job);
      state->proc = proc.Duplicate();
    }
    int exit_code = -1;
    proc.WaitForExit(&exit_code);
    {
      base::AutoLock guard(state->lock);
      if (state->job.is_valid()) {
        ::TerminateJobObject(state->job.get(), 0);
        state->job.Close();
      }
      if (state->proc.IsValid()) state->proc.Close();
      if (state->cancelled) exit_code = -2;
    }
    return exit_code;
  }

  static bool VerifyAudioDecodable(const base::FilePath& ffmpeg_exe,
                                   const base::FilePath& media_file,
                                   const scoped_refptr<SharedState>& state) {
    auto sz = base::GetFileSize(media_file);
    if (!sz || *sz < 2048) return false;
    base::CommandLine verify(ffmpeg_exe);
    verify.AppendArg("-hide_banner");
    verify.AppendArg("-v");
    verify.AppendArg("error");
    verify.AppendArg("-xerror");
    verify.AppendArg("-protocol_whitelist");
    verify.AppendArg("file");
    verify.AppendArg("-i");
    verify.AppendArgPath(media_file);
    verify.AppendArg("-map");
    verify.AppendArg("0:a:0");
    verify.AppendArg("-t");
    verify.AppendArg("3");
    verify.AppendArg("-f");
    verify.AppendArg("null");
    verify.AppendArg("-");
    return RunFfmpegCommand(verify, state) == 0;
  }

  static void ProcessDirectAudioWorker(
      base::WeakPtr<KrDlp> self,
      scoped_refptr<base::SingleThreadTaskRunner> ui_runner,
      GURL source_url,
      base::FilePath ffmpeg_exe,
      base::FilePath temp_path,
      base::FilePath out_dir,
      std::u16string safe_name,
      bool keep_original,
      bool verify_mp3,
      bool allow_fallback,
      scoped_refptr<SharedState> state) {
    const SniffKind kind = SniffMediaFile(temp_path);
    if (kind == SniffKind::kEmpty) {
      base::DeleteFile(temp_path);
      ui_runner->PostTask(FROM_HERE, base::BindOnce(&KrDlp::OnAudioWorkerDone, self, state, -11, source_url, safe_name, allow_fallback));
      return;
    }
    if (kind == SniffKind::kHls || kind == SniffKind::kDash) {
      // Downloaded file turned out to be an HLS/DASH manifest! Hand off cleanly to native stream assembler!
      std::string manifest_text;
      base::ReadFileToStringWithMaxSize(temp_path, &manifest_text, 4 * 1024 * 1024);
      base::DeleteFile(temp_path);
      ui_runner->PostTask(FROM_HERE, base::BindOnce(&KrDlp::UpgradeDirectToStream, self, state, source_url, safe_name, std::move(manifest_text)));
      return;
    }
    if (kind == SniffKind::kHtmlOrJson) {
      base::DeleteFile(temp_path);
      ui_runner->PostTask(FROM_HERE, base::BindOnce(&KrDlp::OnAudioWorkerDone, self, state, -11, source_url, safe_name, allow_fallback));
      return;
    }
    if (kind == SniffKind::kEncrypted) {
      base::DeleteFile(temp_path);
      ui_runner->PostTask(FROM_HERE, base::BindOnce(&KrDlp::OnAudioWorkerDone, self, state, -10, source_url, safe_name, false));
      return;
    }
    if (kind == SniffKind::kFragment) {
      base::DeleteFile(temp_path);
      ui_runner->PostTask(FROM_HERE, base::BindOnce(&KrDlp::OnAudioWorkerDone, self, state, -12, source_url, safe_name, allow_fallback));
      return;
    }
    if (!base::PathExists(ffmpeg_exe)) {
      base::DeleteFile(temp_path);
      ui_runner->PostTask(FROM_HERE, base::BindOnce(&KrDlp::OnFinished, self, state, -4));
      return;
    }
    if (!base::CreateDirectory(out_dir)) {
      base::DeleteFile(temp_path);
      ui_runner->PostTask(FROM_HERE, base::BindOnce(&KrDlp::OnFinished, self, state, -1));
      return;
    }

    // Verified Original Download (mode 8): verify decodable audio, then move with real detected extension.
    if (keep_original) {
      if (!VerifyAudioDecodable(ffmpeg_exe, temp_path, state)) {
        base::DeleteFile(temp_path);
        ui_runner->PostTask(FROM_HERE, base::BindOnce(&KrDlp::OnAudioWorkerDone, self, state, -14, source_url, safe_name, false));
        return;
      }
      base::FilePath final_orig = base::GetUniquePath(
          out_dir.Append(base::AsWString(safe_name) + ExtensionForSniff(kind)));
      bool ok = !final_orig.empty() && base::Move(temp_path, final_orig);
      if (!ok && !final_orig.empty()) {
        ok = base::CopyFile(temp_path, final_orig);
        base::DeleteFile(temp_path);
      }
      ui_runner->PostTask(FROM_HERE, base::BindOnce(&KrDlp::OnFinished, self, state, ok ? 0 : -1));
      return;
    }

    base::FilePath final_path = base::GetUniquePath(
        out_dir.Append(base::AsWString(safe_name) + L".mp3"));
    base::FilePath dest;
    if (final_path.empty() || !base::CreateTemporaryFileInDir(out_dir, &dest)) {
      base::DeleteFile(temp_path);
      ui_runner->PostTask(FROM_HERE, base::BindOnce(&KrDlp::OnFinished, self, state, -1));
      return;
    }

    const bool can_copy_mp3 = verify_mp3 || kind == SniffKind::kMp3;
    auto build_cmd = [&](bool copy_only) {
      base::CommandLine cmd(ffmpeg_exe);
      cmd.AppendArg("-hide_banner");
      cmd.AppendArg("-loglevel");
      cmd.AppendArg("error");
      cmd.AppendArg("-y");
      if (verify_mp3) {
        cmd.AppendArg("-f");
        cmd.AppendArg("mp3");
      }
      cmd.AppendArg("-protocol_whitelist");
      cmd.AppendArg("file");
      cmd.AppendArg("-i");
      cmd.AppendArgPath(temp_path);
      cmd.AppendArg("-map");
      cmd.AppendArg("0:a:0");
      cmd.AppendArg("-vn");
      cmd.AppendArg("-c:a");
      if (copy_only) {
        cmd.AppendArg("copy");
      } else {
        cmd.AppendArg("libmp3lame");
        cmd.AppendArg("-q:a");
        cmd.AppendArg("0");
      }
      cmd.AppendArg("-f");
      cmd.AppendArg("mp3");
      cmd.AppendArgPath(dest);
      return cmd;
    };

    int exit_code = RunFfmpegCommand(build_cmd(can_copy_mp3), state);
    // If stream-copy failed on an odd MP3 container, retry cleanly with re-encode (unless verify_mp3/cancelled).
    if (exit_code != 0 && exit_code != -2 && can_copy_mp3 && !verify_mp3) {
      base::DeleteFile(dest);
      exit_code = RunFfmpegCommand(build_cmd(false), state);
    }

    // Verify the final MP3 is genuinely decodable and non-empty before moving to Downloads!
    if (exit_code == 0 && !VerifyAudioDecodable(ffmpeg_exe, dest, state)) {
      exit_code = -14;
    }

    base::DeleteFile(temp_path);
    if (exit_code == 0 && !::MoveFileW(dest.value().c_str(), final_path.value().c_str())) {
      exit_code = -1;
    }
    if (exit_code != 0) base::DeleteFile(dest);
    if (exit_code == -1094995529) exit_code = -14;
    ui_runner->PostTask(FROM_HERE, base::BindOnce(&KrDlp::OnAudioWorkerDone, self, state, exit_code, source_url, safe_name, allow_fallback));
  }

  void UpgradeDirectToStream(scoped_refptr<SharedState> finished_state,
                             GURL manifest_url,
                             std::u16string safe_name,
                             std::string manifest_text) {
    if (active_state_.get() != finished_state.get()) return;
    active_state_.reset();
    if (!web_contents() || state_ != "downloading") return;
    BeginStreamJobFromText(manifest_url, safe_name, manifest_text);
  }

  void OnAudioWorkerDone(scoped_refptr<SharedState> finished_state,
                         int exit_code,
                         GURL source_url,
                         std::u16string safe_name,
                         bool allow_fallback) {
    if (active_state_.get() != finished_state.get()) return;
    if (exit_code != 0 && exit_code != -2 && exit_code != -10 && allow_fallback) {
      active_state_.reset();
      if (TryFallbackAudio(source_url, safe_name)) return;
      active_state_ = finished_state;
    }
    OnFinished(finished_state, exit_code);
  }

  bool TryFallbackAudio(const GURL& failed_url, const std::u16string& safe_name) {
    if (!web_contents()) return false;
    const GURL& page_url = web_contents()->GetLastCommittedURL();
    // 1. Try another unvisited HLS/DASH audio stream caught on this page
    if (auto* media = KrMedia::FromWebContents(web_contents())) {
      for (const auto& item : media->items()) {
        if (!item.stream.empty() && item.is_audio && item.url != failed_url) {
          state_.clear();
          StartStreamMp3(item.url, base::UTF16ToUTF8(safe_name));
          return true;
        }
      }
    }
    // 2. For public supported single-track pages (SoundCloud, Bandcamp, YouTube, etc.), fall back to yt-dlp
    // Never send private VK audio lists or cookies to third-party tools.
    if (IsSingleMediaPage(page_url) && !page_url.DomainIs("vk.com") && !page_url.DomainIs("vk.ru") && !IsSuno()) {
      state_.clear();
      StartUrl(page_url, 4);
      return true;
    }
    return false;
  }

  // ---- Native Unencrypted HLS / DASH Audio Pipeline (mode 7) ----
  static std::string ExtractAttr(std::string_view line, std::string_view key) {
    std::string needle = std::string(key) + "=";
    size_t p = line.find(needle);
    if (p == std::string_view::npos) return std::string();
    p += needle.size();
    if (p >= line.size()) return std::string();
    if (line[p] == '"') {
      ++p;
      size_t e = line.find('"', p);
      return e == std::string_view::npos ? std::string() : std::string(line.substr(p, e - p));
    }
    size_t e = line.find(',', p);
    return std::string(line.substr(p, e == std::string_view::npos ? std::string_view::npos : e - p));
  }

  static bool ParseByteRange(std::string_view spec,
                             int64_t prev_end,
                             int64_t* out_from,
                             int64_t* out_to) {
    size_t at = spec.find('@');
    int64_t len = 0;
    int64_t start = prev_end >= 0 ? (prev_end + 1) : -1;
    if (at != std::string_view::npos) {
      if (!base::StringToInt64(spec.substr(0, at), &len) ||
          !base::StringToInt64(spec.substr(at + 1), &start)) {
        return false;
      }
    } else {
      if (!base::StringToInt64(spec, &len) || start < 0) return false;
    }
    if (len <= 0 || start < 0) return false;
    *out_from = start;
    *out_to = start + len - 1;
    return true;
  }

  static std::string ExtractXmlAttr(std::string_view tag, std::string_view attr) {
    std::string needle = std::string(attr) + "=\"";
    size_t p = tag.find(needle);
    if (p == std::string_view::npos) return std::string();
    p += needle.size();
    size_t e = tag.find('"', p);
    return e == std::string_view::npos ? std::string() : std::string(tag.substr(p, e - p));
  }

  void StartStreamMp3(const GURL& manifest_url, const std::string& title_utf8) {
    if (busy() || !web_contents()) return;
    if (!manifest_url.is_valid() || !manifest_url.SchemeIsHTTPOrHTTPS() ||
        manifest_url.has_username() || manifest_url.has_password()) {
      return;
    }
    const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    auto* profile = Profile::FromBrowserContext(web_contents()->GetBrowserContext());
    if (!profile) return;
    if (IsKillSwitchLocked(profile, nullptr)) {
      SetErrorMessage(ru
          ? u"VPN заблокирован (Kill Switch). Переподключись или отключи VPN."
          : u"VPN is locked (Kill Switch). Reconnect or disconnect VPN first.");
      return;
    }
    last_dir_ = DownloadPrefs::FromBrowserContext(profile)->DownloadPath();
    last_audio_ = true;
    state_ = "downloading";
    message_ = ru ? u"Загружаю манифест аудиопотока…" : u"Fetching audio stream manifest…";
    NotifyOverlay("downloading", base::UTF16ToUTF8(message_));
    callbacks_.Notify();

    auto job = std::make_unique<StreamJob>();
    job->id = ++stream_seq_;
    job->manifest_url = manifest_url;
    job->page_url = web_contents()->GetLastCommittedURL();
    job->out_dir = last_dir_;
    job->safe_name = SanitizeTrackFilename(title_utf8, manifest_url);
    stream_job_ = std::move(job);
    FetchStreamManifest(manifest_url);
  }

  void BeginStreamJobFromText(const GURL& manifest_url,
                              const std::u16string& safe_name,
                              const std::string& manifest_text) {
    auto* profile = Profile::FromBrowserContext(web_contents()->GetBrowserContext());
    if (!profile) return;
    auto job = std::make_unique<StreamJob>();
    job->id = ++stream_seq_;
    job->manifest_url = manifest_url;
    job->page_url = web_contents()->GetLastCommittedURL();
    job->out_dir = DownloadPrefs::FromBrowserContext(profile)->DownloadPath();
    job->safe_name = safe_name;
    stream_job_ = std::move(job);
    OnStreamManifestLoaded(stream_job_->id, manifest_url, manifest_text);
  }

  void FetchStreamManifest(const GURL& url) {
    if (!stream_job_ || !web_contents()) return;
    auto* profile = Profile::FromBrowserContext(web_contents()->GetBrowserContext());
    if (!profile) return;
    auto req = std::make_unique<network::ResourceRequest>();
    req->url = url;
    req->method = "GET";
    req->credentials_mode = network::mojom::CredentialsMode::kInclude;
    req->redirect_mode = network::mojom::RedirectMode::kFollow;
    if (stream_job_->page_url.is_valid() && stream_job_->page_url.SchemeIsHTTPOrHTTPS()) {
      req->referrer = stream_job_->page_url;
      req->request_initiator = url::Origin::Create(stream_job_->page_url);
      req->site_for_cookies = net::SiteForCookies::FromUrl(stream_job_->page_url);
    }
    static constexpr auto kTag = net::DefineNetworkTrafficAnnotation("kr_audio_stream_manifest", R"(
      semantics {
        sender: "KRbrowser Media Hunter"
        description: "Fetches unencrypted HLS/DASH audio manifest via profile network stack for user-initiated MP3 download."
        trigger: "User clicks Download MP3 on an HLS/DASH audio stream."
        data: "None."
        destination: WEBSITE
      }
      policy {
        cookies_allowed: YES
        cookies_store: "user"
        setting: "User-initiated download."
        policy_exception_justification: "Direct user action."
      })");
    direct_loader_ = network::SimpleURLLoader::Create(std::move(req), kTag);
    direct_loader_->SetTimeoutDuration(base::Seconds(30));
    auto factory = profile->GetDefaultStoragePartition()
                       ->GetURLLoaderFactoryForBrowserProcess();
    direct_loader_->DownloadToString(
        factory.get(),
        base::BindOnce(&KrDlp::OnStreamManifestLoaded, weak_.GetWeakPtr(),
                       stream_job_->id, url),
        4 * 1024 * 1024);
  }

  void OnStreamManifestLoaded(uint64_t job_id,
                              GURL base_url,
                              std::optional<std::string> body) {
    direct_loader_.reset();
    if (!stream_job_ || stream_job_->id != job_id) return;
    if (!body || body->empty()) {
      FailWithCode(-16);
      return;
    }
    std::string text = *body;
    if (text.size() >= 3 && static_cast<uint8_t>(text[0]) == 0xEF &&
        static_cast<uint8_t>(text[1]) == 0xBB && static_cast<uint8_t>(text[2]) == 0xBF) {
      text.erase(0, 3);
    }
    std::string trimmed(base::TrimWhitespaceASCII(text, base::TRIM_ALL));
    std::string lower_head = base::ToLowerASCII(trimmed.substr(0, std::min<size_t>(trimmed.size(), 512)));

    if (lower_head.starts_with("#extm3u")) {
      ParseHlsAndDownload(base_url, trimmed);
      return;
    }
    if (lower_head.find("<mpd") != std::string::npos) {
      ParseDashAndDownload(base_url, trimmed);
      return;
    }
    FailWithCode(-11);
  }

  void ParseHlsAndDownload(const GURL& base_url, const std::string& text) {
    std::vector<std::string> lines;
    size_t pos = 0;
    while (pos < text.size()) {
      size_t nl = text.find('\n', pos);
      std::string line = (nl == std::string::npos)
                             ? text.substr(pos)
                             : text.substr(pos, nl - pos);
      std::string clean(base::TrimWhitespaceASCII(line, base::TRIM_ALL));
      if (!clean.empty()) lines.push_back(std::move(clean));
      if (nl == std::string::npos) break;
      pos = nl + 1;
    }
    if (lines.empty() || !base::StartsWith(lines[0], "#EXTM3U", base::CompareCase::INSENSITIVE_ASCII)) {
      FailWithCode(-11);
      return;
    }

    // Check for encryption / DRM first — NEVER bypass AES-128 / SAMPLE-AES!
    for (const auto& line : lines) {
      if (base::StartsWith(line, "#EXT-X-KEY:", base::CompareCase::INSENSITIVE_ASCII) ||
          base::StartsWith(line, "#EXT-X-SESSION-KEY:", base::CompareCase::INSENSITIVE_ASCII)) {
        const std::string method = base::ToUpperASCII(ExtractAttr(line, "METHOD"));
        if (!method.empty() && method != "NONE") {
          FailWithCode(-10);
          return;
        }
      }
    }

    // Master playlist detection: prefer dedicated TYPE=AUDIO rendition, else first stream variant
    std::string audio_uri;
    std::string fallback_variant;
    int best_bw = -1;
    for (size_t i = 0; i < lines.size(); ++i) {
      const auto& l = lines[i];
      if (base::StartsWith(l, "#EXT-X-MEDIA:", base::CompareCase::INSENSITIVE_ASCII) &&
          base::ToUpperASCII(ExtractAttr(l, "TYPE")) == "AUDIO") {
        std::string uri = ExtractAttr(l, "URI");
        if (!uri.empty() && (audio_uri.empty() || base::ToUpperASCII(ExtractAttr(l, "DEFAULT")) == "YES")) {
          audio_uri = uri;
        }
      } else if (base::StartsWith(l, "#EXT-X-STREAM-INF:", base::CompareCase::INSENSITIVE_ASCII) &&
                 i + 1 < lines.size() && !lines[i + 1].starts_with("#")) {
        int bw = 0;
        base::StringToInt(ExtractAttr(l, "BANDWIDTH"), &bw);
        if (fallback_variant.empty() || bw > best_bw) {
          best_bw = bw;
          fallback_variant = lines[i + 1];
        }
      }
    }
    const std::string next_playlist = !audio_uri.empty() ? audio_uri : fallback_variant;
    if (!next_playlist.empty()) {
      if (stream_job_->depth >= 2) {
        FailWithCode(-11);
        return;
      }
      GURL resolved = base_url.Resolve(next_playlist);
      if (!resolved.is_valid() || !resolved.SchemeIsHTTPOrHTTPS()) {
        FailWithCode(-11);
        return;
      }
      stream_job_->depth++;
      FetchStreamManifest(resolved);
      return;
    }

    // Media playlist: reject unbounded live streams
    bool has_endlist = false;
    for (const auto& l : lines) {
      if (base::EqualsCaseInsensitiveASCII(l, "#EXT-X-ENDLIST")) {
        has_endlist = true;
        break;
      }
    }
    if (!has_endlist) {
      FailWithCode(-15);
      return;
    }

    std::vector<StreamSegment> segs;
    bool pending_seg = false;
    std::string pending_range;
    int64_t prev_end = -1;
    GURL prev_url;
    for (const auto& l : lines) {
      if (base::StartsWith(l, "#EXT-X-MAP:", base::CompareCase::INSENSITIVE_ASCII)) {
        std::string uri = ExtractAttr(l, "URI");
        if (uri.empty()) continue;
        GURL u = base_url.Resolve(uri);
        if (!u.is_valid() || !u.SchemeIsHTTPOrHTTPS()) { FailWithCode(-11); return; }
        StreamSegment init{u, -1, -1};
        std::string br = ExtractAttr(l, "BYTERANGE");
        if (!br.empty() && !ParseByteRange(br, -1, &init.range_from, &init.range_to)) {
          FailWithCode(-11);
          return;
        }
        stream_job_->is_fmp4 = true;
        segs.push_back(std::move(init));
      } else if (base::StartsWith(l, "#EXT-X-BYTERANGE:", base::CompareCase::INSENSITIVE_ASCII)) {
        pending_range = l.substr(17);
      } else if (base::StartsWith(l, "#EXTINF:", base::CompareCase::INSENSITIVE_ASCII)) {
        pending_seg = true;
      } else if (!l.starts_with("#") && pending_seg) {
        pending_seg = false;
        GURL u = base_url.Resolve(l);
        if (!u.is_valid() || !u.SchemeIsHTTPOrHTTPS()) { FailWithCode(-11); return; }
        StreamSegment seg{u, -1, -1};
        if (!pending_range.empty()) {
          const int64_t base_end = (u == prev_url) ? prev_end : -1;
          if (!ParseByteRange(pending_range, base_end, &seg.range_from, &seg.range_to)) {
            FailWithCode(-11);
            return;
          }
          prev_url = u;
          prev_end = seg.range_to;
          pending_range.clear();
        }
        const std::string p_low = base::ToLowerASCII(u.path());
        if (p_low.ends_with(".m4s") || p_low.ends_with(".mp4") || p_low.ends_with(".m4a")) {
          stream_job_->is_fmp4 = true;
        } else if (p_low.ends_with(".mp3")) {
          stream_job_->is_mp3 = true;
        }
        segs.push_back(std::move(seg));
        if (segs.size() > 2000) { FailWithCode(-16); return; }
      }
    }
    if (segs.empty()) {
      FailWithCode(-11);
      return;
    }
    StartDownloadingSegments(std::move(segs));
  }

  void ParseDashAndDownload(const GURL& base_url, const std::string& xml) {
    const std::string xml_low = base::ToLowerASCII(xml);
    if (xml_low.find("contentprotection") != std::string::npos) {
      FailWithCode(-10);
      return;
    }
    if (xml_low.find("type=\"dynamic\"") != std::string::npos) {
      FailWithCode(-15);
      return;
    }
    // Locate audio AdaptationSet or Representation (audio/mp4 or audio/webm)
    size_t audio_pos = xml_low.find("mimetype=\"audio/");
    if (audio_pos == std::string::npos) {
      FailWithCode(-13);
      return;
    }
    size_t set_start = xml_low.rfind("<adaptationset", audio_pos);
    if (set_start == std::string::npos) set_start = audio_pos;
    size_t set_end = xml_low.find("</adaptationset>", audio_pos);
    if (set_end == std::string::npos) set_end = xml.size();
    std::string_view block = std::string_view(xml).substr(set_start, set_end - set_start);
    std::string block_low = base::ToLowerASCII(block);

    // Resolve optional <BaseURL> inside MPD or AdaptationSet
    GURL loc = base_url;
    auto apply_base = [&](std::string_view scope) {
      size_t bs = base::ToLowerASCII(scope).find("<baseurl");
      if (bs == std::string::npos) return;
      size_t gt = scope.find('>', bs);
      size_t be = base::ToLowerASCII(scope).find("</baseurl>", gt);
      if (gt != std::string::npos && be != std::string::npos) {
        std::string u(base::TrimWhitespaceASCII(scope.substr(gt + 1, be - gt - 1), base::TRIM_ALL));
        GURL r = loc.Resolve(u);
        if (r.is_valid() && r.SchemeIsHTTPOrHTTPS()) loc = r;
      }
    };
    apply_base(std::string_view(xml).substr(0, set_start));
    apply_base(block);

    std::vector<StreamSegment> segs;
    // Case 1: <SegmentList>
    if (block_low.find("<segmentlist") != std::string::npos) {
      size_t init_p = block_low.find("<initialization");
      if (init_p != std::string::npos) {
        size_t init_e = block.find('>', init_p);
        std::string su = ExtractXmlAttr(block.substr(init_p, init_e - init_p), "sourceURL");
        if (!su.empty()) {
          GURL u = loc.Resolve(su);
          if (u.is_valid()) segs.push_back({u, -1, -1});
        }
      }
      size_t sp = 0;
      while ((sp = block_low.find("<segmenturl", sp)) != std::string::npos) {
        size_t se = block.find('>', sp);
        if (se == std::string::npos) break;
        std::string mu = ExtractXmlAttr(block.substr(sp, se - sp), "media");
        if (!mu.empty()) {
          GURL u = loc.Resolve(mu);
          if (u.is_valid()) segs.push_back({u, -1, -1});
        }
        sp = se + 1;
        if (segs.size() > 2000) { FailWithCode(-16); return; }
      }
    } else if (block_low.find("<segmenttemplate") != std::string::npos) {
      // Case 2: <SegmentTemplate> with $Number$ / $Time$ / $RepresentationID$
      size_t tp = block_low.find("<segmenttemplate");
      size_t te = block.find('>', tp);
      std::string_view ttag = block.substr(tp, te - tp);
      std::string init_tpl = ExtractXmlAttr(ttag, "initialization");
      std::string media_tpl = ExtractXmlAttr(ttag, "media");
      int64_t start_num = 1;
      base::StringToInt64(ExtractXmlAttr(ttag, "startNumber"), &start_num);
      if (start_num < 0) start_num = 1;
      std::string rep_id;
      size_t rp = block_low.find("<representation");
      if (rp != std::string::npos) {
        size_t re = block.find('>', rp);
        rep_id = ExtractXmlAttr(block.substr(rp, re - rp), "id");
      }
      auto subst = [&](std::string tpl, int64_t num, int64_t time_val) {
        base::ReplaceSubstringsAfterOffset(&tpl, 0, "$RepresentationID$", rep_id);
        base::ReplaceSubstringsAfterOffset(&tpl, 0, "$Number$", base::NumberToString(num));
        base::ReplaceSubstringsAfterOffset(&tpl, 0, "$Time$", base::NumberToString(time_val));
        return loc.Resolve(tpl);
      };
      if (!init_tpl.empty()) {
        GURL u = subst(init_tpl, start_num, 0);
        if (u.is_valid()) segs.push_back({u, -1, -1});
      }
      if (!media_tpl.empty() && block_low.find("<segmenttimeline") != std::string::npos) {
        int64_t cur_t = 0;
        int64_t cur_n = start_num;
        size_t sp = block_low.find("<segmenttimeline");
        size_t sl_end = block_low.find("</segmenttimeline>", sp);
        if (sl_end == std::string::npos) sl_end = block.size();
        while ((sp = block_low.find("<s ", sp)) != std::string::npos && sp < sl_end) {
          size_t se = block.find('>', sp);
          if (se == std::string::npos || se > sl_end) break;
          std::string_view stag = block.substr(sp, se - sp);
          std::string t_s = ExtractXmlAttr(stag, "t");
          std::string d_s = ExtractXmlAttr(stag, "d");
          std::string r_s = ExtractXmlAttr(stag, "r");
          if (!t_s.empty()) base::StringToInt64(t_s, &cur_t);
          int64_t d = 0, r = 0;
          base::StringToInt64(d_s, &d);
          if (!r_s.empty()) base::StringToInt64(r_s, &r);
          if (d <= 0 || r < 0 || r > 2000) { FailWithCode(-11); return; }
          for (int64_t k = 0; k <= r; ++k) {
            GURL u = subst(media_tpl, cur_n++, cur_t);
            if (u.is_valid()) segs.push_back({u, -1, -1});
            cur_t += d;
            if (segs.size() > 2000) { FailWithCode(-16); return; }
          }
          sp = se + 1;
        }
      }
    } else if (loc != base_url) {
      // Case 3: Single-file audio <BaseURL>
      segs.push_back({loc, -1, -1});
    }

    if (segs.empty()) {
      FailWithCode(-11);
      return;
    }
    stream_job_->is_fmp4 = true;
    StartDownloadingSegments(std::move(segs));
  }

  void StartDownloadingSegments(std::vector<StreamSegment> segs) {
    if (!stream_job_) return;
    stream_job_->segments = std::move(segs);
    stream_job_->index = 0;
    stream_job_->total_bytes = 0;
    const uint64_t job_id = stream_job_->id;
    auto ui_runner = base::SingleThreadTaskRunner::GetCurrentDefault();
    base::ThreadPool::PostTaskAndReplyWithResult(
        FROM_HERE, {base::MayBlock(), base::TaskPriority::USER_VISIBLE},
        base::BindOnce([]() {
          base::FilePath dir;
          if (!base::CreateNewTempDirectory(FILE_PATH_LITERAL("KRStream-"), &dir)) {
            return base::FilePath();
          }
          return dir;
        }),
        base::BindOnce(&KrDlp::OnStreamTempDirReady, weak_.GetWeakPtr(), job_id));
  }

  void OnStreamTempDirReady(uint64_t job_id, base::FilePath temp_dir) {
    if (!stream_job_ || stream_job_->id != job_id) {
      if (!temp_dir.empty()) {
        base::ThreadPool::PostTask(
            FROM_HERE, {base::MayBlock(), base::TaskPriority::BEST_EFFORT},
            base::BindOnce(base::IgnoreResult(&base::DeletePathRecursively), temp_dir));
      }
      return;
    }
    if (temp_dir.empty()) {
      FailWithCode(-1);
      return;
    }
    stream_job_->temp_dir = temp_dir;
    FetchNextStreamSegment();
  }

  void FetchNextStreamSegment() {
    if (!stream_job_ || !web_contents()) return;
    if (stream_job_->index >= stream_job_->segments.size()) {
      FinishStreamAssembly();
      return;
    }
    const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    const size_t cur = stream_job_->index + 1;
    const size_t total = stream_job_->segments.size();
    message_ = (ru ? u"Скачиваю аудиопоток " : u"Downloading audio stream ") +
               base::NumberToString16(cur) + u"/" + base::NumberToString16(total) + u"…";
    NotifyOverlay("downloading", base::UTF16ToUTF8(message_));
    callbacks_.Notify();

    auto* profile = Profile::FromBrowserContext(web_contents()->GetBrowserContext());
    if (!profile) return;
    const auto& seg = stream_job_->segments[stream_job_->index];
    auto req = std::make_unique<network::ResourceRequest>();
    req->url = seg.url;
    req->method = "GET";
    req->credentials_mode = network::mojom::CredentialsMode::kInclude;
    req->redirect_mode = network::mojom::RedirectMode::kFollow;
    if (seg.range_from >= 0 && seg.range_to >= seg.range_from) {
      req->headers.SetHeader(
          "Range", "bytes=" + base::NumberToString(seg.range_from) + "-" +
                       base::NumberToString(seg.range_to));
    }
    if (stream_job_->page_url.is_valid() && stream_job_->page_url.SchemeIsHTTPOrHTTPS()) {
      req->referrer = stream_job_->page_url;
      req->request_initiator = url::Origin::Create(stream_job_->page_url);
      req->site_for_cookies = net::SiteForCookies::FromUrl(stream_job_->page_url);
    }
    static constexpr auto kTag = net::DefineNetworkTrafficAnnotation("kr_audio_stream_segment", R"(
      semantics {
        sender: "KRbrowser Media Hunter"
        description: "Downloads unencrypted HLS/DASH audio segments via profile network stack."
        trigger: "User-initiated HLS/DASH audio download."
        data: "None."
        destination: WEBSITE
      }
      policy {
        cookies_allowed: YES
        cookies_store: "user"
        setting: "User-initiated download."
        policy_exception_justification: "Direct user action."
      })");
    direct_loader_ = network::SimpleURLLoader::Create(std::move(req), kTag);
    direct_loader_->SetTimeoutDuration(base::Seconds(30));
    auto factory = profile->GetDefaultStoragePartition()
                       ->GetURLLoaderFactoryForBrowserProcess();
    direct_loader_->DownloadToString(
        factory.get(),
        base::BindOnce(&KrDlp::OnStreamSegmentLoaded, weak_.GetWeakPtr(),
                       stream_job_->id, stream_job_->index),
        32 * 1024 * 1024);
  }

  void OnStreamSegmentLoaded(uint64_t job_id,
                             size_t seg_idx,
                             std::optional<std::string> data) {
    direct_loader_.reset();
    if (!stream_job_ || stream_job_->id != job_id) return;
    if (!data || data->empty()) {
      FailWithCode(-16);
      return;
    }
    // Guard against encrypted fMP4 segments (DRM boxes)
    if (stream_job_->is_fmp4 && seg_idx <= 1) {
      std::string_view head(data->data(), std::min<size_t>(data->size(), 65536));
      if (ContainsBytes(head, "pssh") || ContainsBytes(head, "tenc") ||
          ContainsBytes(head, "sinf") || ContainsBytes(head, "encv") ||
          ContainsBytes(head, "enca")) {
        FailWithCode(-10);
        return;
      }
    }
    stream_job_->total_bytes += data->size();
    if (stream_job_->total_bytes > 256ULL * 1024 * 1024) {
      FailWithCode(-16);
      return;
    }
    const base::FilePath stitched_path = stream_job_->temp_dir.AppendASCII("stitched.bin");
    const bool first = (seg_idx == 0);
    base::ThreadPool::PostTaskAndReplyWithResult(
        FROM_HERE, {base::MayBlock(), base::TaskPriority::USER_VISIBLE},
        base::BindOnce(
            [](base::FilePath p, std::string chunk, bool is_first) {
              if (is_first) return base::WriteFile(p, chunk);
              return base::AppendToFile(p, chunk);
            },
            stitched_path, std::move(*data), first),
        base::BindOnce(&KrDlp::OnStreamSegmentWritten, weak_.GetWeakPtr(), job_id));
  }

  void OnStreamSegmentWritten(uint64_t job_id, bool ok) {
    if (!stream_job_ || stream_job_->id != job_id) return;
    if (!ok) {
      FailWithCode(-1);
      return;
    }
    stream_job_->index++;
    FetchNextStreamSegment();
  }

  void FinishStreamAssembly() {
    if (!stream_job_) return;
    const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    message_ = ru ? u"Собираю и проверяю MP3 (FFmpeg)…" : u"Assembling & verifying MP3 (FFmpeg)…";
    NotifyOverlay("downloading", base::UTF16ToUTF8(message_));
    callbacks_.Notify();

    base::FilePath exe_dir;
    if (!base::PathService::Get(base::DIR_EXE, &exe_dir)) {
      FailWithCode(-1);
      return;
    }
    base::FilePath ffmpeg = exe_dir.AppendASCII("Media").AppendASCII("ffmpeg.exe");
    base::FilePath temp_dir = stream_job_->temp_dir;
    base::FilePath out_dir = stream_job_->out_dir;
    std::u16string safe_name = stream_job_->safe_name;
    const bool is_mp3 = stream_job_->is_mp3;
    stream_job_.reset();

    auto shared = base::MakeRefCounted<SharedState>();
    active_state_ = shared;
    auto ui_runner = base::SingleThreadTaskRunner::GetCurrentDefault();
    base::ThreadPool::PostTask(
        FROM_HERE,
        {base::MayBlock(), base::WithBaseSyncPrimitives(), base::TaskPriority::USER_VISIBLE},
        base::BindOnce(&KrDlp::AssembleStreamWorker, weak_.GetWeakPtr(), ui_runner,
                       std::move(ffmpeg), std::move(temp_dir), std::move(out_dir),
                       std::move(safe_name), is_mp3, std::move(shared)));
  }

  static void AssembleStreamWorker(
      base::WeakPtr<KrDlp> self,
      scoped_refptr<base::SingleThreadTaskRunner> ui_runner,
      base::FilePath ffmpeg_exe,
      base::FilePath temp_dir,
      base::FilePath out_dir,
      std::u16string safe_name,
      bool is_mp3_hint,
      scoped_refptr<SharedState> state) {
    base::FilePath stitched = temp_dir.AppendASCII("stitched.bin");
    const SniffKind kind = SniffMediaFile(stitched);
    if (kind == SniffKind::kEmpty || kind == SniffKind::kHtmlOrJson) {
      base::DeletePathRecursively(temp_dir);
      ui_runner->PostTask(FROM_HERE, base::BindOnce(&KrDlp::OnFinished, self, state, -11));
      return;
    }
    if (kind == SniffKind::kEncrypted) {
      base::DeletePathRecursively(temp_dir);
      ui_runner->PostTask(FROM_HERE, base::BindOnce(&KrDlp::OnFinished, self, state, -10));
      return;
    }
    if (!base::PathExists(ffmpeg_exe)) {
      base::DeletePathRecursively(temp_dir);
      ui_runner->PostTask(FROM_HERE, base::BindOnce(&KrDlp::OnFinished, self, state, -4));
      return;
    }
    if (!base::CreateDirectory(out_dir)) {
      base::DeletePathRecursively(temp_dir);
      ui_runner->PostTask(FROM_HERE, base::BindOnce(&KrDlp::OnFinished, self, state, -1));
      return;
    }
    base::FilePath final_path = base::GetUniquePath(
        out_dir.Append(base::AsWString(safe_name) + L".mp3"));
    base::FilePath dest;
    if (final_path.empty() || !base::CreateTemporaryFileInDir(out_dir, &dest)) {
      base::DeletePathRecursively(temp_dir);
      ui_runner->PostTask(FROM_HERE, base::BindOnce(&KrDlp::OnFinished, self, state, -1));
      return;
    }
    const bool copy_mp3 = is_mp3_hint || kind == SniffKind::kMp3;
    auto make_cmd = [&](bool copy_only) {
      base::CommandLine cmd(ffmpeg_exe);
      cmd.AppendArg("-hide_banner");
      cmd.AppendArg("-loglevel");
      cmd.AppendArg("error");
      cmd.AppendArg("-y");
      cmd.AppendArg("-protocol_whitelist");
      cmd.AppendArg("file");
      cmd.AppendArg("-i");
      cmd.AppendArgPath(stitched);
      cmd.AppendArg("-map");
      cmd.AppendArg("0:a:0");
      cmd.AppendArg("-vn");
      cmd.AppendArg("-c:a");
      if (copy_only) {
        cmd.AppendArg("copy");
      } else {
        cmd.AppendArg("libmp3lame");
        cmd.AppendArg("-q:a");
        cmd.AppendArg("0");
      }
      cmd.AppendArg("-f");
      cmd.AppendArg("mp3");
      cmd.AppendArgPath(dest);
      return cmd;
    };
    int exit_code = RunFfmpegCommand(make_cmd(copy_mp3), state);
    if (exit_code != 0 && exit_code != -2 && copy_mp3) {
      base::DeleteFile(dest);
      exit_code = RunFfmpegCommand(make_cmd(false), state);
    }
    if (exit_code == 0 && !VerifyAudioDecodable(ffmpeg_exe, dest, state)) {
      exit_code = -14;
    }
    base::DeletePathRecursively(temp_dir);
    if (exit_code == 0 && !::MoveFileW(dest.value().c_str(), final_path.value().c_str())) {
      exit_code = -1;
    }
    if (exit_code != 0) base::DeleteFile(dest);
    if (exit_code == -1094995529) exit_code = -14;
    ui_runner->PostTask(FROM_HERE, base::BindOnce(&KrDlp::OnFinished, self, state, exit_code));
  }

  void FailWithCode(int code) {
    SetErrorMessage(HumanErrorMessage(code));
  }

  static std::u16string HumanErrorMessage(int code) {
    const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    if (code == -1094995529) code = -14;
    switch (code) {
      case -3:
        return ru ? u"Не найден модуль Media\\yt-dlp.exe." : u"Missing Media\\yt-dlp.exe.";
      case -4:
        return ru ? u"Не найден модуль Media\\ffmpeg.exe." : u"Missing Media\\ffmpeg.exe.";
      case -10:
        return ru ? u"Аудио защищено шифрованием сайта (HLS AES-128 / DRM) — скачать нельзя."
                  : u"Audio is protected by site encryption (HLS AES-128 / DRM).";
      case -11:
        return ru ? u"Сервер вернул страницу или ошибку вместо аудио (проверь вход или обнови страницу)."
                  : u"Server returned a webpage or error instead of audio.";
      case -12:
        return ru ? u"Получен неполный фрагмент потока — запусти трек заново и попробуй ещё раз."
                  : u"Received an incomplete media fragment — restart playback and retry.";
      case -13:
        return ru ? u"В выбранном источнике не найдена аудиодорожка."
                  : u"No audio track found in the selected source.";
      case -14:
        return ru ? u"Аудиофайл повреждён или зашифрован сайтом — FFmpeg не смог его декодировать."
                  : u"Audio data is corrupted or encrypted — FFmpeg could not decode it.";
      case -15:
        return ru ? u"Прямой эфир нельзя сохранить как аудиофайл."
                  : u"Live streams cannot be saved as an audio file.";
      case -16:
        return ru ? u"Не удалось загрузить сегменты аудиопотока (проверь сеть или VPN)."
                  : u"Failed to download audio stream segments (check network or VPN).";
      default:
        return ru ? u"Не удалось скачать медиа — сайт ограничил доступ или источник недоступен."
                  : u"Download failed — source unavailable or restricted by the site.";
    }
  }

  void StartUrl(const GURL& url, int mode) {
    if (busy() || !web_contents()) return;
    if (!url.is_valid() || !url.SchemeIsHTTPOrHTTPS() || url.has_username() || url.has_password())
      return;
    const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    base::FilePath exe_dir;
    if (!base::PathService::Get(base::DIR_EXE, &exe_dir)) return;
    base::FilePath media_dir = exe_dir.AppendASCII("Media");
    base::FilePath ytdlp = media_dir.AppendASCII("yt-dlp.exe");
    auto* profile = Profile::FromBrowserContext(web_contents()->GetBrowserContext());
    base::FilePath out_dir = DownloadPrefs::FromBrowserContext(profile)->DownloadPath();
    last_dir_ = out_dir;

    std::string proxy_arg;
    if (IsKillSwitchLocked(profile, &proxy_arg)) {
      SetErrorMessage(ru
          ? u"VPN заблокирован (Kill Switch). Переподключись или отключи VPN."
          : u"VPN is locked (Kill Switch). Reconnect or disconnect VPN first.");
      return;
    }

    base::CommandLine cmd(ytdlp);
    cmd.AppendArg("--ignore-config");
    cmd.AppendArg("--no-playlist");
    cmd.AppendArg("--no-part");
    cmd.AppendArg("--no-warnings");
    cmd.AppendArg("--ffmpeg-location");
    cmd.AppendArgPath(media_dir);
    if (web_contents() && web_contents()->GetLastCommittedURL().SchemeIsHTTPOrHTTPS()) {
      cmd.AppendArg("--referer");
      cmd.AppendArg(web_contents()->GetLastCommittedURL().spec());
    }
    if (!proxy_arg.empty()) {
      cmd.AppendArg("--proxy");
      cmd.AppendArg(proxy_arg);
    }
    if (mode == 4) {
      cmd.AppendArg("-f");
      cmd.AppendArg("ba/b");
      cmd.AppendArg("-x");
      cmd.AppendArg("--audio-format");
      cmd.AppendArg("mp3");
      cmd.AppendArg("--audio-quality");
      cmd.AppendArg("0");
    } else if (mode == 2) {
      cmd.AppendArg("-f");
      cmd.AppendArg("ba[ext=m4a]/ba/b");
      cmd.AppendArg("-x");
      cmd.AppendArg("--audio-format");
      cmd.AppendArg("m4a");
    } else if (mode == 1) {
      cmd.AppendArg("-f");
      cmd.AppendArg("bv*[height<=720][ext=mp4]+ba[ext=m4a]/b[height<=720][ext=mp4]/bv*[height<=720]+ba/b");
      cmd.AppendArg("--merge-output-format");
      cmd.AppendArg("mp4");
    } else {
      cmd.AppendArg("-f");
      cmd.AppendArg("bv*+ba[ext=m4a]/bv*+ba/b");
      cmd.AppendArg("-S");
      cmd.AppendArg("res,fps,vcodec:av01,vcodec:vp9,ext:mp4:m4a");
      cmd.AppendArg("--merge-output-format");
      cmd.AppendArg("mp4");
    }
    cmd.AppendArg("-P");
    cmd.AppendArgPath(out_dir);
    cmd.AppendArg("-o");
    cmd.AppendArg("%(title).120B [%(id)s].%(ext)s");
    cmd.AppendArg("--");
    cmd.AppendArg(url.spec());

    auto shared = base::MakeRefCounted<SharedState>();
    active_state_ = shared;
    last_audio_ = (mode == 2 || mode == 4);
    state_ = "downloading";
    message_ = last_audio_
                   ? (ru ? u"Скачиваю аудио (yt-dlp + FFmpeg)…" : u"Downloading audio (yt-dlp + FFmpeg)…")
                   : (ru ? u"Скачиваю видео (yt-dlp + FFmpeg)…" : u"Downloading video (yt-dlp + FFmpeg)…");
    NotifyOverlay("downloading", base::UTF16ToUTF8(message_));
    callbacks_.Notify();

    auto ui_runner = base::SingleThreadTaskRunner::GetCurrentDefault();
    base::ThreadPool::PostTask(
        FROM_HERE, {base::MayBlock(), base::WithBaseSyncPrimitives(), base::TaskPriority::USER_VISIBLE},
        base::BindOnce(&KrDlp::RunWorker, weak_.GetWeakPtr(), ui_runner,
                       std::move(cmd), std::move(proxy_arg), std::move(shared)));
  }

 private:
  struct SharedState : public base::RefCountedThreadSafe<SharedState> {
    base::Lock lock;
    base::win::ScopedHandle job;
    base::Process proc;
    bool cancelled = false;

    void KillAll() {
      base::AutoLock guard(lock);
      cancelled = true;
      if (job.is_valid()) {
        ::TerminateJobObject(job.get(), 1);
        job.Close();
      }
      if (proc.IsValid()) {
        proc.Terminate(1, false);
        proc.Close();
      }
    }

   private:
    friend class base::RefCountedThreadSafe<SharedState>;
    ~SharedState() { KillAll(); }
  };

  static void RunWorker(base::WeakPtr<KrDlp> self,
                        scoped_refptr<base::SingleThreadTaskRunner> ui_runner,
                        base::CommandLine cmd,
                        std::string proxy_arg,
                        scoped_refptr<SharedState> state) {
    if (!base::PathExists(cmd.GetProgram())) {
      ui_runner->PostTask(FROM_HERE, base::BindOnce(&KrDlp::OnFinished, self, state, -3));
      return;
    }
    base::win::ScopedHandle job(::CreateJobObjectW(nullptr, nullptr));
    if (job.is_valid()) {
      JOBOBJECT_EXTENDED_LIMIT_INFORMATION info = {};
      info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
      ::SetInformationJobObject(job.get(), JobObjectExtendedLimitInformation,
                                &info, sizeof(info));
    }
    base::LaunchOptions opts;
    opts.start_hidden = true;
    opts.environment[L"HTTP_PROXY"] = base::UTF8ToWide(proxy_arg);
    opts.environment[L"HTTPS_PROXY"] = base::UTF8ToWide(proxy_arg);
    opts.environment[L"ALL_PROXY"] = base::UTF8ToWide(proxy_arg);
    base::Process proc = base::LaunchProcess(cmd, opts);
    int exit_code = -1;
    if (proc.IsValid()) {
      if (job.is_valid()) {
        ::AssignProcessToJobObject(job.get(), proc.Handle());
      }
      {
        base::AutoLock guard(state->lock);
        if (state->cancelled) {
          if (job.is_valid()) ::TerminateJobObject(job.get(), 1);
          proc.Terminate(1, false);
          ui_runner->PostTask(FROM_HERE, base::BindOnce(&KrDlp::OnFinished, self, state, -2));
          return;
        }
        state->job = std::move(job);
        state->proc = proc.Duplicate();
      }
      proc.WaitForExit(&exit_code);
      {
        base::AutoLock guard(state->lock);
        if (state->job.is_valid()) {
          ::TerminateJobObject(state->job.get(), 0);
          state->job.Close();
        }
        if (state->proc.IsValid()) state->proc.Close();
        if (state->cancelled) exit_code = -2;
      }
    }
    ui_runner->PostTask(FROM_HERE, base::BindOnce(&KrDlp::OnFinished, self, state, exit_code));
  }

  void OnFinished(scoped_refptr<SharedState> finished_state, int exit_code) {
    if (active_state_.get() != finished_state.get()) {
      return;
    }
    active_state_.reset();
    const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    if (exit_code == 0) {
      state_ = "done";
      message_ = last_audio_
                     ? (ru ? u"Готово! Аудио сохранено в Загрузки." : u"Done! Audio saved to Downloads.")
                     : (ru ? u"Готово! Видео сохранено в Загрузки." : u"Done! Video saved to Downloads.");
      NotifyOverlay("done", base::UTF16ToUTF8(message_));
    } else if (exit_code == -2) {
      state_.clear();
      message_.clear();
      NotifyOverlay("idle", "");
    } else {
      state_ = "error";
      message_ = HumanErrorMessage(exit_code);
      NotifyOverlay("error", base::UTF16ToUTF8(message_));
    }
    callbacks_.Notify();
  }

  static constexpr char kOverlayScript[] = R"KRMO(KR_MEDIA_OVERLAY_JS)KRMO";
  static constexpr char kSmartLayoutScript[] = R"KRSL(KR_SMART_LAYOUT_JS)KRSL";

  void InjectSmartLayout(content::RenderFrameHost* frame) {
    if (!frame || !frame->IsActive() || !web_contents()) return;
    auto* profile = Profile::FromBrowserContext(web_contents()->GetBrowserContext());
    std::string mode = "auto";
    if (profile && profile->GetPrefs() &&
        profile->GetPrefs()->FindPreference("kr.smart_layout")) {
      mode = profile->GetPrefs()->GetString("kr.smart_layout");
    }
    if (mode != "auto" && mode != "hint") return;
    const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    std::string script = "(";
    script += kSmartLayoutScript;
    script += ")(\"";
    script += mode;
    script += "\",";
    script += (ru ? "true" : "false");
    script += ")";
    frame->ExecuteJavaScriptInIsolatedWorld(
        base::UTF8ToUTF16(script), base::NullCallback(),
        ISOLATED_WORLD_ID_CHROME_INTERNAL);
  }

  void OnKrMediaChanged() {
    if (!web_contents()) return;
    auto* frame = web_contents()->GetPrimaryMainFrame();
    if (!frame || !frame->IsActive() ||
        !frame->GetLastCommittedURL().SchemeIsHTTPOrHTTPS()) {
      return;
    }
    auto* media = KrMedia::FromWebContents(web_contents());
    if (!media || media->items().empty()) return;
    InjectOverlay(frame);
    PushMediaFeed(frame);
  }

  void PushMediaFeed(content::RenderFrameHost* frame) {
    if (!frame || !frame->IsActive() || !web_contents()) return;
    auto* media = KrMedia::FromWebContents(web_contents());
    if (!media) return;
    base::ListValue arr;
    int count = 0;
    for (const auto& item : media->items()) {
      if (++count > 32) break;
      base::DictValue o;
      o.Set("url", item.url.spec());
      o.Set("mime", item.mime);
      o.Set("stream", item.stream);
      o.Set("isAudio", item.is_audio);
      o.Set("bytes", static_cast<double>(item.body_bytes));
      o.Set("partial", item.is_partial);
      o.Set("ts", static_cast<double>(item.seen_ms));
      arr.Append(std::move(o));
    }
    auto json = base::WriteJson(arr);
    if (!json) return;
    std::string script = "globalThis.__krMediaFeed&&globalThis.__krMediaFeed(" + *json + ")";
    frame->ExecuteJavaScriptInIsolatedWorld(
        base::UTF8ToUTF16(script), base::NullCallback(),
        ISOLATED_WORLD_ID_CHROME_INTERNAL);
  }

  void InjectOverlay(content::RenderFrameHost* frame) {
    if (!frame || !frame->IsActive()) return;
    if (overlay_nonce_.empty()) {
      overlay_nonce_ = base::Uuid::GenerateRandomV4().AsLowercaseString();
    }
    const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    std::string script = "(";
    script += kOverlayScript;
    script += ")(\"";
    script += overlay_nonce_;
    script += "\",";
    script += (ru ? "true" : "false");
    script += ")";
    frame->ExecuteJavaScriptInIsolatedWorld(
        base::UTF8ToUTF16(script), base::NullCallback(),
        ISOLATED_WORLD_ID_CHROME_INTERNAL);
    PushMediaFeed(frame);
  }

  void NotifyOverlay(const std::string& st, const std::string& msg) {
    if (!web_contents() || overlay_nonce_.empty()) return;
    auto* frame = web_contents()->GetPrimaryMainFrame();
    if (!frame || !frame->IsActive()) return;
    auto s_json = base::WriteJson(base::Value(st));
    auto m_json = base::WriteJson(base::Value(msg));
    if (!s_json || !m_json) return;
    std::string script = "globalThis.__krMediaOverlayStatus&&globalThis.__krMediaOverlayStatus(" +
                         *s_json + "," + *m_json + ")";
    frame->ExecuteJavaScriptInIsolatedWorld(
        base::UTF8ToUTF16(script), base::NullCallback(),
        ISOLATED_WORLD_ID_CHROME_INTERNAL);
  }

  std::string overlay_nonce_;
  std::string state_;
  std::u16string message_;
  bool last_audio_ = false;
  uint64_t stream_seq_ = 0;
  base::FilePath last_dir_;
  std::unique_ptr<network::SimpleURLLoader> direct_loader_;
  std::unique_ptr<StreamJob> stream_job_;
  scoped_refptr<SharedState> active_state_;
  base::CallbackListSubscription media_sub_;
  base::RepeatingClosureList callbacks_;
  base::WeakPtrFactory<KrDlp> weak_{this};
};
