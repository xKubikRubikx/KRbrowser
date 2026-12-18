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
    // Yandex search places paid download promotions beside ordinary results.
    // Match only paid title links. Never hide an organic result for including
    // an unrelated tracking link further down the snippet.
    const GURL page(document.Url());
    if (page.DomainIs("yandex.ru") || page.DomainIs("ya.ru")) {
      css.append(
          "li.serp-item:has(.OrganicTitle a[href^='https://yabs.yandex.ru/count/']),"
          "li.serp-item:has(a.OrganicTitle-Link[href^='https://yabs.yandex.ru/count/']),"
          "a[href^='https://yabs.yandex.ru/count/']"
          "{display:none!important}");
    }
    kr_style_ = document.InsertStyleSheet(blink::WebString::FromLatin1(css),
                                           nullptr, blink::WebCssOrigin::kUser);
  }
}

