// Copyright 2026 Kubik Rubik. All rights reserved.
#ifndef CHROME_BROWSER_UI_TABS_KR_MEDIA_H_
#define CHROME_BROWSER_UI_TABS_KR_MEDIA_H_

#include <cstdint>
#include <optional>
#include <string>
#include <utility>
#include <vector>

#include "base/callback_list.h"
#include "base/memory/weak_ptr.h"
#include "base/values.h"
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
    std::string stream;
    bool is_audio = false;
    bool has_video = false;
    bool is_partial = false;
    int64_t seen_ms = 0;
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

  void OpenStream(const Item& item);
  void SelectStream(int index);
  void CancelStream();
  const std::string& state() const { return state_; }
  std::u16string Status(bool ru) const;
  const std::vector<std::u16string>& variants() const { return variants_; }
  base::WeakPtr<KrMedia> GetWeakPtr() { return weak_.GetWeakPtr(); }

 private:
  void SendStreamCommand(std::string command, int index);
  void StreamReply(uint64_t request, base::Value result);
  void Poll(uint64_t request);
  std::string state_;
  std::vector<std::u16string> variants_;
  int completed_ = 0;
  int total_ = 0;
  int64_t speed_bps_ = 0;
  uint64_t request_ = 0;
  std::string token_;
  std::optional<Item> current_;
  std::vector<Item> items_;
  base::RepeatingClosureList changed_;
  base::WeakPtrFactory<KrMedia> weak_{this};
};

#endif  // CHROME_BROWSER_UI_TABS_KR_MEDIA_H_
