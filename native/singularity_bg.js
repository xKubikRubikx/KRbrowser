// KRbrowser Singularity Design — WebGL Gravitational-Lensing Black Hole & Atmosphere Engine
// Modes: 'singularity' | 'frozen' | 'deep' | 'minimal'
// Intensity: 'eco' | 'balanced' | 'high'
// Automatically pauses rendering when tab is hidden (0% background CPU/GPU).
;(()=>{
 if(document.getElementById('krCryoCanvas'))return
 const isEn=document.documentElement.lang==='en'
 const t=(ru,en)=>isEn?en:ru

 const STORE_KEY='kr-singularity-atmo-v1'
 function loadCfg(){
  try{
   const o=JSON.parse(localStorage.getItem(STORE_KEY)||'{}')
   return {
    mode:['singularity','frozen','deep','minimal'].includes(o.mode)?o.mode:'singularity',
    intensity:['eco','balanced','high'].includes(o.intensity)?o.intensity:'balanced',
    noAnim:!!o.noAnim
   }
  }catch{return {mode:'singularity',intensity:'balanced',noAnim:false}}
 }
 let cfg=loadCfg()
 function saveCfg(){
  try{localStorage.setItem(STORE_KEY,JSON.stringify(cfg))}catch{}
  document.documentElement.dataset.krAtmo=cfg.mode
  document.documentElement.classList.toggle('kr-no-anim',cfg.noAnim||cfg.mode==='minimal')
 }
 saveCfg()

 const canvas=document.createElement('canvas')
 canvas.id='krCryoCanvas'
 canvas.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none;'
 document.body.prepend(canvas)

 // Track subtle mouse parallax & search focus glow
 let targetMx=0,targetMy=0,mx=0,my=0,targetBoost=0,boost=0
 window.addEventListener('pointermove',e=>{
  if(cfg.noAnim||cfg.mode==='minimal')return
  const w=window.innerWidth||1280,h=window.innerHeight||800
  targetMx=(e.clientX/w-0.5)*2.0
  targetMy=(0.5-e.clientY/h)*2.0
 },{passive:true})
 const searchInput=document.querySelector('input[type=search],#q')
 if(searchInput){
  searchInput.addEventListener('focus',()=>{targetBoost=1})
  searchInput.addEventListener('blur',()=>{targetBoost=0})
 }

 // ---- WebGL Gargantua Gravitational Lensing Shader ----
 const VS=`
 attribute vec2 a_pos;
 varying vec2 v_uv;
 void main(){
  v_uv=a_pos*0.5+0.5;
  gl_Position=vec4(a_pos,0.0,1.0);
 }`

 const FS=`
 precision highp float;
 varying vec2 v_uv;
 uniform vec2 u_res;
 uniform float u_time;
 uniform vec2 u_mouse;
 uniform float u_boost;
 uniform float u_mode;      // 0=singularity, 1=frozen, 2=deep
 uniform float u_intensity; // 0.65=eco, 1.0=balanced, 1.3=high

 float hash21(vec2 p){
  p=fract(p*vec2(234.34,435.345));
  p+=dot(p,p+34.23);
  return fract(p.x*p.y);
 }
 float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  vec2 u=f*f*(3.0-2.0*f);
  return mix(
   mix(hash21(i),hash21(i+vec2(1.0,0.0)),u.x),
   mix(hash21(i+vec2(0.0,1.0)),hash21(i+vec2(1.0,1.0)),u.x),
   u.y
  );
 }
 float fbm(vec2 p){
  float v=0.0,a=0.5;
  mat2 rot=mat2(0.8,-0.6,0.6,0.8);
  for(int i=0;i<4;i++){
   v+=a*noise(p);
   p=rot*p*2.05+vec2(17.1,31.7);
   a*=0.5;
  }
  return v;
 }

 vec3 starLayer(vec2 uv,float scale,float seed,float twinkleT){
  vec2 gv=fract(uv*scale)-0.5;
  vec2 id=floor(uv*scale);
  float n=hash21(id+seed);
  if(n<0.86)return vec3(0.0);
  vec2 offs=vec2(hash21(id+seed+11.3),hash21(id+seed+27.9))-0.5;
  float d=length(gv-offs*0.65);
  float size=mix(0.025,0.085,fract(n*91.7));
  float m=smoothstep(size,0.0,d);
  float tw=0.65+0.35*sin(twinkleT*(0.9+fract(n*17.3)*2.0)+n*62.8);
  vec3 col=mix(vec3(0.66,0.87,0.98),vec3(0.92,0.96,1.0),fract(n*43.1));
  return col*m*m*tw*1.15;
 }

 vec3 snowLayer(vec2 uv,float scale,float speed,float seed,float t){
  vec2 p=uv*scale;
  p.y+=t*speed;
  p.x+=sin(p.y*0.6+t*0.35+seed)*0.32+t*speed*0.18;
  vec2 gv=fract(p)-0.5;
  vec2 id=floor(p);
  float n=hash21(id+seed);
  if(n<0.76)return vec3(0.0);
  vec2 offs=vec2(hash21(id+seed+3.1),hash21(id+seed+8.7))-0.5;
  float d=length(gv-offs*0.58);
  float rad=mix(0.04,0.13,fract(n*57.3));
  float flake=smoothstep(rad,rad*0.12,d);
  vec3 col=mix(vec3(0.45,0.75,0.92),vec3(0.88,0.96,1.0),fract(n*19.7));
  return col*flake*mix(0.28,0.85,fract(n*31.3));
 }

 void main(){
  vec2 uv=v_uv;
  float aspect=u_res.x/max(u_res.y,1.0);
  // Base Singularity deep cosmic background (#070B12 -> #0D1520)
  vec3 bgTop=vec3(0.024,0.039,0.068);
  vec3 bgMid=vec3(0.035,0.059,0.095);
  vec3 bgBot=vec3(0.020,0.032,0.055);
  vec3 col=mix(bgBot,bgTop,uv.y);

  // Place Singularity majestically in upper-middle space so clock & search balance cleanly
  vec2 center=vec2(0.5,0.635)+u_mouse*vec2(0.014,0.010);
  vec2 p=(uv-center)*vec2(aspect,1.0);
  float r=length(p);

  if(u_mode<0.5){
   // ===== MODE 0: SINGULARITY (Gargantua Glacial Black Hole) =====
   float Rs=0.148;
   float spinT=u_time*(0.24+u_boost*0.14);

   // 1. Gravitationally lensed starfield (Einstein deflection around event horizon)
   float deflect=1.0-(Rs*Rs*1.32)/(r*r+0.008);
   vec2 lensedP=p*max(deflect,0.18)+u_mouse*0.022;
   float horizonMask=smoothstep(Rs*0.96,Rs*1.08,r);
   vec3 stars=vec3(0.0);
   stars+=starLayer(lensedP,14.0,1.0,u_time)*0.85;
   stars+=starLayer(lensedP+vec2(0.31,-0.17),26.0,5.3,u_time)*0.55;
   // Subtle glacial space nebula behind the black hole
   float neb=fbm(lensedP*2.4+vec2(u_time*0.012,-u_time*0.008));
   vec3 nebCol=mix(vec3(0.03,0.07,0.13),vec3(0.14,0.34,0.48),smoothstep(0.35,0.85,neb));
   col+=nebCol*0.26*exp(-r*1.1)*u_intensity;
   col+=stars*horizonMask*(0.75+0.35*u_intensity);

   // Tilt coordinate system for accretion disk (-13 deg like Interstellar Gargantua)
   float ang=-0.22;
   float ca=cos(ang),sa=sin(ang);
   vec2 rp=mat2(ca,-sa,sa,ca)*p;

   // 2. Relativistic Doppler beaming (approaching left side brighter & whiter)
   float doppler=0.82+0.38*smoothstep(0.35,-0.32,rp.x);

   // 3. Gravitationally lensed UPPER & LOWER accretion arcs (light bending over/under BH)
   // Upper arc bends sharply over top of event horizon; lower arc curves underneath
   vec2 warpP=vec2(rp.x,rp.y*0.96);
   float wr=length(warpP);
   float bandTop=exp(-pow((wr-Rs*1.17)/(0.072*u_intensity),2.0))*smoothstep(-0.04,0.09,rp.y);
   float bandBot=exp(-pow((wr-Rs*1.12)/(0.056*u_intensity),2.0))*smoothstep(0.04,-0.09,rp.y)*0.78;
   float haloAng=atan(rp.y,rp.x)-spinT*0.55;
   float haloFlow=fbm(vec2(cos(haloAng)*2.2,sin(haloAng)*2.2)+vec2(log(max(wr,0.02))*3.2,-spinT*0.25));
   float haloStreaks=0.58+0.68*haloFlow;
   float outerLensing=exp(-pow((wr-Rs*1.38)/0.21,2.0))*(0.35+0.65*haloFlow)*0.55;

   vec3 iceCore=vec3(0.93,0.98,1.00);
   vec3 iceMid=vec3(0.66,0.87,0.96);  // #A8DFF5
   vec3 iceDeep=vec3(0.24,0.52,0.72); // #5A9DC2 deeper

   vec3 lensedArcs=vec3(0.0);
   lensedArcs+=mix(iceMid,iceCore,bandTop)*bandTop*haloStreaks*1.28*doppler;
   lensedArcs+=mix(iceDeep,iceMid,bandBot)*bandBot*haloStreaks*0.95*doppler;
   lensedArcs+=iceDeep*outerLensing*doppler;

   // 4. Equatorial volumetric accretion disk (seamless 360-deg periodic noise)
   vec2 diskP=vec2(rp.x,rp.y*4.5);
   float dr=length(diskP);
   float diskRing=smoothstep(Rs*0.86,Rs*1.28,dr)*exp(-pow(max(dr-Rs*1.26,0.0)/0.38,1.32));
   float diskThin=exp(-pow(rp.y/(0.020+0.036*smoothstep(Rs,0.68,abs(rp.x))),2.0));
   float spiralA=atan(diskP.y,diskP.x)+dr*6.5-spinT*1.1;
   float diskTex=fbm(vec2(cos(spiralA)*2.4,sin(spiralA)*2.4)+vec2(dr*5.2,-spinT*0.35));
   float fineRings=0.65+0.35*sin(dr*42.0-spinT*3.0+diskTex*4.5);
   float diskFilaments=(0.45+0.80*diskTex)*fineRings;
   // Smoothly pass foreground strip across lower horizon with soft radial blend
   float frontPass=smoothstep(0.08,-0.06,rp.y)*smoothstep(Rs*0.65,Rs*1.05,abs(rp.x)+0.22);
   vec3 diskCol=mix(iceDeep,iceMid,smoothstep(0.18,0.62,diskTex));
   diskCol=mix(diskCol,iceCore,smoothstep(0.55,0.92,diskRing*diskFilaments)*0.82);
   vec3 diskLight=diskCol*diskRing*diskThin*diskFilaments*1.58*doppler*u_intensity;

   // 5. Event horizon pure black shadow + razor-sharp glacial photon ring
   float shadow=smoothstep(Rs*0.95,Rs*1.02,r);
   col+=lensedArcs*u_intensity;
   col*=mix(0.012,1.0,shadow);

   // Crisp photon ring right on event horizon rim
   float photonRing=exp(-pow((r-Rs*1.015)/0.0075,2.0));
   float photonHalo=exp(-pow((r-Rs*1.03)/0.030,2.0))*0.40;
   col+=(iceCore*photonRing*1.32+iceMid*photonHalo)*doppler*(0.85+0.25*u_boost);

   // Add volumetric accretion disk seamlessly across the event horizon
   col+=diskLight*(0.35+0.65*frontPass)*smoothstep(Rs*0.72,Rs*1.02,r+frontPass*0.18);

   // Soft atmospheric vignette & gentle winter cosmic dust/snow bokeh
   col+=snowLayer(p*0.72,5.5,0.06,3.7,u_time)*0.34*u_intensity;
   col+=snowLayer(p*0.72,10.5,0.035,9.1,u_time)*0.22*u_intensity;

  }else if(u_mode<1.5){
   // ===== MODE 1: FROZEN SPACE (Cold Deep Space + Slow Layered Winter Snow) =====
   vec2 sp=p+u_mouse*0.025;
   float mist=fbm(sp*1.9+vec2(u_time*0.02,-u_time*0.012));
   vec3 aurora=mix(vec3(0.04,0.09,0.16),vec3(0.35,0.62,0.78),smoothstep(0.32,0.88,mist));
   col+=aurora*0.30*exp(-length(sp-vec2(0.0,0.12))*1.15)*u_intensity;
   col+=starLayer(sp,16.0,2.1,u_time)*0.65;
   col+=snowLayer(sp,4.5,0.11,1.3,u_time)*0.55*u_intensity;
   col+=snowLayer(sp,8.5,0.07,5.7,u_time)*0.42*u_intensity;
   col+=snowLayer(sp,14.0,0.045,11.9,u_time)*0.26*u_intensity;

  }else{
   // ===== MODE 2: DEEP SPACE (Calm Layered Starfield & Distant Nebula) =====
   vec2 sp=p+u_mouse*0.015;
   float neb=fbm(sp*2.1+vec2(u_time*0.008,0.0));
   vec3 nebC=mix(vec3(0.03,0.06,0.11),vec3(0.18,0.36,0.52),smoothstep(0.38,0.88,neb));
   col+=nebC*0.24*u_intensity;
   col+=starLayer(sp,12.0,3.1,u_time)*0.90;
   col+=starLayer(sp+vec2(0.19,-0.27),22.0,7.7,u_time)*0.60;
   col+=starLayer(sp-vec2(0.41,0.13),36.0,13.4,u_time)*0.35;
  }

  // Soft edge vignette & filmic tone-mapping so bright highlights stay velvety, never harsh
  float vig=smoothstep(1.38,0.22,length((uv-0.5)*vec2(aspect*0.85,1.0)));
  col*=mix(0.68,1.0,vig);
  col=col/(vec3(1.0)+col*0.42);
  col=pow(max(col,0.0),vec3(0.96));
  gl_FragColor=vec4(col,1.0);
 }`

 // Initialize WebGL (with clean 2D fallback if WebGL context unavailable)
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'low-power'})
  ||canvas.getContext('webgl',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'low-power'})

 let prog=null,uRes,uTime,uMouse,uBoost,uMode,uInt
 if(gl){
  function compile(type,src){
   const s=gl.createShader(type)
   gl.shaderSource(s,src);gl.compileShader(s)
   if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){gl.deleteShader(s);return null}
   return s
  }
  const vs=compile(gl.VERTEX_SHADER,VS),fs=compile(gl.FRAGMENT_SHADER,FS)
  if(vs&&fs){
   prog=gl.createProgram();gl.attachShader(prog,vs);gl.attachShader(prog,fs);gl.linkProgram(prog)
   if(!gl.getProgramParameter(prog,gl.LINK_STATUS)){gl.deleteProgram(prog);prog=null}
  }
  if(prog){
   gl.useProgram(prog)
   const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf)
   gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW)
   const loc=gl.getAttribLocation(prog,'a_pos')
   gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0)
   uRes=gl.getUniformLocation(prog,'u_res')
   uTime=gl.getUniformLocation(prog,'u_time')
   uMouse=gl.getUniformLocation(prog,'u_mouse')
   uBoost=gl.getUniformLocation(prog,'u_boost')
   uMode=gl.getUniformLocation(prog,'u_mode')
   uInt=gl.getUniformLocation(prog,'u_intensity')
  }
 }

 const ctx2d=!prog?canvas.getContext('2d'):null
 function getDpr(){
  const raw=window.devicePixelRatio||1
  if(cfg.intensity==='eco')return Math.min(raw,1.0)
  if(cfg.intensity==='high')return Math.min(raw,1.5)
  return Math.min(raw,1.25)
 }
 function resize(){
  const dpr=getDpr()
  const w=Math.max(320,Math.round((window.innerWidth||1280)*dpr))
  const h=Math.max(240,Math.round((window.innerHeight||800)*dpr))
  if(canvas.width!==w||canvas.height!==h){
   canvas.width=w;canvas.height=h
   if(gl&&prog)gl.viewport(0,0,w,h)
  }
 }
 resize()
 window.addEventListener('resize',()=>{resize();drawOnce()})

 let raf=0,startTs=performance.now(),lastTime=0
 function modeIndex(){
  return cfg.mode==='singularity'?0:(cfg.mode==='frozen'?1:2)
 }
 function intVal(){
  return cfg.intensity==='eco'?0.72:(cfg.intensity==='high'?1.25:1.0)
 }
 function drawFrame(tSec){
  if(cfg.mode==='minimal'){
   canvas.style.display='none'
   return
  }
  canvas.style.display='block'
  if(gl&&prog){
   gl.uniform2f(uRes,canvas.width,canvas.height)
   gl.uniform1f(uTime,tSec)
   gl.uniform2f(uMouse,mx,my)
   gl.uniform1f(uBoost,boost)
   gl.uniform1f(uMode,modeIndex())
   gl.uniform1f(uInt,intVal())
   gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
  }else if(ctx2d){
   const w=canvas.width,h=canvas.height
   const g=ctx2d.createRadialGradient(w*0.5,h*0.36,w*0.03,w*0.5,h*0.36,Math.max(w,h)*0.75)
   g.addColorStop(0,'#14202D');g.addColorStop(0.35,'#0D1520');g.addColorStop(1,'#070B12')
   ctx2d.fillStyle=g;ctx2d.fillRect(0,0,w,h)
  }
 }
 function drawOnce(){
  resize()
  drawFrame(lastTime)
 }
 function loop(now){
  raf=0
  if(document.hidden||cfg.mode==='minimal')return
  const reduced=cfg.noAnim||document.documentElement.classList.contains('kr-reduced')
  mx+=(targetMx-mx)*0.06
  my+=(targetMy-my)*0.06
  boost+=(targetBoost-boost)*0.08
  lastTime=reduced?lastTime:(now-startTs)*0.001
  drawFrame(lastTime)
  if(!reduced)raf=requestAnimationFrame(loop)
 }
 function syncLoop(){
  if(raf){cancelAnimationFrame(raf);raf=0}
  resize()
  if(cfg.mode==='minimal'){canvas.style.display='none';return}
  canvas.style.display='block'
  const reduced=cfg.noAnim||document.documentElement.classList.contains('kr-reduced')
  if(reduced||document.hidden){drawFrame(lastTime);return}
  raf=requestAnimationFrame(loop)
 }
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){if(raf){cancelAnimationFrame(raf);raf=0}}
  else syncLoop()
 })
 syncLoop()

 // ---- Atmosphere Switcher Dialog (accessible right from ☰ Меню) ----
 const drawer=document.getElementById('krNavDrawer')
 const atmoBtn=document.createElement('button')
 atmoBtn.id='krAtmoOpen';atmoBtn.type='button'
 atmoBtn.textContent=t('✦ Атмосфера','✦ Atmosphere')
 if(drawer){
  const setBtn=document.getElementById('settings')
  if(setBtn)setBtn.before(atmoBtn)
  else drawer.appendChild(atmoBtn)
 }
 const dlg=document.createElement('dialog')
 dlg.id='krAtmoDlg'
 const form=document.createElement('form')
 form.method='dialog'
 const h2=document.createElement('h2')
 h2.textContent=t('Атмосфера Singularity','Singularity Atmosphere')
 const sub=document.createElement('p')
 sub.className='kr-atmo-sub'
 sub.textContent=t('Выбери визуальный режим и интенсивность эффектов стартовой страницы.','Choose start page visual atmosphere and effect intensity.')
 const grid=document.createElement('div')
 grid.className='kr-atmo-grid'

 const modes=[
  ['singularity',t('Singularity','Singularity'),t('Чёрная дыра, гравитационное линзирование и космическая пыль','Black hole, gravitational lensing & cosmic dust')],
  ['frozen',t('Frozen Space','Frozen Space'),t('Холодный космос с медленным зимним снегом','Cold deep space with slow drifting snow')],
  ['deep',t('Deep Space','Deep Space'),t('Спокойное звёздное пространство и лёгкая туманность','Calm layered starfield & subtle nebula')],
  ['minimal',t('Minimal','Minimal'),t('Чистый статичный фон #070B12 без анимаций','Static #070B12 background, zero GPU load')]
 ]
 const modeCards=[]
 for(const [id,title,desc] of modes){
  const b=document.createElement('button')
  b.type='button';b.className='kr-atmo-card';b.dataset.mode=id
  const st=document.createElement('strong');st.textContent=title
  const sm=document.createElement('small');sm.textContent=desc
  b.append(st,sm)
  b.onclick=()=>{
   cfg.mode=id;saveCfg();paintAtmo();syncLoop()
  }
  grid.appendChild(b);modeCards.push(b)
 }

 const intWrap=document.createElement('div');intWrap.className='kr-atmo-row'
 const intLbl=document.createElement('span');intLbl.textContent=t('Интенсивность эффектов','Effect intensity')
 const intBtns=document.createElement('div');intBtns.className='kr-seg'
 const segs=[]
 for(const [id,label] of [['eco',t('Эко','Eco')],['balanced',t('Баланс','Balanced')],['high',t('Максимум','High')]]){
  const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.int=id
  b.onclick=()=>{cfg.intensity=id;saveCfg();paintAtmo();syncLoop()}
  intBtns.appendChild(b);segs.push(b)
 }
 intWrap.append(intLbl,intBtns)

 const animLbl=document.createElement('label');animLbl.className='kr-atmo-check'
 const animCb=document.createElement('input');animCb.type='checkbox'
 const animTxt=document.createElement('span');animTxt.textContent=t('Отключить анимации (статичный кадр)','Disable animations (static frame)')
 animCb.onchange=()=>{cfg.noAnim=animCb.checked;saveCfg();syncLoop()}
 animLbl.append(animCb,animTxt)

 const foot=document.createElement('footer');foot.className='row'
 const doneBtn=document.createElement('button');doneBtn.type='button';doneBtn.className='primary'
 doneBtn.textContent=t('Готово','Done');doneBtn.onclick=()=>dlg.close()
 foot.appendChild(doneBtn)

 form.append(h2,sub,grid,intWrap,animLbl,foot)
 dlg.appendChild(form)
 document.body.appendChild(dlg)

 function paintAtmo(){
  for(const c of modeCards)c.classList.toggle('active',c.dataset.mode===cfg.mode)
  for(const s of segs)s.classList.toggle('active',s.dataset.int===cfg.intensity)
  animCb.checked=cfg.noAnim
 }
 atmoBtn.onclick=()=>{
  if(drawer)drawer.hidden=true
  document.getElementById('krMenuToggle')?.setAttribute('aria-expanded','false')
  paintAtmo();dlg.showModal()
 }
 window.krSetAtmosphere=(mode,intensity)=>{
  if(['singularity','frozen','deep','minimal'].includes(mode))cfg.mode=mode
  if(['eco','balanced','high'].includes(intensity))cfg.intensity=intensity
  saveCfg();paintAtmo();syncLoop()
 }
})()
