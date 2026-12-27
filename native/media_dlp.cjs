const fs=require('fs'),path=require('path')
const root=path.join(__dirname,'src')
function edit(name,changes){
 const file=path.join(root,name)
 let data=fs.readFileSync(file,'utf8')
 for(const [a,b] of changes){
  if(data.split(a).length!==2)throw Error('Review '+name+' '+a)
  data=data.replace(a,()=>b)
 }
 fs.writeFileSync(file,data)
}

// 1. Filter out tiny MSE/range fragments (e.g. YouTube 85KB videoplayback chunks, .ts/.m4s segments)
edit('chrome/browser/ui/tabs/kr_media.cc',[
 ['      suffix.ends_with(".m4s") ||',
  `      suffix.ends_with(".m4s") || suffix.ends_with(".ts") ||
      suffix.ends_with(".cmfv") || suffix.ends_with(".cmfa") ||
      suffix.ends_with(".fmp4") || suffix.ends_with(".m4v") ||
      (url.DomainIs("googlevideo.com") && suffix.find("/videoplayback") != std::string::npos) ||
      (stream.empty() && (url.query().find("range=") != std::string::npos ||
                          url.query().find("bytestart=") != std::string::npos ||
                          url.query().find("sq=") != std::string::npos)) ||`]
])

// 2. Wire KrDlp + Per-Video Floating Overlay + Smart Layout Fixer into ToolbarView
const overlayJs=fs.readFileSync(path.join(__dirname,'media_overlay.js'),'utf8').replaceAll('\r\n','\n')
if(overlayJs.includes(')KRMO"'))throw Error('Invalid raw string terminator in media_overlay.js')
const smartLayoutJs=fs.readFileSync(path.join(__dirname,'smart_layout.js'),'utf8').replaceAll('\r\n','\n')
if(smartLayoutJs.includes(')KRSL"'))throw Error('Invalid raw string terminator in smart_layout.js')
const [headers,klassRaw]=fs.readFileSync(path.join(__dirname,'media_dlp.h'),'utf8').split('// KR_DLP_CLASS')
const klass=klassRaw.replace('KR_MEDIA_OVERLAY_JS',()=>overlayJs).replace('KR_SMART_LAYOUT_JS',()=>smartLayoutJs)
edit('chrome/browser/ui/views/toolbar/toolbar_view.h',[
 ['  base::CallbackListSubscription kr_media_subscription_;',
  '  base::CallbackListSubscription kr_media_subscription_;\n  base::CallbackListSubscription kr_dlp_subscription_;']
])

edit('chrome/browser/ui/views/toolbar/toolbar_view.cc',[
 ['#include "chrome/common/pref_names.h"', headers+'\n#include "chrome/common/pref_names.h"'],
 ['class KrBoardRequest final', klass+'\nclass KrBoardRequest final'],
 ['  kr_media_subscription_ = {};',
  '  kr_media_subscription_ = {};\n  kr_dlp_subscription_ = {};'],
 ['    kr_media_subscription_ = media->Subscribe(base::BindRepeating(\n        &ToolbarView::RefreshKrMedia, kr_weak_.GetWeakPtr()));',
  `    kr_media_subscription_ = media->Subscribe(base::BindRepeating(
        &ToolbarView::RefreshKrMedia, kr_weak_.GetWeakPtr()));
    kr_dlp_subscription_ = KrDlp::GetOrCreateForWebContents(tab)->Subscribe(base::BindRepeating(
        &ToolbarView::RefreshKrMedia, kr_weak_.GetWeakPtr()));`],
 ['  const auto count = media ? media->items().size() : 0u;\n  kr_media_->SetVisible(count != 0);',
  `  auto* dlp = tab ? KrDlp::FromWebContents(tab) : nullptr;
  const auto count = media ? media->items().size() : 0u;
  const bool dlp_avail = dlp && (dlp->SupportsPage() || dlp->busy() || !dlp->state().empty());
  kr_media_->SetVisible(count != 0 || dlp_avail);`],
 ['  if (count) {\n    const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");\n    kr_media_->SetText(u"↓ " + base::NumberToString16(count));',
  `  if (count || dlp_avail) {
    const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    if (dlp && dlp->busy()) {
      kr_media_->SetText(u"↓ …");
    } else if (dlp && dlp->state() == "done") {
      kr_media_->SetText(u"↓ ✓");
    } else if (count) {
      kr_media_->SetText(u"↓ " + base::NumberToString16(count));
    } else {
      kr_media_->SetText(u"↓ HD");
    }`],
 ['  if (!media || media->items().empty()) {\n    kr_widget_->Close();\n    return;\n  }',
  `  auto* dlp = tab ? KrDlp::FromWebContents(tab) : nullptr;
  const bool dlp_avail = dlp && (dlp->SupportsPage() || dlp->busy() || !dlp->state().empty());
  if ((!media || media->items().empty()) && !dlp_avail) {
    kr_widget_->Close();
    return;
  }`],
 ['  if (media_only) {\n    if (!media || media->items().empty()) {\n      kr_delegate_.reset();\n      return;\n    }',
  `  if (media_only) {
    auto* dlp = active ? KrDlp::FromWebContents(active) : nullptr;
    const bool dlp_avail = dlp && (dlp->SupportsPage() || dlp->busy() || !dlp->state().empty());
    if ((!media || media->items().empty()) && !dlp_avail) {
      kr_delegate_.reset();
      return;
    }`],
 ['    auto* videos = list;',
  `  auto* dlp = tab ? KrDlp::FromWebContents(tab) : nullptr;
  if (dlp && (dlp->SupportsPage() || dlp->busy() || !dlp->state().empty())) {
    auto* hdr = list->AddChildView(std::make_unique<views::Label>(
        !dlp->message().empty() ? dlp->message()
                                : (ru ? u"Скачать видео или аудио" : u"Download video or audio")));
    hdr->SetMultiLine(true);
    hdr->SetMaximumWidth(272);
    hdr->SetHorizontalAlignment(gfx::ALIGN_LEFT);
    hdr->SetAutoColorReadabilityEnabled(false);
    hdr->SetEnabledColor(SkColorSetRGB(190, 222, 237));
    if (dlp->busy()) {
      auto* cancel = list->AddChildView(std::make_unique<views::LabelButton>(
          base::BindRepeating([](base::WeakPtr<ToolbarView> owner) {
            if (!owner) return;
            if (auto* t = owner->GetWebContents())
              if (auto* d = KrDlp::FromWebContents(t)) d->Cancel();
          }, kr_weak_.GetWeakPtr()),
          ru ? u"Отменить загрузку" : u"Cancel download"));
      cancel->SetMinSize(gfx::Size(260, 34));
      cancel->SetHorizontalAlignment(gfx::ALIGN_CENTER);
      cancel->SetEnabledTextColors(SkColorSetRGB(255, 196, 184));
      cancel->SetBackground(views::CreateRoundedRectBackground(SkColorSetRGB(68, 42, 46), 14));
    } else {
      if (dlp->state() == "done") {
        auto* openDir = list->AddChildView(std::make_unique<views::LabelButton>(
            base::BindRepeating([](base::WeakPtr<ToolbarView> owner) {
              if (!owner) return;
              if (auto* t = owner->GetWebContents())
                if (auto* d = KrDlp::FromWebContents(t)) d->OpenDownloadFolder();
              if (owner->kr_widget_) owner->kr_widget_->Close();
            }, kr_weak_.GetWeakPtr()),
            ru ? u"Открыть папку Загрузки" : u"Open Downloads folder"));
        openDir->SetMinSize(gfx::Size(260, 34));
        openDir->SetHorizontalAlignment(gfx::ALIGN_CENTER);
        openDir->SetEnabledTextColors(SkColorSetRGB(16, 18, 22));
        openDir->SetBackground(views::CreateRoundedRectBackground(SkColorSetRGB(168, 207, 224), 14));
      }
      struct Preset { int mode; const char16_t* ru; const char16_t* en; };
      constexpr Preset presets[] = {
          {0, u"↓ Видео MP4 (Лучшее · до 4K/8K)", u"↓ Video MP4 (Best · up to 4K/8K)"},
          {1, u"↓ Видео MP4 (до 720p)", u"↓ Video MP4 (up to 720p)"},
          {4, u"♪ Аудио MP3 (Лучшее качество)", u"♪ Audio MP3 (Best quality)"},
          {2, u"♪ Аудио M4A", u"♪ Audio M4A"},
      };
      for (const auto& pr : presets) {
        auto* btn = list->AddChildView(std::make_unique<views::LabelButton>(
            base::BindRepeating([](base::WeakPtr<ToolbarView> owner, int m) {
              if (!owner) return;
              if (auto* t = owner->GetWebContents())
                if (auto* d = KrDlp::FromWebContents(t)) d->Start(m);
            }, kr_weak_.GetWeakPtr(), pr.mode),
            pr.mode == 4 && dlp->IsSuno() ? u"♪ MP3 · yadown.ru" : (ru ? pr.ru : pr.en)));
        btn->SetMinSize(gfx::Size(260, 34));
        btn->SetHorizontalAlignment(gfx::ALIGN_CENTER);
        btn->SetEnabledTextColors(pr.mode == 0 ? SkColorSetRGB(16, 18, 22) : SkColorSetRGB(210, 232, 245));
        btn->SetBackground(views::CreateRoundedRectBackground(
            pr.mode == 0 ? SkColorSetRGB(168, 207, 224) : SkColorSetRGB(43, 58, 71), 16));
      }
    }
  }
  auto* videos = list;`]
])
