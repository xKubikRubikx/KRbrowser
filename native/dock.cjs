// Copyright 2026 Kubik Rubik.
// KRbrowser 4.3 · KR Dock native integration + Split View Home Tab fix.
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, 'src');

function writeIfChanged(rel, content) {
  const dest = path.join(root, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const buf = Buffer.from(content.replaceAll('\r\n', '\n'), 'utf8');
  if (!fs.existsSync(dest) || !fs.readFileSync(dest).equals(buf)) {
    fs.writeFileSync(dest, buf);
  }
}

function edit(rel, changes) {
  const file = path.join(root, rel);
  let data = fs.readFileSync(file, 'utf8');
  for (const [a, b] of changes) {
    if (data.includes(b)) continue;
    if (data.split(a).length !== 2) {
      throw Error('Review ' + rel + ' anchor: ' + a.slice(0, 80));
    }
    data = data.replace(a, () => b);
  }
  fs.writeFileSync(file, data);
}

// 1. Install native KR Dock header & implementation into views/frame/
writeIfChanged(
  'chrome/browser/ui/views/frame/kr_dock_layout.h',
  fs.readFileSync(path.join(__dirname, 'kr_dock_layout.h'), 'utf8')
);
writeIfChanged(
  'chrome/browser/ui/views/frame/kr_dock.inc',
  fs.readFileSync(path.join(__dirname, 'kr_dock.inc'), 'utf8')
);

// 2. Register KR Dock profile preferences
edit('chrome/browser/net/profile_network_context_service.cc', [
  [
    '  registry->RegisterDoublePref("kr.update_last_check", 0.0);',
    `  registry->RegisterDoublePref("kr.update_last_check", 0.0);
  registry->RegisterBooleanPref("kr.dock.enabled", true);
  registry->RegisterStringPref("kr.dock.side", "left");
  registry->RegisterBooleanPref("kr.dock.overlay", false);
  registry->RegisterListPref("kr.dock.apps");`
  ]
]);

// 3. Mount KrDockView in BrowserView (normal non-OTR windows, z-order above contents & side panel)
edit('chrome/browser/ui/views/frame/browser_view.cc', [
  [
    '#include "chrome/browser/ui/views/frame/multi_contents_view.h"',
    `#include "chrome/browser/ui/views/frame/multi_contents_view.h"
#include "chrome/browser/ui/views/frame/kr_dock.inc"`
  ],
  [
    '  side_panel_ = AddChildView(std::make_unique<SidePanel>(this));',
    `  side_panel_ = AddChildView(std::make_unique<SidePanel>(this));
  if (GetIsNormalType() && !GetProfile()->IsOffTheRecord() &&
      !GetProfile()->IsChild()) {
    AddChildView(kr_dock::CreateDockView(this));
  }`
  ]
]);

// 4. Lay out KR Dock in BrowserViewTabbedLayoutImpl (Push & Overlay modes, compatible with SidePanel & Split View)
edit('chrome/browser/ui/views/frame/layout/browser_view_tabbed_layout_impl.cc', [
  [
    '#include "chrome/browser/ui/views/frame/multi_contents_view.h"',
    `#include "chrome/browser/ui/views/frame/multi_contents_view.h"
#include "chrome/browser/ui/views/frame/kr_dock_layout.h"`
  ],
  [
    '  CHECK(IsParentedToAndVisible(views().multi_contents_view,\n                               views().browser_view));',
    `  if (views::View* kr_dock = kr_dock::FindDockView(views().browser_view)) {
    const auto m = kr_dock::GetDockLayoutMetrics(views().browser_view);
    if (m.fullscreen) {
      layout.AddChild(kr_dock, gfx::Rect(views().browser_view->size()), true);
    } else if (m.visible && m.rail_width > 0) {
      const int avail_w = params.visual_client_area.width();
      const int clamped_total =
          std::min(m.total_width, std::max(m.rail_width, avail_w - 280));
      const int reserve_w =
          m.overlay ? std::min(m.rail_width, avail_w) : clamped_total;
      const int dock_x = m.right_side
                             ? params.visual_client_area.right() - clamped_total
                             : params.visual_client_area.x();
      gfx::Rect dock_bounds(dock_x, params.visual_client_area.y(),
                            clamped_total, params.visual_client_area.height());
      layout.AddChild(kr_dock, dock_bounds, true);
      params.InsetHorizontal(reserve_w, !m.right_side);
    } else {
      layout.AddChild(kr_dock, gfx::Rect(), false);
    }
  }

  CHECK(IsParentedToAndVisible(views().multi_contents_view,
                               views().browser_view));`
  ]
]);

// 5. Fix Split View: open KRbrowser Start Page (Speed Dial) instead of Chromium's split tab-search stub
edit('chrome/browser/ui/browser_commands.cc', [
  [
    `  const GURL new_tab_url =
      !browser->GetProfile()->IsPrimaryOTRProfileWithRegularParent() &&
              tab_strip_model->count() > 1
          ? GURL(chrome::kChromeUISplitViewNewTabPageURL)
          : chrome::ChromeUINewTabURLAsGURL();`,
    `  // KRbrowser: always open our Start Page (Speed Dial) in the new split pane.
  const GURL new_tab_url = chrome::ChromeUINewTabURLAsGURL();`
  ]
]);

// 5b. Fix vertical alignment of favicons inside Dark Liquid Matte capsule tabs
// (center favicon vertically in contents_rect, matching close button, alert icon, and title across all DPIs)
edit('chrome/browser/ui/views/tabs/tab.cc', [
  [
    '  gfx::Rect favicon_bounds(start, contents_rect.y(), 0, 0);',
    '  gfx::Rect favicon_bounds(start,\n                           contents_rect.y() + Center(contents_rect.height(), gfx::kFaviconSize),\n                           0, 0);'
  ]
]);

// 5c. Prevent fatal CHECK(element) crash in AppMenuButton::GetAnchor() when
// SessionCrashedBubble (e.g. after silent update/crash) opens before window is shown
// while Chromium's default app_menu_button_ is hidden in favor of KR button.
edit('chrome/browser/ui/views/frame/app_menu_button.cc', [
  [
    `  auto* const elements = BrowserElementsViews::From(this);
  CHECK(elements);
  auto* const element = elements->GetElement(kFallbackPopupAnchorElementId);
  CHECK(element);
  return views::BubbleAnchor(element);`,
    `  if (auto* const elements = BrowserElementsViews::From(this)) {
    if (auto* const element =
            elements->GetElement(kFallbackPopupAnchorElementId)) {
      return views::BubbleAnchor(element);
    }
  }
  return views::BubbleAnchor(parent() ? parent() : this);`
  ]
]);

// 6. Toolbar: add 1-click KR Dock toggle icon next to Notebook + KR menu toggle + Split View Home button
edit('chrome/browser/ui/views/toolbar/toolbar_view.cc', [
  [
    '#include "chrome/browser/ui/side_panel/side_panel_registry.h"',
    `#include "chrome/browser/ui/side_panel/side_panel_registry.h"
#include "chrome/app/vector_icons/vector_icons.h"
#include "chrome/browser/ui/views/frame/kr_dock_layout.h"`
  ],
  [
    `    kr_notes_button_->SetTooltipText(
        notes_ru ? u"Блокнот · заметки сбоку" : u"Notebook · side notes");
  }`,
    `    kr_notes_button_->SetTooltipText(
        notes_ru ? u"Блокнот · заметки сбоку" : u"Notebook · side notes");

    auto* kr_dock_btn = AddChildView(std::make_unique<views::LabelButton>(
        base::BindRepeating(
            [](base::WeakPtr<ToolbarView> tb) {
              if (tb && tb->browser_) {
                kr_dock::ToggleDockEnabled(tb->browser_->GetProfile());
              }
            },
            kr_weak_.GetWeakPtr()),
        u""));
    kr_dock_btn->SetMinSize(gfx::Size(32, 30));
    kr_dock_btn->SetHorizontalAlignment(gfx::ALIGN_CENTER);
    kr_dock_btn->SetBackground(
        views::CreateRoundedRectBackground(SK_ColorTRANSPARENT, 14));
    auto sync_dock_icon = base::BindRepeating(
        [](base::WeakPtr<ToolbarView> tb, views::LabelButton* btn, bool ru) {
          if (!tb || !tb->browser_ || !btn) return;
          const bool on = kr_dock::IsDockEnabled(tb->browser_->GetProfile());
          btn->SetImageModel(
              views::Button::STATE_NORMAL,
              ui::ImageModel::FromVectorIcon(
                  kDockToLeftIcon,
                  on ? SkColorSetRGB(130, 212, 255)
                     : SkColorSetRGB(154, 174, 194),
                  16));
          btn->SetTooltipText(
              on ? (ru ? u"KR Dock · скрыть боковую панель"
                       : u"KR Dock · hide sidebar")
                 : (ru ? u"KR Dock · показать боковую панель"
                       : u"KR Dock · show sidebar"));
        },
        kr_weak_.GetWeakPtr(), base::Unretained(kr_dock_btn), notes_ru);
    sync_dock_icon.Run();
    if (browser_->GetProfile()->GetPrefs()->FindPreference("kr.dock.enabled")) {
      if (!kr_vpn_prefs_.prefs()) {
        kr_vpn_prefs_.Init(browser_->GetProfile()->GetPrefs());
      }
      kr_vpn_prefs_.Add("kr.dock.enabled", sync_dock_icon);
    }
  }`
  ],
  [
    `      action(edit, ru ? u"Поменять местами" : u"Swap sides", Command::kSwap, 0, nullptr);
      action(edit, ru ? u"Разъединить" : u"Separate", Command::kSeparate, 0, nullptr);`,
    `      action(edit, ru ? u"Поменять местами" : u"Swap sides", Command::kSwap, 0, nullptr);
      action(edit, ru ? u"Разъединить" : u"Separate", Command::kSeparate, 0, nullptr);
      auto* home_split = row()->AddChildView(std::make_unique<views::LabelButton>(
          base::BindRepeating(
              [](base::WeakPtr<ToolbarView> owner) {
                if (!owner || !owner->kr_widget_) return;
                auto window = owner->browser_->GetWeakPtr();
                owner->kr_widget_->Close();
                if (!window) return;
                if (auto* cur = window->GetTabStripModel()->GetActiveWebContents()) {
                  content::NavigationController::LoadURLParams lp{
                      GURL(chrome::kChromeUINewTabPageThirdPartyURL)};
                  lp.transition_type = ui::PAGE_TRANSITION_AUTO_BOOKMARK;
                  cur->GetController().LoadURLWithParams(lp);
                }
              },
              kr_weak_.GetWeakPtr()),
          ru ? u"⌂ Главная в этой половине" : u"⌂ Home in this split pane"));
      home_split->SetHorizontalAlignment(gfx::ALIGN_CENTER);
      home_split->SetMinSize(gfx::Size(250, 32));
      home_split->SetEnabledTextColors(SkColorSetRGB(193, 223, 237));
      home_split->SetBackground(
          views::CreateRoundedRectBackground(SkColorSetRGB(32, 46, 62), 16));`
  ],
  [
    `    studio_btn->SetBackground(
        views::CreateRoundedRectBackground(SkColorSetRGB(24, 38, 54), 16));`,
    `    studio_btn->SetBackground(
        views::CreateRoundedRectBackground(SkColorSetRGB(24, 38, 54), 16));

    const bool dock_on = kr_dock::IsDockEnabled(browser_->GetProfile());
    auto* dock_btn = tools_row->AddChildView(std::make_unique<views::LabelButton>(
        base::BindRepeating(
            [](base::WeakPtr<ToolbarView> owner) {
              if (!owner || !owner->kr_widget_) return;
              auto* prof = owner->browser_->GetProfile();
              owner->kr_widget_->Close();
              kr_dock::ToggleDockEnabled(prof);
            },
            kr_weak_.GetWeakPtr()),
        dock_on ? (ru ? u"◧ KR Dock · вкл" : u"◧ KR Dock · on")
                : (ru ? u"◧ KR Dock · выкл" : u"◧ KR Dock · off")));
    dock_btn->SetMinSize(gfx::Size(120, 34));
    dock_btn->SetHorizontalAlignment(gfx::ALIGN_CENTER);
    dock_btn->SetEnabledTextColors(dock_on ? SkColorSetRGB(130, 212, 255)
                                           : SkColorSetRGB(172, 194, 214));
    dock_btn->SetBackground(
        views::CreateRoundedRectBackground(
            dock_on ? SkColorSetARGB(42, 91, 182, 245)
                    : SkColorSetRGB(24, 38, 54),
            16));`
  ],
  [
    'void ToolbarView::BindKrMedia(content::WebContents* tab) {',
    `namespace kr_dock {
void AttachKrTabHelpers(content::WebContents* wc) {
  if (!wc) return;
  KrTranslate::CreateForWebContents(wc);
  KrMedia::GetOrCreateForWebContents(wc);
  KrDlp::GetOrCreateForWebContents(wc);
}
}  // namespace kr_dock

void ToolbarView::BindKrMedia(content::WebContents* tab) {`
  ]
]);

console.log('KR Dock overlay installed');
