;(()=>{
 function openImport(){
  const host=el('dialog',document.body);host.id='krImport'
  host.style.maxHeight='85vh';host.style.overflowY='auto'
  const form=el('form',host)
  el('h2',form,tr('Перенос из браузера','Import from a browser'))
  el('small',form,tr('Выбери HTML-файл закладок из Chrome, Яндекс Браузера, Edge, Brave, Opera или Firefox. Добавим их в отдельную папку.','Choose a bookmarks HTML file from Chrome, Yandex Browser, Edge, Brave, Opera or Firefox. Bookmarks are added in a new folder.'))
  const label=el('label',form,tr('Название папки','Folder name'))
  const name=el('input',label);name.value=tr('Импорт','Imported')+' · '+new Date().toLocaleDateString();name.maxLength=120
  const file=el('input',form);file.type='file';file.accept='.html,.htm';file.id='krHtml'
  let rows=null
  const report=el('p',form);report.setAttribute('role','status')
  const sample=el('div',form);sample.style.cssText='max-height:150px;overflow:auto;overflow-wrap:anywhere'
  const row=el('div',form);row.className='row'
  function action(parent,title,callback){
   const b=el('button',parent,title);b.type='button';b.onclick=callback;return b
  }
  action(row,tr('Пароли из CSV','Passwords from CSV'),()=>location.assign('chrome://password-manager/settings'))
  action(row,tr('Другие данные','Other data'),()=>location.assign('chrome://settings/importData'))
  const buttons=el('footer',form)
  action(buttons,tr('Закрыть','Close'),()=>host.close())
  const proceed=el('button',buttons,tr('Проверить файл','Inspect file'));proceed.className='primary'
  file.onchange=()=>{rows=null;report.textContent='';sample.replaceChildren();proceed.textContent=tr('Проверить файл','Inspect file')}
  form.onsubmit=async event=>{
   event.preventDefault()
   if(proceed.disabled)return
   proceed.disabled=true
   try{
    const input=file.files[0]
    if(!input||input.size>16*1024*1024||!input.size)throw Error(tr('Выбери HTML до 16 МБ','Choose HTML up to 16 MB'))
    if(!name.value.trim())throw Error(tr('Укажи название папки','Enter a folder name'))
    if(rows){
     rows[0].title=name.value.trim()
     await window.krPortable({op:'portable-restore',data:{bookmarks:rows}})
     report.textContent=tr('Готово. Открой панель сайтов в меню KR.','Imported. Open Sites panel from KR.')
     file.disabled=true;name.disabled=true;proceed.hidden=true;sample.replaceChildren();rows=null
     return
    }
    const parsed=await window.krPortable({op:'preview-html',html:await input.text()})
    if(!host.open||file.files[0]!==input)return
    const staged=[{title:name.value,parent:-2}],folders=new Map(),urls=new Map()
    let count=0,duplicate=0
    const folder=(parent,title)=>{
     if(!folders.has(parent))folders.set(parent,new Map())
     const children=folders.get(parent)
     if(!children.has(title))children.set(title,staged.push({parent,title})-1)
     return children.get(title)
    }
    for(const item of parsed.items){
     let parent=0
     for(const part of item.path)parent=folder(parent,part)
     if(!item.url){folder(parent,item.title);continue}
     if(!urls.has(parent))urls.set(parent,new Set())
     if(urls.get(parent).has(item.url)){duplicate++;continue}
     urls.get(parent).add(item.url)
     staged.push({parent,url:item.url,title:item.title||item.url});count++
     if(count<=12)el('div',sample,item.title+' · '+new URL(item.url).hostname)
    }
    if(!count||staged.length>30000)throw Error(tr('Нет подходящих ссылок или превышен предел 30 000 записей','No supported links or more than 30,000 entries'))
    report.textContent=tr('Закладок · ','Bookmarks · ')+count+tr('   Пропущено · ','   Skipped · ')+(duplicate+parsed.skipped)
    rows=staged;proceed.textContent=tr('Добавить закладки','Add bookmarks')
   }catch(e){report.textContent=e.message}
   finally{proceed.disabled=false}
  }
  host.onclose=()=>host.remove()
  host.showModal()
 }
 const settings=$('#settings').onclick
 $('#settings').onclick=()=>{
  settings()
  if(!window.krPortable)return
  const btn=el('button',$('#fields'),tr('Перенос из браузера','Import from a browser'))
  btn.id='krImportOpen';btn.type='button';btn.onclick=()=>{dialog.close();openImport()}
 }
})()
