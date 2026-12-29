// Copyright 2026 Kubik Rubik.
#include "chrome/browser/ui/webui/new_tab_page_third_party/kr_network.h"

#include <windows.h>

#include "base/i18n/rtl.h"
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
    if (!op || ((*op != "status" && *op != "list") &&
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
  web_ui->AddMessageHandler(std::make_unique<KrNetworkHandler>());
}

void RegisterKrStudioSource(content::WebUIDataSource* source) {
  source->SetRequestFilter(
      base::BindRepeating([](const std::string& path) {
        return path.starts_with("kr-studio-media/");
      }),
      base::BindRepeating([](const std::string& path,
                             content::WebUIDataSource::GotDataCallback cb) {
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
