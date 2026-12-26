// KRbrowser Singularity Design — WebGL Cosmic Worlds & Live Seasonal Engine
// Worlds: 'singularity' (Black Hole) | 'earth' | 'mars' | 'sun' | 'frozen' | 'deep' | 'minimal'
// Seasons: 'auto' (real calendar date) | 'winter' | 'spring' | 'summer' | 'autumn' | 'off'
// Intensity: 'eco' | 'balanced' | 'high'
// Automatically pauses when hidden (0% background CPU/GPU).
;(()=>{
 if(location.hash==='#kr-vpn-popup'){
  document.documentElement.classList.add('kr-vpn-popup')
  return
 }
 if(document.getElementById('krCryoCanvas'))return
 const isEn=document.documentElement.lang==='en'
 const t=(ru,en)=>isEn?en:ru

 const STORE_KEY='kr-singularity-atmo-v2'
 const VALID_MODES=['singularity','earth','mars','sun','frozen','deep','minimal']
 const VALID_SEASONS=['auto','winter','spring','summer','autumn','off']

 function detectCalendarSeason(){
  const m=new Date().getMonth() // 0..11
  if(m===11||m<=1)return 'winter'
  if(m>=2&&m<=4)return 'spring'
  if(m>=5&&m<=7)return 'summer'
  return 'autumn'
 }
 function loadCfg(){
  try{
   const o=JSON.parse(localStorage.getItem(STORE_KEY)||localStorage.getItem('kr-singularity-atmo-v1')||'{}')
   return {
    mode:VALID_MODES.includes(o.mode)?o.mode:'singularity',
    season:VALID_SEASONS.includes(o.season)?o.season:'auto',
    intensity:['eco','balanced','high'].includes(o.intensity)?o.intensity:'balanced',
    noAnim:!!o.noAnim
   }
  }catch{return {mode:'singularity',season:'auto',intensity:'balanced',noAnim:false}}
 }
 let cfg=loadCfg()
 function effectiveSeason(){
  return cfg.season==='auto'?detectCalendarSeason():cfg.season
 }
 function saveCfg(){
  try{localStorage.setItem(STORE_KEY,JSON.stringify(cfg))}catch{}
  document.documentElement.dataset.krAtmo=cfg.mode
  document.documentElement.dataset.krSeason=effectiveSeason()
  document.documentElement.classList.toggle('kr-no-anim',cfg.noAnim||cfg.mode==='minimal')
 }
 saveCfg()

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

 const FS=`
 precision highp float;
 varying vec2 v_uv;
 uniform vec2 u_res;
 uniform float u_time;
 uniform vec2 u_mouse;
 uniform float u_boost;
 uniform float u_mode;      // 0=singularity, 1=earth, 2=mars, 3=sun, 4=frozen, 5=deep
 uniform float u_season;    // 0=off, 1=winter, 2=spring, 3=summer, 4=autumn
 uniform float u_intensity; // 0.72=eco, 1.0=balanced, 1.25=high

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

 vec3 starLayer(vec2 uv,float scale,float seed,float t){
  vec2 gv=fract(uv*scale)-0.5;
  vec2 id=floor(uv*scale);
  float n=hash21(id+seed);
  if(n<0.86)return vec3(0.0);
  vec2 offs=vec2(hash21(id+seed+11.3),hash21(id+seed+27.9))-0.5;
  float d=length(gv-offs*0.65);
  float size=mix(0.025,0.085,fract(n*91.7));
  float m=smoothstep(size,0.0,d);
  float tw=0.65+0.35*sin(t*(0.9+fract(n*17.3)*2.0)+n*62.8);
  vec3 col=mix(vec3(0.66,0.87,0.98),vec3(0.92,0.96,1.0),fract(n*43.1));
  return col*m*m*tw*1.15;
 }

 // Seasonal particle overlay: 1=Winter snow, 2=Spring petals, 3=Summer fireflies, 4=Autumn embers/leaves
 vec3 seasonParticles(vec2 p,float season,float t,float intensity){
  if(season<0.5)return vec3(0.0);
  vec3 acc=vec3(0.0);
  for(int layer=0;layer<2;layer++){
   float fl=float(layer);
   float scale=mix(5.2,9.8,fl);
   float spd=mix(0.075,0.042,fl);
   vec2 q=p*scale;
   if(season<1.5){
    // Winter: gentle diagonal snowfall
    q.y+=t*spd*1.25;
    q.x+=sin(q.y*0.55+t*0.38+fl*3.0)*0.38+t*spd*0.22;
   }else if(season<2.5){
    // Spring: drifting sakura petals with gentle horizontal breeze
    q.y+=t*spd*0.75;
    q.x-=t*spd*0.65+sin(q.y*0.8+t*0.5+fl*2.0)*0.45;
   }else if(season<3.5){
    // Summer: floating warm fireflies rising softly
    q.y-=t*spd*0.48+sin(q.x*0.6+t*0.3)*0.22;
    q.x+=cos(q.y*0.5+t*0.4+fl*4.0)*0.35;
   }else{
    // Autumn: slowly falling amber/copper leaves
    q.y+=t*spd*0.95;
    q.x+=sin(q.y*0.75+t*0.42+fl*5.0)*0.55-t*spd*0.30;
   }
   vec2 gv=fract(q)-0.5;
   vec2 id=floor(q);
   float n=hash21(id+fl*19.3+season*7.1);
   if(n<0.79)continue;
   vec2 offs=vec2(hash21(id+3.1),hash21(id+8.7))-0.5;
   vec2 dp=gv-offs*0.56;
   float d=length(dp);
   if(season<1.5){
    // Winter snow bokeh
    float rad=mix(0.038,0.115,fract(n*57.3));
    float m=smoothstep(rad,rad*0.14,d);
    vec3 c=mix(vec3(0.55,0.82,0.97),vec3(0.93,0.98,1.0),fract(n*19.7));
    acc+=c*m*mix(0.22,0.52,fract(n*31.3))*(1.0-fl*0.32);
   }else if(season<2.5){
    // Spring elongated petals
    float a=n*6.28+t*0.8;
    vec2 rp=mat2(cos(a),-sin(a),sin(a),cos(a))*dp;
    float ed=length(vec2(rp.x*1.85,rp.y*0.95));
    float rad=mix(0.05,0.11,fract(n*41.1));
    float m=smoothstep(rad,rad*0.2,ed);
    vec3 c=mix(vec3(0.98,0.72,0.84),vec3(1.0,0.91,0.95),fract(n*23.3));
    acc+=c*m*mix(0.20,0.46,fract(n*13.7))*(1.0-fl*0.3);
   }else if(season<3.5){
    // Summer glowing fireflies
    float pulse=0.45+0.55*sin(t*(1.8+fract(n*11.0)*2.2)+n*50.0);
    float rad=mix(0.055,0.13,fract(n*37.7));
    float m=smoothstep(rad,0.0,d);
    vec3 c=mix(vec3(0.95,0.84,0.46),vec3(0.65,0.95,0.85),fract(n*29.1));
    acc+=c*m*m*pulse*0.62*(1.0-fl*0.3);
   }else{
    // Autumn drifting golden-amber leaves
    float a=n*6.28+sin(t*0.9+n*12.0)*0.9;
    vec2 rp=mat2(cos(a),-sin(a),sin(a),cos(a))*dp;
    float ed=length(vec2(rp.x*1.6,rp.y*0.9));
    float rad=mix(0.055,0.115,fract(n*47.3));
    float m=smoothstep(rad,rad*0.18,ed);
    vec3 c=mix(vec3(0.92,0.46,0.18),vec3(0.98,0.74,0.32),fract(n*17.9));
    acc+=c*m*mix(0.22,0.48,fract(n*33.1))*(1.0-fl*0.3);
   }
  }
  return acc*intensity;
 }

 // Shared 3D sphere shading helper for Earth, Mars & Sun
 vec3 renderPlanet(vec2 p,float R,float mode,float t,float intensity){
  float r=length(p);
  vec3 res=vec3(0.0);
  vec3 lightDir=normalize(vec3(-0.62,0.35,0.70));

  if(mode<1.5){
   // ===== EARTH =====
   // Outer atmospheric Rayleigh glow
   float atmoGlow=exp(-max(r-R,0.0)*14.0)*smoothstep(R*1.55,R*0.98,r);
   res+=vec3(0.32,0.68,0.98)*atmoGlow*0.72*intensity;
   if(r<R){
    float z=sqrt(max(0.0,R*R-r*r));
    vec3 n=normalize(vec3(p.x,p.y,z));
    float lon=atan(n.x,n.z)+t*0.045;
    float lat=asin(clamp(n.y,-1.0,1.0));
    vec2 sp=vec2(cos(lon)*2.0,sin(lon)*2.0)+vec2(lat*2.1,0.0);
    float cont=fbm(sp*1.35+vec2(1.4,-0.8));
    float detail=fbm(sp*3.4-vec2(2.1,1.1));
    float landMask=smoothstep(0.49,0.56,cont+detail*0.12);
    float polar=smoothstep(0.76,0.90,abs(n.y)+cont*0.12);

    vec3 ocean=mix(vec3(0.025,0.11,0.26),vec3(0.05,0.22,0.44),detail);
    vec3 land=mix(vec3(0.09,0.26,0.17),vec3(0.28,0.34,0.22),smoothstep(0.55,0.78,cont));
    land=mix(land,vec3(0.84,0.91,0.97),polar);
    vec3 surf=mix(ocean,land,landMask);

    // Moving clouds layer
    float clLon=lon+t*0.018;
    float clouds=fbm(vec2(cos(clLon)*2.6,sin(clLon)*2.6)+vec2(lat*3.0,3.7));
    float cloudMask=smoothstep(0.53,0.76,clouds)*0.78;
    surf=mix(surf,vec3(0.90,0.95,1.0),cloudMask);

    float ndl=dot(n,lightDir);
    float day=smoothstep(-0.12,0.45,ndl);
    // Specular ocean glint
    vec3 h=normalize(lightDir+vec3(0.0,0.0,1.0));
    float spec=pow(max(dot(n,h),0.0),28.0)*(1.0-landMask)*(1.0-cloudMask)*day*0.45;
    // Warm golden city lights on night side continents
    float cities=smoothstep(0.68,0.82,fbm(sp*8.5))*landMask*(1.0-cloudMask)*smoothstep(0.05,-0.25,ndl);
    vec3 nightCol=surf*0.06+vec3(1.0,0.78,0.42)*cities*0.85;
    vec3 dayCol=surf*(0.24+0.88*max(ndl,0.0))+vec3(0.75,0.90,1.0)*spec;
    vec3 sphere=mix(nightCol,dayCol,day);
    // Fresnel atmospheric rim
    float fres=pow(1.0-max(n.z,0.0),3.0);
    sphere+=vec3(0.42,0.78,1.0)*fres*(0.35+0.65*day)*1.15;
    float edge=smoothstep(R,R-0.005,r);
    res=mix(res,sphere,edge);
   }
  }else if(mode<2.5){
   // ===== MARS =====
   float atmoGlow=exp(-max(r-R,0.0)*15.0)*smoothstep(R*1.45,R*0.98,r);
   res+=vec3(0.88,0.42,0.24)*atmoGlow*0.52*intensity;
   if(r<R){
    float z=sqrt(max(0.0,R*R-r*r));
    vec3 n=normalize(vec3(p.x,p.y,z));
    float lon=atan(n.x,n.z)+t*0.038;
    float lat=asin(clamp(n.y,-1.0,1.0));
    vec2 sp=vec2(cos(lon)*2.2,sin(lon)*2.2)+vec2(lat*2.4,0.5);
    float terrain=fbm(sp*1.7);
    float craters=fbm(sp*4.8+vec2(4.2,-2.3));
    float polar=smoothstep(0.83,0.93,abs(n.y)+terrain*0.08);

    vec3 rusty=mix(vec3(0.32,0.11,0.06),vec3(0.76,0.34,0.18),terrain);
    rusty=mix(rusty,vec3(0.90,0.52,0.30),smoothstep(0.55,0.85,craters)*0.55);
    rusty=mix(rusty,vec3(0.92,0.90,0.92),polar);

    float ndl=dot(n,lightDir);
    float day=smoothstep(-0.15,0.55,ndl);
    vec3 sphere=rusty*(0.08+0.95*day);
    float fres=pow(1.0-max(n.z,0.0),2.8);
    sphere+=vec3(0.95,0.52,0.34)*fres*(0.28+0.72*day)*0.85;
    float edge=smoothstep(R,R-0.005,r);
    res=mix(res,sphere,edge);
   }
  }else{
   // ===== SUN =====
   float ang=atan(p.y,p.x);
   float coronaNoise=fbm(vec2(cos(ang)*2.5,sin(ang)*2.5)+vec2(r*4.0-t*0.25,t*0.12));
   float corona=exp(-max(r-R,0.0)*7.5)*(0.65+0.55*coronaNoise);
   float outerCorona=exp(-max(r-R,0.0)*2.8)*0.26;
   res+=vec3(1.0,0.56,0.16)*corona*1.1*intensity+vec3(0.95,0.34,0.08)*outerCorona*intensity;
   if(r<R){
    float z=sqrt(max(0.0,R*R-r*r));
    vec3 n=normalize(vec3(p.x,p.y,z));
    float lon=atan(n.x,n.z)+t*0.03;
    float lat=asin(clamp(n.y,-1.0,1.0));
    vec2 sp=vec2(cos(lon)*2.8,sin(lon)*2.8)+vec2(lat*3.0,t*0.08);
    float gran=fbm(sp*2.2+vec2(t*0.06,-t*0.04));
    float flare=fbm(sp*5.0-vec2(t*0.12,t*0.09));
    float hot=clamp(gran*0.7+flare*0.5,0.0,1.0);
    // Limb darkening (authentic solar physics)
    float limb=pow(max(n.z,0.0),0.42);
    vec3 col=mix(vec3(0.75,0.18,0.03),vec3(1.0,0.56,0.12),hot);
    col=mix(col,vec3(1.0,0.94,0.72),smoothstep(0.55,0.92,hot)*limb);
    // Soft darkening in center so clock stays cleanly legible
    col*=mix(0.62,1.0,smoothstep(0.0,R*0.85,r));
    float edge=smoothstep(R,R-0.006,r);
    res=mix(res,col*(0.85+0.25*intensity),edge);
   }
  }
  return res;
 }

 void main(){
  vec2 uv=v_uv;
  float aspect=u_res.x/max(u_res.y,1.0);
  vec3 bgTop=vec3(0.024,0.039,0.068);
  vec3 bgBot=vec3(0.020,0.032,0.055);
  vec3 col=mix(bgBot,bgTop,uv.y);

  vec2 center=vec2(0.5,0.635)+u_mouse*vec2(0.014,0.010);
  vec2 p=(uv-center)*vec2(aspect,1.0);
  float r=length(p);

  if(u_mode<0.5){
   // ===== MODE 0: SINGULARITY (Gargantua Glacial Black Hole) =====
   float Rs=0.148;
   float spinT=u_time*(0.24+u_boost*0.14);
   float deflect=1.0-(Rs*Rs*1.32)/(r*r+0.008);
   vec2 lensedP=p*max(deflect,0.18)+u_mouse*0.022;
   float horizonMask=smoothstep(Rs*0.96,Rs*1.08,r);
   vec3 stars=starLayer(lensedP,14.0,1.0,u_time)*0.85+starLayer(lensedP+vec2(0.31,-0.17),26.0,5.3,u_time)*0.55;
   float neb=fbm(lensedP*2.4+vec2(u_time*0.012,-u_time*0.008));
   vec3 nebCol=mix(vec3(0.03,0.07,0.13),vec3(0.14,0.34,0.48),smoothstep(0.35,0.85,neb));
   col+=nebCol*0.26*exp(-r*1.1)*u_intensity+stars*horizonMask*(0.75+0.35*u_intensity);

   float ang=-0.22;
   vec2 rp=mat2(cos(ang),-sin(ang),sin(ang),cos(ang))*p;
   float doppler=0.82+0.38*smoothstep(0.35,-0.32,rp.x);
   vec2 warpP=vec2(rp.x,rp.y*0.96);
   float wr=length(warpP);
   float bandTop=exp(-pow((wr-Rs*1.17)/(0.072*u_intensity),2.0))*smoothstep(-0.04,0.09,rp.y);
   float bandBot=exp(-pow((wr-Rs*1.12)/(0.056*u_intensity),2.0))*smoothstep(0.04,-0.09,rp.y)*0.78;
   float haloAng=atan(rp.y,rp.x)-spinT*0.55;
   float haloFlow=fbm(vec2(cos(haloAng)*2.2,sin(haloAng)*2.2)+vec2(log(max(wr,0.02))*3.2,-spinT*0.25));
   float haloStreaks=0.58+0.68*haloFlow;
   float outerLensing=exp(-pow((wr-Rs*1.38)/0.21,2.0))*(0.35+0.65*haloFlow)*0.55;
   vec3 iceCore=vec3(0.93,0.98,1.00),iceMid=vec3(0.66,0.87,0.96),iceDeep=vec3(0.24,0.52,0.72);
   vec3 lensedArcs=mix(iceMid,iceCore,bandTop)*bandTop*haloStreaks*1.28*doppler
                  +mix(iceDeep,iceMid,bandBot)*bandBot*haloStreaks*0.95*doppler
                  +iceDeep*outerLensing*doppler;

   vec2 diskP=vec2(rp.x,rp.y*4.5);
   float dr=length(diskP);
   float diskRing=smoothstep(Rs*0.86,Rs*1.28,dr)*exp(-pow(max(dr-Rs*1.26,0.0)/0.38,1.32));
   float diskThin=exp(-pow(rp.y/(0.020+0.036*smoothstep(Rs,0.68,abs(rp.x))),2.0));
   float spiralA=atan(diskP.y,diskP.x)+dr*6.5-spinT*1.1;
   float diskTex=fbm(vec2(cos(spiralA)*2.4,sin(spiralA)*2.4)+vec2(dr*5.2,-spinT*0.35));
   float fineRings=0.65+0.35*sin(dr*42.0-spinT*3.0+diskTex*4.5);
   float diskFilaments=(0.45+0.80*diskTex)*fineRings;
   float frontPass=smoothstep(0.08,-0.06,rp.y)*smoothstep(Rs*0.65,Rs*1.05,abs(rp.x)+0.22);
   vec3 diskCol=mix(mix(iceDeep,iceMid,smoothstep(0.18,0.62,diskTex)),iceCore,smoothstep(0.55,0.92,diskRing*diskFilaments)*0.82);
   vec3 diskLight=diskCol*diskRing*diskThin*diskFilaments*1.58*doppler*u_intensity;

   float shadow=smoothstep(Rs*0.95,Rs*1.02,r);
   col+=lensedArcs*u_intensity;
   col*=mix(0.012,1.0,shadow);
   float photonRing=exp(-pow((r-Rs*1.015)/0.0075,2.0));
   float photonHalo=exp(-pow((r-Rs*1.03)/0.030,2.0))*0.40;
   col+=(iceCore*photonRing*1.32+iceMid*photonHalo)*doppler*(0.85+0.25*u_boost);
   col+=diskLight*(0.35+0.65*frontPass)*smoothstep(Rs*0.72,Rs*1.02,r+frontPass*0.18);

  }else if(u_mode<3.5){
   // ===== MODES 1,2,3: EARTH / MARS / SUN =====
   vec2 sp=p+u_mouse*0.018;
   float R=0.175;
   float bgMask=smoothstep(R*0.95,R*1.05,r);
   col+=(starLayer(sp,14.0,1.7,u_time)*0.85+starLayer(sp+vec2(0.24,-0.19),26.0,6.1,u_time)*0.55)*bgMask;
   col+=renderPlanet(p,R,u_mode,u_time,u_intensity);

  }else if(u_mode<4.5){
   // ===== MODE 4: FROZEN SPACE =====
   vec2 sp=p+u_mouse*0.025;
   float mist=fbm(sp*1.9+vec2(u_time*0.02,-u_time*0.012));
   vec3 aurora=mix(vec3(0.04,0.09,0.16),vec3(0.35,0.62,0.78),smoothstep(0.32,0.88,mist));
   col+=aurora*0.32*exp(-length(sp-vec2(0.0,0.12))*1.15)*u_intensity;
   col+=starLayer(sp,16.0,2.1,u_time)*0.65;

  }else{
   // ===== MODE 5: DEEP SPACE =====
   vec2 sp=p+u_mouse*0.015;
   float neb=fbm(sp*2.1+vec2(u_time*0.008,0.0));
   vec3 nebC=mix(vec3(0.03,0.06,0.11),vec3(0.18,0.36,0.52),smoothstep(0.38,0.88,neb));
   col+=nebC*0.24*u_intensity+starLayer(sp,12.0,3.1,u_time)*0.90+starLayer(sp+vec2(0.19,-0.27),22.0,7.7,u_time)*0.60;
  }

  // Live seasonal atmosphere layer (Winter snow / Spring petals / Summer fireflies / Autumn leaves)
  col+=seasonParticles(p*0.82,u_season,u_time,u_intensity);

  float vig=smoothstep(1.38,0.22,length((uv-0.5)*vec2(aspect*0.85,1.0)));
  col*=mix(0.68,1.0,vig);
  col=col/(vec3(1.0)+col*0.42);
  col=pow(max(col,0.0),vec3(0.96));
  gl_FragColor=vec4(col,1.0);
 }`

 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'low-power'})
  ||canvas.getContext('webgl',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'low-power'})
 let prog=null,uRes,uTime,uMouse,uBoost,uMode,uSeason,uInt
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
   uSeason=gl.getUniformLocation(prog,'u_season')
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

 let raf=0,startTs=performance.now(),lastTime=0,lastDrawTs=0
 const modeMap={singularity:0,earth:1,mars:2,sun:3,frozen:4,deep:5}
 const seasonMap={off:0,winter:1,spring:2,summer:3,autumn:4}
 function intVal(){return cfg.intensity==='eco'?0.72:(cfg.intensity==='high'?1.25:1.0)}
 function minFrameMs(){return cfg.intensity==='eco'?50:(cfg.intensity==='high'?16:28)}
 function drawFrame(tSec){
  if(cfg.mode==='minimal'||document.documentElement.classList.contains('kr-cc-open')){
   canvas.style.display='none'
   return
  }
  canvas.style.display='block'
  if(gl&&prog){
   gl.uniform2f(uRes,canvas.width,canvas.height)
   gl.uniform1f(uTime,tSec)
   gl.uniform2f(uMouse,mx,my)
   gl.uniform1f(uBoost,boost)
   gl.uniform1f(uMode,modeMap[cfg.mode]??0)
   gl.uniform1f(uSeason,seasonMap[effectiveSeason()]??0)
   gl.uniform1f(uInt,intVal())
   gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
  }else if(ctx2d){
   const w=canvas.width,h=canvas.height
   const g=ctx2d.createRadialGradient(w*0.5,h*0.36,w*0.03,w*0.5,h*0.36,Math.max(w,h)*0.75)
   g.addColorStop(0,'#14202D');g.addColorStop(0.35,'#0D1520');g.addColorStop(1,'#070B12')
   ctx2d.fillStyle=g;ctx2d.fillRect(0,0,w,h)
  }
 }
 function drawOnce(){resize();drawFrame(lastTime)}
 function loop(now){
  raf=0
  if(document.hidden||cfg.mode==='minimal'||document.documentElement.classList.contains('kr-cc-open'))return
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
  if(cfg.mode==='minimal'||document.documentElement.classList.contains('kr-cc-open')){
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
 syncLoop()

 // Expose clean API for Control Center & tests
 window.krAtmosphere={
  get:()=>({...cfg,paused:!!cfg.noAnim,activeSeason:effectiveSeason()}),
  getSeason:()=>detectCalendarSeason(),
  set:(patch)=>{
   if(patch.mode&&VALID_MODES.includes(patch.mode))cfg.mode=patch.mode
   if(patch.season&&VALID_SEASONS.includes(patch.season))cfg.season=patch.season
   if(patch.intensity&&['eco','balanced','high'].includes(patch.intensity))cfg.intensity=patch.intensity
   if(typeof patch.noAnim==='boolean')cfg.noAnim=patch.noAnim
   saveCfg();syncLoop()
  },
  setMode:(mode)=>window.krAtmosphere.set({mode}),
  setSeason:(season)=>window.krAtmosphere.set({season}),
  setPaused:(paused)=>window.krAtmosphere.set({noAnim:!!paused}),
  sync:syncLoop
 }
 window.krSetAtmosphere=(mode,intensity,season)=>{
  window.krAtmosphere.set({mode,intensity,season})
 }

 // Quick Atmosphere & Planets Modal (#krAtmoDlg)
 const dlg=document.createElement('dialog')
 dlg.id='krAtmoDlg'
 const form=document.createElement('form');form.method='dialog'
 const h2=document.createElement('h2');h2.textContent=t('Космическая тема и сезон','Cosmic World & Season')
 const sub=document.createElement('p');sub.className='kr-atmo-sub'
 sub.textContent=t('Выбери планету или атмосферу, а сезонные эффекты подстроятся под текущую дату.','Choose a cosmic world; seasonal particles adapt to the calendar date.')
 const grid=document.createElement('div');grid.className='kr-atmo-grid'
 const modes=[
  ['singularity',t('Singularity','Singularity'),t('Чёрная дыра и гравитационное линзирование','Black hole & gravitational lensing')],
  ['earth',t('Земля','Earth'),t('Вращающаяся Земля, облака и ночные огни','Rotating Earth, clouds & city lights')],
  ['mars',t('Марс','Mars'),t('Красная планета, каньоны и полярные шапки','Red planet, canyons & ice caps')],
  ['sun',t('Солнце','Sun'),t('Солнечная корона и живая плазма','Solar corona & living plasma')],
  ['frozen',t('Frozen Space','Frozen Space'),t('Холодный космос и ледяное сияние','Cold deep space & glacial aurora')],
  ['deep',t('Deep Space','Deep Space'),t('Спокойное звёздное пространство','Calm layered starfield')],
  ['minimal',t('Minimal','Minimal'),t('Статичный #070B12, 0% GPU','Static #070B12, 0% GPU')]
 ]
 const modeCards=[]
 for(const [id,title,desc] of modes){
  const b=document.createElement('button');b.type='button';b.className='kr-atmo-card';b.dataset.mode=id
  const st=document.createElement('strong');st.textContent=title
  const sm=document.createElement('small');sm.textContent=desc
  b.append(st,sm)
  b.onclick=()=>{window.krAtmosphere.set({mode:id});paintAtmo()}
  grid.appendChild(b);modeCards.push(b)
 }

 const seaWrap=document.createElement('div');seaWrap.className='kr-atmo-row'
 const seaLbl=document.createElement('span');seaLbl.textContent=t('Сезонный эффект','Seasonal effect')
 const seaBtns=document.createElement('div');seaBtns.className='kr-seg'
 const seaSegs=[]
 const sNames={winter:t('Зима','Winter'),spring:t('Весна','Spring'),summer:t('Лето','Summer'),autumn:t('Осень','Autumn')}
 for(const [id,label] of [
  ['auto',t('Авто','Auto')+' ('+sNames[detectCalendarSeason()]+')'],
  ['winter',t('❄ Зима','❄ Winter')],
  ['spring',t('🌸 Весна','🌸 Spring')],
  ['summer',t('✨ Лето','✨ Summer')],
  ['autumn',t('🍂 Осень','🍂 Autumn')],
  ['off',t('Выкл','Off')]
 ]){
  const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.season=id
  b.onclick=()=>{window.krAtmosphere.set({season:id});paintAtmo()}
  seaBtns.appendChild(b);seaSegs.push(b)
 }
 seaWrap.append(seaLbl,seaBtns)

 const intWrap=document.createElement('div');intWrap.className='kr-atmo-row'
 const intLbl=document.createElement('span');intLbl.textContent=t('Интенсивность','Intensity')
 const intBtns=document.createElement('div');intBtns.className='kr-seg'
 const segs=[]
 for(const [id,label] of [['eco',t('Эко','Eco')],['balanced',t('Баланс','Balanced')],['high',t('Максимум','High')]]){
  const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.int=id
  b.onclick=()=>{window.krAtmosphere.set({intensity:id});paintAtmo()}
  intBtns.appendChild(b);segs.push(b)
 }
 intWrap.append(intLbl,intBtns)

 const animLbl=document.createElement('label');animLbl.className='kr-atmo-check'
 const animCb=document.createElement('input');animCb.type='checkbox'
 const animTxt=document.createElement('span');animTxt.textContent=t('Отключить анимации (статичный кадр)','Disable animations (static frame)')
 animCb.onchange=()=>{window.krAtmosphere.set({noAnim:animCb.checked});paintAtmo()}
 animLbl.append(animCb,animTxt)

 const foot=document.createElement('footer');foot.className='row'
 const doneBtn=document.createElement('button');doneBtn.type='button';doneBtn.className='primary'
 doneBtn.textContent=t('Готово','Done');doneBtn.onclick=()=>dlg.close()
 foot.appendChild(doneBtn)

 form.append(h2,sub,grid,seaWrap,intWrap,animLbl,foot)
 dlg.appendChild(form)
 document.body.appendChild(dlg)

 function paintAtmo(){
  for(const c of modeCards)c.classList.toggle('active',c.dataset.mode===cfg.mode)
  for(const s of seaSegs)s.classList.toggle('active',s.dataset.season===cfg.season)
  for(const s of segs)s.classList.toggle('active',s.dataset.int===cfg.intensity)
  animCb.checked=cfg.noAnim
 }
 window.krOpenAtmosphere=()=>{paintAtmo();dlg.showModal()}
 const atmoBtn=document.getElementById('krAtmoOpen')
 if(atmoBtn)atmoBtn.onclick=window.krOpenAtmosphere
})()
