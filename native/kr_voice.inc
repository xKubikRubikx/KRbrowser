  bool voice_active() const { return voice_active_; }
  void ShowTranslateMenu(bool stop) {
    if (!voice_active_ && !voice_tick_.IsRunning()) {
      auto* tab=web_contents();
      auto* target=tab->GetPrimaryMainFrame();
      auto* focused=tab->GetFocusedFrame();
      // Only the explicitly focused player. Never enumerate frames or guess a video ID.
      if (focused && focused->IsActive() && focused->GetMainFrame()==target && focused!=target) {
        const GURL& u=focused->GetLastCommittedURL();
        if (u.SchemeIs("https") && !focused->GetLastCommittedOrigin().opaque() &&
            (((u.DomainIs("youtube.com") || u.DomainIs("youtube-nocookie.com")) && u.path().starts_with("/embed/")) ||
             (u.DomainIs("rutube.ru") && u.path().starts_with("/play/embed/")) ||
             (u.DomainIs("player.vimeo.com") && u.path().starts_with("/video/")) ||
             (u.DomainIs("dailymotion.com") && u.path().starts_with("/embed/video/")) ||
             (u.DomainIs("ok.ru") && u.path().starts_with("/videoembed/")) ||
             ((u.DomainIs("vk.com") || u.DomainIs("vkvideo.ru") || u.DomainIs("vk.ru")) && u.path()=="/video_ext.php"))) {
          target=focused;
        }
      }
      voice_document_=target->GetWeakDocumentPtr();
    }
    Dispatch(stop?"halt":"menu",base::DictValue());
  }
 private:
  void ResetVoice() {
    voice_document_=content::WeakDocumentPtr();
    weak_voice_.InvalidateWeakPtrs();
    voice_tick_.Stop();
    voice_.Cancel();
    voice_active_=false;
  }
  void Dispatch(std::string action,base::DictValue payload) {
    auto* target=voice_document_.AsRenderFrameHostIfValid();
    if(!can_translate_page() || !target || !target->IsActive() ||
       target->GetMainFrame()!=web_contents()->GetPrimaryMainFrame()) {
      ResetVoice();
      callbacks_.Notify();
      return;
    }
    auto* p=Profile::FromBrowserContext(web_contents()->GetBrowserContext());
    payload.Set("local",active_on_this_tab());
    payload.Set("cloud",p && !p->IsOffTheRecord() && !KrVoiceTransport::kClient.empty());
    payload.Set("ru",base::i18n::GetConfiguredLocale().starts_with("ru"));
    KrLiveTranslateHost::RunOnTab(web_contents(),action,std::move(payload),
      base::BindOnce(&KrVideoTranslate::Feedback,weak_voice_.GetWeakPtr()),target);
  }
  void Feedback(base::Value result) {
    auto* d=result.GetIfDict();
    auto* target=voice_document_.AsRenderFrameHostIfValid();
    if(!target || !target->IsActive() || !d) {
      ResetVoice();
      callbacks_.Notify();
      return;
    }
    if(auto local=d->FindBool("local");local && *local!=active_on_this_tab()) Toggle();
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
      const GURL& origin=target->GetLastCommittedURL();
      bool match=false;
      for(const char* domain : {"youtube.com","youtu.be","youtube-nocookie.com","rutube.ru",
                                "vk.com","vk.ru","vkvideo.ru","dzen.ru","vimeo.com","twitch.tv",
                                "bilibili.com","dailymotion.com","ted.com","ok.ru","coursera.org",
                                "youku.com","coub.com","archive.org","peertube.tv",
                                "facebook.com","kick.com","rumble.com","9gag.com",
                                "douyin.com","nicovideo.jp","bilibili.tv","bitchute.com",
                                "my.mail.ru","developer.apple.com","imdb.com","ign.com",
                                "newgrounds.com","egghead.io","jove.com","olympics.com",
                                "zdf.de","reddit.com","odysee.com","streamable.com",
                                "weibo.com","weverse.io","artstation.com","kickstarter.com",
                                "linkedin.com","x.com","twitter.com","instagram.com",
                                "tiktok.com","t.me"}) {
        if (!origin.DomainIs(domain)) continue;
        match=video.DomainIs(domain) ||
              (video.DomainIs("youtu.be") && (origin.DomainIs("youtube.com") || origin.DomainIs("youtube-nocookie.com"))) ||
              (video.DomainIs("twitter.com") && origin.DomainIs("x.com")) ||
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
  content::WeakDocumentPtr voice_document_;
  bool voice_active_=false;
  KrVoiceTransport voice_;
  base::OneShotTimer voice_tick_;
