const fs=require('fs')
process.chdir(__dirname+'/src/chrome/browser/ui')
function insert(f,marker,lines){
 const s=fs.readFileSync(f,'utf8')
 if(s.includes(lines))return
 if(!s.includes(marker))throw Error(marker)
 fs.writeFileSync(f,s.replace(marker,lines+'\n'+marker))
}
fs.writeFileSync('tabs/kr_media.h',fs.readFileSync(__dirname+'/kr_media.h','utf8').replaceAll('\r\n','\n'))
const source=fs.readFileSync(__dirname+'/streams.js','utf8').replaceAll('\r\n','\n')
if(source.includes(')krjs"'))throw Error('Invalid raw string terminator')
fs.writeFileSync('tabs/kr_media.cc',fs.readFileSync(__dirname+'/kr_media.cc','utf8').replaceAll('\r\n','\n').replace('// KR_STREAM_SOURCE',()=>source))
insert('tabs/BUILD.gn','      "tab_features.cc",','      "kr_media.cc",')
insert('tabs/BUILD.gn','    "public/tab_features.h",','    "kr_media.h",')
insert('tabs/tab_features.cc','#include "chrome/browser/net/http_auth_cache_status.h"','#include "chrome/browser/ui/tabs/kr_media.h"')
insert('tabs/tab_features.cc','  // Create the HttpAuthCacheStatus','  KrMedia::CreateForWebContents(tab.GetContents());')
insert('tabs/tab_features.cc','  http_auth_cache_status_ = std::make_unique<HttpAuthCacheStatus>(new_contents);','  KrMedia::CreateForWebContents(new_contents);')
const h='views/toolbar/toolbar_view.h',c='views/toolbar/toolbar_view.cc'
insert(h,'  void ToggleKrControls(bool media_only);',`  raw_ptr<views::LabelButton> kr_media_ = nullptr;
  base::CallbackListSubscription kr_media_subscription_;
  void RefreshKrMedia();
  void UpdateKrPanel();
  void PopulateKrMedia(views::View* list);
  void BindKrMedia(content::WebContents* tab);`)
insert(c,'#include "ui/views/background.h"',`#include "chrome/browser/ui/tabs/kr_media.h"
#include "ui/views/controls/label.h"
#include "base/strings/string_number_conversions.h"`)
insert(c,'void ToolbarView::ToggleKrControls(bool media_only) {',`void ToolbarView::RefreshKrMedia() {
  if (!kr_media_) {
    return;
  }
  auto* tab = GetWebContents();
  auto* media = tab ? KrMedia::FromWebContents(tab) : nullptr;
  const auto count = media ? media->items().size() : 0u;
  kr_media_->SetVisible(count != 0);
  if (kr_widget_) {
    base::SingleThreadTaskRunner::GetCurrentDefault()->PostTask(
        FROM_HERE, base::BindOnce(&ToolbarView::UpdateKrPanel, kr_weak_.GetWeakPtr()));
  }
  if (count) {
    const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    kr_media_->SetText(u"↓ " + base::NumberToString16(count));
    kr_media_->SetTooltipText(media->state().empty()
        ? u"Media Hunter"
        : u"Media Hunter · " + media->Status(ru));
  }
}

void ToolbarView::UpdateKrPanel() {
  if (!kr_widget_ || !kr_delegate_ || kr_widget_->IsClosed()) {
    return;
  }
  auto* list = kr_widget_->GetRootView()->GetViewByID(721045);
  if (!list) {
    return;
  }
  auto* tab = GetWebContents();
  auto* media = tab ? KrMedia::FromWebContents(tab) : nullptr;
  if (!media || media->items().empty()) {
    kr_widget_->Close();
    return;
  }
  list->RemoveAllChildViews();
  PopulateKrMedia(list);
  kr_delegate_->SizeToContents();
}

void ToolbarView::PopulateKrMedia(views::View* list) {
  auto* tab = GetWebContents();
  auto* media = tab ? KrMedia::FromWebContents(tab) : nullptr;
  if (!media) {
    return;
  }
  const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
  if (!media->state().empty()) {
    auto* title = list->AddChildView(
        std::make_unique<views::Label>(media->Status(ru)));
    title->SetEnabledColor(SkColorSetRGB(217, 233, 240));
    auto add = [&](std::u16string text, int index) {
      auto* entry = list->AddChildView(std::make_unique<views::LabelButton>(
          base::BindRepeating(
              [](base::WeakPtr<KrMedia> target, int choice) {
                if (target) {
                  if (choice < 0) {
                    target->CancelStream();
                  } else {
                    target->SelectStream(choice);
                  }
                }
              }, media->GetWeakPtr(), index), text));
      entry->SetMinSize(gfx::Size(260, 36));
      entry->SetEnabledTextColors(SkColorSetRGB(200, 225, 239));
      entry->SetHorizontalAlignment(gfx::ALIGN_CENTER);
      entry->SetBackground(views::CreateRoundedRectBackground(
          SkColorSetRGB(40, 53, 66), 18));
    };
    int index = 0;
    for (const auto& label : media->variants()) {
      add(u"↓ " + label, index++);
    }
    const bool busy = media->state() == "loading" || media->state() == "saving";
    add(busy ? (ru ? u"Отменить" : u"Cancel") : (ru ? u"Назад" : u"Back"), -1);
    return;
  }
    auto* videos = list;
    auto format_tag = [](const KrMedia::Item& item) -> std::string {
      if (!item.stream.empty()) return item.stream;
      if (item.mime == "audio/mpeg" || item.mime == "audio/mp3") return "MP3";
      if (item.mime == "audio/mp4" || item.mime == "audio/x-m4a" || item.mime == "audio/m4a") return "M4A";
      if (item.mime == "audio/ogg" || item.mime == "audio/opus") return "OGG";
      if (item.mime == "audio/wav" || item.mime == "audio/x-wav" || item.mime == "audio/wave") return "WAV";
      if (item.mime == "audio/flac" || item.mime == "audio/x-flac") return "FLAC";
      if (item.mime == "audio/aac" || item.mime == "audio/x-aac") return "AAC";
      if (item.mime == "audio/webm") return "WEBM";
      if (item.mime == "video/quicktime") return "MOV";
      const auto slash = item.mime.find('/');
      return base::ToUpperASCII(slash == std::string::npos ? item.mime : item.mime.substr(slash + 1));
    };
    int number = 0;
    for (const auto& item : media->items()) {
      const bool is_audio = item.stream.empty() && item.mime.starts_with("audio/");
      const auto host = base::UTF8ToUTF16(item.url.host());
      std::string fname = item.url.ExtractFileName();
      if (fname.size() > 24) fname = fname.substr(0, 21) + "...";
      const auto title_part = (!fname.empty() && fname.find('.') != std::string::npos)
                                  ? base::UTF8ToUTF16(fname)
                                  : host;
      auto label = std::u16string(is_audio ? u"♪ " : u"↓ ") +
                   base::NumberToString16(++number) + u"  " +
                   base::UTF8ToUTF16(format_tag(item));
      if (item.body_bytes >= 1024 * 1024) {
        const uint64_t tenths = (item.body_bytes * 10) / (1024 * 1024);
        label += u"  " + base::NumberToString16(tenths / 10) + u"." +
                 base::NumberToString16(tenths % 10) +
                 (ru ? u" МБ" : u" MB");
      } else if (item.body_bytes) {
        label += u"  " + base::NumberToString16(item.body_bytes / 1024) +
                 (ru ? u" КБ" : u" KB");
      }
      label += u"  " + title_part;
      auto* entry = videos->AddChildView(std::make_unique<views::LabelButton>(
          base::BindRepeating(
              [](base::WeakPtr<ToolbarView> owner, const KrMedia::Item& file) {
                if (!owner || !owner->kr_widget_) {
                  return;
                }
                auto snapshot = file;
                if (!snapshot.stream.empty()) {
                  if (auto* tab = owner->GetWebContents()) {
                    if (auto* current = KrMedia::FromWebContents(tab)) {
                      current->OpenStream(snapshot);
                    }
                  }
                  return;
                }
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
      entry->SetEnabledTextColors(SkColorSetRGB(203, 228, 241));
      entry->SetBackground(
          views::CreateRoundedRectBackground(SkColorSetRGB(40, 53, 66), 16));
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
                          kr_weak_.GetWeakPtr(), true), u"↓"));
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
  if (media_only) {
    if (!media || media->items().empty()) {
      kr_delegate_.reset();
      return;
    }
    list->SetID(721045);
    PopulateKrMedia(list);
    ShowKrPanel();
    return;
  }`)
insert(c,'#include "chrome/browser/ui/tabs/kr_media.h"','#include "ui/views/controls/scroll_view.h"')
