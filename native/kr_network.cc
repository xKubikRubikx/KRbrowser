// Copyright 2026 Kubik Rubik.
#include "chrome/browser/ui/webui/new_tab_page_third_party/kr_network.h"

#include <windows.h>

#include "base/base64.h"
#include "base/i18n/rtl.h"
#include "chrome/browser/ui/views/frame/kr_dock_layout.h"
#include "chrome/browser/ui/webui/new_tab_page_third_party/kr_studio.h"
#include "content/public/browser/web_ui_data_source.h"

#include <array>
#include <deque>
#include <memory>
#include <string>
#include <utility>

#include "base/base_paths.h"
#include "base/command_line.h"
#include "base/files/file_path.h"
#include "base/files/file_util.h"
#include "base/functional/bind.h"
#include "base/functional/callback_helpers.h"
#include "base/json/json_reader.h"
#include "base/json/json_writer.h"
#include "base/memory/weak_ptr.h"
#include "base/no_destructor.h"
#include "base/path_service.h"
#include "base/process/launch.h"
#include "base/process/process.h"
#include "base/strings/string_number_conversions.h"
#include "base/supports_user_data.h"
#include "base/task/single_thread_task_runner.h"
#include "base/task/thread_pool.h"
#include "base/threading/platform_thread.h"
#include "base/threading/sequence_bound.h"
#include "base/time/time.h"
#include "base/values.h"
#include "base/win/scoped_handle.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/browser/themes/theme_service.h"
#include "chrome/browser/themes/theme_service_factory.h"
#include "chrome/common/pref_names.h"
#include "chrome/common/webui_url_constants.h"
#include "components/prefs/pref_service.h"
#include "components/proxy_config/proxy_config_dictionary.h"
#include "components/proxy_config/proxy_config_pref_names.h"
#include "content/public/browser/render_frame_host.h"
#include "content/public/browser/storage_partition.h"
#include "content/public/browser/web_contents.h"
#include "content/public/browser/web_ui.h"
#include "content/public/browser/web_ui_message_handler.h"
#include "services/network/public/mojom/network_context.mojom.h"

namespace {
constexpr char kSessionKey = 0;
constexpr char kRtcPolicy[] = "disable_non_proxied_udp";
constexpr char kNetPredPref[] = "net.network_prediction_options";
constexpr auto* kProxyKey = proxy_config::prefs::kProxy;

std::mutex& NotesMediaMutex() {
  static std::mutex m;
  return m;
}

base::FilePath& NotesMediaDirStorage() {
  static base::NoDestructor<base::FilePath> dir;
  return *dir;
}

void SetNotesMediaDir(const base::FilePath& profile_path) {
  if (profile_path.empty()) return;
  std::lock_guard<std::mutex> lock(NotesMediaMutex());
  NotesMediaDirStorage() = profile_path.AppendASCII("KRNotesMedia");
}

base::FilePath GetNotesMediaDir() {
  std::lock_guard<std::mutex> lock(NotesMediaMutex());
  return NotesMediaDirStorage();
}

bool IsSafeNotesMediaFileName(const std::string& name) {
  if (name.empty() || name.size() > 96) return false;
  if (name.find("..") != std::string::npos) return false;
  for (unsigned char c : name) {
    if (!((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
          (c >= '0' && c <= '9') || c == '_' || c == '-' || c == '.')) {
      return false;
    }
  }
  return name.find('.') != std::string::npos && name.front() != '.' &&
         name.back() != '.';
}

std::string NormalizeNotesMediaExt(const std::string& raw_ext,
                                   const std::string& mime,
                                   std::string* out_kind) {
  std::string ext = base::ToLowerASCII(raw_ext);
  if (!ext.empty() && ext[0] == '.') ext.erase(0, 1);
  if (ext == "png" || ext == "jpg" || ext == "jpeg" || ext == "webp" ||
      ext == "gif" || ext == "bmp") {
    if (out_kind) *out_kind = "image";
    return ext;
  }
  if (ext == "mp4" || ext == "webm" || ext == "mov" || ext == "m4v" ||
      ext == "mkv") {
    if (out_kind) *out_kind = "video";
    return ext;
  }
  if (ext == "mp3" || ext == "wav" || ext == "ogg" || ext == "m4a" ||
      ext == "flac" || ext == "aac" || ext == "opus") {
    if (out_kind) *out_kind = "audio";
    return ext;
  }
  std::string m = base::ToLowerASCII(mime);
  if (m.starts_with("image/")) {
    if (out_kind) *out_kind = "image";
    if (m.find("jpeg") != std::string::npos) return "jpg";
    if (m.find("webp") != std::string::npos) return "webp";
    if (m.find("gif") != std::string::npos) return "gif";
    return "png";
  }
  if (m.starts_with("video/")) {
    if (out_kind) *out_kind = "video";
    if (m.find("webm") != std::string::npos) return "webm";
    return "mp4";
  }
  if (m.starts_with("audio/")) {
    if (out_kind) *out_kind = "audio";
    if (m.find("wav") != std::string::npos) return "wav";
    if (m.find("ogg") != std::string::npos) return "ogg";
    if (m.find("mp4") != std::string::npos || m.find("aac") != std::string::npos)
      return "m4a";
    if (m.find("flac") != std::string::npos) return "flac";
    return "mp3";
  }
  return {};
}

scoped_refptr<base::RefCountedMemory> LoadNotesMediaBytesBlocking(
    const base::FilePath& dir,
    const std::string& file_name) {
  if (dir.empty() || !IsSafeNotesMediaFileName(file_name)) return nullptr;
  base::FilePath full = dir.AppendASCII(file_name);
  std::optional<int64_t> sz = base::GetFileSize(full);
  if (!sz.has_value() || *sz <= 0 || *sz > 256 * 1024 * 1024) return nullptr;
  std::string bytes;
  if (!base::ReadFileToString(full, &bytes)) return nullptr;
  auto vec = std::vector<uint8_t>(bytes.begin(), bytes.end());
  return base::MakeRefCounted<base::RefCountedBytes>(std::move(vec));
}

base::DictValue Error(std::string reason) {
  base::DictValue result;
  result.Set("ok", false);
  result.Set("error", std::move(reason));
  return result;
}

// All pipe I/O lives on a single blocking sequence. Child handles only.
// No socket is opened for management, and no command is placed on the CLI.
class KrPipe {
 public:
  explicit KrPipe(base::FilePath directory) : directory_(std::move(directory)) {}
  ~KrPipe() { Reset(); }

  base::DictValue Request(std::string command) {
    if (!process_.IsValid() || !process_.IsRunning()) {
      Reset();
      if (!Launch()) {
        return Error("core-unavailable");
      }
    }
    command.push_back('\n');
    DWORD sent = 0;
    if (!::WriteFile(input_.get(), command.data(),
                     static_cast<DWORD>(command.size()), &sent, nullptr) ||
        sent != command.size()) {
      Reset();
      return Error("write-failed");
    }
    std::string reply;
    const auto deadline = base::TimeTicks::Now() + base::Seconds(40);
    while (base::TimeTicks::Now() < deadline && reply.size() < 1024 * 1024) {
      DWORD available = 0;
      if (!::PeekNamedPipe(output_.get(), nullptr, 0, nullptr, &available, nullptr)) {
        break;
      }
      if (!available) {
        base::PlatformThread::Sleep(base::Milliseconds(25));
        continue;
      }
      std::array<char, 4096> chunk;
      DWORD n = 0;
      if (!::ReadFile(output_.get(), chunk.data(), static_cast<DWORD>(chunk.size()),
                      &n, nullptr) || !n) {
        break;
      }
      reply.append(chunk.data(), n);
      if (reply.ends_with('\n')) {
        auto value = base::JSONReader::ReadDict(reply, base::JSON_PARSE_RFC);
        if (value) {
          return std::move(*value);
        }
        break;
      }
    }
    Reset();
    return Error("core-unavailable");
  }

 private:
  void Reset() {
    input_.Close();
    output_.Close();
    if (process_.IsValid()) {
      if (!process_.WaitForExitWithTimeout(base::Seconds(2), nullptr)) {
        process_.Terminate(1, false);
      }
      process_.Close();
    }
  }

  bool Launch() {
    base::FilePath dir;
    if (!base::PathService::Get(base::DIR_EXE, &dir)) {
      return false;
    }
    dir = dir.AppendASCII("KRNet");
    base::CommandLine command(dir.AppendASCII("KRNet.exe"));
    command.AppendArgPath(directory_);
    HANDLE read_end = nullptr;
    HANDLE write_end = nullptr;
    if (!::CreatePipe(&read_end, &write_end, nullptr, 65536)) {
      return false;
    }
    base::win::ScopedHandle child_input(read_end);
    input_.Set(write_end);
    if (!::CreatePipe(&read_end, &write_end, nullptr, 65536)) {
      return false;
    }
    output_.Set(read_end);
    base::win::ScopedHandle child_output(write_end);
    base::win::ScopedHandle null_output(::CreateFileW(
        L"NUL", GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE,
        nullptr, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, nullptr));
    if (!null_output.is_valid()) {
      return false;
    }
    base::LaunchOptions options;
    options.start_hidden = true;
    options.current_directory = dir;
    options.stdin_handle = child_input.get();
    options.stdout_handle = child_output.get();
    options.stderr_handle = null_output.get();
    options.handles_to_inherit = {child_input.get(), child_output.get(),
                                  null_output.get()};
    process_ = base::LaunchProcess(command, options);
    return process_.IsValid();
  }

  const base::FilePath directory_;
  base::win::ScopedHandle input_;
  base::win::ScopedHandle output_;
  base::Process process_;
};

bool OwnsProxy(PrefService* prefs) {
  return prefs->GetDict(kProxyKey).FindBool("kr_enabled").value_or(false);
}

void SetRoute(Profile* profile, int port) {
  auto* service = profile->GetPrefs();
  const bool owns = OwnsProxy(service);
  const bool restore_rtc = owns
      ? service->GetDict(kProxyKey).FindBool("kr_restore_rtc").value_or(false)
      : service->FindPreference(prefs::kWebRTCIPHandlingPolicy)->IsDefaultValue();
  const bool has_pred_pref = service->FindPreference(kNetPredPref) != nullptr &&
                             service->IsUserModifiablePreference(kNetPredPref);
  const bool restore_pred = owns
      ? service->GetDict(kProxyKey).FindBool("kr_restore_pred").value_or(false)
      : (has_pred_pref && service->FindPreference(kNetPredPref)->IsDefaultValue());
  if (port == 0) {
    if (!owns) {
      return;
    }
    service->ClearPref(kProxyKey);
    if (restore_rtc &&
        service->GetString(prefs::kWebRTCIPHandlingPolicy) == kRtcPolicy) {
      service->ClearPref(prefs::kWebRTCIPHandlingPolicy);
    }
    if (restore_pred && has_pred_pref && service->GetInteger(kNetPredPref) == 2) {
      service->ClearPref(kNetPredPref);
    }
  } else {
    if (restore_rtc) {
      service->SetString(prefs::kWebRTCIPHandlingPolicy, kRtcPolicy);
    }
    if (has_pred_pref && (restore_pred || service->FindPreference(kNetPredPref)->IsDefaultValue())) {
      service->SetInteger(kNetPredPref, 2);  // NETWORK_PREDICTION_NEVER while VPN is active
    }
    auto config = ProxyConfigDictionary::CreateFixedServers(
        port < 0 ? "https://127.0.0.1:1"
                 : "socks5://127.0.0.1:" + base::NumberToString(port),
        "<-loopback>");
    config.Set("kr_enabled", true);
    config.Set("kr_restore_rtc", restore_rtc);
    config.Set("kr_restore_pred", restore_pred);
    service->SetDict(kProxyKey, std::move(config));
  }
  // Persist proxy ownership and the WebRTC policy together. Waiting for the
  // default delayed write can lose the startup lock on an early crash.
  service->CommitPendingWrite();
  profile->GetDefaultStoragePartition()->GetNetworkContext()->CloseAllConnections(
      base::DoNothing());
}

class KrSession final : public base::SupportsUserData::Data {
 public:
  explicit KrSession(Profile* profile)
      : profile_(profile->GetWeakPtr()),
        krnet_dir_(profile->GetPath().AppendASCII("KRNet")),
        pipe_(base::ThreadPool::CreateSequencedTaskRunner(
                  {base::MayBlock(), base::WithBaseSyncPrimitives(),
                   base::TaskPriority::USER_VISIBLE}),
              krnet_dir_) {}
  ~KrSession() override = default;
  using Reply = base::OnceCallback<void(base::DictValue)>;

  void Send(const base::DictValue& command, Reply reply) {
    const auto* op = command.FindString("op");
    if (!profile_ || !op ||
        (*op != "list" && *op != "status" && *op != "check" &&
         *op != "put" && *op != "put-many" && *op != "subscribe" &&
         *op != "remove-sub" && *op != "ping" &&
         *op != "remove" && *op != "start" && *op != "stop")) {
      std::move(reply).Run(Error("invalid-request"));
      return;
    }
    const bool owns = OwnsProxy(profile_->GetPrefs());
    // Fast lazy path: when VPN is inactive and KRNet.exe has not been spawned yet,
    // answer status queries in <0.1ms without paying ~4.5s / ~65 MiB .NET startup.
    if (!launched_ && !owns && *op == "status") {
      base::DictValue idle;
      idle.Set("ok", true);
      idle.Set("running", false);
      idle.Set("routed", false);
      idle.Set("active", base::ListValue());
      std::move(reply).Run(std::move(idle));
      return;
    }
    if (!launched_ && !owns && *op == "list") {
      base::ThreadPool::PostTaskAndReplyWithResult(
          FROM_HERE, {base::MayBlock(), base::TaskPriority::USER_VISIBLE},
          base::BindOnce([](base::FilePath dir) {
            return base::DirectoryExists(dir) && !base::IsDirectoryEmpty(dir);
          }, krnet_dir_),
          base::BindOnce(&KrSession::OnLazyListChecked, weak_.GetWeakPtr(),
                         command.Clone(), std::move(reply)));
      return;
    }
    Enqueue(command, std::move(reply));
  }

 private:
  void OnLazyListChecked(base::DictValue command, Reply reply, bool has_data) {
    if (!profile_) return;
    if (!has_data && !launched_ && !OwnsProxy(profile_->GetPrefs())) {
      base::DictValue empty;
      empty.Set("ok", true);
      empty.Set("routed", false);
      empty.Set("servers", base::ListValue());
      empty.Set("subscriptions", base::ListValue());
      std::move(reply).Run(std::move(empty));
      return;
    }
    Enqueue(command, std::move(reply));
  }

  void Enqueue(const base::DictValue& command, Reply reply) {
    if (!profile_) return;
    const auto* op = command.FindString("op");
    if (!op) {
      std::move(reply).Run(Error("invalid-request"));
      return;
    }
    base::DictValue payload = command.Clone();
    if (*op == "subscribe") {
      payload.Set("routed", OwnsProxy(profile_->GetPrefs()));
    }
    auto encoded = base::WriteJson(payload);
    if (!encoded || encoded->size() > 131072) {
      std::move(reply).Run(Error("invalid-request"));
      return;
    }
    if (queue_.size() >= 32) {
      std::move(reply).Run(Error("busy"));
      return;
    }
    launched_ = true;
    queue_.push_back({*op, std::move(*encoded), std::move(reply)});
    Pump();
  }

  struct Pending {
    std::string op;
    std::string encoded;
    Reply reply;
  };

  void Pump() {
    if (busy_ || queue_.empty() || !profile_) {
      return;
    }
    Pending item = std::move(queue_.front());
    queue_.pop_front();
    auto* service = profile_->GetPrefs();
    if (item.op == "start") {
      auto* setting = service->FindPreference(kProxyKey);
      auto* rtc = service->FindPreference(prefs::kWebRTCIPHandlingPolicy);
      if (!setting || !rtc || !setting->IsUserModifiable() ||
          (!setting->IsDefaultValue() && !OwnsProxy(service)) ||
          (!rtc->IsDefaultValue() && service->GetString(prefs::kWebRTCIPHandlingPolicy) != kRtcPolicy)) {
        std::move(item.reply).Run(Error("preference-conflict"));
        Pump();
        return;
      }
      SetRoute(profile_.get(), -1);
    }
    busy_ = true;
    pipe_.AsyncCall(&KrPipe::Request).WithArgs(std::move(item.encoded)).Then(
        base::BindOnce(&KrSession::Finish, weak_.GetWeakPtr(), std::move(item.op),
                       std::move(item.reply)));
  }

  void Finish(std::string op, Reply reply, base::DictValue result) {
    busy_ = false;
    if (!profile_) {
      return;
    }
    auto* service = profile_->GetPrefs();
    if (op == "stop" && OwnsProxy(service)) {
      SetRoute(profile_.get(), 0);
    } else if (op == "start" && result.FindBool("ok").value_or(false)) {
      int port = result.FindInt("port").value_or(0);
      if (!OwnsProxy(service) || port <= 0 || port > 65535) {
        result = Error("preference-conflict");
      } else {
        SetRoute(profile_.get(), port);
      }
    } else if (op == "status" && OwnsProxy(service) &&
               !result.FindBool("running").value_or(false)) {
      const auto* server = service->GetDict(kProxyKey).FindString("server");
      if (!server || *server != "https://127.0.0.1:1") {
        SetRoute(profile_.get(), -1);
      }
    }
    result.Set("routed", OwnsProxy(service));
    std::move(reply).Run(std::move(result));
    Pump();
  }

  base::WeakPtr<Profile> profile_;
  base::FilePath krnet_dir_;
  base::SequenceBound<KrPipe> pipe_;
  bool launched_ = false;
  bool busy_ = false;
  std::deque<Pending> queue_;
  base::WeakPtrFactory<KrSession> weak_{this};
};

class KrNetworkHandler final : public content::WebUIMessageHandler {
 public:
  void RegisterMessages() override {
    web_ui()->RegisterMessageCallback(
        "krNetwork", base::BindRepeating(&KrNetworkHandler::OnCommand,
                                         base::Unretained(this)));
  }
  void OnJavascriptDisallowed() override { weak_.InvalidateWeakPtrs(); }

 private:
  void OnCommand(const base::ListValue& args) {
    auto* profile = Profile::FromWebUI(web_ui());
    auto* contents = web_ui()->GetWebContents();
    const GURL& tab_url = contents->GetLastCommittedURL();
    const bool is_kr_ntp =
        tab_url.EqualsIgnoringRef(GURL(chrome::kChromeUINewTabPageThirdPartyURL)) ||
        tab_url.EqualsIgnoringRef(GURL(chrome::kChromeUINewTabURL));
    if (args.size() != 2 || !args[0].is_int() || !args[1].is_dict() ||
        !profile || profile->IsOffTheRecord() || profile->IsChild() ||
        !is_kr_ntp) {
      return;
    }
    AllowJavascript();
    int token = args[0].GetInt();
    const auto& cmd = args[1].GetDict();
    const auto* op = cmd.FindString("op");
    if (!op || ((*op != "status" && *op != "list" && *op != "dock-read" &&
                 *op != "notes-media-save" && *op != "notes-media-delete" &&
                 *op != "notes-backup-save" && *op != "notes-backup-load") &&
                !contents->GetPrimaryMainFrame()->HasTransientUserActivation())) {
      Reply(token, Error("gesture-required"));
      return;
    }
    if (*op == "nuc-list" || *op == "nuc-set") {
      auto* prefs = profile->GetPrefs();
      const auto& prior = prefs->GetList("kr.nuc_hosts");
      if (*op == "nuc-set") {
        const auto* hosts = cmd.FindList("hosts");
        const auto* previous = cmd.FindList("previous");
        if (!previous || *previous != prior || !hosts ||
            !prefs->IsUserModifiablePreference("kr.nuc_hosts")) {
          Reply(token, Error("conflict"));
          return;
        }
        for (const auto& row : *hosts) {
          const auto* host = row.GetIfString();
          if (!host || host->size() > 253 || host->starts_with('.') ||
              host->find("..") != std::string::npos ||
              host->find_first_not_of("abcdefghijklmnopqrstuvwxyz0123456789.-") !=
                  std::string::npos ||
              (!host->ends_with(".ru") && !host->ends_with(".xn--p1ai") &&
               *host != "hdrc.yandex.net") ||
              GURL("https://" + *host + "/").host() != *host) {
            Reply(token, Error("invalid-host"));
            return;
          }
        }
        prefs->SetList("kr.nuc_hosts", hosts->Clone());
        prefs->CommitPendingWrite();
      }
      base::DictValue result;
      result.Set("ok", true);
      result.Set("hosts", prefs->GetList("kr.nuc_hosts").Clone());
      Reply(token, std::move(result));
      return;
    }
    if (*op == "notes-tab") {
      base::DictValue result;
      result.Set("ok", false);
      BrowserWindowInterface* target = nullptr;
      GlobalBrowserCollection::GetInstance()->ForEach(
          [&](BrowserWindowInterface* b) {
            if (b && b->GetProfile() == profile && !target) target = b;
            return !target;
          },
          BrowserCollection::Order::kActivation);
      if (target && target->GetTabStripModel()) {
        if (auto* cur = target->GetTabStripModel()->GetActiveWebContents()) {
          const GURL& u = cur->GetLastCommittedURL();
          if (u.SchemeIsHTTPOrHTTPS()) {
            result.Set("ok", true);
            result.Set("url", u.spec());
            result.Set("title", base::UTF16ToUTF8(cur->GetTitle()));
          }
        }
      }
      Reply(token, std::move(result));
      return;
    }
    if (*op == "notes-open") {
      const auto* raw_url = cmd.FindString("url");
      GURL u = raw_url ? GURL(*raw_url) : GURL();
      if (!u.is_valid() || !u.SchemeIsHTTPOrHTTPS()) {
        Reply(token, Error("invalid-url"));
        return;
      }
      BrowserWindowInterface* target = nullptr;
      GlobalBrowserCollection::GetInstance()->ForEach(
          [&](BrowserWindowInterface* b) {
            if (b && b->GetProfile() == profile && !target) target = b;
            return !target;
          },
          BrowserCollection::Order::kActivation);
      if (target) {
        chrome::AddTabAt(target, u, -1, true);
      }
      base::DictValue result;
      result.Set("ok", target != nullptr);
      Reply(token, std::move(result));
      return;
    }
    if (*op == "notes-flip") {
      auto* prefs = profile->GetPrefs();
      base::DictValue overrides =
          prefs->GetDict(prefs::kSidePanelAlignmentOverrides).Clone();
      const bool now_right = !overrides.FindBool("kFeed").value_or(false);
      overrides.Set("kFeed", now_right);
      prefs->SetDict(prefs::kSidePanelAlignmentOverrides, std::move(overrides));
      base::DictValue result;
      result.Set("ok", true);
      result.Set("right", now_right);
      Reply(token, std::move(result));
      return;
    }
    if (*op == "notes-media-pick") {
      const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
      const base::FilePath media_dir =
          profile->GetPath().AppendASCII("KRNotesMedia");
      SetNotesMediaDir(profile->GetPath());
      base::ThreadPool::CreateCOMSTATaskRunner(
          {base::MayBlock(), base::TaskPriority::USER_VISIBLE})
          ->PostTaskAndReplyWithResult(
              FROM_HERE,
              base::BindOnce([](base::FilePath dir, bool is_ru) -> base::DictValue {
                base::DictValue res;
                res.Set("ok", false);
                HRESULT hr_init = ::CoInitializeEx(
                    nullptr, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE);
                std::vector<base::FilePath> picked;
                {
                  Microsoft::WRL::ComPtr<IFileOpenDialog> dlg;
                  if (SUCCEEDED(::CoCreateInstance(CLSID_FileOpenDialog, nullptr,
                                                   CLSCTX_ALL,
                                                   IID_PPV_ARGS(&dlg)))) {
                    dlg->SetTitle(is_ru ? L"Прикрепить медиа в Блокнот · KRbrowser"
                                        : L"Attach Media to Notebook · KRbrowser");
                    const COMDLG_FILTERSPEC filters[] = {
                        {is_ru ? L"Фото, видео и аудио" : L"Images, Video & Audio",
                         L"*.png;*.jpg;*.jpeg;*.webp;*.gif;*.bmp;*.mp4;*.webm;*.mov;*.mp3;*.wav;*.ogg;*.m4a;*.flac;*.aac;*.opus"},
                        {is_ru ? L"Изображения" : L"Images",
                         L"*.png;*.jpg;*.jpeg;*.webp;*.gif;*.bmp"},
                        {is_ru ? L"Видео" : L"Video", L"*.mp4;*.webm;*.mov"},
                        {is_ru ? L"Аудио" : L"Audio",
                         L"*.mp3;*.wav;*.ogg;*.m4a;*.flac;*.aac;*.opus"},
                    };
                    dlg->SetFileTypes(4, filters);
                    DWORD opts = 0;
                    if (SUCCEEDED(dlg->GetOptions(&opts))) {
                      dlg->SetOptions(opts | FOS_FORCEFILESYSTEM |
                                      FOS_FILEMUSTEXIST | FOS_ALLOWMULTISELECT);
                    }
                    if (SUCCEEDED(dlg->Show(nullptr))) {
                      Microsoft::WRL::ComPtr<IShellItemArray> items;
                      if (SUCCEEDED(dlg->GetResults(&items))) {
                        DWORD count = 0;
                        items->GetCount(&count);
                        for (DWORD i = 0; i < count && i < 20; ++i) {
                          Microsoft::WRL::ComPtr<IShellItem> it;
                          if (SUCCEEDED(items->GetItemAt(i, &it))) {
                            PWSTR pw = nullptr;
                            if (SUCCEEDED(it->GetDisplayName(SIGDN_FILESYSPATH,
                                                             &pw)) &&
                                pw) {
                              picked.emplace_back(pw);
                              ::CoTaskMemFree(pw);
                            }
                          }
                        }
                      }
                    }
                  }
                }
                if (SUCCEEDED(hr_init)) ::CoUninitialize();
                if (picked.empty()) {
                  res.Set("cancelled", true);
                  return res;
                }
                base::CreateDirectory(dir);
                base::ListValue added;
                for (const auto& src : picked) {
                  std::optional<int64_t> sz = base::GetFileSize(src);
                  if (!sz.has_value() || *sz <= 0 || *sz > 200 * 1024 * 1024)
                    continue;
                  std::string raw_ext = base::WideToUTF8(src.Extension());
                  std::string kind;
                  std::string ext = NormalizeNotesMediaExt(raw_ext, "", &kind);
                  if (ext.empty() || kind.empty()) continue;
                  std::string id = "att_" + kr_studio::RandomHexToken().substr(0, 14);
                  std::string file_name = id + "." + ext;
                  base::FilePath dst = dir.AppendASCII(file_name);
                  if (!base::CopyFile(src, dst)) continue;
                  base::DictValue item;
                  item.Set("id", id);
                  item.Set("fileName", file_name);
                  item.Set("kind", kind);
                  item.Set("name", base::WideToUTF8(src.BaseName().value()));
                  item.Set("mime", kr_studio::MimeForExt("." + ext));
                  item.Set("size", static_cast<double>(*sz));
                  added.Append(std::move(item));
                }
                res.Set("ok", true);
                res.Set("items", std::move(added));
                return res;
              }, media_dir, ru),
              base::BindOnce(&KrNetworkHandler::Reply, weak_.GetWeakPtr(),
                             token));
      return;
    }
    if (*op == "notes-media-save") {
      const std::string name =
          cmd.FindString("name") ? *cmd.FindString("name") : std::string("media");
      const std::string mime =
          cmd.FindString("mime") ? *cmd.FindString("mime") : std::string();
      const std::string* b64 = cmd.FindString("dataBase64");
      if (!b64 || b64->empty() || b64->size() > 96 * 1024 * 1024) {
        Reply(token, Error("invalid-media"));
        return;
      }
      const base::FilePath media_dir =
          profile->GetPath().AppendASCII("KRNotesMedia");
      SetNotesMediaDir(profile->GetPath());
      base::ThreadPool::PostTaskAndReplyWithResult(
          FROM_HERE, {base::MayBlock(), base::TaskPriority::USER_VISIBLE},
          base::BindOnce(
              [](base::FilePath dir, std::string orig_name, std::string mime_s,
                 std::string b64_s) -> base::DictValue {
                base::DictValue res;
                res.Set("ok", false);
                std::string raw_ext;
                size_t dot = orig_name.rfind('.');
                if (dot != std::string::npos) raw_ext = orig_name.substr(dot);
                std::string kind;
                std::string ext = NormalizeNotesMediaExt(raw_ext, mime_s, &kind);
                if (ext.empty() || kind.empty()) {
                  res.Set("error", "unsupported-type");
                  return res;
                }
                std::string raw;
                if (!base::Base64Decode(b64_s, &raw) || raw.empty()) {
                  res.Set("error", "decode-failed");
                  return res;
                }
                base::CreateDirectory(dir);
                std::string id = "att_" + kr_studio::RandomHexToken().substr(0, 14);
                std::string file_name = id + "." + ext;
                base::FilePath dst = dir.AppendASCII(file_name);
                if (!base::WriteFile(dst, raw)) {
                  res.Set("error", "write-failed");
                  return res;
                }
                res.Set("ok", true);
                res.Set("id", id);
                res.Set("fileName", file_name);
                res.Set("kind", kind);
                res.Set("name", orig_name);
                res.Set("mime", mime_s.empty() ? kr_studio::MimeForExt("." + ext) : mime_s);
                res.Set("size", static_cast<double>(raw.size()));
                return res;
              },
              media_dir, name, mime, *b64),
          base::BindOnce(&KrNetworkHandler::Reply, weak_.GetWeakPtr(), token));
      return;
    }
    if (*op == "notes-media-delete") {
      std::vector<std::string> targets;
      if (const auto* single = cmd.FindString("fileName"); single && !single->empty()) {
        targets.push_back(*single);
      }
      if (const auto* arr = cmd.FindList("fileNames")) {
        for (const auto& v : *arr) {
          if (const auto* s = v.GetIfString(); s && !s->empty()) {
            targets.push_back(*s);
          }
        }
      }
      const base::FilePath media_dir =
          profile->GetPath().AppendASCII("KRNotesMedia");
      SetNotesMediaDir(profile->GetPath());
      base::ThreadPool::PostTaskAndReplyWithResult(
          FROM_HERE, {base::MayBlock(), base::TaskPriority::USER_VISIBLE},
          base::BindOnce(
              [](base::FilePath dir,
                 std::vector<std::string> names) -> base::DictValue {
                int deleted = 0;
                for (const auto& fn : names) {
                  if (!IsSafeNotesMediaFileName(fn)) continue;
                  base::FilePath target = dir.AppendASCII(fn);
                  if (base::PathExists(target) && base::DeleteFile(target)) {
                    ++deleted;
                  }
                }
                base::DictValue res;
                res.Set("ok", true);
                res.Set("deleted", deleted);
                return res;
              },
              media_dir, std::move(targets)),
          base::BindOnce(&KrNetworkHandler::Reply, weak_.GetWeakPtr(), token));
      return;
    }
    if (*op == "notes-backup-save") {
      const std::string* payload = cmd.FindString("payload");
      if (!payload || payload->empty() || payload->size() > 16 * 1024 * 1024) {
        Reply(token, Error("invalid-backup"));
        return;
      }
      const base::FilePath media_dir =
          profile->GetPath().AppendASCII("KRNotesMedia");
      SetNotesMediaDir(profile->GetPath());
      base::ThreadPool::PostTaskAndReplyWithResult(
          FROM_HERE, {base::MayBlock(), base::TaskPriority::USER_VISIBLE},
          base::BindOnce(
              [](base::FilePath dir, std::string data) -> base::DictValue {
                base::DictValue res;
                res.Set("ok", false);
                base::CreateDirectory(dir);
                base::FilePath main_path = dir.AppendASCII("notebook-backup.json");
                base::FilePath prev_path = dir.AppendASCII("notebook-backup.prev.json");
                base::FilePath tmp_path = dir.AppendASCII("notebook-backup.tmp");
                if (!base::WriteFile(tmp_path, data)) {
                  res.Set("error", "write-failed");
                  return res;
                }
                if (base::PathExists(main_path)) {
                  base::CopyFile(main_path, prev_path);
                }
                base::File::Error rep_err = base::File::FILE_OK;
                if (!base::ReplaceFile(tmp_path, main_path, &rep_err)) {
                  base::DeleteFile(tmp_path);
                  res.Set("error", "replace-failed");
                  return res;
                }
                res.Set("ok", true);
                res.Set("bytes", static_cast<double>(data.size()));
                return res;
              },
              media_dir, *payload),
          base::BindOnce(&KrNetworkHandler::Reply, weak_.GetWeakPtr(), token));
      return;
    }
    if (*op == "notes-backup-load") {
      const base::FilePath media_dir =
          profile->GetPath().AppendASCII("KRNotesMedia");
      SetNotesMediaDir(profile->GetPath());
      base::ThreadPool::PostTaskAndReplyWithResult(
          FROM_HERE, {base::MayBlock(), base::TaskPriority::USER_VISIBLE},
          base::BindOnce(
              [](base::FilePath dir) -> base::DictValue {
                base::DictValue res;
                res.Set("ok", true);
                base::FilePath main_path = dir.AppendASCII("notebook-backup.json");
                base::FilePath prev_path = dir.AppendASCII("notebook-backup.prev.json");
                std::string data;
                if (base::ReadFileToStringWithMaxSize(main_path, &data, 16 * 1024 * 1024) &&
                    !data.empty()) {
                  res.Set("payload", std::move(data));
                  res.Set("fromPrev", false);
                  return res;
                }
                data.clear();
                if (base::ReadFileToStringWithMaxSize(prev_path, &data, 16 * 1024 * 1024) &&
                    !data.empty()) {
                  res.Set("payload", std::move(data));
                  res.Set("fromPrev", true);
                  return res;
                }
                res.Set("payload", "");
                return res;
              },
              media_dir),
          base::BindOnce(&KrNetworkHandler::Reply, weak_.GetWeakPtr(), token));
      return;
    }
    if (*op == "studio-pick") {
      const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
      base::ThreadPool::CreateCOMSTATaskRunner(
          {base::MayBlock(), base::TaskPriority::USER_VISIBLE})
          ->PostTaskAndReplyWithResult(
              FROM_HERE, base::BindOnce(&kr_studio::PickAndAnalyzeBlocking, ru),
              base::BindOnce(&KrNetworkHandler::Reply, weak_.GetWeakPtr(),
                             token));
      return;
    }
    if (*op == "studio-export") {
      const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
      const std::string src_token =
          cmd.FindString("token") ? *cmd.FindString("token") : std::string();
      const double start_sec = cmd.FindDouble("start").value_or(0.0);
      const double end_sec = cmd.FindDouble("end").value_or(0.0);
      const std::string format =
          cmd.FindString("format") ? *cmd.FindString("format") : std::string("mp4");
      const std::string mode =
          cmd.FindString("mode") ? *cmd.FindString("mode") : std::string("fast");
      const double fade_in = cmd.FindDouble("fadeIn").value_or(0.0);
      const double fade_out = cmd.FindDouble("fadeOut").value_or(0.0);
      const bool mute = cmd.FindBool("mute").value_or(false);
      const bool compress = cmd.FindBool("compress").value_or(false);
      base::ThreadPool::PostTaskAndReplyWithResult(
          FROM_HERE, {base::MayBlock(), base::TaskPriority::USER_VISIBLE},
          base::BindOnce(&kr_studio::ExportBlocking, src_token, start_sec,
                         end_sec, format, mode, fade_in, fade_out, mute,
                         compress, ru),
          base::BindOnce(&KrNetworkHandler::Reply, weak_.GetWeakPtr(), token));
      return;
    }
    if (*op == "studio-reveal") {
      const std::string export_id =
          cmd.FindString("exportId") ? *cmd.FindString("exportId") : std::string();
      base::DictValue result;
      result.Set("ok", kr_studio::RevealExport(export_id));
      Reply(token, std::move(result));
      return;
    }
    if (*op == "dock-read") {
      auto* prefs = profile->GetPrefs();
      base::DictValue result;
      result.Set("ok", true);
      result.Set("enabled", prefs->FindPreference("kr.dock.enabled")
                                ? prefs->GetBoolean("kr.dock.enabled")
                                : true);
      result.Set("side", prefs->FindPreference("kr.dock.side")
                             ? prefs->GetString("kr.dock.side")
                             : std::string("left"));
      result.Set("routeLinks", prefs->GetBoolean("kr.dock.route_links"));
      result.Set("overlay", prefs->FindPreference("kr.dock.overlay")
                                ? prefs->GetBoolean("kr.dock.overlay")
                                : false);
      if (prefs->FindPreference("kr.dock.apps")) {
        result.Set("apps", prefs->GetList("kr.dock.apps").Clone());
      } else {
        result.Set("apps", base::ListValue());
      }
      result.Set("runtime", kr_dock::GetRuntimeStatus(profile));
      Reply(token, std::move(result));
      return;
    }
    if (*op == "dock-save") {
      auto* prefs = profile->GetPrefs();
      if (auto en = cmd.FindBool("enabled"); en.has_value() &&
          prefs->FindPreference("kr.dock.enabled")) {
        prefs->SetBoolean("kr.dock.enabled", *en);
      }
      if (const auto* side = cmd.FindString("side"); side &&
          (*side == "left" || *side == "right") &&
          prefs->FindPreference("kr.dock.side")) {
        prefs->SetString("kr.dock.side", *side);
      }
      if (auto route = cmd.FindBool("routeLinks"); route.has_value())
        prefs->SetBoolean("kr.dock.route_links", *route);
      if (auto ov = cmd.FindBool("overlay"); ov.has_value() &&
          prefs->FindPreference("kr.dock.overlay")) {
        prefs->SetBoolean("kr.dock.overlay", *ov);
      }
      if (const auto* apps = cmd.FindList("apps");
          apps && prefs->FindPreference("kr.dock.apps")) {
        base::ListValue clean;
        for (const auto& item : *apps) {
          const auto* d = item.GetIfDict();
          if (!d) continue;
          const auto* id = d->FindString("id");
          const auto* url = d->FindString("url");
          if (!id || id->empty() || !url || url->empty()) continue;
          GURL g(*url);
          if (!g.is_valid() || !g.SchemeIsHTTPOrHTTPS()) continue;
          base::DictValue row;
          row.Set("id", *id);
          row.Set("name", d->FindString("name") ? *d->FindString("name") : *id);
          row.Set("url", g.spec());
          const std::string icon =
              d->FindString("icon") ? *d->FindString("icon") : std::string();
          row.Set("icon", icon.size() <= 140000 ? icon : std::string());
          row.Set("accent", d->FindString("accent") ? *d->FindString("accent")
                                                    : std::string("#5BB6F5"));
          const std::string mode =
              d->FindString("mode") ? *d->FindString("mode") : std::string("eco");
          row.Set("mode", (mode == "active" || mode == "eco" || mode == "unload")
                              ? mode
                              : std::string("eco"));
          const std::string notif = d->FindString("notifications")
                                        ? *d->FindString("notifications")
                                        : std::string("ask");
          const std::string safe_notif =
              (notif == "allow" || notif == "block" || notif == "ask")
                  ? notif
                  : std::string("ask");
          row.Set("notifications", safe_notif);
          row.Set("width", std::clamp(d->FindInt("width").value_or(440), 320, 900));
          row.Set("mobile", d->FindBool("mobile").value_or(*id == "vk"));
          row.Set("zoom", std::clamp(d->FindInt("zoom").value_or(100), 50, 150));
          kr_dock::ApplyNotificationSetting(profile, g.spec(), safe_notif);
          clean.Append(std::move(row));
        }
        prefs->SetList("kr.dock.apps", std::move(clean));
      }
      prefs->CommitPendingWrite();
      base::DictValue result;
      result.Set("ok", true);
      result.Set("enabled", prefs->GetBoolean("kr.dock.enabled"));
      result.Set("side", prefs->GetString("kr.dock.side"));
      result.Set("routeLinks", prefs->GetBoolean("kr.dock.route_links"));
      result.Set("overlay", prefs->GetBoolean("kr.dock.overlay"));
      result.Set("apps", prefs->GetList("kr.dock.apps").Clone());
      result.Set("runtime", kr_dock::GetRuntimeStatus(profile));
      Reply(token, std::move(result));
      return;
    }
    if (*op == "dock-action") {
      const std::string act =
          cmd.FindString("action") ? *cmd.FindString("action") : std::string();
      const std::string app_id =
          cmd.FindString("id") ? *cmd.FindString("id") : std::string();
      BrowserWindowInterface* target = nullptr;
      GlobalBrowserCollection::GetInstance()->ForEach(
          [&](BrowserWindowInterface* b) {
            if (b && b->GetProfile() == profile && !target) target = b;
            return !target;
          },
          BrowserCollection::Order::kActivation);
      if (act == "open" && target && !app_id.empty()) {
        kr_dock::OpenAppInBrowser(target, app_id);
      } else if (act == "close") {
        kr_dock::CloseActiveApp(profile);
      } else if (act == "unload" && !app_id.empty()) {
        kr_dock::UnloadApp(profile, app_id);
      } else if (act == "reload" && !app_id.empty()) {
        kr_dock::ReloadApp(profile, app_id);
      } else if (act == "open-tab" && target && !app_id.empty()) {
        kr_dock::OpenAppInNewTab(target, app_id);
      }
      base::DictValue result;
      result.Set("ok", true);
      result.Set("runtime", kr_dock::GetRuntimeStatus(profile));
      Reply(token, std::move(result));
      return;
    }
    if (*op == "dock-pick-icon") {
      const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
      base::ThreadPool::CreateCOMSTATaskRunner(
          {base::MayBlock(), base::TaskPriority::USER_VISIBLE})
          ->PostTaskAndReplyWithResult(
              FROM_HERE,
              base::BindOnce([](bool is_ru) -> base::DictValue {
                base::DictValue res;
                res.Set("ok", false);
                HRESULT hr_init = ::CoInitializeEx(
                    nullptr, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE);
                base::FilePath chosen;
                {
                  Microsoft::WRL::ComPtr<IFileOpenDialog> dlg;
                  if (SUCCEEDED(::CoCreateInstance(CLSID_FileOpenDialog, nullptr,
                                                   CLSCTX_ALL,
                                                   IID_PPV_ARGS(&dlg)))) {
                    dlg->SetTitle(is_ru ? L"Выберите иконку приложения · KR Dock"
                                        : L"Choose App Icon · KR Dock");
                    const COMDLG_FILTERSPEC filters[] = {
                        {is_ru ? L"Изображения" : L"Images",
                         L"*.png;*.jpg;*.jpeg;*.webp;*.ico;*.bmp"},
                    };
                    dlg->SetFileTypes(1, filters);
                    DWORD opts = 0;
                    if (SUCCEEDED(dlg->GetOptions(&opts))) {
                      dlg->SetOptions(opts | FOS_FORCEFILESYSTEM |
                                      FOS_FILEMUSTEXIST);
                    }
                    if (SUCCEEDED(dlg->Show(nullptr))) {
                      Microsoft::WRL::ComPtr<IShellItem> item;
                      if (SUCCEEDED(dlg->GetResult(&item))) {
                        PWSTR pw = nullptr;
                        if (SUCCEEDED(item->GetDisplayName(SIGDN_FILESYSPATH,
                                                           &pw)) &&
                            pw) {
                          chosen = base::FilePath(pw);
                          ::CoTaskMemFree(pw);
                        }
                      }
                    }
                  }
                }
                if (SUCCEEDED(hr_init)) ::CoUninitialize();
                if (chosen.empty()) {
                  res.Set("cancelled", true);
                  return res;
                }
                std::string png_bytes;
                base::FilePath ffmpeg = kr_studio::FindBundledFfmpeg();
                if (!ffmpeg.empty()) {
                  base::CommandLine c(ffmpeg);
                  c.AppendArg("-hide_banner");
                  c.AppendArg("-v");
                  c.AppendArg("error");
                  c.AppendArg("-i");
                  c.AppendArgPath(chosen);
                  c.AppendArg("-vf");
                  c.AppendArg("scale=64:64:force_original_aspect_ratio=decrease");
                  c.AppendArg("-frames:v");
                  c.AppendArg("1");
                  c.AppendArg("-f");
                  c.AppendArg("image2pipe");
                  c.AppendArg("-vcodec");
                  c.AppendArg("png");
                  c.AppendArg("pipe:1");
                  std::string err;
                  kr_studio::RunFfmpeg(c, &png_bytes, &err, 128 * 1024);
                }
                if (png_bytes.empty()) {
                  // Fallback for direct small PNG files
                  std::optional<int64_t> sz = base::GetFileSize(chosen);
                  if (sz.has_value() && *sz > 0 && *sz <= 96 * 1024) {
                    base::ReadFileToString(chosen, &png_bytes);
                  }
                }
                if (png_bytes.empty()) {
                  res.Set("error", is_ru ? "Не удалось прочитать изображение"
                                         : "Failed to read image");
                  return res;
                }
                res.Set("ok", true);
                res.Set("dataUri",
                        "data:image/png;base64," +
                            base::Base64Encode(base::as_byte_span(png_bytes)));
                return res;
              }, ru),
              base::BindOnce(&KrNetworkHandler::Reply, weak_.GetWeakPtr(),
                             token));
      return;
    }
    if (*op == "window-accent") {
      auto* service = ThemeServiceFactory::GetForProfile(profile);
      const auto rgb = cmd.FindInt("rgb");
      if (!service || service->UsingPolicyTheme() || service->UsingExtensionTheme() ||
          !rgb || *rgb < -1 || *rgb > 0xffffff) {
        Reply(token, Error("theme-unavailable"));
        return;
      }
      if (*rgb == -1) {
        service->SetUserColor(std::nullopt);
      } else {
        service->SetUserColor(SkColorSetRGB((*rgb >> 16) & 255,
                                           (*rgb >> 8) & 255, *rgb & 255));
      }
      base::DictValue result;
      result.Set("ok", true);
      Reply(token, std::move(result));
      return;
    }
    if (!profile->GetUserData(&kSessionKey)) {
      profile->SetUserData(&kSessionKey, std::make_unique<KrSession>(profile));
    }
    auto* session = static_cast<KrSession*>(profile->GetUserData(&kSessionKey));
    session->Send(cmd, base::BindOnce(&KrNetworkHandler::Reply,
                                     weak_.GetWeakPtr(), token));
  }

  void Reply(int token, base::DictValue result) {
    if (IsJavascriptAllowed()) {
      CallJavascriptFunction("krNetworkReply", base::ValueView(token),
                             base::ValueView(result));
    }
  }
  base::WeakPtrFactory<KrNetworkHandler> weak_{this};
};
}  // namespace

void RegisterKrNetwork(content::WebUI* web_ui) {
  if (auto* profile = Profile::FromWebUI(web_ui)) {
    if (!profile->IsOffTheRecord()) {
      SetNotesMediaDir(profile->GetPath());
    }
  }
  web_ui->AddMessageHandler(std::make_unique<KrNetworkHandler>());
}

void RegisterKrStudioSource(content::WebUIDataSource* source) {
  source->SetRequestFilter(
      base::BindRepeating([](const std::string& path) {
        return path.starts_with("kr-studio-media/") ||
               path.starts_with("kr-notes-media/");
      }),
      base::BindRepeating([](const std::string& path,
                             content::WebUIDataSource::GotDataCallback cb) {
        if (path.starts_with("kr-notes-media/")) {
          std::string fn = path.substr(15);  // len("kr-notes-media/")
          base::FilePath dir = GetNotesMediaDir();
          base::ThreadPool::PostTaskAndReplyWithResult(
              FROM_HERE, {base::MayBlock(), base::TaskPriority::USER_VISIBLE},
              base::BindOnce(&LoadNotesMediaBytesBlocking, std::move(dir),
                             std::move(fn)),
              std::move(cb));
          return;
        }
        std::string rest = path.substr(16);  // len("kr-studio-media/")
        size_t dot = rest.find('.');
        std::string tok = (dot == std::string::npos) ? rest : rest.substr(0, dot);
        base::ThreadPool::PostTaskAndReplyWithResult(
            FROM_HERE, {base::MayBlock(), base::TaskPriority::USER_VISIBLE},
            base::BindOnce([](std::string t) {
              return kr_studio::StudioManager::Get().LoadPreviewBytesBlocking(t);
            }, std::move(tok)),
            std::move(cb));
      }));
}
