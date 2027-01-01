const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict')
const {chromium}=require('playwright-core'),{once}=require('node:events')
const run=require('node:util').promisify(require('node:child_process').execFile)
const profile=fs.mkdtempSync(path.resolve('work/panel-')),ext=path.join(profile,'split-driver')
fs.mkdirSync(ext)
fs.writeFileSync(path.join(ext,'manifest.json'),JSON.stringify({name:'KR split tests',version:'1.0',manifest_version:3,permissions:['tabs'],background:{service_worker:'split.js'}}))
fs.writeFileSync(path.join(ext,'split.js'),'chrome.runtime.onInstalled.addListener(()=>{});chrome.runtime.onStartup.addListener(()=>{})')
const server=http.createServer((req,res)=>{
 const name=req.url.slice(1).replace(/[^a-zA-Z0-9]/g,'')
 res.setHeader('Content-Type','text/html')
 res.end('<title>KR-split-'+name+'</title><h1>'+name+'</h1><a href="/'+name+'2">Next</a>')
})
let c,w,origin
const pause=n=>new Promise(r=>setTimeout(r,n))
async function launch(){
 c=await chromium.launchPersistentContext(profile,{executablePath:process.env.KR_CHROME||path.resolve('native/src/out/KR/chrome.exe'),headless:false,chromiumSandbox:true,ignoreDefaultArgs:true,viewport:null,args:[
  '--user-data-dir='+profile,'--remote-debugging-pipe','--lang=ru','--load-extension='+ext,'--no-first-run','--no-default-browser-check','--force-renderer-accessibility','--window-size=1280,900'
 ]})
 const predicate=x=>x.url().endsWith('/split.js')
 w=c.serviceWorkers().find(predicate)||await c.waitForEvent('serviceworker',{predicate,timeout:15000})
}
async function assertActive(p){
 for(let i=0;i<25;i++){
  const current=await w.evaluate(async()=> (await chrome.tabs.query({active:true})).map(t=>t.url))
  if(current.length===1&&current[0]===p.url())return
  await pause(100)
 }
 throw Error('Inactive test pane '+p.url())
}
async function act(p,cmd){
 await p.bringToFront()
 // A visible pane can be inactive after a resize. Activate the fixture by
 // clicking its heading, then verify the tab before issuing any command.
 await p.locator('h1').click({timeout:5000})
 await assertActive(p)
 const {stdout}=await run('powershell.exe',['-NoProfile','-NonInteractive','-File',path.resolve('native/panel-uia.ps1'),'-Action','split','-Profile',profile,'-Marker',['join','next'].includes(cmd)?await p.title():'KR-split-','-Adjust',cmd],{timeout:26000,windowsHide:true})
 await pause(750)
 console.log(cmd,stdout.trim())
}
async function check(a,b,orientation,ratio){
 const measure=p=>p.evaluate(()=>[innerWidth,innerHeight,document.visibilityState])
 let left,right
 for(let i=0;i<28;i++){
  left=await measure(a);right=await measure(b)
  const k0=orientation==='stack'?1:0
  if(left[2]==='visible'&&right[2]==='visible'&&(orientation==='stack'?left[0]>left[1]:left[0]<left[1])&&Math.abs(left[k0]/(left[k0]+right[k0])-ratio)<0.08)break
  await pause(150)
 }
 console.log(orientation,ratio,left,right)
 assert.equal(left[2],'visible');assert.equal(right[2],'visible')
 const k=orientation==='stack'?1:0
 assert.equal(left[1-k],right[1-k])
 assert(Math.abs(left[k]/(left[k]+right[k])-ratio)<0.08,'Unexpected pane ratio')
 const tabs=await records()
 const l=tabs.find(t=>t.url===a.url()),r=tabs.find(t=>t.url===b.url())
 assert(Number.isInteger(l?.id)&&l.id>=0&&l.id===r?.id)
 assert(l.index<r.index)
}
async function records(){
 return w.evaluate(async()=>(await chrome.tabs.query({})).map(t=>({id:t.splitViewId,index:t.index,url:t.url})))
}
;(async()=>{
 server.listen(0,'127.0.0.1');await once(server,'listening')
 origin='http://127.0.0.1:'+server.address().port
 await launch()
 let a=c.pages()[0]||await c.waitForEvent('page'),b=await c.newPage(),third=await c.newPage()
 for(const [p,name] of [[a,'A'],[b,'B'],[third,'C']])await p.goto(origin+'/'+name)
 await act(a,'join');await check(a,b,'row',0.5)
 await a.goto(origin+'/A2')
 assert.equal(b.url(),origin+'/B')
 await a.goBack({waitUntil:'commit'});assert.equal(a.url(),origin+'/A');assert.equal(await a.locator('h1').innerText(),'A')
 await act(a,'stack');await check(a,b,'stack',0.5)
 await act(a,'wide');await check(a,b,'stack',0.7)
 await act(a,'half');await check(a,b,'stack',0.5)
 await act(a,'swap');await check(b,a,'stack',0.5)
 await act(a,'narrow');await check(b,a,'stack',0.3)
 await pause(1800)
 await c.close();c=null
 await launch()
 const find=async name=>{
  for(let i=0;i<80;i++){
   const page=c.pages().find(p=>p.url()===origin+'/'+name)
   if(page)return page
   await pause(200)
  }
  throw Error('Missing restored '+name)
 }
 a=await find('A');b=await find('B')
 await check(b,a,'stack',0.3)
 await act(a,'row');await act(a,'half');await check(b,a,'row',0.5)
 await act(a,'next')
 third=await find('C')
 await check(b,third,'row',0.5)
 assert(!a.isClosed())
 await act(third,'separate')
 const final=await records()
 assert.equal(final.filter(t=>t.url.startsWith(origin)).length,3)
 assert(!final.some(t=>t.id>=0))
 console.log('Native split layouts, navigation, ratio, swap, restart, exchange and detach OK')
})().catch(e=>{console.error(e.stack.slice(0,1100));process.exitCode=1}).finally(async()=>{if(c)await c.close();server.close()})
