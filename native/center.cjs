const fs=require('fs'),path=require('path')
const root=path.join(__dirname,'src')
function edit(name,changes){
 const file=path.join(root,name)
 let data=fs.readFileSync(file,'utf8')
 for(const [a,b] of changes){
  if(data.split(a).length!==2)throw Error('Review '+name+' '+a)
  data=data.replace(a,()=>b)
 }
 fs.writeFileSync(file,data)
}
const header='components/content_settings/browser/kr_document_protection.h'
fs.copyFileSync(path.join(__dirname,'protection.h'),path.join(root,header))
const inc='#include "'+header+'"'
edit('components/content_settings/browser/page_specific_content_settings.cc',[
 ['#include <algorithm>',inc+'\n#include <algorithm>'],
 ['  navigation_handle->SetContentSettings(std::move(content_settings));',`  if (navigation_handle->IsInMainFrame() && primary_url.SchemeIsHTTPOrHTTPS()) {
    navigation_handle->SetUserData(&KrPendingLevel::kKey,
        std::make_unique<KrPendingLevel>(content_settings->kr_privacy));
  }
  navigation_handle->SetContentSettings(std::move(content_settings));`],
 ['  if (WillNavigationCreateNewPageSpecificContentSettingsOnCommit(\n          navigation_handle)) {',`  if (auto* snapshot=static_cast<KrPendingLevel*>(
          navigation_handle->GetUserData(&KrPendingLevel::kKey))) {
    KrDocumentProtection::GetOrCreateForCurrentDocument(
        navigation_handle->GetRenderFrameHost())->applied=snapshot->level;
  }
  if (WillNavigationCreateNewPageSpecificContentSettingsOnCommit(
          navigation_handle)) {`]
])
edit('chrome/browser/ui/views/toolbar/toolbar_view.cc',[
 ['#include "chrome/common/pref_names.h"',inc+'\n#include "chrome/common/pref_names.h"'],
 ['  KrBoardRequest(content::WebContents* tab, int panel)','  KrBoardRequest(content::WebContents* tab, int panel, content::WeakDocumentPtr source)'],
 ['        panel_(panel) {}','        source_(source), panel_(panel) {}'],
 ['  int panel_ = 0;','  content::WeakDocumentPtr source_;\n  int panel_ = 0;'],
 ['        ui->CallJavascriptFunctionUnsafe("krOpenPanel", base::ValueView(panel_));',`        if (panel_==2 && source_.AsRenderFrameHostIfValid()) {
          content_settings::KrDocumentProtection::GetOrCreateForCurrentDocument(
              tab->GetPrimaryMainFrame())->source=source_;
        }
        ui->CallJavascriptFunctionUnsafe("krOpenPanel", base::ValueView(panel_));`],
 ['                if (window && chrome::IsCommandEnabled(window.get(), IDC_NEW_TAB)) {\n                  if (auto* tab = chrome::AddAndReturnTabAt(',`                if (window && chrome::IsCommandEnabled(window.get(), IDC_NEW_TAB)) {
                  auto* current=window->GetTabStripModel()->GetActiveWebContents();
                  auto origin=current ? current->GetPrimaryMainFrame()->GetWeakDocumentPtr() :
                                        content::WeakDocumentPtr();
                  if (auto* tab = chrome::AddAndReturnTabAt(`],
 ['KrBoardRequest::CreateForWebContents(tab, selected);','KrBoardRequest::CreateForWebContents(tab, selected, origin);']
])
edit('chrome/browser/ui/webui/new_tab_page_third_party/kr_network.cc',[
 ['#include "url/origin.h"',inc+`
#include "url/origin.h"
#include "content/public/browser/permission_controller.h"
#include "content/public/browser/permission_descriptor_util.h"
#include "third_party/blink/public/common/permissions/permission_utils.h"
#include "base/strings/string_util.h"
#include "net/base/ip_address.h"
#include "net/base/load_flags.h"
#include "net/traffic_annotation/network_traffic_annotation.h"
#include "services/network/public/cpp/simple_url_loader.h"
#include "services/network/public/cpp/shared_url_loader_factory.h"
#include "services/network/public/cpp/resource_request.h"`],
 ['parser_.reset(); history_tasks_', 'address_loader_.reset(); parser_.reset(); history_tasks_'],
 ['  void OnCommand(const base::ListValue& args) {',fs.readFileSync(path.join(__dirname,'center.h'),'utf8').replaceAll('\r\n','\n')+'\n  void OnCommand(const base::ListValue& args) {'],
 ['*op != "shield-read" && *op != "theme-read"', '*op != "shield-read" && *op != "theme-read" && *op != "protection"'],
 ['    if (*op=="privacy-read"',`    if (*op=="protection") return Protection(token,profile);
    if (*op=="public-ip") return CheckAddress(token,profile);
    if (*op=="privacy-read"`]
])
edit('chrome/browser/resources/kr/home.js',[
 [" const open=el('button',$('nav'),'VPN')",fs.readFileSync(path.join(__dirname,'center.js'),'utf8')+"\n const open=el('button',$('nav'),'VPN')"]
])
fs.appendFileSync(path.join(root,'components/content_settings/browser/page_specific_content_settings.cc'),`
namespace content_settings {
KrDocumentProtection::KrDocumentProtection(content::RenderFrameHost* frame)
    : DocumentUserData(frame) {}
KrDocumentProtection::~KrDocumentProtection() = default;
}  // namespace content_settings
`)
