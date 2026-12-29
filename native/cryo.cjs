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
  `  raw_ptr<views::LabelButton> kr_notes_button_ = nullptr;
  raw_ptr<views::LabelButton> kr_ext_button_ = nullptr;
  raw_ptr<views::LabelButton> kr_vpn_button_ = nullptr;
  PrefChangeRegistrar kr_vpn_prefs_;
  void RefreshKrVpnButton();
  void RefreshKrButton();
  void ToggleKrNotesSidePanel();
  void ToggleKrExtensionsPopup();
  void ToggleKrVpnPopup();
  void CloseKrPanel();
  raw_ptr<views::LabelButton> kr_button_ = nullptr;`]
])

edit('chrome/browser/ui/views/toolbar/toolbar_view.cc',[
 ['#include "ui/views/controls/scroll_view.h"',
  `#include <algorithm>
#include "chrome/browser/ui/side_panel/side_panel_entry.h"
#include "chrome/browser/ui/side_panel/side_panel_registry.h"
#include "components/vector_icons/vector_icons.h"
#include "extensions/browser/disable_reason.h"
#include "extensions/browser/extension_registrar.h"
#include "extensions/browser/extension_registry.h"
#include "extensions/browser/extension_system.h"
#include "extensions/browser/management_policy.h"
#include "extensions/common/extension.h"
#include "extensions/common/manifest.h"
#include "ui/views/border.h"
#include "ui/views/controls/button/toggle_button.h"
#include "ui/views/controls/label.h"
#include "ui/views/controls/scroll_view.h"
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

void ToolbarView::ToggleKrNotesSidePanel() {
  auto* profile = browser_->GetProfile();
  if (!profile || profile->IsOffTheRecord() || profile->IsChild()) {
    return;
  }
  auto* ui = SidePanelUI::From(browser_);
  auto* registry = SidePanelRegistry::From(browser_);
  if (!ui || !registry) {
    return;
  }
  const SidePanelEntry::Key key(SidePanelEntryId::kFeed);
  if (ui->GetCurrentEntryId() == SidePanelEntryId::kFeed) {
    ui->Close();
    return;
  }
  // Default notebook alignment: left side (directly under the toolbar icon).
  if (auto* prefs = profile->GetPrefs()) {
    const auto& cur = prefs->GetDict(prefs::kSidePanelAlignmentOverrides);
    if (!cur.FindBool("kFeed").has_value()) {
      base::DictValue next = cur.Clone();
      next.Set("kFeed", false);
      prefs->SetDict(prefs::kSidePanelAlignmentOverrides, std::move(next));
    }
  }
  if (!registry->GetEntryForKey(key)) {
    auto entry = std::make_unique<SidePanelEntry>(
        key,
        base::BindRepeating(
            [](base::WeakPtr<ToolbarView> tb, SidePanelEntryScope&)
                -> std::unique_ptr<views::View> {
              if (!tb || !tb->browser_) {
                return std::make_unique<views::View>();
              }
              auto web_view = std::make_unique<KrVpnWebView>(
                  tb->browser_->GetProfile(),
                  base::BindRepeating(
                      [](base::WeakPtr<ToolbarView> t) {
                        if (t && t->browser_) {
                          if (auto* sp = SidePanelUI::From(t->browser_)) {
                            sp->Close();
                          }
                        }
                      },
                      tb));
              web_view->LoadInitialURL(
                  GURL("chrome://new-tab-page-third-party/#kr-notes"));
              return web_view;
            },
            kr_weak_.GetWeakPtr()),
        base::BindRepeating([]() { return 360; }));
    entry->set_should_show_header(false);
    entry->set_should_show_ephemerally_in_toolbar(false);
    registry->Register(std::move(entry));
  }
  ui->Show(SidePanelEntryId::kFeed);
}

void ToolbarView::ToggleKrExtensionsPopup() {
  if (kr_widget_) {
    kr_widget_->Close();
    return;
  }
  auto* profile = browser_->GetProfile();
  if (!kr_ext_button_ || !profile || profile->IsOffTheRecord() ||
      profile->IsChild()) {
    return;
  }
  const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
  kr_delegate_ = std::make_unique<views::BubbleDialogDelegate>(
      kr_ext_button_.get(), views::BubbleBorder::TOP_RIGHT);
  kr_delegate_->SetButtons(0);
  kr_delegate_->SetTitle(ru ? u"Расширения" : u"Extensions");
  kr_delegate_->set_corner_radius(18);
  kr_delegate_->SetBackgroundColor(SkColorSetRGB(16, 17, 21));

  auto* scroll =
      kr_delegate_->SetContentsView(std::make_unique<views::ScrollView>());
  scroll->ClipHeightTo(0, 420);
  auto* list = scroll->SetContents(std::make_unique<views::View>());
  list->SetLayoutManager(std::make_unique<views::BoxLayout>(
      views::BoxLayout::Orientation::kVertical, gfx::Insets::VH(4, 2), 6));

  struct ExtRow {
    std::string id;
    std::u16string name;
    std::u16string version;
    bool enabled;
    bool can_modify;
  };
  std::vector<ExtRow> rows;
  auto* registry = extensions::ExtensionRegistry::Get(profile);
  auto* policy = extensions::ExtensionSystem::Get(profile)->management_policy();
  auto collect = [&](const extensions::ExtensionSet& set, bool is_enabled) {
    for (const auto& ext : set) {
      if (!ext || extensions::Manifest::IsComponentLocation(ext->location()) ||
          ext->is_theme() || !ext->is_extension()) {
        continue;
      }
      const bool modifiable =
          !policy || policy->UserMayModifySettings(ext.get(), nullptr);
      rows.push_back({ext->id(), base::UTF8ToUTF16(ext->name()),
                      base::UTF8ToUTF16(ext->version().GetString()),
                      is_enabled, modifiable});
    }
  };
  if (registry) {
    collect(registry->enabled_extensions(), true);
    collect(registry->disabled_extensions(), false);
  }
  std::sort(rows.begin(), rows.end(), [](const ExtRow& a, const ExtRow& b) {
    if (a.enabled != b.enabled) return a.enabled > b.enabled;
    return base::ToLowerASCII(a.name) < base::ToLowerASCII(b.name);
  });

  if (rows.empty()) {
    auto* empty_lbl = list->AddChildView(std::make_unique<views::Label>(
        ru ? u"Нет установленных расширений" : u"No installed extensions"));
    empty_lbl->SetEnabledColor(SkColorSetRGB(154, 160, 172));
    empty_lbl->SetBorder(views::CreateEmptyBorder(gfx::Insets::VH(16, 12)));
    empty_lbl->SetHorizontalAlignment(gfx::ALIGN_CENTER);
  } else {
    for (const auto& r : rows) {
      auto* card = list->AddChildView(std::make_unique<views::View>());
      card->SetBackground(
          views::CreateRoundedRectBackground(SkColorSetRGB(29, 31, 37), 12));
      auto* row_layout =
          card->SetLayoutManager(std::make_unique<views::BoxLayout>(
              views::BoxLayout::Orientation::kHorizontal,
              gfx::Insets::VH(8, 12), 10));
      row_layout->set_cross_axis_alignment(
          views::BoxLayout::CrossAxisAlignment::kCenter);

      auto* name_lbl =
          card->AddChildView(std::make_unique<views::Label>(r.name));
      name_lbl->SetHorizontalAlignment(gfx::ALIGN_LEFT);
      name_lbl->SetElideBehavior(gfx::ELIDE_TAIL);
      name_lbl->SetMaximumWidthSingleLine(216);
      name_lbl->SetTooltipText(r.name + u" v" + r.version);
      name_lbl->SetEnabledColor(r.enabled ? SkColorSetRGB(238, 241, 246)
                                          : SkColorSetRGB(138, 144, 156));
      row_layout->SetFlexForView(name_lbl, 1);

      auto toggle_ptr = std::make_unique<views::ToggleButton>();
      auto* toggle = card->AddChildView(std::move(toggle_ptr));
      toggle->SetIsOn(r.enabled);
      toggle->SetEnabled(r.can_modify);
      toggle->GetViewAccessibility().SetName(r.name);
      toggle->SetTooltipText(
          r.can_modify
              ? (ru ? u"Включить / выключить расширение"
                    : u"Enable / disable extension")
              : (ru ? u"Управляется политикой" : u"Managed by policy"));
      toggle->SetCallback(base::BindRepeating(
          [](base::WeakPtr<ToolbarView> toolbar, std::string ext_id,
             views::ToggleButton* btn, views::Label* lbl) {
            if (!toolbar || !toolbar->browser_) return;
            auto* prof = toolbar->browser_->GetProfile();
            auto* reg = extensions::ExtensionRegistrar::Get(prof);
            auto* rgy = extensions::ExtensionRegistry::Get(prof);
            if (!reg || !rgy) return;
            const bool want_on = btn->GetIsOn();
            if (want_on) {
              reg->EnableExtension(ext_id);
            } else {
              reg->DisableExtension(
                  ext_id, {extensions::disable_reason::DISABLE_USER_ACTION});
            }
            const bool actual_on = rgy->enabled_extensions().Contains(ext_id);
            if (btn->GetIsOn() != actual_on) {
              btn->SetIsOn(actual_on);
            }
            lbl->SetEnabledColor(actual_on ? SkColorSetRGB(238, 241, 246)
                                           : SkColorSetRGB(138, 144, 156));
          },
          kr_weak_.GetWeakPtr(), r.id, base::Unretained(toggle),
          base::Unretained(name_lbl)));
    }
  }

  auto* manage = list->AddChildView(std::make_unique<views::LabelButton>(
      base::BindRepeating(
          [](base::WeakPtr<ToolbarView> toolbar) {
            if (!toolbar || !toolbar->browser_) return;
            auto window = toolbar->browser_->GetWeakPtr();
            if (toolbar->kr_widget_) toolbar->kr_widget_->Close();
            if (window && chrome::IsCommandEnabled(window.get(),
                                                   IDC_MANAGE_EXTENSIONS)) {
              chrome::ExecuteCommand(window.get(), IDC_MANAGE_EXTENSIONS);
            }
          },
          kr_weak_.GetWeakPtr()),
      ru ? u"Все расширения…" : u"Manage extensions…"));
  manage->SetMinSize(gfx::Size(296, 34));
  manage->SetHorizontalAlignment(gfx::ALIGN_CENTER);
  manage->SetEnabledTextColors(SkColorSetRGB(224, 232, 242));
  manage->SetTextColor(views::Button::STATE_HOVERED,
                       SkColorSetRGB(168, 223, 245));
  manage->SetBackground(
      views::CreateRoundedRectBackground(SkColorSetRGB(36, 38, 45), 12));

  ShowKrPanel();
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
 [`  if (!features::IsWebUIHomeButtonEnabled()) {
    home_ = AddChildView(std::make_unique<HomeButton>(
        browser_, base::BindRepeating(callback, browser_, IDC_HOME)));
  }`,
  `  if (!features::IsWebUIHomeButtonEnabled()) {
    home_ = AddChildView(std::make_unique<HomeButton>(
        browser_, base::BindRepeating(callback, browser_, IDC_HOME)));
  }
  if (!browser_->GetProfile()->IsOffTheRecord() && !browser_->GetProfile()->IsChild()) {
    const bool notes_ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    kr_notes_button_ = AddChildView(std::make_unique<views::LabelButton>(
        base::BindRepeating(&ToolbarView::ToggleKrNotesSidePanel,
                            kr_weak_.GetWeakPtr()), u""));
    kr_notes_button_->SetMinSize(gfx::Size(32, 30));
    kr_notes_button_->SetHorizontalAlignment(gfx::ALIGN_CENTER);
    kr_notes_button_->SetImageModel(
        views::Button::STATE_NORMAL,
        ui::ImageModel::FromVectorIcon(vector_icons::kEditSquareIcon,
                                       SkColorSetRGB(172, 194, 214), 16));
    kr_notes_button_->SetBackground(
        views::CreateRoundedRectBackground(SK_ColorTRANSPARENT, 14));
    kr_notes_button_->SetTooltipText(
        notes_ru ? u"Блокнот · заметки сбоку" : u"Notebook · side notes");
  }`],
 ['  kr_button_ = AddChildView(std::make_unique<views::LabelButton>(\n      base::BindRepeating(&ToolbarView::ToggleKrControls,\n                          kr_weak_.GetWeakPtr(), false),\n      u"KR"));',
  `  if (!browser_->GetProfile()->IsOffTheRecord() && !browser_->GetProfile()->IsChild()) {
    const bool ext_ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    kr_ext_button_ = AddChildView(std::make_unique<views::LabelButton>(
        base::BindRepeating(&ToolbarView::ToggleKrExtensionsPopup,
                            kr_weak_.GetWeakPtr()), u""));
    kr_ext_button_->SetMinSize(gfx::Size(32, 30));
    kr_ext_button_->SetHorizontalAlignment(gfx::ALIGN_CENTER);
    kr_ext_button_->SetImageModel(
        views::Button::STATE_NORMAL,
        ui::ImageModel::FromVectorIcon(vector_icons::kExtensionFilledIcon,
                                       SkColorSetRGB(172, 194, 214), 16));
    kr_ext_button_->SetBackground(
        views::CreateRoundedRectBackground(SK_ColorTRANSPARENT, 14));
    kr_ext_button_->SetTooltipText(
        ext_ru ? u"Расширения (быстро вкл/выкл)"
               : u"Extensions (quick toggle)");

    kr_vpn_button_ = AddChildView(std::make_unique<views::LabelButton>(
        base::BindRepeating(&ToolbarView::ToggleKrVpnPopup,
                            kr_weak_.GetWeakPtr()), u"○ VPN"));
    kr_vpn_button_->SetMinSize(gfx::Size(58, 30));
    kr_vpn_button_->SetHorizontalAlignment(gfx::ALIGN_CENTER);
    if (!kr_vpn_prefs_.prefs()) {
      kr_vpn_prefs_.Init(browser_->GetProfile()->GetPrefs());
    }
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
fs.appendFileSync(path.join(root,'chrome/browser/resources/kr/home.js'),'\nwindow.__krSmartLayoutInit=('+fs.readFileSync(path.join(__dirname,'smart_layout.js'),'utf8')+');\n'+fs.readFileSync(path.join(__dirname,'cryo_board.js'),'utf8')+'\n'+fs.readFileSync(path.join(__dirname,'kr_notes.js'),'utf8')+'\n'+fs.readFileSync(path.join(__dirname,'kr_studio.js'),'utf8'))
fs.appendFileSync(path.join(root,'chrome/browser/resources/kr/ui.css'),'\n'+fs.readFileSync(path.join(__dirname,'cryo.css'),'utf8')+'\n'+fs.readFileSync(path.join(__dirname,'kr_notes.css'),'utf8')+'\n'+fs.readFileSync(path.join(__dirname,'kr_studio.css'),'utf8'))
