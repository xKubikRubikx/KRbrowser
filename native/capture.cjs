const fs=require('node:fs'),path=require('node:path')
const ctl='chrome/browser/ui/sharing_hub/screenshot/screenshot_captured_bubble_controller'
const view='chrome/browser/ui/views/sharing_hub/screenshot/screenshot_captured_bubble.cc'
function edit(name,changes){
 const file=path.join(__dirname,'src',name)
 let s=fs.readFileSync(file,'utf8')
 for(const [a,b] of changes){
  if(s.split(a).length!==2)throw Error('Review '+name+' '+a)
  s=s.replace(a,()=>b)
 }
 fs.writeFileSync(file,s)
}
edit(ctl+'.h',[
 ['namespace sharing_hub {','namespace sharing_hub {\nclass KrPageCapture;'],
 ['void Capture(BrowserWindowInterface* browser);',`enum class Mode { kAuto, kRegion, kViewport, kPage };
  void Capture(BrowserWindowInterface* browser, Mode mode = Mode::kAuto);`],
 ['  // Screenshot capture utility class.',`  std::unique_ptr<KrPageCapture> page_;
  // Screenshot capture utility class.`]
])
edit(ctl+'.cc',[
 ['namespace sharing_hub {',fs.readFileSync(path.join(__dirname,'capture.h'),'utf8')],
 [`  ui::ScopedClipboardWriter(ui::ClipboardBuffer::kCopyPaste)
      .WriteImage(*captured_image.ToSkBitmap());`,'  if (captured_image.IsEmpty() || !KrCanCapture(&GetWebContents())) return;'],
 ['  sharing_hub::SharingHubWindowController::From(browser)',`  if (!browser || browser->GetTabStripModel()->GetActiveWebContents() != &GetWebContents() ||
      !sharing_hub::SharingHubWindowController::From(browser)) return;
  sharing_hub::SharingHubWindowController::From(browser)`],
 ['    BrowserWindowInterface* browser) {','    BrowserWindowInterface* browser, Mode mode) {'],
 ['  screenshot_flow_ =',`  if (!web_contents || web_contents != &GetWebContents() || !KrCanCapture(web_contents)) return;
  if (page_ && page_->running()) return;
  page_.reset();
  screenshot_flow_.reset();
  if (mode == Mode::kPage) {
    page_ = std::make_unique<KrPageCapture>(web_contents);
    page_->Start();
    return;
  }
  screenshot_flow_ =`],
 ['if (ui::AXPlatform::GetInstance().IsScreenReaderActive())','if (mode == Mode::kViewport || (mode == Mode::kAuto && ui::AXPlatform::GetInstance().IsScreenReaderActive()))']
])
edit(view,[
 ['#include <memory>',`#include <memory>
#include "base/i18n/rtl.h"
#include "ui/base/clipboard/scoped_clipboard_writer.h"`],
 ['SetTitle(IDS_BROWSER_SHARING_SCREENSHOT_POST_CAPTURE_TITLE);',`SetTitle(base::i18n::GetConfiguredLocale().starts_with("ru") ? u"Снимок страницы" : u"Screenshot");`],
 ['  // Column for download button',`  download_row.AddColumn(views::LayoutAlignment::kStart, views::LayoutAlignment::kCenter,
                         1.0, views::TableLayout::ColumnSize::kUsePreferred, 0, 0);
  // Column for download button`],
 ['  download_row.AddChild(',`  download_row.AddChild(views::Builder<views::MdTextButton>()
      .SetText(base::i18n::GetConfiguredLocale().starts_with("ru") ? u"Копировать" : u"Copy")
      .SetCallback(base::BindRepeating([](base::WeakPtr<ScreenshotCapturedBubble> bubble) {
        if (!bubble || !bubble->web_contents_) return;
        ui::ScopedClipboardWriter(ui::ClipboardBuffer::kCopyPaste)
            .WriteImage(*bubble->image_.ToSkBitmap());
        bubble->GetWidget()->Close();
      }, weak_factory_.GetWeakPtr())));
  download_row.AddChild(`],
 ['  content::DownloadManager* download_manager =','  if (!browser) return;\n  content::DownloadManager* download_manager ='],
 ['image_view_->GetImage().GetRepresentation(1.0f).GetBitmap()','*image_.ToSkBitmap()']
])
edit('chrome/browser/ui/views/toolbar/toolbar_view.cc',[
 ['#include "chrome/common/pref_names.h"',`#include "chrome/common/pref_names.h"
#include "${ctl}.h"`],
 ['  if (active && media && active->GetLastCommittedURL().SchemeIsHTTPOrHTTPS()) {',`  if (active && active->GetLastCommittedURL().SchemeIsHTTPOrHTTPS() &&
      chrome::IsCommandEnabled(browser_, IDC_SHARING_HUB_SCREENSHOT)) {
    using Capture = sharing_hub::ScreenshotCapturedBubbleController;
    auto* line = list->AddChildView(std::make_unique<views::View>());
    line->SetLayoutManager(std::make_unique<views::BoxLayout>(
        views::BoxLayout::Orientation::kHorizontal, gfx::Insets(), 4))->SetDefaultFlex(1);
    auto add = [&](Capture::Mode mode, std::u16string text) {
      auto* btn = line->AddChildView(std::make_unique<views::LabelButton>(
          base::BindRepeating([](base::WeakPtr<ToolbarView> bar,
                                 content::WeakDocumentPtr doc, Capture::Mode mode) {
            if (!bar || !bar->kr_widget_) return;
            bar->kr_widget_->Close();
            base::SingleThreadTaskRunner::GetCurrentDefault()->PostDelayedTask(
                FROM_HERE, base::BindOnce([](base::WeakPtr<ToolbarView> bar,
                                             content::WeakDocumentPtr doc, Capture::Mode mode) {
                  auto* frame = doc.AsRenderFrameHostIfValid();
                  if (!bar || !frame || !bar->GetWebContents() ||
                      bar->GetWebContents()->GetPrimaryMainFrame() != frame) return;
                  Capture::Get(bar->GetWebContents())->Capture(bar->browser_, mode);
                }, bar, doc, mode), base::Milliseconds(200));
          }, kr_weak_.GetWeakPtr(), active->GetPrimaryMainFrame()->GetWeakDocumentPtr(), mode), text));
      btn->SetMinSize(gfx::Size(76, 32));
      btn->SetHorizontalAlignment(gfx::ALIGN_CENTER);
      btn->SetEnabledTextColors(SK_ColorWHITE);
      btn->SetBackground(views::CreateRoundedRectBackground(SkColorSetRGB(48, 56, 68), 15));
    };
    add(Capture::Mode::kRegion, ru ? u"Область" : u"Region");
    add(Capture::Mode::kViewport, ru ? u"Экран" : u"Viewport");
    add(Capture::Mode::kPage, ru ? u"Вся страница" : u"Full page");
  }
  if (active && media && active->GetLastCommittedURL().SchemeIsHTTPOrHTTPS()) {`]
])
