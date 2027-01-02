// KR Media Hunter 2.0. Runs only in a Chromium-owned isolated world, on demand.
// All network I/O uses the active document, CORS, credentials and browser proxy.
// Clean-room adaptive parallel HLS/DASH engine with retry/backoff, ordered assembly
// and disk-backed OPFS streaming sink (minimizing RAM on multi-GB streams).
(()=>{
 if(globalThis.__krStreams)return
 let job=null
 addEventListener("pagehide",()=>{if(job){job.controller.abort();job.cleanup?.();job=null}})
 const fail=code=>{throw new Error(code)}
 const need=(value,code='format')=>{if(!value)fail(code);return value}
 const sleep=(ms,sig)=>new Promise((res,rej)=>{
  if(sig.aborted)return rej(sig.reason||new DOMException('Aborted','AbortError'))
  const id=setTimeout(()=>{sig.removeEventListener('abort',onAbort);res()},ms)
  function onAbort(){clearTimeout(id);rej(sig.reason||new DOMException('Aborted','AbortError'))}
  sig.addEventListener('abort',onAbort,{once:true})
 })
 function safe(value,base,scope){
  const u=new URL(value,base)
  need(/^https?:$/.test(u.protocol)&&!u.username&&!u.password&&u.origin===scope,'origin')
  return u.href
 }
 const RETRYABLE_STATUS=new Set([408,425,429,500,502,503,504])
 const FATAL_CODES=new Set(['origin','large','protected','live','format'])

 async function getOnce(j,url,manifest=false){
  j.controller.signal.throwIfAborted()
  const range=typeof url==='object'?url:null
  const headers=range?{Range:'bytes='+range.from+'-'+range.to}:{}
  const response=await fetch(range?range.url:url,{
   headers,
   credentials:'include',
   redirect:'error',
   mode:'cors',
   signal:j.controller.signal,
   cache:'no-store',
   referrerPolicy:'strict-origin-when-cross-origin'
  })
  if(RETRYABLE_STATUS.has(response.status)){
   const ra=Number(response.headers.get('retry-after'))
   const err=new Error('retryable:'+response.status)
   err.retryable=true
   err.status=response.status
   err.retryAfterMs=Number.isFinite(ra)&&ra>=0?Math.min(ra*1000,15000):0
   throw err
  }
  if(range){
   const exact='bytes '+range.from+'-'+range.to+'/'
   need(response.status===206&&response.headers.get('content-range')?.startsWith(exact),'network')
   const content=await response.blob()
   need(content.size===range.to-range.from+1,'network')
   return content
  }
  need(response.status===200&&response.body,'network')
  if(!manifest)return response.blob()
  const reader=response.body.getReader()
  let text='',size=0
  const decoder=new TextDecoder('utf-8',{fatal:true})
  try{
   for(;;){
    const {done,value}=await reader.read()
    if(done)break
    size+=value.length
    need(size<=4194304,'large')
    text+=decoder.decode(value,{stream:true})
   }
   return text+decoder.decode()
  }finally{await reader.cancel().catch(()=>{})}
 }

 async function get(j,url,manifest=false){
  const maxAttempts=manifest?3:5
  const delays=[220,600,1400,2800,5200]
  for(let attempt=0;attempt<maxAttempts;attempt++){
   j.controller.signal.throwIfAborted()
   try{
    const res=await getOnce(j,url,manifest)
    if(!manifest&&res?.size){
     j.bytes+=res.size
     const dt=(performance.now()-j.startedAt)/1000
     if(dt>0.05)j.bps=Math.round(j.bytes/dt)
    }
    return res
   }catch(err){
    if(j.controller.signal.aborted||err?.name==='AbortError')throw err
    if(FATAL_CODES.has(err?.message))throw err
    const canRetry=err?.retryable||err?.name==='TypeError'
    if(!canRetry||attempt+1>=maxAttempts)fail('network')
    // Adaptive backoff & concurrency reduction on 429/5xx/network hiccups
    j.retries++
    if(j.concurrency>1)j.concurrency=Math.max(1,Math.floor(j.concurrency/2))
    const baseDelay=err.retryAfterMs>0?err.retryAfterMs:delays[Math.min(attempt,delays.length-1)]
    const jitter=Math.round(baseDelay*(0.15*Math.random()))
    await sleep(baseDelay+jitter,j.controller.signal)
   }
  }
  fail('network')
 }

 // Disk-backed streaming sink (OPFS) so multi-GB streams do not accumulate in RAM.
 // Falls back transparently to in-memory Blob chunks if OPFS is unavailable in origin.
 async function createSink(j,ext,audio){
  const mime=ext==='ts'?'video/mp2t':audio?'audio/mp4':'video/mp4'
  let dir=null,name='',writable=null,useOpfs=false
  const chunks=[]
  try{
   if(navigator.storage?.getDirectory){
    dir=await navigator.storage.getDirectory()
    name='kr-stream-'+j.token+'.'+ext
    const fh=await dir.getFileHandle(name,{create:true})
    writable=await fh.createWritable()
    useOpfs=true
    j.cleanup=()=>{
     writable?.abort().catch(()=>{})
     dir?.removeEntry(name).catch(()=>{})
    }
   }
  }catch{
   useOpfs=false;writable=null;dir=null;name=''
  }
  return {
   async write(piece){
    j.controller.signal.throwIfAborted()
    if(useOpfs&&writable){
     await writable.write(piece)
    }else{
     chunks.push(piece)
    }
   },
   async finalize(){
    j.controller.signal.throwIfAborted()
    if(useOpfs&&writable&&dir){
     await writable.close()
     writable=null
     const fh=await dir.getFileHandle(name)
     const file=await fh.getFile()
     const d=dir,n=name
     return {
      blob:new Blob([file],{type:mime}),
      dispose:()=>d.removeEntry(n).catch(()=>{})
     }
    }
    const blob=new Blob(chunks,{type:mime})
    chunks.length=0
    return {blob,dispose:()=>{}}
   },
   async abort(){
    chunks.length=0
    if(writable){await writable.abort().catch(()=>{});writable=null}
    if(dir&&name){await dir.removeEntry(name).catch(()=>{});name=''}
   }
  }
 }

 function bounded(url,expression,previous){
  if(!expression)return url
  const match=need(/^(\d+)(?:@(\d+))?$/.exec(expression))
  const from=match[2]!=null?Number(match[2]):previous?.url===url?previous.to+1:NaN
  const to=from+Number(match[1])-1
  need(Number.isSafeInteger(from)&&from>=0&&Number.isSafeInteger(to)&&to>=from)
  return {url,from,to}
 }
 function parseDashRange(url,spec){
  if(!spec)return url
  const m=need(/^(\d+)-(\d+)$/.exec(spec))
  const from=Number(m[1]),to=Number(m[2])
  need(Number.isSafeInteger(from)&&from>=0&&Number.isSafeInteger(to)&&to>=from)
  return {url,from,to}
 }

 function hls(text,base,scope){
  const rows=text.trim().split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
  need(rows.shift()==='#EXTM3U')
  need(!rows.some(s=>/^#EXT-X-(?:KEY|SESSION-KEY|SESSION-DATA|CONTENT-STEERING):/i.test(s)),'protected')
  need(!rows.some(s=>/^#EXT-X-(?:DISCONTINUITY|I-FRAMES-ONLY|GAP|SKIP|PART:)/i.test(s)))
  const variants=[],audioTracks=[],parts=[]
  let init='',duration=0,pending=false,range=''
  for(let i=0;i<rows.length;i++){
   const row=rows[i]
   if(row.startsWith('#EXT-X-MEDIA:')&&/TYPE=AUDIO/i.test(row)&&/URI="/i.test(row)){
    const uri=row.match(/URI="([^"]+)"/i)?.[1]
    const nm=row.match(/NAME="([^"]+)"/i)?.[1]||''
    const lang=row.match(/LANGUAGE="([^"]+)"/i)?.[1]||''
    if(uri){
     const tag=[nm,lang].filter(Boolean).join(' · ')
     audioTracks.push({url:safe(uri,base,scope),audio:true,label:'Audio'+(tag?' · '+tag:'')})
    }
   }else if(row.startsWith('#EXT-X-STREAM-INF:')){
    const raw=rows[++i]
    need(raw&&!raw.startsWith('#'))
    const res=row.match(/RESOLUTION=(\d+)x(\d+)/i)
    const rate=row.match(/\bBANDWIDTH=(\d+)/)
    const separate=/\bAUDIO="/.test(row)&&rows.some(v=>v.startsWith('#EXT-X-MEDIA:')&&v.includes('TYPE=AUDIO')&&v.includes('URI='))
    const label=(res?res[2]+'p':'HLS')+(rate?' · '+Math.round(+rate[1]/1000)+' kb/s':'')+(separate?' · video':'')
    variants.push({url:safe(raw,base,scope),label})
   }else if(row.startsWith('#EXT-X-MAP:')){
    need(!init&&!parts.length)
    const spec=row.match(/BYTERANGE="([^"]+)"/)?.[1]
    need(spec||!row.includes('BYTERANGE'))
    init=bounded(safe(need(row.match(/URI="([^"]+)"/))[1],base,scope),spec)
   }else if(row.startsWith('#EXT-X-BYTERANGE:')){
    need(!range)
    range=need(row.split(':')[1])
   }else if(row.startsWith('#EXTINF:')){
    const seconds=Number(row.slice(8).split(',')[0])
    need(!pending&&Number.isFinite(seconds)&&seconds>0)
    duration+=seconds;pending=true
   }else if(!row.startsWith('#')){
    need(pending)
    parts.push(bounded(safe(row,base,scope),range,parts.at(-1)));pending=false;range=''
   }
  }
  if(variants.length){
   for(const a of audioTracks)variants.push(a)
   need(!parts.length&&!init&&variants.length<=256,'large')
   return variants
  }
  need(rows.includes('#EXT-X-ENDLIST'),'live')
  need(parts.length&&!pending&&!range)
  return [{parts,init,ext:init?'mp4':'ts',label:(init?'MP4':'MPEG-TS')+' · '+Math.round(duration)+' s'}]
 }

 function duration(s){
  const m=(s||'').match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?$/)
  return m?(+m[1]||0)*3600+(+m[2]||0)*60+(+m[3]||0):0
 }
 function dash(text,base,scope){
  need(!/<!DOCTYPE|<!ENTITY/i.test(text))
  const doc=new DOMParser().parseFromString(text,'application/xml')
  const root=doc.documentElement
  need(root.localName==='MPD'&&!doc.querySelector('parsererror'))
  need(!doc.getElementsByTagNameNS('*','ContentProtection').length,'protected')
  need((root.getAttribute('type')||'static')==='static','live')
  const kids=(e,k)=>e?[...e.children].filter(n=>n.localName===k):[]
  const child=(e,k)=>kids(e,k)[0]
  const periods=kids(root,'Period')
  need(periods.length===1)
  const period=periods[0],choices=[]
  const seconds=duration(period.getAttribute('duration'))||duration(root.getAttribute('mediaPresentationDuration'))
  for(const group of kids(period,'AdaptationSet')){
   for(const rep of kids(group,'Representation')){
    const attr=k=>rep.getAttribute(k)||group.getAttribute(k)||''
    const mime=attr('mimeType')
    if(!['video/mp4','audio/mp4'].includes(mime))continue
    const audio=mime==='audio/mp4'
    let loc=base
    for(const node of [root,period,group,rep]){
     const su=child(node,'BaseURL')
     if(su)loc=safe(su.textContent.trim(),loc,scope)
    }
    const segments=child(rep,'SegmentList')||child(group,'SegmentList')
    const t=child(rep,'SegmentTemplate'),g=child(group,'SegmentTemplate')
    const parts=[]
    let init=''
    if(segments){
     const header=need(child(segments,'Initialization'))
     const su=header.getAttribute('sourceURL')
     const initUrl=su?safe(su,loc,scope):loc
     init=header.hasAttribute('range')?parseDashRange(initUrl,header.getAttribute('range')):initUrl
     for(const seg of kids(segments,'SegmentURL')){
      const mu=seg.getAttribute('media')
      const segUrl=mu?safe(mu,loc,scope):loc
      parts.push(seg.hasAttribute('mediaRange')?parseDashRange(segUrl,seg.getAttribute('mediaRange')):segUrl)
     }
    }else if(t||g){
     const spec=k=>t?.getAttribute(k)||g?.getAttribute(k)
     const id=rep.getAttribute('id')||''
     const replace=(raw,n,start)=>safe(need(raw).replace(/\$(RepresentationID|Bandwidth|Number|Time)(?:%0([1-9])d)?\$/g,(_,key,width)=>{
      const value={RepresentationID:id,Bandwidth:attr('bandwidth'),Number:n,Time:start}[key]
      return String(value).padStart(+width||0,'0')
     }),loc,scope)
     let n=Number(spec('startNumber')||1)
     need(Number.isSafeInteger(n)&&n>=0)
     const timescale=Number(spec('timescale')||1)
     need(Number.isFinite(timescale)&&timescale>0)
     init=replace(spec('initialization'),n,0)
     const timeline=child(t,'SegmentTimeline')||child(g,'SegmentTimeline')
     function add(start){
      need(parts.length<100000&&Number.isSafeInteger(start)&&start>=0,'large')
      parts.push(replace(spec('media'),n++,start))
     }
     if(timeline){
      let start=0
      for(const seg of kids(timeline,'S')){
       if(seg.hasAttribute('t'))start=Number(seg.getAttribute('t'))
       const d=Number(seg.getAttribute('d'))
       let r=Number(seg.getAttribute('r')||0)
       need(Number.isSafeInteger(d)&&d>0&&Number.isSafeInteger(r))
       if(r<0){
        const endTick=seconds>0?Math.ceil(seconds*timescale):start+d
        r=Math.max(0,Math.ceil((endTick-start)/d)-1)
       }
       for(let i=0;i<=r;i++){add(start);start+=d}
      }
     }else{
      const d=Number(spec('duration')),count=Math.ceil(seconds*timescale/d)
      need(d>0&&Number.isSafeInteger(count)&&count>0&&count<=100000)
      for(let i=0;i<count;i++)add(d*i)
     }
    }
    if(!parts.length)continue
    const size=Number(attr('height')),rate=Math.round(Number(attr('bandwidth'))/1000)
    choices.push({init,parts,ext:audio?'m4a':'mp4',audio,label:(audio?'Audio':size?size+'p · video':'Video')+(rate?' · '+rate+' kb/s':'')})
   }
  }
  need(choices.length)
  need(choices.length<=256,'large')
  const sound=choices.find(v=>v.audio)
  if(sound){
   for(const video of choices.filter(v=>!v.audio)){
    choices.push({video,sound,ext:'mp4',label:video.label.split(' · ')[0]+' + Audio'})
   }
  }
  return choices
 }

 async function parse(j,url){
  const text=await get(j,url,true)
  return j.kind==='HLS'?hls(text,url,j.origin):dash(text,url,j.origin)
 }

 // Remux two unencrypted, self-contained fragmented MP4 tracks.
 // Supports differing mvhd timescales by rescaling tkhd duration if non-zero;
 // packet PTS/DTS live in each track's own mdhd timescale + tfdt.
 const read32=(b,p)=>new DataView(b.buffer,b.byteOffset,b.length).getUint32(p)
 const put32=(b,p,n)=>new DataView(b.buffer,b.byteOffset,b.length).setUint32(p,n)
 function split(bytes,start=0){
  const boxes=[]
  for(let p=start;p<bytes.length;){
   need(p+8<=bytes.length)
   const size=read32(bytes,p)
   need(size>=8&&p+size<=bytes.length)
   const type=String.fromCharCode(...bytes.subarray(p+4,p+8))
   need(!['pssh','senc','saiz','saio','tenc','sinf','encv','enca'].includes(type),'protected')
   boxes.push({type,b:bytes.subarray(p,p+size)})
   p+=size
  }
  return boxes
 }
 function one(boxes,key){
  const matches=boxes.filter(x=>x.type===key)
  need(matches.length===1)
  return matches[0].b
 }
 function box(type,...parts){
  const out=new Uint8Array(parts.reduce((n,b)=>n+b.length,8))
  put32(out,0,out.length)
  out.set(new TextEncoder().encode(type),4)
  let p=8
  for(const part of parts){out.set(part,p);p+=part.length}
  return out
 }
 async function singleTrack(j,track,id){
  const source=await get(j,track.init)
  need(source.size<=16777216)
  const bytes=new Uint8Array(await source.arrayBuffer())
  need(!/pssh|sinf|tenc|encv|enca|senc/.test(new TextDecoder('latin1').decode(bytes)),'protected')
  const top=split(bytes),movie=split(one(top,'moov'),8)
  const mvhd=one(movie,'mvhd'),trak=one(movie,'trak')
  const children=split(trak,8),tkhd=one(children,'tkhd')
  need(tkhd[8]<=1&&mvhd[8]<=1&&!children.some(b=>b.type==='tref'))
  const mdia=split(one(children,'mdia'),8)
  const hdlr=one(mdia,'hdlr'),mdhd=one(mdia,'mdhd')
  need(String.fromCharCode(...hdlr.subarray(16,20))===(track.audio?'soun':'vide'))
  const trex=one(split(one(movie,'mvex'),8),'trex')
  const pos=tkhd[8]===0?20:28
  const oldId=read32(tkhd,pos)
  need(read32(trex,12)===oldId)
  put32(tkhd,pos,id);put32(trex,12,id)
  const timescale=read32(mdhd,mdhd[8]===0?20:28)
  need(timescale>0)
  return {id,oldId,mvhd,trak,tkhd,trex,timescale,movieScale:read32(mvhd,mvhd[8]===0?20:28),ftyp:one(top,'ftyp'),track}
 }
 async function parseFragment(j,t,file){
  need(file.size<=256*1024*1024,'large')
  const bytes=new Uint8Array(await file.arrayBuffer()),top=split(bytes)
  const moof=one(top,'moof'),mdat=one(top,'mdat')
  need(moof.byteOffset+moof.length===mdat.byteOffset)
  const children=split(moof,8),mfhd=one(children,'mfhd')
  const traf=split(one(children,'traf'),8)
  const tfhd=one(traf,'tfhd'),tfdt=one(traf,'tfdt'),flags=read32(tfhd,8)
  need((flags&0x20000)!==0&&!(flags&1)&&read32(tfhd,12)===t.oldId)
  need(traf.some(b=>b.type==='trun')&&tfdt[8]<=1)
  put32(tfhd,12,t.id)
  const ticks=tfdt[8]===0?read32(tfdt,12):read32(tfdt,12)*4294967296+read32(tfdt,16)
  need(Number.isSafeInteger(ticks))
  return {moof,mfhd,mdat:file.slice(mdat.byteOffset,mdat.byteOffset+mdat.length),time:ticks/t.timescale}
 }

 // Adaptive bounded-window parallel segment fetcher: fetches up to j.concurrency
 // segments simultaneously while invoking onOrdered(idx, result) strictly in order 0..N-1.
 async function fetchParallelOrdered(j,items,validateFn,onOrdered){
  const total=items.length
  if(!total)return
  const maxWindow=12
  let nextDispatch=0,nextCommit=0,inFlight=0,failed=null
  const ready=new Map()
  let flushing=false
  let resolveAll,rejectAll
  const donePromise=new Promise((res,rej)=>{resolveAll=res;rejectAll=rej})

  async function flush(){
   if(flushing||failed)return
   flushing=true
   try{
    while(ready.has(nextCommit)){
     const item=ready.get(nextCommit)
     ready.delete(nextCommit)
     await onOrdered(nextCommit,item)
     nextCommit++
     j.done++
    }
   }catch(e){
    failed=e
    j.controller.abort()
    rejectAll(e)
    return
   }finally{
    flushing=false
   }
   if(nextCommit===total&&!failed){resolveAll();return}
   pump()
  }

  function pump(){
   if(failed||j.controller.signal.aborted)return
   // Scale up from 4 -> 6 on longer clean streams with zero retries
   const target=j.retries===0&&total>=12&&j.done>=6?Math.min(6,j.maxConcurrency):j.concurrency
   while(!failed&&inFlight<target&&nextDispatch<total&&(nextDispatch-nextCommit)<maxWindow){
    const idx=nextDispatch++
    inFlight++
    get(j,items[idx]).then(async part=>{
     const validated=validateFn?await validateFn(part,idx):part
     ready.set(idx,validated)
     inFlight--
     flush()
    }).catch(e=>{
     inFlight--
     if(!failed){
      failed=e
      j.controller.abort()
      rejectAll(e)
     }
    })
   }
  }
  pump()
  return donePromise
 }

 async function combine(j,choice,sink){
  const [v,a]=await Promise.all([singleTrack(j,choice.video,1),singleTrack(j,choice.sound,2)])
  need(v.movieScale>0&&a.movieScale>0)
  // If audio track header specifies a non-zero duration in a different movie timescale, rescale it to v.movieScale
  if(v.movieScale!==a.movieScale){
   const dPos=a.tkhd[8]===0?28:36
   const aDur=a.tkhd[8]===0?read32(a.tkhd,dPos):read32(a.tkhd,dPos)*4294967296+read32(a.tkhd,dPos+4)
   if(aDur>0&&aDur!==0xFFFFFFFF){
    const scaled=Math.round(aDur*(v.movieScale/a.movieScale))
    if(a.tkhd[8]===0)put32(a.tkhd,dPos,scaled>>>0)
    else{put32(a.tkhd,dPos,Math.floor(scaled/4294967296));put32(a.tkhd,dPos+4,scaled>>>0)}
   }
  }
  put32(v.mvhd,v.mvhd.length-4,3)
  const movie=box('moov',v.mvhd,v.trak,a.trak,box('mvex',v.trex,a.trex))
  await sink.write(v.ftyp)
  await sink.write(movie)

  // Prefetch both tracks in parallel with bounded concurrency, interleaving strictly by PTS
  j.total=v.track.parts.length+a.track.parts.length
  const vList=new Array(v.track.parts.length)
  const aList=new Array(a.track.parts.length)
  let vi=0,ai=0,seq=0
  const tasks=[]
  const maxLen=Math.max(v.track.parts.length,a.track.parts.length)
  for(let i=0;i<maxLen;i++){
   if(i<v.track.parts.length)tasks.push({isV:true,idx:i,url:v.track.parts[i]})
   if(i<a.track.parts.length)tasks.push({isV:false,idx:i,url:a.track.parts[i]})
  }
  let nextTask=0,inFlight=0,failed=null,flushing=false
  let resolveAll,rejectAll
  const donePromise=new Promise((res,rej)=>{resolveAll=res;rejectAll=rej})

  async function drainInterleaved(){
   if(flushing||failed)return
   flushing=true
   try{
    for(;;){
     const vDone=vi>=vList.length,aDone=ai>=aList.length
     if(vDone&&aDone)break
     if(!vDone&&!vList[vi])break
     if(!aDone&&!aList[ai])break
     const takeV=!vDone&&(aDone||vList[vi].time<=aList[ai].time)
     const item=takeV?vList[vi]:aList[ai]
     if(takeV)vList[vi++]=null;else aList[ai++]=null
     put32(item.mfhd,12,++seq)
     await sink.write(new Blob([item.moof]))
     await sink.write(item.mdat)
     j.done++
    }
   }catch(e){
    failed=e;j.controller.abort();rejectAll(e);return
   }finally{
    flushing=false
   }
   if(vi>=vList.length&&ai>=aList.length&&!failed){resolveAll();return}
   pump()
  }

  function pump(){
   if(failed||j.controller.signal.aborted)return
   const target=Math.min(j.concurrency,6)
   while(!failed&&inFlight<target&&nextTask<tasks.length){
    const t=tasks[nextTask]
    const head=t.isV?vi:ai
    if(t.idx-head>=8)break
    nextTask++
    inFlight++
    get(j,t.url).then(blob=>parseFragment(j,t.isV?v:a,blob)).then(frag=>{
     if(t.isV)vList[t.idx]=frag;else aList[t.idx]=frag
     inFlight--
     drainInterleaved()
    }).catch(e=>{
     inFlight--
     if(!failed){failed=e;j.controller.abort();rejectAll(e)}
    })
   }
  }
  pump()
  return donePromise
 }

 async function plain(j,choice,sink){
  if(choice.init){
   const head=await get(j,choice.init)
   need(head.size<=16777216&&head.size>=12)
   const boxes=new TextDecoder('latin1').decode(await head.arrayBuffer())
   need(boxes.slice(4,8)==='ftyp'&&boxes.includes('moov'))
   need(!/pssh|sinf|tenc|encv|enca|senc/.test(boxes),'protected')
   await sink.write(head)
  }
  j.total=choice.parts.length
  await fetchParallelOrdered(j,choice.parts,async part=>{
   const prefix=new Uint8Array(await part.slice(0,384).arrayBuffer())
   if(choice.ext==='ts'){
    need(prefix[0]===0x47&&prefix[188]===0x47&&prefix[376]===0x47)
   }else{
    const tag=new TextDecoder('latin1').decode(prefix)
    need(['styp','sidx','moof','emsg','prft','free'].includes(tag.slice(4,8)))
    need(!/pssh|senc/.test(tag),'protected')
   }
   return part
  },async (_idx,part)=>{
   await sink.write(part)
  })
 }

 async function save(j,index){
  let choice=need(j.choices[index])
  if(choice.url){
   const wasAudio=!!choice.audio
   const stream=await parse(j,choice.url)
   need(stream.length===1&&!stream[0].url)
   choice=stream[0]
   if(wasAudio){choice.audio=true;if(choice.ext==='mp4')choice.ext='m4a'}
  }
  j.startedAt=performance.now()
  j.bytes=0;j.bps=0
  const sink=await createSink(j,choice.ext,choice.audio)
  try{
   if(choice.video)await combine(j,choice,sink)
   else await plain(j,choice,sink)
   const out=await sink.finalize()
   j.cleanup=null
   deliver(j,choice,out.blob,out.dispose)
  }catch(e){
   await sink.abort()
   throw e
  }
 }

 function deliver(j,choice,file,dispose){
  j.controller.signal.throwIfAborted()
  const link=document.createElement('a')
  link.href=URL.createObjectURL(file)
  link.download='KR-video-'+Date.now()+'.'+choice.ext
  link.click()
  setTimeout(()=>{URL.revokeObjectURL(link.href);dispose?.()},120000)
  j.state='sent'
 }
 function run(j,promise){
  promise.catch(err=>{
   if(j.controller.signal.aborted)return
   j.state=FATAL_CODES.has(err?.message)?err.message:'network'
  })
 }
 globalThis.__krStreams=(cmd,token,url,kind,index)=>{
  if(cmd==='open'){
   if(job){job.controller.abort();job.cleanup?.()}
   const j=job={
    token,kind,origin:new URL(url).origin,controller:new AbortController(),
    done:0,total:0,bytes:0,bps:0,retries:0,startedAt:performance.now(),
    concurrency:4,maxConcurrency:6,state:'loading',cleanup:null
   }
   run(j,parse(j,url).then(choices=>{j.choices=choices;j.state='ready'}))
  }
  if(!job||job.token!==token)return {state:'expired'}
  if(cmd==='cancel'){job.controller.abort();job.cleanup?.();job=null;return {state:'cancelled'}}
  if(cmd==='save'&&job.state==='ready'){
   job.state='saving'
   run(job,save(job,index))
  }
  return {
   state:job.state,
   done:job.done,
   total:job.total,
   bps:job.bps||0,
   retries:job.retries||0,
   labels:job.state==='ready'?job.choices.map(v=>v.label):[]
  }
 }
})()
