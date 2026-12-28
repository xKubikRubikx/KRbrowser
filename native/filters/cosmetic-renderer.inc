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
  // Zero-RAM native Blink StyleResolver matching for all 12,805 EasyList #id/.class selectors
  // (OS-shared .rodata table: saves ~5.3 MiB per renderer process vs InsertStyleSheet!).
  blink::SetKrDocumentCosmetic(document, enabled);

  // Yandex-specific relational (:has) & promo rules remain a tiny ~580-byte stylesheet
  // inserted strictly on yandex.ru / ya.ru documents only.
  const GURL page(document.Url());
  const bool is_yandex = page.DomainIs("yandex.ru") || page.DomainIs("ya.ru");
  if (!kr_style_.IsEmpty()) {
    if (enabled && is_yandex) {
      return;
    }
    document.RemoveInsertedStyleSheet(kr_style_, blink::WebCssOrigin::kUser);
    kr_style_.Reset();
  } else if (enabled && is_yandex) {
    static constexpr std::string_view kYandexOnlyCss =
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
        "{display:none!important}";
    kr_style_ = document.InsertStyleSheet(blink::WebString::FromLatin1(kYandexOnlyCss),
                                          nullptr, blink::WebCssOrigin::kUser);
  }
}
