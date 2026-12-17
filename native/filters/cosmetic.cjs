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
 write('chrome/renderer/kr_cosmetic.inc','// The EasyList authors https://easylist.to/ CC BY-SA 3.0. See native/filters/data/attribution.json\n'+chunks.map(x=>JSON.stringify(x)+',').join('\n')+'\n')
 fs.writeFileSync(path.join(__dirname,'../../work/filters/kr_cosmetic_test.css'),chunks.join('\n'))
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
