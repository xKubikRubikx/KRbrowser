  void Protection(int token,Profile* profile) {
    auto* prefs_store=profile->GetPrefs();
    base::DictValue report;
    report.Set("ok",true);
    report.Set("routed",OwnsProxy(prefs_store));
    report.Set("rtc",prefs_store->GetString(prefs::kWebRTCIPHandlingPolicy));
    auto* resolver=SystemNetworkContextManager::GetStubResolverConfigReader();
    if (resolver) {
      auto current=resolver->GetSecureDnsConfiguration(true);
      report.Set("dns",SecureDnsConfig::ModeToString(current.mode()));
    }
    const auto& privacy=prefs_store->GetDict("kr.privacy");
    const int standard=privacy.FindInt("default").value_or(1);
    report.Set("standard",standard);
    using Protected=content_settings::KrDocumentProtection;
    auto* context=Protected::GetForCurrentDocument(web_ui()->GetWebContents()->GetPrimaryMainFrame());
    auto* source=context?context->source.AsRenderFrameHostIfValid():nullptr;
    if (source && source->IsActive() && source->GetBrowserContext()==profile &&
        source->GetLastCommittedURL().SchemeIsHTTPOrHTTPS() &&
        !source->GetLastCommittedOrigin().opaque()) {
      const auto& origin=source->GetLastCommittedOrigin();
      report.Set("site",origin.Serialize());
      auto* original=Protected::GetForCurrentDocument(source);
      if (original && original->applied>=0) report.Set("applied",original->applied);
      auto host=source->GetLastCommittedURL().host();
      if (host.ends_with('.')) host.remove_suffix(1);
      const auto* exceptions=privacy.FindDict("sites");
      report.Set("next",exceptions?exceptions->FindInt(host).value_or(standard):standard);
      auto* permissions=profile->GetPermissionController();
      if (permissions) {
        base::DictValue rows;
        auto record=[&](const char* name,blink::PermissionType type) {
          auto state=permissions->GetPermissionStatusForCurrentDocument(
              content::PermissionDescriptorUtil::CreatePermissionDescriptorForPermissionType(type),source);
          using Status=blink::mojom::PermissionStatus;
          rows.Set(name,state==Status::GRANTED?"allow":state==Status::DENIED?"block":"ask");
        };
        record("camera",blink::PermissionType::VIDEO_CAPTURE);
        record("mic",blink::PermissionType::AUDIO_CAPTURE);
        record("geo",blink::PermissionType::GEOLOCATION);
        record("notifications",blink::PermissionType::NOTIFICATIONS);
        record("clipboard",blink::PermissionType::CLIPBOARD_READ_WRITE);
        report.Set("permissions",std::move(rows));
      }
    }
    Reply(token,std::move(report));
  }

  void CheckAddress(int token,Profile* profile) {
    if (address_loader_) return Reply(token,Error("busy"));
    auto request=std::make_unique<network::ResourceRequest>();
    request->url=GURL("https://api64.ipify.org/");
    request->credentials_mode=network::mojom::CredentialsMode::kOmit;
    request->redirect_mode=network::mojom::RedirectMode::kError;
    request->load_flags=net::LOAD_DISABLE_CACHE;
    constexpr auto traffic=net::DefineNetworkTrafficAnnotation("kr_explicit_ip_check", R"(
      semantics {
        sender: "KRbrowser privacy center"
        description: "Displays the public IP address observed for this connection."
        trigger: "Clicking the dedicated Check via ipify button."
        data: "Network address. No cookies, credentials or visited URLs."
        destination: OTHER
        destination_other: "api64.ipify.org"
      }
      policy {
        cookies_allowed: NO
        setting: "Only after a separate user action. No background checks."
        policy_exception_justification: "Explicit user action only."
      })");
    address_loader_=network::SimpleURLLoader::Create(std::move(request),traffic);
    address_loader_->SetTimeoutDuration(base::Seconds(10));
    auto factory=profile->GetDefaultStoragePartition()->GetURLLoaderFactoryForBrowserProcess();
    address_loader_->DownloadToString(factory.get(),
        base::BindOnce(&KrNetworkHandler::AddressReady,weak_.GetWeakPtr(),token),128);
  }
  void AddressReady(int token,std::optional<std::string> value) {
    address_loader_.reset();
    net::IPAddress ip;
    if (!value || !ip.AssignFromIPLiteral(base::TrimWhitespaceASCII(*value,base::TRIM_ALL)) ||
        !ip.IsPubliclyRoutable()) return Reply(token,Error("unavailable"));
    base::DictValue response;
    response.Set("ok",true);
    response.Set("address",ip.ToString());
    Reply(token,std::move(response));
  }
  std::unique_ptr<network::SimpleURLLoader> address_loader_;
