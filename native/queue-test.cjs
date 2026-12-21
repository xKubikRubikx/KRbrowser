const fs=require('fs'),path=require('path'),http=require('http'),{once}=require('events')
const {chromium}=require('playwright-core'),assert=require('assert/strict')
const run=require('util').promisify(require('child_process').execFile)
const profile=fs.mkdtempSync(path.resolve('work/panel-')), ext=path.join(profile,'queue-extension')
fs.mkdirSync(ext)
const dest=path.join(profile,'saved')
fs.mkdirSync(dest)
fs.mkdirSync(path.join(profile,'Default'))
fs.writeFileSync(path.join(profile,'Default','Preferences'),JSON.stringify({download:{default_directory:dest,prompt_for_download:false}}))
fs.writeFileSync(path.join(ext,'manifest.json'),JSON.stringify({name:'KR Queue fixture',version:'1.0',manifest_version:3,permissions:['downloads'],background:{service_worker:'queue.js'}}))
fs.writeFileSync(path.join(ext,'queue.js'),'chrome.runtime.onInstalled.addListener(()=>{})')
const chunk=Buffer.alloc(32768,0x53)
const server=http.createServer((req,res)=>{
 if(!req.url.endsWith('.txt'))return res.end('<title>KR-queue</title><p>Queue</p>')
 res.writeHead(200,{'Content-Type':'text/plain','Content-Length':chunk.length*112})
 let count=0
 const timer=setInterval(()=>{res.write(chunk);if(++count===112){clearInterval(timer);res.end()}},32)
 res.on('close',()=>clearInterval(timer))
})
let c
;(async()=>{
 server.listen(0,'127.0.0.1');await once(server,'listening')
 const origin='http://127.0.0.1:'+server.address().port
 c=await chromium.launchPersistentContext(profile,{executablePath:path.resolve('native/src/out/KR/chrome.exe'),headless:false,chromiumSandbox:true,ignoreDefaultArgs:true,viewport:null,acceptDownloads:true,args:[
 '--user-data-dir='+profile,'--remote-debugging-pipe','--lang=ru','--load-extension='+ext,'--no-first-run','--no-default-browser-check','--force-renderer-accessibility','--window-size=1280,1000'
 ]})
 const p=c.pages()[0]||await c.waitForEvent('page')
 const w=c.serviceWorkers().find(s=>s.url().endsWith('/queue.js'))||await c.waitForEvent('serviceworker',{predicate:s=>s.url().endsWith('/queue.js'),timeout:12000})
 await (await c.newCDPSession(p)).send('Browser.setDownloadBehavior',{behavior:'default'})
 await p.goto(origin)
 await p.waitForTimeout(700)
 for(const action of ['queue','sortDocs']){await p.waitForTimeout(500);await run('pwsh.exe',['-NoProfile','-NonInteractive','-File',path.resolve('native/panel-uia.ps1'),'-Profile',profile,'-Marker','KR-queue','-Action',action],{windowsHide:true,timeout:23000})}
 const add=name=>w.evaluate(url=>chrome.downloads.download({url}),origin+'/'+name+'.txt')
 const a=await add('first')
 await p.waitForTimeout(400)
 const b=await add('second')
 const state=()=>w.evaluate(async ids=>Promise.all(ids.map(async id=>{
  const [f]=await chrome.downloads.search({id})
  return [f.state,f.paused,f.bytesReceived]
 })),[a,b])
 await p.waitForTimeout(800)
 const queued=await state()
 console.log('queued',queued)
 assert(!queued[0][1]&&queued[1][1])
 for(let i=0;i<50;i++){
  const s=await state()
  if(s.every(row=>row[0]==='complete')){console.log('completed',s);console.log(fs.readdirSync(dest,{recursive:true}));for(const name of ['first','second'])assert.equal(fs.statSync(path.join(dest,'Documents',name+'.txt')).size,112*chunk.length);return}
  await p.waitForTimeout(300)
 }
 throw Error(JSON.stringify(await state()))
})().catch(e=>{console.error(e.message.slice(0,1250));process.exitCode=1}).finally(async()=>{if(c)await c.close();server.close()})
