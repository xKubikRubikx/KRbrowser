#include "base/base64.h"
#include "content/public/browser/weak_document_ptr.h"
#include "base/command_line.h"
#include "base/environment.h"
#include "base/files/file_path.h"
#include "base/files/file_util.h"
#include "base/json/json_reader.h"
#include "base/json/json_writer.h"
#include "base/no_destructor.h"
#include "base/path_service.h"
#include "base/process/launch.h"
#include "base/process/process.h"
#include "base/rand_util.h"
#include "base/strings/escape.h"
#include "base/strings/string_number_conversions.h"
#include "base/task/thread_pool.h"
#include "base/threading/platform_thread.h"
// KR_VOT_CLASS
class KrLiveTranslateHost final {
 public:
  static KrLiveTranslateHost* GetInstance() {
    static base::NoDestructor<KrLiveTranslateHost> instance;
    return instance.get();
  }

  base::CallbackListSubscription Subscribe(base::RepeatingClosure cb) {
    return callbacks_.Add(std::move(cb));
  }

  const std::string& state() const { return state_; }
  int download_pct() const { return download_pct_; }
  const std::u16string& status_text() const { return status_text_; }
  content::WebContents* active_tab() const { return active_tab_.get(); }
  bool is_running() const {
    return state_ == "starting" || state_ == "downloading" ||
           state_ == "listening" || state_ == "translating";
  }

  void SetActiveTab(content::WebContents* tab, bool is_dock = false, bool force = false) {
    if (!force && !is_dock && pinned_to_dock_ && active_tab_) {
      return;
    }
    if (active_tab_ == tab) {
      if (force) {
        pinned_to_dock_ = is_dock;
        if (active_tab_ && is_running()) PushCurrentToActiveTab();
      }
      return;
    }
    if (active_tab_ && is_running()) {
      RunOnTab(active_tab_, "stop", base::DictValue(), base::DoNothing());
    }
    active_tab_ = tab;
    pinned_to_dock_ = is_dock;
    if (active_tab_ && is_running()) {
      PushCurrentToActiveTab();
      callbacks_.Notify();
    }
  }

  void OnTabDestroyed(content::WebContents* tab) {
    if (active_tab_ == tab) {
      active_tab_ = nullptr;
      pinned_to_dock_ = false;
    }
  }

  void ToggleForTab(content::WebContents* tab, bool is_dock = false) {
    if (!tab) return;
    if (is_running()) {
      if (active_tab_ == tab) {
        Stop(tab);
      } else {
        SetActiveTab(tab, is_dock, /*force=*/true);
      }
      return;
    }
    Start(tab, is_dock);
  }

  void OpenOverlaySettings(content::WebContents* tab) {
    if (!tab || !is_running()) return;
    RunOnTab(tab, "open-settings", base::DictValue(), base::DoNothing());
  }

  void Start(content::WebContents* tab, bool is_dock = false) {
    if (!tab) return;
    const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    StopInternal(false);
    active_tab_ = tab;
    pinned_to_dock_ = is_dock;
    state_ = "starting";
    download_pct_ = 0;
    status_text_ = ru ? u"Запуск KR Live Translate…" : u"Starting KR Live Translate…";
    error_text_.clear();
    last_payload_ = base::DictValue();
    last_payload_.Set("state", state_);
    last_payload_.Set("statusText", base::UTF16ToUTF8(status_text_));
    last_payload_.Set("downloadPct", 0);
    callbacks_.Notify();
    PushCurrentToActiveTab();

    // Generate per-session random auth token
    uint8_t rnd[16];
    base::RandBytes(rnd);
    token_ = base::HexEncode(rnd);
    int threads = 4;
    if (auto* p = PrefsForTab(tab)) {
      if (p->FindPreference("kr.video_translate")) {
        threads = std::clamp(p->GetDict("kr.video_translate").FindInt("threads").value_or(4), 1, 8);
      }
    }

    struct LaunchResult {
      base::Process proc;
      base::FilePath port_file;
      int port = 0;
      std::string error;
    };

    const std::string token = token_;
    const uint32_t parent_pid = static_cast<uint32_t>(base::GetCurrentProcId());
    const uint64_t launch_gen = ++generation_;

    base::ThreadPool::PostTaskAndReplyWithResult(
        FROM_HERE, {base::MayBlock(), base::TaskPriority::USER_VISIBLE},
        base::BindOnce([](std::string tok, uint32_t ppid, int thr, bool is_ru) -> LaunchResult {
          LaunchResult res;
          base::FilePath exe_dir;
          base::PathService::Get(base::DIR_EXE, &exe_dir);
          base::FilePath temp_dir;
          base::GetTempDir(&temp_dir);
          res.port_file = temp_dir.AppendASCII("kr_live_translate_" + tok.substr(0, 12) + ".json");
          base::DeleteFile(res.port_file);

          // Resolve local runtime (packaged LiveTranslate or local user/dev installation)
          base::FilePath exe_path;
          base::FilePath work_dir;
          bool is_standalone_exe = false;

          auto env = base::Environment::Create();
          std::string local_app = env->GetVar("LOCALAPPDATA").value_or("");
          std::string custom_root = env->GetVar("KR_LIVE_TRANSLATE_DIR").value_or("");

          std::vector<std::pair<base::FilePath, base::FilePath>> py_candidates;
          base::FilePath bundled_exe = exe_dir.AppendASCII("LiveTranslate").AppendASCII("kr-live-translate.exe");
          if (base::PathExists(bundled_exe)) {
            exe_path = bundled_exe;
            work_dir = exe_dir.AppendASCII("LiveTranslate");
            is_standalone_exe = true;
          } else {
            if (!custom_root.empty()) {
              base::FilePath cr = base::FilePath::FromUTF8Unsafe(custom_root);
              py_candidates.push_back({cr.AppendASCII(".venv").AppendASCII("Scripts").AppendASCII("pythonw.exe"), cr});
              py_candidates.push_back({cr.AppendASCII("python").AppendASCII("pythonw.exe"), cr});
            }
            base::FilePath pkg_dir = exe_dir.AppendASCII("LiveTranslate");
            py_candidates.push_back({pkg_dir.AppendASCII("python").AppendASCII("pythonw.exe"), pkg_dir});
            if (!local_app.empty()) {
              base::FilePath udir = base::FilePath::FromUTF8Unsafe(local_app)
                                        .AppendASCII("KRbrowser")
                                        .AppendASCII("LiveTranslate");
              py_candidates.push_back({udir.AppendASCII(".venv").AppendASCII("Scripts").AppendASCII("pythonw.exe"), udir});
              py_candidates.push_back({udir.AppendASCII("python").AppendASCII("pythonw.exe"), udir});
            }
            base::FilePath dev_dir(FILE_PATH_LITERAL("D:\\Project\\KRLiveTranslate"));
            py_candidates.push_back({dev_dir.AppendASCII(".venv").AppendASCII("Scripts").AppendASCII("pythonw.exe"), dev_dir});

            for (const auto& cand : py_candidates) {
              if (base::PathExists(cand.first)) {
                exe_path = cand.first;
                work_dir = cand.second;
                break;
              }
            }
          }

          // On clean user machines without Python, run one-time on-demand embeddable runtime setup
          if (exe_path.empty() && !local_app.empty()) {
            base::FilePath setup_ps1 = exe_dir.AppendASCII("LiveTranslate").AppendASCII("setup_runtime.ps1");
            if (base::PathExists(setup_ps1)) {
              base::FilePath target_py_dir = base::FilePath::FromUTF8Unsafe(local_app)
                                                 .AppendASCII("KRbrowser")
                                                 .AppendASCII("LiveTranslate")
                                                 .AppendASCII("python");
              base::CommandLine scmd(base::FilePath(FILE_PATH_LITERAL("powershell.exe")));
              scmd.AppendArg("-NoProfile");
              scmd.AppendArg("-ExecutionPolicy");
              scmd.AppendArg("Bypass");
              scmd.AppendArg("-File");
              scmd.AppendArgPath(setup_ps1);
              scmd.AppendArg("-TargetDir");
              scmd.AppendArgPath(target_py_dir);
              base::LaunchOptions sopts;
              sopts.start_hidden = true;
              base::Process sproc = base::LaunchProcess(scmd, sopts);
              int exit_code = -1;
              if (sproc.IsValid() && sproc.WaitForExitWithTimeout(base::Seconds(180), &exit_code) && exit_code == 0) {
                base::FilePath installed_pyw = target_py_dir.AppendASCII("pythonw.exe");
                if (base::PathExists(installed_pyw)) {
                  exe_path = installed_pyw;
                  work_dir = exe_dir.AppendASCII("LiveTranslate");
                }
              }
            }
          }

          if (exe_path.empty()) {
            res.error = is_ru
                ? "Не удалось подготовить локальный движок KR Live Translate (нужен интернет при первом запуске)."
                : "Failed to prepare KR Live Translate runtime (internet required on first launch).";
            return res;
          }

          base::CommandLine cmd(exe_path);
          if (!is_standalone_exe) {
            cmd.AppendArg("-m");
            cmd.AppendArg("krlive.service");
          }
          cmd.AppendArg("--port");
          cmd.AppendArg("0");
          cmd.AppendArg("--port-file");
          cmd.AppendArgPath(res.port_file);
          cmd.AppendArg("--token");
          cmd.AppendArg(tok);
          cmd.AppendArg("--parent-pid");
          cmd.AppendArg(base::NumberToString(ppid));
          cmd.AppendArg("--lang");
          cmd.AppendArg("en");
          cmd.AppendArg("--threads");
          cmd.AppendArg(base::NumberToString(thr));
          cmd.AppendArg("--autostart");

          base::LaunchOptions opts;
          opts.start_hidden = true;
          opts.current_directory = work_dir;
          base::FilePath pkg_lt = exe_dir.AppendASCII("LiveTranslate");
          if (base::PathExists(pkg_lt.AppendASCII("krlive"))) {
            opts.environment[FILE_PATH_LITERAL("PYTHONPATH")] = pkg_lt.value();
          }
          if (base::PathExists(pkg_lt.AppendASCII("bin").AppendASCII("tinyasr.dll"))) {
            opts.environment[FILE_PATH_LITERAL("KR_LIVE_BIN_DIR")] =
                pkg_lt.AppendASCII("bin").value();
          }

          res.proc = base::LaunchProcess(cmd, opts);
          if (!res.proc.IsValid()) {
            res.error = is_ru ? "Не удалось запустить локальный сервис субтитров."
                              : "Failed to launch local subtitles service.";
            return res;
          }

          // Wait up to 8s for service to bind localhost port and write port_file
          for (int i = 0; i < 80; ++i) {
            std::string raw;
            if (base::ReadFileToString(res.port_file, &raw) && !raw.empty()) {
              auto parsed = base::JSONReader::Read(raw, base::JSON_PARSE_RFC);
              if (parsed && parsed->is_dict()) {
                int p = parsed->GetDict().FindInt("port").value_or(0);
                if (p > 0 && p < 65536) {
                  res.port = p;
                  return res;
                }
              }
            }
            if (!res.proc.IsRunning()) {
              res.error = is_ru ? "Сервис KR Live Translate завершился при запуске."
                                : "KR Live Translate service exited during startup.";
              return res;
            }
            base::PlatformThread::Sleep(base::Milliseconds(100));
          }
          res.error = is_ru ? "Таймаут запуска сервиса KR Live Translate."
                            : "KR Live Translate service startup timed out.";
          res.proc.Terminate(0, false);
          return res;
        }, token, parent_pid, threads, ru),
        base::BindOnce([](uint64_t gen, LaunchResult res) {
          auto* self = KrLiveTranslateHost::GetInstance();
          if (gen != self->generation_) {
            if (res.proc.IsValid()) res.proc.Terminate(0, false);
            if (!res.port_file.empty()) {
              base::ThreadPool::PostTask(FROM_HERE, {base::MayBlock()},
                                         base::BindOnce(base::IgnoreResult(&base::DeleteFile), res.port_file));
            }
            return;
          }
          self->port_file_ = res.port_file;
          if (!res.error.empty() || res.port <= 0) {
            self->state_ = "error";
            self->error_text_ = res.error;
            self->status_text_ = base::UTF8ToUTF16(res.error);
            self->last_payload_.Set("state", "error");
            self->last_payload_.Set("error", res.error);
            self->callbacks_.Notify();
            self->PushCurrentToActiveTab();
            return;
          }
          self->proc_ = std::move(res.proc);
          self->port_ = res.port;
          self->StartPolling();
        }, launch_gen));
  }

  void Stop(content::WebContents* tab = nullptr) {
    if (tab && active_tab_ != tab) {
      RunOnTab(tab, "stop", base::DictValue(), base::DoNothing());
    }
    StopInternal(true);
  }

  static base::DictValue ReadPrefsDict(PrefService* p) {
    base::DictValue out;
    const base::DictValue* cur = (p && p->FindPreference("kr.video_translate"))
                                     ? &p->GetDict("kr.video_translate")
                                     : nullptr;
    auto get_str = [&](const char* k, const char* fb) -> std::string {
      if (cur) {
        if (const auto* s = cur->FindString(k); s && !s->empty()) return *s;
      }
      return fb;
    };
    auto get_int = [&](const char* k, int fb, int lo, int hi) -> int {
      int v = cur ? cur->FindInt(k).value_or(fb) : fb;
      return std::clamp(v, lo, hi);
    };
    auto get_dbl = [&](const char* k, double fb, double lo, double hi) -> double {
      double v = cur ? cur->FindDouble(k).value_or(fb) : fb;
      return std::clamp(v, lo, hi);
    };
    auto get_bool = [&](const char* k, bool fb) -> bool {
      return cur ? cur->FindBool(k).value_or(fb) : fb;
    };

    out.Set("fontSize", get_int("fontSize", 22, 14, 36));
    out.Set("textColor", get_str("textColor", "#eef6fb"));
    out.Set("bgColor", get_str("bgColor", "#0d1219"));
    out.Set("bgOpacity", get_int("bgOpacity", 78, 0, 95));
    out.Set("position", get_str("position", "bottom"));
    out.Set("widthPct", get_int("widthPct", 72, 40, 95));
    out.Set("maxLines", get_int("maxLines", 2, 1, 4));
    out.Set("showOriginal", get_bool("showOriginal", false));
    out.Set("draggable", get_bool("draggable", true));
    out.Set("posX", get_dbl("posX", 50.0, 8.0, 92.0));
    out.Set("posY", get_dbl("posY", 86.0, 8.0, 92.0));
    out.Set("autoHideSec", get_int("autoHideSec", 8, 0, 60));
    out.Set("threads", get_int("threads", 4, 1, 8));
    return out;
  }

 private:
  friend class KrVideoTranslate;
  friend class base::NoDestructor<KrLiveTranslateHost>;
  KrLiveTranslateHost() = default;
  ~KrLiveTranslateHost() { StopInternal(false); }

  static constexpr char kVoiceScript[] = R"KRVOICE(KR_VOICE_JS)KRVOICE";
  static constexpr char kPageScript[] = R"KRVOT(KR_VOT_SCRIPT)KRVOT";

  static PrefService* PrefsForTab(content::WebContents* tab) {
    if (!tab) return nullptr;
    auto* profile = Profile::FromBrowserContext(tab->GetBrowserContext());
    return profile && !profile->IsOffTheRecord() ? profile->GetPrefs() : nullptr;
  }

  static void RunOnTab(content::WebContents* tab,
                       const std::string& action,
                       base::DictValue payload,
                       content::RenderFrameHost::JavaScriptResultCallback cb,
                       content::RenderFrameHost* target = nullptr) {
    if (!tab) return;
    auto* frame = target ? target : tab->GetPrimaryMainFrame();
    if (!frame) return;
    const GURL& u = frame->GetLastCommittedURL();
    if (!u.SchemeIsHTTPOrHTTPS() && !u.SchemeIsFile()) return;
    auto arg = base::WriteJson(payload);
    if (!arg) return;
    const bool control = action=="menu" || action=="watch" || action=="voice" || action=="halt";
    const char* script = control ? kVoiceScript : kPageScript;
    if (action=="watch") script="(a,p)=>globalThis.__krVoicePanel?.(a,p)||{cancel:true}";
    frame->ExecuteJavaScriptInIsolatedWorld(
        base::UTF8ToUTF16(base::StrCat({"(", script, ")('", action, "',", *arg, ")"})),
        std::move(cb), ISOLATED_WORLD_ID_CHROME_INTERNAL);
  }

  void StopInternal(bool notify) {
    ++generation_;
    poll_timer_.Stop();
    poll_loader_.reset();
    if (active_tab_) {
      RunOnTab(active_tab_, "stop", base::DictValue(), base::DoNothing());
    }

    // Send graceful HTTP POST /stop?exit=1 so models unload cleanly
    if (port_ > 0 && active_tab_) {
      auto* profile = Profile::FromBrowserContext(active_tab_->GetBrowserContext());
      if (profile) {
        auto req = std::make_unique<network::ResourceRequest>();
        req->url = GURL("http://127.0.0.1:" + base::NumberToString(port_) + "/stop?exit=1");
        req->method = "POST";
        req->credentials_mode = network::mojom::CredentialsMode::kOmit;
        req->headers.SetHeader("X-KR-Token", token_);
        static constexpr net::NetworkTrafficAnnotationTag traffic =
            net::DefineNetworkTrafficAnnotation("kr_live_translate_stop", R"(
              semantics {
                sender: "KRbrowser Live Translate"
                description: "Stops the local localhost subtitle service and unloads local models."
                trigger: "User stops KR Live Translate."
                data: "Session auth token only."
                destination: LOCAL
              }
              policy {
                cookies_allowed: NO
                setting: "Controlled by KR Live Translate toolbar button."
                policy_exception_justification: "Localhost IPC only."
              })");
        stop_loader_ = network::SimpleURLLoader::Create(std::move(req), traffic);
        stop_loader_->AttachStringForUpload("{}", "application/json");
        stop_loader_->SetTimeoutDuration(base::Seconds(2));
        auto factory = profile->GetDefaultStoragePartition()->GetURLLoaderFactoryForBrowserProcess();
        stop_loader_->DownloadToString(factory.get(), base::DoNothing(), 4096);
      }
    }

    // Guarantee zero leftover background processes after graceful window
    if (proc_.IsValid()) {
      base::Process old_proc = std::move(proc_);
      base::FilePath old_pf = port_file_;
      base::ThreadPool::PostDelayedTask(
          FROM_HERE, {base::MayBlock()},
          base::BindOnce([](base::Process p, base::FilePath pf) {
            if (p.IsValid() && p.IsRunning()) {
              p.Terminate(0, false);
            }
            if (!pf.empty()) base::DeleteFile(pf);
          }, std::move(old_proc), old_pf),
          base::Milliseconds(1800));
    } else if (!port_file_.empty()) {
      base::FilePath old_pf = port_file_;
      base::ThreadPool::PostTask(FROM_HERE, {base::MayBlock()},
                                 base::BindOnce(base::IgnoreResult(&base::DeleteFile), old_pf));
    }

    port_ = 0;
    port_file_.clear();
    token_.clear();
    pinned_to_dock_ = false;
    state_ = "off";
    download_pct_ = 0;
    status_text_.clear();
    error_text_.clear();
    if (notify) callbacks_.Notify();
  }

  void StartPolling() {
    poll_timer_.Start(FROM_HERE, base::Milliseconds(220),
                      base::BindRepeating(&KrLiveTranslateHost::PollOnce, base::Unretained(this)));
    PollOnce();
  }

  void PollOnce() {
    if (!is_running() || port_ <= 0 || poll_loader_ || !active_tab_) return;
    auto* profile = Profile::FromBrowserContext(active_tab_->GetBrowserContext());
    if (!profile) return;
    auto req = std::make_unique<network::ResourceRequest>();
    req->url = GURL("http://127.0.0.1:" + base::NumberToString(port_) + "/state");
    req->method = "GET";
    req->credentials_mode = network::mojom::CredentialsMode::kOmit;
    req->load_flags = net::LOAD_DISABLE_CACHE;
    req->headers.SetHeader("X-KR-Token", token_);
    static constexpr net::NetworkTrafficAnnotationTag traffic =
        net::DefineNetworkTrafficAnnotation("kr_live_translate_poll", R"(
          semantics {
            sender: "KRbrowser Live Translate"
            description: "Polls local localhost subtitle service for live translated captions."
            trigger: "KR Live Translate is active."
            data: "Session auth token only."
            destination: LOCAL
          }
          policy {
            cookies_allowed: NO
            setting: "Controlled by KR Live Translate toolbar button."
            policy_exception_justification: "Localhost IPC only."
          })");
    poll_loader_ = network::SimpleURLLoader::Create(std::move(req), traffic);
    poll_loader_->SetTimeoutDuration(base::Seconds(2));
    auto factory = profile->GetDefaultStoragePartition()->GetURLLoaderFactoryForBrowserProcess();
    const uint64_t gen = generation_;
    poll_loader_->DownloadToString(
        factory.get(),
        base::BindOnce(&KrLiveTranslateHost::OnPollReply, base::Unretained(this), gen),
        256 * 1024);
  }

  void OnPollReply(uint64_t gen, std::optional<std::string> body) {
    poll_loader_.reset();
    if (gen != generation_ || !is_running()) return;
    if (!body) {
      if (proc_.IsValid() && !proc_.IsRunning()) {
        const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
        state_ = "error";
        error_text_ = ru ? "Локальный сервис субтитров остановился." : "Local subtitles service stopped.";
        status_text_ = base::UTF8ToUTF16(error_text_);
        last_payload_.Set("state", "error");
        last_payload_.Set("error", error_text_);
        poll_timer_.Stop();
        callbacks_.Notify();
        PushCurrentToActiveTab();
      }
      return;
    }
    auto parsed = base::JSONReader::Read(*body, base::JSON_PARSE_RFC);
    if (!parsed || !parsed->is_dict()) return;
    const auto& d = parsed->GetDict();
    const std::string new_state = d.FindString("state") ? *d.FindString("state") : state_;
    const int new_pct = d.FindInt("downloadPct").value_or(0);
    const std::string new_st = d.FindString("statusText") ? *d.FindString("statusText") : "";
    const bool changed = (new_state != state_) || (new_pct != download_pct_);
    state_ = new_state;
    download_pct_ = new_pct;
    status_text_ = base::UTF8ToUTF16(new_st);
    if (const auto* err = d.FindString("error")) error_text_ = *err;
    last_payload_ = d.Clone();
    if (changed) callbacks_.Notify();
    PushCurrentToActiveTab();
  }

  void PushCurrentToActiveTab() {
    if (!active_tab_) return;
    base::DictValue msg = last_payload_.Clone();
    msg.Set("ru", base::i18n::GetConfiguredLocale().starts_with("ru"));
    msg.Set("prefs", ReadPrefsDict(PrefsForTab(active_tab_)));
    const uint64_t gen = generation_;
    RunOnTab(active_tab_, "render", std::move(msg),
             base::BindOnce(&KrLiveTranslateHost::OnOverlayFeedback, base::Unretained(this), gen));
  }

  void OnOverlayFeedback(uint64_t gen, base::Value res) {
    if (gen != generation_ || !res.is_dict()) return;
    const auto& d = res.GetDict();
    if (const auto* dirty = d.FindDict("dirtyPrefs")) {
      if (auto* p = PrefsForTab(active_tab_)) {
        if (p->FindPreference("kr.video_translate") &&
            p->FindPreference("kr.video_translate")->IsUserModifiable()) {
          base::DictValue merged = ReadPrefsDict(p);
          for (const auto [k, v] : *dirty) {
            merged.Set(k, v.Clone());
          }
          p->SetDict("kr.video_translate", std::move(merged));
        }
      }
    }
    if (d.FindBool("stopRequested").value_or(false)) {
      Stop(active_tab_);
    }
  }

  base::RepeatingClosureList callbacks_;
  raw_ptr<content::WebContents> active_tab_ = nullptr;
  bool pinned_to_dock_ = false;
  base::Process proc_;
  base::FilePath port_file_;
  int port_ = 0;
  std::string token_;
  uint64_t generation_ = 0;
  std::string state_ = "off";
  int download_pct_ = 0;
  std::u16string status_text_;
  std::string error_text_;
  base::DictValue last_payload_;
  base::RepeatingTimer poll_timer_;
  std::unique_ptr<network::SimpleURLLoader> poll_loader_;
  std::unique_ptr<network::SimpleURLLoader> stop_loader_;
};

class KrVideoTranslate final : public content::WebContentsObserver,
                               public content::WebContentsUserData<KrVideoTranslate> {
 public:
  inline static constexpr int kUserDataKey = 0;

  explicit KrVideoTranslate(content::WebContents* tab)
      : content::WebContentsObserver(tab), content::WebContentsUserData<KrVideoTranslate>(*tab) {
    host_sub_ = KrLiveTranslateHost::GetInstance()->Subscribe(
        base::BindRepeating(&KrVideoTranslate::OnHostChanged, base::Unretained(this)));
  }
  ~KrVideoTranslate() override = default;

  base::CallbackListSubscription Subscribe(base::RepeatingClosure cb) {
    return callbacks_.Add(std::move(cb));
  }

  bool can_translate_page() const {
    if (!web_contents()) return false;
    const GURL& u = web_contents()->GetLastCommittedURL();
    return u.is_valid() && (u.SchemeIsHTTPOrHTTPS() || u.SchemeIsFile());
  }

  void SetIsDock(bool v) { is_dock_ = v; }
  bool is_dock() const { return is_dock_; }
  bool active() const { return KrLiveTranslateHost::GetInstance()->is_running(); }
  bool active_on_this_tab() const {
    auto* h = KrLiveTranslateHost::GetInstance();
    return h->is_running() && h->active_tab() == web_contents();
  }
  std::string tab_state() const {
    auto* h = KrLiveTranslateHost::GetInstance();
    return h->active_tab() == web_contents() ? h->state() : std::string("off");
  }
  const std::string& state() const { return KrLiveTranslateHost::GetInstance()->state(); }
  int download_pct() const { return KrLiveTranslateHost::GetInstance()->download_pct(); }
  const std::u16string& status() const { return KrLiveTranslateHost::GetInstance()->status_text(); }

  void Toggle() {
    KrLiveTranslateHost::GetInstance()->ToggleForTab(web_contents(), is_dock_);
  }

  void StopTranslation() {
    KrLiveTranslateHost::GetInstance()->Stop(web_contents());
  }

  void OpenOverlaySettings() {
    KrLiveTranslateHost::GetInstance()->OpenOverlaySettings(web_contents());
  }

  void NotifyActivated() {
    if (can_translate_page()) {
      KrLiveTranslateHost::GetInstance()->SetActiveTab(web_contents(), is_dock_, /*force=*/false);
    }
  }

  void PrimaryPageChanged(content::Page&) override {
    ResetVoice();
    callbacks_.Notify();
    auto* h = KrLiveTranslateHost::GetInstance();
    if (h->is_running() && h->active_tab() == web_contents() && can_translate_page()) {
      h->SetActiveTab(web_contents(), is_dock_, /*force=*/true);
    }
  }

  void WebContentsDestroyed() override {
    ResetVoice();
    KrLiveTranslateHost::GetInstance()->OnTabDestroyed(web_contents());
  }

KR_VOICE_METHODS
  void OnHostChanged() { callbacks_.Notify(); }

  bool is_dock_ = false;
  base::CallbackListSubscription host_sub_;
  base::RepeatingClosureList callbacks_;
  base::WeakPtrFactory<KrVideoTranslate> weak_voice_{this};
};
