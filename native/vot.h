#include "base/base64.h"
#include "base/strings/escape.h"
#include "services/network/public/cpp/simple_url_loader_stream_consumer.h"
// KR_VOT_CLASS
class KrVideoTranslate final : public content::WebContentsObserver,
                               public content::WebContentsUserData<KrVideoTranslate> {
 public:
  inline static constexpr int kUserDataKey = 0;
  static constexpr const char* kDefaultCloudProvider =
      "https://api.mymemory.translated.net/get";

  explicit KrVideoTranslate(content::WebContents* tab)
      : content::WebContentsObserver(tab), content::WebContentsUserData<KrVideoTranslate>(*tab) {}
  ~KrVideoTranslate() override = default;

  base::CallbackListSubscription Subscribe(base::RepeatingClosure cb) {
    return callbacks_.Add(std::move(cb));
  }
  bool has_video() const { return has_video_; }
  bool active() const { return active_; }
  bool loading() const { return loader_ != nullptr || cloud_translating_; }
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

  static bool IsMyMemoryProvider(const GURL& url) {
    return url.DomainIs("mymemory.translated.net");
  }

  static bool IsVideoHost(const GURL& url) {
    if (!url.is_valid() || !url.SchemeIsHTTPOrHTTPS()) return false;
    static constexpr const char* kHosts[] = {
        "youtube.com", "youtu.be", "rutube.ru", "vk.com", "vk.ru", "vkvideo.ru",
        "twitch.tv", "vimeo.com", "dailymotion.com", "dzen.ru", "ok.ru",
        "bilibili.com", "kick.com", "coub.com", "tiktok.com"
    };
    for (const char* host : kHosts) {
      if (url.DomainIs(host)) return true;
    }
    return false;
  }

  void DidFinishLoad(content::RenderFrameHost* frame, const GURL& url) override {
    if (frame == web_contents()->GetPrimaryMainFrame() && IsVideoHost(url))
      ScheduleDetect();
  }
  void MediaStartedPlaying(const MediaPlayerInfo& info, const content::MediaPlayerId&) override {
    if (info.has_video) ScheduleDetect();
  }
  void PrimaryPageChanged(content::Page&) override {
    ResetState();
    callbacks_.Notify();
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
    cloud_translating_ = false;
    pending_cues_.clear();
    translated_subs_.clear();
    active_ = false;
    status_.clear();
    RunPage("stop", base::DictValue(), base::DoNothing());
    callbacks_.Notify();
  }

  void RequestTranslation() {
    if (!web_contents() || !web_contents()->GetLastCommittedURL().SchemeIsHTTPOrHTTPS()) return;
    LoadDefaults();
    auto* p = Prefs();
    std::string ep_str = kDefaultCloudProvider;
    if (p && p->FindPreference("kr.video_translate")) {
      const auto& d = p->GetDict("kr.video_translate");
      if (const auto* configured = d.FindString("provider")) {
        ep_str = *configured;
      }
    }
    const GURL endpoint(ep_str);
    const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    if (!ValidEndpoint(endpoint)) {
      status_ = ru ? u"Укажи URL провайдера видеоперевода в настройках."
                   : u"Configure a video translation provider URL in settings.";
      callbacks_.Notify();
      return;
    }
    loader_.reset();
    audio_stream_.reset();
    cloud_translating_ = false;
    pending_cues_.clear();
    translated_subs_.clear();
    active_ = false;

    if (IsMyMemoryProvider(endpoint)) {
      cloud_translating_ = true;
      cloud_endpoint_ = endpoint;
      status_ = ru ? u"Ищу субтитры видео для облачного перевода…"
                   : u"Extracting public captions for cloud translation…";
      callbacks_.Notify();
      base::DictValue arg;
      arg.Set("target", target_);
      RunPage("extract-captions", std::move(arg),
              base::BindOnce(&KrVideoTranslate::OnCaptionsExtracted,
                             weak_.GetWeakPtr(),
                             web_contents()->GetPrimaryMainFrame()->GetWeakDocumentPtr()));
      return;
    }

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
  struct CaptionCue {
    double start = 0;
    double end = 0;
    std::string text;
  };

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
    cloud_translating_ = false;
    pending_cues_.clear();
    translated_subs_.clear();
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

  static double ParseVttTime(std::string_view ts) {
    std::string s(base::TrimWhitespaceASCII(ts, base::TRIM_ALL));
    for (char& c : s) if (c == ',') c = '.';
    std::vector<double> parts;
    size_t pos = 0;
    while (pos <= s.size()) {
      size_t col = s.find(':', pos);
      double v = 0;
      base::StringToDouble(col == std::string::npos ? s.substr(pos) : s.substr(pos, col - pos), &v);
      parts.push_back(v);
      if (col == std::string::npos) break;
      pos = col + 1;
    }
    if (parts.size() == 3) return parts[0] * 3600.0 + parts[1] * 60.0 + parts[2];
    if (parts.size() == 2) return parts[0] * 60.0 + parts[1];
    return 0.0;
  }

  static std::vector<CaptionCue> ParseVttCues(const std::string& raw) {
    std::vector<CaptionCue> out;
    std::vector<std::string> lines;
    size_t p = 0;
    while (p <= raw.size()) {
      size_t nl = raw.find('\n', p);
      std::string line = nl == std::string::npos ? raw.substr(p) : raw.substr(p, nl - p);
      if (!line.empty() && line.back() == '\r') line.pop_back();
      lines.push_back(std::move(line));
      if (nl == std::string::npos) break;
      p = nl + 1;
    }
    for (size_t i = 0; i < lines.size() && out.size() < 80; ++i) {
      size_t arrow = lines[i].find("-->");
      if (arrow == std::string::npos) continue;
      double st = ParseVttTime(std::string_view(lines[i]).substr(0, arrow));
      std::string right(base::TrimWhitespaceASCII(std::string_view(lines[i]).substr(arrow + 3), base::TRIM_ALL));
      size_t sp = right.find(' ');
      double en = ParseVttTime(sp == std::string::npos ? right : right.substr(0, sp));
      std::string text;
      while (i + 1 < lines.size() && !lines[i + 1].empty()) {
        ++i;
        std::string cleaned;
        bool in_tag = false;
        for (char c : lines[i]) {
          if (c == '<') in_tag = true;
          else if (c == '>') in_tag = false;
          else if (!in_tag) cleaned.push_back(c);
        }
        std::string trimmed(base::TrimWhitespaceASCII(cleaned, base::TRIM_ALL));
        if (!trimmed.empty()) {
          if (!text.empty()) text.push_back(' ');
          text.append(trimmed);
        }
      }
      if (!text.empty()) {
        if (text.size() > 280) text.resize(280);
        out.push_back({st, en > st ? en : st + 3.0, std::move(text)});
      }
    }
    return out;
  }

  void OnVttDownloaded(content::WeakDocumentPtr doc, std::optional<std::string> body) {
    loader_.reset();
    const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    if (!web_contents() || doc.AsRenderFrameHostIfValid() != web_contents()->GetPrimaryMainFrame()) {
      cloud_translating_ = false;
      return;
    }
    pending_cues_ = body ? ParseVttCues(*body) : std::vector<CaptionCue>{};
    if (pending_cues_.empty()) {
      cloud_translating_ = false;
      status_ = ru ? u"Не удалось загрузить субтитры видео для облачного перевода."
                   : u"Failed to load video captions for cloud translation.";
      callbacks_.Notify();
      return;
    }
    translated_subs_.clear();
    status_ = ru ? u"Перевожу через облачный провайдер (MyMemory)…"
                 : u"Translating via cloud provider (MyMemory)…";
    callbacks_.Notify();
    TranslateNextBatch(doc, 0);
  }

  void OnCaptionsExtracted(content::WeakDocumentPtr doc, base::Value result) {
    const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    if (!web_contents() || doc.AsRenderFrameHostIfValid() != web_contents()->GetPrimaryMainFrame()) {
      cloud_translating_ = false;
      return;
    }
    const auto* dict = result.GetIfDict();
    cloud_src_lang_ = "en";
    if (dict) {
      if (const auto* sl = dict->FindString("sourceLang"); sl && sl->size() >= 2 && sl->size() <= 5) {
        std::string s = base::ToLowerASCII(sl->substr(0, 2));
        if (s == "en" || s == "ru" || s == "de" || s == "fr" || s == "es" || s == "it" || s == "ja" || s == "zh") {
          cloud_src_lang_ = s;
        }
      }
    }
    if (cloud_src_lang_ == target_) {
      cloud_src_lang_ = (target_ == "en") ? "ru" : "en";
    }
    if (dict) {
      if (const auto* cap_url_str = dict->FindString("captionUrl"); cap_url_str && !cap_url_str->empty()) {
        const GURL cap_url(*cap_url_str);
        if (ValidEndpoint(cap_url)) {
          auto req = std::make_unique<network::ResourceRequest>();
          req->url = cap_url;
          req->method = "GET";
          req->credentials_mode = network::mojom::CredentialsMode::kOmit;
          req->redirect_mode = network::mojom::RedirectMode::kFollow;
          static constexpr net::NetworkTrafficAnnotationTag vtt_traffic =
              net::DefineNetworkTrafficAnnotation("kr_video_translate_vtt", R"(
                semantics {
                  sender: "KRbrowser Video Translator"
                  description: "Fetches public WebVTT captions linked from active video page."
                  trigger: "User explicitly clicks Translate Video."
                  data: "None."
                  destination: OTHER
                }
                policy {
                  cookies_allowed: NO
                  setting: "Configured in KRbrowser Video Translation settings."
                  policy_exception_justification: "Explicit user action only."
                })");
          loader_ = network::SimpleURLLoader::Create(std::move(req), vtt_traffic);
          loader_->SetTimeoutDuration(base::Seconds(15));
          auto* profile = Profile::FromBrowserContext(web_contents()->GetBrowserContext());
          auto factory = profile->GetDefaultStoragePartition()->GetURLLoaderFactoryForBrowserProcess();
          loader_->DownloadToString(
              factory.get(),
              base::BindOnce(&KrVideoTranslate::OnVttDownloaded, weak_.GetWeakPtr(), doc),
              1024 * 1024);
          return;
        }
      }
    }
    const auto* cues = dict ? dict->FindList("cues") : nullptr;
    if (!cues || cues->empty()) {
      cloud_translating_ = false;
      status_ = ru ? u"У видео нет публичных субтитров для облачного перевода. Для озвучки без субтитров укажи свой VOT-сервер в настройках."
                   : u"This video has no public captions for cloud translation. Set a custom VOT server URL in settings for speech-to-speech.";
      callbacks_.Notify();
      return;
    }
    pending_cues_.clear();
    translated_subs_.clear();
    for (const auto& item : *cues) {
      if (!item.is_dict() || pending_cues_.size() >= 80) break;
      const auto st = item.GetDict().FindDouble("start");
      const auto en = item.GetDict().FindDouble("end");
      const auto* tx = item.GetDict().FindString("text");
      if (st && en && tx && !tx->empty() && tx->size() <= 300) {
        pending_cues_.push_back({*st, *en, *tx});
      }
    }
    if (pending_cues_.empty()) {
      cloud_translating_ = false;
      status_ = ru ? u"Не удалось прочитать текст субтитров." : u"Could not read caption text.";
      callbacks_.Notify();
      return;
    }
    status_ = ru ? u"Перевожу через облачный провайдер (MyMemory)…"
                 : u"Translating via cloud provider (MyMemory)…";
    callbacks_.Notify();
    TranslateNextBatch(doc, 0);
  }

  void TranslateNextBatch(content::WeakDocumentPtr doc, size_t start_idx) {
    const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    if (!web_contents() || doc.AsRenderFrameHostIfValid() != web_contents()->GetPrimaryMainFrame()) {
      cloud_translating_ = false;
      return;
    }
    if (start_idx >= pending_cues_.size() || start_idx >= 80) {
      cloud_translating_ = false;
      if (translated_subs_.empty()) {
        status_ = ru ? u"Облачный провайдер перевода не ответил." : u"Cloud translation provider failed.";
        callbacks_.Notify();
        return;
      }
      base::DictValue payload;
      payload.Set("subtitles", std::move(translated_subs_));
      payload.Set("target", target_);
      payload.Set("origVol", orig_vol_);
      payload.Set("transVol", trans_vol_);
      payload.Set("showSubs", show_subs_);
      RunPage("attach-tts", std::move(payload),
              base::BindOnce(&KrVideoTranslate::OnAttached, weak_.GetWeakPtr(), doc));
      return;
    }

    // Batch cues up to ~380 chars to stay inside MyMemory GET 500-char limit.
    size_t end_idx = start_idx;
    std::string combined;
    while (end_idx < pending_cues_.size() && end_idx - start_idx < 6) {
      const std::string& t = pending_cues_[end_idx].text;
      if (!combined.empty() && combined.size() + 3 + t.size() > 380) break;
      if (!combined.empty()) combined.append(" | ");
      combined.append(t);
      ++end_idx;
    }
    if (end_idx == start_idx) {
      combined = pending_cues_[start_idx].text.substr(0, 380);
      end_idx = start_idx + 1;
    }

    const std::string sep = cloud_endpoint_.has_query() ? "&" : "?";
    const GURL req_url(cloud_endpoint_.spec() + sep +
                       "q=" + base::EscapeQueryParamValue(combined, true) +
                       "&langpair=" + cloud_src_lang_ + "%7C" + target_);

    auto req = std::make_unique<network::ResourceRequest>();
    req->url = req_url;
    req->method = "GET";
    req->credentials_mode = network::mojom::CredentialsMode::kOmit;
    req->redirect_mode = network::mojom::RedirectMode::kFollow;
    req->load_flags = net::LOAD_DISABLE_CACHE;
    static constexpr net::NetworkTrafficAnnotationTag cloud_traffic =
        net::DefineNetworkTrafficAnnotation("kr_video_translate_cloud", R"(
          semantics {
            sender: "KRbrowser Video Translator"
            description: "Translates public video captions via authorized MyMemory cloud API."
            trigger: "User explicitly clicks Translate Video."
            data: "Caption text extracted from the active video and target language."
            destination: OTHER
          }
          policy {
            cookies_allowed: NO
            setting: "Configured in KRbrowser Video Translation settings."
            policy_exception_justification: "Explicit user action only."
          })");
    loader_ = network::SimpleURLLoader::Create(std::move(req), cloud_traffic);
    loader_->SetTimeoutDuration(base::Seconds(15));
    auto* profile = Profile::FromBrowserContext(web_contents()->GetBrowserContext());
    auto factory = profile->GetDefaultStoragePartition()->GetURLLoaderFactoryForBrowserProcess();
    loader_->DownloadToString(
        factory.get(),
        base::BindOnce(&KrVideoTranslate::OnCloudBatchReply, weak_.GetWeakPtr(),
                       doc, start_idx, end_idx),
        256 * 1024);
  }

  void OnCloudBatchReply(content::WeakDocumentPtr doc,
                         size_t start_idx,
                         size_t end_idx,
                         std::optional<std::string> body) {
    loader_.reset();
    std::string translated;
    if (body) {
      if (auto parsed = base::JSONReader::Read(*body, base::JSON_PARSE_RFC);
          parsed && parsed->is_dict()) {
        if (const auto* rd = parsed->GetDict().FindDict("responseData")) {
          if (const auto* tt = rd->FindString("translatedText")) {
            translated = *tt;
          }
        }
      }
    }
    const size_t count = end_idx - start_idx;
    if (!translated.empty()) {
      std::vector<std::string> parts;
      size_t pos = 0;
      while (pos <= translated.size()) {
        size_t bar = translated.find('|', pos);
        std::string piece = bar == std::string::npos
            ? translated.substr(pos)
            : translated.substr(pos, bar - pos);
        std::string trimmed(base::TrimWhitespaceASCII(piece, base::TRIM_ALL));
        if (!trimmed.empty()) parts.push_back(std::move(trimmed));
        if (bar == std::string::npos) break;
        pos = bar + 1;
      }
      if (parts.size() == count) {
        for (size_t i = 0; i < count; ++i) {
          base::DictValue row;
          row.Set("start", pending_cues_[start_idx + i].start);
          row.Set("end", pending_cues_[start_idx + i].end);
          row.Set("text", parts[i]);
          translated_subs_.Append(std::move(row));
        }
      } else {
        base::DictValue row;
        row.Set("start", pending_cues_[start_idx].start);
        row.Set("end", pending_cues_[end_idx - 1].end);
        row.Set("text", translated);
        translated_subs_.Append(std::move(row));
      }
    }
    TranslateNextBatch(doc, end_idx);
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
      status_ = ru ? u"Не удалось загрузить аудиодорожку перевода."
                   : u"Failed to download translated audio track.";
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
            base::BindOnce(&KrVideoTranslate::OnAttached, weak_.GetWeakPtr(), doc));
  }

  void OnAttached(content::WeakDocumentPtr doc, base::Value result) {
    const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    if (!web_contents() || doc.AsRenderFrameHostIfValid() != web_contents()->GetPrimaryMainFrame())
      return;
    if (result.is_dict() && result.GetDict().FindBool("active").value_or(false)) {
      active_ = true;
      status_ = ru ? u"Перевод активен · синхронизирован с видео"
                   : u"Translation active · synced with video";
    } else {
      active_ = false;
      status_ = ru ? u"Не удалось подключить перевод к плееру."
                   : u"Could not attach translation to player.";
    }
    callbacks_.Notify();
  }

  bool has_video_ = false;
  bool active_ = false;
  bool cloud_translating_ = false;
  std::string target_ = "ru";
  std::u16string status_;
  int orig_vol_ = 25;
  int trans_vol_ = 100;
  bool show_subs_ = true;
  GURL cloud_endpoint_;
  std::string cloud_src_lang_ = "en";
  std::vector<CaptionCue> pending_cues_;
  base::ListValue translated_subs_;
  base::OneShotTimer timer_;
  std::unique_ptr<network::SimpleURLLoader> loader_;
  std::unique_ptr<AudioBufferConsumer> audio_stream_;
  base::RepeatingClosureList callbacks_;
  base::WeakPtrFactory<KrVideoTranslate> weak_{this};
};
