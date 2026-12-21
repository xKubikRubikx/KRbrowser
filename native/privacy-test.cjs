const fs=require('fs'),path=require('path'),http=require('http'),{once}=require('events'),assert=require('assert/strict')
const {chromium}=require('playwright-core')
const profile=fs.mkdtempSync(path.resolve('work/privacy-'))
fs.mkdirSync(path.join(profile,'Default'))
fs.writeFileSync(path.join(profile,'Default','Preferences'),JSON.stringify({kr:{privacy:{default:1,sites:{'127.0.0.1':2}}}}))
const server=http.createServer((req,res)=>{
 if(req.url==='/headers'){
  res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'})
  return res.end(JSON.stringify(Object.keys(req.headers).filter(n=>['sec-ch-ua-arch','sec-ch-ua-bitness','sec-ch-device-memory'].includes(n))))
 }
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Accept-CH':'Sec-CH-UA-Arch, Sec-CH-UA-Bitness, Sec-CH-Device-Memory'})
 res.end(`<!doctype html><script>
 const probe=fn=>{try{return fn()}catch(e){return e.name}}
 const c=document.createElement('canvas'),ctx=c.getContext('2d')
 ctx.fillRect(0,0,5,5)
 const gl=document.createElement('canvas').getContext('webgl')
 const x={width:screen.width,height:screen.height,css:matchMedia('(device-width: '+screen.width+'px) and (device-height: '+screen.height+'px)').matches,cpu:navigator.hardwareConcurrency,mem:navigator.deviceMemory,canvas:probe(()=>c.toDataURL().startsWith('data:image/png')),pixels:probe(()=>ctx.getImageData(0,0,1,1).data[3]),
 offscreen:probe(()=>new OffscreenCanvas(8,8).getContext('2d').getImageData(0,0,1,1).data[3]),
 webgl:!!gl,debug:!!gl?.getExtension('WEBGL_debug_renderer_info'),
 audio:probe(()=>!!new OfflineAudioContext(1,100,44100)),
 rtc:probe(()=>{const pc=new RTCPeerConnection({iceServers:[]});pc.close();return true})}
 window.first=navigator.userAgentData.getHighEntropyValues(['architecture','bitness','platformVersion']).then(v=>({...x,high:'architecture' in v}))
 </script><title>KR fixture</title>`)
})
let c
;(async()=>{
 server.listen(0,'127.0.0.1');await once(server,'listening')
 const port=server.address().port
 c=await chromium.launchPersistentContext(profile,{executablePath:path.resolve('native/src/out/KR/chrome.exe'),headless:true,chromiumSandbox:true,ignoreDefaultArgs:true,viewport:{width:1280,height:950},args:[
 '--headless=new','--user-data-dir='+profile,'--remote-debugging-pipe','--lang=ru','--no-first-run','--no-default-browser-check'
 ]})
 const p=c.pages()[0]||await c.waitForEvent('page')
 p.setDefaultTimeout(10000)
 const read=async frame=>frame.evaluate(()=>window.first)
 async function check(host,mode){
  await p.goto('http://'+host+':'+port+'/')
  const data=await read(p)
  console.log(host,mode,data)
  const worker=await p.evaluate(()=>new Promise((resolve,reject)=>{
    const code=`const canvas=new OffscreenCanvas(5,5)
    let result
    try{result=canvas.getContext("2d").getImageData(0,0,1,1).data[3]}catch(e){result=e.name}
    postMessage({cpu:navigator.hardwareConcurrency,mem:navigator.deviceMemory,pixels:result})`
    const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
    const w=new Worker(url)
    w.onmessage=e=>{resolve(e.data);w.terminate();URL.revokeObjectURL(url)}
    w.onerror=()=>reject(Error('worker failure'))
  }))
  assert.equal(worker.cpu,data.cpu)
  assert.equal(worker.mem,data.mem)
  assert.equal(worker.pixels,mode===2?'SecurityError':0)
  const headers=await p.evaluate(()=>fetch('/headers').then(r=>r.json()))
  console.log('Worker and headers',worker,headers)
  if(mode){
   assert(data.cpu<=(mode===2?4:8)&&data.mem<=(mode===2?2:4))
   assert.deepEqual(headers,[])
  }
  assert.equal(data.high,mode===0)
  if(mode!==0)assert(!data.debug)
  if(mode===2){
   assert.equal(data.width%200,0);assert.equal(data.height%100,0);assert(data.css)
   assert(!data.webgl)
   assert.equal(data.canvas,'SecurityError')
   assert.equal(data.pixels,'SecurityError')
   assert.equal(data.offscreen,'SecurityError')
   assert.equal(data.audio,'NotAllowedError')
   assert.equal(data.rtc,'NotAllowedError')
  }else{
   assert.equal(data.canvas,true)
   assert.equal(data.pixels,255)
   assert.equal(data.audio,true)
   assert.equal(data.rtc,true)
  }
  return data
 }
 const balanced=await check('localhost',1)
 await check('127.0.0.1',2)
 await p.evaluate(port=>new Promise(resolve=>{
  const f=document.body.appendChild(document.createElement('iframe'))
  f.onload=()=>resolve();f.src='http://localhost:'+port+'/child'
 }),port)
 assert.equal((await read(p.frames()[1])).canvas,'SecurityError')
 await p.goto('chrome://new-tab-page-third-party/')
 await p.click('#krShieldOpen')
 await p.click('#krPrivacyOpen')
 await p.waitForSelector('#krPrivacy .primary:enabled')
 await p.selectOption('#krPrivacyMode','0')
 await p.check('#krPrivacy input[value="127.0.0.1"]')
 await p.click('#krPrivacy .primary')
 await p.waitForFunction(()=>/Сохранено|Saved/.test(document.querySelector('#krPrivacy [role=status]').textContent))
 const normal=await check('127.0.0.1',0)
 if(normal.webgl&&normal.debug)assert(balanced.webgl&&!balanced.debug)
 else console.log('No unmasked WebGL baseline available')
 console.log('First-script checks, subframe, global switch and exception removal OK')
})().catch(e=>{console.error(e.stack.slice(0,850));process.exitCode=1}).finally(async()=>{if(c)await c.close();server.close()})
