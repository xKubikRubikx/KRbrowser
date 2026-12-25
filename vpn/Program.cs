using System.Diagnostics;
using System.Net;
using System.Net.Sockets;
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
    static bool LooksLikeProxyLink(string line)=>SupportedSchemes.Any(s=>line.StartsWith(s,StringComparison.OrdinalIgnoreCase));

    static List<string> ExtractSubscriptionLinks(string body){
        var rawLines=body.Split(['\r','\n'],StringSplitOptions.RemoveEmptyEntries)
            .Select(l=>l.Trim()).Where(l=>l.Length>0 && !l.StartsWith('#')).ToList();
        var direct=rawLines.Where(LooksLikeProxyLink).ToList();
        if(direct.Count>0)return direct;
        // Try base64 decode of whole body
        try{
            var decoded=Encoding.UTF8.GetString(Links.Unpack(body));
            var decLines=decoded.Split(['\r','\n'],StringSplitOptions.RemoveEmptyEntries)
                .Select(l=>l.Trim()).Where(LooksLikeProxyLink).ToList();
            if(decLines.Count>0)return decLines;
        }catch{}
        return [];
    }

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

    static async Task<(string Body,string? Title,string? Info)> FetchSubscription(string url,Core core){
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
            req.Headers.TryAddWithoutValidation("User-Agent","Happ/2.0 KRbrowser/1.1");
            req.Headers.TryAddWithoutValidation("Accept","*/*");
            return await client.SendAsync(req,HttpCompletionOption.ResponseHeadersRead);
        }

        HttpResponseMessage resp;
        try{
            resp=await DoGet(0);
        }catch when(core.Running && core.Port>0){
            resp=await DoGet(core.Port);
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

    static async Task<int> TcpPing(string host,int port){
        var sw=Stopwatch.StartNew();
        try{
            using var cts=new CancellationTokenSource(2500);
            using var tcp=new TcpClient();
            await tcp.ConnectAsync(host,port,cts.Token);
            sw.Stop();
            return Math.Max(1,(int)sw.ElapsedMilliseconds);
        }catch{ return -1; }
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
            string body;string? fetchedTitle;string? fetchedInfo;
            try{
                (body,fetchedTitle,fetchedInfo)=await FetchSubscription(url,core);
            }catch(FormatException){ throw; }
            catch{ return new {ok=false,error="sub-fetch-failed"}; }

            var rawLinks=ExtractSubscriptionLinks(body);
            if(rawLinks.Count==0)return new {ok=false,error="sub-empty"};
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
            var targets=wanted.Length>0?entries.Where(e=>wanted.Contains(e.Id)).ToList():entries;
            var sem=new SemaphoreSlim(12);
            var tasks=targets.Select(async e=>{
                await sem.WaitAsync();
                try{
                    var (h,p)=Links.ExtractHostPort(e.Link);
                    return (e.Id,Ms:await TcpPing(h,p));
                }catch{ return (e.Id,Ms:-1); }
                finally{ sem.Release(); }
            }).ToArray();
            var results=await Task.WhenAll(tasks);
            var map=results.ToDictionary(r=>r.Id,r=>r.Ms);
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
