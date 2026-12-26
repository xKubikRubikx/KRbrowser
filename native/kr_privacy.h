#ifndef THIRD_PARTY_BLINK_RENDERER_CORE_FRAME_KR_PRIVACY_H_
#define THIRD_PARTY_BLINK_RENDERER_CORE_FRAME_KR_PRIVACY_H_

#include <algorithm>
#include <array>
#include <cstdint>
#include <string_view>

#include "base/containers/span.h"
#include "third_party/blink/public/mojom/navigation/renderer_content_settings.mojom.h"
#include "third_party/blink/renderer/core/frame/local_dom_window.h"
#include "third_party/blink/renderer/core/frame/local_frame.h"
#include "third_party/blink/renderer/core/loader/document_loader.h"
#include "third_party/blink/renderer/platform/wtf/text/atomic_string.h"
#include "third_party/blink/renderer/platform/wtf/text/wtf_string.h"
#include "third_party/skia/include/core/SkPixmap.h"

namespace blink {

class KrWorkerPrivacy final : public GarbageCollected<KrWorkerPrivacy>,
                              public Supplement<ExecutionContext> {
 public:
  static constexpr char kSupplementName[] = "KrWorkerPrivacy";
  KrWorkerPrivacy(ExecutionContext& context,
                  int value,
                  uint64_t seed_val = 0,
                  bool utc_val = false,
                  bool gpc_val = false)
      : Supplement<ExecutionContext>(context),
        level(value),
        seed(seed_val),
        utc(utc_val),
        gpc(gpc_val) {}
  void Trace(Visitor* visitor) const override {
    Supplement<ExecutionContext>::Trace(visitor);
  }
  const int level;
  const uint64_t seed;
  const bool utc;
  const bool gpc;
};

inline const mojom::RendererContentSettings* KrContentSettings(
    ExecutionContext* context) {
  auto* window = DynamicTo<LocalDOMWindow>(context);
  auto* frame = window ? window->GetFrame() : nullptr;
  // Walk up through about:blank / srcdoc / blob child iframes so fingerprinting
  // probes running inside dynamically created iframes (e.g. BrowserLeaks)
  // inherit the parent document's KR Privacy Shield level and eTLD+1 seed.
  for (LocalFrame* cur = frame; cur;
       cur = DynamicTo<LocalFrame>(cur->Tree().Parent())) {
    if (auto* loader = cur->Loader().GetDocumentLoader()) {
      if (const auto* cs = loader->GetContentSettings().get()) {
        if (cs->kr_privacy > 0 || cs->kr_privacy_seed != 0) {
          return cs;
        }
      }
    }
  }
  auto* loader = frame ? frame->Loader().GetDocumentLoader() : nullptr;
  return loader ? loader->GetContentSettings().get() : nullptr;
}

// Snapshot from the browser's navigation commit. No host list in the renderer.
inline int KrPrivacyLevel(ExecutionContext* context) {
  if (!context) return 0;
  if (context->IsWorkerGlobalScope()) {
    auto* item = Supplement<ExecutionContext>::From<KrWorkerPrivacy>(*context);
    return item ? item->level : 0;
  }
  const auto* cs = KrContentSettings(context);
  return cs ? cs->kr_privacy : 0;
}

inline uint64_t KrPrivacySeed(ExecutionContext* context) {
  if (!context) return 0;
  if (context->IsWorkerGlobalScope()) {
    auto* item = Supplement<ExecutionContext>::From<KrWorkerPrivacy>(*context);
    return item ? item->seed : 0;
  }
  const auto* cs = KrContentSettings(context);
  return cs ? cs->kr_privacy_seed : 0;
}

inline bool KrPrivacyUtc(ExecutionContext* context) {
  if (!context) return false;
  if (context->IsWorkerGlobalScope()) {
    auto* item = Supplement<ExecutionContext>::From<KrWorkerPrivacy>(*context);
    return item ? item->utc : false;
  }
  const auto* cs = KrContentSettings(context);
  return cs ? cs->kr_privacy_utc : false;
}

inline bool KrPrivacyGpc(ExecutionContext* context) {
  if (!context) return false;
  if (context->IsWorkerGlobalScope()) {
    auto* item = Supplement<ExecutionContext>::From<KrWorkerPrivacy>(*context);
    return item ? item->gpc : false;
  }
  const auto* cs = KrContentSettings(context);
  return cs ? cs->kr_privacy_gpc : false;
}

inline int KrScreenDimension(int pixels, int step) {
  if (pixels <= 0 || pixels > 1000000) return pixels;
  return ((pixels + step - 1) / step) * step;
}

// Deterministic SplitMix64 mixing: stable within one site+session, unique across
// different sites and browser restarts (Brave Farbling strategy).
inline uint64_t KrMix64(uint64_t x) {
  x += 0x9e3779b97f4a7c15ULL;
  x = (x ^ (x >> 30)) * 0xbf58476d1ce4e5b9ULL;
  x = (x ^ (x >> 27)) * 0x94d049bb133111ebULL;
  return x ^ (x >> 31);
}

// Deterministic, visually imperceptible (+/-1 LSB) Canvas & WebGL pixel farbling.
// Never uses raw pointer arithmetic; operates safely via SkPixmap::writable_addr32.
inline void KrFarbleCanvasPixels(ExecutionContext* context,
                                 const SkPixmap& pixmap) {
  const int level = KrPrivacyLevel(context);
  const uint64_t seed = KrPrivacySeed(context);
  if (level <= 0 || seed == 0) return;
  const int w = pixmap.width();
  const int h = pixmap.height();
  // Never farble tiny technical/feature-detection canvases (e.g. 1x1..15x15
  // colorSpace/alpha integrity checks used by Turnstile, Figma & web apps).
  // Real fingerprinting canvases (BrowserLeaks 220x30, EFF, FPJS) are much larger.
  if (w < 16 || h < 16 || (w * h) < 256 || !pixmap.writable_addr()) return;
  if (pixmap.info().bytesPerPixel() != 4) return;
  if (w > 4096 || h > 4096) return;

  // Deterministic sampling across non-transparent pixels so even sparse
  // canvases (e.g. 220x30 transparent-background text tests) are reliably
  // protected while staying < 0.2ms on large canvases.
  const int total = w * h;
  const int target_samples = level >= 2 ? 96 : 48;
  const int stride = std::max(1, total / (target_samples * 8));
  const uint64_t base = KrMix64(seed ^ (static_cast<uint64_t>(w) << 16) ^
                                static_cast<uint64_t>(h));

  int modified = 0;
  for (int idx = static_cast<int>(base % static_cast<uint64_t>(stride));
       idx < total && modified < target_samples; idx += stride) {
    const int x = idx % w;
    const int y = idx / w;
    uint32_t* px = pixmap.writable_addr32(x, y);
    if (!px) continue;
    uint32_t v = *px;
    // Skip completely transparent pixels so alpha masks remain crisp.
    if ((v & 0xff000000U) == 0) continue;
    const uint64_t hval = KrMix64(base ^ static_cast<uint64_t>(idx));
    const int chan = static_cast<int>(hval % 3U);  // R, G, or B (never alpha)
    const int shift = chan * 8;
    const uint32_t comp = (v >> shift) & 0xffU;
    const int delta = (hval & 8U) ? 1 : -1;
    uint32_t next_comp = comp;
    if (delta > 0) {
      next_comp = comp < 255U ? comp + 1U : comp - 1U;
    } else {
      next_comp = comp > 0U ? comp - 1U : comp + 1U;
    }
    v = (v & ~(0xffU << shift)) | (next_comp << shift);
    *px = v;
    ++modified;
  }
  // Fallback sweep if stride missed small opaque regions on mostly transparent canvas.
  if (modified == 0) {
    for (int idx = 0; idx < total && modified < 16; ++idx) {
      uint32_t* px = pixmap.writable_addr32(idx % w, idx / w);
      if (!px || ((*px) & 0xff000000U) == 0) continue;
      const uint64_t hval = KrMix64(base ^ static_cast<uint64_t>(idx));
      if ((hval & 7U) != 0) continue;
      const int shift = static_cast<int>(hval % 3U) * 8;
      const uint32_t comp = ((*px) >> shift) & 0xffU;
      const uint32_t next_comp =
          (hval & 8U) ? (comp < 255U ? comp + 1U : comp - 1U)
                      : (comp > 0U ? comp - 1U : comp + 1U);
      *px = ((*px) & ~(0xffU << shift)) | (next_comp << shift);
      ++modified;
    }
  }
}

// Deterministic WebGL readPixels byte-buffer farbling via safe base::span.
inline void KrFarbleBytePixels(ExecutionContext* context,
                               base::span<uint8_t> bytes,
                               int width,
                               int height) {
  const int level = KrPrivacyLevel(context);
  const uint64_t seed = KrPrivacySeed(context);
  if (level <= 0 || seed == 0 || bytes.size() < 4) return;
  if (width < 16 || height < 16 || (width * height) < 256) return;
  const size_t pixels = bytes.size() / 4;
  const size_t target = level >= 2 ? 96 : 48;
  const size_t step = std::max<size_t>(1, pixels / target);
  const uint64_t base = KrMix64(seed ^ (static_cast<uint64_t>(width) << 16) ^
                                static_cast<uint64_t>(height) ^ 0x57474cULL);
  for (size_t p = static_cast<size_t>(base % step); p < pixels; p += step) {
    const size_t off = p * 4;
    if (bytes[off + 3] == 0) continue;  // preserve alpha=0
    const uint64_t hval = KrMix64(base ^ p);
    const size_t chan = static_cast<size_t>(hval % 3U);
    uint8_t& c = bytes[off + chan];
    if (hval & 8U) {
      c = c < 255 ? static_cast<uint8_t>(c + 1) : static_cast<uint8_t>(c - 1);
    } else {
      c = c > 0 ? static_cast<uint8_t>(c - 1) : static_cast<uint8_t>(c + 1);
    }
  }
}

// Deterministic, inaudible (~1e-6) AudioContext farbling factor per site+session.
inline float KrAudioFudgeFactor(ExecutionContext* context) {
  const int level = KrPrivacyLevel(context);
  const uint64_t seed = KrPrivacySeed(context);
  if (level <= 0 || seed == 0) return 1.0f;
  const uint64_t h = KrMix64(seed ^ 0x415544494fULL);
  // Maps deterministically into [0.999990, 0.999999] or [1.000001, 1.000010].
  const double mag = 1e-6 + static_cast<double>(h & 0xffffU) / 65535.0 * 9e-6;
  const double sign = (h & 0x10000U) ? 1.0 : -1.0;
  return static_cast<float>(1.0 + sign * mag * (level >= 2 ? 1.5 : 1.0));
}

inline void KrFarbleAudioFloats(ExecutionContext* context,
                                base::span<float> samples) {
  const float factor = KrAudioFudgeFactor(context);
  if (factor == 1.0f || samples.empty()) return;
  for (float& s : samples) {
    s *= factor;
  }
}

inline void KrFarbleAudioBytes(ExecutionContext* context,
                               base::span<uint8_t> data) {
  const int level = KrPrivacyLevel(context);
  const uint64_t seed = KrPrivacySeed(context);
  if (level <= 0 || seed == 0 || data.empty()) return;
  const uint64_t base = KrMix64(seed ^ 0x414e414c5953ULL);
  const size_t step = std::max<size_t>(1, data.size() / 32);
  for (size_t i = static_cast<size_t>(base % step); i < data.size(); i += step) {
    if (data[i] == 0) continue;
    const uint64_t h = KrMix64(base ^ i);
    if (h & 1U) {
      data[i] = data[i] < 255 ? static_cast<uint8_t>(data[i] + 1)
                              : static_cast<uint8_t>(data[i] - 1);
    } else {
      data[i] = data[i] > 0 ? static_cast<uint8_t>(data[i] - 1)
                            : static_cast<uint8_t>(data[i] + 1);
    }
  }
}

// Standardized Windows system font allowlist (web @font-face fonts are never
// filtered; only local OS font enumeration is restricted, matching Brave/Tor).
inline bool KrIsAllowedSystemFont(const AtomicString& family, int level) {
  if (level <= 0 || family.empty()) return true;
  std::string lower = family.Utf8();
  for (char& ch : lower) {
    if (ch >= 'A' && ch <= 'Z') ch = static_cast<char>(ch - 'A' + 'a');
  }
  static constexpr std::array<std::string_view, 12> kCoreFonts = {
      "arial",        "courier new",    "georgia",       "segoe ui",
      "segoe ui emoji", "segoe ui symbol", "tahoma",     "times new roman",
      "trebuchet ms", "verdana",        "consolas",      "calibri",
  };
  for (const auto f : kCoreFonts) {
    if (lower == f) return true;
  }
  if (level >= 2) return false;
  static constexpr std::array<std::string_view, 14> kExtendedFonts = {
      "arial black",     "arial narrow",    "cambria",        "comic sans ms",
      "helvetica",       "impact",          "lucida console", "lucida sans unicode",
      "microsoft sans serif", "ms shell dlg", "ms shell dlg 2",
      "palatino linotype", "segoe ui variable", "times",
  };
  for (const auto f : kExtendedFonts) {
    if (lower == f) return true;
  }
  return false;
}

}  // namespace blink

#endif  // THIRD_PARTY_BLINK_RENDERER_CORE_FRAME_KR_PRIVACY_H_
