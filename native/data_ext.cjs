const fs=require('fs'),path=require('path')
const root=path.join(__dirname,'src')
function edit(name,changes){
 const file=path.join(root,name)
 let data=fs.readFileSync(file,'utf8')
 for(const [a,b] of changes){
  if(data.split(a).length!==2)throw Error('Review '+name+' '+a)
  data=data.replace(a,()=>b)
 }
 fs.writeFileSync(file,data)
}

// Extend KRBOARD2 prefs export/import with privacy, reduced_motion, nuc_hosts, video_translate and perf exceptions
edit('chrome/browser/ui/webui/new_tab_page_third_party/kr_network.cc',[
 ['        options.Set("language",service->GetString("kr.target_language"));\n        data.Set("prefs",std::move(options));',
  `        options.Set("language",service->GetString("kr.target_language"));
        options.Set("privacy",service->GetDict("kr.privacy").Clone());
        options.Set("reduced",service->GetBoolean("kr.reduced_motion"));
        options.Set("nuc",service->GetList("kr.nuc_hosts").Clone());
        options.Set("videoTranslate",service->GetDict("kr.video_translate").Clone());
        base::ListValue perf_ex;
        for (const auto [host,val] : service->GetDict("performance_tuning.tab_discarding.exceptions_with_time")) {
          perf_ex.Append(host);
        }
        options.Set("perfExceptions",std::move(perf_ex));
        data.Set("prefs",std::move(options));`],
 ['      service->SetInteger("kr.download_folders",*settings->FindInt("folders"));\n    }',
  `      service->SetInteger("kr.download_folders",*settings->FindInt("folders"));
      if (const auto* pr = settings->FindDict("privacy")) {
        base::DictValue clean;
        const int def = pr->FindInt("default").value_or(1);
        if (def >= 0 && def <= 2) clean.Set("default", def);
        if (const auto utc = pr->FindBool("utc")) clean.Set("utc", *utc);
        if (const auto gpc = pr->FindBool("gpc")) clean.Set("gpc", *gpc);
        if (const auto* sites = pr->FindDict("sites")) {
          base::DictValue cs;
          for (const auto [k, v] : *sites) {
            if (!k.empty() && k.size() <= 255 && v.is_int() && v.GetInt() >= 0 && v.GetInt() <= 2)
              cs.Set(k, v.GetInt());
          }
          clean.Set("sites", std::move(cs));
        }
        service->SetDict("kr.privacy", std::move(clean));
      }
      if (const auto red = settings->FindBool("reduced")) {
        service->SetBoolean("kr.reduced_motion", *red);
      }
      if (cmd.FindBool("confirmNuc").value_or(false)) {
        if (const auto* nuc = settings->FindList("nuc"); nuc && nuc->size() <= 256) {
          base::ListValue cn;
          for (const auto& item : *nuc) {
            if (const auto* s = item.GetIfString();
                s && !s->empty() && s->size() <= 253 &&
                !s->starts_with('.') && s->find("..") == std::string::npos &&
                s->find_first_not_of("abcdefghijklmnopqrstuvwxyz0123456789.-") == std::string::npos &&
                (s->ends_with(".ru") || s->ends_with(".xn--p1ai") || *s == "hdrc.yandex.net") &&
                GURL("https://" + *s + "/").host() == *s) {
              cn.Append(*s);
            }
          }
          service->SetList("kr.nuc_hosts", std::move(cn));
        }
      }
      if (const auto* vt = settings->FindDict("videoTranslate")) {
        base::DictValue cv = service->GetDict("kr.video_translate").Clone();
        if (auto v = vt->FindInt("fontSize")) cv.Set("fontSize", std::clamp(*v, 14, 36));
        if (auto* v = vt->FindString("textColor"); v && v->size() == 7 && (*v)[0] == '#') cv.Set("textColor", *v);
        if (auto* v = vt->FindString("bgColor"); v && v->size() == 7 && (*v)[0] == '#') cv.Set("bgColor", *v);
        if (auto v = vt->FindInt("bgOpacity")) cv.Set("bgOpacity", std::clamp(*v, 0, 95));
        if (auto* v = vt->FindString("position"); v && (*v == "bottom" || *v == "top" || *v == "center" || *v == "custom"))
          cv.Set("position", *v);
        if (auto v = vt->FindInt("widthPct")) cv.Set("widthPct", std::clamp(*v, 40, 95));
        if (auto v = vt->FindInt("maxLines")) cv.Set("maxLines", std::clamp(*v, 1, 4));
        if (auto v = vt->FindBool("showOriginal")) cv.Set("showOriginal", *v);
        if (auto v = vt->FindBool("draggable")) cv.Set("draggable", *v);
        if (auto v = vt->FindInt("autoHideSec")) cv.Set("autoHideSec", std::clamp(*v, 0, 60));
        if (auto v = vt->FindInt("threads")) cv.Set("threads", std::clamp(*v, 1, 8));
        service->SetDict("kr.video_translate", std::move(cv));
      }
      if (const auto* pe = settings->FindList("perfExceptions"); pe && pe->size() <= 256) {
        base::DictValue cp;
        for (const auto& item : *pe) {
          if (const auto* s = item.GetIfString(); s && !s->empty() && s->size() <= 253 &&
              s->find_first_of(" \\r\\n\\t/\\\\") == std::string::npos) {
            cp.Set(base::ToLowerASCII(*s), base::TimeToValue(base::Time::Now()));
          }
        }
        service->SetDict("performance_tuning.tab_discarding.exceptions_with_time", std::move(cp));
      }
    }`]
])

// Extend import.js to also parse Chromium/Yandex/Edge/Brave/Opera JSON "Bookmarks" files directly
edit('chrome/browser/resources/kr/home.js',[
 ["const file=el('input',form);file.type='file';file.accept='.html,.htm';file.id='krHtml'",
  "const file=el('input',form);file.type='file';file.accept='.html,.htm,.json';file.id='krHtml'"],
 ["el('small',form,tr('Выбери HTML-файл закладок из Chrome, Яндекс Браузера, Edge, Brave, Opera или Firefox. Добавим их в отдельную папку.','Choose a bookmarks HTML file from Chrome, Yandex Browser, Edge, Brave, Opera or Firefox. Bookmarks are added in a new folder.'))",
  "el('small',form,tr('Выбери HTML-файл закладок или JSON-файл Bookmarks из Chrome, Яндекс Браузера, Edge, Brave, Opera или Firefox. Добавим их в отдельную папку без изменения исходных файлов.','Choose a bookmarks HTML file or Chromium Bookmarks JSON from Chrome, Yandex Browser, Edge, Brave, Opera or Firefox. Added into a new folder without modifying source files.'))"],
 ["const parsed=await window.krPortable({op:'preview-html',html:await input.text()})",
  `const rawText=await input.text()
    let parsed
    if(rawText.trimStart().startsWith('{')){
     const json=JSON.parse(rawText)
     if(!json||typeof json!=='object'||!json.roots)throw Error(tr('Неподдерживаемый JSON закладок','Unsupported bookmarks JSON'))
     const items=[];let skipped=0
     const walk=(node,trail,depth)=>{
      if(!node||depth>60||items.length>=29000)return
      if(node.type==='url'){
       try{
        const u=new URL(node.url)
        if(['http:','https:'].includes(u.protocol)&&!u.username&&!u.password)items.push({title:String(node.name||u.href).slice(0,2048),url:u.href,path:trail})
        else skipped++
       }catch{skipped++}
      }else if(Array.isArray(node.children)){
       const next=node.name?[...trail,String(node.name).slice(0,256)]:trail
       for(const ch of node.children)walk(ch,next,depth+1)
      }
     }
     for(const key of ['bookmark_bar','other','synced'])if(json.roots[key])walk(json.roots[key],[],1)
     parsed={items,skipped}
    }else{
     parsed=await window.krPortable({op:'preview-html',html:rawText})
    }`]
])
