// Copyright 2026 Kubik Rubik. All rights reserved.
#include "chrome/browser/ui/tabs/kr_media.h"

#include "content/public/browser/page.h"
#include "content/public/common/referrer.h"
#include "third_party/blink/public/mojom/loader/resource_load_info.mojom.h"

KrMedia::KrMedia(content::WebContents* tab)
    : content::WebContentsObserver(tab),
      content::WebContentsUserData<KrMedia>(*tab) {}

KrMedia::~KrMedia() = default;

void KrMedia::PrimaryPageChanged(content::Page&) {
  items_.clear();
  changed_.Notify();
}
void KrMedia::RenderFrameDeleted(content::RenderFrameHost* deleted) {
  if (std::erase_if(items_, [deleted](const Item& item) {
        auto* origin = item.source.AsRenderFrameHostIfValid();
        return !origin || origin == deleted;
      })) {
    changed_.Notify();
  }
}

void KrMedia::ResourceLoadComplete(content::RenderFrameHost* frame,
                          const content::GlobalRequestID&,
                          const GURL&,
                          const blink::mojom::ResourceLoadInfo& info) {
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
  const uint64_t bytes = info.http_status_code == 200
                             ? info.raw_body_bytes.InBytes()
                             : 0;
  std::erase_if(items_, [](const Item& item) {
    return !item.source.AsRenderFrameHostIfValid();
  });
  for (auto& item : items_) {
    if (item.url == url) {
      item.source = frame->GetWeakDocumentPtr();
      if (bytes && item.body_bytes != bytes) {
        item.body_bytes = bytes;
        changed_.Notify();
      }
      return;
    }
  }
  if (items_.size() >= 64) {
    return;
  }
  items_.push_back({url, mime, frame->GetWeakDocumentPtr(), bytes});
  changed_.Notify();
}

void KrMedia::Save(content::WebContents* tab, const Item& item) {
  auto* frame = item.source.AsRenderFrameHostIfValid();
  if (!frame || !frame->IsActive() || !frame->GetPage().IsPrimary() ||
      content::WebContents::FromRenderFrameHost(frame) != tab) {
    return;
  }
  // A media GET must never inherit the page's POST body.
  tab->SaveFrameWithHeaders(item.url, content::Referrer(), std::string(),
                            std::u16string(), frame, true);
}
