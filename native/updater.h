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

  static bool VerifySignedPayload(const std::string& canonical,
                                  const std::string& sig_b64) {
    if (sig_b64.empty() || sig_b64.size() > 1024) return false;
    auto sig_bytes = base::Base64Decode(sig_b64);
    if (!sig_bytes || sig_bytes->empty()) return false;
    auto pub = crypto::keypair::PublicKey::FromSubjectPublicKeyInfo(
        base::span<const uint8_t>(kKrUpdatePubKeyDer));
    if (!pub) return false;
    return crypto::sign::Verify(
        crypto::sign::ECDSA_SHA256, *pub,
        base::as_byte_span(canonical),
        base::span<const uint8_t>(*sig_bytes));
  }

  static bool VerifyManifestSignature(const std::string& version,
                                      const std::string& upper_sha256,
                                      const std::string& url,
                                      const std::string& sig_b64) {
    return VerifySignedPayload(
        "KRUPDATE1\n" + version + "\n" + upper_sha256 + "\n" + url, sig_b64);
  }

  static bool VerifySetupSignature(const std::string& version,
                                   const std::string& upper_setup_sha256,
                                   const std::string& setup_url,
                                   const std::string& sig_b64) {
    return VerifySignedPayload(
        "KRSETUP1\n" + version + "\n" + upper_setup_sha256 + "\n" + setup_url,
        sig_b64);
  }

  static bool IsHex64(const std::string& s) {
    if (s.size() != 64) return false;
    for (char c : s) {
      if (!base::IsHexDigit(c)) return false;
    }
    return true;
  }

  void UpdatePrefs(int token, Profile* profile, const base::DictValue& cmd, bool write) {
    auto* prefs = profile->GetPrefs();
    if (!prefs || !prefs->FindPreference("kr.update_manifest"))
      return Reply(token, Error("unavailable"));
    if (write) {
      if (const auto* url = cmd.FindString("url")) {
        if (!url->empty() && !ValidUpdateUrl(*url))
          return Reply(token, Error("bad-url"));
        prefs->SetString("kr.update_manifest", *url);
      }
      if (auto ac = cmd.FindBool("autoCheck");
          ac && prefs->FindPreference("kr.update_auto_check")) {
        prefs->SetBoolean("kr.update_auto_check", *ac);
      }
    }
    std::string cur_url = prefs->GetString("kr.update_manifest");
    if (cur_url.empty()) cur_url = kKrDefaultUpdateManifest;
    const bool auto_check = prefs->FindPreference("kr.update_auto_check")
                                ? prefs->GetBoolean("kr.update_auto_check")
                                : true;
    std::string avail_ver = prefs->FindPreference("kr.update_available_version")
                                ? prefs->GetString("kr.update_available_version")
                                : std::string();
    std::string avail_url = prefs->FindPreference("kr.update_available_url")
                                ? prefs->GetString("kr.update_available_url")
                                : std::string();
    if (!avail_ver.empty() &&
        !(ParseSemver(avail_ver) > ParseSemver(kKrCurrentVersion))) {
      avail_ver.clear();
      avail_url.clear();
      if (prefs->FindPreference("kr.update_available_version"))
        prefs->SetString("kr.update_available_version", "");
      if (prefs->FindPreference("kr.update_available_url"))
        prefs->SetString("kr.update_available_url", "");
    }
    base::DictValue out;
    out.Set("ok", true);
    out.Set("current", kKrCurrentVersion);
    out.Set("chromium", "159.0.8154.107");
    out.Set("sigAlg", "ECDSA-P256-SHA256");
    out.Set("url", cur_url);
    out.Set("autoCheck", auto_check);
    out.Set("availableVersion", avail_ver);
    out.Set("availableUrl", avail_url);
    out.Set("canAutoInstall", !verified_setup_url_.empty() &&
                                  !verified_setup_sha256_.empty() &&
                                  ParseSemver(verified_setup_ver_) > ParseSemver(kKrCurrentVersion));
    Reply(token, std::move(out));
  }

  void CheckUpdate(int token, Profile* profile, bool auto_check = false) {
    auto* prefs = profile->GetPrefs();
    if (!prefs || !prefs->FindPreference("kr.update_manifest"))
      return Reply(token, Error("unavailable"));
    if (auto_check) {
      const bool enabled = prefs->FindPreference("kr.update_auto_check")
                               ? prefs->GetBoolean("kr.update_auto_check")
                               : true;
      if (!enabled) {
        base::DictValue out;
        out.Set("ok", true);
        out.Set("skipped", true);
        out.Set("available", false);
        return Reply(token, std::move(out));
      }
      const double now_s = base::Time::Now().InSecondsFSinceUnixEpoch();
      const double last_s = prefs->FindPreference("kr.update_last_check")
                                ? prefs->GetDouble("kr.update_last_check")
                                : 0.0;
      if (last_s > 0.0 && (now_s - last_s) < 6.0 * 3600.0) {
        std::string cached_ver = prefs->FindPreference("kr.update_available_version")
                                     ? prefs->GetString("kr.update_available_version")
                                     : std::string();
        std::string cached_url = prefs->FindPreference("kr.update_available_url")
                                     ? prefs->GetString("kr.update_available_url")
                                     : std::string();
        const bool avail = !cached_ver.empty() &&
                           (ParseSemver(cached_ver) > ParseSemver(kKrCurrentVersion));
        base::DictValue out;
        out.Set("ok", true);
        out.Set("cached", true);
        out.Set("current", kKrCurrentVersion);
        out.Set("available", avail);
        if (avail) {
          out.Set("version", cached_ver);
          if (!cached_url.empty()) out.Set("setupUrl", cached_url);
        }
        return Reply(token, std::move(out));
      }
    }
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
            description: "Fetches signed update manifest JSON to notify users of new signed KRbrowser releases."
            trigger: "Explicit click or throttled 6-hour check when enabled."
            data: "None."
            destination: OTHER
          }
          policy {
            cookies_allowed: NO
            setting: "Toggleable in KRbrowser Control Center -> About."
            policy_exception_justification: "Signed manifest check with user toggle."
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
    const bool start_install = (pending_install_token_ == token);
    if (start_install) pending_install_token_ = 0;
    if (!body) return Reply(token, Error("unreachable"));
    auto parsed = base::JSONReader::Read(*body, base::JSON_PARSE_RFC);
    if (!parsed || !parsed->is_dict()) return Reply(token, Error("bad-manifest"));
    const auto& d = parsed->GetDict();
    const auto* version = d.FindString("version");
    const auto* sha = d.FindString("sha256");
    const auto* dl = d.FindString("url");
    if (!version || version->empty() || version->size() > 32 ||
        !sha || !IsHex64(*sha) || !dl || !ValidUpdateUrl(*dl))
      return Reply(token, Error("bad-manifest"));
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
    const auto* setup = d.FindString("setupUrl");
    const auto* setup_sha = d.FindString("setupSha256");
    const auto* setup_sig = d.FindString("setupSignature");
    bool setup_signed = false;
    verified_setup_ver_.clear();
    verified_setup_url_.clear();
    verified_setup_sha256_.clear();
    if (available && setup && ValidUpdateUrl(*setup) && setup_sha &&
        IsHex64(*setup_sha) && setup_sig && !setup_sig->empty()) {
      const std::string upper_setup_sha = base::ToUpperASCII(*setup_sha);
      if (VerifySetupSignature(*version, upper_setup_sha, *setup, *setup_sig)) {
        setup_signed = true;
        verified_setup_ver_ = *version;
        verified_setup_url_ = *setup;
        verified_setup_sha256_ = upper_setup_sha;
      }
    }
    const std::string best_url =
        (setup && ValidUpdateUrl(*setup)) ? *setup : *dl;
    if (auto* profile = Profile::FromWebUI(web_ui()); profile && profile->GetPrefs()) {
      auto* prefs = profile->GetPrefs();
      if (prefs->FindPreference("kr.update_last_check"))
        prefs->SetDouble("kr.update_last_check",
                         base::Time::Now().InSecondsFSinceUnixEpoch());
      if (prefs->FindPreference("kr.update_available_version"))
        prefs->SetString("kr.update_available_version",
                         available ? *version : std::string());
      if (prefs->FindPreference("kr.update_available_url"))
        prefs->SetString("kr.update_available_url",
                         available ? best_url : std::string());
    }
    if (start_install) {
      if (!available) return Reply(token, Error("up-to-date"));
      if (!setup_signed) return Reply(token, Error("unsigned-setup"));
      auto* profile = Profile::FromWebUI(web_ui());
      if (!profile) return Reply(token, Error("unavailable"));
      StartSetupDownload(token, profile);
      return;
    }
    base::DictValue out;
    out.Set("ok", true);
    out.Set("signed", true);
    out.Set("setupSigned", setup_signed);
    out.Set("sigAlg", "ECDSA-P256-SHA256");
    out.Set("current", kKrCurrentVersion);
    out.Set("version", *version);
    out.Set("available", available);
    out.Set("sha256", upper_sha);
    out.Set("url", *dl);
    if (setup && ValidUpdateUrl(*setup))
      out.Set("setupUrl", *setup);
    if (const auto* notes = d.FindString("notes"); notes && notes->size() <= 4096)
      out.Set("notes", *notes);
    if (const auto* chr = d.FindString("chromium"); chr && chr->size() <= 64)
      out.Set("chromium", *chr);
    Reply(token, std::move(out));
  }

  void InstallUpdate(int token, Profile* profile) {
    if (update_file_loader_) return Reply(token, Error("busy"));
    if (!verified_setup_url_.empty() && !verified_setup_sha256_.empty() &&
        ParseSemver(verified_setup_ver_) > ParseSemver(kKrCurrentVersion)) {
      StartSetupDownload(token, profile);
      return;
    }
    pending_install_token_ = token;
    CheckUpdate(token, profile, false);
  }

  void StartSetupDownload(int token, Profile* profile) {
    base::FilePath temp_dir;
    if (!base::GetTempDir(&temp_dir)) return Reply(token, Error("io-error"));
    const std::string fname =
        "KRbrowser-Setup-" + verified_setup_ver_ + "-" +
        base::Uuid::GenerateRandomV4().AsLowercaseString().substr(0, 8) + ".exe";
    const base::FilePath dest = temp_dir.AppendASCII(fname);
    auto req = std::make_unique<network::ResourceRequest>();
    req->url = GURL(verified_setup_url_);
    req->method = "GET";
    req->credentials_mode = network::mojom::CredentialsMode::kOmit;
    req->redirect_mode = network::mojom::RedirectMode::kFollow;
    req->load_flags = net::LOAD_DISABLE_CACHE;
    static constexpr net::NetworkTrafficAnnotationTag traffic =
        net::DefineNetworkTrafficAnnotation("kr_update_download", R"(
          semantics {
            sender: "KRbrowser 1-Click Updater"
            description: "Downloads ECDSA-signed KRbrowser installer after explicit user click."
            trigger: "User clicks Update and restart."
            data: "None."
            destination: OTHER
          }
          policy {
            cookies_allowed: NO
            setting: "Explicit user button click in Control Center -> About."
            policy_exception_justification: "Explicit user action only."
          })");
    update_file_loader_ = network::SimpleURLLoader::Create(std::move(req), traffic);
    update_file_loader_->SetTimeoutDuration(base::Minutes(10));
    update_file_loader_->SetOnDownloadProgressCallback(
        base::BindRepeating(&KrNetworkHandler::OnSetupProgress, weak_.GetWeakPtr()));
    auto factory = profile->GetDefaultStoragePartition()->GetURLLoaderFactoryForBrowserProcess();
    update_file_loader_->DownloadToFile(
        factory.get(),
        base::BindOnce(&KrNetworkHandler::OnSetupDownloaded, weak_.GetWeakPtr(),
                       token, verified_setup_ver_, verified_setup_sha256_),
        dest);
  }

  void OnSetupProgress(uint64_t current) {
    if (!web_ui() || !web_ui()->CanCallJavascript()) return;
    int64_t total = -1;
    if (update_file_loader_ && update_file_loader_->ResponseInfo()) {
      total = update_file_loader_->ResponseInfo()->content_length;
    }
    const double cur_mb = static_cast<double>(current) / (1024.0 * 1024.0);
    const double tot_mb = total > 0 ? static_cast<double>(total) / (1024.0 * 1024.0) : 0.0;
    const int pct = (total > 0)
                        ? static_cast<int>(std::min<uint64_t>(100, (current * 100) / static_cast<uint64_t>(total)))
                        : -1;
    web_ui()->CallJavascriptFunctionUnsafe(
        "krUpdateProgress", base::Value(pct), base::Value(cur_mb), base::Value(tot_mb));
  }

  static bool VerifyFileSha256(const base::FilePath& path,
                               const std::string& expected_upper_hex) {
    base::File file(path, base::File::FLAG_OPEN | base::File::FLAG_READ);
    if (!file.IsValid()) return false;
    std::array<uint8_t, crypto::hash::kSha256Size> digest{};
    if (!crypto::hash::HashFile(crypto::hash::kSha256, &file, digest)) return false;
    return base::HexEncode(digest) == expected_upper_hex;
  }

  void OnSetupDownloaded(int token,
                         std::string version,
                         std::string expected_sha256,
                         base::FilePath path) {
    update_file_loader_.reset();
    if (path.empty()) return Reply(token, Error("download-failed"));
    if (web_ui() && web_ui()->CanCallJavascript()) {
      web_ui()->CallJavascriptFunctionUnsafe(
          "krUpdateProgress", base::Value(101), base::Value(0.0), base::Value(0.0));
    }
    base::ThreadPool::PostTaskAndReplyWithResult(
        FROM_HERE, {base::MayBlock(), base::TaskPriority::USER_VISIBLE},
        base::BindOnce(&KrNetworkHandler::VerifyFileSha256, path, expected_sha256),
        base::BindOnce(&KrNetworkHandler::OnSetupVerified, weak_.GetWeakPtr(),
                       token, std::move(version), path));
  }

  void OnSetupVerified(int token,
                       std::string version,
                       base::FilePath path,
                       bool valid_sha) {
    if (!valid_sha) {
      base::ThreadPool::PostTask(
          FROM_HERE, {base::MayBlock()},
          base::BindOnce([](base::FilePath p) { base::DeleteFile(p); }, path));
      return Reply(token, Error("bad-sha256"));
    }
    base::FilePath exe_dir;
    base::FilePath install_dir;
    bool use_silent = false;
    if (base::PathService::Get(base::DIR_EXE, &exe_dir)) {
      base::FilePath parent = exe_dir.DirName();
      base::win::RegKey key(HKEY_CURRENT_USER,
                            L"Software\\Kubik Rubik\\KRbrowser", KEY_READ);
      std::wstring saved;
      if (key.Valid() && key.ReadValue(L"InstallFolder", &saved) == ERROR_SUCCESS &&
          !saved.empty()) {
        base::FilePath saved_fp = base::FilePath(saved).StripTrailingSeparators();
        if (base::FilePath::CompareEqualIgnoreCase(
                parent.StripTrailingSeparators().value(), saved_fp.value())) {
          install_dir = saved_fp;
          use_silent = true;
        }
      }
    }
    base::CommandLine cmd(path);
    if (use_silent && !install_dir.empty()) {
      cmd.AppendArg("--silent-update");
      cmd.AppendArg("--relaunch");
      cmd.AppendArg("--install-dir");
      cmd.AppendArgPath(install_dir);
    }
    base::LaunchOptions opts;
    base::Process proc = base::LaunchProcess(cmd, opts);
    if (!proc.IsValid()) {
      return Reply(token, Error("launch-failed"));
    }
    base::DictValue out;
    out.Set("ok", true);
    out.Set("version", version);
    out.Set("silent", use_silent);
    out.Set("stage", use_silent ? "restarting" : "installer-opened");
    Reply(token, std::move(out));
    if (use_silent) {
      base::SequencedTaskRunner::GetCurrentDefault()->PostDelayedTask(
          FROM_HERE, base::BindOnce(&chrome::AttemptUserExit),
          base::Milliseconds(350));
    }
  }

  std::unique_ptr<network::SimpleURLLoader> update_loader_;
  std::unique_ptr<network::SimpleURLLoader> update_file_loader_;
  int pending_install_token_ = 0;
  std::string verified_setup_ver_;
  std::string verified_setup_url_;
  std::string verified_setup_sha256_;
