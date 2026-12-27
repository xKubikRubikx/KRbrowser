using System.Diagnostics;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace KRNet;
record Endpoint(string Id,string Label,string Link,string? SubId=null,string? SubName=null);
record Subscription(string Id,string Name,string Url,long UpdatedAt,string? Info=null);
record VaultState(List<Endpoint> Entries,List<Subscription> Subscriptions);

sealed class Vault {
    readonly string file;
    static readonly byte[] salt=Encoding.ASCII.GetBytes("KRbrowser network vault v1");
    public List<Endpoint> Entries{get;private set;}=[];
    public List<Subscription> Subscriptions{get;private set;}=[];
    public Vault(string root){
        Directory.CreateDirectory(root);
        file=Path.Combine(root,"servers.krvault");
        if(!File.Exists(file))return;
        var bytes=ProtectedData.Unprotect(File.ReadAllBytes(file),salt,DataProtectionScope.CurrentUser);
        try{
            if(bytes.Length>0 && bytes[0]==(byte)'['){
                Entries=JsonSerializer.Deserialize<List<Endpoint>>(bytes)??throw new InvalidDataException();
                Subscriptions=[];
            } else {
                var state=JsonSerializer.Deserialize<VaultState>(bytes)??throw new InvalidDataException();
                Entries=state.Entries??[];
                Subscriptions=state.Subscriptions??[];
            }
        }
        finally{CryptographicOperations.ZeroMemory(bytes);}
    }
    public void Commit(List<Endpoint> entries,List<Subscription>? subs=null){
        var nextSubs=subs??Subscriptions;
        var bytes=JsonSerializer.SerializeToUtf8Bytes(new VaultState(entries,nextSubs));
        try{
            var encrypted=ProtectedData.Protect(bytes,salt,DataProtectionScope.CurrentUser);
            var temp=file+"."+Guid.NewGuid().ToString("N")+".tmp";
            using(var stream=new FileStream(temp,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
                stream.Write(encrypted);
                stream.Flush(true);
            }
            File.Move(temp,file,true);
            Entries=entries;
            Subscriptions=nextSubs;
        }finally{CryptographicOperations.ZeroMemory(bytes);}
    }
    public Endpoint Get(string id)=>Entries.Single(s=>s.Id==id);
}

static class Program {
    static string Text(JsonObject cmd,string field)=>cmd[field]?.GetValue<string>()??"";
    static string[] Strings(JsonObject cmd,string field)=>cmd[field]?.AsArray().Select(x=>x!.GetValue<string>()).ToArray()??[];
    static string Label(string name){
        name=new string(name.Where(c=>!char.IsControl(c)).ToArray()).Replace("://"," ").Trim();
        if(name.Length is 0 or >120)throw new FormatException();
        return name;
    }
    static string[] active=[];

    static readonly string[] SupportedSchemes=["vless://","hy2://","hysteria2://","trojan://","ss://","vmess://","socks5://","socks://","http://","https://"];
    static string UnwrapLine(string line){
        line=line.Trim().TrimStart('\uFEFF');
        if(line.StartsWith("happ://add/",StringComparison.OrdinalIgnoreCase))
            line=line[11..].Trim();
        return line;
    }
    static bool LooksLikeProxyLink(string line)=>SupportedSchemes.Any(s=>line.StartsWith(s,StringComparison.OrdinalIgnoreCase));

    static string? SingBoxOutboundToUri(JsonObject o){
        var type=(o["type"]?.ToString()??"").Trim().ToLowerInvariant();
        var server=(o["server"]?.ToString()??"").Trim();
        var portStr=o["server_port"]?.ToString()??"";
        if(string.IsNullOrEmpty(server))return null;
        string hostPart=server.Contains(':')&&!server.StartsWith('[')?$"[{server}]":server;
        string tag=Uri.EscapeDataString(o["tag"]?.ToString()??server);
        var tls=o["tls"] as JsonObject;
        var reality=tls?["reality"] as JsonObject;
        var utls=tls?["utls"] as JsonObject;
        var tr=o["transport"] as JsonObject;
        string sni=tls?["server_name"]?.ToString()??"";
        string fp=utls?["fingerprint"]?.ToString()??"";
        string alpn="";
        if(tls?["alpn"] is JsonArray alpnArr)
            alpn=string.Join(",",alpnArr.Select(x=>x?.ToString()??"").Where(x=>x!=""));
        var qs=new List<string>();
        void AddQ(string k,string? v){if(!string.IsNullOrWhiteSpace(v))qs.Add(k+"="+Uri.EscapeDataString(v));}
        string BuildQ()=>qs.Count>0?"?"+string.Join("&",qs):"";

        switch(type){
        case "vless":{
            var uuid=o["uuid"]?.ToString()??"";
            if(string.IsNullOrEmpty(uuid)||string.IsNullOrEmpty(portStr))return null;
            AddQ("encryption","none");
            AddQ("flow",o["flow"]?.ToString());
            if(reality?["enabled"]?.GetValue<bool>()==true){
                AddQ("security","reality");
                AddQ("pbk",reality["public_key"]?.ToString());
                AddQ("sid",reality["short_id"]?.ToString()??"");
            }else if(tls?["enabled"]?.GetValue<bool>()==true){
                AddQ("security","tls");
            }
            AddQ("sni",sni);AddQ("fp",fp);AddQ("alpn",alpn);
            var tt=(tr?["type"]?.ToString()??"tcp").ToLowerInvariant();
            AddQ("type",tt);
            if(tt=="ws"||tt=="httpupgrade"||tt=="http"){
                AddQ("path",tr?["path"]?.ToString()??"/");
                var h=tr?["host"] is JsonArray ha?ha.FirstOrDefault()?.ToString():(tr?["host"]?.ToString()??(tr?["headers"] as JsonObject)?["Host"]?.ToString());
                AddQ("host",h);
            }else if(tt=="grpc"){
                AddQ("serviceName",tr?["service_name"]?.ToString());
            }
            return $"vless://{Uri.EscapeDataString(uuid)}@{hostPart}:{portStr}{BuildQ()}#{tag}";
        }
        case "trojan":{
            var pw=o["password"]?.ToString()??"";
            if(string.IsNullOrEmpty(pw)||string.IsNullOrEmpty(portStr))return null;
            AddQ("security","tls");AddQ("sni",sni);AddQ("fp",fp);AddQ("alpn",alpn);
            var tt=(tr?["type"]?.ToString()??"tcp").ToLowerInvariant();
            AddQ("type",tt);
            if(tt=="ws"||tt=="httpupgrade"||tt=="http"){
                AddQ("path",tr?["path"]?.ToString()??"/");
                var h=tr?["host"] is JsonArray ha?ha.FirstOrDefault()?.ToString():(tr?["host"]?.ToString()??(tr?["headers"] as JsonObject)?["Host"]?.ToString());
                AddQ("host",h);
            }else if(tt=="grpc"){
                AddQ("serviceName",tr?["service_name"]?.ToString());
            }
            return $"trojan://{Uri.EscapeDataString(pw)}@{hostPart}:{portStr}{BuildQ()}#{tag}";
        }
        case "hysteria2":{
            var pw=o["password"]?.ToString()??"";
            if(string.IsNullOrEmpty(pw))return null;
            string p=string.IsNullOrEmpty(portStr)?"443":portStr;
            if(o["server_ports"] is JsonArray sp && sp.Count>0){
                var mports=string.Join(",",sp.Select(x=>(x?.ToString()??"").Replace(':','-')).Where(x=>x!=""));
                if(!string.IsNullOrEmpty(mports))AddQ("mport",mports);
            }
            AddQ("sni",sni);AddQ("alpn",alpn);
            if(o["obfs"] is JsonObject obfs){
                AddQ("obfs",obfs["type"]?.ToString());
                AddQ("obfs-password",obfs["password"]?.ToString());
            }
            return $"hysteria2://{Uri.EscapeDataString(pw)}@{hostPart}:{p}{BuildQ()}#{tag}";
        }
        case "shadowsocks":{
            var m=o["method"]?.ToString()??"";
            var pw=o["password"]?.ToString()??"";
            if(string.IsNullOrEmpty(m)||string.IsNullOrEmpty(pw)||string.IsNullOrEmpty(portStr))return null;
            var cred=Convert.ToBase64String(Encoding.UTF8.GetBytes($"{m}:{pw}")).TrimEnd('=').Replace('+','-').Replace('/','_');
            return $"ss://{cred}@{hostPart}:{portStr}#{tag}";
        }
        case "vmess":{
            var uuid=o["uuid"]?.ToString()??"";
            if(string.IsNullOrEmpty(uuid)||string.IsNullOrEmpty(portStr))return null;
            var vm=new JsonObject{
                ["v"]="2",["ps"]=o["tag"]?.ToString()??server,["add"]=server,["port"]=portStr,
                ["id"]=uuid,["aid"]=o["alter_id"]?.ToString()??"0",["scy"]=o["security"]?.ToString()??"auto",
                ["net"]=(tr?["type"]?.ToString()??"tcp").ToLowerInvariant(),
                ["tls"]=tls?["enabled"]?.GetValue<bool>()==true?"tls":"",["sni"]=sni,["fp"]=fp,
                ["path"]=tr?["path"]?.ToString()??tr?["service_name"]?.ToString()??"",
                ["host"]=tr?["host"]?.ToString()??(tr?["headers"] as JsonObject)?["Host"]?.ToString()??""
            };
            return "vmess://"+Convert.ToBase64String(Encoding.UTF8.GetBytes(vm.ToJsonString()));
        }
        default: return null;
        }
    }

    static List<string> ExtractFromSingBoxJson(string body){
        var list=new List<string>();
        try{
            var root=JsonNode.Parse(body);
            JsonArray? outbounds=root as JsonArray ?? (root as JsonObject)?["outbounds"] as JsonArray;
            if(outbounds==null)return list;
            foreach(var item in outbounds){
                if(item is not JsonObject obj)continue;
                var uri=SingBoxOutboundToUri(obj);
                if(uri!=null)list.Add(uri);
            }
        }catch{}
        return list;
    }

    static List<string> ExtractFromClashYaml(string body){
        var list=new List<string>();
        if(!body.Contains("proxies:",StringComparison.OrdinalIgnoreCase))return list;
        var entries=new List<Dictionary<string,string>>();
        Dictionary<string,string>? cur=null;
        bool inProxies=false;
        string subSection="";
        foreach(var raw in body.Split(['\r','\n'])){
            var trimmed=raw.Trim();
            if(trimmed.Length==0||trimmed.StartsWith('#'))continue;
            if(!char.IsWhiteSpace(raw[0])){
                inProxies=trimmed.StartsWith("proxies:",StringComparison.OrdinalIgnoreCase);
                cur=null;subSection="";
                continue;
            }
            if(!inProxies)continue;
            if(trimmed.StartsWith("- {")&&trimmed.EndsWith('}')){
                var map=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
                var inner=trimmed[3..^1];
                foreach(var part in inner.Split(',')){
                    var kv=part.Split(':',2);
                    if(kv.Length==2)map[kv[0].Trim().Trim('"','\'')]=kv[1].Trim().Trim('"','\'');
                }
                if(map.Count>0)entries.Add(map);
                cur=null;subSection="";
                continue;
            }
            if(trimmed.StartsWith("- ")){
                cur=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
                entries.Add(cur);subSection="";
                trimmed=trimmed[2..].Trim();
            }
            if(cur==null)continue;
            var idx=trimmed.IndexOf(':');
            if(idx<=0)continue;
            var k=trimmed[..idx].Trim().Trim('"','\'');
            var v=trimmed[(idx+1)..].Trim().Trim('"','\'');
            if(v.Length==0){subSection=k.ToLowerInvariant();continue;}
            if(raw.TakeWhile(char.IsWhiteSpace).Count()>=6 && subSection!="")
                cur[subSection+"."+k]=v;
            else{subSection="";cur[k]=v;}
        }
        foreach(var m in entries){
            string G(params string[] keys){foreach(var k in keys)if(m.TryGetValue(k,out var v)&&!string.IsNullOrWhiteSpace(v))return v;return "";}
            var type=G("type").ToLowerInvariant();
            var server=G("server");
            var port=G("port");
            if(server==""||port=="")continue;
            string hostPart=server.Contains(':')&&!server.StartsWith('[')?$"[{server}]":server;
            string tag=Uri.EscapeDataString(G("name")!=""?G("name"):server);
            var qs=new List<string>();
            void Q(string k,string v){if(!string.IsNullOrWhiteSpace(v))qs.Add(k+"="+Uri.EscapeDataString(v));}
            string Bq()=>qs.Count>0?"?"+string.Join("&",qs):"";
            if(type=="vless"){
                var uuid=G("uuid");if(uuid=="")continue;
                Q("encryption","none");Q("flow",G("flow"));
                var pbk=G("reality-opts.public-key","public-key");
                if(pbk!=""){Q("security","reality");Q("pbk",pbk);Q("sid",G("reality-opts.short-id","short-id"));}
                else if(G("tls").Equals("true",StringComparison.OrdinalIgnoreCase))Q("security","tls");
                Q("sni",G("servername","sni"));Q("fp",G("client-fingerprint","fp"));
                var net=G("network")!=""?G("network").ToLowerInvariant():"tcp";
                Q("type",net);
                if(net=="ws"){Q("path",G("ws-opts.path","path"));Q("host",G("ws-opts.headers.Host","ws-opts.host","host"));}
                else if(net=="grpc"){Q("serviceName",G("grpc-opts.grpc-service-name","serviceName"));}
                list.Add($"vless://{Uri.EscapeDataString(uuid)}@{hostPart}:{port}{Bq()}#{tag}");
            }else if(type=="trojan"){
                var pw=G("password");if(pw=="")continue;
                Q("security","tls");Q("sni",G("sni","servername"));Q("fp",G("client-fingerprint","fp"));
                var net=G("network")!=""?G("network").ToLowerInvariant():"tcp";
                Q("type",net);
                if(net=="ws"){Q("path",G("ws-opts.path","path"));Q("host",G("ws-opts.headers.Host","host"));}
                else if(net=="grpc"){Q("serviceName",G("grpc-opts.grpc-service-name","serviceName"));}
                list.Add($"trojan://{Uri.EscapeDataString(pw)}@{hostPart}:{port}{Bq()}#{tag}");
            }else if(type is "hysteria2" or "hy2"){
                var pw=G("password","auth");if(pw=="")continue;
                Q("sni",G("sni","servername"));Q("obfs",G("obfs"));Q("obfs-password",G("obfs-password"));Q("mport",G("ports"));
                list.Add($"hysteria2://{Uri.EscapeDataString(pw)}@{hostPart}:{port}{Bq()}#{tag}");
            }else if(type=="ss"){
                var ciph=G("cipher");var pw=G("password");if(ciph==""||pw=="")continue;
                var cred=Convert.ToBase64String(Encoding.UTF8.GetBytes($"{ciph}:{pw}")).TrimEnd('=').Replace('+','-').Replace('/','_');
                list.Add($"ss://{cred}@{hostPart}:{port}#{tag}");
            }else if(type=="vmess"){
                var uuid=G("uuid");if(uuid=="")continue;
                var vm=new JsonObject{
                    ["v"]="2",["ps"]=G("name")!=""?G("name"):server,["add"]=server,["port"]=port,
                    ["id"]=uuid,["aid"]=G("alterId")!=""?G("alterId"):"0",["scy"]=G("cipher")!=""?G("cipher"):"auto",
                    ["net"]=G("network")!=""?G("network").ToLowerInvariant():"tcp",
                    ["tls"]=G("tls").Equals("true",StringComparison.OrdinalIgnoreCase)?"tls":"",
                    ["sni"]=G("servername","sni"),["fp"]=G("client-fingerprint","fp"),
                    ["path"]=G("ws-opts.path","grpc-opts.grpc-service-name","path"),
                    ["host"]=G("ws-opts.headers.Host","host")
                };
                list.Add("vmess://"+Convert.ToBase64String(Encoding.UTF8.GetBytes(vm.ToJsonString())));
            }
        }
        return list;
    }

    static (List<string> Links,bool HappEncrypted,string? BodyTitle,string? BodyInfo) ExtractSubscriptionLinksRich(string body){
        body=body.TrimStart('\uFEFF');
        string? bodyTitle=null,bodyInfo=null;
        var nonCommentLines=new List<string>();
        bool happCrypt=false;
        foreach(var raw in body.Split(['\r','\n'],StringSplitOptions.RemoveEmptyEntries)){
            var line=UnwrapLine(raw);
            if(line.Length==0)continue;
            if(line.StartsWith("happ://crypt",StringComparison.OrdinalIgnoreCase)){happCrypt=true;continue;}
            if(line.StartsWith('#')){
                if(line.StartsWith("#profile-title:",StringComparison.OrdinalIgnoreCase))
                    bodyTitle=DecodeHeaderTitle(line[15..]);
                else if(line.StartsWith("#subscription-userinfo:",StringComparison.OrdinalIgnoreCase))
                    bodyInfo=FormatSubInfo(line[23..]);
                continue;
            }
            nonCommentLines.Add(line);
        }
        var direct=nonCommentLines.Where(LooksLikeProxyLink).ToList();
        if(direct.Count>0)return (direct,false,bodyTitle,bodyInfo);

        // Try sing-box JSON
        var trimmed=body.Trim();
        if(trimmed.StartsWith('{')||trimmed.StartsWith('[')){
            var fromJson=ExtractFromSingBoxJson(trimmed);
            if(fromJson.Count>0)return (fromJson,false,bodyTitle,bodyInfo);
        }

        // Try Clash / Mihomo YAML
        var fromYaml=ExtractFromClashYaml(body);
        if(fromYaml.Count>0)return (fromYaml,false,bodyTitle,bodyInfo);

        // Try base64 decode of non-comment payload or whole body
        foreach(var candidate in new[]{string.Join("",nonCommentLines),trimmed}){
            if(string.IsNullOrWhiteSpace(candidate))continue;
            try{
                var decoded=Encoding.UTF8.GetString(Links.Unpack(candidate)).TrimStart('\uFEFF');
                if(decoded.Contains("happ://crypt",StringComparison.OrdinalIgnoreCase))happCrypt=true;
                var decLines=decoded.Split(['\r','\n'],StringSplitOptions.RemoveEmptyEntries)
                    .Select(UnwrapLine).Where(l=>l.Length>0&&!l.StartsWith('#')).ToList();
                var found=decLines.Where(LooksLikeProxyLink).ToList();
                if(found.Count>0)return (found,false,bodyTitle,bodyInfo);
                var decTrim=decoded.Trim();
                if(decTrim.StartsWith('{')||decTrim.StartsWith('[')){
                    var j=ExtractFromSingBoxJson(decTrim);
                    if(j.Count>0)return (j,false,bodyTitle,bodyInfo);
                }
                var y=ExtractFromClashYaml(decoded);
                if(y.Count>0)return (y,false,bodyTitle,bodyInfo);
            }catch{}
        }
        return ([],happCrypt,bodyTitle,bodyInfo);
    }

    static List<string> ExtractSubscriptionLinks(string body)=>ExtractSubscriptionLinksRich(body).Links;

    static string DecodeHeaderTitle(string raw){
        raw=raw.Trim();
        if(raw.StartsWith("base64:",StringComparison.OrdinalIgnoreCase)){
            try{ raw=Encoding.UTF8.GetString(Links.Unpack(raw[7..])); }catch{}
        } else {
            try{ raw=Uri.UnescapeDataString(raw); }catch{}
        }
        raw=new string(raw.Where(c=>!char.IsControl(c)).ToArray()).Replace("://"," ").Trim();
        if(raw.Length>80)raw=raw[..80].Trim();
        return raw;
    }

    static string FormatSubInfo(string header){
        // Format: upload=123; download=456; total=789; expire=1700000000
        long used=0,total=0,expire=0;
        foreach(var part in header.Split(';',StringSplitOptions.RemoveEmptyEntries)){
            var kv=part.Split('=',2);
            if(kv.Length!=2||!long.TryParse(kv[1].Trim(),out var v))continue;
            switch(kv[0].Trim().ToLowerInvariant()){
                case "upload": case "download": used+=Math.Max(0,v); break;
                case "total": total=Math.Max(0,v); break;
                case "expire": expire=Math.Max(0,v); break;
            }
        }
        var bits=new List<string>();
        if(total>0){
            double usedGb=used/1073741824.0,totGb=total/1073741824.0;
            bits.Add($"{usedGb:0.#} / {totGb:0.#} ГБ");
        }
        if(expire>0){
            try{
                var dt=DateTimeOffset.FromUnixTimeSeconds(expire).ToLocalTime();
                bits.Add("до "+dt.ToString("dd.MM.yyyy"));
            }catch{}
        }
        return string.Join(" · ",bits);
    }

    static async Task<(string Body,string? Title,string? Info)> FetchSubscription(string url,Core core,bool routedLocked,string userAgent="v2rayN/6.40"){
        if(!Uri.TryCreate(url,UriKind.Absolute,out var uri))throw new FormatException();
        bool allowed=uri.Scheme=="https"||(uri.Scheme=="http"&&uri.IsLoopback);
        if(!allowed||url.Length>4096||url.Any(char.IsControl))throw new FormatException();

        async Task<HttpResponseMessage> DoGet(int proxyPort){
            var handler=new SocketsHttpHandler{
                AllowAutoRedirect=true,
                MaxAutomaticRedirections=5,
                UseProxy=proxyPort>0,
                Proxy=proxyPort>0?new WebProxy($"http://127.0.0.1:{proxyPort}"):null,
                ConnectTimeout=TimeSpan.FromSeconds(10)
            };
            using var client=new HttpClient(handler){Timeout=TimeSpan.FromSeconds(15)};
            using var req=new HttpRequestMessage(HttpMethod.Get,uri);
            req.Headers.TryAddWithoutValidation("User-Agent",userAgent);
            req.Headers.TryAddWithoutValidation("Accept","*/*");
            return await client.SendAsync(req,HttpCompletionOption.ResponseHeadersRead);
        }

        // Strict no-leak policy:
        // - When VPN is active: ALWAYS route subscription fetch strictly through the VPN tunnel (no direct fallback).
        // - When Kill Switch is locked (routed=true, core offline): refuse non-loopback direct fetch.
        // - Only when VPN is fully off: fetch directly.
        HttpResponseMessage resp;
        if(core.Running && core.Port>0){
            resp=await DoGet(core.Port);
        }else if(routedLocked && !uri.IsLoopback){
            throw new InvalidOperationException("vpn-locked");
        }else{
            resp=await DoGet(0);
        }
        using(resp){
            if(!resp.IsSuccessStatusCode)throw new InvalidOperationException("sub-http-"+(int)resp.StatusCode);
            using var ms=new MemoryStream();
            using var stream=await resp.Content.ReadAsStreamAsync();
            var buf=new byte[16384];
            int n;
            while((n=await stream.ReadAsync(buf))>0){
                if(ms.Length+n>2*1024*1024)throw new InvalidDataException("sub-too-large");
                ms.Write(buf,0,n);
            }
            string? title=null,info=null;
            if(resp.Headers.TryGetValues("profile-title",out var tv))title=DecodeHeaderTitle(tv.FirstOrDefault()??"");
            if(resp.Headers.TryGetValues("subscription-userinfo",out var iv))info=FormatSubInfo(iv.FirstOrDefault()??"");
            return (Encoding.UTF8.GetString(ms.ToArray()),string.IsNullOrWhiteSpace(title)?null:title,string.IsNullOrWhiteSpace(info)?null:info);
        }
    }

    static async Task<List<(string Label,string Link)>> ValidateLinks(Core core,List<string> rawLinks){
        var parsed=new List<(string Label,string Link)>();
        foreach(var line in rawLinks){
            if(parsed.Count>=250)break;
            try{
                Links.Parse(line,"chk");
                parsed.Add((Links.ExtractName(line),line));
            }catch{}
        }
        if(parsed.Count==0)return [];
        try{
            await core.CheckBatch(parsed.Select(x=>x.Link).ToArray());
            return parsed;
        }catch{
            // Fallback: check individually so one bad link doesn't drop all others
            var good=new List<(string Label,string Link)>();
            foreach(var item in parsed){
                try{ await core.Check(item.Link); good.Add(item); }catch{}
            }
            return good;
        }
    }

    static async Task<object> Execute(Core core,Vault vault,JsonObject cmd){
        string id=Text(cmd,"id");
        var entries=vault.Entries.ToList();
        var subs=vault.Subscriptions.ToList();
        switch(Text(cmd,"op")){
        case "list":
            return new {
                ok=true,
                servers=entries.Select(s=>new {
                    id=s.Id,label=s.Label,protocol=Links.Parse(s.Link,"s")["type"],
                    subId=s.SubId??"",subName=s.SubName??""
                }).ToArray(),
                subscriptions=subs.Select(sub=>new {
                    id=sub.Id,name=sub.Name,updatedAt=sub.UpdatedAt,info=sub.Info??"",
                    count=entries.Count(e=>e.SubId==sub.Id)
                }).ToArray()
            };
        case "status":
            return new {ok=true,running=core.Running,port=core.Running?core.Port:0,active=core.Running?active:[]};
        case "check":
            await core.Check(Text(cmd,"link"));return new {ok=true};
        case "put":{
            if(active.Contains(id)&&core.Running)throw new InvalidOperationException();
            var link=Text(cmd,"link").Trim();
            string? subId=null,subName=null;
            if(id.Length==0)id=Guid.NewGuid().ToString("N");
            else{
                var existing=vault.Get(id);
                if(link=="")link=existing.Link;
                subId=existing.SubId;subName=existing.SubName;
                entries.Remove(existing);
            }
            var rawLabel=Text(cmd,"label").Trim();
            var label=Label(rawLabel.Length>0?rawLabel:Links.ExtractName(link));
            await core.Check(link);
            entries.Add(new Endpoint(id,label,link,subId,subName));
            vault.Commit(entries,subs);
            return new {ok=true,id,label};
        }
        case "put-many":{
            var rawLinks=ExtractSubscriptionLinks(Text(cmd,"text"));
            if(rawLinks.Count==0)return new {ok=false,error="no-servers"};
            var valid=await ValidateLinks(core,rawLinks);
            if(valid.Count==0)return new {ok=false,error="no-servers"};
            var addedIds=new List<string>();
            foreach(var item in valid){
                var nid=Guid.NewGuid().ToString("N");
                entries.Add(new Endpoint(nid,Label(item.Label),item.Link));
                addedIds.Add(nid);
            }
            vault.Commit(entries,subs);
            return new {ok=true,added=valid.Count,skipped=rawLinks.Count-valid.Count,ids=addedIds};
        }
        case "subscribe":{
            string subId=Text(cmd,"subId").Trim();
            string url=Text(cmd,"url").Trim();
            string customName=Text(cmd,"name").Trim();
            Subscription? existingSub=subId.Length>0?subs.FirstOrDefault(s=>s.Id==subId):null;
            if(existingSub!=null){
                if(url.Length==0)url=existingSub.Url;
                if(customName.Length==0)customName=existingSub.Name;
            }
            if(url.Length==0)throw new FormatException();
            bool routedLocked=cmd["routed"]?.GetValue<bool>()==true;
            List<string> rawLinks=[];
            string? fetchedTitle=null;
            string? fetchedInfo=null;
            bool anyFetched=false;
            bool sawHappCrypt=false;
            foreach(var ua in new[]{"v2rayN/6.40","sing-box/1.14.9","ClashMeta/1.18","Happ/2.0"}){
                try{
                    var (body,hTitle,hInfo)=await FetchSubscription(url,core,routedLocked,ua);
                    anyFetched=true;
                    if(!string.IsNullOrWhiteSpace(hTitle))fetchedTitle??=hTitle;
                    if(!string.IsNullOrWhiteSpace(hInfo))fetchedInfo??=hInfo;
                    var rich=ExtractSubscriptionLinksRich(body);
                    if(!string.IsNullOrWhiteSpace(rich.BodyTitle))fetchedTitle??=rich.BodyTitle;
                    if(!string.IsNullOrWhiteSpace(rich.BodyInfo))fetchedInfo??=rich.BodyInfo;
                    if(rich.HappEncrypted)sawHappCrypt=true;
                    if(rich.Links.Count>0){
                        rawLinks=rich.Links;
                        break;
                    }
                }catch(FormatException){ throw; }
                catch(InvalidOperationException ioe) when(ioe.Message=="vpn-locked"){
                    return new {ok=false,error="vpn-locked"};
                }
                catch{
                    if(!anyFetched && ua=="Happ/2.0")return new {ok=false,error="sub-fetch-failed"};
                }
            }
            if(!anyFetched)return new {ok=false,error="sub-fetch-failed"};
            if(rawLinks.Count==0)return new {ok=false,error=sawHappCrypt?"sub-happ-encrypted":"sub-empty"};
            var valid=await ValidateLinks(core,rawLinks);
            if(valid.Count==0)return new {ok=false,error="sub-empty"};

            string finalSubId=existingSub?.Id??Guid.NewGuid().ToString("N");
            string defaultHost=Uri.TryCreate(url,UriKind.Absolute,out var u2)?u2.Host:"Подписка";
            string subName=Label(customName.Length>0?customName:(fetchedTitle??defaultHost));
            long now=DateTimeOffset.UtcNow.ToUnixTimeSeconds();

            if(existingSub!=null){
                // Keep active entries if running; replace inactive ones for this subscription
                entries.RemoveAll(e=>e.SubId==finalSubId && !(core.Running && active.Contains(e.Id)));
                subs.Remove(existingSub);
            }
            var existingActiveLinks=entries.Where(e=>e.SubId==finalSubId).Select(e=>e.Link).ToHashSet();
            var addedIds=new List<string>();
            foreach(var item in valid){
                if(existingActiveLinks.Contains(item.Link))continue;
                var nid=Guid.NewGuid().ToString("N");
                entries.Add(new Endpoint(nid,Label(item.Label),item.Link,finalSubId,subName));
                addedIds.Add(nid);
            }
            subs.Add(new Subscription(finalSubId,subName,url,now,fetchedInfo));
            vault.Commit(entries,subs);
            return new {
                ok=true,subId=finalSubId,subName,info=fetchedInfo??"",
                added=valid.Count,skipped=rawLinks.Count-valid.Count,ids=addedIds
            };
        }
        case "remove-sub":{
            string subId=Text(cmd,"subId").Trim();
            if(subId.Length==0)throw new FormatException();
            if(core.Running && entries.Any(e=>e.SubId==subId && active.Contains(e.Id)))
                return new {ok=false,error="sub-active"};
            entries.RemoveAll(e=>e.SubId==subId);
            subs.RemoveAll(s=>s.Id==subId);
            vault.Commit(entries,subs);
            return new {ok=true};
        }
        case "ping":{
            var wanted=Strings(cmd,"ids");
            var targets=(wanted.Length>0?entries.Where(e=>wanted.Contains(e.Id)):entries)
                .Select(e=>(e.Id,e.Link)).ToList();
            var map=await core.PingNodes(targets);
            return new {ok=true,pings=map};
        }
        case "remove":
            if(core.Running&&active.Contains(id))throw new InvalidOperationException();
            entries.Remove(vault.Get(id));vault.Commit(entries,subs);return new {ok=true};
        case "start":{
            var ids=Strings(cmd,"ids").Distinct().ToArray();
            var links=ids.Select(i=>vault.Get(i).Link).ToArray();
            var port=await core.Start(links,Text(cmd,"mode"),Strings(cmd,"domains"),Text(cmd,"probe"));
            active=ids;
            return new {ok=true,port};
        }
        case "stop":
            core.Stop();active=[];return new {ok=true};
        default:throw new FormatException();
        }
    }
    static async Task<int> Main(string[] args){
        // One owner per profile. There is no TCP or HTTP management endpoint.
        Console.InputEncoding=new UTF8Encoding(false);
        Console.OutputEncoding=new UTF8Encoding(false);
        try{
            if(args.Length!=1||!Path.IsPathFullyQualified(args[0]))return 2;
            Directory.CreateDirectory(args[0]);
            using var owner=new FileStream(Path.Combine(args[0],"owner.lock"),FileMode.OpenOrCreate,FileAccess.ReadWrite,FileShare.None);
            var vault=new Vault(args[0]);
            using var core=new Core();
            while(await Console.In.ReadLineAsync() is string line){
                try{
                    var cmd=JsonNode.Parse(line)!.AsObject();
                    Console.WriteLine(JsonSerializer.Serialize(await Execute(core,vault,cmd)));
                }catch(FormatException){Console.WriteLine("{\"ok\":false,\"error\":\"invalid-config\"}");}
                catch{Console.WriteLine("{\"ok\":false,\"error\":\"operation-failed\"}");}
            }
            return 0;
        }catch{return 3;}
    }
}
