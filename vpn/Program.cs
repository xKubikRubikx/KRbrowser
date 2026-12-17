using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace KRNet;
record Endpoint(string Id,string Label,string Link);
sealed class Vault {
    readonly string file;
    static readonly byte[] salt=Encoding.ASCII.GetBytes("KRbrowser network vault v1");
    public List<Endpoint> Entries{get;private set;}=[];
    public Vault(string root){
        Directory.CreateDirectory(root);
        file=Path.Combine(root,"servers.krvault");
        if(!File.Exists(file))return;
        var bytes=ProtectedData.Unprotect(File.ReadAllBytes(file),salt,DataProtectionScope.CurrentUser);
        try{Entries=JsonSerializer.Deserialize<List<Endpoint>>(bytes)??throw new InvalidDataException();}
        finally{CryptographicOperations.ZeroMemory(bytes);}
    }
    public void Commit(List<Endpoint> entries){
        var bytes=JsonSerializer.SerializeToUtf8Bytes(entries);
        try{
            var encrypted=ProtectedData.Protect(bytes,salt,DataProtectionScope.CurrentUser);
            var temp=file+"."+Guid.NewGuid().ToString("N")+".tmp";
            using(var stream=new FileStream(temp,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
                stream.Write(encrypted);
                stream.Flush(true);
            }
            File.Move(temp,file,true);
            Entries=entries;
        }finally{CryptographicOperations.ZeroMemory(bytes);}
    }
    public Endpoint Get(string id)=>Entries.Single(s=>s.Id==id);
}
static class Program {
    static string Text(JsonObject cmd,string field)=>cmd[field]?.GetValue<string>()??"";
    static string[] Strings(JsonObject cmd,string field)=>cmd[field]?.AsArray().Select(x=>x!.GetValue<string>()).ToArray()??[];
    static string Label(string name){
        name=name.Trim();
        if(name.Length is 0 or >120||name.Contains("://")||name.Any(char.IsControl))throw new FormatException();
        return name;
    }
    static string[] active=[];
    static async Task<object> Execute(Core core,Vault vault,JsonObject cmd){
        string id=Text(cmd,"id");
        var entries=vault.Entries.ToList();
        switch(Text(cmd,"op")){
        case "list":
            return new {ok=true,servers=entries.Select(s=>new {id=s.Id,label=s.Label,protocol=Links.Parse(s.Link,"s")["type"]}).ToArray()};
        case "status":
            return new {ok=true,running=core.Running,port=core.Running?core.Port:0,active=core.Running?active:[]};
        case "check":
            await core.Check(Text(cmd,"link"));return new {ok=true};
        case "put":
            if(active.Contains(id)&&core.Running)throw new InvalidOperationException();
            var link=Text(cmd,"link").Trim();
            if(id.Length==0)id=Guid.NewGuid().ToString("N");
            else{
                var existing=vault.Get(id);
                if(link=="")link=existing.Link;
                entries.Remove(existing);
            }
            var label=Label(Text(cmd,"label"));
            await core.Check(link);
            entries.Add(new Endpoint(id,label,link));vault.Commit(entries);
            return new {ok=true,id};
        case "remove":
            if(core.Running&&active.Contains(id))throw new InvalidOperationException();
            entries.Remove(vault.Get(id));vault.Commit(entries);return new {ok=true};
        case "start":
            var ids=Strings(cmd,"ids").Distinct().ToArray();
            var links=ids.Select(i=>vault.Get(i).Link).ToArray();
            var port=await core.Start(links,Text(cmd,"mode"),Strings(cmd,"domains"),Text(cmd,"probe"));
            active=ids;
            return new {ok=true,port};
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
