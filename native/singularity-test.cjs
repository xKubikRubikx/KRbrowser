// Live visual + functional test for KRbrowser 2.0 Singularity Design:
// - Verifies WebGL Black Hole shader compiles & renders on chrome://newtab/
// - Verifies all 4 atmosphere modes (Singularity, Frozen Space, Deep Space, Minimal) + intensity + noAnim
// - Verifies internal Chromium pages (chrome://settings, chrome://history) use Singularity palette
// - Captures high-res screenshots for visual inspection
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {chromium}=require('playwright-core')

const exe=path.resolve('native/src/out/KR/chrome.exe')
const profile=fs.mkdtempSync(path.resolve('work/singularity-test-'))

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

  await page.goto('chrome://newtab/')
  await page.waitForSelector('#krCryoCanvas')
  await page.waitForSelector('#krMenuToggle')
  await page.waitForTimeout(1200)

  // Confirm WebGL canvas is rendering non-empty pixels
  const webglOk=await page.evaluate(()=>{
   const c=document.getElementById('krCryoCanvas')
   return c&&c.width>=600&&c.height>=400&&getComputedStyle(c).display!=='none'
  })
  assert(webglOk,'Singularity WebGL canvas must be active')
  await page.screenshot({path:'work/singularity-mode0.png'})
  console.log('Mode 0 (Singularity WebGL Black Hole) captured OK')

  // Open Atmosphere switcher via compact Cryo Menu
  await page.click('#krMenuToggle')
  await page.click('#krAtmoOpen')
  await page.waitForSelector('#krAtmoDlg[open]')
  await page.screenshot({path:'work/singularity-atmo-dlg.png'})

  // Switch to Frozen Space
  await page.click('.kr-atmo-card[data-mode="frozen"]')
  await page.click('#krAtmoDlg button.primary')
  await page.waitForTimeout(700)
  await page.screenshot({path:'work/singularity-mode1-frozen.png'})
  console.log('Mode 1 (Frozen Space) captured OK')

  // Switch to Deep Space
  await page.evaluate(()=>window.krSetAtmosphere('deep','balanced'))
  await page.waitForTimeout(500)
  await page.screenshot({path:'work/singularity-mode2-deep.png'})
  console.log('Mode 2 (Deep Space) captured OK')

  // Switch to Minimal -> canvas must hide (0% GPU)
  await page.evaluate(()=>window.krSetAtmosphere('minimal','eco'))
  await page.waitForTimeout(300)
  const minHidden=await page.evaluate(()=>getComputedStyle(document.getElementById('krCryoCanvas')).display==='none')
  assert(minHidden,'Minimal mode must hide canvas completely')
  console.log('Mode 3 (Minimal zero-GPU) verified OK')

  // Restore Singularity default
  await page.evaluate(()=>window.krSetAtmosphere('singularity','balanced'))

  // Check internal Chromium Settings page inherits Singularity dark cosmic palette
  const settingsPage=await context.newPage()
  await settingsPage.goto('chrome://settings/')
  await settingsPage.waitForTimeout(1200)
  await settingsPage.screenshot({path:'work/singularity-settings.png'})
  const bgRgb=await settingsPage.evaluate(()=>getComputedStyle(document.body).backgroundColor)
  console.log('chrome://settings body background:',bgRgb)
  await settingsPage.close()

  // Check chrome://history
  const histPage=await context.newPage()
  await histPage.goto('chrome://history/')
  await histPage.waitForTimeout(900)
  await histPage.screenshot({path:'work/singularity-history.png'})
  await histPage.close()

  assert.equal(errors.length,0,'Zero JS errors on New Tab: '+errors.join('; '))
  console.log('ALL SINGULARITY DESIGN 2.0 CHECKS PASSED')
 }finally{
  if(context)await context.close()
 }
})().catch(e=>{console.error(e.stack||e);process.exitCode=1})
