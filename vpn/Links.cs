using System.Globalization;
using System.Net;
using System.Text;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace KRNet;
internal static class Links {
    public static string Host(string value) {
        string s=value.Trim().TrimEnd('.').Trim('[',']');
        if (IPAddress.TryParse(s,out var ip)) return ip.ToString();
        var host=new IdnMapping{UseStd3AsciiRules=true}.GetAscii(s).ToLowerInvariant();
        if (Uri.CheckHostName(host)!=UriHostNameType.Dns || host.Length>253) throw new FormatException();
        return host;
    }
    static string Decode(string v) {
        try { return Uri.UnescapeDataString(v.Replace('+',' ')); }
        catch { return Uri.UnescapeDataString(v); }
    }
    static string DecodeRaw(string v) => Uri.UnescapeDataString(v);
    public static byte[] Unpack(string s) {
        s=new string(s.Where(c=>!char.IsWhiteSpace(c)).ToArray());
        s=s.TrimEnd('=').Replace('-','+').Replace('_','/');
        return Convert.FromBase64String(s.PadRight((s.Length+3)/4*4,'='));
    }
    static string Required(string value) => string.IsNullOrWhiteSpace(value)?throw new FormatException():value;

    // Parse port hopping spec like "20000-40000", "443,20000-40000", "20000:40000" into sing-box server_ports array
    static List<string> ParsePortRanges(string spec) {
        var result=new List<string>();
        foreach(var token in spec.Split(',',StringSplitOptions.RemoveEmptyEntries)){
            var part=token.Trim();
            if(part.Contains('-')||part.Contains(':')){
                var bounds=part.Split(['-',':'],2);
                if(bounds.Length!=2||!int.TryParse(bounds[0],out var a)||!int.TryParse(bounds[1],out var b))
                    throw new FormatException();
                Port(a);Port(b);
                if(a>b)throw new FormatException();
                result.Add($"{a}:{b}");
            } else {
                if(!int.TryParse(part,out var p))throw new FormatException();
                Port(p);
                result.Add($"{p}:{p}");
            }
        }
        if(result.Count==0)throw new FormatException();
        return result;
    }

    // Rewrite hy2://user@host:20000-40000/?... or host:443,20000-40000 into valid URI with port 443 + extracted ranges
    static (string Normalized,string? InlinePorts) SplitHy2PortHopping(string raw) {
        if(!raw.StartsWith("hy2://",StringComparison.OrdinalIgnoreCase)&&
           !raw.StartsWith("hysteria2://",StringComparison.OrdinalIgnoreCase))
            return (raw,null);
        int schemeEnd=raw.IndexOf("://",StringComparison.Ordinal)+3;
        int fragIdx=raw.IndexOf('#',schemeEnd);
        string beforeFrag=fragIdx>=0?raw[..fragIdx]:raw;
        string frag=fragIdx>=0?raw[fragIdx..]:"";
        int qIdx=beforeFrag.IndexOf('?',schemeEnd);
        string authAndPath=qIdx>=0?beforeFrag[..qIdx]:beforeFrag;
        string query=qIdx>=0?beforeFrag[qIdx..]:"";
        int slashIdx=authAndPath.IndexOf('/',schemeEnd);
        string authority=slashIdx>=0?authAndPath[schemeEnd..slashIdx]:authAndPath[schemeEnd..];
        string path=slashIdx>=0?authAndPath[slashIdx..]:"";
        int atIdx=authority.LastIndexOf('@');
        if(atIdx<0)return (raw,null);
        string userPart=authority[..(atIdx+1)];
        string hostPort=authority[(atIdx+1)..];
        int colonIdx=hostPort.StartsWith('[')?hostPort.IndexOf("]:",StringComparison.Ordinal)+1:hostPort.LastIndexOf(':');
        if(colonIdx<=0||colonIdx+1>=hostPort.Length)return (raw,null);
        string hostOnly=hostPort[..colonIdx];
        string portSpec=hostPort[(colonIdx+1)..];
        if(!portSpec.Contains('-')&&!portSpec.Contains(','))return (raw,null);
        // Validate portSpec now and replace with placeholder :443 so System.Uri can parse cleanly
        ParsePortRanges(portSpec);
        string normalized=raw[..schemeEnd]+userPart+hostOnly+":443"+path+query+frag;
        return (normalized,portSpec);
    }

    public static string ExtractName(string rawLink) {
        string raw=rawLink.Trim();
        string candidate="";
        try {
            if(raw.StartsWith("vmess://",StringComparison.OrdinalIgnoreCase)){
                var obj=JsonNode.Parse(Unpack(raw[8..].Split('#')[0]))!.AsObject();
                candidate=obj["ps"]?.ToString()??"";
                if(string.IsNullOrWhiteSpace(candidate))
                    candidate=(obj["add"]?.ToString()??"VMess")+":"+(obj["port"]?.ToString()??"");
            } else {
                int hash=raw.IndexOf('#');
                if(hash>=0 && hash+1<raw.Length) {
                    candidate=Decode(raw[(hash+1)..]);
                }
                if(string.IsNullOrWhiteSpace(candidate)) {
                    var (norm,_)=SplitHy2PortHopping(raw);
                    if(Uri.TryCreate(norm,UriKind.Absolute,out var u))
                        candidate=u.Host+(u.Port>0?":"+u.Port:"");
                }
            }
        } catch {}
        candidate=new string(candidate.Where(c=>!char.IsControl(c)).ToArray()).Replace("://"," ").Trim();
        if(candidate.Length>110) candidate=candidate[..110].Trim();
        return string.IsNullOrWhiteSpace(candidate)?"Server":candidate;
    }

    public static (string Host,int Port,string Protocol) ExtractEndpointInfo(string link) {
        var o=Parse(link,"p");
        string host=o["server"]!.GetValue<string>();
        string proto=o["type"]!.GetValue<string>();
        if(o["server_port"]!=null) return (host,o["server_port"]!.GetValue<int>(),proto);
        if(o["server_ports"] is JsonArray arr && arr.Count>0){
            var first=arr[0]!.GetValue<string>().Split(':')[0];
            if(int.TryParse(first,out var p)) return (host,p,proto);
        }
        return (host,443,proto);
    }

    public static JsonObject Parse(string input,string tag) {
        if (input.Length>16384||input.Any(char.IsControl)) throw new FormatException();
        var raw=input.Trim();
        if(raw.StartsWith("vmess://",StringComparison.OrdinalIgnoreCase)){
            var obj=JsonNode.Parse(Unpack(raw[8..].Split('#')[0]))!.AsObject();
            string V(string k,string fallback="")=>obj[k]?.ToString()??fallback;
            var host=Host(V("add"));
            var tlsFlag=V("tls").ToLowerInvariant();
            var vm=new JsonObject {
                ["tag"]=tag,["type"]="vmess",["server"]=host,["server_port"]=Port(int.Parse(V("port"))),
                ["uuid"]=Guid.Parse(V("id")).ToString(),["security"]=V("scy","auto"),
                ["alter_id"]=int.TryParse(V("aid","0"),out var aid)?aid:0
            };
            if(tlsFlag=="tls"){
                var sni=V("sni");
                if(string.IsNullOrWhiteSpace(sni))sni=V("host");
                var t=new JsonObject{["enabled"]=true,["server_name"]=Host(!string.IsNullOrWhiteSpace(sni)?sni:host)};
                var fp=V("fp");
                if(!string.IsNullOrWhiteSpace(fp))t["utls"]=new JsonObject{["enabled"]=true,["fingerprint"]=fp};
                vm["tls"]=t;
            } else if(tlsFlag is not ("" or "none")) {
                throw new FormatException();
            }
            var netType=V("net","tcp").ToLowerInvariant();
            if(netType=="ws"){
                var ws=new JsonObject{["type"]="ws",["path"]=string.IsNullOrEmpty(V("path"))?"/":V("path")};
                var wsHost=V("host");
                if(!string.IsNullOrWhiteSpace(wsHost))ws["headers"]=new JsonObject{["Host"]=Host(wsHost)};
                vm["transport"]=ws;
            } else if(netType=="grpc"){
                vm["transport"]=new JsonObject{["type"]="grpc",["service_name"]=V("path")};
            } else if(netType=="httpupgrade"){
                var hu=new JsonObject{["type"]="httpupgrade",["path"]=string.IsNullOrEmpty(V("path"))?"/":V("path")};
                var huHost=V("host");
                if(!string.IsNullOrWhiteSpace(huHost))hu["host"]=Host(huHost);
                vm["transport"]=hu;
            } else if(netType is "h2" or "http"){
                var h2=new JsonObject{["type"]="http",["path"]=string.IsNullOrEmpty(V("path"))?"/":V("path")};
                var h2Host=V("host");
                if(!string.IsNullOrWhiteSpace(h2Host))h2["host"]=new JsonArray(h2Host.Split(',',StringSplitOptions.RemoveEmptyEntries).Select(x=>(JsonNode?)JsonValue.Create(Host(x))).ToArray());
                vm["transport"]=h2;
            } else if(netType!="tcp" || V("type","none")!="none") {
                throw new FormatException();
            }
            return vm;
        }
        // Support legacy ss://base64(method:pass@host:port)#name
        if(raw.StartsWith("ss://",StringComparison.OrdinalIgnoreCase) && !raw.Split('#')[0].Contains('@')){
            var noFrag=raw[5..].Split('#')[0].Split('?')[0];
            var decoded=Encoding.UTF8.GetString(Unpack(noFrag));
            int at=decoded.LastIndexOf('@');
            if(at<=0)throw new FormatException();
            string creds=decoded[..at],hostport=decoded[(at+1)..];
            var ssParts=creds.Split(':',2);
            if(ssParts.Length!=2||ssParts[0] is "none" or "plain")throw new FormatException();
            var uriTmp=new Uri("ss://"+hostport);
            return new JsonObject{
                ["tag"]=tag,["type"]="shadowsocks",["server"]=Host(uriTmp.IdnHost),
                ["server_port"]=Port(uriTmp.Port),["method"]=Required(ssParts[0]),["password"]=Required(ssParts[1])
            };
        }
        var (normalized,inlineHy2Ports)=SplitHy2PortHopping(raw);
        var u=new Uri(normalized,UriKind.Absolute);
        if(u.AbsolutePath is not ("" or "/"))throw new FormatException();
        var server=Host(u.IdnHost);
        var port=Port(u.Port>0?u.Port:(u.Scheme is "hy2" or "hysteria2" or "https"?443:0));
        var q=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
        foreach(var pair in u.Query.TrimStart('?').Split('&',StringSplitOptions.RemoveEmptyEntries)){
            var parts=pair.Split('=',2);
            var k=DecodeRaw(parts[0]);
            var v=parts.Length==2?DecodeRaw(parts[1]):"";
            if(k.Equals("insecure",StringComparison.OrdinalIgnoreCase)||
               k.Equals("allowInsecure",StringComparison.OrdinalIgnoreCase)||
               k.Equals("skip-cert-verify",StringComparison.OrdinalIgnoreCase)||
               k.Equals("security",StringComparison.OrdinalIgnoreCase)){
                if(!q.TryAdd(k,v))throw new FormatException();
            } else {
                q[k]=v;
            }
        }
        string Take(string key,string fallback="")=>q.Remove(key,out var v)?v:fallback;
        var o=new JsonObject{["tag"]=tag,["server"]=server,["server_port"]=port};
        var auth=u.UserInfo.Split(':',2).Select(DecodeRaw).ToArray();
        var user=auth[0];
        JsonObject Tls(){
            var sniVal=Take("sni",server);
            if(string.IsNullOrWhiteSpace(sniVal))sniVal=server;
            var t=new JsonObject{["enabled"]=true,["server_name"]=Host(sniVal)};
            var alpn=Take("alpn");
            if(alpn!="")t["alpn"]=new JsonArray(alpn.Split(',',StringSplitOptions.RemoveEmptyEntries).Select(x=>(JsonNode?)JsonValue.Create(x.Trim())).ToArray());
            return t;
        }
        foreach(var name in new[]{"insecure","allowInsecure","skip-cert-verify"}){
            var v=Take(name,"0").Trim().ToLowerInvariant();
            if(v is not ("false" or "0" or ""))throw new FormatException();
        }
        switch(u.Scheme.ToLowerInvariant()){
        case "http": case "https": case "socks5": case "socks":
            var socks=u.Scheme.StartsWith("socks",StringComparison.OrdinalIgnoreCase);
            o["type"]=socks?"socks":"http";
            if(socks)o["version"]="5";
            if(u.Scheme.Equals("https",StringComparison.OrdinalIgnoreCase))o["tls"]=Tls();
            if(auth.Length==2){o["username"]=Required(user);o["password"]=Required(auth[1]);}
            else if(user!="")throw new FormatException();
            if(q.Count!=0)throw new FormatException();
            break;
        case "ss":
            var ss=auth.Length==2?auth:Encoding.UTF8.GetString(Unpack(user)).Split(':',2);
            if(ss.Length!=2||ss[0] is "none" or "plain")throw new FormatException();
            o["type"]="shadowsocks";o["method"]=Required(ss[0]);o["password"]=Required(ss[1]);
            foreach(var benign in new[]{"plugin","group","outline","udp","tfo","prefix"}) Take(benign);
            break;
        case "hy2": case "hysteria2":{
            o["type"]="hysteria2";o["password"]=Required(DecodeRaw(u.UserInfo));o["tls"]=Tls();
            var obfs=Take("obfs");
            if(obfs=="salamander")o["obfs"]=new JsonObject{["type"]=obfs,["password"]=Required(Take("obfs-password"))};
            else if(obfs!="" && obfs!="none")throw new FormatException();
            var mport=Take("mport");
            string? hopSpec=!string.IsNullOrWhiteSpace(inlineHy2Ports)?inlineHy2Ports:(!string.IsNullOrWhiteSpace(mport)?mport:null);
            if(hopSpec!=null){
                var ranges=ParsePortRanges(hopSpec);
                o.Remove("server_port");
                o["server_ports"]=new JsonArray(ranges.Select(r=>(JsonNode?)JsonValue.Create(r)).ToArray());
                o["hop_interval"]="30s";
            }
            foreach(var benign in new[]{"pinSHA256","upmbps","downmbps","fastopen","udp","tfo","fp","mport"}) Take(benign);
            break;
        }
        case "trojan": case "vless":
            bool vless=u.Scheme.Equals("vless",StringComparison.OrdinalIgnoreCase);
            o["type"]=u.Scheme.ToLowerInvariant();
            if(vless){
                if(auth.Length!=1||Take("encryption","none")!="none")throw new FormatException();
                o["uuid"]=Guid.Parse(user).ToString();
                var flow=Take("flow");
                if(flow=="xtls-rprx-vision"||flow=="xtls-rprx-vision-udp443")o["flow"]="xtls-rprx-vision";
                else if(flow!=""&&flow!="none")throw new FormatException();
                o["packet_encoding"]="xudp";
            }else o["password"]=Required(DecodeRaw(u.UserInfo));
            var security=Take("security",vless?"":"tls").ToLowerInvariant();
            if(security is not ("reality" or "tls"))throw new FormatException();
            if(security=="reality"&&!q.ContainsKey("sni"))throw new FormatException();
            var tls=Tls();
            var fingerprint=Take("fp",security=="reality"?"chrome":"");
            if(fingerprint!="")tls["utls"]=new JsonObject{["enabled"]=true,["fingerprint"]=fingerprint};
            if(security=="reality"){
                string key=Required(Take("pbk")),id=Take("sid");
                if(Unpack(key).Length!=32||id.Length>16||!id.All(Uri.IsHexDigit))throw new FormatException();
                if(id.Length%2!=0)id+="0";
                tls["reality"]=new JsonObject{["enabled"]=true,["public_key"]=key,["short_id"]=id};
            }
            o["tls"]=tls;
            switch(Take("type","tcp").ToLowerInvariant()){
            case "tcp":case "raw":
                var ht=Take("headerType","none").ToLowerInvariant();
                if(ht!=""&&ht!="none")throw new FormatException();
                break;
            case "grpc":
                o["transport"]=new JsonObject{["type"]="grpc",["service_name"]=Take("serviceName")};
                Take("mode");Take("authority");
                break;
            case "ws":
                var ws=new JsonObject{["type"]="ws",["path"]=Take("path","/")};
                if(q.ContainsKey("host")){var h=Take("host");if(!string.IsNullOrWhiteSpace(h))ws["headers"]=new JsonObject{["Host"]=Host(h)};}
                o["transport"]=ws;
                break;
            case "httpupgrade":
                var hu=new JsonObject{["type"]="httpupgrade",["path"]=Take("path","/")};
                if(q.ContainsKey("host")){var h=Take("host");if(!string.IsNullOrWhiteSpace(h))hu["host"]=Host(h);}
                o["transport"]=hu;
                break;
            case "http":case "h2":
                var h2=new JsonObject{["type"]="http",["path"]=Take("path","/")};
                if(q.ContainsKey("host")){var h=Take("host");if(!string.IsNullOrWhiteSpace(h))h2["host"]=new JsonArray(h.Split(',',StringSplitOptions.RemoveEmptyEntries).Select(x=>(JsonNode?)JsonValue.Create(Host(x))).ToArray());}
                o["transport"]=h2;
                break;
            default:throw new FormatException();
            }
            foreach(var benign in new[]{"spx","packetEncoding","packet-encoding","seed","mode","authority","ed","maxEarlyData","extra","fragment","udp","tfo","multiMode","host","path","serviceName"})
                Take(benign);
            break;
        default: throw new FormatException();
        }
        return o;
    }
    static int Port(int p)=>p is >0 and <=65535?p:throw new FormatException();
}
