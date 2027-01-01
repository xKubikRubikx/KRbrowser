(action, payload) => {
  const L=(ru,en)=>payload.ru?ru:en;
  const key='__krVoicePanel';
  const prev=globalThis[key];
  if(prev) return prev(action,payload);
  if(action!=='menu') return {cancel:true};

  // Only known public video routes for optional Yandex Cloud voiceover.
  function canonical(href) {
    const u=new URL(href), h=u.hostname.replace(/^(www|m|mobile|music|player)\./,''), p=u.pathname;
    if(u.protocol!=='https:' || u.port || u.username || u.password) return '';
    let m;
    if(['youtube.com','youtube-nocookie.com','youtu.be'].includes(h)) {
      const id=h==='youtu.be'?p.slice(1):p==='/watch'?u.searchParams.get('v'):p.match(/^\/(?:embed|shorts|live)\/([\w-]{11})(?:\/|$)/)?.[1];
      if(id && /^[\w-]{11}$/.test(id))return 'https://youtu.be/'+id;
    }
    if(['vkvideo.ru','vk.com','vk.ru'].includes(h)) {
      m=(u.searchParams.get('z')||p).match(/^\/?clip(-?\d+_\d+)(?:\/|$)/);
      if(m)return 'https://vk.com/clip'+m[1];
      m=(u.searchParams.get('z')||p).match(/^\/?video(-?\d+_\d+)(?:\/|$)/);
      if(m)return 'https://vk.com/video'+m[1];
      if(p==='/video_ext.php' && /^-?\d+$/.test(u.searchParams.get('oid')) && /^\d+$/.test(u.searchParams.get('id')))
        return 'https://vk.com/video'+u.searchParams.get('oid')+'_'+u.searchParams.get('id');
    }
    if(h==='rutube.ru' && (m=p.match(/^\/(?:video|shorts|play\/embed)\/([a-f0-9]{32})\/?$/i)))return 'https://rutube.ru/video/'+m[1]+'/';
    if(h==='dzen.ru' && (m=p.match(/^\/video\/watch\/([a-z0-9_-]+)\/?$/i)))return 'https://dzen.ru/video/watch/'+m[1];
    if(h==='vimeo.com' && (m=p.match(/^\/(?:video\/)?(\d+)\/?$/)))return 'https://vimeo.com/'+m[1];
    if(h==='dailymotion.com' && (m=p.match(/^\/(?:embed\/)?video\/(\w+)/)))return 'https://www.dailymotion.com/video/'+m[1];
    if(h==='twitch.tv' && /^\/[\w-]+\/clip\/[\w-]+\/?$/.test(p))return 'https://www.twitch.tv'+p;
    if(u.hostname==='clips.twitch.tv' && /^\/[\w-]+\/?$/.test(p))return u.origin+p;
    if(h==='twitch.tv' && (m=p.match(/^\/videos\/(\d+)\/?$/)))return 'https://www.twitch.tv/videos/'+m[1];
    if(h==='ted.com' && (m=p.match(/^\/talks\/([\w-]+)\/?$/)))return 'https://www.ted.com/talks/'+m[1];
    if(h==='bilibili.com' && (m=p.match(/^\/video\/(BV[a-zA-Z0-9]+)\/?$/)))return 'https://www.bilibili.com/video/'+m[1];
    if(h==='ok.ru' && (m=p.match(/^\/(?:video|videoembed)\/(\d+)\/?$/)))return 'https://ok.ru/video/'+m[1];
    if(h==='coursera.org' && /^\/learn\/[\w-]+\/lecture\/[\w-]+\/[\w-]+\/?$/.test(p))return 'https://www.coursera.org'+p;
    if(u.hostname==='v.youku.com' && /^\/v_show\/id_[a-zA-Z0-9=_-]+\.html$/.test(p))return u.origin+p;
    if(h==='coub.com' && /^\/view\/[a-z0-9]+\/?$/.test(p))return 'https://coub.com'+p;
    if(h==='archive.org' && /^\/details\/[\w.-]+\/?$/.test(p))return 'https://archive.org'+p;
    if(h==='peertube.tv' && /^\/(?:w|videos\/watch)\/[\w-]+\/?$/.test(p))return 'https://peertube.tv'+p;
    if(h==='facebook.com' && p.replace(/\/$/,'')==='/watch' && /^\d+$/.test(u.searchParams.get('v')))
      return 'https://www.facebook.com/watch/'+u.searchParams.get('v')+'/';
    if(h==='instagram.com' && /^\/(?:reel|reels|p)\/[\w-]+\/?$/.test(p))return 'https://www.instagram.com'+p;
    if(h==='tiktok.com' && (m=p.match(/^\/@([\w.]+)\/video\/(\d+)\/?$/)))return 'https://www.tiktok.com/@'+m[1]+'/video/'+m[2];
    if((h==='twitter.com'||h==='x.com') && (m=p.match(/^\/(\w+)\/status\/(\d+)(?:\/video\/\d+)?\/?$/)))
      return 'https://twitter.com/'+m[1]+'/status/'+m[2];
    if(h==='t.me' && (m=p.match(/^\/(?:s\/)?([a-zA-Z][\w]{3,})\/(\d+)\/?$/)))return 'https://t.me/'+m[1]+'/'+m[2];
    const routes={
      'facebook.com':/^\/(?:[\w.]+\/videos|reel)\/\d+\/?$/,
      'kick.com':/^\/[\w-]+\/(?:videos\/[a-fA-F0-9-]{36}|clips\/[\w-]+)\/?$/,
      'rumble.com':/^\/v[a-z0-9]+-[\w.-]+\.html$/,
      '9gag.com':/^\/gag\/[\w-]+\/?$/,
      'douyin.com':/^\/video\/\d+\/?$/,
      'nicovideo.jp':/^\/watch\/[a-z]{0,2}\d+\/?$/,
      'bilibili.tv':/^\/(?:[a-z]{2}\/)?video\/\d+\/?$/,
      'bitchute.com':/^\/video\/[\w-]+\/?$/,
      'my.mail.ru':/^\/[\w.-]+\/[\w.-]+\/video\/[\w.-]+\/\d+\.html$/,
      'developer.apple.com':/^\/videos\/play\/[\w-]+\/\d+\/?$/,
      'imdb.com':/^\/video\/vi\d+\/?$/,
      'ign.com':/^\/videos\/[\w-]+\/?$/,
      'newgrounds.com':/^\/portal\/view\/\d+\/?$/,
      'egghead.io':/^\/lessons\/[\w-]+\/?$/,
      'jove.com':/^\/v\/\d+\/[\w-]+\/?$/,
      'olympics.com':/^\/[a-z]{2}\/(?:video|videos)\/[\w-]+\/?$/,
      'zdf.de':/^\/video\/[\w-]+(?:\/[\w-]+){1,4}\/?$/,
      'reddit.com':/^\/r\/[\w-]+\/comments\/[a-z0-9]+\/[\w-]+\/?$/,
      'odysee.com':/^\/@[\w.-]+:[a-f0-9]+\/[\w.-]+:[a-f0-9]+\/?$/,
      'streamable.com':/^\/[a-z0-9]{4,12}\/?$/,
      'weibo.com':/^\/\d+\/\w+\/?$/,
      'weverse.io':/^\/[\w-]+\/media\/[\d-]+\/?$/,
      'artstation.com':/^\/artwork\/[\w-]+\/?$/,
      'kickstarter.com':/^\/projects\/[\w-]+\/[\w-]+\/?$/,
      'linkedin.com':/^\/posts\/[\w-]+\/?$/,
    };
    if(Object.hasOwn(routes,h) && routes[h].test(p))return u.origin+p;
    return '';
  }

  const choose=()=>{
    const videos=Array.from(document.querySelectorAll('video')).filter(v=>v.isConnected && v.readyState>=1);
    const area=v=>{const r=v.getBoundingClientRect();return Math.max(0,Math.min(innerWidth,r.right)-Math.max(0,r.left))*Math.max(0,Math.min(innerHeight,r.bottom)-Math.max(0,r.top))};
    return videos.sort((a,b)=>Number(area(b)>0)-Number(area(a)>0)||Number(a.paused)-Number(b.paused)||area(b)-area(a))[0] ||
           document.querySelector('video');
  };
  const ad=()=>!!document.querySelector('#movie_player.ad-showing, #movie_player.ad-interrupting');
  const cloudAvailable=v=>payload.cloud && !!v && Number.isFinite(v.duration) && v.duration>0 && v.duration<=86400 &&
    !ad() && !v.mediaKeys && !document.querySelector('.ytp-live.ytp-time-display, .ytp-live .ytp-live-badge:not([disabled])') && !!canonical(location.href);

  // Parse WebVTT timestamps & text into [{start, end, text}] for Path A pre-synthesis
  function parseVtt(raw){
    const out=[];
    const blocks=String(raw||'').replace(/\r/g,'').split(/\n\n+/);
    const toSec=s=>{
      const p=s.trim().replace(',','.').split(':').map(Number);
      if(p.some(x=>!Number.isFinite(x)))return -1;
      return p.length===3?p[0]*3600+p[1]*60+p[2]:p.length===2?p[0]*60+p[1]:-1;
    };
    for(const b of blocks){
      const lines=b.split('\n').map(l=>l.trim()).filter(Boolean);
      const ti=lines.findIndex(l=>l.includes('-->'));
      if(ti<0)continue;
      const parts=lines[ti].split('-->');
      const st=toSec(parts[0]), en=toSec((parts[1]||'').split(/\s+/)[0]);
      if(st<0||en<=st)continue;
      const txt=lines.slice(ti+1).join(' ').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
      if(txt)out.push({start:Math.round(st*100)/100,end:Math.round(en*100)/100,text:txt});
      if(out.length>=1600)break;
    }
    return out;
  }

  // Same-origin / DOM Path A subtitle extractor (zero external requests!)
  async function extractSubtitles(v){
    if(!v)return null;
    try{
      // 1. Standard HTMLMediaElement.textTracks (HTML5 <track>, HLS WebVTT, local players)
      const tracks=Array.from(v.textTracks||[]).filter(t=>t.kind==='subtitles'||t.kind==='captions');
      const pickTrack=list=>{
        const langScore=t=>{
          const lg=String(t.language||'').toLowerCase();
          if(lg.startsWith('ru'))return 3;
          if(lg.startsWith('en'))return 2;
          return lg?1:1;
        };
        return list.slice().sort((a,b)=>langScore(b)-langScore(a))[0];
      };
      const best=pickTrack(tracks);
      if(best){
        if(best.mode==='disabled')best.mode='hidden';
        if(best.cues && best.cues.length>=2){
          const cues=Array.from(best.cues).slice(0,1600).map(c=>({
            start:Math.round(c.startTime*100)/100,
            end:Math.round(c.endTime*100)/100,
            text:String(c.text||'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim()
          })).filter(c=>c.text && c.end>c.start);
          if(cues.length>=2)return {cues,videoId:location.href};
        }
      }
      // 2. <track src="..."> element on <video> (same-origin or blob:)
      const trackEls=Array.from(v.querySelectorAll('track[src]'));
      if(trackEls.length){
        const pickEl=trackEls.slice().sort((a,b)=>{
          const s=e=>(String(e.srclang||'').toLowerCase().startsWith('ru')?3:String(e.srclang||'').toLowerCase().startsWith('en')?2:1);
          return s(b)-s(a);
        })[0];
        if(pickEl && pickEl.src){
          const u=new URL(pickEl.src,location.href);
          if(u.origin===location.origin || u.protocol==='blob:'){
            const r=await fetch(u.href,{credentials:'same-origin'});
            if(r.ok){
              const cues=parseVtt(await r.text());
              if(cues.length>=2)return {cues,videoId:location.href};
            }
          }
        }
      }
      // 3. YouTube same-origin captionTracks from page script (never leaves youtube.com!)
      const h=location.hostname.replace(/^(www|m)\./,'');
      if((h==='youtube.com'||h==='youtube-nocookie.com') && !document.querySelector('.ytp-live.ytp-time-display')){
        const scripts=Array.from(document.querySelectorAll('script'));
        for(const sc of scripts){
          const txt=sc.textContent||'';
          const idx=txt.indexOf('"captionTracks":');
          if(idx<0)continue;
          const startArr=txt.indexOf('[',idx);
          if(startArr<0)continue;
          let depth=0,endArr=-1,inStr=false,esc=false;
          for(let i=startArr;i<Math.min(txt.length,startArr+60000);i++){
            const ch=txt[i];
            if(inStr){if(esc)esc=false;else if(ch==='\\')esc=true;else if(ch==='"')inStr=false;continue}
            if(ch==='"'){inStr=true;continue}
            if(ch==='[')depth++;else if(ch===']'){depth--;if(depth===0){endArr=i+1;break}}
          }
          if(endArr>startArr){
            const arr=JSON.parse(txt.slice(startArr,endArr));
            if(Array.isArray(arr) && arr.length){
              const score=t=>{
                const lc=String(t.languageCode||'').toLowerCase();
                const auto=t.kind==='asr'?0:1;
                if(lc.startsWith('ru'))return 20+auto;
                if(lc.startsWith('en'))return 10+auto;
                return 0;
              };
              const bestYt=arr.filter(t=>score(t)>0 && t.baseUrl).sort((a,b)=>score(b)-score(a))[0];
              if(bestYt){
                const tu=new URL(bestYt.baseUrl,location.href);
                if(tu.origin===location.origin){
                  tu.searchParams.set('fmt','vtt');
                  const r=await fetch(tu.href,{credentials:'same-origin'});
                  if(r.ok){
                    const cues=parseVtt(await r.text());
                    if(cues.length>=2)return {cues,videoId:location.href};
                  }
                }
              }
            }
          }
          break;
        }
      }
    }catch{}
    return null;
  }

  const initPrefs=payload.voicePrefs||{};
  let engine=['auto','cloud','local'].includes(initPrefs.voiceEngine)?initPrefs.voiceEngine:'auto';
  let gender=initPrefs.voiceGender==='female'?'female':'male';
  let open=false, busy=false, mode=0, audio=null, video=null, original=0, requested='', pending={}, events=null;
  let local=!!payload.local, localVoice=!!payload.localVoice, localState=payload.localState||'off';
  let localStatus=payload.localStatus||'', localPct=Number(payload.localPct||0);
  let localSpeaking=!!payload.localSpeaking, localPath=payload.localPath||'';
  let voiceModelsReady=!!payload.voiceModelsReady, autoCloseAfterDl=false;
  let currentPage='', currentHref=location.href, timer=0, applied=null, error='', lastDuration=0;
  let needDownloadConsent=false, pendingLocalMode='voice', cloudFallbackOffer=false, localPending=false;
  let localVideo=null, localEvents=null, subExtractedHref='', subSent=false, lastTickKey='';

  const host=document.createElement('div');
  host.setAttribute('data-kr-translate','');
  host.style.cssText='all:initial!important;position:fixed!important;inset:14px 14px auto auto!important;z-index:2147483647!important;display:block!important;max-width:calc(100vw - 28px)!important';
  const root=host.attachShadow({mode:'closed'});
  function add(tag,parent,text='',cls=''){
    const e=document.createElement(tag);e.textContent=text;e.className=cls;parent.append(e);return e;
  }
  add('style',root,`
    *{box-sizing:border-box} [hidden]{display:none!important}
    section{--ice:#b1e5ff;width:min(364px,calc(100vw - 28px));max-height:calc(100dvh - 28px);overflow:auto;
      overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#ffffff32 transparent;color:#f2f7ff;
      background:radial-gradient(ellipse at 8% 0%,#31516a66,transparent 67%),linear-gradient(150deg,#171e29f7,#0e1118fa);
      box-shadow:0 18px 52px #0008,inset 0 1px #ffffff1f;border:1px solid #d2edff30;border-radius:22px;
      padding:17px 18px;font:14px/1.45 "Segoe UI",sans-serif;backdrop-filter:blur(24px);color-scheme:dark}
    header,.line,.modes,.seg{display:flex;align-items:center;justify-content:space-between;gap:6px}
    header{font-size:17px;font-weight:600;letter-spacing:-.25px}
    button,select{font:inherit;background:transparent;color:inherit;cursor:pointer;border:0;padding:8px;border-radius:14px}
    button:enabled:hover,select:enabled:hover{background:#ffffff14}
    :is(button,select,input):focus-visible{outline:2px solid var(--ice);outline-offset:2px}
    button:disabled{opacity:.42;cursor:default}
    header button{background:#ffffff09;border:1px solid #ffffff17;border-radius:50%;height:28px;width:28px;display:grid;place-items:center;padding:0}
    .modes{margin:14px 0 12px}
    .modes button{flex:1;display:flex;flex-direction:column;min-width:0;align-items:center;gap:6px;font-size:13px;
      padding:11px 1px 10px;font-weight:500;background:#ffffff08;border:1px solid #ffffff17;box-shadow:inset 0 1px #ffffff06}
    svg{display:block;flex:none;pointer-events:none}
    .modes svg{order:-1;color:var(--ice)}
    .modes [aria-pressed=true],.seg [aria-pressed=true]{background:linear-gradient(145deg,#74cdf82b,#609ccc19);color:#c4eaff;border-color:#9ddaff73}
    .seg{margin:10px 0 0;padding:3px;border-radius:14px;background:#070a106b;border:1px solid #ffffff14;gap:4px}
    .seg button{flex:1;padding:6px 6px;font-size:12px;font-weight:500;border-radius:11px;border:1px solid transparent;color:#bfd0df}
    .seg button[aria-pressed=true]{color:#e6f6ff}
    .row-lbl{margin:11px 2px -5px;font-size:11px;letter-spacing:.02em;color:#8fa6bc;text-transform:uppercase}
    .line{margin-top:11px;padding:4px;border:1px solid #ffffff14;border-radius:15px;background:#070a106b}
    .line span{flex:1;text-align:center;color:#d6e2ed;font-size:13px}
    .line svg{opacity:.6}
    .prog{width:100%;height:5px;border-radius:999px;background:#ffffff18;overflow:hidden;margin-top:10px}
    .prog i{display:block;height:100%;width:0%;background:linear-gradient(90deg,#56b9db,#9ae3ff);transition:width .25s ease}
    p{margin:11px 1px 0;color:#b7c6d6;font-size:13px;line-height:1.45;overflow-wrap:anywhere}
    p.error{color:#ffbfab}
    label{display:block;margin-top:12px;font-size:13px}
    output{float:right;font-variant-numeric:tabular-nums;color:var(--ice)}
    input{display:block;width:100%;accent-color:var(--ice);margin:8px 0 8px;height:6px}
    select{flex:1;min-width:0;max-width:46%;font-size:13px;border-radius:11px;background:#ffffff0d}
    select:disabled{opacity:1;color:#d6e2ed;appearance:none;text-align:center}
    option{background:#171e29;color:white}
    .primary-act{width:100%;margin-top:10px;padding:9px 12px;border-radius:14px;font-weight:600;
      background:linear-gradient(145deg,#7dd4fb,#53aedb);color:#081b2a;border:1px solid #b8e8ff80}
    .primary-act:enabled:hover{background:linear-gradient(145deg,#97dffc,#68bde7)}
    .secondary{color:var(--ice);width:100%;margin-top:10px;background:#ffffff0a;border:1px solid #ffffff14}
    .stop{color:#ffb8ad;background:#ef897809;border-color:#ef897829}
    @media(max-width:360px){section{padding:12px}.modes{gap:4px}.modes button,select,.seg button{font-size:12px}}
  `);
  function icon(parent,path,size=20){
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),line=document.createElementNS(ns,'path');
    for(const [k,v] of Object.entries({width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.7,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':true}))svg.setAttribute(k,v);
    line.setAttribute('d',path);svg.append(line);parent.append(svg);
  }
  const box=add('section',root);box.setAttribute('role','dialog');
  const title=add('header',box,L('Перевод видео','Video translation'));
  const button=(parent,text,fn,cls='')=>{
    const b=add('button',parent,text,cls);b.type='button';
    b.onclick=e=>{if(e.isTrusted)fn()};return b;
  };
  const close=()=>{open=false;host.remove()};
  const dismiss=button(title,'',close);
  dismiss.setAttribute('aria-label',L('Закрыть','Close'));
  icon(dismiss,'M6 6l12 12M18 6L6 18',15);
  box.setAttribute('aria-label',L('Перевод видео','Video translation'));

  // 1. Top 3 modes: ALWAYS available (never restricted to Yandex sites!)
  const tabs=add('div',box,'','modes');
  const modes=[L('Субтитры','Captions'),L('Озвучка','Voice'),L('Вместе','Both')].map((name,i)=>button(tabs,name,()=>{mode=i;error='';needDownloadConsent=false;cloudFallbackOffer=false;start()}));
  icon(modes[0],'M5 4h14q3 0 3 3v10q0 3-3 3H5q-3 0-3-3V7q0-3 3-3ZM6 11h2m4 0h6M6 15h6m4 0h2');
  icon(modes[1],'M3 10v4M7.5 6v12M12 3v18M16.5 7v10M21 10v4');
  icon(modes[2],'M3 9v4m4-8v12m4-14v14m4-10v4m4-3v2M15 16h6M6 21h5m4 0h6');

  // 2. Simple engine selector: Auto / Cloud / On device (zero technical jargon!)
  const engBox=add('div',box);
  add('div',engBox,L('Способ озвучки','Voice engine'),'row-lbl');
  const engSeg=add('div',engBox,'','seg');
  const engBtns=[
    ['auto',L('Авто','Auto')],
    ['cloud',L('Облако','Cloud')],
    ['local',L('На устройстве','On device')],
  ].map(([id,lbl])=>[id,button(engSeg,lbl,()=>{
    if(id==='cloud' && !payload.cloud)return;
    engine=id;error='';needDownloadConsent=false;cloudFallbackOffer=false;
    savePrefs({voiceEngine:engine});
    draw();
  })]);

  // 3. Simple voice gender selector: Male / Female (shown for local voice)
  const genBox=add('div',box);
  add('div',genBox,L('Голос на устройстве','On-device voice'),'row-lbl');
  const genSeg=add('div',genBox,'','seg');
  const genBtns=[
    ['male',L('Мужской','Male')],
    ['female',L('Женский','Female')],
  ].map(([id,lbl])=>[id,button(genSeg,lbl,()=>{
    gender=id;
    savePrefs({voiceGender:gender});
    if(localVoice) pending.localConfig={...(pending.localConfig||{}),voiceGender:gender};
    draw();
  })]);

  // 4. Language line
  const lang=add('div',box,'','line');
  const from=add('select',lang);from.setAttribute('aria-label',L('Язык видео','Source language'));
  for(const [id,ru,en] of [['en','Английский','English'],['de','Немецкий','German'],['fr','Французский','French'],['es','Испанский','Spanish'],['it','Итальянский','Italian'],['zh','Китайский','Chinese'],['ja','Японский','Japanese'],['ko','Корейский','Korean']])
    add('option',from,L(ru,en)).value=id;
  icon(lang,'M4 12h16m-6-6 6 6-6 6',16);add('span',lang,L('Русский','Russian'));
  from.onchange=draw;

  // 5. Status text & optional download progress bar + 1-click consent button
  const info=add('p',box);info.setAttribute('aria-live','polite');
  const prog=add('div',box,'','prog');const progFill=add('i',prog);prog.hidden=true;
  const btnConsent=button(box,'',()=>{
    needDownloadConsent=false;cloudFallbackOffer=false;error='';
    launchLocalVoice(pendingLocalMode,true);
  },'primary-act');
  btnConsent.hidden=true;

  // 6. Sliders (work for BOTH cloud and local voiceover!)
  const mixer=add('div',box);
  function slider(name,value,max,change){
    const label=add('label',mixer,name),out=add('output',label,value+'%'),s=add('input',label);
    s.type='range';s.min=0;s.max=max;s.value=value;s.oninput=()=>{out.value=s.value+'%';change()};return s;
  }
  const initVoiceVol=Number.isFinite(Number(initPrefs.voiceVol))?Number(initPrefs.voiceVol):100;
  const initDuckVol=Number.isFinite(Number(initPrefs.duckVol))?Number(initPrefs.duckVol):15;
  const gain=slider(L('Голос','Voice'),initVoiceVol,150,()=>{
    if(audio)audio.volume=Math.min(1,gain.value/100);
    if(localVoice)pending.localConfig={...(pending.localConfig||{}),voiceVol:gain.value/100};
    savePrefs({voiceVol:Number(gain.value)});
  });
  const duck=slider(L('Оригинал','Original'),initDuckVol,100,()=>{
    if(audio&&!audio.paused)mix(video);
    if(localVoice){
      pending.localConfig={...(pending.localConfig||{}),duckVol:duck.value/100};
      if(localSpeaking && localVideo)mix(localVideo);
    }
    savePrefs({duckVol:Number(duck.value)});
  });

  const settings=button(box,L('Настроить субтитры','Caption settings'),()=>{pending.settings=true;close()},'secondary');
  const stop=button(box,L('Остановить перевод','Stop translation'),()=>{haltAll();close()},'secondary stop');

  function savePrefs(patch){
    pending.savePrefs={...(pending.savePrefs||{}),...patch};
  }

  function willUseLocal(){
    const cOk=cloudAvailable(choose());
    if(engine==='local')return true;
    if(engine==='cloud')return false;
    return !cOk;
  }

  function draw(){
    const cOk=cloudAvailable(choose());
    const effLocal=willUseLocal();
    const anyActive=!!(audio||busy||localVoice||local);
    // All 3 modes are always available except explicit Cloud-only when cloud isn't supported
    const cloudBlocked=(engine==='cloud' && !cOk && !audio && !busy);
    modes[0].disabled=false;
    modes[1].disabled=cloudBlocked;
    modes[2].disabled=cloudBlocked || (!effLocal && from.value!=='en');
    modes[2].title=(!effLocal && from.value!=='en')?L('Вместе доступно для английского','Both requires English'):'';

    modes.forEach((b,i)=>{
      const pressed=(i===0 && local && !audio && !busy && !localVoice) ||
                    (i===1 && (audio||busy||localVoice) && !local) ||
                    (i===2 && (audio||busy||localVoice) && local);
      b.setAttribute('aria-pressed',String(pressed));
    });

    for(const [id,b] of engBtns){
      b.disabled=(id==='cloud' && !payload.cloud) || busy || !!audio || localVoice;
      b.setAttribute('aria-pressed',String(engine===id));
    }
    const showGender=effLocal || localVoice || needDownloadConsent || cloudFallbackOffer;
    genBox.hidden=!showGender;
    for(const [id,b] of genBtns){
      b.setAttribute('aria-pressed',String(gender===id));
    }

    const langEditable=!effLocal && cOk && !busy && !audio && !localVoice;
    from.disabled=!langEditable;
    if(!langEditable)from.value='en';

    const showMixer=!!(audio||busy||localVoice||mode>0);
    mixer.hidden=!showMixer;
    settings.hidden=!local;
    stop.hidden=!anyActive;

    const dlActive=localVoice && localState==='downloading';
    prog.hidden=!dlActive;
    if(dlActive)progFill.style.width=Math.max(4,Math.min(100,localPct))+'%';

    if(needDownloadConsent){
      btnConsent.hidden=false;
      btnConsent.textContent=L('Скачать и включить (~240 МБ)','Download & enable (~240 MB)');
    }else if(cloudFallbackOffer){
      btnConsent.hidden=false;
      btnConsent.textContent=voiceModelsReady
        ? L('Включить локальную озвучку','Use on-device voiceover')
        : L('Скачать локальную озвучку (~240 МБ)','Download on-device voiceover (~240 MB)');
    }else{
      btnConsent.hidden=true;
    }

    info.className=error?'error':'';
    if(error){
      info.textContent=error;
    }else if(needDownloadConsent){
      info.textContent=L(
        'Для локальной озвучки нужно один раз скачать компактный голосовой модуль (~240 МБ). После этого озвучка работает прямо на устройстве.',
        'On-device voiceover needs a one-time ~240 MB voice download. After that it works locally on your device.'
      );
    }else if(dlActive){
      info.textContent=(localStatus||L('Загрузка локальной озвучки…','Downloading local voice…'))+' '+localPct+'%';
    }else if(localVoice){
      if(localState==='starting'){
        info.textContent=localStatus||L('Запуск локальной озвучки…','Starting local voiceover…');
      }else if(localPath==='subtitles'){
        info.textContent=L('Локальная озвучка активна · по субтитрам видео.','On-device voiceover active · using video subtitles.');
      }else{
        info.textContent=L('Локальная озвучка активна · живой поток.','On-device voiceover active · live audio.');
      }
    }else if(busy){
      info.textContent=L('Яндекс готовит озвучку…','Waiting for Yandex…');
    }else if(audio){
      info.textContent=L('Облачная озвучка Яндекса активна.','Yandex cloud voiceover is active.');
    }else if(engine==='local'){
      info.textContent=voiceModelsReady
        ? L('Локальная озвучка готова — работает на любых сайтах, эфирах и локальных файлах.','On-device voiceover ready — works on any site, live stream or local file.')
        : L('Работает на любых сайтах и видеофайлах. При первом включении потребуется загрузка (~240 МБ).','Works on any site or local video. First run requires a one-time ~240 MB download.');
    }else if(engine==='cloud'){
      info.textContent=cOk
        ? L('Для облачной озвучки браузер отправит ссылку на видео в Яндекс.','Cloud voiceover sends this video link to Yandex.')
        : L('Для этого видео облачная озвучка Яндекса недоступна. Можно переключить на «На устройстве».','Yandex cloud voiceover is unavailable here. You can switch to "On device".');
    }else{
      // Auto mode
      info.textContent=cOk
        ? L('Авто: облачная озвучка Яндекса для этого видео, либо на устройстве при недоступности.','Auto: Yandex cloud for this video, or on-device fallback if unavailable.')
        : (voiceModelsReady
            ? L('Авто: для этого видео сработает локальная озвучка прямо на устройстве.','Auto: on-device voiceover will be used for this video.')
            : L('Для этого видео облачная озвучка недоступна — доступна локальная озвучка на устройстве.','Cloud voiceover unavailable here — on-device voiceover is available.'));
    }
  }

  function show(){
    currentPage=canonical(location.href);currentHref=location.href;open=true;
    (document.fullscreenElement||document.documentElement).append(host);
    draw();(audio||busy||localVoice?stop:modes[0]).focus({preventScroll:true});
  }
  box.onkeydown=e=>{e.stopPropagation();if(e.key==='Escape')close()};
  const outside=e=>{if(open && e.isTrusted && !e.composedPath().includes(host))close()};
  document.addEventListener('pointerdown',outside,true);

  function mix(v){
    if(!v || v.paused || ad())return;
    if(applied===null)original=v.volume;
    if(applied!==null && Math.abs(v.volume-applied)>.001)original=v.volume;
    applied=original*duck.value/100;
    v.volume=applied;
  }
  function restore(v){
    const tv=v||video||localVideo;
    if(tv && applied!==null && Math.abs(tv.volume-applied)<.001) tv.volume=original;
    applied=null;
  }

  function detachLocalVideo(){
    localEvents?.abort();localEvents=null;
    if(localVideo){restore(localVideo);localVideo=null}
    subExtractedHref='';subSent=false;lastTickKey='';
  }

  function haltCloud(){
    pending.cancel=true;busy=false;requested='';
    clearInterval(timer);events?.abort();events=null;
    restore(video);
    if(audio){audio.pause();audio.removeAttribute('src');audio.load();audio=null}
    video=null;
  }

  function haltAll(){
    haltCloud();
    detachLocalVideo();
    pending.localStop=true;
    pending.local=false;
    localVoice=false;localPending=false;local=false;
    needDownloadConsent=false;cloudFallbackOffer=false;
  }

  function bindLocalVideo(v){
    detachLocalVideo();
    if(!v)return;
    localVideo=v;
    original=v.volume;
    localEvents=new AbortController();
    const on=(node,name,f)=>node.addEventListener(name,f,{signal:localEvents.signal});
    const pushTick=(seeking=false)=>{
      if(!localVideo||!localVoice)return;
      pending.subTick={
        time:Math.round((localVideo.currentTime||0)*100)/100,
        rate:localVideo.playbackRate||1,
        paused:!!(localVideo.paused||localVideo.ended||ad()),
        seeking:!!seeking
      };
    };
    on(v,'pause',()=>{restore(v);pushTick(false)});
    on(v,'seeking',()=>{restore(v);pending.voiceFlush=true;pushTick(true)});
    on(v,'seeked',()=>{pushTick(false)});
    on(v,'ratechange',()=>{pushTick(false)});
    on(v,'ended',()=>{restore(v);pending.voiceFlush=true;pushTick(false)});
    // Async Path A subtitle extraction (zero delay to start!)
    subExtractedHref=location.href;
    extractSubtitles(v).then(res=>{
      if(res && localVoice && subExtractedHref===location.href && !subSent){
        subSent=true;
        pending.subLoad=res;
      }
    }).catch(()=>{});
  }

  function launchLocalVoice(targetMode, allowDownload){
    haltCloud();
    const v=choose();
    const hasTrack=!!(v && ((v.textTracks && v.textTracks.length>0) || v.querySelector('track[src]')));
    const isYt=/(^|\.)youtube(-nocookie)?\.com$/.test(location.hostname) && !document.querySelector('.ytp-live.ytp-time-display');
    pending.localStart={
      mode:targetMode,
      voiceGender:gender,
      voiceVol:gain.value/100,
      duckVol:duck.value/100,
      useSystemDuck:!v,
      allowDownload:!!allowDownload,
      hasSubtitles:hasTrack || isYt
    };
    localVoice=true;
    localPending=true;
    local=(targetMode==='both');
    needDownloadConsent=false;cloudFallbackOffer=false;error='';
    autoCloseAfterDl=!voiceModelsReady;
    if(v)bindLocalVideo(v);
    if(voiceModelsReady){close()}else{draw()}
  }

  function failCloud(message){
    haltCloud();
    if(engine==='auto'){
      const targetMode=mode===2?'both':'voice';
      if(voiceModelsReady){
        // Automatic fallback to already-installed local GigaEdge voice!
        launchLocalVoice(targetMode,false);
        return;
      }
      // Models not downloaded yet: NEVER auto-download — ask consent cleanly!
      pendingLocalMode=targetMode;
      needDownloadConsent=true;
      error=L('Облачная озвучка Яндекса не сработала. Включить локальную озвучку на устройстве?','Yandex cloud voiceover failed. Enable on-device voiceover instead?');
      show();
      return;
    }
    // Explicit Cloud mode: respect user choice, offer manual fallback button
    pendingLocalMode=mode===2?'both':'voice';
    cloudFallbackOffer=true;
    error=message||L('Облачная озвучка Яндекса недоступна для этого видео.','Yandex cloud voiceover is unavailable for this video.');
    show();
  }

  function start(){
    if(mode===0){
      const onlySubs=local && !audio && !busy && !localVoice;
      haltCloud();detachLocalVideo();
      if(onlySubs){
        pending.localStop=true;pending.local=false;local=false;localVoice=false;
      }else{
        pending.localStart={mode:'subtitles',voiceGender:gender,voiceVol:gain.value/100,duckVol:duck.value/100,useSystemDuck:false,allowDownload:true,hasSubtitles:false};
        local=true;localVoice=false;
      }
      close();return;
    }

    const targetMode=mode===2?'both':'voice';

    // Already running cloud voice -> toggle subtitles only
    if(audio||busy){pending.local=(mode===2);close();return}
    // Already running local voice -> hot-switch voice <-> both
    if(localVoice){
      pending.localConfig={...(pending.localConfig||{}),mode:targetMode};
      local=(mode===2);
      close();return;
    }

    const cOk=cloudAvailable(choose());
    const chooseLocal=(engine==='local') || (engine==='auto' && !cOk);

    if(chooseLocal){
      if(!voiceModelsReady){
        pendingLocalMode=targetMode;
        needDownloadConsent=true;
        draw();
        return;
      }
      launchLocalVoice(targetMode,false);
      return;
    }

    // Cloud mode (or Auto when Yandex cloud is supported)
    if(!cOk){
      failCloud();
      return;
    }
    if(mode===2 && from.value!=='en')return;
    video=choose();original=video.volume;lastDuration=video.duration;
    requested=canonical(location.href);busy=true;error='';
    pending.url=requested;pending.duration=lastDuration;pending.lang=from.value;pending.local=(mode===2);
    draw();
  }

  function attachCloud(url){
    busy=false;
    const a=audio=new Audio();
    a.crossOrigin="anonymous";
    events=new AbortController();
    const on=(node,name,f)=>node.addEventListener(name,f,{signal:events.signal});
    a.volume=Math.min(1,gain.value/100);
    const sync=()=>{
      if(a!==audio)return;
      if(!video.isConnected||requested!==canonical(location.href)){haltCloud();return}
      if(ad()||video.paused||video.ended||video.seeking||video.readyState<3){a.pause();restore(video);return}
      if(a.readyState<1)return;
      if(Number.isFinite(a.duration)&&video.currentTime>=a.duration){restore(video);return}
      if(Math.abs(a.currentTime-video.currentTime)>.26)a.currentTime=video.currentTime;
      if(a.playbackRate!==video.playbackRate)a.playbackRate=video.playbackRate;
      a.muted=video.muted;
      if(a.paused)a.play().catch(e=>{if(a===audio&&e.name!=='AbortError')failCloud(L('Не удалось запустить звук. Запусти видео и повтори.','Start the video and try again.'))});
    };
    for(const name of ['playing','pause','seeked','seeking','waiting','ratechange','ended','volumechange'])on(video,name,sync);
    on(a,'playing',()=>mix(video));on(a,'pause',()=>restore(video));on(a,'waiting',()=>restore(video));on(a,'ended',()=>restore(video));
    on(a,'error',()=>failCloud(L('Не удалось загрузить дорожку Яндекса.','Cannot load the Yandex audio track.')));
    on(a,'canplay',sync);a.src=url;
    timer=setInterval(sync,400);
    close();
  }

  const cleanup=()=>{haltCloud();detachLocalVideo();close();delete globalThis[key];document.removeEventListener('pointerdown',outside,true);window.removeEventListener('pagehide',cleanup);document.removeEventListener('fullscreenchange',full)};
  const full=()=>{if(open)show()};
  document.addEventListener('fullscreenchange',full);
  window.addEventListener('pagehide',cleanup);

  const handle=globalThis[key]=(cmd,data)=>{
    if(data.localState==='error' && (localPending || localVoice)){
      error=data.localStatus||L('Не удалось запустить локальную озвучку.','Failed to start local voiceover.');
    }
    if(data.localVoice || data.localState==='error')localPending=false;
    const effLocalVoice=!!data.localVoice || localPending;
    const changed=(local!==!!data.local)||(localVoice!==effLocalVoice)||
                  (localState!==(data.localState||'off'))||(localPct!==Number(data.localPct||0))||
                  (localPath!==(data.localPath||''))||(voiceModelsReady!==!!data.voiceModelsReady);
    local=!!data.local || (localPending && pendingLocalMode==='both');
    localVoice=effLocalVoice;
    localState=data.localState||'off';
    localStatus=data.localStatus||'';
    localPct=Number(data.localPct||0);
    localSpeaking=!!data.localSpeaking;
    localPath=data.localPath||'';
    voiceModelsReady=!!data.voiceModelsReady;

    // Smoothly duck/restore active HTML5 <video> while local GigaEdge speaks!
    if(localVoice){
      if(!localVideo || !localVideo.isConnected){
        const v=choose();
        if(v)bindLocalVideo(v);
      }
      if(localVideo && localVideo.isConnected){
        if(localSpeaking && !localVideo.paused && !ad()) mix(localVideo);
        else restore(localVideo);
        // Push playhead tick for Path A subtitle sync & pause detection
        const tk=`${Math.floor((localVideo.currentTime||0)*4)}|${localVideo.playbackRate}|${localVideo.paused?1:0}`;
        if(tk!==lastTickKey){
          lastTickKey=tk;
          pending.subTick={
            time:Math.round((localVideo.currentTime||0)*100)/100,
            rate:localVideo.playbackRate||1,
            paused:!!(localVideo.paused||localVideo.ended||ad()),
            seeking:!!localVideo.seeking
          };
        }
      }
      // Handle SPA video change (e.g. clicking another YouTube video without full reload)
      if(location.href!==currentHref){
        currentHref=location.href;
        subSent=false;subExtractedHref='';
        pending.subClear=true;
        const v=choose();
        if(v)bindLocalVideo(v);
      }
      // Auto-close panel ONCE when first-time download finishes and voice enters listening/translating
      if(autoCloseAfterDl && open && (localState==='listening'||localState==='translating') && !needDownloadConsent && !error && localPct>=100){
        autoCloseAfterDl=false;
        close();
      }
    }else if(localVideo){
      detachLocalVideo();
    }

    if(open && changed)draw();
    if(requested && (canonical(location.href)!==requested || !video?.isConnected ||
       (!ad() && Number.isFinite(video.duration) && Math.abs(lastDuration-video.duration)>2))) {haltCloud();close()}
    if(cmd==='halt'){haltAll();close()}
    if(cmd==='watch' && open && !busy && !audio && !localVoice && currentPage!==canonical(location.href)){
      currentPage=canonical(location.href);draw();
    }
    if(cmd==='menu'){
      if(open)close();
      else{
        autoCloseAfterDl=false;
        mode=(audio||busy||localVoice)?(local?2:1):0;
        error='';needDownloadConsent=false;cloudFallbackOffer=false;
        show();
      }
    }
    if(cmd==='voice' && busy && !pending.url){
      if(data.audio)attachCloud(data.audio);
      else failCloud(data.http?L('Сервис озвучки вернул HTTP ','Voice service returned HTTP ')+data.http:undefined);
    }
    if(open&&!host.isConnected)close();
    const response={...pending,open,watch:open||busy||!!audio||localVoice||localPending};
    pending={};
    if(!response.watch)cleanup();
    return response;
  };
  return handle(action,payload);
}
