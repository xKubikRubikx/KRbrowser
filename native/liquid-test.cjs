// Run with node native/liquid-test.cjs [path/to/Application/chrome.exe].
// A separate profile per locale keeps existing themes and browsing data intact.
const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const exe = path.resolve(process.argv[2] || 'native/src/out/KR/chrome.exe')

async function inspect(lang) {
  const profile = fs.mkdtempSync(path.resolve('work/liquid-test-'))
  const context = await chromium.launchPersistentContext(profile, {
    executablePath: exe, headless: true, chromiumSandbox: true, ignoreDefaultArgs: true,
    viewport: {width: 1280, height: 800},
    args: ['--headless=new', '--remote-debugging-pipe', '--user-data-dir='+profile,
      '--no-first-run', '--no-default-browser-check', '--force-dark-mode', '--lang='+lang]
  })
  try {
    const page = context.pages()[0] || await context.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.goto('chrome://newtab/', { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => window.krAtmosphere && window.krOpenControlCenter)
    assert.equal(await page.evaluate(() => document.documentElement.lang), lang)
    const dismiss = page.locator('#krAutoImportDismiss')
    if (await dismiss.isVisible()) await dismiss.click()
    await page.evaluate(() => krAtmosphere.set({mode:'saturn', autoAccent:true, noAnim:true}))
    const dock = page.locator('#krWorldDock')
    assert.equal(await dock.innerText(), lang==='en' ? 'Saturn' : 'Сатурн')
    await dock.locator('button').last().click()
    assert.equal(await page.evaluate(() => krAtmosphere.get().mode), 'eclipse')
    await page.evaluate(() => {
      krAtmosphere.setAccent('#D8A95A')
      krAtmosphere.setMode('mars')
    })
    assert.equal(await page.evaluate(() => krAtmosphere.get().accent), '#D8A95A')
    await page.evaluate(() => krAtmosphere.setAutoAccent(true))
    assert.equal(await page.evaluate(() => krAtmosphere.get().accent), '#D97A54')
    await page.click('#krQuickWorlds')
    assert.equal(await page.locator('#krAtmoDlg .kr-atmo-card').count(),9)
    assert.equal(await page.locator('#krAtmoDlg [aria-pressed=true]').getAttribute('data-mode'),'mars')
    await page.keyboard.press('Escape')
    await page.click('#krMenuToggle',{button:'right'})
    await page.waitForSelector('#krNavDrawer button svg')
    await page.click('#krMenuToggle',{button:'right'})
    await page.evaluate(() => krOpenControlCenter('appearance'))
    const nav = page.locator('.kr-cc-tab')
    assert.equal(await nav.count(),14)
    for (const width of [1280,425]) {
      await page.setViewportSize({width,height:800})
      for (let i=0;i<14;i++) {
        await nav.nth(i).click()
        const title = await page.locator('.kr-cc-head h2').innerText()
        assert(title)
        assert.equal(await nav.nth(i).getAttribute('aria-current'),'page')
        const overflow = await page.locator('.kr-cc-main').evaluate(e=>e.scrollWidth-e.clientWidth)
        assert(overflow<=2,lang+' '+title+' overflow '+overflow+' at '+width)
      }
    }
    assert.deepEqual(errors,[])
    console.log(lang, '14 sections at 1280 and 425, menu, worlds and accents OK')
  } finally {
    await context.close()
  }
}

;(async()=>{for(const lang of ['ru','en']) await inspect(lang)})()
  .catch(e=>{console.error(e);process.exitCode=1})
