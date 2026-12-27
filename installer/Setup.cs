using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Threading.Tasks;
using System.Windows.Forms;

[assembly: AssemblyTitle("KRbrowser Setup")]
[assembly: AssemblyProduct("KRbrowser")]
[assembly: AssemblyCompany("Kubik Rubik")]
[assembly: AssemblyVersion("3.2.2.0")]
[assembly: AssemblyFileVersion("3.2.2.0")]

internal static class Program {
    [DllImport("user32.dll")]
    private static extern bool SetProcessDPIAware();

    [STAThread]
    private static void Main(string[] args) {
        try { SetProcessDPIAware(); } catch { }
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        string snapPath = null;
        for (int i = 0; i < args.Length - 1; i++) {
            if (args[i] == "--screenshot") snapPath = args[i + 1];
        }
        Application.Run(new SetupForm(snapPath));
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
        using (var track = new SolidBrush(Color.FromArgb(24, 30, 38)))
        using (var border = new Pen(Color.FromArgb(52, 66, 80), 1)) {
            e.Graphics.FillRectangle(track, ClientRectangle);
            e.Graphics.DrawRectangle(border, 0, 0, Width - 1, Height - 1);
        }
        if (val > 0) {
            int w = (int)((Width - 2) * (val / 100.0));
            if (w > 0) {
                using (var fill = new LinearGradientBrush(new Rectangle(1, 1, Math.Max(2, w), Height - 2),
                    Color.FromArgb(124, 178, 204), Color.FromArgb(168, 207, 224), 0f)) {
                    e.Graphics.FillRectangle(fill, 1, 1, w, Height - 2);
                }
            }
        }
    }
}

internal sealed class SetupForm : Form {
    private static readonly Color BgMain = Color.FromArgb(8, 13, 21);
    private static readonly Color BgCard = Color.FromArgb(15, 24, 36);
    private static readonly Color BorderCol = Color.FromArgb(46, 72, 98);
    private static readonly Color TextMain = Color.FromArgb(238, 244, 250);
    private static readonly Color TextMuted = Color.FromArgb(134, 155, 176);
    private static readonly Color Ice = Color.FromArgb(91, 182, 245);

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

    private static string ReadEmbeddedVersion() {
        try {
            using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("version.txt"))
            if (s != null) using (var sr = new StreamReader(s)) {
                string v = (sr.ReadToEnd() ?? "").Trim();
                if (!string.IsNullOrEmpty(v)) return v;
            }
        } catch { }
        return Assembly.GetExecutingAssembly().GetName().Version.ToString(3);
    }

    public SetupForm(string snapPath) {
        string appVersion = ReadEmbeddedVersion();
        screenshotPath = snapPath;
        Text = "Установка KRbrowser";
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
        var topBar = new Panel { Bounds = new Rectangle(0, 0, 590, 40), BackColor = Color.FromArgb(20, 24, 31) };
        topBar.MouseDown += (s, e) => { if (e.Button == MouseButtons.Left) dragStart = e.Location; };
        topBar.MouseMove += (s, e) => { if (e.Button == MouseButtons.Left) Location = new Point(Left + e.X - dragStart.X, Top + e.Y - dragStart.Y); };
        var topTitle = new Label {
            Text = "KRbrowser · Установщик Windows x64",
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
            Text = "KRbrowser " + appVersion + " · Orbital Glass",
            Font = new Font("Segoe UI", 18f, FontStyle.Bold),
            ForeColor = TextMain,
            Bounds = new Rectangle(102, 58, 440, 34),
            BackColor = Color.Transparent
        });
        Controls.Add(new Label {
            Text = "Твой интернет. Твои правила. · Orbital Glass Final",
            Font = new Font("Segoe UI", 9.5f),
            ForeColor = Ice,
            Bounds = new Rectangle(104, 94, 440, 22),
            BackColor = Color.Transparent
        });

        // Info note
        Controls.Add(new Label {
            Text = "Всё в комплекте: кодеки H.264/AAC/VP9/AV1, встроенный VPN KRNet и Media Hunter.\nДоп. программы не нужны. Текущий браузер по умолчанию НЕ изменится.",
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
            Text = "Папка установки (права администратора не требуются):",
            ForeColor = TextMuted,
            Font = new Font("Segoe UI", 8.8f),
            Bounds = new Rectangle(16, 14, 470, 20)
        });

        string defaultDir = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "Programs", "KRbrowser");

        pathBox = new TextBox {
            Text = defaultDir,
            Bounds = new Rectangle(16, 38, 398, 28),
            BackColor = BgMain,
            ForeColor = TextMain,
            BorderStyle = BorderStyle.FixedSingle,
            Font = new Font("Segoe UI", 9.2f)
        };
        browseBtn = new RoundButton {
            Text = "Обзор…",
            Bounds = new Rectangle(424, 36, 94, 28),
            FillColor = Color.FromArgb(43, 55, 68),
            HoverColor = Color.FromArgb(56, 72, 88),
            ForeColor = TextMain,
            Font = new Font("Segoe UI", 9f),
            Radius = 8
        };
        browseBtn.Click += (s, e) => {
            using (var dlg = new FolderBrowserDialog()) {
                dlg.Description = "Выбери папку для установки KRbrowser";
                dlg.SelectedPath = Directory.Exists(pathBox.Text) ? pathBox.Text : Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
                if (dlg.ShowDialog(this) == DialogResult.OK && !string.IsNullOrWhiteSpace(dlg.SelectedPath)) {
                    string p = dlg.SelectedPath.TrimEnd('\\');
                    if (!p.EndsWith("KRbrowser", StringComparison.OrdinalIgnoreCase)) p = Path.Combine(p, "KRbrowser");
                    pathBox.Text = p;
                }
            }
        };

        chkDesktop = new CheckBox {
            Text = "Создать ярлык на рабочем столе (ярлык в меню Пуск создаётся всегда)",
            Checked = true,
            ForeColor = TextMain,
            Bounds = new Rectangle(16, 80, 502, 24),
            Cursor = Cursors.Hand
        };
        chkLaunch = new CheckBox {
            Text = "Запустить KRbrowser сразу после установки",
            Checked = true,
            ForeColor = TextMain,
            Bounds = new Rectangle(16, 110, 502, 24),
            Cursor = Cursors.Hand
        };
        chkDefaultSettings = new CheckBox {
            Text = "Открыть Параметры Windows (выбрать KRbrowser по умолчанию)",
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
            Text = "Готов к установке · ~860 МБ · профиль Data сохраняется при обновлении",
            ForeColor = TextMuted,
            Font = new Font("Segoe UI", 8.8f),
            Bounds = new Rectangle(28, 384, 534, 22)
        };
        progress = new DarkProgressBar { Bounds = new Rectangle(28, 410, 534, 12), Value = 0 };
        Controls.Add(statusLabel);
        Controls.Add(progress);

        // Bottom buttons
        cancelBtn = new RoundButton {
            Text = "Отмена",
            Bounds = new Rectangle(28, 438, 120, 40),
            FillColor = Color.FromArgb(36, 44, 54),
            HoverColor = Color.FromArgb(48, 58, 71),
            ForeColor = TextMain,
            Font = new Font("Segoe UI", 9.5f),
            Radius = 12
        };
        cancelBtn.Click += (s, e) => { if (!busy) Close(); };

        installBtn = new RoundButton {
            Text = "Установить KRbrowser",
            Bounds = new Rectangle(342, 440, 220, 40),
            FillColor = Ice,
            HoverColor = Color.FromArgb(190, 222, 237),
            ForeColor = BgMain,
            Font = new Font("Segoe UI", 10f, FontStyle.Bold),
            Radius = 12
        };
        installBtn.Click += async (s, e) => await RunInstallAsync();

        Controls.Add(cancelBtn);
        Controls.Add(installBtn);

        Paint += (s, e) => {
            using (var p = new Pen(BorderCol, 1)) e.Graphics.DrawRectangle(p, 0, 0, Width - 1, Height - 1);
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
            MessageBox.Show(this, "Укажи корректную папку установки.", "KRbrowser", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }
        busy = true;
        pathBox.Enabled = browseBtn.Enabled = chkDesktop.Enabled = chkLaunch.Enabled = chkDefaultSettings.Enabled = installBtn.Enabled = cancelBtn.Enabled = false;
        string appVer = ReadEmbeddedVersion();
        string tempDir = Path.Combine(Path.GetTempPath(), "KRbrowser-Setup-" + Guid.NewGuid().ToString("N"));
        string msiPath = Path.Combine(tempDir, "KRbrowser-" + appVer + "-x64.msi");
        string logPath = Path.Combine(tempDir, "install.log");

        try {
            Directory.CreateDirectory(tempDir);
            statusLabel.Text = "Извлечение и проверка целостности пакета…";
            progress.Value = 18;

            string expectedHash;
            using (var hs = Assembly.GetExecutingAssembly().GetManifestResourceStream("msi.sha256"))
            using (var sr = new StreamReader(hs)) {
                expectedHash = (sr.ReadToEnd() ?? "").Trim().ToUpperInvariant();
            }

            string actualHash = await Task.Run(() => {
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
                    return BitConverter.ToString(sha.Hash).Replace("-", "").ToUpperInvariant();
                }
            });

            if (actualHash != expectedHash) {
                throw new InvalidOperationException("Нарушена целостность установочного пакета (SHA-256 не совпал).");
            }

            statusLabel.Text = "Установка KRbrowser в " + targetDir + "…";
            progress.Value = 45;

            string features = chkDesktop.Checked ? "Core,Desktop" : "Core";
            string msiArgs = string.Format(
                "/i \"{0}\" /qn /norestart INSTALLFOLDER=\"{1}\" ADDLOCAL={2} /L*V \"{3}\"",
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
                throw new InvalidOperationException("Windows Installer завершился с кодом " + exitCode + ". Журнал: " + logPath);
            }

            progress.Value = 100;
            statusLabel.Text = "KRbrowser успешно установлен!";

            string launcher = Path.Combine(targetDir, "KRbrowser.exe");
            if (chkLaunch.Checked && File.Exists(launcher)) {
                Process.Start(new ProcessStartInfo(launcher) { WorkingDirectory = targetDir, UseShellExecute = true });
            }
            if (chkDefaultSettings.Checked) {
                try { Process.Start(new ProcessStartInfo("ms-settings:defaultapps") { UseShellExecute = true }); } catch { }
            }

            await Task.Delay(700);
            Close();
        } catch (Exception ex) {
            progress.Value = 0;
            statusLabel.Text = "Ошибка установки: " + ex.Message;
            MessageBox.Show(this, ex.Message, "Ошибка установки KRbrowser", MessageBoxButtons.OK, MessageBoxIcon.Error);
            pathBox.Enabled = browseBtn.Enabled = chkDesktop.Enabled = chkLaunch.Enabled = chkDefaultSettings.Enabled = installBtn.Enabled = cancelBtn.Enabled = true;
            busy = false;
        } finally {
            try { if (File.Exists(msiPath)) File.Delete(msiPath); } catch { }
        }
    }
}
