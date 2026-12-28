  static std::string DetectWindowsUiLang() {
#if BUILDFLAG(IS_WIN)
    const LANGID lid = ::GetUserDefaultUILanguage();
    if (PRIMARYLANGID(lid) == LANG_RUSSIAN) return "ru";
#endif
    return "en";
  }

  static bool IsSupportedUiLang(std::string_view lang) {
    return lang == "ru" || lang == "en";
  }

  static std::string ResolveUiLang(std::string_view mode) {
    if (IsSupportedUiLang(mode)) return std::string(mode);
    return DetectWindowsUiLang();
  }

  static std::string ToChromiumAppLocale(std::string_view lang) {
    if (lang == "ru") return "ru";
    return "en-US";
  }

  void KrSettings(int token, Profile* profile, const base::DictValue& cmd, bool write) {
    auto* prefs = profile->GetPrefs();
    auto* local = g_browser_process ? g_browser_process->local_state() : nullptr;
    auto read_bool = [](PrefService* svc, const char* key, bool fallback) -> bool {
      if (!svc || !svc->FindPreference(key)) return fallback;
      return svc->GetBoolean(key);
    };
    auto read_int = [](PrefService* svc, const char* key, int fallback) -> int {
      if (!svc || !svc->FindPreference(key)) return fallback;
      return svc->GetInteger(key);
    };
    auto read_str = [](PrefService* svc, const char* key, const char* fallback) -> std::string {
      if (!svc || !svc->FindPreference(key)) return fallback;
      return svc->GetString(key);
    };
    auto write_bool = [](PrefService* svc, const char* key, const base::DictValue& src,
                         const char* field) {
      if (!svc || !svc->FindPreference(key) || !svc->IsUserModifiablePreference(key)) return;
      if (auto v = src.FindBool(field)) {
        svc->SetBoolean(key, *v);
      }
    };

    if (write) {
      write_bool(prefs, "bookmark_bar.show_on_all_tabs", cmd, "bookmarkBar");
      write_bool(prefs, "download.prompt_for_download", cmd, "promptDownload");
      write_bool(prefs, "safebrowsing.enabled", cmd, "safeBrowsing");
      write_bool(prefs, "translate.enabled", cmd, "translate");
      write_bool(prefs, "kr.translate_fallback_enabled", cmd, "translateFallback");
      write_bool(prefs, "signin.allowed", cmd, "signinAllowed");
      write_bool(prefs, "alternate_error_pages.enabled", cmd, "alternateErrorPages");
      write_bool(prefs, "url_keyed_anonymized_data_collection.enabled", cmd, "urlMetrics");
      write_bool(prefs, "kr.reduced_motion", cmd, "reducedMotion");
      write_bool(local, "hardware_acceleration_mode.enabled", cmd, "hwAccel");
      write_bool(local, "background_mode.enabled", cmd, "backgroundMode");
      if (auto startup = cmd.FindInt("restoreOnStartup")) {
        if ((*startup == 1 || *startup == 5) &&
            prefs->FindPreference("session.restore_on_startup") &&
            prefs->IsUserModifiablePreference("session.restore_on_startup")) {
          prefs->SetInteger("session.restore_on_startup", *startup);
        }
      }
      if (const auto* ul = cmd.FindString("uiLang")) {
        if ((*ul == "auto" || IsSupportedUiLang(*ul)) &&
            prefs->FindPreference("kr.ui_lang") &&
            prefs->IsUserModifiablePreference("kr.ui_lang")) {
          prefs->SetString("kr.ui_lang", *ul);
          const std::string resolved = ResolveUiLang(*ul);
          if (local && local->FindPreference("intl.app_locale") &&
              local->IsUserModifiablePreference("intl.app_locale")) {
            local->SetString("intl.app_locale", ToChromiumAppLocale(resolved));
          }
        }
      }
      if (const auto* langs = cmd.FindString("acceptLanguages")) {
        if (!langs->empty() && langs->size() <= 128 &&
            prefs->FindPreference("intl.accept_languages") &&
            prefs->IsUserModifiablePreference("intl.accept_languages")) {
          prefs->SetString("intl.accept_languages", *langs);
        }
      }
      if (const auto* sl = cmd.FindString("smartLayout")) {
        if ((*sl == "auto" || *sl == "hint" || *sl == "off") &&
            prefs->FindPreference("kr.smart_layout") &&
            prefs->IsUserModifiablePreference("kr.smart_layout")) {
          prefs->SetString("kr.smart_layout", *sl);
        }
      }
      if (const auto* st = cmd.FindString("selectionTranslate")) {
        if ((*st == "smart" || *st == "foreign" || *st == "off") &&
            prefs->FindPreference("kr.selection_translate") &&
            prefs->IsUserModifiablePreference("kr.selection_translate")) {
          prefs->SetString("kr.selection_translate", *st);
        }
      }
      if (prefs->FindPreference("kr.privacy") &&
          prefs->IsUserModifiablePreference("kr.privacy")) {
        auto next = prefs->GetDict("kr.privacy").Clone();
        bool changed = false;
        if (auto plevel = cmd.FindInt("privacyLevel");
            plevel && *plevel >= 0 && *plevel <= 2) {
          next.Set("default", *plevel);
          changed = true;
        }
        if (auto putc = cmd.FindBool("privacyUtc")) {
          next.Set("utc", *putc);
          changed = true;
        }
        if (auto pgpc = cmd.FindBool("privacyGpc")) {
          next.Set("gpc", *pgpc);
          changed = true;
        }
        if (const auto* add_site = cmd.FindString("privacyAddSite")) {
          std::string host = base::ToLowerASCII(
              base::TrimWhitespaceASCII(*add_site, base::TRIM_ALL));
          if (host.starts_with("https://")) host.erase(0, 8);
          else if (host.starts_with("http://")) host.erase(0, 7);
          const size_t slash = host.find('/');
          if (slash != std::string::npos) host.resize(slash);
          const size_t colon = host.find(':');
          if (colon != std::string::npos) host.resize(colon);
          if (!host.empty() && host.size() <= 253 &&
              host.find_first_not_of("abcdefghijklmnopqrstuvwxyz0123456789.-") ==
                  std::string::npos) {
            next.EnsureDict("sites")->Set(host, 0);
            changed = true;
          }
        }
        if (const auto* rm_site = cmd.FindString("privacyRemoveSite")) {
          if (auto* sites = next.FindDict("sites")) {
            sites->Remove(*rm_site);
            changed = true;
          }
        }
        if (changed) {
          prefs->SetDict("kr.privacy", std::move(next));
        }
      }
      prefs->CommitPendingWrite();
      if (local) local->CommitPendingWrite();
    }

    base::DictValue out;
    out.Set("ok", true);
    out.Set("bookmarkBar", read_bool(prefs, "bookmark_bar.show_on_all_tabs", true));
    out.Set("promptDownload", read_bool(prefs, "download.prompt_for_download", false));
    out.Set("downloadDir", read_str(prefs, "download.default_directory", ""));
    out.Set("safeBrowsing", read_bool(prefs, "safebrowsing.enabled", true));
    out.Set("translate", read_bool(prefs, "translate.enabled", false));
    out.Set("translateFallback", read_bool(prefs, "kr.translate_fallback_enabled", true));
    out.Set("signinAllowed", read_bool(prefs, "signin.allowed", false));
    out.Set("alternateErrorPages", read_bool(prefs, "alternate_error_pages.enabled", false));
    out.Set("urlMetrics", read_bool(prefs, "url_keyed_anonymized_data_collection.enabled", false));
    out.Set("reducedMotion", read_bool(prefs, "kr.reduced_motion", false));
    out.Set("restoreOnStartup", read_int(prefs, "session.restore_on_startup", 5));
    const std::string sys_lang = DetectWindowsUiLang();
    const std::string ui_lang = read_str(prefs, "kr.ui_lang", "auto");
    const std::string cfg_locale = base::i18n::GetConfiguredLocale();
    const std::string eff_lang = cfg_locale.starts_with("ru") ? "ru" : "en";
    const std::string default_accept = (eff_lang == "ru") ? "ru-RU,ru,en-US,en" : "en-US,en";
    out.Set("uiLang", ui_lang);
    out.Set("effectiveLang", eff_lang);
    out.Set("systemLang", sys_lang);
    out.Set("appLocale", read_str(local, "intl.app_locale", cfg_locale.c_str()));
    out.Set("acceptLanguages", read_str(prefs, "intl.accept_languages", default_accept.c_str()));
    out.Set("smartLayout", read_str(prefs, "kr.smart_layout", "auto"));
    out.Set("selectionTranslate", read_str(prefs, "kr.selection_translate", "smart"));
    out.Set("hwAccel", read_bool(local, "hardware_acceleration_mode.enabled", true));
    out.Set("backgroundMode", read_bool(local, "background_mode.enabled", false));
    int privacy_level = 1;
    bool privacy_utc = false;
    bool privacy_gpc = true;
    base::ListValue privacy_sites;
    if (prefs->FindPreference("kr.privacy")) {
      const auto& pdict = prefs->GetDict("kr.privacy");
      privacy_level = std::clamp(pdict.FindInt("default").value_or(1), 0, 2);
      privacy_utc = pdict.FindBool("utc").value_or(false);
      privacy_gpc = pdict.FindBool("gpc").value_or(true);
      if (const auto* sites = pdict.FindDict("sites")) {
        for (const auto [host, val] : *sites) {
          base::DictValue item;
          item.Set("host", host);
          item.Set("level", val.is_int() ? val.GetInt() : 0);
          privacy_sites.Append(std::move(item));
        }
      }
    }
    out.Set("privacyLevel", privacy_level);
    out.Set("privacyUtc", privacy_utc);
    out.Set("privacyGpc", privacy_gpc);
    out.Set("privacySites", std::move(privacy_sites));
    out.Set("profilePath", profile->GetPath().AsUTF8Unsafe());
    Reply(token, std::move(out));
  }
