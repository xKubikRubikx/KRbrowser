// KRbrowser Control Center (kr://settings) — 14 categories, Singularity Design
;(()=>{
 if(location.hash==='#kr-notes'||location.hash==='#kr-studio'||location.hash==='#kr-vpn-popup')return
 if(location.protocol!=='chrome:'||location.hostname!=='new-tab-page-third-party')return
 const isEn=()=>document.documentElement.lang!=='ru'
 const L=(ru,en)=>isEn()?en:ru

 let reqId=90000
 const pending=new Map()
 const prevReply=window.krNetworkReply
 window.krNetworkReply=(token,reply)=>{
  if(pending.has(token)){
   const fn=pending.get(token);pending.delete(token);fn(reply);return
  }
  if(typeof prevReply==='function')prevReply(token,reply)
 }
 function netCall(cmd){
  if(typeof window.chrome?.send!=='function')return Promise.resolve({ok:false})
  return new Promise(resolve=>{
   const id=++reqId
   const ms=cmd&&cmd.op==='update-install'?600000:15000
   const timer=setTimeout(()=>{pending.delete(id);resolve({ok:false,error:'timeout'})},ms)
   pending.set(id,r=>{clearTimeout(timer);resolve(r)})
   window.chrome.send('krNetwork',[id,cmd])
  })
 }

 const SVG_NS='http://www.w3.org/2000/svg'
 function makeSvg(size,specs,stroke='currentColor',sw='1.6'){
  const s=document.createElementNS(SVG_NS,'svg')
  s.setAttribute('viewBox','0 0 24 24');s.setAttribute('width',String(size));s.setAttribute('height',String(size))
  s.setAttribute('fill','none');s.setAttribute('stroke',stroke);s.setAttribute('stroke-width',sw)
  s.setAttribute('stroke-linecap','round');s.setAttribute('stroke-linejoin','round')
  s.setAttribute('aria-hidden','true')
  for(const [tag,attrs] of specs){
   const n=document.createElementNS(SVG_NS,tag)
   for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v)
   s.appendChild(n)
  }
  return s
 }
 function makeCubeSvg(size){
  const s=document.createElementNS(SVG_NS,'svg')
  s.setAttribute('viewBox','0 0 32 32');s.setAttribute('width',String(size));s.setAttribute('height',String(size))
  s.setAttribute('aria-hidden','true')
  const mk=(tag,attrs)=>{const n=document.createElementNS(SVG_NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n}
  s.append(
   mk('polygon',{points:'16,3 28,9.5 16,16 4,9.5',fill:'#DCEAF6'}),
   mk('polygon',{points:'4,9.5 16,16 16,29 4,22.5',fill:'#7E93A8'}),
   mk('polygon',{points:'28,9.5 28,22.5 16,29 16,16',fill:'#273649'}),
   mk('path',{d:'M16,3 L28,9.5 L28,22.5 L16,29 L4,22.5 L4,9.5 Z M16,16 L16,29 M16,16 L28,9.5 M16,16 L4,9.5',fill:'none',stroke:'rgba(225,244,255,0.6)','stroke-width':'1.1','stroke-linejoin':'round'})
  )
  return s
 }
 const SVG_ICONS={
  profile:[['circle',{cx:'12',cy:'8',r:'4'}],['path',{d:'M5 20c0-3.5 3.1-6 7-6s7 2.5 7 6'}]],
  appearance:[['path',{d:'M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z'}]],
  tabs:[['rect',{x:'3',y:'4',width:'18',height:'16',rx:'2.5'}],['path',{d:'M3 9h18M10 4v5'}]],
  dock:[['rect',{x:'3',y:'4',width:'18',height:'16',rx:'2.5'}],['path',{d:'M9 4v16M5.5 8.5h1M5.5 12h1M5.5 15.5h1'}]],
  privacy:[['path',{d:'M12 3l7 3v5c0 4.6-3 8.5-7 10-4-1.5-7-5.4-7-10V6l7-3z'}]],
  vpn:[['circle',{cx:'12',cy:'12',r:'2.2'}],['path',{d:'M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.5 5.5a9.2 9.2 0 0 0 0 13M18.5 5.5a9.2 9.2 0 0 1 0 13'}]],
  performance:[['path',{d:'M13 2L4 14h7l-1 8 10-12h-7l0-8z'}]],
  passwords:[['circle',{cx:'8',cy:'12',r:'3.5'}],['path',{d:'M11.5 12H21M17 12v3M20 12v2.5'}]],
  search:[['circle',{cx:'10.5',cy:'10.5',r:'6.5'}],['path',{d:'M15.5 15.5L21 21'}]],
  languages:[['circle',{cx:'12',cy:'12',r:'9'}],['path',{d:'M3.6 9h16.8M3.6 15h16.8M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18'}]],
  downloads:[['path',{d:'M12 4v11m0 0l-4-4m4 4l4-4M4 19h16'}]],
  extensions:[['path',{d:'M14 4a2 2 0 1 1 4 0v2h2v5h-2a2 2 0 1 0 0 4h2v5H4v-5h2a2 2 0 1 0 0-4H4V6h5V4a2 2 0 1 1 4 0v2h1z'}]],
  import:[['path',{d:'M4 17l4 4 4-4M8 21V7M20 7l-4-4-4 4M16 3v14'}]],
  system:[['circle',{cx:'12',cy:'12',r:'3'}],['path',{d:'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z'}]],
  about:[['circle',{cx:'12',cy:'12',r:'9'}],['path',{d:'M12 16v-4M12 8h.01'}]]
 }

 const quickIcons={
  krControlCenterOpen:SVG_ICONS.system,krAtmoOpen:SVG_ICONS.appearance,
  krVpn:SVG_ICONS.vpn,krShieldOpen:SVG_ICONS.privacy,krPerfOpen:SVG_ICONS.performance,
  krAutoImpOpen:SVG_ICONS.import,krVotOpen:SVG_ICONS.languages,language:SVG_ICONS.languages,
  downloads:SVG_ICONS.downloads,settings:SVG_ICONS.tabs,
  history:[['path',{d:'M3 11a9 9 0 1 1 3 8M3 5v6h6M12 7v5l3 2'}]],
  marks:[['path',{d:'M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4Z'}]],
  krColorsOpen:[['circle',{cx:12,cy:12,r:9}],['path',{d:'M12 3v18M16 6v12'}]]
 }
 function decorateQuickMenu(){
  for(const button of document.querySelectorAll('#krNavDrawer button')){
   const icon=quickIcons[button.id]
   if(!icon||button.querySelector('svg'))continue
   const label=button.textContent.replace(/^(?:✦|⚙|◷|★|↓|◈|◐|⚡|⇄|文|🎨|🌐)\s*/u,'')
   button.replaceChildren(makeSvg(17,icon),label)
  }
 }
 decorateQuickMenu()
 document.getElementById('krMenuToggle')?.addEventListener('contextmenu',decorateQuickMenu)
 document.getElementById('krMenuToggle')?.addEventListener('click',decorateQuickMenu)

 const reduceMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.classList.contains('kr-reduced')
 const CATEGORIES=[
  {id:'profile',ru:'Профиль',en:'Profile',kw:'профиль аккаунт google локальный данные очистить profile account local data clear'},
  {id:'appearance',ru:'Персонализация',en:'Personalization',kw:'тема планеты земля марс сатурн затмение солнце сингулярность акцент прозрачность анимация фон закладки цвета theme worlds planets earth mars saturn accent bookmarks'},
  {id:'tabs',ru:'Вкладки',en:'Tabs',kw:'вкладки запуск восстановить стартовая табло плитки анимации tabs startup restore speed dial tiles'},
  {id:'dock',ru:'KR Dock',en:'KR Dock',kw:'dock панель боковая приложения telegram whatsapp vk discord chatgpt gemini gmail яндекс почта sidebar web apps'},
  {id:'privacy',ru:'Приватность',en:'Privacy',kw:'безопасность защита приватность щит cookie safe browsing фишинг телеметрия фингерпринт security shield fingerprint telemetry'},
  {id:'vpn',ru:'VPN и сеть',en:'VPN & Network',kw:'vpn прокси подписка серверы страны dns doh нуц минцифры сеть proxy subscription servers countries network'},
  {id:'downloads',ru:'Загрузки',en:'Downloads',kw:'загрузки скачать папка сохранять exe msi downloads folder save'},
  {id:'extensions',ru:'Расширения',en:'Extensions',kw:'расширения плагины chrome web store магазин extensions plugins store'},
  {id:'system',ru:'Система',en:'System',kw:'система gpu аппаратное ускорение фоновые процессы флаги движок system hardware acceleration background flags engine'},
  {id:'performance',ru:'Память и ускорение',en:'Performance',kw:'память выгрузка вкладок ускорение оптимизация производительность анимации memory tab sleep performance optimization'},
  {id:'passwords',ru:'Пароли и формы',en:'Passwords',kw:'пароли логины csv автозаполнение карты cvc менеджер паролей passwords logins autofill cards'},
  {id:'search',ru:'Поиск и перевод',en:'Search & Translate',kw:'поиск яндекс google duckduckgo перевод видео переводчик субтитры озвучка голос captions voiceover vot search yandex translate video layout'},
  {id:'languages',ru:'Языки',en:'Languages',kw:'язык русский english локаль перевод автоматический windows language locale auto russian english'},
  {id:'import',ru:'Импорт и копии',en:'Import & Backup',kw:'импорт перенос яндекс chrome edge табло закладки история резервная копия import backup restore bookmarks history'},
  {id:'about',ru:'О KRbrowser',en:'About KRbrowser',kw:'поддержка группа VK KRStudio донат support donate о браузере версия обновление лицензия chromium открытый код аудит google about version update license'}
 ]

 let root=null,navEl=null,bodyEl=null,statusEl=null,searchEl=null,heroRaf=0,heroTimer=0,ccFocused=true
 let resumeHeroFn=null,repaintPersCanvases=null
 let activeCat='appearance',query='',state={},vpnInfo={status:null,count:0,subs:0},perfState=null,updState=null,dockState=null,dockEditApp=null

 function stopHeroAnim(){
  if(heroRaf){cancelAnimationFrame(heroRaf);heroRaf=0}
  if(heroTimer){clearTimeout(heroTimer);heroTimer=0}
 }
 window.addEventListener('blur',()=>{ccFocused=false;stopHeroAnim()})
 window.addEventListener('focus',()=>{ccFocused=true;if(resumeHeroFn)resumeHeroFn()})
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden)stopHeroAnim()
  else if(resumeHeroFn)resumeHeroFn()
 })

 function setStatus(msg){
  if(!statusEl)return
  statusEl.textContent=msg
  clearTimeout(setStatus._t)
  setStatus._t=setTimeout(()=>{if(statusEl)statusEl.textContent=''},2600)
 }

 async function loadAll(){
  const [st,vs,vl,pf,up,dk]=await Promise.all([
   netCall({op:'kr-settings-read'}),
   netCall({op:'status'}),
   netCall({op:'list'}),
   netCall({op:'perf-read'}),
   netCall({op:'update-read'}),
   netCall({op:'dock-read'})
  ])
  if(st&&st.ok)state=st
  vpnInfo={
   status:vs&&vs.ok?vs:null,
   count:vl&&vl.ok&&Array.isArray(vl.servers)?vl.servers.length:0,
   subs:vl&&vl.ok&&Array.isArray(vl.subscriptions)?vl.subscriptions.length:0
  }
  if(pf&&pf.ok)perfState=pf
  if(up&&up.ok)updState=up
  if(dk&&dk.ok)dockState=dk
 }

 async function savePref(patch){
  const res=await netCall(Object.assign({op:'kr-settings-set'},patch))
  if(res&&res.ok){
   state=res
   if(typeof patch.reducedMotion==='boolean'){
    document.documentElement.classList.toggle('kr-reduced',patch.reducedMotion)
   }
   setStatus(L('✓ Сохранено','✓ Saved'))
  }else{
   setStatus(L('Не удалось сохранить параметр','Could not save setting'))
  }
 }

 // Match the same line weight across action buttons and navigation.
 const actionIcons={
  '◎':SVG_ICONS.vpn,'⚡':SVG_ICONS.performance,'⇄':SVG_ICONS.import,
  '◈':SVG_ICONS.privacy,'⚿':SVG_ICONS.passwords,'↓':SVG_ICONS.downloads,'❖':SVG_ICONS.extensions,
  '+':[['path',{d:'M5 12h14M12 5v14'}]],
  '↻':[['path',{d:'M20 10a8 8 0 1 0 0 5M20 4v6h-6'}]],
  '×':[['path',{d:'M6 6l12 12M6 18 18 6'}]]
 }
 function actionLabel(button,text){
  const icon=actionIcons[text?.[0]]
  if(icon)button.replaceChildren(makeSvg(16,icon),text.slice(1).trimStart())
  else button.textContent=text
 }
 function makeEl(tag,parent,cls,text){
  const n=document.createElement(tag)
  if(cls)n.className=cls
  if(text!==undefined){
   if(tag==='button')actionLabel(n,text)
   else n.textContent=text
  }
  if(parent)parent.appendChild(n)
  return n
 }

 function card(parent,title){
  const c=makeEl('section',parent,'kr-cc-card')
  if(title)makeEl('h3',c,'',title)
  return c
 }

 function toggleRow(parent,title,desc,checked,onChange){
  const r=makeEl('div',parent,'kr-cc-row')
  const info=makeEl('div',r,'kr-cc-row-info')
  makeEl('div',info,'kr-cc-row-title',title)
  if(desc)makeEl('div',info,'kr-cc-row-desc',desc)
  const sw=makeEl('label',r,'kr-cc-switch')
  const inp=makeEl('input',sw)
  inp.type='checkbox';inp.checked=!!checked
  inp.onchange=()=>onChange(inp.checked,inp)
  makeEl('span',sw,'kr-cc-slider')
  return r
 }

 function selectRow(parent,title,desc,options,value,onChange){
  const r=makeEl('div',parent,'kr-cc-row')
  const info=makeEl('div',r,'kr-cc-row-info')
  makeEl('div',info,'kr-cc-row-title',title)
  if(desc)makeEl('div',info,'kr-cc-row-desc',desc)
  const sel=makeEl('select',r,'kr-cc-select')
  for(const [val,label] of options){
   const o=makeEl('option',sel,'',label);o.value=String(val)
   if(String(val)===String(value))o.selected=true
  }
  sel.onchange=()=>onChange(sel.value)
  return r
 }

 function buttonRow(parent,title,desc,btnText,onClick,primary=false){
  const r=makeEl('div',parent,'kr-cc-row')
  const info=makeEl('div',r,'kr-cc-row-info')
  makeEl('div',info,'kr-cc-row-title',title)
  if(desc)makeEl('div',info,'kr-cc-row-desc',desc)
  const b=makeEl('button',r,'kr-cc-btn'+(primary?' primary':''),btnText)
  b.type='button';b.onclick=onClick
  return r
 }

 function openUrl(url){
  window.location.href=url
 }

 function triggerNativeDialog(id){
  closeCenter()
  setTimeout(()=>{document.getElementById(id)?.click()},40)
 }

 function renderCategory(catId){
  const wrap=makeEl('div',null,'kr-cc-inner')
  const meta=CATEGORIES.find(c=>c.id===catId)||CATEGORIES[0]
  const head=makeEl('div',wrap,'kr-cc-head')
  const hLeft=makeEl('div',head,'kr-section-title')
  if(SVG_ICONS[meta.id])hLeft.append(makeSvg(22,SVG_ICONS[meta.id]))
  makeEl('h2',hLeft,'',L(meta.ru,meta.en))
  statusEl=makeEl('div',head,'kr-cc-status')

  if(catId==='profile'){
   const c1=card(wrap,L('Локальный профиль KRbrowser','Local KRbrowser Profile'))
   const r1=makeEl('div',c1,'kr-cc-row')
   const i1=makeEl('div',r1,'kr-cc-row-info')
   makeEl('div',i1,'kr-cc-row-title',L('Независимый локальный профиль','Independent local profile'))
   makeEl('div',i1,'kr-cc-row-desc',L('Ваши закладки, история, табло и настройки хранятся только на этом компьютере — без привязки к аккаунту Google и облачной синхронизации.','Bookmarks, history, tiles and settings stay locally on this PC without Google account binding.'))
   makeEl('span',r1,'kr-cc-pill ok',L('● Автономный режим','● Local only'))
   if(state.profilePath){
    const rP=makeEl('div',c1,'kr-cc-row')
    const iP=makeEl('div',rP,'kr-cc-row-info')
    makeEl('div',iP,'kr-cc-row-title',L('Каталог профиля','Profile directory'))
    makeEl('div',iP,'kr-cc-row-desc',state.profilePath)
   }
   toggleRow(c1,
    L('Разрешить встроенный вход в аккаунт браузера','Allow built-in browser account sign-in'),
    L('Отключено по умолчанию для независимости от сервисов Google. Обычный вход на YouTube, Gmail и другие сайты работает всегда.','Off by default for Google service independence. Signing into YouTube, Gmail and websites always works.'),
    state.signinAllowed,
    v=>savePref({signinAllowed:v})
   )
   toggleRow(c1,
    L('Подсказки Google при ошибках адресов','Google navigation error suggestions'),
    L('Отключено по умолчанию — KRbrowser не отправляет опечатки URL на серверы Google.','Off by default — KRbrowser does not send mistyped URLs to Google.'),
    state.alternateErrorPages,
    v=>savePref({alternateErrorPages:v})
   )
   buttonRow(c1,
    L('Очистка истории и данных сайтов','Clear browsing data'),
    L('Удалить cookies, кэш и историю посещений за выбранный период.','Remove cookies, cache and browsing history.'),
    L('Очистить данные…','Clear data…'),
    ()=>openUrl('chrome://settings/clearBrowserData')
   )
  }

  if(catId==='appearance'){
   const atmo=window.krAtmosphere
   const cfg=atmo?atmo.get():{mode:'earth',season:'off',noAnim:false,accent:'#5BB6F5',opacity:60,compact:false}
   const worldNames={
    earth:L('Земля','Earth'),mars:L('Марс','Mars'),saturn:L('Сатурн','Saturn'),
    eclipse:L('Затмение','Eclipse'),singularity:L('Сингулярность','Singularity'),
    sun:L('Солнце','Sun'),frozen:L('Морозный космос','Frozen Space'),
    deep:L('Глубокий космос','Deep Space'),minimal:L('Статичный фон','Minimal Static')
   }
   const customBgMatch=(document.body.style.backgroundImage||'').match(/url\(["']?(data:image\/[^"')]+)["']?\)/)
   let customBgUrl=customBgMatch?customBgMatch[1]:''

   // Hidden image picker for "Сменить фон" / "+ Свой фон"
   const bgInput=document.createElement('input')
   bgInput.type='file';bgInput.accept='image/png,image/jpeg,image/webp';bgInput.hidden=true
   wrap.appendChild(bgInput)
   bgInput.onchange=async()=>{
    const f=bgInput.files&&bgInput.files[0]
    if(!f||f.size>8*1024*1024){setStatus(L('Файл слишком большой (макс. 8 МБ)','File too large (max 8 MB)'));return}
    const r=new FileReader()
    r.onload=async()=>{
     const url=String(r.result||'')
     if(!/^data:image\/(png|jpeg|webp);base64,/.test(url))return
     customBgUrl=url
     if(window.krBoardStore&&typeof window.krBoardStore.set==='function'){
      await window.krBoardStore.set({bg:url})
     }else{
      document.body.style.backgroundImage=`url("${url}")`
      document.body.style.backgroundSize='cover'
      document.body.style.backgroundPosition='center'
     }
     atmo&&atmo.sync&&atmo.sync()
     setStatus(L('✓ Установлен свой фон','✓ Custom background applied'))
     render()
    }
    r.readAsDataURL(f)
   }

   // 1. Live Hero Preview Banner matching 02-Personalization.png
   const hero=makeEl('div',wrap,'kr-pers-hero')
   const heroCanvas=makeEl('canvas',hero,'kr-pers-hero-canvas')
   heroCanvas.width=860;heroCanvas.height=220
   if(customBgUrl){
    const img=makeEl('img',hero,'kr-pers-hero-img')
    img.src=customBgUrl;heroCanvas.style.display='none'
   }
   const heroOverlay=makeEl('div',hero,'kr-pers-hero-overlay')
   const heroTitle=makeEl('h3',heroOverlay,'kr-pers-hero-title',customBgUrl?L('Свой фон','Custom background'):(worldNames[cfg.mode]||worldNames.earth))
   const heroActs=makeEl('div',heroOverlay,'kr-pers-hero-actions')
   const changeBtn=makeEl('button',heroActs,'kr-pers-hero-btn')
   changeBtn.type='button'
   changeBtn.append(
    makeSvg(15,[['rect',{x:'3',y:'5',width:'18',height:'14',rx:'2'}],['circle',{cx:'8.5',cy:'10',r:'1.5'}],['path',{d:'M21 15l-5-5L5 19'}]]),
    document.createTextNode(L('Сменить фон','Change background'))
   )
   changeBtn.onclick=()=>bgInput.click()
   if(customBgUrl){
    const clrBtn=makeEl('button',heroActs,'kr-pers-hero-btn',L('Вернуть планету','Back to planet'))
    clrBtn.type='button'
    clrBtn.onclick=async()=>{
     customBgUrl=''
     if(window.krBoardStore&&typeof window.krBoardStore.set==='function')await window.krBoardStore.set({bg:''})
     document.body.style.backgroundImage=''
     atmo&&atmo.sync&&atmo.sync()
     setStatus(L('✓ Возвращена орбитальная сцена','✓ Orbital world restored'))
     render()
    }
   }

   // Live hero preview render loop (timer-paced ~30 FPS VSync — avoids 100Hz rAF busy-polling)
   let heroT=0,heroLast=performance.now()
   function paintHero(now){
    heroRaf=0
    if(!root||root.hidden||activeCat!=='appearance'||customBgUrl||document.hidden||!ccFocused)return
    const c=atmo?atmo.get():cfg
    if(reduceMotion()||c.noAnim||c.mode==='minimal')return
    heroT+=Math.min(0.1,(now-heroLast)*0.001)
    heroLast=now
    atmo&&atmo.renderPreview&&atmo.renderPreview(heroCanvas,c.mode,1.0,heroT)
    heroTimer=setTimeout(()=>{
     heroTimer=0
     if(!root||root.hidden||activeCat!=='appearance'||customBgUrl||document.hidden||!ccFocused)return
     heroRaf=requestAnimationFrame(paintHero)
    },28)
   }
   resumeHeroFn=()=>{
    stopHeroAnim()
    const c=atmo?atmo.get():cfg
    if(!root||root.hidden||activeCat!=='appearance'||customBgUrl||document.hidden||!ccFocused)return
    if(!reduceMotion()&&!c.noAnim&&c.mode!=='minimal'){
     heroLast=performance.now()
     heroRaf=requestAnimationFrame(paintHero)
    }
   }
   repaintPersCanvases=()=>{
    if(!root||root.hidden||activeCat!=='appearance'||!atmo||!atmo.renderPreview)return
    const c=atmo.get()
    if(!customBgUrl&&heroCanvas.isConnected)atmo.renderPreview(heroCanvas,c.mode,1.0,heroT)
    for(const btn of strip.querySelectorAll('.kr-pers-thumb-item[data-world]')){
     const cv=btn.querySelector('canvas')
     if(cv)atmo.renderPreview(cv,btn.dataset.world,2.0,1.2)
    }
   }
   if(!customBgUrl&&atmo&&atmo.renderPreview){
    atmo.renderPreview(heroCanvas,cfg.mode,1.0,0)
    if(!reduceMotion()&&!cfg.noAnim&&cfg.mode!=='minimal'&&ccFocused)heroRaf=requestAnimationFrame(paintHero)
   }

   // 2. Primary 6-card Scene Thumbnail Strip (Earth, Mars, Saturn, Eclipse, Singularity, + Custom)
   const strip=makeEl('div',wrap,'kr-pers-strip')
   const primaryWorlds=['earth','mars','saturn','eclipse','singularity']
   const thumbItems=[]
   async function selectWorld(id){
    if(customBgUrl){
     customBgUrl=''
     if(window.krBoardStore&&typeof window.krBoardStore.set==='function')await window.krBoardStore.set({bg:''})
     document.body.style.backgroundImage=''
    }
    atmo&&atmo.setMode(id)
    setStatus(L('✓ Мир: ','✓ World: ')+(worldNames[id]||id))
    render()
   }
   for(const id of primaryWorlds){
    const item=makeEl('button',strip,'kr-pers-thumb-item'+(!customBgUrl&&cfg.mode===id?' active':''))
    item.type='button';item.dataset.world=id
    const box=makeEl('div',item,'kr-pers-thumb-box')
    const cv=makeEl('canvas',box);cv.width=220;cv.height=138
    atmo&&atmo.renderPreview&&atmo.renderPreview(cv,id,2.0,1.2)
    makeEl('span',box,'kr-pers-check','✓')
    makeEl('span',item,'kr-pers-thumb-label',worldNames[id])
    item.onclick=()=>selectWorld(id)
    thumbItems.push(item)
   }
   const plusItem=makeEl('button',strip,'kr-pers-thumb-item'+(customBgUrl?' active':''))
   plusItem.type='button'
   const plusBox=makeEl('div',plusItem,'kr-pers-thumb-box')
   makeEl('div',plusBox,'kr-pers-thumb-plus','+')
   makeEl('span',plusBox,'kr-pers-check','✓')
   makeEl('span',plusItem,'kr-pers-thumb-label',L('Свой фон','Custom'))
   plusItem.onclick=()=>bgInput.click()

   // Extra existing worlds strip (Sun, Frozen, Deep, Minimal)
   const extraRow=makeEl('div',wrap,'kr-pers-extra-worlds')
   makeEl('span',extraRow,'kr-pers-extra-lbl',L('Также:','More:'))
   for(const id of ['sun','frozen','deep','minimal']){
    const ch=makeEl('button',extraRow,'kr-pers-chip'+(!customBgUrl&&cfg.mode===id?' active':''),worldNames[id])
    ch.type='button'
    ch.onclick=()=>selectWorld(id)
   }

   // 3. Controls Card: Auto-Accent, Accent Swatches, Graphics Quality, Opacity, Animation
   const cCtrl=card(wrap)
   toggleRow(cCtrl,
    L('Автоподбор акцента под планету','Auto-match accent color to planet'),
    L('Интерфейс мягко подстраивает акцент под выбранный мир. Ручной выбор цвета ниже переопределяет этот режим.','Automatically harmonizes UI accent with the active world. Picking a swatch below overrides manually.'),
    cfg.autoAccent!==false,
    v=>{
     atmo&&atmo.setAutoAccent(v)
     setStatus(v?L('✓ Авто-акцент под планету включён','✓ Planet auto-accent enabled'):L('✓ Ручной цвет акцента','✓ Manual accent mode'))
     render()
    }
   )
   // Row: Accent color swatches
   const rAcc=makeEl('div',cCtrl,'kr-cc-row')
   makeEl('div',makeEl('div',rAcc,'kr-cc-row-info'),'kr-cc-row-title',L('Цвет акцента','Accent color'))
   const swWrap=makeEl('div',rAcc,'kr-swatches')
   const accents=(atmo&&atmo.ACCENTS)||[
    {hex:'#5BB6F5',ru:'Орбитальный лёд',en:'Orbital Ice'},
    {hex:'#6E7AF2',ru:'Космический индиго',en:'Cosmic Indigo'},
    {hex:'#D97A54',ru:'Марсианская охра',en:'Martian Ochre'},
    {hex:'#B86C86',ru:'Туманная роза',en:'Rose Nebula'},
    {hex:'#3AAFA1',ru:'Полярная бирюза',en:'Aurora Teal'},
    {hex:'#D8A95A',ru:'Солнечное золото',en:'Solar Gold'}
   ]
   for(const a of accents){
    const sw=makeEl('button',swWrap,'kr-swatch'+(cfg.accent===a.hex?' active':''))
    sw.type='button';sw.style.background=a.hex;sw.title=L(a.ru,a.en);sw.setAttribute('aria-label',L(a.ru,a.en))
    sw.onclick=()=>{
     atmo&&atmo.setAccent(a.hex)
     setStatus(L('✓ Ручной акцент: ','✓ Manual accent: ')+L(a.ru,a.en))
     render()
    }
   }

   // Row: Graphics Quality (Экономичное / Сбалансированное / Ультра)
   const rQual=makeEl('div',cCtrl,'kr-cc-row')
   const qInfo=makeEl('div',rQual,'kr-cc-row-info')
   makeEl('div',qInfo,'kr-cc-row-title',L('Качество графики 3D-миров','3D World Graphics Quality'))
   makeEl('div',qInfo,'kr-cc-row-desc',L('Скрытые вкладки всегда на паузе (0% GPU).','Hidden tabs always pause rendering (0% GPU).'))
   const qBtns=makeEl('div',rQual,'kr-pers-extra-worlds')
   qBtns.style.margin='0'
   for(const [qid,qru,qen] of [['eco','Экономичное','Eco'],['balanced','Сбалансированное','Balanced'],['high','Ультра','Ultra']]){
    const qb=makeEl('button',qBtns,'kr-pers-chip'+((cfg.intensity||'balanced')===qid?' active':''),L(qru,qen))
    qb.type='button'
    qb.onclick=()=>{
     atmo&&atmo.setIntensity(qid)
     setStatus(L('✓ Качество: ','✓ Quality: ')+L(qru,qen))
     render()
    }
   }

   // Row 2: Glass Opacity slider (15%..100%)
   const rOp=makeEl('div',cCtrl,'kr-cc-row')
   makeEl('div',makeEl('div',rOp,'kr-cc-row-info'),'kr-cc-row-title',L('Прозрачность','Opacity'))
   const rngWrap=makeEl('div',rOp,'kr-range-wrap')
   const rng=makeEl('input',rngWrap,'kr-range')
   rng.type='range';rng.min='15';rng.max='100';rng.step='5';rng.value=String(cfg.opacity??60)
   const rngVal=makeEl('span',rngWrap,'kr-range-val',(cfg.opacity??60)+'%')
   const paintRange=()=>{
    const pct=((Number(rng.value)-15)/85)*100
    rng.style.background=`linear-gradient(90deg,var(--kr-accent,#5BB6F5) ${pct}%,rgba(195,224,248,.16) ${pct}%)`
   }
   paintRange()
   rng.oninput=()=>{
    const v=Number(rng.value)
    rngVal.textContent=v+'%'
    paintRange()
    atmo&&atmo.setOpacity(v)
   }
   rng.onchange=()=>setStatus(L('✓ Прозрачность: ','✓ Opacity: ')+rng.value+'%')

   // Row 3: Background animation toggle
   toggleRow(cCtrl,
    L('Анимация фона','Background animation'),
    '',
    !cfg.noAnim,
    v=>{
     atmo&&atmo.setPaused(!v)
     stopHeroAnim()
     if(v&&!customBgUrl&&cfg.mode!=='minimal'){heroLast=performance.now();heroRaf=requestAnimationFrame(paintHero)}
     setStatus(v?L('✓ Анимация включена','✓ Animation enabled'):L('✓ Статичный режим (0% GPU)','✓ Static mode (0% GPU)'))
    }
   )

   // 4. Compact Board, Seasonal Particles & Toolbars Card
   const cMore=card(wrap,L('Табло, панели и сезонные эффекты','Board, Toolbars & Seasons'))
   toggleRow(cMore,
    L('Компактное табло с уменьшенной шапкой','Compact board with reduced header'),
    L('Удобно при большом количестве плиток — больше места для рядов и быстрая прокрутка.','Ideal for dense boards — more rows visible with smooth scrolling.'),
    !!cfg.compact,
    v=>{atmo&&atmo.setCompact(v);setStatus(L('✓ Обновлено','✓ Updated'))}
   )
   const curSeason=atmo?atmo.getSeason():'winter'
   const seasonNames={winter:L('Зима (снег)','Winter (snow)'),spring:L('Весна (лепестки)','Spring (petals)'),summer:L('Лето (светлячки)','Summer (fireflies)'),autumn:L('Осень (листья)','Autumn (leaves)')}
   selectRow(cMore,
    L('Сезонные частицы','Seasonal particles'),
    L('Дополнительный лёгкий слой частиц поверх сцены (по умолчанию выключен).','Optional subtle particle overlay (off by default).'),
    [
     ['off',L('Выключены (чистая орбита)','Off (clean orbital view)')],
     ['auto',L('Авто по дате (','Auto by date (')+(seasonNames[curSeason]||curSeason)+')'],
     ['winter',L('Зима · снег','Winter · snow')],
     ['spring',L('Весна · лепестки','Spring · petals')],
     ['summer',L('Лето · светлячки','Summer · fireflies')],
     ['autumn',L('Осень · листья','Autumn · leaves')]
    ],
    cfg.season||'off',
    v=>{atmo&&atmo.setSeason(v);setStatus(L('✓ Сезон обновлён','✓ Season updated'))}
   )
   toggleRow(cMore,
    L('Всегда показывать панель закладок','Always show bookmarks bar'),
    L('Спокойная графитовая панель закладок под адресной строкой.','Calm graphite bookmarks bar below the address bar.'),
    state.bookmarkBar,
    v=>savePref({bookmarkBar:v})
   )
   buttonRow(cMore,
    L('Цвета сайтов и оформление табло','Site colors & board layout'),
    L('Тёмная тема для отдельных сайтов, размер плиток и количество колонок.','Per-site dark mode, tile sizing and column count.'),
    L('Цвета сайтов','Site Colors'),
    ()=>triggerNativeDialog('krColorsOpen')
   )
  }

  if(catId==='tabs'){
   const c1=card(wrap,L('Запуск и рабочее пространство','Startup & Workspace'))
   selectRow(c1,
    L('При запуске KRbrowser','On KRbrowser startup'),
    L('Определяет, какие вкладки откроются при старте браузера.','Choose what opens when KRbrowser starts.'),
    [
     ['5',L('Открывать стартовую страницу Singularity','Open Singularity start page')],
     ['1',L('Восстанавливать ранее открытые вкладки','Continue where you left off')]
    ],
    String(state.restoreOnStartup===1?1:5),
    v=>savePref({restoreOnStartup:Number(v)})
   )
   toggleRow(c1,
    L('Облегчённый режим интерфейса (без переходов и blur)','Lightweight UI mode (reduced motion)'),
    L('Отключает плавные CSS-переходы и размытие стекла для максимальной отзывчивости.','Disables UI transitions and glass blur for maximum speed.'),
    state.reducedMotion,
    v=>savePref({reducedMotion:v})
   )
   buttonRow(c1,
    L('Настройки табло и плиток','Speed dial & tiles'),
    L('Управление размером плиток, фоном и раскладкой стартовой страницы.','Customize tile layout and board preferences.'),
    L('Открыть оформление табло','Open Board Settings'),
    ()=>triggerNativeDialog('settings')
   )
  }

  if(catId==='privacy'){
   const curLv=state.privacyLevel??1
   const c1=card(wrap,L('KR Privacy Shield · Защита от цифровых отпечатков','KR Privacy Shield · Anti-Fingerprinting'))
   const modeGrid=makeEl('div',c1,'kr-cc-modes')
   const modes=[
    [0,L('Стандартный','Standard'),L('Без модификации Canvas, Audio, WebGL, WebGPU и WebRTC — максимальная совместимость','No Canvas, Audio, WebGL, WebGPU or WebRTC fingerprint changes')],
    [1,L('Усиленная приватность','Enhanced Privacy'),L('Brave Farbling для Canvas, Audio и WebGL (API и WebRTC работают), стандартизация CPU, RAM, WebGPU и шрифтов, скрытие Battery, NetInfo и Speech, GPC','Deterministic farbling (APIs & WebRTC work), standardized hardware/fonts, GPC')],
    [2,L('Максимальная приватность','Maximum Privacy'),L('Усиленный farbling Canvas, Audio и WebGL (API и WebRTC-звонки остаются доступны), WebGPU выкл, строгие шрифты, UTC, округление экрана, блок high-entropy Client Hints','Stronger farbling (APIs & WebRTC remain compatible), WebGPU off, core fonts, UTC, rounded screen, high-entropy Client Hints off')]
   ]
   for(const [lv,title,desc] of modes){
    const b=makeEl('button',modeGrid,'kr-cc-world'+(curLv===lv?' active':''))
    b.type='button'
    makeEl('strong',b,'',title)
    makeEl('span',b,'',desc)
    b.onclick=async()=>{
     await savePref({privacyLevel:lv})
     render()
    }
   }

   const c2=card(wrap,L('Тонкие параметры приватности и GPC','Fine Privacy Controls & GPC'))
   toggleRow(c2,
    L('Global Privacy Control (Sec-GPC: 1 и navigator.globalPrivacyControl)','Global Privacy Control (Sec-GPC: 1 & JS API)'),
    L('Сообщает сайтам о запрете продажи и передачи ваших данных третьим лицам.','Signals websites not to sell or share your personal data.'),
    state.privacyGpc!==false,
    v=>savePref({privacyGpc:v})
   )
   toggleRow(c2,
    L('Часовой пояс UTC в приватном режиме','Use UTC timezone in private mode'),
    L('Скрывает ваш локальный часовой пояс на сайтах (в «Максимальной приватности» включено всегда; часы стартовой страницы не меняются).','Masks local timezone as UTC on websites (always on in Maximum Privacy).'),
    curLv>=2?true:!!state.privacyUtc,
    v=>savePref({privacyUtc:v})
   )
   toggleRow(c2,
    L('Защита от вредоносных и фишинговых сайтов (Safe Browsing)','Malware & phishing protection (Safe Browsing)'),
    L('Сохраняется включённой для проверки опасных загрузок и фишинга.','Kept enabled to protect against phishing and dangerous downloads.'),
    state.safeBrowsing,
    v=>savePref({safeBrowsing:v})
   )
   toggleRow(c2,
    L('Анонимная отправка посещённых URL в Google','Send visited URLs anonymously to Google'),
    L('Отключено по умолчанию ради вашей приватности.','Off by default for your privacy.'),
    state.urlMetrics,
    v=>savePref({urlMetrics:v})
   )

   const c3=card(wrap,L('Исключения для отдельных сайтов','Per-Site Exceptions'))
   const exRow=makeEl('div',c3,'kr-cc-ex-form')
   const exInp=makeEl('input',exRow)
   exInp.type='text';exInp.placeholder=L('Например: figma.com или meet.google.com','e.g. figma.com or meet.google.com')
   const exAdd=makeEl('button',exRow,'kr-cc-btn primary',L('+ Добавить исключение','+ Add Exception'))
   exAdd.type='button'
   exAdd.onclick=async()=>{
    const v=exInp.value.trim()
    if(!v)return
    exInp.value=''
    await savePref({privacyAddSite:v})
    render()
   }
   const sites=Array.isArray(state.privacySites)?state.privacySites:[]
   if(!sites.length){
    makeEl('div',c3,'kr-cc-row-desc',L('Пока нет исключений — KR Privacy Shield защищает все сайты согласно выбранному режиму.','No site exceptions yet — KR Privacy Shield protects all websites.'))
   }else{
    for(const item of sites){
     const lvName=item.level===0?L('Стандартный','Standard'):(item.level===1?L('Усиленная','Enhanced'):L('Максимальная','Maximum'))
     buttonRow(c3,item.host,L('Индивидуальный режим: ','Custom mode: ')+lvName,L('Удалить','Remove'),async()=>{
      await savePref({privacyRemoveSite:item.host})
      render()
     })
    }
   }

   const acts=makeEl('div',c2,'kr-cc-actions')
   const b1=makeEl('button',acts,'kr-cc-btn primary',L('◈ Открыть Щит, DoH и НУЦ','◈ Open Shield, DoH & NUC'))
   b1.type='button';b1.onclick=()=>triggerNativeDialog('krShieldOpen')
   const b2=makeEl('button',acts,'kr-cc-btn',L('Разрешения сайтов','Site permissions'))
   b2.type='button';b2.onclick=()=>openUrl('chrome://settings/content')
   const b3=makeEl('button',acts,'kr-cc-btn',L('Файлы cookie','Cookies'))
   b3.type='button';b3.onclick=()=>openUrl('chrome://settings/cookies')
  }

  if(catId==='vpn'){
   const c1=card(wrap,L('Встроенный VPN · KRNet','Built-in VPN · KRNet'))
   const st=vpnInfo.status
   const running=!!(st&&st.routed&&st.running)
   const locked=!!(st&&st.routed&&!st.running)
   const r1=makeEl('div',c1,'kr-cc-row')
   const i1=makeEl('div',r1,'kr-cc-row-info')
   makeEl('div',i1,'kr-cc-row-title',L('Статус подключения','Connection status'))
   makeEl('div',i1,'kr-cc-row-desc',L('Подписок: ','Subscriptions: ')+vpnInfo.subs+L(' · Серверов: ',' · Servers: ')+vpnInfo.count+L(' · Работает только внутри KRbrowser',' · Scoped to KRbrowser only'))
   makeEl('span',r1,'kr-cc-pill '+(running?'ok':locked?'warn':''),
    running?L('● Подключён','● Connected'):locked?L('! Блокировка (переподключись)','! Locked (reconnect)'):L('○ Отключён','○ Off'))
   buttonRow(c1,
    L('Подписки, страны и маршрутизация','Subscriptions, countries & routing'),
    L('Добавление подписок Happ/VLESS/Hysteria2/Trojan, проверка пинга и переключение стран в 1 клик.','Add Happ/VLESS/Hysteria2/Trojan subscriptions, ping servers and switch countries in 1 click.'),
    L('◎ Открыть панель VPN','◎ Open VPN Panel'),
    ()=>triggerNativeDialog('krVpn'),
    true
   )
   buttonRow(c1,
    L('Защищённый DNS (DoH) и сертификаты НУЦ Минцифры','Secure DNS (DoH) & Russian CA certs'),
    L('Шифрование DNS-запросов и доступ к российским гос./банковским ресурсам.','Encrypted DNS and Russian CA trust list.'),
    L('Открыть сетевую защиту','Open Network Shield'),
    ()=>triggerNativeDialog('krShieldOpen')
   )
  }

  if(catId==='performance'){
   const c1=card(wrap,L('Экономия памяти и ускорение','Memory Saver & Performance'))
   const enabled=perfState?!!perfState.enabled:true
   toggleRow(c1,
    L('Выгружать неактивные вкладки для экономии ОЗУ','Discard inactive tabs to save RAM'),
    L('Автоматически освобождает память фоновых вкладок без потери открытых страниц.','Automatically frees RAM from idle tabs without losing pages.'),
    enabled,
    async v=>{
     if(!perfState)return
     const res=await netCall({op:'perf-set',enabled:v,aggressiveness:perfState.aggressiveness??1,minutes:perfState.minutes??60,reduced:!!state.reducedMotion,exceptions:perfState.exceptions||[]})
     if(res&&res.ok){perfState=res;setStatus(L('✓ Сохранено','✓ Saved'))}
    }
   )
   toggleRow(c1,
    L('Облегчённый визуальный режим','Lightweight visual mode'),
    L('Отключает blur и анимации оболочки — идеально для слабых ПК или работы от батареи.','Disables blur and UI animations for maximum responsiveness.'),
    state.reducedMotion,
    v=>savePref({reducedMotion:v})
   )
   buttonRow(c1,
    L('Таймер выгрузки и список исключений','Discard timer & site exceptions'),
    L('Настрой точное время сна вкладок и сайты, которые никогда не должны выгружаться.','Configure discard timeout and always-active sites.'),
    L('⚡ Настроить память','⚡ Configure Memory'),
    ()=>triggerNativeDialog('krPerfOpen')
   )
  }

  if(catId==='passwords'){
   const c1=card(wrap,L('Менеджер паролей KRbrowser','KRbrowser Password Manager'))
   const r1=makeEl('div',c1,'kr-cc-row')
   const i1=makeEl('div',r1,'kr-cc-row-info')
   makeEl('div',i1,'kr-cc-row-title',L('Локальное хранилище с защитой Windows','Local vault with Windows encryption'))
   makeEl('div',i1,'kr-cc-row-desc',L('Пароли шифруются средствами Windows на этом ПК и не выгружаются в облако Google. Сохранение CVC-кодов банковских карт отключено политикой безопасности KRbrowser.','Passwords are encrypted locally via Windows and never uploaded to Google. Card CVC storage is disabled by KRbrowser security policy.'))
   makeEl('span',r1,'kr-cc-pill ok',L('🔒 Локально','🔒 Local'))
   const acts=makeEl('div',c1,'kr-cc-actions')
   const b1=makeEl('button',acts,'kr-cc-btn primary',L('⚿ Открыть пароли (kr://passwords)','⚿ Open Passwords'))
   b1.type='button';b1.onclick=()=>openUrl('kr://passwords')
   const b2=makeEl('button',acts,'kr-cc-btn',L('Импорт паролей из CSV','Import Passwords (CSV)'))
   b2.type='button';b2.onclick=()=>openUrl('chrome://password-manager/settings')
   const b3=makeEl('button',acts,'kr-cc-btn',L('Адреса и автозаполнение','Addresses & Autofill'))
   b3.type='button';b3.onclick=()=>openUrl('chrome://settings/addresses')
  }

  if(catId==='search'){
   const c1=card(wrap,L('Поиск и ввод','Search and typing'))
   const engSel=document.getElementById('engine')
   const engineIds=['google','yandex','ddg']
   const curEng=engineIds[engSel?.selectedIndex]||'google'
   selectRow(c1,
    L('Поисковая система на стартовой странице','Start page search engine'),
    '',
    [['yandex',L('Яндекс','Yandex')],['google','Google'],['ddg','DuckDuckGo']],
    curEng,
    v=>{
     if(!engSel || !engineIds.includes(v))return
     engSel.selectedIndex=engineIds.indexOf(v)
     engSel.dispatchEvent(new Event('change'))
     try{localStorage.setItem('kr-engine',v)}catch{}
     setStatus(L('✓ Поисковик обновлён','✓ Search engine updated'))
    }
   )
   selectRow(c1,
    L('Умная раскладка клавиатуры (EN ↔ RU)','Smart keyboard layout fixer (EN ↔ RU)'),
    L('Автоматически исправляет забытую раскладку (ghbdtn → привет) на стартовой и на сайтах. Не трогает пароли, почту, адреса и английские слова. Ручное переключение: Alt+Shift+R или Pause, отмена: Ctrl+Z.','Fixes mistyped keyboard layout (ghbdtn → привет) on start page and websites. Never touches passwords, emails, URLs or English words. Manual flip: Alt+Shift+R or Pause, undo: Ctrl+Z.'),
    [
     ['auto',L('Автоисправление (по умолчанию)','Auto-fix (default)')],
     ['hint',L('Только подсказка (нажми Tab)','Suggestion pill only (press Tab)')],
     ['off',L('Выключено','Off')]
    ],
    state.smartLayout||'auto',
    v=>{
     globalThis.__krSmartLayoutMode=v
     savePref({smartLayout:v})
    }
   )
   buttonRow(c1,
    L('Поисковые системы адресной строки','Omnibox search engines'),
    L('Управление поисковиками и быстрыми ключевыми словами в адресной строке.','Manage address bar search engines and shortcuts.'),
    L('Управление поисковиками','Manage Search Engines'),
    ()=>openUrl('chrome://settings/searchEngines')
   )
   const trCard=card(wrap,L('Перевод','Translation'))
   selectRow(trCard,
    L('Перевод выделенного текста','Selected text translator'),
    L('Всплывающая кнопка «Перевести» при выделении текста на странице. Случайные клики по кнопкам и 1 букве игнорируются.','Floating "Translate" button when selecting text on pages. Accidental clicks on buttons and single letters are ignored.'),
    [
     ['smart',L('Умный — любой текст, кроме кнопок','Smart — any text except buttons')],
     ['foreign',L('Только иностранный текст','Foreign text only')],
     ['off',L('Выключено','Off')]
    ],
    state.selectionTranslate||'smart',
    v=>savePref({selectionTranslate:v})
   )
   toggleRow(trCard,
    L('Встроенный перевод страниц','Offer page translation'),
    L('Автоматически предлагать перевод иностранных сайтов.','Offer translating pages written in other languages.'),
    state.translate,
    v=>savePref({translate:v})
   )
   toggleRow(trCard,
    L('Резервный перевод выделения через MyMemory','Fallback selected-text translation via MyMemory'),
    L('Используется при недоступности Google Translate. Длинный текст разбивается безопасно по UTF-8 без обрезки.','Used when Google Translate is unavailable. Long text is chunked safely in UTF-8 without truncation.'),
    state.translateFallback!==false,
    v=>savePref({translateFallback:v})
   )
   buttonRow(trCard,
    L('KR Live Translate · Перевод видео','KR Live Translate · Video translation'),
    L('Нажмите на волну для локальных субтитров или на стрелку для выбора режима. Для озвучки браузер отправит ссылку на видео в Яндекс.','Use the wave for on-device captions or the arrow to choose a mode. Voiceover sends the video link to Yandex.'),
    L('Настроить субтитры','Caption settings'),
    ()=>triggerNativeDialog('krVotOpen')
   )
  }

  if(catId==='languages'){
   const c1=card(wrap,L('Язык интерфейса и сайтов','Interface & Content Languages'))
   const sysLang=state.systemLang==='ru'?'ru':'en'
   const curUiLang=['auto','ru','en'].includes(state.uiLang)?state.uiLang:'auto'
   const runningLang=isEn()?'en':'ru'
   const targetLang=curUiLang==='auto'?sysLang:curUiLang
   const autoLabel=L(
    'Автоматически (язык Windows · '+(sysLang==='ru'?'Русский':'English')+')',
    'Automatic (Windows language · '+(sysLang==='ru'?'Russian':'English')+')'
   )
   selectRow(c1,
    L('Язык интерфейса KRbrowser','KRbrowser interface language'),
    L('Единый язык стартовой страницы, настроек, VPN, Media Hunter, меню, уведомлений и движка Chromium. Применяется после перезапуска.','Unified language for Start Page, Settings, VPN, Media Hunter, menus, notifications and Chromium UI. Applied after restart.'),
    [['auto',autoLabel],['ru','Русский'],['en','English']],
    curUiLang,
    async v=>{
     try{localStorage.removeItem('kr-board-lang')}catch{}
     await savePref({uiLang:v})
     render()
    }
   )
   if(targetLang!==runningLang){
    buttonRow(c1,
     L('Требуется перезапуск KRbrowser','Restart required to apply language'),
     L('Чтобы весь интерфейс (включая меню, панель инструментов и диалоги) переключился без смешения языков, перезапусти KRbrowser.','Restart KRbrowser so all menus, toolbar controls, dialogs and pages switch cleanly with no language mixing.'),
     L('↻ Перезапустить KRbrowser','↻ Restart KRbrowser'),
     async()=>{
      setStatus(L('Перезапускаю KRbrowser…','Restarting KRbrowser…'))
      await netCall({op:'kr-relaunch'})
     },
     true
    )
   }
   selectRow(c1,
    L('Предпочитаемый язык сайтов (Accept-Language)','Preferred website language'),
    L('Сообщает сайтам, на каком языке открывать страницы по умолчанию.','Tells websites your preferred content language.'),
    [
     ['ru-RU,ru,en-US,en',L('Русский, затем English','Russian, then English')],
     ['en-US,en,ru-RU,ru',L('English, затем Русский','English, then Russian')],
     ['en-US,en',L('Только English','English only')],
     ['ru-RU,ru',L('Только Русский','Russian only')]
    ],
    state.acceptLanguages||(isEn()?'en-US,en':'ru-RU,ru,en-US,en'),
    v=>savePref({acceptLanguages:v})
   )
   buttonRow(c1,
    L('Проверка орфографии и системные языки Chromium','Spellcheck & Chromium system languages'),
    L('Штатная многоязычность Chromium, дополнительные языки и словари проверки правописания.','Built-in Chromium multi-language support, additional languages and spellcheck dictionaries.'),
    L('Расширенные языки','Advanced Languages'),
    ()=>openUrl('chrome://settings/languages')
   )
  }

  if(catId==='downloads'){
   const c1=card(wrap,L('Загрузки и защита файлов','Downloads & File Safety'))
   toggleRow(c1,
    L('Всегда спрашивать, куда сохранить файл','Ask where to save each file before downloading'),
    L('Для установщиков (.exe, .msi, .msix) KRbrowser всегда запрашивает подтверждение ради безопасности.','For installers (.exe, .msi, .msix) KRbrowser always prompts for safety.'),
    state.promptDownload,
    v=>savePref({promptDownload:v})
   )
   if(state.downloadDir){
    const rD=makeEl('div',c1,'kr-cc-row')
    const iD=makeEl('div',rD,'kr-cc-row-info')
    makeEl('div',iD,'kr-cc-row-title',L('Текущая папка загрузок','Current download folder'))
    makeEl('div',iD,'kr-cc-row-desc',state.downloadDir)
   }
   const acts=makeEl('div',c1,'kr-cc-actions')
   const b1=makeEl('button',acts,'kr-cc-btn primary',L('↓ Открыть загрузки (kr://downloads)','↓ Open Downloads'))
   b1.type='button';b1.onclick=()=>openUrl('kr://downloads')
   const b2=makeEl('button',acts,'kr-cc-btn',L('Изменить папку загрузок','Change Download Folder'))
   b2.type='button';b2.onclick=()=>openUrl('chrome://settings/downloads')
  }

  if(catId==='extensions'){
   const c1=card(wrap,L('Расширения KRbrowser','KRbrowser Extensions'))
   const r1=makeEl('div',c1,'kr-cc-row')
   const i1=makeEl('div',r1,'kr-cc-row-info')
   makeEl('div',i1,'kr-cc-row-title',L('Полная совместимость с Chrome Web Store','Full Chrome Web Store compatibility'))
   makeEl('div',i1,'kr-cc-row-desc',L('Устанавливайте любые расширения Manifest V3 из Chrome Web Store или загружайте распакованные расширения в режиме разработчика.','Install Manifest V3 extensions from Chrome Web Store or load unpacked extensions.'))
   makeEl('span',r1,'kr-cc-pill ok',L('✓ Совместимо','✓ Compatible'))
   const acts=makeEl('div',c1,'kr-cc-actions')
   const b1=makeEl('button',acts,'kr-cc-btn primary',L('❖ Управление расширениями (kr://extensions)','❖ Manage Extensions'))
   b1.type='button';b1.onclick=()=>openUrl('kr://extensions')
   const b2=makeEl('button',acts,'kr-cc-btn',L('Открыть Chrome Web Store','Open Chrome Web Store'))
   b2.type='button';b2.onclick=()=>window.open('https://chromewebstore.google.com/','_blank','noopener')
  }

  if(catId==='system'){
   const c1=card(wrap,L('Система и ускорение','System & Hardware'))
   toggleRow(c1,
    L('Аппаратное ускорение GPU','Hardware GPU acceleration'),
    L('Использует видеокарту для плавных страниц, видео 4K и 3D-миров (требует перезапуска).','Uses GPU for smooth rendering, 4K video and WebGL worlds (requires restart).'),
    state.hwAccel,
    v=>savePref({hwAccel:v})
   )
   toggleRow(c1,
    L('Разрешать фоновые процессы после закрытия KRbrowser','Continue running background apps when closed'),
    L('Отключено по умолчанию — KRbrowser полностью освобождает ОЗУ при закрытии.','Off by default — KRbrowser frees all RAM on exit.'),
    state.backgroundMode,
    v=>savePref({backgroundMode:v})
   )
   const acts=makeEl('div',c1,'kr-cc-actions')
   const b1=makeEl('button',acts,'kr-cc-btn',L('Экспериментальные флаги (kr://flags)','Experimental Flags (kr://flags)'))
   b1.type='button';b1.onclick=()=>openUrl('kr://flags')
   const b2=makeEl('button',acts,'kr-cc-btn',L('Расширенные параметры движка (chrome://settings)','Advanced Engine Settings'))
   b2.type='button';b2.onclick=()=>openUrl('chrome://settings')
  }

  if(catId==='import'){
   const c1=card(wrap,L('Импорт и резервное копирование','Import & Backup'))
   buttonRow(c1,
    L('Автоперенос из Яндекс, Chrome, Edge, Opera, Brave','Auto-import from Yandex, Chrome, Edge, Opera, Brave'),
    L('Переносит плитки Табло, закладки и историю в 1 клик без изменения исходного браузера.','Imports speed dial tiles, bookmarks and history in 1 click without touching source browsers.'),
    L('⇄ Запустить авто-импорт','⇄ Start Auto-Import'),
    ()=>triggerNativeDialog('krAutoImpOpen'),
    true
   )
   buttonRow(c1,
    L('Импорт паролей из CSV','Import passwords from CSV'),
    L('Быстрый перенос сохранённых логинов и паролей из экспортированного CSV-файла.','Import saved logins from an exported CSV file.'),
    L('Импорт паролей (CSV)','Import Passwords (CSV)'),
    ()=>openUrl('chrome://password-manager/settings')
   )
   buttonRow(c1,
    L('Резервная копия Табло и закладок (KRBOARD2)','Board & Bookmarks Backup (KRBOARD2)'),
    L('Создать зашифрованную резервную копию (AES-GCM) или восстановить данные в новый профиль.','Create an encrypted backup (AES-GCM) or restore data into a new profile.'),
    L('Создать копию','Create Backup'),
    ()=>{
     closeCenter()
     if(window.krOpenBackup)window.krOpenBackup(false)
     else triggerNativeDialog('settings')
    },
    true
   )
   buttonRow(c1,
    L('Восстановление из файла .krboard','Restore from .krboard file'),
    L('Проверка содержимого перед записью, с отдельным подтверждением НУЦ и провайдеров перевода.','Preview changes before applying, with separate confirmation for NUC certs and translation providers.'),
    L('Восстановить копию','Restore Backup'),
    ()=>{
     closeCenter()
     if(window.krOpenBackup)window.krOpenBackup(true)
     else triggerNativeDialog('settings')
    }
   )
  }

  if(catId==='about'){
   const ver=(updState&&updState.current)||'__KR_VERSION__'
   const chrVer=(updState&&updState.chromium)||'159.0.8154.107'
   const c1=card(wrap,L('KRbrowser · Dark Liquid Matte','KRbrowser · Dark Liquid Matte'))
   const r1=makeEl('div',c1,'kr-cc-row')
   const i1=makeEl('div',r1,'kr-cc-row-info')
   makeEl('div',i1,'kr-cc-row-title','KRbrowser '+ver+' · Windows x64')
   makeEl('div',i1,'kr-cc-row-desc',L('Самостоятельный браузер от Kubik Rubik на технологической основе открытого движка Chromium '+chrVer+'.','Independent browser by Kubik Rubik powered by the open-source Chromium '+chrVer+' engine.'))
   const availVer=(updState&&updState.availableVersion)||''
   const availUrl=(updState&&updState.availableUrl)||''
   const updPill=makeEl('span',r1,'kr-cc-pill'+(availVer?' ok':''),
    availVer?L('Доступна ','Available: ')+availVer:(updState&&updState.url?L('Обновления не проверялись','Not checked yet'):L('URL обновлений не задан','Update URL not set')))

   if(updState){
    toggleRow(c1,
     L('Автоматически проверять обновления (каждые 15 мин)','Automatically check for signed updates (every 15 min)'),
     L('Тихо проверяет подписанный манифест GitHub Releases на любом сайте и включает мигающую кнопку «↑ Обнова» в тулбаре при выходе новой версии.','Quietly checks the signed GitHub Releases manifest on any site and flashes the "↑ Update" toolbar button when a new release arrives.'),
     updState.autoCheck!==false,
     async v=>{
      const r=await netCall({op:'update-set',autoCheck:v})
      if(r&&r.ok){updState=r;setStatus(L('✓ Сохранено','✓ Saved'))}
     }
    )
    const rU=makeEl('div',c1,'kr-cc-row kr-cc-row-stack')
    const iU=makeEl('div',rU,'kr-cc-row-info')
    makeEl('div',iU,'kr-cc-row-title',L('Обновления KRbrowser (подпись ECDSA P-256 + SHA-256)','KRbrowser Updates (ECDSA P-256 + SHA-256)'))
    makeEl('div',iU,'kr-cc-row-desc',L('Все релизы проверяются цифровой подписью ECDSA P-256 без фоновых служб Google Update.','All releases are verified with ECDSA P-256 signatures without Google Update background services.'))
    const uBtns=makeEl('div',rU,'kr-cc-actions')
    uBtns.style.marginTop='0'
    let activeUpdBtn=null
    function attachInstallButtons(targetVer,manualUrl){
     if(uBtns.querySelector('.kr-upd-install'))return
     const bAuto=makeEl('button',uBtns,'kr-cc-btn primary kr-upd-install',L('↻ Обновить и перезапустить ','↻ Update & restart ')+targetVer)
     bAuto.type='button'
     bAuto.onclick=async()=>{
      if(bAuto.disabled)return
      bAuto.disabled=true
      activeUpdBtn=bAuto
      bAuto.textContent=L('Подготовка обновления…','Preparing update…')
      setStatus(L('Скачиваю подписанный пакет ','Downloading signed update ')+targetVer+'…')
      window.krUpdateProgress=(pct,curMb,totMb)=>{
       if(!activeUpdBtn)return
       if(pct===101){
        activeUpdBtn.textContent=L('Проверяю ECDSA + SHA-256…','Verifying ECDSA + SHA-256…')
        setStatus(L('Проверка подписи и SHA-256…','Verifying signature & SHA-256…'))
       }else if(pct>=0){
        const mbUnit=L(' МБ',' MB')
        const mbTxt=totMb>0?(' ('+curMb.toFixed(0)+' / '+totMb.toFixed(0)+mbUnit+')'):(' ('+curMb.toFixed(0)+mbUnit+')')
        activeUpdBtn.textContent=L('Скачиваю ','Downloading ')+pct+'%'+mbTxt
       }else if(curMb>0){
        activeUpdBtn.textContent=L('Скачиваю ','Downloading ')+curMb.toFixed(0)+L(' МБ…',' MB…')
       }
      }
      const res=await netCall({op:'update-install'})
      activeUpdBtn=null
      if(res&&res.ok){
       bAuto.textContent=res.silent?L('Перезапускаю KRbrowser…','Restarting KRbrowser…'):L('Установщик открыт','Installer opened')
       setStatus(res.silent?L('✓ Подпись и SHA-256 верны — обновляю и перезапускаю!','✓ Verified — updating & restarting!'):L('✓ Подпись и SHA-256 верны — запущен установщик','✓ Verified — installer opened'))
      }else{
       bAuto.disabled=false
       actionLabel(bAuto,L('↻ Обновить и перезапустить ','↻ Update & restart ')+targetVer)
       const eMap={
        'unsigned-setup':L('Установщик в манифесте не подписан ECDSA — скачай вручную','Setup installer is not ECDSA-signed — download manually'),
        'bad-sha256':L('Ошибка SHA-256! Файл удалён ради безопасности','SHA-256 mismatch! File deleted for safety'),
        'download-failed':L('Не удалось скачать установщик — проверь интернет','Download failed — check connection'),
        'busy':L('Обновление уже скачивается','Update download already in progress')
       }
       setStatus(eMap[res?.error]||L('Не удалось автообновить — попробуй скачать вручную','Auto-update failed — try manual download'))
      }
     }
     if(manualUrl){
      const bDl=makeEl('button',uBtns,'kr-cc-btn kr-upd-dl',L('⬇ Скачать .exe','⬇ Download .exe'))
      bDl.type='button'
      bDl.onclick=()=>window.open(manualUrl,'_blank','noopener')
     }
    }
    if(availVer){
     attachInstallButtons(availVer,availUrl)
    }
    const bu=makeEl('button',uBtns,'kr-cc-btn'+(availVer?'':' primary'),L('Проверить обновления','Check updates'))
    bu.type='button'
    bu.onclick=async()=>{
     setStatus(L('Проверяю подписанный манифест…','Checking signed manifest…'))
     updPill.className='kr-cc-pill'
     updPill.textContent=L('Проверка…','Checking…')
     const r=await netCall({op:'update-check'})
     if(r&&r.ok){
      if(r.available){
       updState.availableVersion=r.version
       updState.availableUrl=r.setupUrl||r.url||''
       window.krSyncUpdatePill&&window.krSyncUpdatePill(r.version)
       updPill.className='kr-cc-pill ok'
       updPill.textContent=L('Доступна ','Available: ')+r.version
       setStatus(L('Доступна подписанная версия ','Signed update available: ')+r.version+' (ECDSA P-256 ✓)')
       attachInstallButtons(r.version,r.setupUrl||r.url)
      }else{
       updState.availableVersion=''
       updState.availableUrl=''
       window.krSyncUpdatePill&&window.krSyncUpdatePill('')
       updPill.className='kr-cc-pill ok'
       updPill.textContent=L('✓ Актуальная (','✓ Up to date (')+r.current+')'
       setStatus(L('✓ Установлена актуальная версия ','✓ Already up to date: ')+r.current)
      }
     }else{
      const errMap={
       'no-manifest':L('URL манифеста не задан — укажи его в окне «Обновления»','Manifest URL not set — configure it in Updates'),
       'unsigned-manifest':L('Манифест не подписан цифровой подписью — отклонено','Unsigned manifest — rejected'),
       'bad-signature':L('Ошибка цифровой подписи ECDSA P-256!','ECDSA P-256 signature verification failed!'),
       'bad-manifest':L('Некорректный формат манифеста','Malformed manifest')
      }
      updPill.className='kr-cc-pill warn'
      updPill.textContent=r?.error==='no-manifest'?L('URL не задан','URL not set'):L('Ошибка проверки','Check failed')
      setStatus(errMap[r?.error]||L('Не удалось проверить обновления','Update check failed'))
     }
    }
    const bCfg=makeEl('button',uBtns,'kr-cc-btn',L('Настроить и проверить файл','Configure & verify file'))
    bCfg.type='button'
    bCfg.onclick=()=>{
     closeCenter()
     if(window.krOpenUpdater)window.krOpenUpdater()
    }
   }

   const support=card(wrap,L('Поддержка KRStudio','Support KRStudio'))
   support.id='krSupportCard'
   makeEl('p',support,'kr-cc-row-desc',L('Помочь разработке можно добровольным взносом. Новости и обратная связь — в группе VK.','Donations are optional. Join our VK community for news and feedback.'))
   const supportActions=makeEl('div',support,'kr-cc-actions')
   for(const [title,url,path] of [
    [L('Поддержать разработку','Support development'),krSupportUrl,krHeartPath],
    [L('Группа VK','VK community'),'https://vk.ru/krstudioo','M6 4h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-6l-5 3v-3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3ZM8 9h8M8 13h5']
   ]){
    const button=makeEl('button',supportActions,'kr-cc-btn')
    button.type='button';krSmallIcon(button,path);button.append(document.createTextNode(title))
    button.onclick=()=>window.open(url,'_blank','noopener,noreferrer')
   }
   const c2=card(wrap,L('Независимость от сервисов Google и лицензии','Google Independence & Open-Source Licenses'))
   const audit=makeEl('div',c2,'kr-cc-audit')
   const items=[
    [L('Скрыто в интерфейсе','Hidden in the browser'),L('«Я и Google», «ИИ в Chrome» (Glic), промо синхронизации Google, кнопка AI Mode в адресной строке, страница первого запуска Chrome.','You & Google, Chrome AI (Glic), Google sync promos, Omnibox AI button, Chrome first-run welcome.')],
    [L('Отключено по умолчанию','Off by default'),L('Телеметрия и отчёты об ошибках в Google, встроенный вход в аккаунт Chrome (signin.allowed=false), Link Doctor при ошибках URL, отправка URL-статистики MSBB, сохранение CVC карт, фоновый режим после закрытия.','Google telemetry/crash reporting, browser sign-in, Link Doctor error pings, MSBB URL stats, card CVC storage, background mode.')],
    [L('Безопасность и совместимость','Security and compatibility'),L('Safe Browsing, проверка TLS-сертификатов (включая НУЦ Минцифры), песочница Chromium, совместимость с Chrome Web Store, свободный доступ к YouTube, Google, Gmail и Gemini.','Safe Browsing, TLS/CA checks, Chromium sandbox, Chrome Web Store compatibility, full access to YouTube, Google, Gmail and Gemini.')]
   ]
   for(const [k,v] of items){
    const d=makeEl('div',audit)
    makeEl('strong',d,'',k)
    d.appendChild(document.createTextNode(v))
   }
   const acts=makeEl('div',c2,'kr-cc-actions')
   const bl=makeEl('button',acts,'kr-cc-btn',L('Лицензии открытого ПО (Chromium Credits)','Open-Source Licenses (Chromium Credits)'))
   bl.type='button';bl.onclick=()=>openUrl('chrome://credits')
   const bv=makeEl('button',acts,'kr-cc-btn',L('Сведения о движке (chrome://version)','Engine Info (chrome://version)'))
   bv.type='button';bv.onclick=()=>openUrl('chrome://version')
  }

  if(catId==='dock'){
   const DOCK_PRESETS=[
    {id:'tg',ru:'Telegram Web',en:'Telegram Web',url:'https://web.telegram.org/a/',accent:'#2AABEE',width:460},
    {id:'wa',ru:'WhatsApp Web',en:'WhatsApp Web',url:'https://web.whatsapp.com/',accent:'#25D366',width:460},
    {id:'vk',ru:'ВКонтакте',en:'VK',url:'https://vk.com/',accent:'#0077FF',width:440,mobile:true},
    {id:'dc',ru:'Discord',en:'Discord',url:'https://discord.com/app',accent:'#5865F2',width:520},
    {id:'gpt',ru:'ChatGPT',en:'ChatGPT',url:'https://chatgpt.com/',accent:'#10A37F',width:500},
    {id:'gem',ru:'Google Gemini',en:'Google Gemini',url:'https://gemini.google.com/',accent:'#4285F4',width:500},
    {id:'gmail',ru:'Gmail',en:'Gmail',url:'https://mail.google.com/',accent:'#EA4335',width:540},
    {id:'ymail',ru:'Яндекс Почта',en:'Yandex Mail',url:'https://mail.yandex.ru/',accent:'#FFCC00',width:540}
   ]
   const ds=dockState||{enabled:true,side:'left',overlay:false,apps:[],runtime:[]}
   const apps=Array.isArray(ds.apps)?ds.apps:[]
   const rtMap=new Map((Array.isArray(ds.runtime)?ds.runtime:[]).map(r=>[r.id,r]))
   const saveDock=async patch=>{
    const r=await netCall(Object.assign({op:'dock-save'},patch))
    if(r&&r.ok){dockState=r;setStatus(L('✓ KR Dock обновлён','✓ KR Dock updated'));render()}
    else setStatus(L('Не удалось сохранить настройки KR Dock','Could not save KR Dock settings'))
   }

   const c0=card(wrap,L('KR Dock — боковая панель веб-приложений','KR Dock — Sidebar Web Apps'))
   makeEl('p',c0,'kr-cc-row-desc',L(
    'Полноценные интерактивные веб-приложения сбоку (Telegram, WhatsApp, ChatGPT, почта и любые сайты) — работают независимо от обычных вкладок и Split View, загружаются лениво только при открытии.',
    'Full interactive web applications in a dedicated sidebar (Telegram, WhatsApp, ChatGPT, email & any website) — independent from regular tabs and Split View, lazily loaded only when opened.'
   ))

   const rEn=makeEl('div',c0,'kr-cc-row')
   const rEnI=makeEl('div',rEn)
   makeEl('div',rEnI,'kr-cc-row-title',L('Показывать KR Dock','Show KR Dock'))
   makeEl('div',rEnI,'kr-cc-row-desc',L('Когда отключено, панель полностью скрыта и приложения не загружаются (0 МБ ОЗУ)','When disabled, the dock is hidden and zero apps are loaded (0 MB RAM)'))
   const bEn=makeEl('button',rEn,'kr-cc-btn'+(ds.enabled?' primary':''),ds.enabled?L('Включён','Enabled'):L('Скрыт','Hidden'))
   bEn.type='button';bEn.onclick=()=>saveDock({enabled:!ds.enabled})

   const routeRow=toggleRow(c0,
    L('Открывать ссылки добавленных сервисов в боковой панели','Open links to added services in the sidebar'),
    L('При переходе по ссылке KR Dock откроет добавленный сайт, даже если панель скрыта. Для обычной вкладки используйте Ctrl + клик или среднюю кнопку мыши.','A link to a pinned site opens KR Dock even if hidden. Ctrl + click or middle-click to use a regular tab.'),
    ds.routeLinks===true,v=>saveDock({routeLinks:v}))
   routeRow.id='krDockRouteLinks'
   const rSide=makeEl('div',c0,'kr-cc-row')
   const rSideI=makeEl('div',rSide)
   makeEl('div',rSideI,'kr-cc-row-title',L('Расположение панели','Dock position'))
   makeEl('div',rSideI,'kr-cc-row-desc',L('Можно поставить слева или справа — не конфликтует с Блокнотом и Split View','Place on the left or right — works side by side with Notebook and Split View'))
   const sBtns=makeEl('div',rSide,'kr-cc-actions')
   for(const [sv,sl] of [['left',L('Слева','Left')],['right',L('Справа','Right')]]){
    const b=makeEl('button',sBtns,'kr-cc-btn'+(ds.side===sv?' primary':''),sl)
    b.type='button';b.onclick=()=>saveDock({side:sv})
   }

   const rOv=makeEl('div',c0,'kr-cc-row')
   const rOvI=makeEl('div',rOv)
   makeEl('div',rOvI,'kr-cc-row-title',L('Режим открытия панели','Panel layout mode'))
   makeEl('div',rOvI,'kr-cc-row-desc',L('Сдвиг аккуратно сжимает сайт; Поверх открывает приложение над текущей страницей','Push resizes the page cleanly; Overlay slides the app above the active page'))
   const oBtns=makeEl('div',rOv,'kr-cc-actions')
   for(const [ov,ol] of [[false,L('Сдвиг области','Push workspace')],[true,L('Поверх страницы','Overlay page')]]){
    const b=makeEl('button',oBtns,'kr-cc-btn'+(!!ds.overlay===ov?' primary':''),ol)
    b.type='button';b.onclick=()=>saveDock({overlay:ov})
   }

   // Presets card
   const cPre=card(wrap,L('Готовые пресеты (добавляются по твоему выбору)','Ready-made Presets (added only on demand)'))
   const pGrid=makeEl('div',cPre,'kr-cc-actions')
   pGrid.style.flexWrap='wrap';pGrid.style.gap='8px'
   for(const p of DOCK_PRESETS){
    const added=apps.some(a=>a.id===p.id)
    const b=makeEl('button',pGrid,'kr-cc-btn'+(added?' primary':''),(added?'✓ ':'+ ')+L(p.ru,p.en))
    b.type='button'
    b.onclick=async()=>{
     if(added){
      await netCall({op:'dock-action',action:'open',id:p.id})
      return
     }
     const next=[...apps,{id:p.id,name:L(p.ru,p.en),url:p.url,icon:'',accent:p.accent,width:p.width,mode:'eco',notifications:'ask',mobile:!!p.mobile,zoom:100}]
     await saveDock({enabled:true,apps:next})
    }
   }

   // Add / Edit form card
   if(dockEditApp){
    const isNew=!apps.some(a=>a.id===dockEditApp.id)
    const cEd=card(wrap,isNew?L('Добавить своё веб-приложение','Add custom web application'):L('Редактировать приложение','Edit application'))
    const mkField=(lbl,val,ph,onIn)=>{
     const row=makeEl('div',cEd,'kr-cc-row')
     makeEl('div',row,'kr-cc-row-title',lbl)
     const inp=makeEl('input',row,'kr-cc-input')
     inp.value=val||'';inp.placeholder=ph||''
     inp.style.minWidth='260px'
     inp.oninput=()=>onIn(inp.value)
     return inp
    }
    mkField(L('Адрес сайта (URL)','Website URL'),dockEditApp.url,'https://example.com',v=>{dockEditApp.url=v})
    mkField(L('Название','Title'),dockEditApp.name,L('Например: Notion','e.g. Notion'),v=>{dockEditApp.name=v})

    // Icon picker row
    const rIco=makeEl('div',cEd,'kr-cc-row')
    const rIcoL=makeEl('div',rIco)
    makeEl('div',rIcoL,'kr-cc-row-title',L('Иконка','Icon'))
    makeEl('div',rIcoL,'kr-cc-row-desc',dockEditApp.icon?L('Выбрана собственная иконка','Custom icon selected'):L('Используется авто-favicon сайта','Uses site favicon automatically'))
    const iActs=makeEl('div',rIco,'kr-cc-actions')
    if(dockEditApp.icon){
     const img=makeEl('img',iActs)
     img.src=dockEditApp.icon;img.width=24;img.height=24;img.style.borderRadius='6px'
    }
    const bPick=makeEl('button',iActs,'kr-cc-btn',L('Выбрать файл…','Choose file…'))
    bPick.type='button'
    bPick.onclick=async()=>{
     const r=await netCall({op:'dock-pick-icon'})
     if(r&&r.ok&&r.dataUri){dockEditApp.icon=r.dataUri;render()}
    }
    if(dockEditApp.icon){
     const bClr=makeEl('button',iActs,'kr-cc-btn',L('Авто-favicon','Auto-favicon'))
     bClr.type='button';bClr.onclick=()=>{dockEditApp.icon='';render()}
    }

    // Width slider
    const rW=makeEl('div',cEd,'kr-cc-row')
    const rWL=makeEl('div',rW)
    const wTitle=makeEl('div',rWL,'kr-cc-row-title',L('Ширина панели: ','Panel width: ')+(dockEditApp.width||440)+' px')
    const rng=makeEl('input',rW)
    rng.type='range';rng.min='320';rng.max='900';rng.step='10';rng.value=String(dockEditApp.width||440)
    rng.oninput=()=>{dockEditApp.width=Number(rng.value);wTitle.textContent=L('Ширина панели: ','Panel width: ')+dockEditApp.width+' px'}

    // Background mode selector
    const rM=makeEl('div',cEd,'kr-cc-row')
    const rML=makeEl('div',rM)
    makeEl('div',rML,'kr-cc-row-title',L('Фоновая работа','Background mode'))
    makeEl('div',rML,'kr-cc-row-desc',L('Активный — держит живым в фоне; Экономичный — штатная заморозка Chromium; Выгрузка — освобождает RAM при закрытии','Active keeps it alive; Eco uses Chromium throttling; Unload frees RAM when collapsed'))
    const mBtns=makeEl('div',rM,'kr-cc-actions')
    for(const [mv,ml] of [['active',L('Активный','Active')],['eco',L('Экономичный','Eco')],['unload',L('Выгрузка','Unload')]]){
     const b=makeEl('button',mBtns,'kr-cc-btn'+(dockEditApp.mode===mv?' primary':''),ml)
     b.type='button';b.onclick=()=>{dockEditApp.mode=mv;render()}
    }

    // Mobile / Desktop view mode selector
    const rMob=makeEl('div',cEd,'kr-cc-row')
    const rMobL=makeEl('div',rMob)
    makeEl('div',rMobL,'kr-cc-row-title',L('Адаптация под ширину панели','Compact view mode'))
    makeEl('div',rMobL,'kr-cc-row-desc',L('Мобильный вид открывает удобную телефонную версию сайта (идеально для ВК, почты, новостей)','Mobile view loads the phone layout (ideal for VK, email, news)'))
    const mobBtns=makeEl('div',rMob,'kr-cc-actions')
    for(const [mv,ml] of [[true,L('Мобильный (телефон)','Mobile (phone)')],[false,L('Обычный (ПК)','Desktop (PC)')]]){
     const b=makeEl('button',mobBtns,'kr-cc-btn'+(!!dockEditApp.mobile===mv?' primary':''),ml)
     b.type='button';b.onclick=()=>{dockEditApp.mobile=mv;render()}
    }

    // Notifications permission selector
    const rN=makeEl('div',cEd,'kr-cc-row')
    const rNL=makeEl('div',rN)
    makeEl('div',rNL,'kr-cc-row-title',L('Уведомления сайта','Site notifications'))
    const nBtns=makeEl('div',rN,'kr-cc-actions')
    for(const [nv,nl] of [['ask',L('По запросу','Ask')],['allow',L('Разрешить','Allow')],['block',L('Блокировать','Block')]]){
     const b=makeEl('button',nBtns,'kr-cc-btn'+(dockEditApp.notifications===nv?' primary':''),nl)
     b.type='button';b.onclick=()=>{dockEditApp.notifications=nv;render()}
    }

    const eActs=makeEl('div',cEd,'kr-cc-actions')
    const bSave=makeEl('button',eActs,'kr-cc-btn primary',L('Сохранить','Save'))
    bSave.type='button'
    bSave.onclick=async()=>{
     let u=String(dockEditApp.url||'').trim()
     if(!u)return setStatus(L('Укажи адрес сайта','Enter a website URL'))
     if(!/^https?:\/\//i.test(u))u='https://'+u
     let host=''
     try{host=new URL(u).hostname}catch{return setStatus(L('Некорректный URL','Invalid URL'))}
     const entry={
      id:dockEditApp.id||('app_'+Date.now()),
      name:String(dockEditApp.name||'').trim()||host,
      url:u,
      icon:dockEditApp.icon||'',
      accent:dockEditApp.accent||'#5BB6F5',
      width:Math.max(320,Math.min(900,Number(dockEditApp.width)||440)),
      mode:dockEditApp.mode||'eco',
      notifications:dockEditApp.notifications||'ask',
      mobile:!!dockEditApp.mobile,
      zoom:Math.max(75,Math.min(150,Number(dockEditApp.zoom)||100))
     }
     const idx=apps.findIndex(a=>a.id===entry.id)
     const next=idx>=0?apps.map((a,i)=>i===idx?entry:a):[...apps,entry]
     dockEditApp=null
     await saveDock({enabled:true,apps:next})
    }
    const bCancel=makeEl('button',eActs,'kr-cc-btn',L('Отмена','Cancel'))
    bCancel.type='button';bCancel.onclick=()=>{dockEditApp=null;render()}
   }

   // Configured apps list card
   const cList=card(wrap,L('Добавленные приложения ('+apps.length+')','Added Applications ('+apps.length+')'))
   const topActs=makeEl('div',cList,'kr-cc-actions')
   topActs.style.marginBottom='10px'
   const bAddNew=makeEl('button',topActs,'kr-cc-btn primary',L('+ Добавить свой сайт','+ Add custom site'))
   bAddNew.type='button'
   bAddNew.onclick=()=>{
    dockEditApp={id:'app_'+Date.now(),name:'',url:'',icon:'',accent:'#5BB6F5',width:440,mode:'eco',notifications:'ask',mobile:true,zoom:100}
    render()
   }
   if(!apps.length){
    makeEl('p',cList,'kr-cc-row-desc',L('Пока ни одно приложение не добавлено. Выбери готовый пресет выше или добавь любой сайт — он появится на вертикальной панели KR Dock.','No applications added yet. Pick a preset above or add any website — it will appear on the KR Dock rail.'))
   }else{
    apps.forEach((a,idx)=>{
     const rt=rtMap.get(a.id)||{}
     const row=makeEl('div',cList,'kr-cc-row')
     const info=makeEl('div',row)
     const badgeTxt=rt.active?L(' · Открыто',' · Open'):(rt.loaded?L(' · В фоне',' · Background'):L(' · Не запущено',' · Idle'))
     const extra=(rt.audible?L(' · ♪ Звук',' · ♪ Audio'):'')+(rt.unread>0?(' · ('+rt.unread+')'):'')
     makeEl('div',info,'kr-cc-row-title',a.name+badgeTxt+extra)
     const modeLbl=a.mode==='active'?L('Активный','Active'):(a.mode==='unload'?L('Выгрузка','Unload'):L('Экономичный','Eco'))
     const viewLbl=a.mobile?L(' · Моб',' · Mobile'):L(' · ПК',' · PC')
     makeEl('div',info,'kr-cc-row-desc',a.url+' · '+a.width+'px · '+modeLbl+viewLbl)
     const btns=makeEl('div',row,'kr-cc-actions')
     const bOpen=makeEl('button',btns,'kr-cc-btn',L('Открыть','Open'))
     bOpen.type='button'
     bOpen.onclick=async()=>{const r=await netCall({op:'dock-action',action:'open',id:a.id});if(r&&r.ok&&dockState){dockState.runtime=r.runtime;render()}}
     if(rt.loaded){
      const bUnl=makeEl('button',btns,'kr-cc-btn',L('Выгрузить','Unload'))
      bUnl.type='button'
      bUnl.onclick=async()=>{const r=await netCall({op:'dock-action',action:'unload',id:a.id});if(r&&r.ok&&dockState){dockState.runtime=r.runtime;setStatus(L('Приложение выгружено, память освобождена','App unloaded, RAM freed'));render()}}
     }
     if(idx>0){
      const bUp=makeEl('button',btns,'kr-cc-btn','↑')
      bUp.type='button';bUp.title=L('Выше','Move up')
      bUp.onclick=()=>{const n=[...apps];[n[idx-1],n[idx]]=[n[idx],n[idx-1]];saveDock({apps:n})}
     }
     if(idx<apps.length-1){
      const bDn=makeEl('button',btns,'kr-cc-btn','↓')
      bDn.type='button';bDn.title=L('Ниже','Move down')
      bDn.onclick=()=>{const n=[...apps];[n[idx+1],n[idx]]=[n[idx],n[idx+1]];saveDock({apps:n})}
     }
     const bEd=makeEl('button',btns,'kr-cc-btn',L('Править','Edit'))
     bEd.type='button';bEd.onclick=()=>{dockEditApp={...a};render()}
     const bDel=makeEl('button',btns,'kr-cc-btn',L('Удалить','Remove'))
     bDel.type='button';bDel.onclick=()=>saveDock({apps:apps.filter(x=>x.id!==a.id)})
    })
   }
  }

  return wrap
 }

 function render(){
  if(!root)return
  stopHeroAnim()
  const q=query.trim().toLowerCase()
  const filtered=q?CATEGORIES.filter(c=>(c.ru+' '+c.en+' '+c.kw).toLowerCase().includes(q)):CATEGORIES
  navEl.replaceChildren()
  for(const c of filtered){
   const b=makeEl('button',navEl,'kr-cc-tab'+(c.id===activeCat?' active':''))
   b.type='button';b.dataset.cat=c.id
   if(c.id===activeCat)b.setAttribute('aria-current','page')
   const ico=makeEl('span',b,'kr-cc-tab-ico')
   if(SVG_ICONS[c.id])ico.appendChild(makeSvg(18,SVG_ICONS[c.id]))
   makeEl('span',b,'',L(c.ru,c.en))
   if(c.id==='about'&&updState&&updState.availableVersion){
    makeEl('span',b,'kr-cc-upd-dot')
   }
   b.onclick=()=>{
    activeCat=c.id
    render()
   }
  }
  if(filtered.length&&!filtered.some(c=>c.id===activeCat)){
   activeCat=filtered[0].id
   navEl.querySelector('.kr-cc-tab')?.classList.add('active')
  }
  bodyEl.replaceChildren()
  if(!filtered.length){
   const empty=card(bodyEl,L('Ничего не найдено','Nothing found'))
   makeEl('p',empty,'kr-cc-row-desc',L('Попробуй другой запрос, например: «VPN», «планеты», «пароли», «память» или «загрузки».','Try another query, e.g. VPN, planets, passwords, memory or downloads.'))
   return
  }
  bodyEl.appendChild(renderCategory(activeCat))
 }

 function ensureUi(){
  if(root)return
  if(window.krAtmosphere&&window.krAtmosphere.onTextureReady){
   window.krAtmosphere.onTextureReady(()=>{
    if(root&&!root.hidden&&activeCat==='appearance'){
     if(repaintPersCanvases)repaintPersCanvases()
     else render()
    }
   })
  }
  root=makeEl('div',document.body)
  root.id='krControlCenter';root.hidden=true
  const side=makeEl('aside',root,'kr-cc-side')
  const brand=makeEl('div',side,'kr-cc-brand')
  const bid=makeEl('div',brand,'kr-cc-brand-id')
  const logo=makeEl('div',bid,'kr-cc-logo')
  logo.appendChild(makeCubeSvg(26))
  const btxt=makeEl('div',bid)
  makeEl('h1',btxt,'','KRbrowser')
  const closeBtn=makeEl('button',brand,'kr-cc-close','×')
  closeBtn.type='button';closeBtn.title=L('Закрыть (Esc)','Close (Esc)')
  closeBtn.setAttribute('aria-label',closeBtn.title)
  closeBtn.onclick=closeCenter

  const sWrap=makeEl('div',side,'kr-cc-search')
  const sIco=makeEl('span',sWrap,'kr-cc-search-ico')
  sIco.appendChild(makeSvg(14,SVG_ICONS.search,'currentColor','1.8'))
  searchEl=makeEl('input',sWrap)
  searchEl.type='search';searchEl.id='krCcSearch'
  searchEl.placeholder=L('Поиск в настройках','Search settings')
  searchEl.oninput=()=>{query=searchEl.value;render()}

  navEl=makeEl('div',side,'kr-cc-nav')
  bodyEl=makeEl('main',root,'kr-cc-main')

  document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&root&&!root.hidden)closeCenter()
  })
 }

 async function openCenter(cat){
  ensureUi()
  if(cat&&CATEGORIES.some(c=>c.id===cat))activeCat=cat
  document.documentElement.classList.add('kr-cc-open')
  window.krAtmosphere&&window.krAtmosphere.sync&&window.krAtmosphere.sync()
  root.hidden=false
  requestAnimationFrame(()=>root.classList.add('open'))
  render()
  await loadAll()
  render()
 }

 function closeCenter(){
  if(!root||root.hidden)return
  stopHeroAnim()
  root.classList.remove('open')
  document.documentElement.classList.remove('kr-cc-open')
  window.krAtmosphere&&window.krAtmosphere.sync&&window.krAtmosphere.sync()
  setTimeout(()=>{if(root&&!root.classList.contains('open'))root.hidden=true},180)
  if(location.hash.startsWith('#kr-')){
   try{history.replaceState(null,'',location.pathname)}catch{}
  }
 }

 window.krOpenControlCenter=openCenter
 window.krCloseControlCenter=closeCenter

 // Handle direct kr://settings, kr://vpn, kr://about, kr://worlds hash routing
 function handleHash(){
  const h=(location.hash||'').toLowerCase()
  if(h==='#kr-settings'||h.startsWith('#kr-settings/')){
   const sub=h.slice('#kr-settings'.length).replace(/^\//,'')
   const parts=sub.split('/')
   if(parts[0]==='dock'&&parts[1]){
    openCenter('dock').then(()=>{
     const apps=dockState&&Array.isArray(dockState.apps)?dockState.apps:[]
     const found=apps.find(a=>a.id.toLowerCase()===parts[1])
     if(found){dockEditApp={...found};render()}
    })
   }else{
    openCenter(parts[0]||'profile')
   }
  }else if(h==='#kr-about'){
   openCenter('about')
  }else if(h==='#kr-vpn'){
   // Open VPN dialog directly (or fallback to VPN category in Control Center)
   setTimeout(()=>{
    const btn=document.getElementById('krVpn')
    if(btn)btn.click()
    else openCenter('vpn')
   },60)
  }else if(h==='#kr-worlds'){
   setTimeout(()=>{
    if(window.krOpenAtmosphere)window.krOpenAtmosphere()
    else openCenter('appearance')
   },60)
  }
 }
 window.addEventListener('hashchange',handleHash)
 if(location.hash.startsWith('#kr-'))setTimeout(handleHash,20)
})()
