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
  const std::string& mode() const { return mode_; }
  const std::string& voice_path() const { return voice_path_; }
  bool voice_speaking() const { return voice_speaking_; }
  bool voice_engine_active() const {
    return is_running() && (mode_ == "voice" || mode_ == "both");
  }
  int download_pct() const { return download_pct_; }
  const std::u16string& status_text() const { return status_text_; }
  content::WebContents* active_tab() const { return active_tab_.get(); }
  bool is_running() const {
    return state_ == "starting" || state_ == "downloading" ||
           state_ == "listening" || state_ == "translating";
  }

  // Fast, zero-process disk check so KR Translate menu knows whether local GigaEdge
  // voiceover is ready immediately or needs one-time user download consent.
  static bool AreLocalVoiceModelsReady() {
    auto env = base::Environment::Create();
    std::string local_app = env->GetVar("LOCALAPPDATA").value_or("");
    std::string custom_bin = env->GetVar("KR_LIVE_VOICE_BIN_DIR").value_or("");
    std::string custom_mod = env->GetVar("KR_LIVE_VOICE_MODELS_DIR").value_or("");
    base::FilePath exe_dir;
    base::PathService::Get(base::DIR_EXE, &exe_dir);

    auto has_bin = [](const base::FilePath& d) {
      return !d.empty() &&
             base::PathExists(d.AppendASCII("audiocpp_server.exe")) &&
             base::PathExists(d.AppendASCII("ggml.dll"));
    };
    auto has_model = [](const base::FilePath& d) {
      if (d.empty()) return false;
      auto f16 = d.AppendASCII("gigaedge-tts-f16.gguf");
      auto f32 = d.AppendASCII("gigaedge-tts-f32.gguf");
      std::optional<int64_t> sz;
      if (base::PathExists(f16)) {
        sz = base::GetFileSize(f16);
        if (sz && *sz > 180000000) return true;
      }
      if (base::PathExists(f32)) {
        sz = base::GetFileSize(f32);
        if (sz && *sz > 270000000) return true;
      }
      return false;
    };

    bool bin_ok = false;
    if (!custom_bin.empty()) {
      bin_ok = has_bin(base::FilePath::FromUTF8Unsafe(custom_bin));
    } else {
      if (!local_app.empty() &&
          has_bin(base::FilePath::FromUTF8Unsafe(local_app)
                      .AppendASCII("KRbrowser").AppendASCII("LiveTranslate").AppendASCII("voice_bin")))
        bin_ok = true;
      if (!bin_ok && has_bin(exe_dir.AppendASCII("LiveTranslate").AppendASCII("voice_bin")))
        bin_ok = true;
      if (!bin_ok && has_bin(base::FilePath(FILE_PATH_LITERAL("D:\\Project\\KRLiveVoice\\bin\\vulkan"))))
        bin_ok = true;
    }
    if (!bin_ok) return false;

    if (!custom_mod.empty()) {
      return has_model(base::FilePath::FromUTF8Unsafe(custom_mod));
    }
    if (!local_app.empty() &&
        has_model(base::FilePath::FromUTF8Unsafe(local_app)
                      .AppendASCII("KRbrowser").AppendASCII("LiveTranslate")
                      .AppendASCII("models").AppendASCII("GigaEdge-TTS-GGUF")))
      return true;
    if (has_model(exe_dir.AppendASCII("LiveTranslate").AppendASCII("models").AppendASCII("GigaEdge-TTS-GGUF")))
      return true;
    if (has_model(base::FilePath(FILE_PATH_LITERAL("D:\\Project\\KRLiveVoice\\models\\GigaEdge-TTS-GGUF"))))
      return true;
    return false;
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
      if (voice_engine_active()) {
        active_tab_ = nullptr;
        StopInternal(true);
      } else {
        active_tab_ = nullptr;
        pinned_to_dock_ = false;
      }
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
    StartWithOptions(tab, is_dock, "subtitles", "male", 1.0, 0.15, false, true, false);
  }

  void StartWithOptions(content::WebContents* tab,
                        bool is_dock,
                        const std::string& mode,
                        const std::string& voice_gender,
                        double voice_vol,
                        double duck_vol,
                        bool use_system_duck,
                        bool allow_download,
                        bool has_subtitles) {
    if (!tab) return;
    const std::string clean_mode =
        (mode == "voice" || mode == "both") ? mode : "subtitles";
    const std::string clean_gender =
        (voice_gender == "female") ? "female" : "male";
    const double clean_vvol = std::clamp(voice_vol, 0.0, 1.5);
    const double clean_dvol = std::clamp(duck_vol, 0.0, 1.0);

    // If service is already running on this tab and reachable, hot-switch mode/config!
    if (is_running() && active_tab_ == tab && port_ > 0) {
      const bool old_subs = (mode_ == "subtitles" || mode_ == "both");
      const bool new_subs = (clean_mode == "subtitles" || clean_mode == "both");
      mode_ = clean_mode;
      voice_gender_ = clean_gender;
      base::DictValue cfg;
      cfg.Set("mode", mode_);
      cfg.Set("voiceGender", voice_gender_);
      cfg.Set("voiceVol", clean_vvol);
      cfg.Set("duckVol", clean_dvol);
      cfg.Set("useSystemDuck", use_system_duck);
      cfg.Set("allowDownload", allow_download);
      PostLocalJson("/config", std::move(cfg));
      if (old_subs && !new_subs) {
        RunOnTab(tab, "stop", base::DictValue(), base::DoNothing());
      } else if (new_subs) {
        PushCurrentToActiveTab();
      }
      callbacks_.Notify();
      return;
    }

    const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    StopInternal(false);
    active_tab_ = tab;
    pinned_to_dock_ = is_dock;
    mode_ = clean_mode;
    voice_gender_ = clean_gender;
    voice_path_ = "idle";
    voice_speaking_ = false;
    state_ = "starting";
    download_pct_ = 0;
    status_text_ = (mode_ == "subtitles")
        ? (ru ? u"Запуск локальных субтитров…" : u"Starting local captions…")
        : (ru ? u"Запуск локальной озвучки…" : u"Starting local voiceover…");
    error_text_.clear();
    last_payload_ = base::DictValue();
    last_payload_.Set("state", state_);
    last_payload_.Set("mode", mode_);
    last_payload_.Set("statusText", base::UTF16ToUTF8(status_text_));
    last_payload_.Set("downloadPct", 0);
    callbacks_.Notify();
    if (mode_ != "voice") PushCurrentToActiveTab();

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
        base::BindOnce([](std::string tok, uint32_t ppid, int thr, bool is_ru,
                          std::string m, std::string vg, double vv, double dv,
                          bool sduck, bool allow_dl, bool has_subs) -> LaunchResult {
          LaunchResult res;
          base::FilePath exe_dir;
          base::PathService::Get(base::DIR_EXE, &exe_dir);
          base::FilePath temp_dir;
          base::GetTempDir(&temp_dir);
          res.port_file = temp_dir.AppendASCII("kr_live_translate_" + tok.substr(0, 12) + ".json");
          base::DeleteFile(res.port_file);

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

          if (exe_path.empty() && !local_app.empty() && allow_dl) {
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
                ? "Не удалось подготовить локальный движок KR Translate (нужен интернет при первом запуске)."
                : "Failed to prepare KR Translate local runtime (internet required on first launch).";
            return res;
          }

          base::CommandLine cmd(exe_path);
          base::FilePath pkg_lt = exe_dir.AppendASCII("LiveTranslate");
          base::FilePath run_script = pkg_lt.AppendASCII("run_service.py");
          if (!is_standalone_exe) {
            if (base::PathExists(run_script)) {
              cmd.AppendArgPath(run_script);
            } else {
              cmd.AppendArg("-m");
              cmd.AppendArg("krlive.service");
            }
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
          cmd.AppendArg("--mode");
          cmd.AppendArg(m);
          cmd.AppendArg("--voice-gender");
          cmd.AppendArg(vg);
          cmd.AppendArg("--voice-vol");
          cmd.AppendArg(base::NumberToString(vv));
          cmd.AppendArg("--duck-vol");
          cmd.AppendArg(base::NumberToString(dv));
          if (sduck) cmd.AppendArg("--system-duck");
          if (!allow_dl) cmd.AppendArg("--no-download");
          if (has_subs) cmd.AppendArg("--has-subtitles");
          cmd.AppendArg("--autostart");

          base::LaunchOptions opts;
          opts.start_hidden = true;
          if (base::PathExists(pkg_lt.AppendASCII("krlive"))) {
            opts.current_directory = pkg_lt;
            opts.environment[FILE_PATH_LITERAL("PYTHONPATH")] = pkg_lt.value();
          } else {
            opts.current_directory = work_dir;
          }
          if (base::PathExists(pkg_lt.AppendASCII("bin").AppendASCII("tinyasr.dll"))) {
            opts.environment[FILE_PATH_LITERAL("KR_LIVE_BIN_DIR")] =
                pkg_lt.AppendASCII("bin").value();
          }

          res.proc = base::LaunchProcess(cmd, opts);
          if (!res.proc.IsValid()) {
            res.error = is_ru ? "Не удалось запустить локальный сервис перевода."
                              : "Failed to launch local translation service.";
            return res;
          }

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
              res.error = is_ru ? "Локальный сервис KR Translate завершился при запуске."
                                : "KR Translate local service exited during startup.";
              return res;
            }
            base::PlatformThread::Sleep(base::Milliseconds(100));
          }
          res.error = is_ru ? "Таймаут запуска сервиса KR Translate."
                            : "KR Translate service startup timed out.";
          res.proc.Terminate(0, false);
          return res;
        }, token, parent_pid, threads, ru, mode_, voice_gender_,
           clean_vvol, clean_dvol, use_system_duck, allow_download, has_subtitles),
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
            if (self->mode_ != "voice") self->PushCurrentToActiveTab();
            return;
          }
          self->proc_ = std::move(res.proc);
          self->port_ = res.port;
          if (self->pending_sub_load_) {
            self->PostLocalJson("/subtitles/load", std::move(*self->pending_sub_load_));
            self->pending_sub_load_.reset();
          }
          self->StartPolling();
        }, launch_gen));
  }

  void UpdateLocalConfig(base::DictValue cfg) {
    if (const auto* g = cfg.FindString("voiceGender")) {
      voice_gender_ = (*g == "female") ? "female" : "male";
    }
    if (port_ > 0 && is_running()) {
      PostLocalJson("/config", std::move(cfg));
    }
  }

  void PushSubtitlesLoad(base::DictValue payload) {
    if (port_ > 0 && is_running()) {
      PostLocalJson("/subtitles/load", std::move(payload));
    } else if (is_running()) {
      pending_sub_load_ = std::move(payload);
    }
  }

  void PushSubtitlesClear() {
    pending_sub_load_.reset();
    if (port_ > 0 && is_running()) {
      PostLocalJson("/subtitles/clear", base::DictValue());
    }
  }

  void PushSubtitlesTick(base::DictValue payload) {
    if (port_ > 0 && is_running() && voice_engine_active()) {
      PostLocalJson("/subtitles/tick", std::move(payload));
    }
  }

  void FlushLocalVoice() {
    if (port_ > 0 && is_running() && voice_engine_active()) {
      PostLocalJson("/voice/flush", base::DictValue());
    }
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
    std::string eng = get_str("voiceEngine", "auto");
    if (eng != "auto" && eng != "cloud" && eng != "local") eng = "auto";
    out.Set("voiceEngine", eng);
    std::string gen = get_str("voiceGender", "male");
    if (gen != "male" && gen != "female") gen = "male";
    out.Set("voiceGender", gen);
    out.Set("voiceVol", get_int("voiceVol", 100, 0, 150));
    out.Set("duckVol", get_int("duckVol", 15, 0, 100));
    return out;
  }

  static void MergePrefsDict(PrefService* p, const base::DictValue& patch) {
    if (!p || !p->FindPreference("kr.video_translate") ||
        !p->FindPreference("kr.video_translate")->IsUserModifiable())
      return;
    base::DictValue merged = ReadPrefsDict(p);
    if (const auto* eng = patch.FindString("voiceEngine");
        eng && (*eng == "auto" || *eng == "cloud" || *eng == "local"))
      merged.Set("voiceEngine", *eng);
    if (const auto* gen = patch.FindString("voiceGender");
        gen && (*gen == "male" || *gen == "female"))
      merged.Set("voiceGender", *gen);
    if (auto vv = patch.FindInt("voiceVol"))
      merged.Set("voiceVol", std::clamp(*vv, 0, 150));
    if (auto dv = patch.FindInt("duckVol"))
      merged.Set("duckVol", std::clamp(*dv, 0, 100));
    p->SetDict("kr.video_translate", std::move(merged));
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

  void PostLocalJson(const std::string& path, base::DictValue body) {
    if (port_ <= 0 || !active_tab_) return;
    auto* profile = Profile::FromBrowserContext(active_tab_->GetBrowserContext());
    if (!profile) return;
    auto json = base::WriteJson(body);
    if (!json) return;
    auto req = std::make_unique<network::ResourceRequest>();
    req->url = GURL("http://127.0.0.1:" + base::NumberToString(port_) + path);
    req->method = "POST";
    req->credentials_mode = network::mojom::CredentialsMode::kOmit;
    req->load_flags = net::LOAD_DISABLE_CACHE;
    req->headers.SetHeader("X-KR-Token", token_);
    static constexpr net::NetworkTrafficAnnotationTag traffic =
        net::DefineNetworkTrafficAnnotation("kr_live_translate_cmd", R"(
          semantics {
            sender: "KRbrowser Live Translate"
            description: "Sends local control or subtitle sync updates to localhost KR Translate service."
            trigger: "User operates KR Translate."
            data: "Session auth token and local playback state or subtitle text."
            destination: LOCAL
          }
          policy {
            cookies_allowed: NO
            setting: "Controlled by KR Translate toolbar button."
            policy_exception_justification: "Localhost IPC only."
          })");
    auto loader = network::SimpleURLLoader::Create(std::move(req), traffic);
    loader->AttachStringForUpload(*json, "application/json");
    loader->SetTimeoutDuration(base::Seconds(4));
    auto* raw_ptr = loader.get();
    cmd_loaders_.push_back(std::move(loader));
    // Cap concurrent fire-and-forget loaders to avoid buildup
    if (cmd_loaders_.size() > 8) cmd_loaders_.erase(cmd_loaders_.begin());
    auto factory = profile->GetDefaultStoragePartition()->GetURLLoaderFactoryForBrowserProcess();
    raw_ptr->DownloadToString(
        factory.get(),
        base::BindOnce([](network::SimpleURLLoader* ptr, std::optional<std::string>) {
          auto* self = KrLiveTranslateHost::GetInstance();
          std::erase_if(self->cmd_loaders_, [ptr](const auto& u) { return u.get() == ptr; });
        }, raw_ptr),
        65536);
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
    cmd_loaders_.clear();
    pending_sub_load_.reset();
    if (active_tab_) {
      RunOnTab(active_tab_, "stop", base::DictValue(), base::DoNothing());
    }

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
                description: "Stops the local localhost translation service and unloads local models."
                trigger: "User stops KR Translate."
                data: "Session auth token only."
                destination: LOCAL
              }
              policy {
                cookies_allowed: NO
                setting: "Controlled by KR Translate toolbar button."
                policy_exception_justification: "Localhost IPC only."
              })");
        stop_loader_ = network::SimpleURLLoader::Create(std::move(req), traffic);
        stop_loader_->AttachStringForUpload("{}", "application/json");
        stop_loader_->SetTimeoutDuration(base::Seconds(2));
        auto factory = profile->GetDefaultStoragePartition()->GetURLLoaderFactoryForBrowserProcess();
        stop_loader_->DownloadToString(factory.get(), base::DoNothing(), 4096);
      }
    }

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
    mode_ = "subtitles";
    voice_path_ = "idle";
    voice_speaking_ = false;
    state_ = "off";
    download_pct_ = 0;
    status_text_.clear();
    error_text_.clear();
    if (notify) callbacks_.Notify();
  }

  void StartPolling() {
    poll_timer_.Start(FROM_HERE, base::Milliseconds(200),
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
            description: "Polls local localhost translation service for live captions and voiceover status."
            trigger: "KR Translate is active."
            data: "Session auth token only."
            destination: LOCAL
          }
          policy {
            cookies_allowed: NO
            setting: "Controlled by KR Translate toolbar button."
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
        error_text_ = ru ? "Локальный сервис перевода остановился." : "Local translation service stopped.";
        status_text_ = base::UTF8ToUTF16(error_text_);
        last_payload_.Set("state", "error");
        last_payload_.Set("error", error_text_);
        poll_timer_.Stop();
        callbacks_.Notify();
        if (mode_ != "voice") PushCurrentToActiveTab();
      }
      return;
    }
    auto parsed = base::JSONReader::Read(*body, base::JSON_PARSE_RFC);
    if (!parsed || !parsed->is_dict()) return;
    const auto& d = parsed->GetDict();
    const std::string new_state = d.FindString("state") ? *d.FindString("state") : state_;
    const int new_pct = d.FindInt("downloadPct").value_or(0);
    const std::string new_st = d.FindString("statusText") ? *d.FindString("statusText") : "";
    const bool new_speaking = d.FindBool("speaking").value_or(false);
    const std::string new_vpath = d.FindString("voicePath") ? *d.FindString("voicePath") : voice_path_;
    const bool changed = (new_state != state_) || (new_pct != download_pct_) ||
                         (new_speaking != voice_speaking_) || (new_vpath != voice_path_);
    state_ = new_state;
    download_pct_ = new_pct;
    voice_speaking_ = new_speaking;
    voice_path_ = new_vpath;
    status_text_ = base::UTF8ToUTF16(new_st);
    if (const auto* err = d.FindString("error")) error_text_ = *err;
    last_payload_ = d.Clone();
    if (changed) callbacks_.Notify();
    if (mode_ != "voice") {
      PushCurrentToActiveTab();
    }
  }

  void PushCurrentToActiveTab() {
    if (!active_tab_ || mode_ == "voice") return;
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
  std::string mode_ = "subtitles";
  std::string voice_gender_ = "male";
  std::string voice_path_ = "idle";
  bool voice_speaking_ = false;
  std::string state_ = "off";
  int download_pct_ = 0;
  std::u16string status_text_;
  std::string error_text_;
  base::DictValue last_payload_;
  std::optional<base::DictValue> pending_sub_load_;
  base::RepeatingTimer poll_timer_;
  std::unique_ptr<network::SimpleURLLoader> poll_loader_;
  std::unique_ptr<network::SimpleURLLoader> stop_loader_;
  std::vector<std::unique_ptr<network::SimpleURLLoader>> cmd_loaders_;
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
  bool local_voice_on_this_tab() const {
    auto* h = KrLiveTranslateHost::GetInstance();
    return h->voice_engine_active() && h->active_tab() == web_contents();
  }
  bool local_subs_on_this_tab() const {
    auto* h = KrLiveTranslateHost::GetInstance();
    return h->is_running() && h->active_tab() == web_contents() &&
           (h->mode() == "subtitles" || h->mode() == "both");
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
    auto* h = KrLiveTranslateHost::GetInstance();
    if (h->active_tab() == web_contents()) {
      if (h->voice_engine_active()) {
        // Navigating to a new page/video cleanly stops local voiceover so user isn't surprised
        h->Stop(web_contents());
      } else if (h->is_running() && can_translate_page()) {
        h->SetActiveTab(web_contents(), is_dock_, /*force=*/true);
      }
    }
    callbacks_.Notify();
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
