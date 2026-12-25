 {
  const impDismissKey='kr-auto-import-dismissed'
  const impBtn=el('button',$('nav'),tr('Импорт','Import'))
  impBtn.id='krAutoImpOpen'
  $('#language').before(impBtn)
  const dlg=el('dialog',document.body);dlg.id='krAutoImpDlg'
  const form=el('form',dlg);form.method='dialog'
  el('h2',form,tr('Перенос из другого браузера','Import from another browser'))
  el('p',form,tr('Переносит плитки Табло, закладки и историю в 1 клик (исходные браузеры не изменяются).','Imports Speed Dial tiles, bookmarks and history in 1 click without modifying source browsers.'))
  const list=el('div',form);list.id='krAutoImportList'
  const status=el('p',form,'');status.id='krAutoImpStatus';status.setAttribute('role','status')
  const pwHint=el('small',form,tr('Пароли в Windows защищены шифрованием исходного браузера. Чтобы перенести их: в Яндекс Браузере открой Пароли → Экспорт в CSV, затем нажми «Импорт паролей (CSV)» ниже.','Passwords are encrypted by the source browser. Export them to CSV there, then click Passwords (CSV) below.'))
  pwHint.style.display='block';pwHint.style.opacity='0.82';pwHint.style.margin='8px 0'
  const extras=el('div',form);extras.className='row'
  const csvBtn=el('button',extras,tr('Импорт паролей (CSV)','Passwords (CSV)'));csvBtn.type='button'
  csvBtn.onclick=()=>location.assign('chrome://password-manager/settings')
  const fileBtn=el('button',extras,tr('Файл HTML / JSON вручную','HTML / JSON file'));fileBtn.type='button'
  fileBtn.onclick=()=>{dlg.close();$('#settings').click();setTimeout(()=>document.getElementById('krImportOpen')?.click(),50)}
  const foot=el('footer',form);foot.className='row'
  const cls=el('button',foot,tr('Закрыть','Close'));cls.type='button';cls.onclick=()=>dlg.close()

  function hideBanner(){
   localStorage.setItem(impDismissKey,'1')
   document.getElementById('krAutoImportBanner')?.remove()
  }

  async function renderDetected(){
   list.replaceChildren();status.textContent=tr('Ищу установленные браузеры…','Scanning installed browsers…')
   const r=await call({op:'import-detect'}).catch(()=>null)
   if(!r||!r.ok){status.textContent=tr('Не удалось просканировать браузеры','Scan failed');return}
   if(!r.browsers||!r.browsers.length){
    status.textContent=tr('Другие браузеры с данными не найдены. Используй кнопку «Файл HTML / JSON вручную».','No other browsers found. Use HTML / JSON file button below.')
    return
   }
   status.textContent=''
   for(const b of r.browsers){
    const card=el('div',list);card.className='kr-browser-row kr-browser-card'
    const top=el('div',card);top.className='kr-browser-top'
    const info=el('div',top)
    el('strong',info,tr(b.nameRu,b.nameEn))
    const parts=[]
    if(b.tabloCount>0)parts.push(tr('Табло: ','Tiles: ')+b.tabloCount)
    if(b.count>0)parts.push(tr('Закладки: ','Bookmarks: ')+b.count)
    if(b.hasHistory)parts.push(tr('История','History'))
    el('small',info,' · '+parts.join(' · '))
    const go=el('button',top,tr('Перенести','Import'))
    go.type='button';go.className='primary'

    const opts=el('div',card);opts.className='kr-browser-opts'
    const mkOpt=(label,available,checked)=>{
     const l=el('label',opts);const cb=el('input',l);cb.type='checkbox'
     cb.checked=available&&checked;cb.disabled=!available
     el('span',l,label)
     return cb
    }
    const cbTablo=mkOpt(tr('Табло','Speed Dial')+(b.tabloCount?' ('+b.tabloCount+')':''),b.tabloCount>0,true)
    const cbBm=mkOpt(tr('Закладки','Bookmarks')+(b.count?' ('+b.count+')':''),b.count>0,true)
    const cbHist=mkOpt(tr('История','History'),!!b.hasHistory,true)

    go.onclick=async()=>{
     if(!cbTablo.checked&&!cbBm.checked&&!cbHist.checked){
      status.textContent=tr('Выбери хотя бы один пункт для переноса.','Select at least one category.')
      return
     }
     go.disabled=true;status.textContent=tr('Переношу данные из ','Importing from ')+tr(b.nameRu,b.nameEn)+'…'
     const res=await call({op:'import-browser',id:b.id,tablo:cbTablo.checked,bookmarks:cbBm.checked,history:cbHist.checked}).catch(()=>null)
     if(res&&res.ok){
      let addedTiles=0
      if(Array.isArray(res.tiles)&&res.tiles.length&&typeof mutate==='function'){
       await mutate(rows=>{
        const existing=new Set(rows.map(x=>x.url))
        for(const t of res.tiles){
         if(existing.has(t.url))continue
         existing.add(t.url)
         rows.push({id:crypto.randomUUID(),url:t.url,name:t.name||t.url,group:'',folder:'',pic:''})
         addedTiles++
        }
       })
      }
      hideBanner()
      go.textContent=tr('Готово ✓','Done ✓')
      const summary=[]
      if(cbTablo.checked)summary.push(tr('Табло: ','Tiles: ')+addedTiles)
      if(cbBm.checked)summary.push(tr('закладки: ','bookmarks: ')+(res.bookmarksImported||0))
      if(cbHist.checked)summary.push(tr('история: ','history: ')+(res.historyImported||0))
      status.textContent=tr('Перенесено — ','Imported — ')+summary.join(', ')+'.'
     }else{
      go.disabled=false
      status.textContent=tr('Ошибка переноса или выбранные разделы пусты','Import failed or selected sections are empty')
     }
    }
   }
  }
  impBtn.onclick=()=>{dlg.showModal();renderDetected()}

  // Dismissible 1-click import banner only when board is empty and user hasn't dismissed it
  setTimeout(async()=>{
   if(localStorage.getItem(impDismissKey)==='1')return
   if(document.querySelectorAll('.tile:not(.empty)').length>0)return
   const r=await call({op:'import-detect'}).catch(()=>null)
   if(!r||!r.ok||!r.browsers||!r.browsers.length)return
   if(localStorage.getItem(impDismissKey)==='1'||document.querySelectorAll('.tile:not(.empty)').length>0)return
   const b=el('div',document.body);b.id='krAutoImportBanner'
   const names=r.browsers.map(x=>{
    const extra=x.tabloCount>0?x.tabloCount+' '+tr('табло','tiles'):x.count+' '+tr('закл.','bm')
    return tr(x.nameRu,x.nameEn)+' ('+extra+')'
   }).join(' · ')
   const txt=el('div',b)
   el('strong',txt,tr('Перенести Табло, закладки и историю в 1 клик','Import tiles, bookmarks & history in 1 click'))
   el('small',txt,' — '+names)
   const actions=el('div',b);actions.className='kr-banner-actions'
   const act=el('button',actions,tr('Перенести','Import'))
   act.type='button';act.className='primary';act.onclick=()=>impBtn.click()
   const dismiss=el('button',actions,'✕')
   dismiss.type='button';dismiss.id='krAutoImportDismiss';dismiss.className='kr-banner-close'
   dismiss.title=tr('Скрыть плашку','Hide banner')
   dismiss.onclick=hideBanner
   const main=document.querySelector('main')||document.querySelector('header')
   if(main)main.after(b)
  },700)
 }
