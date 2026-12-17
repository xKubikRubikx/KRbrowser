const fs=require('fs')
process.chdir(__dirname+'/src/chrome/browser/ui')
function insert(f,marker,lines){
 const s=fs.readFileSync(f,'utf8')
 if(s.includes(lines))return
 if(!s.includes(marker))throw Error(marker)
 fs.writeFileSync(f,s.replace(marker,lines+'\n'+marker))
}
fs.writeFileSync('tabs/kr_media.h',fs.readFileSync(__dirname+'/kr_media.h','utf8').replaceAll('\r\n','\n'))
fs.copyFileSync(__dirname+'/kr_media.cc','tabs/kr_media.cc')
insert('tabs/BUILD.gn','      "tab_features.cc",','      "kr_media.cc",')
insert('tabs/BUILD.gn','    "public/tab_features.h",','    "kr_media.h",')
insert('tabs/tab_features.cc','#include "chrome/browser/net/http_auth_cache_status.h"','#include "chrome/browser/ui/tabs/kr_media.h"')
insert('tabs/tab_features.cc','  // Create the HttpAuthCacheStatus','  KrMedia::CreateForWebContents(tab.GetContents());')
insert('tabs/tab_features.cc','  http_auth_cache_status_ = std::make_unique<HttpAuthCacheStatus>(new_contents);','  KrMedia::CreateForWebContents(new_contents);')
const h='views/toolbar/toolbar_view.h',c='views/toolbar/toolbar_view.cc'
insert(h,'  void ToggleKrControls();',`  raw_ptr<views::LabelButton> kr_media_ = nullptr;
  base::CallbackListSubscription kr_media_subscription_;
  void RefreshKrMedia();
  void BindKrMedia(content::WebContents* tab);`)
insert(c,'#include "ui/views/background.h"',`#include "chrome/browser/ui/tabs/kr_media.h"
#include "base/strings/string_number_conversions.h"`)
insert(c,'void ToolbarView::ToggleKrControls() {',`void ToolbarView::RefreshKrMedia() {
  if (!kr_media_) {
    return;
  }
  auto* tab = GetWebContents();
  auto* media = tab ? KrMedia::FromWebContents(tab) : nullptr;
  const auto count = media ? media->items().size() : 0u;
  kr_media_->SetVisible(count != 0);
  if (count) {
    kr_media_->SetText(u"↓ " + base::NumberToString16(count));
  }
}

void ToolbarView::BindKrMedia(content::WebContents* tab) {
  if (!kr_media_) {
    return;
  }
  kr_media_subscription_ = {};
  if (tab) {
    auto* media = KrMedia::GetOrCreateForWebContents(tab);
    kr_media_subscription_ = media->Subscribe(base::BindRepeating(
        &ToolbarView::RefreshKrMedia, kr_weak_.GetWeakPtr()));
  }
  RefreshKrMedia();
}
`)
insert(c,'  kr_button_ = AddChildView',`  kr_media_ = AddChildView(std::make_unique<views::LabelButton>(
      base::BindRepeating(&ToolbarView::ToggleKrControls,
                          kr_weak_.GetWeakPtr()), u"↓"));
  kr_media_->SetTooltipText(u"Media Hunter");
  kr_media_->SetMinSize(gfx::Size(32, 30));
  kr_media_->SetHorizontalAlignment(gfx::ALIGN_CENTER);
  kr_media_->SetVisible(false);
  BindKrMedia(GetWebContents());
`)
if(!fs.readFileSync(c,'utf8').includes('BindKrMedia(tab ?'))insert(c,'void ToolbarView::Update(WebContents* tab) {\n  if (location_bar_) {','// KR_MEDIA_UPDATE')
let s=fs.readFileSync(c,'utf8')
s=s.replace('// KR_MEDIA_UPDATE\nvoid ToolbarView::Update(WebContents* tab) {','void ToolbarView::Update(WebContents* tab) {\n  BindKrMedia(tab ? tab : GetWebContents());')
fs.writeFileSync(c,s)
insert(c,'  struct Action {',`  auto* active = GetWebContents();
  auto* media = active ? KrMedia::FromWebContents(active) : nullptr;
  if (media && !media->items().empty()) {
    auto* scroll = list->AddChildView(std::make_unique<views::ScrollView>());
    scroll->ClipHeightTo(0, 144);
    auto* videos = scroll->SetContents(std::make_unique<views::View>());
    videos->SetLayoutManager(std::make_unique<views::BoxLayout>(
        views::BoxLayout::Orientation::kVertical, gfx::Insets(), 4));
    int number = 0;
    for (const auto& item : media->items()) {
      const auto host = base::UTF8ToUTF16(item.url.host());
      auto label = u"↓ " + base::NumberToString16(++number) + u"  " +
                   base::UTF8ToUTF16(item.mime.substr(6));
      if (item.body_bytes) {
        label += u"  " + base::NumberToString16(item.body_bytes / 1024) +
                 (ru ? u" КиБ" : u" KiB");
      }
      label += u"  " + host;
      auto* entry = videos->AddChildView(std::make_unique<views::LabelButton>(
          base::BindRepeating(
              [](base::WeakPtr<ToolbarView> owner, const KrMedia::Item& file) {
                if (!owner || !owner->kr_widget_) {
                  return;
                }
                auto snapshot = file;
                owner->kr_widget_->Close();
                if (owner && owner->GetWebContents()) {
                  KrMedia::Save(owner->GetWebContents(), snapshot);
                }
              },
              kr_weak_.GetWeakPtr(), item), label));
      entry->SetTooltipText(host + u" · " + base::UTF8ToUTF16(item.mime) +
                            (item.body_bytes
                                 ? u" · " + base::NumberToString16(item.body_bytes) +
                                       (ru ? u" байт" : u" bytes")
                                 : (ru ? u" · размер неизвестен" : u" · size unknown")));
      entry->SetMinSize(gfx::Size(250, 32));
      entry->SetMaxSize(gfx::Size(288, 36));
      entry->SetEnabledTextColors(SkColorSetRGB(168, 207, 224));
    }
  }`)
insert(c,'#include "chrome/browser/ui/tabs/kr_media.h"','#include "ui/views/controls/scroll_view.h"')
