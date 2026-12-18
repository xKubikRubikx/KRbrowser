// Run from the project root. No credentials from a real profile are used.
const {chromium}=require('playwright-core')
const fs=require('node:fs'),path=require('node:path'),http=require('node:http')
const {createHash,randomUUID}=require('node:crypto'),assert=require('node:assert/strict')
const invokeUI=require('node:util').promisify(require('node:child_process').execFile)
const sha=data=>createHash('sha256').update(data).digest('hex')
const reference=process.argv.includes('--reference')
const exe=path.resolve(reference?'app/core/chrome.exe':'native/src/out/KR/chrome.exe')
const run=fs.mkdtempSync(path.resolve('work/media-')),profile=path.join(run,'profile')
const sample=fs.readFileSync('work/sample.mp4'),session=randomUUID()
const name='KR-media-'+randomUUID(),hits={denied:0,full:0,range:0}
const server=http.createServer((req,res)=>{
 res.setHeader('Cache-Control','no-store')
 if(req.url==='/login'&&req.method==='POST'){
  res.setHeader('Set-Cookie','fixture='+session+'; HttpOnly; SameSite=Lax; Path=/')
  res.writeHead(303,{Location:'/watch'});return res.end()
 }
 if(req.url==='/clip.mp4'){
  if(req.headers.cookie!=='fixture='+session){
   hits.denied++;res.writeHead(401,{'Content-Type':'video/mp4'});return res.end('Unauthorized')
  }
  const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'')
  let start=0,end=sample.length-1
  if(range){
   start=Number(range[1]);if(range[2])end=Math.min(end,Number(range[2]))
   if(start>end){res.writeHead(416);return res.end()}
   res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+sample.length);hits.range++
  }else hits.full++
  res.writeHead(range?206:200,{'Content-Length':end-start+1,'Content-Type':'video/mp4','Accept-Ranges':'bytes'})
  return res.end(sample.subarray(start,end+1))
 }
 res.setHeader('Content-Type','text/html; charset=utf-8')
 res.end('<title>'+name+'</title><form method="post" action="/login"><button>Sign in</button></form><a href="/clip.mp4" download>Save MP4</a>')
})
function nativeAction(action){
 return invokeUI('pwsh.exe',['-NoProfile','-NonInteractive','-File',path.resolve('native/media-uia.ps1'),'-Action',action,'-Profile',profile,'-WindowTitle',name,...(reference?['-Reference']:[])],{windowsHide:true,timeout:30000,encoding:'utf8'})
}
;(async()=>{
 assert(fs.existsSync(exe),'Missing binary: '+exe)
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const origin='http://127.0.0.1:'+server.address().port
 const options={executablePath:exe,chromiumSandbox:true,headless:false,acceptDownloads:true,downloadsPath:run,ignoreDefaultArgs:true,args:['--remote-debugging-pipe','--no-default-browser-check','--no-first-run','--user-data-dir='+profile,'--force-renderer-accessibility','--lang=ru']}
 const c=await chromium.launchPersistentContext(profile,options)
 try{
  const p=c.pages()[0]||await c.waitForEvent('page',{timeout:15000})
  p.setDefaultTimeout(45000)
  await p.goto(origin)
  await p.bringToFront()
  assert.equal(await p.evaluate(async()=>(await fetch('/clip.mp4')).status),401)
  await nativeAction('absent')
  await Promise.all([p.waitForURL(origin+'/watch'),p.click('button')])
  assert.equal(await p.evaluate(()=>document.cookie),'')
  const observed=await p.evaluate(async()=>{
   const partial=await fetch('/clip.mp4',{headers:{Range:'bytes=0-511'}})
   const len=(await partial.arrayBuffer()).byteLength
   const one=await fetch('/clip.mp4'),two=await fetch('/clip.mp4')
   return [partial.status,len,one.status,(await one.arrayBuffer()).byteLength,(await two.arrayBuffer()).byteLength]
  })
  assert.deepEqual(observed,[206,512,200,sample.length,sample.length])
  const before=hits.full+hits.range
  const pending=p.waitForEvent('download',{timeout:45000})
  pending.catch(()=>{})
  if(reference)await p.click('a')
  else {await p.bringToFront();await nativeAction('download')}
  const file=await pending
  const downloaded=fs.readFileSync(await file.path())
  assert.equal(sha(downloaded),sha(sample))
  assert(hits.full+hits.range>before)
  assert.equal(hits.denied,1)
  await p.goto(origin+'/empty')
  await nativeAction('absent')
  console.log(JSON.stringify({mode:reference?'reference download link':'KR Views Media Hunter',sha256:sha(downloaded),bytes:downloaded.length,hits}))
 }finally{await c.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())

