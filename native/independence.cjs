const fs=require('node:fs'),path=require('node:path')
const root=path.join(__dirname,'src')
function edit(name,changes){
 const file=path.join(root,name)
 let data=fs.readFileSync(file,'utf8')
 for(const [a,b] of changes){
  if(data.split(a).length!==2)throw Error('Review '+name+' '+a)
  data=data.replace(a,()=>b)
 }
 fs.writeFileSync(file,data)
}

// ============================================================================
// 1. Own Internal URL Scheme: kr://settings, kr://vpn, kr://history, etc.
//    Preserves chrome://, extensions and WebUI security trust boundaries.
// ============================================================================
edit('components/url_formatter/url_fixer.cc',[
 ['  // For some schemes whose layouts we understand, we rebuild the URL.',
  `  // KRbrowser internal URL scheme (kr://...) -> trusted WebUI destinations.
  if (base::EqualsCaseInsensitiveASCII(scheme, "kr")) {
    std::string rest = trimmed.substr(scheme.length() + 1);
    while (!rest.empty() && (rest.front() == '/' || rest.front() == '\\\\')) {
      rest.erase(rest.begin());
    }
    const size_t sep = rest.find_first_of("/?#");
    const std::string host = base::ToLowerASCII(
        sep == std::string::npos ? rest : rest.substr(0, sep));
    const std::string tail =
        sep == std::string::npos ? std::string() : rest.substr(sep);
    if (host.empty() || host == "newtab") {
      return GURL("chrome://newtab/");
    }
    if (host == "settings") {
      std::string sub = tail;
      if (!sub.empty() && sub.front() == '/') sub.erase(sub.begin());
      return GURL(sub.empty()
                      ? "chrome://new-tab-page-third-party/#kr-settings"
                      : "chrome://new-tab-page-third-party/#kr-settings/" + sub);
    }
    if (host == "vpn") {
      return GURL("chrome://new-tab-page-third-party/#kr-vpn");
    }
    if (host == "about") {
      return GURL("chrome://new-tab-page-third-party/#kr-about");
    }
    if (host == "worlds") {
      return GURL("chrome://new-tab-page-third-party/#kr-worlds");
    }
    if (host == "passwords") {
      return GURL("chrome://password-manager/passwords");
    }
    return GURL("chrome://" + host + (tail.empty() ? "/" : tail));
  }

  // For some schemes whose layouts we understand, we rebuild the URL.`]
])

edit('chrome/browser/chrome_content_browser_client.cc',[
 ['void ChromeContentBrowserClient::BrowserURLHandlerCreated(',
  `namespace {

bool HandleKrUrlRewrite(GURL* url, content::BrowserContext* browser_context) {
  if (!url->SchemeIs("kr")) {
    return false;
  }
  std::string spec = url->spec();
  std::string rest = spec.size() > 3 ? spec.substr(3) : std::string();
  while (!rest.empty() && (rest.front() == '/' || rest.front() == '\\\\')) {
    rest.erase(rest.begin());
  }
  const size_t sep = rest.find_first_of("/?#");
  const std::string host = base::ToLowerASCII(
      sep == std::string::npos ? rest : rest.substr(0, sep));
  const std::string tail =
      sep == std::string::npos ? std::string() : rest.substr(sep);
  if (host.empty() || host == "newtab") {
    *url = GURL(chrome::kChromeUINewTabURL);
    return true;
  }
  if (host == "settings") {
    std::string sub = tail;
    if (!sub.empty() && sub.front() == '/') sub.erase(sub.begin());
    *url = GURL(sub.empty()
                    ? "chrome://new-tab-page-third-party/#kr-settings"
                    : "chrome://new-tab-page-third-party/#kr-settings/" + sub);
    return true;
  }
  if (host == "vpn") {
    *url = GURL("chrome://new-tab-page-third-party/#kr-vpn");
    return true;
  }
  if (host == "about") {
    *url = GURL("chrome://new-tab-page-third-party/#kr-about");
    return true;
  }
  if (host == "worlds") {
    *url = GURL("chrome://new-tab-page-third-party/#kr-worlds");
    return true;
  }
  if (host == "passwords") {
    *url = GURL("chrome://password-manager/passwords");
    return true;
  }
  *url = GURL("chrome://" + host + (tail.empty() ? "/" : tail));
  return true;
}

bool HandleKrUrlReverseRewrite(GURL* url,
                               content::BrowserContext* browser_context) {
  if (!url->SchemeIs(content::kChromeUIScheme)) {
    return false;
  }
  const std::string_view host = url->host();
  if (host == chrome::kChromeUINewTabPageThirdPartyHost && url->has_ref()) {
    const std::string_view ref = url->ref();
    if (ref == "kr-settings") {
      *url = GURL("kr://settings");
      return true;
    }
    if (ref.starts_with("kr-settings/")) {
      *url = GURL("kr://settings/" + std::string(ref.substr(12)));
      return true;
    }
    if (ref == "kr-vpn") {
      *url = GURL("kr://vpn");
      return true;
    }
    if (ref == "kr-about") {
      *url = GURL("kr://about");
      return true;
    }
    if (ref == "kr-worlds") {
      *url = GURL("kr://worlds");
      return true;
    }
    return false;
  }
  if (host == "history" || host == "downloads" || host == "bookmarks" ||
      host == "extensions" || host == "flags") {
    std::string tail;
    if (url->has_path() && url->path() != "/") tail.append(url->path());
    if (url->has_query()) {
      tail.push_back('?');
      tail.append(url->query());
    }
    if (url->has_ref()) {
      tail.push_back('#');
      tail.append(url->ref());
    }
    *url = GURL("kr://" + std::string(host) + tail);
    return true;
  }
  if (host == "password-manager" && url->path() == "/passwords") {
    *url = GURL("kr://passwords");
    return true;
  }
  return false;
}

}  // namespace

void ChromeContentBrowserClient::BrowserURLHandlerCreated(`],
 ['  // Handler to rewrite chrome://about and chrome://sync URLs.',
  `  // Handler to support KRbrowser own kr:// scheme with reverse Omnibox display.
  handler->AddHandlerPair(&HandleKrUrlRewrite, &HandleKrUrlReverseRewrite);
  handler->AddHandlerPair(BrowserURLHandler::null_handler(),
                          &HandleKrUrlReverseRewrite);

  // Handler to rewrite chrome://about and chrome://sync URLs.`]
])

// ============================================================================
// 1b. Route main browser Settings ("Настройки" / IDC_OPTIONS) & About directly
//     to the native Singularity KRbrowser Control Center (kr://settings / #kr-about)!
// ============================================================================
edit('chrome/browser/ui/chrome_pages.cc',[
 ['#include "chrome/browser/ui/chrome_pages.h"',
  `#include "chrome/browser/ui/chrome_pages.h"
#include "base/values.h"
#include "content/public/browser/web_ui.h"
#include "url/origin.h"`],
 [`void ShowSettings(BrowserWindowInterface* browser) {
  ShowSettingsSubPage(browser, std::string());
}`,
  `void ShowSettings(BrowserWindowInterface* browser) {
  if (browser && browser->GetProfile() &&
      !browser->GetProfile()->IsOffTheRecord() &&
      !browser->GetProfile()->IsChild()) {
    if (auto* tsm = browser->GetTabStripModel()) {
      if (auto* cur = tsm->GetActiveWebContents()) {
        if (cur->GetPrimaryMainFrame()->GetLastCommittedOrigin().IsSameOriginWith(
                url::Origin::Create(GURL(chrome::kChromeUINewTabPageThirdPartyURL)))) {
          if (auto* ui = cur->GetWebUI(); ui && ui->CanCallJavascript()) {
            ui->CallJavascriptFunctionUnsafe("krOpenPanel", base::Value(6));
            return;
          }
        }
      }
    }
    NavigateParams params(browser,
                          GURL("chrome://new-tab-page-third-party/#kr-settings"),
                          ui::PAGE_TRANSITION_AUTO_BOOKMARK);
    params.disposition = WindowOpenDisposition::kNewForegroundTab;
    Navigate(&params);
    return;
  }
  ShowSettingsSubPage(browser, std::string());
}`],
 [`void ShowAboutChrome(BrowserWindowInterface* browser) {
  base::RecordAction(UserMetricsAction("AboutChrome"));
  ShowSingletonTabIgnorePathOverwriteNTP(browser, GURL(kChromeUIHelpURL));
}`,
  `void ShowAboutChrome(BrowserWindowInterface* browser) {
  base::RecordAction(UserMetricsAction("AboutChrome"));
  if (browser && browser->GetProfile() &&
      !browser->GetProfile()->IsOffTheRecord() &&
      !browser->GetProfile()->IsChild()) {
    if (auto* tsm = browser->GetTabStripModel()) {
      if (auto* cur = tsm->GetActiveWebContents()) {
        if (cur->GetPrimaryMainFrame()->GetLastCommittedOrigin().IsSameOriginWith(
                url::Origin::Create(GURL(chrome::kChromeUINewTabPageThirdPartyURL)))) {
          if (auto* ui = cur->GetWebUI(); ui && ui->CanCallJavascript()) {
            ui->CallJavascriptFunctionUnsafe("krOpenPanel", base::Value(9));
            return;
          }
        }
      }
    }
    NavigateParams params(browser,
                          GURL("chrome://new-tab-page-third-party/#kr-about"),
                          ui::PAGE_TRANSITION_AUTO_BOOKMARK);
    params.disposition = WindowOpenDisposition::kNewForegroundTab;
    Navigate(&params);
    return;
  }
  ShowSingletonTabIgnorePathOverwriteNTP(browser, GURL(kChromeUIHelpURL));
}`]
])

// ============================================================================
// 2. KRbrowser Control Center PrefService Backend & kr:// Origin Check
// ============================================================================
edit('chrome/browser/ui/webui/new_tab_page_third_party/kr_network.cc',[
 ['#include "base/strings/utf_string_conversions.h"',
  '#include "base/i18n/rtl.h"\n#include "base/strings/utf_string_conversions.h"'],
 [`    const bool is_kr_ntp =
        tab_url.EqualsIgnoringRef(GURL(chrome::kChromeUINewTabPageThirdPartyURL)) ||
        tab_url.EqualsIgnoringRef(GURL(chrome::kChromeUINewTabURL));`,
  `    const bool is_kr_ntp =
        contents->GetPrimaryMainFrame()->GetLastCommittedOrigin().IsSameOriginWith(
            url::Origin::Create(GURL(chrome::kChromeUINewTabPageThirdPartyURL))) &&
        (tab_url.EqualsIgnoringRef(GURL(chrome::kChromeUINewTabPageThirdPartyURL)) ||
         tab_url.EqualsIgnoringRef(GURL(chrome::kChromeUINewTabURL)) ||
         tab_url.SchemeIs("kr"));`],
 ['  void OnCommand(const base::ListValue& args) {',
  fs.readFileSync(path.join(__dirname,'kr_settings.h'),'utf8').replaceAll('\r\n','\n')+'\n  void OnCommand(const base::ListValue& args) {'],
 ['*op != "import-detect"', '*op != "import-detect" && *op != "kr-settings-read"'],
 ['    if (*op=="import-detect" || *op=="import-browser") return AutoImport(token,profile,cmd,*op=="import-browser");',
  '    if (*op=="kr-relaunch") { Reply(token, base::DictValue().Set("ok", true)); chrome::AttemptRestart(); return; }\n    if (*op=="kr-settings-read" || *op=="kr-settings-set") return KrSettings(token,profile,cmd,*op=="kr-settings-set");\n    if (*op=="import-detect" || *op=="import-browser") return AutoImport(token,profile,cmd,*op=="import-browser");']
])

// ============================================================================
// 3. Upgrade Toolbar "✦ KR" Button & Singularity Control Center Popup Menu
// ============================================================================
edit('chrome/browser/ui/views/toolbar/toolbar_view.cc',[
 ['  kr_media_->SetMinSize(gfx::Size(32, 30));',
  `  kr_media_->SetMinSize(gfx::Size(52, 30));
  kr_media_->SetEnabledTextColors(SkColorSetRGB(168, 223, 245));
  kr_media_->SetBackground(
      views::CreateRoundedRectBackground(SkColorSetARGB(34, 168, 223, 245), 14));`],
 ['  app_menu_button_ = AddChildView(std::move(app_menu_button));',
  `  app_menu_button_ = AddChildView(std::move(app_menu_button));
    // Hide duplicate Chrome 3-dots menu: unified KRbrowser menu lives in "✦ KR".
    app_menu_button_->SetVisible(false);
    app_menu_button_->SetPreferredSize(gfx::Size(0, 0));`],
 ['  if (display_mode_ == DisplayMode::kNormal) {\n    LayoutCommon();\n  }',
  `  if (display_mode_ == DisplayMode::kNormal) {
    LayoutCommon();
  }`],
 ['  kr_button_ = AddChildView(std::make_unique<views::LabelButton>(\n      base::BindRepeating(&ToolbarView::ToggleKrControls,\n                          kr_weak_.GetWeakPtr(), false),\n      u"KR"));',
  `  kr_button_ = AddChildView(std::make_unique<views::LabelButton>(
      base::BindRepeating(&ToolbarView::ToggleKrControls,
                          kr_weak_.GetWeakPtr(), false),
      u"✦ KR"));`],
 ['  kr_button_->SetMinSize(gfx::Size(42, 30));',
  '  kr_button_->SetMinSize(gfx::Size(54, 30));\n  RefreshKrButton();'],
 ['  if (!browser_->GetProfile()->IsOffTheRecord() &&\n      !browser_->GetProfile()->IsChild() &&\n      chrome::IsCommandEnabled(browser_, IDC_NEW_TAB)) {\n    auto* row = list->AddChildView(std::make_unique<views::View>());',
  `  if (!browser_->GetProfile()->IsOffTheRecord() &&
      !browser_->GetProfile()->IsChild() &&
      chrome::IsCommandEnabled(browser_, IDC_NEW_TAB)) {
    if (auto* p = browser_->GetProfile()->GetPrefs();
        p && p->FindPreference("kr.update_available_version")) {
      const std::string upd_v = p->GetString("kr.update_available_version");
      if (!upd_v.empty()) {
        const std::u16string v16 = base::UTF8ToUTF16(upd_v);
        auto* upd_btn = list->AddChildView(std::make_unique<views::LabelButton>(
            base::BindRepeating(
                [](base::WeakPtr<ToolbarView> owner) {
                  if (!owner || !owner->kr_widget_) return;
                  auto window = owner->browser_->GetWeakPtr();
                  owner->kr_widget_->Close();
                  if (!window) return;
                  chrome::AddAndReturnTabAt(
                      window.get(), GURL("chrome://new-tab-page-third-party/#kr-about"), -1, true);
                },
                kr_weak_.GetWeakPtr()),
            ru ? (u"↑ Доступно обновление " + v16) : (u"↑ Update available " + v16)));
        upd_btn->SetMinSize(gfx::Size(250, 36));
        upd_btn->SetHorizontalAlignment(gfx::ALIGN_CENTER);
        upd_btn->SetEnabledTextColors(SkColorSetRGB(238, 249, 255));
        upd_btn->SetBackground(
            views::CreateRoundedRectBackground(SkColorSetARGB(72, 91, 182, 245), 15));
      }
    }
    auto* win_row = list->AddChildView(std::make_unique<views::View>());
    auto* win_layout = win_row->SetLayoutManager(std::make_unique<views::BoxLayout>(
        views::BoxLayout::Orientation::kHorizontal, gfx::Insets(), 6));
    win_layout->SetDefaultFlex(1);
    struct QuickCmd { int id; const char16_t* ru; const char16_t* en; };
    constexpr QuickCmd quick_cmds[] = {
        {IDC_NEW_TAB, u"+ Вкладка", u"+ Tab"},
        {IDC_NEW_WINDOW, u"❐ Окно", u"❐ Window"},
        {IDC_NEW_INCOGNITO_WINDOW, u"◐ Инкогнито", u"◐ Incognito"},
    };
    for (const auto& qc : quick_cmds) {
      if (!chrome::SupportsCommand(browser_, qc.id) ||
          !chrome::IsCommandEnabled(browser_, qc.id)) continue;
      auto* qb = win_row->AddChildView(std::make_unique<views::LabelButton>(
          base::BindRepeating(
              [](base::WeakPtr<ToolbarView> owner, int cmd_id) {
                if (!owner || !owner->kr_widget_) return;
                auto window = owner->browser_->GetWeakPtr();
                owner->kr_widget_->Close();
                if (window && chrome::IsCommandEnabled(window.get(), cmd_id)) {
                  chrome::ExecuteCommand(window.get(), cmd_id);
                }
              },
              kr_weak_.GetWeakPtr(), qc.id),
          ru ? qc.ru : qc.en));
      qb->SetMinSize(gfx::Size(78, 32));
      qb->SetHorizontalAlignment(gfx::ALIGN_CENTER);
      qb->SetEnabledTextColors(SkColorSetRGB(218, 236, 248));
      qb->SetBackground(
          views::CreateRoundedRectBackground(SkColorSetRGB(22, 34, 48), 14));
    }

    auto* cc = list->AddChildView(std::make_unique<views::LabelButton>(
        base::BindRepeating(
            [](base::WeakPtr<ToolbarView> owner) {
              if (!owner || !owner->kr_widget_) return;
              auto window = owner->browser_->GetWeakPtr();
              owner->kr_widget_->Close();
              if (!window) return;
              if (auto* cur = window->GetTabStripModel()->GetActiveWebContents()) {
                if (cur->GetPrimaryMainFrame()->GetLastCommittedOrigin().IsSameOriginWith(
                        url::Origin::Create(GURL(chrome::kChromeUINewTabPageThirdPartyURL)))) {
                  if (auto* ui = cur->GetWebUI(); ui && ui->CanCallJavascript()) {
                    ui->CallJavascriptFunctionUnsafe("krOpenPanel", base::Value(6));
                    return;
                  }
                }
              }
              chrome::AddAndReturnTabAt(
                  window.get(), GURL("chrome://new-tab-page-third-party/#kr-settings"), -1, true);
            },
            kr_weak_.GetWeakPtr()),
        ru ? u"⚙ Центр управления KRbrowser" : u"⚙ KRbrowser Control Center"));
    cc->SetMinSize(gfx::Size(250, 38));
    cc->SetHorizontalAlignment(gfx::ALIGN_CENTER);
    cc->SetEnabledTextColors(SkColorSetRGB(7, 11, 18));
    cc->SetBackground(
        views::CreateRoundedRectBackground(SkColorSetRGB(168, 223, 245), 16));

    auto* world_row = list->AddChildView(std::make_unique<views::View>());
    auto* wlayout = world_row->SetLayoutManager(std::make_unique<views::BoxLayout>(
        views::BoxLayout::Orientation::kHorizontal, gfx::Insets(), 6));
    wlayout->SetDefaultFlex(1);
    for (int panel : {7, 8}) {
      const auto* text = panel == 7 ? (ru ? u"✦ Планеты" : u"✦ Worlds")
                                    : (ru ? u"⇄ Импорт" : u"⇄ Import");
      auto* btn = world_row->AddChildView(std::make_unique<views::LabelButton>(
          base::BindRepeating(
              [](base::WeakPtr<ToolbarView> owner, int selected) {
                if (!owner || !owner->kr_widget_) return;
                auto window = owner->browser_->GetWeakPtr();
                owner->kr_widget_->Close();
                if (!window) return;
                if (auto* cur = window->GetTabStripModel()->GetActiveWebContents()) {
                  if (cur->GetPrimaryMainFrame()->GetLastCommittedOrigin().IsSameOriginWith(
                          url::Origin::Create(GURL(chrome::kChromeUINewTabPageThirdPartyURL)))) {
                    if (auto* ui = cur->GetWebUI(); ui && ui->CanCallJavascript()) {
                      ui->CallJavascriptFunctionUnsafe("krOpenPanel", base::Value(selected));
                      return;
                    }
                  }
                }
                if (chrome::IsCommandEnabled(window.get(), IDC_NEW_TAB)) {
                  auto* cur = window->GetTabStripModel()->GetActiveWebContents();
                  auto origin = cur ? cur->GetPrimaryMainFrame()->GetWeakDocumentPtr()
                                    : content::WeakDocumentPtr();
                  if (auto* tab = chrome::AddAndReturnTabAt(
                          window.get(), GURL(chrome::kChromeUINewTabPageThirdPartyURL), -1, true)) {
                    KrBoardRequest::CreateForWebContents(tab, selected, origin);
                  }
                }
              },
              kr_weak_.GetWeakPtr(), panel),
          text));
      btn->SetMinSize(gfx::Size(120, 34));
      btn->SetHorizontalAlignment(gfx::ALIGN_CENTER);
      btn->SetEnabledTextColors(SkColorSetRGB(199, 228, 242));
      btn->SetBackground(
          views::CreateRoundedRectBackground(SkColorSetRGB(24, 38, 54), 16));
    }

    auto* tools_row = list->AddChildView(std::make_unique<views::View>());
    auto* tlayout = tools_row->SetLayoutManager(std::make_unique<views::BoxLayout>(
        views::BoxLayout::Orientation::kHorizontal, gfx::Insets(), 6));
    tlayout->SetDefaultFlex(1);
    auto* studio_btn = tools_row->AddChildView(std::make_unique<views::LabelButton>(
        base::BindRepeating(
            [](base::WeakPtr<ToolbarView> owner) {
              if (!owner || !owner->kr_widget_) return;
              auto window = owner->browser_->GetWeakPtr();
              owner->kr_widget_->Close();
              if (!window) return;
              chrome::AddAndReturnTabAt(
                  window.get(), GURL("chrome://new-tab-page-third-party/#kr-studio"), -1, true);
            },
            kr_weak_.GetWeakPtr()),
        ru ? u"✂ Медиа-студия" : u"✂ Media Studio"));
    studio_btn->SetMinSize(gfx::Size(120, 34));
    studio_btn->SetHorizontalAlignment(gfx::ALIGN_CENTER);
    studio_btn->SetEnabledTextColors(SkColorSetRGB(199, 228, 242));
    studio_btn->SetBackground(
        views::CreateRoundedRectBackground(SkColorSetRGB(24, 38, 54), 16));

    auto* row = list->AddChildView(std::make_unique<views::View>());`],
 ['      {IDC_OPTIONS, u"Настройки", u"Settings"},',
  `      {IDC_MANAGE_EXTENSIONS, u"Расширения", u"Extensions"},
      {IDC_FIND, u"Найти на странице", u"Find in page"},
      {IDC_PRINT, u"Печать", u"Print"},
      {IDC_CLEAR_BROWSING_DATA, u"Очистить данные", u"Clear browsing data"},
      {IDC_ABOUT, u"О KRbrowser", u"About KRbrowser"},
      {IDC_EXIT, u"Выход", u"Exit"},`]
])

// ============================================================================
// 4. Google Service Independence & Clean Omnibox (hide Chrome AI, sign-in
//    promos, and intrusive PWA "Install App" icon in address bar).
//    Retains Safe Browsing, TLS/cert checks, Chrome Web Store & Google websites.
// ============================================================================
edit('chrome/browser/ui/web_applications/pwa_install_page_action.cc',[
 [`  if (manager_->IsProbablyPromotableWebApp()) {
    Show(web_contents, manager_->MaybeConsumeInstallAnimation());
  } else {
    Hide();
  }`,
  `  // KRbrowser: keep the address bar clean — hide the PWA "Install app" icon.
  Hide();`]
])

edit('chrome/browser/ui/webui/settings/settings_ui.cc',[
 [`  html_source->AddBoolean("showAiPage", !ai_settings_section.empty() ||
                                            show_ai_features_section ||
                                            enable_ai_mode_search);
  html_source->AddBoolean("showAiPageAiFeatureSection",
                          show_ai_features_section);

  html_source->AddBoolean("replaceSyncPromosWithSignInPromos",
                          syncer::IsReplaceSyncPromosWithSignInPromosEnabled());`,
  `  // KRbrowser independence: hide unused Google/Chrome AI & sign-in promo surfaces.
  (void)ai_settings_section;
  (void)show_ai_features_section;
  (void)enable_ai_mode_search;
  html_source->AddBoolean("showAiPage", false);
  html_source->AddBoolean("showAiPageAiFeatureSection", false);
  html_source->AddBoolean("replaceSyncPromosWithSignInPromos", false);`]
])

edit('chrome/browser/net/profile_network_context_service.cc',[
 ['  registry->RegisterBooleanPref("kr.reduced_motion", false);',
  '  registry->RegisterBooleanPref("kr.reduced_motion", false);\n  registry->RegisterBooleanPref("kr.independence_v1", false);\n  registry->RegisterBooleanPref("kr.bg_mode_synced_v1", false);'],
 ['  TRACE_EVENT0("startup", "ProfileNetworkContextService::ctor");\n  PrefService* profile_prefs = profile->GetPrefs();',
  `  TRACE_EVENT0("startup", "ProfileNetworkContextService::ctor");
  PrefService* profile_prefs = profile->GetPrefs();
  if (profile_prefs && profile_prefs->FindPreference("kr.independence_v1") &&
      !profile_prefs->GetBoolean("kr.independence_v1")) {
    auto opt_out = [&](const char* key) {
      if (const auto* p = profile_prefs->FindPreference(key);
          p && p->IsUserModifiable() && p->IsDefaultValue()) {
        profile_prefs->SetBoolean(key, false);
      }
    };
    opt_out("signin.allowed");
    opt_out("alternate_error_pages.enabled");
    opt_out("url_keyed_anonymized_data_collection.enabled");
    profile_prefs->SetBoolean("kr.independence_v1", true);
  }
  if (profile_prefs && profile_prefs->FindPreference("kr.bg_mode_synced_v1") &&
      !profile_prefs->GetBoolean("kr.bg_mode_synced_v1")) {
    if (auto* local_state = g_browser_process ? g_browser_process->local_state() : nullptr) {
      if (const auto* bg = local_state->FindPreference("background_mode.enabled");
          bg && bg->IsUserModifiable() && bg->IsDefaultValue()) {
        local_state->SetBoolean("background_mode.enabled", false);
      }
    }
    profile_prefs->SetBoolean("kr.bg_mode_synced_v1", true);
  }`]
])

// ============================================================================
// 5. Full Rebranding to KRbrowser (preserving mandatory Chromium OSS notices
//    and Chrome Web Store references)
// ============================================================================
function rebrandRuXtb(rel){
 const file=path.join(root,rel)
 const lines=fs.readFileSync(file,'utf8').split('\n')
 const keepRe=/(The Chromium Authors|Авторы Chromium|открытым исходным кодом|Chromium OS|ChromeOS|Chrome OS|Chrome Web Store|интернет-магазин(?:а|е|у|ом)? Chrome|Chrome для тестирования|ChromeVox|Chromebook|Chromecast|Chrome Remote)/i
 const out=lines.map(line=>{
  if(!line.includes('<translation ')||keepRe.test(line))return line
  let s=line
  s=s.replaceAll('Google Менеджера паролей','Менеджера паролей KRbrowser')
  s=s.replaceAll('Google Менеджер паролей','Менеджер паролей KRbrowser')
  s=s.replaceAll('Менеджер паролей Google','Менеджер паролей KRbrowser')
  s=s.replaceAll('Менеджере паролей Google','Менеджере паролей KRbrowser')
  s=s.replaceAll('Менеджера паролей Google','Менеджера паролей KRbrowser')
  s=s.replaceAll('Я и Google','Профиль и данные')
  s=s.replaceAll('Синхронизация и сервисы Google','Профиль и локальные данные')
  s=s.replaceAll('ИИ в Chrome','Инструменты KRbrowser')
  s=s.replaceAll('Google Chrome','KRbrowser')
  s=s.replace(/\bChromium\b/g,'KRbrowser')
  s=s.replace(/\bChrome\b/g,'KRbrowser')
  return s
 })
 fs.writeFileSync(file,out.join('\n'))
}
rebrandRuXtb('chrome/app/resources/chromium_strings_ru.xtb')
rebrandRuXtb('chrome/app/resources/generated_resources_ru.xtb')

// English fallback strings in chromium_strings.grd (keep license & copyright notices!)
{
 const file=path.join(root,'chrome/app/chromium_strings.grd')
 const lines=fs.readFileSync(file,'utf8').split('\n')
 let inProtected=false
 const out=lines.map(line=>{
  if(/name="IDS_ABOUT_VERSION_(?:COPYRIGHT|LICENSE|COMPANY_NAME)|name="IDS_ABOUT_CROS_/.test(line))inProtected=true
  if(inProtected){
   if(line.includes('</message>'))inProtected=false
   return line
  }
  if(/open source|The Chromium Authors|ChromiumOS|Chromium OS|Chrome Web Store|Chrome for Testing/i.test(line))return line
  if(line.trim().startsWith('<message ')||line.trim().startsWith('<!--'))return line
  return line.replace(/\bChromium\b/g,'KRbrowser').replaceAll('Your KRbrowser','KRbrowser profile')
 })
 fs.writeFileSync(file,out.join('\n'))
}

// ============================================================================
// 6. Inject KRbrowser Control Center JS/CSS and extend krOpenPanel
// ============================================================================
edit('chrome/browser/resources/kr/home.js',[
 ["const id=new Map([[1,'krVpn'],[2,'krShieldOpen'],[3,'krColorsOpen'],[4,'krPerfOpen'],[5,'krVotOpen']]).get(panel)",
  "if(panel===6&&window.krOpenControlCenter){window.krOpenControlCenter('profile');return}\n if(panel===7&&window.krOpenAtmosphere){window.krOpenAtmosphere();return}\n if(panel===9&&window.krOpenControlCenter){window.krOpenControlCenter('about');return}\n const id=new Map([[1,'krVpn'],[2,'krShieldOpen'],[3,'krColorsOpen'],[4,'krPerfOpen'],[5,'krVotOpen'],[8,'krAutoImpOpen']]).get(panel)"]
])
const krVersion=fs.readFileSync(path.join(__dirname,'../VERSION'),'utf8').trim()
fs.appendFileSync(path.join(root,'chrome/browser/resources/kr/home.js'),'\n'+fs.readFileSync(path.join(__dirname,'control_center.js'),'utf8').replaceAll('__KR_VERSION__',krVersion))
fs.appendFileSync(path.join(root,'chrome/browser/resources/kr/ui.css'),'\n'+fs.readFileSync(path.join(__dirname,'control_center.css'),'utf8'))
fs.appendFileSync(path.join(root,'chrome/browser/resources/kr/ui.css'),'\n'+fs.readFileSync(path.join(__dirname,'liquid.css'),'utf8'))

// Use the system palette for icons, keeping the lockout and update indicators.
edit('chrome/browser/ui/views/toolbar/toolbar_view.cc',[
 ['  kr_media_->SetMinSize(gfx::Size(52, 30));',
  '  kr_media_->SetMinSize(gfx::Size(56, 30));\n  kr_media_->SetImageLabelSpacing(5);\n  kr_media_->SetImageModel(views::Button::STATE_NORMAL,\n      ui::ImageModel::FromVectorIcon(kDownloadIcon, ui::kColorSysPrimary, 16));'],
 ['kr_media_->SetText(u"↓ HD");','kr_media_->SetText(u"HD");'],
 ['kr_media_->SetText(u"↓ …");','kr_media_->SetText(u"…");'],
 ['kr_media_->SetText(u"↓ ✓");','kr_media_->SetText(u"✓");'],
 ['kr_media_->SetText(u"↓ " + base::NumberToString16(count));','kr_media_->SetText(base::NumberToString16(count));'],
 ['kr_vpn_button_->SetMinSize(gfx::Size(58, 30));',
  'kr_vpn_button_->SetMinSize(gfx::Size(65, 30));\n    kr_vpn_button_->SetImageLabelSpacing(5);'],
 ['kr_vpn_button_->SetText(u"○ VPN");',
  'kr_vpn_button_->SetText(u"VPN");\n    kr_vpn_button_->SetImageModel(views::Button::STATE_NORMAL,\n        ui::ImageModel::FromVectorIcon(kSecurityIcon, ui::kColorSysOnSurface, 16));'],
 ['kr_vpn_button_->SetText(u"● VPN");',
  'kr_vpn_button_->SetText(u"● VPN");\n    kr_vpn_button_->SetImageModel(views::Button::STATE_NORMAL,\n        ui::ImageModel::FromVectorIcon(kSecurityIcon, SkColorSetRGB(130, 228, 193), 16));'],
 ['kr_vpn_button_->SetText(u"! VPN");',
  'kr_vpn_button_->SetText(u"! VPN");\n    kr_vpn_button_->SetImageModel(views::Button::STATE_NORMAL,\n        ui::ImageModel::FromVectorIcon(kSecurityIcon, SkColorSetRGB(255, 206, 118), 16));'],
 ['kr_button_->SetText(u"✦ KR");','kr_button_->SetText(u"KR");'],
 ['kr_button_->SetText(u"✦ KR · ↑");','kr_button_->SetText(u"KR · ↑");'],
 ['  kr_button_->SetHorizontalAlignment(gfx::ALIGN_CENTER);',
  '  kr_button_->SetImageLabelSpacing(3);\n  kr_button_->SetImageModel(views::Button::STATE_NORMAL,\n      ui::ImageModel::FromVectorIcon(kMoreVertIcon, ui::kColorSysPrimary, 16));\n  kr_button_->SetHorizontalAlignment(gfx::ALIGN_CENTER);']
])
edit('chrome/browser/ui/views/tabs/common/horizontal_tab_style_views.cc',[
 ['const auto separator_color = [separator_base_color](float opacity) {',
  'const auto separator_color = [separator_base_color](float opacity) {\n    opacity *= SkColorGetA(separator_base_color) / 255.0f;']
])

// Match the board's add control to the quick-access tiles. Never put actions in
// the saved tile list, folder counts or drag targets.
edit('chrome/browser/resources/kr/home.js',[
 ["if(!data.tiles.length){let box=el('div',grid);box.className='tile empty';let b=el('button',box);el('b',b,'＋');el('span',b,tr('Первый сайт','First site'));b.onclick=()=>edit()}",
  "if(!data.tiles.length||(!g&&groups.size===1&&grid.children.length<8)){\n"+
  " const box=el('div',grid);box.className='tile empty'\n"+
  " const b=el('button',box);b.type='button';b.setAttribute('aria-label',tr('Добавить сайт','Add site'))\n"+
  " el('b',b,'＋').setAttribute('aria-hidden','true')\n"+
  " el('span',b,data.tiles.length?tr('Добавить','Add'):tr('Первый сайт','First site'))\n"+
  " b.onclick=()=>edit()\n}"]
])
