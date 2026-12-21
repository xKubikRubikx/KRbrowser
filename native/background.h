#ifndef CHROME_BROWSER_DOWNLOAD_KR_BACKGROUND_H_
#define CHROME_BROWSER_DOWNLOAD_KR_BACKGROUND_H_
#include "base/memory/weak_ptr.h"
#include "base/task/single_thread_task_runner.h"
#include "chrome/browser/lifetime/browser_shutdown.h"
#include "chrome/browser/profiles/profile.h"
#include "components/download/content/public/all_download_item_notifier.h"
#include "components/download/public/common/download_file_impl.h"
#include "components/keep_alive_registry/keep_alive_registry.h"
#include "components/keep_alive_registry/keep_alive_types.h"
#include "components/keep_alive_registry/scoped_keep_alive.h"

// Explicit session opt-in. No launch at login, no private or guest contexts.
class KrBackgroundTransfers final : public base::SupportsUserData::Data,
                                    public download::AllDownloadItemNotifier::Observer {
 public:
  using Manager = content::DownloadManager;
  using Item = download::DownloadItem;
  static KrBackgroundTransfers* Find(Profile* profile) {
    return static_cast<KrBackgroundTransfers*>(profile->GetUserData(&key_));
  }
  static void Toggle(Profile* profile) {
    if (profile->IsOffTheRecord() || profile->IsGuestSession()) return;
    if (Find(profile)) {
      profile->RemoveUserData(&key_);
    } else if (!browser_shutdown::IsTryingToQuit()) {
      auto entry = std::make_unique<KrBackgroundTransfers>(profile->GetDownloadManager());
      entry->Update();
      profile->SetUserData(&key_,std::move(entry));
    }
  }
  explicit KrBackgroundTransfers(Manager* manager);
  ~KrBackgroundTransfers() override;
  bool CanContinue(int count) const {
    if (!keep_ || !notifier_.GetManager() || browser_shutdown::IsTryingToQuit()) return false;
    Manager::DownloadVector files;
    notifier_.GetManager()->GetAllDownloads(&files);
    int active = 0;
    for (const auto& item : files) {
      if (item->GetState() != Item::IN_PROGRESS) continue;
      if (!Eligible(item.get())) return false;
      ++active;
    }
    return active>0 && active==count;
  }
  void OnDownloadCreated(Manager*, Item*) override;
  void OnDownloadUpdated(Manager*, Item*) override;
  void OnDownloadRemoved(Manager*, Item*) override;
  void OnManagerGoingDown(Manager*) override;
 private:
  static bool Eligible(Item* item) {
    return item->GetState()==Item::IN_PROGRESS && !item->IsTransient() &&
        !item->IsTemporary() && !item->IsDangerous() && !item->IsPaused() &&
        item->GetUserData(&download::DownloadFileImpl::kKrTransferReady);
  }
  void Schedule() {
    if (pending_) return;
    pending_=true;
    base::SingleThreadTaskRunner::GetCurrentDefault()->PostTask(FROM_HERE,
        base::BindOnce(&KrBackgroundTransfers::Update,weak_.GetWeakPtr()));
  }
  void Update() {
    pending_=false;
    auto* manager=notifier_.GetManager();
    if (!manager) return;
    Manager::DownloadVector files;
    manager->GetAllDownloads(&files);
    for (const auto& item : files) {
      if (!Eligible(item.get())) continue;
      if (!keep_ && !browser_shutdown::IsTryingToQuit() &&
          !KeepAliveRegistry::GetInstance()->IsShuttingDown()) {
        keep_=std::make_unique<ScopedKeepAlive>(
            KeepAliveOrigin::BACKGROUND_MODE_MANAGER,KeepAliveRestartOption::DISABLED);
      }
      return;
    }
    keep_.reset();
  }
  inline static constexpr int key_=0;
  bool pending_=false;
  download::AllDownloadItemNotifier notifier_;
  std::unique_ptr<ScopedKeepAlive> keep_;
  base::WeakPtrFactory<KrBackgroundTransfers> weak_{this};
};
#endif
