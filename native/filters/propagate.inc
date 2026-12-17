  pref_change_registrar_.Init(profile_prefs);
  if (profile_->IsRegularProfile() || profile_->IsIncognitoProfile()) {
    pref_change_registrar_.Add(
        "kr.filter_rules", base::BindRepeating(
            [](Profile* profile) {
              const auto& rules = profile->GetPrefs()->GetString("kr.filter_rules");
              profile->ForEachLoadedStoragePartition(
                  [&](content::StoragePartition* partition) {
                    partition->GetNetworkContext()->SetKrRules(
                        rules, base::DoNothing());
                  });
            }, base::Unretained(profile_.get())));
  }
