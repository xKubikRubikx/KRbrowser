// KRbrowser Orbital Glass — Procedural 3D WebGL Worlds, Hero/Thumbnail Renderer & Theme Vars
// Worlds: 'earth' (default) | 'mars' | 'saturn' | 'eclipse' | 'singularity' | 'sun' | 'frozen' | 'deep' | 'minimal'
// Accent colors, Glass opacity (0..100%), Animation toggle (static frame when off), Compact board mode, Seasons
// Automatically stops rendering when tab is hidden or animation is disabled (0% background GPU/CPU).
;(()=>{
 if(location.hash==='#kr-vpn-popup'){
  document.documentElement.classList.add('kr-vpn-popup')
  return
 }
 if(document.getElementById('krCryoCanvas'))return
 const isEn=document.documentElement.lang==='en'
 const t=(ru,en)=>isEn?en:ru

 const STORE_KEY='kr-orbital-glass-v1'
 const VALID_MODES=['earth','mars','saturn','eclipse','singularity','sun','frozen','deep','minimal']
 const VALID_SEASONS=['off','auto','winter','spring','summer','autumn']
 const ACCENTS=[
  {id:'ice',hex:'#5BB6F5',hi:'#A8DFF5',rgb:'91,182,245',ru:'Орбитальный лёд',en:'Orbital Ice'},
  {id:'indigo',hex:'#6E7AF2',hi:'#A9B2FF',rgb:'110,122,242',ru:'Космический индиго',en:'Cosmic Indigo'},
  {id:'rose',hex:'#B86C86',hi:'#E6A8BE',rgb:'184,108,134',ru:'Туманная роза',en:'Rose Nebula'},
  {id:'teal',hex:'#3AAFA1',hi:'#8BE0D5',rgb:'58,175,161',ru:'Полярная бирюза',en:'Aurora Teal'},
  {id:'gold',hex:'#D8A95A',hi:'#F5D392',rgb:'216,169,90',ru:'Солнечное золото',en:'Solar Gold'}
 ]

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
    return {
     mode:VALID_MODES.includes(o.mode)?o.mode:'earth',
     season:VALID_SEASONS.includes(o.season)?o.season:'off',
     intensity:['eco','balanced','high'].includes(o.intensity)?o.intensity:'balanced',
     noAnim:!!o.noAnim,
     accent:ACCENTS.some(a=>a.hex===o.accent)?o.accent:'#5BB6F5',
     opacity:Number.isFinite(o.opacity)?Math.max(15,Math.min(100,Math.round(o.opacity))):60,
     compact:!!o.compact
    }
   }
  }catch{}
  return {mode:'earth',season:'off',intensity:'balanced',noAnim:false,accent:'#5BB6F5',opacity:60,compact:false}
 }
 let cfg=loadCfg()
 function effectiveSeason(){
  return cfg.season==='auto'?detectCalendarSeason():cfg.season
 }
 function applyThemeVars(){
  const acc=ACCENTS.find(a=>a.hex===cfg.accent)||ACCENTS[0]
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

 const canvas=document.createElement('canvas')
 canvas.id='krCryoCanvas'
 canvas.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none;'
 document.body.prepend(canvas)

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

 // Procedural 3D Orbital Glass Worlds Shader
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
  if(n<0.88)return vec3(0.0);
  vec2 offs=vec2(hash21(id+seed+11.3),hash21(id+seed+27.9))-0.5;
  float d=length(gv-offs*0.64);
  float size=mix(0.018,0.068,fract(n*91.7));
  float m=smoothstep(size,0.0,d);
  float tw=0.72+0.28*sin(t*(0.7+fract(n*17.3)*1.6)+n*62.8);
  vec3 col=mix(vec3(0.68,0.86,1.0),vec3(0.95,0.97,1.0),fract(n*43.1));
  return col*m*m*tw*0.95;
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

 // ===== WORLD 0: EARTH — Orbital Sunrise, Atmospheric Halo & Night City Lights =====
 vec3 renderEarth(vec2 uv,float aspect,float t,vec2 m,float intensity,float preview){
  bool narrow=(aspect<1.12 && preview<0.5);
  vec2 c=preview>1.5?vec2(0.84,-0.50)
        :preview>0.5?vec2(0.84,-0.88)
        :narrow?vec2(0.74,-0.54)
        :vec2(1.04,-0.36);
  c+=m*vec2(0.012,0.009)*(1.0-step(0.5,preview));
  float R=preview>1.5?1.18
         :preview>0.5?1.76
         :narrow?0.96
         :1.12;
  vec2 p=(uv-c)*vec2(aspect,1.0);
  float r=length(p);

  // Subtle deep-space background & starfield on the dark left zone
  vec3 col=mix(vec3(0.018,0.029,0.049),vec3(0.028,0.044,0.072),uv.y*0.65+uv.x*0.35);
  float bgMask=smoothstep(R*0.992,R*1.008,r);
  vec2 starUv=(uv-0.5)*vec2(aspect,1.0)+m*0.012*(1.0-step(0.5,preview));
  col+=(starLayer(starUv,13.0,1.4,t)*0.75+starLayer(starUv+vec2(0.31,-0.17),24.0,5.8,t)*0.45)*bgMask;

  // Orbital sunrise direction coming sharply over the upper-left horizon limb
  // so right-bottom shows rich midnight continents with twinkling golden city lights!
  vec3 sunDir=normalize(vec3(-0.78,0.62,0.06));
  vec2 sunLimb=normalize(vec2(-0.56,0.74))*R;
  float dSun=length(p-sunLimb);

  // Layered Rayleigh scattering atmosphere outside the planet limb
  float distOut=max(r-R,0.0);
  float limbSunDot=clamp(dot(normalize(p),normalize(sunLimb)),0.0,1.0);
  float atmoThin=exp(-distOut*58.0);
  float atmoMid=exp(-distOut*16.5)*0.72;
  float atmoWide=exp(-distOut*5.0)*0.22;
  vec3 atmoColor=mix(vec3(0.10,0.46,0.92),vec3(0.56,0.88,1.0),pow(limbSunDot,1.5));
  col+=atmoColor*(atmoThin*1.25+atmoMid+atmoWide)*(0.36+0.82*pow(limbSunDot,1.3))*intensity;

  // Orbital sunrise solar flare cresting the horizon
  float sunCore=exp(-dSun*20.0)*1.45;
  float sunBloom=exp(-dSun*6.0)*0.58;
  float sunStreak=exp(-abs(p.y-sunLimb.y)*28.0)*exp(-abs(p.x-sunLimb.x)*4.2)*0.30;
  col+=(vec3(1.0,0.95,0.82)*sunCore+vec3(1.0,0.66,0.30)*sunBloom+vec3(0.75,0.90,1.0)*sunStreak)*bgMask*intensity;

  if(r<R){
   float z=sqrt(max(0.0,R*R-r*r));
   vec3 n=normalize(vec3(p.x,p.y,z));
   // Slow orbital rotation
   float spin=t*0.012;
   float lon=atan(n.x,n.z)+spin+0.55;
   float lat=asin(clamp(n.y,-1.0,1.0));
   vec2 sp=vec2(lon*2.35,lat*2.85);

   // Crisp high-frequency continents & coastlines via domain-warped FBM
   vec2 warp=vec2(fbm3(sp*1.5+vec2(2.4,-1.3)),fbm3(sp*1.5+vec2(-3.1,4.2)))*0.58;
   float h=fbm(sp*1.75+warp);
   float coast=fbm(sp*6.8-warp*1.5);
   float landMask=smoothstep(0.475,0.525,h+coast*0.13);

   vec3 deepSea=vec3(0.008,0.030,0.088);
   vec3 shallowSea=vec3(0.022,0.115,0.260);
   vec3 ocean=mix(deepSea,shallowSea,smoothstep(0.30,0.50,h));
   vec3 forest=vec3(0.045,0.105,0.095);
   vec3 steppe=vec3(0.170,0.185,0.140);
   vec3 desert=vec3(0.320,0.255,0.175);
   vec3 land=mix(forest,steppe,smoothstep(0.52,0.68,h));
   land=mix(land,desert,smoothstep(0.68,0.86,h)*smoothstep(0.55,0.08,abs(lat)));
   vec3 surface=mix(ocean,land,landMask);

   // Crisp layered swirling atmospheric clouds
   vec2 cUv=vec2((lon+t*0.007)*2.9,lat*3.5);
   vec2 cWarp=vec2(fbm3(cUv*1.6+vec2(4.1,1.9)),fbm3(cUv*1.6+vec2(-2.2,5.3)))*0.85;
   float cl=fbm(cUv*2.0+cWarp)+fbm3(cUv*6.2-cWarp)*0.22;
   float cloudMask=smoothstep(0.56,0.84,cl)*0.88;
   float cloudShadow=smoothstep(0.58,0.85,fbm((cUv+vec2(0.025,-0.02))*2.0+cWarp))*0.38;

   float ndl=dot(n,sunDir);
   float day=smoothstep(-0.12,0.32,ndl);
   float twilight=exp(-pow((ndl+0.02)/0.13,2.0));

   // Day-side shading with ocean specular & twilight rim
   vec3 halfV=normalize(sunDir+vec3(0.0,0.0,1.0));
   float oceanSpec=pow(max(dot(n,halfV),0.0),42.0)*(1.0-landMask)*(1.0-cloudMask)*day*0.56;
   vec3 litSurf=surface*(1.0-cloudShadow)*(0.06+0.98*max(ndl,0.0))+vec3(0.75,0.92,1.0)*oceanSpec;
   vec3 litCloud=mix(vec3(0.05,0.10,0.19),vec3(0.92,0.96,1.0),day)+vec3(1.0,0.60,0.28)*twilight*0.36;
   vec3 dayMix=mix(litSurf,litCloud,cloudMask);

   // Rich twinkling golden night-side city light webs on dark continents (matching 01-New-Tab.png!)
   float nightMask=smoothstep(0.14,-0.18,ndl);
   float urbanRegion=smoothstep(0.46,0.74,fbm3(sp*4.4+vec2(1.1,-2.2)));
   float roads=pow(smoothstep(0.50,0.84,fbm3(sp*16.0+warp*3.5)),2.2);
   float hubs=pow(smoothstep(0.58,0.90,noise(sp*36.0+warp*4.0)),2.6);
   float sparks=pow(smoothstep(0.66,0.94,noise(sp*72.0)),2.8);
   float lights=(roads*0.55+hubs*1.25+sparks*1.85)*urbanRegion*landMask*(1.0-cloudMask*0.72)*nightMask;
   vec3 cityCol=mix(vec3(1.0,0.62,0.18),vec3(1.0,0.90,0.62),clamp(hubs+sparks,0.0,1.0))*lights*3.2;

   vec3 nightBase=mix(surface*0.032,vec3(0.022,0.044,0.086),cloudMask*0.42)+cityCol;
   vec3 sphere=mix(nightBase,dayMix,day);

   // Crisp Rayleigh atmospheric rim glow across the curved limb
   float fres=pow(1.0-max(n.z,0.0),3.4);
   vec3 limbTint=mix(vec3(0.20,0.64,1.0),vec3(0.82,0.96,1.0),pow(limbSunDot,1.8));
   sphere+=limbTint*fres*(0.30+1.05*day)*1.32;
   sphere+=vec3(1.0,0.72,0.36)*exp(-dSun*10.5)*fres*1.25;

   float edge=smoothstep(R,R-0.005,r);
   col=mix(col,sphere,edge);
  }
  return col;
 }

 // ===== WORLD 1: MARS — Relief Canyons, Normal-Bump Lighting & Dusty Horizon =====
 vec3 renderMars(vec2 uv,float aspect,float t,vec2 m,float intensity,float preview){
  bool narrow=(aspect<1.12 && preview<0.5);
  vec2 c=preview>1.5?vec2(0.62,-0.55)
        :preview>0.5?vec2(0.84,-0.68)
        :narrow?vec2(0.68,-0.56)
        :vec2(0.98,-0.38);
  c+=m*vec2(0.012,0.009)*(1.0-step(0.5,preview));
  float R=preview>1.5?1.12:preview>0.5?1.28:narrow?0.94:1.10;
  vec2 p=(uv-c)*vec2(aspect,1.0);
  float r=length(p);

  vec3 col=mix(vec3(0.020,0.018,0.025),vec3(0.036,0.026,0.032),uv.y*0.6+uv.x*0.4);
  float bgMask=smoothstep(R*0.992,R*1.008,r);
  vec2 starUv=(uv-0.5)*vec2(aspect,1.0)+m*0.010*(1.0-step(0.5,preview));
  col+=(starLayer(starUv,13.0,2.3,t)*0.7+starLayer(starUv+vec2(0.21,-0.33),24.0,6.4,t)*0.4)*bgMask;

  vec3 sunDir=normalize(vec3(-0.62,0.52,0.34));
  float distOut=max(r-R,0.0);
  float limbSun=clamp(dot(normalize(p),normalize(vec2(-0.58,0.68))),0.0,1.0);
  col+=vec3(0.92,0.46,0.28)*(exp(-distOut*36.0)*0.95+exp(-distOut*11.0)*0.42+exp(-distOut*4.0)*0.15)*(0.30+0.80*limbSun)*intensity;

  if(r<R){
   float z=sqrt(max(0.0,R*R-r*r));
   vec3 n=normalize(vec3(p.x,p.y,z));
   float lon=atan(n.x,n.z)+t*0.012+0.35;
   float lat=asin(clamp(n.y,-1.0,1.0));
   vec2 sp=vec2(lon*2.2,lat*2.5);

   // Relief heightfield + finite-difference normal perturbation for canyons & ridges
   float eps=0.015;
   float h0=fbm(sp*1.75)+fbm3(sp*4.6)*0.32;
   float hx=fbm((sp+vec2(eps,0.0))*1.75)+fbm3((sp+vec2(eps,0.0))*4.6)*0.32;
   float hy=fbm((sp+vec2(0.0,eps))*1.75)+fbm3((sp+vec2(0.0,eps))*4.6)*0.32;
   vec3 bumpN=normalize(n+vec3((h0-hx)*3.6,(h0-hy)*3.6,0.0));

   float canyon=smoothstep(0.44,0.58,abs(fbm3(sp*2.1)-0.5)*2.0);
   vec3 darkBasalt=vec3(0.22,0.085,0.055);
   vec3 rustOchre=vec3(0.68,0.29,0.16);
   vec3 dustSand=vec3(0.86,0.49,0.30);
   vec3 rock=mix(darkBasalt,rustOchre,smoothstep(0.32,0.78,h0));
   rock=mix(rock,dustSand,smoothstep(0.68,1.02,h0)*0.65);
   rock*=mix(0.72,1.08,canyon);

   float ndl=dot(bumpN,sunDir);
   float day=smoothstep(-0.18,0.55,ndl);
   vec3 sphere=rock*(0.06+1.02*day);

   // Dusty salmon atmosphere Fresnel haze
   float fres=pow(1.0-max(n.z,0.0),2.9);
   sphere+=vec3(0.95,0.54,0.36)*fres*(0.24+0.80*day)*1.05;
   float edge=smoothstep(R,R-0.0055,r);
   col=mix(col,sphere,edge);
  }
  return col;
 }

 // ===== WORLD 2: SATURN — Banded Gas Giant & Diagonal Translucent Rings =====
 vec3 renderSaturn(vec2 uv,float aspect,float t,vec2 m,float intensity,float preview){
  bool narrow=(aspect<1.12 && preview<0.5);
  vec2 c=preview>1.5?vec2(0.72,0.56)
        :preview>0.5?vec2(0.78,0.50)
        :narrow?vec2(0.68,0.24)
        :vec2(0.80,0.44);
  c+=m*vec2(0.014,0.010)*(1.0-step(0.5,preview));
  float R=preview>1.5?0.44:preview>0.5?0.42:narrow?0.34:0.42;
  vec2 p=(uv-c)*vec2(aspect,1.0);

  vec3 col=mix(vec3(0.018,0.022,0.036),vec3(0.030,0.036,0.054),uv.y*0.6);
  vec2 starUv=(uv-0.5)*vec2(aspect,1.0)+m*0.012*(1.0-step(0.5,preview));
  col+=starLayer(starUv,13.0,3.7,t)*0.75+starLayer(starUv+vec2(0.19,-0.22),25.0,8.1,t)*0.45;

  // 3D tilted coordinate frame for Saturn & diagonal ring plane
  float tiltZ=-0.38; // diagonal slant matching 02-Personalization.png
  float cz=cos(tiltZ),sz=sin(tiltZ);
  vec2 pr=mat2(cz,-sz,sz,cz)*p;

  // Ray-plane intersection for rings tilted toward viewer
  float ringTilt=0.32;
  vec2 rp=vec2(pr.x,pr.y/ringTilt);
  float rr=length(rp);
  float rInner=R*1.28,rOuter=R*2.42;
  bool inRing=(rr>rInner && rr<rOuter);
  bool frontRing=(pr.y<0.0);

  vec3 sunDir=normalize(vec3(-0.68,0.34,0.65));

  // Ring shading function (concentric bands + Cassini division + planet shadow)
  vec3 ringCol=vec3(0.0);
  float ringAlpha=0.0;
  if(inRing){
   float rn=(rr-rInner)/(rOuter-rInner);
   float bands=0.58+0.26*sin(rn*46.0+t*0.05)+0.16*sin(rn*118.0);
   float cassini=1.0-smoothstep(0.012,0.045,abs(rn-0.63))*0.0;
   float cassiniGap=smoothstep(0.018,0.048,abs(rn-0.63));
   float enckeGap=smoothstep(0.008,0.022,abs(rn-0.86));
   float fadeIn=smoothstep(0.0,0.07,rn);
   float fadeOut=smoothstep(1.0,0.88,rn);
   float density=bands*mix(0.12,1.0,cassiniGap)*mix(0.35,1.0,enckeGap)*fadeIn*fadeOut;
   // Planet shadow cast on back-right ring quadrant
   float shadowCast=smoothstep(-0.08,0.22,rp.x+R*0.25);
   float ringShadow=mix(1.0,0.16,step(0.0,rp.y)*shadowCast*smoothstep(R*1.85,R*1.15,abs(rp.x)));
   ringCol=mix(vec3(0.55,0.48,0.38),vec3(0.88,0.80,0.66),bands)*ringShadow*(0.85+0.2*intensity);
   ringAlpha=clamp(density*0.86,0.0,0.92);
  }

  // Draw back half of rings behind Saturn
  if(inRing && !frontRing){
   col=mix(col,ringCol,ringAlpha);
  }

  // Draw Saturn sphere
  float r=length(pr);
  float atmo=exp(-max(r-R,0.0)*22.0)*0.32;
  col+=vec3(0.86,0.74,0.52)*atmo*intensity;
  if(r<R){
   float z=sqrt(max(0.0,R*R-r*r));
   vec3 n=normalize(vec3(pr.x,pr.y,z));
   float lat=n.y;
   float turb=fbm3(vec2(atan(n.x,n.z)*2.0+t*0.02,lat*9.0))*0.08;
   float b1=sin((lat+turb)*20.0)*0.5+0.5;
   float b2=sin((lat*34.0-turb*12.0))*0.5+0.5;
   vec3 cream=vec3(0.92,0.83,0.66);
   vec3 ochre=vec3(0.72,0.58,0.40);
   vec3 pole=vec3(0.42,0.40,0.38);
   vec3 surf=mix(ochre,cream,b1*0.72+b2*0.28);
   surf=mix(surf,pole,smoothstep(0.68,0.95,abs(lat)));
   // Subtle ring shadow band across Saturn's equator
   float eqShadow=1.0-exp(-pow((lat+0.12)/0.075,2.0))*0.28;
   float ndl=dot(n,sunDir);
   float day=smoothstep(-0.18,0.48,ndl);
   vec3 sphere=surf*eqShadow*(0.06+0.98*day);
   float fres=pow(1.0-max(n.z,0.0),3.0);
   sphere+=vec3(0.92,0.82,0.62)*fres*(0.15+0.55*day)*0.6;
   col=mix(col,sphere,smoothstep(R,R-0.005,r));
  }

  // Draw front half of rings in front of Saturn
  if(inRing && frontRing){
   col=mix(col,ringCol,ringAlpha);
  }
  return col;
 }

 // ===== WORLD 3: ECLIPSE — Obsidian Disk, Thin Solar Corona & Diamond Flare =====
 vec3 renderEclipse(vec2 uv,float aspect,float t,vec2 m,float intensity,float preview){
  bool narrow=(aspect<1.12 && preview<0.5);
  vec2 c=preview>1.5?vec2(0.50,0.50)
        :preview>0.5?vec2(0.76,0.50)
        :narrow?vec2(0.54,0.28)
        :vec2(0.74,0.48);
  c+=m*vec2(0.012,0.009)*(1.0-step(0.5,preview));
  float R=preview>1.5?0.27:preview>0.5?0.26:narrow?0.20:0.25;
  vec2 p=(uv-c)*vec2(aspect,1.0);
  float r=length(p);

  vec3 col=mix(vec3(0.016,0.018,0.026),vec3(0.028,0.026,0.032),uv.y*0.5);
  vec2 starUv=(uv-0.5)*vec2(aspect,1.0)+m*0.010*(1.0-step(0.5,preview));
  float outMask=smoothstep(R*0.98,R*1.02,r);
  col+=(starLayer(starUv,14.0,4.5,t)*0.65+starLayer(starUv+vec2(-0.18,0.24),26.0,9.2,t)*0.35)*outMask;

  float ang=atan(p.y,p.x);
  float distOut=max(r-R,0.0);
  float rays=0.72+0.42*fbm3(vec2(cos(ang)*3.0,sin(ang)*3.0)+vec2(distOut*3.2-t*0.08,t*0.04));
  float innerRing=exp(-distOut*58.0)*1.85;
  float midCorona=exp(-distOut*12.5)*0.82*rays;
  float outerHalo=exp(-distOut*4.2)*0.28*rays;

  // Diamond-ring flare on the upper-right limb matching 02-Personalization.png
  vec2 flarePos=normalize(vec2(0.84,0.48))*R;
  float dFlare=length(p-flarePos);
  float diamond=exp(-dFlare*26.0)*2.0+exp(-dFlare*7.5)*0.72;
  float flareCross=exp(-abs(p.y-flarePos.y)*42.0)*exp(-abs(p.x-flarePos.x)*5.5)*0.45
                  +exp(-abs(p.x-flarePos.x)*42.0)*exp(-abs(p.y-flarePos.y)*5.5)*0.32;

  vec3 coronaCol=vec3(1.0,0.92,0.74)*innerRing
                +vec3(0.96,0.60,0.24)*midCorona
                +vec3(0.62,0.32,0.12)*outerHalo
                +vec3(1.0,0.96,0.86)*diamond
                +vec3(1.0,0.82,0.52)*flareCross;
  col+=coronaCol*intensity;

  // Deep obsidian lunar disk
  float diskMask=smoothstep(R+0.004,R-0.004,r);
  col=mix(col,vec3(0.012,0.014,0.020),diskMask);
  return col;
 }

 // ===== WORLD 4: SINGULARITY (Gargantua Glacial Black Hole) =====
 vec3 renderSingularity(vec2 uv,float aspect,float t,vec2 m,float boost,float intensity,float preview){
  vec2 c=preview>1.5?vec2(0.50,0.50):preview>0.5?vec2(0.76,0.50):(aspect<1.12?vec2(0.50,0.32):vec2(0.73,0.50));
  c+=m*vec2(0.014,0.010)*(1.0-step(0.5,preview));
  vec2 p=(uv-c)*vec2(aspect,1.0);
  float r=length(p);
  vec3 col=mix(vec3(0.020,0.032,0.055),vec3(0.026,0.042,0.072),uv.y);
  float Rs=preview>1.5?0.175:0.155;
  float spinT=t*(0.24+boost*0.14);
  float deflect=1.0-(Rs*Rs*1.32)/(r*r+0.008);
  vec2 lensedP=p*max(deflect,0.18)+m*0.02;
  float horizonMask=smoothstep(Rs*0.96,Rs*1.08,r);
  vec3 stars=starLayer(lensedP,14.0,1.0,t)*0.85+starLayer(lensedP+vec2(0.31,-0.17),26.0,5.3,t)*0.55;
  col+=stars*horizonMask*(0.75+0.35*intensity);

  float ang=-0.22;
  vec2 rp=mat2(cos(ang),-sin(ang),sin(ang),cos(ang))*p;
  float doppler=0.82+0.38*smoothstep(0.35,-0.32,rp.x);
  vec2 warpP=vec2(rp.x,rp.y*0.96);
  float wr=length(warpP);
  float bandTop=exp(-pow((wr-Rs*1.17)/(0.070*intensity),2.0))*smoothstep(-0.04,0.09,rp.y);
  float bandBot=exp(-pow((wr-Rs*1.12)/(0.054*intensity),2.0))*smoothstep(0.04,-0.09,rp.y)*0.78;
  float haloAng=atan(rp.y,rp.x)-spinT*0.55;
  float haloFlow=fbm3(vec2(cos(haloAng)*2.2,sin(haloAng)*2.2)+vec2(log(max(wr,0.02))*3.2,-spinT*0.25));
  float haloStreaks=0.58+0.68*haloFlow;
  vec3 iceCore=vec3(0.93,0.98,1.00),iceMid=vec3(0.66,0.87,0.96),iceDeep=vec3(0.24,0.52,0.72);
  vec3 lensedArcs=mix(iceMid,iceCore,bandTop)*bandTop*haloStreaks*1.28*doppler
                 +mix(iceDeep,iceMid,bandBot)*bandBot*haloStreaks*0.95*doppler;

  vec2 diskP=vec2(rp.x,rp.y*4.5);
  float dr=length(diskP);
  float diskRing=smoothstep(Rs*0.86,Rs*1.28,dr)*exp(-pow(max(dr-Rs*1.26,0.0)/0.38,1.32));
  float diskThin=exp(-pow(rp.y/(0.020+0.036*smoothstep(Rs,0.68,abs(rp.x))),2.0));
  float spiralA=atan(diskP.y,diskP.x)+dr*6.5-spinT*1.1;
  float diskTex=fbm3(vec2(cos(spiralA)*2.4,sin(spiralA)*2.4)+vec2(dr*5.2,-spinT*0.35));
  float fineRings=0.65+0.35*sin(dr*42.0-spinT*3.0+diskTex*4.5);
  float diskFilaments=(0.45+0.80*diskTex)*fineRings;
  float frontPass=smoothstep(0.08,-0.06,rp.y)*smoothstep(Rs*0.65,Rs*1.05,abs(rp.x)+0.22);
  vec3 diskCol=mix(mix(iceDeep,iceMid,smoothstep(0.18,0.62,diskTex)),iceCore,smoothstep(0.55,0.92,diskRing*diskFilaments)*0.82);
  vec3 diskLight=diskCol*diskRing*diskThin*diskFilaments*1.58*doppler*intensity;

  float shadow=smoothstep(Rs*0.95,Rs*1.02,r);
  col+=lensedArcs*intensity;
  col*=mix(0.012,1.0,shadow);
  float photonRing=exp(-pow((r-Rs*1.015)/0.0075,2.0));
  float photonHalo=exp(-pow((r-Rs*1.03)/0.030,2.0))*0.40;
  col+=(iceCore*photonRing*1.32+iceMid*photonHalo)*doppler*(0.85+0.25*boost);
  col+=diskLight*(0.35+0.65*frontPass)*smoothstep(Rs*0.72,Rs*1.02,r+frontPass*0.18);
  return col;
 }

 void main(){
  vec2 uv=v_uv;
  float aspect=u_res.x/max(u_res.y,1.0);
  vec3 col=vec3(0.024,0.036,0.058);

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
   // Sun
   vec2 c=u_preview>0.5?vec2(0.75,0.50):vec2(0.76,0.46);
   vec2 p=(uv-c)*vec2(aspect,1.0);
   float r=length(p),R=0.28;
   col=vec3(0.022,0.020,0.030);
   float ang=atan(p.y,p.x);
   float cn=fbm3(vec2(cos(ang)*2.5,sin(ang)*2.5)+vec2(r*4.0-u_time*0.2,u_time*0.1));
   col+=vec3(1.0,0.56,0.16)*exp(-max(r-R,0.0)*7.5)*(0.65+0.55*cn)*1.1*u_intensity;
   if(r<R){
    float z=sqrt(max(0.0,R*R-r*r));
    vec3 n=normalize(vec3(p.x,p.y,z));
    vec2 sp=vec2(atan(n.x,n.z)*2.5+u_time*0.03,asin(clamp(n.y,-1.0,1.0))*2.8);
    float hot=clamp(fbm3(sp*2.2)*0.7+fbm3(sp*4.8-u_time*0.08)*0.5,0.0,1.0);
    vec3 sc=mix(vec3(0.78,0.20,0.04),vec3(1.0,0.60,0.15),hot);
    sc=mix(sc,vec3(1.0,0.95,0.75),smoothstep(0.55,0.92,hot)*pow(max(n.z,0.0),0.45));
    col=mix(col,sc,smoothstep(R,R-0.006,r));
   }
  }else if(u_mode<6.5){
   // Frozen Space
   vec2 sp=(uv-0.5)*vec2(aspect,1.0)+u_mouse*0.02;
   float mist=fbm3(sp*1.9+vec2(u_time*0.02,-u_time*0.012));
   col=vec3(0.020,0.034,0.056)+mix(vec3(0.04,0.09,0.16),vec3(0.35,0.62,0.82),smoothstep(0.32,0.88,mist))*0.34*u_intensity;
   col+=starLayer(sp,16.0,2.1,u_time)*0.65;
  }else{
   // Deep Space
   vec2 sp=(uv-0.5)*vec2(aspect,1.0)+u_mouse*0.015;
   float neb=fbm3(sp*2.1+vec2(u_time*0.008,0.0));
   col=vec3(0.018,0.028,0.048)+mix(vec3(0.03,0.06,0.11),vec3(0.18,0.36,0.52),smoothstep(0.38,0.88,neb))*0.24*u_intensity;
   col+=starLayer(sp,12.0,3.1,u_time)*0.90+starLayer(sp+vec2(0.19,-0.27),22.0,7.7,u_time)*0.60;
  }

  if(u_preview<0.5){
   vec2 sp=(uv-0.5)*vec2(aspect,1.0);
   col+=seasonParticles(sp*0.82,u_season,u_time,u_intensity);
   // Subtle left-side dark contrast safeguard so clock, search and tiles always stay crisp
   float leftScrim=smoothstep(0.62,0.05,uv.x)*0.22;
   col*=(1.0-leftScrim);
  }else if(u_preview<1.5){
   // Hero banner subtle left darkening for crisp title & button legibility
   float leftScrim=smoothstep(0.55,0.02,uv.x)*0.48;
   col*=(1.0-leftScrim);
  }

  col=col/(vec3(1.0)+col*0.36);
  col=pow(max(col,0.0),vec3(0.95));
  gl_FragColor=vec4(col,1.0);
 }`

 const modeMap={earth:0,mars:1,saturn:2,eclipse:3,singularity:4,sun:5,frozen:6,deep:7}
 const seasonMap={off:0,winter:1,spring:2,summer:3,autumn:4}

 function createGlPipeline(targetCanvas){
  const g=targetCanvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:true,powerPreference:'low-power'})
   ||targetCanvas.getContext('webgl',{alpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:true,powerPreference:'low-power'})
  if(!g)return null
  const compile=(type,src)=>{
   const s=g.createShader(type);g.shaderSource(s,src);g.compileShader(s)
   if(!g.getShaderParameter(s,g.COMPILE_STATUS)){g.deleteShader(s);return null}
   return s
  }
  const vs=compile(g.VERTEX_SHADER,VS),fs=compile(g.FRAGMENT_SHADER,FS)
  if(!vs||!fs)return null
  const p=g.createProgram();g.attachShader(p,vs);g.attachShader(p,fs);g.linkProgram(p)
  if(!g.getProgramParameter(p,g.LINK_STATUS)){g.deleteProgram(p);return null}
  g.useProgram(p)
  const buf=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,buf)
  g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),g.STATIC_DRAW)
  const loc=g.getAttribLocation(p,'a_pos')
  g.enableVertexAttribArray(loc);g.vertexAttribPointer(loc,2,g.FLOAT,false,0,0)
  return {
   gl:g,prog:p,
   uRes:g.getUniformLocation(p,'u_res'),
   uTime:g.getUniformLocation(p,'u_time'),
   uMouse:g.getUniformLocation(p,'u_mouse'),
   uBoost:g.getUniformLocation(p,'u_boost'),
   uMode:g.getUniformLocation(p,'u_mode'),
   uSeason:g.getUniformLocation(p,'u_season'),
   uInt:g.getUniformLocation(p,'u_intensity'),
   uPreview:g.getUniformLocation(p,'u_preview')
  }
 }

 const mainPipe=createGlPipeline(canvas)
 const ctx2d=!mainPipe?canvas.getContext('2d'):null

 // Reusable offscreen WebGL renderer for Personalization hero & scene thumbnails
 let thumbPipe=null,thumbCanvas=null
 function renderWorldSnapshot(targetCanvas,mode,previewType,tSec){
  const w=targetCanvas.width||320,h=targetCanvas.height||180
  if(mode==='minimal'){
   const c2=targetCanvas.getContext('2d')
   if(c2){c2.fillStyle='#080D15';c2.fillRect(0,0,w,h)}
   return
  }
  if(!thumbCanvas){
   thumbCanvas=document.createElement('canvas')
   thumbCanvas.width=640;thumbCanvas.height=360
   thumbPipe=createGlPipeline(thumbCanvas)
  }
  const c2=targetCanvas.getContext('2d')
  if(!c2)return
  if(thumbPipe){
   const g=thumbPipe.gl
   if(thumbCanvas.width!==w||thumbCanvas.height!==h){
    thumbCanvas.width=w;thumbCanvas.height=h
    g.viewport(0,0,w,h)
   }
   g.useProgram(thumbPipe.prog)
   g.uniform2f(thumbPipe.uRes,w,h)
   g.uniform1f(thumbPipe.uTime,tSec||0)
   g.uniform2f(thumbPipe.uMouse,0,0)
   g.uniform1f(thumbPipe.uBoost,0)
   g.uniform1f(thumbPipe.uMode,modeMap[mode]??0)
   g.uniform1f(thumbPipe.uSeason,0)
   g.uniform1f(thumbPipe.uInt,1.0)
   g.uniform1f(thumbPipe.uPreview,previewType??2.0)
   g.drawArrays(g.TRIANGLE_STRIP,0,4)
   c2.clearRect(0,0,w,h)
   c2.drawImage(thumbCanvas,0,0,w,h)
  }else{
   const gr=c2.createLinearGradient(0,0,w,h)
   gr.addColorStop(0,'#0A111B');gr.addColorStop(1,'#182B42')
   c2.fillStyle=gr;c2.fillRect(0,0,w,h)
  }
 }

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
   if(mainPipe)mainPipe.gl.viewport(0,0,w,h)
  }
 }
 resize()
 window.addEventListener('resize',()=>{resize();drawOnce()})

 let raf=0,startTs=performance.now(),lastTime=0,lastDrawTs=0
 function intVal(){return cfg.intensity==='eco'?0.78:(cfg.intensity==='high'?1.20:1.0)}
 function minFrameMs(){return cfg.intensity==='eco'?50:(cfg.intensity==='high'?16:28)}
 function hasCustomBg(){
  const bi=document.body&&document.body.style.backgroundImage
  return !!(bi&&bi.includes('data:image'))
 }
 function drawFrame(tSec){
  if(cfg.mode==='minimal'||hasCustomBg()||document.documentElement.classList.contains('kr-cc-open')){
   canvas.style.display='none'
   return
  }
  canvas.style.display='block'
  if(mainPipe){
   const g=mainPipe.gl
   g.useProgram(mainPipe.prog)
   g.uniform2f(mainPipe.uRes,canvas.width,canvas.height)
   g.uniform1f(mainPipe.uTime,tSec)
   g.uniform2f(mainPipe.uMouse,mx,my)
   g.uniform1f(mainPipe.uBoost,boost)
   g.uniform1f(mainPipe.uMode,modeMap[cfg.mode]??0)
   g.uniform1f(mainPipe.uSeason,seasonMap[effectiveSeason()]??0)
   g.uniform1f(mainPipe.uInt,intVal())
   g.uniform1f(mainPipe.uPreview,0.0)
   g.drawArrays(g.TRIANGLE_STRIP,0,4)
  }else if(ctx2d){
   const w=canvas.width,h=canvas.height
   const g=ctx2d.createRadialGradient(w*0.82,h*0.78,w*0.04,w*0.82,h*0.78,Math.max(w,h)*0.75)
   g.addColorStop(0,'#1D3C5E');g.addColorStop(0.4,'#0C1624');g.addColorStop(1,'#070B12')
   ctx2d.fillStyle=g;ctx2d.fillRect(0,0,w,h)
  }
 }
 function drawOnce(){resize();drawFrame(lastTime)}
 function loop(now){
  raf=0
  if(document.hidden||cfg.mode==='minimal'||hasCustomBg()||document.documentElement.classList.contains('kr-cc-open'))return
  const reduced=cfg.noAnim||document.documentElement.classList.contains('kr-reduced')
  if(!reduced && now-lastDrawTs<minFrameMs()){
   raf=requestAnimationFrame(loop)
   return
  }
  lastDrawTs=now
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
  if(cfg.mode==='minimal'||hasCustomBg()||document.documentElement.classList.contains('kr-cc-open')){
   canvas.style.display='none';return
  }
  canvas.style.display='block'
  const reduced=cfg.noAnim||document.documentElement.classList.contains('kr-reduced')
  if(reduced||document.hidden){drawFrame(lastTime);return}
  raf=requestAnimationFrame(loop)
 }
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){if(raf){cancelAnimationFrame(raf);raf=0}}
  else syncLoop()
 })
 // Observe custom body background changes (when user sets/clears custom wallpaper)
 new MutationObserver(()=>syncLoop()).observe(document.body,{attributes:true,attributeFilter:['style']})
 syncLoop()

 window.krAtmosphere={
  ACCENTS,
  get:()=>({...cfg,paused:!!cfg.noAnim,activeSeason:effectiveSeason()}),
  getSeason:()=>detectCalendarSeason(),
  renderPreview:renderWorldSnapshot,
  set:(patch)=>{
   if(patch.mode&&VALID_MODES.includes(patch.mode))cfg.mode=patch.mode
   if(patch.season&&VALID_SEASONS.includes(patch.season))cfg.season=patch.season
   if(patch.intensity&&['eco','balanced','high'].includes(patch.intensity))cfg.intensity=patch.intensity
   if(typeof patch.noAnim==='boolean')cfg.noAnim=patch.noAnim
   if(patch.accent&&ACCENTS.some(a=>a.hex===patch.accent))cfg.accent=patch.accent
   if(Number.isFinite(patch.opacity))cfg.opacity=Math.max(15,Math.min(100,Math.round(patch.opacity)))
   if(typeof patch.compact==='boolean')cfg.compact=patch.compact
   saveCfg();syncLoop()
  },
  setMode:(mode)=>window.krAtmosphere.set({mode}),
  setSeason:(season)=>window.krAtmosphere.set({season}),
  setPaused:(paused)=>window.krAtmosphere.set({noAnim:!!paused}),
  setAccent:(accent)=>window.krAtmosphere.set({accent}),
  setOpacity:(opacity)=>window.krAtmosphere.set({opacity}),
  setCompact:(compact)=>window.krAtmosphere.set({compact}),
  sync:syncLoop
 }
 window.krSetAtmosphere=(mode,intensity,season)=>{
  window.krAtmosphere.set({mode,intensity,season})
 }

 // Quick Worlds Modal (#krAtmoDlg) with live procedural previews
 const dlg=document.createElement('dialog')
 dlg.id='krAtmoDlg'
 const form=document.createElement('form');form.method='dialog'
 const h2=document.createElement('h2');h2.textContent=t('Космические миры · Orbital Glass','Cosmic Worlds · Orbital Glass')
 const sub=document.createElement('p');sub.className='kr-atmo-sub'
 sub.textContent=t('Выбери орбитальную сцену или открой Персонализацию для настройки акцента и прозрачности.','Choose an orbital scene or open Personalization for accent and opacity.')
 const grid=document.createElement('div');grid.className='kr-atmo-grid'
 const modes=[
  ['earth',t('Земля','Earth'),t('Рассвет с орбиты и ночные огни','Orbital sunrise & city lights')],
  ['mars',t('Марс','Mars'),t('Рельеф и пыльная атмосфера','Canyon relief & dusty horizon')],
  ['saturn',t('Сатурн','Saturn'),t('Диагональ колец и тень планеты','Diagonal translucent rings')],
  ['eclipse',t('Затмение','Eclipse'),t('Тонкая солнечная корона','Thin solar corona & flare')],
  ['singularity',t('Сингулярность','Singularity'),t('Чёрная дыра и линзирование','Black hole & lensing')],
  ['sun',t('Солнце','Sun'),t('Солнечная корона','Solar plasma corona')],
  ['frozen',t('Морозный космос','Frozen Space'),t('Холодное сияние','Glacial aurora')],
  ['deep',t('Глубокий космос','Deep Space'),t('Спокойное звёздное поле','Calm starfield')],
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
   renderWorldSnapshot(c.canvas,c.id,2.0,1.2)
  }
  animCb.checked=!cfg.noAnim
 }
 window.krOpenAtmosphere=()=>{paintAtmo();dlg.showModal()}
 const atmoBtn=document.getElementById('krAtmoOpen')
 if(atmoBtn)atmoBtn.onclick=window.krOpenAtmosphere
})()
