const fs=require('fs'),path=require('path'),http=require('http'),{once}=require('events'),assert=require('assert/strict')
const run=require('util').promisify(require('child_process').execFile)
const profile=fs.mkdtempSync(path.resolve('work/panel-')),dest=path.join(profile,'saved')
fs.mkdirSync(dest);fs.mkdirSync(path.join(profile,'Default'))
fs.writeFileSync(path.join(profile,'Default','Preferences'),JSON.stringify({download:{default_directory:dest,prompt_for_download:false}}))
let ready=false,release=false,proc,part=0
const chunk=Buffer.alloc(65536,0x41),sleep=ms=>new Promise(r=>setTimeout(r,ms))
const server=http.createServer((req,res)=>{
 if(req.url==='/start')return res.end(ready?'yes':'no')
 if(req.url!=='/item')return res.end('<!doctype html><title>KR-background</title><script>let id=setInterval(async()=>{if(await (await fetch("/start")).text()==="yes"){clearInterval(id);location.href="/item"}},300)</script>')
 res.writeHead(200,{'Content-Type':'text/plain','Content-Disposition':'attachment; filename="background.txt"','Content-Length':chunk.length*48})
 const timer=setInterval(()=>{
  if(part>=8&&!release)return
  res.write(chunk)
  if(++part===48){clearInterval(timer);res.end()}
 },75)
 res.on('close',()=>clearInterval(timer))
})
async function until(predicate,msg){
 for(let i=0;i<120;i++){if(predicate())return;await sleep(150)}
 throw Error(msg)
}
const act=action=>run('pwsh.exe',['-NoProfile','-NonInteractive','-File',path.resolve('native/panel-uia.ps1'),'-Profile',profile,'-Marker','KR-background','-Action',action],{windowsHide:true,timeout:23000})
;(async()=>{
 server.listen(0,'127.0.0.1');await once(server,'listening')
 proc=require('child_process').spawn(path.resolve('native/src/out/KR/chrome.exe'),[
 '--user-data-dir='+profile,'--lang=ru','--no-first-run','--no-default-browser-check','--force-renderer-accessibility','--window-size=1280,1000','http://127.0.0.1:'+server.address().port],{stdio:'ignore'})
 await sleep(2600);await act('background');ready=true
 await until(()=>part===8&&fs.readdirSync(dest).some(f=>f.endsWith('.crdownload')),'No partial file')
 await sleep(800);await act('closeFixture')
 await sleep(1500)
 assert.equal(proc.exitCode,null)
 const {stdout}=await run('pwsh.exe',['-NoProfile','-Command','(Get-Process -Id '+proc.pid+').MainWindowHandle.ToInt64()'],{windowsHide:true})
 assert.equal(stdout.trim(),'0','Window remained open')
 console.log('Last window closed during transfer')
 release=true
 await until(()=>proc.exitCode!==null,'Background process did not exit')
 assert.equal(proc.exitCode,0)
 assert(fs.readFileSync(path.join(dest,'background.txt')).equals(Buffer.alloc(48*chunk.length,0x41)))
 console.log('Completed and shutdown verified')
})().catch(e=>{console.error(e.message.slice(0,1200));process.exitCode=1}).finally(()=>{release=true;if(proc&&proc.exitCode===null)proc.kill();server.closeAllConnections();server.close()})
