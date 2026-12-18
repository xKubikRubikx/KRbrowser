;(()=>{
 const siteStyle=el('button',$('nav'),tr('Цвета сайтов','Site colors'))
 siteStyle.id='krColorsOpen'
 $('#language').before(siteStyle)
 const popup=el('dialog',document.body)
 popup.id='krAppearance'
 const preferences=el('form',popup)
 el('h2',preferences,tr('Цвета сайтов','Site colors'))
 const label=el('label',preferences,tr('Режим по умолчанию','Default mode'))
 const choice=el('select',label)
 const labels=[tr('Автоматический','Automatic'),tr('Принудительно тёмный','Force dark'),tr('Оригинальное оформление','Original colors')]
 labels.forEach((text,n)=>el('option',choice,text).value=n)
 function range(name,min,max,id){
  const l=el('label',preferences,name+' ')
  const output=el('output',l)
  const input=el('input',l);input.type='range';input.min=min;input.max=max;input.id=id
  input.oninput=()=>output.textContent=input.value+'%'
  return input
 }
 const brightness=range(tr('Яркость','Brightness'),85,115,'krBrightness')
 const contrast=range(tr('Контраст','Contrast'),90,120,'krContrast')
 choice.onchange=()=>{brightness.disabled=contrast.disabled=choice.selectedIndex===2}
 el('small',preferences,tr('Регуляторы меняют цвета, которые затемняет браузер. Собственная тёмная тема сайта может выглядеть так же, как раньше.','Controls apply to colors darkened by the browser. A site’s native dark theme may look unchanged.'))
 const overrides=el('div',preferences)
 const notice=el('p',preferences);notice.setAttribute('role','status')
 const buttons=el('footer',preferences)
 const dismiss=el('button',buttons,tr('Закрыть','Close'));dismiss.type='button';dismiss.onclick=()=>popup.close()
 const submit=el('button',buttons,tr('Применить','Apply'));submit.className='primary'
 let last=null
 let reset=new Set()
 async function appearance(save){
  submit.disabled=true;notice.textContent=''
  try{
   const response=await call(save?{op:'theme-save',mode:+choice.value,brightness:+brightness.value,contrast:+contrast.value,previous:last,reset:[...reset]}:{op:'theme-read'})
   if(!response.ok){last=null;notice.textContent=tr('Параметры изменились. Открой окно заново.','Settings changed. Reopen this window.');return}
   last=response.theme;choice.value=last.mode??0;choice.onchange()
   brightness.value=last.brightness??100;brightness.oninput()
   contrast.value=last.contrast??100;contrast.oninput()
   overrides.replaceChildren();reset.clear()
   const entries=Object.entries(last.sites||{})
   if(entries.length)el('p',overrides,tr('Настройки сайтов','Site overrides'))
   for(const [host,value] of entries){
    const item=el('div',overrides);item.className='row'
    el('span',item,host+' · '+labels[value])
    const remove=el('button',item,tr('Сбросить','Reset'))
    remove.type='button';remove.onclick=()=>{reset.add(host);item.hidden=true}
   }
   if(save)notice.textContent=tr('Сохранено','Saved')
  }catch{notice.textContent=tr('Настройки недоступны','Settings unavailable')}
  finally{submit.disabled=last===null}
 }
 siteStyle.onclick=()=>{last=null;popup.showModal();appearance(false)}
 preferences.onsubmit=e=>{e.preventDefault();if(last&&!submit.disabled)appearance(true)}

})()
