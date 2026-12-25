#include "base/base64.h"
#include "services/network/public/cpp/simple_url_loader_stream_consumer.h"
// KR_VOT_CLASS
class KrVideoTranslate final : public content::WebContentsObserver,
                               public content::WebContentsUserData<KrVideoTranslate> {
 public:
  inline static constexpr int kUserDataKey = 0;
  explicit KrVideoTranslate(content::WebContents* tab)
      : content::WebContentsObserver(tab), content::WebContentsUserData<KrVideoTranslate>(*tab) {}
  ~KrVideoTranslate() override = default;

  base::CallbackListSubscription Subscribe(base::RepeatingClosure cb) {
    return callbacks_.Add(std::move(cb));
  }
  bool has_video() const { return has_video_; }
  bool active() const { return active_; }
  bool loading() const { return loader_ != nullptr; }
  const std::string& target() const { return target_; }
  const std::u16string& status() const { return status_; }
  int orig_vol() const { return orig_vol_; }
  int trans_vol() const { return trans_vol_; }
  bool show_subs() const { return show_subs_; }

  static bool ValidEndpoint(const GURL& url) {
    if (!url.is_valid() || url.has_username() || url.has_password() || url.spec().size() > 2048)
      return false;
    if (url.SchemeIs("https")) return true;
    return url.SchemeIs("http") && (url.host() == "127.0.0.1" || url.host() == "localhost");
  }

  void DidFinishLoad(content::RenderFrameHost* frame, const GURL& url) override {
    if (frame == web_contents()->GetPrimaryMainFrame() && url.SchemeIsHTTPOrHTTPS())
      ScheduleDetect();
  }
  void MediaStartedPlaying(const MediaPlayerInfo& info, const content::MediaPlayerId&) override {
    if (info.has_video) ScheduleDetect();
  }
  void PrimaryPageChanged(content::Page&) override {
    ResetState();
    callbacks_.Notify();
    if (web_contents() && web_contents()->GetLastCommittedURL().SchemeIsHTTPOrHTTPS())
      ScheduleDetect();
  }
  void WebContentsDestroyed() override { ResetState(); }

  void SetTarget(const std::string& lang) {
    if (lang != "ru" && lang != "en" && lang != "de" && lang != "fr") return;
    target_ = lang;
    if (auto* p = Prefs()) {
      auto d = p->GetDict("kr.video_translate").Clone();
      d.Set("target", target_);
      p->SetDict("kr.video_translate", std::move(d));
    }
    callbacks_.Notify();
  }

  void SetVolumes(int orig, int trans) {
    orig_vol_ = std::clamp(orig, 0, 100);
    trans_vol_ = std::clamp(trans, 0, 150);
    if (auto* p = Prefs()) {
      auto d = p->GetDict("kr.video_translate").Clone();
      d.Set("orig_vol", orig_vol_);
      d.Set("trans_vol", trans_vol_);
      p->SetDict("kr.video_translate", std::move(d));
    }
    if (active_) {
      base::DictValue arg;
      arg.Set("origVol", orig_vol_);
      arg.Set("transVol", trans_vol_);
      RunPage("volume", std::move(arg), base::DoNothing());
    }
    callbacks_.Notify();
  }

  void ToggleSubs() {
    show_subs_ = !show_subs_;
    if (auto* p = Prefs()) {
      auto d = p->GetDict("kr.video_translate").Clone();
      d.Set("subtitles", show_subs_);
      p->SetDict("kr.video_translate", std::move(d));
    }
    if (active_) {
      base::DictValue arg;
      arg.Set("showSubs", show_subs_);
      RunPage("subs", std::move(arg), base::DoNothing());
    }
    callbacks_.Notify();
  }

  void StopTranslation() {
    loader_.reset();
    audio_stream_.reset();
    active_ = false;
    status_.clear();
    RunPage("stop", base::DictValue(), base::DoNothing());
    callbacks_.Notify();
  }

  void RequestTranslation() {
    if (!web_contents() || !web_contents()->GetLastCommittedURL().SchemeIsHTTPOrHTTPS()) return;
    LoadDefaults();
    auto* p = Prefs();
    const std::string* ep = p ? p->GetDict("kr.video_translate").FindString("provider") : nullptr;
    const GURL endpoint(ep ? *ep : "");
    const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    if (!ValidEndpoint(endpoint)) {
      status_ = ru ? u"Укажи URL провайдера видеоперевода в настройках."
                   : u"Configure a video translation provider URL in settings.";
      callbacks_.Notify();
      return;
    }
    loader_.reset();
    active_ = false;
    status_ = ru ? u"Подготовка перевода…" : u"Preparing translation…";
    callbacks_.Notify();
    base::DictValue body;
    body.Set("url", web_contents()->GetLastCommittedURL().spec());
    body.Set("target", target_);
    auto json = base::WriteJson(body);
    if (!json) return;
    auto req = std::make_unique<network::ResourceRequest>();
    req->url = endpoint;
    req->method = "POST";
    req->credentials_mode = network::mojom::CredentialsMode::kOmit;
    req->redirect_mode = network::mojom::RedirectMode::kError;
    req->load_flags = net::LOAD_DISABLE_CACHE;
    static constexpr net::NetworkTrafficAnnotationTag traffic =
        net::DefineNetworkTrafficAnnotation("kr_video_translate", R"(
          semantics {
            sender: "KRbrowser Video Translator"
            description: "Requests cloud voice-over translation from a user-configured provider."
            trigger: "User explicitly clicks Translate Video."
            data: "Current page URL and target language."
            destination: OTHER
          }
          policy {
            cookies_allowed: NO
            setting: "Configured in KRbrowser Video Translation settings."
            policy_exception_justification: "Explicit user action only."
          })");
    loader_ = network::SimpleURLLoader::Create(std::move(req), traffic);
    loader_->AttachStringForUpload(*json, "application/json");
    loader_->SetTimeoutDuration(base::Seconds(30));
    auto* profile = Profile::FromBrowserContext(web_contents()->GetBrowserContext());
    auto factory = profile->GetDefaultStoragePartition()->GetURLLoaderFactoryForBrowserProcess();
    loader_->DownloadToString(
        factory.get(),
        base::BindOnce(&KrVideoTranslate::OnProviderReply, weak_.GetWeakPtr(),
                       web_contents()->GetPrimaryMainFrame()->GetWeakDocumentPtr()),
        2 * 1024 * 1024);
  }

 private:
  static constexpr char kPageScript[] = R"KRVOT(KR_VOT_SCRIPT)KRVOT";

  PrefService* Prefs() {
    if (!web_contents()) return nullptr;
    auto* profile = Profile::FromBrowserContext(web_contents()->GetBrowserContext());
    return profile && !profile->IsOffTheRecord() ? profile->GetPrefs() : nullptr;
  }

  void LoadDefaults() {
    auto* p = Prefs();
    if (!p || !p->FindPreference("kr.video_translate")) return;
    const auto& d = p->GetDict("kr.video_translate");
    if (const auto* t = d.FindString("target");
        t && (*t == "ru" || *t == "en" || *t == "de" || *t == "fr"))
      target_ = *t;
    orig_vol_ = std::clamp(d.FindInt("orig_vol").value_or(25), 0, 100);
    trans_vol_ = std::clamp(d.FindInt("trans_vol").value_or(100), 0, 150);
    show_subs_ = d.FindBool("subtitles").value_or(true);
  }

  void ResetState() {
    timer_.Stop();
    loader_.reset();
    audio_stream_.reset();
    weak_.InvalidateWeakPtrs();
    has_video_ = false;
    active_ = false;
    status_.clear();
  }

  void ScheduleDetect() {
    timer_.Start(FROM_HERE, base::Milliseconds(600),
                 base::BindOnce(&KrVideoTranslate::Detect, weak_.GetWeakPtr()));
  }

  void RunPage(const std::string& action,
               base::DictValue payload,
               content::RenderFrameHost::JavaScriptResultCallback cb) {
    if (!web_contents()) return;
    auto* frame = web_contents()->GetPrimaryMainFrame();
    if (!frame || !frame->GetLastCommittedURL().SchemeIsHTTPOrHTTPS()) return;
    auto arg = base::WriteJson(payload);
    if (!arg) return;
    frame->ExecuteJavaScriptInIsolatedWorld(
        base::UTF8ToUTF16(base::StrCat({"(", kPageScript, ")('", action, "',", *arg, ")"})),
        std::move(cb), ISOLATED_WORLD_ID_CHROME_INTERNAL);
  }

  void Detect() {
    if (!web_contents() || !web_contents()->GetLastCommittedURL().SchemeIsHTTPOrHTTPS()) return;
    LoadDefaults();
    RunPage("detect", base::DictValue(),
            base::BindOnce(&KrVideoTranslate::OnDetect, weak_.GetWeakPtr()));
  }

  void OnDetect(base::Value result) {
    bool found = result.is_dict() && result.GetDict().FindBool("found").value_or(false);
    if (found != has_video_) {
      has_video_ = found;
      callbacks_.Notify();
    }
  }

  void OnProviderReply(content::WeakDocumentPtr doc, std::optional<std::string> body) {
    loader_.reset();
    const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    if (!web_contents() || doc.AsRenderFrameHostIfValid() != web_contents()->GetPrimaryMainFrame())
      return;
    if (!body) {
      status_ = ru ? u"Провайдер недоступен." : u"Provider unavailable.";
      callbacks_.Notify();
      return;
    }
    auto parsed = base::JSONReader::Read(*body, base::JSON_PARSE_RFC);
    if (!parsed || !parsed->is_dict()) {
      status_ = ru ? u"Некорректный ответ провайдера." : u"Invalid provider response.";
      callbacks_.Notify();
      return;
    }
    const auto& dict = parsed->GetDict();
    if (const auto* err = dict.FindString("error"); err && !err->empty()) {
      status_ = base::UTF8ToUTF16(*err);
      callbacks_.Notify();
      return;
    }
    const auto* st = dict.FindString("status");
    if (st && *st == "waiting") {
      status_ = ru ? u"Перевод готовится на сервере. Повтори чуть позже."
                   : u"Translation is still processing on the server. Try again soon.";
      callbacks_.Notify();
      return;
    }
    const auto* audio_str = dict.FindString("audioUrl");
    const GURL audio_url(audio_str ? *audio_str : "");
    if (!ValidEndpoint(audio_url)) {
      status_ = ru ? u"Провайдер не вернул допустимую аудиодорожку."
                   : u"Provider did not return a valid audio URL.";
      callbacks_.Notify();
      return;
    }
    base::ListValue subs;
    if (const auto* s = dict.FindList("subtitles")) {
      for (const auto& item : *s) {
        if (!item.is_dict()) continue;
        const auto start = item.GetDict().FindDouble("start");
        const auto end = item.GetDict().FindDouble("end");
        const auto* text = item.GetDict().FindString("text");
        if (start && end && text && text->size() <= 512 && subs.size() < 4000) {
          base::DictValue row;
          row.Set("start", *start);
          row.Set("end", *end);
          row.Set("text", *text);
          subs.Append(std::move(row));
        }
      }
    }
    status_ = ru ? u"Загрузка озвучки…" : u"Downloading voice-over…";
    callbacks_.Notify();
    auto req = std::make_unique<network::ResourceRequest>();
    req->url = audio_url;
    req->method = "GET";
    req->credentials_mode = network::mojom::CredentialsMode::kOmit;
    req->redirect_mode = network::mojom::RedirectMode::kFollow;
    req->load_flags = net::LOAD_DISABLE_CACHE;
    static constexpr net::NetworkTrafficAnnotationTag audio_traffic =
        net::DefineNetworkTrafficAnnotation("kr_video_translate_audio", R"(
          semantics {
            sender: "KRbrowser Video Translator"
            description: "Downloads translated voice-over audio track returned by provider."
            trigger: "Follows explicit user translation request."
            data: "None."
            destination: OTHER
          }
          policy {
            cookies_allowed: NO
            setting: "Configured in KRbrowser Video Translation settings."
            policy_exception_justification: "Explicit user action only."
          })");
    loader_ = network::SimpleURLLoader::Create(std::move(req), audio_traffic);
    loader_->SetTimeoutDuration(base::Seconds(45));
    auto* profile = Profile::FromBrowserContext(web_contents()->GetBrowserContext());
    auto factory = profile->GetDefaultStoragePartition()->GetURLLoaderFactoryForBrowserProcess();
    audio_stream_ = std::make_unique<AudioBufferConsumer>(
        32 * 1024 * 1024,
        base::BindOnce(&KrVideoTranslate::OnAudioReady, weak_.GetWeakPtr(), doc, std::move(subs)));
    loader_->DownloadAsStream(factory.get(), audio_stream_.get());
  }

  class AudioBufferConsumer final : public network::SimpleURLLoaderStreamConsumer {
   public:
    using DoneCallback = base::OnceCallback<void(std::optional<std::string>)>;
    AudioBufferConsumer(size_t limit, DoneCallback cb) : limit_(limit), cb_(std::move(cb)) {}
    ~AudioBufferConsumer() override = default;
    void OnDataReceived(std::string_view chunk, base::OnceClosure resume) override {
      if (overflow_ || buf_.size() + chunk.size() > limit_) {
        overflow_ = true;
        buf_.clear();
        return;
      }
      buf_.append(chunk);
      std::move(resume).Run();
    }
    void OnComplete(bool success) override {
      if (!cb_) return;
      if (!success || overflow_ || buf_.empty()) {
        std::move(cb_).Run(std::nullopt);
      } else {
        std::move(cb_).Run(std::move(buf_));
      }
    }
    void OnRetry(base::OnceClosure start_retry) override {
      buf_.clear();
      overflow_ = false;
      std::move(start_retry).Run();
    }
   private:
    size_t limit_;
    bool overflow_ = false;
    std::string buf_;
    DoneCallback cb_;
  };

  void OnAudioReady(content::WeakDocumentPtr doc,
                    base::ListValue subs,
                    std::optional<std::string> audio) {
    loader_.reset();
    audio_stream_.reset();
    const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    if (!web_contents() || doc.AsRenderFrameHostIfValid() != web_contents()->GetPrimaryMainFrame())
      return;
    if (!audio || audio->empty()) {
      status_ = ru ? u"Не удалось загрузить аудиодорожку." : u"Failed to download audio track.";
      callbacks_.Notify();
      return;
    }
    base::DictValue payload;
    payload.Set("audioBase64", base::Base64Encode(*audio));
    payload.Set("subtitles", std::move(subs));
    payload.Set("origVol", orig_vol_);
    payload.Set("transVol", trans_vol_);
    payload.Set("showSubs", show_subs_);
    RunPage("attach", std::move(payload),
            base::BindOnce(&KrVideoTranslate::OnAttached, weak_.GetWeakPtr()));
  }

  void OnAttached(base::Value res) {
    const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    active_ = res.is_dict() && res.GetDict().FindBool("active").value_or(false);
    status_ = active_ ? (ru ? u"Озвучка активна" : u"Voice-over active")
                      : (ru ? u"Видео не найдено на странице." : u"No video found on page.");
    callbacks_.Notify();
  }

  bool has_video_ = false;
  bool active_ = false;
  std::string target_ = "ru";
  int orig_vol_ = 25;
  int trans_vol_ = 100;
  bool show_subs_ = true;
  std::u16string status_;
  base::OneShotTimer timer_;
  std::unique_ptr<network::SimpleURLLoader> loader_;
  std::unique_ptr<AudioBufferConsumer> audio_stream_;
  base::RepeatingClosureList callbacks_;
  base::WeakPtrFactory<KrVideoTranslate> weak_{this};
};
