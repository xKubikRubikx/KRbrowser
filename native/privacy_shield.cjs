// KR Privacy Shield — Native Chromium/Blink Anti-Fingerprinting & Privacy Layer
// Strategy: Brave-style deterministic per-site/per-session farbling (Canvas, Audio, WebGL)
// + Tor/Brave standardization (WebGPU, Fonts, CPU/RAM/Screen, Battery, NetInfo, Speech, TZ, GPC, Client Hints).
// Never disables hardware acceleration or breaks cosmic worlds, video calls, auth or extensions.
const fs=require('node:fs'),path=require('node:path')
const root=path.join(__dirname,'src')
const blink='third_party/blink/',render=blink+'renderer/'

function edit(name,changes,inc=''){
 const file=path.join(root,name)
 let data=fs.readFileSync(file,'utf8')
 for(const [a,b] of changes){
  if(data.split(a).length!==2)throw Error('Review '+name+' '+a)
  data=data.replace(a,()=>b)
 }
 if(inc){
  const pos=data.indexOf('namespace blink {')
  if(pos<0)throw Error('No namespace blink in '+name)
  const h='#include "third_party/blink/renderer/core/frame/kr_privacy.h"\n'
  const extra=inc===true?'':inc
  if(!data.includes(h))data=data.slice(0,pos)+h+extra+data.slice(pos)
  else if(extra)data=data.slice(0,pos)+extra+data.slice(pos)
 }
 fs.writeFileSync(file,data)
}

// ============================================================================
// 1. Mojo & Navigation Plumbing: deterministic per-session+eTLD+1 seed, UTC & GPC
// ============================================================================
edit(blink+'public/mojom/navigation/renderer_content_settings.mojom',[
 ['  uint8 kr_privacy = 0;',
  '  uint8 kr_privacy = 0;\n  uint64 kr_privacy_seed = 0;\n  bool kr_privacy_utc = false;\n  bool kr_privacy_gpc = false;']
])

edit(blink+'common/navigation/navigation_params.cc',[
 ['/*kr_privacy=*/uint8_t{0});',
  '/*kr_privacy=*/uint8_t{0}, /*kr_privacy_seed=*/uint64_t{0}, /*kr_privacy_utc=*/false, /*kr_privacy_gpc=*/false);']
])

edit('components/content_settings/browser/page_specific_content_settings.cc',[
 ['#include "content/public/browser/browser_context.h"',
  `#include "base/no_destructor.h"
#include "base/rand_util.h"
#include "content/public/browser/browser_context.h"
#include "net/base/registry_controlled_domains/registry_controlled_domain.h"`],
 [`      if (auto* sites = ruleset.FindDict("sites")) {
        auto host = primary_url.host();
        if (host.ends_with('.')) host.remove_suffix(1);
        level = sites->FindInt(host).value_or(level);
      }
      content_settings->kr_privacy = static_cast<uint8_t>(std::clamp(level,0,2));
    }
  }`,
  `      const GURL& frame_url = navigation_handle->GetURL();
      auto find_site_override = [](const base::DictValue* sites,
                                   const GURL& u) -> std::optional<int> {
        if (!sites || !u.SchemeIsHTTPOrHTTPS()) return std::nullopt;
        std::string h(u.host());
        while (!h.empty() && h.back() == '.') h.pop_back();
        while (!h.empty()) {
          if (auto v = sites->FindInt(h)) return v;
          const size_t dot = h.find('.');
          if (dot == std::string::npos || dot + 1 >= h.size()) break;
          h.erase(0, dot + 1);
        }
        return std::nullopt;
      };
      if (auto* sites = ruleset.FindDict("sites")) {
        if (auto ov = find_site_override(sites, primary_url)) {
          level = *ov;
        }
        if (frame_url != primary_url) {
          if (auto fov = find_site_override(sites, frame_url)) {
            level = *fov;
          }
        }
      }
      // Compatibility in Enhanced Privacy (level 1): keep standard browser APIs
      // intact inside human-verification widget frames so interactive checkboxes
      // (Cloudflare Turnstile, hCaptcha, reCAPTCHA, Yandex SmartCaptcha) work
      // reliably for real users while main sites remain protected.
      if (level == 1 && frame_url.SchemeIsHTTPOrHTTPS()) {
        const bool is_verify_widget =
            frame_url.DomainIs("challenges.cloudflare.com") ||
            frame_url.DomainIs("hcaptcha.com") ||
            frame_url.DomainIs("recaptcha.net") ||
            frame_url.DomainIs("smartcaptcha.yandexcloud.net") ||
            frame_url.DomainIs("captcha-api.yandex.ru") ||
            (frame_url.DomainIs("google.com") &&
             frame_url.path().starts_with("/recaptcha")) ||
            primary_url.path().starts_with("/cdn-cgi/challenge-platform");
        if (is_verify_widget) {
          level = 0;
        }
      }
      const int clamped = std::clamp(level, 0, 2);
      content_settings->kr_privacy = static_cast<uint8_t>(clamped);
      const bool gpc_pref = ruleset.FindBool("gpc").value_or(true);
      const bool utc_pref = ruleset.FindBool("utc").value_or(false);
      content_settings->kr_privacy_gpc = (clamped >= 1) && gpc_pref;
      content_settings->kr_privacy_utc = (clamped >= 2) || ((clamped >= 1) && utc_pref);
      if (clamped >= 1) {
        // Cryptographic per-browser-session 256-bit key mixed with eTLD+1 (Brave Farbling).
        static const std::array<uint64_t, 4> kSessionSecret = {
            base::RandUint64(), base::RandUint64(),
            base::RandUint64(), base::RandUint64()};
        std::string site =
            net::registry_controlled_domains::GetDomainAndRegistry(
                primary_url,
                net::registry_controlled_domains::INCLUDE_PRIVATE_REGISTRIES);
        if (site.empty()) site = std::string(primary_url.host());
        uint64_t h = kSessionSecret[0] ^ 0xcbf29ce484222325ULL;
        for (size_t i = 0; i < site.size(); ++i) {
          h ^= static_cast<uint8_t>(site[i]);
          h *= 0x100000001b3ULL;
          h ^= kSessionSecret[(i + 1) & 3U];
        }
        h ^= h >> 33;
        h *= 0xff51afd7ed558ccdULL;
        h ^= h >> 33;
        content_settings->kr_privacy_seed = h ? h : 1ULL;
      }
    }
  }`]
])

// Propagate seed, utc & gpc to Dedicated Workers
edit(render+'core/workers/global_scope_creation_params.h',[
 ['  int kr_privacy = 0;',
  '  int kr_privacy = 0;\n  uint64_t kr_privacy_seed = 0;\n  bool kr_privacy_utc = false;\n  bool kr_privacy_gpc = false;']
])
edit(render+'core/workers/dedicated_worker.cc',[
 ['  params->kr_privacy = KrPrivacyLevel(execution_context);',
  `  params->kr_privacy = KrPrivacyLevel(execution_context);
  params->kr_privacy_seed = KrPrivacySeed(execution_context);
  params->kr_privacy_utc = KrPrivacyUtc(execution_context);
  params->kr_privacy_gpc = KrPrivacyGpc(execution_context);`]
])
edit(render+'core/workers/worker_global_scope.cc',[
 ['        MakeGarbageCollected<KrWorkerPrivacy>(*this, creation_params->kr_privacy));',
  `        MakeGarbageCollected<KrWorkerPrivacy>(
            *this, creation_params->kr_privacy, creation_params->kr_privacy_seed,
            creation_params->kr_privacy_utc, creation_params->kr_privacy_gpc));`]
])

// ============================================================================
// 2. Canvas Fingerprinting Protection (Deterministic Farbling, no broken sites!)
//    Replaces old destructive OriginClean()=false with Brave-style farbling on
//    getImageData, toDataURL and toBlob/convertToBlob.
// ============================================================================
edit(render+'core/html/canvas/html_canvas_element.cc',[
 ['  if (KrPrivacyLevel(GetExecutionContext()) == 2) return false;',
  '  // KR Privacy Shield: keep Canvas functional; protect via deterministic farbling on readback.'],
 [`    std::unique_ptr<ImageDataBuffer> data_buffer =
        ImageDataBuffer::Create(image_bitmap);`,
  `    std::unique_ptr<ImageDataBuffer> data_buffer;
    SkBitmap kr_farbled_bm;
    if (KrPrivacyLevel(GetExecutionContext()) >= 1) {
      scoped_refptr<StaticBitmapImage> sw_img = image_bitmap->MakeUnaccelerated();
      const SkImageInfo sw_info = SkImageInfo::MakeN32Premul(
          image_bitmap->width(), image_bitmap->height());
      if (sw_img && kr_farbled_bm.tryAllocPixels(sw_info) &&
          sw_img->PaintImageForCurrentFrame().readPixels(
              kr_farbled_bm.info(), kr_farbled_bm.getPixels(),
              kr_farbled_bm.rowBytes(), 0, 0)) {
        KrFarbleCanvasPixels(GetExecutionContext(), kr_farbled_bm.pixmap());
        data_buffer = ImageDataBuffer::Create(kr_farbled_bm.pixmap(),
                                              image_bitmap->GetHdrMetadata());
      }
    }
    if (!data_buffer) {
      data_buffer = ImageDataBuffer::Create(image_bitmap);
    }`]
],'#include "third_party/skia/include/core/SkBitmap.h"\n')

edit(render+'core/offscreencanvas/offscreen_canvas.cc',[
 ['  if (KrPrivacyLevel(GetExecutionContext()) == 2) return false;',
  '  // KR Privacy Shield: keep OffscreenCanvas functional; protect via farbling on readback.']
])

edit(render+'modules/canvas/canvas2d/base_rendering_context_2d.cc',[
 [`  return image_data;
}

void BaseRenderingContext2D::putImageData(`,
  `  if (image_data) {
    KrFarbleCanvasPixels(GetTopExecutionContext(), image_data->GetSkPixmap());
  }
  return image_data;
}

void BaseRenderingContext2D::putImageData(`]
],true)

edit(render+'core/html/canvas/canvas_async_blob_creator.cc',[
 [`    if (skia_image_->peekPixels(&src_data_)) {`,
  `    if (KrPrivacyLevel(context) >= 1) {
      SkBitmap farbled_bm;
      if (farbled_bm.tryAllocPixels(
              SkImageInfo::MakeN32Premul(skia_image_->width(), skia_image_->height())) &&
          skia_image_->readPixels(farbled_bm.pixmap(), 0, 0)) {
        KrFarbleCanvasPixels(context, farbled_bm.pixmap());
        farbled_bm.setImmutable();
        skia_image_ = farbled_bm.asImage();
      }
    }
    if (skia_image_->peekPixels(&src_data_)) {`]
],true)

// ============================================================================
// 3. AudioContext Fingerprinting Protection (OfflineAudioContext & AnalyserNode)
//    Deterministic inaudible farbling instead of throwing errors!
// ============================================================================
edit(render+'modules/webaudio/offline_audio_context.cc',[
 [`  if (KrPrivacyLevel(context) == 2) {
    exception_state.ThrowDOMException(DOMExceptionCode::kNotAllowedError,
                                      "Offline audio is disabled by privacy settings.");
    return nullptr;
  }`,
  '  // KR Privacy Shield: keep OfflineAudioContext functional; apply deterministic farbling on completion.'],
 [`    // Call the offline rendering completion event listener.
    DispatchEvent(*OfflineAudioCompletionEvent::Create(rendered_buffer));`,
  `    if (KrPrivacyLevel(GetExecutionContext()) >= 1) {
      const unsigned n_channels = rendered_buffer->numberOfChannels();
      for (unsigned ch = 0; ch < n_channels; ++ch) {
        auto arr = rendered_buffer->getChannelData(ch);
        if (arr) {
          KrFarbleAudioFloats(GetExecutionContext(), arr->AsSpan());
        }
      }
    }
    // Call the offline rendering completion event listener.
    DispatchEvent(*OfflineAudioCompletionEvent::Create(rendered_buffer));`]
],'#include "third_party/blink/renderer/modules/webaudio/audio_buffer.h"\n')

// Keep WebRTC video calls functional in all privacy modes (IP leaks already prevented via disable_non_proxied_udp)
edit(render+'modules/peerconnection/rtc_peer_connection.cc',[
 [`  if (KrPrivacyLevel(context) == 2) {
    exception_state.ThrowDOMException(DOMExceptionCode::kNotAllowedError,
                                      "Peer connections are disabled by privacy settings.");
    return nullptr;
  }`,
  '  // KR Privacy Shield: keep video calls functional; WebRTC IP leak protection stays active via policy.']
])

edit(render+'modules/webaudio/analyser_node.cc',[
 [`void AnalyserNode::getFloatFrequencyData(NotShared<DOMFloat32Array> array) {
  GetAnalyserHandler().GetFloatFrequencyData(array.Get(),
                                             context()->currentTime());
}

void AnalyserNode::getByteFrequencyData(NotShared<DOMUint8Array> array) {
  GetAnalyserHandler().GetByteFrequencyData(array.Get(),
                                            context()->currentTime());
}

void AnalyserNode::getFloatTimeDomainData(NotShared<DOMFloat32Array> array) {
  GetAnalyserHandler().GetFloatTimeDomainData(array.Get());
}

void AnalyserNode::getByteTimeDomainData(NotShared<DOMUint8Array> array) {
  GetAnalyserHandler().GetByteTimeDomainData(array.Get());
}`,
  `void AnalyserNode::getFloatFrequencyData(NotShared<DOMFloat32Array> array) {
  GetAnalyserHandler().GetFloatFrequencyData(array.Get(),
                                             context()->currentTime());
  if (array && context()) {
    KrFarbleAudioFloats(context()->GetExecutionContext(), array->AsSpan());
  }
}

void AnalyserNode::getByteFrequencyData(NotShared<DOMUint8Array> array) {
  GetAnalyserHandler().GetByteFrequencyData(array.Get(),
                                            context()->currentTime());
  if (array && context()) {
    KrFarbleAudioBytes(context()->GetExecutionContext(), array->AsSpan());
  }
}

void AnalyserNode::getFloatTimeDomainData(NotShared<DOMFloat32Array> array) {
  GetAnalyserHandler().GetFloatTimeDomainData(array.Get());
  if (array && context()) {
    KrFarbleAudioFloats(context()->GetExecutionContext(), array->AsSpan());
  }
}

void AnalyserNode::getByteTimeDomainData(NotShared<DOMUint8Array> array) {
  GetAnalyserHandler().GetByteTimeDomainData(array.Get());
  if (array && context()) {
    KrFarbleAudioBytes(context()->GetExecutionContext(), array->AsSpan());
  }
}`]
],true)

// ============================================================================
// 4. WebGL Fingerprinting Hardening WITHOUT disabling GPU acceleration!
//    Standardize hardware limits + deterministic readPixels farbling + debug info off.
// ============================================================================
edit(render+'modules/webgl/webgl_rendering_context_base.cc',[
 [`  if (KrPrivacyLevel(host->GetTopExecutionContext()) == 2 ||
      (context_type == Platform::kWebGL1ContextType &&`,
  `  if ((context_type == Platform::kWebGL1ContextType &&`],
 [`    case GL_MAX_RENDERBUFFER_SIZE:
      return GetIntParameter(script_state, pname);
    case GL_MAX_TEXTURE_IMAGE_UNITS:
      return GetIntParameter(script_state, pname);
    case GL_MAX_TEXTURE_SIZE:
      return GetIntParameter(script_state, pname);
    case GL_MAX_VARYING_VECTORS:
      return GetIntParameter(script_state, pname);
    case GL_MAX_VERTEX_ATTRIBS:
      return GetIntParameter(script_state, pname);
    case GL_MAX_VERTEX_TEXTURE_IMAGE_UNITS:
      return GetIntParameter(script_state, pname);
    case GL_MAX_VERTEX_UNIFORM_VECTORS:
      return GetIntParameter(script_state, pname);
    case GL_MAX_VIEWPORT_DIMS:
      return GetWebGLIntArrayParameter(script_state, pname);`,
  `    case GL_MAX_RENDERBUFFER_SIZE:
      if (const int lv = KrPrivacyLevel(Host()->GetTopExecutionContext()); lv >= 1)
        return WebGLAny(script_state, lv >= 2 ? 4096 : 8192);
      return GetIntParameter(script_state, pname);
    case GL_MAX_TEXTURE_IMAGE_UNITS:
      if (KrPrivacyLevel(Host()->GetTopExecutionContext()) >= 1)
        return WebGLAny(script_state, 16);
      return GetIntParameter(script_state, pname);
    case GL_MAX_TEXTURE_SIZE:
      if (const int lv = KrPrivacyLevel(Host()->GetTopExecutionContext()); lv >= 1)
        return WebGLAny(script_state, lv >= 2 ? 4096 : 8192);
      return GetIntParameter(script_state, pname);
    case GL_MAX_VARYING_VECTORS:
      if (KrPrivacyLevel(Host()->GetTopExecutionContext()) >= 1)
        return WebGLAny(script_state, 16);
      return GetIntParameter(script_state, pname);
    case GL_MAX_VERTEX_ATTRIBS:
      if (KrPrivacyLevel(Host()->GetTopExecutionContext()) >= 1)
        return WebGLAny(script_state, 16);
      return GetIntParameter(script_state, pname);
    case GL_MAX_VERTEX_TEXTURE_IMAGE_UNITS:
      if (KrPrivacyLevel(Host()->GetTopExecutionContext()) >= 1)
        return WebGLAny(script_state, 16);
      return GetIntParameter(script_state, pname);
    case GL_MAX_VERTEX_UNIFORM_VECTORS:
      if (KrPrivacyLevel(Host()->GetTopExecutionContext()) >= 1)
        return WebGLAny(script_state, 1024);
      return GetIntParameter(script_state, pname);
    case GL_MAX_VIEWPORT_DIMS:
      if (const int lv = KrPrivacyLevel(Host()->GetTopExecutionContext()); lv >= 1) {
        const GLint dim = lv >= 2 ? 4096 : 8192;
        const std::array<GLint, 2> dims = {dim, dim};
        return WebGLAny(script_state, DOMInt32Array::Create(dims));
      }
      return GetWebGLIntArrayParameter(script_state, pname);`],
 [`    case GL_ALIASED_LINE_WIDTH_RANGE:
      return GetWebGLFloatArrayParameter(script_state, pname);
    case GL_ALIASED_POINT_SIZE_RANGE:
      return GetWebGLFloatArrayParameter(script_state, pname);`,
  `    case GL_ALIASED_LINE_WIDTH_RANGE:
      if (KrPrivacyLevel(Host()->GetTopExecutionContext()) >= 1) {
        const std::array<GLfloat, 2> r = {1.0f, 1.0f};
        return WebGLAny(script_state, DOMFloat32Array::Create(r));
      }
      return GetWebGLFloatArrayParameter(script_state, pname);
    case GL_ALIASED_POINT_SIZE_RANGE:
      if (KrPrivacyLevel(Host()->GetTopExecutionContext()) >= 1) {
        const std::array<GLfloat, 2> r = {1.0f, 1024.0f};
        return WebGLAny(script_state, DOMFloat32Array::Create(r));
      }
      return GetWebGLFloatArrayParameter(script_state, pname);`],
 [`    ContextGL()->ReadPixels(x, y, width, height, format, type, data);`,
  `    ContextGL()->ReadPixels(x, y, width, height, format, type, data);
    if (pixels && format == GL_RGBA && type == GL_UNSIGNED_BYTE &&
        offset >= 0 && pixels->TypeSize() == 1) {
      auto all = pixels->ByteSpan();
      const size_t start = static_cast<size_t>(offset);
      if (start < all.size()) {
        KrFarbleBytePixels(Host()->GetTopExecutionContext(),
                           all.subspan(start), width, height);
      }
    }`]
])

// ============================================================================
// 5. WebGPU Hardware Info Protection
//    Level 1: anonymized GPUAdapterInfo (WebGPU stays usable, no GPU model leak)
//    Level 2: requestAdapter returns null (already in privacy.cjs)
// ============================================================================
edit(render+'modules/webgpu/gpu_adapter.cc',[
 [`  GPUAdapterInfo* info;
  if (RuntimeEnabledFeatures::WebGPUDeveloperFeaturesEnabled()) {`,
  `  if (gpu_ && KrPrivacyLevel(gpu_->GetExecutionContext()) >= 1) {
    return MakeGarbageCollected<GPUAdapterInfo>(
        String(""), String(""), 0u, 0u, is_fallback_adapter);
  }
  GPUAdapterInfo* info;
  if (RuntimeEnabledFeatures::WebGPUDeveloperFeaturesEnabled()) {`]
],true)

// ============================================================================
// 6. System Fonts Enumeration Protection (Web @font-face untouched!)
// ============================================================================
edit(render+'core/css/css_font_selector.cc',[
 [`  if (!font_family.FamilyIsGeneric()) {
    if (CSSSegmentedFontFace* face =
            font_face_cache_->Get(request_description, family_name)) {
      return face->GetFontData(request_description);
    }
  }`,
  `  if (!font_family.FamilyIsGeneric()) {
    if (CSSSegmentedFontFace* face =
            font_face_cache_->Get(request_description, family_name)) {
      return face->GetFontData(request_description);
    }
    const int kr_lv = KrPrivacyLevel(document.GetExecutionContext());
    if (kr_lv >= 1 && !KrIsAllowedSystemFont(family_name, kr_lv)) {
      for (const FontFamily* next = font_family.Next(); next;
           next = next->Next()) {
        if (next->FamilyIsGeneric() ||
            KrIsAllowedSystemFont(next->FamilyName(), kr_lv)) {
          if (const FontData* alt = GetFontData(request_description, *next)) {
            return alt;
          }
          if (!next->FamilyIsGeneric()) {
            if (const FontData* sys = FontCache::Get().GetFontData(
                    request_description, next->FamilyName())) {
              return sys;
            }
          }
        }
      }
      return FontCache::Get().GetFontData(request_description,
                                          AtomicString("Arial"));
    }
  }`]
],true)

// ============================================================================
// 7. TimeZone Control (UTC in private/max mode) & Language Standardization
// ============================================================================
edit(render+'core/frame/local_dom_window.cc',[
 [`      closewatcher_stack_(
          MakeGarbageCollected<CloseWatcher::WatcherStack>(this)) {}`,
  `      closewatcher_stack_(
          MakeGarbageCollected<CloseWatcher::WatcherStack>(this)) {
  if (frame.IsMainFrame()) {
    static base::NoDestructor<std::unique_ptr<TimeZoneController::TimeZoneOverride>>
        g_kr_tz_override;
    if (KrPrivacyUtc(this)) {
      if (!*g_kr_tz_override) {
        auto res = TimeZoneController::SetTimeZoneOverride(String("Etc/UTC"));
        if (res.status == TimeZoneController::TimeZoneOverrideStatus::kSuccess) {
          *g_kr_tz_override = std::move(res.handle);
        }
      }
    } else if (*g_kr_tz_override) {
      g_kr_tz_override->reset();
    }
  }
}`]
],`#include "base/no_destructor.h"
#include "third_party/blink/renderer/core/timezone/timezone_controller.h"
`)

// ============================================================================
// 8. CPU, RAM, Screen Standardization (consistent & realistic)
// ============================================================================
edit(render+'core/execution_context/navigator_base.cc',[
 [`  const int privacy=KrPrivacyLevel(GetExecutionContext());
  if (!privacy) return hardware_concurrency;
  const unsigned cap=privacy==2?4u:8u;
  return std::min(cap,hardware_concurrency);`,
  `  const int privacy = KrPrivacyLevel(GetExecutionContext());
  if (!privacy) return hardware_concurrency;
  return privacy >= 2 ? 4u : 8u;`],
 [`  const int privacy=KrPrivacyLevel(GetExecutionContext());
  return privacy ? std::min(memory,privacy==2?2.0f:4.0f) : memory;`,
  `  const int privacy = KrPrivacyLevel(GetExecutionContext());
  if (!privacy) return memory;
  return privacy >= 2 ? 4.0f : 8.0f;`]
])

edit(render+'core/frame/screen.cc',[
 [`  if (KrPrivacyLevel(DomWindow())==2) {
    return gfx::Rect(KrScreenDimension(screen_info.rect.width(),200),
                     KrScreenDimension(screen_info.rect.height(),100));
  }
  gfx::Rect rect = available ? screen_info.available_rect : screen_info.rect;`,
  `  const int kr_lv = KrPrivacyLevel(DomWindow());
  if (kr_lv >= 2) {
    return gfx::Rect(KrScreenDimension(screen_info.rect.width(), 100),
                     KrScreenDimension(screen_info.rect.height(), 100));
  }
  // Level 1: hide custom taskbar height & multi-monitor offsets using standard
  // Windows taskbar inset (40px) so availHeight stays realistic (not headless).
  gfx::Rect rect =
      (kr_lv >= 1)
          ? gfx::Rect(0, 0, screen_info.rect.width(),
                      (available && screen_info.rect.height() > 480)
                          ? screen_info.rect.height() - 40
                          : screen_info.rect.height())
          : (available ? screen_info.available_rect : screen_info.rect);`],
 [`  return GetScreenInfo().depth == 0
             ? unknown_color_depth
             : base::saturated_cast<unsigned>(GetScreenInfo().depth);`,
  `  if (KrPrivacyLevel(DomWindow()) >= 1) {
    return 24u;
  }
  return GetScreenInfo().depth == 0
             ? unknown_color_depth
             : base::saturated_cast<unsigned>(GetScreenInfo().depth);`]
])

// ============================================================================
// 9. Battery API, Network Information API & Speech Synthesis Voices
// ============================================================================
edit(render+'modules/battery/battery_manager.cc',[
 [`bool BatteryManager::charging() {
  return battery_status_.Charging();
}

double BatteryManager::chargingTime() {
  return battery_status_.charging_time().InSecondsF();
}

double BatteryManager::dischargingTime() {
  return battery_status_.discharging_time().InSecondsF();
}

double BatteryManager::level() {
  return battery_status_.Level();
}`,
  `bool BatteryManager::charging() {
  if (KrPrivacyLevel(GetExecutionContext()) >= 1) return true;
  return battery_status_.Charging();
}

double BatteryManager::chargingTime() {
  if (KrPrivacyLevel(GetExecutionContext()) >= 1) return 0.0;
  return battery_status_.charging_time().InSecondsF();
}

double BatteryManager::dischargingTime() {
  if (KrPrivacyLevel(GetExecutionContext()) >= 1)
    return std::numeric_limits<double>::infinity();
  return battery_status_.discharging_time().InSecondsF();
}

double BatteryManager::level() {
  if (KrPrivacyLevel(GetExecutionContext()) >= 1) return 1.0;
  return battery_status_.Level();
}`]
],'#include <limits>\n')

edit(render+'modules/netinfo/network_information.cc',[
 [`V8ConnectionType NetworkInformation::type() const {
  if (RuntimeEnabledFeatures::NetInfoConstantTypeEnabled()) {`,
  `V8ConnectionType NetworkInformation::type() const {
  if (KrPrivacyLevel(GetExecutionContext()) >= 1 ||
      RuntimeEnabledFeatures::NetInfoConstantTypeEnabled()) {`],
 [`V8EffectiveConnectionType NetworkInformation::effectiveType() {`,
  `V8EffectiveConnectionType NetworkInformation::effectiveType() {
  if (KrPrivacyLevel(GetExecutionContext()) >= 1) {
    return V8EffectiveConnectionType(V8EffectiveConnectionType::Enum::k4G);
  }`],
 [`uint32_t NetworkInformation::rtt() {`,
  `uint32_t NetworkInformation::rtt() {
  if (KrPrivacyLevel(GetExecutionContext()) >= 1) return 50u;`],
 [`double NetworkInformation::downlink() {`,
  `double NetworkInformation::downlink() {
  if (KrPrivacyLevel(GetExecutionContext()) >= 1) return 10.0;`]
],true)

edit(render+'modules/speech/speech_synthesis.cc',[
 [`const HeapVector<Member<SpeechSynthesisVoice>>& SpeechSynthesis::getVoices() {`,
  `const HeapVector<Member<SpeechSynthesisVoice>>& SpeechSynthesis::getVoices() {
  if (KrPrivacyLevel(GetExecutionContext()) >= 1) {
    voice_list_.clear();
    return voice_list_;
  }`]
],true)

// ============================================================================
// 10. Global Privacy Control (GPC): built-in NavigatorGlobalPrivacyControl + Sec-GPC: 1
//     + Language standardization in Navigator::GetAcceptLanguages()
// ============================================================================
edit(render+'modules/global_privacy_control/navigator_global_privacy_control.idl',[
 [`[
    ImplementedAs=NavigatorGlobalPrivacyControl,
    RuntimeEnabled=GlobalPrivacyControl
]`,
  `[
    ImplementedAs=NavigatorGlobalPrivacyControl
]`]
])

edit(render+'modules/global_privacy_control/navigator_global_privacy_control.cc',[
 [`bool globalPrivacyControl(NavigatorBase& navigator) {`,
  `bool globalPrivacyControl(NavigatorBase& navigator) {
  if (KrPrivacyGpc(navigator.GetExecutionContext())) return true;`]
],true)

edit(render+'core/frame/navigator.cc',[
 [`String Navigator::GetAcceptLanguages() {
  if (!DomWindow())
    return DefaultLanguage();

  return DomWindow()->GetFrame()->GetPage()->GetSettings().GetAcceptLanguages();
}`,
  `String Navigator::GetAcceptLanguages() {
  if (!DomWindow())
    return DefaultLanguage();

  const String raw =
      DomWindow()->GetFrame()->GetPage()->GetSettings().GetAcceptLanguages();
  const int lv = KrPrivacyLevel(GetExecutionContext());
  if (lv >= 1) {
    const std::string utf8 = raw.Utf8();
    const bool is_ru = utf8.size() >= 2 &&
                       (utf8[0] == 'r' || utf8[0] == 'R') &&
                       (utf8[1] == 'u' || utf8[1] == 'U');
    return is_ru ? String("ru-RU,ru") : String("en-US,en");
  }
  return raw;
}`]
],true)

// NOTE: Do NOT attach Sec-GPC inside Blink FrameFetchContext (before CORS checks),
// because Sec-GPC is not in Chromium's CORS-safelisted request-headers and would
// break cross-origin fetch/XHR (including Cloudflare Turnstile & OAuth widgets).
// Sec-GPC: 1 is attached cleanly post-CORS in NetworkServiceNetworkDelegate!

// Attach Sec-GPC: 1 on HTTP(S) requests post-CORS in NetworkServiceNetworkDelegate
edit('services/network/network_service_network_delegate.cc',[
 [`  MaybeTruncateReferrer(request, *effective_url);`,
  `  if (effective_url->SchemeIsHTTPOrHTTPS() &&
      !request->extra_request_headers().HasHeader("Sec-GPC")) {
    request->SetExtraRequestHeaderByName("Sec-GPC", "1", false);
  }
  MaybeTruncateReferrer(request, *effective_url);`]
])

// ============================================================================
// 11. UA & Client Hints Consistency: keep low-entropy Sec-CH-UA aligned with UA,
//     strip high-entropy HTTP hints in Level 1-2, and keep JS getHighEntropyValues
//     consistent with UA (Win64; x64) in Level 1 (block only in Level 2).
// ============================================================================
edit(render+'core/frame/navigator_ua_data.cc',[
 ['  if (KrPrivacyLevel(execution_context) >= 1) return false;',
  '  if (KrPrivacyLevel(execution_context) >= 2) return false;']
])

edit('components/client_hints/browser/client_hints.cc',[
 [`    if (level>0) return;`,
  `    if (level > 0) {
      client_hints->SetIsEnabled(network::mojom::WebClientHintsType::kUA, true);
      client_hints->SetIsEnabled(network::mojom::WebClientHintsType::kUAMobile, true);
      client_hints->SetIsEnabled(network::mojom::WebClientHintsType::kUAPlatform, true);
      return;
    }`]
])
