// Native tab gain control. Never reaches across a navigation to another host.
class KrVolumeControl final : public views::View, public views::SliderListener {
  METADATA_HEADER(KrVolumeControl, views::View)
 public:
  KrVolumeControl(base::WeakPtr<KrMedia> audio, content::WeakDocumentPtr document, bool ru)
      : audio_(std::move(audio)), document_(std::move(document)), ru_(ru) {
    SetLayoutManager(std::make_unique<views::BoxLayout>(
        views::BoxLayout::Orientation::kVertical, gfx::Insets::VH(4, 8), 4));
    SetBackground(views::CreateRoundedRectBackground(SkColorSetRGB(33, 42, 53), 18));
    auto* row = AddChildView(std::make_unique<views::View>());
    auto* layout = row->SetLayoutManager(std::make_unique<views::BoxLayout>(
        views::BoxLayout::Orientation::kHorizontal, gfx::Insets(), 4));
    auto button = [&](const std::u16string& label, int delta) {
      auto* item = row->AddChildView(std::make_unique<views::LabelButton>(
          base::BindRepeating(&KrVolumeControl::Adjust, base::Unretained(this), delta), label));
      item->SetEnabledTextColors(SkColorSetRGB(191, 220, 235));
      item->SetHorizontalAlignment(gfx::ALIGN_CENTER);
      item->SetMinSize(gfx::Size(30, 28));
      return item;
    };
    mute_ = button(ru ? u"Тише" : u"Mute", 0);
    button(u"−", -10);
    value_ = button(u"100%", 100);
    value_->SetTooltipText(ru ? u"Вернуть 100%" : u"Reset to 100%");
    layout->SetFlexForView(value_, 1);
    button(u"+", 10);
    slider_ = AddChildView(std::make_unique<views::Slider>(this));
    slider_->GetViewAccessibility().SetName(ru ? u"Громкость вкладки" : u"Tab volume");
    slider_->SetValue(audio_->gain() / 200.0f);
    Render(audio_->gain());
  }

  void SliderValueChanged(views::Slider*, float value, float,
                          views::SliderChangeReason reason) override {
    if (reason == views::SliderChangeReason::kByUser) {
      SetPercent(static_cast<int>(value * 200.0f + 0.5f));
    }
  }

 private:
  void Render(int percent) {

    value_->SetText(base::NumberToString16(percent) + u"%");
    value_->SetEnabledTextColors(percent > 100 ? SkColorSetRGB(244, 199, 127) :
                                               SkColorSetRGB(191, 220, 235));
    mute_->SetText(percent ? (ru_ ? u"Без звука" : u"Mute") :
                             (ru_ ? u"Вернуть звук" : u"Unmute"));
  }

  void SetPercent(int percent) {
    auto* frame = document_.AsRenderFrameHostIfValid();
    if (!frame || !frame->IsActive() || !audio_ ||
        audio_->web_contents()->GetPrimaryMainFrame() != frame) {
      return;
    }
    audio_->ChangeGain(percent);
    Render(percent);
  }

  void Adjust(int delta) {
    if (!audio_) {
      return;
    }
    const int current = audio_->gain();
    const int next = delta == 0 ? (current ? 0 : audio_->previous_gain())
                     : delta == 100 ? 100
                                    : std::clamp(current + delta, 0, 200);
    SetPercent(next);
    slider_->SetValue(next / 200.0f);
  }

  base::WeakPtr<KrMedia> audio_;
  content::WeakDocumentPtr document_;
  const bool ru_;

  raw_ptr<views::Slider> slider_ = nullptr;
  raw_ptr<views::LabelButton> mute_ = nullptr;
  raw_ptr<views::LabelButton> value_ = nullptr;
};

BEGIN_METADATA(KrVolumeControl)
END_METADATA
