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
    // Cache assembled base cosmetic rules once per renderer process (zero per-navigation string rebuild)
    static const std::string& kBaseCss = []() -> const std::string& {
      static constexpr std::string_view kRules[] = {
#include "chrome/renderer/kr_cosmetic.inc"
      };
      static std::string* cached = new std::string();
      size_t total = 0;
      for (auto block : kRules) total += block.size();
      cached->reserve(total);
      for (auto block : kRules) cached->append(block);
      return *cached;
    }();

    const GURL page(document.Url());
    if (page.DomainIs("yandex.ru") || page.DomainIs("ya.ru")) {
      static const std::string& kYandexCss = []() -> const std::string& {
        static std::string* yc = new std::string(kBaseCss);
        // Fast direct selectors (no expensive top-level html:has/body:has full-DOM scans)
        yc->append(
            "li.serp-item:has(.OrganicTitle a[href^='https://yabs.yandex.ru/count/']),"
            "li.serp-item:has(a.OrganicTitle-Link[href^='https://yabs.yandex.ru/count/']),"
            "a[href^='https://yabs.yandex.ru/count/'],"
            ".Distribution-SplashScreenModal,"
            "[class*='DistributionSplashScreen'],"
            "[class*='BrowserDistribution'],"
            "[class*='DistSplashScreen'],"
            "[class*='DistrSplash'],"
            "[class*='BrowserPromo'],"
            "[class*='CertWarning'],"
            "[class*='CertModal'],"
            "[data-name='bro']"
            "{display:none!important}");
        return *yc;
      }();
      kr_style_ = document.InsertStyleSheet(blink::WebString::FromLatin1(kYandexCss),
                                            nullptr, blink::WebCssOrigin::kUser);
    } else {
      kr_style_ = document.InsertStyleSheet(blink::WebString::FromLatin1(kBaseCss),
                                            nullptr, blink::WebCssOrigin::kUser);
    }
  }
}
