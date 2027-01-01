(action, payload) => {
  const L=(ru,en)=>payload.ru?ru:en;
  const key='__krVoicePanel';
  const prev=globalThis[key];
  if(prev) return prev(action,payload);
  if(action!=='menu') return {cancel:true};

  // Only known public video routes. Drop tracking parameters, tokens and fragments.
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
    // Public permalink patterns only. Never forward the raw search string or media source.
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
    return videos.sort((a,b)=>Number(area(b)>0)-Number(area(a)>0)||Number(a.paused)-Number(b.paused)||area(b)-area(a))[0];
  };
  const ad=()=>!!document.querySelector('#movie_player.ad-showing, #movie_player.ad-interrupting');
  const available=v=>payload.cloud && !!v && Number.isFinite(v.duration) && v.duration>0 && v.duration<=86400 &&
    !ad() && !v.mediaKeys && !document.querySelector('.ytp-live.ytp-time-display, .ytp-live .ytp-live-badge:not([disabled])') && !!canonical(location.href);
  let open=false, busy=false, mode=0, audio=null, video=null, original=0, requested='', pending={}, events=null;
  let local=payload.local, currentPage='', timer=0,  applied=null, error='', lastDuration=0;
  const host=document.createElement('div');
  host.setAttribute('data-kr-translate','');
  host.style.cssText='all:initial!important;position:fixed!important;inset:14px 14px auto auto!important;z-index:2147483647!important;display:block!important;max-width:calc(100vw - 28px)!important';
  const root=host.attachShadow({mode:'closed'});
  function add(tag,parent,text='',cls=''){
    const e=document.createElement(tag);e.textContent=text;e.className=cls;parent.append(e);return e;
  }
  add('style',root,`
    *{box-sizing:border-box} [hidden]{display:none!important}
    section{--ice:#b1e5ff;width:min(358px,calc(100vw - 28px));max-height:calc(100dvh - 28px);overflow:auto;
      overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#ffffff32 transparent;color:#f2f7ff;
      background:radial-gradient(ellipse at 8% 0%,#31516a66,transparent 67%),linear-gradient(150deg,#171e29f7,#0e1118fa);
      box-shadow:0 18px 52px #0008,inset 0 1px #ffffff1f;border:1px solid #d2edff30;border-radius:22px;
      padding:17px 18px;font:14px/1.45 "Segoe UI",sans-serif;backdrop-filter:blur(24px);color-scheme:dark}
    header,.line,.modes{display:flex;align-items:center;justify-content:space-between;gap:6px}
    header{font-size:17px;font-weight:600;letter-spacing:-.25px}
    button,select{font:inherit;background:transparent;color:inherit;cursor:pointer;border:0;padding:8px;border-radius:14px}
    button:enabled:hover,select:enabled:hover{background:#ffffff14}
    :is(button,select,input):focus-visible{outline:2px solid var(--ice);outline-offset:2px}
    button:disabled{opacity:.42;cursor:default}
    header button{background:#ffffff09;border:1px solid #ffffff17;border-radius:50%;height:28px;width:28px;display:grid;place-items:center;padding:0}
    .modes{margin:15px 0 13px}
    .modes button{flex:1;display:flex;flex-direction:column;min-width:0;align-items:center;gap:6px;font-size:13px;
      padding:12px 1px 10px;font-weight:500;background:#ffffff08;border:1px solid #ffffff17;box-shadow:inset 0 1px #ffffff06}
    svg{display:block;flex:none;pointer-events:none}
    .modes svg{order:-1;color:var(--ice)}
    .modes [aria-pressed=true]{background:linear-gradient(145deg,#74cdf82b,#609ccc19);color:#c4eaff;border-color:#9ddaff73}
    .line{padding:4px;border:1px solid #ffffff14;border-radius:15px;background:#070a106b}
    .line span{flex:1;text-align:center;color:#d6e2ed}
    .line svg{opacity:.6}
    p{margin:12px 1px 0;color:#b7c6d6;font-size:13px;line-height:1.5;overflow-wrap:anywhere}
    p.error{color:#ffbfab}
    label{display:block;margin-top:13px;font-size:13px}
    output{float:right;font-variant-numeric:tabular-nums;color:var(--ice)}
    input{display:block;width:100%;accent-color:var(--ice);margin:8px 0 10px;height:6px}
    select{flex:1;min-width:0;max-width:46%;font-size:13px;border-radius:11px;background:#ffffff0d}
    select:disabled{opacity:1;color:#d6e2ed;appearance:none;text-align:center}
    option{background:#171e29;color:white}.secondary{color:var(--ice);width:100%;margin-top:10px;background:#ffffff0a;border:1px solid #ffffff14}
    .stop{color:#ffb8ad;background:#ef897809;border-color:#ef897829}
    @media(max-width:360px){section{padding:12px}.modes{gap:4px}.modes button,select{font-size:12px}}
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
  const tabs=add('div',box,'','modes');
  const modes=[L('Субтитры','Captions'),L('Озвучка','Voice'),L('Вместе','Both')].map((name,i)=>button(tabs,name,()=>{mode=i;error='';start()}));
  icon(modes[0],'M5 4h14q3 0 3 3v10q0 3-3 3H5q-3 0-3-3V7q0-3 3-3ZM6 11h2m4 0h6M6 15h6m4 0h2');
  icon(modes[1],'M3 10v4M7.5 6v12M12 3v18M16.5 7v10M21 10v4');
  icon(modes[2],'M3 9v4m4-8v12m4-14v14m4-10v4m4-3v2M15 16h6M6 21h5m4 0h6');
  const lang=add('div',box,'','line');
  const from=add('select',lang);from.setAttribute('aria-label',L('Язык видео','Source language'));
  for(const [id,ru,en] of [['en','Английский','English'],['de','Немецкий','German'],['fr','Французский','French'],['es','Испанский','Spanish'],['it','Итальянский','Italian'],['zh','Китайский','Chinese'],['ja','Японский','Japanese'],['ko','Корейский','Korean']])
    add('option',from,L(ru,en)).value=id;
  icon(lang,'M4 12h16m-6-6 6 6-6 6',16);add('span',lang,L('Русский','Russian'));
  from.onchange=draw;
  const info=add('p',box);info.setAttribute('aria-live','polite');
  const mixer=add('div',box);
  function slider(name,value,change){
    const label=add('label',mixer,name),out=add('output',label,value+'%'),s=add('input',label);
    s.type='range';s.value=value;s.oninput=()=>{out.value=s.value+'%';change()};return s;
  }
  const gain=slider(L('Голос','Voice'),95,()=>{if(audio)audio.volume=gain.value/100});
  const duck=slider(L('Оригинал','Original'),15,()=>{if(audio&&!audio.paused)mix()});
  const settings=button(box,L('Настроить субтитры','Caption settings'),()=>{pending.settings=true;close()},'secondary');
  const stop=button(box,L('Остановить перевод','Stop translation'),()=>{halt();pending.local=false;close()},'secondary stop');
  function draw(){
    const ok=available(choose());
    if(!ok && !busy && !audio)mode=0;
    modes.forEach((b,i)=>{b.disabled=i>0&&!ok;b.setAttribute('aria-pressed',String(i===mode && !!(audio||busy||local)))});
    from.disabled=!ok||busy||!!audio;
    modes[2].disabled=!ok||from.value!=='en';
    modes[2].title=from.value==='en'?'':L('Вместе доступно для английского','Both requires English');
    if(!ok)from.value='en';
    mixer.hidden=!mode;
    settings.hidden=!local;
    stop.hidden=!(audio||busy||local);
    info.className=error?'error':'';
    info.textContent=error || (busy?L('Яндекс готовит озвучку…','Waiting for Yandex…'):
      audio?L('Озвучка Яндекса активна.','Yandex voiceover is active.'):
      ok?L('Субтитры работают на устройстве. Для озвучки браузер отправит ссылку в Яндекс.',
           'Captions run locally. Voice and Both send this video link to Yandex immediately.'):
      L('Доступны локальные субтитры. Для озвучки нужна поддерживаемая запись.','Local captions available. Voice requires a supported recording.'));
  }
  function show(){
    currentPage=canonical(location.href);open=true;
    (document.fullscreenElement||document.documentElement).append(host);
    draw();(audio||busy?stop:modes[0]).focus({preventScroll:true});
  }
  box.onkeydown=e=>{e.stopPropagation();if(e.key==='Escape')close()};
  const outside=e=>{if(open && e.isTrusted && !e.composedPath().includes(host))close()};
  document.addEventListener('pointerdown',outside,true);
  function mix(){
    if(!video || video.paused || ad())return;
    if(applied===null)original=video.volume;
    if(applied!==null && Math.abs(video.volume-applied)>.001)original=video.volume;
    applied=original*duck.value/100;
    video.volume=applied;
  }
  function restore(){
    if(video && applied!==null && Math.abs(video.volume-applied)<.001) video.volume=original;
    applied=null;
  }
  function halt(){
    pending={cancel:true};busy=false;requested='';
    clearInterval(timer);events?.abort();events=null;
    restore();
    if(audio){audio.pause();audio.removeAttribute('src');audio.load();audio=null}
    video=null;
  }
  function fail(message){
    halt();error=message||L('Озвучка недоступна. Можно включить локальные субтитры.','Voice unavailable. Local captions are available.');
    mode=0;show();
  }
  function start(){
    if(!mode){
      const only=local&&!audio&&!busy;
      halt();pending.local=!only;close();return;
    }
    if(audio||busy){pending.local=mode===2;close();return}
    if(currentPage!==canonical(location.href)||!available(choose()))return fail();
    if(mode===2 && from.value!=='en')return;
    video=choose();original=video.volume;lastDuration=video.duration;
    requested=currentPage;busy=true;error='';
    pending={url:requested,duration:lastDuration,lang:from.value,local:mode===2};
    draw();
  }
  function attach(url){
    busy=false;
    const a=audio=new Audio();
    a.crossOrigin="anonymous";
    events=new AbortController();
    const on=(node,name,f)=>node.addEventListener(name,f,{signal:events.signal});
    a.volume=gain.value/100;
    const sync=()=>{
      if(a!==audio)return;
      if(!video.isConnected||requested!==canonical(location.href)){halt();return}
      if(ad()||video.paused||video.ended||video.seeking||video.readyState<3){a.pause();restore();return}
      if(a.readyState<1)return;
      if(Number.isFinite(a.duration)&&video.currentTime>=a.duration){restore();return}
      if(Math.abs(a.currentTime-video.currentTime)>.26)a.currentTime=video.currentTime;
      if(a.playbackRate!==video.playbackRate)a.playbackRate=video.playbackRate;
      a.muted=video.muted;
      if(a.paused)a.play().catch(e=>{if(a===audio&&e.name!=='AbortError')fail(L('Не удалось запустить звук. Запусти видео и повтори.','Start the video and try again.'))});
    };
    for(const name of ['playing','pause','seeked','seeking','waiting','ratechange','ended','volumechange'])on(video,name,sync);
    on(a,'playing',mix);on(a,'pause',restore);on(a,'waiting',restore);on(a,'ended',restore);
    on(a,'error',()=>fail(L('Не удалось загрузить дорожку Яндекса.','Cannot load the Yandex audio track.')));
    on(a,'canplay',sync);a.src=url;
    timer=setInterval(sync,400);
    close();
  }
  const cleanup=()=>{halt();close();delete globalThis[key];document.removeEventListener('pointerdown',outside,true);window.removeEventListener('pagehide',cleanup);document.removeEventListener('fullscreenchange',full)};
  const full=()=>{if(open)show()};
  document.addEventListener('fullscreenchange',full);
  window.addEventListener('pagehide',cleanup);
  const handle=globalThis[key]=(cmd,data)=>{
    const changed=local!==data.local;
    local=data.local;
    if(open&&changed)draw();
    if(requested && (canonical(location.href)!==requested || !video?.isConnected ||
       (!ad() && Number.isFinite(video.duration) && Math.abs(lastDuration-video.duration)>2))) {halt();close()}
    if(cmd==='halt'){halt();pending.local=false;close()}
    if(cmd==='watch' && open && !busy && !audio &&
       (currentPage!==canonical(location.href) || modes[1].disabled===!!available(choose()))) {
      currentPage=canonical(location.href);draw()
    }
    if(cmd==='menu'){
      if(open)close();else{mode=audio||busy?(local?2:1):0;error='';show()}
    }
    if(cmd==='voice' && busy && !pending.url){
      if(data.audio)attach(data.audio);
      else fail(data.http?L('Сервис озвучки вернул HTTP ','Voice service returned HTTP ')+data.http:undefined);
    }
    if(open&&!host.isConnected)close();
    const response={...pending,open,watch:open||busy||!!audio};
    pending={};
    if(!response.watch)cleanup();
    return response;
  };
  return handle(action,payload);
}
