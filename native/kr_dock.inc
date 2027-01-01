// Copyright 2026 Kubik Rubik.
// KRbrowser 4.3 · KR Dock — Native Universal Sidebar Web Applications
// Included directly into chrome/browser/ui/views/frame/browser_view.cc so it
// compiles cleanly into browser_view.obj with zero ABI changes to BrowserView.

#include "content/public/browser/navigation_handle.h"
#include "content/public/browser/navigation_throttle.h"
#include "content/public/browser/navigation_throttle_registry.h"
#include "content/public/browser/navigation_entry.h"
#include "content/public/browser/page_navigator.h"
#include "chrome/browser/ui/tabs/tab_strip_model.h"
#include "base/strings/escape.h"
#include "base/task/single_thread_task_runner.h"
#include "url/origin.h"
#if BUILDFLAG(IS_WIN)
#include "ui/events/win/system_event_state_lookup.h"
#endif
#include <algorithm>
#include <array>
#include <cmath>
#include <map>
#include <memory>
#include <string>
#include <utility>
#include <vector>

#include "base/base64.h"
#include "base/functional/bind.h"
#include "base/i18n/rtl.h"
#include "base/memory/raw_ptr.h"
#include "base/memory/weak_ptr.h"
#include "base/strings/string_number_conversions.h"
#include "base/strings/string_util.h"
#include "base/strings/utf_string_conversions.h"
#include "base/task/cancelable_task_tracker.h"
#include "base/values.h"
#include "chrome/app/vector_icons/vector_icons.h"
#include "chrome/browser/content_settings/host_content_settings_map_factory.h"
#include "chrome/browser/favicon/favicon_service_factory.h"
#include "chrome/browser/favicon/favicon_utils.h"
#include "chrome/browser/file_select_helper.h"
#include "chrome/browser/media/webrtc/media_capture_devices_dispatcher.h"
#include "chrome/browser/performance_manager/public/side_panel_loading_policy.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/browser/ui/browser_tabstrip.h"
#include "chrome/browser/ui/views/frame/kr_dock_layout.h"
#include "components/content_settings/core/browser/host_content_settings_map.h"
#include "components/content_settings/core/common/content_settings.h"
#include "components/content_settings/core/common/content_settings_types.h"
#include "components/favicon/content/content_favicon_driver.h"
#include "components/favicon/core/favicon_driver_observer.h"
#include "components/favicon/core/favicon_service.h"
#include "components/permissions/permission_request_manager.h"
#include "components/prefs/pref_change_registrar.h"
#include "components/prefs/pref_service.h"
#include "components/vector_icons/vector_icons.h"
#include "content/public/browser/host_zoom_map.h"
#include "content/public/browser/navigation_controller.h"
#include "content/public/browser/navigation_entry.h"
#include "content/public/browser/render_frame_host.h"
#include "content/public/browser/web_contents.h"
#include "content/public/browser/web_contents_delegate.h"
#include "content/public/browser/web_contents_observer.h"
#include "net/base/registry_controlled_domains/registry_controlled_domain.h"
#include "third_party/blink/public/common/page/page_zoom.h"
#include "third_party/blink/public/common/user_agent/user_agent_metadata.h"
#include "third_party/blink/public/mojom/frame/fullscreen.mojom.h"
#include "third_party/skia/include/core/SkPath.h"
#include "ui/base/cursor/cursor.h"
#include "ui/events/keycodes/keyboard_codes.h"
#include "ui/base/metadata/metadata_header_macros.h"
#include "ui/base/metadata/metadata_impl_macros.h"
#include "ui/base/mojom/menu_source_type.mojom.h"
#include "ui/base/mojom/window_open_disposition.mojom.h"
#include "ui/gfx/animation/animation_delegate.h"
#include "ui/gfx/animation/slide_animation.h"
#include "ui/gfx/canvas.h"
#include "ui/gfx/font_list.h"
#include "ui/gfx/image/image.h"
#include "ui/gfx/image/image_skia.h"
#include "ui/gfx/image/image_skia_operations.h"
#include "ui/gfx/paint_vector_icon.h"
#include "ui/gfx/vector_icon_types.h"
#include "ui/menus/simple_menu_model.h"
#include "ui/views/background.h"
#include "ui/views/border.h"
#include "ui/views/bubble/bubble_dialog_delegate_view.h"
#include "ui/views/controls/button/button.h"
#include "ui/views/controls/button/label_button.h"
#include "ui/views/controls/label.h"
#include "ui/views/controls/menu/menu_runner.h"
#include "ui/views/controls/resize_area.h"
#include "ui/views/controls/resize_area_delegate.h"
#include "ui/views/controls/scroll_view.h"
#include "ui/views/controls/textfield/textfield.h"
#include "ui/views/controls/webview/webview.h"
#include "ui/views/layout/box_layout.h"
#include "ui/views/layout/fill_layout.h"
#include "ui/views/layout/flex_layout.h"
#include "ui/views/view.h"
#include "ui/views/view_tracker.h"
#include "ui/views/widget/widget.h"

namespace kr_dock {

namespace {

constexpr char kPrefEnabled[] = "kr.dock.enabled";
constexpr char kPrefSide[] = "kr.dock.side";
constexpr char kPrefOverlay[] = "kr.dock.overlay";
constexpr char kPrefApps[] = "kr.dock.apps";

constexpr int kRailWidth = 48;
constexpr int kHeaderHeight = 38;
constexpr int kResizeHandleWidth = 6;
constexpr int kMinPaneWidth = 320;
constexpr int kMaxPaneWidth = 900;
constexpr int kDefaultPaneWidth = 440;

struct PresetApp {
  const char* id;
  const char* name_ru;
  const char* name_en;
  const char* url;
  const char* accent;
  const char* glyph;
  int width;
  bool mobile_default;
};

constexpr std::array<PresetApp, 8> kPresets = {{
    {"tg", "Telegram Web", "Telegram Web", "https://web.telegram.org/a/", "#2AABEE", "TG", 460, false},
    {"wa", "WhatsApp Web", "WhatsApp Web", "https://web.whatsapp.com/", "#25D366", "WA", 460, false},
    {"vk", "ВКонтакте", "VK", "https://vk.com/", "#0077FF", "VK", 440, true},
    {"dc", "Discord", "Discord", "https://discord.com/app", "#5865F2", "DC", 520, false},
    {"gpt", "ChatGPT", "ChatGPT", "https://chatgpt.com/", "#10A37F", "AI", 500, false},
    {"gem", "Google Gemini", "Google Gemini", "https://gemini.google.com/", "#4285F4", "G", 500, false},
    {"gmail", "Gmail", "Gmail", "https://mail.google.com/", "#EA4335", "M", 500, false},
    {"ymail", "Яндекс Почта", "Yandex Mail", "https://mail.yandex.ru/", "#FFCC00", "Я", 500, false},
}};

struct DockAppConfig {
  std::string id;
  std::string name;
  std::string url;
  std::string icon;  // empty or "data:image/png;base64,..."
  std::string accent;
  std::string mode;           // "active" | "eco" | "unload"
  std::string notifications;  // "ask" | "allow" | "block"
  int width = kDefaultPaneWidth;
  bool mobile = false;
  int zoom = 100;  // 75..150 %
};

blink::UserAgentOverride MakeMobileUaOverride() {
  blink::UserAgentOverride ua;
  ua.ua_string_override =
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36";
  blink::UserAgentMetadata meta;
  meta.brand_version_list = {{"Chromium", "159"}, {"Not(A:Brand", "24"}};
  meta.brand_full_version_list = {{"Chromium", "159.0.8154.107"},
                                  {"Not(A:Brand", "24.0.0.0"}};
  meta.full_version = "159.0.8154.107";
  meta.platform = "Android";
  meta.platform_version = "14.0.0";
  meta.architecture = "";
  meta.model = "Pixel 8";
  meta.mobile = true;
  meta.bitness = "";
  meta.wow64 = false;
  meta.form_factors = {blink::kMobileFormFactor};
  ua.ua_metadata_override = std::move(meta);
  return ua;
}

bool IsRuLocale() {
  return base::i18n::GetConfiguredLocale().starts_with("ru");
}

SkColor ParseHexColor(const std::string& hex, SkColor fallback) {
  std::string s = hex;
  if (!s.empty() && s[0] == '#') s.erase(0, 1);
  if (s.size() != 6) return fallback;
  uint32_t v = 0;
  if (!base::HexStringToUInt(s, &v)) return fallback;
  return SkColorSetRGB((v >> 16) & 0xFF, (v >> 8) & 0xFF, v & 0xFF);
}

std::string NormalizeUrl(const std::string& raw) {
  std::string s = std::string(base::TrimWhitespaceASCII(raw, base::TRIM_ALL));
  if (s.empty()) return {};
  if (s.find("://") == std::string::npos) {
    s = "https://" + s;
  }
  GURL u(s);
  if (!u.is_valid() || (!u.SchemeIsHTTPOrHTTPS())) return {};
  return u.spec();
}

// Parse standard web-app unread indicators from document.title:
// e.g. "(3) Telegram", "(12) WhatsApp", "[5] Inbox", "(99+) VK",
// "Входящие (12) — Gmail", "Inbox (5) - Mail".
// Zero DOM polling; driven purely by WebContentsObserver::TitleWasSet.
int ParseUnreadFromTitle(const std::u16string& title) {
  if (title.empty()) return 0;
  for (size_t i = 0; i < title.size(); ++i) {
    char16_t open = title[i];
    if (open != u'(' && open != u'[') continue;
    char16_t close = (open == u'(') ? u')' : u']';
    size_t end = title.find(close, i + 1);
    if (end == std::u16string::npos || end <= i + 1 || end - i > 6) continue;
    int val = 0;
    bool ok = true;
    bool any_digit = false;
    for (size_t k = i + 1; k < end; ++k) {
      char16_t c = title[k];
      if (c >= u'0' && c <= u'9') {
        any_digit = true;
        val = std::min(999, val * 10 + (c - u'0'));
      } else if (c == u'+' && any_digit && k + 1 == end) {
        break;
      } else {
        ok = false;
        break;
      }
    }
    if (ok && any_digit && val > 0) return val;
  }
  return 0;
}

gfx::ImageSkia DecodeDataUriPng(const std::string& data_uri) {
  constexpr std::string_view kPrefix = "data:image/png;base64,";
  if (!data_uri.starts_with(kPrefix)) return gfx::ImageSkia();
  std::string decoded;
  if (!base::Base64Decode(data_uri.substr(kPrefix.size()), &decoded) ||
      decoded.empty()) {
    return gfx::ImageSkia();
  }
  auto img = gfx::Image::CreateFrom1xPNGBytes(base::as_byte_span(decoded));
  if (img.IsEmpty()) return gfx::ImageSkia();
  return img.AsImageSkia();
}

std::vector<DockAppConfig> ReadAppsFromPrefs(PrefService* prefs) {
  std::vector<DockAppConfig> out;
  if (!prefs || !prefs->FindPreference(kPrefApps)) return out;
  const auto& list = prefs->GetList(kPrefApps);
  for (const auto& item : list) {
    const auto* d = item.GetIfDict();
    if (!d) continue;
    const std::string* id = d->FindString("id");
    const std::string* url = d->FindString("url");
    if (!id || id->empty() || !url || url->empty()) continue;
    DockAppConfig cfg;
    cfg.id = *id;
    cfg.url = *url;
    cfg.name = d->FindString("name") ? *d->FindString("name") : cfg.id;
    cfg.icon = d->FindString("icon") ? *d->FindString("icon") : "";
    cfg.accent = d->FindString("accent") ? *d->FindString("accent") : "#5BB6F5";
    cfg.mode = d->FindString("mode") ? *d->FindString("mode") : "eco";
    if (cfg.mode != "active" && cfg.mode != "eco" && cfg.mode != "unload") {
      cfg.mode = "eco";
    }
    cfg.notifications =
        d->FindString("notifications") ? *d->FindString("notifications") : "ask";
    cfg.width = std::clamp(d->FindInt("width").value_or(kDefaultPaneWidth),
                           kMinPaneWidth, kMaxPaneWidth);
    cfg.mobile = d->FindBool("mobile").value_or(cfg.id == "vk");
    cfg.zoom = std::clamp(d->FindInt("zoom").value_or(100), 50, 150);
    out.push_back(std::move(cfg));
  }
  return out;
}

void WriteAppsToPrefs(PrefService* prefs,
                      const std::vector<DockAppConfig>& apps) {
  if (!prefs || !prefs->FindPreference(kPrefApps)) return;
  base::ListValue list;
  for (const auto& a : apps) {
    base::DictValue d;
    d.Set("id", a.id);
    d.Set("name", a.name);
    d.Set("url", a.url);
    d.Set("icon", a.icon);
    d.Set("accent", a.accent);
    d.Set("mode", a.mode);
    d.Set("notifications", a.notifications);
    d.Set("width", std::clamp(a.width, kMinPaneWidth, kMaxPaneWidth));
    d.Set("mobile", a.mobile);
    d.Set("zoom", std::clamp(a.zoom, 50, 150));
    list.Append(std::move(d));
  }
  prefs->SetList(kPrefApps, std::move(list));
}

class KrDockView;

// Static registry mapping BrowserView* -> KrDockView* (zero BrowserView ABI changes).
std::map<const views::View*, KrDockView*>& DockRegistry() {
  static auto* reg = new std::map<const views::View*, KrDockView*>();
  return *reg;
}

// ============================================================================
// KrDockAppHost — owns a real content::WebContents for one sidebar web app.
// Lazily created on first open; supports JS, Cookies, IndexedDB, Service
// Workers, FileChooser, Media/Calls, Notifications, OAuth popups & external tabs.
// ============================================================================
class KrDockAppHost final : public content::WebContentsDelegate,
                            public content::WebContentsObserver,
                            public favicon::FaviconDriverObserver {
 public:
  KrDockAppHost(BrowserView* browser_view,
                const DockAppConfig& cfg,
                base::RepeatingClosure on_state_changed,
                base::RepeatingCallback<void(bool)> on_fullscreen_changed);
  ~KrDockAppHost() override;

  const DockAppConfig& config() const { return cfg_; }
  void UpdateConfig(const DockAppConfig& cfg);

  bool IsLoaded() const { return web_contents_ != nullptr; }
  bool IsAudible() const {
    return web_contents_ && web_contents_->IsCurrentlyAudible();
  }
  int unread_count() const { return unread_count_; }
  const gfx::ImageSkia& icon() const { return icon_; }
  std::string current_url() const {
    if (web_contents_) {
      const GURL& u = web_contents_->GetLastCommittedURL();
      if (u.is_valid()) return u.spec();
    }
    return cfg_.url;
  }
  std::string current_title() const {
    if (web_contents_) {
      std::u16string t = web_contents_->GetTitle();
      if (!t.empty()) return base::UTF16ToUTF8(t);
    }
    return cfg_.name;
  }

  content::WebContents* EnsureLoaded(bool load_home = true);
  void ApplyMobileUa(bool reload_now);
  void ApplyZoom();
  void SetZoomPercent(int zoom_pct);
  void OnBecameVisible();
  void OnBecameHidden();
  void Reload();
  void GoBack();
  bool CanGoBack() const;
  void UnloadNow(bool force);
  void RefreshIcon();

  // content::WebContentsDelegate:
  content::WebContents* OpenURLFromTab(
      content::WebContents* source,
      const content::OpenURLParams& params,
      base::OnceCallback<void(content::NavigationHandle&)>
          navigation_handle_callback) override;
  content::WebContents* AddNewContents(
      content::WebContents* source,
      std::unique_ptr<content::WebContents> new_contents,
      const GURL& target_url,
      WindowOpenDisposition disposition,
      const blink::mojom::WindowFeatures& window_features,
      bool user_gesture,
      bool* was_blocked) override;
  void RunFileChooser(content::RenderFrameHost* render_frame_host,
                      scoped_refptr<content::FileSelectListener> listener,
                      const blink::mojom::FileChooserParams& params) override;
  void RequestMediaAccessPermission(
      content::WebContents* web_contents,
      const content::MediaStreamRequest& request,
      content::MediaResponseCallback callback) override;
  bool CheckMediaAccessPermission(
      content::RenderFrameHost* render_frame_host,
      const url::Origin& security_origin,
      blink::mojom::MediaStreamType type) override;
  content::KeyboardEventProcessingResult PreHandleKeyboardEvent(
      content::WebContents* source,
      const input::NativeWebKeyboardEvent& event) override;
  bool HandleKeyboardEvent(
      content::WebContents* source,
      const input::NativeWebKeyboardEvent& event) override;
  void ContentsZoomChange(bool zoom_in) override;
  void EnterFullscreenModeForTab(
      content::RenderFrameHost* requesting_frame,
      const blink::mojom::FullscreenOptions& options) override;
  void ExitFullscreenModeForTab(content::WebContents* web_contents) override;
  bool IsFullscreenForTabOrPending(
      const content::WebContents* web_contents) override;
  void ExitFullscreenIfActive();

  // content::WebContentsObserver:
  void TitleWasSet(content::NavigationEntry* entry) override;
  void OnAudioStateChanged(bool audible) override;
  void PrimaryPageChanged(content::Page& page) override;

  // favicon::FaviconDriverObserver:
  void OnFaviconUpdated(favicon::FaviconDriver* favicon_driver,
                        NotificationIconType notification_icon_type,
                        const GURL& icon_url,
                        bool icon_url_changed,
                        const gfx::Image& image) override;

 private:
  void OnCachedFaviconResult(
      const favicon_base::FaviconImageResult& image_result);

  raw_ptr<BrowserView> browser_view_ = nullptr;
  DockAppConfig cfg_;
  base::RepeatingClosure on_state_changed_;
  base::RepeatingCallback<void(bool)> on_fullscreen_changed_;
  std::unique_ptr<content::WebContents> web_contents_;
  raw_ptr<favicon::ContentFaviconDriver> favicon_driver_ = nullptr;
  gfx::ImageSkia icon_;
  int unread_count_ = 0;
  bool is_fullscreen_ = false;
  base::CancelableTaskTracker favicon_tracker_;
  base::WeakPtrFactory<KrDockAppHost> weak_{this};
};

KrDockAppHost::KrDockAppHost(
    BrowserView* browser_view,
    const DockAppConfig& cfg,
    base::RepeatingClosure on_state_changed,
    base::RepeatingCallback<void(bool)> on_fullscreen_changed)
    : browser_view_(browser_view),
      cfg_(cfg),
      on_state_changed_(std::move(on_state_changed)),
      on_fullscreen_changed_(std::move(on_fullscreen_changed)) {
  RefreshIcon();
}

KrDockAppHost::~KrDockAppHost() {
  UnloadNow(true);
}

void KrDockAppHost::UpdateConfig(const DockAppConfig& cfg) {
  const bool url_changed = (cfg_.url != cfg.url);
  const bool icon_changed = (cfg_.icon != cfg.icon);
  const bool notif_changed = (cfg_.notifications != cfg.notifications);
  const bool mobile_changed = (cfg_.mobile != cfg.mobile);
  const bool zoom_changed = (cfg_.zoom != cfg.zoom);
  cfg_ = cfg;
  if (notif_changed && browser_view_ && browser_view_->GetProfile()) {
    ApplyNotificationSetting(browser_view_->GetProfile(), cfg_.url,
                             cfg_.notifications);
  }
  if (icon_changed || url_changed) {
    RefreshIcon();
  }
  if (mobile_changed && web_contents_) {
    ApplyMobileUa(!url_changed);
  }
  if (zoom_changed && web_contents_) {
    ApplyZoom();
  }
  if (url_changed && web_contents_) {
    GURL u(cfg_.url);
    if (u.is_valid()) {
      content::NavigationController::LoadURLParams lp(u);
      lp.transition_type = ui::PAGE_TRANSITION_AUTO_BOOKMARK;
      lp.override_user_agent =
          cfg_.mobile ? content::NavigationController::UA_OVERRIDE_TRUE
                      : content::NavigationController::UA_OVERRIDE_FALSE;
      web_contents_->GetController().LoadURLWithParams(lp);
    }
  }
}

void KrDockAppHost::RefreshIcon() {
  if (!cfg_.icon.empty()) {
    gfx::ImageSkia custom = DecodeDataUriPng(cfg_.icon);
    if (!custom.isNull()) {
      icon_ = custom;
      if (on_state_changed_) on_state_changed_.Run();
      return;
    }
  }
  if (favicon_driver_ && favicon_driver_->FaviconIsValid()) {
    gfx::Image img = favicon_driver_->GetFavicon();
    if (!img.IsEmpty()) {
      icon_ = img.AsImageSkia();
      if (on_state_changed_) on_state_changed_.Run();
      return;
    }
  }
  // Query Chromium FaviconService cache without loading WebContents (lazy!).
  if (browser_view_ && browser_view_->GetProfile()) {
    auto* svc = FaviconServiceFactory::GetForProfile(
        browser_view_->GetProfile(), ServiceAccessType::EXPLICIT_ACCESS);
    GURL u(cfg_.url);
    if (svc && u.is_valid()) {
      favicon_tracker_.TryCancelAll();
      svc->GetFaviconImageForPageURL(
          u,
          base::BindOnce(&KrDockAppHost::OnCachedFaviconResult,
                         weak_.GetWeakPtr()),
          &favicon_tracker_);
    }
  }
}

void KrDockAppHost::OnCachedFaviconResult(
    const favicon_base::FaviconImageResult& image_result) {
  if (!cfg_.icon.empty()) return;
  if (!image_result.image.IsEmpty()) {
    icon_ = image_result.image.AsImageSkia();
    if (on_state_changed_) on_state_changed_.Run();
  }
}

content::WebContents* KrDockAppHost::EnsureLoaded(bool load_home) {
  if (web_contents_) return web_contents_.get();
  if (!browser_view_ || !browser_view_->GetProfile()) return nullptr;

  Profile* profile = browser_view_->GetProfile();
  ApplyNotificationSetting(profile, cfg_.url, cfg_.notifications);

  content::WebContents::CreateParams params(profile);
  params.initially_hidden = false;
  web_contents_ = content::WebContents::Create(params);
  web_contents_->SetDelegate(this);
  content::WebContentsObserver::Observe(web_contents_.get());

  // Attach essential Chromium helpers for permissions, favicons & KRbrowser
  // features (Smart Layout, Selection Translate, Media Hunter video/audio).
  permissions::PermissionRequestManager::CreateForWebContents(
      web_contents_.get());
  favicon::CreateContentFaviconDriverForWebContents(web_contents_.get());
  AttachKrTabHelpers(web_contents_.get());
  favicon_driver_ =
      favicon::ContentFaviconDriver::FromWebContents(web_contents_.get());
  if (favicon_driver_) {
    favicon_driver_->AddObserver(this);
  }

  ApplyMobileUa(false);

  GURL target(cfg_.url);
  if (load_home && target.is_valid()) {
    content::NavigationController::LoadURLParams load_params(target);
    load_params.transition_type = ui::PAGE_TRANSITION_AUTO_BOOKMARK;
    load_params.override_user_agent =
        cfg_.mobile ? content::NavigationController::UA_OVERRIDE_TRUE
                    : content::NavigationController::UA_OVERRIDE_FALSE;
    web_contents_->GetController().LoadURLWithParams(load_params);
  }
  ApplyZoom();
  if (on_state_changed_) on_state_changed_.Run();
  return web_contents_.get();
}

void KrDockAppHost::ApplyMobileUa(bool reload_now) {
  if (!web_contents_) return;
  if (cfg_.mobile) {
    web_contents_->SetUserAgentOverride(MakeMobileUaOverride(), false);
  } else {
    web_contents_->SetUserAgentOverride(blink::UserAgentOverride(), false);
  }
  if (auto* entry = web_contents_->GetController().GetLastCommittedEntry()) {
    entry->SetIsOverridingUserAgent(cfg_.mobile);
  }
  if (reload_now) {
    const GURL cur = web_contents_->GetLastCommittedURL();
    const std::string host = cur.is_valid() ? std::string(cur.GetHost()) : "";
    const auto ua_mode =
        cfg_.mobile ? content::NavigationController::UA_OVERRIDE_TRUE
                    : content::NavigationController::UA_OVERRIDE_FALSE;
    if (!cfg_.mobile && host.starts_with("m.")) {
      GURL::Replacements rep;
      std::string desktop_host = host.substr(2);
      rep.SetHostStr(desktop_host);
      content::NavigationController::LoadURLParams lp(
          cur.ReplaceComponents(rep));
      lp.override_user_agent = ua_mode;
      web_contents_->GetController().LoadURLWithParams(lp);
    } else if (host == "mail.google.com" || host == "mail.yandex.ru") {
      // Gmail (/mail/u/0/) and Yandex Mail pin layout to path; re-entering
      // root URL lets the server redirect cleanly to mobile or desktop view.
      GURL root_u(cfg_.url);
      if (root_u.is_valid()) {
        content::NavigationController::LoadURLParams lp(root_u);
        lp.override_user_agent = ua_mode;
        web_contents_->GetController().LoadURLWithParams(lp);
      } else {
        web_contents_->GetController().Reload(content::ReloadType::NORMAL, true);
      }
    } else {
      web_contents_->GetController().Reload(
          content::ReloadType::NORMAL, /*check_for_repost=*/true);
    }
  }
}

void KrDockAppHost::ApplyZoom() {
  if (!web_contents_) return;
  auto* rfh = web_contents_->GetPrimaryMainFrame();
  if (!rfh) return;
  auto* zoom_map = content::HostZoomMap::GetForWebContents(web_contents_.get());
  if (!zoom_map) return;
  const double level =
      blink::ZoomFactorToZoomLevel(std::clamp(cfg_.zoom, 50, 150) / 100.0);
  zoom_map->SetTemporaryZoomLevel(rfh->GetGlobalId(), level);
}

void KrDockAppHost::SetZoomPercent(int zoom_pct) {
  const int next = std::clamp(zoom_pct, 50, 150);
  if (next == cfg_.zoom) return;
  cfg_.zoom = next;
  ApplyZoom();
  if (browser_view_ && browser_view_->GetProfile()) {
    auto* prefs = browser_view_->GetProfile()->GetPrefs();
    auto list = ReadAppsFromPrefs(prefs);
    for (auto& a : list) {
      if (a.id == cfg_.id) {
        a.zoom = next;
        break;
      }
    }
    WriteAppsToPrefs(prefs, list);
  }
}

void KrDockAppHost::OnBecameVisible() {
  if (web_contents_) {
    web_contents_->WasShown();
  }
}

void KrDockAppHost::OnBecameHidden() {
  ExitFullscreenIfActive();
  if (!web_contents_) return;
  // Never interrupt an active call / audio playback / active download.
  if (web_contents_->IsCurrentlyAudible()) {
    web_contents_->WasOccluded();
    return;
  }
  if (cfg_.mode == "unload") {
    UnloadNow(false);
    return;
  }
  if (cfg_.mode == "active") {
    web_contents_->WasOccluded();
  } else {
    // "eco": let Chromium apply standard background throttling / freezing while
    // keeping Service Workers, Push Notifications & session state intact.
    web_contents_->WasHidden();
  }
}

void KrDockAppHost::Reload() {
  if (web_contents_) {
    web_contents_->GetController().Reload(content::ReloadType::NORMAL, false);
  }
}

void KrDockAppHost::GoBack() {
  if (web_contents_ && web_contents_->GetController().CanGoBack()) {
    web_contents_->GetController().GoBack();
  }
}

bool KrDockAppHost::CanGoBack() const {
  return web_contents_ && web_contents_->GetController().CanGoBack();
}

void KrDockAppHost::UnloadNow(bool force) {
  ExitFullscreenIfActive();
  if (!web_contents_) return;
  if (!force && web_contents_->IsCurrentlyAudible()) {
    web_contents_->WasOccluded();
    return;
  }
  if (favicon_driver_) {
    favicon_driver_->RemoveObserver(this);
    favicon_driver_ = nullptr;
  }
  content::WebContentsObserver::Observe(nullptr);
  web_contents_->SetDelegate(nullptr);
  web_contents_.reset();
  unread_count_ = 0;
  if (on_state_changed_) on_state_changed_.Run();
}

content::WebContents* KrDockAppHost::OpenURLFromTab(
    content::WebContents* source,
    const content::OpenURLParams& params,
    base::OnceCallback<void(content::NavigationHandle&)>
        navigation_handle_callback) {
  if (!browser_view_ || !browser_view_->browser()) return nullptr;
  const bool open_in_tab =
      params.disposition == WindowOpenDisposition::kNewForegroundTab ||
      params.disposition == WindowOpenDisposition::kNewBackgroundTab ||
      params.disposition == WindowOpenDisposition::kNewWindow ||
      params.disposition == WindowOpenDisposition::kNewPopup;
  if (open_in_tab) {
    // Open external links in a normal browser tab so the app stays clean.
    const bool fg =
        params.disposition != WindowOpenDisposition::kNewBackgroundTab;
    return chrome::AddAndReturnTabAt(browser_view_->browser(), params.url, -1,
                                     fg);
  }
  if (web_contents_) {
    content::NavigationController::LoadURLParams load_params(params);
    base::WeakPtr<content::NavigationHandle> handle =
        web_contents_->GetController().LoadURLWithParams(load_params);
    if (navigation_handle_callback && handle) {
      std::move(navigation_handle_callback).Run(*handle);
    }
    return web_contents_.get();
  }
  return nullptr;
}

content::WebContents* KrDockAppHost::AddNewContents(
    content::WebContents* source,
    std::unique_ptr<content::WebContents> new_contents,
    const GURL& target_url,
    WindowOpenDisposition disposition,
    const blink::mojom::WindowFeatures& window_features,
    bool user_gesture,
    bool* was_blocked) {
  if (!browser_view_ || !browser_view_->browser()) {
    if (was_blocked) *was_blocked = true;
    return nullptr;
  }
  if (was_blocked) *was_blocked = false;
  // Delegate directly to Chromium's native AddWebContents: preserves
  // window.opener for Google/VK/Telegram/Discord OAuth popups and opens
  // target="_blank" external links in regular browser tabs.
  return chrome::AddWebContents(
      browser_view_->browser(), source, std::move(new_contents), target_url,
      disposition, window_features,
      NavigateParams::WindowAction::kShowWindow, user_gesture);
}

void KrDockAppHost::RunFileChooser(
    content::RenderFrameHost* render_frame_host,
    scoped_refptr<content::FileSelectListener> listener,
    const blink::mojom::FileChooserParams& params) {
  FileSelectHelper::RunFileChooser(render_frame_host, std::move(listener),
                                   params);
}

void KrDockAppHost::RequestMediaAccessPermission(
    content::WebContents* web_contents,
    const content::MediaStreamRequest& request,
    content::MediaResponseCallback callback) {
  MediaCaptureDevicesDispatcher::GetInstance()->ProcessMediaAccessRequest(
      web_contents, request, std::move(callback), nullptr);
}

bool KrDockAppHost::CheckMediaAccessPermission(
    content::RenderFrameHost* render_frame_host,
    const url::Origin& security_origin,
    blink::mojom::MediaStreamType type) {
  return MediaCaptureDevicesDispatcher::GetInstance()
      ->CheckMediaAccessPermission(render_frame_host, security_origin, type,
                                   nullptr);
}

content::KeyboardEventProcessingResult KrDockAppHost::PreHandleKeyboardEvent(
    content::WebContents* source,
    const input::NativeWebKeyboardEvent& event) {
  if (is_fullscreen_ &&
      event.GetType() == blink::WebInputEvent::Type::kRawKeyDown &&
      event.windows_key_code == ui::VKEY_ESCAPE) {
    if (web_contents_) {
      web_contents_->ExitFullscreen(/*will_cause_resize=*/true);
    }
    ExitFullscreenIfActive();
    return content::KeyboardEventProcessingResult::HANDLED;
  }
  if (event.GetType() == blink::WebInputEvent::Type::kRawKeyDown &&
      (event.GetModifiers() & blink::WebInputEvent::kControlKey) &&
      !(event.GetModifiers() & blink::WebInputEvent::kAltKey)) {
    if (event.windows_key_code == ui::VKEY_OEM_PLUS ||
        event.windows_key_code == ui::VKEY_ADD) {
      SetZoomPercent(cfg_.zoom + 10);
      return content::KeyboardEventProcessingResult::HANDLED;
    }
    if (event.windows_key_code == ui::VKEY_OEM_MINUS ||
        event.windows_key_code == ui::VKEY_SUBTRACT) {
      SetZoomPercent(cfg_.zoom - 10);
      return content::KeyboardEventProcessingResult::HANDLED;
    }
    if (event.windows_key_code == ui::VKEY_0 ||
        event.windows_key_code == ui::VKEY_NUMPAD0) {
      SetZoomPercent(100);
      return content::KeyboardEventProcessingResult::HANDLED;
    }
  }
  return content::KeyboardEventProcessingResult::NOT_HANDLED;
}

bool KrDockAppHost::HandleKeyboardEvent(
    content::WebContents* source,
    const input::NativeWebKeyboardEvent& event) {
  return false;
}

void KrDockAppHost::ContentsZoomChange(bool zoom_in) {
  SetZoomPercent(cfg_.zoom + (zoom_in ? 10 : -10));
}

void KrDockAppHost::EnterFullscreenModeForTab(
    content::RenderFrameHost* requesting_frame,
    const blink::mojom::FullscreenOptions& options) {
  is_fullscreen_ = true;
  if (on_fullscreen_changed_) on_fullscreen_changed_.Run(true);
}

void KrDockAppHost::ExitFullscreenModeForTab(
    content::WebContents* web_contents) {
  ExitFullscreenIfActive();
}

bool KrDockAppHost::IsFullscreenForTabOrPending(
    const content::WebContents* web_contents) {
  return is_fullscreen_;
}

void KrDockAppHost::ExitFullscreenIfActive() {
  if (!is_fullscreen_) return;
  is_fullscreen_ = false;
  if (on_fullscreen_changed_) on_fullscreen_changed_.Run(false);
}

void KrDockAppHost::PrimaryPageChanged(content::Page& page) {
  ApplyZoom();
}

void KrDockAppHost::TitleWasSet(content::NavigationEntry* entry) {
  if (!web_contents_) return;
  const int next = ParseUnreadFromTitle(web_contents_->GetTitle());
  if (next != unread_count_) {
    unread_count_ = next;
    if (on_state_changed_) on_state_changed_.Run();
  }
}

void KrDockAppHost::OnAudioStateChanged(bool audible) {
  if (on_state_changed_) on_state_changed_.Run();
}

void KrDockAppHost::OnFaviconUpdated(
    favicon::FaviconDriver* favicon_driver,
    NotificationIconType notification_icon_type,
    const GURL& icon_url,
    bool icon_url_changed,
    const gfx::Image& image) {
  if (!cfg_.icon.empty()) return;  // User chose a custom icon.
  if (!image.IsEmpty()) {
    icon_ = image.AsImageSkia();
    if (on_state_changed_) on_state_changed_.Run();
  }
}

// ============================================================================
// KrDockTileButton — tactile Dark Liquid Matte icon button on the rail.
// Supports active glow bar, loaded dot, unread badge, audio dot, drag-reorder,
// and right-click context menu.
// ============================================================================
class KrDockTileButton final : public views::Button {
  METADATA_HEADER(KrDockTileButton, views::Button)

 public:
  KrDockTileButton(std::string app_id,
                   std::u16string name,
                   SkColor accent,
                   bool right_side,
                   base::RepeatingCallback<void(const std::string&)> on_click,
                   base::RepeatingCallback<void(const std::string&, gfx::Point)>
                       on_context_menu,
                   base::RepeatingCallback<void(const std::string&, int)>
                       on_drag_reorder);
  ~KrDockTileButton() override;

  const std::string& app_id() const { return app_id_; }
  void UpdateVisuals(const gfx::ImageSkia& icon,
                     bool active,
                     bool loaded,
                     bool audible,
                     int unread,
                     bool right_side,
                     const std::u16string& tooltip);

  // views::View:
  void PaintButtonContents(gfx::Canvas* canvas) override;
  bool OnMousePressed(const ui::MouseEvent& event) override;
  bool OnMouseDragged(const ui::MouseEvent& event) override;
  void OnMouseReleased(const ui::MouseEvent& event) override;
  void OnMouseCaptureLost() override;

 private:
  std::string app_id_;
  std::u16string name_;
  SkColor accent_;
  bool right_side_ = false;
  bool active_ = false;
  bool loaded_ = false;
  bool audible_ = false;
  int unread_ = 0;
  gfx::ImageSkia icon_;
  bool dragging_ = false;
  int press_y_ = 0;
  base::RepeatingCallback<void(const std::string&)> on_click_;
  base::RepeatingCallback<void(const std::string&, gfx::Point)> on_context_menu_;
  base::RepeatingCallback<void(const std::string&, int)> on_drag_reorder_;
};

KrDockTileButton::KrDockTileButton(
    std::string app_id,
    std::u16string name,
    SkColor accent,
    bool right_side,
    base::RepeatingCallback<void(const std::string&)> on_click,
    base::RepeatingCallback<void(const std::string&, gfx::Point)>
        on_context_menu,
    base::RepeatingCallback<void(const std::string&, int)> on_drag_reorder)
    : views::Button(base::BindRepeating(
          [](KrDockTileButton* self) {
            if (!self->dragging_ && self->on_click_) {
              self->on_click_.Run(self->app_id_);
            }
          },
          base::Unretained(this))),
      app_id_(std::move(app_id)),
      name_(std::move(name)),
      accent_(accent),
      right_side_(right_side),
      on_click_(std::move(on_click)),
      on_context_menu_(std::move(on_context_menu)),
      on_drag_reorder_(std::move(on_drag_reorder)) {
  SetPreferredSize(gfx::Size(kRailWidth, 44));
  SetTooltipText(name_);
  SetFocusBehavior(FocusBehavior::ACCESSIBLE_ONLY);
}

KrDockTileButton::~KrDockTileButton() = default;

void KrDockTileButton::UpdateVisuals(const gfx::ImageSkia& icon,
                                     bool active,
                                     bool loaded,
                                     bool audible,
                                     int unread,
                                     bool right_side,
                                     const std::u16string& tooltip) {
  icon_ = icon;
  active_ = active;
  loaded_ = loaded;
  audible_ = audible;
  unread_ = unread;
  right_side_ = right_side;
  SetTooltipText(tooltip);
  SchedulePaint();
}

void KrDockTileButton::PaintButtonContents(gfx::Canvas* canvas) {
  const gfx::Rect b = GetLocalBounds();
  const int tile_sz = 34;
  gfx::Rect tile((b.width() - tile_sz) / 2, (b.height() - tile_sz) / 2, tile_sz,
                 tile_sz);

  // Active / hover rounded matte glass tile
  cc::PaintFlags bg;
  bg.setAntiAlias(true);
  if (active_) {
    bg.setColor(SkColorSetA(accent_, 46));
  } else if (GetState() == STATE_HOVERED || GetState() == STATE_PRESSED) {
    bg.setColor(SkColorSetARGB(28, 255, 255, 255));
  } else {
    bg.setColor(SkColorSetARGB(12, 255, 255, 255));
  }
  canvas->DrawRoundRect(gfx::RectF(tile), 11.0f, bg);

  // Subtle top border
  cc::PaintFlags border;
  border.setAntiAlias(true);
  border.setStyle(cc::PaintFlags::kStroke_Style);
  border.setStrokeWidth(1.0f);
  border.setColor(active_ ? SkColorSetA(accent_, 150)
                          : SkColorSetARGB(24, 255, 255, 255));
  canvas->DrawRoundRect(gfx::RectF(tile), 11.0f, border);

  // Active accent indicator pill on the window-edge side
  if (active_) {
    cc::PaintFlags bar;
    bar.setAntiAlias(true);
    bar.setColor(accent_);
    const int bar_x = right_side_ ? b.width() - 3 : 0;
    canvas->DrawRoundRect(gfx::RectF(bar_x, b.height() / 2 - 10, 3, 20), 1.5f,
                          bar);
  } else if (loaded_) {
    // Subtle dot showing the app is alive in background
    cc::PaintFlags dot;
    dot.setAntiAlias(true);
    dot.setColor(SkColorSetA(accent_, 170));
    const int dot_x = right_side_ ? b.width() - 4 : 1;
    canvas->DrawCircle(gfx::PointF(dot_x + 1.5f, b.height() / 2.0f), 2.0f, dot);
  }

  // App icon (favicon/custom PNG) or clean monogram
  if (!icon_.isNull()) {
    const int ico_sz = 20;
    gfx::ImageSkia scaled = gfx::ImageSkiaOperations::CreateResizedImage(
        icon_, skia::ImageOperations::RESIZE_BEST, gfx::Size(ico_sz, ico_sz));
    canvas->DrawImageInt(scaled, tile.x() + (tile_sz - ico_sz) / 2,
                         tile.y() + (tile_sz - ico_sz) / 2);
  } else {
    cc::PaintFlags circ;
    circ.setAntiAlias(true);
    circ.setColor(SkColorSetA(accent_, 58));
    canvas->DrawCircle(gfx::PointF(tile.CenterPoint()), 11.5f, circ);
    std::u16string glyph = name_.empty() ? u"?" : name_.substr(0, 1);
    for (const auto& p : kPresets) {
      if (app_id_ == p.id) {
        glyph = base::UTF8ToUTF16(p.glyph);
        break;
      }
    }
    gfx::FontList font("Segoe UI, 11px");
    canvas->DrawStringRectWithFlags(
        glyph, font, SkColorSetRGB(238, 244, 250), tile,
        gfx::Canvas::TEXT_ALIGN_CENTER | gfx::Canvas::NO_SUBPIXEL_RENDERING);
  }

  // Unread counter badge (top-right)
  if (unread_ > 0) {
    std::u16string txt =
        unread_ > 99 ? u"99+" : base::NumberToString16(unread_);
    const int bw = txt.size() > 2 ? 22 : (txt.size() > 1 ? 18 : 14);
    gfx::Rect badge(tile.right() - bw + 4, tile.y() - 3, bw, 14);
    cc::PaintFlags bf;
    bf.setAntiAlias(true);
    bf.setColor(SkColorSetRGB(235, 77, 75));
    canvas->DrawRoundRect(gfx::RectF(badge), 7.0f, bf);
    gfx::FontList bfont("Segoe UI, 9px");
    canvas->DrawStringRectWithFlags(txt, bfont, SK_ColorWHITE, badge,
                                    gfx::Canvas::TEXT_ALIGN_CENTER);
  } else if (audible_) {
    // Audio playing dot (bottom-right)
    cc::PaintFlags af;
    af.setAntiAlias(true);
    af.setColor(SkColorSetRGB(74, 222, 128));
    canvas->DrawCircle(gfx::PointF(tile.right() - 2, tile.bottom() - 2), 4.0f,
                       af);
  }
}

bool KrDockTileButton::OnMousePressed(const ui::MouseEvent& event) {
  if (event.IsRightMouseButton()) {
    gfx::Point pt = event.location();
    views::View::ConvertPointToScreen(this, &pt);
    if (on_context_menu_) on_context_menu_.Run(app_id_, pt);
    return true;
  }
  dragging_ = false;
  press_y_ = event.y();
  return views::Button::OnMousePressed(event);
}

bool KrDockTileButton::OnMouseDragged(const ui::MouseEvent& event) {
  if (event.IsLeftMouseButton()) {
    const int dy = event.y() - press_y_;
    if (std::abs(dy) >= 26) {
      dragging_ = true;
      press_y_ = event.y();
      if (on_drag_reorder_) {
        on_drag_reorder_.Run(app_id_, dy > 0 ? 1 : -1);
      }
      return true;
    }
  }
  return views::Button::OnMouseDragged(event);
}

void KrDockTileButton::OnMouseReleased(const ui::MouseEvent& event) {
  if (dragging_) {
    dragging_ = false;
    SetState(STATE_NORMAL);
    return;
  }
  views::Button::OnMouseReleased(event);
}

void KrDockTileButton::OnMouseCaptureLost() {
  dragging_ = false;
  views::Button::OnMouseCaptureLost();
}

BEGIN_METADATA(KrDockTileButton)
END_METADATA

// ============================================================================
// KrDockIconButton — clean Dark Liquid Matte vector icon button matching
// KRbrowser's native toolbar (transparent at rest, soft glass hover/toggled).
// ============================================================================
class KrDockIconButton final : public views::Button {
  METADATA_HEADER(KrDockIconButton, views::Button)

 public:
  KrDockIconButton(base::RepeatingClosure cb,
                   const gfx::VectorIcon* icon,
                   int icon_size,
                   int box_size,
                   int radius,
                   std::u16string tooltip)
      : views::Button(std::move(cb)),
        icon_(icon),
        icon_size_(icon_size),
        radius_(radius) {
    SetPreferredSize(gfx::Size(box_size, box_size));
    SetTooltipText(std::move(tooltip));
    SetFocusBehavior(FocusBehavior::ACCESSIBLE_ONLY);
  }
  ~KrDockIconButton() override;

  void SetIcon(const gfx::VectorIcon* icon) {
    if (icon_ != icon) {
      icon_ = icon;
      SchedulePaint();
    }
  }
  void SetToggled(bool toggled) {
    if (toggled_ != toggled) {
      toggled_ = toggled;
      SchedulePaint();
    }
  }

  void PaintButtonContents(gfx::Canvas* canvas) override;

 private:
  raw_ptr<const gfx::VectorIcon> icon_ = nullptr;
  int icon_size_ = 16;
  int radius_ = 8;
  bool toggled_ = false;
};

KrDockIconButton::~KrDockIconButton() = default;

void KrDockIconButton::PaintButtonContents(gfx::Canvas* canvas) {
  const gfx::Rect b = GetLocalBounds();
  const bool hovered =
      GetState() == STATE_HOVERED || GetState() == STATE_PRESSED;
  const bool disabled = GetState() == STATE_DISABLED;

  if (toggled_ || hovered) {
    cc::PaintFlags bg;
    bg.setAntiAlias(true);
    if (toggled_) {
      bg.setColor(hovered ? SkColorSetARGB(52, 91, 182, 245)
                          : SkColorSetARGB(34, 91, 182, 245));
    } else {
      bg.setColor(GetState() == STATE_PRESSED
                      ? SkColorSetARGB(34, 255, 255, 255)
                      : SkColorSetARGB(20, 255, 255, 255));
    }
    canvas->DrawRoundRect(gfx::RectF(b), static_cast<float>(radius_), bg);

    if (toggled_) {
      cc::PaintFlags stroke;
      stroke.setAntiAlias(true);
      stroke.setStyle(cc::PaintFlags::kStroke_Style);
      stroke.setStrokeWidth(1.0f);
      stroke.setColor(SkColorSetARGB(90, 130, 212, 255));
      gfx::RectF inset(b);
      inset.Inset(0.5f);
      canvas->DrawRoundRect(inset, static_cast<float>(radius_), stroke);
    }
  }

  if (icon_) {
    SkColor col = SkColorSetRGB(168, 188, 208);
    if (disabled) {
      col = SkColorSetARGB(72, 168, 188, 208);
    } else if (toggled_) {
      col = SkColorSetRGB(130, 212, 255);
    } else if (hovered) {
      col = SkColorSetRGB(234, 242, 250);
    }
    gfx::ImageSkia img = gfx::CreateVectorIcon(*icon_, icon_size_, col);
    canvas->DrawImageInt(img, (b.width() - img.width()) / 2,
                         (b.height() - img.height()) / 2);
  }
}

BEGIN_METADATA(KrDockIconButton)
END_METADATA

// ============================================================================
// KrDockView — Native Dark Liquid Matte vertical rail + sliding app pane.
// ============================================================================
class KrDockView final : public views::View,
                         public gfx::AnimationDelegate,
                         public views::ResizeAreaDelegate,
                         public ui::SimpleMenuModel::Delegate {
  METADATA_HEADER(KrDockView, views::View)

 public:
  explicit KrDockView(BrowserView* browser_view);
  ~KrDockView() override;

  DockLayoutMetrics GetLayoutMetrics() const;
  void OpenApp(const std::string& app_id, bool load_home = true);
  bool RouteLink(content::NavigationHandle* handle);
  void CloseApp();
  void UnloadApp(const std::string& app_id);
  void ReloadApp(const std::string& app_id);
  void OpenAppInTab(const std::string& app_id);
  base::ListValue CollectRuntimeStatus() const;

  // views::View:
  void Layout(PassKey) override;
  void OnPaint(gfx::Canvas* canvas) override;

  // gfx::AnimationDelegate:
  void AnimationProgressed(const gfx::Animation* animation) override;
  void AnimationEnded(const gfx::Animation* animation) override;

  // views::ResizeAreaDelegate:
  void OnResize(int resize_amount, bool done_resizing) override;

  // ui::SimpleMenuModel::Delegate:
  bool IsCommandIdChecked(int command_id) const override;
  bool IsCommandIdEnabled(int command_id) const override;
  void ExecuteCommand(int command_id, int event_flags) override;

 private:
  enum MenuCmd {
    kCmdToggle = 1,
    kCmdReload,
    kCmdOpenTab,
    kCmdToggleMobile,
    kCmdZoomIn,
    kCmdZoomOut,
    kCmdZoomReset,
    kCmdModeActive,
    kCmdModeEco,
    kCmdModeUnload,
    kCmdUnloadNow,
    kCmdEdit,
    kCmdRemove,
  };

  void OnPrefsChanged();
  void RebuildRail();
  void RefreshTileVisuals();
  void UpdateHeader();
  void RefreshTranslateButton();
  void OnTranslateButtonPressed(const ui::Event& event);
  void ToggleApp(const std::string& app_id);
  void ToggleMobileForApp(const std::string& app_id);
  void AdjustZoomForApp(const std::string& app_id, int delta_or_reset);
  void OpenAppContextMenu(const std::string& app_id, gfx::Point screen_pt);
  void ReorderApp(const std::string& app_id, int delta);
  void ShowAddAppPopover();
  void AddPresetOrCustomApp(const DockAppConfig& cfg, bool open_immediately);
  void OpenDockSettings(const std::string& sub_hash);
  void ToggleOverlayMode();
  void ToggleSide();
  void HideDock();
  void SetFullscreenActive(bool active);
  void InvalidateBrowserLayout();

  raw_ptr<BrowserView> browser_view_ = nullptr;
  PrefChangeRegistrar pref_registrar_;

  bool enabled_ = true;
  bool right_side_ = false;
  bool overlay_ = false;
  bool fullscreen_active_ = false;
  bool was_window_fullscreen_ = false;

  std::vector<DockAppConfig> apps_;
  std::map<std::string, std::unique_ptr<KrDockAppHost>> hosts_;
  std::string active_app_id_;
  std::string menu_app_id_;
  int current_pane_width_ = kDefaultPaneWidth;
  int resize_start_width_ = 0;

  raw_ptr<views::View> rail_ = nullptr;
  raw_ptr<views::View> apps_col_ = nullptr;
  raw_ptr<KrDockIconButton> add_btn_ = nullptr;
  raw_ptr<KrDockIconButton> settings_btn_ = nullptr;
  raw_ptr<KrDockIconButton> hide_btn_ = nullptr;
  std::vector<raw_ptr<KrDockTileButton>> tile_buttons_;

  raw_ptr<views::View> pane_ = nullptr;
  raw_ptr<views::View> pane_header_ = nullptr;
  raw_ptr<views::Label> pane_title_ = nullptr;
  raw_ptr<KrDockIconButton> btn_back_ = nullptr;
  raw_ptr<KrDockIconButton> btn_reload_ = nullptr;
  raw_ptr<views::LabelButton> btn_translate_ = nullptr;
  raw_ptr<KrDockIconButton> btn_mobile_ = nullptr;
  raw_ptr<KrDockIconButton> btn_popout_ = nullptr;
  raw_ptr<KrDockIconButton> btn_overlay_ = nullptr;
  raw_ptr<KrDockIconButton> btn_side_ = nullptr;
  raw_ptr<KrDockIconButton> btn_close_ = nullptr;
  raw_ptr<views::WebView> web_view_ = nullptr;
  raw_ptr<views::ResizeArea> resize_area_ = nullptr;

  std::unique_ptr<ui::SimpleMenuModel> ctx_menu_model_;
  std::unique_ptr<views::MenuRunner> ctx_menu_runner_;
  std::unique_ptr<views::Widget> add_popover_widget_;
  views::ViewTracker add_popover_tracker_;

  base::CallbackListSubscription dock_translate_sub_;
  gfx::SlideAnimation slide_anim_{this};
  base::WeakPtrFactory<KrDockView> weak_{this};
};

KrDockView::KrDockView(BrowserView* browser_view)
    : browser_view_(browser_view) {
  DockRegistry()[browser_view_] = this;
  slide_anim_.SetSlideDuration(base::Milliseconds(190));
  slide_anim_.SetTweenType(gfx::Tween::FAST_OUT_SLOW_IN);

  SetPaintToLayer();
  layer()->SetFillsBoundsOpaquely(true);

  // 1. Vertical Icon Rail
  rail_ = AddChildView(std::make_unique<views::View>());
  rail_->SetBackground(views::CreateSolidBackground(SkColorSetRGB(13, 17, 23)));
  auto* rail_layout =
      rail_->SetLayoutManager(std::make_unique<views::FlexLayout>());
  rail_layout->SetOrientation(views::LayoutOrientation::kVertical);
  rail_layout->SetMainAxisAlignment(views::LayoutAlignment::kStart);
  rail_layout->SetCrossAxisAlignment(views::LayoutAlignment::kCenter);
  rail_layout->SetInteriorMargin(gfx::Insets::VH(8, 0));

  apps_col_ = rail_->AddChildView(std::make_unique<views::View>());
  apps_col_->SetLayoutManager(std::make_unique<views::BoxLayout>(
      views::BoxLayout::Orientation::kVertical, gfx::Insets(), 4));

  const bool ru = IsRuLocale();
  auto mk_rail_btn = [&](const gfx::VectorIcon* icon, int icon_sz,
                         std::u16string tip, base::RepeatingClosure cb) {
    return std::make_unique<KrDockIconButton>(std::move(cb), icon, icon_sz, 34,
                                              11, std::move(tip));
  };

  add_btn_ = rail_->AddChildView(mk_rail_btn(
      &kAddIcon, 17,
      ru ? u"Добавить приложение в KR Dock" : u"Add app to KR Dock",
      base::BindRepeating(&KrDockView::ShowAddAppPopover,
                          weak_.GetWeakPtr())));
  add_btn_->SetProperty(views::kMarginsKey, gfx::Insets::TLBR(6, 0, 0, 0));

  auto* spacer = rail_->AddChildView(std::make_unique<views::View>());
  spacer->SetProperty(
      views::kFlexBehaviorKey,
      views::FlexSpecification(views::MinimumFlexSizeRule::kScaleToZero,
                               views::MaximumFlexSizeRule::kUnbounded));

  settings_btn_ = rail_->AddChildView(mk_rail_btn(
      &kSettingsIcon, 16, ru ? u"Настройки KR Dock" : u"KR Dock settings",
      base::BindRepeating(&KrDockView::OpenDockSettings, weak_.GetWeakPtr(),
                          std::string())));
  settings_btn_->SetProperty(views::kMarginsKey, gfx::Insets::TLBR(0, 0, 4, 0));

  hide_btn_ = rail_->AddChildView(mk_rail_btn(
      &kLeftPanelCloseFlippableIcon, 16,
      ru ? u"Скрыть KR Dock" : u"Hide KR Dock",
      base::BindRepeating(&KrDockView::HideDock, weak_.GetWeakPtr())));

  // 2. Sliding App Pane (header + native WebView)
  pane_ = AddChildView(std::make_unique<views::View>());
  pane_->SetBackground(views::CreateSolidBackground(SkColorSetRGB(15, 20, 27)));
  pane_->SetVisible(false);

  pane_header_ = pane_->AddChildView(std::make_unique<views::View>());
  pane_header_->SetBackground(
      views::CreateSolidBackground(SkColorSetRGB(15, 20, 27)));
  auto* hdr_layout =
      pane_header_->SetLayoutManager(std::make_unique<views::BoxLayout>(
          views::BoxLayout::Orientation::kHorizontal,
          gfx::Insets::VH(5, 8), 2));
  hdr_layout->set_cross_axis_alignment(
      views::BoxLayout::CrossAxisAlignment::kCenter);

  auto mk_hdr_btn = [&](const gfx::VectorIcon* icon, std::u16string tip,
                        base::RepeatingClosure cb) {
    return std::make_unique<KrDockIconButton>(std::move(cb), icon, 15, 28, 8,
                                              std::move(tip));
  };

  btn_back_ = pane_header_->AddChildView(mk_hdr_btn(
      &vector_icons::kArrowBackIcon, ru ? u"Назад" : u"Back",
      base::BindRepeating(
          [](KrDockView* self) {
            auto it = self->hosts_.find(self->active_app_id_);
            if (it != self->hosts_.end()) it->second->GoBack();
          },
          base::Unretained(this))));

  btn_reload_ = pane_header_->AddChildView(mk_hdr_btn(
      &vector_icons::kRefreshIcon, ru ? u"Обновить" : u"Reload",
      base::BindRepeating(
          [](KrDockView* self) {
            auto it = self->hosts_.find(self->active_app_id_);
            if (it != self->hosts_.end()) it->second->Reload();
          },
          base::Unretained(this))));

  pane_title_ = pane_header_->AddChildView(std::make_unique<views::Label>(
      u"KR Dock", views::style::CONTEXT_LABEL, views::style::STYLE_PRIMARY));
  pane_title_->SetHorizontalAlignment(gfx::ALIGN_LEFT);
  pane_title_->SetEnabledColor(SkColorSetRGB(232, 240, 248));
  pane_title_->SetAutoColorReadabilityEnabled(false);
  pane_title_->SetProperty(views::kMarginsKey, gfx::Insets::VH(0, 6));
  hdr_layout->SetFlexForView(pane_title_, 1);

  btn_translate_ = pane_header_->AddChildView(std::make_unique<views::LabelButton>(
      base::BindRepeating(&KrDockView::OnTranslateButtonPressed,
                          weak_.GetWeakPtr()),
      std::u16string()));
  btn_translate_->SetMinSize(gfx::Size(46, 28));
  btn_translate_->SetMaxSize(gfx::Size(46, 28));
  btn_translate_->SetHorizontalAlignment(gfx::ALIGN_CENTER);
  btn_translate_->SetEnabledTextColors(SkColorSetRGB(205, 224, 238));
  btn_translate_->SetBackground(
      views::CreateRoundedRectBackground(SkColorSetRGB(36, 44, 54), 14));
  btn_translate_->SetTooltipText(
      ru ? u"Волна — субтитры или стоп · Стрелка — выбор озвучки"
         : u"Wave — captions or stop · Arrow — voice options");
  btn_translate_->SetVisible(false);

  btn_mobile_ = pane_header_->AddChildView(mk_hdr_btn(
      &kDesktopWindowsIcon,
      ru ? u"Переключить мобильный / десктопный вид"
         : u"Switch Mobile / Desktop view",
      base::BindRepeating(
          [](KrDockView* self) {
            self->ToggleMobileForApp(self->active_app_id_);
          },
          base::Unretained(this))));

  btn_popout_ = pane_header_->AddChildView(mk_hdr_btn(
      &kOpenInNewIcon,
      ru ? u"Открыть в обычной вкладке" : u"Open in regular tab",
      base::BindRepeating(
          [](KrDockView* self) { self->OpenAppInTab(self->active_app_id_); },
          base::Unretained(this))));

  btn_overlay_ = pane_header_->AddChildView(mk_hdr_btn(
      &kKeepOffIcon, ru ? u"Поверх страницы / Сдвиг" : u"Overlay / Push mode",
      base::BindRepeating(&KrDockView::ToggleOverlayMode, weak_.GetWeakPtr())));

  btn_side_ = pane_header_->AddChildView(mk_hdr_btn(
      &kDockToRightIcon,
      ru ? u"Перекинуть влево / вправо" : u"Flip left / right",
      base::BindRepeating(&KrDockView::ToggleSide, weak_.GetWeakPtr())));

  btn_close_ = pane_header_->AddChildView(mk_hdr_btn(
      &vector_icons::kCloseIcon, ru ? u"Свернуть панель" : u"Collapse panel",
      base::BindRepeating(&KrDockView::CloseApp, weak_.GetWeakPtr())));

  web_view_ = pane_->AddChildView(
      std::make_unique<views::WebView>(browser_view_->GetProfile()));
  web_view_->SetAcceleratorHandling(
      views::WebContentsAcceleratorHandling::kEnabled);

  resize_area_ = AddChildView(std::make_unique<views::ResizeArea>(this));
  resize_area_->SetVisible(false);

  // Subscribe to profile prefs
  if (auto* prefs = browser_view_->GetProfile()->GetPrefs()) {
    pref_registrar_.Init(prefs);
    auto cb = base::BindRepeating(&KrDockView::OnPrefsChanged,
                                  weak_.GetWeakPtr());
    if (prefs->FindPreference(kPrefEnabled))
      pref_registrar_.Add(kPrefEnabled, cb);
    if (prefs->FindPreference(kPrefSide)) pref_registrar_.Add(kPrefSide, cb);
    if (prefs->FindPreference(kPrefOverlay))
      pref_registrar_.Add(kPrefOverlay, cb);
    if (prefs->FindPreference(kPrefApps)) pref_registrar_.Add(kPrefApps, cb);
  }
  OnPrefsChanged();
}

KrDockView::~KrDockView() {
  dock_translate_sub_ = {};
  if (auto* pv = add_popover_tracker_.view(); pv && pv->GetWidget()) {
    pv->GetWidget()->CloseNow();
  }
  add_popover_widget_.reset();
  if (web_view_) {
    web_view_->SetWebContents(nullptr);
  }
  hosts_.clear();
  DockRegistry().erase(browser_view_);
}

DockLayoutMetrics KrDockView::GetLayoutMetrics() const {
  DockLayoutMetrics m;
  m.visible = enabled_;
  m.right_side = right_side_;
  m.overlay = overlay_;
  m.fullscreen = fullscreen_active_;
  if (!enabled_ && !fullscreen_active_) return m;
  m.rail_width = kRailWidth;
  const int anim_pane_w =
      base::ClampRound(current_pane_width_ * slide_anim_.GetCurrentValue());
  m.total_width = kRailWidth + anim_pane_w;
  return m;
}

void KrDockView::OnPrefsChanged() {
  auto* prefs =
      browser_view_ ? browser_view_->GetProfile()->GetPrefs() : nullptr;
  if (!prefs) return;

  const bool was_enabled = enabled_;
  enabled_ = prefs->FindPreference(kPrefEnabled)
                 ? prefs->GetBoolean(kPrefEnabled)
                 : true;
  right_side_ = prefs->FindPreference(kPrefSide)
                    ? (prefs->GetString(kPrefSide) == "right")
                    : false;
  overlay_ = prefs->FindPreference(kPrefOverlay)
                 ? prefs->GetBoolean(kPrefOverlay)
                 : false;

  apps_ = ReadAppsFromPrefs(prefs);

  // Sync hosts: keep existing loaded hosts, remove deleted ones, NEVER eagerly
  // create WebContents for new apps (strict lazy initialization!).
  std::map<std::string, DockAppConfig> by_id;
  for (const auto& a : apps_) by_id[a.id] = a;

  for (auto it = hosts_.begin(); it != hosts_.end();) {
    auto found = by_id.find(it->first);
    if (found == by_id.end()) {
      if (active_app_id_ == it->first) {
        dock_translate_sub_ = {};
        if (web_view_) web_view_->SetWebContents(nullptr);
        active_app_id_.clear();
        slide_anim_.Reset(0.0);
        pane_->SetVisible(false);
        resize_area_->SetVisible(false);
      }
      it = hosts_.erase(it);
    } else {
      it->second->UpdateConfig(found->second);
      ++it;
    }
  }
  for (const auto& a : apps_) {
    if (hosts_.find(a.id) == hosts_.end()) {
      hosts_[a.id] = std::make_unique<KrDockAppHost>(
          browser_view_, a,
          base::BindRepeating(&KrDockView::RefreshTileVisuals,
                              weak_.GetWeakPtr()),
          base::BindRepeating(&KrDockView::SetFullscreenActive,
                              weak_.GetWeakPtr()));
    }
  }

  // If KR Dock was disabled, collapse and free non-audible WebContents.
  if (!enabled_ && was_enabled) {
    CloseApp();
    for (auto& [id, host] : hosts_) {
      host->UnloadNow(false);
    }
  }

  if (hide_btn_) {
    hide_btn_->SetIcon(right_side_ ? &kRightPanelCloseFlippableIcon
                                   : &kLeftPanelCloseFlippableIcon);
  }
  if (!active_app_id_.empty()) {
    auto it = by_id.find(active_app_id_);
    if (it != by_id.end() && resize_start_width_ == 0) {
      current_pane_width_ = it->second.width;
    }
  }

  SetVisible(enabled_);
  RebuildRail();
  UpdateHeader();
  InvalidateBrowserLayout();
}

void KrDockView::RebuildRail() {
  if (!apps_col_) return;
  tile_buttons_.clear();
  apps_col_->RemoveAllChildViews();

  for (const auto& a : apps_) {
    auto btn = std::make_unique<KrDockTileButton>(
        a.id, base::UTF8ToUTF16(a.name),
        ParseHexColor(a.accent, SkColorSetRGB(91, 182, 245)), right_side_,
        base::BindRepeating(&KrDockView::ToggleApp, weak_.GetWeakPtr()),
        base::BindRepeating(&KrDockView::OpenAppContextMenu,
                            weak_.GetWeakPtr()),
        base::BindRepeating(&KrDockView::ReorderApp, weak_.GetWeakPtr()));
    tile_buttons_.push_back(apps_col_->AddChildView(std::move(btn)));
  }
  RefreshTileVisuals();
  rail_->DeprecatedLayoutImmediately();
}

void KrDockView::RefreshTileVisuals() {
  for (KrDockTileButton* btn : tile_buttons_) {
    auto it = hosts_.find(btn->app_id());
    if (it == hosts_.end()) continue;
    KrDockAppHost* host = it->second.get();
    const bool is_active =
        (active_app_id_ == btn->app_id()) && slide_anim_.GetCurrentValue() > 0.0;
    std::u16string tip = base::UTF8ToUTF16(host->config().name);
    if (host->unread_count() > 0) {
      tip += u" (" + base::NumberToString16(host->unread_count()) + u")";
    }
    btn->UpdateVisuals(host->icon(), is_active, host->IsLoaded(),
                       host->IsAudible(), host->unread_count(), right_side_,
                       tip);
  }
  UpdateHeader();
}

void KrDockView::UpdateHeader() {
  if (!pane_title_) return;
  const bool ru = IsRuLocale();
  if (auto it = hosts_.find(active_app_id_); it != hosts_.end()) {
    pane_title_->SetText(base::UTF8ToUTF16(it->second->config().name));
    if (btn_back_) btn_back_->SetEnabled(it->second->CanGoBack());
    if (btn_mobile_) {
      const bool mob = it->second->config().mobile;
      btn_mobile_->SetIcon(mob ? &kMobileIcon : &kDesktopWindowsIcon);
      btn_mobile_->SetToggled(mob);
      btn_mobile_->SetTooltipText(
          mob ? (ru ? u"Мобильный вид (телефон) — нажми для версии ПК"
                    : u"Mobile view (phone) — click for Desktop")
              : (ru ? u"Версия для ПК — нажми для мобильного вида"
                    : u"Desktop view — click for Mobile (phone)"));
    }
  }
  if (btn_overlay_) {
    btn_overlay_->SetIcon(overlay_ ? &kKeepIcon : &kKeepOffIcon);
    btn_overlay_->SetToggled(overlay_);
    btn_overlay_->SetTooltipText(
        overlay_ ? (ru ? u"Режим: Поверх страницы (нажми для сдвига)"
                       : u"Mode: Overlay (click for Push)")
                 : (ru ? u"Режим: Сдвиг области (нажми для Поверх)"
                       : u"Mode: Push (click for Overlay)"));
  }
  if (btn_side_) {
    btn_side_->SetIcon(right_side_ ? &kDockToLeftIcon : &kDockToRightIcon);
  }
  RefreshTranslateButton();
}

void KrDockView::RefreshTranslateButton() {
  if (!btn_translate_) return;
  content::WebContents* wc = nullptr;
  if (auto it = hosts_.find(active_app_id_); it != hosts_.end()) {
    wc = it->second->web_contents();
  }
  const DockTranslateState st = GetDockTranslateState(wc);
  btn_translate_->SetVisible(st.can_translate);
  if (!st.can_translate) return;

  const bool ru = IsRuLocale();
  std::u16string label = u"CC";
  SkColor bg = SkColorSetRGB(36, 44, 54);
  SkColor fg = SkColorSetRGB(205, 224, 238);
  std::u16string tip =
      ru ? u"Волна — субтитры или стоп · Стрелка — выбор озвучки"
         : u"Wave — captions or stop · Arrow — voice options";
  if (st.state == "starting") {
    label = ru ? u"CC · запуск" : u"CC · start";
    bg = SkColorSetRGB(64, 56, 36);
    fg = SkColorSetRGB(246, 214, 148);
    tip = ru ? u"KR Live Translate: запуск локального сервиса…"
             : u"KR Live Translate: starting local service…";
  } else if (st.state == "downloading") {
    label = u"CC · " + base::NumberToString16(st.download_pct) + u"%";
    bg = SkColorSetRGB(64, 56, 36);
    fg = SkColorSetRGB(246, 214, 148);
    tip = st.status.empty()
              ? (ru ? u"Загрузка языковых моделей…"
                    : u"Downloading language models…")
              : st.status;
  } else if (st.state == "listening") {
    label = ru ? u"CC · слушаю" : u"CC · listen";
    bg = SkColorSetRGB(30, 82, 92);
    fg = SkColorSetRGB(218, 246, 252);
  } else if (st.state == "translating") {
    label = ru ? u"CC · перевод" : u"CC · live";
    bg = SkColorSetRGB(38, 108, 134);
    fg = SK_ColorWHITE;
  } else if (st.state == "error") {
    label = ru ? u"CC · ошибка" : u"CC · error";
    bg = SkColorSetRGB(88, 40, 44);
    fg = SkColorSetRGB(255, 198, 192);
    tip = st.status.empty() ? (ru ? u"Ошибка KR Live Translate"
                                  : u"KR Live Translate error")
                            : st.status;
  }
  if (st.voice_active) {
    bg = SkColorSetRGB(34, 99, 125);
    fg = SkColorSetRGB(208, 242, 255);
    tip += ru ? u" · Озвучка" : u" · Voice";
  }
  btn_translate_->GetViewAccessibility().SetName(label + u" · " + tip);
  btn_translate_->SetImageModel(views::Button::STATE_NORMAL,
                                MakeDockTranslateIcon(fg));
  btn_translate_->SetEnabledTextColors(fg);
  btn_translate_->SetBackground(views::CreateRoundedRectBackground(bg, 14));
  btn_translate_->SetTooltipText(tip);
}

void KrDockView::OnTranslateButtonPressed(const ui::Event& event) {
  auto it = hosts_.find(active_app_id_);
  if (it == hosts_.end()) return;
  content::WebContents* wc = it->second->web_contents();
  if (!wc) return;
  const bool quick =
      event.IsMouseEvent() && btn_translate_ &&
      event.AsMouseEvent()->x() < btn_translate_->width() / 2;
  TriggerDockTranslate(wc, quick);
  RefreshTranslateButton();
}

void KrDockView::ToggleApp(const std::string& app_id) {
  if (active_app_id_ == app_id && slide_anim_.IsShowing()) {
    CloseApp();
  } else {
    OpenApp(app_id);
  }
}

void KrDockView::ToggleMobileForApp(const std::string& app_id) {
  if (app_id.empty() || !browser_view_ || !browser_view_->GetProfile()) return;
  auto* prefs = browser_view_->GetProfile()->GetPrefs();
  auto list = ReadAppsFromPrefs(prefs);
  for (auto& a : list) {
    if (a.id == app_id) {
      a.mobile = !a.mobile;
      break;
    }
  }
  WriteAppsToPrefs(prefs, list);
}

void KrDockView::AdjustZoomForApp(const std::string& app_id, int delta_or_reset) {
  auto it = hosts_.find(app_id);
  if (it == hosts_.end()) return;
  const int cur = it->second->config().zoom;
  const int next = (delta_or_reset == 0) ? 100 : (cur + delta_or_reset);
  it->second->SetZoomPercent(next);
}

void KrDockView::OpenApp(const std::string& app_id, bool load_home) {
  if (!enabled_) {
    if (auto* prefs = browser_view_->GetProfile()->GetPrefs()) {
      prefs->SetBoolean(kPrefEnabled, true);
    }
  }
  auto it = hosts_.find(app_id);
  if (it == hosts_.end()) return;

  // Hide previous active app cleanly according to its background mode.
  if (!active_app_id_.empty() && active_app_id_ != app_id) {
    if (auto prev = hosts_.find(active_app_id_); prev != hosts_.end()) {
      if (web_view_) web_view_->SetWebContents(nullptr);
      prev->second->OnBecameHidden();
    }
  }

  active_app_id_ = app_id;
  current_pane_width_ = it->second->config().width;
  content::WebContents* wc = it->second->EnsureLoaded(load_home);
  dock_translate_sub_ = {};
  if (web_view_ && wc) {
    web_view_->SetWebContents(wc);
    dock_translate_sub_ = SubscribeDockTranslate(
        wc, base::BindRepeating(&KrDockView::RefreshTranslateButton,
                                weak_.GetWeakPtr()));
    it->second->OnBecameVisible();
  }
  pane_->SetVisible(true);
  resize_area_->SetVisible(true);
  slide_anim_.Show();
  RefreshTileVisuals();
  InvalidateBrowserLayout();
}

void KrDockView::CloseApp() {
  if (active_app_id_.empty()) return;
  dock_translate_sub_ = {};
  if (auto it = hosts_.find(active_app_id_); it != hosts_.end()) {
    if (web_view_) web_view_->SetWebContents(nullptr);
    it->second->OnBecameHidden();
  }
  active_app_id_.clear();
  slide_anim_.Hide();
  RefreshTileVisuals();
  InvalidateBrowserLayout();
}

void KrDockView::UnloadApp(const std::string& app_id) {
  if (active_app_id_ == app_id) {
    dock_translate_sub_ = {};
    if (web_view_) web_view_->SetWebContents(nullptr);
    active_app_id_.clear();
    slide_anim_.Hide();
  }
  if (auto it = hosts_.find(app_id); it != hosts_.end()) {
    it->second->UnloadNow(true);
  }
  RefreshTileVisuals();
  InvalidateBrowserLayout();
}

void KrDockView::ReloadApp(const std::string& app_id) {
  if (auto it = hosts_.find(app_id); it != hosts_.end()) {
    it->second->Reload();
  }
}

void KrDockView::OpenAppInTab(const std::string& app_id) {
  auto it = hosts_.find(app_id);
  if (it == hosts_.end() || !browser_view_ || !browser_view_->browser()) return;
  GURL u(it->second->current_url());
  if (u.is_valid()) {
    chrome::AddTabAt(browser_view_->browser(), u, -1, true);
  }
}

base::ListValue KrDockView::CollectRuntimeStatus() const {
  base::ListValue out;
  for (const auto& a : apps_) {
    base::DictValue d;
    d.Set("id", a.id);
    if (auto it = hosts_.find(a.id); it != hosts_.end()) {
      d.Set("loaded", it->second->IsLoaded());
      d.Set("active", active_app_id_ == a.id && slide_anim_.IsShowing());
      d.Set("audible", it->second->IsAudible());
      d.Set("unread", it->second->unread_count());
      d.Set("title", it->second->current_title());
      d.Set("url", it->second->current_url());
    } else {
      d.Set("loaded", false);
      d.Set("active", false);
      d.Set("audible", false);
      d.Set("unread", 0);
    }
    out.Append(std::move(d));
  }
  return out;
}

void KrDockView::Layout(PassKey) {
  const gfx::Rect b = GetLocalBounds();
  if (b.IsEmpty() || (!enabled_ && !fullscreen_active_)) return;

  if (fullscreen_active_) {
    rail_->SetBounds(0, 0, 0, 0);
    resize_area_->SetBounds(0, 0, 0, 0);
    pane_->SetBounds(0, 0, b.width(), b.height());
    pane_header_->SetBounds(0, 0, 0, 0);
    web_view_->SetBounds(0, 0, b.width(), b.height());
    return;
  }

  const int rail_x = right_side_ ? (b.width() - kRailWidth) : 0;
  rail_->SetBounds(rail_x, 0, kRailWidth, b.height());

  const int pane_w = std::max(0, b.width() - kRailWidth);
  if (pane_w > 0 && pane_->GetVisible()) {
    const int pane_x = right_side_ ? 0 : kRailWidth;
    pane_->SetBounds(pane_x, 0, pane_w, b.height());
    pane_header_->SetBounds(0, 0, pane_w, kHeaderHeight);
    web_view_->SetBounds(0, kHeaderHeight, pane_w,
                         std::max(0, b.height() - kHeaderHeight));

    const int handle_x = right_side_ ? 0 : (b.width() - kResizeHandleWidth);
    resize_area_->SetBounds(handle_x, 0, kResizeHandleWidth, b.height());
  } else {
    pane_->SetBounds(0, 0, 0, 0);
    resize_area_->SetBounds(0, 0, 0, 0);
  }
}

void KrDockView::OnPaint(gfx::Canvas* canvas) {
  const gfx::Rect b = GetLocalBounds();
  if (b.IsEmpty() || (!enabled_ && !fullscreen_active_)) return;
  if (fullscreen_active_) {
    canvas->FillRect(b, SK_ColorBLACK);
    return;
  }

  // Dark Liquid Matte deep obsidian background
  canvas->FillRect(b, SkColorSetRGB(11, 13, 17));

  // Rail slightly darker recessed strip
  const int rail_x = right_side_ ? (b.width() - kRailWidth) : 0;
  canvas->FillRect(gfx::Rect(rail_x, 0, kRailWidth, b.height()),
                   SkColorSetRGB(9, 11, 15));

  // Crisp subtle vertical hairlines
  const SkColor hairline = SkColorSetARGB(26, 255, 255, 255);
  const int rail_sep_x = right_side_ ? rail_x : kRailWidth - 1;
  canvas->FillRect(gfx::Rect(rail_sep_x, 0, 1, b.height()), hairline);

  if (b.width() > kRailWidth) {
    // Header bottom hairline
    const int pane_x = right_side_ ? 0 : kRailWidth;
    const int pane_w = b.width() - kRailWidth;
    canvas->FillRect(gfx::Rect(pane_x, kHeaderHeight - 1, pane_w, 1), hairline);
    // Outer edge border (brighter in overlay mode for depth separation)
    const int edge_x = right_side_ ? 0 : b.width() - 1;
    canvas->FillRect(
        gfx::Rect(edge_x, 0, 1, b.height()),
        overlay_ ? SkColorSetARGB(58, 168, 223, 245) : hairline);
  }
}

void KrDockView::AnimationProgressed(const gfx::Animation* animation) {
  InvalidateBrowserLayout();
}

void KrDockView::AnimationEnded(const gfx::Animation* animation) {
  if (slide_anim_.GetCurrentValue() == 0.0) {
    pane_->SetVisible(false);
    resize_area_->SetVisible(false);
  }
  InvalidateBrowserLayout();
}

void KrDockView::OnResize(int resize_amount, bool done_resizing) {
  if (resize_start_width_ == 0) {
    resize_start_width_ = current_pane_width_;
  }
  const int signed_delta = right_side_ ? -resize_amount : resize_amount;
  const int next_w = std::clamp(resize_start_width_ + signed_delta,
                                kMinPaneWidth, kMaxPaneWidth);
  current_pane_width_ = next_w;
  InvalidateBrowserLayout();

  if (done_resizing) {
    resize_start_width_ = 0;
    if (!active_app_id_.empty()) {
      auto* prefs = browser_view_->GetProfile()->GetPrefs();
      auto list = ReadAppsFromPrefs(prefs);
      for (auto& a : list) {
        if (a.id == active_app_id_) {
          a.width = next_w;
          break;
        }
      }
      WriteAppsToPrefs(prefs, list);
    }
  }
}

void KrDockView::OpenAppContextMenu(const std::string& app_id,
                                    gfx::Point screen_pt) {
  menu_app_id_ = app_id;
  const bool ru = IsRuLocale();
  auto it = hosts_.find(app_id);
  if (it == hosts_.end()) return;
  const bool is_open = (active_app_id_ == app_id) && slide_anim_.IsShowing();

  ctx_menu_model_ = std::make_unique<ui::SimpleMenuModel>(this);
  ctx_menu_model_->AddItem(
      kCmdToggle,
      is_open ? (ru ? u"Свернуть" : u"Collapse")
              : (ru ? u"Открыть" : u"Open"));
  ctx_menu_model_->AddItem(kCmdReload, ru ? u"Перезагрузить" : u"Reload");
  ctx_menu_model_->AddItem(
      kCmdOpenTab, ru ? u"Открыть в обычной вкладке" : u"Open in regular tab");
  ctx_menu_model_->AddSeparator(ui::NORMAL_SEPARATOR);
  ctx_menu_model_->AddCheckItem(
      kCmdToggleMobile,
      ru ? u"Мобильный вид (под узкую панель)" : u"Mobile view (compact phone)");
  const int cur_zoom = it->second->config().zoom;
  ctx_menu_model_->AddItem(
      kCmdZoomIn, ru ? u"Масштаб + (Ctrl +)" : u"Zoom in (Ctrl +)");
  ctx_menu_model_->AddItem(
      kCmdZoomOut, ru ? u"Масштаб − (Ctrl −)" : u"Zoom out (Ctrl −)");
  ctx_menu_model_->AddItem(
      kCmdZoomReset,
      (ru ? u"Масштаб 100% (сейчас " : u"Reset zoom 100% (now ") +
          base::NumberToString16(cur_zoom) + u"%)");
  ctx_menu_model_->AddSeparator(ui::NORMAL_SEPARATOR);
  ctx_menu_model_->AddRadioItem(
      kCmdModeActive, ru ? u"Фон: Активный" : u"Background: Active", 1);
  ctx_menu_model_->AddRadioItem(
      kCmdModeEco, ru ? u"Фон: Экономичный" : u"Background: Eco", 1);
  ctx_menu_model_->AddRadioItem(
      kCmdModeUnload, ru ? u"Фон: Выгружать" : u"Background: Unload", 1);
  ctx_menu_model_->AddSeparator(ui::NORMAL_SEPARATOR);
  ctx_menu_model_->AddItem(
      kCmdUnloadNow, ru ? u"Выгрузить сейчас (освободить RAM)"
                        : u"Unload now (free RAM)");
  ctx_menu_model_->AddItem(kCmdEdit, ru ? u"Редактировать…" : u"Edit…");
  ctx_menu_model_->AddItem(
      kCmdRemove, ru ? u"Удалить из KR Dock" : u"Remove from KR Dock");

  ctx_menu_runner_ = std::make_unique<views::MenuRunner>(
      ctx_menu_model_.get(), views::MenuRunner::CONTEXT_MENU);
  ctx_menu_runner_->RunMenuAt(GetWidget(), nullptr,
                              gfx::Rect(screen_pt, gfx::Size()),
                              views::MenuAnchorPosition::kTopLeft,
                              ui::mojom::MenuSourceType::kMouse);
}

bool KrDockView::IsCommandIdChecked(int command_id) const {
  auto it = hosts_.find(menu_app_id_);
  if (it == hosts_.end()) return false;
  const std::string& m = it->second->config().mode;
  if (command_id == kCmdToggleMobile) return it->second->config().mobile;
  if (command_id == kCmdModeActive) return m == "active";
  if (command_id == kCmdModeEco) return m == "eco";
  if (command_id == kCmdModeUnload) return m == "unload";
  return false;
}

bool KrDockView::IsCommandIdEnabled(int command_id) const {
  auto it = hosts_.find(menu_app_id_);
  if (it == hosts_.end()) return false;
  if (command_id == kCmdReload || command_id == kCmdUnloadNow) {
    return it->second->IsLoaded();
  }
  return true;
}

void KrDockView::ExecuteCommand(int command_id, int event_flags) {
  auto* prefs = browser_view_->GetProfile()->GetPrefs();
  if (!prefs || menu_app_id_.empty()) return;
  switch (command_id) {
    case kCmdToggle:
      ToggleApp(menu_app_id_);
      break;
    case kCmdReload:
      ReloadApp(menu_app_id_);
      break;
    case kCmdOpenTab:
      OpenAppInTab(menu_app_id_);
      break;
    case kCmdToggleMobile:
      ToggleMobileForApp(menu_app_id_);
      break;
    case kCmdZoomIn:
      AdjustZoomForApp(menu_app_id_, 10);
      break;
    case kCmdZoomOut:
      AdjustZoomForApp(menu_app_id_, -10);
      break;
    case kCmdZoomReset:
      AdjustZoomForApp(menu_app_id_, 0);
      break;
    case kCmdModeActive:
    case kCmdModeEco:
    case kCmdModeUnload: {
      const char* mode = command_id == kCmdModeActive
                             ? "active"
                             : (command_id == kCmdModeEco ? "eco" : "unload");
      auto list = ReadAppsFromPrefs(prefs);
      for (auto& a : list) {
        if (a.id == menu_app_id_) a.mode = mode;
      }
      WriteAppsToPrefs(prefs, list);
      break;
    }
    case kCmdUnloadNow:
      UnloadApp(menu_app_id_);
      break;
    case kCmdEdit:
      OpenDockSettings(menu_app_id_);
      break;
    case kCmdRemove: {
      auto list = ReadAppsFromPrefs(prefs);
      std::erase_if(list, [&](const DockAppConfig& a) {
        return a.id == menu_app_id_;
      });
      WriteAppsToPrefs(prefs, list);
      break;
    }
  }
}

void KrDockView::ReorderApp(const std::string& app_id, int delta) {
  auto* prefs = browser_view_->GetProfile()->GetPrefs();
  if (!prefs) return;
  auto list = ReadAppsFromPrefs(prefs);
  for (size_t i = 0; i < list.size(); ++i) {
    if (list[i].id == app_id) {
      int target = static_cast<int>(i) + delta;
      if (target >= 0 && target < static_cast<int>(list.size())) {
        std::swap(list[i], list[static_cast<size_t>(target)]);
        WriteAppsToPrefs(prefs, list);
      }
      break;
    }
  }
}

void KrDockView::ShowAddAppPopover() {
  if (add_popover_widget_ && !add_popover_widget_->IsClosed()) {
    add_popover_widget_->Close();
    add_popover_widget_.reset();
    return;
  }
  add_popover_widget_.reset();
  const bool ru = IsRuLocale();
  auto delegate = std::make_unique<views::BubbleDialogDelegate>(
      add_btn_, right_side_ ? views::BubbleBorder::RIGHT_CENTER
                            : views::BubbleBorder::LEFT_CENTER);
  delegate->SetButtons(static_cast<int>(ui::mojom::DialogButton::kNone));
  delegate->SetShowCloseButton(false);
  delegate->set_margins(gfx::Insets(14));
  delegate->SetBackgroundColor(SkColorSetRGB(16, 19, 26));

  auto box = std::make_unique<views::View>();
  views::View* dlg = box.get();
  dlg->SetBackground(views::CreateSolidBackground(SkColorSetRGB(16, 19, 26)));
  dlg->SetLayoutManager(std::make_unique<views::BoxLayout>(
      views::BoxLayout::Orientation::kVertical, gfx::Insets(), 8));

  auto* hdr = dlg->AddChildView(std::make_unique<views::Label>(
      ru ? u"Добавить в KR Dock" : u"Add to KR Dock"));
  hdr->SetHorizontalAlignment(gfx::ALIGN_LEFT);
  hdr->SetEnabledColor(SkColorSetRGB(240, 244, 250));
  hdr->SetAutoColorReadabilityEnabled(false);

  // 2-column grid of the 8 ready-made presets (never auto-loaded)
  for (size_t i = 0; i < kPresets.size(); i += 2) {
    auto* row = dlg->AddChildView(std::make_unique<views::View>());
    auto* rl = row->SetLayoutManager(std::make_unique<views::BoxLayout>(
        views::BoxLayout::Orientation::kHorizontal, gfx::Insets(), 6));
    rl->SetDefaultFlex(1);
    for (size_t j = i; j < std::min(i + 2, kPresets.size()); ++j) {
      const PresetApp& p = kPresets[j];
      const bool exists = hosts_.find(p.id) != hosts_.end();
      std::u16string lbl = base::UTF8ToUTF16(ru ? p.name_ru : p.name_en);
      if (exists) lbl = u"✓ " + lbl;
      auto btn = std::make_unique<views::LabelButton>(
          base::BindRepeating(
              [](base::WeakPtr<KrDockView> self, size_t idx) {
                if (!self) return;
                if (auto* v = self->add_popover_tracker_.view();
                    v && v->GetWidget()) {
                  v->GetWidget()->Close();
                }
                const PresetApp& pr = kPresets[idx];
                if (self->hosts_.find(pr.id) != self->hosts_.end()) {
                  self->OpenApp(pr.id);
                  return;
                }
                DockAppConfig cfg;
                cfg.id = pr.id;
                cfg.name = IsRuLocale() ? pr.name_ru : pr.name_en;
                cfg.url = pr.url;
                cfg.accent = pr.accent;
                cfg.mode = "eco";
                cfg.notifications = "ask";
                cfg.width = pr.width;
                cfg.mobile = pr.mobile_default;
                cfg.zoom = 100;
                self->AddPresetOrCustomApp(cfg, true);
              },
              weak_.GetWeakPtr(), j),
          lbl);
      btn->SetMinSize(gfx::Size(134, 32));
      btn->SetHorizontalAlignment(gfx::ALIGN_LEFT);
      btn->SetEnabledTextColors(exists ? SkColorSetRGB(130, 212, 255)
                                       : SkColorSetRGB(224, 234, 244));
      btn->SetBackground(views::CreateRoundedRectBackground(
          exists ? SkColorSetARGB(40, 91, 182, 245)
                 : SkColorSetRGB(28, 34, 46),
          10));
      row->AddChildView(std::move(btn));
    }
  }

  // Custom website quick form
  auto* custom_lbl = dlg->AddChildView(std::make_unique<views::Label>(
      ru ? u"Или любой свой сайт:" : u"Or add any website:"));
  custom_lbl->SetHorizontalAlignment(gfx::ALIGN_LEFT);
  custom_lbl->SetEnabledColor(SkColorSetRGB(154, 170, 188));
  custom_lbl->SetAutoColorReadabilityEnabled(false);

  auto* url_field = dlg->AddChildView(std::make_unique<views::Textfield>());
  url_field->SetPlaceholderText(u"https://example.com");
  url_field->SetDefaultWidthInChars(28);

  auto* name_field = dlg->AddChildView(std::make_unique<views::Textfield>());
  name_field->SetPlaceholderText(ru ? u"Название (необязательно)"
                                    : u"Title (optional)");
  name_field->SetDefaultWidthInChars(28);

  auto* act_row = dlg->AddChildView(std::make_unique<views::View>());
  auto* al = act_row->SetLayoutManager(std::make_unique<views::BoxLayout>(
      views::BoxLayout::Orientation::kHorizontal, gfx::Insets(), 6));
  al->SetDefaultFlex(1);

  auto* add_custom = act_row->AddChildView(std::make_unique<views::LabelButton>(
      base::BindRepeating(
          [](base::WeakPtr<KrDockView> self, views::Textfield* uf,
             views::Textfield* nf) {
            if (!self) return;
            std::string url = NormalizeUrl(base::UTF16ToUTF8(uf->GetText()));
            if (url.empty()) return;
            GURL g(url);
            std::string name = base::UTF16ToUTF8(nf->GetText());
            name = std::string(base::TrimWhitespaceASCII(name, base::TRIM_ALL));
            if (name.empty()) name = g.GetHost();
            DockAppConfig cfg;
            cfg.id = "app_" + base::NumberToString(
                                  base::Time::Now().ToDeltaSinceWindowsEpoch()
                                      .InMicroseconds());
            cfg.name = name;
            cfg.url = url;
            cfg.accent = "#5BB6F5";
            cfg.mode = "eco";
            cfg.notifications = "ask";
            cfg.width = kDefaultPaneWidth;
            cfg.mobile = true;
            cfg.zoom = 100;
            if (auto* v = self->add_popover_tracker_.view();
                v && v->GetWidget()) {
              v->GetWidget()->Close();
            }
            self->AddPresetOrCustomApp(cfg, true);
          },
          weak_.GetWeakPtr(), base::Unretained(url_field),
          base::Unretained(name_field)),
      ru ? u"＋ Добавить" : u"＋ Add"));
  add_custom->SetMinSize(gfx::Size(120, 32));
  add_custom->SetHorizontalAlignment(gfx::ALIGN_CENTER);
  add_custom->SetEnabledTextColors(SkColorSetRGB(8, 12, 18));
  add_custom->SetBackground(
      views::CreateRoundedRectBackground(SkColorSetRGB(130, 212, 255), 10));

  auto* more_btn = act_row->AddChildView(std::make_unique<views::LabelButton>(
      base::BindRepeating(
          [](base::WeakPtr<KrDockView> self) {
            if (!self) return;
            if (auto* v = self->add_popover_tracker_.view();
                v && v->GetWidget()) {
              v->GetWidget()->Close();
            }
            self->OpenDockSettings(std::string());
          },
          weak_.GetWeakPtr()),
      ru ? u"⚙ Настройки…" : u"⚙ Settings…"));
  more_btn->SetMinSize(gfx::Size(120, 32));
  more_btn->SetHorizontalAlignment(gfx::ALIGN_CENTER);
  more_btn->SetEnabledTextColors(SkColorSetRGB(210, 224, 240));
  more_btn->SetBackground(
      views::CreateRoundedRectBackground(SkColorSetRGB(30, 37, 50), 10));

  delegate->SetContentsView(std::move(box));
  add_popover_widget_ =
      views::BubbleDialogDelegate::CreateBubble(delegate.release());
  add_popover_tracker_.SetView(dlg);
  add_popover_widget_->Show();
}

void KrDockView::AddPresetOrCustomApp(const DockAppConfig& cfg,
                                      bool open_immediately) {
  auto* prefs = browser_view_->GetProfile()->GetPrefs();
  if (!prefs) return;
  auto list = ReadAppsFromPrefs(prefs);
  for (const auto& existing : list) {
    if (existing.id == cfg.id) {
      if (open_immediately) OpenApp(cfg.id);
      return;
    }
  }
  list.push_back(cfg);
  WriteAppsToPrefs(prefs, list);
  if (open_immediately) {
    OpenApp(cfg.id);
  }
}

void KrDockView::OpenDockSettings(const std::string& sub_hash) {
  if (!browser_view_ || !browser_view_->browser()) return;
  std::string url = "chrome://new-tab-page-third-party/#kr-settings/dock";
  if (!sub_hash.empty()) url += "/" + sub_hash;
  chrome::AddTabAt(browser_view_->browser(), GURL(url), -1, true);
}

void KrDockView::ToggleOverlayMode() {
  if (auto* prefs = browser_view_->GetProfile()->GetPrefs()) {
    prefs->SetBoolean(kPrefOverlay, !overlay_);
  }
}

void KrDockView::ToggleSide() {
  if (auto* prefs = browser_view_->GetProfile()->GetPrefs()) {
    prefs->SetString(kPrefSide, right_side_ ? "left" : "right");
  }
}

void KrDockView::HideDock() {
  if (fullscreen_active_) SetFullscreenActive(false);
  if (auto* prefs = browser_view_->GetProfile()->GetPrefs()) {
    prefs->SetBoolean(kPrefEnabled, false);
  }
}

void KrDockView::SetFullscreenActive(bool active) {
  if (fullscreen_active_ == active) return;
  fullscreen_active_ = active;
  views::Widget* widget = browser_view_ ? browser_view_->GetWidget() : nullptr;
  if (active) {
    was_window_fullscreen_ = widget && widget->IsFullscreen();
    if (rail_) rail_->SetVisible(false);
    if (pane_header_) pane_header_->SetVisible(false);
    if (resize_area_) resize_area_->SetVisible(false);
    if (pane_) pane_->SetVisible(true);
    if (parent()) {
      parent()->ReorderChildView(this, parent()->children().size());
    }
    if (widget && !was_window_fullscreen_) {
      widget->SetFullscreen(true);
    }
  } else {
    if (rail_) rail_->SetVisible(true);
    if (pane_header_) pane_header_->SetVisible(true);
    if (resize_area_) resize_area_->SetVisible(!active_app_id_.empty());
    if (widget && !was_window_fullscreen_ && widget->IsFullscreen()) {
      widget->SetFullscreen(false);
    }
  }
  InvalidateBrowserLayout();
}

void KrDockView::InvalidateBrowserLayout() {
  if (browser_view_) {
    browser_view_->InvalidateLayout();
  }
}

BEGIN_METADATA(KrDockView)
END_METADATA

}  // namespace

// ============================================================================
// Public kr_dock API (declared in kr_dock_layout.h)
// ============================================================================
std::unique_ptr<views::View> CreateDockView(BrowserView* browser_view) {
  return std::make_unique<KrDockView>(browser_view);
}

views::View* FindDockView(const views::View* browser_view) {
  auto it = DockRegistry().find(browser_view);
  return it != DockRegistry().end() ? it->second : nullptr;
}

DockLayoutMetrics GetDockLayoutMetrics(const views::View* browser_view) {
  auto it = DockRegistry().find(browser_view);
  return it != DockRegistry().end() ? it->second->GetLayoutMetrics()
                                    : DockLayoutMetrics{};
}

void ToggleDockEnabled(Profile* profile) {
  if (!profile || !profile->GetPrefs()) return;
  auto* prefs = profile->GetPrefs();
  if (!prefs->FindPreference(kPrefEnabled)) return;
  prefs->SetBoolean(kPrefEnabled, !prefs->GetBoolean(kPrefEnabled));
}

bool IsDockEnabled(Profile* profile) {
  if (!profile || !profile->GetPrefs() ||
      !profile->GetPrefs()->FindPreference(kPrefEnabled)) {
    return true;
  }
  return profile->GetPrefs()->GetBoolean(kPrefEnabled);
}

void OpenAppInBrowser(BrowserWindowInterface* browser,
                      const std::string& app_id) {
  if (!browser) return;
  for (auto& [bv, dock] : DockRegistry()) {
    auto* view = static_cast<const BrowserView*>(bv);
    if (view && view->browser() == browser) {
      dock->OpenApp(app_id);
      return;
    }
  }
}

void CloseActiveApp(Profile* profile) {
  for (auto& [bv, dock] : DockRegistry()) {
    auto* view = static_cast<const BrowserView*>(bv);
    if (view && view->GetProfile() == profile) {
      dock->CloseApp();
    }
  }
}

void UnloadApp(Profile* profile, const std::string& app_id) {
  for (auto& [bv, dock] : DockRegistry()) {
    auto* view = static_cast<const BrowserView*>(bv);
    if (view && view->GetProfile() == profile) {
      dock->UnloadApp(app_id);
    }
  }
}

void ReloadApp(Profile* profile, const std::string& app_id) {
  for (auto& [bv, dock] : DockRegistry()) {
    auto* view = static_cast<const BrowserView*>(bv);
    if (view && view->GetProfile() == profile) {
      dock->ReloadApp(app_id);
    }
  }
}

void OpenAppInNewTab(BrowserWindowInterface* browser,
                     const std::string& app_id) {
  if (!browser) return;
  for (auto& [bv, dock] : DockRegistry()) {
    auto* view = static_cast<const BrowserView*>(bv);
    if (view && view->browser() == browser) {
      dock->OpenAppInTab(app_id);
      return;
    }
  }
}

void ApplyNotificationSetting(Profile* profile,
                              const std::string& url_str,
                              const std::string& setting) {
  if (!profile) return;
  GURL u(url_str);
  if (!u.is_valid() || !u.SchemeIsHTTPOrHTTPS()) return;
  auto* map = HostContentSettingsMapFactory::GetForProfile(profile);
  if (!map) return;
  ContentSetting cs = CONTENT_SETTING_DEFAULT;
  if (setting == "allow") cs = CONTENT_SETTING_ALLOW;
  else if (setting == "block") cs = CONTENT_SETTING_BLOCK;
  map->SetContentSettingDefaultScope(u, GURL(),
                                     ContentSettingsType::NOTIFICATIONS, cs);
}

base::ListValue GetRuntimeStatus(Profile* profile) {
  for (auto& [bv, dock] : DockRegistry()) {
    auto* view = static_cast<const BrowserView*>(bv);
    if (view && view->GetProfile() == profile) {
      return dock->CollectRuntimeStatus();
    }
  }
  return base::ListValue();
}

// KR_LINK_ROUTING
}  // namespace kr_dock
