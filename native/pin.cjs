const fs=require('node:fs')
process.chdir(__dirname+'/src/chrome/browser')
function before(file,anchor,block){
 const s=fs.readFileSync(file,'utf8')
 if(s.includes(block))return
 if(s.split(anchor).length!==2)throw Error('Anchor mismatch: '+anchor)
 fs.writeFileSync(file,s.replace(anchor,block+'\n'+anchor))
}
// The two default WebUI origins have independent IndexedDB stores.
// Preserve the earlier guest/incognito check and policy handling.
before('search/search.cc','    const bool default_is_google = DefaultSearchProviderIsGoogle(profile);',`#if BUILDFLAG(IS_WIN)
    if (!profile->IsChild()) {
      return NewTabURLDetails(GURL(chrome::kChromeUINewTabPageThirdPartyURL),
                              NEW_TAB_URL_VALID);
    }
#endif`)
const file='ui/views/toolbar/toolbar_view.cc'
before(file,'#include "content/public/browser/web_contents.h"',`#include "base/values.h"
#include "content/public/browser/web_ui.h"`)
before(file,'void ToolbarView::RefreshKrMedia() {',`namespace {

// Send only to the requested internal document, never via URL parameters.
class KrPinRequest final : public content::WebContentsObserver,
                           public content::WebContentsUserData<KrPinRequest> {
 public:
  inline static constexpr int kUserDataKey = 0;
  KrPinRequest(content::WebContents* tab, const GURL& url,
               const std::u16string& title)
      : content::WebContentsObserver(tab),
        content::WebContentsUserData<KrPinRequest>(*tab),
        url_(url.spec()), title_(base::UTF16ToUTF8(title)) {}
  ~KrPinRequest() override = default;

  void DocumentOnLoadCompletedInPrimaryMainFrame() override {
    auto* tab = web_contents();
    Observe(nullptr);
    auto* ui = tab->GetWebUI();
    if (ui && ui->CanCallJavascript() &&
        tab->GetLastCommittedURL() == GURL(chrome::kChromeUINewTabPageThirdPartyURL)) {
      ui->CallJavascriptFunctionUnsafe("krOfferPin", base::ValueView(url_),
                                       base::ValueView(title_));
    }
    url_.clear();
    title_.clear();
  }

 private:
  std::string url_;
  std::string title_;
};

}  // namespace
`)
before(file,'  struct Action {',`  if (active && !browser_->GetProfile()->IsOffTheRecord() &&
      !browser_->GetProfile()->IsChild() &&
      active->GetLastCommittedURL().SchemeIsHTTPOrHTTPS() &&
      !active->GetLastCommittedURL().has_username() &&
      !active->GetLastCommittedURL().has_password() &&
      chrome::IsCommandEnabled(browser_, IDC_NEW_TAB)) {
    auto* pin = list->AddChildView(std::make_unique<views::LabelButton>(
        base::BindRepeating(
            [](base::WeakPtr<ToolbarView> owner, content::WeakDocumentPtr source) {
              auto* frame = source.AsRenderFrameHostIfValid();
              if (!owner || !owner->kr_widget_ || !frame ||
                  !owner->GetWebContents() ||
                  owner->GetWebContents()->GetPrimaryMainFrame() != frame) {
                return;
              }
              auto window = owner->browser_->GetWeakPtr();
              const GURL url = frame->GetLastCommittedURL();
              const auto title = owner->GetWebContents()->GetTitle();
              owner->kr_widget_->Close();
              if (!window || !url.SchemeIsHTTPOrHTTPS() || url.has_username() ||
                  url.has_password() || !chrome::IsCommandEnabled(window.get(), IDC_NEW_TAB)) {
                return;
              }
              if (auto* tab = chrome::AddAndReturnTabAt(
                      window.get(), GURL(chrome::kChromeUINewTabPageThirdPartyURL),
                      -1, true)) {
                KrPinRequest::CreateForWebContents(tab, url, title);
              }
            },
            kr_weak_.GetWeakPtr(), active->GetPrimaryMainFrame()->GetWeakDocumentPtr()),
        ru ? u"＋ Добавить на табло" : u"Add to board"));
    pin->SetMinSize(gfx::Size(250, 36));
    pin->SetHorizontalAlignment(gfx::ALIGN_CENTER);
    pin->SetEnabledTextColors(SkColorSetRGB(16, 18, 22));
    pin->SetBackground(
        views::CreateRoundedRectBackground(SkColorSetRGB(168, 207, 224), 16));
  }`)
