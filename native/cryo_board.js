// KRbrowser Orbital Glass — New Tab Interactions, Crisp Cube Brand, Minimal Header & Dense Board Watch
;(()=>{
 if(location.hash==='#kr-notes'||location.hash==='#kr-studio'||location.hash==='#kr-vpn-popup')return
 // 1. Pointer specular light tracking on glass tiles & controls (rAF-throttled + cached rect)
 {
  let specRaf=0,specEl=null,specRect=null,specX=0,specY=0
  window.addEventListener('resize',()=>{specRect=null},{passive:true})
  window.addEventListener('scroll',()=>{specRect=null},{passive:true})
  document.addEventListener('pointermove',e=>{
   const t=e.target&&e.target.closest?e.target.closest('.tile,nav button'):null
   if(!t){specEl=null;specRect=null;return}
   if(t!==specEl){specEl=t;specRect=null}
   specX=e.clientX;specY=e.clientY
   if(!specRaf){
    specRaf=requestAnimationFrame(()=>{
     specRaf=0
     if(!specEl||!specEl.isConnected)return
     if(!specRect)specRect=specEl.getBoundingClientRect()
     specEl.style.setProperty('--mx',((specX-specRect.left)/Math.max(1,specRect.width)*100).toFixed(1)+'%')
     specEl.style.setProperty('--my',((specY-specRect.top)/Math.max(1,specRect.height)*100).toFixed(1)+'%')
    })
   }
  },{passive:true})
 }

 // 2. Subtle warp transition on navigation
 const form=document.querySelector('form')
 if(form){
  form.addEventListener('submit',()=>{
   if(!document.documentElement.classList.contains('kr-reduced')&&!document.documentElement.classList.contains('kr-no-anim')){
    document.body.classList.add('kr-warp')
   }
  })
 }
 document.addEventListener('click',e=>{
  const a=e.target&&e.target.closest?e.target.closest('.tile a'):null
  if(a&&!document.documentElement.classList.contains('kr-reduced')&&!document.documentElement.classList.contains('kr-no-anim')){
   document.body.classList.add('kr-warp')
  }
 })

 // 3. Inject crisp vector KR Cube icon into header brand (matching 01-New-Tab.png)
 const brandEl=document.querySelector('header strong')
 if(brandEl&&!brandEl.querySelector('.kr-brand-svg')){
  const ns='http://www.w3.org/2000/svg'
  const svg=document.createElementNS(ns,'svg')
  svg.setAttribute('viewBox','0 0 32 32')
  svg.setAttribute('class','kr-brand-svg')
  svg.setAttribute('aria-hidden','true')
  const mk=(tag,attrs)=>{const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n}
  svg.append(
   mk('polygon',{points:'16,3 28,9.5 16,16 4,9.5',fill:'#DCEAF6'}),
   mk('polygon',{points:'4,9.5 16,16 16,29 4,22.5',fill:'#7E93A8'}),
   mk('polygon',{points:'28,9.5 28,22.5 16,29 16,16',fill:'#273649'}),
   mk('path',{d:'M16,3 L28,9.5 L28,22.5 L16,29 L4,22.5 L4,9.5 Z M16,16 L16,29 M16,16 L28,9.5 M16,16 L4,9.5',fill:'none',stroke:'rgba(225,244,255,0.6)', 'stroke-width':'1.1','stroke-linejoin':'round'})
  )
  brandEl.prepend(svg)
 }

 // 4. Auto-detect dense tile boards (> 8 tiles) to activate spacious compact layout
 const boardEl=document.getElementById('board')
 if(boardEl){
  const checkDensity=()=>{
   const count=boardEl.querySelectorAll('.tile:not(.empty)').length
   document.documentElement.classList.toggle('kr-dense-board',count>8)
  }
  new MutationObserver(checkDensity).observe(boardEl,{childList:true,subtree:true})
  checkDensity()
 }

 // 5. Minimal Header matching 01-New-Tab.png: "🪐 Миры | ⚙"
 // All existing legacy buttons stay mounted in #krNavDrawer so every command/test works!
 const nav=document.querySelector('nav')
 if(!nav||document.getElementById('krMenuToggle'))return
 const isEn=document.documentElement.lang==='en'
 const buttons=[...nav.querySelectorAll(':scope > button')]
 const drawer=document.createElement('div')
 drawer.id='krNavDrawer'
 drawer.className='kr-nav-drawer'
 drawer.hidden=true

 const atmoBtn=document.createElement('button')
 atmoBtn.id='krAtmoOpen';atmoBtn.type='button'
 atmoBtn.textContent=isEn?'✦ Cosmic Worlds':'✦ Космические миры'

 const ccBtn=document.createElement('button')
 ccBtn.id='krControlCenterOpen';ccBtn.type='button'
 ccBtn.textContent=isEn?'⚙ Personalization & Settings':'⚙ Персонализация и настройки'
 ccBtn.onclick=()=>{drawer.hidden=true;window.krOpenControlCenter&&window.krOpenControlCenter('appearance')}

 const icons={
  krVpn:'◎ ',history:'◷ ',marks:'★ ',downloads:'↓ ',
  krShieldOpen:'◈ ',krColorsOpen:'◐ ',krPerfOpen:'⚡ ',
  krAutoImpOpen:'⇄ ',krVotOpen:'CC ',settings:'🎨 ',language:'🌐 '
 }
 drawer.append(ccBtn,atmoBtn)
 for(const b of buttons){
  if(b.id==='settings'&&b.textContent.trim()==='⚙'){
   b.textContent=isEn?'🎨 Board & Tiles':'🎨 Оформление табло'
  }else if(b.id!=='krVpn'&&icons[b.id]&&!b.textContent.startsWith(icons[b.id].trim())){
   b.textContent=icons[b.id]+b.textContent
  }
  b.addEventListener('click',()=>{
   drawer.hidden=true
   toggle.setAttribute('aria-expanded','false')
  })
  drawer.appendChild(b)
 }

 const ns='http://www.w3.org/2000/svg'
 const mkSvg=(paths)=>{
  const s=document.createElementNS(ns,'svg')
  s.setAttribute('viewBox','0 0 24 24');s.setAttribute('width','17');s.setAttribute('height','17')
  s.setAttribute('fill','none');s.setAttribute('stroke','currentColor');s.setAttribute('stroke-width','1.6')
  s.setAttribute('stroke-linecap','round');s.setAttribute('stroke-linejoin','round')
  for(const [tag,attrs] of paths){
   const n=document.createElementNS(ns,tag)
   for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v)
   s.appendChild(n)
  }
  return s
 }

 // Keep the native select for keyboard navigation and its browser popup.
 const search=document.getElementById('search')
 const engine=document.getElementById('engine')
 const submit=search?.querySelector('button')
 if(engine&&submit){
  const picker=document.createElement('span')
  picker.className='kr-engine-picker'
  const arrow=mkSvg([['path',{d:'M4 12h16M13 5l7 7-7 7'}]])
  const chevron=mkSvg([['path',{d:'m6 9 6 6 6-6'}]])
  for(const icon of [arrow,chevron]){
   icon.setAttribute('stroke-width','1.9')
   icon.setAttribute('aria-hidden','true')
  }
  engine.setAttribute('aria-label',isEn?'Search engine':'Поисковая система')
  engine.before(picker)
  picker.append(engine,chevron)
  submit.type='submit'
  submit.className='kr-search-go'
  submit.title=isEn?'Search or open address':'Найти или открыть адрес'
  submit.setAttribute('aria-label',submit.title)
  submit.replaceChildren(arrow)
 }
 const quickWorlds=document.createElement('button')
 quickWorlds.id='krQuickWorlds';quickWorlds.type='button'
 quickWorlds.className='kr-header-pill'
 quickWorlds.title=isEn?'Orbital worlds':'Космические миры'
 quickWorlds.append(
  mkSvg([['circle',{cx:'12',cy:'12',r:'5.5'}],['ellipse',{cx:'12',cy:'12',rx:'10.5',ry:'3.4',transform:'rotate(-24 12 12)'}]]),
  document.createTextNode(isEn?'Worlds':'Миры')
 )
 quickWorlds.onclick=()=>window.krOpenAtmosphere&&window.krOpenAtmosphere()

 const sep=document.createElement('span')
 sep.className='kr-header-sep'
 sep.setAttribute('aria-hidden','true')

 const wrap=document.createElement('div')
 wrap.className='kr-menu-wrap'
 const toggle=document.createElement('button')
 toggle.id='krMenuToggle'
 toggle.type='button'
 toggle.className='kr-header-pill kr-header-gear'
 toggle.setAttribute('aria-expanded','false')
 toggle.title=isEn?'Personalization & Control Center (Right-click for quick menu)':'Персонализация и настройки (ПКМ — быстрое меню)'
 toggle.append(mkSvg([
  ['circle',{cx:'12',cy:'12',r:'3'}],
  ['path',{d:'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z'}]
 ]))

 // Clicking gear opens Orbital Glass Personalization directly (Shift-click or right-click toggles quick drawer)
 toggle.addEventListener('click',e=>{
  e.stopPropagation()
  if(e.shiftKey){
   const open=drawer.hidden
   drawer.hidden=!open
   toggle.setAttribute('aria-expanded',String(open))
   return
  }
  if(window.krOpenControlCenter){
   window.krOpenControlCenter('appearance')
  }else{
   const open=drawer.hidden
   drawer.hidden=!open
   toggle.setAttribute('aria-expanded',String(open))
  }
 })
 toggle.addEventListener('contextmenu',e=>{
  e.preventDefault();e.stopPropagation()
  const open=drawer.hidden
  drawer.hidden=!open
  toggle.setAttribute('aria-expanded',String(open))
 })
 document.addEventListener('click',e=>{
  if(!drawer.hidden&&!wrap.contains(e.target)){
   drawer.hidden=true
   toggle.setAttribute('aria-expanded','false')
  }
 })
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!drawer.hidden){
   drawer.hidden=true
   toggle.setAttribute('aria-expanded','false')
  }
 })
 wrap.append(toggle,drawer)
 const updPill=document.createElement('button')
 updPill.id='krUpdPill';updPill.type='button'
 updPill.className='kr-header-pill kr-upd-pill'
 updPill.hidden=true
 updPill.onclick=()=>window.krOpenControlCenter&&window.krOpenControlCenter('about')
 window.krSyncUpdatePill=(ver)=>{
  if(ver){
   updPill.textContent=(isEn?'↑ Update ':'↑ Обнова ')+ver
   updPill.title=isEn?('KRbrowser '+ver+' is ready to download'):('Доступно обновление KRbrowser '+ver)
   updPill.hidden=false
  }else{
   updPill.hidden=true
  }
 }
 const sep2=document.createElement('span')
 sep2.className='kr-header-sep'
 sep2.setAttribute('aria-hidden','true')

 const quickStudio=document.createElement('button')
 quickStudio.id='krQuickStudio';quickStudio.type='button'
 quickStudio.className='kr-header-pill'
 quickStudio.title=isEn?'KR Media Studio — trim video & audio locally':'KR Медиа-студия — локальная обрезка видео и аудио'
 quickStudio.append(
  mkSvg([
   ['circle',{cx:'6',cy:'6',r:'3'}],
   ['circle',{cx:'6',cy:'18',r:'3'}],
   ['line',{x1:'20',y1:'4',x2:'8.12',y2:'15.88'}],
   ['line',{x1:'14.47',y1:'14.48',x2:'20',y2:'20'}],
   ['line',{x1:'8.12',y1:'8.12',x2:'12',y2:'12'}]
  ]),
  document.createTextNode(isEn?'Media':'Медиа')
 )
 quickStudio.onclick=()=>{location.hash='#kr-studio'}

 nav.append(updPill,quickWorlds,sep,wrap,sep2,quickStudio)

 // 6. Initialize Smart Layout Fixer on NTP search box + quiet 6h update check
 if(window.chrome&&chrome.send){
  let bootTok=81000
  const bootWait=new Map()
  const prevReply=window.krNetworkReply
  window.krNetworkReply=(id,res)=>{
   const fn=bootWait.get(id)
   if(fn){bootWait.delete(id);fn(res);return}
   if(prevReply)prevReply(id,res)
  }
  const bootCall=(cmd)=>new Promise(resolve=>{
   const id=++bootTok
   bootWait.set(id,resolve)
   try{chrome.send('krNetwork',[id,cmd])}catch{bootWait.delete(id);resolve(null)}
   setTimeout(()=>{if(bootWait.has(id)){bootWait.delete(id);resolve(null)}},10000)
  })
  // Init Smart Layout immediately from cached localStorage, then sync from C++ prefs on idle
  let cachedLayout='auto'
  try{const v=localStorage.getItem('krSmartLayout');if(v==='auto'||v==='hint'||v==='off')cachedLayout=v}catch{}
  if(window.__krSmartLayoutInit)window.__krSmartLayoutInit(cachedLayout,!isEn)
  const syncPrefs=()=>{
   bootCall({op:'kr-settings-read'}).then(r=>{
    const mode=(r&&r.ok&&r.smartLayout)?r.smartLayout:'auto'
    try{localStorage.setItem('krSmartLayout',mode)}catch{}
    if(window.__krSmartLayoutInit)window.__krSmartLayoutInit(mode,!isEn)
   })
  }
  if(typeof requestIdleCallback==='function')requestIdleCallback(syncPrefs,{timeout:600})
  else setTimeout(syncPrefs,250)
  // Quietly check update status after NTP settles (cached/throttled to 6h in C++ PrefService)
  setTimeout(async()=>{
   const u=await bootCall({op:'update-read'})
   if(u&&u.ok&&u.availableVersion){
    window.krSyncUpdatePill(u.availableVersion)
   }
   if(!u||u.autoCheck!==false){
    const chk=await bootCall({op:'update-auto-check'})
    if(chk&&chk.ok&&chk.available&&chk.version){
     window.krSyncUpdatePill(chk.version)
    }else if(chk&&chk.ok&&!chk.skipped&&!chk.available){
     window.krSyncUpdatePill('')
    }
   }
  },4500)
 }
})()
