 {
  const title=shieldForm.querySelector('h2')
  title.textContent=tr('Центр приватности','Privacy center')
  const summary=el('section',shieldForm)
  summary.id='krOverview'
  title.after(summary)
  const headline=el('strong',summary)
  const metrics=el('div',summary)
  metrics.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:12px 0'
  function cell(name,id){
   const slot=el('div',metrics)
   slot.style.cssText='background:#111821;border:1px solid #ffffff14;border-radius:17px;padding:12px;overflow-wrap:anywhere'
   el('small',slot,name).style.cssText='color:#a7b6c4;display:block;margin-bottom:5px'
   const value=el('strong',slot,'…')
   value.id=id;value.style.cssText='font-size:14px;line-height:1.35'
   return value
  }
  const route=cell('VPN · KRNet','krSummaryVpn')
  const dnsState=cell(tr('Режим DNS','DNS mode'),'krSummaryDns')
  const fingerprint=cell(tr('Цифровой отпечаток','Fingerprinting'),'krSummaryMode')
  const rtc=cell('WebRTC','krSummaryRtc')
  const note=el('small',summary)
  const sitePermissions=el('details',summary)
  sitePermissions.style.marginBlock='12px'
  el('summary',sitePermissions,tr('Разрешения сайта','Site permissions'))
  const permissionsList=el('div',sitePermissions)
  const controls=el('div',summary);controls.className='row'
  const refresh=el('button',controls,tr('Обновить','Refresh'));refresh.type='button'
  const address=el('button',controls,tr('Проверить IP через ipify','Check IP via ipify'))
  address.id='krIpCheck';address.type='button'
  const ip=el('small',summary)
  const notice=tr('Запрос к api64.ipify.org только по кнопке. Адрес относится к маршруту до этого сервиса.','Only checks api64.ipify.org on request. The address applies to the route to that service.')
  const unknown=tr('Нет данных','Unavailable')
  let revision=0
  const names=[tr('Обычный','Normal'),tr('Приватный','Private'),tr('Строгий','Strict')]
  const labels={mic:tr('Микрофон','Microphone'),camera:tr('Камера','Camera'),geo:tr('Геолокация','Location'),notifications:tr('Уведомления','Notifications'),clipboard:tr('Буфер обмена','Clipboard')}
  const values={allow:tr('Разрешено','Allowed'),ask:tr('Запрос','Ask'),block:tr('Запрещено','Blocked')}
  async function snapshot(){
   const tick=++revision
   permissionsList.replaceChildren();sitePermissions.hidden=true
   note.textContent='';headline.textContent=tr('Состояние защиты','Protection status')
   for(const node of [route,dnsState,fingerprint,rtc])node.textContent='…'
   ip.textContent=notice;address.disabled=false
   try{
    const r=await call({op:'protection'})
    if(tick!==revision||!shield.open)return
    if(!r.ok)throw Error()
    headline.textContent=r.site||tr('Профиль браузера','Browser profile')
    headline.style.overflowWrap='anywhere'
    dnsState.textContent=({secure:'DNS over HTTPS',automatic:tr('Автоматический','Automatic'),off:tr('Системный','System')})[r.dns]||unknown
    fingerprint.textContent=r.site?(names[r.applied]||unknown):names[r.standard]
    if(r.site&&r.next!==r.applied)note.textContent=tr('После обновления страницы · ','After reload · ')+names[r.next]
    if(!r.site)note.textContent=tr('Для просмотра разрешений открой KR → Защита на сайте.','Open KR → Shield from a site to view its permissions.')
    rtc.textContent=r.applied===2?tr('Соединения запрещены','Peer connections blocked'):r.rtc==='disable_non_proxied_udp'?tr('UDP только через прокси','Non-proxied UDP disabled'):r.rtc||tr('Стандартный режим','Default policy')
    if(r.permissions){
     sitePermissions.hidden=false
     for(const [key,val] of Object.entries(r.permissions)){
      const line=el('div',permissionsList)
      line.style.cssText='display:flex;justify-content:space-between;margin:9px 0'
      el('span',line,labels[key]);el('strong',line,values[val]||unknown)
     }
    }
    if(!r.routed){route.textContent=tr('Маршрут выключен','Route off');return}
    const status=await call({op:'status'})
    if(tick!==revision)return
    if(!status.ok||!status.running){route.textContent=status.ok?tr('Ядро не запущено','Core offline'):unknown;return}
    const profiles=await call({op:'list'})
    if(tick!==revision)return
    const active=(profiles.servers||[]).filter(s=>status.active?.includes(s.id)).map(s=>s.label)
    route.textContent=(active.length>1?tr('Группа · ','Pool · '):tr('Ядро запущено · ','Core running · '))+(active.join(', ')||unknown)
   }catch{if(tick===revision)for(const node of [route,dnsState,fingerprint,rtc])if(node.textContent==='…')node.textContent=unknown}
  }
  address.onclick=async()=>{
   const tick=revision
   address.disabled=true;ip.textContent='…'
   try{
    const ans=await call({op:'public-ip'})
    if(tick===revision)ip.textContent=ans.ok?tr('Внешний IP · ','Public IP · ')+ans.address:unknown
   }catch{if(tick===revision)ip.textContent=unknown}
   finally{if(tick===revision)address.disabled=false}
  }
  refresh.onclick=async()=>{
   const tick=revision+1
   snapshot()
   const stats=await call({op:'shield-read'}).catch(()=>null)
   if(tick===revision&&stats?.ok)report.textContent=tr('Реклама ','Ads ')+stats.ads+tr(' · Трекеры ',' · Trackers ')+stats.trackers+tr(' · Свои правила ',' · My rules ')+stats.custom
  }
  shieldButton.addEventListener('click',snapshot)
  shield.addEventListener('close',()=>{revision++;ip.textContent='';permissionsList.replaceChildren();headline.textContent=''})
  const links=el('div',shieldForm);links.className='row'
  report.after(links)
  links.append(document.getElementById('krDnsOpen'),document.getElementById('krPrivacyOpen'))
 }
