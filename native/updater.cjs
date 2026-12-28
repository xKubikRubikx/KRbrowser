const fs=require('fs'),path=require('path')
const root=path.join(__dirname,'src')
const krVersion=fs.readFileSync(path.join(__dirname,'../VERSION'),'utf8').trim()
const pubKeyHeader=fs.readFileSync(path.join(__dirname,'updater_pubkey.h'),'utf8').replaceAll('\r\n','\n').trim()

function edit(name,changes){
 const file=path.join(root,name)
 let data=fs.readFileSync(file,'utf8')
 for(const [a,b] of changes){
  if(data.split(a).length!==2)throw Error('Review '+name+' '+a)
  data=data.replace(a,()=>b)
 }
 fs.writeFileSync(file,data)
}

edit('chrome/browser/net/profile_network_context_service.cc',[
 ['  registry->RegisterDictionaryPref("kr.video_translate");',
  '  registry->RegisterDictionaryPref("kr.video_translate");\n  registry->RegisterStringPref("kr.ui_lang", "auto");\n  registry->RegisterStringPref("kr.smart_layout", "auto");\n  registry->RegisterStringPref("kr.selection_translate", "smart");\n  registry->RegisterStringPref("kr.update_manifest", "https://github.com/xKubikRubikx/KRbrowser/releases/latest/download/update-manifest.json");\n  registry->RegisterBooleanPref("kr.update_auto_check", true);\n  registry->RegisterStringPref("kr.update_available_version", "");\n  registry->RegisterStringPref("kr.update_available_url", "");\n  registry->RegisterDoublePref("kr.update_last_check", 0.0);']
])

edit('chrome/browser/ui/webui/new_tab_page_third_party/BUILD.gn',[
 ['    "//components/prefs",',
  '    "//components/prefs",\n    "//crypto",']
])

const updaterCode=fs.readFileSync(path.join(__dirname,'updater.h'),'utf8')
 .replaceAll('\r\n','\n')
 .replace('// KR_UPDATE_PUBKEY_DATA',()=>pubKeyHeader)
 .replaceAll('__KR_VERSION__',krVersion)

const tbPubKeyHeader=pubKeyHeader.replace('kKrUpdatePubKeyDer','kKrTbUpdatePubKeyDer')
const tbUpdateCode=fs.readFileSync(path.join(__dirname,'toolbar_update.h'),'utf8')
 .replaceAll('\r\n','\n')
 .replace('// KR_TB_UPDATE_PUBKEY_DATA',()=>tbPubKeyHeader)
 .replaceAll('__KR_VERSION__',krVersion)

edit('chrome/browser/ui/views/toolbar/BUILD.gn',[
 ['    "//components/apps/link_capturing",\n    "//components/bookmarks/browser",\n    "//components/prefs",',
  '    "//components/apps/link_capturing",\n    "//components/bookmarks/browser",\n    "//components/prefs",\n    "//crypto",']
])

edit('chrome/browser/ui/views/toolbar/toolbar_view.cc',[
 ['#include "chrome/browser/ui/views/toolbar/toolbar_view.h"',
  '#include "chrome/browser/ui/views/toolbar/toolbar_view.h"\n#include "base/base64.h"\n#include "base/files/file_enumerator.h"\n#include "base/files/file_util.h"\n#include "crypto/keypair.h"\n#include "crypto/sign.h"'],
 ['void ToolbarView::RefreshKrMedia() {',
  tbUpdateCode+'\nvoid ToolbarView::RefreshKrMedia() {'],
 ['  kr_button_ = AddChildView(std::make_unique<views::LabelButton>(',
  '  if (!browser_->GetProfile()->IsOffTheRecord() && !browser_->GetProfile()->IsChild()) {\n    AddChildView(std::make_unique<KrUpdatePillButton>(browser_));\n  }\n  kr_button_ = AddChildView(std::make_unique<views::LabelButton>(']
])

edit('chrome/browser/ui/webui/new_tab_page_third_party/kr_network.cc',[
 ['#include "base/values.h"',
  '#include "base/base64.h"\n#include "base/files/file.h"\n#include "base/files/file_util.h"\n#include "base/path_service.h"\n#include "base/process/launch.h"\n#include "base/strings/string_number_conversions.h"\n#include "base/uuid.h"\n#include "base/values.h"\n#include "base/win/registry.h"\n#include "chrome/browser/lifetime/application_lifetime.h"\n#include "crypto/hash.h"\n#include "crypto/keypair.h"\n#include "crypto/sign.h"\n#include "services/network/public/mojom/url_response_head.mojom.h"'],
 ['address_loader_.reset(); parser_.reset(); history_tasks_',
  'update_file_loader_.reset(); update_loader_.reset(); address_loader_.reset(); parser_.reset(); history_tasks_'],
 ['  void OnCommand(const base::ListValue& args) {',
  updaterCode+'\n  void OnCommand(const base::ListValue& args) {'],
 ['*op != "vot-read"', '*op != "vot-read" && *op != "update-read" && *op != "update-auto-check"'],
 ['    if (*op=="vot-read" || *op=="vot-set") return VotPrefs(token,profile,cmd,*op=="vot-set");',
  '    if (*op=="update-read" || *op=="update-set") return UpdatePrefs(token,profile,cmd,*op=="update-set");\n    if (*op=="update-check" || *op=="update-auto-check") return CheckUpdate(token,profile,*op=="update-auto-check");\n    if (*op=="update-install") return InstallUpdate(token,profile);\n    if (*op=="vot-read" || *op=="vot-set") return VotPrefs(token,profile,cmd,*op=="vot-set");']
])

edit('chrome/browser/resources/kr/home.js',[
 [" const open=el('button',$('nav'),'VPN')",
  fs.readFileSync(path.join(__dirname,'updater.js'),'utf8')+"\n const open=el('button',$('nav'),'VPN')"]
])

fs.appendFileSync(path.join(root,'chrome/browser/resources/kr/ui.css'),`
/* KR_UPDATER */
#krUpdateDlg{width:min(520px,96%);max-height:92vh;overflow:auto}
#krUpdateDlg p{color:#d9e6ef;font-size:14px;margin:8px 0}
#krUpdateDlg small{color:#a7b6c4;display:block;line-height:1.45;margin-bottom:10px}
#krUpdateDlg label{display:block;margin-top:12px}
#krUpdateDlg input{display:block;width:100%;margin-top:6px;background:#10151b;color:#d9e6ef;border:1px solid #ffffff16;border-radius:12px;padding:9px 11px;font:inherit}
#krUpdateDlg .row{margin-top:12px}
#krUpdateDlg footer{position:sticky;bottom:-26px;background:#1b2028;padding:12px 0;margin-top:14px}
`)
