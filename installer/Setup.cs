using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Web.Script.Serialization;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.AccessControl;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("KRbrowser Setup")]
[assembly: AssemblyProduct("KRbrowser")]
[assembly: AssemblyCompany("Kubik Rubik")]
// AssemblyVersion and AssemblyFileVersion are auto-generated from VERSION by installer/build-setup.ps1

internal static class I18n {
    private static string langOverride;

    internal static void SetOverride(string raw) {
        if (string.IsNullOrWhiteSpace(raw)) return;
        string s = raw.Trim().ToLowerInvariant();
        if (s.StartsWith("ru")) langOverride = "ru";
        else langOverride = "en";
    }

    internal static bool IsRu {
        get {
            if (!string.IsNullOrEmpty(langOverride)) return langOverride == "ru";
            try {
                return string.Equals(
                    CultureInfo.CurrentUICulture.TwoLetterISOLanguageName,
                    "ru",
                    StringComparison.OrdinalIgnoreCase);
            } catch {
                return false;
            }
        }
    }

    internal static string T(string ru, string en) {
        return IsRu ? ru : en;
    }

    internal static string DefaultAppLocale() {
        return IsRu ? "ru" : "en-US";
    }

    internal static string DefaultAcceptLanguages() {
        return IsRu ? "ru-RU,ru,en-US,en" : "en-US,en";
    }
}

internal static class Program {
    [DllImport("user32.dll")]
    private static extern bool SetProcessDPIAware();

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    internal static extern bool MoveFileEx(string lpExistingFileName, string lpNewFileName, int dwFlags);

    [DllImport("shell32.dll")]
    internal static extern void SHChangeNotify(int wEventId, uint uFlags, IntPtr dwItem1, IntPtr dwItem2);

    [STAThread]
    private static void Main(string[] args) {
        try { SetProcessDPIAware(); } catch { }
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        string snapPath = null;
        string installDirArg = null;
        bool silentUpdate = false;
        bool relaunch = false;
        for (int i = 0; i < args.Length; i++) {
            if (args[i] == "--screenshot" && i + 1 < args.Length) snapPath = args[++i];
            else if (args[i] == "--install-dir" && i + 1 < args.Length) installDirArg = args[++i];
            else if (args[i] == "--silent-update") silentUpdate = true;
            else if (args[i] == "--relaunch") relaunch = true;
            else if (args[i].StartsWith("--lang=", StringComparison.OrdinalIgnoreCase)) I18n.SetOverride(args[i].Substring(7));
            else if (args[i] == "--lang" && i + 1 < args.Length) I18n.SetOverride(args[++i]);
        }
        if (silentUpdate) {
            Application.Run(new SilentUpdateForm(installDirArg, relaunch));
            return;
        }
        Application.Run(new SetupForm(snapPath));
    }

    internal static string ReadEmbeddedVersion() {
        foreach (string res in new[] { "version.txt", "app.version" }) {
            try {
                using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream(res)) {
                    if (s == null) continue;
                    using (var r = new StreamReader(s)) {
                        string v = (r.ReadToEnd() ?? "").Trim();
                        if (!string.IsNullOrEmpty(v)) return v;
                    }
                }
            } catch { }
        }
        return Assembly.GetExecutingAssembly().GetName().Version.ToString(3);
    }

    internal static string DefaultInstallDir() {
        try {
            using (var key = Registry.CurrentUser.OpenSubKey(@"Software\Kubik Rubik\KRbrowser")) {
                var saved = key != null ? key.GetValue("InstallFolder") as string : null;
                if (!string.IsNullOrWhiteSpace(saved) && Path.IsPathRooted(saved)) {
                    return saved.Trim().TrimEnd('\\');
                }
            }
        } catch { }
        return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "KRbrowser");
    }

    internal static void StopRunningIn(string dir) {
        try {
            string appPrefix = Path.Combine(dir, "Application").TrimEnd('\\').ToLowerInvariant() + "\\";
            foreach (string procName in new[] { "chrome", "KRNet", "sing-box" }) {
                foreach (var proc in Process.GetProcessesByName(procName)) {
                    try {
                        string p = proc.MainModule != null ? proc.MainModule.FileName : null;
                        if (p != null && p.ToLowerInvariant().StartsWith(appPrefix)) {
                            proc.Kill();
                            proc.WaitForExit(3000);
                        }
                    } catch { }
                }
            }
        } catch { }
    }

    private static bool ValidateBookmarkNode(object obj, int depth) {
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

    internal static bool IsBookmarksFileHealthy(string filePath) {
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

    internal static void RepairBrokenBookmarksIfNeeded(string targetDir) {
        try {
            string profileDir = Path.Combine(targetDir, "Data", "Default");
            if (!Directory.Exists(profileDir)) return;
            string bm = Path.Combine(profileDir, "Bookmarks");
            string bak = Path.Combine(profileDir, "Bookmarks.bak");
            string stamp = DateTime.Now.ToString("yyyyMMdd-HHmmss");
            if (File.Exists(bm) && !IsBookmarksFileHealthy(bm)) {
                string backupName = Path.Combine(profileDir, "Bookmarks.corrupt-" + stamp + ".bak");
                File.Move(bm, backupName);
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

    private static string ReadKrUiLang(string prefsPath) {
        try {
            if (!File.Exists(prefsPath)) return "auto";
            var ser = new JavaScriptSerializer { MaxJsonLength = 32 * 1024 * 1024, RecursionLimit = 128 };
            var root = ser.Deserialize<Dictionary<string, object>>(File.ReadAllText(prefsPath, Encoding.UTF8));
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

    private static void SyncLocalStateLocale(string localStatePath, string prefsPath) {
        try {
            var ser = new JavaScriptSerializer { MaxJsonLength = 32 * 1024 * 1024, RecursionLimit = 128 };
            Dictionary<string, object> root = null;
            if (File.Exists(localStatePath)) {
                string txt = File.ReadAllText(localStatePath, Encoding.UTF8);
                if (!string.IsNullOrWhiteSpace(txt)) {
                    root = ser.Deserialize<Dictionary<string, object>>(txt);
                }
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
            string uiLang = ReadKrUiLang(prefsPath);
            string target = null;
            if (uiLang == "ru") target = "ru";
            else if (uiLang == "en") target = "en-US";
            else if (string.IsNullOrWhiteSpace(existing) || existing == "ru" || existing == "en-US") {
                target = I18n.DefaultAppLocale();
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

    internal static void EnsureRuntimePermissionsAndData(string targetDir) {
        try {
            string app = Path.Combine(targetDir, "Application");
            if (Directory.Exists(app) && (File.GetAttributes(app) & FileAttributes.ReparsePoint) == 0) {
                var sid = new SecurityIdentifier("S-1-15-2-2");
                var acl = Directory.GetAccessControl(app, AccessControlSections.Access);
                var flags = InheritanceFlags.ContainerInherit | InheritanceFlags.ObjectInherit;
                bool ready = false;
                foreach (FileSystemAccessRule item in acl.GetAccessRules(true, true, typeof(SecurityIdentifier))) {
                    if (item.IdentityReference.Equals(sid) && item.AccessControlType == AccessControlType.Allow &&
                        (item.InheritanceFlags & flags) == flags &&
                        (item.FileSystemRights & FileSystemRights.ReadAndExecute) == FileSystemRights.ReadAndExecute) {
                        ready = true;
                    }
                }
                if (!ready) {
                    acl.AddAccessRule(new FileSystemAccessRule(sid, FileSystemRights.ReadAndExecute,
                        flags, PropagationFlags.None, AccessControlType.Allow));
                    Directory.SetAccessControl(app, acl);
                }
            }
            string data = Path.Combine(targetDir, "Data");
            string prefs = Path.Combine(data, "Default", "Preferences");
            string localState = Path.Combine(data, "Local State");
            if (!Directory.Exists(data)) {
                Directory.CreateDirectory(Path.GetDirectoryName(prefs));
                string initial = "{\"browser\":{\"check_default_browser\":false,\"has_seen_welcome_page\":true},\"intl\":{\"accept_languages\":\"" + I18n.DefaultAcceptLanguages() + "\"},\"kr\":{\"ui_lang\":\"auto\"},\"translate\":{\"enabled\":false},\"autofill\":{\"payment_cvc_storage\":false},\"signin\":{\"allowed\":false},\"alternate_error_pages\":{\"enabled\":false},\"url_keyed_anonymized_data_collection\":{\"enabled\":false}}";
                File.WriteAllText(prefs, initial, new UTF8Encoding(false));
            }
            if (!File.Exists(localState)) {
                Directory.CreateDirectory(data);
                File.WriteAllText(localState, "{\"background_mode\":{\"enabled\":false},\"intl\":{\"app_locale\":\"" + I18n.DefaultAppLocale() + "\"}}", new UTF8Encoding(false));
            } else {
                SyncLocalStateLocale(localState, prefs);
            }
            RepairBrokenBookmarksIfNeeded(targetDir);
            ApplyShortcutAppUserModelIds();
        } catch { }
    }

    [StructLayout(LayoutKind.Sequential, Pack = 4)]
    private struct PROPERTYKEY { public Guid fmtid; public uint pid; }
    [StructLayout(LayoutKind.Explicit)]
    private struct PROPVARIANT { [FieldOffset(0)] public ushort vt; [FieldOffset(8)] public IntPtr ptr; [FieldOffset(16)] public IntPtr pad; }
    [ComImport, Guid("00021401-0000-0000-C000-000000000046")]
    private class ShellLinkCom { }
    [ComImport, Guid("0000010b-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IPersistFileCom {
        void GetClassID(out Guid pClassID);
        int IsDirty();
        void Load([MarshalAs(UnmanagedType.LPWStr)] string pszFileName, uint dwMode);
        void Save([MarshalAs(UnmanagedType.LPWStr)] string pszFileName, bool fRemember);
        void SaveCompleted([MarshalAs(UnmanagedType.LPWStr)] string pszFileName);
        void GetCurFile([MarshalAs(UnmanagedType.LPWStr)] out string ppszFileName);
    }
    [ComImport, Guid("886d8eeb-8cf2-4446-8d02-cdba1dbdcf99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IPropertyStoreCom {
        int GetCount(out uint cProps);
        int GetAt(uint iProp, out PROPERTYKEY pkey);
        int GetValue(ref PROPERTYKEY key, out PROPVARIANT pv);
        int SetValue(ref PROPERTYKEY key, ref PROPVARIANT pv);
        int Commit();
    }

    internal static string ComputeKrAppUserModelId() {
        string sid = WindowsIdentity.GetCurrent().User.Value;
        byte[] md5;
        using (var h = MD5.Create()) md5 = h.ComputeHash(Encoding.ASCII.GetBytes(sid));
        const string alpha = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
        var sb = new StringBuilder(26);
        int bits = 0, val = 0;
        foreach (byte b in md5) {
            val = (val << 8) | b;
            bits += 8;
            while (bits >= 5) { bits -= 5; sb.Append(alpha[(val >> bits) & 31]); }
        }
        if (bits > 0) sb.Append(alpha[(val << (5 - bits)) & 31]);
        string raw = "KRbrowser." + sb.ToString();
        if (raw.Length > 31) {
            raw = raw.Substring(0, 31 / 2) + raw.Substring(raw.Length - ((31 + 1) / 2));
        }
        return raw + ".Data.Default";
    }

    internal static void ApplyShortcutAppUserModelIds() {
        try {
            string appId = ComputeKrAppUserModelId();
            string[] paths = new[] {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "KRbrowser.lnk"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "KRbrowser.lnk"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), @"Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar\KRbrowser.lnk")
            };
            var key = new PROPERTYKEY { fmtid = new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3"), pid = 5 };
            foreach (string p in paths) {
                if (!File.Exists(p)) continue;
                try {
                    object link = new ShellLinkCom();
                    var pf = (IPersistFileCom)link;
                    pf.Load(p, 2);
                    var ps = (IPropertyStoreCom)link;
                    var pv = new PROPVARIANT { vt = 31, ptr = Marshal.StringToCoTaskMemUni(appId) };
                    try {
                        ps.SetValue(ref key, ref pv);
                        ps.Commit();
                        pf.Save(p, true);
                    } finally {
                        Marshal.FreeCoTaskMem(pv.ptr);
                    }
                } catch { }
            }
        } catch { }
    }

    internal static void LaunchBrowser(string targetDir) {
        EnsureRuntimePermissionsAndData(targetDir);
        string app = Path.Combine(targetDir, "Application");
        string engine = Path.Combine(app, "chrome.exe");
        string data = Path.Combine(targetDir, "Data");
        if (File.Exists(engine)) {
            string flags = "--user-data-dir=\"" + data + "\" --no-first-run --no-default-browser-check --force-dark-mode --disable-quic";
            Process.Start(new ProcessStartInfo(engine, flags) { WorkingDirectory = app, UseShellExecute = false });
            return;
        }
        string launcher = Path.Combine(targetDir, "KRbrowser.exe");
        if (File.Exists(launcher)) {
            Process.Start(new ProcessStartInfo(launcher) { WorkingDirectory = targetDir, UseShellExecute = true });
        }
    }

    internal static string ExtractAndVerifyMsi(string msiPath) {
        string expectedHash;
        using (var hs = Assembly.GetExecutingAssembly().GetManifestResourceStream("msi.sha256"))
        using (var sr = new StreamReader(hs)) {
            expectedHash = (sr.ReadToEnd() ?? "").Trim().ToUpperInvariant();
        }
        string actualHash;
        using (var src = Assembly.GetExecutingAssembly().GetManifestResourceStream("payload.msi"))
        using (var dst = File.Create(msiPath))
        using (var sha = SHA256.Create()) {
            var buf = new byte[1024 * 1024];
            int read;
            while ((read = src.Read(buf, 0, buf.Length)) > 0) {
                dst.Write(buf, 0, read);
                sha.TransformBlock(buf, 0, read, null, 0);
            }
            sha.TransformFinalBlock(new byte[0], 0, 0);
            actualHash = BitConverter.ToString(sha.Hash).Replace("-", "").ToUpperInvariant();
        }
        if (actualHash != expectedHash) {
            throw new InvalidOperationException(I18n.T(
                "Нарушена целостность установочного пакета (SHA-256 не совпал).",
                "Installer package integrity check failed (SHA-256 mismatch)."));
        }
        return actualHash;
    }
}

internal sealed class SilentUpdateForm : Form {
    private readonly string targetDir;
    private readonly bool relaunch;
    private readonly DarkProgressBar bar;
    private readonly Label lbl;

    public SilentUpdateForm(string dirArg, bool doRelaunch) {
        targetDir = (!string.IsNullOrWhiteSpace(dirArg) && Path.IsPathRooted(dirArg))
            ? dirArg.Trim().TrimEnd('\\')
            : Program.DefaultInstallDir();
        relaunch = doRelaunch;
        string ver = Program.ReadEmbeddedVersion();
        Text = I18n.T("Обновление KRbrowser ", "Updating KRbrowser ") + ver;
        FormBorderStyle = FormBorderStyle.None;
        StartPosition = FormStartPosition.CenterScreen;
        Size = new Size(440, 132);
        BackColor = Color.FromArgb(11, 13, 17);
        ForeColor = Color.FromArgb(242, 244, 248);
        TopMost = true;

        var title = new Label {
            Text = I18n.T("Обновляю KRbrowser до ", "Updating KRbrowser to ") + ver + "…",
            Font = new Font("Segoe UI", 12.5f, FontStyle.Bold),
            ForeColor = Color.FromArgb(242, 244, 248),
            Bounds = new Rectangle(24, 22, 392, 28)
        };
        lbl = new Label {
            Text = I18n.T("Ожидание закрытия браузера…", "Waiting for KRbrowser to close…"),
            Font = new Font("Segoe UI", 9.2f),
            ForeColor = Color.FromArgb(154, 160, 172),
            Bounds = new Rectangle(24, 54, 392, 22)
        };
        bar = new DarkProgressBar { Bounds = new Rectangle(24, 88, 392, 12), Value = 12 };
        Controls.Add(title);
        Controls.Add(lbl);
        Controls.Add(bar);

        Paint += (s, e) => {
            using (var p = new Pen(Color.FromArgb(52, 57, 68), 1)) e.Graphics.DrawRectangle(p, 0, 0, Width - 1, Height - 1);
            using (var accent = new Pen(Color.FromArgb(216, 169, 90), 1)) e.Graphics.DrawLine(accent, 1, 1, Width - 2, 1);
        };
        Shown += async (s, e) => await RunSilentAsync(ver);
    }

    private static bool AnyBrowserRunningIn(string dir) {
        string appPrefix = Path.Combine(dir, "Application").TrimEnd('\\').ToLowerInvariant();
        foreach (var proc in Process.GetProcessesByName("chrome")) {
            try {
                string p = proc.MainModule != null ? proc.MainModule.FileName : null;
                if (p != null && p.ToLowerInvariant().StartsWith(appPrefix)) return true;
            } catch { }
        }
        return false;
    }

    private async Task RunSilentAsync(string ver) {
        string tempDir = Path.Combine(Path.GetTempPath(), "KRbrowser-Upd-" + Guid.NewGuid().ToString("N"));
        string msiPath = Path.Combine(tempDir, "KRbrowser-" + ver + "-x64.msi");
        string logPath = Path.Combine(tempDir, "update.log");
        try {
            // Wait up to 10s for KRbrowser processes in targetDir to finish clean exit, then force-close any hung ones
            for (int i = 0; i < 40 && AnyBrowserRunningIn(targetDir); i++) {
                await Task.Delay(250);
            }
            if (AnyBrowserRunningIn(targetDir)) {
                Program.StopRunningIn(targetDir);
                await Task.Delay(400);
            }
            Directory.CreateDirectory(tempDir);
            lbl.Text = I18n.T("Проверка целостности пакета (SHA-256)…", "Verifying package integrity (SHA-256)…");
            bar.Value = 30;
            await Task.Run(() => Program.ExtractAndVerifyMsi(msiPath));

            lbl.Text = I18n.T("Установка KRbrowser ", "Installing KRbrowser ") + ver + "…";
            bar.Value = 55;
            // Respect user's Desktop shortcut preference: never recreate Desktop shortcut if user deleted it!
            string desktopLnk = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "KRbrowser.lnk");
            string features = File.Exists(desktopLnk) ? "Core,Desktop" : "Core";
            string msiArgs = string.Format(
                "/i \"{0}\" /qn /norestart REINSTALLMODE=amus INSTALLFOLDER=\"{1}\" ADDLOCAL={2} /L*V \"{3}\"",
                msiPath, targetDir, features, logPath);
            var timer = new Timer { Interval = 300 };
            timer.Tick += (s, e) => { if (bar.Value < 92) bar.Value += 2; };
            timer.Start();

            int code = await Task.Run(() => {
                var psi = new ProcessStartInfo("msiexec.exe", msiArgs) { UseShellExecute = false, CreateNoWindow = true };
                using (var proc = Process.Start(psi)) {
                    proc.WaitForExit();
                    return proc.ExitCode;
                }
            });
            timer.Stop();
            timer.Dispose();

            if (code != 0 && code != 3010) {
                throw new InvalidOperationException(I18n.T("Windows Installer завершился с кодом ", "Windows Installer exited with code ") + code);
            }
            bar.Value = 100;
            lbl.Text = I18n.T("Готово! Запускаю обновлённый KRbrowser…", "Done! Launching updated KRbrowser…");
            Program.EnsureRuntimePermissionsAndData(targetDir);
            try { Program.SHChangeNotify(0x08000000, 0x0000, IntPtr.Zero, IntPtr.Zero); } catch { }
            if (relaunch) {
                Program.LaunchBrowser(targetDir);
            }
            await Task.Delay(450);
        } catch (Exception ex) {
            MessageBox.Show(this, I18n.T("Не удалось завершить автообновление: ", "Could not complete auto-update: ") + ex.Message, "KRbrowser", MessageBoxButtons.OK, MessageBoxIcon.Error);
        } finally {
            try { if (File.Exists(msiPath)) File.Delete(msiPath); } catch { }
            try {
                string self = Process.GetCurrentProcess().MainModule.FileName;
                string tmpRoot = Path.GetTempPath().TrimEnd('\\').ToLowerInvariant();
                if (!string.IsNullOrEmpty(self) && self.ToLowerInvariant().StartsWith(tmpRoot)) {
                    Program.MoveFileEx(self, null, 4); // MOVEFILE_DELAY_UNTIL_REBOOT fallback
                }
            } catch { }
            Close();
        }
    }
}

internal sealed class RoundButton : Button {
    public Color FillColor { get; set; }
    public Color HoverColor { get; set; }
    public int Radius { get; set; }
    private bool hovered;

    public RoundButton() {
        FlatStyle = FlatStyle.Flat;
        FlatAppearance.BorderSize = 0;
        Cursor = Cursors.Hand;
        Radius = 12;
        SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer, true);
    }

    protected override void OnMouseEnter(EventArgs e) { hovered = true; Invalidate(); base.OnMouseEnter(e); }
    protected override void OnMouseLeave(EventArgs e) { hovered = false; Invalidate(); base.OnMouseLeave(e); }

    protected override void OnPaint(PaintEventArgs e) {
        e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
        Color bg = !Enabled ? Color.FromArgb(46, 54, 64) : (hovered ? HoverColor : FillColor);
        using (var path = CreatePath(new Rectangle(0, 0, Width - 1, Height - 1), Radius))
        using (var brush = new SolidBrush(bg)) {
            e.Graphics.FillPath(brush, path);
        }
        TextRenderer.DrawText(e.Graphics, Text, Font, ClientRectangle,
            Enabled ? ForeColor : Color.FromArgb(140, 154, 168),
            TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.EndEllipsis);
    }

    private static GraphicsPath CreatePath(Rectangle r, int rad) {
        int d = rad * 2;
        var p = new GraphicsPath();
        p.AddArc(r.X, r.Y, d, d, 180, 90);
        p.AddArc(r.Right - d, r.Y, d, d, 270, 90);
        p.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
        p.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
        p.CloseFigure();
        return p;
    }
}

internal sealed class DarkProgressBar : Control {
    public int Value { get { return val; } set { val = Math.Max(0, Math.Min(100, value)); Invalidate(); } }
    private int val;

    public DarkProgressBar() {
        SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer, true);
    }

    protected override void OnPaint(PaintEventArgs e) {
        e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
        using (var track = new SolidBrush(Color.FromArgb(20, 23, 29)))
        using (var border = new Pen(Color.FromArgb(50, 56, 67), 1)) {
            e.Graphics.FillRectangle(track, ClientRectangle);
            e.Graphics.DrawRectangle(border, 0, 0, Width - 1, Height - 1);
        }
        if (val > 0) {
            int w = (int)((Width - 2) * (val / 100.0));
            if (w > 0) {
                using (var fill = new LinearGradientBrush(new Rectangle(1, 1, Math.Max(2, w), Height - 2),
                    Color.FromArgb(184, 136, 60), Color.FromArgb(234, 195, 126), 0f)) {
                    e.Graphics.FillRectangle(fill, 1, 1, w, Height - 2);
                }
            }
        }
    }
}

internal sealed class SetupForm : Form {
    private static readonly Color BgMain = Color.FromArgb(11, 13, 17);
    private static readonly Color BgCard = Color.FromArgb(19, 22, 28);
    private static readonly Color BorderCol = Color.FromArgb(46, 51, 61);
    private static readonly Color TextMain = Color.FromArgb(242, 244, 248);
    private static readonly Color TextMuted = Color.FromArgb(152, 158, 170);
    private static readonly Color Accent = Color.FromArgb(216, 169, 90);

    private readonly TextBox pathBox;
    private readonly RoundButton browseBtn;
    private readonly CheckBox chkDesktop;
    private readonly CheckBox chkLaunch;
    private readonly CheckBox chkDefaultSettings;
    private readonly DarkProgressBar progress;
    private readonly Label statusLabel;
    private readonly RoundButton installBtn;
    private readonly RoundButton cancelBtn;
    private readonly string screenshotPath;
    private bool busy;
    private Point dragStart;

    public SetupForm(string snapPath) {
        string appVersion = Program.ReadEmbeddedVersion();
        screenshotPath = snapPath;
        Text = I18n.T("Установка KRbrowser", "Install KRbrowser");
        FormBorderStyle = FormBorderStyle.None;
        StartPosition = FormStartPosition.CenterScreen;
        ClientSize = new Size(590, 504);
        BackColor = BgMain;
        ForeColor = TextMain;
        Font = new Font("Segoe UI", 9.5f);
        DoubleBuffered = true;

        try {
            using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("KR.ico")) {
                if (s != null) Icon = new Icon(s);
            }
        } catch { }

        // Top drag bar + close button
        var topBar = new Panel { Bounds = new Rectangle(0, 0, 590, 40), BackColor = Color.FromArgb(16, 19, 24) };
        topBar.MouseDown += (s, e) => { if (e.Button == MouseButtons.Left) dragStart = e.Location; };
        topBar.MouseMove += (s, e) => { if (e.Button == MouseButtons.Left) Location = new Point(Left + e.X - dragStart.X, Top + e.Y - dragStart.Y); };
        var topTitle = new Label {
            Text = I18n.T("KRbrowser · Установщик Windows x64", "KRbrowser · Windows x64 Setup"),
            ForeColor = TextMuted,
            Font = new Font("Segoe UI", 9f),
            Bounds = new Rectangle(16, 11, 360, 20),
            BackColor = Color.Transparent
        };
        topTitle.MouseDown += (s, e) => { if (e.Button == MouseButtons.Left) dragStart = e.Location; };
        topTitle.MouseMove += (s, e) => { if (e.Button == MouseButtons.Left) Location = new Point(Left + e.X - dragStart.X, Top + e.Y - dragStart.Y); };
        var closeX = new Button {
            Text = "✕",
            Bounds = new Rectangle(546, 4, 38, 32),
            FlatStyle = FlatStyle.Flat,
            ForeColor = TextMuted,
            BackColor = Color.Transparent,
            Cursor = Cursors.Hand,
            Font = new Font("Segoe UI", 10f)
        };
        closeX.FlatAppearance.BorderSize = 0;
        closeX.FlatAppearance.MouseOverBackColor = Color.FromArgb(170, 52, 58);
        closeX.Click += (s, e) => { if (!busy) Close(); };
        topBar.Controls.Add(topTitle);
        topBar.Controls.Add(closeX);
        Controls.Add(topBar);

        // Header with logo
        var logoBox = new PictureBox {
            Bounds = new Rectangle(28, 60, 60, 60),
            SizeMode = PictureBoxSizeMode.Zoom,
            BackColor = Color.Transparent
        };
        try {
            using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("logo.png")) {
                if (s != null) logoBox.Image = Image.FromStream(s);
            }
        } catch { }
        Controls.Add(logoBox);

        Controls.Add(new Label {
            Text = "KRbrowser " + appVersion + " · Dark Liquid Matte",
            Font = new Font("Segoe UI", 17.5f, FontStyle.Bold),
            ForeColor = TextMain,
            Bounds = new Rectangle(102, 58, 460, 34),
            BackColor = Color.Transparent
        });
        Controls.Add(new Label {
            Text = I18n.T("Твой интернет. Твои правила. · Dark Liquid Matte", "Your internet. Your rules. · Dark Liquid Matte"),
            Font = new Font("Segoe UI", 9.5f),
            ForeColor = Accent,
            Bounds = new Rectangle(104, 94, 440, 22),
            BackColor = Color.Transparent
        });

        // Info note
        Controls.Add(new Label {
            Text = I18n.T(
                "Всё в комплекте: кодеки H.264/AAC/VP9/AV1, встроенный VPN KRNet и Media Hunter.\nДоп. программы не нужны. Текущий браузер по умолчанию НЕ изменится.",
                "Everything included: H.264/AAC/VP9/AV1 codecs, built-in KRNet VPN and Media Hunter.\nNo extra software needed. Your current default browser will NOT be changed."),
            Font = new Font("Segoe UI", 8.8f),
            ForeColor = TextMuted,
            Bounds = new Rectangle(28, 132, 534, 40),
            BackColor = Color.Transparent
        });

        // Folder card
        var card = new Panel { Bounds = new Rectangle(28, 182, 534, 184), BackColor = BgCard };
        card.Paint += (s, e) => {
            using (var p = new Pen(BorderCol, 1)) e.Graphics.DrawRectangle(p, 0, 0, card.Width - 1, card.Height - 1);
        };

        card.Controls.Add(new Label {
            Text = I18n.T("Папка установки (права администратора не требуются):", "Installation folder (no administrator rights required):"),
            ForeColor = TextMuted,
            Font = new Font("Segoe UI", 8.8f),
            Bounds = new Rectangle(16, 14, 470, 20)
        });

        string defaultDir = Program.DefaultInstallDir();

        pathBox = new TextBox {
            Text = defaultDir,
            Bounds = new Rectangle(16, 38, 398, 28),
            BackColor = BgMain,
            ForeColor = TextMain,
            BorderStyle = BorderStyle.FixedSingle,
            Font = new Font("Segoe UI", 9.2f)
        };
        browseBtn = new RoundButton {
            Text = I18n.T("Обзор…", "Browse…"),
            Bounds = new Rectangle(424, 36, 94, 28),
            FillColor = Color.FromArgb(34, 39, 48),
            HoverColor = Color.FromArgb(48, 55, 67),
            ForeColor = TextMain,
            Font = new Font("Segoe UI", 9f),
            Radius = 10
        };
        browseBtn.Click += (s, e) => {
            using (var dlg = new FolderBrowserDialog()) {
                dlg.Description = I18n.T("Выбери папку для установки KRbrowser", "Choose a folder to install KRbrowser");
                dlg.SelectedPath = Directory.Exists(pathBox.Text) ? pathBox.Text : Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
                if (dlg.ShowDialog(this) == DialogResult.OK && !string.IsNullOrWhiteSpace(dlg.SelectedPath)) {
                    string p = dlg.SelectedPath.TrimEnd('\\');
                    if (!p.EndsWith("KRbrowser", StringComparison.OrdinalIgnoreCase)) p = Path.Combine(p, "KRbrowser");
                    pathBox.Text = p;
                }
            }
        };

        chkDesktop = new CheckBox {
            Text = I18n.T("Создать ярлык на рабочем столе (ярлык в меню Пуск создаётся всегда)", "Create Desktop shortcut (Start Menu shortcut is always created)"),
            Checked = true,
            ForeColor = TextMain,
            Bounds = new Rectangle(16, 80, 502, 24),
            Cursor = Cursors.Hand
        };
        chkLaunch = new CheckBox {
            Text = I18n.T("Запустить KRbrowser сразу после установки", "Launch KRbrowser right after installation"),
            Checked = true,
            ForeColor = TextMain,
            Bounds = new Rectangle(16, 110, 502, 24),
            Cursor = Cursors.Hand
        };
        chkDefaultSettings = new CheckBox {
            Text = I18n.T("Открыть Параметры Windows (выбрать KRbrowser по умолчанию)", "Open Windows Settings (set KRbrowser as default)"),
            Checked = false,
            ForeColor = TextMuted,
            Bounds = new Rectangle(16, 140, 502, 24),
            Cursor = Cursors.Hand
        };

        card.Controls.Add(pathBox);
        card.Controls.Add(browseBtn);
        card.Controls.Add(chkDesktop);
        card.Controls.Add(chkLaunch);
        card.Controls.Add(chkDefaultSettings);
        Controls.Add(card);

        // Progress + status
        statusLabel = new Label {
            Text = I18n.T("Готов к установке · ~860 МБ · профиль Data сохраняется при обновлении", "Ready to install · ~860 MB · your Data profile is preserved on update"),
            ForeColor = TextMuted,
            Font = new Font("Segoe UI", 8.8f),
            Bounds = new Rectangle(28, 384, 534, 22)
        };
        progress = new DarkProgressBar { Bounds = new Rectangle(28, 410, 534, 12), Value = 0 };
        Controls.Add(statusLabel);
        Controls.Add(progress);

        // Bottom buttons
        cancelBtn = new RoundButton {
            Text = I18n.T("Отмена", "Cancel"),
            Bounds = new Rectangle(28, 438, 120, 40),
            FillColor = Color.FromArgb(29, 34, 42),
            HoverColor = Color.FromArgb(42, 49, 60),
            ForeColor = TextMain,
            Font = new Font("Segoe UI", 9.5f),
            Radius = 18
        };
        cancelBtn.Click += (s, e) => { if (!busy) Close(); };

        installBtn = new RoundButton {
            Text = I18n.T("Установить KRbrowser", "Install KRbrowser"),
            Bounds = new Rectangle(342, 440, 220, 40),
            FillColor = Accent,
            HoverColor = Color.FromArgb(234, 195, 126),
            ForeColor = BgMain,
            Font = new Font("Segoe UI", 10f, FontStyle.Bold),
            Radius = 18
        };
        installBtn.Click += async (s, e) => await RunInstallAsync();

        Controls.Add(cancelBtn);
        Controls.Add(installBtn);

        Paint += (s, e) => {
            using (var p = new Pen(BorderCol, 1)) e.Graphics.DrawRectangle(p, 0, 0, Width - 1, Height - 1);
            using (var topSheen = new Pen(Color.FromArgb(140, 216, 169, 90), 1)) e.Graphics.DrawLine(topSheen, 1, 1, Width - 2, 1);
        };

        if (!string.IsNullOrEmpty(screenshotPath)) {
            Shown += (s, e) => {
                Refresh();
                using (var bmp = new Bitmap(Width, Height)) {
                    DrawToBitmap(bmp, new Rectangle(0, 0, Width, Height));
                    bmp.Save(screenshotPath, System.Drawing.Imaging.ImageFormat.Png);
                }
                Close();
            };
        }
    }

    private async Task RunInstallAsync() {
        if (busy) return;
        string targetDir = (pathBox.Text ?? "").Trim().TrimEnd('\\');
        if (string.IsNullOrWhiteSpace(targetDir) || !Path.IsPathRooted(targetDir)) {
            MessageBox.Show(this, I18n.T("Укажи корректную папку установки.", "Please enter a valid installation folder."), "KRbrowser", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }
        busy = true;
        pathBox.Enabled = browseBtn.Enabled = chkDesktop.Enabled = chkLaunch.Enabled = chkDefaultSettings.Enabled = installBtn.Enabled = cancelBtn.Enabled = false;
        string appVer = Program.ReadEmbeddedVersion();
        string tempDir = Path.Combine(Path.GetTempPath(), "KRbrowser-Setup-" + Guid.NewGuid().ToString("N"));
        string msiPath = Path.Combine(tempDir, "KRbrowser-" + appVer + "-x64.msi");
        string logPath = Path.Combine(tempDir, "install.log");

        try {
            Directory.CreateDirectory(tempDir);
            statusLabel.Text = I18n.T("Извлечение и проверка целостности пакета…", "Extracting and verifying package integrity…");
            progress.Value = 18;

            await Task.Run(() => Program.ExtractAndVerifyMsi(msiPath));

            statusLabel.Text = I18n.T("Установка KRbrowser в ", "Installing KRbrowser to ") + targetDir + "…";
            progress.Value = 45;
            Program.StopRunningIn(targetDir);

            string features = chkDesktop.Checked ? "Core,Desktop" : "Core";
            string msiArgs = string.Format(
                "/i \"{0}\" /qn /norestart REINSTALLMODE=amus INSTALLFOLDER=\"{1}\" ADDLOCAL={2} /L*V \"{3}\"",
                msiPath, targetDir, features, logPath);

            var timer = new Timer { Interval = 350 };
            timer.Tick += (s, e) => { if (progress.Value < 92) progress.Value += 2; };
            timer.Start();

            int exitCode = await Task.Run(() => {
                var psi = new ProcessStartInfo("msiexec.exe", msiArgs) {
                    UseShellExecute = false,
                    CreateNoWindow = true
                };
                using (var proc = Process.Start(psi)) {
                    proc.WaitForExit();
                    return proc.ExitCode;
                }
            });

            timer.Stop();
            timer.Dispose();

            if (exitCode != 0 && exitCode != 3010) {
                throw new InvalidOperationException(I18n.T(
                    "Windows Installer завершился с кодом " + exitCode + ". Журнал: " + logPath,
                    "Windows Installer exited with code " + exitCode + ". Log: " + logPath));
            }

            progress.Value = 100;
            statusLabel.Text = I18n.T("KRbrowser успешно установлен!", "KRbrowser installed successfully!");

            Program.EnsureRuntimePermissionsAndData(targetDir);
            if (chkLaunch.Checked) {
                Program.LaunchBrowser(targetDir);
            }
            if (chkDefaultSettings.Checked) {
                try { Process.Start(new ProcessStartInfo("ms-settings:defaultapps") { UseShellExecute = true }); } catch { }
            }

            await Task.Delay(700);
            Close();
        } catch (Exception ex) {
            progress.Value = 0;
            statusLabel.Text = I18n.T("Ошибка установки: ", "Installation failed: ") + ex.Message;
            MessageBox.Show(this, ex.Message, I18n.T("Ошибка установки KRbrowser", "KRbrowser Installation Error"), MessageBoxButtons.OK, MessageBoxIcon.Error);
            pathBox.Enabled = browseBtn.Enabled = chkDesktop.Enabled = chkLaunch.Enabled = chkDefaultSettings.Enabled = installBtn.Enabled = cancelBtn.Enabled = true;
            busy = false;
        } finally {
            try { if (File.Exists(msiPath)) File.Delete(msiPath); } catch { }
        }
    }
}
