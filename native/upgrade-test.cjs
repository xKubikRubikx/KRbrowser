// Tracked pre-release isolated upgrade verification test.
// Upgrades an isolated copy of the previous local release to current VERSION via
// native/update-apply.ps1 (ECDSA P-256 + SHA-256) while preserving Data (Bookmarks,
// KR Dock prefs, Notebook backup) and verifying crash-safe startup + FileVersion parity.
// NEVER touches HKCU Windows Installer or any user profile.
'use strict';

const { chromium } = require('playwright-core');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const cp = require('node:child_process');
const assert = require('node:assert/strict');

const ROOT = path.resolve(__dirname, '..');
const VER = fs.readFileSync(path.join(ROOT, 'VERSION'), 'utf8').trim();
const ENV = {
  ...process.env,
  GOOGLE_API_KEY: 'no',
  GOOGLE_DEFAULT_CLIENT_ID: 'no',
  GOOGLE_DEFAULT_CLIENT_SECRET: 'no'
};

function findPreviousReleaseDir() {
  const fromArgIdx = process.argv.indexOf('--from');
  if (fromArgIdx >= 0 && process.argv[fromArgIdx + 1]) {
    return path.resolve(process.argv[fromArgIdx + 1]);
  }
  const relDir = path.join(ROOT, 'release');
  const currentName = `KRbrowser-${VER}-dev`;
  const dirs = fs.readdirSync(relDir, { withFileTypes: true })
    .filter(d => d.isDirectory() && /^KRbrowser-\d+\.\d+\.\d+-dev$/.test(d.name) && d.name !== currentName)
    .map(d => {
      const m = d.name.match(/(\d+)\.(\d+)\.(\d+)/);
      return { name: d.name, ver: [Number(m[1]), Number(m[2]), Number(m[3])] };
    })
    .sort((a, b) => (b.ver[0] - a.ver[0]) || (b.ver[1] - a.ver[1]) || (b.ver[2] - a.ver[2]));
  assert(dirs.length > 0, 'No previous release/KRbrowser-*-dev folder found for upgrade test');
  return path.join(relDir, dirs[0].name);
}

async function main() {
  const prevDir = findPreviousReleaseDir();
  const zipCur = path.join(ROOT, 'dist', `KRbrowser-Portable-${VER}-x64.zip`);
  const setupCur = path.join(ROOT, 'dist', `KRbrowser-Setup-${VER}-x64.exe`);
  const manifest = path.join(ROOT, 'dist', 'update-manifest.json');
  for (const p of [prevDir, zipCur, setupCur, manifest]) {
    assert(fs.existsSync(p), 'Missing required file/dir: ' + p);
  }

  const setupVer = cp.execFileSync('powershell.exe', ['-NoProfile', '-Command',
    `(Get-Item -LiteralPath '${setupCur}').VersionInfo.FileVersion`
  ], { encoding: 'utf8' }).trim();
  assert.equal(setupVer, `${VER}.0`, `Setup.exe FileVersion mismatch: ${setupVer}`);

  const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kr-upgrade-test-'));
  const installDir = path.join(stageDir, 'KRbrowser');
  try {
    fs.cpSync(prevDir, installDir, { recursive: true });
    const dataDir = path.join(installDir, 'Data', 'Default');
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(path.join(dataDir, 'Bookmarks'), JSON.stringify({
      checksum: '',
      roots: {
        bookmark_bar: {
          children: [{ date_added: '13300000000000000', guid: '00000000-0000-4000-a000-000000000001', id: '2', name: 'KR Upgrade Bookmark', type: 'url', url: 'https://github.com/xKubikRubikx/KRbrowser' }],
          date_added: '13300000000000000', id: '1', name: 'Bookmarks bar', type: 'folder'
        },
        other: { children: [], id: '3', name: 'Other', type: 'folder' },
        synced: { children: [], id: '4', name: 'Mobile', type: 'folder' }
      },
      version: 1
    }));
    fs.writeFileSync(path.join(dataDir, 'Preferences'), JSON.stringify({
      profile: { exit_type: 'Crashed', exited_cleanly: false },
      kr: {
        ui_lang: 'ru',
        dock: { enabled: true, side: 'right', overlay: true, apps: [{ id: 'tg', name: 'Telegram Web', url: 'https://web.telegram.org/a/', mode: 'eco', width: 477, mobile: false, zoom: 90 }] }
      }
    }));
    const notesDir = path.join(dataDir, 'KRNotesMedia');
    fs.mkdirSync(notesDir, { recursive: true });
    fs.writeFileSync(path.join(notesDir, 'notebook-backup.json'), JSON.stringify({
      rev: 3, paper: 'dark', ruling: 'lines', activeId: 'u1', deletedIds: {},
      notes: [{ id: 'u1', title: 'Заметка до обновления', body: 'Сохранность данных при обновлении!', color: '#D8A95A', createdAt: Date.now(), updatedAt: Date.now(), todos: [{ text: 'Проверить обновление', done: true }], clips: [], attachments: [] }]
    }));

    cp.execFileSync('powershell.exe', [
      '-NoProfile', '-ExecutionPolicy', 'Bypass',
      '-File', path.join(ROOT, 'native', 'update-apply.ps1'),
      '-InstallDir', installDir,
      '-ZipPath', zipCur,
      '-ManifestPath', manifest
    ], { stdio: 'inherit', windowsHide: true });

    const postVer = cp.execFileSync('powershell.exe', ['-NoProfile', '-Command',
      `(Get-Item -LiteralPath '${path.join(installDir, 'KRbrowser.exe')}').VersionInfo.FileVersion`
    ], { encoding: 'utf8' }).trim();
    assert.equal(postVer, `${VER}.0`, `Upgraded KRbrowser.exe FileVersion mismatch: ${postVer}`);

    const ctx = await chromium.launchPersistentContext(path.join(installDir, 'Data'), {
      executablePath: path.join(installDir, 'Application', 'chrome.exe'),
      headless: false,
      args: ['--no-first-run', '--window-position=-2200,-2200', '--window-size=1100,720'],
      env: ENV
    });
    try {
      const page = ctx.pages()[0] || await ctx.newPage();
      await page.goto('chrome://new-tab-page-third-party/#kr-settings', { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1000);
      await page.getByText(/О KRbrowser|About KRbrowser/i).first().click();
      await page.waitForTimeout(450);
      assert((await page.locator('.kr-cc-main').innerText()).includes(`KRbrowser ${VER}`));

      const dockSt = await page.evaluate(() => new Promise(resolve => {
        const id = 896666;
        const orig = window.krNetworkReply;
        window.krNetworkReply = (tok, r) => {
          if (tok === id) { window.krNetworkReply = orig; resolve(r); return; }
          if (orig) orig(tok, r);
        };
        chrome.send('krNetwork', [id, { op: 'dock-read' }]);
        setTimeout(() => resolve(null), 5000);
      }));
      assert.equal(dockSt.side, 'right');
      assert.equal(dockSt.overlay, true);
      assert.equal(dockSt.apps[0].width, 477);

      const np = await ctx.newPage();
      await np.goto('chrome://new-tab-page-third-party/#kr-notes', { waitUntil: 'domcontentloaded' });
      await np.waitForTimeout(1000);
      assert.equal(await np.locator('.np-title').inputValue(), 'Заметка до обновления');
      assert((await np.locator('.np-paper-area').innerText()).includes('Сохранность данных при обновлении!'));

      const bm = JSON.parse(fs.readFileSync(path.join(dataDir, 'Bookmarks'), 'utf8'));
      assert.equal(bm.roots.bookmark_bar.children[0].name, 'KR Upgrade Bookmark');
      console.log(`UPGRADE_TEST_PASS: ${path.basename(prevDir)} -> ${VER} (KRbrowser.exe=${postVer}, Setup.exe=${setupVer})`);
    } finally {
      await ctx.close();
    }
  } finally {
    fs.rmSync(stageDir, { recursive: true, force: true });
  }
}

main().catch(e => { console.error('UPGRADE_TEST_FAILED:', e); process.exit(1); });
