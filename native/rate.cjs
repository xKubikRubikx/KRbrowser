const fs=require('fs'),path=require('path')
function patch(name,changes){
 const f=path.join(__dirname,'src',name)
 let s=fs.readFileSync(f,'utf8')
 for(const [a,b] of changes){
  if(s.split(a).length!==2)throw Error('Review '+a)
  s=s.replace(a,()=>b)
 }
 fs.writeFileSync(f,s)
}
patch('components/download/public/common/download_file_impl.h',[
 ['class COMPONENTS_DOWNLOAD_EXPORT DownloadFileImpl : public DownloadFile {\n public:',`class COMPONENTS_DOWNLOAD_EXPORT DownloadFileImpl : public DownloadFile {
 public:
  inline static constexpr int kKrTransferReady = 0;
  static int KrLimitKiB();
  static void SetKrLimitKiB(int kib);`],
 ['  base::TimeTicks download_start_;','  base::TimeTicks kr_next_read_;\n  base::TimeTicks download_start_;']
])
patch('components/download/internal/common/download_file_impl.cc',[
 ['#include <algorithm>','#include <algorithm>\n#include <atomic>'],
 ['const int kUpdatePeriodMs = 500;',`std::atomic<int> kr_limit_kib{0};
const int kUpdatePeriodMs = 500;`],
 ['void DownloadFileImpl::Pause() {',`int DownloadFileImpl::KrLimitKiB() {
  return kr_limit_kib.load(std::memory_order_relaxed);
}

void DownloadFileImpl::SetKrLimitKiB(int kib) {
  kr_limit_kib.store(std::clamp(kib, 0, 1024 * 1024), std::memory_order_relaxed);
}

void DownloadFileImpl::Pause() {`],
 ['  base::TimeTicks start(base::TimeTicks::Now());\n  base::TimeTicks now;',`  const int limit = KrLimitKiB();
  base::TimeTicks start(base::TimeTicks::Now());
  if (limit && start < kr_next_read_) {
    source_stream->read_stream_callback()->Reset(base::BindOnce(
        &DownloadFileImpl::StreamActive, weak_factory_.GetWeakPtr(),
        source_stream, MOJO_RESULT_OK));
    task_runner_->PostDelayedTask(FROM_HERE,
        source_stream->read_stream_callback()->callback(),
        std::min(kr_next_read_ - start, base::Milliseconds(250)));
    return;
  }
  base::TimeTicks now;`],
 ['           !should_terminate);\n\n  // If we\'re stopping',`           !should_terminate && !limit);

  // One deadline per file, shared by all parallel ranges on this sequence.
  if (limit && total_incoming_data_size) {
    kr_next_read_ = start + base::Seconds(
        static_cast<double>(total_incoming_data_size) / (1024.0 * limit));
  }
  // If we're stopping`],
 ['  if (state == InputStream::HAS_DATA && now - start > delta &&',`  if (state == InputStream::HAS_DATA && (limit || now - start > delta) &&
      reason == DOWNLOAD_INTERRUPT_REASON_NONE &&`]
])
patch('chrome/browser/ui/views/toolbar/toolbar_view.cc',[
 ['#include "chrome/common/pref_names.h"',`#include "chrome/common/pref_names.h"
#include "components/download/public/common/download_file_impl.h"`],
 ['  struct Action {\n    int id;',`  {
    using File = download::DownloadFileImpl;
    const int cap = File::KrLimitKiB();
    auto* line = list->AddChildView(std::make_unique<views::View>());
    line->SetLayoutManager(std::make_unique<views::BoxLayout>(
        views::BoxLayout::Orientation::kHorizontal,gfx::Insets(),4))->SetDefaultFlex(1);
    for (int speed : {0, 512, 2048, 8192}) {
      const auto name = speed == 0 ? std::u16string(u"↓ ∞") :
          (speed == 512 ? std::u16string(ru ? u"512 КБ/с" : u"512 KB/s") :
           base::NumberToString16(speed / 1024) + (ru ? u" МБ/с" : u" MB/s"));
      auto* key = line->AddChildView(std::make_unique<views::LabelButton>(
          base::BindRepeating([](base::WeakPtr<ToolbarView> bar,int value){
            if (!bar || !bar->kr_widget_) return;
            File::SetKrLimitKiB(value);
            bar->kr_widget_->Close();
          },kr_weak_.GetWeakPtr(),speed),name));
      key->SetTooltipText(ru ? u"Лимит на каждый файл до закрытия браузера" :
                               u"Per-file limit until browser exit");
      key->SetMinSize(gfx::Size(55,32));
      key->SetHorizontalAlignment(gfx::ALIGN_CENTER);
      key->SetEnabledTextColors(SK_ColorWHITE);
      key->SetBackground(views::CreateRoundedRectBackground(
          speed == cap ? SkColorSetRGB(49,108,126) : SkColorSetRGB(45,53,65),15));
    }
  }
  struct Action {
    int id;`]
])
patch('chrome/browser/ui/views/toolbar/toolbar_view.cc',[
 ['#include "components/download/public/common/download_file_impl.h"',`#include "components/download/public/common/download_file_impl.h"
#include <set>
#include "components/download/content/public/all_download_item_notifier.h"`],
 ['class KrTranslate final',fs.readFileSync(path.join(__dirname,'queue.h'),'utf8')+'\nclass KrTranslate final'],
 ['    using File = download::DownloadFileImpl;',`    auto* queue = KrDownloadQueue::From(browser_->GetProfile(),false);
    int limit = queue ? queue->limit() : 0;
    size_t waiting = queue ? queue->waiting() : 0;
    auto queue_title = (ru ? std::u16string(u"Параллельно · ") : std::u16string(u"Parallel · ")) +
        (limit ? base::NumberToString16(limit) : std::u16string(u"∞"));
    if (waiting) queue_title += (ru ? u"    В очереди · " : u"    Queued · ") + base::NumberToString16(waiting);
    auto* button = list->AddChildView(std::make_unique<views::LabelButton>(
        base::BindRepeating([](base::WeakPtr<ToolbarView> owner) {
          if (!owner || !owner->kr_widget_) return;
          auto* q = KrDownloadQueue::From(owner->browser_->GetProfile(),true);
          q->SetLimit(q->limit()==0 ? 1 : q->limit()==1 ? 2 : q->limit()==2 ? 4 : 0);
          owner->kr_widget_->Close();
        },kr_weak_.GetWeakPtr()),queue_title));
    button->SetTooltipText(ru ? u"Менять число одновременных загрузок · 1, 2, 4, ∞" :
                                u"Cycle simultaneous downloads · 1, 2, 4, ∞");
    button->SetMinSize(gfx::Size(250,32));
    button->SetEnabledTextColors(SK_ColorWHITE);
    button->SetHorizontalAlignment(gfx::ALIGN_CENTER);
    button->SetBackground(views::CreateRoundedRectBackground(SkColorSetRGB(43,54,65),16));
    using File = download::DownloadFileImpl;`]
])
patch('chrome/browser/net/profile_network_context_service.cc',[
 ['  registry->RegisterStringPref("kr.target_language", "");',`  registry->RegisterStringPref("kr.target_language", "");
  registry->RegisterIntegerPref("kr.download_folders", 0);`]
])
patch('chrome/browser/download/download_target_determiner.cc',[
 ['    virtual_path_ = target_directory.Append(generated_filename);',`    virtual_path_ = target_directory.Append(generated_filename);
    if (confirmation_reason_ == DownloadConfirmationReason::NONE &&
        !download_prefs_->IsDownloadPathManaged() && !download_->IsTransient() &&
        !download_->IsTemporary() && !download_->IsDangerous() &&
        download_->GetReceivedBytes() == 0) {
      const int categories = GetProfile()->GetPrefs()->GetInteger("kr.download_folders");
      const auto ext = generated_filename.FinalExtension();
      const auto matches = [&](std::initializer_list<base::FilePath::StringType> types) {
        for (const auto& type : types)
          if (base::FilePath::CompareEqualIgnoreCase(ext, type)) return true;
        return false;
      };
      const char* folder = nullptr;
      if ((categories & 1) && matches({FILE_PATH_LITERAL(".png"), FILE_PATH_LITERAL(".jpg"),
          FILE_PATH_LITERAL(".jpeg"), FILE_PATH_LITERAL(".gif"), FILE_PATH_LITERAL(".webp"),
          FILE_PATH_LITERAL(".avif")})) folder = "Images";
      if ((categories & 2) && matches({FILE_PATH_LITERAL(".mp4"), FILE_PATH_LITERAL(".webm"),
          FILE_PATH_LITERAL(".mov"), FILE_PATH_LITERAL(".mkv")})) folder = "Video";
      if ((categories & 4) && matches({FILE_PATH_LITERAL(".mp3"), FILE_PATH_LITERAL(".wav"),
          FILE_PATH_LITERAL(".flac"), FILE_PATH_LITERAL(".ogg"), FILE_PATH_LITERAL(".m4a")})) folder = "Audio";
      if ((categories & 8) && matches({FILE_PATH_LITERAL(".pdf"), FILE_PATH_LITERAL(".txt"),
          FILE_PATH_LITERAL(".docx"), FILE_PATH_LITERAL(".xlsx"), FILE_PATH_LITERAL(".csv"),
          FILE_PATH_LITERAL(".pptx")})) folder = "Documents";
      if ((categories & 16) && matches({FILE_PATH_LITERAL(".zip"), FILE_PATH_LITERAL(".7z"),
          FILE_PATH_LITERAL(".rar"), FILE_PATH_LITERAL(".gz")})) folder = "Archives";
      if (folder) {
        virtual_path_ = target_directory.AppendASCII(folder).Append(generated_filename);
        create_target_directory_ = true;
      }
    }`]
])
patch('chrome/browser/ui/views/toolbar/toolbar_view.cc',[
 ['  struct Action {\n    int id;',`  if (auto* config = browser_->GetProfile()->GetPrefs()) {
    auto* categories = list->AddChildView(std::make_unique<views::View>());
    categories->SetLayoutManager(std::make_unique<views::BoxLayout>(
        views::BoxLayout::Orientation::kHorizontal, gfx::Insets(), 3))->SetDefaultFlex(1);
    struct Folder { int flag; const char16_t* label; const char16_t* en; };
    constexpr Folder folders[] = {{1,u"Фото",u"Images"},{2,u"Видео",u"Video"},
        {4,u"Аудио",u"Audio"},{8,u"Док.",u"Docs"},{16,u"Архив",u"ZIP"}};
    for (const auto& folder : folders) {
      const bool enabled = (config->GetInteger("kr.download_folders") & folder.flag)!=0;
      auto* key = categories->AddChildView(std::make_unique<views::LabelButton>(
          base::BindRepeating([](base::WeakPtr<ToolbarView> bar, int flag){
            if (!bar || !bar->kr_widget_) return;
            auto* p = bar->browser_->GetProfile()->GetPrefs();
            p->SetInteger("kr.download_folders",p->GetInteger("kr.download_folders") ^ flag);
            bar->kr_widget_->Close();
          },kr_weak_.GetWeakPtr(),folder.flag),ru ? folder.label : folder.en));
      key->SetTooltipText(ru ? u"Сохранять эту категорию в отдельную подпапку загрузок" :
                               u"Save this category in a separate downloads subfolder");
      key->SetMinSize(gfx::Size(49,32));
      key->SetHorizontalAlignment(gfx::ALIGN_CENTER);
      key->SetEnabledTextColors(SK_ColorWHITE);
      key->SetBackground(views::CreateRoundedRectBackground(
          enabled ? SkColorSetRGB(49,108,126) : SkColorSetRGB(45,53,65),15));
    }
  }
  struct Action {
    int id;`]
])
patch('components/download/internal/common/download_item_impl.cc',[
 ['#include "components/download/public/common/download_item_impl.h"',`#include "components/download/public/common/download_item_impl.h"
#include "components/download/public/common/download_file_impl.h"`],
 ['  state_ = new_state;',`  state_ = new_state;
  // The public IN_PROGRESS enum also includes target determination.
  // Never let the scheduler pause a job before target resolution.
  if (new_state == IN_PROGRESS_INTERNAL && !IsSavePackageDownload()) {
    SetUserData(&DownloadFileImpl::kKrTransferReady,
                std::make_unique<base::SupportsUserData::Data>());
  } else if (old_state == IN_PROGRESS_INTERNAL) {
    RemoveUserData(&DownloadFileImpl::kKrTransferReady);
  }`]
])
const background='chrome/browser/download/kr_background.h'
fs.copyFileSync(path.join(__dirname,'background.h'),path.join(__dirname,'src',background))
patch('chrome/browser/ui/views/toolbar/toolbar_view.cc',[
 ['#include "components/download/content/public/all_download_item_notifier.h"',`#include "components/download/content/public/all_download_item_notifier.h"
#include "chrome/browser/download/kr_background.h"`],
 ['  struct Action {\n    int id;',`  if (!browser_->GetProfile()->IsOffTheRecord() && !browser_->GetProfile()->IsGuestSession()) {
    const bool keep = KrBackgroundTransfers::Find(browser_->GetProfile()) != nullptr;
    auto* background = list->AddChildView(std::make_unique<views::LabelButton>(
        base::BindRepeating([](base::WeakPtr<ToolbarView> bar) {
          if (!bar || !bar->kr_widget_) return;
          KrBackgroundTransfers::Toggle(bar->browser_->GetProfile());
          bar->kr_widget_->Close();
        },kr_weak_.GetWeakPtr()),
        keep ? (ru ? u"Фоновые загрузки · вкл" : u"Background downloads · on")
             : (ru ? u"Фоновые загрузки · выкл" : u"Background downloads · off")));
    background->SetTooltipText(ru ? u"Завершать активные загрузки после закрытия окна в этом сеансе" :
                                    u"Finish active downloads after closing this window for this session");
    background->SetMinSize(gfx::Size(250,32));
    background->SetEnabledTextColors(SK_ColorWHITE);
    background->SetHorizontalAlignment(gfx::ALIGN_CENTER);
    background->SetBackground(views::CreateRoundedRectBackground(
        keep ? SkColorSetRGB(49,108,126) : SkColorSetRGB(45,53,65),15));
  }
  struct Action {
    int id;`]
])
patch('chrome/browser/ui/unload_controller.cc',[
 ['#include "chrome/browser/download/download_core_service.h"',`#include "chrome/browser/download/download_core_service.h"
#include "chrome/browser/download/kr_background.h"`],
 ['    *num_downloads_blocking = total_download_count;',`    if (auto* transfer = KrBackgroundTransfers::Find(browser_->GetProfile());
        transfer && transfer->CanContinue(total_download_count)) {
      return DownloadCloseType::kOk;
    }
    *num_downloads_blocking = total_download_count;`]
])
const unload=path.join(__dirname,'src/chrome/browser/ui/unload_controller.cc')
fs.appendFileSync(unload,`
KrBackgroundTransfers::KrBackgroundTransfers(Manager* manager) : notifier_(manager,this) {}
KrBackgroundTransfers::~KrBackgroundTransfers() = default;
void KrBackgroundTransfers::OnDownloadCreated(Manager*,Item*) { Schedule(); }
void KrBackgroundTransfers::OnDownloadUpdated(Manager*,Item*) { Schedule(); }
void KrBackgroundTransfers::OnDownloadRemoved(Manager*,Item*) { Schedule(); }
void KrBackgroundTransfers::OnManagerGoingDown(Manager*) {
  weak_.InvalidateWeakPtrs();
  keep_.reset();
}
`)
