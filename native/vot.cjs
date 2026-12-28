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
const [headers,klass]=fs.readFileSync(path.join(__dirname,'vot.h'),'utf8').split('// KR_VOT_CLASS')
const pageJs=fs.readFileSync(path.join(__dirname,'vot_page.js'),'utf8')

edit('chrome/browser/net/profile_network_context_service.cc',[
 ['  registry->RegisterBooleanPref("kr.reduced_motion", false);',
  '  registry->RegisterBooleanPref("kr.reduced_motion", false);\n  registry->RegisterDictionaryPref("kr.video_translate");']
])

edit('chrome/browser/ui/views/toolbar/toolbar_view.h',[
 ['  raw_ptr<views::LabelButton> kr_media_ = nullptr;',
  '  raw_ptr<views::LabelButton> kr_media_ = nullptr;\n  raw_ptr<views::LabelButton> kr_vot_ = nullptr;\n  base::CallbackListSubscription kr_vot_subscription_;'],
 ['  void BindKrMedia(content::WebContents* tab);',
  '  void BindKrMedia(content::WebContents* tab);\n  void RefreshKrVot();\n  void ToggleKrVot();']
])

const votToolbarMethods=`
void ToolbarView::RefreshKrVot() {
  if (!kr_vot_) return;
  auto* tab = GetWebContents();
  auto* vot = tab ? KrVideoTranslate::FromWebContents(tab) : nullptr;
  const bool show = vot && vot->has_video();
  kr_vot_->SetVisible(show);
  if (show) {
    const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    kr_vot_->SetText(vot->active() ? (ru ? u"文A · вкл" : u"文A · on") : u"文A");
    kr_vot_->SetBackground(views::CreateRoundedRectBackground(
        vot->active() ? SkColorSetRGB(46, 110, 130) : SkColorSetRGB(41, 55, 68), 15));
    kr_vot_->SetTooltipText(ru ? u"Перевести видео" : u"Translate video");
  }
}

void ToolbarView::ToggleKrVot() {
  if (kr_widget_) {
    kr_widget_->Close();
    return;
  }
  auto* tab = GetWebContents();
  auto* vot = tab ? KrVideoTranslate::FromWebContents(tab) : nullptr;
  if (!vot) return;
  const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
  kr_delegate_ = std::make_unique<views::BubbleDialogDelegate>(
      kr_vot_.get(), views::BubbleBorder::TOP_RIGHT);
  kr_delegate_->SetButtons(0);
  kr_delegate_->SetShowCloseButton(true);
  kr_delegate_->SetTitle(ru ? u"Перевод видео" : u"Video translation");
  kr_delegate_->set_corner_radius(18);
  kr_delegate_->SetBackgroundColor(SkColorSetRGB(27, 32, 40));
  kr_delegate_->set_margins(gfx::Insets(14));
  auto* list = kr_delegate_->SetContentsView(std::make_unique<views::View>());
  list->SetLayoutManager(std::make_unique<views::BoxLayout>(
      views::BoxLayout::Orientation::kVertical, gfx::Insets(), 8));
  auto addLabel = [&](const std::u16string& txt) {
    auto* l = list->AddChildView(std::make_unique<views::Label>(txt));
    l->SetMultiLine(true);
    l->SetMaximumWidth(270);
    l->SetHorizontalAlignment(gfx::ALIGN_LEFT);
    l->SetAutoColorReadabilityEnabled(false);
    l->SetEnabledColor(SkColorSetRGB(210, 224, 234));
  };
  if (!vot->status().empty()) {
    addLabel(vot->status());
  } else {
    addLabel(ru ? u"Облачный закадровый перевод. Запускается только вручную."
                : u"Cloud voice-over translation. Starts only on demand.");
  }
  auto* langRow = list->AddChildView(std::make_unique<views::View>());
  langRow->SetLayoutManager(std::make_unique<views::BoxLayout>(
      views::BoxLayout::Orientation::kHorizontal, gfx::Insets(), 5))->SetDefaultFlex(1);
  for (const std::string lang : {"ru", "en", "de", "fr"}) {
    auto* b = langRow->AddChildView(std::make_unique<views::LabelButton>(
        base::BindRepeating([](base::WeakPtr<ToolbarView> owner, std::string l) {
          if (!owner) return;
          if (auto* t = owner->GetWebContents())
            if (auto* v = KrVideoTranslate::FromWebContents(t)) v->SetTarget(l);
          if (owner->kr_widget_) owner->kr_widget_->Close();
        }, kr_weak_.GetWeakPtr(), lang), base::UTF8ToUTF16(lang)));
    b->SetMinSize(gfx::Size(54, 30));
    b->SetHorizontalAlignment(gfx::ALIGN_CENTER);
    b->SetEnabledTextColors(SK_ColorWHITE);
    b->SetBackground(views::CreateRoundedRectBackground(
        lang == vot->target() ? SkColorSetRGB(46, 110, 130) : SkColorSetRGB(43, 54, 65), 14));
  }
  auto* go = list->AddChildView(std::make_unique<views::LabelButton>(
      base::BindRepeating([](base::WeakPtr<ToolbarView> owner) {
        if (!owner) return;
        if (auto* t = owner->GetWebContents())
          if (auto* v = KrVideoTranslate::FromWebContents(t)) v->RequestTranslation();
        if (owner->kr_widget_) owner->kr_widget_->Close();
      }, kr_weak_.GetWeakPtr()),
      vot->loading() ? (ru ? u"Подготовка…" : u"Preparing…")
                     : (ru ? u"Перевести видео" : u"Translate video")));
  go->SetMinSize(gfx::Size(260, 36));
  go->SetHorizontalAlignment(gfx::ALIGN_CENTER);
  go->SetEnabledTextColors(SkColorSetRGB(16, 18, 22));
  go->SetBackground(views::CreateRoundedRectBackground(SkColorSetRGB(168, 207, 224), 16));
  go->SetEnabled(!vot->loading());
  if (vot->active()) {
    addLabel(ru ? u"Громкость оригинала" : u"Original volume");
    auto* origRow = list->AddChildView(std::make_unique<views::View>());
    origRow->SetLayoutManager(std::make_unique<views::BoxLayout>(
        views::BoxLayout::Orientation::kHorizontal, gfx::Insets(), 5))->SetDefaultFlex(1);
    for (int v : {0, 25, 50, 100}) {
      auto* b = origRow->AddChildView(std::make_unique<views::LabelButton>(
          base::BindRepeating([](base::WeakPtr<ToolbarView> owner, int vol) {
            if (!owner) return;
            if (auto* t = owner->GetWebContents())
              if (auto* vt = KrVideoTranslate::FromWebContents(t)) vt->SetVolumes(vol, vt->trans_vol());
          }, kr_weak_.GetWeakPtr(), v), base::NumberToString16(v) + u"%"));
      b->SetMinSize(gfx::Size(54, 28));
      b->SetHorizontalAlignment(gfx::ALIGN_CENTER);
      b->SetEnabledTextColors(SK_ColorWHITE);
      b->SetBackground(views::CreateRoundedRectBackground(
          v == vot->orig_vol() ? SkColorSetRGB(46, 110, 130) : SkColorSetRGB(43, 54, 65), 12));
    }
    addLabel(ru ? u"Громкость перевода" : u"Translation volume");
    auto* trRow = list->AddChildView(std::make_unique<views::View>());
    trRow->SetLayoutManager(std::make_unique<views::BoxLayout>(
        views::BoxLayout::Orientation::kHorizontal, gfx::Insets(), 5))->SetDefaultFlex(1);
    for (int v : {50, 100, 150}) {
      auto* b = trRow->AddChildView(std::make_unique<views::LabelButton>(
          base::BindRepeating([](base::WeakPtr<ToolbarView> owner, int vol) {
            if (!owner) return;
            if (auto* t = owner->GetWebContents())
              if (auto* vt = KrVideoTranslate::FromWebContents(t)) vt->SetVolumes(vt->orig_vol(), vol);
          }, kr_weak_.GetWeakPtr(), v), base::NumberToString16(v) + u"%"));
      b->SetMinSize(gfx::Size(72, 28));
      b->SetHorizontalAlignment(gfx::ALIGN_CENTER);
      b->SetEnabledTextColors(SK_ColorWHITE);
      b->SetBackground(views::CreateRoundedRectBackground(
          v == vot->trans_vol() ? SkColorSetRGB(46, 110, 130) : SkColorSetRGB(43, 54, 65), 12));
    }
    auto* subBtn = list->AddChildView(std::make_unique<views::LabelButton>(
        base::BindRepeating([](base::WeakPtr<ToolbarView> owner) {
          if (!owner) return;
          if (auto* t = owner->GetWebContents())
            if (auto* vt = KrVideoTranslate::FromWebContents(t)) vt->ToggleSubs();
          if (owner->kr_widget_) owner->kr_widget_->Close();
        }, kr_weak_.GetWeakPtr()),
        vot->show_subs() ? (ru ? u"Субтитры · вкл" : u"Subtitles · on")
                         : (ru ? u"Субтитры · выкл" : u"Subtitles · off")));
    subBtn->SetMinSize(gfx::Size(260, 32));
    subBtn->SetHorizontalAlignment(gfx::ALIGN_CENTER);
    subBtn->SetEnabledTextColors(SK_ColorWHITE);
    subBtn->SetBackground(views::CreateRoundedRectBackground(SkColorSetRGB(43, 54, 65), 14));
    auto* stopBtn = list->AddChildView(std::make_unique<views::LabelButton>(
        base::BindRepeating([](base::WeakPtr<ToolbarView> owner) {
          if (!owner) return;
          if (auto* t = owner->GetWebContents())
            if (auto* vt = KrVideoTranslate::FromWebContents(t)) vt->StopTranslation();
          if (owner->kr_widget_) owner->kr_widget_->Close();
        }, kr_weak_.GetWeakPtr()),
        ru ? u"Отключить перевод" : u"Stop translation"));
    stopBtn->SetMinSize(gfx::Size(260, 34));
    stopBtn->SetHorizontalAlignment(gfx::ALIGN_CENTER);
    stopBtn->SetEnabledTextColors(SkColorSetRGB(255, 196, 184));
    stopBtn->SetBackground(views::CreateRoundedRectBackground(SkColorSetRGB(68, 42, 46), 14));
  }
  if (!browser_->GetProfile()->IsOffTheRecord() &&
      chrome::IsCommandEnabled(browser_, IDC_NEW_TAB)) {
    auto* cfg = list->AddChildView(std::make_unique<views::LabelButton>(
        base::BindRepeating([](base::WeakPtr<ToolbarView> owner) {
          if (!owner || !owner->kr_widget_) return;
          auto window = owner->browser_->GetWeakPtr();
          owner->kr_widget_->Close();
          if (window && chrome::IsCommandEnabled(window.get(), IDC_NEW_TAB)) {
            if (auto* t = chrome::AddAndReturnTabAt(
                    window.get(), GURL(chrome::kChromeUINewTabPageThirdPartyURL), -1, true)) {
              KrBoardRequest::CreateForWebContents(t, 5, content::WeakDocumentPtr());
            }
          }
        }, kr_weak_.GetWeakPtr()),
        ru ? u"Настроить провайдер" : u"Configure provider"));
    cfg->SetMinSize(gfx::Size(260, 32));
    cfg->SetHorizontalAlignment(gfx::ALIGN_CENTER);
    cfg->SetEnabledTextColors(SkColorSetRGB(199, 228, 242));
    cfg->SetBackground(views::CreateRoundedRectBackground(SkColorSetRGB(38, 46, 57), 14));
  }
  ShowKrPanel();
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
      base::BindRepeating(&ToolbarView::ToggleKrVot, kr_weak_.GetWeakPtr()), u"文A"));
  kr_vot_->SetTooltipText(base::i18n::GetConfiguredLocale().starts_with("ru") ? u"Перевести видео" : u"Translate video");
  kr_vot_->SetMinSize(gfx::Size(38, 30));
  kr_vot_->SetHorizontalAlignment(gfx::ALIGN_CENTER);
  kr_vot_->SetEnabledTextColors(SkColorSetRGB(190, 222, 237));
  kr_vot_->SetBackground(views::CreateRoundedRectBackground(SkColorSetRGB(41, 55, 68), 15));
  kr_vot_->SetVisible(false);
  BindKrMedia(GetWebContents());`]
])

const votPrefHandler=`
  void VotPrefs(int token, Profile* profile, const base::DictValue& cmd, bool write) {
    auto* prefs = profile->GetPrefs();
    if (!prefs || !prefs->FindPreference("kr.video_translate"))
      return Reply(token, Error("unavailable"));
    if (write) {
      if (!prefs->FindPreference("kr.video_translate")->IsUserModifiable())
        return Reply(token, Error("locked"));
      const auto* ep = cmd.FindString("provider");
      const auto* target = cmd.FindString("target");
      const auto orig = cmd.FindInt("orig_vol");
      const auto tr = cmd.FindInt("trans_vol");
      const auto subs = cmd.FindBool("subtitles");
      if (!ep || !target || !orig || !tr || !subs ||
          (*target != "ru" && *target != "en" && *target != "de" && *target != "fr") ||
          *orig < 0 || *orig > 100 || *tr < 0 || *tr > 150)
        return Reply(token, Error("invalid"));
      if (!ep->empty()) {
        const GURL u(*ep);
        const bool ok = u.is_valid() && !u.has_username() && !u.has_password() &&
            ep->size() <= 2048 && (u.SchemeIs("https") ||
            (u.SchemeIs("http") && (u.host() == "127.0.0.1" || u.host() == "localhost")));
        if (!ok) return Reply(token, Error("bad-url"));
      }
      base::DictValue d;
      d.Set("provider", *ep);
      d.Set("target", *target);
      d.Set("orig_vol", *orig);
      d.Set("trans_vol", *tr);
      d.Set("subtitles", *subs);
      prefs->SetDict("kr.video_translate", std::move(d));
    }
    const auto& cur = prefs->GetDict("kr.video_translate");
    base::DictValue out;
    out.Set("ok", true);
    out.Set("provider", cur.FindString("provider") ? *cur.FindString("provider") : "https://api.mymemory.translated.net/get");
    out.Set("target", cur.FindString("target") ? *cur.FindString("target") : "ru");
    out.Set("orig_vol", cur.FindInt("orig_vol").value_or(25));
    out.Set("trans_vol", cur.FindInt("trans_vol").value_or(100));
    out.Set("subtitles", cur.FindBool("subtitles").value_or(true));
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
#krVotDlg{width:min(480px,96%);max-height:92vh;overflow:auto}
#krVotDlg p{color:#a7b6c4;font-size:13px;line-height:1.45;margin:8px 0 14px}
#krVotDlg label{display:block;margin-top:14px}
#krVotDlg input[type=checkbox]{float:right;width:auto;accent-color:var(--ice)}
#krVotDlg input:not([type=checkbox]),#krVotDlg select{display:block;width:100%;margin-top:6px;background:#10151b;color:#d9e6ef;border:1px solid #ffffff16;border-radius:12px;padding:9px 11px;font:inherit}
#krVotDlg footer{position:sticky;bottom:-26px;background:#1b2028;padding:12px 0;margin-top:14px}
`)
