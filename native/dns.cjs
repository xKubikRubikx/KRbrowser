const fs=require('fs'),path=require('path')
const file=path.join(__dirname,'src/chrome/browser/ui/webui/new_tab_page_third_party/kr_network.cc')
let code=fs.readFileSync(file,'utf8')
function patch(needle,value){
 if(code.split(needle).length!==2)throw Error('Review '+needle)
 code=code.replace(needle,()=>value)
}
patch('#include "url/origin.h"',`#include "url/origin.h"
#include "base/feature_list.h"
#include "chrome/browser/browser_process.h"
#include "chrome/browser/net/secure_dns_config.h"
#include "chrome/browser/net/system_network_context_manager.h"
#include "chrome/browser/net/stub_resolver_config_reader.h"
#include "net/dns/public/dns_over_https_server_config.h"
#include "net/dns/public/doh_provider_entry.h"`)
patch('  void OnCommand(const base::ListValue& args) {',fs.readFileSync(path.join(__dirname,'dns.h'),'utf8').replaceAll('\r\n','\n')+'\n  void OnCommand(const base::ListValue& args) {')
patch('    if (*op == "preview-html")',`    if (*op=="dns-get" || *op=="dns-set") return Dns(token,cmd,*op=="dns-set");
    if (*op == "preview-html")`)
fs.writeFileSync(file,code)
