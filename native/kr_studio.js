// KRbrowser 4.2 · KR Media Studio (#kr-studio)
// Local Audio & Video Trimmer / Converter (100% Trusted Types CSP safe, zero innerHTML)
;(()=>{
 let mounted=false
 function mountStudio(){
  document.documentElement.classList.add('kr-studio-mode')
  if(mounted)return
  mounted=true
 const isEn=document.documentElement.lang==='en'
 const t=(ru,en)=>isEn?en:ru

 // chrome.send bridge
 const pending=new Map()
 let seq=800000
 const prevReply=window.krNetworkReply
 window.krNetworkReply=(tok,res)=>{
  const fn=pending.get(tok)
  if(fn){pending.delete(tok);fn(res);return}
  if(typeof prevReply==='function')prevReply(tok,res)
 }
 function send(cmd,timeoutMs=600000){
  return new Promise(resolve=>{
   if(typeof window.chrome?.send!=='function')return resolve({ok:false,error:'bridge-unavailable'})
   const id=++seq
   const timer=setTimeout(()=>{pending.delete(id);resolve({ok:false,error:t('Превышено время ожидания','Operation timed out')})},timeoutMs)
   pending.set(id,r=>{clearTimeout(timer);resolve(r||{ok:false})})
   try{window.chrome.send('krNetwork',[id,cmd])}catch{clearTimeout(timer);pending.delete(id);resolve({ok:false})}
  })
 }

 function mk(tag,cls,parent){
  const e=document.createElement(tag)
  if(cls)e.className=cls
  if(parent)parent.appendChild(e)
  return e
 }
 function mkSvg(shapes){
  const ns='http://www.w3.org/2000/svg'
  const s=document.createElementNS(ns,'svg')
  s.setAttribute('viewBox','0 0 24 24')
  s.setAttribute('aria-hidden','true')
  for(const [tag,attrs] of shapes){
   const n=document.createElementNS(ns,tag)
   for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v))
   s.appendChild(n)
  }
  return s
 }
 function fmtTime(sec){
  sec=Math.max(0,Number(sec)||0)
  const h=Math.floor(sec/3600)
  const m=Math.floor((sec%3600)/60)
  const s=(sec%60)
  const sStr=s.toFixed(1).padStart(4,'0')
  if(h>0)return `${h}:${String(m).padStart(2,'0')}:${sStr}`
  return `${String(m).padStart(2,'0')}:${sStr}`
 }
 function parseTime(str){
  const s=String(str||'').trim().replace(',','.')
  if(!s)return NaN
  const parts=s.split(':').map(Number)
  if(parts.some(x=>!Number.isFinite(x)||x<0))return NaN
  if(parts.length===1)return parts[0]
  if(parts.length===2)return parts[0]*60+parts[1]
  if(parts.length===3)return parts[0]*3600+parts[1]*60+parts[2]
  return NaN
 }
 function fmtBytes(b){
  if(b>=1024*1024*1024)return (b/(1024*1024*1024)).toFixed(2)+(isEn?' GB':' ГБ')
  if(b>=1024*1024)return (b/(1024*1024)).toFixed(1)+(isEn?' MB':' МБ')
  return Math.max(1,Math.round(b/1024))+(isEn?' KB':' КБ')
 }

 const app=mk('div','',null)
 app.id='krStudioApp'
 document.body.prepend(app)
 document.title=t('Медиа-студия · KRbrowser','Media Studio · KRbrowser')

 // Header
 const header=mk('div','st-header',app)
 const hLeft=mk('div','st-head-left',header)
 const backBtn=mk('button','st-back',hLeft);backBtn.type='button'
 backBtn.textContent=t('← На главную','← New Tab')
 backBtn.onclick=()=>{
  location.hash=''
  document.documentElement.classList.remove('kr-studio-mode')
  if(!document.getElementById('krCryoCanvas'))location.reload()
 }

 const tWrap=mk('div','st-title-wrap',hLeft)
 const h1=mk('h1','',tWrap)
 h1.appendChild(document.createTextNode(t('KR Медиа-студия','KR Media Studio')))
 const badge=mk('span','st-badge',h1);badge.textContent=t('Локально · FFmpeg','Local · FFmpeg')
 const sub=mk('div','st-sub',tWrap)
 sub.textContent=t('Обрезка видео и музыки без загрузки в интернет и без потери качества','Trim video & audio locally — zero uploads, zero watermarks')

 const main=mk('div','st-main',app)

 // 1. Empty File Picker State
 const emptyCard=mk('div','st-empty',main)
 const icoBox=mk('div','st-empty-ico',emptyCard)
 icoBox.appendChild(mkSvg([
  ['circle',{cx:6,cy:6,r:3}],['circle',{cx:6,cy:18,r:3}],
  ['path',{d:'M20 4L8.12 15.88M14.47 14.48L20 20M8.12 8.12L12 12'}]
 ]))
 mk('h2','',emptyCard).textContent=t('Выбери видео или музыку','Choose a video or audio file')
 mk('p','',emptyCard).textContent=t(
  'Вырежи нужный отрывок (15 с, 30 с, 60 с или любой другой), вытащи MP3 из видео, добавь плавное затухание или сделай GIF — прямо на своём ПК.',
  'Trim any clip (15s, 30s, 60s or custom), extract 320 kbps MP3 from video, add smooth audio fades, or create a GIF — 100% locally on your PC.'
 )
 const pickMainBtn=mk('button','st-btn-primary',emptyCard);pickMainBtn.type='button'
 pickMainBtn.textContent=t('📂 Выбрать файл с компьютера','📂 Choose file from PC')
 const fmts=mk('div','st-formats',emptyCard)
 for(const f of ['MP4','MKV','WebM','MOV','MP3','M4A','WAV','FLAC','OGG']){
  mk('span','',fmts).textContent=f
 }

 const emptyStatus=mk('div','st-result busy',main);emptyStatus.hidden=true

 // 2. Editor Workspace (hidden until file picked)
 const editor=mk('div','',main);editor.style.display='none';editor.style.flexDirection='column';editor.style.gap='16px'

 // Card A: Preview + File info
 const cardPrev=mk('section','st-card',editor)
 const fileBar=mk('div','st-file-bar',cardPrev)
 const fileMeta=mk('div','st-file-meta',fileBar)
 const fileNameEl=mk('div','st-file-name',fileMeta)
 const fileInfoEl=mk('div','st-file-info',fileMeta)
 const pickOtherBtn=mk('button','st-btn',fileBar);pickOtherBtn.type='button'
 pickOtherBtn.textContent=t('📂 Другой файл','📂 Open another')
 const stage=mk('div','st-stage',cardPrev)

 // Card B: Interactive Waveform & Trim Controls
 const cardWave=mk('section','st-card',editor)
 const waveWrap=mk('div','st-wave-wrap',cardWave)
 const waveCanvas=mk('canvas','st-wave-canvas',waveWrap)
 const handleStart=mk('div','st-handle',waveWrap)
 handleStart.title=t('Начало отрезка','Trim start')
 const handleEnd=mk('div','st-handle',waveWrap)
 handleEnd.title=t('Конец отрезка','Trim end')

 const trimBar=mk('div','st-trim-bar',cardWave)
 const playGroup=mk('div','st-times',trimBar)
 const playBtn=mk('button','st-btn active',playGroup);playBtn.type='button'
 playBtn.textContent=t('▶ Прослушать отрезок','▶ Play selection')
 const loopBtn=mk('button','st-btn active',playGroup);loopBtn.type='button'
 loopBtn.textContent=t('🔁 Повтор','🔁 Loop')

 const timeInputs=mk('div','st-times',trimBar)
 const fStart=mk('label','st-time-field',timeInputs)
 fStart.appendChild(document.createTextNode(t('От','From')))
 const inStart=mk('input','',fStart);inStart.type='text';inStart.value='00:00.0'
 const fEnd=mk('label','st-time-field',timeInputs)
 fEnd.appendChild(document.createTextNode(t('До','To')))
 const inEnd=mk('input','',fEnd);inEnd.type='text';inEnd.value='00:30.0'
 const durPill=mk('span','st-dur-pill',timeInputs)

 const presetsRow=mk('div','st-presets',cardWave);presetsRow.style.marginTop='12px'
 mk('span','st-opt-lbl',presetsRow).textContent=t('Длина:','Length:')
 for(const [sec,lbl] of [[15,t('15 сек','15s')],[30,t('30 сек','30s')],[60,t('60 сек','60s')],[0,t('Весь файл','Full')]]){
  const b=mk('button','st-chip',presetsRow);b.type='button';b.textContent=lbl
  b.onclick=()=>{
   if(!media)return
   if(sec===0){trimStart=0;trimEnd=media.duration}
   else{trimEnd=Math.min(media.duration,trimStart+sec);if(trimEnd-trimStart<0.2){trimStart=Math.max(0,media.duration-sec);trimEnd=media.duration}}
   syncTrimUI(true)
  }
 }

 // Card C: Export Settings & Action
 const cardExp=mk('section','st-card',editor)
 const expGrid=mk('div','st-export-grid',cardExp)
 const optsCol=mk('div','st-opts-col',expGrid)

 const fmtRow=mk('div','st-opt-row',optsCol)
 mk('span','st-opt-lbl',fmtRow).textContent=t('Формат:','Format:')
 const fmtButtons={}
 for(const [id,lbl] of [['mp4','MP4 (Видео)'],['mp3','MP3 (320k)'],['m4a','M4A'],['wav','WAV'],['gif','GIF']]){
  const b=mk('button','st-chip',fmtRow);b.type='button'
  b.textContent=isEn&&id==='mp4'?'MP4 (Video)':lbl
  b.onclick=()=>{outFormat=id;syncExportUI()}
  fmtButtons[id]=b
 }

 const modeRow=mk('div','st-opt-row',optsCol)
 mk('span','st-opt-lbl',modeRow).textContent=t('Режим:','Mode:')
 const modeFastBtn=mk('button','st-chip active',modeRow);modeFastBtn.type='button'
 modeFastBtn.textContent=t('⚡ Быстро (без потери качества)','⚡ Instant (lossless copy)')
 modeFastBtn.onclick=()=>{trimMode='fast';fadeIn=false;fadeOut=false;muteAudio=false;compressVid=false;syncExportUI()}
 const modeAccBtn=mk('button','st-chip',modeRow);modeAccBtn.type='button'
 modeAccBtn.textContent=t('🎯 Точно до кадра','🎯 Frame-accurate')
 modeAccBtn.onclick=()=>{trimMode='accurate';syncExportUI()}

 const fxRow=mk('div','st-opt-row',optsCol)
 mk('span','st-opt-lbl',fxRow).textContent=t('Эффекты:','Effects:')
 const fadeInBtn=mk('button','st-chip',fxRow);fadeInBtn.type='button'
 fadeInBtn.textContent=t('Плавный вход (1.5с)','Fade In (1.5s)')
 fadeInBtn.onclick=()=>{fadeIn=!fadeIn;if(fadeIn)trimMode='accurate';syncExportUI()}
 const fadeOutBtn=mk('button','st-chip',fxRow);fadeOutBtn.type='button'
 fadeOutBtn.textContent=t('Плавный выход (2с)','Fade Out (2s)')
 fadeOutBtn.onclick=()=>{fadeOut=!fadeOut;if(fadeOut)trimMode='accurate';syncExportUI()}
 const muteBtn=mk('button','st-chip',fxRow);muteBtn.type='button'
 muteBtn.textContent=t('🔇 Без звука','🔇 Mute')
 muteBtn.onclick=()=>{muteAudio=!muteAudio;if(muteAudio)trimMode='accurate';syncExportUI()}
 const compBtn=mk('button','st-chip',fxRow);compBtn.type='button'
 compBtn.textContent=t('📦 Сжать для Telegram','📦 Compress for Telegram')
 compBtn.onclick=()=>{compressVid=!compressVid;if(compressVid)trimMode='accurate';syncExportUI()}

 const saveBtn=mk('button','st-btn-primary',expGrid);saveBtn.type='button'
 saveBtn.textContent=t('✂ Сохранить в Загрузки','✂ Save to Downloads')

 const resultBox=mk('div','st-result',cardExp);resultBox.hidden=true

 // Studio state
 let media=null,playerEl=null,audioClockEl=null
 let trimStart=0,trimEnd=30,loopSelection=true
 let outFormat='mp4',trimMode='fast',fadeIn=false,fadeOut=false,muteAudio=false,compressVid=false
 let rafId=0,busy=false

 function syncExportUI(){
  const isAudioOnly=!media||!media.isVideo
  fmtButtons.mp4.hidden=isAudioOnly
  fmtButtons.gif.hidden=isAudioOnly
  if(isAudioOnly&&(outFormat==='mp4'||outFormat==='gif'))outFormat='mp3'
  for(const [k,b] of Object.entries(fmtButtons))b.classList.toggle('active',k===outFormat)
  const isMp4=outFormat==='mp4'
  const isGif=outFormat==='gif'
  modeRow.hidden=!isMp4
  modeFastBtn.classList.toggle('active',trimMode==='fast')
  modeAccBtn.classList.toggle('active',trimMode==='accurate')
  fxRow.hidden=isGif
  fadeInBtn.classList.toggle('active',fadeIn)
  fadeOutBtn.classList.toggle('active',fadeOut)
  muteBtn.hidden=!isMp4
  muteBtn.classList.toggle('active',muteAudio)
  compBtn.hidden=!isMp4
  compBtn.classList.toggle('active',compressVid)
 }

 function drawWaveform(){
  if(!media)return
  const rect=waveWrap.getBoundingClientRect()
  const w=Math.max(200,Math.round(rect.width))
  const h=Math.max(60,Math.round(rect.height))
  const dpr=Math.min(window.devicePixelRatio||1,2)
  if(waveCanvas.width!==Math.round(w*dpr)||waveCanvas.height!==Math.round(h*dpr)){
   waveCanvas.width=Math.round(w*dpr);waveCanvas.height=Math.round(h*dpr)
  }
  const ctx=waveCanvas.getContext('2d')
  ctx.setTransform(dpr,0,0,dpr,0,0)
  ctx.clearRect(0,0,w,h)

  const dur=Math.max(0.1,media.duration)
  const x0=(trimStart/dur)*w
  const x1=(trimEnd/dur)*w

  // Highlight selected window
  const accRgb=getComputedStyle(app).getPropertyValue('--st-rgb').trim()||'91, 182, 245'
  ctx.fillStyle=`rgba(${accRgb}, 0.13)`
  ctx.fillRect(x0,0,Math.max(1,x1-x0),h)

  // Draw waveform bars
  const peaks=(media.peaks&&media.peaks.length)?media.peaks:Array(120).fill(0.3)
  const count=peaks.length
  const step=w/count
  const barW=Math.max(1.5,step*0.62)
  const mid=h/2
  for(let i=0;i<count;i++){
   const bx=i*step+step*0.19
   const bh=Math.max(4,peaks[i]*(h*0.78))
   const inSel=(bx+barW>=x0&&bx<=x1)
   ctx.fillStyle=inSel?`rgba(${accRgb}, 0.92)`:'rgba(255,255,255,0.22)'
   ctx.fillRect(bx,mid-bh/2,barW,bh)
  }

  // Dim outside selection
  ctx.fillStyle='rgba(6,7,10,0.48)'
  ctx.fillRect(0,0,x0,h)
  ctx.fillRect(x1,0,w-x1,h)

  // Playhead line
  if(playerEl){
   const cur=playerEl.currentTime||0
   const px=(cur/dur)*w
   ctx.fillStyle='#FFFFFF'
   ctx.fillRect(px-1,0,2,h)
   if(audioClockEl)audioClockEl.textContent=`${fmtTime(cur)} / ${fmtTime(dur)}`
  }

  handleStart.style.left=((trimStart/dur)*100).toFixed(3)+'%'
  handleEnd.style.left=((trimEnd/dur)*100).toFixed(3)+'%'
 }

 function syncTrimUI(seekPlayer){
  if(!media)return
  trimStart=Math.max(0,Math.min(trimStart,media.duration-0.1))
  trimEnd=Math.max(trimStart+0.1,Math.min(trimEnd,media.duration))
  inStart.value=fmtTime(trimStart)
  inEnd.value=fmtTime(trimEnd)
  durPill.textContent=t('Отрезок: ','Clip: ')+fmtTime(trimEnd-trimStart)
  if(seekPlayer&&playerEl){
   playerEl.currentTime=trimStart
  }
  drawWaveform()
 }

 // Dragging trim handles & seeking on waveform
 let dragMode=null
 function timeFromEvent(e){
  const r=waveWrap.getBoundingClientRect()
  const ratio=Math.max(0,Math.min(1,(e.clientX-r.left)/Math.max(1,r.width)))
  return ratio*media.duration
 }
 handleStart.addEventListener('pointerdown',e=>{e.stopPropagation();dragMode='start';handleStart.setPointerCapture(e.pointerId)})
 handleEnd.addEventListener('pointerdown',e=>{e.stopPropagation();dragMode='end';handleEnd.setPointerCapture(e.pointerId)})
 waveWrap.addEventListener('pointerdown',e=>{
  if(!media)return
  const tPos=timeFromEvent(e)
  if(playerEl)playerEl.currentTime=tPos
  dragMode='seek'
  waveWrap.setPointerCapture(e.pointerId)
  drawWaveform()
 })
 window.addEventListener('pointermove',e=>{
  if(!dragMode||!media)return
  const tPos=timeFromEvent(e)
  if(dragMode==='start'){
   trimStart=Math.min(tPos,trimEnd-0.2)
   syncTrimUI(true)
  }else if(dragMode==='end'){
   trimEnd=Math.max(tPos,trimStart+0.2)
   syncTrimUI(false)
  }else if(dragMode==='seek'&&playerEl){
   playerEl.currentTime=tPos
   drawWaveform()
  }
 })
 window.addEventListener('pointerup',()=>{dragMode=null})

 inStart.onchange=()=>{
  if(!media)return
  const v=parseTime(inStart.value)
  if(Number.isFinite(v)){trimStart=v;syncTrimUI(true)}else syncTrimUI(false)
 }
 inEnd.onchange=()=>{
  if(!media)return
  const v=parseTime(inEnd.value)
  if(Number.isFinite(v)){trimEnd=v;syncTrimUI(false)}else syncTrimUI(false)
 }

 function togglePlay(){
  if(!playerEl||!media)return
  if(playerEl.paused){
   if(playerEl.currentTime<trimStart||playerEl.currentTime>=trimEnd-0.05){
    playerEl.currentTime=trimStart
   }
   playerEl.play().catch(()=>{})
  }else{
   playerEl.pause()
  }
 }
 playBtn.onclick=togglePlay
 loopBtn.onclick=()=>{loopSelection=!loopSelection;loopBtn.classList.toggle('active',loopSelection)}
 window.addEventListener('keydown',e=>{
  if(e.code==='Space'&&document.activeElement?.tagName!=='INPUT'){
   e.preventDefault();togglePlay()
  }
 })

 function tick(){
  if(playerEl&&media){
   if(!playerEl.paused&&playerEl.currentTime>=trimEnd){
    if(loopSelection){playerEl.currentTime=trimStart}
    else{playerEl.pause();playerEl.currentTime=trimEnd}
   }
   playBtn.textContent=playerEl.paused?t('▶ Прослушать отрезок','▶ Play selection'):t('⏸ Пауза','⏸ Pause')
   drawWaveform()
  }
  rafId=requestAnimationFrame(tick)
 }

 function loadMedia(info){
  cancelAnimationFrame(rafId)
  media=info
  trimStart=0
  trimEnd=Math.min(info.duration,info.duration>35?30:info.duration)
  outFormat=info.isVideo?'mp4':'mp3'
  trimMode='fast';fadeIn=false;fadeOut=false;muteAudio=false;compressVid=false
  resultBox.hidden=true

  fileNameEl.textContent=info.name
  const parts=[fmtBytes(info.size),fmtTime(info.duration)]
  if(info.width&&info.height)parts.push(`${info.width}×${info.height}`)
  if(info.vcodec)parts.push(info.vcodec.toUpperCase())
  if(info.acodec)parts.push(info.acodec.toUpperCase())
  fileInfoEl.textContent=parts.join(' · ')

  stage.replaceChildren()
  audioClockEl=null
  if(info.isVideo){
   const v=mk('video','',stage)
   v.src=info.previewUrl
   v.controls=true
   v.preload='auto'
   playerEl=v
  }else{
   const banner=mk('div','st-audio-banner',stage)
   mk('div','st-audio-disc',banner).textContent='♪'
   audioClockEl=mk('div','st-audio-time',banner)
   audioClockEl.textContent=`00:00.0 / ${fmtTime(info.duration)}`
   const a=mk('audio','',stage)
   a.src=info.previewUrl
   a.preload='auto'
   playerEl=a
  }

  emptyCard.style.display='none'
  emptyStatus.hidden=true
  editor.style.display='flex'
  syncExportUI()
  syncTrimUI(true)
  rafId=requestAnimationFrame(tick)
 }

 async function doPick(){
  if(busy)return
  busy=true
  emptyStatus.hidden=false
  emptyStatus.className='st-result busy'
  emptyStatus.textContent=t('Выбери файл в окне Windows… Анализ и построение звуковой волны…','Pick a file in Windows dialog… Analyzing waveform…')
  const r=await send({op:'studio-pick'},600000)
  busy=false
  if(!r||r.cancelled){emptyStatus.hidden=true;return}
  if(!r.ok){
   emptyStatus.className='st-result err'
   emptyStatus.textContent=r.error||t('Не удалось открыть файл','Could not open file')
   return
  }
  loadMedia(r)
 }

 emptyCard.onclick=doPick
 pickOtherBtn.onclick=doPick

 saveBtn.onclick=async()=>{
  if(!media||busy)return
  busy=true
  saveBtn.disabled=true
  resultBox.hidden=false
  resultBox.className='st-result busy'
  resultBox.replaceChildren(document.createTextNode(t('⏳ Обрабатываю через встроенный FFmpeg…','⏳ Processing with built-in FFmpeg…')))
  const r=await send({
   op:'studio-export',
   token:media.token,
   start:trimStart,
   end:trimEnd,
   format:outFormat,
   mode:trimMode,
   fadeIn:fadeIn?1.5:0,
   fadeOut:fadeOut?2.0:0,
   mute:muteAudio,
   compress:compressVid
  },600000)
  busy=false
  saveBtn.disabled=false
  resultBox.replaceChildren()
  if(!r||!r.ok){
   resultBox.className='st-result err'
   resultBox.appendChild(document.createTextNode('⚠ '+(r?.error||t('Ошибка обработки','Export failed'))))
   return
  }
  resultBox.className='st-result ok'
  const msg=mk('span','',resultBox)
  msg.textContent=t('✓ Сохранено в Загрузки: ','✓ Saved to Downloads: ')+`${r.fileName} (${fmtBytes(r.size)} · ${fmtTime(r.duration)})`
  const rev=mk('button','st-btn',resultBox);rev.type='button'
  rev.textContent=t('📂 Показать в папке','📂 Show in folder')
  rev.onclick=()=>send({op:'studio-reveal',exportId:r.exportId})
 }

 window.addEventListener('resize',drawWaveform)
 } // end mountStudio

 if(location.hash==='#kr-studio')mountStudio()
 window.addEventListener('hashchange',()=>{
  if(location.hash==='#kr-studio')mountStudio()
  else if(mounted)document.documentElement.classList.remove('kr-studio-mode')
 })
})()
