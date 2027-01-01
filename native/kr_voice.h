#include "services/network/public/mojom/url_response_head.mojom.h"
#include "crypto/hmac.h"
#include "net/http/http_util.h"
#include "ui/gfx/image/canvas_image_source.h"
#include "net/http/http_response_headers.h"
// KR_VOICE_CLASS
class KrVoiceGlyph final : public gfx::CanvasImageSource {
 public:
  explicit KrVoiceGlyph(SkColor ink) : CanvasImageSource(gfx::Size(39,20)), ink_(ink) {}
  void Draw(gfx::Canvas* c) override {
    cc::PaintFlags pen;
    pen.setColor(ink_);
    pen.setAntiAlias(true);
    pen.setStrokeCap(cc::PaintFlags::kRound_Cap);
    pen.setStrokeWidth(1.85f);
    float x=1.5f;
    for(int h : {4,10,15,8,4}) {
      c->DrawLine(gfx::PointF(x,10-h*.5f),gfx::PointF(x,10+h*.5f),pen);
      x+=4;
    }
    pen.setStrokeWidth(1.55f);
    c->DrawLine(gfx::PointF(27,8.5f),gfx::PointF(30.5f,12),pen);
    c->DrawLine(gfx::PointF(30.5f,12),gfx::PointF(34,8.5f),pen);
  }
 private:
  SkColor ink_;
};

// Per-document client. No listening port or external process. Same network
// context as the current profile, including its proxy / disconnect policy.
class KrVoiceTransport {
 public:
  using Done = base::OnceCallback<void(std::string,int)>;
  static constexpr std::string_view kClient = "KR_VOICE_CLIENT";
  static constexpr std::string_view kVersion = "KR_VOICE_VERSION";
  void Cancel() {
    retry_.Stop();
    loader_.reset();
    done_.Reset();
  }
  void Begin(content::WebContents* tab, std::string url, double seconds,
             std::string language, Done done) {
    Cancel();
    done_=std::move(done);
    factory_=tab->GetBrowserContext()->GetDefaultStoragePartition()->GetURLLoaderFactoryForBrowserProcess();
    uuid_=base::HexEncode(base::RandBytesAsString(16));
    deadline_=base::TimeTicks::Now()+base::Minutes(5);
    video_=Field(3,url);
    video_.append("\x28\x01\x31",3);
    video_.append(reinterpret_cast<const char*>(&seconds),sizeof(seconds)); // Windows LE
    video_.append("\x38\x01",2);
    video_+=Field(8,language)+Field(14,"ru");
    video_.append("\x78\x01\x80\x01\x02",5);
    Post(true);
  }
 private:
  static std::string Field(unsigned int id,std::string_view s) {
    std::string out(1,static_cast<char>(id*8+2));
    size_t n=s.size();
    while(n>=128){out.push_back(static_cast<char>((n&127)|128)); n>>=7;}
    out.push_back(static_cast<char>(n));
    out.append(s);
    return out;
  }
  static bool Number(std::string_view& b,uint64_t& v) {
    v=0;
    for(int shift=0;shift<=63&&!b.empty();shift+=7) {
      unsigned char c=b.front(); b.remove_prefix(1);
      if(shift==63 && c>1) return false;
      v|=static_cast<uint64_t>(c&127)<<shift;
      if(!(c&128)) return true;
    }
    return false;
  }
  static std::string Signature(std::string_view bytes) {
    return base::HexEncodeLower(crypto::hmac::SignSha256(
        base::as_byte_span(kClient),base::as_byte_span(bytes)));
  }
  void Post(bool session) {
    std::string body=session ? Field(1,uuid_)+Field(2,"video-translation") : video_;
    auto req=std::make_unique<network::ResourceRequest>();
    std::string path=session?"/session/create":"/video-translation/translate";
    req->url=GURL("https://api.browser.yandex.ru"+path);
    req->method="POST";
    req->credentials_mode=network::mojom::CredentialsMode::kOmit;
    req->redirect_mode=network::mojom::RedirectMode::kError;
    req->load_flags=net::LOAD_DISABLE_CACHE;
    req->headers.SetHeader("Accept","application/x-protobuf");
    req->headers.SetHeader("Vtrans-Signature",Signature(body));
    if(!session) {
      auto token=uuid_+":"+path+":"+std::string(kVersion);
      req->headers.SetHeader("Sec-Vtrans-Sk",session_);
      req->headers.SetHeader("Sec-Vtrans-Token",Signature(token)+":"+token);
    }
    static constexpr auto traffic=net::DefineNetworkTrafficAnnotation("kr_requested_voiceover",R"(
      semantics {
        sender: "KR Translate"
        description: "Requests Russian narration for one selected video."
        trigger: "User confirms sending this video link to Yandex."
        data: "Canonical video link, languages, duration and ephemeral session identifier."
        destination: OTHER
        destination_other: "Yandex"
      }
      policy {
        cookies_allowed: NO
        setting: "Opt in per video in the translation panel."
        policy_exception_justification: "No automatic requests."
      })");
    loader_=network::SimpleURLLoader::Create(std::move(req),traffic);
    loader_->AttachStringForUpload(body,"application/x-protobuf");
    loader_->SetTimeoutDuration(base::Seconds(20));
    loader_->DownloadToString(factory_.get(),
        base::BindOnce(&KrVoiceTransport::Reply,base::Unretained(this),session),65536);
  }
  void Fail(int reason=0) { std::move(done_).Run("",reason); }
  void Reply(bool session,std::optional<std::string> bytes) {
    int http=loader_->ResponseInfo() && loader_->ResponseInfo()->headers ?
        loader_->ResponseInfo()->headers->response_code() : 0;
    loader_.reset();
    if(!bytes||http!=200) return Fail(http);
    std::string_view b=*bytes;
    std::string value;
    uint64_t status=0;
    while(!b.empty()) {
      uint64_t tag,n;
      if(!Number(b,tag)||tag<8) return Fail();
      switch(tag&7) {
        case 0:
          if(!Number(b,n)) return Fail();
          if(tag==32) status=n;
          continue;
        case 1: n=8; break;
        case 2: if(!Number(b,n)) return Fail(); break;
        case 5: n=4; break;
        default: return Fail();
      }
      if(n>b.size()) return Fail();
      if(tag==10) value=std::string(b.substr(0,n));
      b.remove_prefix(n);
    }
    if(session) {
      if(value.empty()||!net::HttpUtil::IsValidHeaderValue(value)) return Fail();
      session_=std::move(value);
      return Post(false);
    }
    const GURL audio(value);
    if(audio.is_valid() && audio.SchemeIs("https") && !audio.has_username() &&
       !audio.has_password() && !audio.has_port() &&
       (audio.DomainIs("yandex.net") || audio.DomainIs("yandex.ru") ||
        audio.DomainIs("yandexcloud.net"))) {
      return std::move(done_).Run(audio.spec(),0);
    }
    if((status==2 || status==3) && base::TimeTicks::Now()<deadline_) {
      retry_.Start(FROM_HERE,base::Seconds(8),
          base::BindOnce(&KrVoiceTransport::Post,base::Unretained(this),false));
      return;
    }
    Fail();
  }
  scoped_refptr<network::SharedURLLoaderFactory> factory_;
  std::unique_ptr<network::SimpleURLLoader> loader_;
  std::string video_,uuid_,session_;
  base::TimeTicks deadline_;
  base::OneShotTimer retry_;
  Done done_;
};
