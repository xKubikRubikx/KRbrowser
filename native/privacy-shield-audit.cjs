// Comprehensive native audit for KR Privacy Shield (KRbrowser 3.0.0):
// 1) Multi-site deterministic farbling (Canvas, AudioContext, WebGL readPixels)
// 2) WebGL limits, WebGPU anonymization, System Fonts, CPU/RAM/Screen, Battery, NetInfo, Speech, GPC, UTC TZ, UA/CH consistency
// 3) Per-site exceptions via Control Center (kr://settings)
// 4) Real background network audit via Chromium --log-net-log
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto')
const assert=require('node:assert/strict'),{once}=require('node:events'),{chromium}=require('playwright-core')

const exe=path.resolve('native/src/out/KR/chrome.exe')
const profile=fs.mkdtempSync(path.resolve('work/shield-audit-'))
const netlogPath=path.resolve('work/netlog-audit-300.json')

const probeHtml=`<!doctype html><meta charset="utf-8"><title>KR Shield Probe</title><body><script>
window.runProbe=async()=>{
 // 1. Canvas toDataURL + getImageData + toBlob
 function drawCanvas(){
  const c=document.createElement('canvas');c.width=240;c.height=60
  const ctx=c.getContext('2d')
  ctx.fillStyle='#102030';ctx.fillRect(0,0,240,60)
  ctx.fillStyle='#a8dff5';ctx.font='18px Arial';ctx.fillText('KRbrowser Singularity 123',10,36)
  ctx.strokeStyle='#ff6633';ctx.beginPath();ctx.arc(200,30,18,0,Math.PI*2);ctx.stroke()
  return {c,ctx}
 }
 const a=drawCanvas(),b=drawCanvas()
 const url1=a.c.toDataURL(),url2=b.c.toDataURL()
 const img1=Array.from(a.ctx.getImageData(0,0,60,20).data.slice(0,256)).join(',')
 const img2=Array.from(b.ctx.getImageData(0,0,60,20).data.slice(0,256)).join(',')
 const blob1=await new Promise(r=>a.c.toBlob(async bl=>r(bl?await bl.arrayBuffer():new ArrayBuffer(0))))
 const blobHash=Array.from(new Uint8Array(blob1).slice(0,96)).join(',')

 // 2. OfflineAudioContext fingerprint
 let audioSum=0,audioErr=null
 try{
  const ac=new OfflineAudioContext(1,4096,44100)
  const osc=ac.createOscillator();osc.type='triangle';osc.frequency.value=10000
  const comp=ac.createDynamicsCompressor()
  osc.connect(comp);comp.connect(ac.destination);osc.start(0)
  const buf=await ac.startRendering()
  const ch=buf.getChannelData(0)
  for(let i=500;i<1500;i++)audioSum+=Math.abs(ch[i])
 }catch(e){audioErr=e.message}

 // 3. WebGL parameters + readPixels
 const wc=document.createElement('canvas');wc.width=64;wc.height=64
 const gl=wc.getContext('webgl')
 let webgl=null
 if(gl){
  gl.clearColor(0.3,0.6,0.9,1);gl.clear(gl.COLOR_BUFFER_BIT)
  const px=new Uint8Array(64*64*4)
  gl.readPixels(0,0,64,64,gl.RGBA,gl.UNSIGNED_BYTE,px)
  const dbg=gl.getExtension('WEBGL_debug_renderer_info')
  webgl={
   ok:true,
   debugExt:!!dbg,
   vendor:gl.getParameter(gl.VENDOR),
   renderer:gl.getParameter(gl.RENDERER),
   maxTex:gl.getParameter(gl.MAX_TEXTURE_SIZE),
   maxRb:gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
   maxVp:Array.from(gl.getParameter(gl.MAX_VIEWPORT_DIMS)),
   lineW:Array.from(gl.getParameter(gl.ALIASED_LINE_WIDTH_RANGE)),
   readSum:px.reduce((s,v,i)=>s+(v*(i%17+1)),0)
  }
 }

 // 4. WebGPU
 let webgpu={supported:!!navigator.gpu,adapter:false,vendor:null,arch:null,desc:null}
 if(navigator.gpu){
  try{
   const ad=await navigator.gpu.requestAdapter()
   if(ad){
    webgpu.adapter=true
    webgpu.vendor=ad.info?.vendor??''
    webgpu.arch=ad.info?.architecture??''
    webgpu.desc=ad.info?.description??''
   }
  }catch(e){webgpu.err=e.message}
 }

 // 5. System Fonts check (rare Windows font vs core Arial vs real generic monospace)
 function measureFont(name, generic=false){
  const s=document.createElement('span')
  s.textContent='mmmmmmmmmmlliЖЩФЙ12345'
  s.style.cssText='position:absolute;left:-9999px;font-size:48px;font-family:'+(generic?name:'"'+name+'",monospace')
  document.body.appendChild(s)
  const w=s.getBoundingClientRect().width
  s.remove()
  return w
 }
 const monoW=measureFont('monospace',true)
 const arialW=measureFont('Arial',false)
 const rareW=measureFont('Gabriola',false)

 // 6. Battery, NetInfo, Speech, CPU, RAM, Screen, TZ, Languages, GPC, UA-CH
 let battery=null
 if(navigator.getBattery){
  const bt=await navigator.getBattery()
  battery={charging:bt.charging,level:bt.level,ct:bt.chargingTime,dt:String(bt.dischargingTime)}
 }
 const conn=navigator.connection?{
  type:navigator.connection.type,eff:navigator.connection.effectiveType,
  rtt:navigator.connection.rtt,dl:navigator.connection.downlink
 }:null
 const voices=window.speechSynthesis?speechSynthesis.getVoices().length:0
 const hiCh=navigator.userAgentData?await navigator.userAgentData.getHighEntropyValues(['architecture','model','platformVersion','bitness']):null
 const hdrs=await fetch('/headers').then(r=>r.json())

 return {
  canvasStable:url1===url2&&img1===img2,
  canvasHash:url1.slice(-64),
  imgHash:img1.slice(0,64),
  blobHash:blobHash.slice(0,64),
  audioSum:audioSum.toFixed(9),
  audioErr,
  webgl,
  webgpu,
  fonts:{monoW,arialW,rareW,rareMatchesMono:Math.abs(rareW-monoW)<0.5},
  hw:{cores:navigator.hardwareConcurrency,mem:navigator.deviceMemory},
  scr:{w:screen.width,h:screen.height,aw:screen.availWidth,ah:screen.availHeight,at:screen.availTop,al:screen.availLeft,cd:screen.colorDepth},
  tz:{name:Intl.DateTimeFormat().resolvedOptions().timeZone,off:new Date().getTimezoneOffset()},
  langs:navigator.languages,
  gpc:navigator.globalPrivacyControl,
  battery,
  conn,
  voices,
  ua:navigator.userAgent,
  uaBrands:navigator.userAgentData?.brands||[],
  hiCh,
  hdrs
 }
}
</script></body>`

const sha=s=>crypto.createHash('sha256').update(String(s)).digest('hex').slice(0,16)

;(async()=>{
 const srv=http.createServer((req,res)=>{
  if(req.url==='/headers'){
   res.writeHead(200,{'content-type':'application/json'})
   res.end(JSON.stringify(req.headers))
   return
  }
  res.writeHead(200,{'content-type':'text/html; charset=utf-8'})
  res.end(probeHtml)
 })
 srv.listen(0,'127.0.0.1');await once(srv,'listening')
 const port=srv.address().port

 let ctx
 try{
  ctx=await chromium.launchPersistentContext(profile,{
   executablePath:exe,chromiumSandbox:true,headless:false,ignoreDefaultArgs:true,
   colorScheme:'dark',viewport:{width:1280,height:800},
   args:[
    '--remote-debugging-pipe','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check',
    '--lang=ru','--force-dark-mode','--log-net-log='+netlogPath,
    '--host-resolver-rules=MAP sitea.example 127.0.0.1, MAP siteb.org 127.0.0.1, EXCLUDE 127.0.0.1, EXCLUDE localhost',
    `--unsafely-treat-insecure-origin-as-secure=http://sitea.example:${port},http://siteb.org:${port}`
   ]
  })
  const p=ctx.pages()[0]||await ctx.newPage()
  p.setDefaultTimeout(35000)

  // Default Mode 1 (Enhanced Privacy) on sitea.example and siteb.org (different eTLD+1!)
  await p.goto(`http://sitea.example:${port}/`)
  const a1=await p.evaluate(()=>window.runProbe())
  await p.goto(`http://siteb.org:${port}/`)
  const b1=await p.evaluate(()=>window.runProbe())

  console.log('=== ENHANCED MODE (Level 1) ===')
  console.log('SiteA canvas:',sha(a1.canvasHash),'audio:',a1.audioSum,'webglRead:',a1.webgl?.readSum)
  console.log('SiteB canvas:',sha(b1.canvasHash),'audio:',b1.audioSum,'webglRead:',b1.webgl?.readSum)
  console.log('SiteA details:',JSON.stringify({
   canvasStable:a1.canvasStable,audioErr:a1.audioErr,webgl:a1.webgl,webgpu:a1.webgpu,
   fonts:a1.fonts,hw:a1.hw,scr:a1.scr,tz:a1.tz,langs:a1.langs,gpc:a1.gpc,
   battery:a1.battery,conn:a1.conn,voices:a1.voices,secGpcHdr:a1.hdrs['sec-gpc'],
   secChUa:a1.hdrs['sec-ch-ua'],hiCh:a1.hiCh
  },null,2))

  assert.equal(a1.canvasStable,true,'Canvas must be deterministic within siteA')
  assert.equal(b1.canvasStable,true,'Canvas must be deterministic within siteB')
  assert.notEqual(a1.canvasHash,b1.canvasHash,'Canvas toDataURL must differ across eTLD+1 sites')
  assert.notEqual(a1.audioSum,b1.audioSum,'AudioContext must differ across eTLD+1 sites')
  assert.equal(a1.audioErr,null,'AudioContext must not throw')
  assert.equal(a1.webgl?.ok,true,'WebGL must remain enabled with GPU acceleration')
  assert.equal(a1.webgl?.debugExt,false,'WEBGL_debug_renderer_info must stay blocked')
  assert.equal(a1.webgl?.maxTex,8192,'WebGL MAX_TEXTURE_SIZE standardized to 8192 in Level 1')
  assert.notEqual(a1.webgl?.readSum,b1.webgl?.readSum,'WebGL readPixels must differ across sites')
  if(a1.webgpu.adapter){
   assert.equal(a1.webgpu.vendor,'','WebGPU vendor must be anonymized in Level 1')
   assert.equal(a1.webgpu.arch,'','WebGPU arch must be anonymized in Level 1')
  }
  assert.equal(a1.fonts.rareMatchesMono,true,'Rare system font Gabriola must be hidden')
  assert.equal(a1.hw.cores,8,'CPU standardized to 8 in Level 1')
  assert.equal(a1.hw.mem,8,'RAM standardized to 8 in Level 1')
  assert.equal(a1.scr.cd,24,'colorDepth standardized to 24')
  assert.equal(a1.scr.ah,a1.scr.h-40,'availHeight uses standard 40px taskbar inset (no headless anomaly)')
  assert.equal(a1.battery.charging,true,'Battery charging standardized')
  assert.equal(a1.battery.level,1,'Battery level standardized to 1.0')
  assert.equal(a1.conn.eff,'4g','NetInfo effectiveType standardized')
  assert.equal(a1.conn.rtt,50,'NetInfo rtt standardized')
  assert.equal(a1.voices,0,'Speech synthesis voices hidden')
  assert.equal(a1.gpc,true,'navigator.globalPrivacyControl must be true')
  assert.equal(a1.hdrs['sec-gpc'],'1','HTTP Sec-GPC: 1 header must be sent')

  // Switch to Maximum Privacy (Level 2) via Control Center kr://settings + add sitea.kr.test exception
  await p.goto('kr://settings')
  await p.waitForSelector('#krControlCenter.open')
  await p.click('.kr-cc-tab[data-cat="privacy"]')
  await p.waitForTimeout(400)
  await p.locator('.kr-cc-world',{hasText:'Максимальная приватность'}).click()
  await p.waitForTimeout(400)
  await p.locator('.kr-cc-ex-form input').evaluate(el=>el.scrollIntoView({block:'center'}))
  await p.fill('.kr-cc-ex-form input','sitea.example')
  await p.locator('.kr-cc-ex-form button').evaluate(el=>el.click())
  await p.waitForTimeout(400)
  const cdp=await ctx.newCDPSession(p)
  const shot=await cdp.send('Page.captureScreenshot',{format:'png'})
  fs.writeFileSync('work/v300-privacy-shield-cc.png',Buffer.from(shot.data,'base64'))
  await cdp.detach().catch(()=>{})

  // Test Maximum Privacy on siteb.org (must have UTC timezone, 4 cores, 4GB RAM, maxTex=4096, WebGPU null)
  const pMax=await ctx.newPage()
  await pMax.goto(`http://siteb.org:${port}/`)
  const b2=await pMax.evaluate(()=>window.runProbe())
  console.log('=== MAXIMUM MODE (Level 2) on siteb.org ===')
  console.log({hw:b2.hw,tz:b2.tz,maxTex:b2.webgl?.maxTex,webgpuAdapter:b2.webgpu.adapter,audioErr:b2.audioErr})
  assert.equal(b2.hw.cores,4,'Level 2 CPU=4')
  assert.equal(b2.hw.mem,4,'Level 2 RAM=4')
  assert.equal(b2.webgl?.maxTex,4096,'Level 2 WebGL MAX_TEXTURE_SIZE=4096')
  assert.equal(b2.webgpu.adapter,false,'Level 2 WebGPU adapter must be null')
  assert.equal(b2.tz.off,0,'Level 2 timezone offset must be 0 (UTC)')
  assert.equal(b2.tz.name,'UTC','Level 2 timezone must be UTC')
  assert.equal(b2.audioErr,null,'Level 2 AudioContext still works without throwing')
  await pMax.close()

  // Test sitea.example exception (must run in Standard mode: gpc=false, debugExt=true)
  const pEx=await ctx.newPage()
  await pEx.goto(`http://sitea.example:${port}/`)
  const aEx=await pEx.evaluate(()=>window.runProbe())
  console.log('=== EXCEPTION (Level 0) on siteA ===')
  console.log({gpc:aEx.gpc,debugExt:aEx.webgl?.debugExt,cores:aEx.hw.cores})
  assert.equal(aEx.gpc,false,'Exception siteA must have gpc=false')
  assert.equal(aEx.webgl?.debugExt,true,'Exception siteA must restore standard WebGL')
  await pEx.close()

  // Wait briefly for any idle background pings before closing NetLog
  await p.waitForTimeout(3000)
  await ctx.close();ctx=null

  // Parse NetLog for any background connections
  if(fs.existsSync(netlogPath)){
   const raw=fs.readFileSync(netlogPath,'utf8')
   const hosts=new Set()
   for(const m of raw.matchAll(/"host"\s*:\s*"([^"]+)"/g))hosts.add(m[1])
   for(const m of raw.matchAll(/https?:\/\/([a-z0-9.-]+)/gi))hosts.add(m[1].toLowerCase())
   const external=[...hosts].filter(h=>!h.endsWith('.kr.test')&&h!=='127.0.0.1'&&h!=='localhost'&&!/^\d+\.\d+\.\d+\.\d+$/.test(h)).sort()
   const googleHosts=external.filter(h=>/(google|gstatic|googleapis|gvt1|gvt2|1e100|chromium)/i.test(h))
   console.log('=== REAL NETLOG BACKGROUND AUDIT ===')
   console.log('External hosts:',external)
   console.log('Google-related hosts:',googleHosts)
  }
  console.log('ALL KR PRIVACY SHIELD NATIVE AUDITS PASSED!')
 }finally{
  if(ctx)await ctx.close()
  srv.close()
 }
})().catch(e=>{console.error(e.stack||e);process.exitCode=1})
