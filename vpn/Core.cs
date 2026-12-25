using System.Diagnostics;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text.Json.Nodes;
using Microsoft.Win32.SafeHandles;

namespace KRNet;

sealed class Core:IDisposable {
    // The private job owns only the network process, never Chromium or Windows services.
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)]
    static extern SafeFileHandle CreateJobObjectW(IntPtr security,string? name);
    [DllImport("kernel32.dll",SetLastError=true)]
    static extern bool SetInformationJobObject(SafeFileHandle job,int type,IntPtr info,uint size);
    [DllImport("kernel32.dll",SetLastError=true)]
    static extern bool AssignProcessToJobObject(SafeFileHandle job,IntPtr process);
    readonly SafeFileHandle job=CreateJobObjectW(IntPtr.Zero,null);
    Process? engine;
    static string PathFor(string file)=>Path.Combine(AppContext.BaseDirectory,file);
    static void Verify(string file,string digest){
        using var stream=File.OpenRead(PathFor(file));
        if(Convert.ToHexString(SHA256.HashData(stream))!=digest)throw new InvalidDataException();
    }
    public Core(){
        if(!Environment.Is64BitProcess||job.IsInvalid)throw new InvalidOperationException();
        // JOBOBJECT_EXTENDED_LIMIT_INFORMATION for Windows x64. LimitFlags at offset 16.
        IntPtr limits=Marshal.AllocHGlobal(144);
        try{
            Marshal.Copy(new byte[144],0,limits,144);
            Marshal.WriteInt32(limits,16,0x2000);
            if(!SetInformationJobObject(job,9,limits,144))throw new InvalidOperationException();
        }finally{Marshal.FreeHGlobal(limits);}
    }
    static JsonObject Config(string[] links,string mode,string[] domains,int port,string? probe){
        var outbounds=new JsonArray();
        var tags=new JsonArray();
        if(links.Length==0||mode is not ("all" or "only" or "except"))throw new FormatException();
        for(int i=0;i<links.Length;i++){
            string tag="server"+i;
            outbounds.Add(Links.Parse(links[i],tag));tags.Add(tag);
        }
        var via="server0";
        if(links.Length>1){
            if(!Uri.TryCreate(probe,UriKind.Absolute,out var test)||test.UserInfo!=""||
                (test.Scheme!="https"&&!(test.IsLoopback&&test.Scheme=="http")))throw new FormatException();
            via="pool";
            outbounds.Add(new JsonObject{["type"]="urltest",["tag"]=via,["outbounds"]=tags,["url"]=test.AbsoluteUri,
                ["interval"]="1m",["tolerance"]=100,["interrupt_exist_connections"]=true});
        }
        var rules=new JsonArray();
        outbounds.Add(new JsonObject{["type"]="direct",["tag"]="local"});
        rules.Add(new JsonObject{["ip_is_private"]=true,["action"]="route",["outbound"]="local"});
        rules.Add(new JsonObject{["domain_suffix"]=new JsonArray("localhost","local"),["action"]="route",["outbound"]="local"});
        if(mode!="all"){
            var suffixes=new JsonArray();
            foreach(var s in domains.Select(x=>Links.Host(x.TrimStart('.'))).Distinct())suffixes.Add(s);
            if(suffixes.Count==0)throw new FormatException();
            rules.Add(new JsonObject{["domain_suffix"]=suffixes,["action"]="route",["outbound"]=mode=="only"?via:"local"});
        }
        return new JsonObject{
            ["log"]=new JsonObject{["disabled"]=true},
            ["inbounds"]=new JsonArray(new JsonObject{["type"]="mixed",["listen"]="127.0.0.1",["listen_port"]=port}),
            ["outbounds"]=outbounds,["route"]=new JsonObject{["rules"]=rules,["final"]=mode=="only"?"local":via}
        };
    }
    Process Spawn(string verb){
        Verify("sing-box.exe","3B05BED4DCBFCAF2CEA3DE786486D8BCC0354582B104A31DB67C3A7C27FF9B2C");
        Verify("libcronet.dll","605AF9EFEB8DAEAB3926F6C3F34E0F075EDF31645E2952BE2E2A5DCA13A97FC2");
        var psi=new ProcessStartInfo(PathFor("sing-box.exe"),verb+" -c stdin"){
            WorkingDirectory=AppContext.BaseDirectory,UseShellExecute=false,CreateNoWindow=true,
            RedirectStandardError=true,RedirectStandardOutput=true,RedirectStandardInput=true
        };
        foreach(var key in new[]{"HTTP_PROXY","HTTPS_PROXY","ALL_PROXY","GODEBUG","SSL_CERT_FILE","SSL_CERT_DIR"})psi.Environment.Remove(key);
        var process=Process.Start(psi)??throw new InvalidOperationException();
        if(!AssignProcessToJobObject(job,process.Handle)){
            if(!process.HasExited)process.Kill();process.Dispose();throw new InvalidOperationException();
        }
        process.BeginErrorReadLine();process.BeginOutputReadLine();
        return process;
    }
    static async Task Send(Process process,JsonObject config){
        var bytes=System.Text.Json.JsonSerializer.SerializeToUtf8Bytes(config);
        try{await process.StandardInput.BaseStream.WriteAsync(bytes);}
        finally{CryptographicOperations.ZeroMemory(bytes);process.StandardInput.Close();}
    }
    public async Task Check(string link){
        var config=Config([link],"all",[],16118,null);
        using var child=Spawn("check");
        try{
            await Send(child,config);
            await child.WaitForExitAsync().WaitAsync(TimeSpan.FromSeconds(15));
            if(child.ExitCode!=0)throw new FormatException();
        }finally{if(!child.HasExited)child.Kill();}
    }
    public async Task CheckBatch(string[] links){
        if(links.Length==0)throw new FormatException();
        var outbounds=new JsonArray();
        for(int i=0;i<links.Length;i++) outbounds.Add(Links.Parse(links[i],"s"+i));
        outbounds.Add(new JsonObject{["type"]="direct",["tag"]="local"});
        var config=new JsonObject{
            ["log"]=new JsonObject{["disabled"]=true},
            ["inbounds"]=new JsonArray(new JsonObject{["type"]="mixed",["listen"]="127.0.0.1",["listen_port"]=16118}),
            ["outbounds"]=outbounds,
            ["route"]=new JsonObject{["final"]="s0"}
        };
        using var child=Spawn("check");
        try{
            await Send(child,config);
            await child.WaitForExitAsync().WaitAsync(TimeSpan.FromSeconds(15));
            if(child.ExitCode!=0)throw new FormatException();
        }finally{if(!child.HasExited)child.Kill();}
    }
    public bool Running=>engine is {HasExited:false};
    public int Port{get;private set;}
    public async Task<int> Start(string[] links,string mode,string[] domains,string? probe){
        int port=Port;
        if(port==0){
            using var reserved=new TcpListener(IPAddress.Loopback,0);
            reserved.Start();port=((IPEndPoint)reserved.LocalEndpoint).Port;
        }
        var config=Config(links,mode,domains,port,probe);
        Stop();
        try{
            engine=Spawn("run");
            await Send(engine,config);
            for(int attempt=0;attempt<100&&!engine.HasExited;attempt++){
                using var tcp=new TcpClient();
                try{
                    await tcp.ConnectAsync(IPAddress.Loopback,port);
                    if(!engine.HasExited){Port=port;return port;}
                }catch(SocketException){}
                await Task.Delay(60);
            }
            throw new InvalidOperationException();
        }catch{Stop();throw;}
    }
    public void Stop(){
        if(engine==null)return;
        if(!engine.HasExited){engine.Kill();engine.WaitForExit(4000);}
        engine.Dispose();engine=null;
    }
    public void Dispose(){try{Stop();}finally{job.Dispose();}}
}
