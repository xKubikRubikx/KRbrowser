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
    await dismiss.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {})
    if (await dismiss.isVisible()) await dismiss.click()
    await page.evaluate(() => krAtmosphere.set({mode:'saturn', autoAccent:true, noAnim:true}))
    const dock = page.locator('#krWorldDock')
    assert.equal(await dock.innerText(), lang==='en' ? 'Saturn' : 'Сатурн')
    const heart=page.locator('#krSupportHeart')
    await heart.waitFor({state:'visible'})
    const [w,h]=await Promise.all([dock.boundingBox(),heart.boundingBox()])
    assert(w && h && w.x+w.width<h.x,'Support must not cover the world switcher')
    await dock.locator('button').last().click()
    assert.equal(await page.evaluate(() => krAtmosphere.get().mode), 'eclipse')
    await page.evaluate(() => {
      krAtmosphere.setAccent('#D8A95A')
      krAtmosphere.setMode('mars')
    })
    assert.equal(await page.evaluate(() => krAtmosphere.get().accent), '#D8A95A')
    await page.evaluate(() => krAtmosphere.setAutoAccent(true))
    assert.equal(await page.evaluate(() => krAtmosphere.get().accent), '#D97A54')
    // Verify the real selector and the submit target, including the longest label.
    assert.equal(await page.locator('#search button svg').count(),1)
    await page.selectOption('#engine',{index:2})
    await page.waitForFunction(async()=> (await boardStore.get('engine')).engine===2)
    assert.equal(await page.locator('#engine').inputValue(),'DuckDuckGo')
    const arrowSize=await page.locator('.kr-search-go svg').boundingBox()
    assert(arrowSize.width>=20 && arrowSize.height>=20)
    await page.setViewportSize({width:360,height:740})
    await page.waitForTimeout(400)
    const search=await page.locator('#search').evaluate(el=>({
      fits:el.scrollWidth<=el.clientWidth+1,
      hit:el.querySelector('button').getBoundingClientRect().width,
      box:el.querySelector('#q').clientWidth
    }))
    assert(search.fits && search.hit>=34 && search.box>=80,JSON.stringify(search))
    await page.setViewportSize({width:1280,height:800})
    await page.selectOption('#engine',{index:0})
    // Test the visual Add tile separately from the user's actual saved links.
    const tileCount = n => page.evaluate(async count => {
      const tiles = Array.from({length:count}, (_,i)=>({
        id:String(i),url:'https://example.invalid/'+i,name:'Tile '+i
      }))
      await boardStore.set({tiles})
    },n)
    await tileCount(7)
    await page.waitForFunction(()=>document.querySelectorAll('#board .tile a').length===7)
    assert.equal(await page.locator('#board .tile.empty').count(),1)
    await page.click('#board .tile.empty button')
    await page.waitForSelector('#edit')
    await page.keyboard.press('Escape')
    assert.equal(await page.evaluate(async()=> (await boardStore.get('tiles')).tiles.length),7)
    await tileCount(8)
    await page.waitForFunction(()=>document.querySelectorAll('#board .tile a').length===8)
    assert.equal(await page.locator('#board .tile.empty').count(),0)
    for (const [width,height] of [[1440,850],[1100,850],[910,850],[1366,620],[1024,590],[425,740]]) {
      await page.setViewportSize({width,height})
      await page.waitForTimeout(350)
      const board=await page.evaluate(()=>({
        overflow:document.documentElement.scrollWidth-innerWidth,
        bottom:document.getElementById('board').getBoundingClientRect().bottom,
        columns:new Set(Array.from(document.querySelectorAll('#board .tile'),n=>n.offsetLeft)).size
      }))
      assert(board.overflow<=2,'Board overflow '+width)
      if(width>=900){assert.equal(board.columns,4,'Board columns '+width);assert(board.bottom<=height,'Board clipped at '+width+'x'+height+' bottom='+board.bottom)}
    }
    await page.setViewportSize({width:1280,height:800})
    await page.click('#krQuickWorlds')
    assert.equal(await page.locator('#krAtmoDlg .kr-atmo-card').count(),9)
    assert.equal(await page.locator('#krAtmoDlg [aria-pressed=true]').getAttribute('data-mode'),'mars')
    await page.keyboard.press('Escape')
    await page.click('#krMenuToggle',{button:'right'})
    await page.waitForSelector('#krNavDrawer button svg')
    await page.click('#krMenuToggle',{button:'right'})
    await page.evaluate(() => krOpenControlCenter('appearance'))
    const nav = page.locator('.kr-cc-tab')
    assert.equal(await nav.count(),15)
    for (const width of [1280,425]) {
      await page.setViewportSize({width,height:800})
      for (let i=0;i<15;i++) {
        await nav.nth(i).click()
        const title = await page.locator('.kr-cc-head h2').innerText()
        assert(title)
        assert.equal(await nav.nth(i).getAttribute('aria-current'),'page')
        const overflow = await page.locator('.kr-cc-main').evaluate(e=>e.scrollWidth-e.clientWidth)
        assert(overflow<=2,lang+' '+title+' overflow '+overflow+' at '+width)
      }
    }
    // Control Center uses named keys while the new tab page stores a numeric index.
    await page.evaluate(()=>krOpenControlCenter('search'))
    const engine=page.locator('#krControlCenter .kr-cc-main select').first()
    for(const [index,id] of ['google','yandex','ddg'].entries()){
      await engine.selectOption(id)
      await page.waitForFunction(async i=>(await boardStore.get('engine')).engine===i && document.getElementById('engine').selectedIndex===i,index)
    }
    await page.evaluate(()=>document.getElementById('krVotOpen').click())
    await page.waitForSelector('#krVotDlg[open]')
    const off=await page.locator('#krLtShowOrig').evaluate(e=>getComputedStyle(e).backgroundColor)
    await page.locator('#krLtShowOrig').check()
    await page.fill('#krLtFontSize','36')
    for(const [width,height] of [[375,560],[650,590],[1280,800]]){
      await page.setViewportSize({width,height})
      const ok=await page.evaluate(off=>{
        const box=document.querySelector('#krVotDlg .lt-body')
        const footer=document.querySelector('#krVotDlg footer').getBoundingClientRect()
        const toggle=document.getElementById('krLtShowOrig')
        return box.scrollWidth<=box.clientWidth+1 && footer.bottom<=innerHeight &&
          footer.top>=box.getBoundingClientRect().bottom-1 &&
          getComputedStyle(toggle).backgroundColor!==off
      },off)
      assert(ok,lang+' caption layout at '+width)
    }
    await page.keyboard.press('Escape')
    await page.evaluate(()=>boardStore.set({engine:-1}))
    await page.reload()
    await page.waitForFunction(()=>document.getElementById('engine')?.selectedIndex===2)
    assert.deepEqual(errors,[])
    console.log(lang, '15 sections at 1280 and 425, menu, worlds and accents OK')
  } finally {
    await context.close()
  }
}

;(async()=>{for(const lang of ['ru','en']) await inspect(lang)})()
  .catch(e=>{console.error(e);process.exitCode=1})
