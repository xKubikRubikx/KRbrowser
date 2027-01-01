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
const tmp = fs.mkdtempSync(path.join(ROOT, 'work/lt-test-'));
const profile = fs.mkdtempSync(path.join(ROOT, 'work/lt-prof-'));

// Build tiny local WebM fixture with real English speech (from KRLiveTranslate test_audio)
const speechWav = 'D:\\Project\\KRLiveTranslate\\test_audio\\genres\\01_short_conv.wav';
const videoPath = path.join(tmp, 'speech_test.webm');
execFileSync('ffmpeg', [
  '-y', '-f', 'lavfi', '-i', 'color=c=0x161c24:s=640x360:d=10',
  '-i', speechWav, '-t', '10',
  '-c:v', 'libvpx', '-c:a', 'libopus', '-shortest', videoPath
], { stdio: 'ignore' });
const videoBuf = fs.readFileSync(videoPath);

const server = http.createServer((req, res) => {
  if (req.url === '/html5-video') {
    res.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'content-security-policy': "require-trusted-types-for 'script'"
    });
    res.end('<!doctype html><title>KR-LT-HTML5</title><body style="margin:0;background:#111"><video id="v" src="/speech.webm" controls width="640" height="360"></video></body>');
  } else if (req.url === '/speech.webm') {
    res.writeHead(200, { 'content-type': 'video/webm', 'content-length': videoBuf.length, 'accept-ranges': 'bytes' });
    res.end(videoBuf);
  } else {
    res.writeHead(404); res.end();
  }
});

function countLiveTranslateServices() {
  const out = execFileSync('powershell.exe', [
    '-NoProfile', '-Command',
    "(Get-CimInstance Win32_Process | Where-Object { ($_.Name -like 'python*' -or $_.Name -like 'kr-live*') -and ($_.CommandLine -like '*krlive.service*' -or $_.CommandLine -like '*run_service.py*') } | Measure-Object).Count"
  ], { encoding: 'utf8' }).trim();
  return Number(out) || 0;
}

async function clickToolbarButton(profileDir, titleHint, nameRegex) {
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
      if($w.Current.Name.Contains('${titleHint}') -and $w.Current.IsKeyboardFocusable){$w.SetFocus();Start-Sleep -Milliseconds 250}
    }
    $until=(Get-Date).AddSeconds(12)
    do{
      foreach($w in $ui::RootElement.FindAll($scope::Children,$cond)){
        foreach($b in $w.FindAll($scope::Descendants,$btn)){
          if(!$b.Current.IsOffscreen -and $b.Current.IsEnabled -and $b.Current.Name -match '${nameRegex}'){
            $inv=$null
            if($b.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern,[ref]$inv)){
              $inv.Invoke(); Write-Output ('CLICKED:' + $b.Current.Name); exit 0
            }
          }
        }
      }
      Start-Sleep -Milliseconds 150
    } while((Get-Date) -lt $until)
    throw 'Button not found: ${nameRegex}'
  `;
  const { stdout } = await execFile('powershell.exe', ['-NoProfile', '-Command', script], { timeout: 25000 });
  return stdout.trim();
}

async function getToolbarButtonName(profileDir, nameRegex) {
  const script = `
    [Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
    Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
    $ui=[System.Windows.Automation.AutomationElement]
    $scope=[System.Windows.Automation.TreeScope]
    $proc=Get-CimInstance Win32_Process -Filter "Name='chrome.exe'"|Where-Object { !$_.CommandLine.Contains('--type=') -and $_.CommandLine.Replace('"','').Contains('--user-data-dir=${profileDir}') }|Select-Object -First 1
    if(!$proc){exit 0}
    $cond=[System.Windows.Automation.PropertyCondition]::new($ui::ProcessIdProperty,[int]$proc.ProcessId)
    $btn=[System.Windows.Automation.PropertyCondition]::new($ui::ControlTypeProperty,[System.Windows.Automation.ControlType]::Button)
    foreach($w in $ui::RootElement.FindAll($scope::Children,$cond)){
      foreach($b in $w.FindAll($scope::Descendants,$btn)){
        if(!$b.Current.IsOffscreen -and $b.Current.Name -match '${nameRegex}'){
          Write-Output $b.Current.Name; exit 0
        }
      }
    }
  `;
  const { stdout } = await execFile('powershell.exe', ['-NoProfile', '-Command', script], { timeout: 15000 });
  return stdout.trim();
}

let context;
(async () => {
  const results = {
    yandexRemoved: false,
    settingsSaved: false,
    zeroBgBeforeStart: false,
    toolbarButtonFound: '',
    serviceStarted: false,
    overlayMounted: false,
    serviceStoppedZeroBg: false,
    localFileSupported: false,
    youtubeSupported: false,
    twitchSupported: false,
    btnStatesObserved: []
  };

  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;

  assert.equal(countLiveTranslateServices(), 0, 'No krlive.service should run before start');
  results.zeroBgBeforeStart = true;

  context = await chromium.launchPersistentContext(profile, {
    headless: false,
    chromiumSandbox: true,
    ignoreDefaultArgs: true,
    executablePath: exe,
    args: [
      '--remote-debugging-pipe',
      '--user-data-dir=' + profile,
      '--no-first-run',
      '--no-default-browser-check',
      '--lang=ru',
      '--force-renderer-accessibility'
    ]
  });

  const tab = context.pages()[0] || await context.waitForEvent('page', { timeout: 15000 });

  // 1. Verify old Yandex VOT removed & new KR Live Translate subtitle settings dialog works
  await tab.goto('chrome://new-tab-page-third-party/');
  await tab.waitForTimeout(800);
  await tab.evaluate(() => window.krOpenControlCenter && window.krOpenControlCenter('search'));
  await tab.waitForTimeout(500);
  const ccText = await tab.evaluate(() => document.body.innerText);
  assert.ok(!ccText.includes('VOT / Яндекс'), 'Old Yandex VOT text must be removed');
  assert.ok(ccText.includes('KR Translate') || ccText.includes('KR Live Translate'), 'New KR Translate entry must exist in Control Center');
  results.yandexRemoved = true;

  await tab.evaluate(() => document.getElementById('krVotOpen').click());
  await tab.waitForSelector('#krVotDlg[open]');
  await tab.fill('#krLtFontSize', '24');
  await tab.fill('#krLtBgOpacity', '82');
  await tab.selectOption('#krLtPosition', 'bottom');
  await tab.fill('#krLtWidthPct', '76');
  await tab.selectOption('#krLtMaxLines', '3');
  await tab.fill('#krLtAutoHide', '6');
  await tab.locator('#krVotDlg button[type=submit]').click();
  await tab.waitForSelector('#krVotDlg', { state: 'hidden' });

  // Verify persisted prefs via vot-read
  await tab.evaluate(() => document.getElementById('krVotOpen').click());
  await tab.waitForSelector('#krVotDlg[open]');
  const saved = await tab.evaluate(() => ({
    fontSize: document.getElementById('krLtFontSize').value,
    bgOpacity: document.getElementById('krLtBgOpacity').value,
    widthPct: document.getElementById('krLtWidthPct').value,
    maxLines: document.getElementById('krLtMaxLines').value,
    autoHide: document.getElementById('krLtAutoHide').value
  }));
  assert.equal(saved.fontSize, '24');
  assert.equal(saved.bgOpacity, '82');
  assert.equal(saved.widthPct, '76');
  assert.equal(saved.maxLines, '3');
  assert.equal(saved.autoHide, '6');
  await tab.locator('#krVotDlg button[type=button]').first().click();
  results.settingsSaved = true;
  console.log('1. Control Center & Subtitle Settings persisted OK:', saved);

  // 2. Verify zero background process before clicking toolbar button
  assert.equal(countLiveTranslateServices(), 0, 'Must have 0 background processes while disabled');

  // 3. Open HTML5 video page, verify CC button, click to start KR Live Translate!
  await tab.goto(base + '/html5-video');
  await tab.waitForTimeout(900);
  const clickedStart = await clickToolbarButton(profile, 'KR-LT-HTML5', '^CC');
  await tab.waitForSelector('[data-kr-translate]');
  await tab.keyboard.press('Enter');
  results.toolbarButtonFound = clickedStart;
  console.log('2. Clicked toolbar button to START:', clickedStart);

  // Wait up to 14s for service to reach listening/translating and mount overlay
  let ready = false;
  for (let i = 0; i < 28; i++) {
    await tab.waitForTimeout(500);
    const cnt = countLiveTranslateServices();
    const bname = await getToolbarButtonName(profile, '^CC');
    if (bname && !results.btnStatesObserved.includes(bname)) results.btnStatesObserved.push(bname);
    const hasOverlay = await tab.evaluate(() => !!document.querySelector('[data-kr-live-subs="1"]'));
    if (cnt >= 1) results.serviceStarted = true;
    if (hasOverlay) results.overlayMounted = true;
    if (bname.includes('слушаю') || bname.includes('перевод') || bname.includes('listen') || bname.includes('live')) {
      ready = true;
      break;
    }
  }
  assert.ok(results.serviceStarted, 'krlive.service must launch when clicked');
  assert.ok(results.overlayMounted, 'Dark Liquid Matte overlay [data-kr-live-subs="1"] must mount');
  assert.ok(ready, 'Toolbar button must reach listening/translating state: ' + JSON.stringify(results.btnStatesObserved));
  console.log('3. Service active & overlay mounted! States:', results.btnStatesObserved);

  // Play HTML5 video with sound briefly so speech reaches loopback -> translating state
  await tab.evaluate(() => { const v = document.getElementById('v'); v.volume = 0.7; return v.play().catch(() => {}); });
  await tab.waitForTimeout(5000);
  const bnameDuring = await getToolbarButtonName(profile, '^CC');
  if (bnameDuring && !results.btnStatesObserved.includes(bnameDuring)) results.btnStatesObserved.push(bnameDuring);
  console.log('4. During HTML5 playback button state:', bnameDuring);

  // 4. Test local file:// video page compatibility
  await tab.goto('file:///' + videoPath.replace(/\\/g, '/'));
  await tab.waitForTimeout(1000);
  const bnameFile = await getToolbarButtonName(profile, '^CC');
  results.localFileSupported = !!bnameFile;
  console.log('5. Local file:// video button visible:', bnameFile);

  // 5. Click toolbar button again to STOP -> verify overlay hidden & 0 background processes!
  await tab.goto(base + '/html5-video');
  await tab.waitForTimeout(600);
  const clickedStop = await clickToolbarButton(profile, 'KR-LT-HTML5', '^CC');
  await tab.waitForSelector('[data-kr-translate]');
  await tab.keyboard.press('Enter');
  console.log('6. Clicked toolbar button to STOP:', clickedStop);
  await tab.waitForTimeout(2600);
  const afterCount = countLiveTranslateServices();
  const overlayAfter = await tab.evaluate(() => !!document.querySelector('[data-kr-live-subs="1"]'));
  assert.equal(afterCount, 0, 'krlive.service must exit completely on stop (found ' + afterCount + ')');
  assert.equal(overlayAfter, false, 'Overlay must be removed on stop');
  results.serviceStoppedZeroBg = true;
  console.log('7. Stopped cleanly: 0 background processes, overlay removed!');

  // 6. Compatibility check on live YouTube & Twitch pages (button visible & zero crashes)
  try {
    await tab.goto('https://www.youtube.com/watch?v=aqz-KE-bpKQ', { waitUntil: 'domcontentloaded', timeout: 20000 });
    await tab.waitForTimeout(1800);
    results.youtubeSupported = !!(await getToolbarButtonName(profile, '^CC'));
  } catch (e) { console.log('YouTube note:', e.message); }
  try {
    await tab.goto('https://www.twitch.tv/directory', { waitUntil: 'domcontentloaded', timeout: 20000 });
    await tab.waitForTimeout(1800);
    results.twitchSupported = !!(await getToolbarButtonName(profile, '^CC'));
  } catch (e) { console.log('Twitch note:', e.message); }

  fs.writeFileSync(path.join(ROOT, 'work/live-translate-e2e.json'), JSON.stringify(results, null, 2));
  console.log('LIVE_TRANSLATE_E2E_OK:', JSON.stringify(results));
})().catch(err => {
  console.error('LIVE_TRANSLATE_E2E_FAIL:', err);
  process.exitCode = 1;
}).finally(async () => {
  if (context) await context.close().catch(() => {});
  server.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.rmSync(profile, { recursive: true, force: true });
});
