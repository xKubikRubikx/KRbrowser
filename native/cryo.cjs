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
  void RefreshKrButton();
  void ToggleKrVpnPopup();
  void CloseKrPanel();
  raw_ptr<views::LabelButton> kr_button_ = nullptr;`]
])

edit('chrome/browser/ui/views/toolbar/toolbar_view.cc',[
 ['#include "ui/views/controls/scroll_view.h"',
  `#include "ui/views/controls/scroll_view.h"
#include "ui/views/controls/webview/webview.h"`],
 ['void ToolbarView::RefreshKrMedia() {',
  `namespace {
class KrVpnWebView final : public views::WebView {
 public:
  KrVpnWebView(content::BrowserContext* ctx, base::RepeatingClosure on_close)
      : views::WebView(ctx), on_close_(std::move(on_close)) {}
  void CloseContents(content::WebContents*) override {
    if (on_close_) {
      on_close_.Run();
    }
  }
 private:
  base::RepeatingClosure on_close_;
};
}  // namespace

void ToolbarView::CloseKrPanel() {
  if (kr_widget_) {
    kr_widget_->Close();
  }
}

void ToolbarView::ToggleKrVpnPopup() {
  if (kr_widget_) {
    kr_widget_->Close();
    return;
  }
  if (!kr_vpn_button_ || browser_->GetProfile()->IsOffTheRecord() ||
      browser_->GetProfile()->IsChild()) {
    return;
  }
  kr_delegate_ = std::make_unique<views::BubbleDialogDelegate>(
      kr_vpn_button_.get(), views::BubbleBorder::TOP_RIGHT);
  kr_delegate_->SetButtons(0);
  kr_delegate_->SetShowTitle(false);
  kr_delegate_->set_close_on_deactivate(false);
  kr_delegate_->set_margins(gfx::Insets());
  kr_delegate_->set_corner_radius(18);
  kr_delegate_->SetBackgroundColor(SkColorSetRGB(12, 19, 30));
  auto web_view = std::make_unique<KrVpnWebView>(
      browser_->GetProfile(),
      base::BindRepeating(&ToolbarView::CloseKrPanel, kr_weak_.GetWeakPtr()));
  web_view->SetPreferredSize(gfx::Size(460, 560));
  web_view->LoadInitialURL(
      GURL("chrome://new-tab-page-third-party/#kr-vpn-popup"));
  kr_delegate_->SetInitiallyFocusedView(web_view.get());
  kr_delegate_->SetContentsView(std::move(web_view));
  ShowKrPanel();
}

void ToolbarView::RefreshKrVpnButton() {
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
    kr_vpn_button_->SetEnabledTextColors(SkColorSetRGB(102, 198, 255));
    kr_vpn_button_->SetBackground(
        views::CreateRoundedRectBackground(SkColorSetARGB(30, 88, 186, 255), 14));
  } else if (locked_offline) {
    kr_vpn_button_->SetText(u"! VPN");
    kr_vpn_button_->SetTooltipText(
        ru ? u"VPN: трафик заблокирован (переподключись)" : u"VPN locked (reconnect)");
    kr_vpn_button_->SetEnabledTextColors(SkColorSetRGB(255, 206, 118));
    kr_vpn_button_->SetBackground(
        views::CreateRoundedRectBackground(SkColorSetARGB(42, 245, 170, 66), 14));
  } else {
    kr_vpn_button_->SetText(u"○ VPN");
    kr_vpn_button_->SetTooltipText(ru ? u"VPN отключён" : u"VPN off");
    kr_vpn_button_->SetEnabledTextColors(SkColorSetRGB(172, 194, 214));
    kr_vpn_button_->SetBackground(
        views::CreateRoundedRectBackground(SK_ColorTRANSPARENT, 14));
  }
}

void ToolbarView::RefreshKrButton() {
  if (!kr_button_) return;
  auto* prefs = browser_->GetProfile()->GetPrefs();
  std::string avail;
  if (prefs && prefs->FindPreference("kr.update_available_version")) {
    avail = prefs->GetString("kr.update_available_version");
  }
  const std::string cur_ver = fs_kr_version_stub_;
  const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
  if (!avail.empty() && avail != cur_ver) {
    kr_button_->SetText(u"✦ KR · ↑");
    kr_button_->SetMinSize(gfx::Size(74, 30));
    kr_button_->SetEnabledTextColors(SkColorSetRGB(238, 249, 255));
    kr_button_->SetBackground(
        views::CreateRoundedRectBackground(SkColorSetARGB(58, 91, 182, 245), 14));
    const std::u16string v16 = base::UTF8ToUTF16(avail);
    kr_button_->SetTooltipText(
        ru ? (u"Доступно обновление KRbrowser " + v16)
           : (u"KRbrowser " + v16 + u" update available"));
  } else {
    kr_button_->SetText(u"✦ KR");
    kr_button_->SetMinSize(gfx::Size(54, 30));
    kr_button_->SetEnabledTextColors(SkColorSetRGB(214, 234, 248));
    kr_button_->SetBackground(
        views::CreateRoundedRectBackground(SkColorSetARGB(20, 186, 224, 248), 14));
    kr_button_->SetTooltipText(ru ? u"Меню KRbrowser" : u"KRbrowser menu");
  }
  InvalidateLayout();
}

void ToolbarView::RefreshKrMedia() {`],
 ['  kr_button_ = AddChildView(std::make_unique<views::LabelButton>(\n      base::BindRepeating(&ToolbarView::ToggleKrControls,\n                          kr_weak_.GetWeakPtr(), false),\n      u"KR"));',
  `  if (!browser_->GetProfile()->IsOffTheRecord() && !browser_->GetProfile()->IsChild()) {
    kr_vpn_button_ = AddChildView(std::make_unique<views::LabelButton>(
        base::BindRepeating(&ToolbarView::ToggleKrVpnPopup,
                            kr_weak_.GetWeakPtr()), u"○ VPN"));
    kr_vpn_button_->SetMinSize(gfx::Size(58, 30));
    kr_vpn_button_->SetHorizontalAlignment(gfx::ALIGN_CENTER);
    kr_vpn_prefs_.Init(browser_->GetProfile()->GetPrefs());
    kr_vpn_prefs_.Add("proxy", base::BindRepeating(&ToolbarView::RefreshKrVpnButton,
                                                   kr_weak_.GetWeakPtr()));
    if (browser_->GetProfile()->GetPrefs()->FindPreference("kr.update_available_version")) {
      kr_vpn_prefs_.Add("kr.update_available_version",
                        base::BindRepeating(&ToolbarView::RefreshKrButton,
                                            kr_weak_.GetWeakPtr()));
    }
    RefreshKrVpnButton();
  }
  kr_button_ = AddChildView(std::make_unique<views::LabelButton>(
      base::BindRepeating(&ToolbarView::ToggleKrControls,
                          kr_weak_.GetWeakPtr(), false),
      u"KR"));`],
 ['  kr_button_->SetEnabledTextColors(SkColorSetRGB(190, 222, 237));\n  kr_button_->SetBackground(\n      views::CreateRoundedRectBackground(SkColorSetRGB(41, 55, 68), 15));',
  '  kr_button_->SetEnabledTextColors(SkColorSetRGB(7, 14, 24));\n  kr_button_->SetBackground(\n      views::CreateRoundedRectBackground(SkColorSetRGB(154, 228, 255), 15));']
])

// 3. Inject Cryo Singularity live canvas, Smart Layout helper, compact header menu & CSS into KR New Tab Page
const krVer=fs.readFileSync(path.join(__dirname,'../VERSION'),'utf8').trim()
edit('chrome/browser/ui/views/toolbar/toolbar_view.cc',[
 ['const std::string cur_ver = fs_kr_version_stub_;',
  'const std::string cur_ver = '+JSON.stringify(krVer)+';']
])
fs.appendFileSync(path.join(root,'chrome/browser/resources/kr/home.js'),'\nwindow.__krSmartLayoutInit=('+fs.readFileSync(path.join(__dirname,'smart_layout.js'),'utf8')+');\n'+fs.readFileSync(path.join(__dirname,'cryo_board.js'),'utf8'))
fs.appendFileSync(path.join(root,'chrome/browser/resources/kr/ui.css'),'\n'+fs.readFileSync(path.join(__dirname,'cryo.css'),'utf8'))
