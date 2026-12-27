  using Node = bookmarks::BookmarkNode;
  static bool PortableUrl(const GURL& url) {
    return url.is_valid() && url.SchemeIsHTTPOrHTTPS() &&
           !url.has_username() && !url.has_password() && url.spec().size() <= 32768;
  }
  static bool Collect(const Node* root, int parent, int depth,
                      base::ListValue& rows, int& skipped) {
    if (!root) return true;
    for (const auto& child : root->children()) {
      if (depth > 64 || rows.size() >= 30000) return false;
      if (child->is_url() && !PortableUrl(child->url())) { ++skipped; continue; }
      base::DictValue row;
      row.Set("parent",parent);
      row.Set("title",base::UTF16ToUTF8(child->GetTitle()));
      if (child->is_url()) row.Set("url",child->url().spec());
      const int index = static_cast<int>(rows.size());
      rows.Append(std::move(row));
      if (child->is_folder() && !Collect(child.get(),index,depth+1,rows,skipped)) return false;
    }
    return true;
  }
  void Portable(int token, Profile* profile, const base::DictValue& cmd, bool restore) {
    auto* service = profile->GetPrefs();
    auto* model = BookmarkModelFactory::GetForBrowserContext(profile);
    auto* browser = GlobalBrowserCollection::GetInstance()->FindBrowserWithTab(
        web_ui()->GetWebContents());
    if (!browser || browser->GetTabStripModel()->GetActiveWebContents()!=web_ui()->GetWebContents())
      return Reply(token, Error("inactive"));
    auto* strip = browser->GetTabStripModel();
    base::DictValue reply;
    reply.Set("ok",true);
    if (!restore) {
      int skipped=0;
      base::DictValue data;
      if (cmd.FindBool("bookmarks").value_or(false)) {
        if (!model || !model->loaded()) return Reply(token, Error("bookmarks"));
        base::ListValue rows;
        int parent=-1;
        for (const auto* top : {model->bookmark_bar_node(),model->other_node(),model->mobile_node()}) {
          if (!Collect(top,parent--,1,rows,skipped)) return Reply(token,Error("limit"));
        }
        data.Set("bookmarks",std::move(rows));
      }
      if (cmd.FindBool("tabs").value_or(false)) {
        base::ListValue tabs;
        for (int i=0;i<strip->count();++i) {
          auto* tab=strip->GetWebContentsAt(i);
          if (tab==web_ui()->GetWebContents()) continue;
          const auto& url=tab->GetLastCommittedURL();
          if (!PortableUrl(url)) { ++skipped; continue; }
          base::DictValue row;
          row.Set("url",url.spec());
          row.Set("pinned",strip->IsTabPinned(i));
          tabs.Append(std::move(row));
        }
        if (tabs.size()>300) return Reply(token,Error("limit"));
        data.Set("tabs",std::move(tabs));
      }
      if (cmd.FindBool("rules").value_or(false))
        data.Set("rules",service->GetString("kr.filter_rules"));
      if (cmd.FindBool("prefs").value_or(false)) {
        base::DictValue options;
        options.Set("sound",service->GetDict("kr.audio_sites").Clone());
        options.Set("theme",service->GetDict("kr.appearance").Clone());
        options.Set("folders",service->GetInteger("kr.download_folders"));
        options.Set("language",service->GetString("kr.target_language"));
        data.Set("prefs",std::move(options));
      }
      const auto json=base::WriteJson(data);
      if (!json || json->size()>16*1024*1024) return Reply(token,Error("limit"));
      reply.Set("data",std::move(data));
      reply.Set("skipped",skipped);
      return Reply(token,std::move(reply));
    }
    const auto* data=cmd.FindDict("data");
    if (!data) return Reply(token, Error("invalid"));
    const auto* rows=data->FindList("bookmarks");
    const auto* tabs=data->FindList("tabs");
    const auto* rules=data->FindString("rules");
    const auto* settings=data->FindDict("prefs");
    if ((data->contains("bookmarks") && !rows) || (data->contains("tabs") && !tabs) ||
        (data->contains("rules") && !rules) || (data->contains("prefs") && !settings))
      return Reply(token,Error("invalid"));
    if (rows) {
      if (!model || !model->loaded() || rows->size()>30000 ||
          !service->GetBoolean(bookmarks::prefs::kEditBookmarksEnabled))
        return Reply(token, Error("bookmarks"));
      std::vector<int> depths;
      for (const auto& item:*rows) {
        const auto* row=item.GetIfDict();
        if (!row) return Reply(token,Error("invalid"));
        const auto* title=row->FindString("title");
        const int parent=row->FindInt("parent").value_or(-4);
        if (!title || title->size()>32768 || parent< -3 ||
            parent>=static_cast<int>(depths.size()) ||
            (parent>=0 && (depths[parent]<0 || depths[parent]>=64)))
          return Reply(token,Error("invalid"));
        const auto* url=row->FindString("url");
        if (row->contains("url") && (!url || !PortableUrl(GURL(*url))))
          return Reply(token,Error("invalid"));
        depths.push_back(url ? -1 : parent<0 ? 1 : depths[parent]+1);
      }
    }
    if (tabs) {
      if (tabs->size()>300) return Reply(token,Error("limit"));
      for (const auto& item:*tabs) {
        const auto* url=item.is_dict()?item.GetDict().FindString("url"):nullptr;
        if (!url || !PortableUrl(GURL(*url)) || !item.GetDict().FindBool("pinned").has_value())
          return Reply(token,Error("invalid"));
      }
    }
    if (rules && (rules->size()>65536 || !network::kr::Parse(*rules)))
      return Reply(token,Error("invalid-rule"));
    if (settings) {
      const auto* sound=settings->FindDict("sound");
      const auto* theme=settings->FindDict("theme");
      const auto* lang=settings->FindString("language");
      const int folders=settings->FindInt("folders").value_or(-1);
      if (!sound || !theme || !lang || folders<0 || folders>31 ||
          (!lang->empty() && *lang!="en" && *lang!="ru" && *lang!="de" && *lang!="fr"))
        return Reply(token,Error("invalid"));
      for (const auto [site,val]:*sound) {
        GURL url(site);
        if (!PortableUrl(url) || url::Origin::Create(url).Serialize()!=site ||
            !val.is_int() || val.GetInt()<0 || val.GetInt()>200)
          return Reply(token,Error("invalid"));
      }
      for (const auto [name,val]:*theme) {
        if (name=="sites" && val.is_dict()) {
          for (const auto [site,mode]:val.GetDict()) {
            if (site.empty() || site.size()>255 || !mode.is_int() ||
                mode.GetInt()<0 || mode.GetInt()>2) return Reply(token,Error("invalid"));
          }
        } else if (!val.is_int() ||
            !((name=="mode" && val.GetInt()>=0 && val.GetInt()<=2) ||
            (name=="brightness" && val.GetInt()>=85 && val.GetInt()<=115) ||
            (name=="contrast" && val.GetInt()>=90 && val.GetInt()<=120)))
          return Reply(token,Error("invalid"));
      }
    }
    // All sections have been checked before applying the first change.
    if (rules) service->SetString("kr.filter_rules",*rules);
    if (settings) {
      service->SetDict("kr.audio_sites",settings->FindDict("sound")->Clone());
      service->SetDict("kr.appearance",settings->FindDict("theme")->Clone());
      service->SetString("kr.target_language",*settings->FindString("language"));
      service->SetInteger("kr.download_folders",*settings->FindInt("folders"));
    }
    if (rows) {
      std::vector<const Node*> parents;
      model->BeginExtensiveChanges();
      for (const auto& item:*rows) {
        const auto& row=item.GetDict();
        const int index=*row.FindInt("parent");
        const Node* parent=(index>=0 && static_cast<size_t>(index)<parents.size())
            ? parents[index]
            : (index==-1?model->bookmark_bar_node():
               index==-2?model->other_node():model->mobile_node());
        if (!parent || !parent->is_folder()) parent=model->bookmark_bar_node();
        const auto* name_str=row.FindString("title");
        const auto name=base::UTF8ToUTF16(name_str?*name_str:std::string());
        const auto* url=row.FindString("url");
        auto pos=parent->children().size();
        parents.push_back(url?model->AddURL(parent,pos,name,GURL(*url)):
                              model->AddFolder(parent,pos,name));
      }
      model->EndExtensiveChanges();
    }
    if (tabs) {
      for (const auto& item:*tabs) {
        const auto& row=item.GetDict();
        chrome::AddTabAt(browser,GURL(*row.FindString("url")),-1,false,
                         std::nullopt,*row.FindBool("pinned"));
      }
    }
    Reply(token,std::move(reply));
  }
