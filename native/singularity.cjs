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

// ============================================================================
// 1. Global KRbrowser Singularity Design System Palette in ui::AddSysColorMixer
// ============================================================================
edit('ui/color/sys_color_mixer.cc',[
 [`  // If grayscale is specified the design intention is to apply the grayscale
  // overrides over the baseline palette.
  if (key.user_color_source == ColorProviderKey::UserColorSource::kGrayscale) {
    AddGrayscaleSysColorOverrides(mixer, key);
  } else if (key.user_color_source ==
                 ColorProviderKey::UserColorSource::kAccent &&
             key.user_color.has_value()) {
    AddThemedSysColorOverrides(mixer, key);
  }
}`,
  `  // If grayscale is specified the design intention is to apply the grayscale
  // overrides over the baseline palette.
  if (key.user_color_source == ColorProviderKey::UserColorSource::kGrayscale) {
    AddGrayscaleSysColorOverrides(mixer, key);
  } else if (key.user_color_source ==
                 ColorProviderKey::UserColorSource::kAccent &&
             key.user_color.has_value()) {
    AddThemedSysColorOverrides(mixer, key);
  }

  // KRbrowser Singularity Design system tokens (dark default without custom user color)
  if (dark_mode && !key.user_color.has_value()) {
    constexpr SkColor kBg = SkColorSetRGB(7, 11, 18);          // #070B12
    constexpr SkColor kBgInactive = SkColorSetRGB(5, 8, 14);   // #05080E
    constexpr SkColor kBg2 = SkColorSetRGB(13, 21, 32);        // #0D1520
    constexpr SkColor kSurf = SkColorSetRGB(20, 32, 45);       // #14202D
    constexpr SkColor kElev = SkColorSetRGB(26, 42, 59);       // #1A2A3B
    constexpr SkColor kAcc = SkColorSetRGB(168, 223, 245);     // #A8DFF5
    constexpr SkColor kAcc2 = SkColorSetRGB(90, 157, 194);     // #5A9DC2
    constexpr SkColor kTxt = SkColorSetRGB(231, 240, 247);     // #E7F0F7
    constexpr SkColor kTxt2 = SkColorSetRGB(130, 150, 170);    // #8296AA
    constexpr SkColor kLine = SkColorSetARGB(40, 168, 223, 245);
    constexpr SkColor kHover = SkColorSetARGB(28, 168, 223, 245);
    constexpr SkColor kPress = SkColorSetARGB(46, 168, 223, 245);

    mixer[kColorSysPrimary] = {kAcc};
    mixer[kColorSysOnPrimary] = {kBg};
    mixer[kColorSysPrimaryContainer] = {kElev};
    mixer[kColorSysOnPrimaryContainer] = {kTxt};
    mixer[kColorSysSecondary] = {kAcc2};
    mixer[kColorSysOnSecondary] = {kBg};
    mixer[kColorSysSecondaryContainer] = {kSurf};
    mixer[kColorSysOnSecondaryContainer] = {kTxt};

    mixer[kColorSysSurface] = {kBg2};
    mixer[kColorSysSurface1] = {kBg};
    mixer[kColorSysSurface2] = {kBg2};
    mixer[kColorSysSurface3] = {kSurf};
    mixer[kColorSysSurface4] = {kSurf};
    mixer[kColorSysSurface5] = {kElev};
    mixer[kColorSysSurfaceSection] = {kBg};
    mixer[kColorSysSurfaceVariant] = {kSurf};
    mixer[kColorSysSurfaceNumberedForeground] = {kAcc};
    mixer[kColorSysSurfaceContainerLowest] = {kBg};
    mixer[kColorSysSurfaceContainerLow] = {kBg2};
    mixer[kColorSysSurfaceContainer] = {kSurf};
    mixer[kColorSysSurfaceContainerHigh] = {kElev};
    mixer[kColorSysSurfaceContainerHighest] = {SkColorSetRGB(32, 51, 72)};

    mixer[kColorSysBase] = {kBg2};
    mixer[kColorSysBaseContainer] = {kSurf};
    mixer[kColorSysBaseContainerElevated] = {kElev};
    mixer[kColorSysBaseContainerOnSurface] = {kElev};

    mixer[kColorSysHeader] = {kBg};
    mixer[kColorSysHeaderInactive] = {kBgInactive};
    mixer[kColorSysHeaderContainer] = {kSurf};
    mixer[kColorSysHeaderContainerInactive] = {kBg2};
    mixer[kColorSysOnHeaderDivider] = {SK_ColorTRANSPARENT};
    mixer[kColorSysOnHeaderPrimary] = {kTxt};

    mixer[kColorSysOmniboxContainer] = {SkColorSetRGB(16, 26, 39)};
    mixer[kColorSysTonalContainer] = {kSurf};
    mixer[kColorSysOnTonalContainer] = {kTxt};
    mixer[kColorSysBaseTonalContainer] = {kBg2};
    mixer[kColorSysOnBaseTonalContainer] = {kTxt};
    mixer[kColorSysNeutralContainer] = {kSurf};
    mixer[kColorSysTonalOutline] = {kAcc2};
    mixer[kColorSysNeutralOutline] = {kLine};
    mixer[kColorSysOutline] = {kLine};
    mixer[kColorSysDivider] = {kLine};

    mixer[kColorSysOnSurface] = {kTxt};
    mixer[kColorSysOnSurfacePrimary] = {kTxt};
    mixer[kColorSysOnSurfacePrimaryInactive] = {kTxt2};
    mixer[kColorSysOnSurfaceSecondary] = {kTxt2};
    mixer[kColorSysOnSurfaceSubtle] = {kTxt2};
    mixer[kColorSysOnSurfaceVariant] = {kTxt2};

    mixer[kColorSysStateHover] = {kHover};
    mixer[kColorSysStateHoverOnSubtle] = {kHover};
    mixer[kColorSysStateHeaderHover] = {kHover};
    mixer[kColorSysStateFocus] = {kPress};
    mixer[kColorSysStatePressed] = {kPress};
    mixer[kColorSysStateFocusRing] = {kAcc};
  }
}`]
])

// ============================================================================
// 2. Seamless Deep-Space Shell Canvas (#070B12) — eliminate Chrome solid bar!
// ============================================================================
edit('chrome/browser/ui/color/material_tab_strip_color_mixer.cc',[
 [`  if (dark_mode && !key.custom_theme && !key.user_color && !ShouldApplyHighContrastColors(key)) {
    mixer[ui::kColorFrameActive] = {SkColorSetRGB(7, 10, 18)};
    mixer[kColorTabBackgroundActiveFrameActive] = {SkColorSetRGB(22, 36, 56)};
    mixer[kColorDetachedTabBackgroundActiveFrameActive] = {
        kColorTabBackgroundActiveFrameActive};
    mixer[kColorTabBackgroundInactiveFrameActive] = {SkColorSetRGB(10, 15, 25)};
    mixer[kColorTabBackgroundInactiveHoverFrameActive] = {
        SkColorSetRGB(17, 27, 43)};
    mixer[kColorToolbar] = {SkColorSetRGB(12, 18, 30)};
    mixer[kColorLocationBarBackground] = {SkColorSetRGB(7, 12, 22)};
    mixer[kColorLocationBarBackgroundHovered] = {SkColorSetRGB(13, 21, 35)};
  }`,
  `  if (dark_mode && !key.custom_theme && !key.user_color && !ShouldApplyHighContrastColors(key)) {
    // Unified deep-space canvas across Frame, TabStrip, Toolbar & Bookmarks Bar
    constexpr SkColor kVoid = SkColorSetRGB(7, 11, 18);
    mixer[ui::kColorFrameActive] = {kVoid};
    mixer[ui::kColorFrameInactive] = {SkColorSetRGB(5, 8, 14)};
    mixer[kColorToolbar] = {kVoid};
    mixer[kColorBookmarkBarBackground] = {kVoid};
    mixer[kColorToolbarContentAreaSeparator] = {SkColorSetARGB(22, 168, 223, 245)};
    // Floating glass active tab island
    mixer[kColorTabBackgroundActiveFrameActive] = {SkColorSetRGB(22, 36, 52)};
    mixer[kColorDetachedTabBackgroundActiveFrameActive] = {
        kColorTabBackgroundActiveFrameActive};
    // Inactive tabs dissolve cleanly into #070B12
    mixer[kColorTabBackgroundInactiveFrameActive] = {kVoid};
    mixer[kColorTabBackgroundInactiveHoverFrameActive] = {
        SkColorSetRGB(18, 29, 43)};
    // Independent floating glass Omnibox island
    mixer[kColorLocationBarBackground] = {SkColorSetRGB(16, 26, 39)};
    mixer[kColorLocationBarBackgroundHovered] = {SkColorSetRGB(22, 35, 51)};
  }`],
 [`  // TabDivider colors.
  mixer[kColorTabDividerFrameActive] = {ui::kColorSysOnHeaderDivider};
  mixer[kColorTabDividerFrameInactive] = {ui::kColorSysOnHeaderDividerInactive};`,
  `  // TabDivider colors: removed Chrome vertical bars so capsule tabs float freely.
  mixer[kColorTabDividerFrameActive] = {SK_ColorTRANSPARENT};
  mixer[kColorTabDividerFrameInactive] = {SK_ColorTRANSPARENT};`],
 [`  // Tabstrip Control Button colors.
  mixer[kColorNewTabButtonCRForegroundFrameActive] = {
      ui::kColorSysOnSurfaceSubtle};`,
  `  // Tabstrip Control Button colors: floating Singularity glass "+" capsule.
  mixer[kColorNewTabButtonCRForegroundFrameActive] = {
      dark_mode ? SkColorSetRGB(168, 223, 245) : ui::kColorSysOnSurfaceSubtle};`]
])

// ============================================================================
// 3. New Spatial Geometry in layout_constants.cc (breathing room & islands)
// ============================================================================
edit('chrome/browser/ui/layout_constants.cc',[
 [`    case LayoutConstant::kLocationBarHeight:
      return touch_ui ? 36 : 34;`,
  `    case LayoutConstant::kLocationBarHeight:
      return touch_ui ? 38 : 36;`],
 [`    case LayoutConstant::kTabHeight:
      return 34 + GetLayoutConstant(LayoutConstant::kTabstripToolbarOverlap);`,
  `    case LayoutConstant::kTabHeight:
      return 36 + GetLayoutConstant(LayoutConstant::kTabstripToolbarOverlap);`],
 [`    case LayoutConstant::kTabStripPadding:
      return 6;`,
  `    case LayoutConstant::kTabStripPadding:
      return 8;`],
 [`    case LayoutConstant::kTabHorizontalPadding:
      return 8;`,
  `    case LayoutConstant::kTabHorizontalPadding:
      return 10;`],
 [`    case LayoutConstant::kLocationBarMargin:
      return touch_ui ? 12 : 9;`,
  `    case LayoutConstant::kLocationBarMargin:
      return touch_ui ? 18 : 18;`],
 [`    case TOOLBAR_INTERIOR_MARGIN:
      return touch_ui ? gfx::Insets::VH(4, 0) : gfx::Insets::VH(6, 6);`,
  `    case TOOLBAR_INTERIOR_MARGIN:
      return touch_ui ? gfx::Insets::VH(6, 8) : gfx::Insets::VH(8, 14);`]
])

// ============================================================================
// 4. Floating Frosted-Glass Islands Composition in ToolbarView
//    Keep CustomCornersBackground intact for BrowserViewTabbedLayoutImpl CHECK,
//    and paint the floating liquid-glass Left (Nav) & Right (Control) islands
//    directly in ToolbarView::OnPaintBackground over the #070B12 deep-space base.
// ============================================================================
edit('chrome/browser/ui/views/toolbar/toolbar_view.h',[
 ['  void Layout(PassKey) override;',
  '  void Layout(PassKey) override;\n  void OnPaintBackground(gfx::Canvas* canvas) override;']
])

edit('chrome/browser/ui/views/toolbar/toolbar_view.cc',[
 ['#include "chrome/browser/ui/views/toolbar/toolbar_view.h"',
  '#include "chrome/browser/ui/views/toolbar/toolbar_view.h"\n#include "cc/paint/paint_flags.h"\n#include "cc/paint/paint_shader.h"\n#include "ui/gfx/canvas.h"'],
 ['void ToolbarView::Layout(PassKey) {',
  `void ToolbarView::OnPaintBackground(gfx::Canvas* canvas) {
  views::AccessiblePaneView::OnPaintBackground(canvas);
  if (display_mode_ != DisplayMode::kNormal) {
    return;
  }
  const gfx::Rect full = GetLocalBounds();
  // Seamless deep-space canvas (#070B12) matching TabStrip & Bookmarks Bar
  canvas->FillRect(full, SkColorSetRGB(7, 11, 18));
  if (!location_bar_view_ || !location_bar_view_->GetVisible() ||
      location_bar_view_->width() <= 0) {
    return;
  }
  gfx::Rect left_group;
  gfx::Rect right_group;
  const int loc_left = location_bar_view_->x();
  const int loc_right = location_bar_view_->x() + location_bar_view_->width();
  for (const views::View* child : children()) {
    if (!child->GetVisible() || child == location_bar_view_ ||
        child->width() <= 0 || child->height() <= 0) {
      continue;
    }
    if (child->x() + child->width() <= loc_left + 12) {
      left_group.Union(child->bounds());
    } else if (child->x() >= loc_right - 20) {
      right_group.Union(child->bounds());
    }
  }

  auto draw_glass_island = [&](gfx::Rect bounds, int pad_x) {
    if (bounds.IsEmpty()) return;
    bounds.Inset(gfx::Insets::VH(-2, -pad_x));
    bounds.Intersect(full);
    if (bounds.width() < 12 || bounds.height() < 12) return;
    const gfx::RectF rect(bounds);
    const float r = rect.height() * 0.5f;

    // Subtle ambient cosmic halo around floating island
    cc::PaintFlags halo;
    halo.setAntiAlias(true);
    halo.setStyle(cc::PaintFlags::kStroke_Style);
    halo.setStrokeWidth(2.6f);
    halo.setColor(SkColorSetARGB(22, 168, 223, 245));
    canvas->DrawRoundRect(rect, r, halo);

    // Liquid frosted glass body gradient (#14202D -> #0D1520)
    const SkPoint axis[] = {{0.f, rect.y()}, {0.f, rect.bottom()}};
    const SkColor4f bg_stops[] = {
        {0.098f, 0.150f, 0.212f, 0.96f},
        {0.056f, 0.090f, 0.138f, 0.96f}};
    const SkScalar bg_pos[] = {0.f, 1.f};
    cc::PaintFlags fill;
    fill.setAntiAlias(true);
    fill.setShader(cc::PaintShader::MakeLinearGradient(
        axis, bg_stops, bg_pos, 2, SkTileMode::kClamp));
    canvas->DrawRoundRect(rect, r, fill);

    // Soft specular liquid-glass sheen on upper half
    const SkColor4f sheen_stops[] = {
        {0.78f, 0.94f, 1.f, 0.15f},
        {0.66f, 0.87f, 0.96f, 0.02f},
        {0.02f, 0.04f, 0.08f, 0.13f}};
    const SkScalar sheen_pos[] = {0.f, 0.42f, 1.f};
    cc::PaintFlags sheen;
    sheen.setAntiAlias(true);
    sheen.setShader(cc::PaintShader::MakeLinearGradient(
        axis, sheen_stops, sheen_pos, 3, SkTileMode::kClamp));
    canvas->DrawRoundRect(rect, r, sheen);

    // Gradient ice rim (brighter across top edge, soft slate bottom)
    const SkColor4f rim_stops[] = {
        {0.75f, 0.93f, 1.f, 0.40f},
        {0.35f, 0.62f, 0.76f, 0.15f}};
    const SkScalar rim_pos[] = {0.f, 1.f};
    cc::PaintFlags rim;
    rim.setAntiAlias(true);
    rim.setStyle(cc::PaintFlags::kStroke_Style);
    rim.setStrokeWidth(1.1f);
    rim.setShader(cc::PaintShader::MakeLinearGradient(
        axis, rim_stops, rim_pos, 2, SkTileMode::kClamp));
    canvas->DrawRoundRect(rect, r, rim);
  };

  draw_glass_island(left_group, 7);
  draw_glass_island(right_group, 7);
}

void ToolbarView::Layout(PassKey) {`],
 ['  kr_button_->SetEnabledTextColors(SkColorSetRGB(7, 14, 24));\n  kr_button_->SetBackground(\n      views::CreateRoundedRectBackground(SkColorSetRGB(154, 228, 255), 15));',
  '  kr_button_->SetEnabledTextColors(SkColorSetRGB(168, 223, 245));\n  kr_button_->SetBackground(\n      views::CreateRoundedRectBackground(SkColorSetARGB(40, 168, 223, 245), 14));']
])

// ============================================================================
// 5. Custom Floating Glass System Window Controls (—, □, ×) on Windows
// ============================================================================
edit('chrome/browser/ui/views/frame/windows_caption_button.cc',[
 ['#include "chrome/browser/ui/views/frame/windows_caption_button.h"',
  '#include <algorithm>\n#include "chrome/browser/ui/views/frame/windows_caption_button.h"\n#include "cc/paint/paint_flags.h"\n#include "ui/gfx/canvas.h"\n#include "ui/gfx/geometry/insets_f.h"'],
 [`  SkAlpha alpha;
  if (GetState() == STATE_PRESSED) {
    alpha = pressed_alpha;
  } else {
    alpha = gfx::Tween::IntValueBetween(hover_animation().GetCurrentValue(),
                                        SK_AlphaTRANSPARENT, hovered_alpha);
  }
  canvas->FillRect(bounds, SkColorSetA(base_color, alpha));`,
  `  // KRbrowser Singularity Design: floating frosted-glass capsule window controls
  (void)base_color;
  (void)hovered_alpha;
  (void)pressed_alpha;
  gfx::RectF pill(bounds);
  pill.Inset(gfx::InsetsF::VH(5.0f, 4.0f));
  if (pill.width() >= 10.0f && pill.height() >= 10.0f) {
    const float r = std::min(10.0f, pill.height() * 0.5f);
    const double t = GetState() == STATE_PRESSED
                         ? 1.0
                         : hover_animation().GetCurrentValue();
    cc::PaintFlags fill;
    fill.setAntiAlias(true);
    if (button_type_ == VIEW_ID_CLOSE_BUTTON) {
      fill.setColor(gfx::Tween::ColorValueBetween(
          t, SkColorSetARGB(120, 20, 32, 45),
          SkColorSetARGB(215, 212, 66, 84)));
    } else {
      fill.setColor(gfx::Tween::ColorValueBetween(
          t, SkColorSetARGB(120, 20, 32, 45),
          SkColorSetARGB(62, 168, 223, 245)));
    }
    canvas->DrawRoundRect(pill, r, fill);

    cc::PaintFlags rim;
    rim.setAntiAlias(true);
    rim.setStyle(cc::PaintFlags::kStroke_Style);
    rim.setStrokeWidth(1.0f);
    if (button_type_ == VIEW_ID_CLOSE_BUTTON) {
      rim.setColor(gfx::Tween::ColorValueBetween(
          t, SkColorSetARGB(36, 168, 223, 245),
          SkColorSetARGB(165, 255, 160, 172)));
    } else {
      rim.setColor(gfx::Tween::ColorValueBetween(
          t, SkColorSetARGB(36, 168, 223, 245),
          SkColorSetARGB(135, 168, 223, 245)));
    }
    canvas->DrawRoundRect(pill, r, rim);
  }`]
])

// ============================================================================
// 6. Floating Glass Capsule Bookmarks Bar on Deep Space Canvas (#070B12)
// ============================================================================
edit('chrome/browser/ui/views/bookmarks/bookmark_bar_view.cc',[
 ['#include "chrome/browser/ui/views/bookmarks/bookmark_bar_view.h"',
  '#include "chrome/browser/ui/views/bookmarks/bookmark_bar_view.h"\n#include "cc/paint/paint_flags.h"\n#include "cc/paint/paint_shader.h"\n#include "ui/gfx/canvas.h"'],
 [`  // May be null for tests.
  if (browser_view) {
    SetBackground(std::make_unique<ThemedBackground>(browser_view));
  }`,
  `  // May be null for tests.
  if (browser_view) {
    class KrSingularityBookmarkBackground final : public views::Background {
     public:
      void Paint(gfx::Canvas* canvas, views::View* view) const override {
        const gfx::Rect full = view->GetLocalBounds();
        canvas->FillRect(full, SkColorSetRGB(7, 11, 18));
        gfx::Rect strip;
        for (const views::View* child : view->children()) {
          if (child->GetVisible() && child->width() > 0 && child->height() > 0) {
            strip.Union(child->bounds());
          }
        }
        if (strip.IsEmpty()) return;
        strip.Inset(gfx::Insets::VH(-1, -8));
        strip.Intersect(full);
        if (strip.width() < 16 || strip.height() < 14) return;
        const gfx::RectF rect(strip);
        const float r = rect.height() * 0.5f;
        const SkPoint axis[] = {{0.f, rect.y()}, {0.f, rect.bottom()}};
        const SkColor4f stops[] = {{0.075f, 0.118f, 0.172f, 0.92f},
                                   {0.048f, 0.078f, 0.120f, 0.92f}};
        const SkScalar pos[] = {0.f, 1.f};
        cc::PaintFlags fill;
        fill.setAntiAlias(true);
        fill.setShader(cc::PaintShader::MakeLinearGradient(
            axis, stops, pos, 2, SkTileMode::kClamp));
        canvas->DrawRoundRect(rect, r, fill);

        cc::PaintFlags rim;
        rim.setAntiAlias(true);
        rim.setStyle(cc::PaintFlags::kStroke_Style);
        rim.setStrokeWidth(1.0f);
        rim.setColor(SkColorSetARGB(46, 168, 223, 245));
        canvas->DrawRoundRect(rect, r, rim);
      }
    };
    SetBackground(std::make_unique<KrSingularityBookmarkBackground>());
  }`]
])

// ============================================================================
// 7. Unify all Chromium internal WebUI pages via cr_shared_vars.css
// ============================================================================
edit('ui/webui/resources/cr_elements/cr_shared_vars.css',[
 [`    --cr-fallback-color-outline: rgb(142, 145, 143);
    --cr-fallback-color-primary: rgb(168, 199, 250);
    --cr-fallback-color-on-primary: rgb(6, 46, 111);
    --cr-fallback-color-primary-container: rgb(8, 66, 160);
    --cr-fallback-color-on-primary-container: rgb(211, 227, 253);
    --cr-fallback-color-secondary-container: rgb(0, 74, 119);
    --cr-fallback-color-on-secondary-container: rgb(194, 231, 255);
    --cr-fallback-color-neutral-container: rgb(40, 40, 40);
    --cr-fallback-color-neutral-outline: rgb(117, 117, 117);
    --cr-fallback-color-surface: rgb(31, 31, 31);
    --cr-fallback-color-surface1: rgb(39, 40, 42);
    --cr-fallback-color-surface2: rgb(45, 47, 49);
    --cr-fallback-color-surface3: rgb(51, 52, 56);
    --cr-fallback-color-surface4: rgb(52, 54, 58);
    --cr-fallback-color-surface5: rgb(56, 58, 62);
    --cr-fallback-color-on-surface-rgb: 227, 227, 227;
    --cr-fallback-color-surface-variant: rgb(68, 71, 70);
    --cr-fallback-color-on-surface-variant: rgb(196, 199, 197);
    --cr-fallback-color-on-surface-subtle: rgb(199, 199, 199);
    --cr-fallback-color-inverse-primary: rgb(11, 87, 208);
    --cr-fallback-color-inverse-surface: rgb(227, 227, 227);
    --cr-fallback-color-inverse-on-surface: rgb(31, 31, 31);
    --cr-fallback-color-tonal-container: rgb(0, 74, 119);
    --cr-fallback-color-on-tonal-container: rgb(194, 231, 255);
    --cr-fallback-color-tonal-outline: rgb(4, 125, 183);
    --cr-fallback-color-error: rgb(242, 184, 181);
    --cr-fallback-color-divider: rgb(94, 94, 94);
    --cr-fallback-color-state-hover-on-prominent_: rgba(31, 31, 31, .06);
    --cr-fallback-color-state-on-subtle-rgb_: 253, 252, 251;
    --cr-fallback-color-state-hover-on-subtle_: rgba(
        var(--cr-fallback-color-state-on-subtle-rgb_), .10);
    --cr-fallback-color-state-ripple-neutral-on-subtle_: rgba(
        var(--cr-fallback-color-state-on-subtle-rgb_), .16);
    --cr-fallback-color-state-ripple-primary-rgb_: 76, 141, 246;
    --cr-fallback-color-base-container: rgba(40, 40, 40, 1);

    --cr-card-background-color: var(--google-grey-900-white-4-percent);
    --cr-focused-item-color: var(--google-grey-800);
    --cr-form-field-label-color: var(--dark-secondary-color);
    --cr-hairline-rgb: 255, 255, 255;
    --cr-iph-anchor-highlight-color: rgba(var(--google-grey-100-rgb), 0.1);
    --cr-menu-background-color: var(--google-grey-900);
    --cr-menu-background-focus-color: var(--google-grey-700);
    --cr-menu-background-sheen: rgba(255, 255, 255, .06);  /* Only dark mode. */
    --cr-menu-shadow: rgba(0, 0, 0, .3) 0 1px 2px 0,
                      rgba(0, 0, 0, .15) 0 3px 6px 2px;
    --cr-separator-color: rgba(255, 255, 255, .1);
    --cr-title-text-color: var(--cr-primary-text-color);
    --cr-scrollable-border-color: var(--google-grey-700);`,
  `    --cr-fallback-color-outline: rgba(168, 223, 245, 0.22);
    --cr-fallback-color-primary: rgb(168, 223, 245);
    --cr-fallback-color-on-primary: rgb(7, 11, 18);
    --cr-fallback-color-primary-container: rgb(26, 42, 59);
    --cr-fallback-color-on-primary-container: rgb(231, 240, 247);
    --cr-fallback-color-secondary-container: rgb(20, 32, 45);
    --cr-fallback-color-on-secondary-container: rgb(231, 240, 247);
    --cr-fallback-color-neutral-container: rgb(20, 32, 45);
    --cr-fallback-color-neutral-outline: rgba(168, 223, 245, 0.20);
    --cr-fallback-color-surface: rgb(7, 11, 18);
    --cr-fallback-color-surface1: rgb(10, 16, 26);
    --cr-fallback-color-surface2: rgb(13, 21, 32);
    --cr-fallback-color-surface3: rgb(20, 32, 45);
    --cr-fallback-color-surface4: rgb(20, 32, 45);
    --cr-fallback-color-surface5: rgb(26, 42, 59);
    --cr-fallback-color-on-surface-rgb: 231, 240, 247;
    --cr-fallback-color-surface-variant: rgb(20, 32, 45);
    --cr-fallback-color-on-surface-variant: rgb(130, 150, 170);
    --cr-fallback-color-on-surface-subtle: rgb(130, 150, 170);
    --cr-fallback-color-inverse-primary: rgb(90, 157, 194);
    --cr-fallback-color-inverse-surface: rgb(231, 240, 247);
    --cr-fallback-color-inverse-on-surface: rgb(7, 11, 18);
    --cr-fallback-color-tonal-container: rgb(20, 32, 45);
    --cr-fallback-color-on-tonal-container: rgb(231, 240, 247);
    --cr-fallback-color-tonal-outline: rgb(90, 157, 194);
    --cr-fallback-color-error: rgb(242, 184, 181);
    --cr-fallback-color-divider: rgba(168, 223, 245, 0.16);
    --cr-fallback-color-state-hover-on-prominent_: rgba(168, 223, 245, .08);
    --cr-fallback-color-state-on-subtle-rgb_: 168, 223, 245;
    --cr-fallback-color-state-hover-on-subtle_: rgba(
        var(--cr-fallback-color-state-on-subtle-rgb_), .11);
    --cr-fallback-color-state-ripple-neutral-on-subtle_: rgba(
        var(--cr-fallback-color-state-on-subtle-rgb_), .18);
    --cr-fallback-color-state-ripple-primary-rgb_: 168, 223, 245;
    --cr-fallback-color-base-container: rgb(20, 32, 45);

    --google-grey-800-rgb: 20, 32, 45;
    --google-grey-800: rgb(20, 32, 45);
    --google-grey-900-rgb: 7, 11, 18;
    --google-grey-900: rgb(7, 11, 18);
    --google-grey-900-white-4-percent: rgb(20, 32, 45);
    --cr-card-background-color: rgb(20, 32, 45);
    --cr-focused-item-color: rgb(26, 42, 59);
    --cr-form-field-label-color: rgb(130, 150, 170);
    --cr-hairline-rgb: 168, 223, 245;
    --cr-iph-anchor-highlight-color: rgba(168, 223, 245, 0.14);
    --cr-menu-background-color: rgb(13, 21, 32);
    --cr-menu-background-focus-color: rgb(26, 42, 59);
    --cr-menu-background-sheen: rgba(168, 223, 245, 0.05);
    --cr-menu-shadow: rgba(0, 0, 0, .55) 0 8px 28px 0,
                      rgba(168, 223, 245, .08) 0 0 0 1px;
    --cr-separator-color: rgba(168, 223, 245, .13);
    --cr-title-text-color: var(--cr-primary-text-color);
    --cr-scrollable-border-color: rgba(168, 223, 245, .18);`]
])

// ============================================================================
// 8. Inject Singularity Start Page WebGL Engine & CSS
// ============================================================================
fs.appendFileSync(path.join(root,'chrome/browser/resources/kr/home.js'),'\n'+fs.readFileSync(path.join(__dirname,'singularity_bg.js'),'utf8'))
fs.appendFileSync(path.join(root,'chrome/browser/resources/kr/ui.css'),'\n'+fs.readFileSync(path.join(__dirname,'singularity.css'),'utf8'))
