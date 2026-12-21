// chrome.send is available only on the KR WebUI controller.
;(()=>{
 if(location.protocol!=='chrome:'||location.hostname!=='new-tab-page-third-party'||typeof window.chrome?.send!=='function')return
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
 el('h2',head,tr('Сеть KRbrowser','KRbrowser network'))
 const close=el('button',head,'×')
 close.title=tr('Закрыть','Close')
 close.onclick=()=>sheet.close()
 const state=el('p',sheet)
 state.setAttribute('role','status')
 const error=el('p',sheet)
 error.setAttribute('role','alert')
 const left=el('div',sheet)
 const serverList=el('div',left)
 const form=el('form',left)
 function field(parent,title,id,type='text'){
  const l=el('label',parent,title)
  const a=el('input',l);a.type=type;a.id=id;a.spellcheck=false
  a.autocomplete=type==='password'?'new-password':'off'
  return a
 }
 const name=field(form,tr('Название сервера','Server name'),'krLabel')
 name.required=true;name.maxLength=120
 const link=field(form,tr('Ссылка подключения','Connection link'),'krLink','password')
 link.required=true;link.maxLength=16384;const examples='vless://   hy2://   trojan://   socks5://'
 link.placeholder=examples
 const save=el('button',form,tr('Добавить сервер','Add server'))
 const cancel=el('button',form,tr('Отмена','Cancel'));cancel.type='button';cancel.hidden=true
 let editing=null
 function reset(){
  editing=null;form.reset();link.required=true;link.placeholder=examples;cancel.hidden=true
  save.textContent=tr('Добавить сервер','Add server')
 }
 cancel.onclick=reset
 const modeLabel=el('label',sheet,tr('Маршрут','Route'))
 const mode=el('select',modeLabel)
 for(const [key,title] of [['all',tr('Все сайты через VPN','All sites through VPN')],['only',tr('Только указанные через VPN','Only these sites through VPN')],['except',tr('Указанные напрямую','Bypass VPN for these sites')]]){
  el('option',mode,title).value=key
 }
 const domains=field(sheet,tr('Домены и зоны через запятую','Domains and suffixes, comma-separated'),'krDomains')
 domains.placeholder='example.org, .ru'
 const probe=field(sheet,tr('HTTPS-адрес проверки резервных серверов','HTTPS URL for failover checks'),'krProbe','url')
 const hint=el('small',sheet,tr('Локальные адреса идут напрямую. При выборе нескольких серверов ядро проверяет указанный адрес раз в минуту. Если запуск не удастся, нажми «Отключить» для возврата к обычной сети.','Local addresses bypass the VPN. With multiple servers, the core probes the specified address every minute. If startup fails, use Disconnect to restore the previous route.'))
 const row=el('footer',sheet)
 const stop=el('button',row,tr('Отключить','Disconnect'))
 const start=el('button',row,tr('Подключить','Connect'));start.className='primary'
 let selected=[],servers=[],busy=false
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
  serverList.inert=busy
 }
 mode.onchange=controls
 function paint(status){
  const active=status.active||[]
  const activeNames=servers.filter(s=>active.includes(s.id)).map(s=>s.label).join(', ')
  state.textContent=status.routed?(status.running?tr('Ядро запущено · ','Core running · ')+activeNames:tr('Прокси настроен, ядро не запущено','Proxy configured, core offline')):tr('Маршрут KRNet отключён','KRNet route off')
  open.textContent=status.routed?(status.running?'VPN •':'VPN !'):'VPN'
  serverList.replaceChildren()
  for(const server of servers){
   const line=el('div',serverList);line.className='kr-server'
   const label=el('label',line)
   const box=el('input',label);box.type='checkbox';box.checked=selected.includes(server.id)
   el('span',label,server.label+' · '+server.protocol)
   box.onchange=()=>{
    selected=selected.filter(id=>id!==server.id)
    if(box.checked)selected.push(server.id)
    controls()
   }
   const edit=el('button',line,tr('Править','Edit'))
   const remove=el('button',line,'×')
   remove.title=tr('Удалить сервер','Remove server')
   edit.disabled=remove.disabled=active.includes(server.id)
   edit.onclick=()=>{
    editing=server.id;name.value=server.label;link.value='';link.required=false
    link.placeholder=tr('Пусто — оставить прежнюю ссылку','Leave blank to keep link')
    cancel.hidden=false;save.textContent=tr('Сохранить','Save');name.focus()
   }
   remove.onclick=()=>{if(confirm(tr('Удалить сервер?','Remove this server?')))run({op:'remove',id:server.id})}
  }
 }
 const errors={
  'invalid-config':tr('Проверь формат ссылки и параметры подключения.','Check link format and connection parameters.'),
  'preference-conflict':tr('Прокси или WebRTC уже настроены. Настройки сохранены.','Proxy or WebRTC is already configured. Settings were preserved.'),
  'busy':tr('Дождись завершения другой операции.','Wait for the other network operation.'),
  'gesture-required':tr('Повтори действие вручную.','Repeat the action manually.')
 }
 async function run(command){
  if(busy)return
  busy=true;controls();error.textContent=''
  state.textContent=tr('Проверяю состояние…','Checking status…')
  try{
   if(command){
    const reply=await call(command)
    if(!reply.ok)error.textContent=errors[reply.error]||tr('Не удалось выполнить команду KRNet.','KRNet command failed.')
    else if(command.op==='put'){
     if(!editing)selected=[reply.id]
     reset()
    }else if(command.op==='start'){
     localStorage.setItem(pref,JSON.stringify({ids:command.ids,mode:command.mode,domains:command.domains}))
    }else if(command.op==='remove')reset()
   }
   const list=await call({op:'list'}),status=await call({op:'status'})
   if(!list.ok||!status.ok)throw Error(tr('Не удалось получить состояние KRNet.','KRNet status unavailable.'))
   servers=list.servers
   selected=selected.filter(id=>servers.some(s=>s.id===id))
   paint(status)
  }catch(e){state.textContent=tr('Состояние неизвестно','Status unknown');error.textContent=e.message}
  finally{busy=false;controls()}
 }
 form.onsubmit=e=>{
  e.preventDefault()
  const cmd={op:'put',label:name.value.trim(),link:link.value.trim()}
  if(editing)cmd.id=editing
  link.value=''
  run(cmd)
 }
 start.onclick=()=>{
  const ids=selected.slice(),suffixes=domains.value.split(',').map(x=>x.trim()).filter(Boolean)
  if(mode.value!=='all'&&!suffixes.length){error.textContent=tr('Укажи домены.','Enter domains.');return}
  if(ids.length>1&&!/^https:\/\//i.test(probe.value)){error.textContent=tr('Укажи HTTPS-адрес проверки.','Enter an HTTPS test URL.');return}
  run({op:'start',ids,mode:mode.value,domains:suffixes,probe:ids.length>1?probe.value:''})
 }
 stop.onclick=()=>run({op:'stop'})
 sheet.onclose=()=>{reset();probe.value=''}
 open.onclick=()=>{sheet.showModal();run()}
 controls()
})()

// Called only by the toolbar after the trusted new-tab document has loaded.
window.krOpenPanel=panel=>{
 const id=new Map([[1,'krVpn'],[2,'krShieldOpen'],[3,'krColorsOpen']]).get(panel)
 if(id&&!document.querySelector('dialog[open]'))document.getElementById(id)?.click()
}
