  if (active && active->GetLastCommittedURL().SchemeIsHTTPOrHTTPS() &&
      !browser_->GetProfile()->IsChild()) {
    auto domain = std::string(active->GetLastCommittedURL().host());
    if (domain.ends_with('.')) {
      domain.pop_back();
    }
    auto* settings = browser_->GetProfile()->GetPrefs();
    const auto& data = settings->GetDict(kr_theme::kPref);
    const auto current = kr_theme::GetMode(data, domain);
    const bool original = current == kr_theme::kOriginal;
    const int target = original ? kr_theme::kForce : kr_theme::kOriginal;
    auto* toggle = list->AddChildView(std::make_unique<views::LabelButton>(
        base::BindRepeating(
            [](base::WeakPtr<ToolbarView> owner,
               content::WeakDocumentPtr source, const std::string& host,
               int choice) {
              auto* frame = source.AsRenderFrameHostIfValid();
              if (!owner || !owner->kr_widget_ || !frame ||
                  !owner->GetWebContents() ||
                  owner->GetWebContents()->GetPrimaryMainFrame() != frame) {
                return;
              }
              auto* prefs = owner->browser_->GetProfile()->GetPrefs();
              auto next = prefs->GetDict(kr_theme::kPref).Clone();
              auto* sites = next.EnsureDict("sites");
              if (choice == kr_theme::DefaultMode(next)) {
                sites->Remove(host);
              } else {
                sites->Set(host, choice);
              }
              prefs->SetDict(kr_theme::kPref, std::move(next));
              if (owner && owner->kr_widget_) {
                owner->kr_widget_->Close();
              }
            }, kr_weak_.GetWeakPtr(),
            active->GetPrimaryMainFrame()->GetWeakDocumentPtr(), domain, target),
        original ? (ru ? u"Затемнить сайт" : u"Force dark site")
                 : (ru ? u"Оригинальные цвета сайта" : u"Use original site colors")));
    toggle->SetMinSize(gfx::Size(250, 36));
    toggle->SetHorizontalAlignment(gfx::ALIGN_CENTER);
    toggle->SetEnabledTextColors(SkColorSetRGB(217, 233, 240));
    toggle->SetBackground(
        views::CreateRoundedRectBackground(SkColorSetRGB(42, 55, 68), 16));
    toggle->SetTooltipText(base::UTF8ToUTF16(domain));
  }
