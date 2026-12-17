  void HandleAppearance(int token, Profile* profile, const base::DictValue& cmd,
                        bool save) {
    auto* prefs = profile->GetPrefs();
    const auto& prior = prefs->GetDict(kr_theme::kPref);
    if (save) {
      const auto* expected = cmd.FindDict("previous");
      const int mode = cmd.FindInt("mode").value_or(-1);
      const int brightness = cmd.FindInt("brightness").value_or(0);
      const int contrast = cmd.FindInt("contrast").value_or(0);
      if (!expected || prior != *expected) {
        Reply(token, Error("conflict"));
        return;
      }
      if (mode < 0 || mode > 2 || brightness < 85 || brightness > 115 ||
          contrast < 90 || contrast > 120) {
        Reply(token, Error("invalid-theme"));
        return;
      }
      auto next = prior.Clone();
      next.Set("mode", mode);
      next.Set("brightness", brightness);
      next.Set("contrast", contrast);
      const auto* reset = cmd.FindList("reset");
      if (reset) {
        for (const auto& value : *reset) {
          if (value.is_string()) {
            next.EnsureDict("sites")->Remove(value.GetString());
          }
        }
      }
      prefs->SetDict(kr_theme::kPref, std::move(next));
    }
    base::DictValue reply;
    reply.Set("ok", true);
    reply.Set("theme", prefs->GetDict(kr_theme::kPref).Clone());
    Reply(token, std::move(reply));
  }

