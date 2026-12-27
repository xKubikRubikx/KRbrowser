  // KR_UPDATE_PUBKEY_DATA
  static constexpr const char* kKrCurrentVersion = "__KR_VERSION__";
  static constexpr const char* kKrDefaultUpdateManifest =
      "https://github.com/xKubikRubikx/KRbrowser/releases/latest/download/update-manifest.json";

  static std::array<int, 3> ParseSemver(std::string_view v) {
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

  static bool ValidUpdateUrl(const std::string& raw) {
    if (raw.empty() || raw.size() > 2048) return false;
    const GURL u(raw);
    if (!u.is_valid() || u.has_username() || u.has_password()) return false;
    return u.SchemeIs("https") ||
           (u.SchemeIs("http") && (u.host() == "127.0.0.1" || u.host() == "localhost"));
  }

  static bool VerifyManifestSignature(const std::string& version,
                                      const std::string& upper_sha256,
                                      const std::string& url,
                                      const std::string& sig_b64) {
    if (sig_b64.empty() || sig_b64.size() > 1024) return false;
    auto sig_bytes = base::Base64Decode(sig_b64);
    if (!sig_bytes || sig_bytes->empty()) return false;
    auto pub = crypto::keypair::PublicKey::FromSubjectPublicKeyInfo(
        base::span<const uint8_t>(kKrUpdatePubKeyDer));
    if (!pub) return false;
    const std::string canonical =
        "KRUPDATE1\n" + version + "\n" + upper_sha256 + "\n" + url;
    return crypto::sign::Verify(
        crypto::sign::ECDSA_SHA256, *pub,
        base::as_byte_span(canonical),
        base::span<const uint8_t>(*sig_bytes));
  }

  void UpdatePrefs(int token, Profile* profile, const base::DictValue& cmd, bool write) {
    auto* prefs = profile->GetPrefs();
    if (!prefs || !prefs->FindPreference("kr.update_manifest"))
      return Reply(token, Error("unavailable"));
    if (write) {
      const auto* url = cmd.FindString("url");
      if (!url || (!url->empty() && !ValidUpdateUrl(*url)))
        return Reply(token, Error("bad-url"));
      prefs->SetString("kr.update_manifest", *url);
    }
    std::string cur_url = prefs->GetString("kr.update_manifest");
    if (cur_url.empty()) cur_url = kKrDefaultUpdateManifest;
    base::DictValue out;
    out.Set("ok", true);
    out.Set("current", kKrCurrentVersion);
    out.Set("chromium", "159.0.8154.107");
    out.Set("sigAlg", "ECDSA-P256-SHA256");
    out.Set("url", cur_url);
    Reply(token, std::move(out));
  }

  void CheckUpdate(int token, Profile* profile) {
    auto* prefs = profile->GetPrefs();
    if (!prefs || !prefs->FindPreference("kr.update_manifest"))
      return Reply(token, Error("unavailable"));
    std::string url = prefs->GetString("kr.update_manifest");
    if (url.empty()) url = kKrDefaultUpdateManifest;
    if (!ValidUpdateUrl(url)) return Reply(token, Error("no-manifest"));
    update_loader_.reset();
    auto req = std::make_unique<network::ResourceRequest>();
    req->url = GURL(url);
    req->method = "GET";
    req->credentials_mode = network::mojom::CredentialsMode::kOmit;
    req->redirect_mode = network::mojom::RedirectMode::kFollow;
    req->load_flags = net::LOAD_DISABLE_CACHE;
    static constexpr net::NetworkTrafficAnnotationTag traffic =
        net::DefineNetworkTrafficAnnotation("kr_update_check", R"(
          semantics {
            sender: "KRbrowser Update Checker"
            description: "Fetches user-configured signed update manifest JSON on explicit click."
            trigger: "User clicks Check for updates."
            data: "None."
            destination: OTHER
          }
          policy {
            cookies_allowed: NO
            setting: "Configured in KRbrowser Updates dialog."
            policy_exception_justification: "Explicit user action only."
          })");
    update_loader_ = network::SimpleURLLoader::Create(std::move(req), traffic);
    update_loader_->SetTimeoutDuration(base::Seconds(15));
    auto factory = profile->GetDefaultStoragePartition()->GetURLLoaderFactoryForBrowserProcess();
    update_loader_->DownloadToString(
        factory.get(),
        base::BindOnce(&KrNetworkHandler::OnUpdateManifest, weak_.GetWeakPtr(), token),
        256 * 1024);
  }

  void OnUpdateManifest(int token, std::optional<std::string> body) {
    update_loader_.reset();
    if (!body) return Reply(token, Error("unreachable"));
    auto parsed = base::JSONReader::Read(*body, base::JSON_PARSE_RFC);
    if (!parsed || !parsed->is_dict()) return Reply(token, Error("bad-manifest"));
    const auto& d = parsed->GetDict();
    const auto* version = d.FindString("version");
    const auto* sha = d.FindString("sha256");
    const auto* dl = d.FindString("url");
    if (!version || version->empty() || version->size() > 32 ||
        !sha || sha->size() != 64 || !dl || !ValidUpdateUrl(*dl))
      return Reply(token, Error("bad-manifest"));
    for (char c : *sha) {
      if (!base::IsHexDigit(c)) return Reply(token, Error("bad-manifest"));
    }
    const std::string upper_sha = base::ToUpperASCII(*sha);
    const auto* signature = d.FindString("signature");
    if (!signature || signature->empty()) {
      return Reply(token, Error("unsigned-manifest"));
    }
    if (!VerifyManifestSignature(*version, upper_sha, *dl, *signature)) {
      return Reply(token, Error("bad-signature"));
    }
    const auto remote_v = ParseSemver(*version);
    const auto local_v = ParseSemver(kKrCurrentVersion);
    const bool available = remote_v > local_v;
    base::DictValue out;
    out.Set("ok", true);
    out.Set("signed", true);
    out.Set("sigAlg", "ECDSA-P256-SHA256");
    out.Set("current", kKrCurrentVersion);
    out.Set("version", *version);
    out.Set("available", available);
    out.Set("sha256", upper_sha);
    out.Set("url", *dl);
    if (const auto* setup = d.FindString("setupUrl"); setup && ValidUpdateUrl(*setup))
      out.Set("setupUrl", *setup);
    if (const auto* notes = d.FindString("notes"); notes && notes->size() <= 4096)
      out.Set("notes", *notes);
    if (const auto* chr = d.FindString("chromium"); chr && chr->size() <= 64)
      out.Set("chromium", *chr);
    Reply(token, std::move(out));
  }
  std::unique_ptr<network::SimpleURLLoader> update_loader_;
