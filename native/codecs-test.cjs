const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{once}=require('node:events')
const assert=require('node:assert/strict'),{chromium}=require('playwright-core'),{execFileSync}=require('node:child_process')

const tmp=fs.mkdtempSync(path.resolve('work/codecs-'))
const mp4Path=path.join(tmp,'h264_aac.mp4')
execFileSync('ffmpeg',['-y','-f','lavfi','-i','testsrc=duration=3:size=320x180:rate=30','-f','lavfi','-i','sine=frequency=440:duration=3','-c:v','libx264','-profile:v','main','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-movflags','+faststart','-shortest',mp4Path],{stdio:'ignore'})
const mp4Buf=fs.readFileSync(mp4Path)

const server=http.createServer((req,res)=>{
 if(req.url==='/'){
  res.writeHead(200,{'content-type':'text/html; charset=utf-8'})
  res.end('<!doctype html><title>Codecs</title><video id="v" src="/h264_aac.mp4" muted playsinline width="320" height="180"></video>')
 }else if(req.url==='/h264_aac.mp4'){
  res.writeHead(200,{'content-type':'video/mp4','content-length':mp4Buf.length,'accept-ranges':'bytes'})
  res.end(mp4Buf)
 }else{res.writeHead(404);res.end()}
})

const profile=fs.mkdtempSync(path.resolve('work/codecs-prof-'))
const exe=path.resolve('native/src/out/KR/chrome.exe')
let context
;(async()=>{
 server.listen(0,'127.0.0.1');await once(server,'listening')
 const base='http://127.0.0.1:'+server.address().port
 context=await chromium.launchPersistentContext(profile,{headless:true,chromiumSandbox:true,ignoreDefaultArgs:true,executablePath:exe,args:[
  '--headless=new','--remote-debugging-pipe','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--lang=ru'
 ]})
 const tab=context.pages()[0]||await context.waitForEvent('page',{timeout:15000})
 await tab.goto(base+'/')
 const support=await tab.evaluate(()=>{
  const v=document.getElementById('v')
  return {
   h264:v.canPlayType('video/mp4; codecs="avc1.42E01E"'),
   aac:v.canPlayType('audio/mp4; codecs="mp4a.40.2"'),
   mp4Full:v.canPlayType('video/mp4; codecs="avc1.4D401E, mp4a.40.2"'),
   vp9:v.canPlayType('video/webm; codecs="vp9, opus"'),
   av1:v.canPlayType('video/mp4; codecs="av01.0.04M.08"'),
   mseH264:typeof MediaSource!=='undefined'&&MediaSource.isTypeSupported('video/mp4; codecs="avc1.4D401E, mp4a.40.2"')
  }
 })
 console.log('Codec support:',support)
 assert.equal(support.h264,'probably','H.264 must be supported')
 assert.equal(support.aac,'probably','AAC must be supported')
 assert.equal(support.mp4Full,'probably','H.264+AAC MP4 must be supported')
 assert.equal(support.mseH264,true,'MSE H.264+AAC (YouTube/VK/Twitch) must be supported')
 const playRes=await tab.evaluate(async()=>{
  const v=document.getElementById('v')
  await v.play()
  await new Promise(r=>setTimeout(r,600))
  return {error:v.error?v.error.message:null,readyState:v.readyState,videoWidth:v.videoWidth,videoHeight:v.videoHeight,currentTime:v.currentTime,duration:v.duration}
 })
 console.log('Live H.264+AAC playback:',playRes)
 assert.equal(playRes.error,null,'Playback must have no error')
 assert.equal(playRes.videoWidth,320,'Video frames must decode (width=320)')
 assert.equal(playRes.videoHeight,180,'Video frames must decode (height=180)')
 assert(playRes.currentTime>0.1,'Video must advance playback time')
 console.log('H.264 + AAC + MSE live decode & playback OK')
})().catch(e=>{console.error(e.stack||e);process.exitCode=1}).finally(async()=>{if(context)await context.close();server.close()})
