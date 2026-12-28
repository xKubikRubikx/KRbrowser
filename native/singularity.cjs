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

  // Native KR4 accents use light tones for contrast on dark controls.
  const SkColor kr_color = key.user_color.value_or(0xFFA8DFF5);
  const bool kr_palette = kr_color == 0xFFA8DFF5 || kr_color == 0xFFA9B2FF ||
                          kr_color == 0xFFF4B59A || kr_color == 0xFFE6A8BE ||
                          kr_color == 0xFF8BE0D5 || kr_color == 0xFFF5D392;
  if (dark_mode && kr_palette && !key.custom_theme &&
      key.user_color_source != ColorProviderKey::UserColorSource::kGrayscale) {
    constexpr SkColor kBg = SkColorSetRGB(12, 13, 16);
    constexpr SkColor kBgInactive = SkColorSetRGB(10, 11, 13);
    constexpr SkColor kBg2 = SkColorSetRGB(21, 22, 26);
    constexpr SkColor kSurf = SkColorSetRGB(30, 31, 36);
    constexpr SkColor kElev = SkColorSetRGB(39, 40, 46);
    const SkColor kAcc = kr_color;
    constexpr SkColor kAcc2 = SkColorSetRGB(90, 157, 194);     // #5A9DC2
    constexpr SkColor kTxt = SkColorSetRGB(231, 240, 247);     // #E7F0F7
    constexpr SkColor kTxt2 = SkColorSetRGB(130, 150, 170);    // #8296AA
    const SkColor kLine = SkColorSetA(kAcc, 40);
    const SkColor kHover = SkColorSetA(kAcc, 28);
    const SkColor kPress = SkColorSetA(kAcc, 46);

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

    mixer[kColorSysOmniboxContainer] = {SkColorSetRGB(25, 26, 30)};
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
  `  if (dark_mode && !key.custom_theme && !ShouldApplyHighContrastColors(key)) {
    // KRbrowser Orbital Glass Final: seamless deep cosmic graphite across Frame, TabStrip, Toolbar & Bookmarks
    constexpr SkColor kGraphite = SkColorSetRGB(15, 16, 19);
    constexpr SkColor kGraphiteToolbar = SkColorSetRGB(18, 19, 22);
    mixer[ui::kColorFrameActive] = {kGraphite};
    mixer[ui::kColorFrameInactive] = {SkColorSetRGB(7, 11, 17)};
    mixer[kColorToolbar] = {kGraphiteToolbar};
    mixer[kColorBookmarkBarBackground] = {kGraphiteToolbar};
    mixer[kColorToolbarContentAreaSeparator] = {SkColorSetARGB(22, 175, 218, 248)};
    // Calm volumetric frosted active tab
    mixer[kColorTabBackgroundActiveFrameActive] = {SkColorSetRGB(21, 32, 46)};
    mixer[kColorDetachedTabBackgroundActiveFrameActive] = {
        kColorTabBackgroundActiveFrameActive};
    // Calm legible inactive tabs dissolve seamlessly into graphite strip
    mixer[kColorTabBackgroundInactiveFrameActive] = {kGraphite};
    mixer[kColorTabBackgroundInactiveHoverFrameActive] = {
        SkColorSetRGB(17, 26, 38)};
    mixer[kColorTabForegroundActiveFrameActive] = {SkColorSetRGB(238, 246, 252)};
    mixer[kColorTabForegroundInactiveFrameActive] = {SkColorSetRGB(168, 186, 206)};
    mixer[kColorTabForegroundInactiveFrameInactive] = {SkColorSetRGB(130, 148, 168)};
    // Floating frosted glass Omnibox capsule
    mixer[kColorLocationBarBackground] = {SkColorSetRGB(25, 26, 30)};
    mixer[kColorLocationBarBackgroundHovered] = {SkColorSetRGB(33, 34, 40)};
  }`],
 [`  // TabDivider colors.
  mixer[kColorTabDividerFrameActive] = {ui::kColorSysOnHeaderDivider};
  mixer[kColorTabDividerFrameInactive] = {ui::kColorSysOnHeaderDividerInactive};`,
  `  // TabDivider colors: subtle hairline between calm inactive tabs (Orbital Glass).
  mixer[kColorTabDividerFrameActive] = {SkColorSetARGB(18, 210, 232, 248)};
  mixer[kColorTabDividerFrameInactive] = {SkColorSetARGB(14, 210, 232, 248)};`],
 [`  // Tabstrip Control Button colors.
  mixer[kColorNewTabButtonCRForegroundFrameActive] = {
      ui::kColorSysOnSurfaceSubtle};`,
  `  // Tabstrip Control Button colors: floating Singularity glass "+" capsule.
  mixer[kColorNewTabButtonCRForegroundFrameActive] = {
      dark_mode ? ui::kColorSysPrimary : ui::kColorSysOnSurfaceSubtle};`]
])

// ============================================================================
// 3. New Spatial Geometry in layout_constants.cc (breathing room & islands)
// ============================================================================
edit('chrome/browser/ui/layout_constants.cc',[
 [`    case LayoutConstant::kLocationBarHeight:
      return touch_ui ? 36 : 34;`,
  `    case LayoutConstant::kLocationBarHeight:
      return touch_ui ? 44 : 40;`],
 [`    case LayoutConstant::kTabHeight:
      return 34 + GetLayoutConstant(LayoutConstant::kTabstripToolbarOverlap);`,
  `    case LayoutConstant::kTabHeight:
      return 43 + GetLayoutConstant(LayoutConstant::kTabstripToolbarOverlap);`],
 [`    case LayoutConstant::kTabStripPadding:
      return 6;`,
  `    case LayoutConstant::kTabStripPadding:
      return 6;`],
 [`    case LayoutConstant::kTabHorizontalPadding:
      return 8;`,
  `    case LayoutConstant::kTabHorizontalPadding:
      return 10;`],
 [`    case LayoutConstant::kLocationBarMargin:
      return touch_ui ? 12 : 9;`,
  `    case LayoutConstant::kLocationBarMargin:
      return touch_ui ? 16 : 15;`],
 [`    case TOOLBAR_INTERIOR_MARGIN:
      return touch_ui ? gfx::Insets::VH(4, 0) : gfx::Insets::VH(6, 6);`,
  `    case TOOLBAR_INTERIOR_MARGIN:
      return touch_ui ? gfx::Insets::VH(6, 8) : gfx::Insets::VH(7, 12);`]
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
  '#include "chrome/browser/ui/views/toolbar/toolbar_view.h"\n#include "chrome/app/vector_icons/vector_icons.h"\n#include "ui/base/models/image_model.h"\n#include "cc/paint/paint_flags.h"\n#include "cc/paint/paint_shader.h"\n#include "ui/gfx/canvas.h"'],
 ['void ToolbarView::Layout(PassKey) {',
  `void ToolbarView::OnPaintBackground(gfx::Canvas* canvas) {
  views::AccessiblePaneView::OnPaintBackground(canvas);
  if (display_mode_ != DisplayMode::kNormal) {
    return;
  }
  const gfx::Rect full = GetLocalBounds();
  // KRbrowser Orbital Glass Final: seamless frosted dark-glass toolbar with top reflection sheen
  const SkPoint axis[] = {{0.f, 0.f}, {0.f, static_cast<float>(full.height())}};
  const SkColor4f bg_stops[] = {
      {0.092f, 0.094f, 0.106f, 1.f},
      {0.061f, 0.065f, 0.076f, 1.f},
      {0.048f, 0.050f, 0.061f, 1.f}};
  const SkScalar bg_pos[] = {0.f, 0.45f, 1.f};
  cc::PaintFlags fill;
  fill.setShader(cc::PaintShader::MakeLinearGradient(
      axis, bg_stops, bg_pos, 3, SkTileMode::kClamp));
  canvas->DrawRect(full, fill);

  // Soft reflection of the active world along the trailing edge of the toolbar.
  const auto light = GetColorProvider()->GetColor(ui::kColorSysPrimary);
  const SkPoint shine_axis[] = {{0.f, 0.f}, {static_cast<float>(full.width()), 0.f}};
  const SkColor4f shine[] = {SkColor4f::FromColor(SkColorSetA(light, 0)),
                             SkColor4f::FromColor(SkColorSetA(light, 15)),
                             SkColor4f::FromColor(SkColorSetA(light, 0))};
  const SkScalar shine_pos[] = {0.48f, 0.84f, 1.f};
  cc::PaintFlags reflection;
  reflection.setShader(cc::PaintShader::MakeLinearGradient(
      shine_axis, shine, shine_pos, 3, SkTileMode::kClamp));
  canvas->DrawRect(full, reflection);

  cc::PaintFlags top_sheen;
  top_sheen.setColor(SkColorSetA(GetColorProvider()->GetColor(ui::kColorSysPrimary), 38));
  canvas->DrawLine(gfx::PointF(0.f, 0.5f),
                   gfx::PointF(static_cast<float>(full.width()), 0.5f),
                   top_sheen);
  cc::PaintFlags line;
  line.setColor(SkColorSetARGB(22, 175, 218, 248));
  canvas->DrawLine(gfx::PointF(0.f, full.height() - 0.5f),
                   gfx::PointF(static_cast<float>(full.width()), full.height() - 0.5f),
                   line);
}

void ToolbarView::Layout(PassKey) {`],
 ['  kr_button_->SetEnabledTextColors(SkColorSetRGB(7, 14, 24));\n  kr_button_->SetBackground(\n      views::CreateRoundedRectBackground(SkColorSetRGB(154, 228, 255), 15));',
  '  kr_button_->SetEnabledTextColors(SkColorSetRGB(214, 234, 248));\n  kr_button_->SetBackground(\n      views::CreateRoundedRectBackground(SkColorSetARGB(20, 186, 224, 248), 14));']
])

// ============================================================================
// 4b. Brand Isometric KR Cube on left of Horizontal Tab Strip (Orbital Glass)
// ============================================================================
edit('chrome/browser/ui/views/frame/horizontal_tab_strip_region_view.h',[
 ['  void Layout(PassKey) override;\n\n  // views::AccessiblePaneView:\n  void ChildPreferredSizeChanged(views::View* child) override;\n  views::View* GetDefaultFocusableChild() override;',
  '  void Layout(PassKey) override;\n  void OnPaintBackground(gfx::Canvas* canvas) override;\n\n  // views::AccessiblePaneView:\n  void ChildPreferredSizeChanged(views::View* child) override;\n  views::View* GetDefaultFocusableChild() override;'],
 ['  views::View::Views GetChildrenInZOrder() override;\n  void Layout(PassKey) override;\n\n  // views::AccessiblePaneView:\n  void ChildPreferredSizeChanged(views::View* child) override;\n\n  bool HasLeadingButtons() const;',
  '  views::View::Views GetChildrenInZOrder() override;\n  void Layout(PassKey) override;\n  void OnPaintBackground(gfx::Canvas* canvas) override;\n\n  // views::AccessiblePaneView:\n  void ChildPreferredSizeChanged(views::View* child) override;\n\n  bool HasLeadingButtons() const;']
])

edit('chrome/browser/ui/views/frame/horizontal_tab_strip_region_view.cc',[
 ['#include "chrome/browser/ui/views/frame/horizontal_tab_strip_region_view.h"',
  `#include "chrome/browser/ui/views/frame/horizontal_tab_strip_region_view.h"
#include "cc/paint/paint_flags.h"
#include "third_party/skia/include/core/SkPathBuilder.h"
#include "ui/gfx/canvas.h"`],
 ['namespace {\n\nclass FrameGrabHandle',
  `namespace {

void PaintKrBrandCube(gfx::Canvas* canvas, const gfx::Rect& bounds) {
  if (bounds.height() < 18 || bounds.width() < 36) return;
  const float cx = 20.0f;
  const float cy = bounds.height() * 0.5f + 1.0f;
  const float r = 9.5f;
  const float dx = r * 0.866f;
  const float dy = r * 0.5f;

  // Top facet (luminous frosted silver-ice)
  SkPath top = SkPathBuilder()
                   .moveTo(cx, cy - r)
                   .lineTo(cx + dx, cy - dy)
                   .lineTo(cx, cy)
                   .lineTo(cx - dx, cy - dy)
                   .close()
                   .detach();
  cc::PaintFlags f_top;
  f_top.setAntiAlias(true);
  f_top.setColor(SkColorSetRGB(218, 232, 245));
  canvas->DrawPath(top, f_top);

  // Left facet (cool slate graphite)
  SkPath left = SkPathBuilder()
                    .moveTo(cx - dx, cy - dy)
                    .lineTo(cx, cy)
                    .lineTo(cx, cy + r)
                    .lineTo(cx - dx, cy + dy)
                    .close()
                    .detach();
  cc::PaintFlags f_left;
  f_left.setAntiAlias(true);
  f_left.setColor(SkColorSetRGB(130, 148, 168));
  canvas->DrawPath(left, f_left);

  // Right facet (deep orbital obsidian with subtle highlight edge)
  SkPath right = SkPathBuilder()
                     .moveTo(cx + dx, cy - dy)
                     .lineTo(cx + dx, cy + dy)
                     .lineTo(cx, cy + r)
                     .lineTo(cx, cy)
                     .close()
                     .detach();
  cc::PaintFlags f_right;
  f_right.setAntiAlias(true);
  f_right.setColor(SkColorSetRGB(42, 56, 74));
  canvas->DrawPath(right, f_right);

  // Crisp subtle edge highlights
  cc::PaintFlags edge;
  edge.setAntiAlias(true);
  edge.setStyle(cc::PaintFlags::kStroke_Style);
  edge.setStrokeWidth(0.9f);
  edge.setColor(SkColorSetARGB(155, 220, 242, 255));
  canvas->DrawLine(gfx::PointF(cx, cy - r), gfx::PointF(cx, cy), edge);
  canvas->DrawLine(gfx::PointF(cx - dx, cy - dy), gfx::PointF(cx, cy), edge);
  canvas->DrawLine(gfx::PointF(cx + dx, cy - dy), gfx::PointF(cx, cy), edge);
  canvas->DrawLine(gfx::PointF(cx, cy), gfx::PointF(cx, cy + r), edge);

  // Outer perimeter hairline
  SkPath outline = SkPathBuilder()
                       .moveTo(cx, cy - r)
                       .lineTo(cx + dx, cy - dy)
                       .lineTo(cx + dx, cy + dy)
                       .lineTo(cx, cy + r)
                       .lineTo(cx - dx, cy + dy)
                       .lineTo(cx - dx, cy - dy)
                       .close()
                       .detach();
  cc::PaintFlags rim;
  rim.setAntiAlias(true);
  rim.setStyle(cc::PaintFlags::kStroke_Style);
  rim.setStrokeWidth(0.95f);
  rim.setColor(SkColorSetARGB(120, 186, 224, 248));
  canvas->DrawPath(outline, rim);
}

class FrameGrabHandle`],
 ['  if (combo_button_) {\n    AdjustViewBoundsRect(combo_button_, 0);\n  }\n\n  views::View* button_to_paint_to_layer = new_tab_button_;',
  '  if (combo_button_) {\n    combo_button_->SetVisible(false);\n  }\n\n  views::View* button_to_paint_to_layer = new_tab_button_;'],
 ['void HorizontalTabStripRegionViewOld::Layout(PassKey) {',
  `void HorizontalTabStripRegionViewOld::OnPaintBackground(gfx::Canvas* canvas) {
  TabStripRegionView::OnPaintBackground(canvas);
  PaintKrBrandCube(canvas, GetLocalBounds());
}

void HorizontalTabStripRegionViewOld::Layout(PassKey) {`],
 ['  // If the tab search button is before the tab strip, it also overlaps the\n  // tabstrip, so give it the same treatment.\n  std::optional<int> tab_strip_left_margin;\n  int current_leading_width = 0;',
  '  // If the tab search button is before the tab strip, it also overlaps the\n  // tabstrip, so give it the same treatment.\n  std::optional<int> tab_strip_left_margin;\n  int current_leading_width = 44;'],
 ['void HorizontalTabStripRegionViewNew::Layout(PassKey) {\n  UpdateTabStripMargin();\n  LayoutSuperclass<BaseTabStripRegionView>(this);\n\n  if (combo_button_) {\n    AdjustViewBoundsRect(combo_button_, 0);\n  }',
  `void HorizontalTabStripRegionViewNew::OnPaintBackground(gfx::Canvas* canvas) {
  BaseTabStripRegionView::OnPaintBackground(canvas);
  PaintKrBrandCube(canvas, GetLocalBounds());
}

void HorizontalTabStripRegionViewNew::Layout(PassKey) {
  UpdateTabStripMargin();
  LayoutSuperclass<BaseTabStripRegionView>(this);

  if (combo_button_) {
    combo_button_->SetVisible(false);
  }`],
 ['    tab_strip_right_margin = GetNewTabButtonReservedWidth(new_tab_button_);\n  }\n\n  std::optional<int> tab_strip_left_margin;\n  int current_leading_width = 0;',
  '    tab_strip_right_margin = GetNewTabButtonReservedWidth(new_tab_button_);\n  }\n\n  std::optional<int> tab_strip_left_margin;\n  int current_leading_width = 44;']
])

// ============================================================================
// 5. Calm Borderless Window Controls (—, □, ×) with subtle hover glass pill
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
  `  // KRbrowser Orbital Glass: calm borderless window controls, frosted pill only on hover/press
  (void)base_color;
  (void)hovered_alpha;
  (void)pressed_alpha;
  const double t = GetState() == STATE_PRESSED
                       ? 1.0
                       : hover_animation().GetCurrentValue();
  if (t > 0.01) {
    gfx::RectF pill(bounds);
    pill.Inset(gfx::InsetsF::VH(5.0f, 4.0f));
    if (pill.width() >= 10.0f && pill.height() >= 10.0f) {
      const float r = std::min(8.0f, pill.height() * 0.45f);
      cc::PaintFlags fill;
      fill.setAntiAlias(true);
      if (button_type_ == VIEW_ID_CLOSE_BUTTON) {
        fill.setColor(gfx::Tween::ColorValueBetween(
            t, SkColorSetARGB(0, 212, 66, 84),
            SkColorSetARGB(205, 212, 66, 84)));
      } else {
        fill.setColor(gfx::Tween::ColorValueBetween(
            t, SkColorSetARGB(0, 168, 223, 245),
            SkColorSetARGB(34, 168, 223, 245)));
      }
      canvas->DrawRoundRect(pill, r, fill);
    }
  }`]
])

// ============================================================================
// 6. Calm Unified Graphite Bookmarks Bar (Orbital Glass)
// ============================================================================
edit('chrome/browser/ui/views/bookmarks/bookmark_bar_view.cc',[
 ['#include "chrome/browser/ui/views/bookmarks/bookmark_bar_view.h"',
  '#include "chrome/browser/ui/views/bookmarks/bookmark_bar_view.h"\n#include "cc/paint/paint_flags.h"\n#include "ui/gfx/canvas.h"'],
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
        canvas->FillRect(full, SkColorSetRGB(15, 16, 19));
        cc::PaintFlags line;
        line.setColor(SkColorSetARGB(19, 240, 240, 245));
        canvas->DrawLine(gfx::PointF(0.f, full.height() - 0.5f),
                         gfx::PointF(static_cast<float>(full.width()), full.height() - 0.5f),
                         line);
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

// KR4 native popovers. Leave warning, destructive and connection states intact.
{
 const file=path.join(root,'chrome/browser/ui/views/toolbar/toolbar_view.cc')
 const text=fs.readFileSync(file,'utf8')
 const begin=text.indexOf('void ToolbarView::PopulateKrMedia(')
 const end=text.indexOf('void ToolbarView::ShowKrPanel()',begin)
 if(begin<0||end<0)throw Error('Toolbar popover boundaries changed')
 const section=text.slice(begin,end)
   .replaceAll('SkColorSetRGB(168, 207, 224)','GetColorProvider()->GetColor(ui::kColorSysPrimary)')
   .replaceAll('SkColorSetRGB(16, 18, 22)','GetColorProvider()->GetColor(ui::kColorSysOnPrimary)')
   .replaceAll(/SkColorSetRGB\((43, 58, 71|43, 54, 65|45,53,65|40, 53, 66|38, 46, 57)\)/g,'SkColorSetRGB(42, 43, 49)')
   .replaceAll('SkColorSetRGB(199, 228, 242)','SkColorSetRGB(234, 235, 240)')
 fs.writeFileSync(file,text.slice(0,begin)+section+text.slice(end))
}
