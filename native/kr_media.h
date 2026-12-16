// Copyright 2026 Kubik Rubik. All rights reserved.
#ifndef CHROME_BROWSER_UI_TABS_KR_MEDIA_H_
#define CHROME_BROWSER_UI_TABS_KR_MEDIA_H_

#include <string>
#include <vector>

#include "base/callback_list.h"
#include "content/public/browser/page.h"
#include "content/public/browser/render_frame_host.h"
#include "content/public/browser/weak_document_ptr.h"
#include "content/public/browser/web_contents.h"
#include "content/public/browser/web_contents_observer.h"
#include "content/public/browser/web_contents_user_data.h"
#include "content/public/common/referrer.h"
#include "third_party/blink/public/mojom/loader/resource_load_info.mojom.h"

// Per-WebContents only. No persistence, remote lookups, or URL logging.
class KrMedia final : public content::WebContentsObserver,
                      public content::WebContentsUserData<KrMedia> {
 public:
  struct Item {
    GURL url;
    std::string mime;
    content::WeakDocumentPtr source;
  };
  explicit KrMedia(content::WebContents* tab)
      : content::WebContentsObserver(tab),
        content::WebContentsUserData<KrMedia>(*tab) {}
  ~KrMedia() override = default;
  inline static constexpr int kUserDataKey = 0;
  const std::vector<Item>& items() const { return items_; }
  base::CallbackListSubscription Subscribe(base::RepeatingClosure cb) {
    return changed_.Add(std::move(cb));
  }
  void PrimaryPageChanged(content::Page&) override {
    items_.clear();
    changed_.Notify();
  }
  void ResourceLoadComplete(content::RenderFrameHost* frame,
                            const content::GlobalRequestID&,
                            const GURL&,
                            const blink::mojom::ResourceLoadInfo& info) override {
    const auto& url = info.final_url;
    const auto& mime = info.mime_type;
    if (!frame || !frame->IsActive() || !frame->GetPage().IsPrimary() ||
        !url.is_valid() || !url.SchemeIsHTTPOrHTTPS() || url.has_username() ||
        url.has_password() || url.spec().size() > 16384 ||
        info.method != "GET" || info.net_error != 0 ||
        (info.http_status_code != 200 && info.http_status_code != 206) ||
        (mime != "video/mp4" && mime != "video/webm" &&
         mime != "video/ogg" && mime != "video/quicktime")) {
      return;
    }
    for (auto& item : items_) {
      if (item.url == url) {
        item.source = frame->GetWeakDocumentPtr();
        return;
      }
    }
    if (items_.size() >= 64) {
      return;
    }
    items_.push_back({url, mime, frame->GetWeakDocumentPtr()});
    changed_.Notify();
  }

  static void Save(content::WebContents* tab, const Item& item) {
    auto* frame = item.source.AsRenderFrameHostIfValid();
    if (!frame || !frame->IsActive() || !frame->GetPage().IsPrimary() ||
        content::WebContents::FromRenderFrameHost(frame) != tab) {
      return;
    }
    // A media GET must never inherit the page's POST body.
    tab->SaveFrameWithHeaders(item.url, content::Referrer(), std::string(),
                              std::u16string(), frame, true);
  }

 private:
  std::vector<Item> items_;
  base::RepeatingClosureList changed_;
};

#endif  // CHROME_BROWSER_UI_TABS_KR_MEDIA_H_
