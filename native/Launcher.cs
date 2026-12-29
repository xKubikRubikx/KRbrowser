using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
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
// AssemblyVersion and AssemblyFileVersion are auto-generated from VERSION by native/package.ps1

internal static class Launcher {
    static bool IsRussianWindows() {
        try {
            return string.Equals(
                CultureInfo.CurrentUICulture.TwoLetterISOLanguageName,
                "ru",
                StringComparison.OrdinalIgnoreCase);
        } catch {
            return false;
        }
    }

    static string DefaultAppLocale() {
        return IsRussianWindows() ? "ru" : "en-US";
    }

    static string DefaultAcceptLanguages() {
        return IsRussianWindows() ? "ru-RU,ru,en-US,en" : "en-US,en";
    }

    static string ExtractJsonStringField(string text, string key) {
        if (string.IsNullOrEmpty(text)) return null;
        string needle = "\"" + key + "\"";
        int idx = text.IndexOf(needle, StringComparison.Ordinal);
        if (idx < 0) return null;
        idx += needle.Length;
        while (idx < text.Length && (text[idx] == ' ' || text[idx] == '\t' || text[idx] == '\r' || text[idx] == '\n')) idx++;
        if (idx >= text.Length || text[idx] != ':') return null;
        idx++;
        while (idx < text.Length && (text[idx] == ' ' || text[idx] == '\t' || text[idx] == '\r' || text[idx] == '\n')) idx++;
        if (idx >= text.Length || text[idx] != '"') return null;
        idx++;
        int start = idx;
        while (idx < text.Length && text[idx] != '"' && text[idx] != '\\') idx++;
        if (idx < text.Length && text[idx] == '"') return text.Substring(start, idx - start);
        return null;
    }

    static string ReadKrUiLang(string preferencesPath) {
        try {
            if (!File.Exists(preferencesPath)) return "auto";
            string txt = File.ReadAllText(preferencesPath, Encoding.UTF8);
            string fast = ExtractJsonStringField(txt, "ui_lang");
            if (fast == "ru" || fast == "en" || fast == "auto") return fast;
            var ser = new JavaScriptSerializer { MaxJsonLength = 32 * 1024 * 1024, RecursionLimit = 128 };
            var root = ser.Deserialize<Dictionary<string, object>>(txt);
            if (root == null) return "auto";
            object krObj;
            if (root.TryGetValue("kr", out krObj)) {
                var kr = krObj as Dictionary<string, object>;
                object ul;
                if (kr != null && kr.TryGetValue("ui_lang", out ul)) {
                    string s = ul as string;
                    if (s == "ru" || s == "en" || s == "auto") return s;
                }
            }
        } catch { }
        return "auto";
    }

    static void SyncLocalStateLocale(string localStatePath, string preferencesPath) {
        try {
            string txt = File.Exists(localStatePath) ? File.ReadAllText(localStatePath, Encoding.UTF8) : null;
            string uiLang = ReadKrUiLang(preferencesPath);
            string fastExisting = ExtractJsonStringField(txt, "app_locale");
            string fastTarget = uiLang == "ru" ? "ru" : (uiLang == "en" ? "en-US" : DefaultAppLocale());
            if (!string.IsNullOrEmpty(fastExisting)) {
                if (uiLang == "auto" && fastExisting != "ru" && fastExisting != "en-US") return;
                if (string.Equals(fastExisting, fastTarget, StringComparison.Ordinal)) return;
            }
            var ser = new JavaScriptSerializer { MaxJsonLength = 32 * 1024 * 1024, RecursionLimit = 128 };
            Dictionary<string, object> root = null;
            if (!string.IsNullOrWhiteSpace(txt)) {
                root = ser.Deserialize<Dictionary<string, object>>(txt);
            }
            if (root == null) {
                root = new Dictionary<string, object>();
                root["background_mode"] = new Dictionary<string, object> { { "enabled", false } };
            }
            Dictionary<string, object> intl = null;
            object intlObj;
            if (root.TryGetValue("intl", out intlObj)) {
                intl = intlObj as Dictionary<string, object>;
            }
            string existing = null;
            if (intl != null) {
                object locObj;
                if (intl.TryGetValue("app_locale", out locObj)) existing = locObj as string;
            }
            string target = null;
            if (uiLang == "ru") {
                target = "ru";
            } else if (uiLang == "en") {
                target = "en-US";
            } else {
                if (string.IsNullOrWhiteSpace(existing) || existing == "ru" || existing == "en-US") {
                    target = DefaultAppLocale();
                }
            }
            if (!string.IsNullOrEmpty(target) && !string.Equals(existing, target, StringComparison.Ordinal)) {
                if (intl == null) {
                    intl = new Dictionary<string, object>();
                    root["intl"] = intl;
                }
                intl["app_locale"] = target;
                File.WriteAllText(localStatePath, ser.Serialize(root), new UTF8Encoding(false));
            }
        } catch { }
    }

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
            string marker = Path.Combine(profileDir, ".kr-bm-ok");
            if (File.Exists(bm)) {
                var fi = new FileInfo(bm);
                string sig = fi.Length.ToString() + ":" + fi.LastWriteTimeUtc.Ticks.ToString();
                if (File.Exists(marker) && File.ReadAllText(marker, Encoding.UTF8) == sig) return;
                if (IsBookmarksFileHealthy(bm)) {
                    try { File.WriteAllText(marker, sig, new UTF8Encoding(false)); } catch { }
                    return;
                }
                string stamp = DateTime.Now.ToString("yyyyMMdd-HHmmss");
                File.Move(bm, Path.Combine(profileDir, "Bookmarks.corrupt-" + stamp + ".bak"));
                try { if (File.Exists(marker)) File.Delete(marker); } catch { }
                if (File.Exists(bak)) {
                    if (IsBookmarksFileHealthy(bak)) {
                        File.Copy(bak, bm, false);
                    } else {
                        File.Move(bak, Path.Combine(profileDir, "Bookmarks.bak.corrupt-" + stamp + ".bak"));
                    }
                }
            } else if (File.Exists(bak) && !IsBookmarksFileHealthy(bak)) {
                string stamp = DateTime.Now.ToString("yyyyMMdd-HHmmss");
                File.Move(bak, Path.Combine(profileDir, "Bookmarks.bak.corrupt-" + stamp + ".bak"));
            }
        } catch { }
    }

    static void EnsureAppAcl(string app, string dataDir) {
        string marker = Path.Combine(dataDir, ".kr-acl-ok");
        try {
            if (File.Exists(marker) && string.Equals(File.ReadAllText(marker, Encoding.UTF8), app, StringComparison.OrdinalIgnoreCase)) {
                return;
            }
        } catch { }
        var sid = new SecurityIdentifier("S-1-15-2-2");
        var acl = Directory.GetAccessControl(app, AccessControlSections.Access);
        var flagsForChildren = InheritanceFlags.ContainerInherit | InheritanceFlags.ObjectInherit;
        bool ready = false;
        foreach (FileSystemAccessRule item in acl.GetAccessRules(true, true, typeof(SecurityIdentifier))) {
            if (item.IdentityReference.Equals(sid) && item.AccessControlType == AccessControlType.Allow &&
               (item.InheritanceFlags & flagsForChildren) == flagsForChildren &&
               (item.FileSystemRights & FileSystemRights.ReadAndExecute) == FileSystemRights.ReadAndExecute) ready = true;
        }
        if (!ready) {
            acl.AddAccessRule(new FileSystemAccessRule(sid, FileSystemRights.ReadAndExecute,
                flagsForChildren, PropagationFlags.None, AccessControlType.Allow));
            Directory.SetAccessControl(app, acl);
        }
        try {
            if (Directory.Exists(dataDir)) File.WriteAllText(marker, app, new UTF8Encoding(false));
        } catch { }
    }

    [STAThread]
    static int Main(string[] args) {
        bool ru = IsRussianWindows();
        try {
            string root=AppDomain.CurrentDomain.BaseDirectory;
            string app=Path.Combine(root,"Application");
            string engine=Path.Combine(app,"chrome.exe");
            if(!File.Exists(engine))throw new FileNotFoundException(ru?"Не найден движок KRbrowser.":"KRbrowser engine not found.");
            // Same restricted AppContainer read/execute access as Chromium out/KR.
            if((File.GetAttributes(app) & FileAttributes.ReparsePoint)!=0)
                throw new IOException(ru?"Папка Application должна быть обычным каталогом.":"Application must be a regular directory.");
            string data=Path.Combine(root,"Data");
            string preferences=Path.Combine(data,"Default","Preferences");
            string localState=Path.Combine(data,"Local State");
            if(!Directory.Exists(data)){
                Directory.CreateDirectory(Path.GetDirectoryName(preferences));
                string initial="{\"browser\":{\"check_default_browser\":false,\"has_seen_welcome_page\":true},\"intl\":{\"accept_languages\":\""+DefaultAcceptLanguages()+"\"},\"kr\":{\"ui_lang\":\"auto\"},\"translate\":{\"enabled\":false},\"autofill\":{\"payment_cvc_storage\":false},\"signin\":{\"allowed\":false},\"alternate_error_pages\":{\"enabled\":false},\"url_keyed_anonymized_data_collection\":{\"enabled\":false}}";
                using(var file=new FileStream(preferences,FileMode.CreateNew,FileAccess.Write,FileShare.None))
                using(var writer=new StreamWriter(file,new UTF8Encoding(false)))writer.Write(initial);
            }
            EnsureAppAcl(app, data);
            if(!File.Exists(localState)){
                Directory.CreateDirectory(data);
                string initialLocal="{\"background_mode\":{\"enabled\":false},\"intl\":{\"app_locale\":\""+DefaultAppLocale()+"\"}}";
                using(var file=new FileStream(localState,FileMode.CreateNew,FileAccess.Write,FileShare.None))
                using(var writer=new StreamWriter(file,new UTF8Encoding(false)))writer.Write(initialLocal);
            } else {
                SyncLocalStateLocale(localState, preferences);
            }
            RepairBrokenBookmarksIfNeeded(data);
            string flags="--user-data-dir=\""+data+"\" --no-first-run --no-default-browser-check --force-dark-mode --disable-quic";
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
