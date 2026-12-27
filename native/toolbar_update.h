// KRbrowser Native Toolbar Blinking Update Pill + Background 30-min Signed Checker + Temp Cleanup
namespace {

// KR_TB_UPDATE_PUBKEY_DATA
static constexpr const char* kKrTbCurrentVersion = "__KR_VERSION__";
static constexpr const char* kKrTbDefaultManifest =
    "https://github.com/xKubikRubikx/KRbrowser/releases/latest/download/update-manifest.json";

std::array<int, 3> KrTbParseSemver(std::string_view v) {
  std::array<int, 3> out{0, 0, 0};
  size_t pos = 0;
  for (int i = 0; i < 3 && pos < v.size(); ++i) {
    size_t end = pos;
    while (end < v.size() && v[end] >= '0' && v[end] <= '9') ++end;
    if (end == pos) break;
    int n = 0;
    base::StringToInt(v.substr(pos, end - pos), &n);
    out[i] = n;
    if (end >= v.size() || v[end] != '.') break;
    pos = end + 1;
  }
  return out;
}

bool KrTbValidUrl(const std::string& raw) {
  if (raw.empty() || raw.size() > 2048) return false;
  const GURL u(raw);
  if (!u.is_valid() || u.has_username() || u.has_password()) return false;
  return u.SchemeIs("https") ||
         (u.SchemeIs("http") && (u.host() == "127.0.0.1" || u.host() == "localhost"));
}

bool KrTbVerifyManifestSig(const std::string& version,
                           const std::string& upper_sha256,
                           const std::string& url,
                           const std::string& sig_b64) {
  if (sig_b64.empty() || sig_b64.size() > 1024) return false;
  auto sig_bytes = base::Base64Decode(sig_b64);
  if (!sig_bytes || sig_bytes->empty()) return false;
  auto pub = crypto::keypair::PublicKey::FromSubjectPublicKeyInfo(
      base::span<const uint8_t>(kKrTbUpdatePubKeyDer));
  if (!pub) return false;
  const std::string canonical =
      "KRUPDATE1\n" + version + "\n" + upper_sha256 + "\n" + url;
  return crypto::sign::Verify(
      crypto::sign::ECDSA_SHA256, *pub,
      base::as_byte_span(canonical),
      base::span<const uint8_t>(*sig_bytes));
}

void KrCleanupOldUpdateTempFiles() {
  base::FilePath temp_dir;
  if (!base::GetTempDir(&temp_dir)) return;
  base::FileEnumerator files(temp_dir, false, base::FileEnumerator::FILES,
                             FILE_PATH_LITERAL("KRbrowser-Setup-*.exe"));
  for (base::FilePath p = files.Next(); !p.empty(); p = files.Next()) {
    base::DeleteFile(p);
  }
  base::FileEnumerator dirs(temp_dir, false, base::FileEnumerator::DIRECTORIES,
                            FILE_PATH_LITERAL("KRbrowser-Upd-*"));
  for (base::FilePath d = dirs.Next(); !d.empty(); d = dirs.Next()) {
    base::DeletePathRecursively(d);
  }
}

class KrUpdatePillButton final : public views::LabelButton {
  METADATA_HEADER(KrUpdatePillButton, views::LabelButton)
 public:
  explicit KrUpdatePillButton(BrowserWindowInterface* browser)
      : views::LabelButton(
            base::BindRepeating(&KrUpdatePillButton::OnClicked,
                                base::Unretained(this)),
            u""),
        browser_(browser) {
    SetMinSize(gfx::Size(86, 30));
    SetHorizontalAlignment(gfx::ALIGN_CENTER);
    SetVisible(false);

    if (browser_ && browser_->GetProfile() && browser_->GetProfile()->GetPrefs()) {
      auto* prefs = browser_->GetProfile()->GetPrefs();
      prefs_.Init(prefs);
      if (prefs->FindPreference("kr.update_available_version")) {
        prefs_.Add("kr.update_available_version",
                   base::BindRepeating(&KrUpdatePillButton::SyncState,
                                       weak_.GetWeakPtr()));
      }
      if (prefs->FindPreference("kr.update_auto_check")) {
        prefs_.Add("kr.update_auto_check",
                   base::BindRepeating(&KrUpdatePillButton::OnAutoPrefChanged,
                                       weak_.GetWeakPtr()));
      }
      SyncState();

      // Clean up previous update temp installers once per browser process
      static bool s_cleaned = false;
      if (!s_cleaned) {
        s_cleaned = true;
        base::ThreadPool::PostDelayedTask(
            FROM_HERE, {base::MayBlock(), base::TaskPriority::BEST_EFFORT},
            base::BindOnce(&KrCleanupOldUpdateTempFiles),
            base::Seconds(4));
      }

      // Quiet signed check 8s after launch and every 15 minutes across all sites
      startup_timer_.Start(
          FROM_HERE, base::Seconds(8),
          base::BindOnce(&KrUpdatePillButton::MaybeCheckNow, weak_.GetWeakPtr(), true));
      periodic_timer_.Start(
          FROM_HERE, base::Minutes(15),
          base::BindRepeating(&KrUpdatePillButton::MaybeCheckNow, weak_.GetWeakPtr(), false));
    }
  }

  ~KrUpdatePillButton() override {
    pulse_timer_.Stop();
    startup_timer_.Stop();
    periodic_timer_.Stop();
    loader_.reset();
  }

 private:
  void OnClicked() {
    if (!browser_) return;
    if (auto* cur = browser_->GetTabStripModel()->GetActiveWebContents()) {
      if (cur->GetPrimaryMainFrame()->GetLastCommittedOrigin().IsSameOriginWith(
              url::Origin::Create(GURL(chrome::kChromeUINewTabPageThirdPartyURL)))) {
        if (auto* ui = cur->GetWebUI(); ui && ui->CanCallJavascript()) {
          ui->CallJavascriptFunctionUnsafe("krOpenPanel", base::Value(9));
          return;
        }
      }
    }
    chrome::AddAndReturnTabAt(
        browser_, GURL("chrome://new-tab-page-third-party/#kr-about"), -1, true);
  }

  void OnAutoPrefChanged() {
    MaybeCheckNow(true);
  }

  void ApplyPulseVisual() {
    if (!GetVisible()) return;
    if (pulse_bright_) {
      SetEnabledTextColors(SkColorSetRGB(7, 14, 24));
      SetBackground(views::CreateRoundedRectBackground(
          SkColorSetARGB(235, 118, 214, 255), 14));
    } else {
      SetEnabledTextColors(SkColorSetRGB(224, 245, 255));
      SetBackground(views::CreateRoundedRectBackground(
          SkColorSetARGB(78, 91, 182, 245), 14));
    }
    SchedulePaint();
  }

  void OnPulseTick() {
    pulse_bright_ = !pulse_bright_;
    ApplyPulseVisual();
  }

  void SyncState() {
    if (!browser_ || !browser_->GetProfile() || !browser_->GetProfile()->GetPrefs()) return;
    auto* prefs = browser_->GetProfile()->GetPrefs();
    std::string avail;
    if (prefs->FindPreference("kr.update_available_version")) {
      avail = prefs->GetString("kr.update_available_version");
    }
    const bool show = !avail.empty() &&
                      (KrTbParseSemver(avail) > KrTbParseSemver(kKrTbCurrentVersion));
    const bool ru = base::i18n::GetConfiguredLocale().starts_with("ru");
    if (show) {
      SetText(ru ? u"↑ Обнова" : u"↑ Update");
      const std::u16string v16 = base::UTF8ToUTF16(avail);
      SetTooltipText(ru ? (u"Доступно обновление KRbrowser " + v16 + u" — нажми, чтобы обновить")
                        : (u"KRbrowser " + v16 + u" is available — click to update"));
      SetVisible(true);
      ApplyPulseVisual();
      if (!pulse_timer_.IsRunning()) {
        pulse_timer_.Start(
            FROM_HERE, base::Milliseconds(700),
            base::BindRepeating(&KrUpdatePillButton::OnPulseTick, weak_.GetWeakPtr()));
      }
    } else {
      pulse_timer_.Stop();
      SetVisible(false);
    }
    if (parent()) parent()->InvalidateLayout();
  }

  void MaybeCheckNow(bool is_startup) {
    if (loader_ || !browser_ || !browser_->GetProfile() ||
        !browser_->GetProfile()->GetPrefs()) return;
    auto* prefs = browser_->GetProfile()->GetPrefs();
    if (prefs->FindPreference("kr.update_auto_check") &&
        !prefs->GetBoolean("kr.update_auto_check")) {
      return;
    }
    const double now_s = base::Time::Now().InSecondsFSinceUnixEpoch();
    const double last_s = prefs->FindPreference("kr.update_last_check")
                              ? prefs->GetDouble("kr.update_last_check")
                              : 0.0;
    // Dedupe window strictly shorter than the 15-min periodic timer (14 min) so a
    // startup check at T+8s never causes the periodic tick at T+15m to be skipped.
    // On fresh browser startup, re-check if last check was more than 3 minutes ago.
    const double min_gap_s = is_startup ? (3.0 * 60.0) : (14.0 * 60.0);
    if (last_s > 0.0 && (now_s - last_s) < min_gap_s) {
      SyncState();
      return;
    }
    std::string url = prefs->FindPreference("kr.update_manifest")
                          ? prefs->GetString("kr.update_manifest")
                          : std::string();
    if (url.empty()) url = kKrTbDefaultManifest;
    if (!KrTbValidUrl(url)) return;

    auto req = std::make_unique<network::ResourceRequest>();
    req->url = GURL(url);
    req->method = "GET";
    req->credentials_mode = network::mojom::CredentialsMode::kOmit;
    req->redirect_mode = network::mojom::RedirectMode::kFollow;
    req->load_flags = net::LOAD_DISABLE_CACHE;
    static constexpr net::NetworkTrafficAnnotationTag traffic =
        net::DefineNetworkTrafficAnnotation("kr_toolbar_update_check", R"(
          semantics {
            sender: "KRbrowser Background Signed Update Checker"
            description: "Checks ECDSA P-256 signed GitHub Releases manifest every 30 minutes."
            trigger: "Browser startup and 30-minute interval when enabled."
            data: "None."
            destination: OTHER
          }
          policy {
            cookies_allowed: NO
            setting: "Toggleable in KRbrowser Control Center -> About."
            policy_exception_justification: "Signed manifest check with user toggle."
          })");
    loader_ = network::SimpleURLLoader::Create(std::move(req), traffic);
    loader_->SetTimeoutDuration(base::Seconds(15));
    auto factory = browser_->GetProfile()->GetDefaultStoragePartition()
                       ->GetURLLoaderFactoryForBrowserProcess();
    loader_->DownloadToString(
        factory.get(),
        base::BindOnce(&KrUpdatePillButton::OnManifest, weak_.GetWeakPtr()),
        256 * 1024);
  }

  void OnManifest(std::optional<std::string> body) {
    loader_.reset();
    if (!body || !browser_ || !browser_->GetProfile() ||
        !browser_->GetProfile()->GetPrefs()) return;
    auto parsed = base::JSONReader::Read(*body, base::JSON_PARSE_RFC);
    if (!parsed || !parsed->is_dict()) return;
    const auto& d = parsed->GetDict();
    const auto* version = d.FindString("version");
    const auto* sha = d.FindString("sha256");
    const auto* dl = d.FindString("url");
    const auto* sig = d.FindString("signature");
    if (!version || version->empty() || version->size() > 32 ||
        !sha || sha->size() != 64 || !dl || !KrTbValidUrl(*dl) ||
        !sig || sig->empty()) {
      return;
    }
    for (char c : *sha) {
      if (!base::IsHexDigit(c)) return;
    }
    const std::string upper_sha = base::ToUpperASCII(*sha);
    if (!KrTbVerifyManifestSig(*version, upper_sha, *dl, *sig)) return;

    const bool available =
        KrTbParseSemver(*version) > KrTbParseSemver(kKrTbCurrentVersion);
    const auto* setup = d.FindString("setupUrl");
    const std::string best_url =
        (setup && KrTbValidUrl(*setup)) ? *setup : *dl;
    auto* prefs = browser_->GetProfile()->GetPrefs();
    if (prefs->FindPreference("kr.update_last_check")) {
      prefs->SetDouble("kr.update_last_check",
                       base::Time::Now().InSecondsFSinceUnixEpoch());
    }
    if (prefs->FindPreference("kr.update_available_version")) {
      prefs->SetString("kr.update_available_version",
                       available ? *version : std::string());
    }
    if (prefs->FindPreference("kr.update_available_url")) {
      prefs->SetString("kr.update_available_url",
                       available ? best_url : std::string());
    }
    SyncState();
  }

  raw_ptr<BrowserWindowInterface> browser_;
  PrefChangeRegistrar prefs_;
  base::OneShotTimer startup_timer_;
  base::RepeatingTimer periodic_timer_;
  base::RepeatingTimer pulse_timer_;
  bool pulse_bright_ = true;
  std::unique_ptr<network::SimpleURLLoader> loader_;
  base::WeakPtrFactory<KrUpdatePillButton> weak_{this};
};

BEGIN_METADATA(KrUpdatePillButton)
END_METADATA

}  // namespace
