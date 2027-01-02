const fs=require('fs'),path=require('path')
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
edit('chrome/browser/ui/views/location_bar/location_bar_view.cc',[
 [`  const float radius = static_cast<float>(size.height()) * 0.5f;
  return CreateBackgroundFromPainter(
      std::make_unique<KrSingularityGlassPainter>(
          background_color, stroke_color, radius));`,
  `  // Respect non-SrcOver blend modes (e.g. OmniboxPopupViewViews uses SkBlendMode::kClear
  // to punch a transparent cutout over the typed omnibox text when suggestions open).
  if (blend_mode != SkBlendMode::kSrcOver ||
      (background_color == SK_ColorTRANSPARENT && stroke_color == SK_ColorTRANSPARENT)) {
    const int radius = ComputeBorderRadius(size);
    return CreateBackgroundFromPainter(
        views::Painter::CreateSolidRoundRectPainter(
            background_color, radius, gfx::Insets(), blend_mode, antialias));
  }
  const float radius = static_cast<float>(size.height()) * 0.5f;
  return CreateBackgroundFromPainter(
      std::make_unique<KrSingularityGlassPainter>(
          background_color, stroke_color, radius));`]
])
edit('chrome/browser/ui/omnibox/ai_mode_page_action_controller.cc',[
 ['  if (!profile->GetPrefs()->GetBoolean(omnibox::kShowAiModeOmniboxButton)) {',
  '  if (profile->GetPrefs() || !profile->GetPrefs()->GetBoolean(omnibox::kShowAiModeOmniboxButton)) {']
])
edit('components/bookmarks/browser/bookmark_utils.cc',[
 ['      prefs::kShowBookmarkBar, false,\n      user_prefs::PrefRegistrySyncable::SYNCABLE_PREF);\n  // `BookmarkBarVisibilityState::kOnlyShowOnNtp` is equivalent to\n  // `kShowBookmarkBar` set to false.\n  registry->RegisterIntegerPref(\n      prefs::kBookmarkBarVisibilityState,\n      static_cast<int>(BookmarkBarVisibilityState::kOnlyShowOnNtp),',
  '      prefs::kShowBookmarkBar, true,\n      user_prefs::PrefRegistrySyncable::SYNCABLE_PREF);\n  // KRbrowser default: keep bookmark bar visible on all tabs unless user hides it (Ctrl+Shift+B).\n  registry->RegisterIntegerPref(\n      prefs::kBookmarkBarVisibilityState,\n      static_cast<int>(BookmarkBarVisibilityState::kAlwaysShow),']
])
edit('chrome/browser/ui/views/toolbar/toolbar_view.cc',[
 ['    bool show_avatar_toolbar_button =\n        AvatarToolbarButtonInterface::CanShowForProfile(browser_->GetProfile());',
  '    bool show_avatar_toolbar_button =\n        browser_->GetProfile()->IsOffTheRecord() &&\n        AvatarToolbarButtonInterface::CanShowForProfile(browser_->GetProfile());'],
 ['    for (int panel : {1, 2, 3}) {\n      const auto* text = panel == 1 ? u"VPN"\n                         : panel == 2 ? (ru ? u"Защита" : u"Shield")\n                                      : (ru ? u"Цвета" : u"Colors");',
  '    for (int panel : {1, 2, 3, 4}) {\n      const auto* text = panel == 1 ? u"VPN"\n                         : panel == 2 ? (ru ? u"Защита" : u"Shield")\n                         : panel == 3 ? (ru ? u"Цвета" : u"Colors")\n                                      : (ru ? u"Память" : u"Memory");'],
 ['      shortcut->SetMinSize(gfx::Size(76, 36));',
  '      shortcut->SetMinSize(gfx::Size(56, 36));'],
 ['      {IDC_TOGGLE_VERTICAL_TABS, u"Сменить положение вкладок", u"Switch tab layout"},',
  '      {IDC_TOGGLE_VERTICAL_TABS, u"Сменить положение вкладок", u"Switch tab layout"},\n      {IDC_TOGGLE_VERTICAL_TABS_COLLAPSE, u"Свернуть боковые вкладки", u"Compact vertical tabs"},\n      {IDC_TOGGLE_VERTICAL_TABS_EXPAND_ON_HOVER, u"Раскрывать при наведении", u"Expand tabs on hover"},']
])
edit('chrome/browser/net/profile_network_context_service.cc',[
 ['  registry->RegisterDictionaryPref("kr.privacy");',
  '  registry->RegisterDictionaryPref("kr.privacy");\n  registry->RegisterBooleanPref("kr.reduced_motion", false);']
])
edit('chrome/browser/ui/webui/new_tab_page_third_party/kr_network.cc',[
 ['#include "base/json/json_writer.h"',
  '#include "base/json/json_writer.h"\n#include "base/json/values_util.h"'],
 ['  void OnCommand(const base::ListValue& args) {',
  fs.readFileSync(path.join(__dirname,'perf.h'),'utf8').replaceAll('\r\n','\n')+'\n  void OnCommand(const base::ListValue& args) {'],
 ['*op != "shield-read" && *op != "theme-read" && *op != "protection"',
  '*op != "shield-read" && *op != "theme-read" && *op != "protection" && *op != "perf-read"'],
 ['    if (*op=="protection") return Protection(token,profile);',
  '    if (*op=="perf-read" || *op=="perf-set") return Perf(token,profile,cmd,*op=="perf-set");\n    if (*op=="protection") return Protection(token,profile);']
])
edit('chrome/browser/resources/kr/home.js',[
 [" const open=el('button',$('nav'),'VPN')",
  fs.readFileSync(path.join(__dirname,'perf.js'),'utf8')+"\n const open=el('button',$('nav'),'VPN')"],
 ["const id=new Map([[1,'krVpn'],[2,'krShieldOpen'],[3,'krColorsOpen']]).get(panel)",
  "const id=new Map([[1,'krVpn'],[2,'krShieldOpen'],[3,'krColorsOpen'],[4,'krPerfOpen']]).get(panel)"]
])
fs.appendFileSync(path.join(root,'chrome/browser/resources/kr/ui.css'),`
/* KR_POLISH */
*{scrollbar-width:thin;scrollbar-color:#445261 #141920}
::-webkit-scrollbar{width:8px;height:8px}
::-webkit-scrollbar-track{background:#141920;border-radius:8px}
::-webkit-scrollbar-thumb{background:#3e4b59;border-radius:8px;border:2px solid #141920}
::-webkit-scrollbar-thumb:hover{background:#596675}
:focus-visible{outline:2px solid #a8cfe088;outline-offset:2px}
#krPerf{width:min(480px,96%);max-height:92vh;overflow:auto}
#krPerf p{color:#a7b6c4;font-size:13px;line-height:1.45;margin:8px 0 14px}
#krPerf label{display:block;margin-top:14px}
#krPerf input[type=checkbox]{float:right;width:auto;accent-color:var(--ice)}
#krPerf select,#krPerf textarea{display:block;width:100%;margin-top:6px;background:#10151b;color:#d9e6ef;border:1px solid #ffffff16;border-radius:12px;padding:9px 11px;font:inherit}
#krPerf footer{position:sticky;bottom:-26px;background:#1b2028;padding:12px 0;margin-top:14px}
html.kr-reduced *,html.kr-reduced *::before,html.kr-reduced *::after{animation-duration:.001ms !important;animation-iteration-count:1 !important;transition-duration:.001ms !important;scroll-behavior:auto !important;backdrop-filter:none !important}
`)
