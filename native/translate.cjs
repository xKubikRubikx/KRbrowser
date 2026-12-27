const fs=require('fs'),path=require('path')
function edit(name,needle,value){
 const file=path.join(__dirname,'src',name)
 const s=fs.readFileSync(file,'utf8')
 if(s.split(needle).length!==2)throw Error('Review '+name)
 fs.writeFileSync(file,s.replace(needle,()=>value))
}
const toolbar='chrome/browser/ui/views/toolbar/toolbar_view.cc'
const [headers,code]=fs.readFileSync(path.join(__dirname,'translate.h'),'utf8').split('// KR_CLASS')
const js=fs.readFileSync(path.join(__dirname,'selection.js'),'utf8')
edit(toolbar,'#include "chrome/common/pref_names.h"',headers+'\n#include "chrome/common/pref_names.h"')
edit(toolbar,'class KrBoardRequest final',code.replace('KR_SELECTION_SCRIPT',()=>js)+'\nclass KrBoardRequest final')
edit(toolbar,'    auto* media = KrMedia::GetOrCreateForWebContents(tab);',`    KrTranslate::CreateForWebContents(tab);
    auto* media = KrMedia::GetOrCreateForWebContents(tab);`)
edit('chrome/browser/net/profile_network_context_service.cc','  registry->RegisterDictionaryPref("kr.audio_sites");',`  registry->RegisterDictionaryPref("kr.audio_sites");
  registry->RegisterStringPref("kr.target_language", "");
  registry->RegisterBooleanPref("kr.translate_fallback_enabled", true);`)
