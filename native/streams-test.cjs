const path=require('node:path'),fs=require('node:fs'),http=require('node:http'),crypto=require('node:crypto')
const assert=require('node:assert/strict'),{once}=require('node:events'),{chromium}=require('playwright-core')
const run=require('node:util').promisify(require('node:child_process').execFile)
const dir=path.resolve('work/streams'),profile=fs.mkdtempSync(path.resolve('work/stream-browser-'))
const source=fs.readFileSync('native/streams.js','utf8')
const marker='KR-stream-'+crypto.randomUUID().replaceAll('-','').slice(0,10),key=crypto.randomUUID()
const hls='#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=512000,RESOLUTION=320x180\nmain.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=280000,RESOLUTION=160x90\nlow.m3u8\n'
const files=Object.fromEntries(fs.readdirSync(dir).filter(f=>/^[\w.-]+\.(ts|m4s|m3u8|mpd)$/.test(f)).map(f=>[f,fs.readFileSync(path.join(dir,f))]))
files['master.m3u8']=hls
const tsNames=['chunk0.ts','chunk1.ts','chunk2.ts']
files['all.ts']=Buffer.concat(tsNames.map(name=>files[name]))
files['range.m3u8']='#EXTM3U\n'+tsNames.map((name,i)=>'#EXTINF:1,\n#EXT-X-BYTERANGE:'+files[name].length+(i===0?'@0':'')+'\nall.ts\n').join('')+'#EXT-X-ENDLIST'
files['protected.m3u8']='#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="key"\n#EXTINF:1,\nchunk0.ts\n#EXT-X-ENDLIST'
files['protected.mpd']=files['video.mpd'].toString().replace('<Period','<ContentProtection/><Period')
files['live.m3u8']=files['main.m3u8'].toString().replace('#EXT-X-ENDLIST','')
files['foreign.m3u8']='#EXTM3U\n#EXTINF:1,\nhttps://invalid.example/out.ts\n#EXT-X-ENDLIST'
files['slow.m3u8']='#EXTM3U\n#EXTINF:1,\nslow.ts\n#EXT-X-ENDLIST'
let interrupted=false,waiting=false,downloads=0
let segments=0,denied=0
const server=http.createServer((req,res)=>{
 res.setHeader('Cache-Control','no-store')
 const f=req.url.slice(1)
 if(!f){
  res.writeHead(200,{'Content-Type':'text/html','Set-Cookie':'sid='+key+'; HttpOnly; SameSite=Lax; Path=/'})
  return res.end('<title>'+marker+'</title><p>KR fixture</p>')
 }
 if(req.headers.cookie!=='sid='+key){denied++;res.writeHead(401);return res.end()}
 if(f==='slow.ts'){
  waiting=true
  res.writeHead(200,{'Content-Type':'video/mp2t'})
  res.write(files['chunk0.ts'].subarray(0,188))
  res.on('close',()=>{interrupted=!res.writableEnded})
  return
 }
 if(!Object.hasOwn(files,f)){res.writeHead(404);return res.end()}
 if(/\.(ts|m4s)$/.test(f))segments++
 res.setHeader('Content-Type',f.endsWith('.mpd')?'application/dash+xml':f.endsWith('.m3u8')?'application/vnd.apple.mpegurl':'application/octet-stream')
 if(f==='all.ts'){
  const m=/^bytes=(\d+)-(\d+)$/.exec(req.headers.range||'')
  if(!m){res.writeHead(416);return res.end()}
  res.writeHead(206,{'Content-Range':'bytes '+m[1]+'-'+m[2]+'/'+files[f].length})
  return res.end(files[f].subarray(+m[1],+m[2]+1))
 }
 res.end(files[f])
})
const internal=process.argv.includes('--native')
let context
async function packets(file,stream){
 const {stdout}=await run('ffprobe.exe',['-v','error','-select_streams',stream,'-show_packets','-show_data_hash','sha256','-show_entries','packet=pts,dts,data_hash','-of','json',file],{windowsHide:true})
 const {packets}=JSON.parse(stdout)
 assert(packets.length>20)
 assert(packets.every(p=>p.data_hash))
 return packets
}
async function content(file,expected,kind){
 if(kind==='mix'){
  for(const [n,stream] of [[0,'v:0'],[1,'a:0']]){
   const ref=path.join(profile,'source-'+n+'.mp4')
   fs.writeFileSync(ref,expected[n])
   const actual=await packets(await file.path(),stream)
   assert.deepEqual(actual,await packets(ref,stream))
   console.log('Merged',stream,actual.length,'packet hashes and timestamps match')
  }
  return
 }
 const bytes=fs.readFileSync(await file.path())
 assert.deepEqual(crypto.createHash('sha256').update(bytes).digest('hex'),crypto.createHash('sha256').update(expected).digest('hex'))
 const {stdout}=await run('ffprobe.exe',['-v','error','-show_entries','stream=codec_type,width,height:format=duration','-of','json',await file.path()],{windowsHide:true})
 const info=JSON.parse(stdout)
 assert(info.streams.some(s=>kind==='audio'?s.codec_type==='audio':s.height===(kind==='range'?180:kind)))
 assert(Math.abs(Number(info.format.duration)-3)<0.2)
 console.log('Byte-identical',kind,bytes.length,'bytes',info.format.duration,'s')
}
;(async()=>{
 server.listen(0,'127.0.0.1');await once(server,'listening')
 const origin='http://127.0.0.1:'+server.address().port+'/'
 context=await chromium.launchPersistentContext(profile,{executablePath:path.resolve(internal?'native/src/out/KR/chrome.exe':(process.env.KR_STREAM_CONTROL||'native/src/out/KR/chrome.exe')),chromiumSandbox:true,ignoreDefaultArgs:true,headless:!internal,acceptDownloads:true,downloadsPath:path.join(profile,'Downloads'),args:[
 ...(!internal?['--headless=new']:[]),'--user-data-dir='+profile,'--remote-debugging-pipe','--lang=ru','--no-first-run','--no-default-browser-check','--force-renderer-accessibility'
 ]})
 const p=context.pages()[0]||await context.waitForEvent('page')
 p.on('download',()=>downloads++)
 const cdp=await context.newCDPSession(p)
 await cdp.send('Page.enable')
 const names=i=>['init-stream'+i+'.m4s',...Array.from({length:3},(_,n)=>'chunk-stream'+i+'-0000'+(n+1)+'.m4s')]
 const cases=[
 ['master.m3u8',1,['low0.ts','low1.ts','low2.ts'],90],
 ['master.m3u8',0,['chunk0.ts','chunk1.ts','chunk2.ts'],180],
 ['range.m3u8',0,tsNames,'range'],['video.mpd',0,names(0),180],['video.mpd',1,names(1),'audio'],
 ['video.mpd',2,[...names(0),...names(1)],'mix'],['protected.m3u8',0,[],'protected'],['protected.mpd',0,[],'protected'],['live.m3u8',0,[],'live'],['foreign.m3u8',0,[],'origin'],['slow.m3u8',0,[],'cancel']
 ]
 const subset=process.argv.find(x=>x.startsWith('--only='))?.slice(7).split(',')
 const chosen=cases.filter(([, , ,kind])=>!subset||subset.includes(String(kind)))
 assert(chosen.length>0)
 for(const [name,index,parts,kind] of chosen){
  console.log('Checking',name,kind)
  await p.goto(origin)
  if(internal){await p.bringToFront();await p.locator('p').click({timeout:4000});await p.waitForTimeout(700)}
  assert.equal(await p.evaluate(()=>document.cookie),'')
  const status=await p.evaluate(async name=>(await fetch(name)).status,name)
  assert.equal(status,200)
  const before=segments,priorDownloads=downloads
  const download=parts.length?p.waitForEvent('download',{timeout:35000}):null
  download?.catch(()=>{})
  if(internal){
   const result=await run('pwsh.exe',['-NoProfile','-File',path.resolve('native/streams-uia.ps1'),'-Profile',profile,'-Marker',marker,'-Kind',String(kind),'-Index',String(index),'-Format',name.endsWith('.mpd')?'DASH':'HLS'],{windowsHide:true,timeout:30000})
   console.log(result.stdout.trim())
  }else{
   const {frameTree}=await cdp.send('Page.getFrameTree')
   const {executionContextId:contextId}=await cdp.send('Page.createIsolatedWorld',{frameId:frameTree.frame.id,worldName:'KR fixture'})
   const evaluate=async expression=>{
    const r=await cdp.send('Runtime.evaluate',{expression,contextId,returnByValue:true})
    if(r.exceptionDetails)throw Error(r.exceptionDetails.text)
    return r.result.value
   }
   await evaluate(source)
   const invoke=cmd=>evaluate('globalThis.__krStreams(...'+JSON.stringify([cmd,marker,origin+name,name.endsWith('.mpd')?'DASH':'HLS',index])+')')
   async function get(cmd){
    let state=await invoke(cmd)
    for(let i=0;i<100&&['loading','saving'].includes(state.state);i++){await p.waitForTimeout(70);state=await invoke('status')}
    return state
   }
   const opened=await get('open')
   assert.equal(opened.state,parts.length||kind==='cancel'?'ready':kind,name+' status '+opened.state)
   if(kind==='cancel'){
    await invoke('save')
    for(let i=0;i<50&&!waiting;i++)await p.waitForTimeout(50)
    assert.equal((await invoke('cancel')).state,'cancelled')
   }else if(parts.length){
    assert.equal(opened.labels.length,name.endsWith(".mpd")?3:kind==='range'?1:2)
    assert.equal((await get('save')).state,'sent')
   }else console.log('Stopped',kind)
  }
  if(download)await content(await download,kind==='mix'?[0,1].map(i=>Buffer.concat(names(i).map(f=>files[f]))):Buffer.concat(parts.map(f=>files[f])),kind)
  if(kind==='cancel'){
   for(let i=0;i<60&&!interrupted;i++)await p.waitForTimeout(50)
   assert(waiting&&interrupted,'Cancellation did not close response')
   console.log('In-flight request aborted')
  }
  assert.equal(downloads-priorDownloads,parts.length?1:0)
  assert.equal(segments-before,parts.length)
  if(internal){await p.locator('p').click({timeout:4000});await p.waitForTimeout(450)}
 }
 assert.equal(denied,0)
 console.log('Authenticated stream cases OK:',chosen.length,internal?'Views':'isolated script')
})().catch(e=>{console.error(e.stack.slice(0,1500),'segment requests',segments);process.exitCode=1}).finally(async()=>{if(context)await context.close();server.close()})
