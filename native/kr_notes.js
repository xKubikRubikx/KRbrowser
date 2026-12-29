// KRbrowser 4.3 · Tactile Paper Notebook (Persistent Window Side Panel · #kr-notes)
// Storage: IndexedDB primary + rolling backup + native atomic disk backup + safe localStorage migration.
// Multi-window sync: BroadcastChannel + Web Locks + per-note conflict-safe merge.
// 100% Trusted Types CSP compliant (zero innerHTML).
;(()=>{
 if(location.hash!=='#kr-notes')return
 document.documentElement.classList.add('kr-notes-mode')
 const isEn=document.documentElement.lang==='en'
 const t=(ru,en)=>isEn?en:ru

 const STORE_KEY='kr-notebook-v1'
 const IDB_NAME='kr-notebook-db'
 const IDB_STORE='records'
 const IDB_VER=1
 const BC_NAME='kr-notebook-sync-v1'
 const LOCK_NAME='kr-notebook-write-v1'
 const WIN_ID='w_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,7)
 const MAX_FILE_BYTES=64*1024*1024
 const COLORS=['#D8A95A','#5BB6F5','#4EC4A8','#D97A54','#9B8DF2']
 const RULINGS=['lines','dots','grid','blank']
 const RULING_NAMES={
  lines:t('Линейка','Lined'),
  dots:t('Точки','Dots'),
  grid:t('Клетка','Grid'),
  blank:t('Чистый','Blank')
 }

 // Lightweight chrome.send bridge (independent of network.js)
 const pending=new Map()
 let seq=700000
 const prevReply=window.krNetworkReply
 window.krNetworkReply=(tok,res)=>{
  const fn=pending.get(tok)
  if(fn){pending.delete(tok);fn(res);return}
  if(typeof prevReply==='function')prevReply(tok,res)
 }
 function send(cmd,timeoutMs=15000){
  return new Promise(resolve=>{
   if(typeof window.chrome?.send!=='function')return resolve({ok:false})
   const id=++seq
   const timer=setTimeout(()=>{pending.delete(id);resolve({ok:false})},timeoutMs)
   pending.set(id,r=>{clearTimeout(timer);resolve(r||{ok:false})})
   try{window.chrome.send('krNetwork',[id,cmd])}catch{clearTimeout(timer);pending.delete(id);resolve({ok:false})}
  })
 }

 function makeId(){return 'n_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,6)}
 function mediaUrlFor(att){
  return att&&att.fileName?('/kr-notes-media/'+encodeURIComponent(att.fileName)):''
 }
 async function deleteStoredMedia(atts){
  const list=Array.isArray(atts)?atts:[atts]
  const fileNames=list.map(x=>x&&x.fileName).filter(Boolean)
  if(fileNames.length){
   await send({op:'notes-media-delete',fileNames},10000)
  }
 }
 function readFileAsBase64(file){
  return new Promise((resolve,reject)=>{
   const r=new FileReader()
   r.onload=()=>{
    const s=String(r.result||'')
    const comma=s.indexOf(',')
    resolve(comma>=0?s.slice(comma+1):s)
   }
   r.onerror=()=>reject(r.error)
   r.readAsDataURL(file)
  })
 }
 const URL_RE=/(?:https?:\/\/[^\s<>"'`)\]]+|(?:www\.|(?:vk\.com|vk\.ru|youtube\.com|youtu\.be|t\.me|github\.com|chatgpt\.com|gemini\.google\.com|yandex\.ru|google\.com|mail\.ru|rutube\.ru|discord\.com)\/)[^\s<>"'`)\]]+)/gi
 function normalizeInlineHref(raw){
  const clean=String(raw||'').replace(/[.,;:!?]+$/,'')
  if(!clean)return null
  const href=/^https?:\/\//i.test(clean)?clean:('https://'+clean)
  try{
   const u=new URL(href)
   if(u.protocol==='http:'||u.protocol==='https:')return {raw:clean,href:u.href,trail:raw.slice(clean.length)}
  }catch{}
  return null
 }
 function fmtDate(ts){
  try{
   return new Date(ts||Date.now()).toLocaleDateString(isEn?'en-US':'ru-RU',{
    weekday:'short',day:'numeric',month:'long'
   })
  }catch{return ''}
 }
 function defaultState(){
  const now=Date.now()
  return {
   rev:0,
   paper:'dark',
   ruling:'lines',
   activeId:'welcome',
   deletedIds:{},
   notes:[{
    id:'welcome',
    title:t('Быстрые заметки','Quick notes'),
    body:'',
    color:COLORS[0],
    createdAt:now,
    updatedAt:now,
    todos:[],
    clips:[],
    attachments:[]
   }]
  }
 }
 function normalizeState(d){
  if(!d||!Array.isArray(d.notes)||!d.notes.length)return null
  const delMap={}
  if(d.deletedIds&&typeof d.deletedIds==='object'){
   const entries=Object.entries(d.deletedIds)
    .filter(([k,v])=>typeof k==='string'&&Number(v)>0)
    .sort((a,b)=>Number(b[1])-Number(a[1]))
    .slice(0,100)
   for(const [k,v] of entries)delMap[k]=Number(v)
  }
  const notes=d.notes.map(n=>({
   id:String(n.id||makeId()),
   title:String(n.title||''),
   body:String(n.body||''),
   color:COLORS.includes(n.color)?n.color:COLORS[0],
   createdAt:Number(n.createdAt)||Date.now(),
   updatedAt:Number(n.updatedAt)||Date.now(),
   todos:Array.isArray(n.todos)?n.todos.map(x=>({text:String(x.text||''),done:!!x.done})):[],
   clips:Array.isArray(n.clips)?n.clips.filter(x=>x&&x.url).map(x=>({title:String(x.title||x.url),url:String(x.url)})):[],
   attachments:Array.isArray(n.attachments)?n.attachments.filter(x=>x&&x.id&&x.kind&&x.fileName).map(x=>({id:String(x.id),fileName:String(x.fileName),kind:String(x.kind),name:String(x.name||'media'),mime:String(x.mime||''),size:Number(x.size)||0,addedAt:Number(x.addedAt)||Date.now()})):[]
  }))
  return {
   rev:Number(d.rev)||0,
   paper:d.paper==='cream'?'cream':'dark',
   ruling:RULINGS.includes(d.ruling)?d.ruling:'lines',
   activeId:notes.some(n=>n.id===d.activeId)?d.activeId:notes[0].id,
   deletedIds:delMap,
   notes
  }
 }
 function cloneState(s){
  try{return structuredClone(s)}catch{return JSON.parse(JSON.stringify(s))}
 }
 function stateHasUserData(s){
  if(!s||!Array.isArray(s.notes)||!s.notes.length)return false
  if(s.notes.length>1)return true
  const n=s.notes[0]
  return !!(
   (n.body||'').trim()||
   (n.todos&&n.todos.length)||
   (n.clips&&n.clips.length)||
   (n.attachments&&n.attachments.length)||
   (n.id!=='welcome')||
   ((n.title||'').trim()&&n.title!==t('Быстрые заметки','Quick notes'))
  )
 }
 function maxUpdatedAt(s){
  if(!s||!Array.isArray(s.notes))return 0
  let m=0
  for(const n of s.notes)if((Number(n.updatedAt)||0)>m)m=Number(n.updatedAt)||0
  return m
 }
 function loadLegacyLocalStorage(){
  try{
   const raw=localStorage.getItem(STORE_KEY)
   if(!raw)return null
   return normalizeState(JSON.parse(raw))
  }catch{return null}
 }

 // ==========================================================================
 // IndexedDB durable persistence + rolling backup + Web Locks + conflict merge
 // ==========================================================================
 let dbConn=null
 let dbOpenPromise=null
 function openDb(){
  if(dbConn)return Promise.resolve(dbConn)
  if(dbOpenPromise)return dbOpenPromise
  if(typeof indexedDB==='undefined'){
   return Promise.reject(new Error('IndexedDB unavailable'))
  }
  dbOpenPromise=new Promise((resolve,reject)=>{
   try{
    const req=indexedDB.open(IDB_NAME,IDB_VER)
    req.onupgradeneeded=()=>{
     const db=req.result
     if(!db.objectStoreNames.contains(IDB_STORE)){
      db.createObjectStore(IDB_STORE)
     }
    }
    req.onsuccess=()=>{
     dbConn=req.result
     dbConn.onclose=()=>{dbConn=null;dbOpenPromise=null}
     dbConn.onversionchange=()=>{try{dbConn.close()}catch{};dbConn=null;dbOpenPromise=null}
     resolve(dbConn)
    }
    req.onerror=()=>{dbOpenPromise=null;reject(req.error||new Error('IndexedDB open failed'))}
    req.onblocked=()=>{dbOpenPromise=null;reject(new Error('IndexedDB blocked'))}
   }catch(e){dbOpenPromise=null;reject(e)}
  })
  return dbOpenPromise
 }
 async function idbGet(key){
  const db=await openDb()
  return new Promise((resolve,reject)=>{
   try{
    const tx=db.transaction(IDB_STORE,'readonly')
    const req=tx.objectStore(IDB_STORE).get(key)
    req.onsuccess=()=>resolve(req.result||null)
    req.onerror=()=>reject(req.error||new Error('IndexedDB read failed'))
   }catch(e){reject(e)}
  })
 }
 async function idbCommitMainAndBackup(nextMain,prevMain){
  const db=await openDb()
  return new Promise((resolve,reject)=>{
   try{
    const tx=db.transaction(IDB_STORE,'readwrite')
    const st=tx.objectStore(IDB_STORE)
    if(prevMain)st.put(prevMain,'backup')
    st.put(nextMain,'main')
    tx.oncomplete=()=>resolve(true)
    tx.onerror=()=>reject(tx.error||new Error('IndexedDB write failed'))
    tx.onabort=()=>reject(tx.error||new Error('IndexedDB transaction aborted'))
   }catch(e){reject(e)}
  })
 }
 async function withWriteLock(fn){
  if(navigator.locks&&typeof navigator.locks.request==='function'){
   return navigator.locks.request(LOCK_NAME,fn)
  }
  return fn()
 }

 function mergeNoteList(aList,bList,keyFn){
  const map=new Map()
  for(const item of aList||[])map.set(keyFn(item),item)
  for(const item of bList||[]){
   const k=keyFn(item)
   if(!map.has(k))map.set(k,item)
  }
  return [...map.values()]
 }

 // Conflict-safe per-note merge between remote committed state and local uncommitted edits.
 function mergeStates(remote,local,dirtyIds,localDeletes){
  const mergedDel={...(remote.deletedIds||{}),...(local.deletedIds||{})}
  for(const [id,ts] of Object.entries(localDeletes||{})){
   mergedDel[id]=Math.max(Number(mergedDel[id]||0),Number(ts||0))
  }
  const remMap=new Map((remote.notes||[]).map(n=>[n.id,n]))
  const locMap=new Map((local.notes||[]).map(n=>[n.id,n]))
  const order=[]
  const seen=new Set()
  for(const n of remote.notes||[]){if(!seen.has(n.id)){seen.add(n.id);order.push(n.id)}}
  for(const n of local.notes||[]){if(!seen.has(n.id)){seen.add(n.id);order.push(n.id)}}

  const outNotes=[]
  let conflictsCreated=0
  for(const id of order){
   const r=remMap.get(id)
   const l=locMap.get(id)
   const delTs=Number(mergedDel[id]||0)
   if(r&&!l){
    if(delTs>=Number(r.updatedAt||0))continue
    outNotes.push(cloneState(r))
    continue
   }
   if(l&&!r){
    if(delTs>=Number(l.updatedAt||0)&&!dirtyIds.has(id))continue
    outNotes.push(cloneState(l))
    continue
   }
   // Present in both remote and local
   if(!dirtyIds.has(id)){
    outNotes.push(cloneState(r))
    continue
   }
   const rTs=Number(r.updatedAt||0)
   const lTs=Number(l.updatedAt||0)
   const sameText=(r.title===l.title&&r.body===l.body)
   if(sameText||rTs<=loadedMaxNoteTs.get(id)||!(r.body||'').trim()){
    // Local cleanly supersedes remote
    const merged=cloneState(l)
    merged.clips=mergeNoteList(l.clips,r.clips,x=>x.url)
    merged.attachments=mergeNoteList(l.attachments,r.attachments,x=>x.id)
    outNotes.push(merged)
   }else{
    // Both windows edited the SAME note concurrently with diverging content -> keep BOTH!
    const primary=lTs>=rTs?cloneState(l):cloneState(r)
    const secondary=lTs>=rTs?cloneState(r):cloneState(l)
    primary.clips=mergeNoteList(primary.clips,secondary.clips,x=>x.url)
    primary.attachments=mergeNoteList(primary.attachments,secondary.attachments,x=>x.id)
    outNotes.push(primary)
    if(primary.body!==secondary.body||primary.title!==secondary.title){
     const copy=cloneState(secondary)
     copy.id=makeId()
     const baseTitle=(secondary.title||t('Заметка','Note')).replace(/\s*\((?:копия конфликта|conflict copy)\)$/i,'')
     copy.title=baseTitle+t(' (копия конфликта)',' (conflict copy)')
     copy.updatedAt=Date.now()
     // Keep secondary attachments non-duplicating physical files on delete? Copy keeps refs safe
     copy.attachments=[]
     outNotes.push(copy)
     conflictsCreated++
    }
   }
  }
  if(!outNotes.length)return {state:defaultState(),conflictsCreated}
  const merged={
   rev:Math.max(Number(remote.rev||0),Number(local.rev||0)),
   paper:local.paper||remote.paper||'dark',
   ruling:local.ruling||remote.ruling||'lines',
   activeId:outNotes.some(n=>n.id===local.activeId)?local.activeId:outNotes[0].id,
   deletedIds:mergedDel,
   notes:outNotes
  }
  return {state:merged,conflictsCreated}
 }

 let state=loadLegacyLocalStorage()||defaultState()
 let loadedRev=Number(state.rev||0)
 const loadedMaxNoteTs=new Map(state.notes.map(n=>[n.id,Number(n.updatedAt||0)]))
 const dirtyNoteIds=new Set()
 const pendingDeletes={}
 let saveTimer=0,backupTimer=0,toastTimer=0,searchQ='',armDel=false,armTabId=''
 let saveInFlight=false,saveQueued=false,unsavedInMemory=false,lastSaveErr='',lastDiskBackupOk=false
 let isHydrating=true,isClosing=false,localMutationGen=0

 // Cross-window sync channel
 let bc=null
 try{
  if(typeof BroadcastChannel==='function'){
   bc=new BroadcastChannel(BC_NAME)
  }
 }catch{bc=null}

 function activeNote(){
  return state.notes.find(n=>n.id===state.activeId)||state.notes[0]
 }
 function markNoteDirty(id){
  localMutationGen++
  if(id)dirtyNoteIds.add(id)
 }
 function syncLoadedTimestamps(){
  loadedMaxNoteTs.clear()
  for(const n of state.notes)loadedMaxNoteTs.set(n.id,Number(n.updatedAt||0))
 }

 // Trusted-Types-safe DOM & SVG builders (zero innerHTML)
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
 const ICON_DEFS={
  search:[['circle',{cx:11,cy:11,r:7}],['path',{d:'M20 20l-3.5-3.5'}]],
  moon:[['path',{d:'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z'}]],
  sun:[['circle',{cx:12,cy:12,r:4}],['path',{d:'M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4l1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4m11.4-11.4l1.4-1.4'}]],
  flip:[['path',{d:'M7 16l-4-4 4-4m10 8l4-4-4-4M3 12h18'}]],
  close:[['path',{d:'M18 6L6 18M6 6l12 12'}]],
  clip:[['path',{d:'M21.4 11.1l-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5'}]],
  media:[['rect',{x:3,y:4,width:18,height:16,rx:3}],['circle',{cx:8.5,cy:9.5,r:1.5}],['path',{d:'M21 15l-5-5L5 20'}]],
  check:[['rect',{x:3,y:5,width:14,height:14,rx:3}],['path',{d:'M7 12l3 3 6-7'}]],
  copy:[['rect',{x:9,y:9,width:11,height:11,rx:2}],['path',{d:'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'}]],
  export:[['path',{d:'M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2'}]],
  trash:[['path',{d:'M3 6h18M8 6V4h8v2m-1 0v14a1 1 0 0 1-1 1H10a1 1 0 0 1-1-1V6'}]]
 }
 function icoBtn(iconKey,title,parent){
  const b=mk('button','np-ico',parent)
  b.type='button'
  b.title=title
  b.setAttribute('aria-label',title)
  if(iconKey)b.appendChild(mkSvg(ICON_DEFS[iconKey]))
  return b
 }

 // Build App DOM
 const app=mk('div','',null)
 app.id='krNotesApp'
 app.dataset.paper=state.paper
 app.dataset.ruling=state.ruling
 document.body.prepend(app)
 document.title=t('Блокнот · KRbrowser','Notebook · KRbrowser')

 const topBar=mk('div','np-top',app)
 const brand=mk('div','np-brand',topBar)
 const npDot=mk('span','np-brand-dot',brand)
 const brandTxt=mk('span','',brand);brandTxt.textContent=t('Блокнот','Notebook')
 const actions=mk('div','np-actions',topBar)
 const npSearchBtn=icoBtn('search',t('Поиск по заметкам (Ctrl+F)','Search notes (Ctrl+F)'),actions)
 const npPaperBtn=icoBtn(null,t('Сменить бумагу: Ночная / Пергамент','Switch paper: Dark / Cream'),actions)
 const npFlipBtn=icoBtn('flip',t('Перенести блокнот влево / вправо','Move notebook left / right'),actions)
 const npCloseBtn=icoBtn('close',t('Закрыть блокнот','Close notebook'),actions)

 // Storage error / recovery banner (hidden unless a real storage failure happens)
 const npAlert=mk('div','np-alert',app);npAlert.hidden=true
 npAlert.setAttribute('role','alert')
 const npAlertMsg=mk('div','np-alert-msg',npAlert)
 const npAlertActions=mk('div','np-alert-actions',npAlert)
 const npAlertExport=mk('button','np-alert-btn primary',npAlertActions)
 npAlertExport.type='button'
 npAlertExport.textContent=t('⬇ Экспорт JSON','⬇ Export JSON')
 const npAlertRetry=mk('button','np-alert-btn',npAlertActions)
 npAlertRetry.type='button'
 npAlertRetry.textContent=t('↻ Повторить','↻ Retry')
 const npAlertRestore=mk('button','np-alert-btn',npAlertActions)
 npAlertRestore.type='button'
 npAlertRestore.textContent=t('↺ Восстановить копию','↺ Restore backup')

 const npSearchWrap=mk('div','np-search-wrap',app);npSearchWrap.hidden=true
 const npSearchInput=mk('input','',npSearchWrap)
 npSearchInput.type='search'
 npSearchInput.placeholder=t('Найти по всем листам…','Search all sheets…')

 const npTabsBar=mk('div','np-tabs-bar',app)

 const npSheet=mk('div','np-sheet',app)
 mk('div','np-margin-line',npSheet)
 const sheetHead=mk('div','np-sheet-head',npSheet)
 const metaRow=mk('div','np-meta-row',sheetHead)
 const npDate=mk('span','np-date',metaRow)
 const npSwatches=mk('div','np-swatches',metaRow)
 const titleRow=mk('div','np-title-row',sheetHead)
 const npTitle=mk('input','np-title',titleRow)
 npTitle.type='text';npTitle.maxLength=80
 npTitle.placeholder=t('Заголовок листа…','Sheet title…')
 const npDelBtn=icoBtn('trash',t('Удалить лист','Delete sheet'),titleRow)

 const npScroll=mk('div','np-scroll',npSheet)
 const npClips=mk('div','np-clips',npScroll)
 const npTodos=mk('div','np-todos',npScroll)
 const npBody=mk('div','np-paper-area',npScroll)
 npBody.contentEditable='true'
 npBody.spellcheck=true
 npBody.setAttribute('role','textbox')
 npBody.setAttribute('aria-multiline','true')
 npBody.dataset.placeholder=t('Пиши здесь… Вставь скрин (Ctrl+V), перетащи картинку/видео/аудио или впиши ссылку.','Write here… Paste screenshot (Ctrl+V), drop image/video/audio, or type any link.')
 const npMediaGrid=mk('div','np-media-grid',npScroll)
 const npFileInput=mk('input','',app)
 npFileInput.type='file'
 npFileInput.accept='image/*,video/*,audio/*'
 npFileInput.multiple=true
 npFileInput.hidden=true

 // Lightbox for zooming attached images/screenshots
 const npLightbox=mk('div','np-lightbox',app);npLightbox.hidden=true
 const npLbImg=mk('img','',npLightbox)
 const npLbBar=mk('div','np-lb-bar',npLightbox)
 const npLbName=mk('span','',npLbBar)
 const npLbBtns=mk('div','np-pill-group',npLbBar)
 const npLbDl=mk('button','np-pill',npLbBtns);npLbDl.type='button';npLbDl.textContent=t('Скачать','Download')
 const npLbClose=mk('button','np-pill',npLbBtns);npLbClose.type='button';npLbClose.textContent=t('Закрыть','Close')
 npLbClose.onclick=()=>{npLightbox.hidden=true;npLbImg.src=''}
 npLightbox.onclick=e=>{if(e.target===npLightbox){npLightbox.hidden=true;npLbImg.src=''}}

 const foot=mk('div','np-foot',app)
 const toolsRow=mk('div','np-tools-row',foot)
 const grpLeft=mk('div','np-pill-group',toolsRow)
 const npGrabTab=mk('button','np-pill accent',grpLeft);npGrabTab.type='button'
 npGrabTab.title=t('Прикрепить ссылку открытой вкладки','Attach active tab link')
 npGrabTab.appendChild(mkSvg(ICON_DEFS.clip))
 mk('span','',npGrabTab).textContent=t('Вкладка','Tab')

 const npAddMedia=mk('button','np-pill',grpLeft);npAddMedia.type='button'
 npAddMedia.title=t('Прикрепить фото, скрин, видео или аудио (или Ctrl+V)','Attach image, screenshot, video or audio (or Ctrl+V)')
 npAddMedia.appendChild(mkSvg(ICON_DEFS.media))
 mk('span','',npAddMedia).textContent=t('Медиа','Media')

 const npAddTodo=mk('button','np-pill',grpLeft);npAddTodo.type='button'
 npAddTodo.title=t('Добавить пункт списка','Add checklist item')
 npAddTodo.appendChild(mkSvg(ICON_DEFS.check))
 mk('span','',npAddTodo).textContent=t('Задача','Task')

 const npRulingBtn=mk('button','np-pill',grpLeft);npRulingBtn.type='button'
 npRulingBtn.title=t('Разлиновка бумаги','Paper ruling')

 const grpRight=mk('div','np-pill-group',toolsRow)
 const npCopyBtn=icoBtn('copy',t('Копировать лист','Copy sheet'),grpRight)
 const npExportBtn=icoBtn('export',t('Скачать .md','Export .md'),grpRight)

 const statusRow=mk('div','np-status-row',foot)
 const npStats=mk('span','',statusRow)
 const npToast=mk('span','np-toast',statusRow)

 function showToast(msg,isErr){
  npToast.classList.toggle('error',!!isErr)
  npToast.textContent=msg
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>{
   if(unsavedInMemory){
    npToast.classList.add('error')
    npToast.textContent=t('⚠ Не сохранено','⚠ Unsaved')
   }else{
    npToast.classList.remove('error')
    npToast.textContent=''
   }
  },2600)
 }

 function showStorageAlert(errText,diskOk){
  const isQuota=/quota|full|space/i.test(String(errText||''))
  const base=isQuota
   ? t('Хранилище браузера заполнено — заметки не удалось записать в IndexedDB.','Browser storage is full — could not save notes to IndexedDB.')
   : t('Ошибка сохранения заметок: ','Failed to save notes: ')+String(errText||'unknown error')
  const tail=diskOk
   ? t(' Резервная копия сохранена на диск профиля. Можно экспортировать JSON или повторить.',' A disk backup was saved in your profile. You can export JSON or retry.')
   : t(' Изменения сейчас только в памяти — экспортируй JSON, чтобы не потерять данные!',' Changes exist only in memory — export JSON so nothing is lost!')
  npAlertMsg.textContent='⚠ '+base+tail
  npAlert.hidden=false
  showToast(t('⚠ Ошибка сохранения','⚠ Save failed'),true)
 }
 function hideStorageAlert(){
  npAlert.hidden=true
  npAlertMsg.textContent=''
  lastSaveErr=''
  unsavedInMemory=false
 }

 function exportAllJson(){
  const payload=JSON.stringify({
   format:'kr-notebook-backup-v1',
   exportedAt:new Date().toISOString(),
   state
  },null,2)
  const d=new Date()
  const stamp=d.getFullYear()+String(d.getMonth()+1).padStart(2,'0')+String(d.getDate()).padStart(2,'0')+'-'+String(d.getHours()).padStart(2,'0')+String(d.getMinutes()).padStart(2,'0')
  const url=URL.createObjectURL(new Blob([payload],{type:'application/json;charset=utf-8'}))
  const a=document.createElement('a')
  a.href=url
  a.download='kr-notebook-backup-'+stamp+'.json'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),2000)
  showToast(t('Резервная копия JSON скачана','JSON backup exported'))
 }

 async function saveDiskBackupNow(snapshot){
  try{
   const payload=JSON.stringify(snapshot)
   const r=await send({op:'notes-backup-save',payload},10000)
   lastDiskBackupOk=!!(r&&r.ok)
   return lastDiskBackupOk
  }catch{
   lastDiskBackupOk=false
   return false
  }
 }
 function scheduleDiskBackup(){
  clearTimeout(backupTimer)
  backupTimer=setTimeout(()=>{saveDiskBackupNow(cloneState(state))},900)
 }

 // Mirror compact copy to localStorage strictly best-effort (never throws/blocks IndexedDB)
 function tryMirrorLocalStorage(snapshot){
  try{
   localStorage.setItem(STORE_KEY,JSON.stringify(snapshot))
   return {ok:true}
  }catch(e){
   return {ok:false,error:e}
  }
 }

 async function persistNow(opts){
  const immediateDisk=!!(opts&&opts.immediateDisk)
  if(saveInFlight){saveQueued=true;return false}
  saveInFlight=true
  try{
   const startGen=localMutationGen
   let mergedConflicts=0
   let hadRemoteMerge=false
   let committedState=null
   let idbError=null

   try{
    await withWriteLock(async()=>{
     let remote=null
     try{remote=normalizeState(await idbGet('main'))}catch{}
     let working=cloneState(state)
     if(remote&&Number(remote.rev||0)>loadedRev){
      const res=mergeStates(remote,working,dirtyNoteIds,pendingDeletes)
      working=res.state
      mergedConflicts=res.conflictsCreated
      hadRemoteMerge=true
     }
     working.rev=Math.max(Number(remote?.rev||0),loadedRev)+1
     await idbCommitMainAndBackup(working,remote||null)
     committedState=working
    })
   }catch(e){
    idbError=e
   }

   if(!idbError&&committedState){
    loadedRev=Number(committedState.rev||0)
    if(localMutationGen===startGen){
     if(hadRemoteMerge){
      const prevActive=state.activeId
      const wasBodyFocused=(document.activeElement===npBody||npBody.contains(document.activeElement))
      const caret=wasBodyFocused?getCaretCharOffset():-1
      state=committedState
      if(state.notes.some(n=>n.id===prevActive))state.activeId=prevActive
      if(mergedConflicts>0){
       renderTabs()
       renderSheet(false)
       if(wasBodyFocused&&caret>=0)setCaretCharOffset(caret)
      }
     }else{
      state.rev=loadedRev
     }
     syncLoadedTimestamps()
     dirtyNoteIds.clear()
     for(const k of Object.keys(pendingDeletes))delete pendingDeletes[k]
    }else{
     state.rev=loadedRev
     saveQueued=true
    }
    hideStorageAlert()

    // Best-effort mirror to localStorage (does NOT fail save if localStorage is full!)
    tryMirrorLocalStorage(committedState)

    if(immediateDisk)await saveDiskBackupNow(committedState)
    else scheduleDiskBackup()

    if(bc&&!isClosing){
     try{bc.postMessage({type:'saved',rev:loadedRev,from:WIN_ID})}catch{}
    }
    if(mergedConflicts>0){
     showToast(t('Сохранено (создана копия конфликта из другого окна)','Saved (conflict copy created from another window)'))
    }
    return true
   }

   // IndexedDB failed! Never lose data silently:
   // 1) Try emergency disk backup + localStorage fallback
   const errMsg=idbError?(idbError.name||idbError.message||String(idbError)):'Write failed'
   lastSaveErr=errMsg
   const diskOk=await saveDiskBackupNow(cloneState(state))
   const lsRes=tryMirrorLocalStorage(state)
   unsavedInMemory=!diskOk&&!lsRes.ok
   showStorageAlert(errMsg,diskOk)
   return false
  }finally{
   saveInFlight=false
   if(saveQueued&&!isClosing){
    saveQueued=false
    persistNow()
   }
  }
 }

 function saveLocal(opts){
  const n=activeNote()
  if(n)markNoteDirty(n.id)
  return persistNow(opts)
 }
 function scheduleSave(msg){
  const n=activeNote()
  if(n)markNoteDirty(n.id)
  clearTimeout(saveTimer)
  saveTimer=setTimeout(async()=>{
   const ok=await persistNow()
   if(ok&&msg)showToast(msg)
  },180)
 }

 async function restoreFromBackup(){
  const candidates=[]
  try{
   const idbBak=normalizeState(await idbGet('backup'))
   if(idbBak)candidates.push({src:'idb-backup',data:idbBak})
  }catch{}
  try{
   const disk=await send({op:'notes-backup-load'},10000)
   if(disk&&disk.ok&&disk.payload){
    const parsed=normalizeState(JSON.parse(disk.payload))
    if(parsed)candidates.push({src:'disk-backup',data:parsed})
   }
  }catch{}
  const ls=loadLegacyLocalStorage()
  if(ls)candidates.push({src:'localStorage',data:ls})
  if(!candidates.length){
   showToast(t('Резервная копия не найдена','No backup found'),true)
   return false
  }
  candidates.sort((a,b)=>(Number(b.data.rev||0)-Number(a.data.rev||0))||(maxUpdatedAt(b.data)-maxUpdatedAt(a.data)))
  state=cloneState(candidates[0].data)
  loadedRev=Number(state.rev||0)
  syncLoadedTimestamps()
  dirtyNoteIds.clear()
  for(const n of state.notes)dirtyNoteIds.add(n.id)
  syncPaperUi();renderTabs();renderSheet(false)
  const ok=await persistNow({immediateDisk:true})
  if(ok)showToast(t('Заметки восстановлены из резервной копии','Notes restored from backup'))
  return ok
 }

 npAlertExport.onclick=()=>exportAllJson()
 npAlertRetry.onclick=async()=>{
  const ok=await persistNow({immediateDisk:true})
  if(ok)showToast(t('Сохранено!','Saved!'))
 }
 npAlertRestore.onclick=()=>restoreFromBackup()

 // Hydrate asynchronously from IndexedDB + native disk backup + migrate legacy localStorage
 async function hydrateFromDurableStorage(){
  try{
   const lsCandidate=loadLegacyLocalStorage()
   let idbMain=null,idbBackup=null,diskBackup=null
   try{idbMain=normalizeState(await idbGet('main'))}catch{}
   try{idbBackup=normalizeState(await idbGet('backup'))}catch{}
   try{
    const dr=await send({op:'notes-backup-load'},8000)
    if(dr&&dr.ok&&dr.payload){
     diskBackup=normalizeState(JSON.parse(dr.payload))
    }
   }catch{}

   const pool=[]
   if(idbMain)pool.push({src:'idb',data:idbMain})
   if(diskBackup)pool.push({src:'disk',data:diskBackup})
   if(lsCandidate)pool.push({src:'ls',data:lsCandidate})
   if(idbBackup)pool.push({src:'idb-bak',data:idbBackup})

   // Choose best candidate: prefer non-empty user data, then highest rev, then latest updatedAt
   pool.sort((a,b)=>{
    const aHas=stateHasUserData(a.data)?1:0
    const bHas=stateHasUserData(b.data)?1:0
    if(bHas!==aHas)return bHas-aHas
    const rDiff=Number(b.data.rev||0)-Number(a.data.rev||0)
    if(rDiff!==0)return rDiff
    return maxUpdatedAt(b.data)-maxUpdatedAt(a.data)
   })

   const best=pool[0]
   if(best){
    // Preserve any user edits typed while hydration was running
    if(dirtyNoteIds.size>0){
     const res=mergeStates(best.data,state,dirtyNoteIds,pendingDeletes)
     state=res.state
    }else{
     state=cloneState(best.data)
    }
    loadedRev=Number(state.rev||0)
    syncLoadedTimestamps()
    syncPaperUi();renderTabs();renderSheet(false)

    // Migrate legacy localStorage or recovered backup into IndexedDB + disk backup automatically
    if(!idbMain||best.src!=='idb'){
     for(const n of state.notes)dirtyNoteIds.add(n.id)
     await persistNow({immediateDisk:true})
     if(best.src==='disk'||best.src==='idb-bak'){
      showToast(t('Заметки восстановлены из резервной копии','Notes recovered from backup'))
     }
    }
   }else{
    // First-ever launch: initialize IndexedDB cleanly
    await persistNow({immediateDisk:false})
   }
  }finally{
   isHydrating=false
  }
 }

 // Handle sync notifications from other windows cleanly without clobbering active typing
 async function pullRemoteUpdate(remoteRev){
  if(isClosing||remoteRev<=loadedRev)return
  let remote=null
  try{remote=normalizeState(await idbGet('main'))}catch{return}
  if(!remote||Number(remote.rev||0)<=loadedRev)return
  const wasBodyFocused=(document.activeElement===npBody||npBody.contains(document.activeElement))
  const wasTitleFocused=(document.activeElement===npTitle)
  const caret=wasBodyFocused?getCaretCharOffset():-1
  const activeBefore=state.activeId

  if(dirtyNoteIds.size>0){
   const res=mergeStates(remote,state,dirtyNoteIds,pendingDeletes)
   state=res.state
  }else{
   state=cloneState(remote)
   if(state.notes.some(n=>n.id===activeBefore))state.activeId=activeBefore
  }
  loadedRev=Number(remote.rev||0)
  syncLoadedTimestamps()
  syncPaperUi();renderTabs()
  if(!wasTitleFocused){
   renderSheet(false)
   if(wasBodyFocused&&caret>=0)setCaretCharOffset(caret)
  }
 }
 if(bc){
  bc.onmessage=ev=>{
   const d=ev&&ev.data
   if(!d||d.from===WIN_ID)return
   if(d.type==='saved'&&Number(d.rev||0)>loadedRev){
    pullRemoteUpdate(Number(d.rev))
   }
  }
 }

 function updateStats(){
  const n=activeNote()
  const txt=(n.body||'').trim()
  const words=txt?txt.split(/\s+/).length:0
  const chars=(n.body||'').length
  const doneCount=n.todos.filter(x=>x.done).length
  const todoPart=n.todos.length?` · ☑ ${doneCount}/${n.todos.length}`:''
  npStats.textContent=isEn
   ? `${words} words · ${chars} chars${todoPart}`
   : `${words} сл. · ${chars} симв.${todoPart}`
 }

 function isNoteEmpty(n){
  if(!n)return true
  return !(n.title||'').trim()&&!(n.body||'').trim()&&(!n.todos||!n.todos.length)&&(!n.clips||!n.clips.length)&&(!n.attachments||!n.attachments.length)
 }

 function deleteOrClearSheet(targetId){
  const idx=state.notes.findIndex(x=>x.id===targetId)
  if(idx<0)return
  const victim=state.notes[idx]
  if(state.notes.length<=1){
   if(!isNoteEmpty(victim)&&armTabId!==targetId){
    armTabId=targetId
    renderTabs()
    showToast(t('Нажми × ещё раз, чтобы очистить лист','Click × again to clear sheet'))
    return
   }
   armTabId='';armDel=false
   deleteStoredMedia(victim.attachments||[])
   victim.title='';victim.body='';victim.todos=[];victim.clips=[];victim.attachments=[];victim.updatedAt=Date.now()
   markNoteDirty(victim.id)
   saveLocal({immediateDisk:true});renderTabs();renderSheet(false)
   showToast(t('Лист очищен','Sheet cleared'))
   return
  }
  if(!isNoteEmpty(victim)&&armTabId!==targetId){
   armTabId=targetId
   renderTabs()
   showToast(t('Нажми × ещё раз, чтобы удалить лист','Click × again to delete sheet'))
   return
  }
  armTabId='';armDel=false
  if(Array.isArray(victim.attachments))deleteStoredMedia(victim.attachments)
  const delTs=Date.now()
  state.deletedIds=state.deletedIds||{}
  state.deletedIds[targetId]=delTs
  pendingDeletes[targetId]=delTs
  dirtyNoteIds.delete(targetId)
  state.notes.splice(idx,1)
  if(state.activeId===targetId){
   state.activeId=state.notes[Math.max(0,idx-1)].id
  }
  persistNow({immediateDisk:true});renderTabs();renderSheet(true)
  showToast(t('Лист удалён','Sheet deleted'))
 }

 function renderTabs(){
  npTabsBar.replaceChildren()
  const q=searchQ.trim().toLowerCase()
  for(const n of state.notes){
   const b=mk('div','np-tab'+(n.id===state.activeId?' active':''),npTabsBar)
   b.setAttribute('role','tab')
   b.tabIndex=0
   b.style.setProperty('--tab-col',n.color||COLORS[0])
   const labelTxt=(n.title||'').trim()||t('Без названия','Untitled')
   b.title=labelTxt
   const lbl=mk('span','np-tab-lbl',b)
   lbl.textContent=labelTxt
   const xBtn=mk('button','np-tab-x'+(armTabId===n.id?' armed':''),b)
   xBtn.type='button'
   xBtn.textContent='×'
   xBtn.title=state.notes.length<=1?t('Очистить лист','Clear sheet'):t('Закрыть лист','Close sheet')
   xBtn.onclick=e=>{
    e.stopPropagation()
    deleteOrClearSheet(n.id)
   }
   if(q){
    const hay=(n.title+'\n'+n.body+'\n'+n.todos.map(x=>x.text).join('\n')+'\n'+n.clips.map(x=>x.title+' '+x.url).join('\n')).toLowerCase()
    if(hay.includes(q))b.classList.add('match')
   }
   b.onclick=()=>{
    if(state.activeId===n.id)return
    state.activeId=n.id
    armDel=false;armTabId=''
    persistNow()
    renderSheet(true)
    renderTabs()
   }
   b.onauxclick=e=>{
    if(e.button===1){e.preventDefault();deleteOrClearSheet(n.id)}
   }
  }
  const add=mk('button','np-tab-add',npTabsBar)
  add.type='button'
  add.textContent='+'
  add.title=t('Новый лист','New sheet')
  add.onclick=()=>{
   const col=COLORS[state.notes.length%COLORS.length]
   const now=Date.now()
   const fresh={id:makeId(),title:'',body:'',color:col,createdAt:now,updatedAt:now,todos:[],clips:[],attachments:[]}
   state.notes.push(fresh)
   state.activeId=fresh.id
   markNoteDirty(fresh.id)
   armDel=false;armTabId=''
   persistNow({immediateDisk:true})
   renderTabs()
   renderSheet(true)
   npTitle.focus()
   showToast(t('Новый лист','New sheet'))
  }
 }

 function renderSwatches(note){
  npSwatches.replaceChildren()
  for(const col of COLORS){
   const b=mk('button','np-dot-btn'+(note.color===col?' active':''),npSwatches)
   b.type='button'
   b.style.background=col
   b.title=t('Цвет закладки','Bookmark color')
   b.onclick=()=>{
    note.color=col
    note.updatedAt=Date.now()
    scheduleSave()
    renderSwatches(note)
    renderTabs()
    npDot.style.background=col
    npDot.style.boxShadow='0 0 8px '+col
   }
  }
 }

 function renderClips(note){
  npClips.replaceChildren()
  note.clips.forEach((c,idx)=>{
   const row=mk('div','np-clip',npClips)
   const a=mk('a','np-clip-link',row)
   a.textContent='📎 '+(c.title||c.url)
   a.title=c.url
   a.href=c.url
   a.onclick=e=>{
    e.preventDefault()
    send({op:'notes-open',url:c.url})
   }
   const host=mk('span','np-clip-host',row)
   try{host.textContent=new URL(c.url).hostname.replace(/^www\./,'')}catch{host.textContent=''}
   const del=mk('button','np-clip-del',row)
   del.type='button';del.textContent='×'
   del.title=t('Убрать ссылку','Remove link')
   del.onclick=()=>{
    note.clips.splice(idx,1)
    note.updatedAt=Date.now()
    scheduleSave()
    renderClips(note)
   }
  })
 }

 function renderTodos(note,focusIndex){
  npTodos.replaceChildren()
  note.todos.forEach((item,idx)=>{
   const row=mk('div','np-todo'+(item.done?' done':''),npTodos)
   const cb=mk('input','',row)
   cb.type='checkbox';cb.checked=!!item.done
   cb.onchange=()=>{
    item.done=cb.checked
    row.classList.toggle('done',item.done)
    note.updatedAt=Date.now()
    scheduleSave()
    updateStats()
   }
   const inp=mk('input','',row)
   inp.type='text';inp.value=item.text||''
   inp.placeholder=t('Задача…','Task…')
   inp.oninput=()=>{
    item.text=inp.value
    note.updatedAt=Date.now()
    scheduleSave()
   }
   inp.onkeydown=e=>{
    if(e.key==='Enter'){
     e.preventDefault()
     note.todos.splice(idx+1,0,{text:'',done:false})
     note.updatedAt=Date.now()
     scheduleSave()
     renderTodos(note,idx+1)
     updateStats()
    }else if(e.key==='Backspace'&&!inp.value){
     e.preventDefault()
     note.todos.splice(idx,1)
     note.updatedAt=Date.now()
     scheduleSave()
     renderTodos(note,Math.max(0,idx-1))
     updateStats()
    }
   }
   const del=mk('button','np-todo-del',row)
   del.type='button';del.textContent='×'
   del.onclick=()=>{
    note.todos.splice(idx,1)
    note.updatedAt=Date.now()
    scheduleSave()
    renderTodos(note)
    updateStats()
   }
   if(focusIndex===idx)setTimeout(()=>inp.focus(),10)
  })
 }

 function releaseActiveMedia(){
  for(const el of npMediaGrid.querySelectorAll('video,audio')){
   try{el.pause();el.removeAttribute('src');el.load()}catch{}
  }
 }
 const onVisChange=()=>{
  if(document.hidden){
   releaseActiveMedia()
   if(dirtyNoteIds.size>0)persistNow({immediateDisk:true})
  }
 }
 const onBeforeUnload=e=>{
  if(unsavedInMemory){
   e.preventDefault()
   e.returnValue=''
  }
 }
 const onPageHide=()=>{
  isClosing=true
  clearTimeout(saveTimer)
  clearTimeout(backupTimer)
  clearTimeout(toastTimer)
  releaseActiveMedia()
  if(dirtyNoteIds.size>0){
   tryMirrorLocalStorage(state)
   saveDiskBackupNow(cloneState(state))
  }
  if(bc){try{bc.close()}catch{};bc=null}
  if(dbConn){try{dbConn.close()}catch{};dbConn=null}
  if(typeof prevReply==='function')window.krNetworkReply=prevReply
  document.removeEventListener('visibilitychange',onVisChange)
  window.removeEventListener('beforeunload',onBeforeUnload)
 }
 document.addEventListener('visibilitychange',onVisChange)
 window.addEventListener('beforeunload',onBeforeUnload)
 window.addEventListener('pagehide',onPageHide)

 function getBodyText(){
  // Extract plain text preserving newlines cleanly across contenteditable nodes
  let out=''
  const walk=(node,isRoot)=>{
   if(node.nodeType===3){out+=node.nodeValue;return}
   if(node.nodeType!==1)return
   const tag=node.tagName
   if(tag==='BR'){out+='\n';return}
   const isBlock=!isRoot&&(tag==='DIV'||tag==='P')
   if(isBlock&&out.length&&!out.endsWith('\n'))out+='\n'
   for(const ch of node.childNodes)walk(ch,false)
  }
  walk(npBody,true)
  return out.replace(/\r\n/g,'\n').replace(/\u00a0/g,' ')
 }

 function getCaretCharOffset(){
  const sel=window.getSelection()
  if(!sel||!sel.rangeCount||!npBody.contains(sel.anchorNode))return -1
  const r=sel.getRangeAt(0).cloneRange()
  r.selectNodeContents(npBody)
  r.setEnd(sel.anchorNode,sel.anchorOffset)
  const frag=r.cloneContents()
  const tmp=document.createElement('div')
  tmp.appendChild(frag)
  let s=''
  const w=(n,root)=>{
   if(n.nodeType===3){s+=n.nodeValue;return}
   if(n.nodeType!==1)return
   if(n.tagName==='BR'){s+='\n';return}
   if(!root&&(n.tagName==='DIV'||n.tagName==='P')&&s.length&&!s.endsWith('\n'))s+='\n'
   for(const c of n.childNodes)w(c,false)
  }
  w(tmp,true)
  return s.length
 }

 function setCaretCharOffset(target){
  if(target<0)return
  let left=target
  const sel=window.getSelection()
  if(!sel)return
  const range=document.createRange()
  let placed=false
  const walk=node=>{
   if(placed)return
   if(node.nodeType===3){
    const len=node.nodeValue.length
    if(left<=len){range.setStart(node,left);range.collapse(true);placed=true}
    else left-=len
    return
   }
   if(node.nodeType===1&&node.tagName==='BR'){
    if(left<=1){range.setStartAfter(node);range.collapse(true);placed=true}
    else left-=1
    return
   }
   for(const c of node.childNodes){walk(c);if(placed)return}
  }
  walk(npBody)
  if(!placed){range.selectNodeContents(npBody);range.collapse(false)}
  sel.removeAllRanges()
  sel.addRange(range)
 }

 // Render note body with real clickable links directly inline (zero innerHTML, 100% CSP safe)
 function renderBodyWithLinks(text,restoreCaret){
  const str=String(text||'')
  const frag=document.createDocumentFragment()
  if(str){
   URL_RE.lastIndex=0
   let last=0,m
   while((m=URL_RE.exec(str))!==null){
    if(m.index>last)frag.appendChild(document.createTextNode(str.slice(last,m.index)))
    const parsed=normalizeInlineHref(m[0])
    if(parsed){
     const a=document.createElement('a')
     a.className='np-inline-a'
     a.href=parsed.href
     a.dataset.href=parsed.href
     a.title=t('Открыть: ','Open: ')+parsed.href
     a.textContent=parsed.raw
     frag.appendChild(a)
     if(parsed.trail)frag.appendChild(document.createTextNode(parsed.trail))
    }else{
     frag.appendChild(document.createTextNode(m[0]))
    }
    last=m.index+m[0].length
   }
   if(last<str.length)frag.appendChild(document.createTextNode(str.slice(last)))
  }
  npBody.replaceChildren(frag)
  if(typeof restoreCaret==='number'&&restoreCaret>=0){
   setCaretCharOffset(restoreCaret)
  }
 }

 function fmtFileSize(bytes){
  if(bytes>=1024*1024)return (bytes/(1024*1024)).toFixed(1)+(isEn?' MB':' МБ')
  return Math.max(1,Math.round(bytes/1024))+(isEn?' KB':' КБ')
 }

 function renderAttachments(note){
  releaseActiveMedia()
  npMediaGrid.replaceChildren()
  const list=Array.isArray(note.attachments)?note.attachments:[]
  if(!list.length)return
  for(const att of list){
   const url=mediaUrlFor(att)
   if(!url)continue
   const card=mk('div','np-media-card kind-'+att.kind,npMediaGrid)
   const del=mk('button','np-media-del',card)
   del.type='button';del.textContent='×'
   del.title=t('Удалить вложение с диска','Delete attachment from disk')
   del.onclick=async e=>{
    e.stopPropagation()
    note.attachments=note.attachments.filter(x=>x.id!==att.id)
    note.updatedAt=Date.now()
    markNoteDirty(note.id)
    await persistNow({immediateDisk:true})
    await deleteStoredMedia(att)
    renderAttachments(note)
    updateStats()
    showToast(t('Вложение удалено','Attachment deleted'))
   }
   if(att.kind==='image'){
    const img=mk('img','np-media-img',card)
    img.loading='lazy'
    img.src=url;img.alt=att.name
    img.onclick=()=>{
     npLbImg.src=url
     npLbName.textContent=att.name
     npLbDl.onclick=()=>{const a=document.createElement('a');a.href=url;a.download=att.name||'image.png';a.click()}
     npLightbox.hidden=false
    }
    const cap=mk('div','np-media-cap',card)
    cap.textContent=att.name+(att.size?(' · '+fmtFileSize(att.size)):'')
   }else{
    // Strict on-demand loading for video & audio: zero disk read / decoder RAM until user clicks play!
    const stub=mk('button','np-media-stub',card)
    stub.type='button'
    const ico=mk('span','np-stub-ico',stub)
    ico.textContent=att.kind==='video'?'▶':'♪'
    const meta=mk('span','np-stub-meta',stub)
    const nameEl=mk('span','np-stub-name',meta)
    nameEl.textContent=att.name
    const subEl=mk('span','np-stub-sub',meta)
    subEl.textContent=(att.kind==='video'?t('Видео','Video'):t('Аудио','Audio'))+(att.size?(' · '+fmtFileSize(att.size)):'')+' · '+t('Нажми для загрузки','Click to load')
    stub.onclick=()=>{
     stub.remove()
     if(att.kind==='video'){
      const v=mk('video','np-media-vid',card)
      v.src=url;v.controls=true;v.autoplay=true;v.preload='metadata'
      const cap=mk('div','np-media-cap',card)
      cap.textContent='🎬 '+att.name+(att.size?(' · '+fmtFileSize(att.size)):'')
     }else{
      const cap=mk('div','np-media-cap',card)
      cap.textContent='♪ '+att.name+(att.size?(' · '+fmtFileSize(att.size)):'')
      const a=mk('audio','np-media-aud',card)
      a.src=url;a.controls=true;a.autoplay=true;a.preload='metadata'
     }
    }
   }
  }
 }

 async function attachFiles(files){
  const n=activeNote()
  if(!Array.isArray(n.attachments))n.attachments=[]
  let added=0
  for(const f of files){
   if(!f||!f.size)continue
   if(f.size>MAX_FILE_BYTES){
    showToast(t('Файл больше 64 МБ пропущен (используй кнопку «Медиа»)','File over 64 MB skipped (use Media button)'))
    continue
   }
   const mime=(f.type||'').toLowerCase()
   let kind=''
   if(mime.startsWith('image/'))kind='image'
   else if(mime.startsWith('video/'))kind='video'
   else if(mime.startsWith('audio/'))kind='audio'
   else continue
   const name=f.name||(kind==='image'?(t('Скриншот ','Screenshot ')+new Date().toLocaleTimeString().replace(/:/g,'-')+'.png'):(kind+'.bin'))
   try{
    const dataBase64=await readFileAsBase64(f)
    const r=await send({op:'notes-media-save',name,mime,dataBase64},30000)
    if(r&&r.ok&&r.fileName){
     n.attachments.push({id:r.id,fileName:r.fileName,kind:r.kind||kind,name:r.name||name,mime:r.mime||mime,size:Number(r.size)||f.size,addedAt:Date.now()})
     added++
    }else{
     showToast(t('Не удалось сохранить вложение','Could not save attachment'),true)
    }
   }catch{
    showToast(t('Не удалось сохранить вложение','Could not save attachment'),true)
   }
  }
  if(added>0){
   n.updatedAt=Date.now()
   markNoteDirty(n.id)
   await persistNow({immediateDisk:true})
   renderAttachments(n)
   updateStats()
   showToast(added===1?t('Вложение сохранено локально','Attachment saved locally'):t('Прикреплено файлов: '+added,'Attached files: '+added))
  }
 }

 function renderSheet(animate){
  const n=activeNote()
  if(animate){
   npSheet.classList.remove('turning')
   void npSheet.offsetWidth
   npSheet.classList.add('turning')
  }
  npDot.style.background=n.color||COLORS[0]
  npDot.style.boxShadow='0 0 8px '+(n.color||COLORS[0])
  npDate.textContent=fmtDate(n.createdAt)
  npTitle.value=n.title||''
  renderBodyWithLinks(n.body||'')
  npDelBtn.title=t('Удалить лист','Delete sheet')
  npDelBtn.style.color=''
  renderSwatches(n)
  renderClips(n)
  renderTodos(n)
  renderAttachments(n)
  updateStats()
 }

 function syncPaperUi(){
  app.dataset.paper=state.paper
  app.dataset.ruling=state.ruling
  npPaperBtn.replaceChildren(mkSvg(state.paper==='dark'?ICON_DEFS.sun:ICON_DEFS.moon))
  const label=state.paper==='dark'
   ? t('Светлая бумага (Пергамент)','Warm cream paper')
   : t('Ночная бумага (Молескин)','Dark moleskine paper')
  npPaperBtn.title=label
  npPaperBtn.setAttribute('aria-label',label)
  npRulingBtn.textContent=RULING_NAMES[state.ruling]||RULING_NAMES.lines
 }

 // Events
 npTitle.oninput=()=>{
  const n=activeNote()
  n.title=npTitle.value
  n.updatedAt=Date.now()
  scheduleSave()
  renderTabs()
 }
 npBody.oninput=e=>{
  const n=activeNote()
  const txt=getBodyText()
  if(/(?:^|\n)-\s*\[\s*\]\s$/.test(txt)){
   n.body=txt.replace(/(?:^|\n)-\s*\[\s*\]\s$/,'')
   renderBodyWithLinks(n.body,n.body.length)
   n.todos.push({text:'',done:false})
   n.updatedAt=Date.now()
   scheduleSave()
   renderTodos(n,n.todos.length-1)
   updateStats()
   return
  }
  n.body=txt
  n.updatedAt=Date.now()
  scheduleSave()
  updateStats()
  // Live-linkify inline as soon as user finishes a word/line (space or Enter)
  const ch=e&&e.data
  if(ch===' '||e?.inputType==='insertParagraph'||e?.inputType==='insertLineBreak'){
   const pos=getCaretCharOffset()
   renderBodyWithLinks(n.body,pos)
  }
 }
 npBody.addEventListener('blur',()=>{
  const n=activeNote()
  const txt=getBodyText()
  n.body=txt
  renderBodyWithLinks(txt)
  if(dirtyNoteIds.size>0)persistNow()
 })
 // Clicking directly on any inline link opens it in a browser tab! (Alt+Click edits link text)
 npBody.addEventListener('click',e=>{
  const a=e.target&&e.target.closest?e.target.closest('a.np-inline-a'):null
  if(a&&!e.altKey){
   e.preventDefault()
   e.stopPropagation()
   const href=a.dataset.href||a.href
   if(href)send({op:'notes-open',url:href})
  }
 })
 // Paste screenshots/media files OR plain text (zero messy HTML) directly into Notebook!
 document.addEventListener('paste',e=>{
  const items=e.clipboardData?.items
  if(items){
   const files=[]
   for(const it of items){
    if(it.kind==='file'){
     const f=it.getAsFile()
     if(f&&/^(image|video|audio)\//i.test(f.type||''))files.push(f)
    }
   }
   if(files.length){
    e.preventDefault()
    attachFiles(files)
    return
   }
  }
  if(document.activeElement===npBody||npBody.contains(document.activeElement)){
   const plain=e.clipboardData?.getData('text/plain')
   if(typeof plain==='string'){
    e.preventDefault()
    const pos=getCaretCharOffset()
    const cur=getBodyText()
    const insAt=pos>=0?pos:cur.length
    const next=cur.slice(0,insAt)+plain+cur.slice(insAt)
    const n=activeNote()
    n.body=next;n.updatedAt=Date.now()
    renderBodyWithLinks(next,insAt+plain.length)
    scheduleSave();updateStats()
   }
  }
 })
 npAddMedia.onclick=async()=>{
  const r=await send({op:'notes-media-pick'},120000)
  if(r&&r.ok&&Array.isArray(r.items)&&r.items.length){
   const n=activeNote()
   if(!Array.isArray(n.attachments))n.attachments=[]
   for(const it of r.items){
    n.attachments.push({id:it.id,fileName:it.fileName,kind:it.kind,name:it.name,mime:it.mime,size:Number(it.size)||0,addedAt:Date.now()})
   }
   n.updatedAt=Date.now()
   markNoteDirty(n.id)
   await persistNow({immediateDisk:true})
   renderAttachments(n)
   updateStats()
   showToast(r.items.length===1?t('Вложение сохранено локально','Attachment saved locally'):t('Прикреплено файлов: '+r.items.length,'Attached files: '+r.items.length))
  }else if(r&&!r.cancelled&&!r.ok){
   npFileInput.click()
  }
 }
 npFileInput.onchange=()=>{
  if(npFileInput.files&&npFileInput.files.length){
   attachFiles([...npFileInput.files])
   npFileInput.value=''
  }
 }

 npPaperBtn.onclick=()=>{
  state.paper=state.paper==='dark'?'cream':'dark'
  syncPaperUi();persistNow()
  showToast(state.paper==='dark'?t('Ночная бумага','Dark paper'):t('Тёплый пергамент','Warm cream paper'))
 }
 npRulingBtn.onclick=()=>{
  const i=(RULINGS.indexOf(state.ruling)+1)%RULINGS.length
  state.ruling=RULINGS[i]
  syncPaperUi();persistNow()
 }
 npFlipBtn.onclick=async()=>{
  const r=await send({op:'notes-flip'})
  if(r&&r.ok){
   showToast(r.right?t('Перенесено вправо','Moved right'):t('Перенесено влево','Moved left'))
  }
 }
 npCloseBtn.onclick=()=>window.close()

 npSearchBtn.onclick=()=>{
  const show=npSearchWrap.hidden
  npSearchWrap.hidden=!show
  npSearchBtn.classList.toggle('active',show)
  if(show){npSearchInput.focus();npSearchInput.select()}
  else{searchQ='';npSearchInput.value='';renderTabs()}
 }
 npSearchInput.oninput=()=>{
  searchQ=npSearchInput.value
  renderTabs()
 }
 window.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'){
   e.preventDefault()
   npSearchWrap.hidden=false
   npSearchBtn.classList.add('active')
   npSearchInput.focus();npSearchInput.select()
  }
 })

 npAddTodo.onclick=()=>{
  const n=activeNote()
  n.todos.push({text:'',done:false})
  n.updatedAt=Date.now()
  scheduleSave()
  renderTodos(n,n.todos.length-1)
  updateStats()
 }

 npGrabTab.onclick=async()=>{
  const r=await send({op:'notes-tab'})
  if(!r||!r.ok||!r.url){
   showToast(t('Открой обычный сайт на вкладке','Open a webpage first'))
   return
  }
  const n=activeNote()
  if(!n.clips.some(c=>c.url===r.url)){
   n.clips.unshift({title:r.title||r.url,url:r.url})
   n.updatedAt=Date.now()
   scheduleSave()
   renderClips(n)
   showToast(t('Ссылка прикреплена','Tab link attached'))
  }else{
   showToast(t('Уже прикреплено','Already attached'))
  }
 }

 npDelBtn.onclick=()=>{
  if(state.notes.length<=1){
   const n=activeNote()
   if(!armDel){armDel=true;npDelBtn.style.color='#E26B6B';showToast(t('Нажми ещё раз, чтобы очистить лист','Click again to clear sheet'));return}
   armDel=false
   deleteStoredMedia(n.attachments||[])
   n.title='';n.body='';n.todos=[];n.clips=[];n.attachments=[];n.updatedAt=Date.now()
   markNoteDirty(n.id)
   persistNow({immediateDisk:true});renderTabs();renderSheet(false)
   showToast(t('Лист очищен','Sheet cleared'))
   return
  }
  if(!armDel){armDel=true;npDelBtn.style.color='#E26B6B';showToast(t('Нажми ещё раз для удаления','Click again to delete'));return}
  armDel=false
  const victimId=state.activeId
  const idx=state.notes.findIndex(x=>x.id===victimId)
  const victim=state.notes[idx]
  if(victim&&Array.isArray(victim.attachments)){deleteStoredMedia(victim.attachments)}
  const delTs=Date.now()
  state.deletedIds=state.deletedIds||{}
  state.deletedIds[victimId]=delTs
  pendingDeletes[victimId]=delTs
  dirtyNoteIds.delete(victimId)
  state.notes.splice(idx,1)
  state.activeId=state.notes[Math.max(0,idx-1)].id
  persistNow({immediateDisk:true});renderTabs();renderSheet(true)
  showToast(t('Лист удалён','Sheet deleted'))
 }

 function formatMarkdown(n){
  const out=[]
  if(n.title)out.push('# '+n.title)
  if(n.clips.length){
   out.push('')
   for(const c of n.clips)out.push(`- [${c.title}](${c.url})`)
  }
  if(n.todos.length){
   out.push('')
   for(const td of n.todos)out.push(`- [${td.done?'x':' '}] ${td.text}`)
  }
  if(n.body){out.push('');out.push(n.body)}
  return out.join('\n').trim()+'\n'
 }

 npCopyBtn.onclick=async()=>{
  const text=formatMarkdown(activeNote())
  try{await navigator.clipboard.writeText(text);showToast(t('Скопировано','Copied'))}
  catch{showToast(t('Не удалось скопировать','Copy failed'),true)}
 }

 npExportBtn.onclick=()=>{
  const n=activeNote()
  const md=formatMarkdown(n)
  const slug=((n.title||'note').replace(/[^\p{L}\p{N}_-]+/gu,'_').slice(0,40))||'note'
  const url=URL.createObjectURL(new Blob([md],{type:'text/markdown;charset=utf-8'}))
  const a=document.createElement('a')
  a.href=url
  a.download=slug+'.md'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),1500)
  showToast(t('Сохранено в Загрузки','Exported .md'))
 }

 // Drag & Drop text or URLs directly from any web page onto the paper!
 npSheet.addEventListener('dragover',e=>{
  e.preventDefault()
  npSheet.classList.add('drop-hot')
 })
 npSheet.addEventListener('dragleave',()=>npSheet.classList.remove('drop-hot'))
 npSheet.addEventListener('drop',e=>{
  e.preventDefault()
  npSheet.classList.remove('drop-hot')
  const dt=e.dataTransfer
  if(!dt)return
  if(dt.files&&dt.files.length){
   const mediaFiles=[...dt.files].filter(f=>/^(image|video|audio)\//i.test(f.type||''))
   if(mediaFiles.length){attachFiles(mediaFiles);return}
  }
  const uri=(dt.getData('text/uri-list')||'').split('\n').find(l=>/^https?:\/\//i.test(l.trim()))
  const txt=(dt.getData('text/plain')||'').trim()
  const n=activeNote()
  if(uri&&(!txt||txt===uri.trim())){
   const u=uri.trim()
   if(!n.clips.some(c=>c.url===u)){
    n.clips.unshift({title:u.replace(/^https?:\/\//,'').slice(0,60),url:u})
    n.updatedAt=Date.now()
    scheduleSave();renderClips(n)
    showToast(t('Ссылка прикреплена','Link clipped'))
   }
  }else if(txt){
   n.body=(n.body?(n.body.trimEnd()+'\n\n'):'')+txt
   n.updatedAt=Date.now()
   renderBodyWithLinks(n.body)
   scheduleSave();updateStats()
   showToast(t('Текст добавлен на лист','Text added to sheet'))
  }
 })

 // Legacy storage-event fallback when another window updates localStorage
 window.addEventListener('storage',e=>{
  if(e.key!==STORE_KEY||isHydrating)return
  pullRemoteUpdate(loadedRev+1)
 })

 // Expose minimal safe diagnostics hook for automated verification (read-only + flush)
 window.__krNotesDebug={
  flush:()=>persistNow({immediateDisk:true}),
  restore:()=>restoreFromBackup(),
  getState:()=>({rev:loadedRev,unsavedInMemory,lastSaveErr,lastDiskBackupOk,notesCount:state.notes.length,alertVisible:!npAlert.hidden})
 }

 syncPaperUi()
 renderTabs()
 renderSheet(false)
 hydrateFromDurableStorage()
})()
