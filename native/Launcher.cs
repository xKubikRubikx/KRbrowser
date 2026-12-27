using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Windows.Forms;
using System.Diagnostics;
using System.Reflection;
using System.Text;
using System.Web.Script.Serialization;
[assembly: AssemblyTitle("KRbrowser")]
[assembly: AssemblyProduct("KRbrowser")]
[assembly: AssemblyCompany("Kubik Rubik")]
[assembly: AssemblyVersion("3.2.12.0")]
[assembly: AssemblyFileVersion("3.2.12.0")]

internal static class Launcher {
    static bool ValidateBookmarkNode(object obj, int depth) {
        if (depth > 96) return false;
        var dict = obj as Dictionary<string, object>;
        if (dict == null) return false;
        object typeObj;
        if (!dict.TryGetValue("type", out typeObj)) return false;
        string t = typeObj as string;
        if (t == "url") {
            if (dict.ContainsKey("children")) return false;
            object urlObj;
            if (!dict.TryGetValue("url", out urlObj) || string.IsNullOrEmpty(urlObj as string)) return false;
            return true;
        }
        if (t == "folder") {
            object chObj;
            if (dict.TryGetValue("children", out chObj) && chObj != null) {
                var arr = chObj as IEnumerable;
                if (arr == null || chObj is string) return false;
                foreach (var child in arr) {
                    if (!ValidateBookmarkNode(child, depth + 1)) return false;
                }
            }
            return true;
        }
        return false;
    }

    static bool IsBookmarksFileHealthy(string filePath) {
        try {
            if (!File.Exists(filePath)) return true;
            var fi = new FileInfo(filePath);
            if (fi.Length == 0 || fi.Length > 32L * 1024 * 1024) return false;
            string text = File.ReadAllText(filePath, Encoding.UTF8);
            var ser = new JavaScriptSerializer { MaxJsonLength = 32 * 1024 * 1024, RecursionLimit = 128 };
            var root = ser.Deserialize<Dictionary<string, object>>(text);
            if (root == null) return false;
            object rootsObj;
            if (!root.TryGetValue("roots", out rootsObj)) return false;
            var roots = rootsObj as Dictionary<string, object>;
            if (roots == null || !roots.ContainsKey("bookmark_bar")) return false;
            foreach (string key in new[] { "bookmark_bar", "other", "synced" }) {
                object nodeObj;
                if (roots.TryGetValue(key, out nodeObj) && nodeObj != null) {
                    if (!ValidateBookmarkNode(nodeObj, 0)) return false;
                }
            }
            return true;
        } catch {
            return false;
        }
    }

    static void RepairBrokenBookmarksIfNeeded(string dataDir) {
        try {
            string profileDir = Path.Combine(dataDir, "Default");
            if (!Directory.Exists(profileDir)) return;
            string bm = Path.Combine(profileDir, "Bookmarks");
            string bak = Path.Combine(profileDir, "Bookmarks.bak");
            string stamp = DateTime.Now.ToString("yyyyMMdd-HHmmss");
            if (File.Exists(bm) && !IsBookmarksFileHealthy(bm)) {
                File.Move(bm, Path.Combine(profileDir, "Bookmarks.corrupt-" + stamp + ".bak"));
                if (File.Exists(bak)) {
                    if (IsBookmarksFileHealthy(bak)) {
                        File.Copy(bak, bm, false);
                    } else {
                        File.Move(bak, Path.Combine(profileDir, "Bookmarks.bak.corrupt-" + stamp + ".bak"));
                    }
                }
            } else if (!File.Exists(bm) && File.Exists(bak) && !IsBookmarksFileHealthy(bak)) {
                File.Move(bak, Path.Combine(profileDir, "Bookmarks.bak.corrupt-" + stamp + ".bak"));
            }
        } catch { }
    }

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
            RepairBrokenBookmarksIfNeeded(data);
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

