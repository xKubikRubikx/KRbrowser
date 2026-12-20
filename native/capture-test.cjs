const fs=require('fs'),path=require('path'),http=require('http'),{once}=require('events')
const {chromium}=require('playwright-core'),assert=require('assert/strict'),sharp=require('sharp')
const run=require('util').promisify(require('child_process').execFile)
const profile=fs.mkdtempSync(path.resolve('work/panel-'))
const marker='KR-capture-fixture'
const server=http.createServer((req,res)=>res.end('<title>'+marker+'</title><style>body{margin:0;height:2350px;background:linear-gradient(red 0 800px,lime 800px 1600px,blue 1600px)}</style>'))
let c
;(async()=>{
 server.listen(0,'127.0.0.1');await once(server,'listening')
 c=await chromium.launchPersistentContext(profile,{executablePath:path.resolve('native/src/out/KR/chrome.exe'),headless:false,chromiumSandbox:true,ignoreDefaultArgs:true,viewport:null,acceptDownloads:true,downloadsPath:profile,args:[
 '--user-data-dir='+profile,'--remote-debugging-pipe','--lang=ru','--no-first-run','--no-default-browser-check','--force-renderer-accessibility','--window-size=1280,900','--force-device-scale-factor=1'
 ]})
 const p=c.pages()[0]||await c.waitForEvent('page')
 await p.goto('http://127.0.0.1:'+server.address().port)
 const invoke=(action,mode)=>run('pwsh.exe',['-NoProfile','-NonInteractive','-File',path.resolve('native/panel-uia.ps1'),'-Profile',profile,'-Marker',marker,'-Action',action,'-Adjust',mode],{windowsHide:true,timeout:25000})
 const [width,height]=await p.evaluate(()=>{scrollTo(0,301);return [innerWidth,innerHeight]})
 for(const mode of (process.argv.length>2?process.argv.slice(2):['page','viewport','region'])){
  await p.bringToFront();await p.waitForTimeout(600)
  await invoke('capture',mode)
  await p.waitForTimeout(1100)
  if(mode==='region'){
   await invoke('dragTest',mode)
  }
  const [item]=await Promise.all([p.waitForEvent('download',{timeout:18000}),invoke('savepng',mode)])
  const file=path.join(profile,mode+'.png')
  await item.saveAs(file)
  const {data,info}=await sharp(file).removeAlpha().raw().toBuffer({resolveWithObject:true})
  console.log(mode,file,info.width,info.height)
  assert.equal(await p.evaluate(()=>scrollY),301)
  assert.equal(info.height,mode==='page'?2350:mode==='region'?200:height)
  assert.equal(info.width,mode==='region'?250:width)
  if(mode==='page')for(const [y,rgb] of [[10,[255,0,0]],[1100,[0,255,0]],[2345,[0,0,255]]]){
   const start=3*(info.width*y+40)
   assert.deepEqual([...data.subarray(start,start+3)],rgb)
  }
  await p.keyboard.press('Escape')
 }
})().catch(e=>{console.error(e.message.slice(0,1300));process.exitCode=1}).finally(async()=>{if(c)await c.close();server.close()})
