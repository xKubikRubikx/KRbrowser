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

// 1. Cryo Singularity deep cosmic obsidian & frosted glacier palette
edit('chrome/browser/ui/color/material_tab_strip_color_mixer.cc',[
 [`    mixer[ui::kColorFrameActive] = {SkColorSetRGB(16, 18, 22)};
    mixer[kColorTabBackgroundActiveFrameActive] = {SkColorSetRGB(48, 55, 65)};
    mixer[kColorDetachedTabBackgroundActiveFrameActive] = {
        kColorTabBackgroundActiveFrameActive};
    mixer[kColorTabBackgroundInactiveFrameActive] = {ui::kColorFrameActive};
    mixer[kColorTabBackgroundInactiveHoverFrameActive] = {
        SkColorSetRGB(34, 42, 52)};
    mixer[kColorToolbar] = {SkColorSetRGB(27, 32, 40)};
    mixer[kColorLocationBarBackground] = {SkColorSetRGB(15, 19, 25)};
    mixer[kColorLocationBarBackgroundHovered] = {SkColorSetRGB(24, 30, 38)};`,
  `    mixer[ui::kColorFrameActive] = {SkColorSetRGB(7, 10, 18)};
    mixer[kColorTabBackgroundActiveFrameActive] = {SkColorSetRGB(22, 36, 56)};
    mixer[kColorDetachedTabBackgroundActiveFrameActive] = {
        kColorTabBackgroundActiveFrameActive};
    mixer[kColorTabBackgroundInactiveFrameActive] = {SkColorSetRGB(10, 15, 25)};
    mixer[kColorTabBackgroundInactiveHoverFrameActive] = {
        SkColorSetRGB(17, 27, 43)};
    mixer[kColorToolbar] = {SkColorSetRGB(12, 18, 30)};
    mixer[kColorLocationBarBackground] = {SkColorSetRGB(7, 12, 22)};
    mixer[kColorLocationBarBackgroundHovered] = {SkColorSetRGB(13, 21, 35)};`]
])

// 2. Native Cryo Singularity quick pills directly on the toolbar (VPN + Shield + Cryo KR button)
edit('chrome/browser/ui/views/toolbar/toolbar_view.cc',[
 ['  kr_button_ = AddChildView(std::make_unique<views::LabelButton>(\n      base::BindRepeating(&ToolbarView::ToggleKrControls,\n                          kr_weak_.GetWeakPtr(), false),\n      u"KR"));',
  `  if (!browser_->GetProfile()->IsOffTheRecord() && !browser_->GetProfile()->IsChild()) {
    auto addCryoQuick = [&](const std::u16string& label, const std::u16string& tip, int panel_id) {
      auto* q = AddChildView(std::make_unique<views::LabelButton>(
          base::BindRepeating([](base::WeakPtr<ToolbarView> owner, int pid) {
            if (!owner) return;
            auto window = owner->browser_->GetWeakPtr();
            if (window && chrome::IsCommandEnabled(window.get(), IDC_NEW_TAB)) {
              auto* cur = window->GetTabStripModel()->GetActiveWebContents();
              auto orig = cur ? cur->GetPrimaryMainFrame()->GetWeakDocumentPtr() : content::WeakDocumentPtr();
              if (auto* t = chrome::AddAndReturnTabAt(window.get(), GURL(chrome::kChromeUINewTabPageThirdPartyURL), -1, true)) {
                KrBoardRequest::CreateForWebContents(t, pid, orig);
              }
            }
          }, kr_weak_.GetWeakPtr(), panel_id), label));
      q->SetTooltipText(tip);
      q->SetMinSize(gfx::Size(48, 30));
      q->SetHorizontalAlignment(gfx::ALIGN_CENTER);
      q->SetEnabledTextColors(SkColorSetRGB(168, 232, 255));
      q->SetBackground(views::CreateRoundedRectBackground(SkColorSetRGB(20, 34, 54), 15));
    };
    const bool ru_bar = base::i18n::GetConfiguredLocale().starts_with("ru");
    addCryoQuick(u"◎ VPN", ru_bar ? u"Встроенный VPN KRNet" : u"KRNet VPN", 1);
    addCryoQuick(ru_bar ? u"◈ Щит" : u"◈ Shield", ru_bar ? u"Центр приватности" : u"Privacy Center", 2);
  }
  kr_button_ = AddChildView(std::make_unique<views::LabelButton>(
      base::BindRepeating(&ToolbarView::ToggleKrControls,
                          kr_weak_.GetWeakPtr(), false),
      u"KR"));`],
 ['  kr_button_->SetEnabledTextColors(SkColorSetRGB(190, 222, 237));\n  kr_button_->SetBackground(\n      views::CreateRoundedRectBackground(SkColorSetRGB(41, 55, 68), 15));',
  '  kr_button_->SetEnabledTextColors(SkColorSetRGB(7, 14, 24));\n  kr_button_->SetBackground(\n      views::CreateRoundedRectBackground(SkColorSetRGB(154, 228, 255), 15));']
])

// 5. Inject Cryo Singularity live canvas & CSS into KR New Tab Page
fs.appendFileSync(path.join(root,'chrome/browser/resources/kr/home.js'),'\n'+fs.readFileSync(path.join(__dirname,'cryo_board.js'),'utf8'))
fs.appendFileSync(path.join(root,'chrome/browser/resources/kr/ui.css'),'\n'+fs.readFileSync(path.join(__dirname,'cryo.css'),'utf8'))
