const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright-core');

const exe = path.resolve('native/src/out/KR/chrome.exe');
const version = fs.readFileSync(path.resolve('VERSION'), 'utf8').trim();
const CYR_RE = /[А-Яа-яЁё]/;

// Strip intentionally shown foreign/brand names (e.g. "Русский" option label, Smart Layout RU example)
function findLeakedCyrillic(text, extraAllow = []) {
  const cleaned = String(text || '')
    .replace(/Русский/g, '')
    .replace(/привет/g, '')
    .replace(/Яндекс/g, '');
  let out = cleaned;
  for (const w of extraAllow) out = out.replaceAll(w, '');
  const lines = out.split(/\r?\n/).map(s => s.trim()).filter(s => CYR_RE.test(s));
  return lines;
}

async function launch(profile, extraArgs = []) {
  return chromium.launchPersistentContext(profile, {
    executablePath: exe,
    headless: true,
    chromiumSandbox: true,
    ignoreDefaultArgs: true,
    args: [
      '--headless=new',
      '--remote-debugging-pipe',
      '--user-data-dir=' + profile,
      '--force-dark-mode',
      '--no-first-run',
      '--no-default-browser-check',
      ...extraArgs,
      'chrome://newtab/'
    ]
  });
}

async function getNtp(ctx) {
  let page = ctx.pages().find(p => p.url().startsWith('chrome://newtab') || p.url().startsWith('chrome://new-tab-page'));
  if (!page) {
    page = await ctx.newPage();
    await page.goto('chrome://newtab/');
  }
  await page.waitForSelector('#q', { timeout: 15000 });
  await page.waitForTimeout(400);
  return page;
}

async function run() {
  const baseTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kr-i18n-'));
  try {
    // 1. ENGLISH MODE (--lang=en): Start Page, all 14 Control Center sections, VPN, chrome://settings
    console.log('1) Testing --lang=en (zero Cyrillic leaks across all KRbrowser UI + chrome://settings)...');
    {
      const prof = path.join(baseTmp, 'en');
      const ctx = await launch(prof, ['--lang=en']);
      try {
        const page = await getNtp(ctx);
        const info = await page.evaluate(() => ({
          docLang: document.documentElement.lang,
          krLang: window.krI18n?.lang,
          supported: window.krI18n?.supported,
          navLang: navigator.language,
          placeholder: document.querySelector('#q')?.placeholder,
          fav: document.querySelector('#fav')?.textContent,
          worlds: document.querySelector('#krQuickWorlds')?.textContent,
          bodyText: document.body.innerText
        }));
        assert.equal(info.docLang, 'en', 'EN docLang');
        assert.equal(info.krLang, 'en', 'EN krI18n.lang');
        assert(Array.isArray(info.supported) && info.supported.includes('ru') && info.supported.includes('en'), 'supported langs');
        assert.equal(info.placeholder, 'Search or enter an address');
        assert.equal(info.fav, 'My board');
        assert.equal(info.worlds, 'Worlds');
        assert.deepEqual(findLeakedCyrillic(info.bodyText), [], 'Start Page EN leaked Cyrillic');

        // Open Control Center and inspect all 14 sections
        await page.evaluate(() => window.krOpenControlCenter && window.krOpenControlCenter('appearance'));
        await page.waitForSelector('#krControlCenter.open', { timeout: 10000 });
        await page.waitForTimeout(300);

        const cats = ['appearance', 'profile', 'tabs', 'privacy', 'vpn', 'downloads', 'extensions', 'system', 'performance', 'passwords', 'search', 'languages', 'import', 'about'];
        for (const cat of cats) {
          await page.evaluate(c => window.krOpenControlCenter(c), cat);
          await page.waitForTimeout(120);
          const ccText = await page.locator('#krControlCenter').innerText();
          const leaks = findLeakedCyrillic(ccText);
          assert.deepEqual(leaks, [], `Control Center [${cat}] EN leaked Cyrillic: ${JSON.stringify(leaks)}`);
          if (cat === 'languages') {
            const opts = await page.locator('#krControlCenter select').first().locator('option').evaluateAll(els => els.map(e => ({ v: e.value, t: e.textContent })));
            assert.deepEqual(opts.map(o => o.v), ['auto', 'ru', 'en'], 'Languages selector values');
            assert(opts[0].t.includes('Automatic'), 'Auto option in EN: ' + opts[0].t);
          }
          if (cat === 'about') {
            assert(ccText.includes('KRbrowser ' + version), 'About shows version ' + version);
            assert(ccText.includes('15 min'), 'About shows 15 min update interval');
          }
        }
        await page.evaluate(() => window.krCloseControlCenter && window.krCloseControlCenter());

        // Check VPN dialog
        await page.evaluate(() => document.getElementById('krVpn')?.click());
        await page.waitForSelector('#krNetwork[open]', { timeout: 10000 });
        await page.waitForTimeout(250);
        const vpnCheck = await page.evaluate(() => ({
          text: document.getElementById('krNetwork')?.innerText || '',
          placeholder: document.getElementById('krLink')?.placeholder || ''
        }));
        assert.deepEqual(findLeakedCyrillic(vpnCheck.text), [], 'VPN EN leaked Cyrillic');
        assert.deepEqual(findLeakedCyrillic(vpnCheck.placeholder), [], 'VPN placeholder EN leaked Cyrillic');
        assert(vpnCheck.placeholder.includes(' or '), 'VPN placeholder uses "or"');
        await page.evaluate(() => document.getElementById('krNetwork')?.close());

        // Check native chrome://settings (verifies chromium_strings.grd EN fix)
        const sPage = await ctx.newPage();
        await sPage.goto('chrome://settings/');
        await sPage.waitForTimeout(600);
        const sTitle = await sPage.evaluate(() => document.body.innerText);
        assert(!sTitle.includes('Профиль KRbrowser'), 'English chrome://settings must not contain Профиль KRbrowser');
        assert.deepEqual(findLeakedCyrillic(sTitle), [], 'English chrome://settings leaked Cyrillic');
        console.log('   OK: --lang=en passed with 0 Cyrillic leaks across Start Page, 14 CC sections, VPN, and chrome://settings.');
      } finally {
        await ctx.close();
      }
    }

    // 2. RUSSIAN MODE (--lang=ru)
    console.log('2) Testing --lang=ru...');
    {
      const prof = path.join(baseTmp, 'ru');
      const ctx = await launch(prof, ['--lang=ru']);
      try {
        const page = await getNtp(ctx);
        const info = await page.evaluate(() => ({
          docLang: document.documentElement.lang,
          krLang: window.krI18n?.lang,
          placeholder: document.querySelector('#q')?.placeholder,
          fav: document.querySelector('#fav')?.textContent,
          worlds: document.querySelector('#krQuickWorlds')?.textContent
        }));
        assert.equal(info.docLang, 'ru');
        assert.equal(info.krLang, 'ru');
        assert.equal(info.placeholder, 'Поиск или адрес сайта');
        assert.equal(info.fav, 'Моё табло');
        assert.equal(info.worlds, 'Миры');

        await page.evaluate(() => window.krOpenControlCenter('languages'));
        await page.waitForSelector('#krControlCenter.open', { timeout: 10000 });
        await page.waitForTimeout(250);
        const opts = await page.locator('#krControlCenter select').first().locator('option').evaluateAll(els => els.map(e => ({ v: e.value, t: e.textContent })));
        assert.deepEqual(opts.map(o => o.v), ['auto', 'ru', 'en']);
        assert(opts[0].t.includes('Автоматически'), 'Auto option in RU: ' + opts[0].t);
        console.log('   OK: --lang=ru passed.');
      } finally {
        await ctx.close();
      }
    }

    // 3. UNSUPPORTED CHROMIUM LOCALE (--lang=de): Chromium stays German, KRbrowser falls back cleanly to English!
    console.log('3) Testing --lang=de (unsupported KRbrowser locale -> clean English fallback, Chromium stays German)...');
    {
      const prof = path.join(baseTmp, 'de');
      const ctx = await launch(prof, ['--lang=de']);
      try {
        const page = await getNtp(ctx);
        const info = await page.evaluate(() => ({
          navLang: navigator.language,
          docLang: document.documentElement.lang,
          krLang: window.krI18n?.lang,
          fav: document.querySelector('#fav')?.textContent,
          bodyText: document.body.innerText
        }));
        assert(info.navLang.toLowerCase().startsWith('de'), 'Chromium preserves German locale: ' + info.navLang);
        assert.equal(info.docLang, 'en', 'KRbrowser falls back to en on de');
        assert.equal(info.krLang, 'en', 'krI18n.lang falls back to en on de');
        assert.equal(info.fav, 'My board');
        assert.deepEqual(findLeakedCyrillic(info.bodyText), [], 'DE fallback leaked Cyrillic');

        await page.evaluate(() => window.krOpenControlCenter('languages'));
        await page.waitForSelector('#krControlCenter.open', { timeout: 10000 });
        await page.waitForTimeout(250);
        const ccText = await page.locator('#krControlCenter').innerText();
        assert.deepEqual(findLeakedCyrillic(ccText), [], 'DE Control Center leaked Cyrillic');
        console.log('   OK: --lang=de passed (Chromium=de, KRbrowser=en, 0 Cyrillic).');
      } finally {
        await ctx.close();
      }
    }

    // 4. MANUAL LANGUAGE SWITCHING + LOCAL STATE PERSISTENCE (NO --lang FLAG!)
    console.log('4) Testing manual switching (en -> ru -> en) via Settings + Local State persistence without --lang...');
    {
      const prof = path.join(baseTmp, 'switch');
      fs.mkdirSync(path.join(prof, 'Default'), { recursive: true });
      fs.writeFileSync(path.join(prof, 'Local State'), JSON.stringify({
        background_mode: { enabled: false },
        intl: { app_locale: 'en-US' }
      }));
      fs.writeFileSync(path.join(prof, 'Default', 'Preferences'), JSON.stringify({
        browser: { check_default_browser: false, has_seen_welcome_page: true },
        kr: { ui_lang: 'en' }
      }));

      // Boot 1: no --lang flag -> must boot in English from Local State
      let ctx = await launch(prof, []);
      try {
        const page = await getNtp(ctx);
        assert.equal(await page.evaluate(() => document.documentElement.lang), 'en', 'Boot 1 should be EN');
        await page.evaluate(() => window.krOpenControlCenter('languages'));
        await page.waitForSelector('#krControlCenter.open', { timeout: 10000 });
        await page.waitForTimeout(250);
        // Switch UI language to Russian
        await page.locator('#krControlCenter select').first().selectOption('ru');
        await page.waitForTimeout(400);
        const ccText = await page.locator('#krControlCenter').innerText();
        assert(ccText.includes('Restart KRbrowser'), 'Restart button should appear after switching EN -> RU');
      } finally {
        await ctx.close();
      }

      // Check persisted Local State + Preferences on disk
      const ls1 = JSON.parse(fs.readFileSync(path.join(prof, 'Local State'), 'utf8'));
      const pf1 = JSON.parse(fs.readFileSync(path.join(prof, 'Default', 'Preferences'), 'utf8'));
      assert.equal(ls1.intl?.app_locale, 'ru', 'Local State updated to ru');
      assert.equal(pf1.kr?.ui_lang, 'ru', 'Preferences updated to ru');

      // Boot 2: no --lang flag -> must boot in Russian!
      ctx = await launch(prof, []);
      try {
        const page = await getNtp(ctx);
        assert.equal(await page.evaluate(() => document.documentElement.lang), 'ru', 'Boot 2 should be RU');
        await page.evaluate(() => window.krOpenControlCenter('languages'));
        await page.waitForSelector('#krControlCenter.open', { timeout: 10000 });
        await page.waitForTimeout(250);
        // Switch back to English
        await page.locator('#krControlCenter select').first().selectOption('en');
        await page.waitForTimeout(400);
        const ccText = await page.locator('#krControlCenter').innerText();
        assert(ccText.includes('Перезапустить KRbrowser'), 'Restart button should appear after switching RU -> EN');
      } finally {
        await ctx.close();
      }

      const ls2 = JSON.parse(fs.readFileSync(path.join(prof, 'Local State'), 'utf8'));
      const pf2 = JSON.parse(fs.readFileSync(path.join(prof, 'Default', 'Preferences'), 'utf8'));
      assert.equal(ls2.intl?.app_locale, 'en-US', 'Local State updated back to en-US');
      assert.equal(pf2.kr?.ui_lang, 'en', 'Preferences updated back to en');

      // Boot 3: no --lang flag -> must boot in English again!
      ctx = await launch(prof, []);
      try {
        const page = await getNtp(ctx);
        assert.equal(await page.evaluate(() => document.documentElement.lang), 'en', 'Boot 3 should be EN');
      } finally {
        await ctx.close();
      }
      console.log('   OK: Manual language switching & Local State persistence without --lang passed!');
    }

    console.log('\nALL ADAPTIVE LOCALIZATION TESTS PASSED!');
  } finally {
    try { fs.rmSync(baseTmp, { recursive: true, force: true }); } catch {}
  }
}

run().catch(err => {
  console.error('I18N TEST FAILED:', err);
  process.exit(1);
});
