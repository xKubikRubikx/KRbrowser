#include "base/json/json_reader.h"
#include "base/strings/strcat.h"
#include "net/traffic_annotation/network_traffic_annotation.h"
#include "services/network/public/cpp/resource_request.h"
#include "base/json/json_writer.h"
#include "base/strings/escape.h"
#include "base/timer/timer.h"
#include "chrome/common/chrome_isolated_world_ids.h"
#include "content/public/browser/storage_partition.h"
#include "net/base/load_flags.h"
#include "services/network/public/cpp/simple_url_loader.h"
#include "services/network/public/cpp/shared_url_loader_factory.h"
#include "ui/base/clipboard/scoped_clipboard_writer.h"
#include "ui/views/controls/label.h"
// KR_CLASS
class KrTranslate final : public content::WebContentsObserver,
                          public content::WebContentsUserData<KrTranslate> {
 public:
  inline static constexpr int kUserDataKey = 0;
  explicit KrTranslate(content::WebContents* tab)
      : content::WebContentsObserver(tab), content::WebContentsUserData<KrTranslate>(*tab) {}
  ~KrTranslate() override = default;
  void OnTextSelectionChanged(content::RenderFrameHost* frame,
                              std::u16string_view selected) override {
    Reset();
    if (!web_contents() || frame != web_contents()->GetPrimaryMainFrame() ||
        selected.empty() || selected.size()>500 ||
        !frame->GetLastCommittedURL().SchemeIsHTTPOrHTTPS()) return;
    const auto bytes = base::UTF16ToUTF8(selected);
    if (bytes.size()>500) return;
    doc_ = frame->GetWeakDocumentPtr();
    timer_.Start(FROM_HERE, base::Milliseconds(380),
        base::BindOnce(&KrTranslate::Inspect, weak_.GetWeakPtr(), bytes));
  }
  void PrimaryPageChanged(content::Page&) override { Reset(); }
  void WebContentsDestroyed() override { Reset(); }
  void OnVisibilityChanged(content::Visibility visibility) override {
    if (visibility != content::Visibility::VISIBLE) Reset();
  }

 private:
  static constexpr char kScript[] = R"KRJS(KR_SELECTION_SCRIPT)KRJS";
  bool Valid() {
    auto* tab = web_contents();
    return tab && !tab->IsBeingDestroyed() && tab->GetVisibility() == content::Visibility::VISIBLE &&
        doc_.AsRenderFrameHostIfValid() == tab->GetPrimaryMainFrame();
  }
  void Reset() {
    close_.InvalidateWeakPtrs();
    error_.clear();
    timer_.Stop();
    loader_.reset();
    weak_.InvalidateWeakPtrs();
    original_.clear();
    result_.clear();
    if (widget_) {
      widget_->Close();
      Release();
    }
  }
  void Release() {
    auto runner = base::SingleThreadTaskRunner::GetCurrentDefault();
    if (widget_) runner->DeleteSoon(FROM_HERE, std::move(widget_));
    if (bubble_) runner->DeleteSoon(FROM_HERE, std::move(bubble_));
  }
  void Inspect(std::string expected) {
    if (!Valid()) return;
    doc_.AsRenderFrameHostIfValid()->ExecuteJavaScriptInIsolatedWorld(
        base::UTF8ToUTF16(base::StrCat({"(",kScript,")('inspect')"})),
        base::BindOnce(&KrTranslate::Present, weak_.GetWeakPtr(), expected),
        ISOLATED_WORLD_ID_CHROME_INTERNAL);
  }
  PrefService* Settings() {
    return Profile::FromBrowserContext(web_contents()->GetBrowserContext())->GetPrefs();
  }
  void Present(std::string expected, base::Value response) {
    if (!Valid() || !response.is_dict()) return;
    const auto& data = response.GetDict();
    const auto* text = data.FindString("text");
    const auto* source = data.FindString("source");
    if (!text || *text != expected || !source ||
        (*source!="ru" && *source!="en" && *source!="zh-CN" && *source!="de")) return;
    original_ = expected;
    source_ = *source;
    editable_ = data.FindBool("editable").value_or(false);
    const auto area = web_contents()->GetViewBounds();
    auto x = data.FindDouble("x").value_or(-1);
    auto y = data.FindDouble("y").value_or(-1);
    if (!(x>=0 && x<=1 && y>=0 && y<=1) || area.IsEmpty()) return;
    anchor_ = gfx::Rect(area.x()+static_cast<int>(area.width()*x),
                        area.y()+static_cast<int>(area.height()*y), 2, 4);
    target_ = Settings()->GetString("kr.target_language");
    if (target_==source_ || (target_!="ru" && target_!="en" && target_!="de" && target_!="fr"))
      target_ = source_=="ru" ? "en" : "ru";
    Render(false);
  }
  void Render(bool detail) {
    if (!Valid()) return;
    if (widget_) {
      close_.InvalidateWeakPtrs();
      widget_->Close();
      Release();
    }
    bubble_ = std::make_unique<views::BubbleDialogDelegate>(
        static_cast<views::View*>(nullptr), views::BubbleBorder::TOP_LEFT);
    bubble_->set_parent_window(web_contents()->GetTopLevelNativeWindow());
    bubble_->SetAnchorRect(anchor_);
    bubble_->SetButtons(0);
    bubble_->SetShowCloseButton(detail);
    bubble_->set_corner_radius(18);
    bubble_->SetBackgroundColor(SkColorSetRGB(27,32,40));
    bubble_->set_margins(gfx::Insets(detail ? 14 : 4));
    auto* body = bubble_->SetContentsView(std::make_unique<views::View>());
    body->SetLayoutManager(std::make_unique<views::BoxLayout>(
        views::BoxLayout::Orientation::kVertical, gfx::Insets(), 6));
    auto button = [&](views::View* owner, std::u16string title, std::string action) {
      auto* b = owner->AddChildView(std::make_unique<views::LabelButton>(
          base::BindRepeating(&KrTranslate::Act, weak_.GetWeakPtr(), action),title));
      b->SetHorizontalAlignment(gfx::ALIGN_CENTER);
      b->SetEnabledTextColors(SK_ColorWHITE);
      b->SetBackground(views::CreateRoundedRectBackground(
          action==target_ ? SkColorSetRGB(46,110,130) : SkColorSetRGB(54,64,78),14));
      b->SetMinSize(gfx::Size(64,30));
    };
    auto label = [&](const std::u16string& value) {
      auto* l = body->AddChildView(std::make_unique<views::Label>(value));
      l->SetMultiLine(true);
      l->SetMaxLines(6);
      l->SetMaximumWidth(330);
      l->SetHorizontalAlignment(gfx::ALIGN_LEFT);
      l->SetAutoColorReadabilityEnabled(false);
      l->SetEnabledColor(SK_ColorWHITE);
    };
    if (!detail) {
      button(body,u"  Перевести  ","open");
    } else {
      bubble_->SetTitle(u"MyMemory · "+base::UTF8ToUTF16(source_+" → "+target_));
      label(base::UTF8ToUTF16(original_));
      auto* row = body->AddChildView(std::make_unique<views::View>());
      row->SetLayoutManager(std::make_unique<views::BoxLayout>(
          views::BoxLayout::Orientation::kHorizontal,gfx::Insets(),5));
      for (const std::string lang : {"ru","en","de","fr"}) {
        if (lang!=source_) button(row,base::UTF8ToUTF16(lang),lang);
      }
      if (!result_.empty()) {
        label(base::UTF8ToUTF16(result_));
        button(body,u"Копировать перевод","copy");
        if (editable_) button(body,u"Заменить выделение","replace");
      } else if (loader_) {
        label(u"Перевожу…");
      } else {
        if (!error_.empty()) label(error_);
        button(body,u"Отправить выделение в MyMemory","send");
      }
    }
    widget_ = views::BubbleDialogDelegate::CreateBubble(bubble_.get(),
        base::BindOnce([](base::WeakPtr<KrTranslate> self,views::Widget::ClosedReason){
          if (!self) return;
          self->Release();
          self->Reset();
        },close_.GetWeakPtr()));
    if (detail) widget_->Show(); else widget_->ShowInactive();
  }
  void Act(std::string action) {
    if (!Valid()) return Reset();
    error_.clear();
    if (action=="copy") {
      ui::ScopedClipboardWriter(ui::ClipboardBuffer::kCopyPaste)
          .WriteText(base::UTF8ToUTF16(result_));
      return;
    }
    if (action=="replace" && editable_ && !result_.empty()) {
      auto src = base::WriteJson(base::Value(original_));
      auto dst = base::WriteJson(base::Value(result_));
      if (!src || !dst) return;
      auto doc = doc_;
      auto script = base::UTF8ToUTF16(base::StrCat({"(",kScript,")('replace',",*src,",",*dst,")"}));
      Reset();
      if (auto* frame = doc.AsRenderFrameHostIfValid()) {
        web_contents()->Focus();
        frame->ExecuteJavaScriptInIsolatedWorld(script,base::NullCallback(),
                                                ISOLATED_WORLD_ID_CHROME_INTERNAL);
      }
      return;
    }
    if (action=="send") {
      if (!loader_ && !original_.empty()) Send();
    } else if (action!="open") {
      result_.clear();
      loader_.reset();
      target_=action;
      if (!web_contents()->GetBrowserContext()->IsOffTheRecord())
        Settings()->SetString("kr.target_language",target_);
    }
    Render(true);
  }
  void Send() {
    auto request = std::make_unique<network::ResourceRequest>();
    request->url = GURL("https://api.mymemory.translated.net/get?q=" +
        base::EscapeQueryParamValue(original_,false) + "&langpair=" + source_ + "%7C" + target_);
    request->credentials_mode = network::mojom::CredentialsMode::kOmit;
    request->redirect_mode = network::mojom::RedirectMode::kError;
    request->load_flags = net::LOAD_DISABLE_CACHE;
    constexpr auto traffic = net::DefineNetworkTrafficAnnotation("kr_selected_text_translation", R"(
      semantics {
        sender: "KRbrowser selected text translator"
        description: "Requests a translation of text shown in the native confirmation dialog."
        trigger: "User explicitly clicks Send selection to MyMemory."
        data: "Selected text and language pair. No page URL or credentials."
        destination: OTHER
        destination_other: "MyMemory by Translated"
      }
      policy {
        cookies_allowed: NO
        setting: "Translation requires a separate explicit action each time."
        policy_exception_justification: "No background transmission."
      })");
    loader_ = network::SimpleURLLoader::Create(std::move(request), traffic);
    loader_->SetTimeoutDuration(base::Seconds(15));
    auto factory = web_contents()->GetBrowserContext()->GetDefaultStoragePartition()
                       ->GetURLLoaderFactoryForBrowserProcess();
    loader_->DownloadToString(factory.get(),
        base::BindOnce(&KrTranslate::Receive, weak_.GetWeakPtr()), 256*1024);
  }
  void Receive(std::optional<std::string> body) {
    loader_.reset();
    if (!Valid()) return Reset();
    auto json = body ? base::JSONReader::ReadDict(*body,base::JSON_PARSE_RFC) : std::nullopt;
    const auto* translated = json && json->FindInt("responseStatus")==200 ?
        json->FindStringByDottedPath("responseData.translatedText") : nullptr;
    if (translated && !translated->empty() && translated->size()<=6000) {
      result_ = *translated;
    } else {
      error_ = u"Нет ответа от MyMemory или исчерпан бесплатный лимит.";
    }
    Render(true);
  }

  base::OneShotTimer timer_;
  content::WeakDocumentPtr doc_;
  gfx::Rect anchor_;
  std::string original_, result_, source_, target_;
  std::u16string error_;
  bool editable_ = false;
  std::unique_ptr<network::SimpleURLLoader> loader_;
  std::unique_ptr<views::BubbleDialogDelegate> bubble_;
  std::unique_ptr<views::Widget> widget_;
  base::WeakPtrFactory<KrTranslate> close_{this};
  base::WeakPtrFactory<KrTranslate> weak_{this};
};
