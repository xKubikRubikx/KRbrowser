// KRbrowser 3.2.0 · Orbital Glass Final — High-Detail 2K Textured 3D WebGL Worlds, Quality Tiers & Planet Auto-Accent
// Worlds: 'earth' (default) | 'mars' | 'saturn' | 'eclipse' | 'singularity' | 'sun' | 'frozen' | 'deep' | 'minimal'
// Quality tiers: 'eco' (Экономичное) | 'balanced' (Сбалансированное) | 'high' (Ультра)
// Automatically stops rendering when tab is hidden, Control Center is open, or animation is off (0% background GPU/CPU).
;(()=>{
 if(document.getElementById('krCryoCanvas'))return
 const isEn=document.documentElement.lang==='en'
 const t=(ru,en)=>isEn?en:ru

 const STORE_KEY='kr-orbital-glass-v1'
 const VALID_MODES=['earth','mars','saturn','eclipse','singularity','sun','frozen','deep','minimal']
 const VALID_SEASONS=['off','auto','winter','spring','summer','autumn']
 const ACCENTS=[
  {id:'ice',hex:'#5BB6F5',hi:'#A8DFF5',rgb:'91,182,245',ru:'Орбитальный лёд',en:'Orbital Ice'},
  {id:'indigo',hex:'#6E7AF2',hi:'#A9B2FF',rgb:'110,122,242',ru:'Космический индиго',en:'Cosmic Indigo'},
  {id:'mars',hex:'#D97A54',hi:'#F4B59A',rgb:'217,122,84',ru:'Марсианская охра',en:'Martian Ochre'},
  {id:'rose',hex:'#B86C86',hi:'#E6A8BE',rgb:'184,108,134',ru:'Туманная роза',en:'Rose Nebula'},
  {id:'teal',hex:'#3AAFA1',hi:'#8BE0D5',rgb:'58,175,161',ru:'Полярная бирюза',en:'Aurora Teal'},
  {id:'gold',hex:'#D8A95A',hi:'#F5D392',rgb:'216,169,90',ru:'Солнечное золото',en:'Solar Gold'}
 ]
 const WORLD_ACCENTS={
  earth:'#5BB6F5',
  mars:'#D97A54',
  saturn:'#D8A95A',
  eclipse:'#D8A95A',
  singularity:'#6E7AF2',
  sun:'#D97A54',
  frozen:'#3AAFA1',
  deep:'#6E7AF2',
  minimal:'#5BB6F5'
 }

 function detectCalendarSeason(){
  const m=new Date().getMonth()
  if(m===11||m<=1)return 'winter'
  if(m>=2&&m<=4)return 'spring'
  if(m>=5&&m<=7)return 'summer'
  return 'autumn'
 }
 function loadCfg(){
  try{
   const raw=localStorage.getItem(STORE_KEY)
   if(raw){
    const o=JSON.parse(raw)
    const mode=VALID_MODES.includes(o.mode)?o.mode:'earth'
    const autoAccent=typeof o.autoAccent==='boolean'?o.autoAccent:true
    const accent=autoAccent?(WORLD_ACCENTS[mode]||'#5BB6F5'):(ACCENTS.some(a=>a.hex===o.accent)?o.accent:'#5BB6F5')
    return {
     mode,
     season:VALID_SEASONS.includes(o.season)?o.season:'off',
     intensity:['eco','balanced','high'].includes(o.intensity)?o.intensity:'balanced',
     noAnim:!!o.noAnim,
     autoAccent,
     accent,
     opacity:Number.isFinite(o.opacity)?Math.max(15,Math.min(100,Math.round(o.opacity))):60,
     compact:!!o.compact
    }
   }
  }catch{}
  return {mode:'earth',season:'off',intensity:'balanced',noAnim:false,autoAccent:true,accent:'#5BB6F5',opacity:60,compact:false}
 }
 const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)')
 let worldDock=null,worldReveal=null
 let cfg=loadCfg()
 function effectiveSeason(){
  return cfg.season==='auto'?detectCalendarSeason():cfg.season
 }
 function applyThemeVars(){
  const targetHex=cfg.autoAccent?(WORLD_ACCENTS[cfg.mode]||'#5BB6F5'):cfg.accent
  const acc=ACCENTS.find(a=>a.hex===targetHex)||ACCENTS[0]
  cfg.accent=acc.hex
  const root=document.documentElement
  root.style.setProperty('--kr-accent',acc.hex)
  root.style.setProperty('--kr-accent-hi',acc.hi)
  root.style.setProperty('--kr-accent-rgb',acc.rgb)
  root.style.setProperty('--ice',acc.hi)
  root.style.setProperty('--ice-2',acc.hex)
  const op=cfg.opacity/100
  root.style.setProperty('--kr-glass-alpha',(0.28+op*0.56).toFixed(3))
  root.style.setProperty('--kr-glass-alpha-hi',(0.42+op*0.48).toFixed(3))
  root.style.setProperty('--kr-glass-blur',Math.round(8+op*20)+'px')
  root.dataset.krAtmo=cfg.mode
  root.dataset.krSeason=effectiveSeason()
  root.classList.toggle('kr-no-anim',cfg.noAnim||cfg.mode==='minimal')
  root.classList.toggle('kr-compact',!!cfg.compact)
 }
 function saveCfg(){
  try{localStorage.setItem(STORE_KEY,JSON.stringify(cfg))}catch{}
  applyThemeVars()
 }
 applyThemeVars()
 if(location.hash==='#kr-vpn-popup'){
  document.documentElement.classList.add('kr-vpn-popup')
  return
 }
 if(location.hash==='#kr-notes'){
  document.documentElement.classList.add('kr-notes-mode')
  return
 }
 if(location.hash==='#kr-studio'){
  document.documentElement.classList.add('kr-studio-mode')
  return
 }

 let canvas=null
 function mountCanvas(hidden){
  const c=document.createElement('canvas')
  c.id='krCryoCanvas'
  c.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none;background:#080D15;'+(hidden?'display:none;':'')
  c.addEventListener('webglcontextlost',e=>{
   e.preventDefault()
   if(canvas!==c)return
   cancelLoop()
   if(mainPipe){mainPipe.dispose(true);mainPipe=null}
   mainPipeInit=false
   ctx2d=null
   replaceCanvas(true)
   if(!document.hidden){
    setTimeout(()=>{if(!document.hidden)syncLoop()},120)
   }
  },false)
  document.body.prepend(c)
  canvas=c
  return c
 }
 function replaceCanvas(hidden){
  worldReveal?.cancel()
  worldReveal=null
  const old=canvas
  if(old){
   try{old.width=1;old.height=1;old.remove()}catch{}
   canvas=null
  }
  return mountCanvas(hidden)
 }
 mountCanvas(false)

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

 const VS=`
 attribute vec2 a_pos;
 varying vec2 v_uv;
 void main(){
  v_uv=a_pos*0.5+0.5;
  gl_Position=vec4(a_pos,0.0,1.0);
 }`

 // High-Detail 2K NASA-Textured & Procedural 3D Orbital Glass Worlds Shader
 // Modes: 0=earth, 1=mars, 2=saturn, 3=eclipse, 4=singularity, 5=sun, 6=frozen, 7=deep
 const FS=`
 precision highp float;
 varying vec2 v_uv;
 uniform vec2 u_res;
 uniform float u_time;
 uniform vec2 u_mouse;
 uniform float u_boost;
 uniform float u_mode;
 uniform float u_season;
 uniform float u_intensity;
 uniform float u_preview; // 0.0=full NTP, 1.0=hero banner, 2.0=thumbnail card
 uniform float u_hasTex;
 uniform sampler2D u_tex0;
 uniform sampler2D u_tex1;
 uniform sampler2D u_tex2;
 uniform sampler2D u_tex3;

 const float PI = 3.14159265359;
 const float TAU = 6.28318530718;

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
  for(int i=0;i<5;i++){
   v+=a*noise(p);
   p=rot*p*2.04+vec2(17.1,31.7);
   a*=0.5;
  }
  return v;
 }
 float fbm3(vec2 p){
  float v=0.0,a=0.5;
  mat2 rot=mat2(0.8,-0.6,0.6,0.8);
  for(int i=0;i<3;i++){
   v+=a*noise(p);
   p=rot*p*2.05+vec2(13.4,29.1);
   a*=0.5;
  }
  return v;
 }

 vec3 starLayer(vec2 uv,float scale,float seed,float t){
  vec2 gv=fract(uv*scale)-0.5;
  vec2 id=floor(uv*scale);
  float n=hash21(id+seed);
  if(n<0.86)return vec3(0.0);
  vec2 offs=vec2(hash21(id+seed+11.3),hash21(id+seed+27.9))-0.5;
  float d=length(gv-offs*0.64);
  float size=mix(0.015,0.056,fract(n*91.7));
  float m=smoothstep(size,0.0,d);
  float tw=0.76+0.24*sin(t*(0.65+fract(n*17.3)*1.4)+n*62.8);
  float temp=fract(n*43.1);
  vec3 col=temp<0.33?vec3(0.70,0.86,1.0):(temp<0.75?vec3(0.95,0.97,1.0):vec3(1.0,0.88,0.72));
  return col*m*m*tw*0.92;
 }

 vec3 seasonParticles(vec2 p,float season,float t,float intensity){
  if(season<0.5)return vec3(0.0);
  vec3 acc=vec3(0.0);
  for(int layer=0;layer<2;layer++){
   float fl=float(layer);
   float scale=mix(5.4,10.2,fl);
   float spd=mix(0.065,0.036,fl);
   vec2 q=p*scale;
   if(season<1.5){
    q.y+=t*spd*1.2;
    q.x+=sin(q.y*0.55+t*0.35+fl*3.0)*0.34+t*spd*0.2;
   }else if(season<2.5){
    q.y+=t*spd*0.72;
    q.x-=t*spd*0.58+sin(q.y*0.8+t*0.48+fl*2.0)*0.42;
   }else if(season<3.5){
    q.y-=t*spd*0.45+sin(q.x*0.6+t*0.3)*0.2;
    q.x+=cos(q.y*0.5+t*0.38+fl*4.0)*0.32;
   }else{
    q.y+=t*spd*0.9;
    q.x+=sin(q.y*0.75+t*0.4+fl*5.0)*0.5-t*spd*0.28;
   }
   vec2 gv=fract(q)-0.5;
   vec2 id=floor(q);
   float n=hash21(id+fl*19.3+season*7.1);
   if(n<0.82)continue;
   vec2 offs=vec2(hash21(id+3.1),hash21(id+8.7))-0.5;
   vec2 dp=gv-offs*0.56;
   float d=length(dp);
   float rad=mix(0.034,0.10,fract(n*57.3));
   float m=smoothstep(rad,rad*0.16,d);
   vec3 c=season<1.5?mix(vec3(0.58,0.84,0.98),vec3(0.94,0.98,1.0),fract(n*19.7))
         :season<2.5?mix(vec3(0.98,0.74,0.85),vec3(1.0,0.92,0.96),fract(n*23.3))
         :season<3.5?mix(vec3(0.95,0.85,0.48),vec3(0.66,0.95,0.86),fract(n*29.1))
         :mix(vec3(0.92,0.48,0.20),vec3(0.98,0.74,0.34),fract(n*17.9));
   acc+=c*m*mix(0.18,0.44,fract(n*31.3))*(1.0-fl*0.34);
  }
  return acc*intensity;
 }

 // Tilt a sphere normal around X (axial inclination) for realistic orbital viewpoint
 vec3 tiltX(vec3 v,float a){
  float c=cos(a),s=sin(a);
  return vec3(v.x,v.y*c-v.z*s,v.y*s+v.z*c);
 }

 // ===== WORLD 0: EARTH — 2K NASA Blue Marble, Dynamic Clouds, Black Marble City Lights & Soft Sunrise =====
 vec3 renderEarth(vec2 uv,float aspect,float t,vec2 m,float intensity,float preview){
  bool narrow=(aspect<1.12 && preview<0.5);
  vec2 c=preview>1.5?vec2(0.84,-0.48)
        :preview>0.5?vec2(0.84,-0.84)
        :narrow?vec2(0.74,-0.52)
        :vec2(1.03,-0.34);
  c+=m*vec2(0.011,0.008)*(1.0-step(0.5,preview));
  float R=preview>1.5?1.16
         :preview>0.5?1.72
         :narrow?0.95
         :1.10;
  vec2 p=(uv-c)*vec2(aspect,1.0);
  float r=length(p);

  // Calm deep-space canvas with crisp starfield on the dark left zone
  vec3 col=mix(vec3(0.015,0.024,0.042),vec3(0.024,0.038,0.064),uv.y*0.65+uv.x*0.35);
  float bgMask=smoothstep(R*0.992,R*1.008,r);
  vec2 starUv=(uv-0.5)*vec2(aspect,1.0)+m*0.010*(1.0-step(0.5,preview));
  col+=(starLayer(starUv,13.0,1.4,t)*0.72+starLayer(starUv+vec2(0.31,-0.17),25.0,5.8,t)*0.44)*bgMask;

  // Sun coming across the upper-left orbital horizon — showcases lit continents, clouds AND golden night city lights simultaneously!
  vec3 sunDir=normalize(vec3(-0.84,0.52,0.14));
  vec2 sunLimb=normalize(vec2(-0.62,0.72))*R;
  float dSun=length(p-sunLimb);

  // Thin realistic blue Rayleigh atmosphere halo outside the horizon limb
  float distOut=max(r-R,0.0);
  float limbSunDot=clamp(dot(normalize(p),normalize(sunLimb)),0.0,1.0);
  float atmoThin=exp(-distOut*68.0);
  float atmoMid=exp(-distOut*20.0)*0.56;
  float atmoWide=exp(-distOut*6.0)*0.15;
  vec3 atmoColor=mix(vec3(0.11,0.46,0.92),vec3(0.48,0.82,1.0),pow(limbSunDot,1.6));
  col+=atmoColor*(atmoThin*1.10+atmoMid+atmoWide)*(0.32+0.78*pow(limbSunDot,1.4))*intensity;

  // Restrained, realistic orbital sunrise (NO harsh white blowout!)
  float sunCore=exp(-dSun*26.0)*0.52;
  float sunWarm=exp(-dSun*8.5)*0.24;
  float sunAmber=exp(-dSun*3.8)*0.09;
  col+=(vec3(1.0,0.90,0.74)*sunCore+vec3(0.98,0.62,0.28)*sunWarm+vec3(0.45,0.68,0.96)*sunAmber)*bgMask*intensity;

  if(r<R){
   float z=sqrt(max(0.0,R*R-r*r));
   vec3 n=normalize(vec3(p.x,p.y,z));
   // Slight axial tilt so Europe / Mediterranean / Africa / Middle East frame naturally across the curved horizon
   vec3 tn=tiltX(n,-0.28);
   float spin=t*0.0085;
   // Offset longitude so Eurasia, Mediterranean & Africa sit across the dawn terminator
   float lon=atan(tn.x,tn.z)+spin-0.52;
   float lat=asin(clamp(tn.y,-1.0,1.0));
   vec2 eqUv=vec2(fract(lon/TAU+0.5),clamp(0.5-lat/PI,0.001,0.999));

   vec3 surface;
   float specMask=0.0;
   float cloudMask=0.0;
   float cloudShadow=0.0;
   vec3 nightTex=vec3(0.0);
   vec3 bumpN=n;

   if(u_hasTex>0.5){
    vec3 dayRaw=texture2D(u_tex0,eqUv).rgb;
    surface=pow(dayRaw,vec3(1.55));
    // Ocean specular mask from NASA water map (matte continents, reflective oceans — zero plastic look!)
    specMask=texture2D(u_tex3,eqUv).r;
    // Subtle terrain micro-relief on continents from luminance gradient
    vec2 dx=vec2(1.0/2048.0,0.0),dy=vec2(0.0,1.0/1024.0);
    float l0=dot(dayRaw,vec3(0.299,0.587,0.114));
    float lx=dot(texture2D(u_tex0,vec2(fract(eqUv.x+dx.x),eqUv.y)).rgb,vec3(0.299,0.587,0.114));
    float ly=dot(texture2D(u_tex0,vec2(eqUv.x,min(0.999,eqUv.y+dy.y))).rgb,vec3(0.299,0.587,0.114));
    float landFactor=1.0-smoothstep(0.25,0.65,specMask);
    bumpN=normalize(n+vec3((l0-lx)*2.2,(l0-ly)*2.2,0.0)*landFactor);

    // Separate dynamic atmospheric cloud layer drifting gently faster than Earth's crust
    vec2 cloudUv=vec2(fract(eqUv.x+t*0.00055),eqUv.y);
    float clRaw=texture2D(u_tex2,cloudUv).r;
    cloudMask=smoothstep(0.14,0.88,clRaw)*0.86;
    // Soft cloud shadow offset away from sunDir
    vec2 shUv=vec2(fract(cloudUv.x+0.0042),clamp(cloudUv.y+0.0030,0.001,0.999));
    cloudShadow=smoothstep(0.22,0.85,texture2D(u_tex2,shUv).r)*0.42;

    // Real NASA Black Marble night city lights
    vec3 nRaw=texture2D(u_tex1,eqUv).rgb;
    nightTex=pow(nRaw,vec3(1.25))*vec3(1.20,0.86,0.48)*1.75;
   }else{
    // Instant procedural fallback during the ~10ms texture decode
    vec2 sp=vec2(lon*2.35,lat*2.85);
    float h=fbm(sp*1.75);
    float lm=smoothstep(0.47,0.53,h);
    surface=mix(vec3(0.012,0.055,0.16),vec3(0.09,0.15,0.10),lm);
    specMask=1.0-lm;
    cloudMask=smoothstep(0.56,0.84,fbm(sp*2.2))*0.7;
    nightTex=vec3(0.0);
   }

   float ndl=dot(bumpN,sunDir);
   float ndlSmooth=dot(n,sunDir);
   float day=smoothstep(-0.10,0.30,ndlSmooth);
   float twilight=exp(-pow((ndlSmooth+0.015)/0.11,2.0));

   // Physical ocean sun glint (subtle, broad, strictly masked to oceans and clear sky)
   vec3 halfV=normalize(sunDir+vec3(0.0,0.0,1.0));
   float oceanSpec=pow(max(dot(n,halfV),0.0),32.0)*specMask*(1.0-cloudMask*0.85)*day*0.38;

   vec3 litSurf=surface*(1.0-cloudShadow)*(0.035+1.15*max(ndl,0.0))+vec3(0.76,0.90,1.0)*oceanSpec;
   // Twilight atmospheric reddening on clouds near the dawn terminator
   vec3 litCloud=vec3(0.92,0.96,1.0)*max(ndlSmooth,0.0)*1.08
                +vec3(0.98,0.52,0.24)*twilight*0.30
                +vec3(0.025,0.055,0.11)*(1.0-day);
   vec3 dayMix=mix(litSurf,litCloud,cloudMask);

   // Dark side: deep indigo night surface + golden NASA city lights filtered through clouds
   float nightMask=smoothstep(0.10,-0.20,ndlSmooth);
   vec3 cityCol=nightTex*(1.0-cloudMask*0.72)*nightMask;
   vec3 nightBase=mix(surface*0.022,vec3(0.018,0.036,0.072),cloudMask*0.36)+cityCol;

   vec3 sphere=mix(nightBase,dayMix,day);

   // Crisp thin blue atmospheric scattering on curved limb + gentle dawn warm tint
   float fres=pow(1.0-max(n.z,0.0),3.8);
   vec3 limbTint=mix(vec3(0.16,0.58,1.0),vec3(0.68,0.90,1.0),pow(limbSunDot,1.6));
   sphere+=limbTint*fres*(0.24+0.96*day)*1.15;
   sphere+=vec3(1.0,0.62,0.30)*exp(-dSun*12.0)*fres*0.58;

   float edge=smoothstep(R,R-0.0045,r);
   col=mix(col,sphere,edge);
  }
  return col;
 }

 // ===== WORLD 1: MARS — 2K NASA Surface, Crater/Canyon Normal Bump & Thin Dusty Atmosphere =====
 vec3 renderMars(vec2 uv,float aspect,float t,vec2 m,float intensity,float preview){
  bool narrow=(aspect<1.12 && preview<0.5);
  vec2 c=preview>1.5?vec2(0.62,-0.52)
        :preview>0.5?vec2(0.84,-0.66)
        :narrow?vec2(0.68,-0.54)
        :vec2(0.98,-0.36);
  c+=m*vec2(0.011,0.008)*(1.0-step(0.5,preview));
  float R=preview>1.5?1.12:preview>0.5?1.28:narrow?0.94:1.10;
  vec2 p=(uv-c)*vec2(aspect,1.0);
  float r=length(p);

  vec3 col=mix(vec3(0.017,0.015,0.022),vec3(0.030,0.022,0.028),uv.y*0.6+uv.x*0.4);
  float bgMask=smoothstep(R*0.992,R*1.008,r);
  vec2 starUv=(uv-0.5)*vec2(aspect,1.0)+m*0.010*(1.0-step(0.5,preview));
  col+=(starLayer(starUv,13.0,2.3,t)*0.72+starLayer(starUv+vec2(0.21,-0.33),24.0,6.4,t)*0.42)*bgMask;

  vec3 sunDir=normalize(vec3(-0.64,0.48,0.44));
  float distOut=max(r-R,0.0);
  float limbSun=clamp(dot(normalize(p),normalize(vec2(-0.60,0.65))),0.0,1.0);
  // Thin dusty Martian atmosphere glow
  col+=vec3(0.88,0.45,0.27)*(exp(-distOut*48.0)*0.82+exp(-distOut*15.0)*0.30+exp(-distOut*5.0)*0.10)*(0.26+0.78*limbSun)*intensity;

  if(r<R){
   float z=sqrt(max(0.0,R*R-r*r));
   vec3 n=normalize(vec3(p.x,p.y,z));
   vec3 tn=tiltX(n,-0.22);
   float lon=atan(tn.x,tn.z)+t*0.0085+0.25;
   float lat=asin(clamp(tn.y,-1.0,1.0));
   vec2 eqUv=vec2(fract(lon/TAU+0.5),clamp(0.5-lat/PI,0.001,0.999));

   vec3 rock;
   vec3 bumpN=n;
   if(u_hasTex>0.5){
    vec3 raw=texture2D(u_tex0,eqUv).rgb;
    rock=pow(raw,vec3(1.38))*vec3(1.06,0.96,0.92);
    // Finite-difference relief bump from 2K NASA albedo/elevation contrast for sharp craters & Valles Marineris
    float du=1.0/1600.0,dv=1.0/800.0;
    float hL=dot(texture2D(u_tex0,vec2(fract(eqUv.x-du),eqUv.y)).rgb,vec3(0.4,0.4,0.2));
    float hR=dot(texture2D(u_tex0,vec2(fract(eqUv.x+du),eqUv.y)).rgb,vec3(0.4,0.4,0.2));
    float hD=dot(texture2D(u_tex0,vec2(eqUv.x,min(0.999,eqUv.y+dv))).rgb,vec3(0.4,0.4,0.2));
    float hU=dot(texture2D(u_tex0,vec2(eqUv.x,max(0.001,eqUv.y-dv))).rgb,vec3(0.4,0.4,0.2));
    bumpN=normalize(n+vec3((hL-hR)*4.2,(hU-hD)*4.2,0.0));
   }else{
    vec2 sp=vec2(lon*2.2,lat*2.5);
    float h0=fbm(sp*1.75)+fbm3(sp*4.6)*0.32;
    rock=mix(vec3(0.22,0.085,0.055),vec3(0.72,0.32,0.18),smoothstep(0.30,0.85,h0));
   }

   float ndl=dot(bumpN,sunDir);
   float ndlBase=dot(n,sunDir);
   float day=smoothstep(-0.14,0.46,ndlBase);
   float diffuse=max(ndl,0.0)*0.85+max(ndlBase,0.0)*0.22;
   vec3 sphere=rock*(0.032+1.06*diffuse);

   // Subtle dusty atmospheric limb scatter (Salmon-Amber Fresnel)
   float fres=pow(1.0-max(n.z,0.0),3.4);
   sphere+=vec3(0.92,0.52,0.34)*fres*(0.18+0.78*day)*0.92;
   float edge=smoothstep(R,R-0.005,r);
   col=mix(col,sphere,edge);
  }
  return col;
 }

 // ===== WORLD 2: SATURN — 2K Banded Gas Giant, Multi-Layer Rings & Realistic Cast Shadows =====
 vec3 renderSaturn(vec2 uv,float aspect,float t,vec2 m,float intensity,float preview){
  bool narrow=(aspect<1.12 && preview<0.5);
  vec2 c=preview>1.5?vec2(0.72,0.54)
        :preview>0.5?vec2(0.78,0.50)
        :narrow?vec2(0.68,0.24)
        :vec2(0.812,0.48);
  c+=m*vec2(0.013,0.009)*(1.0-step(0.5,preview));
  float R=preview>1.5?0.43:preview>0.5?0.41:narrow?0.33:0.435;
  vec2 p=(uv-c)*vec2(aspect,1.0);

  vec3 col=mix(vec3(0.015,0.019,0.032),vec3(0.026,0.032,0.048),uv.y*0.6);
  vec2 starUv=(uv-0.5)*vec2(aspect,1.0)+m*0.011*(1.0-step(0.5,preview));
  col+=starLayer(starUv,13.0,3.7,t)*0.72+starLayer(starUv+vec2(0.19,-0.22),25.0,8.1,t)*0.42;

  float tiltZ=-0.278;
  float cz=cos(tiltZ),sz=sin(tiltZ);
  vec2 pr=mat2(cz,-sz,sz,cz)*p;

  // Oblate gas giant factor (Saturn is ~10% wider at equator than poles!)
  vec2 oblateP=vec2(pr.x,pr.y*1.08);
  float ringTilt=0.239;
  vec2 rp=vec2(pr.x,pr.y/ringTilt);
  float rr=length(rp);
  float rInner=R*1.24,rOuter=R*2.29;
  bool inRing=(rr>rInner && rr<rOuter);
  bool frontRing=(pr.y<0.0);

  // Light in the axis-aligned frame. The projected direction
  // places the key light at the upper left of the visible limb.
  vec3 sunDir=normalize(vec3(-0.86,0.48,0.12));
  vec3 amber=vec3(1.0,0.69,0.38);
  vec3 ringCol=vec3(0.0);
  float ringAlpha=0.0;
  if(inRing){
   float rn=(rr-rInner)/(rOuter-rInner);
   vec3 rBase;
   float rDens;
   if(u_hasTex>0.5){
    vec4 rt=texture2D(u_tex1,vec2(clamp(rn,0.005,0.995),0.5));
    // Micro-ringlet modulation layered over Cassini ring map for razor-sharp concentric structure
    float micro=0.88+0.12*sin(rn*190.0)+0.06*sin(rn*420.0);
    rBase=pow(rt.rgb,vec3(1.22))*micro;
    rDens=rt.a;
   }else{
    float bands=0.58+0.26*sin(rn*48.0)+0.16*sin(rn*124.0);
    float cassiniGap=smoothstep(0.018,0.045,abs(rn-0.63));
    rBase=mix(vec3(0.55,0.48,0.38),vec3(0.88,0.80,0.66),bands);
    rDens=bands*mix(0.10,1.0,cassiniGap);
   }
   float fadeIn=smoothstep(0.0,0.04,rn);
   float fadeOut=1.0-smoothstep(0.976,1.0,rn);
   float gap=smoothstep(0.012,0.021,abs(rn-0.636));
   rBase*=mix(0.08,1.0,gap)*vec3(1.84,1.59,1.35);
   rBase+=vec3(0.28,0.215,0.15)*exp(-abs(rn-0.615)*320.0);
   // Accurate cylindrical planet shadow cast onto back-right rings
   vec2 shadowDir=normalize(vec2(0.72,0.38));
   float along=dot(rp,shadowDir);
   float perp=abs(dot(rp,vec2(-shadowDir.y,shadowDir.x)));
   float inPlanetShadow=smoothstep(0.0,R*0.25,along)*(1.0-smoothstep(R*0.92,R*1.03,perp));
   float ringShadow=mix(1.0,0.10,inPlanetShadow);
   // Subtle specular phase brightening on sunlit front arc
   float phase=0.86+0.18*smoothstep(-R*2.0,R*1.6,-rp.x);
   ringCol=rBase*ringShadow*phase*(0.88+0.15*intensity);
   ringAlpha=clamp(rDens*fadeIn*fadeOut*0.92,0.0,0.94);
  }

  // Back half of rings behind Saturn
  if(inRing && !frontRing){
   col=mix(col,ringCol,ringAlpha);
  }

  // Saturn oblate sphere
  float r=length(oblateP);
  float edge=max(0.0,(r-R)/R);
  float glow=pow(max(0.0,dot(oblateP/max(r,0.0001),sunDir.xy)),5.0);
  col+=amber*glow*intensity*(0.26*exp(-edge*13.0)+0.85*exp(-edge*105.0));
  if(r<R){
   float z=sqrt(max(0.0,R*R-r*r));
   vec3 n=vec3(oblateP,z)/R;
   float lon=atan(n.x,n.z)+t*0.010;
   float lat=asin(clamp(n.y,-1.0,1.0));
   // Advect cloud filaments around moving storm cells in longitude/latitude.
   // Work in the periodic longitude domain so a full turn has no visible seam.
   float jet=lon+0.024*sin(lat*27.0+t*0.045);
   float belt=lat;
   float cloud=0.0;
   if(intensity>0.9 && preview<0.5){
    vec2 flow=vec2(sin(jet)*11.0,lat*34.0);
    vec2 eddy=vec2(sin(lon+0.57)*0.62,lat-0.51);
    float dist=length(eddy);
    float weight=exp(-dist*dist*94.0)*smoothstep(0.0,0.55,cos(lon+0.57));
    float turn=weight*3.9;
    vec2 rolled=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*eddy;
    flow+=vec2(19.0,35.0)*(rolled-eddy);
    vec2 swirl=vec2(noise(flow*0.82),noise(flow*1.12+vec2(7.9,1.4)))-0.5;
    float lace=fbm3(flow*2.5+swirl*3.8)-0.44;
    belt+=0.044*swirl.y+0.018*lace+(rolled.y-eddy.y)*0.72;
    float storm=cos(230.0*dist+lace*3.0)*weight;
    cloud=0.27*lace+0.065*storm-0.18*exp(-dist*dist*2200.0)*weight;
   }else{
    belt+=0.016*(noise(vec2(sin(jet)*8.0,lat*32.0))-0.5);
   }
   vec2 eqUv=vec2(fract(lon/TAU+0.5),clamp(0.5-belt/PI,0.002,0.998));
   vec3 surf=vec3(0.87,0.73,0.54);
   if(u_hasTex>0.5)surf=texture2D(u_tex0,eqUv).rgb;
   float bands=sin(belt*41.0)+0.48*sin(belt*106.0)+0.24*sin(belt*267.0);
   vec3 pigment=mix(vec3(1.14,0.91,0.74),vec3(1.17,1.065,0.96),0.52+0.38*sin(belt*19.0));
   surf*=pigment*(1.0+0.052*bands+cloud);

   // Intersect the light ray with the inclined ring plane for the cast shadow.
   vec3 axis=vec3(0.0,sqrt(1.0-ringTilt*ringTilt),ringTilt);
   float hit=-dot(n,axis)/dot(sunDir,axis);
   float sr=length(n+sunDir*hit);
   float shadow=step(0.0,hit)*smoothstep(1.24,1.31,sr)*(1.0-smoothstep(2.21,2.29,sr));
   float ndl=dot(n,sunDir);
   float day=smoothstep(-0.18,0.98,ndl);
   vec3 sphere=surf*(1.0-0.49*shadow)*(0.017+1.16*day);
   float rim=pow(1.0-clamp(n.z,0.0,1.0),4.0);
   sphere+=amber*rim*(0.085+1.55*glow);
   sphere+=vec3(0.018,0.024,0.038)*(1.0-day);
   col=mix(col,sphere,1.0-smoothstep(R-0.0018,R,r));
  }

  // Front half of rings in front of Saturn
  if(inRing && frontRing){
   col=mix(col,ringCol,ringAlpha);
  }
  vec2 moon=p+vec2(2.29,-0.49)*R;
  float mr=length(moon)/(R*0.030);
  if(mr<1.0){
   vec2 xy=moon/(R*0.030);
   vec3 mn=vec3(xy,sqrt(max(0.0,1.0-dot(xy,xy))));
   float ml=max(0.0,dot(mn,normalize(vec3(-0.68,0.49,-0.56))));
   col=mix(col,vec3(0.013)+amber*ml*2.35,1.0-smoothstep(0.84,1.0,mr));
  }

  return col;
 }

 // ===== WORLD 3: ECLIPSE — Obsidian Lunar Disk, Filament Solar Corona & Diamond Flare =====
 vec3 renderEclipse(vec2 uv,float aspect,float t,vec2 m,float intensity,float preview){
  bool narrow=(aspect<1.12 && preview<0.5);
  vec2 c=preview>1.5?vec2(0.50,0.50)
        :preview>0.5?vec2(0.76,0.50)
        :narrow?vec2(0.54,0.28)
        :vec2(0.74,0.48);
  c+=m*vec2(0.011,0.008)*(1.0-step(0.5,preview));
  float R=preview>1.5?0.27:preview>0.5?0.26:narrow?0.20:0.25;
  vec2 p=(uv-c)*vec2(aspect,1.0);
  float r=length(p);

  vec3 col=mix(vec3(0.014,0.016,0.024),vec3(0.024,0.022,0.029),uv.y*0.5);
  vec2 starUv=(uv-0.5)*vec2(aspect,1.0)+m*0.010*(1.0-step(0.5,preview));
  float outMask=smoothstep(R*0.98,R*1.02,r);
  col+=(starLayer(starUv,14.0,4.5,t)*0.68+starLayer(starUv+vec2(-0.18,0.24),26.0,9.2,t)*0.36)*outMask;

  float ang=atan(p.y,p.x);
  float distOut=max(r-R,0.0);
  // Realistic polar plumes & equatorial helmet streamers
  float streamer=0.62+0.55*fbm(vec2(cos(ang)*3.6,sin(ang)*3.6)+vec2(distOut*2.8-t*0.05,t*0.025));
  float fineRays=0.78+0.28*sin(ang*18.0+fbm3(vec2(ang*2.0,distOut*4.0))*3.0);
  float innerRing=exp(-distOut*64.0)*1.65;
  float chromo=exp(-distOut*120.0)*0.75;
  float midCorona=exp(-distOut*13.0)*0.72*streamer*fineRays;
  float outerHalo=exp(-distOut*4.4)*0.24*streamer;

  // Delicate diamond-ring flare on upper-right limb (smooth radial falloff, zero edge artifact)
  vec2 flarePos=normalize(vec2(0.84,0.48))*R;
  float dFlare=length(p-flarePos);
  float diamond=exp(-dFlare*30.0)*1.35+exp(-dFlare*8.5)*0.45;
  float flareCross=exp(-abs(p.y-flarePos.y)*44.0)*exp(-dFlare*7.5)*0.30
                  +exp(-abs(p.x-flarePos.x)*44.0)*exp(-dFlare*7.5)*0.22;

  vec3 coronaCol=vec3(1.0,0.93,0.78)*innerRing
                +vec3(1.0,0.48,0.34)*chromo
                +vec3(0.95,0.62,0.28)*midCorona
                +vec3(0.55,0.34,0.18)*outerHalo
                +vec3(1.0,0.96,0.88)*diamond
                +vec3(1.0,0.82,0.56)*flareCross;
  col+=coronaCol*intensity;

  // Deep obsidian lunar disk with faint earthshine texture
  float diskMask=smoothstep(R+0.0035,R-0.0035,r);
  float earthshine=0.012+0.006*fbm3(p*14.0);
  col=mix(col,vec3(earthshine,earthshine*1.08,earthshine*1.28),diskMask);
  return col;
 }

 // ===== WORLD 4: SINGULARITY — Cinematic Gargantua Gravitational Lensing & Accretion Disk =====
 vec3 renderSingularity(vec2 uv,float aspect,float t,vec2 m,float boost,float intensity,float preview){
  vec2 c=preview>1.5?vec2(0.50,0.50):preview>0.5?vec2(0.76,0.50):(aspect<1.12?vec2(0.50,0.32):vec2(0.73,0.50));
  c+=m*vec2(0.013,0.009)*(1.0-step(0.5,preview));
  vec2 p=(uv-c)*vec2(aspect,1.0);
  float r=length(p);
  vec3 col=mix(vec3(0.014,0.022,0.038),vec3(0.022,0.034,0.058),uv.y);
  float Rs=preview>1.5?0.170:0.152;
  float spinT=t*(0.22+boost*0.12);

  // Einstein gravitational lensing distortion of background stars
  float deflect=1.0-(Rs*Rs*1.45)/(r*r+0.0065);
  vec2 lensedP=p*max(deflect,0.14)+m*0.018;
  float einsteinRing=exp(-pow(abs((r-Rs*1.22)/0.018),2.0))*0.22;
  float horizonMask=smoothstep(Rs*0.97,Rs*1.07,r);
  vec3 stars=starLayer(lensedP,14.0,1.0,t)*0.88+starLayer(lensedP+vec2(0.31,-0.17),26.0,5.3,t)*0.56;
  col+=(stars+vec3(0.62,0.56,1.0)*einsteinRing)*horizonMask*(0.75+0.32*intensity);

  float ang=-0.20;
  vec2 rp=mat2(cos(ang),-sin(ang),sin(ang),cos(ang))*p;
  // Relativistic Doppler beaming (approaching left side brighter & bluer, receding right side dimmer)
  float doppler=0.76+0.48*(1.0-smoothstep(-0.34,0.38,rp.x));
  vec2 warpP=vec2(rp.x,rp.y*0.95);
  float wr=length(warpP);

  // Gravitationally bent upper & lower arches of the far side of the accretion disk
  float bandTop=exp(-pow(abs((wr-Rs*1.18)/(0.068*intensity)),2.0))*smoothstep(-0.04,0.085,rp.y);
  float bandBot=exp(-pow(abs((wr-Rs*1.12)/(0.050*intensity)),2.0))*(1.0-smoothstep(-0.085,0.04,rp.y))*0.76;
  float haloAng=atan(rp.y,rp.x)-spinT*0.52;
  float haloFlow=fbm(vec2(cos(haloAng)*2.6,sin(haloAng)*2.6)+vec2(log(max(wr,0.02))*3.6,-spinT*0.28));
  float haloStreaks=0.52+0.78*haloFlow;

  vec3 iceCore=vec3(0.99,0.94,1.00);
  vec3 iceMid=vec3(0.70,0.58,1.00);
  vec3 iceDeep=vec3(0.26,0.19,0.68);
  vec3 lensedArcs=mix(iceMid,iceCore,bandTop)*bandTop*haloStreaks*1.04*doppler
                 +mix(iceDeep,iceMid,bandBot)*bandBot*haloStreaks*0.92*doppler;

  // Volumetric spiralling equatorial accretion disk
  vec2 diskP=vec2(rp.x,rp.y*4.6);
  float dr=length(diskP);
  float diskRing=smoothstep(Rs*0.84,Rs*1.26,dr)*exp(-pow(max(dr-Rs*1.24,0.0)/0.40,1.28));
  float diskThin=exp(-pow(abs(rp.y/(0.017+0.034*smoothstep(Rs,0.70,abs(rp.x)))),2.0));
  float spiralA=atan(diskP.y,diskP.x)+dr*7.2-spinT*1.05;
  float diskTex=fbm(vec2(cos(spiralA)*2.6,sin(spiralA)*2.6)+vec2(dr*5.8,-spinT*0.36));
  float fineRings=0.72+0.20*sin(dr*75.0-spinT*2.8+diskTex*6.0)+0.08*sin(dr*212.0+diskTex*8.0);
  float diskFilaments=(0.42+0.88*diskTex)*fineRings;
  float frontPass=(1.0-smoothstep(-0.055,0.08,rp.y))*smoothstep(Rs*0.64,Rs*1.04,abs(rp.x)+0.22);
  vec3 diskCol=mix(mix(iceDeep,iceMid,smoothstep(0.16,0.60,diskTex)),iceCore,smoothstep(0.52,0.90,diskRing*diskFilaments)*0.84);
  vec3 diskLight=diskCol*diskRing*diskThin*diskFilaments*1.52*doppler*intensity;

  // Deep event horizon shadow
  float shadow=smoothstep(Rs*0.95,Rs*1.015,r);
  col+=lensedArcs*intensity;
  col*=mix(0.008,1.0,shadow);

  // Razor-sharp glowing photon sphere ring
  float photonRing=exp(-pow(abs((r-Rs*1.012)/0.0062),2.0));
  float photonHalo=exp(-pow(abs((r-Rs*1.028)/0.026),2.0))*0.36;
  col+=(iceCore*photonRing*1.28+iceMid*photonHalo)*doppler*(0.86+0.22*boost);
  col+=diskLight*(0.34+0.66*frontPass)*smoothstep(Rs*0.70,Rs*1.02,r+frontPass*0.18);
  return col;
 }

 // ===== WORLD 5: SUN — 2K Solar Photosphere, Plasma Prominences & Controlled Corona =====
 vec3 renderSun(vec2 uv,float aspect,float t,vec2 m,float intensity,float preview){
  bool narrow=(aspect<1.12 && preview<0.5);
  vec2 c=preview>1.5?vec2(0.50,0.50):preview>0.5?vec2(0.76,0.50):(narrow?vec2(0.56,0.28):vec2(0.76,0.46));
  c+=m*vec2(0.011,0.008)*(1.0-step(0.5,preview));
  float R=preview>1.5?0.31:preview>0.5?0.29:(narrow?0.22:0.28);
  vec2 p=(uv-c)*vec2(aspect,1.0);
  float r=length(p);

  vec3 col=mix(vec3(0.016,0.013,0.020),vec3(0.026,0.019,0.024),uv.y*0.5);
  vec2 starUv=(uv-0.5)*vec2(aspect,1.0)+m*0.009*(1.0-step(0.5,preview));
  float outMask=smoothstep(R*0.98,R*1.04,r);
  col+=starLayer(starUv,15.0,6.2,t)*0.55*outMask;

  float ang=atan(p.y,p.x);
  float distOut=max(r-R,0.0);

  // Dynamic arched magnetic prominences & controlled soft corona (no harsh whiteout)
  float promWave=fbm(vec2(cos(ang)*4.5,sin(ang)*4.5)+vec2(distOut*9.0-t*0.18,t*0.08));
  float arch=smoothstep(0.54,0.82,promWave)*exp(-distOut*18.0)*0.95;
  float coronaStream=0.68+0.42*fbm3(vec2(cos(ang)*2.6,sin(ang)*2.6)+vec2(distOut*3.4-t*0.10,t*0.05));
  float innerCorona=exp(-distOut*24.0)*0.78;
  float outerCorona=exp(-distOut*6.8)*0.34*coronaStream;
  col+=(vec3(1.0,0.46,0.12)*arch+vec3(1.0,0.62,0.20)*innerCorona+vec3(0.85,0.34,0.08)*outerCorona)*intensity;

  if(r<R){
   float z=sqrt(max(0.0,R*R-r*r));
   vec3 n=normalize(vec3(p.x,p.y,z));
   float lon=atan(n.x,n.z)+t*0.018;
   float lat=asin(clamp(n.y,-1.0,1.0));
   vec2 eqUv=vec2(fract(lon/TAU+0.5),clamp(0.5-lat/PI,0.002,0.998));

   vec3 plasma;
   if(u_hasTex>0.5){
    // Two-layer boiling photosphere flow using real 2K SDO solar texture
    vec2 flow=vec2(fbm3(eqUv*12.0+vec2(t*0.06,-t*0.04)),fbm3(eqUv*12.0+vec2(-t*0.05,t*0.06)))-0.5;
    vec3 s1=texture2D(u_tex0,vec2(fract(eqUv.x+flow.x*0.018),clamp(eqUv.y+flow.y*0.018,0.002,0.998))).rgb;
    vec3 s2=texture2D(u_tex0,vec2(fract(eqUv.x-t*0.004-flow.y*0.012),clamp(eqUv.y+flow.x*0.012,0.002,0.998))).rgb;
    plasma=pow(mix(s1,s2,0.35),vec3(1.18));
   }else{
    vec2 sp=vec2(lon*2.6,lat*2.8);
    float hot=clamp(fbm(sp*2.2)*0.7+fbm3(sp*5.0-t*0.08)*0.45,0.0,1.0);
    plasma=mix(vec3(0.75,0.20,0.04),vec3(1.0,0.64,0.16),hot);
   }
   // Physical solar limb darkening (cooler deep orange at edge, glowing warm gold at center)
   float limb=pow(max(n.z,0.0),0.52);
   vec3 sc=mix(vec3(0.62,0.14,0.02),plasma*1.12,limb);
   // Thin incandescent chromosphere rim
   float rim=pow(1.0-max(n.z,0.0),4.0);
   sc+=vec3(1.0,0.45,0.12)*rim*0.55;
   col=mix(col,sc,smoothstep(R,R-0.005,r));
  }
  return col;
 }

 // ===== WORLD 6: FROZEN SPACE — Glacial Aurora Nebula & Ice Crystals =====
 vec3 renderFrozen(vec2 uv,float aspect,float t,vec2 m,float intensity){
  vec2 sp=(uv-0.5)*vec2(aspect,1.0)+m*0.018;
  float w1=fbm(sp*1.7+vec2(t*0.015,-t*0.010));
  float w2=fbm(sp*3.2+vec2(w1*1.4,-t*0.018));
  float aurora=exp(-pow((uv.y-0.58-sin(uv.x*4.2+t*0.18)*0.11)/0.18,2.0))*smoothstep(0.28,0.84,w2);
  vec3 col=mix(vec3(0.014,0.026,0.044),vec3(0.022,0.044,0.072),uv.y);
  col+=mix(vec3(0.05,0.16,0.26),vec3(0.24,0.72,0.78),aurora)*0.42*intensity;
  col+=vec3(0.45,0.82,0.96)*smoothstep(0.44,0.88,w1)*0.16*intensity;
  col+=starLayer(sp,15.0,2.1,t)*0.72+starLayer(sp+vec2(-0.22,0.18),28.0,7.3,t)*0.44;
  return col;
 }

 // ===== WORLD 7: DEEP SPACE — Milky Way Dust Band & Spectral Starfield =====
 vec3 renderDeep(vec2 uv,float aspect,float t,vec2 m,float intensity){
  vec2 sp=(uv-0.5)*vec2(aspect,1.0)+m*0.014;
  float ang=-0.42;
  vec2 mp=mat2(cos(ang),-sin(ang),sin(ang),cos(ang))*sp;
  float band=exp(-pow(mp.y/0.24,2.0));
  float cloud=fbm(mp*2.6+vec2(t*0.005,0.0));
  float dust=smoothstep(0.42,0.78,fbm(mp*5.0+vec2(1.4,-2.1)));
  vec3 col=mix(vec3(0.012,0.018,0.032),vec3(0.020,0.030,0.052),uv.y);
  vec3 mw=mix(vec3(0.09,0.16,0.30),vec3(0.32,0.44,0.68),cloud)*band*(1.0-dust*0.58);
  col+=mw*0.44*intensity;
  col+=starLayer(sp,11.0,3.1,t)*0.92+starLayer(sp+vec2(0.19,-0.27),22.0,7.7,t)*0.62+starLayer(sp+vec2(-0.34,0.11),38.0,12.4,t)*0.36;
  return col;
 }

 void main(){
  vec2 uv=v_uv;
  float aspect=u_res.x/max(u_res.y,1.0);
  vec3 col=vec3(0.020,0.032,0.052);

  if(u_mode<0.5){
   col=renderEarth(uv,aspect,u_time,u_mouse,u_intensity,u_preview);
  }else if(u_mode<1.5){
   col=renderMars(uv,aspect,u_time,u_mouse,u_intensity,u_preview);
  }else if(u_mode<2.5){
   col=renderSaturn(uv,aspect,u_time,u_mouse,u_intensity,u_preview);
  }else if(u_mode<3.5){
   col=renderEclipse(uv,aspect,u_time,u_mouse,u_intensity,u_preview);
  }else if(u_mode<4.5){
   col=renderSingularity(uv,aspect,u_time,u_mouse,u_boost,u_intensity,u_preview);
  }else if(u_mode<5.5){
   col=renderSun(uv,aspect,u_time,u_mouse,u_intensity,u_preview);
  }else if(u_mode<6.5){
   col=renderFrozen(uv,aspect,u_time,u_mouse,u_intensity);
  }else{
   col=renderDeep(uv,aspect,u_time,u_mouse,u_intensity);
  }

  if(u_preview<0.5){
   vec2 sp=(uv-0.5)*vec2(aspect,1.0);
   col+=seasonParticles(sp*0.82,u_season,u_time,u_intensity);
   // Subtle left-side dark contrast safeguard so clock, search and tiles stay effortless to read
   float leftScrim=smoothstep(0.60,0.05,uv.x)*0.20;
   col*=(1.0-leftScrim);
  }else if(u_preview<1.5){
   float leftScrim=smoothstep(0.55,0.02,uv.x)*0.48;
   col*=(1.0-leftScrim);
  }

  // Smooth ACES-inspired filmic tonemap (prevents white clipping while keeping deep obsidian space)
  col=col/(vec3(1.0)+col*0.30);
  col=pow(max(col,0.0),vec3(0.96));
  gl_FragColor=vec4(col,1.0);
 }`

 const modeMap={earth:0,mars:1,saturn:2,eclipse:3,singularity:4,sun:5,frozen:6,deep:7}
 const seasonMap={off:0,winter:1,spring:2,summer:3,autumn:4}

 // Lazy on-demand local 2K WebP astronomical textures bundled offline in resources.pak (planets.bin)
 // Keeps only the 1.1 MB compressed ArrayBuffer in RAM; decodes strictly the active world's textures
 // and immediately closes ImageBitmaps after WebGL upload (~64 MB CPU RAM saved!).
 let packBuf=null,packBase=0,packMap=null,packPromise=null,packIdleTimer=0
 const texListeners=[]
 function touchPack(){
  clearTimeout(packIdleTimer)
  packIdleTimer=setTimeout(()=>{
   const atmoOpen=document.getElementById('krAtmoDlg')?.open
   const ccOpen=document.documentElement.classList.contains('kr-cc-open')
   if(!atmoOpen&&!ccOpen&&packBuf){
    packBuf=null;packMap=null;packPromise=null
   }
  },20000)
 }
 function ensurePack(){
  if(packMap){touchPack();return Promise.resolve(true)}
  if(packPromise)return packPromise
  packPromise=new Promise((resolve,reject)=>{
   const xhr=new XMLHttpRequest()
   xhr.open('GET','planets.bin',true)
   xhr.responseType='arraybuffer'
   xhr.onload=()=>{
    try{
     if(!xhr.response||xhr.response.byteLength<=16)return reject(new Error('empty'))
     packBuf=xhr.response
     const dv=new DataView(packBuf)
     const hdrLen=dv.getUint32(0,true)
     const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(packBuf,4,hdrLen)))
     packBase=4+hdrLen
     packMap={}
     for(const e of meta)packMap[e.k]=e
     touchPack()
     resolve(true)
    }catch(err){reject(err)}
   }
   xhr.onerror=()=>reject(new Error('xhr'))
   xhr.send()
  }).catch(()=>{packPromise=null;return false})
  return packPromise
 }
 async function decodeOneTex(key,maxW,maxH){
  const ok=await ensurePack()
  if(!ok||!packMap||!packMap[key])return null
  const e=packMap[key]
  const blob=new Blob([new Uint8Array(packBuf,packBase+e.o,e.l)],{type:'image/webp'})
  if(maxW&&maxH){
   try{return await createImageBitmap(blob,{resizeWidth:maxW,resizeHeight:maxH,resizeQuality:'medium'})}catch{}
  }
  return createImageBitmap(blob)
 }
 function keysForMode(mode){
  if(mode==='earth')return ['earth_day','earth_night','earth_clouds','earth_spec']
  if(mode==='mars')return ['mars']
  if(mode==='saturn')return ['saturn','saturn_ring']
  if(mode==='sun')return ['sun']
  return null
 }

 // Per-world lazy shader compilation: splits the 8-world uber-shader into tiny
 // ~100-line per-world programs compiled strictly on demand (cuts cold DirectX/ANGLE
 // compile from ~5,500ms to ~40ms & lowers GPU register pressure with 0 visual diff).
 const FS_PARTS = FS.split(/\n (?=\/\/ ===== WORLD \d:|void main\(\)\{)/)
 const FS_COMMON = FS_PARTS[0]
 const WORLD_CALLS = {
  earth: 'renderEarth(uv,aspect,u_time,u_mouse,u_intensity,u_preview)',
  mars: 'renderMars(uv,aspect,u_time,u_mouse,u_intensity,u_preview)',
  saturn: 'renderSaturn(uv,aspect,u_time,u_mouse,u_intensity,u_preview)',
  eclipse: 'renderEclipse(uv,aspect,u_time,u_mouse,u_intensity,u_preview)',
  singularity: 'renderSingularity(uv,aspect,u_time,u_mouse,u_boost,u_intensity,u_preview)',
  sun: 'renderSun(uv,aspect,u_time,u_mouse,u_intensity,u_preview)',
  frozen: 'renderFrozen(uv,aspect,u_time,u_mouse,u_intensity)',
  deep: 'renderDeep(uv,aspect,u_time,u_mouse,u_intensity)'
 }
 const WORLD_ORDER = ['earth','mars','saturn','eclipse','singularity','sun','frozen','deep']
 const WORLD_GLSL = {}
 for (let i = 0; i < WORLD_ORDER.length; i++) {
  WORLD_GLSL[WORLD_ORDER[i]] = FS_PARTS[i + 1] || ''
 }
 function buildWorldFs(mode) {
  const key = WORLD_CALLS[mode] ? mode : 'earth'
  if (!WORLD_GLSL[key]) return FS
  return FS_COMMON + '\n ' + WORLD_GLSL[key] + `
 void main(){
  vec2 uv=v_uv;
  float aspect=u_res.x/max(u_res.y,1.0);
  vec3 col=${WORLD_CALLS[key]};
  if(u_preview<0.5){
   vec2 sp=(uv-0.5)*vec2(aspect,1.0);
   col+=seasonParticles(sp*0.82,u_season,u_time,u_intensity);
   float leftScrim=smoothstep(0.60,0.05,uv.x)*0.20;
   col*=(1.0-leftScrim);
  }else if(u_preview<1.5){
   float leftScrim=smoothstep(0.55,0.02,uv.x)*0.48;
   col*=(1.0-leftScrim);
  }
  col=col/(vec3(1.0)+col*0.30);
  col=pow(max(col,0.0),vec3(0.96));
  gl_FragColor=vec4(col,1.0);
 }`
 }

 function createGlPipeline(targetCanvas,preserveBuf,maxTexW,maxTexH,singleProgram){
  const opts={alpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:!!preserveBuf,powerPreference:'low-power'}
  const g=targetCanvas.getContext('webgl2',opts)||targetCanvas.getContext('webgl',opts)
  if(!g||g.isContextLost())return null
  const compile=(type,src)=>{
   const s=g.createShader(type);g.shaderSource(s,src);g.compileShader(s)
   if(!g.getShaderParameter(s,g.COMPILE_STATUS)){g.deleteShader(s);return null}
   return s
  }
  const vs=compile(g.VERTEX_SHADER,VS)
  if(!vs)return null
  const buf=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,buf)
  g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),g.STATIC_DRAW)

  const progs=Object.create(null)
  let activeProg=null
  function evictOtherPrograms(keepKey){
   for(const k of Object.keys(progs)){
    if(k!==keepKey){
     try{g.deleteProgram(progs[k].prog)}catch{}
     if(activeProg===progs[k])activeProg=null
     delete progs[k]
    }
   }
  }
  function getProg(mode){
   const key=WORLD_CALLS[mode]?mode:'earth'
   if(progs[key])return progs[key]
   if(singleProgram)evictOtherPrograms(key)
   const fs=compile(g.FRAGMENT_SHADER,buildWorldFs(key))
   if(!fs)return null
   const p=g.createProgram();g.attachShader(p,vs);g.attachShader(p,fs);g.linkProgram(p)
   g.deleteShader(fs)
   if(!g.getProgramParameter(p,g.LINK_STATUS)){g.deleteProgram(p);return null}
   g.useProgram(p)
   const loc=g.getAttribLocation(p,'a_pos')
   g.bindBuffer(g.ARRAY_BUFFER,buf)
   g.enableVertexAttribArray(loc);g.vertexAttribPointer(loc,2,g.FLOAT,false,0,0)
   const u0=g.getUniformLocation(p,'u_tex0')
   const u1=g.getUniformLocation(p,'u_tex1')
   const u2=g.getUniformLocation(p,'u_tex2')
   const u3=g.getUniformLocation(p,'u_tex3')
   if(u0)g.uniform1i(u0,0)
   if(u1)g.uniform1i(u1,1)
   if(u2)g.uniform1i(u2,2)
   if(u3)g.uniform1i(u3,3)
   const rec={
    prog:p,loc,
    uRes:g.getUniformLocation(p,'u_res'),
    uTime:g.getUniformLocation(p,'u_time'),
    uMouse:g.getUniformLocation(p,'u_mouse'),
    uBoost:g.getUniformLocation(p,'u_boost'),
    uSeason:g.getUniformLocation(p,'u_season'),
    uInt:g.getUniformLocation(p,'u_intensity'),
    uPreview:g.getUniformLocation(p,'u_preview'),
    uHasTex:g.getUniformLocation(p,'u_hasTex')
   }
   progs[key]=rec
   activeProg=rec
   return rec
  }

  const glTex={}
  const loadingTex=new Set()
  let disposed=false
  const fallbackTex=g.createTexture()
  g.bindTexture(g.TEXTURE_2D,fallbackTex)
  g.texImage2D(g.TEXTURE_2D,0,g.RGBA,1,1,0,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]))
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR)
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR)

  function requestTex(key,onLoaded){
   if(disposed||glTex[key]||loadingTex.has(key))return
   loadingTex.add(key)
   decodeOneTex(key,maxTexW,maxTexH).then(bmp=>{
    loadingTex.delete(key)
    if(!bmp)return
    if(disposed){try{bmp.close()}catch{};return}
    try{
     const tx=g.createTexture()
     g.bindTexture(g.TEXTURE_2D,tx)
     g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL,false)
     g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,bmp)
     g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,key==='saturn_ring'?g.CLAMP_TO_EDGE:g.REPEAT)
     g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE)
     g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR)
     g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR)
     g.generateMipmap(g.TEXTURE_2D)
     glTex[key]=tx
    }finally{
     try{bmp.close()}catch{}
    }
    if(onLoaded)onLoaded(key)
   }).catch(()=>{loadingTex.delete(key)})
  }

  function evictUnused(keepKeys){
   const keep=new Set(keepKeys||[])
   for(const k of Object.keys(glTex)){
    if(!keep.has(k)){
     try{g.deleteTexture(glTex[k])}catch{}
     delete glTex[k]
    }
   }
  }

  function evictAll(){
   evictUnused(null)
  }

  function bindForMode(mode,evict,onLoaded){
   const keys=keysForMode(mode)
   if(evict)evictUnused(keys)
   if(!keys)return 0.0
   let ready=true
   for(let i=0;i<4;i++){
    g.activeTexture(g.TEXTURE0+i)
    const k=keys[i]
    const tx=k?glTex[k]:null
    if(k&&!tx){
     ready=false
     requestTex(k,onLoaded)
    }
    g.bindTexture(g.TEXTURE_2D,tx||fallbackTex)
   }
   return ready?1.0:0.0
  }

  function draw(mode,w,h,tSec,mxv,myv,boostv,seasonv,intv,previewv,evict,onLoaded){
   const rec=getProg(mode)
   if(!rec)return 0.0
   if(activeProg!==rec){
    g.useProgram(rec.prog)
    g.bindBuffer(g.ARRAY_BUFFER,buf)
    g.enableVertexAttribArray(rec.loc);g.vertexAttribPointer(rec.loc,2,g.FLOAT,false,0,0)
    activeProg=rec
   }
   const hasTex=bindForMode(mode,evict,onLoaded)
   if(rec.uRes)g.uniform2f(rec.uRes,w,h)
   if(rec.uTime)g.uniform1f(rec.uTime,tSec)
   if(rec.uMouse)g.uniform2f(rec.uMouse,mxv,myv)
   if(rec.uBoost)g.uniform1f(rec.uBoost,boostv)
   if(rec.uSeason)g.uniform1f(rec.uSeason,seasonv)
   if(rec.uInt)g.uniform1f(rec.uInt,intv)
   if(rec.uPreview)g.uniform1f(rec.uPreview,previewv)
   if(rec.uHasTex)g.uniform1f(rec.uHasTex,hasTex)
   g.drawArrays(g.TRIANGLE_STRIP,0,4)
   return hasTex
  }

  function dispose(skipLose){
   if(disposed)return
   disposed=true
   for(const k of Object.keys(glTex)){try{g.deleteTexture(glTex[k])}catch{};delete glTex[k]}
   for(const k of Object.keys(progs)){try{g.deleteProgram(progs[k].prog)}catch{};delete progs[k]}
   try{g.deleteShader(vs)}catch{}
   try{g.deleteTexture(fallbackTex)}catch{}
   if(!skipLose){try{const ext=g.getExtension('WEBGL_lose_context');if(ext)ext.loseContext()}catch{}}
  }

  return {gl:g,draw,evictAll,dispose}
 }

 let mainPipe=null,mainPipeInit=false,ctx2d=null
 function ensureMainPipe(){
  if(document.hidden)return null
  if(mainPipe&&mainPipe.gl.isContextLost()){
   mainPipe.dispose(true)
   mainPipe=null
   mainPipeInit=false
   ctx2d=null
   replaceCanvas(true)
  }
  if(mainPipeInit)return mainPipe
  if(!canvas||!canvas.isConnected)mountCanvas(true)
  mainPipeInit=true
  resize()
  mainPipe=createGlPipeline(canvas,false,0,0,true)
  if(!mainPipe)ctx2d=canvas.getContext('2d')
  else mainPipe.gl.viewport(0,0,canvas.width,canvas.height)
  return mainPipe
 }
 function disposeMainPipe(){
  if(mainPipe){
   mainPipe.dispose(false)
   mainPipe=null
  }
  mainPipeInit=false
  ctx2d=null
  // Replace the canvas element after WEBGL_lose_context so restoring the window
  // gets a brand-new WebGL context instead of a permanently lost white canvas.
  replaceCanvas(true)
 }

 // Reusable offscreen WebGL renderer for Personalization hero & scene thumbnails (auto-disposed when idle)
 // Uses 1024x512 resized textures (4x less VRAM/RAM than full 2K) + static thumbnail canvas cache.
 let thumbPipe=null,thumbCanvas=null,thumbDisposeTimer=0,notifyTexTimer=0
 const thumbCache=new Map()
 function scheduleThumbDispose(){
  clearTimeout(thumbDisposeTimer)
  thumbDisposeTimer=setTimeout(()=>{
   const atmoOpen=document.getElementById('krAtmoDlg')?.open
   const ccOpen=document.documentElement.classList.contains('kr-cc-open')
   if(!atmoOpen&&!ccOpen&&thumbPipe){
    thumbPipe.dispose();thumbPipe=null;thumbCanvas=null;thumbCache.clear()
   }
  },2500)
 }
 function notifyTexReady(){
  clearTimeout(notifyTexTimer)
  notifyTexTimer=setTimeout(()=>{
   thumbCache.clear()
   for(const fn of texListeners)try{fn('ready')}catch{}
  },60)
 }
 function renderWorldSnapshot(targetCanvas,mode,previewType,tSec){
  const w=targetCanvas.width||320,h=targetCanvas.height||180
  if(mode==='minimal'){
   const c2=targetCanvas.getContext('2d')
   if(c2){c2.fillStyle='#080D15';c2.fillRect(0,0,w,h)}
   return
  }
  const c2=targetCanvas.getContext('2d')
  if(!c2)return
  const isStaticThumb=(previewType??2.0)>=1.5
  const cacheKey=isStaticThumb?(mode+':'+w+'x'+h):''
  if(cacheKey&&thumbCache.has(cacheKey)){
   c2.clearRect(0,0,w,h)
   c2.drawImage(thumbCache.get(cacheKey),0,0,w,h)
   return
  }
  if(thumbPipe&&thumbPipe.gl.isContextLost()){
   thumbPipe.dispose(true);thumbPipe=null;thumbCanvas=null;thumbCache.clear()
  }
  if(!thumbCanvas){
   thumbCanvas=document.createElement('canvas')
   thumbCanvas.width=640;thumbCanvas.height=360
   thumbPipe=createGlPipeline(thumbCanvas,true,1024,512,false)
  }
  scheduleThumbDispose()
  if(thumbPipe){
   const g=thumbPipe.gl
   if(thumbCanvas.width!==w||thumbCanvas.height!==h){
    thumbCanvas.width=w;thumbCanvas.height=h
    g.viewport(0,0,w,h)
   }
   const hasTex=thumbPipe.draw(mode,w,h,tSec||0,0,0,0,0,1.0,previewType??2.0,false,notifyTexReady)
   c2.clearRect(0,0,w,h)
   c2.drawImage(thumbCanvas,0,0,w,h)
   const needsTex=!!keysForMode(mode)
   if(cacheKey&&(!needsTex||hasTex>0.5)){
    const snap=document.createElement('canvas')
    snap.width=w;snap.height=h
    const sc=snap.getContext('2d')
    if(sc){sc.drawImage(thumbCanvas,0,0,w,h);thumbCache.set(cacheKey,snap)}
   }
  }else{
   const gr=c2.createLinearGradient(0,0,w,h)
   gr.addColorStop(0,'#0A111B');gr.addColorStop(1,'#182B42')
   c2.fillStyle=gr;c2.fillRect(0,0,w,h)
  }
 }

 function getDpr(){
  const raw=window.devicePixelRatio||1
  if(cfg.intensity==='eco')return Math.min(raw,0.85)
  if(cfg.intensity==='high')return Math.min(raw,1.5)
  return Math.min(raw,1.0)
 }
 function resize(){
  if(document.hidden||cfg.mode==='minimal'||hasCustomBg())return
  const dpr=getDpr()
  const w=Math.max(320,Math.round((window.innerWidth||1280)*dpr))
  const h=Math.max(240,Math.round((window.innerHeight||800)*dpr))
  if(canvas.width!==w||canvas.height!==h){
   canvas.width=w;canvas.height=h
   if(mainPipe)mainPipe.gl.viewport(0,0,w,h)
  }
 }

 let raf=0,rafTimer=0,startTs=performance.now(),lastTime=0,lastDrawTs=0,lastMoveTs=0,winFocused=true
 function cancelLoop(){
  if(raf){cancelAnimationFrame(raf);raf=0}
  if(rafTimer){clearTimeout(rafTimer);rafTimer=0}
 }
 window.addEventListener('pointermove',()=>{
  const now=performance.now()
  lastMoveTs=now
  if(rafTimer&&!document.hidden&&winFocused&&now-lastDrawTs>=minFrameMs(now)){
   clearTimeout(rafTimer);rafTimer=0
   if(!raf)raf=requestAnimationFrame(loop)
  }
 },{passive:true})
 function intVal(){return cfg.intensity==='eco'?0.84:(cfg.intensity==='high'?1.12:1.0)}
 function minFrameMs(now){
  const idleMs=now-lastMoveTs
  const activeMove=idleMs<450
  if(cfg.intensity==='eco')return activeMove?45:83
  if(cfg.intensity==='high')return activeMove?16:33
  return activeMove?28:(idleMs>15000?60:50)
 }
 function hasCustomBg(){
  const bi=document.body&&document.body.style.backgroundImage
  return !!(bi&&bi.includes('data:image'))
 }
 resize()
 window.addEventListener('resize',()=>{if(!document.hidden){resize();drawOnce()}})
 function drawFrame(tSec){
  if(document.hidden)return
  if(cfg.mode==='minimal'||hasCustomBg()||document.documentElement.classList.contains('kr-cc-open')){
   if(canvas)canvas.style.display='none'
   if(cfg.mode==='minimal'||hasCustomBg())disposeMainPipe()
   return
  }
  const pipe=ensureMainPipe()
  if(pipe){
   canvas.style.display='block'
   pipe.draw(cfg.mode,canvas.width,canvas.height,tSec,mx,my,boost,seasonMap[effectiveSeason()]??0,intVal(),0.0,true,drawOnce)
  }else if(ctx2d){
   canvas.style.display='block'
   const w=canvas.width,h=canvas.height
   const g=ctx2d.createRadialGradient(w*0.82,h*0.78,w*0.04,w*0.82,h*0.78,Math.max(w,h)*0.75)
   g.addColorStop(0,'#1D3C5E');g.addColorStop(0.4,'#0C1624');g.addColorStop(1,'#070B12')
   ctx2d.fillStyle=g;ctx2d.fillRect(0,0,w,h)
  }else if(canvas){
   canvas.style.display='none'
  }
 }
 function drawOnce(){if(document.hidden)return;resize();drawFrame(lastTime)}
 texListeners.push(()=>{drawOnce()})

 function scheduleNextFrame(now){
  cancelLoop()
  const targetMs=minFrameMs(now)
  if(targetMs<=18){
   raf=requestAnimationFrame(loop)
  }else{
   const wait=Math.max(4,targetMs-6)
   rafTimer=setTimeout(()=>{
    rafTimer=0
    if(document.hidden||!winFocused||cfg.mode==='minimal'||hasCustomBg()||document.documentElement.classList.contains('kr-cc-open'))return
    raf=requestAnimationFrame(loop)
   },wait)
  }
 }

 function loop(now){
  raf=0
  if(document.hidden||!winFocused||cfg.mode==='minimal'||hasCustomBg()||document.documentElement.classList.contains('kr-cc-open'))return
  const reduced=cfg.noAnim||reducedMotion.matches||document.documentElement.classList.contains('kr-reduced')
  lastDrawTs=now
  mx+=(targetMx-mx)*0.08
  my+=(targetMy-my)*0.08
  boost+=(targetBoost-boost)*0.10
  lastTime=reduced?lastTime:(now-startTs)*0.001
  drawFrame(lastTime)
  if(!reduced)scheduleNextFrame(now)
 }
 function syncLoop(){
  if(worldDock)worldDock.refresh()
  cancelLoop()
  if(cfg.mode==='minimal'||hasCustomBg()||document.documentElement.classList.contains('kr-cc-open')){
   if(canvas)canvas.style.display='none'
   if(cfg.mode==='minimal'||hasCustomBg())disposeMainPipe()
   return
  }
  if(document.hidden)return
  resize()
  const reduced=cfg.noAnim||reducedMotion.matches||document.documentElement.classList.contains('kr-reduced')
  if(reduced||!winFocused){
   drawFrame(lastTime)
   raf=requestAnimationFrame(()=>{raf=0;drawOnce()})
   return
  }
  raf=requestAnimationFrame(loop)
 }
 let hiddenEvictTimer=0
 document.addEventListener('visibilitychange',()=>{
  clearTimeout(hiddenEvictTimer)
  if(document.hidden){
   cancelLoop()
   hiddenEvictTimer=setTimeout(()=>{
    if(document.hidden){
     disposeMainPipe()
     if(thumbPipe){thumbPipe.dispose();thumbPipe=null;thumbCanvas=null;thumbCache.clear()}
     packBuf=null;packMap=null;packPromise=null
    }
   },8000)
  }else{
   syncLoop()
  }
 })
 window.addEventListener('pagehide',()=>{
  cancelLoop()
  clearTimeout(hiddenEvictTimer)
  disposeMainPipe()
  if(thumbPipe){thumbPipe.dispose();thumbPipe=null;thumbCanvas=null;thumbCache.clear()}
  packBuf=null;packMap=null;packPromise=null
 })
 window.addEventListener('blur',()=>{
  winFocused=false
  cancelLoop()
 })
 window.addEventListener('focus',()=>{
  winFocused=true
  syncLoop()
 })
 new MutationObserver(()=>syncLoop()).observe(document.body,{attributes:true,attributeFilter:['style']})
 syncLoop()

 function revealWorld(){
  worldReveal?.cancel()
  if(canvas.style.display==='none'||cfg.noAnim||reducedMotion.matches||document.hidden||document.documentElement.classList.contains('kr-reduced'))return
  worldReveal=canvas.animate([{opacity:.35},{opacity:1}],{duration:380,easing:'cubic-bezier(.22,1,.36,1)'})
 }
 reducedMotion.addEventListener('change',syncLoop)
 window.addEventListener('storage',event=>{
  if(event.key!==STORE_KEY||event.storageArea!==localStorage)return
  const previousMode=cfg.mode
  cfg=loadCfg();applyThemeVars();syncLoop()
  if(previousMode!==cfg.mode)revealWorld()
  if(dlg.open)paintAtmo()
 })
 window.krAtmosphere={
  ACCENTS,
  WORLD_ACCENTS,
  onTextureReady:(fn)=>{if(typeof fn==='function')texListeners.push(fn)},
  get:()=>({...cfg,paused:!!cfg.noAnim,activeSeason:effectiveSeason()}),
  getSeason:()=>detectCalendarSeason(),
  renderPreview:renderWorldSnapshot,
  set:(patch)=>{
   const previousMode=cfg.mode
   if(patch.mode&&VALID_MODES.includes(patch.mode)){
    cfg.mode=patch.mode
    if(cfg.autoAccent)cfg.accent=WORLD_ACCENTS[cfg.mode]||'#5BB6F5'
   }
   if(patch.season&&VALID_SEASONS.includes(patch.season))cfg.season=patch.season
   if(patch.intensity&&['eco','balanced','high'].includes(patch.intensity))cfg.intensity=patch.intensity
   if(typeof patch.noAnim==='boolean')cfg.noAnim=patch.noAnim
   if(typeof patch.autoAccent==='boolean'){
    cfg.autoAccent=patch.autoAccent
    if(cfg.autoAccent)cfg.accent=WORLD_ACCENTS[cfg.mode]||'#5BB6F5'
   }
   if(patch.accent&&ACCENTS.some(a=>a.hex===patch.accent)){
    cfg.accent=patch.accent
    if(patch.autoAccent!==true)cfg.autoAccent=false
   }
   if(Number.isFinite(patch.opacity))cfg.opacity=Math.max(15,Math.min(100,Math.round(patch.opacity)))
   if(typeof patch.compact==='boolean')cfg.compact=patch.compact
   saveCfg();syncLoop()
   if(previousMode!==cfg.mode)revealWorld()
   // Only an explicit appearance selection may update the native window.
   if ((patch.mode || patch.accent || typeof patch.autoAccent === "boolean") && window.krApplyAccent) {
    const palette=ACCENTS.find(a=>a.hex===cfg.accent)
    if(palette) window.krApplyAccent(parseInt(palette.hi.slice(1),16)).catch(()=>{
     console.warn("KRbrowser: window theme controlled by policy or extension")
    })
   }
  },
  setMode:(mode)=>window.krAtmosphere.set({mode}),
  setSeason:(season)=>window.krAtmosphere.set({season}),
  setIntensity:(intensity)=>window.krAtmosphere.set({intensity}),
  setPaused:(paused)=>window.krAtmosphere.set({noAnim:!!paused}),
  setAutoAccent:(autoAccent)=>window.krAtmosphere.set({autoAccent:!!autoAccent}),
  setAccent:(accent)=>window.krAtmosphere.set({accent,autoAccent:false}),
  setOpacity:(opacity)=>window.krAtmosphere.set({opacity}),
  setCompact:(compact)=>window.krAtmosphere.set({compact}),
  sync:syncLoop
 }
 window.krSetAtmosphere=(mode,intensity,season)=>{
  window.krAtmosphere.set({mode,intensity,season})
 }

 // Quick Worlds Modal (#krAtmoDlg) with live 2K textured previews
 const dlg=document.createElement('dialog')
 dlg.id='krAtmoDlg'
 const form=document.createElement('form');form.method='dialog'
 const h2=document.createElement('h2');h2.textContent=t('Космические миры','Cosmic worlds')
 const sub=document.createElement('p');sub.className='kr-atmo-sub'
 sub.textContent=t('Выбери фон. Цвет окна и качество графики можно изменить в персонализации.','Choose a background. Adjust window color and graphics quality in Personalization.')
 const grid=document.createElement('div');grid.className='kr-atmo-grid'
 const modes=[
  ['earth',t('Земля','Earth'),t('2K NASA · облака и огни','2K NASA · clouds & lights')],
  ['mars',t('Марс','Mars'),t('2K рельеф и каньоны','2K crater relief & dust')],
  ['saturn',t('Сатурн','Saturn'),t('Многослойные кольца и тени','Multi-layer rings & shadows')],
  ['eclipse',t('Затмение','Eclipse'),t('Лучистая корона и вспышка','Solar corona & diamond flare')],
  ['singularity',t('Сингулярность','Singularity'),t('Гравитационное линзирование','Gravitational lensing')],
  ['sun',t('Солнце','Sun'),t('2K плазма и протуберанцы','2K plasma & prominences')],
  ['frozen',t('Морозный космос','Frozen Space'),t('Полярная туманность','Glacial aurora nebula')],
  ['deep',t('Глубокий космос','Deep Space'),t('Млечный Путь и звёзды','Milky Way & starfield')],
  ['minimal',t('Статичный','Minimal'),t('Чистый тёмный фон, 0% GPU','Pure dark static, 0% GPU')]
 ]
 const modeCards=[]
 for(const [id,title,desc] of modes){
  const b=document.createElement('button');b.type='button';b.className='kr-atmo-card';b.dataset.mode=id
  const thumb=document.createElement('canvas');thumb.width=180;thumb.height=96;thumb.className='kr-atmo-thumb'
  const st=document.createElement('strong');st.textContent=title
  const sm=document.createElement('small');sm.textContent=desc
  b.append(thumb,st,sm)
  b.onclick=()=>{window.krAtmosphere.set({mode:id});paintAtmo()}
  grid.appendChild(b);modeCards.push({el:b,canvas:thumb,id})
 }

 const animLbl=document.createElement('label');animLbl.className='kr-atmo-check'
 const animCb=document.createElement('input');animCb.type='checkbox'
 const animTxt=document.createElement('span');animTxt.textContent=t('Анимация фона','Background animation')
 animCb.onchange=()=>{window.krAtmosphere.set({noAnim:!animCb.checked});paintAtmo()}
 animLbl.append(animCb,animTxt)

 const foot=document.createElement('footer');foot.className='row'
 const openPers=document.createElement('button');openPers.type='button'
 openPers.textContent=t('Персонализация…','Personalization…')
 openPers.onclick=()=>{dlg.close();window.krOpenControlCenter&&window.krOpenControlCenter('appearance')}
 const doneBtn=document.createElement('button');doneBtn.type='button';doneBtn.className='primary'
 doneBtn.textContent=t('Готово','Done');doneBtn.onclick=()=>dlg.close()
 foot.append(openPers,doneBtn)

 form.append(h2,sub,grid,animLbl,foot)
 dlg.appendChild(form)
 document.body.appendChild(dlg)

 function paintAtmo(){
  for(const c of modeCards){
   c.el.classList.toggle('active',c.id===cfg.mode)
   c.el.setAttribute('aria-pressed',String(c.id===cfg.mode))
   renderWorldSnapshot(c.canvas,c.id,2.0,1.2)
  }
  animCb.checked=!cfg.noAnim
 }
 texListeners.push(()=>{if(dlg.open)paintAtmo()})
 window.krOpenAtmosphere=()=>{paintAtmo();dlg.showModal()}
 // New-tab world selector. Do not replace a custom photo or cover shortcuts.
 const dock=document.createElement('div')
 dock.id='krWorldDock'
 dock.setAttribute('role','group')
 dock.setAttribute('aria-label',t('Миры','Worlds'))
 function worldControl(direction,label){
  const button=document.createElement('button')
  button.type='button'
  button.title=label
  button.setAttribute('aria-label',label)
  if(direction){
   const ns='http://www.w3.org/2000/svg'
   const svg=document.createElementNS(ns,'svg')
   svg.setAttribute('viewBox','0 0 24 24')
   svg.setAttribute('aria-hidden','true')
   const path=document.createElementNS(ns,'path')
   path.setAttribute('d',direction>0?'M9 5l7 7-7 7':'M15 5l-7 7 7 7')
   svg.append(path)
   button.append(svg)
   button.onclick=()=>{
    const scenes=modes.filter(([id])=>id!=='minimal')
    const index=scenes.findIndex(([id])=>id===cfg.mode)
    window.krAtmosphere.setMode(scenes[(index+direction+scenes.length)%scenes.length][0])
   }
  }else button.onclick=window.krOpenAtmosphere
  dock.append(button)
  return button
 }
 worldControl(-1,t('Предыдущий мир','Previous world'))
 const currentWorld=worldControl(0,t('Выбрать мир','Choose world'))
 currentWorld.setAttribute('aria-live','polite')
 worldControl(1,t('Следующий мир','Next world'))
 document.body.append(dock)
 worldDock={refresh(){
  const name=modes.find(([id])=>id===cfg.mode)?.[1]||''
  if(currentWorld.textContent!==name){
   currentWorld.textContent=name
   currentWorld.setAttribute('aria-label',currentWorld.title+' · '+name)
  }
  dock.hidden=hasCustomBg()||cfg.mode==='minimal'
 }}
 worldDock.refresh()

 const atmoBtn=document.getElementById('krAtmoOpen')
 if(atmoBtn)atmoBtn.onclick=window.krOpenAtmosphere
})()
