  struct DetectedBrowser {
    std::string id;
    std::string name_ru;
    std::string name_en;
    std::vector<base::FilePath> profile_dirs;
  };

  struct ImportedTile {
    std::string url;
    std::string name;
  };

  struct ImportedVisit {
    std::string url;
    std::string title;
    int visit_count = 1;
    int typed_count = 0;
    int64_t last_visit_us = 0;
  };

  static base::FilePath GetEnvDir(const wchar_t* name) {
    wchar_t buf[32768];
    DWORD len = ::GetEnvironmentVariableW(name, buf, std::size(buf));
    if (len == 0 || len >= std::size(buf)) return base::FilePath();
    return base::FilePath(std::wstring(buf, len));
  }

  static bool CopySharedFileToTemp(const base::FilePath& src,
                                   base::FilePath* out_tmp,
                                   uint64_t max_bytes = 160ULL * 1024 * 1024) {
    base::win::ScopedHandle h(::CreateFileW(
        src.value().c_str(), GENERIC_READ,
        FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr,
        OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, nullptr));
    if (!h.is_valid()) return false;
    LARGE_INTEGER sz{};
    if (!::GetFileSizeEx(h.get(), &sz) || sz.QuadPart <= 0 ||
        static_cast<uint64_t>(sz.QuadPart) > max_bytes) {
      return false;
    }
    base::FilePath tmp;
    if (!base::CreateTemporaryFile(&tmp)) return false;
    base::win::ScopedHandle out(::CreateFileW(
        tmp.value().c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS,
        FILE_ATTRIBUTE_TEMPORARY, nullptr));
    if (!out.is_valid()) {
      base::DeleteFile(tmp);
      return false;
    }
    std::vector<char> buf(65536);
    uint64_t copied = 0;
    DWORD read_bytes = 0;
    while (::ReadFile(h.get(), buf.data(), static_cast<DWORD>(buf.size()),
                      &read_bytes, nullptr) &&
           read_bytes > 0) {
      copied += read_bytes;
      if (copied > max_bytes) {
        out.Close();
        base::DeleteFile(tmp);
        return false;
      }
      DWORD written = 0;
      if (!::WriteFile(out.get(), buf.data(), read_bytes, &written, nullptr) ||
          written != read_bytes) {
        out.Close();
        base::DeleteFile(tmp);
        return false;
      }
    }
    *out_tmp = std::move(tmp);
    return true;
  }

  static bool ReadProtoVarint(std::string_view raw,
                              size_t end,
                              size_t& pos,
                              uint64_t& val) {
    val = 0;
    unsigned shift = 0;
    while (pos < end && shift < 64) {
      uint8_t b = static_cast<uint8_t>(raw[pos++]);
      val |= static_cast<uint64_t>(b & 0x7Fu) << shift;
      if ((b & 0x80u) == 0) return true;
      shift += 7;
    }
    return false;
  }

  static bool SkipProtoField(std::string_view raw,
                             size_t end,
                             size_t& pos,
                             uint64_t wtype) {
    if (wtype == 0) {
      uint64_t dummy = 0;
      return ReadProtoVarint(raw, end, pos, dummy);
    }
    if (wtype == 1) {
      if (end - pos < 8) return false;
      pos += 8;
      return true;
    }
    if (wtype == 2) {
      uint64_t len = 0;
      if (!ReadProtoVarint(raw, end, pos, len) || len > end - pos) return false;
      pos += static_cast<size_t>(len);
      return true;
    }
    if (wtype == 5) {
      if (end - pos < 4) return false;
      pos += 4;
      return true;
    }
    return false;
  }

  static std::string SanitizeUtf8(std::string_view input, size_t max_chars) {
    if (!base::IsStringUTF8(input)) return std::string();
    std::u16string u16 = base::UTF8ToUTF16(input);
    if (u16.size() > max_chars) {
      u16.resize(max_chars);
      if (!u16.empty() && u16.back() >= 0xD800 && u16.back() <= 0xDBFF) {
        u16.pop_back();
      }
    }
    std::string out = base::UTF16ToUTF8(u16);
    return base::IsStringUTF8(out) ? out : std::string();
  }

  static void ParseYandexTabloFile(const base::FilePath& path,
                                   std::vector<ImportedTile>& tiles,
                                   std::set<std::string>& seen) {
    std::string raw_buf;
    if (!base::ReadFileToStringWithMaxSize(path, &raw_buf, 4 * 1024 * 1024))
      return;
    const std::string_view raw(raw_buf);
    const size_t end = raw.size();
    size_t pos = 0;
    while (pos < end && tiles.size() < 48) {
      uint64_t tag = 0;
      if (!ReadProtoVarint(raw, end, pos, tag) || tag == 0) break;
      uint64_t fnum = tag >> 3;
      uint64_t wtype = tag & 7;
      if (fnum == 2 && wtype == 2) {
        uint64_t len = 0;
        if (!ReadProtoVarint(raw, end, pos, len) || len > end - pos) break;
        size_t f2_end = pos + static_cast<size_t>(len);
        size_t p2 = pos;
        pos = f2_end;
        while (p2 < f2_end) {
          uint64_t t2 = 0;
          if (!ReadProtoVarint(raw, f2_end, p2, t2) || t2 == 0) break;
          if ((t2 >> 3) == 1 && (t2 & 7) == 2) {
            uint64_t l1 = 0;
            if (!ReadProtoVarint(raw, f2_end, p2, l1) || l1 > f2_end - p2) break;
            size_t m1_end = p2 + static_cast<size_t>(l1);
            size_t pm = p2;
            p2 = m1_end;
            std::string url_str;
            std::string title_str;
            while (pm < m1_end) {
              uint64_t tm = 0;
              if (!ReadProtoVarint(raw, m1_end, pm, tm) || tm == 0) break;
              uint64_t mf = tm >> 3, mw = tm & 7;
              if (mf == 1 && mw == 2) {
                uint64_t lu = 0;
                if (!ReadProtoVarint(raw, m1_end, pm, lu) || lu > m1_end - pm) break;
                url_str.assign(raw.substr(pm, static_cast<size_t>(lu)));
                pm += static_cast<size_t>(lu);
              } else if (mf == 18 && mw == 2) {
                uint64_t l18 = 0;
                if (!ReadProtoVarint(raw, m1_end, pm, l18) || l18 > m1_end - pm) break;
                size_t m18_end = pm + static_cast<size_t>(l18);
                size_t p18 = pm;
                pm = m18_end;
                while (p18 < m18_end) {
                  uint64_t t18 = 0;
                  if (!ReadProtoVarint(raw, m18_end, p18, t18) || t18 == 0) break;
                  if ((t18 >> 3) == 1 && (t18 & 7) == 2) {
                    uint64_t lt = 0;
                    if (!ReadProtoVarint(raw, m18_end, p18, lt) || lt > m18_end - p18) break;
                    if (lt > 0 && lt <= 240 && title_str.empty()) {
                      title_str.assign(raw.substr(p18, static_cast<size_t>(lt)));
                    }
                    p18 += static_cast<size_t>(lt);
                  } else if (!SkipProtoField(raw, m18_end, p18, t18 & 7)) {
                    break;
                  }
                }
              } else if (!SkipProtoField(raw, m1_end, pm, mw)) {
                break;
              }
            }
            GURL gurl(url_str);
            if (PortableUrl(gurl) && seen.insert(gurl.spec()).second) {
              std::string clean_name = SanitizeUtf8(title_str, 72);
              if (clean_name.empty()) clean_name = gurl.host();
              tiles.push_back({gurl.spec(), std::move(clean_name)});
            }
          } else if (!SkipProtoField(raw, f2_end, p2, t2 & 7)) {
            break;
          }
        }
      } else if (!SkipProtoField(raw, end, pos, wtype)) {
        break;
      }
    }
  }

  static void ParseTopSitesDb(const base::FilePath& path,
                              std::vector<ImportedTile>& tiles,
                              std::set<std::string>& seen) {
    base::FilePath tmp;
    if (!CopySharedFileToTemp(path, &tmp, 16ULL * 1024 * 1024)) return;
    {
      sql::Database db(sql::DatabaseOptions().set_exclusive_locking(false),
                       sql::Database::Tag("History"));
      db.set_mmap_disabled();
      db.set_error_callback(base::BindRepeating([](int, sql::Statement*) {}));
      if (db.Open(tmp) && db.DoesTableExist("top_sites")) {
        sql::Statement st(db.GetUniqueStatement(
            "SELECT url, title FROM top_sites ORDER BY url_rank ASC LIMIT 24"));
        while (st.is_valid() && st.Step() && tiles.size() < 48) {
          GURL gurl(st.ColumnString(0));
          if (!PortableUrl(gurl) || !seen.insert(gurl.spec()).second) continue;
          std::string name = SanitizeUtf8(st.ColumnString(1), 72);
          if (name.empty()) name = gurl.host();
          tiles.push_back({gurl.spec(), std::move(name)});
        }
      }
      db.Close();
    }
    base::DeleteFile(tmp);
  }

  static void ParseHistoryDb(const base::FilePath& path,
                             std::vector<ImportedVisit>& visits,
                             std::set<std::string>& seen) {
    base::FilePath tmp;
    if (!CopySharedFileToTemp(path, &tmp, 160ULL * 1024 * 1024)) return;
    {
      sql::Database db(sql::DatabaseOptions().set_exclusive_locking(false),
                       sql::Database::Tag("History"));
      db.set_mmap_disabled();
      db.set_error_callback(base::BindRepeating([](int, sql::Statement*) {}));
      if (db.Open(tmp) && db.DoesTableExist("urls")) {
        sql::Statement st(db.GetUniqueStatement(
            "SELECT url, title, visit_count, typed_count, last_visit_time "
            "FROM urls WHERE hidden = 0 AND last_visit_time > 0 "
            "ORDER BY last_visit_time DESC LIMIT 3000"));
        while (st.is_valid() && st.Step() && visits.size() < 3000) {
          GURL gurl(st.ColumnString(0));
          if (!PortableUrl(gurl) || !seen.insert(gurl.spec()).second) continue;
          ImportedVisit v;
          v.url = gurl.spec();
          v.title = SanitizeUtf8(st.ColumnString(1), 256);
          v.visit_count = std::clamp(st.ColumnInt(2), 1, 1000000);
          v.typed_count = std::clamp(st.ColumnInt(3), 0, 1000000);
          v.last_visit_us = st.ColumnInt64(4);
          visits.push_back(std::move(v));
        }
      }
      db.Close();
    }
    base::DeleteFile(tmp);
  }

  static std::vector<DetectedBrowser> FindLocalBrowsersOnBg() {
    std::vector<DetectedBrowser> list;
    auto add_multi = [&](const char* id, const char* ru, const char* en,
                         const base::FilePath& base_dir, const wchar_t* rel,
                         bool single_profile) {
      if (base_dir.empty()) return;
      base::FilePath root = base_dir.Append(rel);
      if (!base::DirectoryExists(root)) return;
      std::vector<base::FilePath> dirs;
      if (single_profile) {
        dirs.push_back(root);
      } else {
        for (const wchar_t* sub :
             {L"Default", L"Profile 1", L"Profile 2", L"Profile 3",
              L"Profile 4", L"Profile 5"}) {
          base::FilePath d = root.Append(sub);
          if (base::DirectoryExists(d)) dirs.push_back(std::move(d));
        }
      }
      if (!dirs.empty()) list.push_back({id, ru, en, std::move(dirs)});
    };
    base::FilePath local_app = GetEnvDir(L"LOCALAPPDATA");
    base::FilePath roaming_app = GetEnvDir(L"APPDATA");
    add_multi("yandex", "Яндекс Браузер", "Yandex Browser", local_app,
              L"Yandex\\YandexBrowser\\User Data", false);
    add_multi("chrome", "Google Chrome", "Google Chrome", local_app,
              L"Google\\Chrome\\User Data", false);
    add_multi("edge", "Microsoft Edge", "Microsoft Edge", local_app,
              L"Microsoft\\Edge\\User Data", false);
    add_multi("brave", "Brave", "Brave", local_app,
              L"BraveSoftware\\Brave-Browser\\User Data", false);
    add_multi("opera", "Opera", "Opera", roaming_app,
              L"Opera Software\\Opera Stable", true);
    add_multi("operagx", "Opera GX", "Opera GX", roaming_app,
              L"Opera Software\\Opera GX Stable", true);
    return list;
  }

  static void CollectJsonBookmarks(const base::DictValue& node,
                                   int parent,
                                   int depth,
                                   base::ListValue& rows,
                                   int& url_count,
                                   std::set<std::string>& seen_urls) {
    if (depth > 60 || rows.size() >= 29000) return;
    const auto* type = node.FindString("type");
    const auto* name = node.FindString("name");
    if (type && *type == "url") {
      const auto* url_str = node.FindString("url");
      if (url_str) {
        GURL g(*url_str);
        if (PortableUrl(g) && seen_urls.insert(g.spec()).second) {
          base::DictValue row;
          row.Set("parent", parent);
          row.Set("title", name ? *name : g.spec());
          row.Set("url", g.spec());
          rows.Append(std::move(row));
          ++url_count;
        }
      }
      return;
    }
    if (const auto* children = node.FindList("children")) {
      int next_parent = parent;
      if (name && !name->empty() && depth > 1) {
        base::DictValue f;
        f.Set("parent", parent);
        f.Set("title", *name);
        next_parent = static_cast<int>(rows.size());
        rows.Append(std::move(f));
      }
      for (const auto& ch : *children) {
        if (ch.is_dict()) {
          CollectJsonBookmarks(ch.GetDict(), next_parent, depth + 1, rows,
                               url_count, seen_urls);
        }
      }
    }
  }

  static int ParseChromiumBookmarksFile(const base::FilePath& path,
                                        base::ListValue* out_rows,
                                        std::set<std::string>& seen_urls) {
    std::string raw;
    if (!base::ReadFileToStringWithMaxSize(path, &raw, 16 * 1024 * 1024))
      return 0;
    auto parsed = base::JSONReader::Read(raw, base::JSON_PARSE_RFC);
    if (!parsed || !parsed->is_dict()) return 0;
    const auto* roots = parsed->GetDict().FindDict("roots");
    if (!roots) return 0;
    base::ListValue local_rows;
    base::ListValue& target = out_rows ? *out_rows : local_rows;
    int urls = 0;
    for (const char* key : {"bookmark_bar", "other", "synced"}) {
      if (const auto* r = roots->FindDict(key)) {
        CollectJsonBookmarks(*r, -1, 1, target, urls, seen_urls);
      }
    }
    return urls;
  }

  static void CollectBrowserTilesForDirs(
      const std::string& browser_id,
      const std::vector<base::FilePath>& dirs,
      std::vector<ImportedTile>& tiles) {
    std::set<std::string> seen;
    for (const auto& dir : dirs) {
      if (browser_id == "yandex") {
        base::FilePath tablo = dir.AppendASCII("Tablo");
        if (base::PathExists(tablo)) ParseYandexTabloFile(tablo, tiles, seen);
      }
      if (tiles.empty()) {
        base::FilePath top = dir.AppendASCII("Top Sites");
        if (base::PathExists(top)) ParseTopSitesDb(top, tiles, seen);
      }
    }
  }

  // Privacy-safe detection: checks ONLY folder/file presence — NEVER reads or
  // parses Bookmarks, Tablo, Top Sites or History before explicit user consent.
  static base::DictValue DetectOnBg() {
    auto browsers = FindLocalBrowsersOnBg();
    base::ListValue found;
    for (const auto& b : browsers) {
      base::ListValue profiles_out;
      bool any_tablo = false, any_bm = false, any_hist = false;
      for (const auto& dir : b.profile_dirs) {
        const bool has_tablo =
            (b.id == "yandex" && base::PathExists(dir.AppendASCII("Tablo"))) ||
            base::PathExists(dir.AppendASCII("Top Sites"));
        const bool has_bm = base::PathExists(dir.AppendASCII("Bookmarks"));
        const bool has_hist = base::PathExists(dir.AppendASCII("History"));
        if (!has_tablo && !has_bm && !has_hist) continue;
        any_tablo |= has_tablo;
        any_bm |= has_bm;
        any_hist |= has_hist;
        base::DictValue p;
        p.Set("id", dir.BaseName().AsUTF8Unsafe());
        p.Set("hasTablo", has_tablo);
        p.Set("hasBookmarks", has_bm);
        p.Set("hasHistory", has_hist);
        profiles_out.Append(std::move(p));
      }
      if (!profiles_out.empty()) {
        base::DictValue item;
        item.Set("id", b.id);
        item.Set("nameRu", b.name_ru);
        item.Set("nameEn", b.name_en);
        item.Set("hasTablo", any_tablo);
        item.Set("hasBookmarks", any_bm);
        item.Set("hasHistory", any_hist);
        item.Set("profiles", std::move(profiles_out));
        found.Append(std::move(item));
      }
    }
    base::DictValue reply;
    reply.Set("ok", true);
    reply.Set("browsers", std::move(found));
    return reply;
  }

  struct LoadedBrowserImport {
    bool ok = false;
    std::string name_ru;
    std::string name_en;
    int bookmark_count = 0;
    base::ListValue rows;
    std::vector<ImportedTile> tiles;
    std::vector<ImportedVisit> visits;
  };

  static LoadedBrowserImport LoadBrowserOnBg(std::string target_id,
                                             std::string target_profile,
                                             bool want_tablo,
                                             bool want_bookmarks,
                                             bool want_history) {
    LoadedBrowserImport res;
    for (const auto& b : FindLocalBrowsersOnBg()) {
      if (b.id != target_id) continue;
      res.name_ru = b.name_ru;
      res.name_en = b.name_en;
      std::vector<base::FilePath> selected_dirs;
      for (const auto& dir : b.profile_dirs) {
        if (target_profile.empty() || target_profile == "all" ||
            dir.BaseName().AsUTF8Unsafe() == target_profile) {
          selected_dirs.push_back(dir);
        }
      }
      if (selected_dirs.empty()) break;
      if (want_bookmarks) {
        std::set<std::string> seen_bm;
        for (const auto& dir : selected_dirs) {
          res.bookmark_count += ParseChromiumBookmarksFile(
              dir.AppendASCII("Bookmarks"), &res.rows, seen_bm);
        }
      }
      if (want_tablo) {
        CollectBrowserTilesForDirs(b.id, selected_dirs, res.tiles);
      }
      if (want_history) {
        std::set<std::string> seen_hist;
        for (const auto& dir : selected_dirs) {
          base::FilePath hist = dir.AppendASCII("History");
          if (base::PathExists(hist)) {
            ParseHistoryDb(hist, res.visits, seen_hist);
          }
        }
      }
      res.ok = (res.bookmark_count > 0 || !res.tiles.empty() ||
                !res.visits.empty());
      break;
    }
    return res;
  }

  void AutoImport(int token,
                  Profile* profile,
                  const base::DictValue& cmd,
                  bool execute) {
    if (!execute) {
      base::ThreadPool::PostTaskAndReplyWithResult(
          FROM_HERE, {base::MayBlock(), base::TaskPriority::USER_VISIBLE},
          base::BindOnce(&KrNetworkHandler::DetectOnBg),
          base::BindOnce(&KrNetworkHandler::Reply, weak_.GetWeakPtr(), token));
      return;
    }
    const auto* id = cmd.FindString("id");
    if (!id || id->empty()) return Reply(token, Error("invalid"));
    const std::string target_profile =
        cmd.FindString("profile") ? *cmd.FindString("profile") : std::string();
    const bool want_tablo = cmd.FindBool("tablo").value_or(true);
    const bool want_bookmarks = cmd.FindBool("bookmarks").value_or(true);
    const bool want_history = cmd.FindBool("history").value_or(true);
    base::ThreadPool::PostTaskAndReplyWithResult(
        FROM_HERE, {base::MayBlock(), base::TaskPriority::USER_VISIBLE},
        base::BindOnce(&KrNetworkHandler::LoadBrowserOnBg, *id, target_profile,
                       want_tablo, want_bookmarks, want_history),
        base::BindOnce(&KrNetworkHandler::ApplyBrowserImport,
                       weak_.GetWeakPtr(), token));
  }

  void ApplyBrowserImport(int token, LoadedBrowserImport loaded) {
    auto* profile = Profile::FromWebUI(web_ui());
    if (!profile || !loaded.ok) return Reply(token, Error("empty"));

    int imported_bm = 0;
    if (loaded.bookmark_count > 0) {
      auto* model = BookmarkModelFactory::GetForBrowserContext(profile);
      if (model && model->loaded()) {
        model->BeginExtensiveChanges();
        const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
        const auto* root_folder = model->AddFolder(
            model->bookmark_bar_node(),
            model->bookmark_bar_node()->children().size(),
            base::UTF8ToUTF16(std::string(ru ? "Импорт · " : "Import · ") +
                              (ru ? loaded.name_ru : loaded.name_en)));
        std::vector<const Node*> nodes;
        nodes.reserve(loaded.rows.size());
        for (const auto& item : loaded.rows) {
          if (!item.is_dict()) {
            nodes.push_back(nullptr);
            continue;
          }
          const auto& row = item.GetDict();
          const int p_idx = row.FindInt("parent").value_or(-1);
          const Node* p_node = root_folder;
          if (p_idx >= 0 && static_cast<size_t>(p_idx) < nodes.size() &&
              nodes[p_idx] && nodes[p_idx]->is_folder()) {
            p_node = nodes[p_idx];
          }
          const auto* raw_title = row.FindString("title");
          std::string clean_title = raw_title ? *raw_title : std::string();
          std::replace(clean_title.begin(), clean_title.end(), '\r', ' ');
          std::replace(clean_title.begin(), clean_title.end(), '\n', ' ');
          const auto title = base::UTF8ToUTF16(clean_title);
          if (const auto* u = row.FindString("url")) {
            GURL g(*u);
            if (g.is_valid()) {
              nodes.push_back(model->AddURL(p_node, p_node->children().size(),
                                            title, g));
              ++imported_bm;
            } else {
              nodes.push_back(nullptr);
            }
          } else {
            nodes.push_back(
                model->AddFolder(p_node, p_node->children().size(), title));
          }
        }
        model->EndExtensiveChanges();
      }
    }

    int imported_hist = 0;
    if (!loaded.visits.empty() &&
        !profile->GetPrefs()->GetBoolean(
            prefs::kSavingBrowserHistoryDisabled)) {
      if (auto* db = HistoryServiceFactory::GetForProfile(
              profile, ServiceAccessType::IMPLICIT_ACCESS)) {
        history::URLRows restored;
        restored.reserve(loaded.visits.size());
        const auto ceiling = base::Time::Now() + base::Days(1);
        for (const auto& v : loaded.visits) {
          base::Time t = base::Time::FromDeltaSinceWindowsEpoch(
              base::Microseconds(v.last_visit_us));
          if (t.is_null() || t > ceiling) continue;
          history::URLRow row{GURL(v.url)};
          row.set_title(base::UTF8ToUTF16(v.title));
          row.set_last_visit(t);
          row.set_visit_count(v.visit_count);
          row.set_typed_count(v.typed_count);
          row.set_hidden(false);
          restored.push_back(std::move(row));
        }
        imported_hist = static_cast<int>(restored.size());
        if (!restored.empty()) {
          db->AddPagesWithDetails(restored,
                                  history::SOURCE_OS_MIGRATION_IMPORTED);
        }
      }
    }

    base::ListValue tiles_out;
    for (const auto& t : loaded.tiles) {
      base::DictValue td;
      td.Set("url", t.url);
      td.Set("name", t.name);
      tiles_out.Append(std::move(td));
    }

    base::DictValue reply;
    reply.Set("ok", true);
    reply.Set("imported", imported_bm);
    reply.Set("bookmarksImported", imported_bm);
    reply.Set("historyImported", imported_hist);
    reply.Set("tilesImported", static_cast<int>(loaded.tiles.size()));
    reply.Set("tiles", std::move(tiles_out));
    reply.Set("nameRu", loaded.name_ru);
    Reply(token, std::move(reply));
  }
