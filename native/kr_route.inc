// Called only for the initial, user-initiated navigation. Never classify a
// redirect, a response, or a subresource as a fresh click.
namespace {
bool IsAccountFlow(const GURL& url) {
  std::string s = base::ToLowerASCII(base::UnescapeBinaryURLComponent(
      std::string(url.path()) + "?" + std::string(url.query()) + "#" + std::string(url.ref())));
  for (const char* part : {"oauth", "callback", "signin", "sign-in", "sign_in",
       "/login", "/log-in", "/logout", "/auth", "/accounts", "/sso", "/saml",
       "/connect", "/verify", "/consent", "/session", "openid", "web_auth",
       "redirect", "return_to=", "returnurl=", "ticket=", "code=", "state=",
       "token=", "token_id=", "client_id=", "response_type=", "nonce=",
       "signature=", "samlresponse=", "password", "passkey", "continue=",
       "download=", "/download/", "attachment=", "magic-link", "tgwebauth"}) {
    if (s.find(part)!=std::string::npos) return true;
  }
  return false;
}

bool SafeWeb(const GURL& u) {
  return u.is_valid() && u.SchemeIsHTTPOrHTTPS() && !u.has_username() &&
         !u.has_password() && !u.host().empty();
}

GURL ServiceLink(const GURL& src, const GURL& home) {
  if (!SafeWeb(home)) return {};
  if (url::Origin::Create(src)==url::Origin::Create(home)) return src;
  if (!src.SchemeIs("https") || !home.SchemeIs("https") ||
      src.has_port() || home.has_port()) return {};
  // Explicit adapters never reuse the destination's host as a suffix match.
  if (home.host()=="discord.com" && src.host()=="discord.gg" &&
      !src.has_query() && !src.has_ref()) {
    std::string_view code=src.path().substr(1);
    if (!code.empty() && code.size()<=64 &&
        code.find_first_not_of("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-")==std::string_view::npos)
      return GURL("https://discord.com/invite/"+std::string(code));
  }
  if (home.host()=="web.whatsapp.com" && src.host()=="wa.me" &&
      !src.has_ref() && (!src.has_query() ||
       (src.query().starts_with("text=") && src.query().find('&')==std::string_view::npos))) {
    std::string_view phone=src.path().substr(1);
    if (phone.size()>=7 && phone.size()<=15 &&
        phone.find_first_not_of("0123456789")==std::string_view::npos)
      return GURL("https://web.whatsapp.com/send?phone="+std::string(phone)+
          (src.has_query()?"&"+std::string(src.query()):""));
  }
  return {};
}

class KrRouteThrottle final : public content::NavigationThrottle {
 public:
  explicit KrRouteThrottle(content::NavigationThrottleRegistry& registry)
      : NavigationThrottle(registry) {}
  const char* GetNameForLogging() override;
  ThrottleCheckResult WillStartRequest() override;
};

const char* KrRouteThrottle::GetNameForLogging() { return "KrDockLink"; }

content::NavigationThrottle::ThrottleCheckResult KrRouteThrottle::WillStartRequest() {
    auto* h=navigation_handle();
    auto* tab=h->GetWebContents();
    if (!tab || tab->IsBeingDestroyed() || !h->HasUserGesture() ||
        !h->IsRendererInitiated() || h->IsFormSubmission() || h->IsPost() ||
        h->WasStartedFromContextMenu() || h->IsHistory() || h->IsSameDocument() ||
        h->IsPageActivation() || h->WasServerRedirect() ||
        !ui::PageTransitionCoreTypeIs(h->GetPageTransition(),ui::PAGE_TRANSITION_LINK) ||
        (h->GetPageTransition() & ui::PAGE_TRANSITION_IS_REDIRECT_MASK) ||
        !h->GetScriptInjectorHost().empty() ||
        !SafeWeb(h->GetURL()) || IsAccountFlow(h->GetURL())) return PROCEED;
#if BUILDFLAG(IS_WIN)
    if (ui::win::IsCtrlPressed() || ui::win::IsShiftPressed() ||
        ui::win::IsAltPressed()) return PROCEED;
#endif
    auto token=h->GetInitiatorFrameToken();
    if (!token) return PROCEED;
    auto* initiator=content::RenderFrameHost::FromFrameToken(
        content::GlobalRenderFrameHostToken(h->GetInitiatorProcessId(),*token));
    if (!initiator || !initiator->IsInPrimaryMainFrame() || !initiator->IsActive() ||
        !SafeWeb(initiator->GetLastCommittedURL()) ||
        IsAccountFlow(initiator->GetLastCommittedURL())) return PROCEED;
    auto* source=content::WebContents::FromRenderFrameHost(initiator);
    if (!source || source->GetBrowserContext()!=tab->GetBrowserContext()) return PROCEED;
    const bool fresh=source!=tab;
    if (fresh && (!tab->GetController().IsInitialNavigation() || tab->HasOpener() ||
                  tab->GetVisibility()!=content::Visibility::VISIBLE)) return PROCEED;
    for (const auto& [view,dock] : DockRegistry()) {
      auto* browser=static_cast<const BrowserView*>(view)->browser();
      if (!browser || browser->GetType()!=BrowserWindowInterface::Type::TYPE_NORMAL) continue;
      auto* tabs=browser->GetTabStripModel();
      if (tabs->GetActiveWebContents()!=tab ||
          tabs->GetIndexOfWebContents(source)==TabStripModel::kNoTab) continue;
      if (!dock->RouteLink(h)) return PROCEED;
      if (fresh) {
        base::SingleThreadTaskRunner::GetCurrentDefault()->PostTask(
          FROM_HERE,base::BindOnce([](base::WeakPtr<content::WebContents> wc) {
            if (wc && !wc->IsBeingDestroyed() && wc->GetController().IsInitialNavigation()
                && !wc->GetController().GetPendingEntry()) wc->ClosePage();
          },tab->GetWeakPtr()));
      }
      return CANCEL_AND_IGNORE;
    }
    return PROCEED;
}

bool KrDockView::RouteLink(content::NavigationHandle* h) {
  auto* prefs=browser_view_->GetProfile()->GetPrefs();
  if (!prefs || !prefs->GetBoolean("kr.dock.route_links") ||
      (!enabled_ && !prefs->IsUserModifiablePreference(kPrefEnabled))) return false;
  std::string id;
  GURL target;
  int best=-1;
  for (const auto& app : apps_) {
    const GURL home(app.url);
    auto dest=ServiceLink(h->GetURL(),home);
    if (!dest.is_valid() || !hosts_.contains(app.id)) continue;
    // Prefer a matching path component for two apps sharing an origin.
    const auto path=home.path();
    bool prefix=dest.path().starts_with(path) &&
        (path.ends_with("/") || dest.path().size()==path.size() || dest.path()[path.size()]=='/');
    int score=(dest==h->GetURL()?1000000:0)+(prefix?static_cast<int>(std::min<size_t>(path.size(),999999)):0);
    if (score>best) { id=app.id; target=dest; best=score; }
    else if (score==best) id.clear();
  }
  if (id.empty()) return false;
  auto params=content::OpenURLParams::FromNavigationHandle(h);
  params.url=target;
  params.frame_tree_node_id=content::FrameTreeNodeId();
  if (target!=h->GetURL()) params.referrer=content::Referrer();
  OpenApp(id,false);
  auto it=hosts_.find(id);
  if (it==hosts_.end() || active_app_id_!=id) return false;
  auto* wc=it->second->EnsureLoaded(false);
  if (!wc) return false;
  if (wc->GetVisibleURL()==target) return true;
  content::NavigationController::LoadURLParams load(params);
  load.override_user_agent=it->second->config().mobile ?
      content::NavigationController::UA_OVERRIDE_TRUE : content::NavigationController::UA_OVERRIDE_FALSE;
  return !!wc->GetController().LoadURLWithParams(load);
}
}  // namespace

void RegisterLinkRouting(content::NavigationThrottleRegistry& registry) {
  auto& h=registry.GetNavigationHandle();
  if (!h.IsInPrimaryMainFrame() || !h.IsRendererInitiated() ||
      !h.HasUserGesture() || !h.GetURL().SchemeIsHTTPOrHTTPS()) return;
  auto* profile=Profile::FromBrowserContext(h.GetWebContents()->GetBrowserContext());
  if (!profile || profile->IsOffTheRecord() || profile->IsGuestSession()) return;
  auto* prefs=profile->GetPrefs();
  if (prefs && prefs->GetBoolean("kr.dock.route_links") &&
      !prefs->GetList(kPrefApps).empty())
    registry.AddThrottle(std::make_unique<KrRouteThrottle>(registry));
}
