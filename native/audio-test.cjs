const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict')
const {once}=require('node:events'),{chromium}=require('playwright-core')
const run=require('node:util').promisify(require('node:child_process').execFile)
const profile=fs.mkdtempSync(path.resolve('work/panel-')),extension=path.join(profile,'test-driver')
fs.mkdirSync(extension)
fs.writeFileSync(path.join(extension,'manifest.json'),JSON.stringify({name:'Local audio verification',version:'1.0',manifest_version:3,permissions:['tabs'],background:{service_worker:'audio-check.js'}}))
fs.writeFileSync(path.join(extension,'audio-check.js'),'chrome.runtime.onStartup.addListener(()=>{});chrome.runtime.onInstalled.addListener(()=>{})')
let context,worker
const server=http.createServer((req,res)=>{
 res.setHeader('Content-Type','text/html')
 res.end('<title>KR-audio-'+req.url.slice(1)+'</title><button>Play</button><script>document.querySelector("button").onclick=async()=>{const ctx=window.ctx=new AudioContext();const wave=ctx.createOscillator(),vol=ctx.createGain();vol.gain.value=0.03;wave.frequency.value=440;wave.connect(vol).connect(ctx.destination);wave.start();await ctx.resume();document.body.dataset.ready=ctx.state}</script>')
})
async function launch(){
 context=await chromium.launchPersistentContext(profile,{executablePath:path.resolve('native/src/out/KR/chrome.exe'),chromiumSandbox:true,headless:false,ignoreDefaultArgs:true,args:[
 '--user-data-dir='+profile,'--load-extension='+extension,'--remote-debugging-pipe','--disable-audio-output','--no-first-run','--no-default-browser-check','--lang=ru','--force-renderer-accessibility'
 ]})
 const predicate=w=>w.url().endsWith('/audio-check.js')
 worker=context.serviceWorkers().find(predicate)||await context.waitForEvent('serviceworker',{predicate,timeout:12000})
}
async function gain(p,expected,action,to=expected){
 await p.bringToFront()
 await p.locator('body').click({position:{x:175,y:5},timeout:5000})
 await p.waitForTimeout(500)
 const marker=await p.title()
 const {stdout}=await run('pwsh.exe',['-NoProfile','-File',path.resolve('native/panel-uia.ps1'),'-Profile',profile,'-Marker',marker,'-Action','gain','-ExpectedGain',String(expected),...(action?['-Adjust',action]:[])],{timeout:27000,windowsHide:true})
 assert.equal(stdout.trim().split('\n').at(-1),'GAIN='+expected)
 console.log(marker,expected,action||'check',to)
 await p.locator('body').click({position:{x:175,y:5},timeout:5000})
 if(action)await gain(p,to)
}
async function audible(p,expected){
 const url=p.url()
 for(let i=0;i<40;i++){
  const a=await worker.evaluate(async url=>(await chrome.tabs.query({})).find(t=>t.url===url)?.audible,url)
  if(a===expected){console.log(new URL(url).pathname,'audible',a);return}
  await p.waitForTimeout(250)
 }
 throw Error('Expected audible='+expected+' on '+url)
}
;(async()=>{
 server.listen(0,'127.0.0.1');await once(server,'listening')
 const origin='http://127.0.0.1:'+server.address().port
 await launch()
 const a=context.pages()[0]||await context.waitForEvent('page')
 const b=await context.newPage()
 for(const [p,id] of [[a,'A'],[b,'B']]){
  await p.goto(origin+'/'+id)
  await p.bringToFront()
  await p.click('button')
  await p.waitForSelector('body[data-ready=running]',{timeout:5000})
 }
 await audible(a,true);await audible(b,true)
 await gain(a,100,'up',110)
 await gain(a,110,'mute',0)
 await audible(a,false);await audible(b,true)
 await gain(b,100)
 await gain(a,0,'unmute',110)
 await audible(a,true)
 await gain(a,110,'down',100)
 await gain(a,100,'down',90)
 const second='http://localhost:'+server.address().port+'/C'
 await b.goto(second)
 await gain(b,100)
 await context.close()
 const prefs=JSON.parse(fs.readFileSync(path.join(profile,'Default/Preferences')))
 assert.equal(prefs.kr.audio_sites[origin],90)
 await launch()
 const page=context.pages().find(t=>t.url()===origin+'/A')||await context.newPage()
 if(page.url()!==origin+'/A')await page.goto(origin+'/A')
 await gain(page,90,'reset',100)
 await context.close()
 const final=JSON.parse(fs.readFileSync(path.join(profile,'Default/Preferences')))
 assert.equal(final.kr?.audio_sites?.[origin],undefined)
 console.log('Per-tab gain and origin persistence OK')
})().catch(e=>{console.error(e.stack.slice(0,950));process.exitCode=1}).finally(async()=>{if(context)await context.close();server.close()})
