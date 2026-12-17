  void ReadShield(int token, Profile* profile) {
    auto* context = profile->GetDefaultStoragePartition()->GetNetworkContext();
    context->GetKrCounts(base::BindOnce(
        &KrNetworkHandler::ReplyCounts, weak_.GetWeakPtr(), token));
  }

  void ReplyCounts(int token, int32_t ads, int32_t trackers, int32_t custom) {
    base::DictValue response;
    response.Set("ok", true);
    response.Set("ads", ads);
    response.Set("trackers", trackers);
    response.Set("custom", custom);
    response.Set("rules", Profile::FromWebUI(web_ui())->GetPrefs()->GetString(
        "kr.filter_rules"));
    Reply(token, std::move(response));
  }

  void SaveShield(int token, Profile* profile, const base::DictValue& cmd) {
    const auto* rules = cmd.FindString("rules");
    const auto* previous = cmd.FindString("previous");
    if (!rules || rules->size() > 65536 || !previous ||
        profile->GetPrefs()->GetString("kr.filter_rules") != *previous) {
      Reply(token, Error("conflict"));
      return;
    }
    if (!network::kr::Parse(*rules)) {
      Reply(token, Error("invalid-rule"));
      return;
    }
    // Check and commit on the profile's UI sequence without an IPC gap.
    profile->GetPrefs()->SetString(network::kr::kRules, *rules);
    ReadShield(token, profile);
  }
