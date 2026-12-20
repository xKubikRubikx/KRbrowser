const fs=require('fs'),path=require('path'),http=require('http'),{once}=require('events')
const {chromium}=require('playwright-core'),assert=require('assert/strict')
const run=require('util').promisify(require('child_process').execFile)
const profile=fs.mkdtempSync(path.resolve('work/panel-'))
const server=http.createServer((req,res)=>res.end('<title>Panel-site-'+(req.url==='/one'?'first':'second')+'</title><p>Test</p>'))
let c
;(async()=>{
 server.listen(0,'127.0.0.1');await once(server,'listening')
 const origin='http://127.0.0.1:'+server.address().port
 c=await chromium.launchPersistentContext(profile,{executablePath:path.resolve('native/src/out/KR/chrome.exe'),headless:false,chromiumSandbox:true,ignoreDefaultArgs:true,viewport:null,args:[
 '--user-data-dir='+profile,'--remote-debugging-pipe','--lang=ru','--no-first-run','--no-default-browser-check','--force-renderer-accessibility','--window-size=1280,900'
 ]})
 const p=c.pages()[0]||await c.waitForEvent('page')
 await p.goto(origin+'/one')
 const width=await p.evaluate(()=>innerWidth)
 async function invoke(action){
  await p.waitForTimeout(850)
  await run('pwsh.exe',['-NoProfile','-NonInteractive','-File',path.resolve('native/panel-uia.ps1'),'-Profile',profile,'-Marker','Panel-site-','-Action',action],{windowsHide:true,timeout:22000})
 }
 await invoke('sites')
 await p.waitForFunction(w=>innerWidth<w-100,width,{timeout:6000})
 console.log('Panel width',width-await p.evaluate(()=>innerWidth))
 await invoke('sitePin')
 await p.waitForTimeout(850)
 await p.goto(origin+'/two')
 await invoke('siteOpen')
 await p.waitForURL(origin+'/one',{timeout:6000})
 await invoke('siteHide')
 await p.waitForFunction(w=>innerWidth===w,width,{timeout:6000})
 assert.equal(await p.title(),'Panel-site-first')
 console.log('Site pinned, opened and panel hidden')
})().catch(e=>{console.error(e.message.slice(0,1350));process.exitCode=1}).finally(async()=>{if(c)await c.close();server.close()})
