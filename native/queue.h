// Preference for this browser context only. A queued transfer is distinct
// from one paused by the user. Never resume a user-paused or interrupted item.
class KrDownloadQueue final : public base::SupportsUserData::Data,
                              public download::AllDownloadItemNotifier::Observer {
 public:
  using Manager = content::DownloadManager;
  using Item = download::DownloadItem;
  static KrDownloadQueue* From(Profile* profile, bool create) {
    static const int key = 0;
    auto* value = static_cast<KrDownloadQueue*>(profile->GetUserData(&key));
    if (!value && create) {
      auto queue = std::make_unique<KrDownloadQueue>(profile->GetDownloadManager());
      value = queue.get();
      profile->SetUserData(&key, std::move(queue));
    }
    return value;
  }
  explicit KrDownloadQueue(Manager* manager) : notifier_(manager,this) {}
  int limit() const { return limit_; }
  size_t waiting() const { return waiting_.size(); }
  void SetLimit(int n) {
    limit_ = n;
    Schedule();
  }
  void OnDownloadCreated(Manager*, Item*) override { Schedule(); }
  void OnDownloadUpdated(Manager*, Item* item) override {
    if (item->GetState()!=Item::IN_PROGRESS || !item->IsPaused()) {
      waiting_.erase(item->GetGuid());
    }
    Schedule();
  }
  void OnDownloadRemoved(Manager*, Item* item) override {
    waiting_.erase(item->GetGuid());
    Schedule();
  }
  void OnManagerGoingDown(Manager*) override {
    weak_.InvalidateWeakPtrs();
    waiting_.clear();
  }

 private:
  void Schedule() {
    if (scheduled_ || (!limit_ && waiting_.empty())) return;
    scheduled_=true;
    base::SingleThreadTaskRunner::GetCurrentDefault()->PostTask(FROM_HERE,
        base::BindOnce(&KrDownloadQueue::Balance,weak_.GetWeakPtr()));
  }
  void Balance() {
    scheduled_ = false;
    auto* manager = notifier_.GetManager();
    if (!manager) return;
    Manager::DownloadVector items;
    manager->GetAllDownloads(&items);
    std::vector<std::pair<base::Time,std::string>> order;
    for (const auto& item : items) {
      if (item->GetState()!=Item::IN_PROGRESS || !item->GetUserData(&download::DownloadFileImpl::kKrTransferReady) ||
          item->IsTemporary() ||
          item->IsTransient() || item->IsDangerous() ||
          (item->IsPaused() && !waiting_.contains(item->GetGuid()))) continue;
      order.emplace_back(item->GetStartTime(),item->GetGuid());
    }
    std::sort(order.begin(),order.end());
    int active=0;
    for (const auto& entry : order) {
      auto* item = manager->GetDownloadByGuid(entry.second);
      if (!item || !item->GetUserData(&download::DownloadFileImpl::kKrTransferReady) ||
          item->GetState()!=Item::IN_PROGRESS || item->IsDangerous()) continue;
      if (limit_ && active >= limit_) {
        if (!item->IsPaused()) {
          waiting_.insert(entry.second);
          item->Pause();
        }
      } else {
        ++active;
        if (waiting_.erase(entry.second) && item->IsPaused()) item->Resume(false);
      }
    }
  }
  int limit_=0;
  bool scheduled_=false;
  std::set<std::string> waiting_;
  download::AllDownloadItemNotifier notifier_;
  base::WeakPtrFactory<KrDownloadQueue> weak_{this};
};
