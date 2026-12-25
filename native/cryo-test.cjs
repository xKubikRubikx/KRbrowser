const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{once}=require('node:events')
const assert=require('node:assert/strict'),{chromium}=require('playwright-core'),{execFileSync}=require('node:child_process')

const profile=fs.mkdtempSync(path.resolve('work/cryo-'))
const exe=path.resolve('native/src/out/KR/chrome.exe')
const ytdlp=path.resolve('native/src/out/KR/Media/yt-dlp.exe')
const ffmpeg=path.resolve('native/src/out/KR/Media/ffmpeg.exe')
assert(fs.existsSync(ytdlp),'yt-dlp.exe must be in out/KR/Media')
assert(fs.existsSync(ffmpeg),'ffmpeg.exe must be in out/KR/Media')

const server=http.createServer((req,res)=>{
 if(req.url==='/yandex-promo'){
  res.writeHead(200,{'content-type':'text/html; charset=utf-8'})
  res.end('<!doctype html><title>Yandex</title><body><div id="promo" class="Distribution-SplashScreenModal"><a href="https://browser.yandex.ru/">Скачайте Яндекс Браузер</a></div><div id="real">Нормальный результат поиска</div></body>')
 }else{res.writeHead(404);res.end()}
})

let context
;(async()=>{
 server.listen(0,'127.0.0.1');await once(server,'listening')
 const port=server.address().port
 context=await chromium.launchPersistentContext(profile,{headless:false,chromiumSandbox:true,ignoreDefaultArgs:true,executablePath:exe,viewport:{width:1280,height:800},args:[
  '--remote-debugging-pipe','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--lang=ru',
  '--host-resolver-rules=MAP yandex.ru 127.0.0.1'
 ]})
 const tab=context.pages()[0]||await context.waitForEvent('page',{timeout:15000})
 await tab.goto('chrome://new-tab-page-third-party/')
 await tab.waitForSelector('#krCryoCanvas',{timeout:10000})
 await tab.waitForTimeout(900)
 // Visual capture of live Cryo Singularity board
 await tab.screenshot({path:'work/cryo-board-110.png'})
 // Check 1-click auto-import dialog via compact Cryo Menu
 await tab.click('#krMenuToggle')
 await tab.click('#krAutoImpOpen')
 await tab.waitForSelector('#krAutoImpDlg[open]')
 await tab.waitForTimeout(1200)
 const detectedCount=await tab.locator('.kr-browser-row').count()
 const statusTxt=await tab.locator('#krAutoImpStatus').textContent()
 console.log('Auto-import scan:', { detectedCount, statusTxt })
 await tab.screenshot({path:'work/cryo-import-110.png'})
 await tab.locator('#krAutoImpDlg footer button').click()
 // Check Yandex Browser promo popup is blocked by cosmetic filter while real content stays visible
 await tab.goto('http://yandex.ru:'+port+'/yandex-promo')
 await tab.waitForTimeout(600)
 const vis=await tab.evaluate(()=>({
  promo:getComputedStyle(document.getElementById('promo')).display,
  real:getComputedStyle(document.getElementById('real')).display
 }))
 console.log('Yandex promo filter check:',vis)
 assert.equal(vis.promo,'none','Yandex Browser promo modal must be hidden')
 assert.notEqual(vis.real,'none','Real page content must stay visible')
 // Check yt-dlp version from Media bundle
 const ver=execFileSync(ytdlp,['--version'],{encoding:'utf8'}).trim()
 console.log('Bundled yt-dlp verified:',ver)
 console.log('Cryo Singularity board, Auto-Import, Yandex promo blocker & bundled yt-dlp OK')
})().catch(e=>{console.error(e.stack||e);process.exitCode=1}).finally(async()=>{if(context)await context.close();server.close()})
