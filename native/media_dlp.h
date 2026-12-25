#include "base/base_paths.h"
#include "base/command_line.h"
#include "base/files/file_path.h"
#include "base/files/file_util.h"
#include "base/path_service.h"
#include "base/process/launch.h"
#include "base/process/process.h"
#include "base/synchronization/lock.h"
#include "base/task/thread_pool.h"
#include "chrome/browser/download/download_prefs.h"
#include "chrome/browser/platform_util.h"
// KR_DLP_CLASS
class KrDlp final : public content::WebContentsObserver,
                    public content::WebContentsUserData<KrDlp> {
 public:
  inline static constexpr int kUserDataKey = 0;
  explicit KrDlp(content::WebContents* tab)
      : content::WebContentsObserver(tab), content::WebContentsUserData<KrDlp>(*tab) {}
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
        "youtube.com", "youtu.be", "rutube.ru", "vk.com", "vk.ru",
        "vkvideo.ru", "twitch.tv", "dzen.ru", "ok.ru", "vimeo.com",
        "dailymotion.com", "tiktok.com", "coub.com", "bilibili.com", "kick.com"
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
    if (!busy()) {
      state_.clear();
      message_.clear();
    }
    callbacks_.Notify();
  }

  void Cancel() {
    base::AutoLock guard(proc_lock_);
    if (active_proc_.IsValid()) {
      active_proc_.Terminate(1, false);
      active_proc_.Close();
    }
    cancelled_ = true;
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

  // mode: 0 = best MP4, 1 = 720p MP4, 2 = audio M4A
  void Start(int mode) {
    if (busy() || !web_contents()) return;
    const GURL url = web_contents()->GetLastCommittedURL();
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
      const auto* pmode = pdict.FindString("mode");
      const auto* pserver = pdict.FindString("server");
      if (pmode && *pmode == "fixed_servers" && pserver && !pserver->empty()) {
        proxy_arg = *pserver;
      }
    }

    base::CommandLine cmd(ytdlp);
    cmd.AppendArg("--no-playlist");
    cmd.AppendArg("--no-part");
    cmd.AppendArg("--no-warnings");
    cmd.AppendArg("--ffmpeg-location");
    cmd.AppendArgPath(media_dir);
    if (!proxy_arg.empty()) {
      cmd.AppendArg("--proxy");
      cmd.AppendArg(proxy_arg);
    }
    if (mode == 2) {
      cmd.AppendArg("-f");
      cmd.AppendArg("ba[ext=m4a]/ba");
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
      cmd.AppendArg("bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]/bv*+ba/b");
      cmd.AppendArg("--merge-output-format");
      cmd.AppendArg("mp4");
    }
    cmd.AppendArg("-P");
    cmd.AppendArgPath(out_dir);
    cmd.AppendArg("-o");
    cmd.AppendArg("%(title).120B [%(id)s].%(ext)s");
    cmd.AppendArg("--");
    cmd.AppendArg(url.spec());

    {
      base::AutoLock guard(proc_lock_);
      cancelled_ = false;
    }
    state_ = "downloading";
    message_ = ru ? u"Скачиваю видео (yt-dlp + FFmpeg)…" : u"Downloading video (yt-dlp + FFmpeg)…";
    callbacks_.Notify();

    auto ui_runner = base::SingleThreadTaskRunner::GetCurrentDefault();
    base::ThreadPool::PostTask(
        FROM_HERE, {base::MayBlock(), base::WithBaseSyncPrimitives(), base::TaskPriority::USER_VISIBLE},
        base::BindOnce(&KrDlp::RunWorker, weak_.GetWeakPtr(), ui_runner, std::move(cmd),
                       &proc_lock_, &active_proc_, &cancelled_));
  }

 private:
  static void RunWorker(base::WeakPtr<KrDlp> self,
                        scoped_refptr<base::SingleThreadTaskRunner> ui_runner,
                        base::CommandLine cmd,
                        base::Lock* lock,
                        base::Process* proc_slot,
                        bool* cancelled_flag) {
    base::LaunchOptions opts;
    opts.start_hidden = true;
    if (!base::PathExists(cmd.GetProgram())) {
      ui_runner->PostTask(FROM_HERE, base::BindOnce(&KrDlp::OnFinished, self, -3));
      return;
    }
    base::Process proc = base::LaunchProcess(cmd, opts);
    int exit_code = -1;
    if (proc.IsValid()) {
      {
        base::AutoLock guard(*lock);
        if (*cancelled_flag) {
          proc.Terminate(1, false);
          ui_runner->PostTask(FROM_HERE, base::BindOnce(&KrDlp::OnFinished, self, -2));
          return;
        }
        *proc_slot = proc.Duplicate();
      }
      proc.WaitForExit(&exit_code);
      {
        base::AutoLock guard(*lock);
        if (proc_slot->IsValid()) proc_slot->Close();
        if (*cancelled_flag) exit_code = -2;
      }
    }
    ui_runner->PostTask(FROM_HERE, base::BindOnce(&KrDlp::OnFinished, self, exit_code));
  }

  void OnFinished(int exit_code) {
    const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    if (exit_code == 0) {
      state_ = "done";
      message_ = ru ? u"Готово! Видео сохранено в Загрузки." : u"Done! Video saved to Downloads.";
    } else if (exit_code == -2) {
      state_.clear();
      message_.clear();
    } else if (exit_code == -3) {
      state_ = "error";
      message_ = ru ? u"Не найден модуль Media\\yt-dlp.exe" : u"Missing Media\\yt-dlp.exe";
    } else {
      state_ = "error";
      message_ = ru ? u"Не удалось скачать (код " + base::NumberToString16(exit_code) + u"). Проверь доступность видео."
                    : u"Download failed (exit " + base::NumberToString16(exit_code) + u").";
    }
    callbacks_.Notify();
  }

  std::string state_;
  std::u16string message_;
  base::FilePath last_dir_;
  base::Lock proc_lock_;
  base::Process active_proc_;
  bool cancelled_ = false;
  base::RepeatingClosureList callbacks_;
  base::WeakPtrFactory<KrDlp> weak_{this};
};
