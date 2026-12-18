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

