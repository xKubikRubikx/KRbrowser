const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, 'src');
function edit(rel, pairs) {
  const file = path.join(root, rel);
  let s = fs.readFileSync(file, 'utf8');
  for (const [a, b] of pairs) {
    if (s.includes(b)) continue;
    if (s.split(a).length !== 2) throw Error('Review downloads.cjs at ' + rel + ': ' + a);
    s = s.replace(a, () => b);
  }
  fs.writeFileSync(file, s);
}

// 1. Always confirm Windows installer binaries (.exe/.msi/etc.)
edit('chrome/browser/download/download_target_determiner.cc', [
  [
    "  // Don't prompt for file types that are marked for opening automatically.",
    `#if BUILDFLAG(IS_WIN)
  // Preserve policy and explicit Save As. A site-initiated installer must not
  // silently land in the default folder, even when ordinary downloads may.
  if (filename.MatchesFinalExtension(FILE_PATH_LITERAL(".exe")) ||
      filename.MatchesFinalExtension(FILE_PATH_LITERAL(".msi")) ||
      filename.MatchesFinalExtension(FILE_PATH_LITERAL(".msix")) ||
      filename.MatchesFinalExtension(FILE_PATH_LITERAL(".msixbundle")) ||
      filename.MatchesFinalExtension(FILE_PATH_LITERAL(".appx")) ||
      filename.MatchesFinalExtension(FILE_PATH_LITERAL(".appxbundle"))) {
    return DownloadConfirmationReason::SAVE_AS;
  }
#endif

  // Don't prompt for file types that are marked for opening automatically.`
  ]
]);

// 2. Show live download speed (MB/s or KB/s) and percentage (%) in Downloads Bubble
edit('chrome/browser/download/download_ui_model.cc', [
  [
    '#include "base/strings/utf_string_conversions.h"',
    '#include "base/strings/string_number_conversions.h"\n#include "base/strings/utf_string_conversions.h"'
  ],
  [
    `  // Indication of progress. (E.g.:"100/200 MB" or "100MB")
  std::u16string size_ratio = GetProgressSizesString();

  // If the detail message is "Paused" and the size_ratio is "100/120 MB", then`,
    `  // Indication of progress. (E.g.:"100/200 MB (50%)" or "100 MB")
  std::u16string size_ratio = GetProgressSizesString();
  const int kr_percent = model_->PercentComplete();
  if (kr_percent >= 0 && kr_percent <= 100 && model_->GetTotalBytes() > 0) {
    size_ratio += u" (" + base::NumberToString16(kr_percent) + u"%)";
  }
  const auto* kr_item = model_->GetDownloadItem();
  const int64_t kr_speed_bps =
      (kr_item && !model_->IsPaused()) ? kr_item->CurrentSpeed() : 0;
  std::u16string kr_speed_str;
  if (kr_speed_bps > 0) {
    kr_speed_str = ui::FormatSpeed(
        base::ByteSize(static_cast<uint64_t>(kr_speed_bps)));
  }

  // If the detail message is "Paused" and the size_ratio is "100/120 MB", then`
  ],
  [
    `  // In progress download with known time left: "↓ 100/120 MB • 10 seconds left"
  if (time_remaining_known) {
    return get_active_download_size_ratio_string(
        ui::TimeFormat::Simple(ui::TimeFormat::FORMAT_REMAINING,
                               ui::TimeFormat::LENGTH_LONG, time_remaining));
  }`,
    `  // In progress download with live speed + remaining time:
  // "↓ 100/120 MB (83%) • 12.5 MB/s • 2 seconds left"
  if (time_remaining_known) {
    std::u16string remain = ui::TimeFormat::Simple(
        ui::TimeFormat::FORMAT_REMAINING, ui::TimeFormat::LENGTH_SHORT,
        time_remaining);
    std::u16string detail =
        kr_speed_str.empty() ? remain : (kr_speed_str + u" • " + remain);
    return get_active_download_size_ratio_string(detail);
  }
  if (!kr_speed_str.empty() && completed_bytes > 0) {
    return get_active_download_size_ratio_string(kr_speed_str);
  }`
  ]
]);

// 3. Orbital Glass dark cosmic container & rounded frame for Downloads Bubble
edit('chrome/browser/ui/views/download/bubble/download_toolbar_ui_controller.cc', [
  [
    '  bubble_delegate->set_margins(GetPrimaryViewMargin());',
    `  bubble_delegate->SetBackgroundColor(SkColorSetRGB(13, 21, 32));
  bubble_delegate->set_corner_radius(18);
  bubble_delegate->set_margins(GetPrimaryViewMargin());`
  ]
]);

// 4. Wider comfortable panel (412px) + card spacing in row list
edit('chrome/browser/ui/views/download/bubble/download_bubble_primary_view.cc', [
  [
    `  auto row_list_view = std::make_unique<DownloadBubbleRowListView>(
      row_view_browser, bubble_controller, navigation_handler, fixed_width,
      info);`,
    `  auto row_list_view = std::make_unique<DownloadBubbleRowListView>(
      row_view_browser, bubble_controller, navigation_handler,
      std::max(300, fixed_width - 20), info);
  row_list_view->SetInteriorMargin(gfx::Insets::VH(4, 10));
  row_list_view->SetDefault(views::kMarginsKey, gfx::Insets::TLBR(0, 0, 6, 0));`
  ],
  [
    `int DownloadBubblePrimaryView::DefaultPreferredWidth() const {
  return ChromeLayoutProvider::Get()->GetDistanceMetric(
      views::DISTANCE_BUBBLE_PREFERRED_WIDTH);
}`,
    `int DownloadBubblePrimaryView::DefaultPreferredWidth() const {
  return std::max(412, ChromeLayoutProvider::Get()->GetDistanceMetric(
                           views::DISTANCE_BUBBLE_PREFERRED_WIDTH));
}`
  ]
]);

// 5. Orbital Glass cards, clean middle-elided filenames (no ugly ".mp\\n4" wrap),
//    thicker glowing ice progress bar, and crisp speed text contrast
edit('chrome/browser/ui/views/download/bubble/download_bubble_row_view.cc', [
  [
    '#include "ui/views/controls/highlight_path_generator.h"',
    `#include "ui/gfx/geometry/rounded_corners_f.h"
#include "ui/views/background.h"
#include "ui/views/border.h"
#include "ui/views/controls/highlight_path_generator.h"`
  ],
  [
    'constexpr int kProgressBarHeight = 3;',
    'constexpr int kProgressBarHeight = 5;'
  ],
  [
    `  SetBorder(views::CreateEmptyBorder(GetLayoutInsets(DOWNLOAD_ROW)));

  views::InkDrop::Install(this, std::make_unique<views::InkDropHost>(this));
  views::InstallRectHighlightPathGenerator(this);`,
    `  SetBackground(views::CreateRoundedRectBackground(
      SkColorSetARGB(22, 168, 223, 245), 12));
  SetBorder(views::CreatePaddedBorder(
      views::CreateRoundedRectBorder(1, 12, SkColorSetARGB(34, 168, 223, 245)),
      gfx::Insets::VH(10, 12)));

  views::InkDrop::Install(this, std::make_unique<views::InkDropHost>(this));
  views::InstallRoundRectHighlightPathGenerator(this, gfx::Insets(), 12);`
  ],
  [
    `  primary_label_->SetMultiLine(true);
  primary_label_->SetAllowCharacterBreak(true);
  primary_label_->SetTextStyle(views::style::STYLE_BODY_3_MEDIUM);`,
    `  primary_label_->SetMultiLine(false);
  primary_label_->SetElideBehavior(gfx::ELIDE_MIDDLE);
  primary_label_->SetEnabledColor(SkColorSetRGB(238, 246, 253));
  primary_label_->SetTextStyle(views::style::STYLE_BODY_3_MEDIUM);`
  ],
  [
    `  quick_action_holder_->SetBackground(
      views::CreateSolidBackground(ui::kColorDialogBackground));`,
    `  quick_action_holder_->SetBackground(
      views::CreateRoundedRectBackground(SkColorSetRGB(18, 30, 46), 10));`
  ],
  [
    `  progress_bar_->SetPreferredHeight(kProgressBarHeight);`,
    `  progress_bar_->SetPreferredHeight(kProgressBarHeight);
  progress_bar_->SetForegroundColor(SkColorSetRGB(91, 182, 245));
  progress_bar_->SetBackgroundColor(SkColorSetARGB(46, 168, 223, 245));
  progress_bar_->SetPreferredCornerRadii(gfx::RoundedCornersF(3));`
  ],
  [
    '  secondary_label_->SetEnabledColor(info_->secondary_text_color());',
    `  secondary_label_->SetEnabledColor(
      info_->has_progress_bar()
          ? ui::ColorVariant(SkColorSetRGB(142, 212, 250))
          : ui::ColorVariant(info_->secondary_text_color()));`
  ]
]);
