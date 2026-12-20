const fs=require('fs'),path=require('path')
const file=path.join(__dirname,'src/chrome/browser/ui/views/toolbar/toolbar_view.cc')
let source=fs.readFileSync(file,'utf8')
const anchor='  if (active && media && active->GetLastCommittedURL().SchemeIsHTTPOrHTTPS()) {'
if(source.split(anchor).length!==2)throw Error('Review KR control center')
source=source.replace('#include "chrome/browser/ui/tabs/tab_strip_model.h"',`#include "chrome/browser/ui/tabs/tab_strip_model.h"
#include "chrome/browser/ui/tabs/split_tab_metrics.h"
#include "components/split_tabs/split_tab_visual_data.h"
#include "components/tabs/public/tab_interface.h"`)
source=source.replace(anchor,()=>`  auto* strip = browser_->GetTabStripModel();
  if (strip && strip->GetActiveTab()) {
    auto* selected = strip->GetActiveTab();
    const auto split = selected->GetSplit();
    const bool can_start = !split &&
        chrome::SupportsCommand(browser_, IDC_NEW_SPLIT_TAB) &&
        chrome::IsCommandEnabled(browser_, IDC_NEW_SPLIT_TAB);
    enum class Command { kJoin, kSwitch, kSwap, kSeparate, kRow, kStack, kRatio };
    auto row = [&]() {
      auto* line = list->AddChildView(std::make_unique<views::View>());
      auto* layout = line->SetLayoutManager(std::make_unique<views::BoxLayout>(
          views::BoxLayout::Orientation::kHorizontal, gfx::Insets(), 5));
      layout->SetDefaultFlex(1);
      return line;
    };
    auto action = [&](views::View* line, std::u16string name,
                      Command kind, int parameter, tabs::TabInterface* other) {
      auto* button = line->AddChildView(std::make_unique<views::LabelButton>(
          base::BindRepeating(
              [](base::WeakPtr<ToolbarView> owner, tabs::TabHandle original,
                 std::optional<split_tabs::SplitTabId> expected,
                 tabs::TabHandle target, Command command, int value) {
                if (!owner || !owner->kr_widget_) {
                  return;
                }
                auto window = owner->browser_->GetWeakPtr();
                owner->kr_widget_->Close();
                if (!window) {
                  return;
                }
                auto* model = window->GetTabStripModel();
                auto* tab = original.Get();
                if (!model || !tab || model->GetActiveTab() != tab ||
                    tab->GetSplit() != expected) {
                  return;
                }
                if (command == Command::kJoin || command == Command::kSwitch) {
                  auto* candidate = target.Get();
                  if (!candidate || candidate == tab || candidate->IsSplit() ||
                      candidate->GetGroup() != tab->GetGroup() ||
                      candidate->IsPinned() != tab->IsPinned()) {
                    return;
                  }
                  const int index = model->GetIndexOfTab(candidate);
                  if (!model->ContainsIndex(index)) {
                    return;
                  }
                  if (!expected && command == Command::kJoin &&
                      chrome::IsCommandEnabled(window.get(), IDC_NEW_SPLIT_TAB)) {
                    model->AddToNewSplit({index},
                        split_tabs::SplitTabVisualData(
                            split_tabs::SplitTabLayout::kSideBySide),
                        split_tabs::SplitTabCreatedSource::kToolbarButton);
                  } else if (expected && command == Command::kSwitch) {
                    // Keep both original tabs open. kReplace closes one.
                    model->UpdateTabInSplit(original, target,
                                            TabStripModel::SplitUpdateType::kSwap);
                  }
                  return;
                }
                if (!expected || !model->ContainsSplit(*expected)) {
                  return;
                }
                if (command == Command::kSwap) {
                  model->ReverseTabsInSplit(*expected);
                } else if (command == Command::kSeparate) {
                  model->RemoveSplit(*expected);
                } else if (command == Command::kRatio) {
                  model->UpdateSplitRatio(*expected, value / 100.0);
                } else {
                  model->UpdateSplitLayout(*expected,
                      command == Command::kRow ? split_tabs::SplitTabLayout::kSideBySide
                                               : split_tabs::SplitTabLayout::kStacked);
                }
              },
              kr_weak_.GetWeakPtr(), selected->GetHandle(), split,
              other ? other->GetHandle() : selected->GetHandle(), kind, parameter),
          name));
      button->SetHorizontalAlignment(gfx::ALIGN_CENTER);
      button->SetMinSize(gfx::Size(74, 32));
      button->SetEnabledTextColors(SkColorSetRGB(193, 223, 237));
      button->SetBackground(views::CreateRoundedRectBackground(
          SkColorSetRGB(38, 50, 62), 16));
      if (other && other->GetContents()) {
        button->SetTooltipText(other->GetContents()->GetTitle());
      }
    };
    if (split) {
      auto* orientation = row();
      action(orientation, ru ? u"Рядом" : u"Side by side", Command::kRow, 0, nullptr);
      action(orientation, ru ? u"Друг над другом" : u"Stacked", Command::kStack, 0, nullptr);
      auto* ratios = row();
      action(ratios, u"30/70", Command::kRatio, 30, nullptr);
      action(ratios, u"50/50", Command::kRatio, 50, nullptr);
      action(ratios, u"70/30", Command::kRatio, 70, nullptr);
      auto* edit = row();
      action(edit, ru ? u"Поменять местами" : u"Swap sides", Command::kSwap, 0, nullptr);
      action(edit, ru ? u"Разъединить" : u"Separate", Command::kSeparate, 0, nullptr);
    }
    if (split || can_start) {
      for (const int step : {1, -1}) {
        for (int index = strip->active_index() + step;
             strip->ContainsIndex(index); index += step) {
          auto* next = strip->GetTabAtIndex(index);
          if (next->IsSplit() || next->GetGroup() != selected->GetGroup() ||
              next->IsPinned() != selected->IsPinned()) {
            continue;
          }
          if (split) {
            action(row(), step > 0 ? (ru ? u"Заменить на следующую" : u"Swap with next tab")
                                   : (ru ? u"Заменить на предыдущую" : u"Swap with previous tab"),
                   Command::kSwitch, 0, next);
          } else {
            action(row(), step > 0 ? (ru ? u"В паре со следующей" : u"Pair with next tab")
                                   : (ru ? u"В паре с предыдущей" : u"Pair with previous tab"),
                   Command::kJoin, 0, next);
          }
          break;
        }
      }
    }
  }
`+anchor)
fs.writeFileSync(file,source)
