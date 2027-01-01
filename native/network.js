// chrome.send is available only on the KR WebUI controller.
;(()=>{
 if(location.protocol!=='chrome:'||location.hostname!=='new-tab-page-third-party'||location.hash==='#kr-notes'||location.hash==='#kr-studio'||typeof window.chrome?.send!=='function')return
 const requests=new Map()
 let ticket=0
 window.krNetworkReply=(token,reply)=>{
  const finish=requests.get(token)
  if(finish){requests.delete(token);finish(reply)}
 }
 function call(command){
  return new Promise((resolve,reject)=>{
   const id=++ticket
   const timer=setTimeout(()=>{requests.delete(id);reject(Error(tr('Модуль сети не ответил','Network module timed out')))},47000)
   requests.set(id,result=>{clearTimeout(timer);resolve(result)})
   window.chrome.send('krNetwork',[id,command])
  })
 }
 window.krPortable=async command=>{
  const result=await call(command)
  if(!result.ok)throw Error(tr('Не удалось перенести данные. Проверь выбор и доступ к закладкам.','Could not transfer profile data. Check selections and bookmark access.')+' '+(result.error||''))
  return result
 }
 window.krApplyAccent=async rgb=>{
  const result=await call({op:'window-accent',rgb})
  if(!result.ok)throw Error(tr('Тема окна недоступна. Проверь тему расширения и политики.','Window theme unavailable. Check extension themes and policies.'))
 }
 const open=el('button',$('nav'),'VPN')
 open.id='krVpn'
 $('#language').before(open)
 const sheet=el('dialog',document.body)
 sheet.id='krNetwork'
 const head=el('div',sheet);head.className='kr-head'
 el('h2',head,tr('VPN · Сеть KRbrowser','VPN · KRbrowser network'))
 const close=el('button',head,'×')
 close.title=tr('Закрыть','Close')
 close.onclick=()=>sheet.close()

 // Clear visual status card at the top
 const statusCard=el('div',sheet);statusCard.className='kr-vpn-card'
 const statusLeft=el('div',statusCard);statusLeft.className='kr-vpn-status-left'
 const dot=el('span',statusLeft);dot.className='kr-vpn-dot'
 const state=el('p',statusLeft)
 state.setAttribute('role','status')
 const quickToggle=el('button',statusCard,tr('Отключить','Disconnect'))
 quickToggle.type='button';quickToggle.className='kr-vpn-qtoggle';quickToggle.hidden=true

 const notice=el('p',sheet);notice.className='kr-vpn-ok';notice.setAttribute('role','status')
 const error=el('p',sheet)
 error.setAttribute('role','alert')

 // No external resources, prefetch, or partner URL in the DOM before activation.
 const offer=el('details',sheet);offer.id='krPartner';offer.hidden=true
 const summary=el('summary',offer)
 el('span',summary,tr('Нет своего сервера?','Need a VPN server?'))
 el('strong',summary,'Blook VPN')
 const offerBody=el('div',offer)
 el('p',offerBody,tr('7 дней бесплатно. Затем FULL за 119 ₽ вместо 249 ₽.','7 days free. Then FULL for ₽119 instead of ₽249.'))
 el('small',offerBody,tr('Для новых пользователей по партнёрской ссылке. KRStudio получает 20% от покупок.','For new users via the referral link. KRStudio receives 20% of purchases.'))
 const ways=el('div',offerBody);ways.className='kr-partner-actions'
 for(const [title,url,icon] of [
  [tr('Через сайт','Website'),'https://blook.app/auth?ref=1388717400-r1','M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M3 12h18M12 3c-5 5-5 13 0 18 5-5 5-13 0-18'],
  [tr('Через Telegram','Telegram'),'https://t.me/blookvpnbot?start=1388717400-r1','M3 11 21 4l-4 16-6-5-3 2v-4l8-6-6 7']
 ]){
  const b=el('button',ways);b.type='button'
  krSmallIcon(b,icon);b.append(document.createTextNode(title))
  b.onclick=async()=>{
   // The native toolbar WebView has no popup delegate. Use the existing
   // user-gesture-gated HTTP(S) tab command there, as in the Notebook.
   if(!isPopup){window.open(url,'_blank','noopener,noreferrer');return}
   const r=await call({op:'notes-open',url}).catch(()=>null)
   if(!r?.ok)error.textContent=tr('Не удалось открыть ссылку','Could not open the link')
  }
 }
 const left=el('div',sheet)
 left.after(offer)
 const form=el('form',left)
 function field(parent,title,id,type='text'){
  const l=el('label',parent,title)
  const a=el('input',l);a.type=type;a.id=id;a.spellcheck=false
  a.autocomplete=type==='password'?'new-password':'off'
  return a
 }
 const link=field(form,tr('Ссылка подписки (https://...) или ключ сервера','Subscription URL (https://...) or server link'),'krLink','text')
 link.required=false;link.maxLength=65536
 const examples='https://...  '+tr('или','or')+'  vless://  hy2://  trojan://  ss://  vmess://'
 link.placeholder=examples
 const name=field(form,tr('Название (необязательно — определится само)','Name (optional — auto-detected)'),'krLabel')
 name.required=false;name.maxLength=120
 name.placeholder=tr('Оставь пустым для авто-имени','Leave blank for auto name')
 const formRow=el('div',form);formRow.className='kr-form-row'
 const save=el('button',formRow,tr('Добавить подписку / сервер','Add subscription / server'))
 save.className='primary'
 const cancel=el('button',formRow,tr('Отмена','Cancel'));cancel.type='button';cancel.hidden=true
 let editing=null
 function reset(){
  editing=null;form.reset();link.required=false;link.placeholder=examples;cancel.hidden=true
  save.textContent=tr('Добавить подписку / сервер','Add subscription / server')
 }
 cancel.onclick=reset

 const listHeader=el('div',left);listHeader.className='kr-list-head'
 const listTitle=el('strong',listHeader,tr('Страны и серверы','Countries & servers'))
 const pingBtn=el('button',listHeader,tr('Проверить пинг','Ping all'))
 pingBtn.type='button';pingBtn.id='krPingAll'
 const serverList=el('div',left);serverList.className='kr-server-list'

 const routeBox=el('div',sheet);routeBox.className='kr-route-box'
 const modeLabel=el('label',routeBox,tr('Маршрут трафика','Traffic route'))
 const mode=el('select',modeLabel)
 for(const [key,title] of [['all',tr('Все сайты через VPN','All sites through VPN')],['only',tr('Только указанные через VPN','Only these sites through VPN')],['except',tr('Указанные напрямую','Bypass VPN for these sites')]]){
  el('option',mode,title).value=key
 }
 const domains=field(routeBox,tr('Домены и зоны через запятую','Domains and suffixes, comma-separated'),'krDomains')
 domains.placeholder='example.org, .ru'
 const probe=field(routeBox,tr('HTTPS-адрес проверки резервных серверов','HTTPS URL for failover checks'),'krProbe','url')
 const hint=el('small',sheet,tr('VPN работает только внутри KRbrowser и не меняет сеть Windows. Нажми «Подключить» у любой страны из списка, чтобы сразу переключиться на неё.','VPN applies only inside KRbrowser and never alters Windows network settings. Click Connect on any country to switch instantly.'))

 const row=el('footer',sheet)
 const stop=el('button',row,tr('Отключить','Disconnect'))
 const start=el('button',row,tr('Подключить','Connect'));start.className='primary'

 let selected=[],servers=[],subscriptions=[],pings={},busy=false,lastStatus={routed:false,running:false,active:[]}
 const pref='kr-route-selection'
 try{
  const last=JSON.parse(localStorage.getItem(pref)||'{}')
  if(Array.isArray(last.ids))selected=last.ids
  if(['all','except','only'].includes(last.mode))mode.value=last.mode
  if(Array.isArray(last.domains))domains.value=last.domains.join(', ')
 }catch{}

 function controls(){
  probe.parentElement.hidden=selected.length<2
  domains.parentElement.hidden=mode.value==='all'
  start.disabled=busy||!selected.length
  stop.disabled=busy
  save.disabled=busy
  pingBtn.disabled=busy||!servers.length
  quickToggle.disabled=busy
  serverList.inert=busy
 }
 mode.onchange=controls

 function connectSingle(serverId){
  const suffixes=domains.value.split(',').map(x=>x.trim()).filter(Boolean)
  if(mode.value!=='all'&&!suffixes.length){error.textContent=tr('Укажи домены для маршрута ниже или выбери «Все сайты через VPN».','Enter route domains below or select All sites.');return}
  selected=[serverId]
  run({op:'start',ids:[serverId],mode:mode.value,domains:suffixes,probe:''})
 }

 function renderServerRow(parent,server,active){
  const isActive=active.includes(server.id)&&lastStatus.running
  const line=el('div',parent);line.className='kr-server'+(isActive?' kr-server-active':'')
  const label=el('label',line)
  const box=el('input',label);box.type='checkbox';box.checked=selected.includes(server.id)
  const nameSpan=el('span',label,server.label+' · '+server.protocol)
  const ms=pings[server.id]
  if(typeof ms==='number'){
   const badge=el('em',label,ms>0?ms+' ms':tr('недоступен','offline'))
   badge.className='kr-ping '+(ms>0?(ms<120?'good':(ms<300?'mid':'bad')):'bad')
  }
  box.onchange=()=>{
   selected=selected.filter(id=>id!==server.id)
   if(box.checked)selected.push(server.id)
   controls()
  }
  const edit=el('button',line,tr('Править','Edit'))
  edit.type='button'
  const go=el('button',line,isActive?tr('Отключить','Off'):tr('Подключить','Connect'))
  go.type='button';go.className='kr-quick'+(isActive?' active':'')
  const remove=el('button',line,'×')
  remove.type='button';remove.title=tr('Удалить сервер','Remove server')
  edit.disabled=remove.disabled=active.includes(server.id)
  edit.onclick=()=>{
   editing=server.id;name.value=server.label;link.value='';link.required=false
   link.placeholder=tr('Пусто — оставить прежнюю ссылку','Leave blank to keep link')
   cancel.hidden=false;save.textContent=tr('Сохранить','Save');name.focus()
  }
  go.onclick=()=>{
   if(isActive)run({op:'stop'})
   else connectSingle(server.id)
  }
  remove.onclick=()=>{
   if(remove.dataset.armed==='1'){delete remove.dataset.armed;run({op:'remove',id:server.id});return}
   remove.dataset.armed='1';remove.textContent=tr('Точно?','Sure?');remove.classList.add('kr-danger-arm')
   setTimeout(()=>{if(remove.dataset.armed==='1'){delete remove.dataset.armed;remove.textContent='×';remove.classList.remove('kr-danger-arm')}},4000)
  }
 }

 function paint(status){
  lastStatus=status
  const active=status.active||[]
  const activeNames=servers.filter(s=>active.includes(s.id)).map(s=>s.label).join(', ')
  statusCard.className='kr-vpn-card '+(status.routed?(status.running?'on':'warn'):'off')
  if(status.routed&&status.running){
   state.textContent=tr('Подключено · ','Connected · ')+(activeNames||tr('активный сервер','active server'))
   quickToggle.hidden=false
   quickToggle.textContent=tr('Отключить','Disconnect')
   quickToggle.onclick=()=>run({op:'stop'})
  }else if(status.routed){
   state.textContent=tr('Защита активна, ядро не запущено — переподключись или нажми «Отключить»','Lock active, core offline — reconnect or Disconnect')
   quickToggle.hidden=false
   quickToggle.textContent=tr('Отключить','Disconnect')
   quickToggle.onclick=()=>run({op:'stop'})
  }else{
   state.textContent=servers.length
    ?tr('VPN отключён · выбери страну ниже','VPN off · pick a country below')
    :tr('VPN отключён · добавь подписку или сервер','VPN off · add a subscription or server')
   quickToggle.hidden=true
  }
  open.textContent=status.routed?(status.running?'VPN •':'VPN !'):'VPN'
  open.classList.toggle('kr-vpn-on',!!(status.routed&&status.running))
  open.classList.toggle('kr-vpn-warn',!!(status.routed&&!status.running))
  listTitle.textContent=tr('Страны и серверы','Countries & servers')+(servers.length?' ('+servers.length+')':'')
  pingBtn.hidden=!servers.length
  serverList.replaceChildren()
  if(!servers.length){
   const empty=el('p',serverList,tr('Пока нет серверов. Вставь ссылку на свою VPN-подписку (https://...) или ключ (vless://, hy2://, trojan://) выше и нажми «Добавить».','No servers yet. Paste a subscription URL (https://...) or key above and click Add.'))
   empty.className='kr-empty-hint'
   return
  }

  // Group servers by subscription
  const bySub=new Map()
  const standalone=[]
  for(const s of servers){
   if(s.subId){
    if(!bySub.has(s.subId))bySub.set(s.subId,[])
    bySub.get(s.subId).push(s)
   }else standalone.push(s)
  }
  for(const sub of subscriptions){
   const group=el('div',serverList);group.className='kr-sub-group'
   const sh=el('div',group);sh.className='kr-sub-head'
   const sinfo=el('div',sh)
   const subTitle=(lang!=='ru'&&sub.name==='Подписка')?'Subscription':sub.name
   el('strong',sinfo,subTitle+' ('+(bySub.get(sub.id)?.length||0)+')')
   if(sub.info){
    const infoTxt=lang==='ru'?sub.info:String(sub.info).replace(/ ГБ\b/g,' GB').replace(/ МБ\b/g,' MB').replace(/\bдо (\d{2}\.\d{2}\.\d{4})/g,'until $1').replace(/^Подписка\b/,'Subscription')
    el('small',sinfo,' · '+infoTxt)
   }
   const sact=el('div',sh);sact.className='kr-sub-acts'
   const upd=el('button',sact,tr('↻ Обновить','↻ Update'))
   upd.type='button'
   upd.onclick=()=>run({op:'subscribe',subId:sub.id})
   const del=el('button',sact,tr('Удалить','Delete'))
   del.type='button'
   del.disabled=(bySub.get(sub.id)||[]).some(s=>active.includes(s.id))
   del.onclick=()=>{
    if(del.dataset.armed==='1'){delete del.dataset.armed;run({op:'remove-sub',subId:sub.id});return}
    del.dataset.armed='1';del.textContent=tr('Точно?','Sure?');del.classList.add('kr-danger-arm')
    setTimeout(()=>{if(del.dataset.armed==='1'){delete del.dataset.armed;del.textContent=tr('Удалить','Delete');del.classList.remove('kr-danger-arm')}},4000)
   }
   for(const s of (bySub.get(sub.id)||[]))renderServerRow(group,s,active)
  }
  for(const s of standalone)renderServerRow(serverList,s,active)
 }

 const errors={
  'invalid-config':tr('Неверный формат ссылки. Для подписки вставь https://..., для одиночного сервера — vless://, hy2://, trojan://, ss://, vmess:// или socks5://.','Invalid link format. Use https://... for subscriptions or vless://, hy2://, trojan://, ss://, vmess://, socks5://.'),
  'sub-fetch-failed':tr('Не удалось скачать подписку. Проверь адрес подписки и доступность сети.','Failed to fetch subscription. Check the URL and network access.'),
  'sub-empty':tr('Подписка открылась, но в ней не найдено поддерживаемых серверов (VLESS, Hysteria2, Trojan, SS, VMess).','Subscription loaded, but no supported servers (VLESS, Hysteria2, Trojan, SS, VMess) were found.'),
  'sub-happ-encrypted':tr('Эта ссылка зашифрована только для приложения Happ (happ://crypt). Скопируй обычную подписку (V2Ray / Sing-box / Clash) или ключи серверов.','This link is encrypted exclusively for Happ (happ://crypt). Copy a standard V2Ray / Sing-box / Clash subscription or server keys.'),
  'sub-active':tr('Сначала отключи VPN, чтобы удалить активную подписку.','Disconnect VPN before removing the active subscription.'),
  'vpn-locked':tr('VPN заблокирован (Kill Switch). Переподключись или нажми «Отключить», чтобы обновить подписку без утечки IP.','VPN is locked (Kill Switch). Reconnect or click Disconnect before updating subscriptions.'),
  'no-servers':tr('Не найдено поддерживаемых ссылок серверов.','No supported server links found.'),
  'preference-conflict':tr('Прокси или WebRTC уже настроены. Настройки сохранены.','Proxy or WebRTC is already configured. Settings were preserved.'),
  'busy':tr('Дождись завершения другой операции.','Wait for the other network operation.'),
  'gesture-required':tr('Повтори действие вручную.','Repeat the action manually.')
 }

 function looksLikeSubscriptionUrl(raw){
  if(!/^https?:\/\//i.test(raw))return false
  try{
   const u=new URL(raw)
   // A raw HTTP/HTTPS proxy link has no path (or "/") and usually explicit port/auth;
   // a subscription URL has a non-root path, query string, or is https:// without user:pass & proxy port.
   if(u.username||u.password)return false
   if(u.pathname&&u.pathname!=='/')return true
   if(u.search&&u.search.length>1)return true
   if(u.protocol==='https:'&&!u.port)return true
   return false
  }catch{return false}
 }

 async function run(command,progressText){
  if(busy)return
  busy=true;controls();error.textContent='';notice.textContent=''
  state.textContent=progressText||tr('Проверяю состояние…','Checking status…')
  try{
   if(command){
    const reply=await call(command)
    if(!reply.ok){
     error.textContent=errors[reply.error]||tr('Не удалось выполнить команду KRNet.','KRNet command failed.')
    }else if(command.op==='put'){
     if(!editing)selected=[reply.id]
     notice.textContent=tr('✓ Сервер добавлен: ','✓ Server added: ')+(reply.label||'')
     reset()
    }else if(command.op==='put-many'){
     if(Array.isArray(reply.ids)&&reply.ids.length)selected=[reply.ids[0]]
     notice.textContent=tr('✓ Добавлено серверов: ','✓ Servers added: ')+reply.added+(reply.skipped?tr(' (пропущено: ',' (skipped: ')+reply.skipped+')':'')
     reset()
    }else if(command.op==='subscribe'){
     if(Array.isArray(reply.ids)&&reply.ids.length&&!selected.length)selected=[reply.ids[0]]
     notice.textContent=tr('✓ Подписка «','✓ Subscription "')+reply.subName+tr('»: загружено серверов — ','": loaded servers — ')+reply.added+(reply.skipped?tr(' (пропущено: ',' (skipped: ')+reply.skipped+')':'')
     reset()
    }else if(command.op==='ping'){
     pings=reply.pings||{}
     notice.textContent=tr('✓ Пинг проверен','✓ Ping check complete')
    }else if(command.op==='start'){
     localStorage.setItem(pref,JSON.stringify({ids:command.ids,mode:command.mode,domains:command.domains}))
     notice.textContent=tr('✓ VPN подключён','✓ VPN connected')
    }else if(command.op==='stop'){
     notice.textContent=tr('VPN отключён','VPN disconnected')
    }else if(command.op==='remove'||command.op==='remove-sub'){
     reset()
    }
   }
   const list=await call({op:'list'}),status=await call({op:'status'})
   if(!list.ok||!status.ok)throw Error(tr('Не удалось получить состояние KRNet.','KRNet status unavailable.'))
   servers=list.servers||[]
   subscriptions=list.subscriptions||[]
   offer.hidden=!!(servers.length||subscriptions.length||status.routed)
   if(offer.hidden)offer.open=false
   selected=selected.filter(id=>servers.some(s=>s.id===id))
   if(!selected.length&&servers.length)selected=[servers[0].id]
   paint(status)
  }catch(e){state.textContent=tr('Состояние неизвестно','Status unknown');error.textContent=e.message}
  finally{busy=false;controls()}
 }

 pingBtn.onclick=()=>run({op:'ping'},tr('Проверяю пинг серверов…','Pinging servers…'))

 function unwrapHappLink(raw){
  return raw.replace(/^happ:\/\/add\//i,'').trim()
 }

 form.onsubmit=e=>{
  e.preventDefault()
  let rawLink=unwrapHappLink(link.value.trim())
  let rawName=name.value.trim()
  if(editing){
   const cmd={op:'put',id:editing,label:rawName,link:rawLink}
   link.value=''
   run(cmd,tr('Сохраняю сервер…','Saving server…'))
   return
  }
  // If user pasted a URL/key into the Name box by mistake, accept it seamlessly
  if(!rawLink&&/^(https?:\/\/|happ:\/\/add\/|vless:\/\/|hy2:\/\/|hysteria2:\/\/|trojan:\/\/|ss:\/\/|vmess:\/\/|socks5?:\/\/)/i.test(rawName)){
   rawLink=unwrapHappLink(rawName)
   rawName=''
  }
  if(!rawLink){error.textContent=tr('Вставь ссылку подписки или ключ сервера в верхнее поле.','Paste a subscription URL or server link into the top field.');link.focus();return}
  // Multi-line paste of server links
  const lines=rawLink.split(/[\r\n]+/).map(x=>unwrapHappLink(x.trim())).filter(Boolean)
  if(lines.length>1){
   link.value=''
   run({op:'put-many',text:lines.join('\n')},tr('Проверяю и добавляю серверы…','Checking & adding servers…'))
   return
  }
  if(looksLikeSubscriptionUrl(rawLink)){
   link.value=''
   run({op:'subscribe',url:rawLink,name:rawName},tr('Загружаю подписку и страны…','Loading subscription & countries…'))
   return
  }
  link.value=''
  run({op:'put',label:rawName,link:rawLink},tr('Проверяю и добавляю сервер…','Checking & adding server…'))
 }

 start.onclick=()=>{
  const ids=selected.slice(),suffixes=domains.value.split(',').map(x=>x.trim()).filter(Boolean)
  if(mode.value!=='all'&&!suffixes.length){error.textContent=tr('Укажи домены.','Enter domains.');return}
  if(ids.length>1&&!/^https:\/\//i.test(probe.value)){error.textContent=tr('Укажи HTTPS-адрес проверки.','Enter an HTTPS test URL.');return}
  run({op:'start',ids,mode:mode.value,domains:suffixes,probe:ids.length>1?probe.value:''},tr('Подключаю VPN…','Connecting VPN…'))
 }
 stop.onclick=()=>run({op:'stop'},tr('Отключаю VPN…','Disconnecting VPN…'))
 sheet.onclose=()=>{offer.open=false;reset();probe.value='';notice.textContent='';error.textContent=''}
 const isPopup=location.hash==='#kr-vpn-popup'
 if(isPopup){
  document.documentElement.classList.add('kr-vpn-popup')
  close.onclick=()=>window.close()
  window.addEventListener('keydown',e=>{if(e.key==='Escape')window.close()})
  sheet.show()
  run()
 }
 open.onclick=()=>{if(isPopup){run();return}sheet.showModal();run()}
 controls()
 if(!isPopup){
  // Sync live VPN badge on New Tab header immediately on page open
  call({op:'status'}).then(st=>{
   if(!st||!st.ok)return
   open.textContent=st.routed?(st.running?'VPN •':'VPN !'):'VPN'
   open.classList.toggle('kr-vpn-on',!!(st.routed&&st.running))
   open.classList.toggle('kr-vpn-warn',!!(st.routed&&!st.running))
  }).catch(()=>{})
 }
})()

// Called only by the toolbar after the trusted new-tab document has loaded.
window.krOpenPanel=panel=>{
 const id=new Map([[1,'krVpn'],[2,'krShieldOpen'],[3,'krColorsOpen']]).get(panel)
 if(id&&!document.querySelector('dialog[open]'))document.getElementById(id)?.click()
}
