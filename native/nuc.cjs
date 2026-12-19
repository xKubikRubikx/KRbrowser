const fs=require('fs'),path=require('path'),crypto=require('node:crypto')
const source=require('./nuc.json')
const cert=new crypto.X509Certificate(Buffer.from(source.der,'base64'))
const digest='D26D2D0231B7C39F92CC738512BA54103519E4405D68B5BD703E9788CA8ECF31'
if(cert.fingerprint256!==source.fingerprint||source.fingerprint.replaceAll(':','')!==digest||!cert.ca||!cert.verify(cert.publicKey))throw Error('Unexpected NUC root')
const root=path.join(__dirname,'src')
function before(file,anchor,block){
 const target=path.join(root,file)
 let s=fs.readFileSync(target,'utf8')
 if(s.split(anchor).length!==2)throw Error('Review pinning location '+anchor)
 fs.writeFileSync(target,s.replace(anchor,()=>block+'\n'+anchor))
}
const net='chrome/browser/net/profile_network_context_service.cc'
before(net,'  registry->RegisterDictionaryPref("kr.appearance");','  registry->RegisterListPref("kr.nuc_hosts");')
before(net,'  pref_change_registrar_.Add(prefs::kCACertificates,','  pref_change_registrar_.Add("kr.nuc_hosts", schedule_update_cert_policy);')
before(net,'  // Add trust anchors with constraints outside the cert',`  // Optional per-profile trust with a fixed public certificate. Neither the
  // WebUI nor the preferences may supply certificate bytes. Default is empty.
  if (profile_->IsRegularProfile() && !profile_->IsChild()) {
    auto local = cert_verifier::mojom::CertWithConstraints::New();
    for (const auto& row : prefs->GetList("kr.nuc_hosts")) {
      const auto* host = row.GetIfString();
      if (!host || host->size() > 253 || host->find_first_not_of(
              "abcdefghijklmnopqrstuvwxyz0123456789.-") != std::string::npos ||
          host->starts_with('.') || host->ends_with('.') ||
          host->find("..") != std::string::npos ||
          (!host->ends_with(".ru") && !host->ends_with(".xn--p1ai") &&
           *host != "hdrc.yandex.net")) {
        continue;
      }
      local->permitted_dns_names.push_back(*host);
    }
    if (!local->permitted_dns_names.empty()) {
      auto der = base::Base64Decode(
${source.der.match(/.{1,72}/g).map(v=>'          "'+v+'"').join('\n')});
      if (der) {
        local->certificate = std::move(*der);
        additional_certificates->trust_anchors_with_additional_constraints
            .push_back(std::move(local));
      }
    }
  }
`)
const verify='net/cert/cert_verify_proc_builtin.cc'
before(verify,'DEFINE_CERT_ERROR_ID(kCertValidityTooLong,',`DEFINE_CERT_ERROR_ID(kKrOutsideSelectedHosts,
                     "Profile CA does not apply to this host");`)
before(verify,'      bssl::GeneralNames permitted_names;\n\n      if (!cert_with_constraints.permitted_dns_names.empty()) {',`      // DNS name constraints alone permit subdomains and do not exclude IP
      // addresses. Enforce an additional exact hostname check for this CA.
      static constexpr SHA256HashValue kKrNucRoot = {
${digest.match(/.{16}/g).map(group=>'          '+group.match(/../g).map(v=>'0x'+v).join(', ')+',').join('\n')}
      };
      if (crypto::hash::Sha256(root_cert->der_cert()) == kKrNucRoot) {
        bool allowed = false;
        for (const auto& name : cert_with_constraints.permitted_dns_names) {
          if (name == hostname_) {
            allowed = true;
            break;
          }
        }
        if (!allowed) {
          errors->GetErrorsForCert(0)->AddError(kKrOutsideSelectedHosts);
          return;
        }
      }
`)
