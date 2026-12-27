 // Uses the authenticated WebUI binding. No page URLs or request logs leave the profile.
 const shieldButton=el('button',$('nav'),tr('Защита','Shield'))
 shieldButton.id='krShieldOpen'
 $('#language').before(shieldButton)
 const shield=el('dialog',document.body)
 shield.id='krShield'
 const shieldForm=el('form',shield)
 el('h2',shieldForm,tr('Реклама и трекеры','Ads and trackers'))
 const report=el('p',shieldForm)
 const checkLabel=el('label',shieldForm,tr('Блокировать сторонние домены','Block third-party domains'))
 const filtering=el('input',checkLabel);filtering.type='checkbox'
 function area(label,example){
  const l=el('label',shieldForm,label)
  const a=el('textarea',l);a.placeholder=example;a.rows=4;a.spellcheck=false
  return a
 }
 const sites=area(tr('Отключить на сайтах · один адрес на строку','Disable on sites · one domain per line'),'example.org')
 const enabledSites=area(tr('Включить на отдельных поддоменах','Enable on specific subdomains'),'media.example.org')
 enabledSites.rows=2
 const filters=area(tr('Мои правила · блокировка и разрешение','My rules · block and allow'),'||ads.example.org^\n@@||player.ads.example.org^')
 el('small',shieldForm,tr('Доменные правила EasyList и EasyPrivacy. Счётчики относятся к основному сетевому контексту с его запуска.','Domain rules from EasyList and EasyPrivacy. Counts cover the default network context since startup.'))
 const shieldNotice=el('p',shieldForm)
 shieldNotice.setAttribute('role','alert')
 const bar=el('footer',shieldForm)
 const back=el('button',bar,tr('Закрыть','Close'));back.type='button';back.onclick=()=>shield.close()
 const apply=el('button',bar,tr('Сохранить','Save'));apply.className='primary'
 let prior=null
 async function shieldCall(save){
  apply.disabled=true
  shieldNotice.textContent=''
  try{
   let request={op:'shield-read'}
   if(save){
    const clean=value=>value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
    const parseSites=(value,prefix)=>clean(value).map(s=>{
     const parsed=new URL(s.includes('://')?s:'https://'+s)
     if(!['http:','https:'].includes(parsed.protocol)||parsed.username||parsed.password||!parsed.hostname.includes('.'))throw Error()
     return prefix+parsed.hostname.replace(/[.]$/,'')
    })
    const except=parseSites(sites.value,'site:')
    const include=parseSites(enabledSites.value,'on:')
    const custom=clean(filters.value)
    if(custom.some(x=>!x.startsWith('!')&&!/^(?:@@)?\|\|[a-zA-Z0-9.-]+\^$/.test(x)))throw Error()
    const rules=[...(filtering.checked?[]:['off']),...except,...include,...custom.map(s=>s.startsWith('!')?s:s.toLowerCase())].join('\n')
    request={op:'shield-save',rules,previous:prior}
   }
   const result=await call(request)
   if(!result.ok){
    if(result.error==='conflict'){prior=null;shieldNotice.textContent=tr('Проверь объём правил или заново открой панель.','Check rule size or reopen the panel.');return}
    throw Error()
   }
   prior=result.rules
   const rows=prior.split('\n').filter(Boolean)
   filtering.checked=!rows.includes('off')
   sites.value=rows.filter(s=>s.startsWith('site:')).map(s=>s.slice(5)).join('\n')
   enabledSites.value=rows.filter(s=>s.startsWith('on:')).map(s=>s.slice(3)).join('\n')
   filters.value=rows.filter(s=>s!=='off'&&!s.startsWith('site:')&&!s.startsWith('on:')).join('\n')
   report.textContent=tr('Реклама ','Ads ')+result.ads+tr(' · Трекеры ',' · Trackers ')+result.trackers+tr(' · Свои правила ',' · My rules ')+result.custom
   if(save)shieldNotice.textContent=tr('Настройки сохранены','Settings saved')
  }catch{
   shieldNotice.textContent=save?tr('Проверь адреса и формат правил.','Check domains and rule syntax.'):tr('Нет связи с сетевым процессом','Network service unavailable')
  }finally{apply.disabled=prior===null}
 }
 shieldButton.onclick=()=>{
  prior=null;report.textContent='…';shieldForm.reset()
  shield.showModal();shieldCall(false)
 }
 shieldForm.onsubmit=e=>{e.preventDefault();if(prior!==null&&!apply.disabled)shieldCall(true)}

 // Scoped trust lives outside the ad rule form, with its own confirmation.
 const trustButton=el('button',shieldForm,tr('Сертификаты сайтов','Site certificates'))
 trustButton.id='krCertificates';trustButton.type='button'
 bar.before(trustButton)
 const trust=el('dialog',document.body);trust.id='krTrust'
 el('h2',trust,tr('Сертификаты НУЦ','Russian Trusted Root CA'))
 el('p',trust,tr('По умолчанию выключено. Разрешай только знакомые адреса. Для каждого указанного хоста KRbrowser сможет принять сертификат, выданный НУЦ Минцифры. Это расширяет доверие для этого сайта.','Off by default. List only sites you trust. KRbrowser will accept certificates issued by Russian Trusted Root CA for these exact hosts, extending trust for them.'))
 el('p',trust,tr('Только этот профиль. Windows, другие адреса и поддомены не меняются. Удали адрес и сохрани, чтобы отозвать доверие.','Only this profile. Windows, other sites and subdomains are unchanged. Remove an entry and save to revoke trust.'))
 const fingerprint=el('details',trust)
 el('summary',fingerprint,'Russian Trusted Root CA · SHA-256')
 el('code',fingerprint,'D2:6D:2D:02:31:B7:C3:9F:92:CC:73:85:12:BA:54:10:35:19:E4:40:5D:68:B5:BD:70:3E:97:88:CA:8E:CF:31').style.overflowWrap='anywhere'
 const hosts=el('textarea',el('label',trust,tr('Адреса .ru, .рф или hdrc.yandex.net · по одному в строке','One host per line · .ru, .рф or hdrc.yandex.net')))
 hosts.rows=5;hosts.spellcheck=false;hosts.style.cssText='display:block;width:100%;margin-top:8px;border:1px solid #455565;border-radius:14px;background:#10151b;color:inherit;padding:12px'
 const note=el('p',trust);note.setAttribute('role','status')
 const actions=el('footer',trust)
 el('button',actions,tr('Закрыть','Close')).onclick=()=>trust.close()
 const update=el('button',actions,tr('Сохранить','Save'));update.className='primary'
 let priorHosts=null
 trustButton.onclick=async()=>{
  priorHosts=null;update.disabled=true;hosts.value='';hosts.disabled=true;note.textContent=''
  trust.showModal()
  try{
   const result=await call({op:'nuc-list'})
   if(!result.ok)throw Error()
   priorHosts=result.hosts;hosts.value=priorHosts.join('\n');hosts.disabled=update.disabled=false
  }catch{note.textContent=tr('Настройки недоступны','Settings unavailable')}
 }
 update.onclick=async()=>{
  if(!priorHosts||update.disabled)return
  const invalid=tr('Укажи только доменное имя без пути и порта.','Enter just the hostname, without a path or port.')
  try{
   const list=[...new Set(hosts.value.split(/\s+/).filter(Boolean).map(value=>{
    if(!/^[a-zа-яё0-9.-]+$/iu.test(value))throw Error(invalid)
    const name=new URL('https://'+value).hostname
    if(!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+(?:ru|xn--p1ai)$/.test(name)&&name!=='hdrc.yandex.net')throw Error(invalid)
    return name
   }))]
   const added=list.filter(n=>!priorHosts.includes(n))
   if(added.length&&!confirm(tr('Разрешить НУЦ выдавать сертификаты для этих адресов?','Trust Russian Trusted Root CA for these sites?')+'\n'+added.join('\n')))return
   update.disabled=hosts.disabled=true
   const result=await call({op:'nuc-set',hosts:list,previous:priorHosts})
   if(!result.ok)throw Error(tr('Изменение не принято. Открой панель заново.','No changes made. Reopen the panel.'))
   priorHosts=result.hosts;hosts.value=priorHosts.join('\n')
   note.textContent=tr('Сохранено. Перезапусти браузер для обновления всех соединений.','Saved. Restart the browser to refresh existing connections.')
  }catch(e){note.textContent=e.message}
  finally{update.disabled=hosts.disabled=false}
 }
 {
 const openDns=el('button',shieldForm,tr('Защищённый DNS','Secure DNS'))
 openDns.type='button';openDns.id='krDnsOpen';bar.before(openDns)
 const dns=el('dialog',document.body);dns.id='krDns'
 const form=el('form',dns)
 el('h2',form,tr('Защищённый DNS','Secure DNS'))
 el('small',form,tr('Настройка общая для профилей этой установки KRbrowser. Windows не изменяется.','Applies to all profiles in this installation. Windows settings remain unchanged.'))
 const state=el('p',form)
 const mode=el('select',el('label',form,tr('Режим','Mode')))
 mode.id='krDnsMode'
 const modes={automatic:tr('Автоматически','Automatic'),secure:'DNS over HTTPS',off:tr('Системный DNS','System DNS')}
 for(const [v,n] of Object.entries(modes))mode.add(new Option(n,v))
 const info=el('small',form)
 const options=el('div',form)
 const provider=el('select',el('label',options,tr('Провайдер','Provider')))
 provider.id='krDnsProvider'
 const endpoint=el('input',el('label',options,tr('Адрес HTTPS','HTTPS endpoint')))
 endpoint.id='krDnsUrl';endpoint.type='text';endpoint.spellcheck=false;endpoint.autocomplete='off'
 endpoint.placeholder='https://dns.example/dns-query'
 const policy=el('a',options,tr('Политика провайдера','Provider privacy policy'))
 policy.target='_blank';policy.rel='noopener noreferrer'
 const notice=el('p',form);notice.setAttribute('role','status')
 const footer=el('footer',form)
 const exit=el('button',footer,tr('Закрыть','Close'));exit.type='button';exit.onclick=()=>dns.close()
 const save=el('button',footer,tr('Сохранить','Save'));save.className='primary'
 let previous=null
 const sync=()=>{
  options.hidden=mode.value!=='secure'
  endpoint.disabled=!!previous?.locked||!!provider.value
  info.textContent=mode.value==='secure'?tr('При недоступности провайдера сайты могут перестать открываться.','Sites may stop loading if the provider is unavailable.'):mode.value==='automatic'?tr('Допускается возврат к обычному DNS.','Allows fallback to ordinary DNS.'):tr('Используются системные настройки разрешения имён.','Uses system name resolution.')
  const found=previous?.providers.find(p=>p.url===provider.value)
  policy.hidden=!found?.policy?.startsWith('https://')
  if(!policy.hidden)policy.href=found.policy
 }
 mode.onchange=sync
 provider.onchange=()=>{if(provider.value)endpoint.value=provider.value;sync()}
 async function loadDns(write){
  save.disabled=true;notice.textContent='…'
  try{
   const cmd=write?{op:'dns-set',mode:mode.value,url:endpoint.value.trim(),previous:previous.url,priorMode:previous.mode}:{op:'dns-get'}
   const result=await call(cmd)
   if(!result.ok)throw Error(result.error)
   previous=result
   mode.value=result.mode||'automatic'
   provider.replaceChildren(new Option(tr('Свой адрес','Custom endpoint'),''))
   for(const item of result.providers)provider.add(new Option(item.title,item.url))
   provider.value=result.providers.some(p=>p.url===result.url)?result.url:''
   endpoint.value=result.url
   state.textContent=tr('Действующий режим Chromium · ','Effective Chromium mode · ')+(modes[result.effective]||result.effective)
   provider.disabled=mode.disabled=result.locked
   notice.textContent=result.locked?tr('Управляется политикой или родительским контролем','Managed by policy or parental controls'):write?tr('Сохранено','Saved'):''
   sync()
  }catch{notice.textContent=tr('Не применено. Проверь HTTPS-адрес или открой настройки заново.','Not applied. Check the HTTPS endpoint or reopen settings.')}
  finally{save.disabled=!previous||previous.locked}
 }
 openDns.onclick=()=>{previous=null;form.reset();dns.showModal();loadDns(false)}
 form.onsubmit=e=>{e.preventDefault();if(!save.disabled)loadDns(true)}
 }
 {
 const key=el('button',shieldForm,tr('Цифровой отпечаток','Fingerprint protection'))
 key.type='button';key.id='krPrivacyOpen';bar.before(key)
 const box=el('dialog',document.body);box.id='krPrivacy'
 box.style.cssText='max-height:86vh;overflow:auto;width:min(500px,94vw)'
 const pane=el('form',box)
 el('h2',pane,tr('Цифровой отпечаток','Fingerprint protection'))
 const levels=[tr('Стандартный','Standard'),tr('Усиленная приватность','Enhanced Privacy'),tr('Максимальная приватность','Maximum Privacy')]
 const selector=el('select',el('label',pane,tr('Для новых страниц','For new pages')))
 selector.id='krPrivacyMode'
 levels.forEach((v,i)=>selector.add(new Option(v,String(i))))
 const desc=el('p',pane)
 selector.onchange=()=>{desc.textContent=[
  tr('Стандартное поведение Chromium без модификации Canvas, Audio, WebGL, WebGPU и WebRTC.','Standard Chromium behavior without Canvas, Audio, WebGL, WebGPU or WebRTC fingerprint modification.'),
  tr('Детерминированный farbling Canvas/Audio/WebGL (API, GPU и видеозвонки WebRTC работают), скрытие WEBGL_debug_renderer_info, ограничение системных шрифтов, стандартизация CPU/RAM/Battery/NetInfo/Speech и Global Privacy Control (Sec-GPC).','Deterministic farbling for Canvas/Audio/WebGL (GPU and WebRTC calls remain functional), hides WEBGL_debug_renderer_info, restricts system fonts, standardizes CPU/RAM/Battery/NetInfo/Speech and sends Global Privacy Control (Sec-GPC).'),
  tr('Усиленный farbling Canvas/Audio/WebGL (API и WebRTC-звонки сохраняют совместимость), отключение WebGPU, строгий набор шрифтов, округление экрана, часовой пояс UTC и блокировка high-entropy JavaScript Client Hints.','Stronger farbling for Canvas/Audio/WebGL (APIs and WebRTC calls remain functional for site compatibility), disables WebGPU, enforces core font list, rounds screen size, sets UTC timezone and blocks high-entropy JavaScript Client Hints.')
 ][selector.selectedIndex]}
 el('small',pane,tr('Измени режим для сайта в меню KR и обнови страницу. Правила применяются к документам, без гарантии полной анонимности.','Override a site via KR, then reload. Document protections do not guarantee anonymity.'))
 const list=el('div',pane),note=el('p',pane)
 note.setAttribute('role','status')
 const controls=el('footer',pane)
 const cancel=el('button',controls,tr('Закрыть','Close'));cancel.type='button';cancel.onclick=()=>box.close()
 const save=el('button',controls,tr('Сохранить','Save'));save.className='primary'
 let prior=null
 async function settings(write){
  save.disabled=true
  try{
   const reset=[...list.querySelectorAll('input:checked')].map(input=>input.value)
   const res=await call(write?{op:'privacy-set',prior,level:Number(selector.value),reset}:{op:'privacy-read'})
   if(!res.ok)throw Error()
   prior=res.privacy
   selector.value=String(prior.default??1);selector.onchange()
   list.replaceChildren()
   if(Object.keys(prior.sites||{}).length)el('p',list,tr('Отметь, чтобы вернуть общий режим','Select to restore the default'))
   for(const [site,mode] of Object.entries(prior.sites||{})){
    const tick=el('input',el('label',list,site+' · '+levels[mode]))
    tick.type='checkbox';tick.style.width='auto';tick.value=site
   }
   note.textContent=write?tr('Сохранено. Обнови открытые страницы.','Saved. Reload open pages.'):''
  }catch{note.textContent=tr('Открой настройки заново.','Reopen the settings.')}
  finally{save.disabled=!prior}
 }
 key.onclick=()=>{prior=null;box.showModal();settings(false)}
 pane.onsubmit=e=>{e.preventDefault();if(!save.disabled)settings(true)}
 }
