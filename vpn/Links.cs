using System.Globalization;
using System.Net;
using System.Text;
using System.Text.Json.Nodes;

namespace KRNet;
internal static class Links {
    public static string Host(string value) {
        string s=value.Trim().TrimEnd('.').Trim('[',']');
        if (IPAddress.TryParse(s,out var ip)) return ip.ToString();
        var host=new IdnMapping{UseStd3AsciiRules=true}.GetAscii(s).ToLowerInvariant();
        if (Uri.CheckHostName(host)!=UriHostNameType.Dns || host.Length>253) throw new FormatException();
        return host;
    }
    static string Decode(string v) => Uri.UnescapeDataString(v);
    static byte[] Unpack(string s) {
        s=s.TrimEnd('=').Replace('-','+').Replace('_','/');
        return Convert.FromBase64String(s.PadRight((s.Length+3)/4*4,'='));
    }
    static string Required(string value) => string.IsNullOrWhiteSpace(value)?throw new FormatException():value;
    public static JsonObject Parse(string input,string tag) {
        if (input.Length>16384||input.Any(char.IsControl)) throw new FormatException();
        var raw=input.Trim();
        if(raw.StartsWith("vmess://",StringComparison.OrdinalIgnoreCase)){
            var obj=JsonNode.Parse(Unpack(raw[8..].Split('#')[0]))!.AsObject();
            string V(string k,string fallback="")=>obj[k]?.ToString()??fallback;
            if(V("net","tcp")!="tcp"||V("type","none")!="none"||V("tls")!="tls")throw new FormatException();
            var host=Host(V("add"));
            return new JsonObject {["tag"]=tag,["type"]="vmess",["server"]=host,["server_port"]=Port(int.Parse(V("port"))),
                ["uuid"]=Guid.Parse(V("id")).ToString(),["security"]=V("scy","auto"),["alter_id"]=int.Parse(V("aid","0")),
                ["tls"]=new JsonObject{["enabled"]=true,["server_name"]=Host(V("sni").Length>0?V("sni"):host)}};
        }
        var u=new Uri(raw,UriKind.Absolute);
        if(u.AbsolutePath is not ("" or "/"))throw new FormatException();
        var server=Host(u.IdnHost);
        var port=Port(u.Port);
        var q=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
        foreach(var pair in u.Query.TrimStart('?').Split('&',StringSplitOptions.RemoveEmptyEntries)){
            var parts=pair.Split('=',2);
            if(parts.Length!=2||!q.TryAdd(Decode(parts[0]),Decode(parts[1])))throw new FormatException();
        }
        string Take(string key,string fallback="")=>q.Remove(key,out var v)?v:fallback;
        var o=new JsonObject{["tag"]=tag,["server"]=server,["server_port"]=port};
        var auth=u.UserInfo.Split(':',2).Select(Decode).ToArray();
        var user=auth[0];
        JsonObject Tls(){
            var t=new JsonObject{["enabled"]=true,["server_name"]=Host(Take("sni",server))};
            var alpn=Take("alpn");
            if(alpn!="")t["alpn"]=new JsonArray(alpn.Split(',').Select(x=>(JsonNode?)JsonValue.Create(x)).ToArray());
            return t;
        }
        foreach(var name in new[]{"insecure","allowInsecure","skip-cert-verify"})
            if(Take(name,"0") is not ("false" or "0"))throw new FormatException();
        switch(u.Scheme){
        case "http": case "https": case "socks5": case "socks":
            var socks=u.Scheme.StartsWith("socks",StringComparison.Ordinal);
            o["type"]=socks?"socks":"http";
            if(socks)o["version"]="5";
            if(u.Scheme=="https")o["tls"]=Tls();
            if(auth.Length==2){o["username"]=Required(user);o["password"]=Required(auth[1]);}
            else if(user!="")throw new FormatException();
            break;
        case "ss":
            var ss=auth.Length==2?auth:Encoding.UTF8.GetString(Unpack(user)).Split(':',2);
            if(ss.Length!=2||ss[0] is "none" or "plain")throw new FormatException();
            o["type"]="shadowsocks";o["method"]=Required(ss[0]);o["password"]=Required(ss[1]);break;
        case "hy2": case "hysteria2":
            o["type"]="hysteria2";o["password"]=Required(Decode(u.UserInfo));o["tls"]=Tls();
            var obfs=Take("obfs");
            if(obfs=="salamander")o["obfs"]=new JsonObject{["type"]=obfs,["password"]=Required(Take("obfs-password"))};
            else if(obfs!="")throw new FormatException();
            break;
        case "trojan": case "vless":
            bool vless=u.Scheme=="vless";
            o["type"]=u.Scheme;
            if(vless){
                if(auth.Length!=1||Take("encryption","none")!="none")throw new FormatException();
                o["uuid"]=Guid.Parse(user).ToString();
                var flow=Take("flow");
                if(flow=="xtls-rprx-vision")o["flow"]=flow;
                else if(flow!="")throw new FormatException();
            }else o["password"]=Required(Decode(u.UserInfo));
            var security=Take("security",vless?"":"tls");
            if(security is not ("reality" or "tls"))throw new FormatException();
            if(security=="reality"&&!q.ContainsKey("sni"))throw new FormatException();
            var tls=Tls();
            var fingerprint=Take("fp",security=="reality"?"chrome":"");
            if(fingerprint!="")tls["utls"]=new JsonObject{["enabled"]=true,["fingerprint"]=fingerprint};
            if(security=="reality"){
                string key=Required(Take("pbk")),id=Take("sid");
                if(Unpack(key).Length!=32||id.Length>16||id.Length%2!=0||!id.All(Uri.IsHexDigit))throw new FormatException();
                tls["reality"]=new JsonObject{["enabled"]=true,["public_key"]=key,["short_id"]=id};
            }
            o["tls"]=tls;
            switch(Take("type","tcp")){
            case "tcp":case "raw": if(Take("headerType","none")!="none")throw new FormatException();break;
            case "grpc":o["transport"]=new JsonObject{["type"]="grpc",["service_name"]=Take("serviceName")};break;
            case "ws":
                var ws=new JsonObject{["type"]="ws",["path"]=Take("path","/")};
                if(q.ContainsKey("host"))ws["headers"]=new JsonObject{["Host"]=Host(Take("host"))};
                o["transport"]=ws;break;
            default:throw new FormatException();
            }
            break;
        default: throw new FormatException();
        }
        if(q.Count!=0)throw new FormatException();
        return o;
    }
    static int Port(int p)=>p is >0 and <=65535?p:throw new FormatException();
}
