  struct DetectedBrowser {
    std::string id;
    std::string name_ru;
    std::string name_en;
    base::FilePath bookmarks_path;
  };

  static base::FilePath GetEnvDir(const wchar_t* name) {
    wchar_t buf[32768];
    DWORD len = ::GetEnvironmentVariableW(name, buf, std::size(buf));
    if (len == 0 || len >= std::size(buf)) return base::FilePath();
    return base::FilePath(std::wstring(buf, len));
  }

  static std::vector<DetectedBrowser> FindLocalBrowsersOnBg() {
    std::vector<DetectedBrowser> list;
    auto add_if = [&](const char* id, const char* ru, const char* en,
                      const base::FilePath& base_dir, const wchar_t* rel) {
      if (base_dir.empty()) return;
      base::FilePath p = base_dir.Append(rel);
      if (base::PathExists(p)) list.push_back({id, ru, en, p});
    };
    base::FilePath local_app = GetEnvDir(L"LOCALAPPDATA");
    base::FilePath roaming_app = GetEnvDir(L"APPDATA");
    add_if("yandex", "Яндекс Браузер", "Yandex Browser", local_app,
           L"Yandex\\YandexBrowser\\User Data\\Default\\Bookmarks");
    add_if("chrome", "Google Chrome", "Google Chrome", local_app,
           L"Google\\Chrome\\User Data\\Default\\Bookmarks");
    add_if("edge", "Microsoft Edge", "Microsoft Edge", local_app,
           L"Microsoft\\Edge\\User Data\\Default\\Bookmarks");
    add_if("brave", "Brave", "Brave", local_app,
           L"BraveSoftware\\Brave-Browser\\User Data\\Default\\Bookmarks");
    add_if("opera", "Opera", "Opera", roaming_app,
           L"Opera Software\\Opera Stable\\Bookmarks");
    add_if("operagx", "Opera GX", "Opera GX", roaming_app,
           L"Opera Software\\Opera GX Stable\\Bookmarks");
    return list;
  }

  static void CollectJsonBookmarks(const base::DictValue& node,
                                   int parent,
                                   int depth,
                                   base::ListValue& rows,
                                   int& url_count) {
    if (depth > 60 || rows.size() >= 29000) return;
    const auto* type = node.FindString("type");
    const auto* name = node.FindString("name");
    if (type && *type == "url") {
      const auto* url_str = node.FindString("url");
      if (url_str && PortableUrl(GURL(*url_str))) {
        base::DictValue row;
        row.Set("parent", parent);
        row.Set("title", name ? *name : *url_str);
        row.Set("url", *url_str);
        rows.Append(std::move(row));
        ++url_count;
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
        if (ch.is_dict()) CollectJsonBookmarks(ch.GetDict(), next_parent, depth + 1, rows, url_count);
      }
    }
  }

  static int ParseChromiumBookmarksFile(const base::FilePath& path, base::ListValue* out_rows) {
    std::string raw;
    if (!base::ReadFileToStringWithMaxSize(path, &raw, 16 * 1024 * 1024)) return -1;
    auto parsed = base::JSONReader::Read(raw, base::JSON_PARSE_RFC);
    if (!parsed || !parsed->is_dict()) return -1;
    const auto* roots = parsed->GetDict().FindDict("roots");
    if (!roots) return -1;
    base::ListValue rows;
    int urls = 0;
    for (const char* key : {"bookmark_bar", "other", "synced"}) {
      if (const auto* r = roots->FindDict(key)) {
        CollectJsonBookmarks(*r, 0, 1, rows, urls);
      }
    }
    if (out_rows) *out_rows = std::move(rows);
    return urls;
  }

  static base::DictValue DetectOnBg() {
    auto browsers = FindLocalBrowsersOnBg();
    base::ListValue found;
    for (const auto& b : browsers) {
      int count = ParseChromiumBookmarksFile(b.bookmarks_path, nullptr);
      if (count > 0) {
        base::DictValue item;
        item.Set("id", b.id);
        item.Set("nameRu", b.name_ru);
        item.Set("nameEn", b.name_en);
        item.Set("count", count);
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
    int count = 0;
    base::ListValue rows;
  };

  static LoadedBrowserImport LoadBrowserOnBg(std::string target_id) {
    LoadedBrowserImport res;
    for (const auto& b : FindLocalBrowsersOnBg()) {
      if (b.id != target_id) continue;
      res.count = ParseChromiumBookmarksFile(b.bookmarks_path, &res.rows);
      res.name_ru = b.name_ru;
      res.ok = res.count > 0;
      break;
    }
    return res;
  }

  void AutoImport(int token, Profile* profile, const base::DictValue& cmd, bool execute) {
    if (!execute) {
      base::ThreadPool::PostTaskAndReplyWithResult(
          FROM_HERE, {base::MayBlock(), base::TaskPriority::USER_VISIBLE},
          base::BindOnce(&KrNetworkHandler::DetectOnBg),
          base::BindOnce(&KrNetworkHandler::Reply, weak_.GetWeakPtr(), token));
      return;
    }
    const auto* id = cmd.FindString("id");
    if (!id || id->empty()) return Reply(token, Error("invalid"));
    base::ThreadPool::PostTaskAndReplyWithResult(
        FROM_HERE, {base::MayBlock(), base::TaskPriority::USER_VISIBLE},
        base::BindOnce(&KrNetworkHandler::LoadBrowserOnBg, *id),
        base::BindOnce(&KrNetworkHandler::ApplyBrowserImport, weak_.GetWeakPtr(), token));
  }

  void ApplyBrowserImport(int token, LoadedBrowserImport loaded) {
    auto* profile = Profile::FromWebUI(web_ui());
    if (!profile || !loaded.ok) return Reply(token, Error("empty"));
    auto* model = BookmarkModelFactory::GetForBrowserContext(profile);
    if (!model || !model->loaded()) return Reply(token, Error("bookmarks"));
    model->BeginExtensiveChanges();
    const auto* root_folder = model->AddFolder(
        model->bookmark_bar_node(), model->bookmark_bar_node()->children().size(),
        base::UTF8ToUTF16(std::string("Импорт · ") + loaded.name_ru));
    std::vector<const Node*> nodes;
    nodes.push_back(root_folder);
    for (const auto& item : loaded.rows) {
      const auto& row = item.GetDict();
      int p_idx = row.FindInt("parent").value_or(0);
      const Node* p_node = (p_idx >= 0 && static_cast<size_t>(p_idx) < nodes.size())
          ? nodes[p_idx] : root_folder;
      const auto title = base::UTF8ToUTF16(*row.FindString("title"));
      if (const auto* u = row.FindString("url")) {
        nodes.push_back(model->AddURL(p_node, p_node->children().size(), title, GURL(*u)));
      } else {
        nodes.push_back(model->AddFolder(p_node, p_node->children().size(), title));
      }
    }
    model->EndExtensiveChanges();
    base::DictValue reply;
    reply.Set("ok", true);
    reply.Set("imported", loaded.count);
    reply.Set("nameRu", loaded.name_ru);
    Reply(token, std::move(reply));
  }
