const fs=require('fs'),path=require('path'),http=require('http'),{once}=require('events')
const {chromium}=require('playwright-core'),assert=require('assert/strict')
const run=require('util').promisify(require('child_process').execFile)
const profile=fs.mkdtempSync(path.resolve('work/panel-'))
const payload=Buffer.alloc(4*1024*1024,0x45)
const server=http.createServer((req,res)=>{
 if(req.url!=='/data')return res.end('<title>KR-rate</title><a href="/data">download</a>')
 res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="rate.bin"','Content-Length':payload.length})
 res.end(payload)
})
let c
;(async()=>{
 server.listen(0,'127.0.0.1');await once(server,'listening')
 c=await chromium.launchPersistentContext(profile,{executablePath:path.resolve('native/src/out/KR/chrome.exe'),headless:false,chromiumSandbox:true,ignoreDefaultArgs:true,viewport:null,downloadsPath:profile,acceptDownloads:true,args:[
 '--user-data-dir='+profile,'--remote-debugging-pipe','--lang=ru','--no-first-run','--no-default-browser-check','--force-renderer-accessibility','--window-size=1280,1000'
 ]})
 const p=c.pages()[0]||await c.waitForEvent('page')
 await p.goto('http://127.0.0.1:'+server.address().port)
 await p.waitForTimeout(750)
 await run('pwsh.exe',['-NoProfile','-NonInteractive','-File',path.resolve('native/panel-uia.ps1'),'-Profile',profile,'-Marker','KR-rate','-Action','rate'],{windowsHide:true,timeout:23000})
 await p.waitForTimeout(400)
 const start=performance.now()
 const [d]=await Promise.all([p.waitForEvent('download',{timeout:10000}),p.locator('a').click()])
 const file=await d.path()
 const elapsed=(performance.now()-start)/1000
 console.log(elapsed,'seconds',Math.round(payload.length/1024/elapsed),'KiB/s')
 assert(fs.readFileSync(file).equals(payload))
 assert(elapsed>6.8&&elapsed<12)
})().catch(e=>{console.error(e.message.slice(0,1300));process.exitCode=1}).finally(async()=>{if(c)await c.close();server.close()})
