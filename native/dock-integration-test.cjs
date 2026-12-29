// Tracked pre-release regression test for KR Dock, Media Studio, Crash Recovery & Side-Panel Memory.
// Covers:
// 1. KR Dock unread counter parsing ("Входящие (17) — Gmail" -> 17)
// 2. Smart Layout ("ghbdtn " -> "привет ") inside KR Dock WebContents
// 3. True full-monitor video fullscreen from KR Dock (420px -> full screen -> 420px)
// 4. X-Frame-Options: DENY real WebContents + 6x open/unload steady-state memory check
// 5. Media Studio clean mount (0 console errors)
// 6. Crash recovery startup (exit_type: "Crashed") stability
'use strict';

const { chromium } = require('playwright-core');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const cp = require('node:child_process');
const assert = require('node:assert/strict');

const ROOT = path.resolve(__dirname, '..');
const CHROME = process.env.KR_CHROME || path.join(ROOT, 'native', 'src', 'out', 'KR', 'chrome.exe');
const FFMPEG = path.join(path.dirname(CHROME), 'Media', 'ffmpeg.exe');
const ENV = {
  ...process.env,
  GOOGLE_API_KEY: 'no',
  GOOGLE_DEFAULT_CLIENT_ID: 'no',
  GOOGLE_DEFAULT_CLIENT_SECRET: 'no'
};

function getTreePrivateMB(rootPid) {
  const ps = `
    $all = Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'chrome.exe' }
    $byParent = @{}
    foreach ($p in $all) {
      if (-not $byParent.ContainsKey([int]$p.ParentProcessId)) { $byParent[[int]$p.ParentProcessId] = @() }
      $byParent[[int]$p.ParentProcessId] += $p
    }
    $visited = New-Object System.Collections.Generic.HashSet[int]
    $q = New-Object System.Collections.Generic.Queue[int]
    $q.Enqueue(${rootPid})
    $sum = 0L; $cnt = 0
    while ($q.Count -gt 0) {
      $cur = $q.Dequeue()
      if (-not $visited.Add($cur)) { continue }
      $proc = Get-Process -Id $cur -ErrorAction SilentlyContinue
      if ($proc) { $sum += $proc.PrivateMemorySize64; $cnt++ }
      if ($byParent.ContainsKey($cur)) {
        foreach ($c in $byParent[$cur]) { $q.Enqueue([int]$c.ProcessId) }
      }
    }
    Write-Output "$cnt|$([math]::Round($sum / 1MB, 1))"
  `;
  const out = cp.execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], { encoding: 'utf8' }).trim();
  const [cnt, mb] = out.split('|');
  return { procs: Number(cnt) || 0, mb: Number(mb) || 0 };
}

async function testDockFeaturesAndFullscreen() {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'kr-dock-int-'));
  const mp4 = path.join(prof, 'clip.mp4');
  cp.execFileSync(FFMPEG, [
    '-y', '-f', 'lavfi', '-i', 'color=c=blue:s=320x180:d=2',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4
  ], { stdio: 'ignore' });
  const mp4Bytes = fs.readFileSync(mp4);

  let hits = 0;
  const srv = http.createServer((req, res) => {
    hits++;
    if (req.url === '/clip.mp4') {
      res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': mp4Bytes.length });
      res.end(mp4Bytes);
      return;
    }
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "frame-ancestors 'none'"
    });
    res.end(`<!doctype html><html><head><title>Входящие (17) — Gmail</title></head>
      <body style="background:#111;color:#fff;margin:0;padding:12px">
        <textarea id="msg" rows="3" cols="30"></textarea>
        <video id="vid" src="/clip.mp4" width="320" height="180" controls muted playsinline autoplay loop></video>
        <button id="fsBtn" onclick="document.getElementById('vid').requestFullscreen()">FS</button>
      </body></html>`);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${srv.address().port}/`;

  const defDir = path.join(prof, 'Default');
  fs.mkdirSync(defDir, { recursive: true });
  fs.writeFileSync(path.join(defDir, 'Preferences'), JSON.stringify({
    kr: {
      smart_layout: 'auto',
      dock: {
        enabled: true, side: 'left', overlay: false,
        apps: [{ id: 't1', name: 'DockMedia', url, accent: '#5BB6F5', mode: 'unload', notifications: 'ask', width: 420, mobile: false, zoom: 100 }]
      }
    }
  }));

  const cdpPort = 9344;
  const proc = cp.spawn(CHROME, [
    '--user-data-dir=' + prof,
    '--remote-debugging-port=' + cdpPort,
    '--no-first-run',
    '--window-position=80,60',
    '--window-size=1280,820'
  ], { env: ENV, stdio: 'ignore' });

  try {
    let ok = false;
    for (let i = 0; i < 40; i++) {
      await new Promise(r => setTimeout(r, 250));
      try {
        const r = await fetch(`http://127.0.0.1:${cdpPort}/json/version`);
        if (r.ok) { ok = true; break; }
      } catch {}
    }
    assert(ok, 'CDP endpoint did not start');
    const browser = await chromium.connectOverCDP(`http://127.0.0.1:${cdpPort}`);
    const ctx = browser.contexts()[0];
    const page = ctx.pages()[0] || await ctx.newPage();
    await page.goto('chrome://new-tab-page-third-party/#kr-settings', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1000);
    await page.getByText(/KR Dock/i).first().click();
    await page.waitForTimeout(600);
    await page.getByRole('button', { name: /^Открыть$|^Open$/i }).first().click();
    await page.waitForTimeout(1600);

    // 1. Unread count from suffix "(17)"
    const st = await page.evaluate(() => new Promise(resolve => {
      const id = 895555;
      const orig = window.krNetworkReply;
      window.krNetworkReply = (tok, r) => {
        if (tok === id) { window.krNetworkReply = orig; resolve(r); return; }
        if (orig) orig(tok, r);
      };
      chrome.send('krNetwork', [id, { op: 'dock-read' }]);
      setTimeout(() => resolve(null), 5000);
    }));
    const rt = (st?.runtime || []).find(x => x.id === 't1') || {};
    assert.equal(rt.loaded, true);
    assert.equal(rt.unread, 17, 'Unread count mismatch: ' + JSON.stringify(rt));
    console.log('[1/5] KR Dock XFO:DENY load & unread counter (17): PASS');

    // Attach via raw WebSocket CDP to the KR Dock WebContents target
    const targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
    const dockTarget = targets.find(t => (t.url || '').startsWith(url));
    assert(dockTarget?.webSocketDebuggerUrl, 'KR Dock WebContents target not found');

    const ws = new WebSocket(dockTarget.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let cdpId = 1;
    const cdpPending = new Map();
    ws.onmessage = ev => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && cdpPending.has(msg.id)) {
        const { res, rej } = cdpPending.get(msg.id);
        cdpPending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      }
    };
    const sendCdp = (method, params = {}) => new Promise((res, rej) => {
      const id = cdpId++;
      cdpPending.set(id, { res, rej });
      ws.send(JSON.stringify({ id, method, params }));
    });
    const evalDock = async (expression, userGesture = false) => {
      const r = await sendCdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture });
      return r.result?.value;
    };

    // 2. Smart Layout inside KR Dock
    await sendCdp('Page.bringToFront');
    await page.waitForTimeout(250);
    const wBefore = await evalDock('window.innerWidth');
    assert(wBefore >= 360 && wBefore <= 500);
    const box = await evalDock(`(() => { const r = document.getElementById('msg').getBoundingClientRect(); return { x: r.x + 20, y: r.y + 15 }; })()`);
    await sendCdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
    await sendCdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
    await page.waitForTimeout(550);
    for (const ch of 'ghbdtn ') {
      await sendCdp('Input.dispatchKeyEvent', { type: 'keyDown', text: ch, unmodifiedText: ch, key: ch, code: ch === ' ' ? 'Space' : 'Key' + ch.toUpperCase() });
      await sendCdp('Input.dispatchKeyEvent', { type: 'keyUp', key: ch, code: ch === ' ' ? 'Space' : 'Key' + ch.toUpperCase() });
      await page.waitForTimeout(30);
    }
    await page.waitForTimeout(350);
    assert.equal(await evalDock(`document.getElementById('msg').value`), 'привет ');
    console.log('[2/5] Smart Layout inside KR Dock ("ghbdtn " -> "привет "): PASS');

    // 3. True full-monitor video fullscreen from KR Dock (bringToFront right before click for OS focus stability)
    let fsInfo = { fs: false, w: 0, h: 0 };
    for (let attempt = 0; attempt < 2 && !fsInfo.fs; attempt++) {
      await page.bringToFront();
      await sendCdp('Page.bringToFront');
      await page.waitForTimeout(250);
      const fsBox = await evalDock(`(() => { const r = document.getElementById('fsBtn').getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
      await sendCdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: fsBox.x, y: fsBox.y, button: 'left', clickCount: 1 });
      await sendCdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: fsBox.x, y: fsBox.y, button: 'left', clickCount: 1 });
      await page.waitForTimeout(900);
      fsInfo = await evalDock(`({ fs: !!document.fullscreenElement, w: window.innerWidth, h: window.innerHeight })`);
    }
    assert.equal(fsInfo.fs, true, 'Video did not enter fullscreen');
    assert(fsInfo.w > wBefore + 400, `Expected full-monitor width, got ${fsInfo.w}`);

    await evalDock('document.exitFullscreen()', true);
    await page.waitForTimeout(700);
    const afterExit = await evalDock(`({ fs: !!document.fullscreenElement, w: window.innerWidth })`);
    assert.equal(afterExit.fs, false);
    assert(afterExit.w <= 500);
    ws.close();
    console.log(`[3/5] KR Dock video fullscreen (${wBefore}px -> ${fsInfo.w}x${fsInfo.h} -> ${afterExit.w}px): PASS`);

    // 4. Repeated open/unload steady-state memory leak check (5 cycles)
    let memWarmup = null;
    let unloadClicks = 0;
    for (let i = 0; i < 5; i++) {
      await page.waitForTimeout(300);
      const unloadBtn = page.getByRole('button', { name: /^Выгрузить$|^Unload$/i }).first();
      if (await unloadBtn.isVisible().catch(() => false)) {
        await unloadBtn.click();
        unloadClicks++;
        await page.waitForTimeout(700);
      }
      if (i === 0) memWarmup = getTreePrivateMB(proc.pid);
      await page.getByRole('button', { name: /^Открыть$|^Open$/i }).first().click();
      await page.waitForTimeout(700);
    }
    const unloadEnd = page.getByRole('button', { name: /^Выгрузить$|^Unload$/i }).first();
    if (await unloadEnd.isVisible().catch(() => false)) {
      await unloadEnd.click();
      unloadClicks++;
      await page.waitForTimeout(2500);
    }
    const memFinal = getTreePrivateMB(proc.pid);
    const leakDelta = +(memFinal.mb - memWarmup.mb).toFixed(1);
    console.log(`[4/5] KR Dock 5x open/unload memory (warmup=${memWarmup.procs}/${memWarmup.mb}MB -> final=${memFinal.procs}/${memFinal.mb}MB, delta=${leakDelta}MB, unloadClicks=${unloadClicks}, hits=${hits})`);
    assert(unloadClicks >= 5, `Unload button was only clicked ${unloadClicks} times!`);
    assert.equal(memFinal.procs, memWarmup.procs, `Process leak detected: ${memWarmup.procs} -> ${memFinal.procs}`);
    assert(leakDelta < 160, `Unexpected KR Dock RAM growth: +${leakDelta} MB`);

    // 5. Media Studio mount check (0 page errors)
    const studioErrors = [];
    const sp = await ctx.newPage();
    sp.on('pageerror', e => studioErrors.push(e.message));
    await sp.goto('chrome://new-tab-page-third-party/#kr-studio', { waitUntil: 'domcontentloaded' });
    await sp.waitForTimeout(800);
    assert(await sp.evaluate(() => !!document.querySelector('#krStudioApp, .krs-wrap, .krs-shell')));
    assert.equal(studioErrors.length, 0, 'Studio errors: ' + studioErrors.join('; '));
    await sp.close();
    await browser.close();
  } finally {
    try { cp.execFileSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
    srv.close();
    await new Promise(r => setTimeout(r, 500));
    fs.rmSync(prof, { recursive: true, force: true });
  }
}

async function testCrashRecovery() {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'kr-crash-rec-'));
  const defDir = path.join(prof, 'Default');
  fs.mkdirSync(defDir, { recursive: true });
  fs.writeFileSync(path.join(defDir, 'Preferences'), JSON.stringify({
    profile: { exit_type: 'Crashed', exited_cleanly: false },
    session: { restore_on_startup: 1 }
  }));
  const proc = cp.spawn(CHROME, [
    '--user-data-dir=' + prof,
    '--no-first-run',
    '--window-position=-2200,-2200',
    '--window-size=1024,700'
  ], { env: ENV, stdio: 'ignore', windowsHide: true });
  await new Promise(r => setTimeout(r, 3500));
  const alive = proc.exitCode === null;
  try { cp.execFileSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
  await new Promise(r => setTimeout(r, 500));
  fs.rmSync(prof, { recursive: true, force: true });
  assert(alive, 'Browser crashed on exit_type: Crashed');
  console.log('[5/5] Media Studio + Crash Recovery (exit_type=Crashed): PASS');
}

(async () => {
  assert(fs.existsSync(CHROME), 'chrome.exe not found: ' + CHROME);
  await testDockFeaturesAndFullscreen();
  await testCrashRecovery();
  console.log('DOCK_INTEGRATION_TEST_PASS');
})().catch(e => { console.error('DOCK_INTEGRATION_TEST_FAILED:', e); process.exit(1); });
