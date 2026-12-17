// Copyright 2026 Kubik Rubik. All rights reserved.
#ifndef CHROME_BROWSER_UI_TABS_KR_MEDIA_H_
#define CHROME_BROWSER_UI_TABS_KR_MEDIA_H_

#include <cstdint>
#include <string>
#include <utility>
#include <vector>

#include "base/callback_list.h"
#include "content/public/browser/render_frame_host.h"
#include "content/public/browser/weak_document_ptr.h"
#include "content/public/browser/web_contents.h"
#include "content/public/browser/web_contents_observer.h"
#include "content/public/browser/web_contents_user_data.h"
#include "third_party/blink/public/mojom/loader/resource_load_info.mojom-forward.h"

// Per-WebContents only. No persistence, remote lookups, or URL logging.
class KrMedia final : public content::WebContentsObserver,
                      public content::WebContentsUserData<KrMedia> {
 public:
  struct Item {
    GURL url;
    std::string mime;
    content::WeakDocumentPtr source;
    // Size is only known for a complete, successful 200 response.
    uint64_t body_bytes = 0;
  };
  explicit KrMedia(content::WebContents* tab);
  ~KrMedia() override;
  inline static constexpr int kUserDataKey = 0;
  const std::vector<Item>& items() const { return items_; }
  base::CallbackListSubscription Subscribe(base::RepeatingClosure cb) {
    return changed_.Add(std::move(cb));
  }
  void PrimaryPageChanged(content::Page&) override;
  void RenderFrameDeleted(content::RenderFrameHost* deleted) override;
  void ResourceLoadComplete(content::RenderFrameHost* frame,
                            const content::GlobalRequestID&,
                            const GURL&,
                            const blink::mojom::ResourceLoadInfo& info) override;
  static void Save(content::WebContents* tab, const Item& item);

 private:
  std::vector<Item> items_;
  base::RepeatingClosureList changed_;
};

#endif  // CHROME_BROWSER_UI_TABS_KR_MEDIA_H_
