  if (!media_only) {
    auto* links = list->AddChildView(std::make_unique<views::View>());
    links->SetLayoutManager(std::make_unique<views::BoxLayout>(
        views::BoxLayout::Orientation::kHorizontal, gfx::Insets(), 6))->SetDefaultFlex(1);
    auto add_link = [&](const char* link, const char16_t* text, SkColor ink) {
      auto* button = links->AddChildView(std::make_unique<views::LabelButton>(
          base::BindRepeating([](base::WeakPtr<ToolbarView> owner, GURL target) {
            if (!owner || !owner->kr_widget_) return;
            auto window = owner->browser_->GetWeakPtr();
            owner->kr_widget_->Close();
            if (window) chrome::AddAndReturnTabAt(window.get(), target, -1, true);
          }, kr_weak_.GetWeakPtr(), GURL(link)), text));
      button->SetMinSize(gfx::Size(118, 33));
      button->SetHorizontalAlignment(gfx::ALIGN_CENTER);
      button->SetEnabledTextColors(ink);
      button->SetBackground(views::CreateRoundedRectBackground(
          SkColorSetA(ink, 20), 16));
      button->SetTooltipText(base::UTF8ToUTF16(link));
    };
    add_link("https://www.donationalerts.com/r/xkubikrubikx",
             ru ? u"Поддержать" : u"Support", SkColorSetRGB(246,207,146));
    add_link("https://vk.ru/krstudioo",
             ru ? u"Группа VK" : u"VK community", SkColorSetRGB(162,215,252));
  }
