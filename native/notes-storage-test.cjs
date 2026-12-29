// Tracked pre-release regression test for KRbrowser Tactile Paper Notebook (#kr-notes).
// Covers:
// 1. Legacy localStorage -> IndexedDB + atomic native disk backup migration
// 2. 100% full localStorage (QuotaExceededError) -> 0 data loss (body, todo, inline link, PNG attachment)
// 3. IndexedDB QuotaExceededError -> visible warning banner + JSON export + Retry recovery
// 4. Multi-window BroadcastChannel + Web Locks concurrent editing & conflict copy preservation
'use strict';

const { chromium } = require('playwright-core');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');

const ROOT = path.resolve(__dirname, '..');
const CHROME = process.env.KR_CHROME || path.join(ROOT, 'native', 'src', 'out', 'KR', 'chrome.exe');
const ENV = {
  ...process.env,
  GOOGLE_API_KEY: 'no',
  GOOGLE_DEFAULT_CLIENT_ID: 'no',
  GOOGLE_DEFAULT_CLIENT_SECRET: 'no'
};

async function main() {
  assert(fs.existsSync(CHROME), 'chrome.exe not found: ' + CHROME);
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'kr-notes-test-'));
  const dlDir = path.join(prof, 'dl');
  fs.mkdirSync(dlDir, { recursive: true });

  const ctx = await chromium.launchPersistentContext(prof, {
    executablePath: CHROME,
    headless: false,
    acceptDownloads: true,
    args: ['--no-first-run', '--window-position=-2200,-2200', '--window-size=1100,760'],
    env: ENV
  });
  const errors = [];
  try {
    const p1 = ctx.pages()[0] || await ctx.newPage();
    p1.on('pageerror', e => errors.push('p1:' + e.message));

    // 1. Seed legacy localStorage and verify safe migration -> IndexedDB + atomic disk backup
    await p1.goto('chrome://new-tab-page-third-party/', { waitUntil: 'domcontentloaded' });
    await p1.evaluate(() => {
      localStorage.setItem('kr-notebook-v1', JSON.stringify({
        paper: 'dark',
        ruling: 'dots',
        activeId: 'leg1',
        notes: [{
          id: 'leg1',
          title: 'Миграция заметок',
          body: 'Важный текст с https://github.com/xKubikRubikx/KRbrowser',
          color: '#5BB6F5',
          createdAt: Date.now() - 60000,
          updatedAt: Date.now() - 5000,
          todos: [{ text: 'Проверить задачу', done: true }, { text: 'Ещё одна', done: false }],
          clips: [{ title: 'GitHub', url: 'https://github.com/xKubikRubikx/KRbrowser' }],
          attachments: []
        }]
      }));
    });
    await p1.goto('about:blank');
    await p1.goto('chrome://new-tab-page-third-party/#kr-notes', { waitUntil: 'domcontentloaded' });
    await p1.waitForTimeout(1200);

    const mig = await p1.evaluate(async () => {
      const db = await new Promise((res, rej) => {
        const r = indexedDB.open('kr-notebook-db', 1);
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
      const mainRec = await new Promise((res, rej) => {
        const tx = db.transaction('records', 'readonly');
        const g = tx.objectStore('records').get('main');
        g.onsuccess = () => res(g.result);
        g.onerror = () => rej(g.error);
      });
      db.close();
      return {
        title: document.querySelector('.np-title')?.value,
        inlineLinks: document.querySelectorAll('a.np-inline-a').length,
        todos: document.querySelectorAll('.np-todo').length,
        clips: document.querySelectorAll('.np-clip').length,
        idbRev: mainRec?.rev,
        idbTitle: mainRec?.notes?.[0]?.title
      };
    });
    const backupFile = path.join(prof, 'Default', 'KRNotesMedia', 'notebook-backup.json');
    assert.equal(mig.title, 'Миграция заметок');
    assert.equal(mig.inlineLinks, 1);
    assert.equal(mig.todos, 2);
    assert.equal(mig.clips, 1);
    assert(mig.idbRev >= 1 && mig.idbTitle === 'Миграция заметок');
    assert(fs.existsSync(backupFile), 'Atomic native disk backup not created');
    console.log('[1/4] Legacy localStorage -> IndexedDB + Disk Backup migration: PASS');

    // 2. Fill localStorage to 100% quota -> verify 0 data loss (body, todo, link, PNG attachment)
    const hitQuota = await p1.evaluate(() => {
      const big = 'X'.repeat(200 * 1024);
      let hit = false;
      for (let i = 0; i < 60; i++) {
        try { localStorage.setItem('__fill_' + i, big); } catch { hit = true; break; }
      }
      const small = 'Y'.repeat(4096);
      for (let i = 0; i < 100; i++) {
        try { localStorage.setItem('__fill_s_' + i, small); } catch { hit = true; break; }
      }
      return hit;
    });
    assert(hitQuota, 'Expected localStorage QuotaExceededError');

    await p1.locator('.np-paper-area').click();
    await p1.keyboard.press('End');
    await p1.keyboard.type('\nСохранено при полном localStorage! https://example.com');
    await p1.locator('button.np-pill', { hasText: /Задача|Task/ }).click();
    await p1.waitForTimeout(100);
    await p1.keyboard.type('Задача при полном localStorage');

    const pngPath = path.join(prof, 'sample.png');
    fs.writeFileSync(pngPath, Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64'
    ));
    await p1.locator('input[type="file"]').setInputFiles(pngPath);
    await p1.waitForTimeout(800);
    await p1.evaluate(() => window.__krNotesDebug.flush());
    await p1.waitForTimeout(300);

    await p1.reload({ waitUntil: 'domcontentloaded' });
    await p1.waitForTimeout(1000);
    const afterFull = await p1.evaluate(() => ({
      body: document.querySelector('.np-paper-area')?.innerText || '',
      todos: [...document.querySelectorAll('.np-todo input[type="text"]')].map(i => i.value),
      imgs: document.querySelectorAll('.np-media-img').length,
      links: document.querySelectorAll('a.np-inline-a').length,
      alertVisible: !document.querySelector('.np-alert')?.hidden
    }));
    assert(afterFull.body.includes('Сохранено при полном localStorage!'));
    assert(afterFull.todos.includes('Задача при полном localStorage'));
    assert.equal(afterFull.imgs, 1);
    assert.equal(afterFull.links, 2);
    assert.equal(afterFull.alertVisible, false);
    console.log('[2/4] Full localStorage (QuotaExceededError) -> 0 data loss: PASS');

    await p1.evaluate(() => {
      for (const k of Object.keys(localStorage)) {
        if (k.startsWith('__fill_')) localStorage.removeItem(k);
      }
    });

    // 3. Simulate IndexedDB QuotaExceededError -> warning banner + JSON export + Retry recovery
    await p1.evaluate(() => {
      window.__origIdbPut = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function() {
        throw new DOMException('Simulated storage quota exceeded', 'QuotaExceededError');
      };
    });
    await p1.locator('.np-paper-area').click();
    await p1.keyboard.press('End');
    await p1.keyboard.type('\nНесохранённая в IDB строка');
    await p1.waitForTimeout(400);
    await p1.evaluate(() => window.__krNotesDebug.flush());
    await p1.waitForTimeout(300);

    const alertShown = await p1.evaluate(() => !document.querySelector('.np-alert')?.hidden);
    assert.equal(alertShown, true, 'Warning banner did not appear on IDB write failure');

    const [download] = await Promise.all([
      p1.waitForEvent('download', { timeout: 5000 }),
      p1.locator('.np-alert-btn.primary').click()
    ]);
    const expPath = path.join(dlDir, download.suggestedFilename());
    await download.saveAs(expPath);
    const expJson = JSON.parse(fs.readFileSync(expPath, 'utf8'));
    assert.equal(expJson.format, 'kr-notebook-backup-v1');
    assert(expJson.state.notes[0].body.includes('Несохранённая в IDB строка'));

    await p1.evaluate(() => {
      if (window.__origIdbPut) IDBObjectStore.prototype.put = window.__origIdbPut;
    });
    await p1.locator('.np-alert-btn', { hasText: /Повторить|Retry/ }).click();
    await p1.waitForTimeout(600);
    assert.equal(await p1.evaluate(() => document.querySelector('.np-alert')?.hidden), true);
    console.log('[3/4] IndexedDB QuotaExceededError -> Banner + JSON Export + Retry: PASS');

    // 4. Multi-window sync + concurrent conflicting edits
    const p2 = await ctx.newPage();
    p2.on('pageerror', e => errors.push('p2:' + e.message));
    await p2.goto('chrome://new-tab-page-third-party/#kr-notes', { waitUntil: 'domcontentloaded' });
    await p2.waitForTimeout(800);

    await p2.locator('.np-tab-add').click();
    await p2.waitForTimeout(150);
    await p2.locator('.np-title').fill('Лист из Окна B');
    await p2.locator('.np-paper-area').click();
    await p2.keyboard.type('Заметка создана во втором окне');
    await p2.evaluate(() => window.__krNotesDebug.flush());
    await p1.waitForTimeout(600);

    const tabs = await p1.evaluate(() => [...document.querySelectorAll('.np-tab-lbl')].map(e => e.textContent));
    assert(tabs.includes('Лист из Окна B'), 'BroadcastChannel sync failed');

    await p1.locator('.np-tab', { hasText: 'Лист из Окна B' }).click();
    await p1.waitForTimeout(200);
    await p1.locator('.np-paper-area').click();
    await p1.keyboard.press('End');
    await p1.keyboard.type('\nПравка из Окна A');
    await p2.locator('.np-paper-area').click();
    await p2.keyboard.press('End');
    await p2.keyboard.type('\nКонкурентная правка из Окна B');
    await Promise.all([
      p1.evaluate(() => window.__krNotesDebug.flush()),
      p2.evaluate(() => window.__krNotesDebug.flush())
    ]);
    await p1.waitForTimeout(600);

    const allBodies = await p1.evaluate(async () => {
      const db = await new Promise((res, rej) => {
        const r = indexedDB.open('kr-notebook-db', 1);
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
      const mainRec = await new Promise((res, rej) => {
        const tx = db.transaction('records', 'readonly');
        const g = tx.objectStore('records').get('main');
        g.onsuccess = () => res(g.result);
        g.onerror = () => rej(g.error);
      });
      db.close();
      return mainRec.notes.map(n => n.body).join('\n---\n');
    });
    assert(allBodies.includes('Правка из Окна A'));
    assert(allBodies.includes('Конкурентная правка из Окна B'));
    await p2.close();
    assert.equal(errors.length, 0, 'Page errors: ' + errors.join('; '));
    console.log('[4/4] Multi-window BroadcastChannel sync & conflict copy merge: PASS');
    console.log('NOTES_STORAGE_TEST_PASS');
  } finally {
    await ctx.close();
    fs.rmSync(prof, { recursive: true, force: true });
  }
}

main().catch(e => { console.error('NOTES_STORAGE_TEST_FAILED:', e); process.exit(1); });
