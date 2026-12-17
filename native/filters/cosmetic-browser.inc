// Send the current document token, filtering bit, brightness and contrast.
// The selectors themselves never go through the renderer message channel.
class KrCosmetics final : public content::WebContentsObserver,
                          public content::WebContentsUserData<KrCosmetics> {
 public:
  inline static constexpr int kUserDataKey = 0;
  explicit KrCosmetics(content::WebContents* contents)
      : content::WebContentsObserver(contents),
        content::WebContentsUserData<KrCosmetics>(*contents) {
    auto* profile = Profile::FromBrowserContext(contents->GetBrowserContext());
    if (!profile->IsRegularProfile() && !profile->IsIncognitoProfile()) {
      return;
    }
    registrar_.Init(profile->GetPrefs());
    registrar_.Add(kr_theme::kPref, base::BindRepeating(
        &KrCosmetics::AppearanceChanged, base::Unretained(this)));
    registrar_.Add(network::kr::kRules, base::BindRepeating(
        &KrCosmetics::Refresh, base::Unretained(this)));
    Refresh();
  }
  ~KrCosmetics() override = default;

  void PrimaryPageChanged(content::Page&) override { AppearanceChanged(); }
  void WebContentsDestroyed() override { registrar_.RemoveAll(); }

 private:
  void AppearanceChanged() {
    if (web_contents()) {
      web_contents()->NotifyPreferencesChanged();
      Refresh();
    }
  }
  void Refresh() {
    auto* contents = web_contents();
    if (!contents) {
      return;
    }
    auto* frame = contents->GetPrimaryMainFrame();
    if (!frame || !frame->IsRenderFrameLive() ||
        !frame->GetLastCommittedURL().SchemeIsHTTPOrHTTPS()) {
      return;
    }
    auto* profile = Profile::FromBrowserContext(contents->GetBrowserContext());
    if (!profile->IsRegularProfile() && !profile->IsIncognitoProfile()) {
      return;
    }
    auto settings = network::kr::Parse(
        profile->GetPrefs()->GetString(network::kr::kRules));
    auto host = frame->GetLastCommittedURL().host();
    if (host.ends_with('.')) {
      host.remove_suffix(1);
    }
    mojo::AssociatedRemote<chrome::mojom::ChromeRenderFrame> remote;
    frame->GetRemoteAssociatedInterfaces()->GetInterface(&remote);
    const auto& theme = profile->GetPrefs()->GetDict(kr_theme::kPref);
    remote->SetKrCosmeticFiltering(frame->GetDocumentToken(),
                                   settings && settings->EnabledFor(host),
                                   kr_theme::Brightness(theme),
                                   kr_theme::Contrast(theme));
  }
  PrefChangeRegistrar registrar_;
};

