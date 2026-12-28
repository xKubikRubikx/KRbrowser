#include "base/json/json_reader.h"
#include "base/strings/strcat.h"
#include "base/strings/string_number_conversions.h"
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
    if (keep_open_while_loading_) return;
    Reset();
    if (!web_contents() || frame != web_contents()->GetPrimaryMainFrame() ||
        selected.empty() || selected.size() > 2000 ||
        !frame->GetLastCommittedURL().SchemeIsHTTPOrHTTPS()) return;
    const auto bytes = base::UTF16ToUTF8(selected);
    if (bytes.size() > 6000) return;
    doc_ = frame->GetWeakDocumentPtr();
    timer_.Start(FROM_HERE, base::Milliseconds(320),
        base::BindOnce(&KrTranslate::Inspect, weak_.GetWeakPtr(), bytes));
  }
  void PrimaryPageChanged(content::Page&) override { Reset(); }
  void WebContentsDestroyed() override { Reset(); }
  void OnVisibilityChanged(content::Visibility visibility) override {
    if (visibility != content::Visibility::VISIBLE) Reset();
  }

 private:
  struct Chunk {
    std::string text;
    std::string sep;
  };

  static constexpr char kScript[] = R"KRJS(KR_SELECTION_SCRIPT)KRJS";

  static std::vector<Chunk> SplitUtf8Chunks(const std::string& input,
                                            size_t max_bytes = 420) {
    std::vector<Chunk> out;
    size_t line_start = 0;
    while (line_start <= input.size()) {
      const size_t nl = input.find('\n', line_start);
      const bool has_nl = (nl != std::string::npos);
      std::string line = has_nl ? input.substr(line_start, nl - line_start)
                                : input.substr(line_start);
      if (line.size() <= max_bytes) {
        out.push_back({std::move(line), has_nl ? "\n" : ""});
      } else {
        size_t pos = 0;
        while (pos < line.size()) {
          size_t rem = line.size() - pos;
          if (rem <= max_bytes) {
            out.push_back({line.substr(pos), has_nl ? "\n" : ""});
            break;
          }
          size_t limit = pos + max_bytes;
          // Back up to valid UTF-8 codepoint boundary (never split multibyte char)
          while (limit > pos && (static_cast<unsigned char>(line[limit]) & 0xC0) == 0x80) {
            --limit;
          }
          // Prefer sentence boundary (. ! ? ;) followed by space
          size_t cut = std::string::npos;
          for (size_t i = limit; i > pos + max_bytes / 3; --i) {
            const char c = line[i - 1];
            if ((c == '.' || c == '!' || c == '?' || c == ';') &&
                (i < line.size() && (line[i] == ' ' || line[i] == '\t'))) {
              cut = i;
              break;
            }
          }
          // Fallback to whitespace boundary
          if (cut == std::string::npos) {
            for (size_t i = limit; i > pos + max_bytes / 4; --i) {
              if (line[i - 1] == ' ' || line[i - 1] == '\t') {
                cut = i - 1;
                break;
              }
            }
          }
          std::string sep;
          size_t next_pos = limit;
          if (cut != std::string::npos && cut > pos) {
            if (cut < line.size() && (line[cut] == ' ' || line[cut] == '\t')) {
              sep = " ";
              next_pos = cut + 1;
            } else {
              next_pos = cut;
            }
            out.push_back({line.substr(pos, cut - pos), sep});
          } else {
            if (limit == pos) limit = std::min(pos + 1, line.size());
            out.push_back({line.substr(pos, limit - pos), ""});
            next_pos = limit;
          }
          pos = next_pos;
          if (pos >= line.size() && has_nl && !out.empty()) {
            out.back().sep = "\n";
          }
        }
      }
      if (!has_nl) break;
      line_start = nl + 1;
    }
    return out;
  }

  bool Valid() {
    auto* tab = web_contents();
    return tab && !tab->IsBeingDestroyed() && tab->GetVisibility() == content::Visibility::VISIBLE &&
        doc_.AsRenderFrameHostIfValid() == tab->GetPrimaryMainFrame();
  }
  void Reset() {
    keep_open_while_loading_ = false;
    close_.InvalidateWeakPtrs();
    error_.clear();
    status_.clear();
    provider_.clear();
    fallback_chunks_.clear();
    fallback_built_.clear();
    fallback_index_ = 0;
    timer_.Stop();
    loader_.reset();
    weak_.InvalidateWeakPtrs();
    original_.clear();
    result_.clear();
    copied_ = false;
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
    if (auto* p = Settings(); p && p->FindPreference("kr.selection_translate")) {
      if (p->GetString("kr.selection_translate") == "off") return;
    }
    doc_.AsRenderFrameHostIfValid()->ExecuteJavaScriptInIsolatedWorld(
        base::UTF8ToUTF16(base::StrCat({"(",kScript,")('inspect')"})),
        base::BindOnce(&KrTranslate::Present, weak_.GetWeakPtr(), expected),
        ISOLATED_WORLD_ID_CHROME_INTERNAL);
  }
  PrefService* Settings() {
    return Profile::FromBrowserContext(web_contents()->GetBrowserContext())->GetPrefs();
  }
  bool FallbackAllowed() {
    auto* prefs = Settings();
    if (!prefs || !prefs->FindPreference("kr.translate_fallback_enabled")) return true;
    return prefs->GetBoolean("kr.translate_fallback_enabled");
  }
  void Present(std::string expected, base::Value response) {
    (void)expected;
    if (!Valid() || !response.is_dict()) return;
    const auto& data = response.GetDict();
    const auto* text = data.FindString("text");
    const auto* source = data.FindString("source");
    if (!text || text->empty() || text->size() > 6000 || !source) return;
    original_ = *text;
    source_ = *source;
    editable_ = data.FindBool("editable").value_or(false);
    if (!editable_) {
      if (auto* p = Settings(); p && p->FindPreference("kr.selection_translate") &&
          p->GetString("kr.selection_translate") == "foreign") {
        const bool ui_ru = base::i18n::GetConfiguredLocale().starts_with("ru");
        if ((ui_ru && source_ == "ru") || (!ui_ru && source_ == "en")) return;
      }
    }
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
    bubble_->set_close_on_deactivate(!detail || !loader_);
    bubble_->set_corner_radius(16);
    bubble_->SetBackgroundColor(SkColorSetRGB(12, 19, 30));
    bubble_->set_margins(gfx::Insets(detail ? 14 : 4));
    auto* body = bubble_->SetContentsView(std::make_unique<views::View>());
    body->SetLayoutManager(std::make_unique<views::BoxLayout>(
        views::BoxLayout::Orientation::kVertical, gfx::Insets(), 8));
    auto button = [&](views::View* owner, std::u16string title, std::string action, bool primary = false) {
      auto* b = owner->AddChildView(std::make_unique<views::LabelButton>(
          base::BindRepeating(&KrTranslate::Act, weak_.GetWeakPtr(), action), title));
      b->SetHorizontalAlignment(gfx::ALIGN_CENTER);
      const bool active = (action == target_) || primary;
      b->SetEnabledTextColors(active ? SkColorSetRGB(7, 12, 20) : SkColorSetRGB(230, 240, 248));
      b->SetBackground(views::CreateRoundedRectBackground(
          active ? SkColorSetRGB(91, 182, 245) : SkColorSetRGB(24, 36, 52), 12));
      b->SetMinSize(gfx::Size(58, 30));
    };
    auto label = [&](const std::u16string& value, SkColor color, int max_lines) {
      auto* l = body->AddChildView(std::make_unique<views::Label>(value));
      l->SetMultiLine(true);
      l->SetMaxLines(max_lines);
      l->SetMaximumWidth(370);
      l->SetHorizontalAlignment(gfx::ALIGN_LEFT);
      l->SetAutoColorReadabilityEnabled(false);
      l->SetEnabledColor(color);
    };
    const bool ui_ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    if (!detail) {
      button(body, ui_ru ? u"  Перевести  " : u"  Translate  ", "open", false);
    } else {
      const std::string title_prefix = provider_.empty() ? (ui_ru ? "Перевод" : "Translate") : provider_;
      bubble_->SetTitle(base::UTF8ToUTF16(title_prefix + " · " + source_ + " → " + target_));
      auto* row = body->AddChildView(std::make_unique<views::View>());
      row->SetLayoutManager(std::make_unique<views::BoxLayout>(
          views::BoxLayout::Orientation::kHorizontal, gfx::Insets(), 6));
      for (const std::string lang : {"ru", "en", "de", "fr"}) {
        if (lang != source_) button(row, base::UTF8ToUTF16(lang), lang);
      }
      if (!result_.empty()) {
        label(base::UTF8ToUTF16(result_), SkColorSetRGB(242, 248, 253), 14);
        if (!provider_.empty()) {
          label((ui_ru ? u"Сервис: " : u"Service: ") + base::UTF8ToUTF16(provider_),
                SkColorSetRGB(130, 152, 174), 1);
        }
        auto* acts = body->AddChildView(std::make_unique<views::View>());
        acts->SetLayoutManager(std::make_unique<views::BoxLayout>(
            views::BoxLayout::Orientation::kHorizontal, gfx::Insets(), 6));
        button(acts, copied_ ? (ui_ru ? u"✓ Скопировано" : u"✓ Copied")
                             : (ui_ru ? u"Копировать" : u"Copy"), "copy", true);
        if (editable_) button(acts, ui_ru ? u"Заменить" : u"Replace", "replace");
      } else if (loader_) {
        label(status_.empty() ? (ui_ru ? u"Перевожу…" : u"Translating…") : status_,
              SkColorSetRGB(154, 210, 245), 2);
      } else {
        label(base::UTF8ToUTF16(original_), SkColorSetRGB(145, 166, 188), 4);
        if (!error_.empty()) label(error_, SkColorSetRGB(255, 178, 166), 3);
        button(body, ui_ru ? u"Повторить перевод" : u"Retry translation", "send", true);
      }
    }
    widget_ = views::BubbleDialogDelegate::CreateBubble(bubble_.get(),
        base::BindOnce([](base::WeakPtr<KrTranslate> self, views::Widget::ClosedReason) {
          if (!self) return;
          self->Release();
          self->Reset();
        }, close_.GetWeakPtr()));
    if (detail) widget_->Show(); else widget_->ShowInactive();
  }
  void Act(std::string action) {
    if (!Valid()) return Reset();
    error_.clear();
    if (action == "copy") {
      ui::ScopedClipboardWriter(ui::ClipboardBuffer::kCopyPaste)
          .WriteText(base::UTF8ToUTF16(result_));
      copied_ = true;
      Render(true);
      return;
    }
    if (action == "replace" && editable_ && !result_.empty()) {
      auto src = base::WriteJson(base::Value(original_));
      auto dst = base::WriteJson(base::Value(result_));
      if (!src || !dst) return;
      auto doc = doc_;
      auto script = base::UTF8ToUTF16(base::StrCat({"(",kScript,")('replace',",*src,",",*dst,")"}));
      Reset();
      if (auto* frame = doc.AsRenderFrameHostIfValid()) {
        web_contents()->Focus();
        frame->ExecuteJavaScriptInIsolatedWorld(script, base::NullCallback(),
                                                ISOLATED_WORLD_ID_CHROME_INTERNAL);
      }
      return;
    }
    if (action == "open" || action == "send") {
      copied_ = false;
      if (!loader_ && !original_.empty()) SendPrimary();
    } else {
      copied_ = false;
      result_.clear();
      provider_.clear();
      fallback_chunks_.clear();
      fallback_built_.clear();
      fallback_index_ = 0;
      loader_.reset();
      target_ = action;
      if (!web_contents()->GetBrowserContext()->IsOffTheRecord())
        Settings()->SetString("kr.target_language", target_);
      if (!original_.empty()) SendPrimary();
    }
    Render(true);
  }
  void SendPrimary() {
    const bool ui_ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    keep_open_while_loading_ = true;
    provider_.clear();
    status_ = ui_ru ? u"Перевожу…" : u"Translating…";
    auto request = std::make_unique<network::ResourceRequest>();
    request->url = GURL("https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=" +
        target_ + "&dt=t&q=" + base::EscapeQueryParamValue(original_, false));
    request->credentials_mode = network::mojom::CredentialsMode::kOmit;
    request->redirect_mode = network::mojom::RedirectMode::kFollow;
    request->load_flags = net::LOAD_DISABLE_CACHE;
    constexpr auto traffic = net::DefineNetworkTrafficAnnotation("kr_selected_text_translation", R"(
      semantics {
        sender: "KRbrowser selected text translator"
        description: "Translates text explicitly requested by the user via the Translate button."
        trigger: "User explicitly clicks Translate on selected text."
        data: "Selected text and target language. No cookies or credentials."
        destination: OTHER
        destination_other: "Translation API"
      }
      policy {
        cookies_allowed: NO
        setting: "Runs only when user explicitly clicks Translate."
        policy_exception_justification: "No background transmission."
      })");
    loader_ = network::SimpleURLLoader::Create(std::move(request), traffic);
    loader_->SetTimeoutDuration(base::Seconds(12));
    auto factory = web_contents()->GetBrowserContext()->GetDefaultStoragePartition()
                       ->GetURLLoaderFactoryForBrowserProcess();
    loader_->DownloadToString(factory.get(),
        base::BindOnce(&KrTranslate::ReceivePrimary, weak_.GetWeakPtr()), 256 * 1024);
  }
  void ReceivePrimary(std::optional<std::string> body) {
    loader_.reset();
    if (!Valid()) return Reset();
    const bool ui_ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    if (body) {
      auto parsed = base::JSONReader::Read(*body, base::JSON_PARSE_RFC);
      if (parsed && parsed->is_list() && !parsed->GetList().empty() &&
          parsed->GetList()[0].is_list()) {
        std::string combined;
        for (const auto& seg : parsed->GetList()[0].GetList()) {
          if (seg.is_list() && !seg.GetList().empty() && seg.GetList()[0].is_string()) {
            combined += seg.GetList()[0].GetString();
          }
        }
        if (parsed->GetList().size() > 2 && parsed->GetList()[2].is_string() &&
            !parsed->GetList()[2].GetString().empty()) {
          source_ = parsed->GetList()[2].GetString();
        }
        if (!combined.empty() && combined.size() <= 18000) {
          keep_open_while_loading_ = false;
          provider_ = "Google Translate";
          result_ = std::move(combined);
          Render(true);
          return;
        }
      }
    }
    // Automatic UTF-8 safe chunked fallback to MyMemory (only if enabled in settings)
    if (!FallbackAllowed()) {
      keep_open_while_loading_ = false;
      error_ = ui_ru
          ? u"Google Translate недоступен, а резервный MyMemory отключён в настройках."
          : u"Google Translate is unavailable and MyMemory fallback is disabled in settings.";
      Render(true);
      return;
    }
    fallback_chunks_ = SplitUtf8Chunks(original_, 420);
    fallback_built_.clear();
    fallback_index_ = 0;
    if (fallback_chunks_.empty() || fallback_chunks_.size() > 20) {
      keep_open_while_loading_ = false;
      error_ = ui_ru
          ? u"Текст слишком длинный для резервного перевода. Исходный текст не изменён."
          : u"Text is too long for fallback translation. Original text was not changed.";
      Render(true);
      return;
    }
    SendNextFallbackChunk();
  }
  void SendNextFallbackChunk() {
    const bool ui_ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    while (fallback_index_ < fallback_chunks_.size() &&
           fallback_chunks_[fallback_index_].text.empty()) {
      fallback_built_ += fallback_chunks_[fallback_index_].sep;
      ++fallback_index_;
    }
    if (fallback_index_ >= fallback_chunks_.size()) {
      keep_open_while_loading_ = false;
      if (!fallback_built_.empty() && fallback_built_.size() <= 18000) {
        provider_ = "MyMemory";
        result_ = std::move(fallback_built_);
      } else {
        error_ = ui_ru
            ? u"Не удалось перевести текст. Проверь подключение к сети или VPN."
            : u"Could not translate text. Check your network or VPN connection.";
      }
      Render(true);
      return;
    }
    if (fallback_chunks_.size() > 1) {
      status_ = (ui_ru ? u"Перевожу через MyMemory (" : u"Translating via MyMemory (") +
          base::NumberToString16(fallback_index_ + 1) + u"/" +
          base::NumberToString16(fallback_chunks_.size()) + u")…";
      Render(true);
    } else {
      status_ = ui_ru ? u"Перевожу через MyMemory…" : u"Translating via MyMemory…";
    }
    auto request = std::make_unique<network::ResourceRequest>();
    request->url = GURL("https://api.mymemory.translated.net/get?q=" +
        base::EscapeQueryParamValue(fallback_chunks_[fallback_index_].text, false) +
        "&langpair=" + source_ + "%7C" + target_);
    request->credentials_mode = network::mojom::CredentialsMode::kOmit;
    request->redirect_mode = network::mojom::RedirectMode::kFollow;
    request->load_flags = net::LOAD_DISABLE_CACHE;
    constexpr auto traffic = net::DefineNetworkTrafficAnnotation("kr_selected_text_translation_fb", R"(
      semantics {
        sender: "KRbrowser selected text translator fallback"
        description: "Chunked UTF-8 fallback translation request to MyMemory when primary is unavailable."
        trigger: "User explicitly clicked Translate."
        data: "Selected text chunk and language pair."
        destination: OTHER
        destination_other: "MyMemory by Translated"
      }
      policy {
        cookies_allowed: NO
        setting: "Explicit user action only; toggleable in Search & Translate settings."
        policy_exception_justification: "No background transmission."
      })");
    loader_ = network::SimpleURLLoader::Create(std::move(request), traffic);
    loader_->SetTimeoutDuration(base::Seconds(12));
    auto factory = web_contents()->GetBrowserContext()->GetDefaultStoragePartition()
                       ->GetURLLoaderFactoryForBrowserProcess();
    loader_->DownloadToString(factory.get(),
        base::BindOnce(&KrTranslate::ReceiveFallbackChunk, weak_.GetWeakPtr()), 256 * 1024);
  }
  void ReceiveFallbackChunk(std::optional<std::string> body) {
    loader_.reset();
    if (!Valid()) return Reset();
    const bool ui_ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    auto json = body ? base::JSONReader::ReadDict(*body, base::JSON_PARSE_RFC) : std::nullopt;
    bool status_ok = false;
    if (json) {
      if (json->FindInt("responseStatus") == 200) status_ok = true;
      else if (const auto* s = json->FindString("responseStatus"); s && *s == "200") status_ok = true;
    }
    const auto* translated = status_ok ? json->FindStringByDottedPath("responseData.translatedText") : nullptr;
    if (!translated || translated->empty() || translated->size() > 6000) {
      // Never return partial/truncated translation or allow replacing user text with incomplete output!
      keep_open_while_loading_ = false;
      result_.clear();
      fallback_built_.clear();
      fallback_chunks_.clear();
      error_ = ui_ru
          ? u"Не удалось полностью перевести текст через MyMemory — исходный текст не изменён."
          : u"Could not complete translation via MyMemory — original text was not changed.";
      Render(true);
      return;
    }
    fallback_built_ += *translated;
    fallback_built_ += fallback_chunks_[fallback_index_].sep;
    ++fallback_index_;
    SendNextFallbackChunk();
  }

  base::OneShotTimer timer_;
  content::WeakDocumentPtr doc_;
  gfx::Rect anchor_;
  std::string original_, result_, source_, target_, provider_;
  std::vector<Chunk> fallback_chunks_;
  std::string fallback_built_;
  size_t fallback_index_ = 0;
  std::u16string error_, status_;
  bool editable_ = false;
  bool copied_ = false;
  bool keep_open_while_loading_ = false;
  std::unique_ptr<network::SimpleURLLoader> loader_;
  std::unique_ptr<views::BubbleDialogDelegate> bubble_;
  std::unique_ptr<views::Widget> widget_;
  base::WeakPtrFactory<KrTranslate> close_{this};
  base::WeakPtrFactory<KrTranslate> weak_{this};
};
