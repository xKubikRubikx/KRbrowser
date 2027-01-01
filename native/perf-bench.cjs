// KRbrowser Performance Benchmark Harness (repeatable A/B across 4.0.0, 4.1.0, and Google Chrome)
// Usage: node native/perf-bench.cjs --label <name> --exe <path/to/chrome.exe> [--kr] [--planets]
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const os = require('node:os');
const cp = require('node:child_process');
const { chromium } = require('playwright-core');

const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const getArg = (flag, def = '') => {
  const i = args.indexOf(flag);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : def;
};
const label = getArg('--label', 'run');
const exe = path.resolve(getArg('--exe', 'release/KRbrowser-4.0.0-dev/Application/chrome.exe'));
const isKr = args.includes('--kr');
const runPlanets = args.includes('--planets');
const ffmpegCandidates = [
  path.join(path.dirname(exe), 'Media', 'ffmpeg.exe'),
  path.join(root, 'native/src/out/KR/Media/ffmpeg.exe'),
  path.join(root, 'release/KRbrowser-4.5.0-dev/Application/Media/ffmpeg.exe'),
];
const ffmpeg = ffmpegCandidates.find(p => fs.existsSync(p)) || ffmpegCandidates[0];
const mediaCacheDir = path.join(root, 'work/perf-media');
fs.mkdirSync(mediaCacheDir, { recursive: true });

function median(arr) {
  const s = arr.slice().sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round(((s[mid - 1] + s[mid]) / 2) * 100) / 100;
}

function ensureBenchMedia() {
  const f1080 = path.join(mediaCacheDir, 'bench-1080p.mp4');
  const f4k = path.join(mediaCacheDir, 'bench-4k.mp4');
  const fMp3 = path.join(mediaCacheDir, 'bench-audio.mp3');
  if (!fs.existsSync(f1080)) {
    cp.execFileSync(ffmpeg, [
      '-y', '-f', 'lavfi', '-i', 'testsrc2=size=1920x1080:rate=30:duration=6',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=6',
      '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '24',
      '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', f1080
    ], { stdio: 'ignore' });
  }
  if (!fs.existsSync(f4k)) {
    cp.execFileSync(ffmpeg, [
      '-y', '-f', 'lavfi', '-i', 'testsrc2=size=3840x2160:rate=30:duration=6',
      '-f', 'lavfi', '-i', 'sine=frequency=520:duration=6',
      '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '26',
      '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', f4k
    ], { stdio: 'ignore' });
  }
  if (!fs.existsSync(fMp3)) {
    cp.execFileSync(ffmpeg, [
      '-y', '-f', 'lavfi', '-i', 'sine=frequency=330:duration=8',
      '-c:a', 'libmp3lame', '-b:a', '192k', fMp3
    ], { stdio: 'ignore' });
  }
  return { f1080, f4k, fMp3 };
}

function sampleProcessTree(profileTag, sampleCpuMs = 2000) {
  const ps = `
$tag = '${profileTag}'
$allowed = @('chrome.exe','KRNet.exe','sing-box.exe','ffmpeg.exe','yt-dlp.exe','KRbrowser.exe')
function Get-TreePids {
  Get-CimInstance Win32_Process | Where-Object {
    ($allowed -contains $_.Name) -and $_.CommandLine -and $_.CommandLine -like "*$tag*"
  } | Select-Object ProcessId,Name
}
$procs1 = @(Get-TreePids)
if ($procs1.Count -eq 0) { Write-Output '{"count":0,"privateMB":0,"wsMB":0,"cpuPct":0,"vramMB":0,"gpuPct":0}'; exit 0 }
$pids = @($procs1 | ForEach-Object { $_.ProcessId })
$cpu1 = @{}
foreach ($p in $pids) {
  try { $gp = Get-Process -Id $p -ErrorAction Stop; $cpu1[$p] = $gp.TotalProcessorTime.TotalMilliseconds } catch {}
}
$t0 = [DateTime]::UtcNow
Start-Sleep -Milliseconds ${sampleCpuMs}
$t1 = [DateTime]::UtcNow
$dtMs = ($t1 - $t0).TotalMilliseconds
$procs2 = @(Get-TreePids)
$pids2 = @($procs2 | ForEach-Object { $_.ProcessId })
$priv = 0L; $ws = 0L; $cpuDelta = 0.0
foreach ($p in $pids2) {
  try {
    $gp = Get-Process -Id $p -ErrorAction Stop
    $priv += $gp.PrivateMemorySize64
    $ws += $gp.WorkingSet64
    if ($cpu1.ContainsKey($p)) {
      $d = $gp.TotalProcessorTime.TotalMilliseconds - $cpu1[$p]
      if ($d -gt 0) { $cpuDelta += $d }
    }
  } catch {}
}
$cores = [Environment]::ProcessorCount
$cpuPct = if ($dtMs -gt 0) { [math]::Round(($cpuDelta / ($dtMs * $cores)) * 100.0, 2) } else { 0 }
$vram = 0.0; $gpuPct = 0.0
try {
  $vSamples = (Get-Counter '\\GPU Process Memory(*)\\Dedicated Usage' -ErrorAction SilentlyContinue).CounterSamples
  foreach ($s in $vSamples) {
    foreach ($p in $pids2) {
      if ($s.Path -like "*pid_$($p)_*") { $vram += $s.CookedValue; break }
    }
  }
} catch {}
try {
  $gSamples = (Get-Counter '\\GPU Engine(*)\\Utilization Percentage' -ErrorAction SilentlyContinue).CounterSamples
  foreach ($s in $gSamples) {
    foreach ($p in $pids2) {
      if ($s.Path -like "*pid_$($p)_*") { $gpuPct += $s.CookedValue; break }
    }
  }
} catch {}
$obj = @{
  count = $pids2.Count
  privateMB = [math]::Round($priv / 1MB, 1)
  wsMB = [math]::Round($ws / 1MB, 1)
  cpuPct = $cpuPct
  vramMB = [math]::Round($vram / 1MB, 1)
  gpuPct = [math]::Round($gpuPct, 2)
}
$obj | ConvertTo-Json -Compress
`;
  const out = cp.execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], { encoding: 'utf8', windowsHide: true }).trim();
  const line = out.split(/\r?\n/).filter(Boolean).pop();
  return JSON.parse(line);
}

function dirSizeMB(dir) {
  let total = 0;
  function walk(d) {
    let entries;
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else try { total += fs.statSync(full).size; } catch {}
    }
  }
  walk(dir);
  return Math.round((total / (1024 * 1024)) * 100) / 100;
}

function makeRichPage(id) {
  const blocks = [];
  for (let i = 0; i < 65; i++) {
    blocks.push(`<article class="card"><h3>Article ${id}.${i} — Orbital Telemetry & Browser Benchmark</h3><p>Realistic web content payload simulating news, documentation, and interactive cards with layout, styling, and lightweight JS state (${'data '.repeat(14)}).</p><input type="text" placeholder="Comment ${i}" /></article>`);
  }
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Bench Page #${id}</title>
<style>body{margin:0;padding:24px;background:#11141a;color:#e8edf4;font-family:Segoe UI,sans-serif}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}.card{background:#181d26;border:1px solid #2b3240;border-radius:12px;padding:14px}input{width:100%;padding:6px;background:#0e1117;color:#fff;border:1px solid #333;border-radius:6px}</style></head>
<body><h1>Workload Page #${id}</h1><canvas id="c" width="320" height="120"></canvas><div class="grid">${blocks.join('')}</div>
<script>
const ctx=document.getElementById('c').getContext('2d');
ctx.fillStyle='#1d2a3a';ctx.fillRect(0,0,320,120);ctx.fillStyle='#d8a95a';ctx.fillRect(10,10,180,40);
window.__benchPayload=new Uint8Array(256*1024);for(let i=0;i<window.__benchPayload.length;i+=64)window.__benchPayload[i]=(i+ ${id})&255;
</script></body></html>`;
}

function makeAudioFeedPage() {
  const rows = [];
  for (let i = 1; i <= 12; i++) {
    rows.push(`<div class="audio_row track-card" data-track-id="trk-${i}"><div class="audio_row__performer">Orbital Artist ${i}</div><div class="audio_row__title_inner">Track Number ${i} (Master)</div><button type="button" aria-label="Play">Play</button></div>`);
  }
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Music Feed Bench</title>
<style>body{margin:0;padding:24px;background:#0f1218;color:#eef2f7;font-family:Segoe UI,sans-serif}.audio_row{display:flex;align-items:center;justify-content:space-between;height:52px;padding:0 16px;margin-bottom:8px;background:#171c25;border-radius:10px;border:1px solid #2a3140}</style></head>
<body><h1>Music Feed</h1><audio id="aud" src="/media/bench-audio.mp3" controls autoplay loop></audio><div id="list">${rows.join('')}</div></body></html>`;
}

async function startServer(media) {
  const b1080 = fs.readFileSync(media.f1080);
  const b4k = fs.readFileSync(media.f4k);
  const bMp3 = fs.readFileSync(media.fMp3);

  const serveBuf = (req, res, buf, mime) => {
    const range = req.headers.range;
    if (range) {
      const m = range.match(/bytes=(\d+)-(\d*)/);
      const s = Number(m[1]), e = m[2] ? Number(m[2]) : buf.length - 1;
      res.writeHead(206, { 'Content-Type': mime, 'Content-Range': `bytes ${s}-${e}/${buf.length}`, 'Accept-Ranges': 'bytes', 'Content-Length': e - s + 1 });
      res.end(buf.subarray(s, e + 1));
    } else {
      res.writeHead(200, { 'Content-Type': mime, 'Content-Length': buf.length, 'Accept-Ranges': 'bytes' });
      res.end(buf);
    }
  };

  const server = http.createServer((req, res) => {
    if (req.url === '/media/bench-1080p.mp4') return serveBuf(req, res, b1080, 'video/mp4');
    if (req.url === '/media/bench-4k.mp4') return serveBuf(req, res, b4k, 'video/mp4');
    if (req.url === '/media/bench-audio.mp3') return serveBuf(req, res, bMp3, 'audio/mpeg');
    if (req.url === '/video/1080p' || req.url === '/video/4k') {
      const src = req.url === '/video/4k' ? '/media/bench-4k.mp4' : '/media/bench-1080p.mp4';
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html><html><body style="margin:0;background:#000"><video id="v" src="${src}" autoplay muted loop playsinline style="width:100vw;height:100vh;object-fit:contain"></video></body></html>`);
      return;
    }
    if (req.url === '/music') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(makeAudioFeedPage());
      return;
    }
    const pm = req.url.match(/^\/page\/(\d+)/);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(makeRichPage(pm ? Number(pm[1]) : 1));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { server, port: server.address().port };
}

function launchCtx(profile, extraArgs = [], headed = true) {
  return chromium.launchPersistentContext(profile, {
    executablePath: exe,
    headless: !headed,
    chromiumSandbox: true,
    ignoreDefaultArgs: true,
    viewport: headed ? null : { width: 1920, height: 1080 },
    args: [
      ...(headed ? [] : ['--headless=new']),
      '--remote-debugging-pipe',
      '--user-data-dir=' + profile,
      '--lang=en',
      '--force-dark-mode',
      '--no-first-run',
      '--no-default-browser-check',
      '--window-size=1280,800',
      '--window-position=80,80',
      ...extraArgs
    ]
  });
}

async function measureFrameTimes(page, durationMs = 2000) {
  return page.evaluate((ms) => new Promise(resolve => {
    const deltas = [];
    let last = performance.now();
    const end = last + ms;
    function step(now) {
      deltas.push(now - last);
      last = now;
      if (now < end) requestAnimationFrame(step);
      else {
        deltas.sort((a, b) => a - b);
        const avg = deltas.reduce((a, b) => a + b, 0) / Math.max(1, deltas.length);
        const p95 = deltas[Math.floor(deltas.length * 0.95)] || avg;
        resolve({ frames: deltas.length, avgMs: Math.round(avg * 100) / 100, p95Ms: Math.round(p95 * 100) / 100 });
      }
    }
    requestAnimationFrame(step);
  }), durationMs);
}

async function run() {
  const media = ensureBenchMedia();
  const { server, port } = await startServer(media);
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), `kr-bench-${label}-`));
  const res = {
    label,
    exe,
    timestamp: new Date().toISOString(),
    startup: {},
    tabs: {},
    planets: {},
    video: {},
    audioAndMediaHunter: {},
    minimized: {},
    sessionRestore: {},
    diskAndNet: {},
    cleanExit: {}
  };

  try {
    // 1. Cold & Warm Startup (3 runs each, median)
    console.log(`[${label}] 1/7 Measuring cold & warm startup (3+3 runs)...`);
    const coldMs = [];
    const warmMs = [];
    const warmProf = path.join(tmpBase, 'warm-prof');
    for (let i = 0; i < 3; i++) {
      const p = path.join(tmpBase, `cold-${i}`);
      const t0 = performance.now();
      const ctx = await launchCtx(p, ['chrome://newtab/'], true);
      const pg = ctx.pages()[0] || await ctx.newPage();
      if (!pg.url().startsWith('chrome://')) await pg.goto('chrome://newtab/', { waitUntil: 'domcontentloaded' });
      if (isKr) await pg.waitForSelector('#q', { timeout: 15000 });
      else await pg.waitForLoadState('domcontentloaded');
      coldMs.push(Math.round(performance.now() - t0));
      await ctx.close();
    }
    // Seed warm profile once
    {
      const ctx = await launchCtx(warmProf, ['chrome://newtab/'], true);
      const pg = ctx.pages()[0] || await ctx.newPage();
      if (isKr) await pg.waitForSelector('#q', { timeout: 15000 }).catch(() => {});
      await new Promise(r => setTimeout(r, 1500));
      await ctx.close();
    }
    for (let i = 0; i < 3; i++) {
      const t0 = performance.now();
      const ctx = await launchCtx(warmProf, ['chrome://newtab/'], true);
      const pg = ctx.pages()[0] || await ctx.newPage();
      if (!pg.url().startsWith('chrome://')) await pg.goto('chrome://newtab/', { waitUntil: 'domcontentloaded' });
      if (isKr) await pg.waitForSelector('#q', { timeout: 15000 });
      else await pg.waitForLoadState('domcontentloaded');
      warmMs.push(Math.round(performance.now() - t0));
      await ctx.close();
    }
    res.startup = { coldRunsMs: coldMs, coldMedianMs: median(coldMs), warmRunsMs: warmMs, warmMedianMs: median(warmMs) };
    console.log('  startup:', res.startup);

    // 2. Single tab (NTP), Planets (if KR), Personalization, Minimized
    console.log(`[${label}] 2/7 Measuring 1-tab NTP, planets & minimized...`);
    {
      const profTag = `ntp-${Date.now()}`;
      const prof = path.join(tmpBase, profTag);
      const ctx = await launchCtx(prof, ['chrome://newtab/'], true);
      try {
        const pg = ctx.pages()[0] || await ctx.newPage();
        await pg.goto('chrome://newtab/', { waitUntil: 'domcontentloaded' });
        if (isKr) {
          await pg.waitForFunction(() => window.krAtmosphere, { timeout: 15000 });
          await pg.evaluate(() => localStorage.setItem('kr-auto-import-dismissed', '1'));
        }
        await pg.waitForTimeout(2500);
        res.tabs.oneTabNtp = sampleProcessTree(profTag, 2000);
        res.tabs.oneTabFrame = await measureFrameTimes(pg, 1500);

        if (isKr && runPlanets) {
          for (const mode of ['earth', 'mars', 'saturn', 'singularity', 'sun', 'eclipse', 'frozen', 'deep', 'minimal']) {
            await pg.evaluate(m => krAtmosphere.set({ mode: m, intensity: 'balanced', noAnim: false }), mode);
            await pg.waitForTimeout(1600);
            const snap = sampleProcessTree(profTag, 1800);
            const ft = await measureFrameTimes(pg, 1200);
            res.planets[mode] = { ...snap, ...ft };
          }
          // Personalization open
          await pg.evaluate(() => { krAtmosphere.set({ mode: 'saturn', noAnim: false }); krOpenControlCenter('appearance'); });
          await pg.waitForTimeout(1600);
          res.planets.personalizationOpen = sampleProcessTree(profTag, 2000);
          await pg.evaluate(() => krCloseControlCenter());
          await pg.waitForTimeout(600);
        }

        // Minimize browser window and measure CPU & GPU!
        cp.execFileSync('powershell.exe', ['-NoProfile', '-Command', `
Add-Type @"
using System; using System.Runtime.InteropServices; using System.Text;
public static class MinWin {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc p, IntPtr l);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);
  public static void Min(uint pid) {
    EnumWindows((h, l) => {
      if (!IsWindowVisible(h)) return true;
      uint wp; GetWindowThreadProcessId(h, out wp);
      if (wp == pid) ShowWindow(h, 6);
      return true;
    }, IntPtr.Zero);
  }
}
"@
$pid0 = Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like "*${profTag}*" -and $_.CommandLine -notlike "*--type=*" } | Select-Object -First 1 -ExpandProperty ProcessId
if ($pid0) { [MinWin]::Min([uint32]$pid0) }
`], { windowsHide: true });
        await pg.waitForTimeout(2500);
        res.minimized = sampleProcessTree(profTag, 2500);
      } finally {
        await ctx.close();
      }
      await new Promise(r => setTimeout(r, 2000));
      res.cleanExit.afterNtp = sampleProcessTree(profTag, 500).count;
    }

    // 3. 10 / 30 / 50 Tabs + Closing 40 tabs back to 10 (Memory release & leak check)
    console.log(`[${label}] 3/7 Measuring 10 / 30 / 50 tabs & close-down memory release...`);
    {
      const profTag = `tabs-${Date.now()}`;
      const prof = path.join(tmpBase, profTag);
      const ctx = await launchCtx(prof, [], true);
      try {
        const opened = [];
        const openTo = async (target) => {
          while (opened.length < target) {
            const p = await ctx.newPage();
            const id = opened.length + 1;
            await p.goto(`http://127.0.0.1:${port}/page/${id}`, { waitUntil: 'domcontentloaded' });
            opened.push(p);
          }
        };
        await openTo(10);
        await new Promise(r => setTimeout(r, 2500));
        res.tabs.tabs10 = sampleProcessTree(profTag, 2000);

        await openTo(30);
        await new Promise(r => setTimeout(r, 3500));
        res.tabs.tabs30 = sampleProcessTree(profTag, 2000);

        await openTo(50);
        await new Promise(r => setTimeout(r, 4500));
        res.tabs.tabs50 = sampleProcessTree(profTag, 2000);

        // Close 40 tabs back to 10 and measure memory release
        for (let i = 49; i >= 10; i--) {
          await opened[i].close();
        }
        await new Promise(r => setTimeout(r, 4500));
        res.tabs.afterClosing40 = sampleProcessTree(profTag, 2000);
        res.tabs.releasedMB = Math.round((res.tabs.tabs50.privateMB - res.tabs.afterClosing40.privateMB) * 10) / 10;
      } finally {
        await ctx.close();
      }
      await new Promise(r => setTimeout(r, 2000));
      res.cleanExit.after50Tabs = sampleProcessTree(profTag, 500).count;
      console.log('  tabs RAM:', { t10: res.tabs.tabs10.privateMB, t30: res.tabs.tabs30.privateMB, t50: res.tabs.tabs50.privateMB, afterClose40: res.tabs.afterClosing40.privateMB });
    }

    // 4. Video 1080p & 4K Playback
    console.log(`[${label}] 4/7 Measuring 1080p & 4K video playback...`);
    {
      const profTag = `vid-${Date.now()}`;
      const prof = path.join(tmpBase, profTag);
      const ctx = await launchCtx(prof, [], true);
      try {
        const pg = ctx.pages()[0] || await ctx.newPage();
        for (const q of ['1080p', '4k']) {
          await pg.goto(`http://127.0.0.1:${port}/video/${q}`, { waitUntil: 'domcontentloaded' });
          await pg.waitForTimeout(2500);
          const snap = sampleProcessTree(profTag, 2500);
          const vq = await pg.evaluate(() => {
            const v = document.getElementById('v');
            const qu = v && v.getVideoPlaybackQuality ? v.getVideoPlaybackQuality() : { totalVideoFrames: 0, droppedVideoFrames: 0 };
            return { totalFrames: qu.totalVideoFrames, droppedFrames: qu.droppedVideoFrames, w: v?.videoWidth, h: v?.videoHeight };
          });
          res.video[q] = { ...snap, ...vq };
        }
      } finally {
        await ctx.close();
      }
    }

    // 5. Audio Playback + Media Hunter mousemove hover stress
    console.log(`[${label}] 5/7 Measuring audio playback & mousemove DOM overhead...`);
    {
      const profTag = `aud-${Date.now()}`;
      const prof = path.join(tmpBase, profTag);
      const ctx = await launchCtx(prof, [], true);
      try {
        const pg = ctx.pages()[0] || await ctx.newPage();
        await pg.goto(`http://127.0.0.1:${port}/music`, { waitUntil: 'networkidle' });
        await pg.waitForTimeout(1500);
        // Measure pointermove latency across 12 audio cards
        const moveTimes = [];
        for (let step = 0; step < 36; step++) {
          const y = 110 + (step % 12) * 56;
          const x = 180 + (step % 5) * 90;
          const t0 = performance.now();
          await pg.mouse.move(x, y);
          moveTimes.push(Math.round((performance.now() - t0) * 100) / 100);
        }
        const snap = sampleProcessTree(profTag, 2000);
        res.audioAndMediaHunter = { ...snap, medianMoveMs: median(moveTimes) };
      } finally {
        await ctx.close();
      }
    }

    // 6. Session Restore (15 tabs)
    console.log(`[${label}] 6/7 Measuring 15-tab session restore...`);
    {
      const profTag = `sess-${Date.now()}`;
      const prof = path.join(tmpBase, profTag);
      let ctx = await launchCtx(prof, [], true);
      try {
        for (let i = 1; i <= 15; i++) {
          const p = await ctx.newPage();
          await p.goto(`http://127.0.0.1:${port}/page/${i}`, { waitUntil: 'domcontentloaded' });
        }
        await new Promise(r => setTimeout(r, 1200));
      } finally {
        await ctx.close();
      }
      // Re-open with --restore-last-session
      const t0 = performance.now();
      ctx = await launchCtx(prof, ['--restore-last-session'], true);
      try {
        await new Promise(r => setTimeout(r, 3500));
        const restoreMs = Math.round(performance.now() - t0);
        const snap = sampleProcessTree(profTag, 2000);
        res.sessionRestore = { restoreMs, pageCount: ctx.pages().length, ...snap };
      } finally {
        await ctx.close();
      }
    }

    // 7. Profile Disk Growth & Background Network Requests (15s fresh profile with NetLog)
    console.log(`[${label}] 7/7 Measuring disk growth & background network requests...`);
    {
      const profTag = `disk-${Date.now()}`;
      const prof = path.join(tmpBase, profTag);
      const netLog = path.join(tmpBase, 'netlog.json');
      const ctx = await launchCtx(prof, ['--log-net-log=' + netLog, 'chrome://newtab/'], true);
      try {
        await new Promise(r => setTimeout(r, 12000));
      } finally {
        await ctx.close();
      }
      await new Promise(r => setTimeout(r, 1000));
      const profileMB = dirSizeMB(prof);
      let extHosts = [];
      try {
        const raw = fs.readFileSync(netLog, 'utf8');
        const hosts = new Set();
        for (const m of raw.matchAll(/"host"\s*:\s*"([^"]+)"/g)) {
          const h = m[1];
          if (h && h !== '127.0.0.1' && h !== 'localhost') hosts.add(h);
        }
        extHosts = [...hosts].sort();
      } catch {}
      res.diskAndNet = { profileMB, externalHostsCount: extHosts.length, externalHosts: extHosts.slice(0, 20) };
    }

    const outPath = path.join(root, `work/perf-results-${label}.json`);
    fs.writeFileSync(outPath, JSON.stringify(res, null, 2));
    console.log(`\nDONE [${label}] -> ${outPath}`);
  } finally {
    server.close();
    try { fs.rmSync(tmpBase, { recursive: true, force: true }); } catch {}
  }
}

run().catch(e => {
  console.error('BENCH FAILED:', e);
  process.exit(1);
});
