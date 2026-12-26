const fs=require('fs')
process.chdir(__dirname+'/src/chrome/browser/ui/views/toolbar')
function insert(file,anchor,lines){
 const s=fs.readFileSync(file,'utf8')
 if(s.includes(lines)|| (lines.startsWith('void ToolbarView::ToggleKrControls') && s.includes('void ToolbarView::ToggleKrControls(bool media_only) {')))return
 if(!s.includes(anchor))throw Error('Chromium toolbar changed: '+anchor)
 fs.writeFileSync(file,s.replace(anchor,lines+'\n'+anchor))
}
const h='toolbar_view.h',c='toolbar_view.cc'
insert(h,'class FlexLayout;',`class BubbleDialogDelegate;
class Widget;`)
insert(h,'  raw_ptr<BrowserAppMenuButton> app_menu_button_',`  void ToggleKrControls(bool media_only);
  void ShowKrPanel();
  raw_ptr<views::LabelButton> kr_button_ = nullptr;
  std::unique_ptr<views::BubbleDialogDelegate> kr_delegate_;
  std::unique_ptr<views::Widget> kr_widget_;`)
insert(h,'};\n\nextern const ui::ClassProperty<bool>',`  base::WeakPtrFactory<ToolbarView> kr_weak_{this};`)
insert(c,'#include "ui/views/background.h"',`#include "base/task/single_thread_task_runner.h"
#include "ui/views/bubble/bubble_dialog_delegate_view.h"
#include "ui/views/layout/box_layout.h"`)
insert(c,'  // WebUI app menu button handles these internally',`  kr_button_ = AddChildView(std::make_unique<views::LabelButton>(
      base::BindRepeating(&ToolbarView::ToggleKrControls,
                          kr_weak_.GetWeakPtr(), false),
      u"KR"));
  kr_button_->SetTooltipText(base::i18n::GetConfiguredLocale().starts_with("ru")
                                 ? u"Центр управления"
                                 : u"Control center");
  kr_button_->SetMinSize(gfx::Size(42, 30));
  kr_button_->SetHorizontalAlignment(gfx::ALIGN_CENTER);
  kr_button_->SetEnabledTextColors(SkColorSetRGB(190, 222, 237));
  kr_button_->SetBackground(
      views::CreateRoundedRectBackground(SkColorSetRGB(41, 55, 68), 15));
`)
insert(c,'void ToolbarView::Init() {',`void ToolbarView::ToggleKrControls(bool media_only) {
  if (kr_widget_) {
    kr_widget_->Close();
    return;
  }
  const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
  kr_delegate_ = std::make_unique<views::BubbleDialogDelegate>(
      media_only ? kr_media_.get() : kr_button_.get(), views::BubbleBorder::TOP_RIGHT);
  kr_delegate_->SetButtons(0);
  if (media_only) {
    // Keep the progress and cancel action reachable during network work.
    kr_delegate_->SetShowCloseButton(true);
    kr_delegate_->set_close_on_deactivate(false);
  }
  kr_delegate_->SetTitle(media_only ? u"Media Hunter" :
                         (ru ? u"Центр управления" : u"Control center"));
  kr_delegate_->set_corner_radius(22);
  kr_delegate_->SetBackgroundColor(SkColorSetRGB(27, 32, 40));
  auto* body = kr_delegate_->SetContentsView(std::make_unique<views::ScrollView>());
  body->ClipHeightTo(0, media_only ? 300 : 480);
  auto* list = body->SetContents(std::make_unique<views::View>());
  list->SetLayoutManager(std::make_unique<views::BoxLayout>(
      views::BoxLayout::Orientation::kVertical, gfx::Insets(), 6));
  struct Action {
    int id;
    const char16_t* title_ru;
    const char16_t* title_en;
  };
  constexpr Action actions[] = {
      {IDC_SHOW_DOWNLOADS, u"Загрузки", u"Downloads"},
      {IDC_SHOW_HISTORY, u"История", u"History"},
      {IDC_SHOW_BOOKMARK_MANAGER, u"Закладки", u"Bookmarks"},
      {IDC_NEW_SPLIT_TAB, u"Разделить экран", u"Split view"},
      {IDC_TOGGLE_VERTICAL_TABS, u"Сменить положение вкладок", u"Switch tab layout"},
      {IDC_SHOW_PASSWORD_MANAGER, u"Менеджер паролей", u"Passwords"},
      {IDC_OPEN_SAFETY_HUB, u"Проверка безопасности", u"Safety check"},
      {IDC_TASK_MANAGER, u"Диспетчер задач", u"Task manager"},
      {IDC_OPTIONS, u"Настройки", u"Settings"},
  };
  for (const auto& action : actions) {
    if (!chrome::SupportsCommand(browser_, action.id) ||
        !chrome::IsCommandEnabled(browser_, action.id)) {
      continue;
    }
    auto* item = list->AddChildView(std::make_unique<views::LabelButton>(
        base::BindRepeating(
            [](base::WeakPtr<ToolbarView> toolbar, int id) {
              if (!toolbar || !toolbar->kr_widget_) {
                return;
              }
              auto window = toolbar->browser_->GetWeakPtr();
              toolbar->kr_widget_->Close();
              if (window && chrome::IsCommandEnabled(window.get(), id)) {
                chrome::ExecuteCommand(window.get(), id);
              }
            },
            kr_weak_.GetWeakPtr(), action.id),
        ru ? action.title_ru : action.title_en));
    item->SetMinSize(gfx::Size(250, 36));
    item->SetHorizontalAlignment(gfx::ALIGN_CENTER);
    item->SetEnabledTextColors(SkColorSetRGB(231, 240, 246));
    item->SetTextColor(views::Button::STATE_HOVERED, SkColorSetRGB(168, 207, 224));
    item->SetBackground(
        views::CreateRoundedRectBackground(SkColorSetRGB(38, 46, 57), 16));
  }
  ShowKrPanel();
}

void ToolbarView::ShowKrPanel() {
  views::BubbleDialogDelegate* active_delegate = kr_delegate_.get();
  kr_widget_ = views::BubbleDialogDelegate::CreateBubble(
      kr_delegate_.get(), base::BindOnce(
          [](base::WeakPtr<ToolbarView> toolbar,
             views::BubbleDialogDelegate* expected_delegate,
             views::Widget::ClosedReason) {
            if (!toolbar || toolbar->kr_delegate_.get() != expected_delegate) {
              return;
            }
            auto runner = base::SingleThreadTaskRunner::GetCurrentDefault();
            runner->DeleteSoon(FROM_HERE, std::move(toolbar->kr_widget_));
            runner->DeleteSoon(FROM_HERE, std::move(toolbar->kr_delegate_));
          },
          kr_weak_.GetWeakPtr(), active_delegate));
  kr_widget_->Show();
}
`)


