const fs=require('node:fs'),path=require('node:path')
const stage=process.argv.includes('--stage')
const work=path.resolve(__dirname,'../work')
const root=stage?path.join(work,'network-check'):path.join(__dirname,'src')
const ui='chrome/browser/ui/webui/new_tab_page_third_party/'
const controller=ui+'new_tab_page_third_party_ui.cc'
const monitor='chrome/browser/net/proxy_config_monitor.cc'
const files=[ui+'BUILD.gn',controller,monitor,'chrome/browser/resources/kr/home.js','chrome/browser/resources/kr/ui.css','chrome/browser/resources/kr/home.html','chrome/browser/resources/kr/32.png']
if(stage){
 for(const f of files){
  fs.mkdirSync(path.dirname(path.join(root,f)),{recursive:true})
  fs.copyFileSync(path.join(__dirname,'src',f),path.join(root,f))
 }
}
function write(f,bytes){
 const dest=path.join(root,f)
 if(!fs.existsSync(dest)||!fs.readFileSync(dest).equals(Buffer.from(bytes)))fs.writeFileSync(dest,bytes)
}
function patch(f,a,b){
 const s=fs.readFileSync(path.join(root,f),'utf8')
 if(s.includes(b))return
 if(s.split(a).length!==2)throw Error('Review Chromium changes in '+f+' at '+a)
 write(f,s.replace(a,b))
}
for(const name of ['kr_network.h','kr_network.cc','kr_studio.h'])write(ui+name,fs.readFileSync(path.join(__dirname,name),'utf8').replaceAll('\r\n','\n'))
patch(ui+'BUILD.gn','    "new_tab_page_third_party_ui.cc",',`    "kr_network.cc",
    "kr_network.h",
    "kr_studio.h",
    "new_tab_page_third_party_ui.cc",`)
patch(ui+'BUILD.gn','    "//components/prefs",',`    "//components/prefs",
    "//components/proxy_config",
    "//services/network/public/mojom",`)
patch(controller,'#include "chrome/browser/browser_features.h"',`#include "chrome/browser/browser_features.h"
#include "chrome/browser/ui/webui/new_tab_page_third_party/kr_network.h"`)
patch(controller,'web_ui, /*enable_chrome_send=*/false','web_ui, /*enable_chrome_send=*/true')
patch(controller,'  CreateAndAddNewTabPageThirdPartyUiHtmlSource(profile_, web_contents_);',`  CreateAndAddNewTabPageThirdPartyUiHtmlSource(profile_, web_contents_);
  if (!profile_->IsOffTheRecord() && !profile_->IsChild()) {
    RegisterKrNetwork(web_ui);
  }`)
patch(controller,'  source->AddResourcePath("planets.bin", IDR_KR_PLANETS_BIN);',`  source->AddResourcePath("planets.bin", IDR_KR_PLANETS_BIN);
  if (!profile->IsOffTheRecord() && !profile->IsChild()) {
    RegisterKrStudioSource(source);
  }`)
patch(monitor,'#include "components/proxy_config/pref_proxy_config_tracker_impl.h"',`#include "components/proxy_config/pref_proxy_config_tracker_impl.h"
#include "components/proxy_config/proxy_config_pref_names.h"
#include "components/prefs/pref_service.h"`)
patch(monitor,'  if (!pref_proxy_config_tracker_) {',`  // A previously allocated loopback port must not be reused after restart.
  // Preserve the blocked profile until the user reconnects or opts out.
  if (!profile->IsOffTheRecord()) {
    auto* service = profile->GetPrefs();
    constexpr auto* key = proxy_config::prefs::kProxy;
    if (service->IsUserModifiablePreference(key) &&
        service->GetDict(key).FindBool("kr_enabled").value_or(false)) {
      auto blocked = service->GetDict(key).Clone();
      blocked.Set("server", "https://127.0.0.1:1");
      service->SetDict(key, std::move(blocked));
    }
  }

  if (!pref_proxy_config_tracker_) {`)
for(const [src,dest] of [['network.js','home.js'],['network.css','ui.css']]){
 const f='chrome/browser/resources/kr/'+dest
 const marker='/* KR_NETWORK_BEGIN */'
 const original=fs.readFileSync(path.join(root,f),'utf8').split(marker)[0].trimEnd()
 write(f,original+'\n'+marker+'\n'+fs.readFileSync(path.join(__dirname,src),'utf8'))
}
if(!stage && !process.argv.includes('--sources')){
 const dest=path.join(root,'out/KR/KRNet')
 fs.mkdirSync(dest,{recursive:true})
 for(const name of ['KRNet.exe','sing-box.exe','libcronet.dll','LICENSE']){
   fs.copyFileSync(path.join(work,'vpn/bin',name),path.join(dest,name))
 }
}
console.log(stage?'Network overlay staged for separate checks':'Network overlay installed')

