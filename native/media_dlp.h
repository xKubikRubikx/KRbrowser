#include <windows.h>

#include "base/base_paths.h"
#include "base/command_line.h"
#include "base/files/file_path.h"
#include "base/files/file_util.h"
#include "base/memory/ref_counted.h"
#include "base/path_service.h"
#include "base/process/launch.h"
#include "base/process/process.h"
#include "base/strings/escape.h"
#include "base/strings/string_number_conversions.h"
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
        if (!item.stream.empty()) return true;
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
      // Zero-overhead on non-video pages: only inject media pill up front on video hosts
      // (MediaStartedPlaying still injects on any site the moment a <video> starts playing).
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
        target.has_username() || target.has_password() || target.spec().size() > 2048) {
      return;
    }
    if (mode == 6 && IsSuno() && source_frame->HasTransientUserActivation()) {
      StartSuno(target);
      return;
    }
    if (mode == 6) return;
    if (direct && mode == 3) {
      web_contents()->SaveFrameWithHeaders(target, content::Referrer(),
                                           std::string(), std::u16string(),
                                           source_frame, true);
      const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
      NotifyOverlay("done", ru ? "Сохраняется в Загрузки" : "Saving to Downloads");
      return;
    }
    if (direct && mode == 5) {
      StartDirectMp3(target, title);
      return;
    }
    StartUrl(target, mode);
  }

  void WebContentsDestroyed() override { Cancel(); }

  void Cancel() {
    direct_loader_.reset();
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
    if (out.size() > 90) out.resize(90);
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
    return false;
  }

  // mode: 0 = best MP4, 1 = 720p MP4, 2 = audio M4A, 4 = audio MP3
  void Start(int mode) {
    if (!web_contents()) return;
    const GURL& page_url = web_contents()->GetLastCommittedURL();
    if (mode == 4 && IsSuno()) return StartSuno(page_url);
    // On list/dashboard pages (e.g. Suno /create, AI music lists) where KrMedia already
    // caught a direct audio/video file, convert the top caught file directly via Chromium + FFmpeg.
    if (mode == 4 && !IsSingleMediaPage(page_url)) {
      if (auto* media = KrMedia::FromWebContents(web_contents())) {
        for (const auto& item : media->items()) {
          if (item.stream.empty()) {
            StartDirectMp3(item.url, base::UTF16ToUTF8(web_contents()->GetTitle()));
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
    direct_loader_.reset();
    state_ = "error";
    message_ = base::i18n::GetConfiguredLocale().starts_with("ru")
        ? u"Открой публичный трек Suno. Если сервис недоступен, попробуй позже."
        : u"Open a public Suno song. If the service is unavailable, try later.";
    NotifyOverlay("error", base::UTF16ToUTF8(message_));
    callbacks_.Notify();
  }

  void StartSuno(const GURL& song) {
    if (busy() || !IsSuno()) return;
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
                         last_dir_, SanitizeTrackFilename(title, GURL(link)), false, true),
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
    if (!data) return SunoError();
    if (title.empty()) {
      const auto* page = data->FindString("pageUrl");
      const auto* name = data->FindString("title");
      if (!page || *page != link) return SunoError();
      SunoRequest(link, name && !name->empty() ? *name : "Suno", "");
    } else {
      const auto* token = data->FindString("token");
      if (!token || !base::Uuid::ParseCaseInsensitive(*token).is_valid()) return SunoError();
      SunoRequest(link, title, *token);
    }
  }


  void StartDirectMp3(const GURL& target, const std::string& title_utf8) {
    if (busy() || !web_contents()) return;
    if (!target.is_valid() || !target.SchemeIsHTTPOrHTTPS() ||
        target.has_username() || target.has_password()) {
      return;
    }
    const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    auto* profile = Profile::FromBrowserContext(web_contents()->GetBrowserContext());
    if (!profile) return;
    last_dir_ = DownloadPrefs::FromBrowserContext(profile)->DownloadPath();
    last_audio_ = true;
    state_ = "downloading";
    message_ = ru ? u"Скачиваю и конвертирую в MP3…" : u"Downloading & converting to MP3…";
    NotifyOverlay("downloading", base::UTF16ToUTF8(message_));
    callbacks_.Notify();

    const GURL page_url = web_contents()->GetLastCommittedURL();
    auto req = std::make_unique<network::ResourceRequest>();
    req->url = target;
    req->method = "GET";
    req->credentials_mode = network::mojom::CredentialsMode::kInclude;
    req->redirect_mode = network::mojom::RedirectMode::kFollow;
    if (page_url.is_valid() && page_url.SchemeIsHTTPOrHTTPS()) {
      req->referrer = page_url;
      req->request_initiator = url::Origin::Create(page_url);
      req->site_for_cookies = net::SiteForCookies::FromUrl(page_url);
    }
    static constexpr net::NetworkTrafficAnnotationTag kTag =
        net::DefineNetworkTrafficAnnotation("kr_media_direct_mp3", R"(
          semantics {
            sender: "KRbrowser Media Hunter"
            description: "Downloads user-selected audio track via profile network stack for local FFmpeg MP3 conversion."
            trigger: "Explicit click on Download MP3 button by the user."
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
    const bool already_mp3 = base::ToLowerASCII(target.path()).ends_with(".mp3");
    direct_loader_->DownloadToTempFile(
        factory.get(),
        base::BindOnce(&KrDlp::OnDirectMp3Downloaded, weak_.GetWeakPtr(),
                       last_dir_, safe_name, already_mp3, false),
        256 * 1024 * 1024);
  }

  void OnDirectMp3Downloaded(base::FilePath out_dir,
                             std::u16string safe_name,
                             bool already_mp3,
                             bool verify_mp3,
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
      state_ = "error";
      message_ = ru ? u"Не удалось загрузить аудиофайл." : u"Failed to download audio file.";
      NotifyOverlay("error", base::UTF16ToUTF8(message_));
      callbacks_.Notify();
      return;
    }
    base::FilePath exe_dir;
    if (!base::PathService::Get(base::DIR_EXE, &exe_dir)) {
      state_ = "error";
      message_ = ru ? u"Ошибка пути программы." : u"Executable path error.";
      NotifyOverlay("error", base::UTF16ToUTF8(message_));
      callbacks_.Notify();
      return;
    }
    base::FilePath ffmpeg = exe_dir.AppendASCII("Media").AppendASCII("ffmpeg.exe");
    auto shared = base::MakeRefCounted<SharedState>();
    active_state_ = shared;
    auto ui_runner = base::SingleThreadTaskRunner::GetCurrentDefault();
    base::ThreadPool::PostTask(
        FROM_HERE,
        {base::MayBlock(), base::WithBaseSyncPrimitives(), base::TaskPriority::USER_VISIBLE},
        base::BindOnce(&KrDlp::ConvertTempToMp3Worker, weak_.GetWeakPtr(), ui_runner,
                       std::move(ffmpeg), std::move(temp_path), std::move(out_dir),
                       std::move(safe_name), already_mp3, verify_mp3, std::move(shared)));
  }

  static void ConvertTempToMp3Worker(
      base::WeakPtr<KrDlp> self,
      scoped_refptr<base::SingleThreadTaskRunner> ui_runner,
      base::FilePath ffmpeg_exe,
      base::FilePath temp_path,
      base::FilePath out_dir,
      std::u16string safe_name,
      bool already_mp3,
      bool verify_mp3,
      scoped_refptr<SharedState> state) {
    if (!base::CreateDirectory(out_dir)) {
      base::DeleteFile(temp_path);
      ui_runner->PostTask(FROM_HERE, base::BindOnce(&KrDlp::OnFinished, self, state, -1));
      return;
    }
    base::FilePath dest = base::GetUniquePath(
        out_dir.Append(base::AsWString(safe_name) + L".mp3"));
    if (dest.empty()) {
      base::DeleteFile(temp_path);
      ui_runner->PostTask(FROM_HERE, base::BindOnce(&KrDlp::OnFinished, self, state, -1));
      return;
    }
    if (already_mp3) {
      bool moved = base::Move(temp_path, dest);
      if (!moved) {
        moved = base::CopyFile(temp_path, dest);
        base::DeleteFile(temp_path);
      }
      ui_runner->PostTask(
          FROM_HERE, base::BindOnce(&KrDlp::OnFinished, self, state, moved ? 0 : -1));
      return;
    }
    if (!base::PathExists(ffmpeg_exe)) {
      base::DeleteFile(temp_path);
      ui_runner->PostTask(FROM_HERE, base::BindOnce(&KrDlp::OnFinished, self, state, -4));
      return;
    }
    // Only expose the final MP3 once FFmpeg completes. Never overwrite a competing download.
    const auto final_path = dest;
    if (!base::CreateTemporaryFileInDir(out_dir, &dest)) {
      base::DeleteFile(temp_path);
      ui_runner->PostTask(FROM_HERE, base::BindOnce(&KrDlp::OnFinished, self, state, -1));
      return;
    }
    base::CommandLine cmd(ffmpeg_exe);
    cmd.AppendArg("-hide_banner");
    cmd.AppendArg("-loglevel");
    cmd.AppendArg("error");
    cmd.AppendArg("-y");
    if (verify_mp3) {
      cmd.AppendArg("-f");
      cmd.AppendArg("mp3");
      cmd.AppendArg("-protocol_whitelist");
      cmd.AppendArg("file");
    }
    cmd.AppendArg("-i");
    cmd.AppendArgPath(temp_path);
    cmd.AppendArg("-vn");
    cmd.AppendArg("-c:a");
    if (verify_mp3) {
      cmd.AppendArg("copy");
    } else {
      cmd.AppendArg("libmp3lame");
      cmd.AppendArg("-q:a");
      cmd.AppendArg("0");
    }
    cmd.AppendArg("-f");
    cmd.AppendArg("mp3");
    cmd.AppendArgPath(dest);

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
    int exit_code = -1;
    if (proc.IsValid()) {
      if (job.is_valid()) ::AssignProcessToJobObject(job.get(), proc.Handle());
      {
        base::AutoLock guard(state->lock);
        if (state->cancelled) {
          if (job.is_valid()) ::TerminateJobObject(job.get(), 1);
          proc.Terminate(1, false);
          base::DeleteFile(temp_path);
          base::DeleteFile(dest);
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
    base::DeleteFile(temp_path);
    if (exit_code == 0 && !::MoveFileW(dest.value().c_str(), final_path.value().c_str())) {
      exit_code = -1;
    }
    if (exit_code != 0) base::DeleteFile(dest);
    ui_runner->PostTask(FROM_HERE, base::BindOnce(&KrDlp::OnFinished, self, state, exit_code));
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
    if (profile && profile->GetPrefs()) {
      const auto& pdict = profile->GetPrefs()->GetDict("proxy");
      const bool kr_vpn = pdict.FindBool("kr_enabled").value_or(false);
      const auto* pmode = pdict.FindString("mode");
      const auto* pserver = pdict.FindString("server");
      if (kr_vpn && pserver && *pserver == "https://127.0.0.1:1") {
        // Respect VPN Kill Switch: never spawn direct download when locked.
        state_ = "error";
        message_ = ru ? u"VPN заблокирован (Kill Switch). Переподключись или отключи VPN."
                      : u"VPN is locked (Kill Switch). Reconnect or disconnect VPN first.";
        NotifyOverlay("error", base::UTF16ToUTF8(message_));
        callbacks_.Notify();
        return;
      }
      if (pmode && *pmode == "fixed_servers" && pserver && !pserver->empty()) {
        proxy_arg = *pserver;
      }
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
      // Prioritize highest available resolution (4K/8K/1440p/1080p + 60fps),
      // preferring MP4/M4A at the same resolution so 4K VP9/AV1 is never downgraded to 1080p H.264.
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
  // Ref-counted process tree ownership: safe even if the tab closes mid-download,
  // and Job Object ensures yt-dlp + PyInstaller child + ffmpeg all exit together.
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
    } else if (exit_code == -4) {
      state_ = "error";
      message_ = ru ? u"Не найден Media\\ffmpeg.exe" : u"Missing Media\\ffmpeg.exe";
      NotifyOverlay("error", base::UTF16ToUTF8(message_));
    } else if (exit_code == -3) {
      state_ = "error";
      message_ = ru ? u"Не найден модуль Media\\yt-dlp.exe" : u"Missing Media\\yt-dlp.exe";
      NotifyOverlay("error", base::UTF16ToUTF8(message_));
    } else {
      state_ = "error";
      message_ = ru ? u"Не удалось скачать (код " + base::NumberToString16(exit_code) + u"). Проверь доступность медиа."
                    : u"Download failed (exit " + base::NumberToString16(exit_code) + u").";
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
      if (++count > 24) break;
      base::DictValue o;
      o.Set("url", item.url.spec());
      o.Set("mime", item.mime);
      o.Set("stream", item.stream);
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
  base::FilePath last_dir_;
  std::unique_ptr<network::SimpleURLLoader> direct_loader_;
  scoped_refptr<SharedState> active_state_;
  base::CallbackListSubscription media_sub_;
  base::RepeatingClosureList callbacks_;
  base::WeakPtrFactory<KrDlp> weak_{this};
};
