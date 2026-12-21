const fs=require('fs'),path=require('path')
const file=path.join(__dirname,'src/chrome/browser/ui/webui/new_tab_page_third_party/kr_network.cc')
let code=fs.readFileSync(file,'utf8')
function patch(a,b){
 if(code.split(a).length!==2)throw Error('Review '+a)
 code=code.replace(a,()=>b)
}
patch('#include "url/origin.h"',`#include "url/origin.h"
#include "base/task/cancelable_task_tracker.h"
#include "chrome/browser/history/history_service_factory.h"
#include "components/history/core/browser/history_service.h"
#include "components/history/core/common/pref_names.h"`)
patch('parser_.reset(); weak_.InvalidateWeakPtrs();','parser_.reset(); history_tasks_.TryCancelAll(); weak_.InvalidateWeakPtrs();')
patch('  void Portable(int token,',fs.readFileSync(path.join(__dirname,'history.h'),'utf8').replaceAll('\r\n','\n')+'\n  void Portable(int token,')
patch(`      const auto json=base::WriteJson(data);
      if (!json || json->size()>16*1024*1024) return Reply(token,Error("limit"));
      reply.Set("data",std::move(data));
      reply.Set("skipped",skipped);
      return Reply(token,std::move(reply));`,`      if (cmd.FindBool("history").value_or(false)) {
        auto* db=HistoryServiceFactory::GetForProfile(profile,ServiceAccessType::EXPLICIT_ACCESS);
        if (!db) return Reply(token,Error("history"));
        history::QueryOptions options;
        options.max_count=60001;
        options.duplicate_policy=history::QueryOptions::KEEP_ALL_DUPLICATES;
        options.policy_for_404_visits=history::VisitQuery404sPolicy::kInclude404s;
        db->QueryHistory(std::u16string(), options,
            base::BindOnce(&KrNetworkHandler::HistoryReady,weak_.GetWeakPtr(),
                           token,std::move(data),skipped), &history_tasks_);
        return;
      }
      return FinishExport(token,std::move(data),skipped);`)
patch('    // All sections have been checked before applying the first change.',`    history::HistoryService* db=nullptr;
    history::URLRows restored;
    if (data->contains("history")) {
      const auto* entries=data->FindList("history");
      if (!entries || entries->size()>60000 ||
          service->GetBoolean(prefs::kSavingBrowserHistoryDisabled))
        return Reply(token,Error("history"));
      db=HistoryServiceFactory::GetForProfile(profile,ServiceAccessType::IMPLICIT_ACCESS);
      if (!db) return Reply(token,Error("history"));
      const auto newest=(base::Time::Now()+base::Days(1)-base::Time::UnixEpoch()).InMicroseconds();
      for (const auto& value:*entries) {
        const auto* visit=value.GetIfDict();
        if (!visit) return Reply(token,Error("invalid"));
        const auto* url=visit->FindString("url");
        const auto* title=visit->FindString("title");
        const auto* stamp=visit->FindString("at");
        const int count=visit->FindInt("visits").value_or(-1);
        const int typed=visit->FindInt("typed").value_or(-1);
        int64_t micros=0;
        if (!url || !PortableUrl(GURL(*url)) || !title || title->size()>32768 ||
            !stamp || !base::StringToInt64(*stamp,&micros) || micros<=0 || micros>newest ||
            count<0 || count>100000000 || typed<0 || typed>100000000)
          return Reply(token,Error("invalid"));
        history::URLRow row{GURL(*url)};
        row.set_title(base::UTF8ToUTF16(*title));
        row.set_last_visit(base::Time::UnixEpoch()+base::Microseconds(micros));
        row.set_visit_count(count);
        row.set_typed_count(typed);
        row.set_hidden(false);
        restored.push_back(std::move(row));
      }
    }
    // All sections have been checked before applying the first change.
    if (db && !restored.empty())
      db->AddPagesWithDetails(restored,history::SOURCE_OS_MIGRATION_IMPORTED);`)
fs.writeFileSync(file,code)
const js=path.join(__dirname,'src/chrome/browser/resources/kr/home.js')
code=fs.readFileSync(js,'utf8')
patch("['tabs','bookmarks','rules','prefs']","['tabs','bookmarks','rules','prefs','history']")
patch("for(const key of ['tabs','bookmarks'])","for(const key of ['tabs','bookmarks','history'])")
patch("    bookmarks:tr('Локальные закладки",`    history:tr('История посещений · до 60 000 записей','Browsing history · up to 60,000 visits'),
    bookmarks:tr('Локальные закладки`)
patch("       bookmarks:tr('Добавить закладки",`       history:tr('Добавить историю посещений','Append browsing history'),
       bookmarks:tr('Добавить закладки`)
patch("box.checked=key!=='tabs'&&key!=='rules'","box.checked=key!=='tabs'&&key!=='rules'&&key!=='history'")
patch("  if(!result.ok)throw Error(tr('Не удалось перенести",`  if(result.error==='limit')throw Error(tr('Превышен размер раздела. Выбери меньше данных для переноса.','Size limit exceeded. Select fewer sections.'))
  if(!result.ok)throw Error(tr('Не удалось перенести`)
fs.writeFileSync(js,code)
