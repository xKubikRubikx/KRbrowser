  void Perf(int token, Profile* profile, const base::DictValue& cmd, bool write) {
    auto* state = g_browser_process->local_state();
    auto* prefs = profile->GetPrefs();
    static constexpr char kState[] = "performance_tuning.high_efficiency_mode.state";
    static constexpr char kAggr[] = "performance_tuning.high_efficiency_mode.aggressiveness";
    static constexpr char kMins[] = "performance_tuning.high_efficiency_mode.time_before_discard_in_minutes";
    static constexpr char kEx[] = "performance_tuning.tab_discarding.exceptions_with_time";
    if (!state || !prefs || !state->FindPreference(kState) || !state->FindPreference(kAggr) ||
        !state->FindPreference(kMins) || !prefs->FindPreference(kEx)) {
      return Reply(token, Error("perf-unavailable"));
    }
    const bool locked = !state->FindPreference(kState)->IsUserModifiable() ||
        !state->FindPreference(kAggr)->IsUserModifiable() ||
        !state->FindPreference(kMins)->IsUserModifiable();
    if (write) {
      if (locked || !prefs->FindPreference(kEx)->IsUserModifiable() ||
          !prefs->FindPreference("kr.reduced_motion")->IsUserModifiable()) {
        return Reply(token, Error("locked"));
      }
      const auto enabled = cmd.FindBool("enabled");
      const auto aggr = cmd.FindInt("aggressiveness");
      const auto mins = cmd.FindInt("minutes");
      const auto reduced = cmd.FindBool("reduced");
      const auto* list = cmd.FindList("exceptions");
      if (!enabled || !aggr || !mins || !reduced || !list ||
          *aggr < 0 || *aggr > 2 || *mins < 15 || *mins > 1440 || list->size() > 256) {
        return Reply(token, Error("bad-perf"));
      }
      const auto& old_ex = prefs->GetDict(kEx);
      base::DictValue next_ex;
      for (const auto& item : *list) {
        const auto* raw = item.GetIfString();
        if (!raw) return Reply(token, Error("bad-perf"));
        auto host = base::ToLowerASCII(base::TrimWhitespaceASCII(*raw, base::TRIM_ALL));
        if (host.empty()) continue;
        if (host.size() > 253 || host.find_first_of(" \r\n\t/\\") != std::string::npos) {
          return Reply(token, Error("bad-host"));
        }
        if (const auto* existing = old_ex.Find(host)) {
          next_ex.Set(host, existing->Clone());
        } else {
          next_ex.Set(host, base::TimeToValue(base::Time::Now()));
        }
      }
      state->SetInteger(kState, *enabled ? 2 : 0);
      state->SetInteger(kAggr, *aggr);
      state->SetInteger(kMins, *mins);
      prefs->SetDict(kEx, std::move(next_ex));
      prefs->SetBoolean("kr.reduced_motion", *reduced);
    }
    base::DictValue out;
    out.Set("ok", true);
    out.Set("locked", locked);
    out.Set("enabled", state->GetInteger(kState) != 0);
    out.Set("aggressiveness", state->GetInteger(kAggr));
    out.Set("minutes", state->GetInteger(kMins));
    out.Set("reduced", prefs->GetBoolean("kr.reduced_motion"));
    base::ListValue hosts;
    for (const auto [key, val] : prefs->GetDict(kEx)) {
      hosts.Append(key);
    }
    out.Set("exceptions", std::move(hosts));
    Reply(token, std::move(out));
  }
