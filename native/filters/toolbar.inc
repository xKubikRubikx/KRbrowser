  if (active && !browser_->GetProfile()->IsOffTheRecord() &&
      !browser_->GetProfile()->IsChild() &&
      active->GetLastCommittedURL().SchemeIsHTTPOrHTTPS()) {
    auto host = std::string(active->GetLastCommittedURL().host());
    if (host.ends_with('.')) {
      host.pop_back();
    }
    auto* settings = browser_->GetProfile()->GetPrefs();
    const auto& current = settings->GetString(network::kr::kRules);
    const auto parsed = network::kr::Parse(current);
    if (parsed && parsed->enabled && network::kr::ValidHost(host)) {
      const bool desired = !parsed->EnabledFor(host);
      const auto* text = desired
          ? (ru ? u"Включить защиту сайта" : u"Enable site protection")
          : (ru ? u"Отключить защиту сайта" : u"Disable site protection");
      auto* toggle = list->AddChildView(std::make_unique<views::LabelButton>(
          base::BindRepeating(
              [](base::WeakPtr<ToolbarView> owner,
                 content::WeakDocumentPtr source, const std::string& domain,
                 bool enable) {
                auto* frame = source.AsRenderFrameHostIfValid();
                if (!owner || !owner->kr_widget_ || !frame ||
                    !owner->GetWebContents() ||
                    owner->GetWebContents()->GetPrimaryMainFrame() != frame) {
                  return;
                }
                auto* profile = owner->browser_->GetProfile();
                auto* prefs = profile->GetPrefs();
                auto updated = network::kr::ChangeSite(
                    prefs->GetString(network::kr::kRules), domain, enable);
                if (updated) {
                  prefs->SetString(network::kr::kRules, *updated);
                }
                if (owner && owner->kr_widget_) {
                  owner->kr_widget_->Close();
                }
              },
              kr_weak_.GetWeakPtr(), active->GetPrimaryMainFrame()->GetWeakDocumentPtr(),
              host, desired), text));
      toggle->SetMinSize(gfx::Size(250, 36));
      toggle->SetHorizontalAlignment(gfx::ALIGN_CENTER);
      toggle->SetEnabledTextColors(SkColorSetRGB(210, 228, 241));
      toggle->SetBackground(
          views::CreateRoundedRectBackground(SkColorSetRGB(45, 60, 74), 16));
      toggle->SetTooltipText(base::UTF8ToUTF16(host));
      toggle->SetEnabled(network::kr::ChangeSite(current, host, desired).has_value());
    }
  }

