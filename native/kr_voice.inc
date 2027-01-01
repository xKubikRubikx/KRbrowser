  bool voice_active() const { return voice_active_; }
  void ShowTranslateMenu(bool stop) {
    Dispatch(stop?"halt":"menu",base::DictValue());
  }
 private:
  void ResetVoice() {
    weak_voice_.InvalidateWeakPtrs();
    voice_tick_.Stop();
    voice_.Cancel();
    voice_active_=false;
  }
  void Dispatch(std::string action,base::DictValue payload) {
    if(!can_translate_page()) return;
    auto* p=Profile::FromBrowserContext(web_contents()->GetBrowserContext());
    payload.Set("local",active());
    payload.Set("cloud",p && !p->IsOffTheRecord() && !KrVoiceTransport::kClient.empty());
    payload.Set("ru",base::i18n::GetConfiguredLocale().starts_with("ru"));
    KrLiveTranslateHost::RunOnTab(web_contents(),action,std::move(payload),
      base::BindOnce(&KrVideoTranslate::Feedback,weak_voice_.GetWeakPtr()));
  }
  void Feedback(base::Value result) {
    auto* d=result.GetIfDict();
    if(!d) return;
    if(auto local=d->FindBool("local");local && *local!=active()) Toggle();
    if(d->FindBool("settings").value_or(false)) OpenOverlaySettings();
    if(d->FindBool("cancel").value_or(false)) {
      voice_.Cancel();
      voice_active_=false;
      callbacks_.Notify();
    }
    const auto* link=d->FindString("url");
    if(link && !KrVoiceTransport::kClient.empty()) {
      auto* p=Profile::FromBrowserContext(web_contents()->GetBrowserContext());
      const GURL video(*link);
      const double duration=d->FindDouble("duration").value_or(0);
      const auto* lang=d->FindString("lang");
      const GURL& origin=web_contents()->GetLastCommittedURL();
      bool match=false;
      for(const char* domain : {"youtube.com","youtu.be","youtube-nocookie.com","rutube.ru",
                                "vk.com","vk.ru","vkvideo.ru","dzen.ru","vimeo.com","twitch.tv",
                                "bilibili.com","dailymotion.com","ted.com","ok.ru","coursera.org",
                                "youku.com","coub.com","archive.org","peertube.tv"}) {
        if (!origin.DomainIs(domain)) continue;
        match=video.DomainIs(domain) ||
              (video.DomainIs("youtu.be") && (origin.DomainIs("youtube.com") || origin.DomainIs("youtube-nocookie.com"))) ||
              (video.DomainIs("vk.com") && (origin.DomainIs("vkvideo.ru") || origin.DomainIs("vk.ru")));
        break;
      }
      if(!match || !origin.SchemeIs("https") || video.has_query() || video.has_ref() ||
         !p || p->IsOffTheRecord() || !video.is_valid() || !video.SchemeIs("https") ||
         video.has_username() || video.has_password() || video.has_port() ||
         link->size()>1024 || duration<=0 || duration>86400 || !lang || lang->size()!=2)
        return;
      voice_active_=true;
      callbacks_.Notify();
      voice_.Begin(web_contents(),*link,duration,*lang,
        base::BindOnce(&KrVideoTranslate::VoiceReady,weak_voice_.GetWeakPtr()));
    }
    if(d->FindBool("watch").value_or(false)) {
      voice_tick_.Start(FROM_HERE, base::Milliseconds(d->FindBool("open").value_or(false)?140:650),
        base::BindOnce(&KrVideoTranslate::Watch,weak_voice_.GetWeakPtr()));
    } else {
      voice_tick_.Stop();
    }
  }
  void VoiceReady(std::string url,int code) {
    voice_active_=!url.empty();
    callbacks_.Notify();
    base::DictValue d;
    d.Set("audio",std::move(url));
    d.Set("http",code);
    Dispatch("voice",std::move(d));
  }
  void Watch() { Dispatch("watch",base::DictValue()); }
  bool voice_active_=false;
  KrVoiceTransport voice_;
  base::OneShotTimer voice_tick_;
