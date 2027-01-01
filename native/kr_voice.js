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
  add('style',root,[
    '*{box-sizing:border-box} [hidden]{display:none!important}',
    'section{width:min(350px,calc(100vw - 28px));max-height:calc(100vh - 30px);overflow:auto;color:#f2f7ff;background:linear-gradient(150deg,#223143f7,#0c131ef7 77%);box-shadow:0 20px 60px #0007,inset 0 1px #ffffff19;border:1px solid #d2edff30;border-radius:23px;padding:18px;font:14px/1.45 "Segoe UI",sans-serif;backdrop-filter:blur(26px);color-scheme:dark}',
    'header,.line,.modes{display:flex;align-items:center;justify-content:space-between;gap:4px}header{font-size:18px;font-weight:600}button,select{font:inherit;background:transparent;color:inherit;cursor:pointer;border:none;padding:8px;border-radius:20px}button:hover,select:hover{background:#ffffff15}button:focus-visible{outline:2px solid #aee6ff}button:disabled{opacity:.4;cursor:default}',
    '.modes{background:#03091480;padding:4px;margin:14px 0 9px;border-radius:21px}.modes button{font-size:13px;flex:1;padding:8px 3px;font-weight:600}.primary,[aria-pressed=true]{background:#a9e0fa!important;color:#0e2739;font-weight:600}.primary{width:100%;padding:10px;margin-top:10px}.line{border-bottom:1px solid #ffffff16;padding:2px 0 9px}.line span{color:#b2d9ef}p{margin:10px 0;color:#b6c7d9;overflow-wrap:anywhere}output{float:right;color:#aeddf9}input{display:block;width:100%;accent-color:#ade3fc;margin:9px 0 15px;height:6px}select{max-width:170px;background:#1a2938}.secondary{color:#b6e2ff;width:100%;margin-top:5px}header button{padding:1px 8px}'
  ].join(''));
  const box=add('section',root);box.setAttribute('role','dialog');
  const title=add('header',box,L('Перевод видео','Video translation'));
  const button=(parent,text,fn,cls='')=>{
    const b=add('button',parent,text,cls);b.type='button';
    b.onclick=e=>{if(e.isTrusted)fn()};return b;
  };
  const close=()=>{open=false;host.remove()};
  button(title,'×',close).setAttribute('aria-label',L('Закрыть','Close'));
  const tabs=add('div',box,'','modes');
  const modes=[L('Субтитры','Captions'),L('Озвучка','Voice'),L('Вместе','Both')].map((name,i)=>button(tabs,name,()=>{mode=i;error='';start()}));
  const lang=add('div',box,'','line');
  const from=add('select',lang);from.setAttribute('aria-label',L('Язык видео','Source language'));
  for(const [id,ru,en] of [['en','Английский','English'],['de','Немецкий','German'],['fr','Французский','French'],['es','Испанский','Spanish'],['it','Итальянский','Italian'],['zh','Китайский','Chinese'],['ja','Японский','Japanese'],['ko','Корейский','Korean']])
    add('option',from,L(ru,en)).value=id;
  add('span',lang,'→');add('span',lang,L('Русский','Russian'));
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
  const stop=button(box,L('Остановить перевод','Stop translation'),()=>{halt();pending.local=false;close()},'secondary');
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
    info.textContent=error || (busy?L('Яндекс готовит озвучку…','Waiting for Yandex…'):
      audio?L('Озвучка Яндекса активна.','Yandex voiceover is active.'):
      ok?L('Субтитры работают локально. «Озвучка» и «Вместе» сразу отправят ссылку на ролик в Яндекс.',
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
