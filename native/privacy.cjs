const fs=require('fs'),path=require('path')
const root=path.join(__dirname,'src')
const blink='third_party/blink/',render=blink+'renderer/'
function patch(name,changes,includes=''){
 const f=path.join(root,name)
 let s=fs.readFileSync(f,'utf8')
 for(const [a,b] of changes){
  if(s.split(a).length!==2)throw Error('Review '+name+' '+a)
  s=s.replace(a,()=>b)
 }
 if(includes){
  const pos=s.indexOf('namespace blink {')
  if(pos<0)throw Error(name)
  s=s.slice(0,pos)+'#include "third_party/blink/renderer/core/frame/kr_privacy.h"\n'+(includes===true?'':includes)+'\n'+s.slice(pos)
 }
 fs.writeFileSync(f,s)
}
fs.mkdirSync(path.join(root,render,'core/frame'),{recursive:true})
fs.copyFileSync(path.join(__dirname,'kr_privacy.h'),path.join(root,render,'core/frame/kr_privacy.h'))
patch(blink+'public/mojom/navigation/renderer_content_settings.mojom',[
 ['  bool allow_controlled_frame;','  bool allow_controlled_frame;\n  uint8 kr_privacy = 0;']
])
patch(blink+'common/navigation/navigation_params.cc',[
 ['/*allow_controlled_frame=*/false);','/*allow_controlled_frame=*/false, /*kr_privacy=*/uint8_t{0});']
])
patch('components/content_settings/browser/BUILD.gn',[
 ['    "//components/prefs",','    "//components/prefs",\n    "//components/user_prefs",']
])
patch('components/content_settings/browser/page_specific_content_settings.cc',[
 ['#include <algorithm>',`#include <algorithm>
#include "components/prefs/pref_service.h"
#include "components/user_prefs/user_prefs.h"
#include "content/public/browser/browser_context.h"`],
 ['  navigation_handle->SetContentSettings(std::move(content_settings));',`  auto* kr_context = rfh->GetBrowserContext();
  if (primary_url.SchemeIsHTTPOrHTTPS() &&
      user_prefs::UserPrefs::IsInitialized(kr_context)) {
    auto* preferences = user_prefs::UserPrefs::Get(kr_context);
    if (preferences && preferences->FindPreference("kr.privacy")) {
      const auto& ruleset = preferences->GetDict("kr.privacy");
      int level = ruleset.FindInt("default").value_or(1);
      if (auto* sites = ruleset.FindDict("sites")) {
        auto host = primary_url.host();
        if (host.ends_with('.')) host.remove_suffix(1);
        level = sites->FindInt(host).value_or(level);
      }
      content_settings->kr_privacy = static_cast<uint8_t>(std::clamp(level,0,2));
    }
  }
  navigation_handle->SetContentSettings(std::move(content_settings));`]
])
patch('chrome/browser/net/profile_network_context_service.cc',[
 ['  registry->RegisterDictionaryPref("kr.audio_sites");','  registry->RegisterDictionaryPref("kr.audio_sites");\n  registry->RegisterDictionaryPref("kr.privacy");']
])
patch(render+'modules/webgl/webgl_debug_renderer_info.cc',[
 ['bool WebGLDebugRendererInfo::Supported(WebGLRenderingContextBase*) {\n  return true;',`bool WebGLDebugRendererInfo::Supported(WebGLRenderingContextBase* context) {
  return context && context->Host() &&
      KrPrivacyLevel(context->Host()->GetTopExecutionContext()) == 0;`]
],`#include "third_party/blink/renderer/modules/webgl/webgl_rendering_context_base.h"
#include "third_party/blink/renderer/core/html/canvas/canvas_rendering_context_host.h"
`)
patch(render+'modules/webgl/webgl_rendering_context_base.cc',[
 ['  if ((context_type == Platform::kWebGL1ContextType &&\n       !host->IsWebGL1Enabled()) ||',`  if (KrPrivacyLevel(host->GetTopExecutionContext()) == 2 ||
      (context_type == Platform::kWebGL1ContextType &&
       !host->IsWebGL1Enabled()) ||`]
],true)
patch(render+'core/html/canvas/html_canvas_element.cc',[
 ['bool HTMLCanvasElement::OriginClean() const {','bool HTMLCanvasElement::OriginClean() const {\n  if (KrPrivacyLevel(GetExecutionContext()) == 2) return false;']
],true)
patch(render+'core/offscreencanvas/offscreen_canvas.cc',[
 ['bool OffscreenCanvas::OriginClean() const {','bool OffscreenCanvas::OriginClean() const {\n  if (KrPrivacyLevel(GetExecutionContext()) == 2) return false;']
],true)
patch(render+'core/frame/navigator_ua_data.cc',[
 ['bool AllowedToCollectHighEntropyValues(ExecutionContext* execution_context) {',`bool AllowedToCollectHighEntropyValues(ExecutionContext* execution_context) {
  if (KrPrivacyLevel(execution_context) >= 1) return false;`]
],true)
patch(render+'modules/webaudio/offline_audio_context.cc',[
 ['  // FIXME: add support for workers.',`  if (KrPrivacyLevel(context) == 2) {
    exception_state.ThrowDOMException(DOMExceptionCode::kNotAllowedError,
                                      "Offline audio is disabled by privacy settings.");
    return nullptr;
  }
  // FIXME: add support for workers.`]
],true)
patch(render+'modules/webgpu/gpu.cc',[
 ['  RequestAdapterImpl(script_state, options, resolver);',`  if (KrPrivacyLevel(execution_context) == 2) {
    resolver->Resolve(nullptr);
    return promise;
  }
  RequestAdapterImpl(script_state, options, resolver);`]
],true)
patch(render+'modules/peerconnection/rtc_peer_connection.cc',[
 ['  // Count number of PeerConnections that could potentially be impacted by CSP',`  if (KrPrivacyLevel(context) == 2) {
    exception_state.ThrowDOMException(DOMExceptionCode::kNotAllowedError,
                                      "Peer connections are disabled by privacy settings.");
    return nullptr;
  }
  // Count number of PeerConnections that could potentially be impacted by CSP`]
],true)
patch('chrome/browser/ui/webui/new_tab_page_third_party/kr_network.cc',[
 ['    if (*op=="dns-get"',`    if (*op=="privacy-read" || *op=="privacy-set") {
      auto* preferences=profile->GetPrefs();
      const auto& old=preferences->GetDict("kr.privacy");
      if (*op=="privacy-set") {
        const auto* prior=cmd.FindDict("prior");
        const auto level=cmd.FindInt("level").value_or(-1);
        if (!prior || old!=*prior || level<0 || level>2 ||
            !preferences->FindPreference("kr.privacy")->IsUserModifiable())
          return Reply(token,Error("conflict"));
        auto next=old.Clone();
        next.Set("default",level);
        if (auto* reset=cmd.FindList("reset")) {
          for (const auto& entry:*reset) {
            if (entry.is_string()) next.EnsureDict("sites")->Remove(entry.GetString());
          }
        }
        preferences->SetDict("kr.privacy",std::move(next));
      }
      base::DictValue response;
      response.Set("ok",true);
      response.Set("privacy",preferences->GetDict("kr.privacy").Clone());
      return Reply(token,std::move(response));
    }
    if (*op=="dns-get"`]
])
patch('chrome/browser/ui/views/toolbar/toolbar_view.cc',[
 ['  if (auto* panel = SidePanelUI::From(browser_)) {',`  if (active && active->GetLastCommittedURL().SchemeIsHTTPOrHTTPS()) {
    auto host=std::string(active->GetLastCommittedURL().host());
    if (host.ends_with('.')) host.pop_back();
    auto* settings=browser_->GetProfile()->GetPrefs();
    const auto& options=settings->GetDict("kr.privacy");
    const int standard=std::clamp(options.FindInt("default").value_or(1),0,2);
    const auto* overrides=options.FindDict("sites");
    const auto specific=overrides ? overrides->FindInt(host) : std::nullopt;
    const int level=std::clamp(specific.value_or(standard),0,2);
    constexpr std::array<const char16_t*,3> levels={u"Обычный",u"Приватный",u"Строгий"};
    constexpr std::array<const char16_t*,3> english={u"Normal",u"Private",u"Strict"};
    auto title=std::u16string(ru ? u"Защита сайта · " : u"Site privacy · ")+
        (ru?levels[level]:english[level])+(specific?u" •":u"");
    auto* privacy=list->AddChildView(std::make_unique<views::LabelButton>(
        base::BindRepeating([](base::WeakPtr<ToolbarView> owner,content::WeakDocumentPtr doc,
                               std::string site,int choice) {
          if (!owner || !owner->kr_widget_ || !owner->GetWebContents() ||
              owner->GetWebContents()->GetPrimaryMainFrame()!=doc.AsRenderFrameHostIfValid()) return;
          auto* prefs=owner->browser_->GetProfile()->GetPrefs();
          if (!prefs->FindPreference("kr.privacy")->IsUserModifiable()) return;
          auto next=prefs->GetDict("kr.privacy").Clone();
          if (choice==next.FindInt("default").value_or(1)) next.EnsureDict("sites")->Remove(site);
          else next.EnsureDict("sites")->Set(site,choice);
          prefs->SetDict("kr.privacy",std::move(next));
          if (owner && owner->kr_widget_) owner->kr_widget_->Close();
        },kr_weak_.GetWeakPtr(),active->GetPrimaryMainFrame()->GetWeakDocumentPtr(),host,(level+1)%3),
        title));
    privacy->SetMinSize(gfx::Size(250,34));
    privacy->SetHorizontalAlignment(gfx::ALIGN_CENTER);
    privacy->SetEnabledTextColors(SK_ColorWHITE);
    privacy->SetBackground(views::CreateRoundedRectBackground(SkColorSetRGB(42,55,68),16));
    privacy->SetTooltipText(base::UTF8ToUTF16(host)+(ru?u" · Сменить режим. Обнови страницу для применения.":u" · Change mode and reload to apply."));
  }
  if (auto* panel = SidePanelUI::From(browser_)) {`]
])
patch(render+'core/workers/global_scope_creation_params.h',[
 ['  bool is_default_world_of_isolate = false;','  int kr_privacy = 0;\n  bool is_default_world_of_isolate = false;']
])
patch(render+'core/workers/dedicated_worker.cc',[
 ['  params->dedicated_worker_start_time = start_time_;',`  params->kr_privacy = KrPrivacyLevel(execution_context);
  params->dedicated_worker_start_time = start_time_;`]
],true)
patch(render+'core/workers/worker_global_scope.cc',[
 ['  // Workers should always maintain the default world of an isolate.',`  if (creation_params->kr_privacy) {
    Supplement<ExecutionContext>::ProvideTo(*this,
        MakeGarbageCollected<KrWorkerPrivacy>(*this, creation_params->kr_privacy));
  }
  // Workers should always maintain the default world of an isolate.`]
],true)
patch(render+'core/execution_context/navigator_base.h',[
 ['  unsigned int hardwareConcurrency() const override;',`  unsigned int hardwareConcurrency() const override;
  float deviceMemory() const;`]
])
patch(render+'core/execution_context/navigator_base.cc',[
 ['  return hardware_concurrency;',`  const int privacy=KrPrivacyLevel(GetExecutionContext());
  if (!privacy) return hardware_concurrency;
  const unsigned cap=privacy==2?4u:8u;
  return std::min(cap,hardware_concurrency);`],
 ['ExecutionContext* NavigatorBase::GetUAExecutionContext() const {',`float NavigatorBase::deviceMemory() const {
  const auto memory=NavigatorDeviceMemory::deviceMemory();
  const int privacy=KrPrivacyLevel(GetExecutionContext());
  return privacy ? std::min(memory,privacy==2?2.0f:4.0f) : memory;
}

ExecutionContext* NavigatorBase::GetUAExecutionContext() const {`]
],true)
patch(render+'core/loader/frame_fetch_context.cc',[
 ['  const ClientHintsPreferences& hints_preferences = GetClientHintsPreferences();',`  const ClientHintsPreferences minimal_hints;
  const ClientHintsPreferences& hints_preferences =
      KrPrivacyLevel(document_->GetExecutionContext()) ? minimal_hints : GetClientHintsPreferences();`]
],true)
patch('components/client_hints/browser/client_hints.cc',[
 ['#include "components/client_hints/browser/client_hints.h"',`#include "components/client_hints/browser/client_hints.h"
#include "components/prefs/pref_service.h"`],
 ['  client_hints::GetAllowedClientHints(',`  if (pref_service_ && pref_service_->FindPreference("kr.privacy") && url.SchemeIsHTTPOrHTTPS()) {
    const auto& settings=pref_service_->GetDict("kr.privacy");
    int level=settings.FindInt("default").value_or(1);
    auto host=url.host();
    if (host.ends_with('.')) host.remove_suffix(1);
    if (const auto* sites=settings.FindDict("sites")) level=sites->FindInt(host).value_or(level);
    if (level>0) return;
  }
  client_hints::GetAllowedClientHints(`]
])
patch(render+'core/frame/screen.cc',[
 ['  gfx::Rect rect = available ? screen_info.available_rect : screen_info.rect;',`  if (KrPrivacyLevel(DomWindow())==2) {
    return gfx::Rect(KrScreenDimension(screen_info.rect.width(),200),
                     KrScreenDimension(screen_info.rect.height(),100));
  }
  gfx::Rect rect = available ? screen_info.available_rect : screen_info.rect;`],
 ['bool Screen::isExtended() const {','bool Screen::isExtended() const {\n  if (KrPrivacyLevel(DomWindow())==2) return false;']
],true)
patch(render+'core/css/media_values.cc',[
 ['  int device_width = screen_info.rect.width();',`  int device_width = screen_info.rect.width();
  if (KrPrivacyLevel(frame->DomWindow())==2) return KrScreenDimension(device_width,200);`],
 ['  int device_height = screen_info.rect.height();',`  int device_height = screen_info.rect.height();
  if (KrPrivacyLevel(frame->DomWindow())==2) return KrScreenDimension(device_height,100);`]
],true)
