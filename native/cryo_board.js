// KRbrowser Singularity UI Micro-Interactions & Minimal Header (VPN & full menu live in native Toolbar!)
;(()=>{
 // Pointer specular light tracking on glass tiles & nav buttons
 document.addEventListener('pointermove',e=>{
  const t=e.target&&e.target.closest?e.target.closest('.tile,nav button'):null
  if(!t)return
  const r=t.getBoundingClientRect()
  t.style.setProperty('--mx',((e.clientX-r.left)/Math.max(1,r.width)*100).toFixed(1)+'%')
  t.style.setProperty('--my',((e.clientY-r.top)/Math.max(1,r.height)*100).toFixed(1)+'%')
 },{passive:true})

 // Subtle depth transition when navigating from search or tiles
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

 // Clean up the New Tab top bar: remove duplicate VPN & sprawling buttons because
 // VPN & the full "✦ KR" menu now live cleanly in the native floating glass toolbar!
 // Keep all original button nodes inside a sleek hidden-until-opened drawer so every
 // existing panel trigger and ID continues to work reliably.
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
 atmoBtn.textContent=isEn?'✦ Worlds & Seasons':'✦ Планеты и сезоны'

 const ccBtn=document.createElement('button')
 ccBtn.id='krControlCenterOpen';ccBtn.type='button'
 ccBtn.textContent=isEn?'⚙ Control Center':'⚙ Центр управления'
 ccBtn.onclick=()=>{drawer.hidden=true;window.krOpenControlCenter&&window.krOpenControlCenter('profile')}

 const icons={
  krVpn:'◎ ',history:'◷ ',marks:'★ ',downloads:'↓ ',
  krShieldOpen:'◈ ',krColorsOpen:'◐ ',krPerfOpen:'⚡ ',
  krAutoImpOpen:'⇄ ',krVotOpen:'文 ',settings:'🎨 ',language:'🌐 '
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

 // Minimal subtle quick pill on New Tab header: quick planet switcher + clean settings icon
 const quickWorlds=document.createElement('button')
 quickWorlds.id='krQuickWorlds';quickWorlds.type='button'
 quickWorlds.className='kr-header-pill'
 quickWorlds.title=isEn?'Cosmic worlds & seasons':'Космические миры и сезоны'
 quickWorlds.textContent=isEn?'✦ Worlds':'✦ Миры'
 quickWorlds.onclick=()=>window.krOpenAtmosphere&&window.krOpenAtmosphere()

 const wrap=document.createElement('div')
 wrap.className='kr-menu-wrap'
 const toggle=document.createElement('button')
 toggle.id='krMenuToggle'
 toggle.type='button'
 toggle.className='kr-header-pill kr-header-gear'
 toggle.setAttribute('aria-expanded','false')
 toggle.title=isEn?'KRbrowser Control Center & Menu':'Центр управления KRbrowser'
 toggle.textContent='⚙'

 toggle.addEventListener('click',e=>{
  e.stopPropagation()
  if(e.shiftKey){
   const open=drawer.hidden
   drawer.hidden=!open
   toggle.setAttribute('aria-expanded',String(open))
   return
  }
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
 nav.append(quickWorlds,wrap)
})()
