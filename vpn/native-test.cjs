// Exercise the production WebUI and a process that belongs to this test only.
// Both the destination and upstream listener run on IPv4 loopback.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),net=require('node:net')
const {chromium}=require('playwright-core'),{once}=require('node:events')
const {execFileSync}=require('node:child_process'),assert=require('node:assert/strict')
const checkRtc=require('./rtc-test.cjs')
const reference=process.argv.includes('--reference')
const exe=path.resolve(reference?'release/KRbrowser-0.1-dev/Application/chrome.exe':'native/src/out/KR/chrome.exe')
const profile=fs.mkdtempSync(path.resolve('work/vpn/browser-'))
const pause=ms=>new Promise(r=>setTimeout(r,ms))
let context,board
async function fixture(text){
 const hits=[]
 const all=new Set()
 const s=http.createServer((req,res)=>{
  if(req.url.includes('/probe-')){hits.push(req.url);console.log(text,req.method,req.url,req.headers['sec-fetch-dest'])}
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Connection','close')
  res.end(text)
 })
 s.on('connection',sock=>{all.add(sock);sock.on('error',()=>{});sock.on('close',()=>all.delete(sock))})
 s.on('connect',(req,sock)=>{
  if(!req.url.startsWith('edge.kr.test:'))return sock.destroy()
  sock.write('HTTP/1.1 200 Connection Established\r\n\r\n')
  let header=''
  sock.on('data',function receive(d){
   header+=d.toString('latin1')
   if(header.length>16384)return sock.destroy()
   if(!header.includes('\r\n\r\n'))return
   sock.off('data',receive)
   // A favicon request can contain the probe URL in Referer.
   const target=header.split('\r\n',1)[0].split(' ')[1]
   if(/^\/probe-[a-z]+$/.test(target)){hits.push(target);console.log(text,'tunnel',target)}
   sock.end('HTTP/1.1 200 OK\r\nConnection: close\r\nContent-Length: '+text.length+'\r\n\r\n'+text)
  })
 })
 s.listen(0,'127.0.0.1');await once(s,'listening')
 return {port:s.address().port,hits,close(){for(const sock of all)sock.destroy();s.close()}}
}
async function launch(port){
 context=await chromium.launchPersistentContext(profile,{executablePath:exe,chromiumSandbox:true,headless:false,ignoreDefaultArgs:true,args:[
 '--use-fake-device-for-media-stream','--remote-debugging-pipe','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--lang=ru',
 '--host-resolver-rules=MAP *.kr.test 127.0.0.1, MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'
 ]})
 // Simulate an existing media permission on the fixture origin so ICE
 // can use local candidates even on a host without working mDNS. No capture.
 await context.grantPermissions(['microphone'],{origin:'http://127.0.0.1:'+port})
 board=context.pages()[0]||await context.newPage()
 board.setDefaultTimeout(55000)
 board.on('pageerror',err=>console.error('WebUI',err.message.slice(0,120)))
 await board.goto('chrome://new-tab-page-third-party/')
 await board.waitForSelector('#board')
 if(!reference){await board.click('#krMenuToggle');await board.click('#krVpn');await ready()}
}
async function ready(){
 await board.waitForFunction(()=>!document.querySelector('#krNetwork footer button').disabled)
 const err=await board.locator('#krNetwork [role=alert]').innerText()
 assert(!err,'KRNet UI returned '+err)
}
async function status(wanted){
 await ready()
 assert.equal(await board.locator('#krVpn').textContent(),wanted)
}
async function closeContext(){
 if(context){await context.close();context=null}
}
async function request(direct,step){
 const p=await context.newPage()
 try{
  await p.goto('http://edge.kr.test:'+direct.port+'/probe-'+step,{timeout:15000})
  return (await p.locator('body').innerText()).trim()
 }catch(e){
  if(!/ERR_(PROXY_CONNECTION_FAILED|TUNNEL_CONNECTION_FAILED|CONNECTION_(CLOSED|RESET|REFUSED)|NO_SUPPORTED_PROXIES|EMPTY_RESPONSE)/.test(e.message))throw e
  return 'blocked'
 }finally{await p.close()}
}
async function portClosed(port){
 for(let i=0;i<60;i++){
  const client=net.connect(port,'127.0.0.1')
  try{await once(client,'connect');client.destroy()}catch{return true}
  await pause(150)
 }
 return false
}
async function persistedRoute(enabled){
 const started=Date.now()
 while(Date.now()-started<4000){
  let prefs
  try{prefs=JSON.parse(fs.readFileSync(path.join(profile,'Default/Preferences'),'utf8'))}
  catch(e){if(!['EBUSY','ENOENT','EPERM'].includes(e.code))throw e}
  if(prefs&&Boolean(prefs.proxy?.kr_enabled)===enabled&&
     (enabled?prefs.webrtc?.ip_handling_policy==='disable_non_proxied_udp':!prefs.webrtc?.ip_handling_policy)){
   console.log('Live profile persisted',enabled?'lock and WebRTC policy':'disconnection',Date.now()-started,'ms after UI status')
   return
  }
  await pause(75)
 }
 throw Error('Live profile did not persist KRNet switch within 4s')
}
async function corePort(){
 return board.evaluate(()=>new Promise((resolve,reject)=>{
  const prev=window.krNetworkReply
  const timeout=setTimeout(()=>{window.krNetworkReply=prev;reject(Error('no status'))},10000)
  window.krNetworkReply=(id,data)=>{
   if(id!==100000)return prev(id,data)
   window.krNetworkReply=prev;clearTimeout(timeout);resolve(data.port)
  }
  chrome.send('krNetwork',[100000,{op:'status'}])
 }))
}
;(async()=>{
 const direct=await fixture('direct'),upstream=await fixture('proxy')
 try{
  await launch(direct.port)
  assert.equal(await request(direct,'control'),'direct')
  await checkRtc(context,direct.port,'control',false)
  assert.equal(direct.hits.length,1)
  if(reference){console.log('Control request reached the local destination exactly once');return}
  await board.bringToFront()
  await board.fill('#krLabel','Loopback')
  await board.fill('#krLink','http://127.0.0.1:'+upstream.port)
  await board.click('#krNetwork form button:first-of-type')
  await ready()
  await board.locator('.kr-server input:checked').waitFor()
  await board.locator('#krNetwork select').selectOption('only')
  await board.fill('#krDomains','kr.test')
  await board.locator('#krNetwork footer .primary').click()
  await status('VPN •')
  await persistedRoute(true)
  const port=await corePort()
  assert(Number.isInteger(port)&&port>0)
  assert.equal(await request(direct,'protected'),'proxy')
  await checkRtc(context,direct.port,'protected',true)
  assert.equal(upstream.hits.length,1)
  assert.equal(direct.hits.length,1)
  console.log('Native UI protected request arrived only at upstream')
  await closeContext()
  assert(await portClosed(port))
  const stored=JSON.parse(fs.readFileSync(path.join(profile,'Default/Preferences'),'utf8'))
  assert.equal(stored.webrtc.ip_handling_policy,'disable_non_proxied_udp')
  assert.equal(stored.proxy.kr_enabled,true)
  await launch(direct.port)
  await status('VPN !')
  assert.equal(await request(direct,'restart'),'blocked')
  await checkRtc(context,direct.port,'restart',true)
  assert.equal(direct.hits.length,1)
  await board.bringToFront()
  await board.locator('#krNetwork footer .primary').click()
  await status('VPN •')
  await persistedRoute(true)
  assert.equal(await request(direct,'reconnect'),'proxy')
  const newPort=await corePort()
  const child=execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-File',path.resolve('vpn/find-test-core.ps1'),'-Profile',profile,'-Port',String(newPort)],{encoding:'utf8',windowsHide:true}).trim()
  assert(/^\d+$/.test(child))
  process.kill(Number(child))
  assert(await portClosed(newPort))
  assert.equal(await request(direct,'lost'),'blocked')
  await checkRtc(context,direct.port,'lost',true)
  assert.equal(direct.hits.length,1)
  await board.bringToFront()
  await board.locator('#krNetwork footer button').first().click()
  await status('VPN')
  await persistedRoute(false)
  assert.equal(await request(direct,'restored'),'direct')
  await checkRtc(context,direct.port,'restored',false)
  assert.equal(direct.hits.length,2)
  await closeContext()
  const final=JSON.parse(fs.readFileSync(path.join(profile,'Default/Preferences'),'utf8'))
  assert(!final.proxy?.kr_enabled)
  assert(!final.webrtc?.ip_handling_policy)
  console.log('Native UI restart lock, reconnect, child failure, explicit disconnect, clean prefs OK')
 }finally{await closeContext();direct.close();upstream.close()}
})().catch(e=>{console.error(e.stack.slice(0,540));process.exitCode=1})
