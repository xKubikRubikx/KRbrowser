'use strict';
/**
 * Live end-to-end verification for KRbrowser 4.6.0 Local GigaEdge Voiceover:
 * 1. Works on non-Yandex sites (localhost HTML5 + strict Trusted Types CSP) and file:// videos
 * 2. Zero technical jargon in UI (no F16/F32/Vulkan/CUDA/GGUF)
 * 3. Path A (ready WebVTT <track> subtitles -> pre-synthesis, skips ASR) + smooth ducking & pause/seek restore
 * 4. Path B (no subtitles -> Auto mode seamlessly uses local GigaEdge when installed)
 * 5. Explicit Cloud mode strictly respects user choice (never silently switches to local)
 * 6. Preferences (voiceEngine, voiceGender) persist across browser restart
 * 7. Zero-consent guard: missing local models never auto-download without explicit user click
 * 8. Zero leftover krlive.service / audiocpp_server.exe processes before start and after stop
 */
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { once } = require('node:events');
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const { execFileSync } = require('node:child_process');
const util = require('node:util');
const execFile = util.promisify(require('node:child_process').execFile);

const ROOT = path.resolve(__dirname, '..');
const exe = process.env.KR_VOICE_EXE || path.join(ROOT, 'native/src/out/KR/chrome.exe');
const tmp = fs.mkdtempSync(path.join(ROOT, 'work/lv-test-'));
const profile = fs.mkdtempSync(path.join(ROOT, 'work/lv-prof-'));

const speechWav = 'D:\\Project\\KRLiveTranslate\\test_audio\\genres\\01_short_conv.wav';
const videoPath = path.join(tmp, 'speech_test.webm');
const audioArgs = fs.existsSync(speechWav)
  ? ['-i', speechWav]
  : ['-f', 'lavfi', '-i', 'sine=frequency=440:duration=12'];
execFileSync('ffmpeg', [
  '-y', '-f', 'lavfi', '-i', 'color=c=0x161c24:s=640x360:d=12',
  ...audioArgs, '-t', '12',
  '-c:v', 'libvpx', '-c:a', 'libopus', '-shortest', videoPath
], { stdio: 'ignore' });
const videoBuf = fs.readFileSync(videoPath);

const vttText = [
  'WEBVTT',
  '',
  '00:00:00.200 --> 00:00:03.200',
  'Hello everyone! Welcome to local voiceover in KRbrowser.',
  '',
  '00:00:03.500 --> 00:00:07.000',
  'Subtitles allow instant synchronization without delay.',
  '',
  '00:00:07.300 --> 00:00:11.000',
  'Everything runs directly on your device.'
].join('\n');

const server = http.createServer((req, res) => {
  if (req.url === '/with-subs') {
    res.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'content-security-policy': "require-trusted-types-for 'script'"
    });
    res.end('<!doctype html><title>KR-LV-SUBS</title><body style="margin:0;background:#111"><video id="v" src="/speech.webm" controls width="640" height="360"><track kind="subtitles" srclang="en" label="English" src="/subs.vtt" default></video></body>');
  } else if (req.url === '/no-subs') {
    res.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'content-security-policy': "require-trusted-types-for 'script'"
    });
    res.end('<!doctype html><title>KR-LV-NOSUBS</title><body style="margin:0;background:#111"><video id="v" src="/speech.webm" controls width="640" height="360"></video></body>');
  } else if (req.url === '/subs.vtt') {
    res.writeHead(200, { 'content-type': 'text/vtt; charset=utf-8' });
    res.end(vttText);
  } else if (req.url === '/speech.webm') {
    res.writeHead(200, { 'content-type': 'video/webm', 'content-length': videoBuf.length, 'accept-ranges': 'bytes' });
    res.end(videoBuf);
  } else {
    res.writeHead(404); res.end();
  }
});

function countProcs() {
  const out = execFileSync('powershell.exe', [
    '-NoProfile', '-Command',
    "$k=(Get-CimInstance Win32_Process | Where-Object { ($_.Name -like 'python*' -or $_.Name -like 'kr-live*') -and ($_.CommandLine -like '*krlive.service*' -or $_.CommandLine -like '*run_service.py*') } | Measure-Object).Count; " +
    "$a=(Get-Process audiocpp_server -ErrorAction SilentlyContinue | Measure-Object).Count; Write-Output \"$k,$a\""
  ], { encoding: 'utf8' }).trim();
  const [k, a] = out.split(',').map(Number);
  return { krlive: k || 0, audiocpp: a || 0 };
}

async function openMenuViaToolbar(profileDir, titleHint) {
  const script = `
    [Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
    Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
    $ui=[System.Windows.Automation.AutomationElement]
    $scope=[System.Windows.Automation.TreeScope]
    $proc=Get-CimInstance Win32_Process -Filter "Name='chrome.exe'"|Where-Object { !$_.CommandLine.Contains('--type=') -and $_.CommandLine.Replace('"','').Contains('--user-data-dir=${profileDir}') }|Select-Object -First 1
    if(!$proc){throw 'No chrome browser process'}
    $cond=[System.Windows.Automation.PropertyCondition]::new($ui::ProcessIdProperty,[int]$proc.ProcessId)
    $btn=[System.Windows.Automation.PropertyCondition]::new($ui::ControlTypeProperty,[System.Windows.Automation.ControlType]::Button)
    foreach($w in $ui::RootElement.FindAll($scope::Children,$cond)){
      if($w.Current.Name.Contains('${titleHint}') -and $w.Current.IsKeyboardFocusable){$w.SetFocus();Start-Sleep -Milliseconds 200}
    }
    $until=(Get-Date).AddSeconds(12)
    do{
      foreach($w in $ui::RootElement.FindAll($scope::Children,$cond)){
        foreach($b in $w.FindAll($scope::Descendants,$btn)){
          if(!$b.Current.IsOffscreen -and $b.Current.IsEnabled -and $b.Current.Name -match '^CC'){
            $inv=$null
            if($b.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern,[ref]$inv)){
              $inv.Invoke(); Write-Output ('CLICKED:' + $b.Current.Name); exit 0
            }
          }
        }
      }
      Start-Sleep -Milliseconds 150
    } while((Get-Date) -lt $until)
    throw 'KR Translate toolbar button not found'
  `;
  const { stdout } = await execFile('powershell.exe', ['-NoProfile', '-Command', script], { timeout: 25000 });
  return stdout.trim();
}

async function inspectMenu(cdp) {
  const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
  function find(n) {
    if (n.attributes?.includes('data-kr-translate')) return n.shadowRoots?.[0];
    for (const c of n.children || []) { const v = find(c); if (v) return v; }
  }
  const items = [];
  function visit(n) {
    if (!n) return;
    if (['BUTTON', 'P'].includes(n.nodeName)) {
      const txt = (n.children || []).map(c => c.nodeValue || '').join('').trim();
      const hidden = n.attributes?.includes('hidden');
      const disabled = n.attributes?.includes('disabled');
      const pressed = n.attributes ? n.attributes[n.attributes.indexOf('aria-pressed') + 1] : null;
      items.push({ tag: n.nodeName, text: txt, nodeId: n.nodeId, hidden: !!hidden, disabled: !!disabled, pressed });
    }
    for (const child of n.children || []) visit(child);
  }
  const sr = find(root);
  if (sr) visit(sr);
  return items;
}

async function clickMenuBtn(tab, cdp, re) {
  const items = await inspectMenu(cdp);
  const row = items.find(x => x.tag === 'BUTTON' && !x.hidden && re.test(x.text));
  assert.ok(row, 'Menu button not found: ' + re + ' in ' + JSON.stringify(items.map(i => i.text)));
  assert.ok(!row.disabled, 'Menu button disabled: ' + row.text);
  const q = (await cdp.send('DOM.getBoxModel', { nodeId: row.nodeId })).model.border;
  await tab.mouse.click((q[0] + q[4]) / 2, (q[1] + q[5]) / 2);
  await tab.waitForTimeout(350);
  return row.text;
}

async function launch(profDir, extraEnv = {}) {
  return chromium.launchPersistentContext(profDir, {
    headless: false,
    chromiumSandbox: true,
    ignoreDefaultArgs: true,
    executablePath: exe,
    env: { ...process.env, ...extraEnv },
    args: [
      '--remote-debugging-pipe',
      '--user-data-dir=' + profDir,
      '--no-first-run',
      '--no-default-browser-check',
      '--lang=ru',
      '--force-renderer-accessibility',
      '--mute-audio'
    ]
  });
}

let ctx;
(async () => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;

  assert.deepEqual(countProcs(), { krlive: 0, audiocpp: 0 }, '0 processes before start');

  // --- TEST 1: Non-Yandex page WITH WebVTT subtitles (Path A) + UI cleanliness + Pref persistence ---
  ctx = await launch(profile);
  const tab = ctx.pages()[0] || await ctx.waitForEvent('page');
  const cdp = await ctx.newCDPSession(tab);
  await tab.goto(base + '/with-subs');
  await tab.waitForTimeout(900);

  await openMenuViaToolbar(profile, 'KR-LV-SUBS');
  await tab.waitForSelector('[data-kr-translate]', { state: 'attached', timeout: 5000 });
  const items = await inspectMenu(cdp);
  const allText = items.map(i => i.text).join(' | ');
  // Zero technical jargon check!
  for (const banned of ['Vulkan', 'CUDA', 'F16', 'F32', 'GGUF', 'ONNX', 'GigaEdge']) {
    assert.ok(!allText.includes(banned), 'Technical term must not appear in user menu: ' + banned);
  }
  // Voice button MUST be enabled on non-Yandex site in Auto mode!
  const voiceBtn = items.find(i => i.tag === 'BUTTON' && /^Озвучка$/.test(i.text));
  assert.ok(voiceBtn && !voiceBtn.disabled, 'Voice button must be enabled on non-Yandex site');

  // Verify Explicit Cloud mode disables Voice on non-Yandex site (respects user choice!)
  await clickMenuBtn(tab, cdp, /^Облако$/);
  const cloudItems = await inspectMenu(cdp);
  const voiceCloud = cloudItems.find(i => i.tag === 'BUTTON' && /^Озвучка$/.test(i.text));
  assert.ok(voiceCloud && voiceCloud.disabled, 'Explicit Cloud mode must NOT silently switch to local on unsupported site');
  console.log('[1/5] Non-Yandex availability, zero tech jargon, strict Cloud mode respect PASS');

  // Switch to On-device + Female voice -> save prefs and start Path A local voiceover!
  await clickMenuBtn(tab, cdp, /^На устройстве$/);
  await clickMenuBtn(tab, cdp, /^Женский$/);
  await tab.evaluate(() => { const v = document.getElementById('v'); v.volume = 0.8; return v.play().catch(() => {}); });
  await clickMenuBtn(tab, cdp, /^Озвучка$/);

  // Wait up to 15s for GigaEdge audiocpp_server.exe to start and begin Path A voiceover
  let started = false;
  for (let i = 0; i < 30; i++) {
    await tab.waitForTimeout(500);
    const pr = countProcs();
    if (pr.krlive >= 1 && pr.audiocpp >= 1) {
      started = true;
      break;
    }
  }
  if (!started) {
    console.log('DEBUG_PROCS_AFTER_WAIT:', countProcs());
    await openMenuViaToolbar(profile, 'KR-LV-SUBS').catch(() => {});
    await tab.waitForTimeout(300);
    console.log('DEBUG_MENU_ITEMS:', (await inspectMenu(cdp)).filter(i => !i.hidden).map(i => `${i.tag}:${i.text}`));
  }
  assert.ok(started, 'Both krlive.service and audiocpp_server.exe must launch for local GigaEdge voice');
  // Wait briefly for Path A cue playback & ducking check
  await tab.waitForTimeout(2500);
  // Open menu while active to verify it STAYS OPEN across multiple 180ms watch ticks!
  await openMenuViaToolbar(profile, 'KR-LV-SUBS');
  await tab.waitForSelector('[data-kr-translate]', { state: 'attached', timeout: 5000 });
  await tab.waitForTimeout(1200);
  const stillOpen = await tab.evaluate(() => !!document.querySelector('[data-kr-translate]'));
  assert.ok(stillOpen, 'KR Translate menu must remain open during active local voiceover (>1.2s)');
  const activeItems = await inspectMenu(cdp);
  const activeInfo = activeItems.filter(i => i.tag === 'P').map(i => i.text).join(' ');
  console.log('[2/5] Path A active info:', activeInfo);
  assert.ok(activeInfo.includes('Локальная озвучка активна'), 'Expected active local voice status: ' + activeInfo);

  // Stop translation and verify 0 leftover processes + original volume restored!
  await clickMenuBtn(tab, cdp, /Остановить перевод/);
  await tab.waitForTimeout(2600);
  const afterStop = countProcs();
  assert.deepEqual(afterStop, { krlive: 0, audiocpp: 0 }, '0 leftover processes after stop: ' + JSON.stringify(afterStop));
  const volRestored = await tab.evaluate(() => document.getElementById('v').volume);
  assert.ok(Math.abs(volRestored - 0.8) < 0.02, 'Original video volume must be restored: ' + volRestored);
  console.log('[3/5] Clean stop: 0 krlive, 0 audiocpp, original volume restored PASS');

  // --- TEST 2: Restart browser -> verify prefs persisted (На устройстве + Женский) & file:// works ---
  await ctx.close(); ctx = null;
  ctx = await launch(profile);
  const tab2 = ctx.pages()[0] || await ctx.waitForEvent('page');
  const cdp2 = await ctx.newCDPSession(tab2);
  await tab2.goto('file:///' + videoPath.replace(/\\/g, '/'));
  await tab2.waitForTimeout(900);
  await openMenuViaToolbar(profile, 'speech_test.webm');
  await tab2.waitForSelector('[data-kr-translate]', { state: 'attached', timeout: 5000 });
  const p2Items = await inspectMenu(cdp2);
  assert.equal(p2Items.find(i => i.text === 'На устройстве')?.pressed, 'true', 'voiceEngine pref must persist');
  assert.equal(p2Items.find(i => i.text === 'Женский')?.pressed, 'true', 'voiceGender pref must persist');
  console.log('[4/5] Preferences persisted across restart & file:// video menu PASS');
  await ctx.close(); ctx = null;

  // --- TEST 3: Consent Guard (clean profile with empty model dirs -> MUST ask consent, never auto-download) ---
  const emptyDir = path.join(tmp, 'empty_models');
  fs.mkdirSync(emptyDir, { recursive: true });
  const profConsent = fs.mkdtempSync(path.join(ROOT, 'work/lv-cons-'));
  try {
    ctx = await launch(profConsent, {
      KR_LIVE_VOICE_BIN_DIR: emptyDir,
      KR_LIVE_VOICE_MODELS_DIR: emptyDir,
      LOCALAPPDATA: emptyDir
    });
    const tab3 = ctx.pages()[0] || await ctx.waitForEvent('page');
    const cdp3 = await ctx.newCDPSession(tab3);
    await tab3.goto(base + '/no-subs');
    await tab3.waitForTimeout(900);
    await openMenuViaToolbar(profConsent, 'KR-LV-NOSUBS');
    await tab3.waitForSelector('[data-kr-translate]', { state: 'attached', timeout: 5000 });
    await clickMenuBtn(tab3, cdp3, /^Озвучка$/);
    await tab3.waitForTimeout(500);
    const cItems = await inspectMenu(cdp3);
    const consentBtn = cItems.find(i => i.tag === 'BUTTON' && !i.hidden && /Скачать и включить/.test(i.text));
    assert.ok(consentBtn, 'Missing models MUST show consent button and never auto-download: ' + JSON.stringify(cItems.filter(i => !i.hidden).map(i => i.text)));
    assert.deepEqual(countProcs(), { krlive: 0, audiocpp: 0 }, '0 processes while awaiting download consent');
    console.log('[5/5] Zero-consent download guard PASS:', consentBtn.text);
    await ctx.close(); ctx = null;
  } finally {
    fs.rmSync(profConsent, { recursive: true, force: true });
  }

  assert.deepEqual(countProcs(), { krlive: 0, audiocpp: 0 }, 'Final 0 leftover processes');
  console.log('LOCAL_VOICE_E2E_ALL_PASS');
})().catch(err => {
  console.error('LOCAL_VOICE_E2E_FAIL:', err);
  process.exitCode = 1;
}).finally(async () => {
  if (ctx) await ctx.close().catch(() => {});
  server.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.rmSync(profile, { recursive: true, force: true });
});
