const path=require('node:path'),http=require('node:http'),fs=require('node:fs'),assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const reference=process.argv.includes('--reference')
const domains=['000491b06a.com','0.myikas.com','allowed.kr.test','custom.other.test']
const hits=[]
const server=http.createServer((req,res)=>{
 const host=req.headers.host.split(':')[0]
 res.setHeader('Cache-Control','no-store')
 if(req.url.startsWith('/asset/'))hits.push(host)
 if(req.url==='/redirect'){
  res.writeHead(302,{Location:'http://'+domains[0]+':'+server.address().port+'/asset/redirect'})
  return res.end()
 }
 if(req.url==='/results'){
  res.setHeader('Content-Type','text/html')
  res.end('<ul><li class="serp-item" id="paid"><a class="OrganicTitle-Link" href="https://yabs.yandex.ru/count/fixture">Ad</a></li><li class="serp-item" id="real"><a class="OrganicTitle-Link" href="https://vk.ru/">Real</a><a href="https://yabs.yandex.ru/count/fixture">Ad footer</a></li></ul>')
  return
 }
 if(req.url==='/page'){
  res.setHeader('Content-Type','text/html')
  return res.end('<title>KR network fixture</title><body><p id="story">Article</p><div id="ad-slot">Banner</div><div class="ad-slot">Box</div><button>Next</button></body>')
 }
 res.setHeader('Content-Type','application/javascript');res.end('void 0;')
})
;(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 const port=server.address().port
 const profile=fs.mkdtempSync(path.resolve('work/filter-browser-'))
 const exe=path.resolve(reference?'app/core/chrome.exe':'native/src/out/KR/chrome.exe')
 const context=await chromium.launchPersistentContext(profile,{executablePath:exe,chromiumSandbox:true,ignoreDefaultArgs:true,headless:false,args:['--remote-debugging-pipe','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--lang=ru','--no-proxy-server','--host-resolver-rules=MAP * 127.0.0.1']})
 try{
  const page=await context.newPage()
  await page.goto('http://news.kr.test:'+port+'/page')
  const verifyStyles=async hidden=>{
   for(const selector of ['#ad-slot','.ad-slot']){
    await page.locator(selector).waitFor({state:hidden?'hidden':'visible',timeout:12000})
    assert.equal(await page.locator(selector).count(),1)
   }
   for(const selector of ['#story','button'])assert(await page.locator(selector).isVisible())
  }
  const fire=async()=>{
   hits.length=0
   await page.evaluate(async({domains,port})=>{
    for(const src of [...domains.map(n=>'http://'+n+':'+port+'/asset/'+crypto.getRandomValues(new Uint32Array(1))[0]),'/redirect']){
     await new Promise(resolve=>{
       const script=document.createElement('script')
       script.onload=script.onerror=()=>resolve()
       script.src=src;document.body.append(script)
     })
    }
   },{domains,port})
   return hits.slice()
  }
  const all=[...domains,domains[0]]
  if(reference){
   assert.deepEqual(await fire(),all)
   await verifyStyles(false)
   const css=fs.readFileSync('work/filters/kr_cosmetic_test.css','utf8')
   const sheet=await page.addStyleTag({content:css})
   const count=await sheet.evaluate(el=>Object.values(el.sheet.cssRules).reduce((sum,rule)=>sum+rule.selectorText.split(',').length,0))
   assert.equal(count,require('./data/attribution.json').cosmetic.count)
   await verifyStyles(true)
   await page.evaluate(()=>document.body.insertAdjacentHTML('beforeend','<div class="ad-slot" id="late">Late</div>'))
   assert.equal(await page.locator('#late').isVisible(),false)
   await sheet.evaluate(el=>el.remove())
   assert(await page.locator('#late').isVisible())
   console.log('CSS controls:',count,'selectors parsed, dynamic hide, article and button preserved, undo OK')
   console.log('Unfiltered control: all five requests received by loopback server')
   return
  }
  const search=await context.newPage()
  await search.goto('http://yandex.ru:'+port+'/results')
  await search.locator('#paid').waitFor({state:'hidden',timeout:7000})
  assert.equal(await search.locator('#paid').count(),1)
  assert(await search.locator('#real .OrganicTitle-Link').isVisible())
  await search.goto('http://news.kr.test:'+port+'/results')
  assert(await search.locator('#paid').isVisible())
  await search.close()
  console.log('Yandex ad scope and organic results OK')
  const board=await context.newPage()
  await board.goto('chrome://new-tab-page-third-party/')
  await board.click('#krMenuToggle',{modifiers:['Shift']});await board.click('#krShieldOpen')
  const dialog=board.locator('#krShield')
  const fields=dialog.locator('textarea')
  const save=async()=>{
    await dialog.locator('.primary').click()
    await dialog.getByText('Настройки сохранены',{exact:true}).waitFor()
  }
  await dialog.locator('.primary:enabled').waitFor()
  const totals=async()=>board.evaluate(()=>new Promise(resolve=>{
    const old=window.krNetworkReply
    window.krNetworkReply=(ticket,data)=>{
     if(ticket!==100000)return old(ticket,data)
     window.krNetworkReply=old;resolve([data.ads,data.trackers,data.custom])
    }
    chrome.send('krNetwork',[100000,{op:'shield-read'}])
  }))
  await verifyStyles(true)
  const before=await totals()
  assert.deepEqual(await fire(),domains.slice(2))
  const after=await totals()
  assert.deepEqual(after.map((v,i)=>v-before[i]),[2,1,0])
  await fields.nth(2).fill('||custom.other.test^\n@@||0.myikas.com^')
  await save()
  assert.deepEqual(await fire(),[domains[1],domains[2]])
  await fields.nth(0).fill('kr.test')
  await save()
  await verifyStyles(false)
  await fields.nth(1).fill('news.kr.test')
  await save()
  await verifyStyles(true)
  await fields.nth(1).fill('')
  await save()
  await verifyStyles(false)
  assert.deepEqual(await fire(),all)
  await fields.nth(0).fill('');await dialog.locator('input').uncheck();await save()
  assert.deepEqual(await fire(),all)
  console.log('Native network filter, redirect, counts, exceptions, custom rule and off state OK')
 }finally{await context.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())
