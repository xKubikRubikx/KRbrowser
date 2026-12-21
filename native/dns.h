  void Dns(int token,const base::DictValue& cmd,bool write) {
    auto* state=g_browser_process->local_state();
    auto* reader=SystemNetworkContextManager::GetStubResolverConfigReader();
    if (!state || !reader) return Reply(token,Error("dns-unavailable"));
    auto actual=reader->GetSecureDnsConfiguration(true);
    const bool locked=actual.management_mode()!=SecureDnsConfig::ManagementMode::kNoOverride ||
        !state->FindPreference(prefs::kDnsOverHttpsMode)->IsUserModifiable() ||
        !state->FindPreference(prefs::kDnsOverHttpsTemplates)->IsUserModifiable();
    if (write) {
      const auto* mode=cmd.FindString("mode");
      const auto* url=cmd.FindString("url");
      const auto* previous=cmd.FindString("previous");
      const auto* prior_mode=cmd.FindString("priorMode");
      if (locked || !mode || !url || !previous || !prior_mode ||
          *previous!=state->GetString(prefs::kDnsOverHttpsTemplates) ||
          *prior_mode!=state->GetString(prefs::kDnsOverHttpsMode))
        return Reply(token,Error("conflict"));
      if (*mode=="secure") {
        const GURL endpoint(*url);
        if (url->size()>2048 || url->find_first_of(" \r\n\t")!=std::string::npos ||
            !endpoint.is_valid() || !endpoint.SchemeIs("https") ||
            endpoint.has_username() || endpoint.has_password() || endpoint.has_ref() ||
            !net::DnsOverHttpsServerConfig::FromString(*url))
          return Reply(token,Error("bad-dns"));
        state->SetString(prefs::kDnsOverHttpsTemplates,*url);
        state->SetString(prefs::kDnsOverHttpsMode,*mode);
      } else if (*mode=="automatic" || *mode=="off") {
        state->SetString(prefs::kDnsOverHttpsMode,*mode);
        state->ClearPref(prefs::kDnsOverHttpsTemplates);
      } else return Reply(token,Error("bad-dns"));
      actual=reader->GetSecureDnsConfiguration(true);
    }
    base::DictValue result;
    result.Set("ok",true);
    result.Set("locked",locked);
    result.Set("mode",state->GetString(prefs::kDnsOverHttpsMode));
    result.Set("effective",SecureDnsConfig::ModeToString(actual.mode()));
    result.Set("url",state->GetString(prefs::kDnsOverHttpsTemplates));
    base::ListValue providers;
    for (const auto& provider:net::DohProviderEntry::GetList()) {
      if (!provider->display_globally || provider->ui_name.empty() ||
          !base::FeatureList::IsEnabled(provider->feature.get())) continue;
      base::DictValue entry;
      entry.Set("title",std::string(provider->ui_name));
      entry.Set("url",provider->doh_server_config.server_template());
      entry.Set("policy",std::string(provider->privacy_policy));
      providers.Append(std::move(entry));
    }
    result.Set("providers",std::move(providers));
    Reply(token,std::move(result));
  }
