;(()=>{
 if(document.getElementById('krCryoCanvas'))return
 const canvas=document.createElement('canvas')
 canvas.id='krCryoCanvas'
 canvas.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none;'
 document.body.prepend(canvas)
 const ctx=canvas.getContext('2d')
 if(!ctx)return

 let W=0,H=0,dpr=1,mouseX=0.5,mouseY=0.5,searchBoost=0,warp=0
 const stars=[],flakes=[],ripples=[]

 function resize(){
  dpr=Math.min(window.devicePixelRatio||1,2)
  W=window.innerWidth||1280;H=window.innerHeight||800
  canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr)
  ctx.setTransform(dpr,0,0,dpr,0,0)
 }
 resize()
 window.addEventListener('resize',resize)

 for(let i=0;i<95;i++){
  stars.push({x:Math.random(),y:Math.random(),r:0.5+Math.random()*1.5,a:0.2+Math.random()*0.7,tw:Math.random()*6.28})
 }
 for(let i=0;i<85;i++){
  flakes.push({
   angle:Math.random()*6.283,
   dist:0.09+Math.random()*0.62,
   speed:0.002+Math.random()*0.006,
   pull:0.00025+Math.random()*0.00055,
   size:0.9+Math.random()*2.1,
   ice:Math.random()>0.35
  })
 }

 window.addEventListener('pointermove',e=>{
  mouseX=e.clientX/Math.max(1,W)
  mouseY=e.clientY/Math.max(1,H)
  const tile=e.target&&e.target.closest?e.target.closest('.tile,dialog button,nav button'):null
  if(tile){
   const r=tile.getBoundingClientRect()
   tile.style.setProperty('--mx',(e.clientX-r.left)+'px')
   tile.style.setProperty('--my',(e.clientY-r.top)+'px')
  }
 },{passive:true})

 window.addEventListener('pointerdown',e=>{
  if(document.documentElement.classList.contains('kr-reduced'))return
  ripples.push({x:e.clientX,y:e.clientY,r:4,max:76,alpha:0.62})
 },{passive:true})

 // Boost singularity when focusing or typing in the search bar
 document.addEventListener('focusin',e=>{
  if(e.target&&e.target.matches&&e.target.matches('input[type=search],#q,form input'))searchBoost=1
 })
 document.addEventListener('focusout',()=>{searchBoost=0})
 document.addEventListener('input',e=>{
  if(e.target&&e.target.matches&&e.target.matches('input[type=search],#q'))searchBoost=1.6
 })

 // Smooth cryo warp pulse on navigation
 document.addEventListener('click',e=>{
  const a=e.target&&e.target.closest?e.target.closest('.tile a[href]'):null
  if(a&&!document.documentElement.classList.contains('kr-reduced')){
   warp=1
   document.body.classList.add('kr-warp')
   setTimeout(()=>document.body.classList.remove('kr-warp'),320)
  }
 })

 let t=0
 function drawFrame(animate){
  const reduced=document.documentElement.classList.contains('kr-reduced')
  const cx=W*0.5+(mouseX-0.5)*-24
  const cy=H*0.30+(mouseY-0.5)*-16
  const baseR=Math.min(W,H)*0.115
  const boost=1+searchBoost*0.45+warp*1.4
  if(searchBoost>0.02)searchBoost*=0.97
  if(warp>0.02)warp*=0.88

  // Deep cosmic void gradient
  const bg=ctx.createRadialGradient(cx,cy,baseR*0.3,cx,cy,Math.max(W,H)*0.85)
  bg.addColorStop(0,'#0c1a2e')
  bg.addColorStop(0.32,'#080e1c')
  bg.addColorStop(0.75,'#050811')
  bg.addColorStop(1,'#03050b')
  ctx.fillStyle=bg
  ctx.fillRect(0,0,W,H)

  // Subtle winter cosmic aurora wisps
  ctx.save()
  ctx.globalCompositeOperation='screen'
  const a1=ctx.createRadialGradient(cx-baseR*2.1,cy-baseR*0.8,10,cx-baseR*1.6,cy-baseR*0.4,baseR*3.4)
  a1.addColorStop(0,'rgba(72,188,245,0.11)')
  a1.addColorStop(0.5,'rgba(88,125,220,0.05)')
  a1.addColorStop(1,'rgba(0,0,0,0)')
  ctx.fillStyle=a1;ctx.fillRect(0,0,W,H)

  const a2=ctx.createRadialGradient(cx+baseR*2.2,cy+baseR*0.3,10,cx+baseR*1.8,cy+baseR*0.2,baseR*3.1)
  a2.addColorStop(0,'rgba(148,230,255,0.12)')
  a2.addColorStop(0.55,'rgba(52,145,210,0.04)')
  a2.addColorStop(1,'rgba(0,0,0,0)')
  ctx.fillStyle=a2;ctx.fillRect(0,0,W,H)
  ctx.restore()

  // Background stars
  for(const s of stars){
   const pulse=0.55+0.45*Math.sin(t*1.2+s.tw)
   ctx.fillStyle=`rgba(210,240,255,${(s.a*pulse).toFixed(3)})`
   ctx.beginPath()
   ctx.arc(s.x*W,s.y*H,s.r,0,6.283)
   ctx.fill()
  }

  // Tilted glacial accretion disk (back half)
  ctx.save()
  ctx.translate(cx,cy)
  ctx.rotate(-0.18)
  ctx.scale(1,0.30)
  for(let ring=0;ring<3;ring++){
   const rr=baseR*(1.45+ring*0.48)
   const g=ctx.createRadialGradient(0,0,rr*0.65,0,0,rr*1.35)
   g.addColorStop(0,'rgba(220,248,255,0)')
   g.addColorStop(0.45,`rgba(155,228,255,${(0.22-ring*0.05)*boost})`)
   g.addColorStop(0.7,`rgba(70,165,235,${(0.14-ring*0.03)*boost})`)
   g.addColorStop(1,'rgba(0,0,0,0)')
   ctx.fillStyle=g
   ctx.beginPath()
   ctx.arc(0,0,rr*1.35,0,6.283)
   ctx.fill()
  }
  // Swirling ice filaments on the disk
  ctx.strokeStyle=`rgba(198,242,255,${Math.min(0.45,0.20*boost)})`
  ctx.lineWidth=1.4
  for(let k=0;k<6;k++){
   const ang=t*(0.24+k*0.04)*boost+k*1.05
   const r1=baseR*(1.3+k*0.24)
   ctx.beginPath()
   ctx.arc(0,0,r1,ang,ang+1.35)
   ctx.stroke()
  }
  ctx.restore()

  // Outer glacial photon ring halo
  const halo=ctx.createRadialGradient(cx,cy,baseR*0.86,cx,cy,baseR*1.62)
  halo.addColorStop(0,'rgba(0,0,0,0)')
  halo.addColorStop(0.14,`rgba(232,250,255,${Math.min(0.95,0.68*boost)})`)
  halo.addColorStop(0.28,`rgba(130,218,255,${Math.min(0.65,0.34*boost)})`)
  halo.addColorStop(0.65,'rgba(44,122,204,0.08)')
  halo.addColorStop(1,'rgba(0,0,0,0)')
  ctx.fillStyle=halo
  ctx.beginPath()
  ctx.arc(cx,cy,baseR*1.62,0,6.283)
  ctx.fill()

  // Event horizon (pure dark singularity core)
  const core=ctx.createRadialGradient(cx,cy,baseR*0.15,cx,cy,baseR*0.97)
  core.addColorStop(0,'#02040a')
  core.addColorStop(0.84,'#03060e')
  core.addColorStop(1,'rgba(110,205,250,0.45)')
  ctx.fillStyle=core
  ctx.beginPath()
  ctx.arc(cx,cy,baseR*0.97,0,6.283)
  ctx.fill()

  // Snow/stardust particles spiralling toward the singularity
  const maxD=Math.max(W,H)*0.62
  for(const f of flakes){
   if(animate&&!reduced){
    f.angle+=f.speed*(0.65+0.9/Math.max(0.12,f.dist))*boost
    f.dist-=f.pull*boost
    if(f.dist<0.075){f.dist=0.48+Math.random()*0.22;f.angle=Math.random()*6.283}
   }
   const px=cx+Math.cos(f.angle)*f.dist*maxD
   const py=cy+Math.sin(f.angle)*f.dist*maxD*0.58
   const alpha=Math.min(0.85,Math.max(0.08,(f.dist-0.07)*2.2))
   ctx.fillStyle=f.ice?`rgba(195,240,255,${alpha.toFixed(3)})`:`rgba(255,255,255,${(alpha*0.85).toFixed(3)})`
   ctx.beginPath()
   ctx.arc(px,py,f.size*(0.5+f.dist),0,6.283)
   ctx.fill()
  }

  // Click cryo ripples
  for(let i=ripples.length-1;i>=0;i--){
   const rp=ripples[i]
   rp.r+=3.2
   rp.alpha*=0.91
   if(rp.alpha<0.02||rp.r>rp.max){ripples.splice(i,1);continue}
   ctx.strokeStyle=`rgba(168,232,255,${rp.alpha.toFixed(3)})`
   ctx.lineWidth=1.5
   ctx.beginPath()
   ctx.arc(rp.x,rp.y,rp.r,0,6.283)
   ctx.stroke()
  }

  if(animate&&!reduced){
   t+=0.016
   requestAnimationFrame(()=>drawFrame(true))
  }
 }

 // Re-trigger animation if reduced-motion is toggled off
 new MutationObserver(()=>{
  if(!document.documentElement.classList.contains('kr-reduced'))drawFrame(true)
  else drawFrame(false)
 }).observe(document.documentElement,{attributes:true,attributeFilter:['class']})

 drawFrame(!document.documentElement.classList.contains('kr-reduced'))
})()


// Compact Cryo Header Menu: keep only VPN (with live status dot) + "Меню" visible;
// tuck secondary buttons neatly into a glass dropdown drawer without breaking any IDs.
;(()=>{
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
