#ifndef COMPONENTS_CONTENT_SETTINGS_BROWSER_KR_DOCUMENT_PROTECTION_H_
#define COMPONENTS_CONTENT_SETTINGS_BROWSER_KR_DOCUMENT_PROTECTION_H_
#include "content/public/browser/document_user_data.h"
#include "content/public/browser/weak_document_ptr.h"

namespace content_settings {
struct KrPendingLevel : public base::SupportsUserData::Data {
  inline static constexpr int kKey=0;
  explicit KrPendingLevel(int value) : level(value) {}
  const int level;
};
class KrDocumentProtection final : public content::DocumentUserData<KrDocumentProtection> {
 public:
  inline static constexpr int kUserDataKey=0;
  explicit KrDocumentProtection(content::RenderFrameHost* frame);
  ~KrDocumentProtection() override;
  int applied=-1;
  content::WeakDocumentPtr source;
};
}  // namespace content_settings
#endif
