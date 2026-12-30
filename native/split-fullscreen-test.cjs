// Pre-release Split View in-pane video fullscreen test for KRbrowser.
// Verifies:
// 1. Entering fullscreen in RIGHT split pane stays inside its own pane (no Split View collapse, no reload).
// 2. LEFT split pane stays visible and unchanged while RIGHT is in fullscreen.
// 3. Real Esc key exits fullscreen cleanly inside the split pane without reload.
// 4. Entering fullscreen in LEFT split pane directly in 1 click works and exits cleanly on Esc (even when inactive/NumLock).
// 5. Neither pane ever reloads (hits.left === 1, hits.right === 1).
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const cp = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const CHROME = path.join(ROOT, 'native', 'src', 'out', 'KR', 'chrome.exe');

async function main() {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'kr-split-fs-'));
  const hits = { left: 0, right: 0 };
  const srv = http.createServer((req, res) => {
    if (req.url === '/left') hits.left++;
    if (req.url === '/right') hits.right++;
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html><html><head><title>KR_SPLIT_TEST_${req.url.slice(1)}</title></head><body style="background:#111;color:#fff;margin:0">
      <h1>${req.url}</h1>
      <div id="box" style="width:300px;height:180px;background:#2563eb">VIDEO</div>
      <button id="fs" onclick="window.__fs='clk';document.getElementById('box').requestFullscreen().then(()=>{window.__fs='ok'}).catch(e=>{window.__fs='err:'+e})">FS</button>
      <script>
        window.__loaded = Date.now();
        window.addEventListener('fullscreenchange', () => {
          window.__fc = (window.__fc || 0) + 1;
        });
      </script>
    </body></html>`);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;

  const ctx = await chromium.launchPersistentContext(prof, {
    executablePath: CHROME,
    headless: false,
    viewport: null,
    args: ['--no-first-run', '--window-position=80,60', '--window-size=1280,820'],
    env: {
      ...process.env,
      GOOGLE_API_KEY: 'no',
      GOOGLE_DEFAULT_CLIENT_ID: 'no',
      GOOGLE_DEFAULT_CLIENT_SECRET: 'no'
    }
  });

  try {
    const p1 = ctx.pages()[0] || await ctx.newPage();
    await p1.goto(base + '/left', { waitUntil: 'domcontentloaded' });
    const p2 = await ctx.newPage();
    await p2.goto(base + '/right', { waitUntil: 'domcontentloaded' });
    await p2.bringToFront();
    await p2.waitForTimeout(500);

    // Pair the two tabs into Split View via native KR menu button (scoped to THIS test window only)
    const ps = `
      Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
      Add-Type -Namespace Win32 -Name Native -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);'
      $root = [System.Windows.Automation.AutomationElement]::RootElement
      $wins = $root.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition)
      $win = $null
      foreach ($w in $wins) {
        if ($w.Current.Name -like "*KR_SPLIT_TEST_*") { $win = $w; break }
      }
      if (-not $win) { exit 2 }
      [void][Win32.Native]::SetForegroundWindow([IntPtr]$win.Current.NativeWindowHandle)
      Start-Sleep -Milliseconds 150
      $cond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::NameProperty, "KR")
      $btn = $win.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $cond)
      if ($btn) {
        $btn.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
      }
      Start-Sleep -Milliseconds 500
      $all = $root.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition)
      foreach ($e in $all) {
        $n = $e.Current.Name
        if ($n -like "*В паре с предыдущей*" -or $n -like "*Pair with previous*") {
          $e.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
          Write-Output "PAIRED"
          break
        }
      }
    `;
    const pairOut = cp.execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], { encoding: 'utf8' }).trim();
    assert.equal(pairOut, 'PAIRED', 'Failed to enter Split View via KR menu');
    await p2.waitForTimeout(700);

    const beforeLeft = await p1.evaluate(() => ({ w: window.innerWidth, loaded: window.__loaded }));
    const beforeRight = await p2.evaluate(() => ({ w: window.innerWidth, loaded: window.__loaded }));
    assert.ok(beforeLeft.w > 400 && beforeLeft.w < 750, `Expected left split pane width ~585, got ${beforeLeft.w}`);
    assert.ok(beforeRight.w > 400 && beforeRight.w < 750, `Expected right split pane width ~585, got ${beforeRight.w}`);

    // 1. Fullscreen on RIGHT split pane stays inside RIGHT pane while LEFT stays visible
    await p2.locator('#fs').click();
    await p2.waitForTimeout(700);
    const fsRight = await p2.evaluate(() => {
      const r = document.getElementById('box').getBoundingClientRect();
      return {
        fs: !!document.fullscreenElement,
        log: window.__fs,
        winW: window.innerWidth,
        winH: window.innerHeight,
        boxW: Math.round(r.width),
        boxH: Math.round(r.height),
        loaded: window.__loaded
      };
    });
    const leftWhileRightFs = await p1.evaluate(() => ({ winW: window.innerWidth, vis: document.visibilityState }));
    console.log('RIGHT split FS:', fsRight, 'LEFT:', leftWhileRightFs);
    assert.equal(fsRight.fs, true, 'Right split pane did not enter fullscreen');
    assert.equal(fsRight.log, 'ok');
    assert.equal(fsRight.boxW, beforeRight.w, 'Video width must match split pane width, not full window');
    assert.equal(fsRight.boxH, fsRight.winH, 'Video height must fill split pane height');
    assert.equal(fsRight.loaded, beforeRight.loaded, 'Right pane must not reload');
    assert.equal(leftWhileRightFs.vis, 'visible', 'Left split pane must stay visible');
    assert.equal(leftWhileRightFs.winW, beforeLeft.w, 'Left split pane width must not change');

    const sendEscToTestWindow = () => {
      cp.execFileSync('powershell.exe', ['-NoProfile', '-Command', `
        Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms
        Add-Type -Namespace Win32 -Name Native -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);'
        $wins = [System.Windows.Automation.AutomationElement]::RootElement.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition)
        foreach ($w in $wins) {
          if ($w.Current.Name -like "*KR_SPLIT_TEST_*") {
            [void][Win32.Native]::SetForegroundWindow([IntPtr]$w.Current.NativeWindowHandle)
            Start-Sleep -Milliseconds 120
            break
          }
        }
        [System.Windows.Forms.SendKeys]::SendWait("{ESC}")
      `]);
    };

    // 2. Exit RIGHT fullscreen via real Windows Esc key (focus test window first)
    await p2.bringToFront();
    await p2.waitForTimeout(150);
    sendEscToTestWindow();
    await p2.waitForTimeout(600);
    const afterEscRight = await p2.evaluate(() => ({
      fs: !!document.fullscreenElement,
      boxW: Math.round(document.getElementById('box').getBoundingClientRect().width),
      loaded: window.__loaded
    }));
    console.log('After Esc on RIGHT:', afterEscRight);
    assert.equal(afterEscRight.fs, false, 'Esc must exit Split View fullscreen on right pane');
    assert.equal(afterEscRight.boxW, 300, 'Video element must return to original size after Esc');
    assert.equal(afterEscRight.loaded, beforeRight.loaded);

    // 3. Enter fullscreen on LEFT split pane directly in 1 click
    await p1.locator('#fs').click();
    await p1.waitForTimeout(700);
    const fsLeft = await p1.evaluate(() => {
      const r = document.getElementById('box').getBoundingClientRect();
      return {
        fs: !!document.fullscreenElement,
        log: window.__fs,
        winW: window.innerWidth,
        winH: window.innerHeight,
        boxW: Math.round(r.width),
        boxH: Math.round(r.height),
        loaded: window.__loaded
      };
    });
    const rightWhileLeftFs = await p2.evaluate(() => ({ winW: window.innerWidth, vis: document.visibilityState }));
    console.log('LEFT split FS:', fsLeft, 'RIGHT:', rightWhileLeftFs);
    assert.equal(fsLeft.fs, true, 'Left split pane must enter fullscreen in 1 click');
    assert.equal(fsLeft.log, 'ok');
    assert.equal(fsLeft.boxW, beforeLeft.w);
    assert.equal(fsLeft.boxH, fsLeft.winH);
    assert.equal(fsLeft.loaded, beforeLeft.loaded, 'Left pane must not reload');
    assert.equal(rightWhileLeftFs.vis, 'visible', 'Right split pane must stay visible');

    // 4. Exit LEFT fullscreen via real Windows Esc key (focus test window first)
    await p1.bringToFront();
    await p1.waitForTimeout(150);
    sendEscToTestWindow();
    await p1.waitForTimeout(600);
    const afterEscLeft = await p1.evaluate(() => ({
      fs: !!document.fullscreenElement,
      boxW: Math.round(document.getElementById('box').getBoundingClientRect().width),
      loaded: window.__loaded
    }));
    console.log('After Esc on LEFT:', afterEscLeft);
    assert.equal(afterEscLeft.fs, false, 'Esc must exit Split View fullscreen on left pane');
    assert.equal(afterEscLeft.boxW, 300);
    assert.equal(afterEscLeft.loaded, beforeLeft.loaded);

    // 5. Zero reloads across entire Split View fullscreen cycle
    assert.deepEqual(hits, { left: 1, right: 1 }, 'Split panes must never reload during fullscreen transitions');
    console.log('SPLIT_FULLSCREEN_TEST_PASS');
  } finally {
    await ctx.close();
    srv.close();
    fs.rmSync(prof, { recursive: true, force: true });
  }
}

main().catch(e => {
  console.error('SPLIT_FULLSCREEN_TEST_FAIL:', e);
  process.exit(1);
});
