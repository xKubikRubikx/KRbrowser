// KR Media Hunter. Runs only in a Chromium-owned isolated world, on demand.
// All network I/O uses the active document, CORS, credentials and browser proxy.
(()=>{
 if(globalThis.__krStreams)return
 let job=null
 addEventListener("pagehide",()=>{job?.controller.abort();job=null})
 const fail=code=>{throw new Error(code)}
 const need=(value,code='format')=>{if(!value)fail(code);return value}
 function safe(value,base,scope){
  const u=new URL(value,base)
  need(/^https?:$/.test(u.protocol)&&!u.username&&!u.password&&u.origin===scope,'origin')
  return u.href
 }
 async function get(j,url,manifest=false){
  j.controller.signal.throwIfAborted()
  const range=typeof url==='object'?url:null
  const headers=range?{Range:'bytes='+range.from+'-'+range.to}:{}
  const response=await fetch(range?range.url:url,{headers,credentials:'include',redirect:'error',mode:'cors',signal:j.controller.signal,cache:'no-store',referrerPolicy:'strict-origin-when-cross-origin'})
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
 function bounded(url,expression,previous){
  if(!expression)return url
  const match=need(/^(\d+)(?:@(\d+))?$/.exec(expression))
  const from=match[2]!=null?Number(match[2]):previous?.url===url?previous.to+1:NaN
  const to=from+Number(match[1])-1
  need(Number.isSafeInteger(from)&&from>=0&&Number.isSafeInteger(to)&&to>=from)
  return {url,from,to}
 }
 function hls(text,base,scope){
  const rows=text.trim().split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
  need(rows.shift()==='#EXTM3U')
  need(!rows.some(s=>/^#EXT-X-(?:KEY|SESSION-KEY|SESSION-DATA|CONTENT-STEERING):/i.test(s)),'protected')
  need(!rows.some(s=>/^#EXT-X-(?:DISCONTINUITY|I-FRAMES-ONLY|GAP|SKIP|PART:)/i.test(s)))
  const variants=[],parts=[]
  let init='',duration=0,pending=false,range=''
  for(let i=0;i<rows.length;i++){
   const row=rows[i]
   if(row.startsWith('#EXT-X-STREAM-INF:')){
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
  if(variants.length){need(!parts.length&&!init&&variants.length<=256,'large');return variants}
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
     need(!header.hasAttribute('range'))
     init=safe(need(header.getAttribute('sourceURL')),loc,scope)
     for(const seg of kids(segments,'SegmentURL')){
      need(!seg.hasAttribute('mediaRange'))
      parts.push(safe(need(seg.getAttribute('media')),loc,scope))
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
       const d=Number(seg.getAttribute('d')),r=Number(seg.getAttribute('r')||0)
       need(Number.isSafeInteger(d)&&d>0&&Number.isSafeInteger(r)&&r>=0)
       for(let i=0;i<=r;i++){add(start);start+=d}
      }
     }else{
      const d=Number(spec('duration')),count=Math.ceil(seconds*Number(spec('timescale')||1)/d)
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
 // Remux two unencrypted, self-contained fragmented MP4 tracks. Require
 // moof-relative addressing so no media offsets depend on file position.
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
  return {id,oldId,mvhd,trak,trex,timescale,movieScale:read32(mvhd,mvhd[8]===0?20:28),ftyp:one(top,'ftyp'),track,next:0}
 }
 async function fragment(j,t){
  if(t.next===t.track.parts.length)return null
  const file=await get(j,t.track.parts[t.next++])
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
 async function combine(j,choice){
  const v=await singleTrack(j,choice.video,1),a=await singleTrack(j,choice.sound,2)
  need(v.movieScale===a.movieScale&&v.movieScale>0)
  put32(v.mvhd,v.mvhd.length-4,3)
  const movie=box('moov',v.mvhd,v.trak,a.trak,box('mvex',v.trex,a.trex))
  const buffers=[v.ftyp,movie]
  j.total=v.track.parts.length+a.track.parts.length
  let video=await fragment(j,v),audio=await fragment(j,a)
  while(video||audio){
   const first=video&&(!audio||video.time<=audio.time)
   const item=first?video:audio
   put32(item.mfhd,12,++j.done)
   buffers.push(new Blob([item.moof]),item.mdat)
   if(first)video=await fragment(j,v);else audio=await fragment(j,a)
  }
  return buffers
 }

 async function save(j,index){
  let choice=need(j.choices[index])
  if(choice.url){
   const stream=await parse(j,choice.url)
   need(stream.length===1&&!stream[0].url)
   choice=stream[0]
  }
  const buffers=choice.video?await combine(j,choice):await plain(j,choice)
  return deliver(j,choice,buffers)
 }
 async function plain(j,choice){
  const buffers=[]
  if(choice.init){
   const head=await get(j,choice.init)
   need(head.size<=16777216&&head.size>=12)
   const boxes=new TextDecoder('latin1').decode(await head.arrayBuffer())
   need(boxes.slice(4,8)==='ftyp'&&boxes.includes('moov'))
   need(!/pssh|sinf|tenc|encv|enca|senc/.test(boxes),'protected')
   buffers.push(head)
  }
  j.total=choice.parts.length
  for(const url of choice.parts){
   const part=await get(j,url)
   const prefix=new Uint8Array(await part.slice(0,384).arrayBuffer())
   if(choice.ext==='ts'){
    need(prefix[0]===0x47&&prefix[188]===0x47&&prefix[376]===0x47)
   }else{
    const tag=new TextDecoder('latin1').decode(prefix)
    need(['styp','sidx','moof','emsg','prft','free'].includes(tag.slice(4,8)))
    need(!/pssh|senc/.test(tag),'protected')
   }
   buffers.push(part);j.done++
  }
  return buffers
 }
 function deliver(j,choice,buffers){
  j.controller.signal.throwIfAborted()
  const file=new Blob(buffers,{type:choice.ext==='ts'?'video/mp2t':choice.audio?'audio/mp4':'video/mp4'})
  const link=document.createElement('a')
  link.href=URL.createObjectURL(file)
  link.download='KR-video-'+Date.now()+'.'+choice.ext
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),120000)
  j.state='sent'
 }
 function run(j,promise){
  promise.catch(err=>{
   j.state=['origin','large','protected','live','format'].includes(err.message)?err.message:'network'
  })
 }
 globalThis.__krStreams=(cmd,token,url,kind,index)=>{
  if(cmd==='open'){
   job?.controller.abort()
   const j=job={token,kind,origin:new URL(url).origin,controller:new AbortController(),done:0,total:0,state:'loading'}
   run(j,parse(j,url).then(choices=>{j.choices=choices;j.state='ready'}))
  }
  if(!job||job.token!==token)return {state:'expired'}
  if(cmd==='cancel'){job.controller.abort();job=null;return {state:'cancelled'}}
  if(cmd==='save'&&job.state==='ready'){
   job.state='saving'
   run(job,save(job,index))
  }
  return {state:job.state,done:job.done,total:job.total,labels:job.state==='ready'?job.choices.map(v=>v.label):[]}
 }
})()
