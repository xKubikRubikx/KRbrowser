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
const [localHeaders,localClass]=fs.readFileSync(path.join(__dirname,'vot.h'),'utf8').split('// KR_VOT_CLASS')
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8')
const config=fs.existsSync(path.join(__dirname,'voice.local.json'))?JSON.parse(read('voice.local.json')):{client:'',version:''}
if(config.client && (!/^[a-zA-Z0-9]{32}$/.test(config.client)||!/^\d[\d.]{4,23}$/.test(config.version)))throw Error('Invalid voice config')
const [vh,vc]=read('kr_voice.h').split('// KR_VOICE_CLASS')
const headers=localHeaders+vh
const klass=vc.replace('KR_VOICE_CLIENT',config.client).replace('KR_VOICE_VERSION',config.client?config.version:'')+
  localClass.replace('KR_VOICE_METHODS',()=>read('kr_voice.inc')).replace('KR_VOICE_JS',()=>read('kr_voice.js'))
const pageJs=read('vot_page.js')

edit('chrome/browser/net/profile_network_context_service.cc',[
 ['  registry->RegisterBooleanPref("kr.reduced_motion", false);',
  '  registry->RegisterBooleanPref("kr.reduced_motion", false);\n  registry->RegisterDictionaryPref("kr.video_translate");']
])

edit('chrome/browser/ui/views/toolbar/toolbar_view.h',[
 ['  raw_ptr<views::LabelButton> kr_media_ = nullptr;',
  '  raw_ptr<views::LabelButton> kr_media_ = nullptr;\n  raw_ptr<views::LabelButton> kr_vot_ = nullptr;\n  base::CallbackListSubscription kr_vot_subscription_;'],
 ['  void BindKrMedia(content::WebContents* tab);',
  '  void BindKrMedia(content::WebContents* tab);\n  void RefreshKrVot();\n  void ToggleKrVot(const ui::Event& event);']
])

const votToolbarMethods=`
void ToolbarView::RefreshKrVot() {
  if (!kr_vot_) return;
  auto* tab = GetWebContents();
  auto* lt = tab ? KrVideoTranslate::FromWebContents(tab) : nullptr;
  const bool show = lt && lt->can_translate_page();
  kr_vot_->SetVisible(show);
  if (!show) return;
  lt->NotifyActivated();
  const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
  const std::string& st = lt->state();
  std::u16string label = u"CC";
  SkColor bg = SkColorSetRGB(36, 44, 54);
  SkColor fg = SkColorSetRGB(205, 224, 238);
  std::u16string tip = ru ? u"KR Live Translate · Локальные субтитры (клик — вкл/выкл)"
                          : u"KR Live Translate · Local subtitles (click to toggle)";
  if (st == "starting") {
    label = ru ? u"CC · запуск" : u"CC · start";
    bg = SkColorSetRGB(64, 56, 36);
    fg = SkColorSetRGB(246, 214, 148);
    tip = ru ? u"KR Live Translate: запуск локального сервиса…" : u"KR Live Translate: starting local service…";
  } else if (st == "downloading") {
    label = u"CC · " + base::NumberToString16(lt->download_pct()) + u"%";
    bg = SkColorSetRGB(64, 56, 36);
    fg = SkColorSetRGB(246, 214, 148);
    tip = lt->status().empty() ? (ru ? u"Загрузка языковых моделей…" : u"Downloading language models…") : lt->status();
  } else if (st == "listening") {
    label = ru ? u"CC · слушаю" : u"CC · listen";
    bg = SkColorSetRGB(30, 82, 92);
    fg = SkColorSetRGB(218, 246, 252);
    tip = ru ? u"KR Live Translate: распознавание речи (клик — остановить)" : u"KR Live Translate: listening (click to stop)";
  } else if (st == "translating") {
    label = ru ? u"CC · перевод" : u"CC · live";
    bg = SkColorSetRGB(38, 108, 134);
    fg = SK_ColorWHITE;
    tip = ru ? u"KR Live Translate: перевод субтитров активен (клик — остановить)" : u"KR Live Translate: live translation active (click to stop)";
  } else if (st == "error") {
    label = ru ? u"CC · ошибка" : u"CC · error";
    bg = SkColorSetRGB(88, 40, 44);
    fg = SkColorSetRGB(255, 198, 192);
    tip = lt->status().empty() ? (ru ? u"Ошибка KR Live Translate" : u"KR Live Translate error") : lt->status();
  }
  if (lt->voice_active()) {
    bg = SkColorSetRGB(34,99,125);
    fg = SkColorSetRGB(208,242,255);
  }
  if (st == "off" || st == "listening" || st == "translating")
    tip = ru ? u"Волна — субтитры или стоп · Стрелка — выбор озвучки" : u"Wave — captions or stop · Arrow — voice options";
  if (lt->voice_active()) tip += ru ? u" · Озвучка" : u" · Voice";
  kr_vot_->GetViewAccessibility().SetName(label + u" · " + tip);
  kr_vot_->SetImageModel(views::Button::STATE_NORMAL,
      ui::ImageModel::FromImageSkia(gfx::CanvasImageSource::MakeImageSkia<KrVoiceGlyph>(fg)));
  kr_vot_->SetEnabledTextColors(fg);
  kr_vot_->SetBackground(views::CreateRoundedRectBackground(bg, 15));
  kr_vot_->SetTooltipText(tip);
}

void ToolbarView::ToggleKrVot(const ui::Event& event) {
  if (kr_widget_) {
    kr_widget_->Close();
  }
  auto* tab = GetWebContents();
  auto* lt = tab ? KrVideoTranslate::FromWebContents(tab) : nullptr;
  if (!lt) return;
  const bool quick = event.IsMouseEvent() &&
      event.AsMouseEvent()->x() < kr_vot_->width() / 2;
  if (quick && !lt->voice_active()) {
    lt->Toggle();
  } else {
    lt->ShowTranslateMenu(quick);
  }
  RefreshKrVot();
}
`

edit('chrome/browser/ui/views/toolbar/toolbar_view.cc',[
 ['#include "chrome/common/pref_names.h"', headers+'\n#include "chrome/common/pref_names.h"'],
 ['class KrBoardRequest final', klass.replace('KR_VOT_SCRIPT',()=>pageJs)+'\nclass KrBoardRequest final'],
 ['void ToolbarView::BindKrMedia(content::WebContents* tab) {', votToolbarMethods+'\nvoid ToolbarView::BindKrMedia(content::WebContents* tab) {'],
 ['    KrTranslate::CreateForWebContents(tab);',
  '    KrTranslate::CreateForWebContents(tab);\n    kr_vot_subscription_ = KrVideoTranslate::GetOrCreateForWebContents(tab)->Subscribe(base::BindRepeating(&ToolbarView::RefreshKrVot, kr_weak_.GetWeakPtr()));'],
 ['  RefreshKrMedia();', '  RefreshKrMedia();\n  RefreshKrVot();'],
 ['  kr_media_subscription_ = {};', '  kr_media_subscription_ = {};\n  kr_vot_subscription_ = {};'],
 ['  BindKrMedia(GetWebContents());',
  `  kr_vot_ = AddChildView(std::make_unique<views::LabelButton>(
      base::BindRepeating(&ToolbarView::ToggleKrVot, kr_weak_.GetWeakPtr()), std::u16string()));
  kr_vot_->SetTooltipText(base::i18n::GetConfiguredLocale().starts_with("ru") ? u"KR Live Translate · Локальные субтитры" : u"KR Live Translate · Local subtitles");
  kr_vot_->SetMinSize(gfx::Size(54, 30));
  kr_vot_->SetMaxSize(gfx::Size(54, 30));
  kr_vot_->SetHorizontalAlignment(gfx::ALIGN_CENTER);
  kr_vot_->SetEnabledTextColors(SkColorSetRGB(205, 224, 238));
  kr_vot_->SetBackground(views::CreateRoundedRectBackground(SkColorSetRGB(36, 44, 54), 15));
  kr_vot_->SetVisible(false);
  BindKrMedia(GetWebContents());`]
])

const votPrefHandler=`
  void VotPrefs(int token, Profile* profile, const base::DictValue& cmd, bool write) {
    auto* prefs = profile->GetPrefs();
    if (!prefs || !prefs->FindPreference("kr.video_translate"))
      return Reply(token, Error("unavailable"));
    auto validHex = [](const std::string& s) {
      if (s.size() != 7 || s[0] != '#') return false;
      for (size_t i = 1; i < 7; ++i) {
        if (!base::IsHexDigit(s[i])) return false;
      }
      return true;
    };
    if (write) {
      if (!prefs->FindPreference("kr.video_translate")->IsUserModifiable())
        return Reply(token, Error("locked"));
      base::DictValue d = prefs->GetDict("kr.video_translate").Clone();
      if (auto v = cmd.FindInt("fontSize")) d.Set("fontSize", std::clamp(*v, 14, 36));
      if (auto* v = cmd.FindString("textColor"); v && validHex(*v)) d.Set("textColor", *v);
      if (auto* v = cmd.FindString("bgColor"); v && validHex(*v)) d.Set("bgColor", *v);
      if (auto v = cmd.FindInt("bgOpacity")) d.Set("bgOpacity", std::clamp(*v, 0, 95));
      if (auto* v = cmd.FindString("position");
          v && (*v == "bottom" || *v == "top" || *v == "center" || *v == "custom"))
        d.Set("position", *v);
      if (auto v = cmd.FindInt("widthPct")) d.Set("widthPct", std::clamp(*v, 40, 95));
      if (auto v = cmd.FindInt("maxLines")) d.Set("maxLines", std::clamp(*v, 1, 4));
      if (auto v = cmd.FindBool("showOriginal")) d.Set("showOriginal", *v);
      if (auto v = cmd.FindBool("draggable")) d.Set("draggable", *v);
      if (auto v = cmd.FindDouble("posX")) d.Set("posX", std::clamp(*v, 8.0, 92.0));
      if (auto v = cmd.FindDouble("posY")) d.Set("posY", std::clamp(*v, 8.0, 92.0));
      if (auto v = cmd.FindInt("autoHideSec")) d.Set("autoHideSec", std::clamp(*v, 0, 60));
      if (auto v = cmd.FindInt("threads")) d.Set("threads", std::clamp(*v, 1, 8));
      prefs->SetDict("kr.video_translate", std::move(d));
    }
    const auto& cur = prefs->GetDict("kr.video_translate");
    base::DictValue out;
    out.Set("ok", true);
    out.Set("fontSize", std::clamp(cur.FindInt("fontSize").value_or(22), 14, 36));
    out.Set("textColor", cur.FindString("textColor") ? *cur.FindString("textColor") : "#eef6fb");
    out.Set("bgColor", cur.FindString("bgColor") ? *cur.FindString("bgColor") : "#0d1219");
    out.Set("bgOpacity", std::clamp(cur.FindInt("bgOpacity").value_or(78), 0, 95));
    out.Set("position", cur.FindString("position") ? *cur.FindString("position") : "bottom");
    out.Set("widthPct", std::clamp(cur.FindInt("widthPct").value_or(72), 40, 95));
    out.Set("maxLines", std::clamp(cur.FindInt("maxLines").value_or(2), 1, 4));
    out.Set("showOriginal", cur.FindBool("showOriginal").value_or(false));
    out.Set("draggable", cur.FindBool("draggable").value_or(true));
    out.Set("posX", std::clamp(cur.FindDouble("posX").value_or(50.0), 8.0, 92.0));
    out.Set("posY", std::clamp(cur.FindDouble("posY").value_or(86.0), 8.0, 92.0));
    out.Set("autoHideSec", std::clamp(cur.FindInt("autoHideSec").value_or(8), 0, 60));
    out.Set("threads", std::clamp(cur.FindInt("threads").value_or(4), 1, 8));
    Reply(token, std::move(out));
  }
`

edit('chrome/browser/ui/webui/new_tab_page_third_party/kr_network.cc',[
 ['  void OnCommand(const base::ListValue& args) {', votPrefHandler+'\n  void OnCommand(const base::ListValue& args) {'],
 ['*op != "perf-read"', '*op != "perf-read" && *op != "vot-read"'],
 ['    if (*op=="perf-read" || *op=="perf-set") return Perf(token,profile,cmd,*op=="perf-set");',
  '    if (*op=="vot-read" || *op=="vot-set") return VotPrefs(token,profile,cmd,*op=="vot-set");\n    if (*op=="perf-read" || *op=="perf-set") return Perf(token,profile,cmd,*op=="perf-set");']
])

edit('chrome/browser/resources/kr/home.js',[
 [" const open=el('button',$('nav'),'VPN')",
  fs.readFileSync(path.join(__dirname,'vot_ui.js'),'utf8')+"\n const open=el('button',$('nav'),'VPN')"],
 ["const id=new Map([[1,'krVpn'],[2,'krShieldOpen'],[3,'krColorsOpen'],[4,'krPerfOpen']]).get(panel)",
  "const id=new Map([[1,'krVpn'],[2,'krShieldOpen'],[3,'krColorsOpen'],[4,'krPerfOpen'],[5,'krVotOpen']]).get(panel)"]
])

fs.appendFileSync(path.join(root,'chrome/browser/resources/kr/ui.css'),`
/* KR_VOT */
#krVotDlg{width:min(520px,96%);max-height:92vh;overflow:auto}
#krVotDlg p{color:#a7b6c4;font-size:13px;line-height:1.45;margin:8px 0 12px}
#krVotDlg label{display:block;margin-top:12px}
#krVotDlg input[type=checkbox]{float:right;width:auto;accent-color:var(--ice)}
#krVotDlg input:not([type=checkbox]),#krVotDlg select{display:block;width:100%;margin-top:6px;background:#10151b;color:#d9e6ef;border:1px solid #ffffff16;border-radius:12px;padding:8px 11px;font:inherit}
#krVotDlg footer{position:sticky;bottom:-26px;background:#1b2028;padding:12px 0;margin-top:14px}
`)
