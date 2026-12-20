// Profile settings and browser-only audio service IPC. Per-stream gain is
// applied to PCM after the renderer, before loopback and level monitoring.
const fs=require('fs'),path=require('path')
const root=path.join(__dirname,'src')
function edit(file,from,to){
 const p=path.join(root,file),s=fs.readFileSync(p,'utf8')
 if(s.split(from).length!==2)throw Error('Review '+file+': '+from)
 fs.writeFileSync(p,s.replace(from,()=>to))
}
function before(file,anchor,addition){edit(file,anchor,addition+'\n'+anchor)}
const src='services/audio/',service=src+'service.',factory=src+'stream_factory.',ctrl=src+'output_controller.'
const ipc=src+'public/mojom/audio_service.mojom'
before(ipc,'import "sandbox/policy/mojom/context.mojom";','import "mojo/public/mojom/base/unguessable_token.mojom";')
before(ipc,'  // Binds a SystemInfo interface receiver.',`  // Gain for WebContents audio outputs only. Renderers cannot bind AudioService.
  [AllowedContext=sandbox.mojom.Context.kBrowser]
  SetKrTabGain(mojo_base.mojom.UnguessableToken group, uint32 percent);
`)
before(service+'h','  // mojom::AudioService implementation:',`  void EnsureStreamFactory();
  void SetKrTabGain(const base::UnguessableToken& group, uint32_t percent) override;`)
before(src+'test/fake_audio_service.h','  // mojom::AudioService implementation:',`  void SetKrTabGain(const base::UnguessableToken&, uint32_t) override {}`)
const old=fs.readFileSync(path.join(root,service+'cc'),'utf8')
const begin=old.indexOf('  if (!stream_factory_) {'),end=old.indexOf('  stream_factory_->Bind(',begin)
if(begin<0||end<begin)throw Error('Audio service changed')
const creation=old.slice(begin,end)
edit(service+'cc',creation,'  EnsureStreamFactory();\n')
before(service+'cc','void Service::BindStreamFactory(',`void Service::EnsureStreamFactory() {
  DCHECK_CALLED_ON_VALID_THREAD(thread_checker_);
${creation}}

void Service::SetKrTabGain(const base::UnguessableToken& group, uint32_t percent) {
  DCHECK_CALLED_ON_VALID_THREAD(thread_checker_);
  if (group.is_empty() || percent > 200) {
    return;
  }
  EnsureStreamFactory();
  stream_factory_->SetKrTabGain(group, percent);
}
`)
before(factory+'h','#include "base/containers/flat_set.h"','#include "base/containers/flat_map.h"\n#include "base/unguessable_token.h"')
before(factory+'h','  // StreamFactory implementation.',`  void SetKrTabGain(const base::UnguessableToken& group, uint32_t percent);
`)
before(factory+'h','  OutputStreamSet output_streams_;',`  base::flat_map<base::UnguessableToken, uint32_t> kr_gains_;`)
before(factory+'cc','void StreamFactory::CreateOutputStreamInternal(',`void StreamFactory::SetKrTabGain(const base::UnguessableToken& group,
                                 uint32_t percent) {
  DCHECK_CALLED_ON_VALID_SEQUENCE(owning_sequence_);
  if (percent == 100) {
    kr_gains_.erase(group);
  } else {
    kr_gains_[group] = percent;
  }
  for (auto& output : output_streams_) {
    output->SetKrTabGain(group, percent);
  }
}
`)
edit(factory+'cc','  output_streams_.insert(std::make_unique<OutputStream>(', '  auto output = std::make_unique<OutputStream>(')
edit(factory+'cc','      device_id_or_group_id, params, &coordinator_, group_id));',`      device_id_or_group_id, params, &coordinator_, group_id);
  if (const auto it = kr_gains_.find(group_id); it != kr_gains_.end()) {
    output->SetKrTabGain(group_id, it->second);
  }
  output_streams_.insert(std::move(output));`)
before(src+'output_stream.h','  void SetVolume(double volume) final;',`  void SetKrTabGain(const base::UnguessableToken& group, uint32_t percent) {
    if (loopback_group_id_ == group) {
      controller_.SetKrGain(percent);
    }
  }`)
before(ctrl+'h','#include <memory>','#include <atomic>')
before(ctrl+'h','  void SetVolume(double volume);',`  void SetKrGain(uint32_t percent) {
    kr_gain_.store(percent, std::memory_order_relaxed);
  }`)
before(ctrl+'h','  double volume_;',`  std::atomic<uint32_t> kr_gain_{100};
  // Accessed only by the serial audio callback.
  float kr_last_gain_ = 1.0f;`)
before(ctrl+'cc','#include "media/base/audio_timestamp_helper.h"','#include "media/base/audio_bus.h"')
const gain=fs.readFileSync(path.join(__dirname,'gain.h'),'utf8').replaceAll('\r\n','\n')
before(ctrl+'cc','namespace audio {',gain)
before(ctrl+'cc','  const base::TimeTicks reference_time = delay_timestamp + delay;',`  if (received_data && !dest->is_bitstream_format()) {
    KrApplyPcmGain(*dest, kr_gain_.load(std::memory_order_relaxed), kr_last_gain_);
  }
`)
before('chrome/browser/net/profile_network_context_service.cc','  registry->RegisterDictionaryPref("kr.appearance");','  registry->RegisterDictionaryPref("kr.audio_sites");')
const media='chrome/browser/ui/tabs/kr_media.'
before(media+'h','  void OpenStream(const Item& item);',`  int gain() const { return gain_; }
  int previous_gain() const { return previous_gain_; }
  void ChangeGain(int percent);
  void OnAudioStateChanged(bool audible) override;
  void WebContentsDestroyed() override;`)
before(media+'h','  std::string state_;',`  int gain_ = 100;
  int previous_gain_ = 100;
  void RestoreGain();`)
before(media+'cc','#include "content/public/browser/page.h"',`#include "chrome/browser/profiles/profile.h"
#include "components/prefs/pref_service.h"
#include "content/public/browser/audio_service.h"`)
before(media+'cc','  items_.clear();','  RestoreGain();')
before(media+'cc','void KrMedia::RenderFrameDeleted(content::RenderFrameHost* deleted) {',`void KrMedia::ChangeGain(int percent) {
  if (!web_contents() || percent < 0 || percent > 200) {
    return;
  }
  const auto& origin = web_contents()->GetPrimaryMainFrame()->GetLastCommittedOrigin();
  if (origin.opaque() || !origin.GetURL().SchemeIsHTTPOrHTTPS()) {
    return;
  }
  gain_ = percent;
  if (gain_ > 0) {
    previous_gain_ = gain_;
  }
  content::GetAudioService().SetKrTabGain(web_contents()->GetAudioGroupId(), gain_);
  auto* profile = Profile::FromBrowserContext(web_contents()->GetBrowserContext());
  if (!profile->IsRegularProfile() || profile->IsOffTheRecord()) {
    return;
  }
  auto* prefs = profile->GetPrefs();
  auto sites = prefs->GetDict("kr.audio_sites").Clone();
  if (gain_ == 100) {
    sites.Remove(origin.Serialize());
  } else {
    sites.Set(origin.Serialize(), gain_);
  }
  prefs->SetDict("kr.audio_sites", std::move(sites));
}

void KrMedia::RestoreGain() {
  const auto& origin = web_contents()->GetPrimaryMainFrame()->GetLastCommittedOrigin();
  auto* profile = Profile::FromBrowserContext(web_contents()->GetBrowserContext());
  int next = 100;
  if (!origin.opaque() && origin.GetURL().SchemeIsHTTPOrHTTPS() &&
      profile->IsRegularProfile() && !profile->IsOffTheRecord()) {
    const auto& sites = profile->GetPrefs()->GetDict("kr.audio_sites");
    next = std::clamp(sites.FindInt(origin.Serialize()).value_or(100), 0, 200);
  }
  previous_gain_ = next > 0 ? next : 100;
  if (gain_ != next) {
    gain_ = next;
    content::GetAudioService().SetKrTabGain(web_contents()->GetAudioGroupId(), gain_);
  }
}

void KrMedia::OnAudioStateChanged(bool audible) {
  if (audible && gain_ != 100) {
    content::GetAudioService().SetKrTabGain(web_contents()->GetAudioGroupId(), gain_);
  }
}

void KrMedia::WebContentsDestroyed() {
  if (gain_ != 100) {
    content::GetAudioService().SetKrTabGain(web_contents()->GetAudioGroupId(), 100);
  }
}
`)
before(media+'cc','#include "base/functional/bind.h"','#include <algorithm>\n')
before('chrome/browser/ui/tabs/BUILD.gn','      "//services/network/public/cpp",','      "//services/audio/public/mojom",')
const toolbar='chrome/browser/ui/views/toolbar/toolbar_view.cc'
before(toolbar,'#include "ui/views/controls/label.h"','#include "ui/views/controls/slider.h"\n#include "ui/views/accessibility/view_accessibility.h"')
before(toolbar,'class KrBoardRequest final : public content::WebContentsObserver,',fs.readFileSync(path.join(__dirname,'sound.h'),'utf8').replaceAll('\r\n','\n'))
before(toolbar,'  if (active && !browser_->GetProfile()->IsOffTheRecord() &&\n      !browser_->GetProfile()->IsChild() &&\n      active->GetLastCommittedURL().SchemeIsHTTPOrHTTPS() &&',`  if (active && media && active->GetLastCommittedURL().SchemeIsHTTPOrHTTPS()) {
    list->AddChildView(std::make_unique<KrVolumeControl>(
        media->GetWeakPtr(), active->GetPrimaryMainFrame()->GetWeakDocumentPtr(), ru));
  }`)
