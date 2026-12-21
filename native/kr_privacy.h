#ifndef THIRD_PARTY_BLINK_RENDERER_CORE_FRAME_KR_PRIVACY_H_
#define THIRD_PARTY_BLINK_RENDERER_CORE_FRAME_KR_PRIVACY_H_
#include "third_party/blink/public/mojom/navigation/renderer_content_settings.mojom.h"
#include "third_party/blink/renderer/core/frame/local_dom_window.h"
#include "third_party/blink/renderer/core/frame/local_frame.h"
#include "third_party/blink/renderer/core/loader/document_loader.h"

namespace blink {
class KrWorkerPrivacy final : public GarbageCollected<KrWorkerPrivacy>,
                              public Supplement<ExecutionContext> {
 public:
  static constexpr char kSupplementName[] = "KrWorkerPrivacy";
  KrWorkerPrivacy(ExecutionContext& context, int value)
      : Supplement<ExecutionContext>(context), level(value) {}
  void Trace(Visitor* visitor) const override {
    Supplement<ExecutionContext>::Trace(visitor);
  }
  const int level;
};
// Snapshot from the browser's navigation commit. No host list in the renderer.
inline int KrPrivacyLevel(ExecutionContext* context) {
  if (!context) return 0;
  if (context->IsWorkerGlobalScope()) {
    auto* item=Supplement<ExecutionContext>::From<KrWorkerPrivacy>(*context);
    return item ? item->level : 0;
  }
  auto* window = DynamicTo<LocalDOMWindow>(context);
  auto* frame = window ? window->GetFrame() : nullptr;
  auto* loader = frame ? frame->Loader().GetDocumentLoader() : nullptr;
  if (!loader || !loader->GetContentSettings()) return 0;
  return loader->GetContentSettings()->kr_privacy;
}
inline int KrScreenDimension(int pixels,int step) {
  if (pixels <= 0 || pixels > 1000000) return pixels;
  return ((pixels+step-1)/step)*step;
}
}  // namespace blink
#endif
