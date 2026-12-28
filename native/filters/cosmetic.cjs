const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
module.exports=function build({write,change,snippet}){
 const key=path.join(__dirname,'data')
 const bytes=fs.readFileSync(path.join(key,'cosmetic.txt'))
 const meta=JSON.parse(fs.readFileSync(path.join(key,'attribution.json')))
 if(crypto.createHash('sha256').update(bytes).digest('hex')!==meta.cosmetic.sha256)throw Error('Unverified selectors')
 const tokens=bytes.toString().trim().split('\n')
 if(tokens.some(s=>!/^([.#][a-zA-Z_][a-zA-Z0-9_-]{2,100})$/.test(s)))throw Error('Unsafe CSS')
 const chunks=[]
 for(let i=0;i<tokens.length;i+=100)chunks.push(tokens.slice(i,i+100).join(',')+'{display:none!important}')
 fs.writeFileSync(path.join(__dirname,'../../work/filters/kr_cosmetic_test.css'),chunks.join('\n'))

 // Zero-RAM Blink-native cosmetic lookup tables:
 // Split all 12,805 verified #id and .class tokens into sorted read-only .rodata arrays
 // with 256-entry first-byte range indices (OS-shared across all renderers, 0 heap bytes per tab!).
 const ids=[],classes=[]
 for(const tok of tokens){
  if(tok[0]==='#')ids.push(tok.slice(1))
  else classes.push(tok.slice(1))
 }
 ids.sort()
 classes.sort()
 function buildRangeTable(arr){
  const r=new Array(257).fill(arr.length)
  let pos=0
  for(let b=0;b<256;b++){
   while(pos<arr.length&&arr[pos].charCodeAt(0)<b)pos++
   r[b]=pos
  }
  r[256]=arr.length
  return r
 }
 const idRanges=buildRangeTable(ids)
 const clsRanges=buildRangeTable(classes)
 function emitArray(name,arr){
  const lines=[]
  for(let i=0;i<arr.length;i+=8){
   lines.push('  '+arr.slice(i,i+8).map(x=>JSON.stringify(x)).join(',')+',')
  }
  return `constexpr std::array<std::string_view, ${arr.length}> ${name} = {{\n${lines.join('\n')}\n}};\n`
 }
 function emitRanges(name,arr){
  const lines=[]
  for(let i=0;i<arr.length;i+=16){
   lines.push('  '+arr.slice(i,i+16).join(',')+',')
  }
  return `constexpr std::array<uint16_t, 257> ${name} = {{\n${lines.join('\n')}\n}};\n`
 }
 const dataInc='// The EasyList authors https://easylist.to/ CC BY-SA 3.0. See native/filters/data/attribution.json\n'
  +'// Zero-RAM sorted .rodata tables for Blink StyleResolver cosmetic matching.\n'
  +emitArray('kKrCosmeticIds',ids)
  +emitRanges('kKrIdRange',idRanges)
  +emitArray('kKrCosmeticClasses',classes)
  +emitRanges('kKrClassRange',clsRanges)
 write('third_party/blink/renderer/core/css/kr_cosmetic_data.inc',dataInc)
 // Keep chrome/renderer/kr_cosmetic.inc minimal (selector data lives in Blink .rodata).
 write('chrome/renderer/kr_cosmetic.inc','// KRbrowser 4.1: cosmetic tokens live in third_party/blink/renderer/core/css/kr_cosmetic_data.inc\n')

 const mojom='chrome/common/chrome_render_frame.mojom'
 change(mojom,'  SetWindowFeatures(blink.mojom.WindowFeatures window_features);',`  SetWindowFeatures(blink.mojom.WindowFeatures window_features);

  // Only for the intended current top-level document.
  SetKrCosmeticFiltering(blink.mojom.DocumentToken expected, bool enabled, int32 brightness, int32 contrast);`)
 const header='chrome/renderer/chrome_render_frame_observer.h',renderer=header.replace('.h','.cc')
 change(header,'#include <vector>','#include <vector>\n#include "third_party/blink/public/web/web_document.h"')
 change(header,'  // chrome::mojom::ChromeRenderFrame:',`  blink::WebStyleSheetKey kr_style_;
  void SetKrCosmeticFiltering(const blink::DocumentToken& expected,
                              bool enabled, int32_t brightness, int32_t contrast) override;
  // chrome::mojom::ChromeRenderFrame:`)
 change(renderer,'void ChromeRenderFrameObserver::DidCreateNewDocument() {',`void ChromeRenderFrameObserver::DidCreateNewDocument() {
  kr_style_.Reset();`)
 change(renderer,'void ChromeRenderFrameObserver::SetWindowFeatures(',snippet('cosmetic-renderer.inc')+'\n\nvoid ChromeRenderFrameObserver::SetWindowFeatures(')
 change('chrome/renderer/BUILD.gn','    "chrome_render_frame_observer.cc",','    "kr_cosmetic.inc",\n    "chrome_render_frame_observer.cc",')

 // Wire zero-RAM Blink StyleResolver cosmetic hook (0 heap bytes per renderer, instant static + dynamic hiding)
 const resolver='third_party/blink/renderer/core/css/resolver/style_resolver.cc'
 change(resolver,'#include "third_party/blink/public/web/web_print_params.h"',`#include <array>
#include <string_view>

#include "base/containers/span.h"
#include "third_party/blink/public/web/kr_document_tone.h"
#include "third_party/blink/public/web/web_document.h"
#include "third_party/blink/public/web/web_print_params.h"
#include "third_party/blink/renderer/core/css/css_property_value_set.h"
#include "third_party/blink/renderer/core/css/style_change_reason.h"
#include "third_party/blink/renderer/platform/supplementable.h"`)
 change(resolver,'void StyleResolver::MatchUserRules(ElementRuleCollector& collector) {',`namespace {
#include "third_party/blink/renderer/core/css/kr_cosmetic_data.inc"

class KrDocumentCosmetic final : public GarbageCollected<KrDocumentCosmetic>,
                                 public Supplement<Document> {
 public:
  static constexpr char kSupplementName[] = "KrDocumentCosmetic";
  explicit KrDocumentCosmetic(Document& doc) : Supplement<Document>(doc) {}
  void Trace(Visitor* v) const override { Supplement<Document>::Trace(v); }
  bool enabled = false;
};

bool KrDocumentCosmeticEnabled(Document& document) {
  auto* entry = Supplement<Document>::From<KrDocumentCosmetic>(document);
  return entry && entry->enabled;
}

bool KrLookupSorted(base::span<const std::string_view> arr,
                    const std::array<uint16_t, 257>& ranges,
                    std::string_view key) {
  if (key.size() < 3 || key.size() > 100) {
    return false;
  }
  const size_t b = static_cast<uint8_t>(key[0]);
  const size_t lo = ranges[b];
  const size_t hi = ranges[b + 1];
  if (lo >= hi) {
    return false;
  }
  auto slice = arr.subspan(lo, hi - lo);
  return std::binary_search(slice.begin(), slice.end(), key);
}

bool KrCosmeticMatchesElement(const Element& element) {
  if (element.HasID()) {
    const AtomicString& id = element.IdForStyleResolution();
    if (!id.empty() && id.Is8Bit()) {
      auto span = id.Span8();
      std::string_view sv(reinterpret_cast<const char*>(span.data()), span.size());
      if (KrLookupSorted(kKrCosmeticIds, kKrIdRange, sv)) {
        return true;
      }
    }
  }
  if (element.HasClass()) {
    const SpaceSplitString& names = element.ClassNames();
    const wtf_size_t n = names.size();
    for (wtf_size_t i = 0; i < n; ++i) {
      const AtomicString& cls = names[i];
      if (!cls.empty() && cls.Is8Bit()) {
        auto span = cls.Span8();
        std::string_view sv(reinterpret_cast<const char*>(span.data()), span.size());
        if (KrLookupSorted(kKrCosmeticClasses, kKrClassRange, sv)) {
          return true;
        }
      }
    }
  }
  return false;
}

const CSSPropertyValueSet* KrDisplayNonePropertySet() {
  DEFINE_STATIC_LOCAL(Persistent<ImmutableCSSPropertyValueSet>, kSet, ([] {
    auto* mut = MakeGarbageCollected<MutableCSSPropertyValueSet>(kHTMLStandardMode);
    mut->SetProperty(CSSPropertyID::kDisplay,
                     *CSSIdentifierValue::Create(CSSValueID::kNone),
                     /*important=*/true);
    return mut->ImmutableCopyIfNeeded();
  }()));
  return kSet.Get();
}
}  // namespace

void SetKrDocumentCosmetic(const WebDocument& handle, bool enabled) {
  Document* document = handle;
  if (!document || !document->IsActive()) {
    return;
  }
  auto* entry = Supplement<Document>::From<KrDocumentCosmetic>(*document);
  if (!entry) {
    if (!enabled) {
      return;
    }
    entry = MakeGarbageCollected<KrDocumentCosmetic>(*document);
    Supplement<Document>::ProvideTo(*document, entry);
  }
  if (entry->enabled == enabled) {
    return;
  }
  entry->enabled = enabled;
  document->GetStyleEngine().MarkAllElementsForStyleRecalc(
      StyleChangeReasonForTracing::Create(
          style_change_reason::kActiveStylesheetsUpdate));
}

void StyleResolver::MatchUserRules(ElementRuleCollector& collector) {`)
 change(resolver,'  MatchUARules(element, collector);\n  MatchUserRules(collector);',`  MatchUARules(element, collector);
  MatchUserRules(collector);
  if (!state.IsForPseudoElement() && element.GetTreeScope() == GetDocument() &&
      KrDocumentCosmeticEnabled(GetDocument()) &&
      KrCosmeticMatchesElement(element)) {
    collector.AddElementStyleProperties(KrDisplayNonePropertySet(),
                                        CascadeOrigin::kUser,
                                        /*is_cacheable=*/false);
  }`)

 const tab='chrome/browser/ui/tabs/tab_features.cc'
 change(tab,'#include "chrome/browser/ui/tabs/kr_media.h"',`#include "chrome/browser/ui/tabs/kr_media.h"
#include "chrome/common/chrome_render_frame.mojom.h"
#include "components/prefs/pref_change_registrar.h"
#include "components/prefs/pref_service.h"
#include "mojo/public/cpp/bindings/associated_remote.h"
#include "services/network/public/cpp/kr_rules.h"
#include "third_party/blink/public/common/associated_interfaces/associated_interface_provider.h"`)
 change(tab,'using page_content_annotations::AnnotatedPageContentRequest;',snippet('cosmetic-browser.inc')+'\n\nusing page_content_annotations::AnnotatedPageContentRequest;')
 for(const v of ['tab.GetContents()','new_contents']){
   const line='  KrMedia::CreateForWebContents('+v+');'
   change(tab,line,line+'\n  KrCosmetics::CreateForWebContents('+v+');')
 }
 change('chrome/browser/ui/tabs/BUILD.gn','      "//chrome/browser:chained_back_navigation_tracker",',`      "//chrome/browser:chained_back_navigation_tracker",
      "//chrome/common:mojo_bindings",
      "//mojo/public/cpp/bindings",
      "//services/network/public/cpp",`)
}
