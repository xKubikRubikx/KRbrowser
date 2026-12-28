// Copyright 2026 Kubik Rubik.
#ifndef THIRD_PARTY_BLINK_PUBLIC_WEB_KR_DOCUMENT_TONE_H_
#define THIRD_PARTY_BLINK_PUBLIC_WEB_KR_DOCUMENT_TONE_H_
#include "third_party/blink/public/platform/web_common.h"
namespace blink {
class WebDocument;
BLINK_EXPORT void SetKrDocumentTone(const WebDocument& document,
                                    int brightness, int contrast);
BLINK_EXPORT void SetKrDocumentCosmetic(const WebDocument& document,
                                        bool enabled);
}  // namespace blink
#endif  // THIRD_PARTY_BLINK_PUBLIC_WEB_KR_DOCUMENT_TONE_H_
