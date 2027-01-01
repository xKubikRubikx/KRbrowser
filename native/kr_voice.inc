  bool voice_active() const { return voice_active_ || local_voice_on_this_tab(); }
  void ShowTranslateMenu(bool stop) {
    if (!voice_active_ && !local_voice_on_this_tab() && !voice_tick_.IsRunning()) {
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
    if (stop && local_voice_on_this_tab()) {
      StopTranslation();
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
    auto* h=KrLiveTranslateHost::GetInstance();
    const bool this_tab=(h->active_tab()==web_contents());
    payload.Set("local",local_subs_on_this_tab());
    payload.Set("localVoice",local_voice_on_this_tab());
    payload.Set("localState",this_tab?h->state():std::string("off"));
    payload.Set("localStatus",this_tab?base::UTF16ToUTF8(h->status_text()):std::string());
    payload.Set("localPct",this_tab?h->download_pct():0);
    payload.Set("localSpeaking",this_tab && h->voice_speaking());
    payload.Set("localPath",this_tab?h->voice_path():std::string());
    payload.Set("voiceModelsReady",KrLiveTranslateHost::AreLocalVoiceModelsReady());
    payload.Set("cloud",p && !p->IsOffTheRecord() && !KrVoiceTransport::kClient.empty());
    payload.Set("ru",base::i18n::GetConfiguredLocale().starts_with("ru"));
    auto prefs = KrLiveTranslateHost::ReadPrefsDict(
        p && !p->IsOffTheRecord() ? p->GetPrefs() : nullptr);
    base::DictValue vp;
    if (const auto* s = prefs.FindString("voiceEngine")) vp.Set("voiceEngine", *s);
    if (const auto* s = prefs.FindString("voiceGender")) vp.Set("voiceGender", *s);
    if (auto v = prefs.FindInt("voiceVol")) vp.Set("voiceVol", *v);
    if (auto v = prefs.FindInt("duckVol")) vp.Set("duckVol", *v);
    payload.Set("voicePrefs", std::move(vp));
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
    auto* p=Profile::FromBrowserContext(web_contents()->GetBrowserContext());
    auto* h=KrLiveTranslateHost::GetInstance();
    if(const auto* sp=d->FindDict("savePrefs"); sp && p && !p->IsOffTheRecord()) {
      KrLiveTranslateHost::MergePrefsDict(p->GetPrefs(), *sp);
    }
    if(d->FindBool("localStop").value_or(false)) {
      StopTranslation();
    } else if(const auto* ls=d->FindDict("localStart")) {
      const std::string mode = ls->FindString("mode") ? *ls->FindString("mode") : "voice";
      const std::string gender = ls->FindString("voiceGender") ? *ls->FindString("voiceGender") : "male";
      const double vvol = ls->FindDouble("voiceVol").value_or(1.0);
      const double dvol = ls->FindDouble("duckVol").value_or(0.15);
      const bool sduck = ls->FindBool("useSystemDuck").value_or(false);
      const bool allow_dl = ls->FindBool("allowDownload").value_or(true);
      const bool has_subs = ls->FindBool("hasSubtitles").value_or(false);
      h->StartWithOptions(web_contents(), is_dock_, mode, gender, vvol, dvol, sduck, allow_dl, has_subs);
    } else if(auto local=d->FindBool("local")) {
      if (*local && !local_subs_on_this_tab()) {
        if (local_voice_on_this_tab()) {
          base::DictValue cfg; cfg.Set("mode", "both");
          h->UpdateLocalConfig(std::move(cfg));
        } else {
          h->Start(web_contents(), is_dock_);
        }
      } else if (!*local && local_subs_on_this_tab()) {
        if (local_voice_on_this_tab()) {
          base::DictValue cfg; cfg.Set("mode", "voice");
          h->UpdateLocalConfig(std::move(cfg));
        } else {
          StopTranslation();
        }
      }
    }
    if(const auto* lc=d->FindDict("localConfig")) {
      h->UpdateLocalConfig(lc->Clone());
    }
    if(const auto* sl=d->FindDict("subLoad")) {
      h->PushSubtitlesLoad(sl->Clone());
    }
    if(d->FindBool("subClear").value_or(false)) {
      h->PushSubtitlesClear();
    }
    if(const auto* st=d->FindDict("subTick")) {
      h->PushSubtitlesTick(st->Clone());
    }
    if(d->FindBool("voiceFlush").value_or(false)) {
      h->FlushLocalVoice();
    }
    if(d->FindBool("settings").value_or(false)) OpenOverlaySettings();
    if(d->FindBool("cancel").value_or(false)) {
      voice_.Cancel();
      voice_active_=false;
      callbacks_.Notify();
    }
    const auto* link=d->FindString("url");
    if(link && !KrVoiceTransport::kClient.empty()) {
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
      const bool fast = d->FindBool("open").value_or(false) || local_voice_on_this_tab();
      voice_tick_.Start(FROM_HERE, base::Milliseconds(fast ? 180 : 650),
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
