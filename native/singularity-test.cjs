// Live visual + functional test for KRbrowser 3.0.0:
// - Minimal NTP header (no duplicate VPN/Menu), sleek Yandex dropdown & arrow
// - Cosmic Worlds (Singularity, Earth, Mars, Sun, Frozen, Deep, Minimal) + Calendar Seasons
// - Full-page KRbrowser Control Center (kr://settings, 14 categories, live search, real PrefService)
// - Own kr:// URL scheme (kr://settings, kr://about, kr://history, kr://downloads, kr://vpn)
// - Full rebranding & Google service independence on chrome://settings (no "Я и Google" / "ИИ в Chrome")
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {chromium}=require('playwright-core')

const exe=path.resolve('native/src/out/KR/chrome.exe')
const profile=fs.mkdtempSync(path.resolve('work/singularity-300-'))

;(async()=>{
 let context
 try{
  context=await chromium.launchPersistentContext(profile,{
   executablePath:exe,chromiumSandbox:true,headless:false,ignoreDefaultArgs:true,
   colorScheme:'dark',
   viewport:{width:1360,height:860},
   args:[
    '--remote-debugging-pipe','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check',
    '--lang=ru','--force-dark-mode'
   ]
  })
  const page=context.pages()[0]||await context.newPage()
  page.setDefaultTimeout(35000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  async function snap(p,out){
   const cdp=await context.newCDPSession(p)
   try{
    const r=await cdp.send('Page.captureScreenshot',{format:'png'})
    fs.writeFileSync(out,Buffer.from(r.data,'base64'))
   }finally{await cdp.detach().catch(()=>{})}
  }

  // 1) New Tab Page: Singularity + Winter snow, clean header (no duplicate VPN pill visible)
  await page.goto('chrome://newtab/')
  await page.waitForSelector('#krCryoCanvas')
  await page.waitForSelector('#krQuickWorlds')
  await page.waitForSelector('#krMenuToggle')
  await page.waitForFunction(()=>!!window.krAtmosphere)
  await page.waitForTimeout(800)

  const vpnVisibleInHeader=await page.locator('#krVpn').isVisible()
  assert.equal(vpnVisibleInHeader,false,'Duplicate #krVpn must stay hidden in drawer on NTP')

  // Force winter snow preview & capture Singularity default
  await page.evaluate(()=>{window.krAtmosphere.setMode('singularity');window.krAtmosphere.setSeason('winter')})
  await page.waitForTimeout(800)
  await snap(page,'work/v300-world-singularity.png')

  // Capture Earth, Mars, Sun worlds
  for(const [world,season] of [['earth','spring'],['mars','autumn'],['sun','summer']]){
   await page.evaluate(([w,s])=>{window.krAtmosphere.setMode(w);window.krAtmosphere.setSeason(s)},[world,season])
   await page.waitForTimeout(700)
   await snap(page,`work/v300-world-${world}.png`)
  }

  // Minimal mode must hide canvas completely (0% GPU)
  await page.evaluate(()=>window.krAtmosphere.setMode('minimal'))
  await page.waitForTimeout(300)
  const minHidden=await page.evaluate(()=>getComputedStyle(document.getElementById('krCryoCanvas')).display==='none')
  assert(minHidden,'Minimal mode must hide canvas')
  await page.evaluate(()=>{window.krAtmosphere.setMode('singularity');window.krAtmosphere.setSeason('auto')})

  // Open Worlds & Seasons dialog from clean header pill
  await page.click('#krQuickWorlds')
  await page.waitForSelector('#krAtmoDlg[open]')
  await snap(page,'work/v300-worlds-dlg.png')
  await page.click('#krAtmoDlg button.primary')
  console.log('Cosmic worlds + calendar seasons + clean NTP verified OK')

  // 2) Navigate to kr://settings -> must open Control Center with 14 categories & static background
  const ccPage=await context.newPage()
  ccPage.on('pageerror',e=>errors.push('CC:'+e.message))
  await ccPage.goto('kr://settings')
  await ccPage.waitForSelector('#krControlCenter.open',{timeout:15000})
  await ccPage.waitForTimeout(700)
  const ccUrl=ccPage.url()
  const cdpNav=await context.newCDPSession(ccPage)
  const navHist=await cdpNav.send('Page.getNavigationHistory')
  await cdpNav.detach().catch(()=>{})
  const curEntry=navHist.entries[navHist.currentIndex]
  console.log('kr://settings URL:',{pageUrl:ccUrl,virtualUrl:curEntry?.url,typed:curEntry?.userTypedURL})
  assert(curEntry?.url==='kr://settings'||curEntry?.userTypedURL==='kr://settings','kr://settings must route cleanly')

  const catCount=await ccPage.locator('.kr-cc-tab').count()
  assert.equal(catCount,14,'Control Center must have all 14 categories, got '+catCount)

  // Verify WebGL canvas is paused/hidden inside Control Center
  const bgPaused=await ccPage.evaluate(()=>getComputedStyle(document.getElementById('krCryoCanvas')).display==='none')
  assert(bgPaused,'Background WebGL canvas must be hidden on settings page')
  await snap(ccPage,'work/v300-control-center-profile.png')

  // Switch to Personalization category & screenshot
  await ccPage.click('.kr-cc-tab[data-cat="appearance"]')
  await ccPage.waitForTimeout(300)
  await snap(ccPage,'work/v300-control-center-appearance.png')

  // Test real Chromium PrefService toggle (bookmark_bar.show_on_all_tabs)
  const bmRow=ccPage.locator('.kr-cc-row',{hasText:'Всегда показывать панель закладок'})
  const bmToggle=bmRow.locator('input[type=checkbox]')
  const beforeBm=await bmToggle.isChecked()
  await bmRow.locator('.kr-cc-switch').click()
  await ccPage.waitForTimeout(600)
  await ccPage.reload()
  await ccPage.waitForSelector('#krControlCenter.open')
  await ccPage.click('.kr-cc-tab[data-cat="appearance"]')
  await ccPage.waitForTimeout(400)
  const bmRow2=ccPage.locator('.kr-cc-row',{hasText:'Всегда показывать панель закладок'})
  const afterBm=await bmRow2.locator('input[type=checkbox]').isChecked()
  assert.equal(afterBm,!beforeBm,'Bookmark bar pref must persist through real Chromium PrefService')
  // Restore original state
  await bmRow2.locator('.kr-cc-switch').click()
  await ccPage.waitForTimeout(400)

  // Test live search across settings
  await ccPage.fill('#krCcSearch','память')
  await ccPage.waitForTimeout(200)
  const searchMatches=await ccPage.locator('.kr-cc-tab').count()
  assert(searchMatches>=1&&searchMatches<14,'Settings search must filter categories, got '+searchMatches)
  await ccPage.fill('#krCcSearch','')

  // Check About KRbrowser (kr://about)
  await ccPage.goto('kr://about')
  await ccPage.waitForSelector('#krControlCenter.open')
  await ccPage.waitForTimeout(500)
  const cdpAb=await context.newCDPSession(ccPage)
  const abHist=await cdpAb.send('Page.getNavigationHistory')
  await cdpAb.detach().catch(()=>{})
  console.log('kr://about nav:',abHist.entries[abHist.currentIndex])
  await snap(ccPage,'work/v300-control-center-about.png')
  await ccPage.close()
  console.log('Control Center (14 categories, live search, PrefService, kr://settings, kr://about) OK')

  // 3) Check kr://history & kr://downloads
  for(const u of ['kr://history','kr://downloads']){
   const p=await context.newPage()
   await p.goto(u)
   await p.waitForTimeout(700)
   const s=await context.newCDPSession(p)
   const h=await s.send('Page.getNavigationHistory')
   await s.detach().catch(()=>{})
   const entry=h.entries[h.currentIndex]
   console.log('Visited',u,'->',{pageUrl:p.url(),virtualUrl:entry?.url})
   assert(entry?.url?.startsWith(u)||p.url().startsWith('chrome://'+u.slice(5)),'Expected '+u)
   await p.close()
  }

  // 4) Verify chrome://settings still works, has KRbrowser rebranding, no "ИИ в Chrome" / "Я и Google"
  const engPage=await context.newPage()
  await engPage.goto('chrome://settings/')
  await engPage.waitForTimeout(1200)
  const settingsAudit=await engPage.evaluate(async()=>{
   const {loadTimeData:ld}=await import('chrome://resources/js/load_time_data.js')
   return {
    title:document.title,
    people:ld.getString('peoplePageTitle'),
    showAi:ld.getBoolean('showAiPage'),
    showAiFeat:ld.getBoolean('showAiPageAiFeatureSection'),
    replacePromos:ld.getBoolean('replaceSyncPromosWithSignInPromos'),
    about:ld.getString('aboutPageTitle')
   }
  })
  console.log('chrome://settings audit:',settingsAudit)
  assert.equal(settingsAudit.showAi,false,'Chrome AI page must be disabled')
  assert.equal(settingsAudit.showAiFeat,false,'Chrome AI feature section must be disabled')
  assert.equal(settingsAudit.replacePromos,false,'Google sign-in promos must be disabled')
  assert(!/Google/i.test(settingsAudit.people),'People section must not mention Google: '+settingsAudit.people)
  assert(!/Chromium|Chrome/i.test(settingsAudit.about),'About title must be KRbrowser: '+settingsAudit.about)
  await snap(engPage,'work/v300-engine-settings.png')
  await engPage.close()

  assert.equal(errors.length,0,'Zero JS errors: '+errors.join('; '))
  console.log('ALL KRBROWSER 3.0.0 INDEPENDENCE & DESIGN CHECKS PASSED')
 }finally{
  if(context)await context.close()
 }
})().catch(e=>{console.error(e.stack||e);process.exitCode=1})
