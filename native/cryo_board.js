// KRbrowser Singularity UI Micro-Interactions & Compact Glass Header Menu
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
   if(!document.documentElement.classList.contains('kr-reduced')){
    document.body.classList.add('kr-warp')
   }
  })
 }
 document.addEventListener('click',e=>{
  const a=e.target&&e.target.closest?e.target.closest('.tile a'):null
  if(a&&!document.documentElement.classList.contains('kr-reduced')){
   document.body.classList.add('kr-warp')
  }
 })

 // Compact Singularity Header Menu: keep only VPN (with live indicator) + "Меню"
 const nav=document.querySelector('nav')
 if(!nav||document.getElementById('krMenuToggle'))return
 const isEn=document.documentElement.lang==='en'
 const keepIds=new Set(['krVpn'])
 const buttons=[...nav.querySelectorAll(':scope > button')]
 const tucked=buttons.filter(b=>!keepIds.has(b.id))
 if(!tucked.length)return

 const wrap=document.createElement('div')
 wrap.className='kr-menu-wrap'
 const toggle=document.createElement('button')
 toggle.id='krMenuToggle'
 toggle.type='button'
 toggle.setAttribute('aria-expanded','false')
 toggle.textContent=isEn?'☰ Menu':'☰ Меню'

 const drawer=document.createElement('div')
 drawer.id='krNavDrawer'
 drawer.className='kr-nav-drawer'
 drawer.hidden=true

 const icons={
  history:'◷ ',marks:'★ ',downloads:'↓ ',
  krShieldOpen:'◈ ',krColorsOpen:'◐ ',krPerfOpen:'⚡ ',
  krAutoImpOpen:'⇄ ',krVotOpen:'文 ',settings:'⚙ ',language:'🌐 '
 }
 for(const b of tucked){
  if(b.id==='settings'&&b.textContent.trim()==='⚙'){
   b.textContent=isEn?'⚙ Appearance':'⚙ Оформление'
  }else if(icons[b.id]&&!b.textContent.startsWith(icons[b.id].trim())){
   b.textContent=icons[b.id]+b.textContent
  }
  b.addEventListener('click',()=>{
   drawer.hidden=true
   toggle.setAttribute('aria-expanded','false')
  })
  drawer.appendChild(b)
 }

 toggle.addEventListener('click',e=>{
  e.stopPropagation()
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
 nav.appendChild(wrap)
})()
