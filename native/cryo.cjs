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

// 1. Cryo Singularity deep cosmic obsidian & frosted glacier palette
edit('chrome/browser/ui/color/material_tab_strip_color_mixer.cc',[
 [`    mixer[ui::kColorFrameActive] = {SkColorSetRGB(16, 18, 22)};
    mixer[kColorTabBackgroundActiveFrameActive] = {SkColorSetRGB(48, 55, 65)};
    mixer[kColorDetachedTabBackgroundActiveFrameActive] = {
        kColorTabBackgroundActiveFrameActive};
    mixer[kColorTabBackgroundInactiveFrameActive] = {ui::kColorFrameActive};
    mixer[kColorTabBackgroundInactiveHoverFrameActive] = {
        SkColorSetRGB(34, 42, 52)};
    mixer[kColorToolbar] = {SkColorSetRGB(27, 32, 40)};
    mixer[kColorLocationBarBackground] = {SkColorSetRGB(15, 19, 25)};
    mixer[kColorLocationBarBackgroundHovered] = {SkColorSetRGB(24, 30, 38)};`,
  `    mixer[ui::kColorFrameActive] = {SkColorSetRGB(7, 10, 18)};
    mixer[kColorTabBackgroundActiveFrameActive] = {SkColorSetRGB(22, 36, 56)};
    mixer[kColorDetachedTabBackgroundActiveFrameActive] = {
        kColorTabBackgroundActiveFrameActive};
    mixer[kColorTabBackgroundInactiveFrameActive] = {SkColorSetRGB(10, 15, 25)};
    mixer[kColorTabBackgroundInactiveHoverFrameActive] = {
        SkColorSetRGB(17, 27, 43)};
    mixer[kColorToolbar] = {SkColorSetRGB(12, 18, 30)};
    mixer[kColorLocationBarBackground] = {SkColorSetRGB(7, 12, 22)};
    mixer[kColorLocationBarBackgroundHovered] = {SkColorSetRGB(13, 21, 35)};`]
])

// 2. Live VPN status indicator button on toolbar (no extra Shield clutter) + Cryo KR button
edit('chrome/browser/ui/views/toolbar/toolbar_view.h',[
 ['  raw_ptr<views::LabelButton> kr_button_ = nullptr;',
  `  raw_ptr<views::LabelButton> kr_vpn_button_ = nullptr;
  PrefChangeRegistrar kr_vpn_prefs_;
  void RefreshKrVpnButton();
  raw_ptr<views::LabelButton> kr_button_ = nullptr;`]
])

edit('chrome/browser/ui/views/toolbar/toolbar_view.cc',[
 ['void ToolbarView::RefreshKrMedia() {',
  `void ToolbarView::RefreshKrVpnButton() {
  if (!kr_vpn_button_) return;
  auto* prefs = browser_->GetProfile()->GetPrefs();
  const auto& proxy = prefs->GetDict("proxy");
  const bool enabled = proxy.FindBool("kr_enabled").value_or(false);
  const std::string* server = proxy.FindString("server");
  const bool locked_offline = enabled && server && *server == "https://127.0.0.1:1";
  const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
  if (enabled && !locked_offline) {
    kr_vpn_button_->SetText(u"● VPN");
    kr_vpn_button_->SetTooltipText(ru ? u"VPN подключён" : u"VPN connected");
    kr_vpn_button_->SetEnabledTextColors(SkColorSetRGB(122, 255, 206));
    kr_vpn_button_->SetBackground(
        views::CreateRoundedRectBackground(SkColorSetRGB(14, 62, 54), 15));
  } else if (locked_offline) {
    kr_vpn_button_->SetText(u"! VPN");
    kr_vpn_button_->SetTooltipText(
        ru ? u"VPN: трафик заблокирован (переподключись)" : u"VPN locked (reconnect)");
    kr_vpn_button_->SetEnabledTextColors(SkColorSetRGB(255, 210, 128));
    kr_vpn_button_->SetBackground(
        views::CreateRoundedRectBackground(SkColorSetRGB(66, 40, 18), 15));
  } else {
    kr_vpn_button_->SetText(u"○ VPN");
    kr_vpn_button_->SetTooltipText(ru ? u"VPN отключён" : u"VPN off");
    kr_vpn_button_->SetEnabledTextColors(SkColorSetRGB(184, 214, 236));
    kr_vpn_button_->SetBackground(
        views::CreateRoundedRectBackground(SkColorSetARGB(22, 168, 223, 245), 14));
  }
}

void ToolbarView::RefreshKrMedia() {`],
 ['  kr_button_ = AddChildView(std::make_unique<views::LabelButton>(\n      base::BindRepeating(&ToolbarView::ToggleKrControls,\n                          kr_weak_.GetWeakPtr(), false),\n      u"KR"));',
  `  if (!browser_->GetProfile()->IsOffTheRecord() && !browser_->GetProfile()->IsChild()) {
    kr_vpn_button_ = AddChildView(std::make_unique<views::LabelButton>(
        base::BindRepeating([](base::WeakPtr<ToolbarView> owner) {
          if (!owner) return;
          auto window = owner->browser_->GetWeakPtr();
          if (!window) return;
          auto* cur = window->GetTabStripModel()->GetActiveWebContents();
          if (cur) {
            const GURL& u = cur->GetLastCommittedURL();
            if (u.EqualsIgnoringRef(GURL(chrome::kChromeUINewTabURL)) ||
                u.EqualsIgnoringRef(GURL(chrome::kChromeUINewTabPageThirdPartyURL))) {
              if (auto* ui = cur->GetWebUI(); ui && ui->CanCallJavascript()) {
                ui->CallJavascriptFunctionUnsafe("krOpenPanel", base::Value(1));
                return;
              }
            }
          }
          if (chrome::IsCommandEnabled(window.get(), IDC_NEW_TAB)) {
            auto orig = cur ? cur->GetPrimaryMainFrame()->GetWeakDocumentPtr()
                            : content::WeakDocumentPtr();
            if (auto* t = chrome::AddAndReturnTabAt(
                    window.get(), GURL(chrome::kChromeUINewTabPageThirdPartyURL), -1, true)) {
              KrBoardRequest::CreateForWebContents(t, 1, orig);
            }
          }
        }, kr_weak_.GetWeakPtr()), u"○ VPN"));
    kr_vpn_button_->SetMinSize(gfx::Size(58, 30));
    kr_vpn_button_->SetHorizontalAlignment(gfx::ALIGN_CENTER);
    kr_vpn_prefs_.Init(browser_->GetProfile()->GetPrefs());
    kr_vpn_prefs_.Add("proxy", base::BindRepeating(&ToolbarView::RefreshKrVpnButton,
                                                   kr_weak_.GetWeakPtr()));
    RefreshKrVpnButton();
  }
  kr_button_ = AddChildView(std::make_unique<views::LabelButton>(
      base::BindRepeating(&ToolbarView::ToggleKrControls,
                          kr_weak_.GetWeakPtr(), false),
      u"KR"));`],
 ['  kr_button_->SetEnabledTextColors(SkColorSetRGB(190, 222, 237));\n  kr_button_->SetBackground(\n      views::CreateRoundedRectBackground(SkColorSetRGB(41, 55, 68), 15));',
  '  kr_button_->SetEnabledTextColors(SkColorSetRGB(7, 14, 24));\n  kr_button_->SetBackground(\n      views::CreateRoundedRectBackground(SkColorSetRGB(154, 228, 255), 15));']
])

// 3. Inject Cryo Singularity live canvas, compact header menu & CSS into KR New Tab Page
fs.appendFileSync(path.join(root,'chrome/browser/resources/kr/home.js'),'\n'+fs.readFileSync(path.join(__dirname,'cryo_board.js'),'utf8'))
fs.appendFileSync(path.join(root,'chrome/browser/resources/kr/ui.css'),'\n'+fs.readFileSync(path.join(__dirname,'cryo.css'),'utf8'))
