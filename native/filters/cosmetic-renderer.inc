void ChromeRenderFrameObserver::SetKrCosmeticFiltering(
    const blink::DocumentToken& expected, bool enabled, int32_t brightness, int32_t contrast) {
  auto* frame = render_frame()->GetWebFrame();
  if (!frame || frame->Parent() || frame->IsInFencedFrameTree()) {
    return;
  }
  auto document = frame->GetDocument();
  if (document.IsNull() || document.Token() != expected ||
      !document.IsHTMLDocument() || !GURL(document.Url()).SchemeIsHTTPOrHTTPS()) {
    return;
  }
  blink::SetKrDocumentTone(document, brightness, contrast);
  if (!kr_style_.IsEmpty()) {
    if (enabled) {
      return;
    }
    document.RemoveInsertedStyleSheet(kr_style_, blink::WebCssOrigin::kUser);
    kr_style_.Reset();
  } else if (enabled) {
    static constexpr std::string_view kRules[] = {
#include "chrome/renderer/kr_cosmetic.inc"
    };
    std::string css;
    for (auto block : kRules) {
      css.append(block);
    }
    kr_style_ = document.InsertStyleSheet(blink::WebString::FromLatin1(css),
                                           nullptr, blink::WebCssOrigin::kUser);
  }
}

