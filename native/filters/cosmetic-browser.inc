// This observer carries only an enable bit and the destination document token.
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
    registrar_.Add(network::kr::kRules, base::BindRepeating(
        &KrCosmetics::Refresh, base::Unretained(this)));
    Refresh();
  }
  ~KrCosmetics() override = default;

  void PrimaryPageChanged(content::Page&) override { Refresh(); }
  void WebContentsDestroyed() override { registrar_.RemoveAll(); }

 private:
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
    remote->SetKrCosmeticFiltering(frame->GetDocumentToken(),
                                   settings && settings->EnabledFor(host));
  }
  PrefChangeRegistrar registrar_;
};

