  void FinishExport(int token, base::DictValue data, int skipped) {
    const auto json=base::WriteJson(data);
    if (!json || json->size()>16*1024*1024) return Reply(token,Error("limit"));
    base::DictValue reply;
    reply.Set("ok",true);
    reply.Set("data",std::move(data));
    reply.Set("skipped",skipped);
    Reply(token,std::move(reply));
  }
  void HistoryReady(int token, base::DictValue data, int skipped,
                    history::QueryResults results) {
    auto* contents = web_ui() ? web_ui()->GetWebContents() : nullptr;
    if (!IsJavascriptAllowed() || !contents) return;
    const GURL& tab_url = contents->GetLastCommittedURL();
    const bool is_kr_ntp =
        contents->GetPrimaryMainFrame()->GetLastCommittedOrigin().IsSameOriginWith(
            url::Origin::Create(GURL(chrome::kChromeUINewTabPageThirdPartyURL))) &&
        (tab_url.EqualsIgnoringRef(GURL(chrome::kChromeUINewTabPageThirdPartyURL)) ||
         tab_url.EqualsIgnoringRef(GURL(chrome::kChromeUINewTabURL)) ||
         tab_url.SchemeIs("kr"));
    if (!is_kr_ntp) return Reply(token, Error("untrusted"));
    if (results.has_more_results() || results.size()>60000)
      return Reply(token,Error("limit"));
    base::ListValue visits;
    size_t bytes=0;
    for (const auto& row:results) {
      if (!PortableUrl(row.url()) || row.hidden() || row.visit_time().is_null() ||
          row.title().size()>8192) {
        ++skipped;
        continue;
      }
      bytes+=row.url().spec().size()+3*row.title().size()+80;
      if (bytes>16*1024*1024) return Reply(token,Error("limit"));
      base::DictValue visit;
      visit.Set("url",row.url().spec());
      visit.Set("title",base::UTF16ToUTF8(row.title()));
      visit.Set("at",base::NumberToString((row.visit_time()-base::Time::UnixEpoch()).InMicroseconds()));
      visit.Set("visits",row.visit_count());
      visit.Set("typed",row.typed_count());
      visits.Append(std::move(visit));
    }
    data.Set("history",std::move(visits));
    FinishExport(token,std::move(data),skipped);
  }
  base::CancelableTaskTracker history_tasks_;
