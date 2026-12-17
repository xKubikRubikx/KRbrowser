const fs=require('fs'),path=require('path')
const staged=process.argv.includes('--stage')
const src=path.resolve(__dirname,'../src')
const root=staged?path.resolve(__dirname,'../../work/shield-check'):src
const net='services/network/',webui='chrome/browser/ui/webui/new_tab_page_third_party/'
function write(f,text){
 const file=path.join(root,f)
 fs.mkdirSync(path.dirname(file),{recursive:true})
 if(!fs.existsSync(file)||fs.readFileSync(file,'utf8')!==text)fs.writeFileSync(file,text)
}
const seen=new Set()
function change(f,a,b){
 const s=fs.readFileSync(path.join(seen.has(f)?root:src,f),'utf8')
 seen.add(f)
 if(s.includes(b)){write(f,s);return}
 if(s.split(a).length!==2)throw Error('Unexpected Chromium version at '+f+': '+a)
 write(f,s.replace(a,b))
}
for(const name of ['kr_matcher.cc','kr_matcher.h'])write(net+name,fs.readFileSync(path.join(__dirname,name),'utf8').replaceAll('\r\n','\n'))
require('./compile.cjs')(path.join(root,net))
change(net+'BUILD.gn','    "network_context.cc",',`    "kr_domains.inc",
    "kr_matcher.cc",
    "kr_matcher.h",
    "network_context.cc",`)
const mojom=net+'public/mojom/network_context.mojom'
change(mojom,'      device_bound_sessions_network_observer;','      device_bound_sessions_network_observer;\n\n  // Populated by KRbrowser only for browser profiles.\n  string? kr_rules;')
change(mojom,'  Clone(pending_receiver<NetworkContext> receiver);',`  Clone(pending_receiver<NetworkContext> receiver);

  [AllowedContext=sandbox.mojom.Context.kBrowser]
  SetKrRules(string rules) => (bool accepted);
  [AllowedContext=sandbox.mojom.Context.kBrowser]
  GetKrCounts() => (int32 ads, int32 trackers, int32 custom);
`)
change(net+'test/test_network_context.h','  void SetBlockTrustTokens(bool block) override {}',`  void SetKrRules(const std::string&, SetKrRulesCallback done) override {
    std::move(done).Run(false);
  }
  void GetKrCounts(GetKrCountsCallback done) override {
    std::move(done).Run(0, 0, 0);
  }
  void SetBlockTrustTokens(bool block) override {}`)
const hdr=net+'network_context.h',impl=net+'network_context.cc'
change(hdr,'class NetworkServiceNetworkDelegate;\nclass P2PSocketManager;',`class NetworkServiceNetworkDelegate;
class KrMatcher;
class P2PSocketManager;`)
change(hdr,'  void SetBlockTrustTokens(bool block) override;',`  void SetKrRules(const std::string& rules, SetKrRulesCallback done) override;
  void GetKrCounts(GetKrCountsCallback done) override;
  bool ShouldBlockKr(const GURL& page, const GURL& destination);
  void SetBlockTrustTokens(bool block) override;`)
change(hdr,'  bool block_trust_tokens_ = false;',`  bool block_trust_tokens_ = false;
  std::unique_ptr<KrMatcher> kr_matcher_;
  int32_t kr_ads_ = 0;
  int32_t kr_trackers_ = 0;
  int32_t kr_custom_ = 0;`)
change(impl,'#include "services/network/network_context.h"',`#include "services/network/network_context.h"
#include "services/network/kr_matcher.h"
#include "net/base/registry_controlled_domains/registry_controlled_domain.h"`)
change(impl,'  SetBlockTrustTokens(params_->block_trust_tokens);',`  if (params_->kr_rules) {
    kr_matcher_ = std::make_unique<KrMatcher>();
    kr_matcher_->Configure(*params_->kr_rules);
  }
  SetBlockTrustTokens(params_->block_trust_tokens);`)
change(impl,'void NetworkContext::SetBlockTrustTokens(bool block) {',`void NetworkContext::SetKrRules(const std::string& rules, SetKrRulesCallback done) {
  std::move(done).Run(kr_matcher_ && kr_matcher_->Configure(rules));
}

void NetworkContext::GetKrCounts(GetKrCountsCallback done) {
  std::move(done).Run(kr_ads_, kr_trackers_, kr_custom_);
}

bool NetworkContext::ShouldBlockKr(const GURL& page, const GURL& destination) {
  if (!kr_matcher_ || !page.SchemeIsHTTPOrHTTPS() ||
      !destination.SchemeIsHTTPOrHTTPS()) {
    return false;
  }
  const bool third_party = !net::registry_controlled_domains::SameDomainOrHost(
      page, destination, net::registry_controlled_domains::INCLUDE_PRIVATE_REGISTRIES);
  const auto decision = kr_matcher_->Evaluate(page.host(), destination.host(), third_party);
  int32_t* count = nullptr;
  switch (decision) {
    case KrMatcher::Decision::kAllow:
      return false;
    case KrMatcher::Decision::kAd:
      count = &kr_ads_;
      break;
    case KrMatcher::Decision::kTracker:
      count = &kr_trackers_;
      break;
    case KrMatcher::Decision::kCustom:
      count = &kr_custom_;
      break;
  }
  if (*count < INT32_MAX) {
    ++*count;
  }
  return true;
}

void NetworkContext::SetBlockTrustTokens(bool block) {`)
change(net+'network_service_network_delegate.cc','  MaybeTruncateReferrer(request, *effective_url);',`  if (loader && effective_url->SchemeIsHTTPOrHTTPS()) {
    const auto& isolation = request->isolation_info();
    const auto& top = isolation.top_frame_origin();
    if (isolation.IsMainFrameRequest()) {
      if (request->url_chain().size() > 1 &&
          network_context_->ShouldBlockKr(request->original_url(), *effective_url)) {
        return net::ERR_BLOCKED_BY_CLIENT;
      }
    } else if (top && !top->opaque() &&
               network_context_->ShouldBlockKr(top->GetURL(), *effective_url)) {
      return net::ERR_BLOCKED_BY_CLIENT;
    }
  }
  MaybeTruncateReferrer(request, *effective_url);`)
const service='chrome/browser/net/profile_network_context_service.cc'
change(service,'  registry->RegisterBooleanPref(prefs::kQuicAllowed, true);',`  registry->RegisterStringPref("kr.filter_rules", "");
  registry->RegisterBooleanPref(prefs::kQuicAllowed, true);`)
change(service,'  network_context_params->enable_referrers = enable_referrers_.GetValue();',`  network_context_params->enable_referrers = enable_referrers_.GetValue();
  if (profile_->IsRegularProfile() || profile_->IsIncognitoProfile()) {
    network_context_params->kr_rules = profile_->GetPrefs()->GetString("kr.filter_rules");
  }`)
console.log('Network filter files prepared at',root)
const binding=webui+'kr_network.cc'
const reg=fs.readFileSync(path.resolve(__dirname,'../kr_network.cc'),'utf8').replaceAll('\r\n','\n')
write(webui+'kr_network.h',fs.readFileSync(path.resolve(__dirname,'../kr_network.h'),'utf8'))
write(binding,reg)
seen.add(binding)
change(binding,'  void OnCommand(const base::ListValue& args) {',fs.readFileSync(path.join(__dirname,'handler.inc'),'utf8').replaceAll('\r\n','\n')+'\n  void OnCommand(const base::ListValue& args) {')
change(binding,'*op != "status" && *op != "list"','*op != "status" && *op != "list" && *op != "shield-read"')
change(binding,'    if (!profile->GetUserData(&kSessionKey)) {',`    if (*op == "shield-read") {
      ReadShield(token, profile);
      return;
    }
    if (*op == "shield-save") {
      SaveShield(token, profile, cmd);
      return;
    }
    if (!profile->GetUserData(&kSessionKey)) {`)
const resource='chrome/browser/resources/kr/'
const networkBase=staged?path.resolve(__dirname,'../../work/network-check'):src
for(const file of ['home.html','home.js','ui.css','32.png']){
 const target=resource+file
 const f=path.join(networkBase,target)
 if(!fs.existsSync(f))throw Error('Apply network.cjs first')
 if(file==='home.js'){
  const content=fs.readFileSync(f,'utf8')
  const marker=" const open=el('button',$('nav'),'VPN')"
  if(!content.includes(marker))throw Error('Missing network controls')
  write(target,content.includes('const shieldButton=')?content:content.replace(marker,fs.readFileSync(path.join(__dirname,'shield.js'),'utf8')+'\n'+marker))
 }else if(file==='ui.css'){
  const styles=fs.readFileSync(f,'utf8').split('/* KR_SHIELD */')[0]
  write(target,styles.trimEnd()+'\n/* KR_SHIELD */\n'+`#krShield{width:min(500px,96%);max-height:92vh;overflow:auto}
#krShield textarea{display:block;width:100%;border:none;resize:vertical;background:#10151b;color:#d9e6ef;border-radius:14px;padding:12px;margin-top:6px}
#krShield input{float:right;width:auto;accent-color:var(--ice)}
#krShield p{color:var(--ice)}
#krShield label{margin-top:20px}
#krShield footer{position:sticky;bottom:-26px;background:#1b2028;padding:12px 0}
`)
 }else if(staged){write(target,fs.readFileSync(f))}
}

const snippet=name=>fs.readFileSync(path.join(__dirname,name),'utf8').replaceAll('\r\n','\n').trimEnd()
const toolbar='chrome/browser/ui/views/toolbar/'
const common='#include "services/network/public/cpp/kr_rules.h"'
write(net+'public/cpp/kr_rules.h',snippet('kr_rules.h')+'\n')
change(net+'public/cpp/BUILD.gn','    "url_util.h",','    "kr_rules.h",\n    "url_util.h",')
change(service,'  pref_change_registrar_.Init(profile_prefs);',snippet('propagate.inc'))
change(binding,'#include "base/values.h"',common+'\n#include "base/values.h"')
change(toolbar+'toolbar_view.cc','#include "base/values.h"',common+'\n#include "base/values.h"')
change(toolbar+'toolbar_view.cc','  struct Action {',snippet('toolbar.inc')+'\n  struct Action {')
change(toolbar+'BUILD.gn','    "//chrome/browser/profiles:profile_manager",','    "//services/network/public/cpp",\n    "//chrome/browser/profiles:profile_manager",')
require('./cosmetic.cjs')({write,change,snippet})
change('chrome/browser/actor/execution_engine_unittest.cc',
       '  void RequestReloadImageForContextNode() override {}',
       '  void SetKrCosmeticFiltering(const blink::DocumentToken&, bool, int32_t, int32_t) override {}\n  void RequestReloadImageForContextNode() override {}')

require('../theme/apply.cjs')({write,change,seen,root})
