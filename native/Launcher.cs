using System;
using System.IO;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Windows.Forms;
using System.Diagnostics;
using System.Reflection;
using System.Text;
[assembly: AssemblyTitle("KRbrowser")]
[assembly: AssemblyProduct("KRbrowser")]
[assembly: AssemblyCompany("Kubik Rubik")]
[assembly: AssemblyVersion("3.2.0.0")]
[assembly: AssemblyFileVersion("3.2.0.0")]

internal static class Launcher {
    [STAThread]
    static int Main(string[] args) {
        try {
            string root=AppDomain.CurrentDomain.BaseDirectory;
            string app=Path.Combine(root,"Application");
            string engine=Path.Combine(app,"chrome.exe");
            if(!File.Exists(engine))throw new FileNotFoundException("Не найден движок KRbrowser.");
            // Same restricted AppContainer read/execute access as Chromium out/KR.
            if((File.GetAttributes(app) & FileAttributes.ReparsePoint)!=0)
                throw new IOException("Application must be a regular directory.");
            var sid=new SecurityIdentifier("S-1-15-2-2");
            var acl=Directory.GetAccessControl(app,AccessControlSections.Access);
            var flagsForChildren=InheritanceFlags.ContainerInherit|InheritanceFlags.ObjectInherit;
            bool ready=false;
            foreach(FileSystemAccessRule item in acl.GetAccessRules(true,true,typeof(SecurityIdentifier))){
                if(item.IdentityReference.Equals(sid)&&item.AccessControlType==AccessControlType.Allow&&
                   (item.InheritanceFlags&flagsForChildren)==flagsForChildren&&
                   (item.FileSystemRights&FileSystemRights.ReadAndExecute)==FileSystemRights.ReadAndExecute)ready=true;
            }
            if(!ready){
                acl.AddAccessRule(new FileSystemAccessRule(sid,FileSystemRights.ReadAndExecute,
                    flagsForChildren,PropagationFlags.None,AccessControlType.Allow));
                Directory.SetAccessControl(app,acl);
            }
            string data=Path.Combine(root,"Data");
            string preferences=Path.Combine(data,"Default","Preferences");
            string localState=Path.Combine(data,"Local State");
            if(!Directory.Exists(data)){
                Directory.CreateDirectory(Path.GetDirectoryName(preferences));
                const string initial=@"{""browser"":{""check_default_browser"":false,""has_seen_welcome_page"":true},""translate"":{""enabled"":false},""autofill"":{""payment_cvc_storage"":false},""signin"":{""allowed"":false},""alternate_error_pages"":{""enabled"":false},""url_keyed_anonymized_data_collection"":{""enabled"":false}}";
                using(var file=new FileStream(preferences,FileMode.CreateNew,FileAccess.Write,FileShare.None))
                using(var writer=new StreamWriter(file,new UTF8Encoding(false)))writer.Write(initial);
            }
            if(!File.Exists(localState)){
                Directory.CreateDirectory(data);
                const string initialLocal=@"{""background_mode"":{""enabled"":false}}";
                using(var file=new FileStream(localState,FileMode.CreateNew,FileAccess.Write,FileShare.None))
                using(var writer=new StreamWriter(file,new UTF8Encoding(false)))writer.Write(initialLocal);
            }
            string flags="--user-data-dir=\""+data+"\" --no-first-run --no-default-browser-check --lang=ru --force-dark-mode --disable-quic";
            if(args.Length>0){
                Uri url;
                if(args.Length!=1 || !Uri.TryCreate(args[0],UriKind.Absolute,out url) ||
                   (url.Scheme!=Uri.UriSchemeHttp&&url.Scheme!=Uri.UriSchemeHttps) ||
                   url.UserInfo.Length>0 || url.AbsoluteUri.Contains("\""))return 2;
                flags+=" -- \""+url.AbsoluteUri+"\"";
            }
            Process.Start(new ProcessStartInfo(engine,flags){UseShellExecute=false,WorkingDirectory=app});
            return 0;
        } catch(Exception error){
            MessageBox.Show(error.Message,"KRbrowser",MessageBoxButtons.OK,MessageBoxIcon.Error);
            return 1;
        }
    }
}

