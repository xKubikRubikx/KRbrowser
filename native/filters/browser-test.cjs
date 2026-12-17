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
 if(req.url==='/page'){
  res.setHeader('Content-Type','text/html')
  return res.end('<title>KR network fixture</title><body>KR filter fixture</body>')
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
   console.log('Unfiltered control: all five requests received by loopback server')
   return
  }
  const board=await context.newPage()
  await board.goto('chrome://new-tab-page-third-party/')
  await board.getByText('Защита',{exact:true}).click()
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
  const before=await totals()
  assert.deepEqual(await fire(),domains.slice(2))
  const after=await totals()
  assert.deepEqual(after.map((v,i)=>v-before[i]),[2,1,0])
  await fields.nth(1).fill('||custom.other.test^\n@@||0.myikas.com^')
  await save()
  assert.deepEqual(await fire(),[domains[1],domains[2]])
  await fields.nth(0).fill('news.kr.test')
  await save()
  assert.deepEqual(await fire(),all)
  await fields.nth(0).fill('');await dialog.locator('input').uncheck();await save()
  assert.deepEqual(await fire(),all)
  console.log('Native network filter, redirect, counts, exceptions, custom rule and off state OK')
 }finally{await context.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())
