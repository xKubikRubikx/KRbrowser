// Copyright 2026 Kubik Rubik.
#ifndef THIRD_PARTY_BLINK_RENDERER_PLATFORM_GRAPHICS_KR_TONE_H_
#define THIRD_PARTY_BLINK_RENDERER_PLATFORM_GRAPHICS_KR_TONE_H_
#include <algorithm>
#include "third_party/blink/renderer/platform/platform_export.h"
#include "third_party/skia/include/core/SkColor.h"
namespace blink {
struct KrTone {
  float brightness = 1.0f;
  float contrast = 1.0f;
  bool operator==(const KrTone&) const = default;

  SkColor4f Apply(SkColor4f color) const {
    if ((brightness == 1.0f && contrast == 1.0f) || color.fA == 0.0f) {
      return color;
    }
    const auto adjust = [this](float c) {
      return std::clamp(((c - 0.5f) * contrast + 0.5f) * brightness,
                        0.0f, 1.0f);
    };
    return {adjust(color.fR), adjust(color.fG), adjust(color.fB), color.fA};
  }
};
PLATFORM_EXPORT KrTone& CurrentKrTone();
}  // namespace blink
#endif  // THIRD_PARTY_BLINK_RENDERER_PLATFORM_GRAPHICS_KR_TONE_H_
