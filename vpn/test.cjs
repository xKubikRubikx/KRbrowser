const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),child=require('node:child_process')
const readline=require('node:readline'),net=require('node:net'),http=require('node:http'),crypto=require('node:crypto')
const {once}=require('node:events')
const dir=fs.mkdtempSync(path.resolve('work/vpn/test-'))
const binary=path.resolve('work/vpn/bin/KRNet.exe')
const password=crypto.randomUUID(),uuid=crypto.randomUUID()
function session(){
 const p=child.spawn(binary,[dir],{stdio:'pipe',windowsHide:true})
 const lines=readline.createInterface({input:p.stdout})[Symbol.asyncIterator]()
 let err=''
 p.stderr.on('data',d=>err+=d)
 return {
  p,async send(cmd){
   p.stdin.write(JSON.stringify(cmd)+'\n')
   let timer
   const next=await Promise.race([lines.next(),new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('timeout '+cmd.op)),30000))]).finally(()=>clearTimeout(timer))
   assert(!next.done,'Unexpected EOF '+cmd.op)
   assert(!next.value.includes(password)&&!next.value.includes(uuid)&&!err,'secret or diagnostic in output')
   return JSON.parse(next.value)
  },
  async close(kill=false){
   const exit=once(p,'exit')
   if(kill)p.kill();else p.stdin.end()
   const [code]=await exit
   if(!kill)assert.equal(code,0)
   assert.equal(err,'')
  }
 }
}
async function mock(label){
 const hits=[],open=new Set()
 const s=http.createServer((req,res)=>{hits.push(req.url);res.end(label)})
 s.on('connection',c=>{open.add(c);c.on('error',()=>{});c.on('close',()=>open.delete(c))})
 s.on('connect',(req,socket)=>{
   hits.push(req.url)
   socket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
   socket.once('data',()=>socket.end('HTTP/1.1 200 OK\r\nConnection: close\r\nContent-Length: '+label.length+'\r\n\r\n'+label))
 })
 s.listen(0,'127.0.0.1');await once(s,'listening')
 return {hits,port:s.address().port,close(){s.close();for(const c of open)c.destroy()}}
}
function request(port,host){
 return new Promise((resolve,reject)=>{
  const req=http.get({host:'127.0.0.1',port,path:'http://'+host+'/fixture',headers:{Host:host},agent:false,timeout:5000},res=>{
   let data='';res.on('data',d=>data+=d);res.on('end',()=>resolve({status:res.statusCode,data}))
  });req.on('timeout',()=>req.destroy(Error('timeout')));req.on('error',reject)
 })
}
async function closed(port){
 for(let i=0;i<30;i++){
  const socket=net.createConnection(port,'127.0.0.1')
  try{await once(socket,'connect');socket.destroy()}catch{return true}
  await new Promise(r=>setTimeout(r,150))
 }
 return false
}
;(async()=>{
 let client=session()
 const a=await mock('A'),b=await mock('B'),local=await mock('LOCAL')
 try{
 const pk=crypto.generateKeyPairSync('x25519').publicKey.export({format:'jwk'}).x
 const links={
   reality:'vless://'+uuid+'@127.0.0.1:443?security=reality&sni=example.org&fp=chrome&pbk='+pk+'&sid=1234&flow=xtls-rprx-vision&type=tcp',
   grpc:'vless://'+uuid+'@127.0.0.1:443?security=tls&sni=example.org&type=grpc&serviceName=demo',
   hy2:'hysteria2://'+password+'@127.0.0.1:443?sni=example.org&obfs=salamander&obfs-password='+password,
   trojan:'trojan://'+password+'@127.0.0.1:443?sni=example.org',
   ss:'ss://'+Buffer.from('aes-256-gcm:'+password).toString('base64url')+'@127.0.0.1:443',
   vmess:'vmess://'+Buffer.from(JSON.stringify({add:'127.0.0.1',id:uuid,port:443,tls:'tls',sni:'example.org'})).toString('base64'),
   socks:'socks5://user:'+password+'@127.0.0.1:1080',
   https:'https://127.0.0.1:443?sni=example.org',http:'http://127.0.0.1:8080'
 }
 for(let [kind,link] of Object.entries(links)){
  const reply=await client.send({op:'check',link})
  console.log('check',kind,reply.ok)
  assert(reply.ok,kind)
 }
 for(const link of [links.hy2+'&insecure=1',links.reality+'&security=none','happ://opaque','file:///bad','vless://'+uuid+'@localhost:443?security=none']){
  assert.equal((await client.send({op:'check',link})).ok,false)
 }
 const secret=await client.send({op:'put',label:'Проверка',link:links.hy2});assert(secret.id)
 const vault=fs.readFileSync(path.join(dir,'servers.krvault'))
 assert(!vault.includes(password)&&!vault.includes('hysteria2'))
 await client.close();client=session()
 assert.equal((await client.send({op:'list'})).servers[0].label,'Проверка')
 assert((await client.send({op:'put',id:secret.id,label:'Renamed'})).ok)
 assert((await client.send({op:'remove',id:secret.id})).ok)
 console.log('DPAPI reopen, rename and remove OK')
 const ids=[]
 for(const server of [a,b]){
  const r=await client.send({op:'put',label:'proxy'+server.port,link:'http://127.0.0.1:'+server.port})
  assert(r.id);ids.push(r.id)
 }
 const start=async (i,mode,domains=[])=>{
  const reply=await client.send({op:'start',ids:[ids[i]],mode,domains})
  assert(reply.ok,JSON.stringify(reply))
  return reply.port
 }
 const port=await start(0,'only',['kr.test'])
 assert.equal((await request(port,'edge.kr.test')).data,'A')
 assert.equal((await request(port,'127.0.0.1:'+local.port)).data,'LOCAL')
 assert.equal(a.hits.length,1)
 assert.equal(await start(1,'except',['.ru']),port)
 assert.equal((await request(port,'edge.kr.test')).data,'B')
 assert.equal((await client.send({op:'remove',id:ids[1]})).ok,false)
 console.log('Routed through local HTTP proxies, direct local fixture, switched on stable port',port)
 b.close()
 let failed=await request(port,'edge.kr.test').catch(()=>null)
 assert(!failed||failed.status>=400)
 assert.equal(local.hits.length,1)
 assert((await client.send({op:'stop'})).ok)
 assert(await closed(port))
 assert.equal(await start(0,'all'),port)
 assert.equal((await request(port,'edge.kr.test')).data,'A')
 const pool=await client.send({op:'start',ids:[ids[1],ids[0]],mode:'all',probe:'http://127.0.0.1:'+local.port+'/health'})
 assert(pool.ok)
 assert.equal(pool.port,port)
 let selected=false
 for(let i=0;i<20&&!selected;i++){
  await new Promise(r=>setTimeout(r,300))
  selected=(await request(port,'edge.kr.test').catch(()=>null))?.data==='A'
 }
 assert(selected,'No failover to remaining healthy node')
 assert(a.hits.some(h=>h.includes('127.0.0.1:'+local.port)),'Missing proxy health check')
 console.log('Two-node automatic pool selected live proxy when first was offline')
 const {chromium}=require('playwright-core')
 const binary=path.resolve(process.env.KR_NATIVE==='1'?'native/src/out/KR/chrome.exe':'app/core/chrome.exe')
 const browser=await chromium.launch({executablePath:binary,headless:true,chromiumSandbox:true,args:['--proxy-server=http://127.0.0.1:'+port,'--proxy-bypass-list=<-loopback>','--host-resolver-rules=MAP *.kr.test 127.0.0.1']})
 try{
  const page=await browser.newPage()
  const u='http://edge.kr.test:'+local.port
  const count=local.hits.length
  await page.goto(u+'/through-pool',{timeout:15000})
  assert.equal((await page.locator('body').innerText()).trim(),'A')
  assert.equal(local.hits.length,count)
  await client.close(true);client=null
  assert(await closed(port))
  const gone=await page.goto(u+'/closed-core',{timeout:10000}).then(r=>String(r?.status()),e=>e.message)
  assert.match(gone,/ERR_PROXY_CONNECTION_FAILED|ERR_CONNECTION_RESET|ERR_CONNECTION_CLOSED/)
  assert.equal(local.hits.length,count,'Unexpected direct connection after core shutdown')
  console.log('Chromium routed through pool; no direct hit after forced shutdown')
 }finally{await browser.close()}

 console.log('Proxy outage, stop and parent death OK')
 }finally{
  if(client&&client.p.exitCode===null)client.p.kill()
  a.close();b.close();local.close()
 }
})().catch(e=>{console.error(e.message,e.stack?.split('\n').slice(-2));process.exitCode=1})

