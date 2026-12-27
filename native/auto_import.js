 {
  const impDismissKey='kr-auto-import-dismissed'
  const impBtn=el('button',$('nav'),tr('Импорт','Import'))
  impBtn.id='krAutoImpOpen'
  $('#language').before(impBtn)
  const dlg=el('dialog',document.body);dlg.id='krAutoImpDlg'
  const form=el('form',dlg);form.method='dialog'
  el('h2',form,tr('Перенос из другого браузера','Import from another browser'))
  el('p',form,tr('Содержимое других браузеров НЕ читается до твоего подтверждения. Выбери нужный профиль и категории — исходные браузеры не изменяются.','Data from other browsers is NOT read until you click Import. Choose a profile and categories — source browsers are never modified.'))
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
   list.replaceChildren();status.textContent=tr('Проверяю наличие установленных браузеров…','Checking installed browsers…')
   const r=await call({op:'import-detect'}).catch(()=>null)
   if(!r||!r.ok){status.textContent=tr('Не удалось проверить браузеры','Scan failed');return}
   if(!r.browsers||!r.browsers.length){
    status.textContent=tr('Другие браузеры с профилями не найдены. Используй кнопку «Файл HTML / JSON вручную».','No other browser profiles found. Use HTML / JSON file button below.')
    return
   }
   status.textContent=''
   for(const b of r.browsers){
    const profiles=Array.isArray(b.profiles)&&b.profiles.length?b.profiles:[{id:'Default',hasTablo:!!b.hasTablo,hasBookmarks:!!b.hasBookmarks,hasHistory:!!b.hasHistory}]
    const card=el('div',list);card.className='kr-browser-row kr-browser-card'
    const top=el('div',card);top.className='kr-browser-top'
    const info=el('div',top)
    el('strong',info,tr(b.nameRu,b.nameEn))
    el('small',info,' · '+tr('профилей: ','profiles: ')+profiles.length)
    const go=el('button',top,tr('Перенести','Import'))
    go.type='button';go.className='primary'

    const profRow=el('div',card);profRow.style.cssText='display:flex;align-items:center;gap:8px;margin:8px 0 4px'
    el('small',profRow,tr('Профиль:','Profile:'))
    const profSel=el('select',profRow);profSel.className='kr-profile-select';profSel.style.cssText='flex:1;min-width:0'
    for(const p of profiles){
     const o=el('option',profSel,p.id);o.value=p.id
    }
    if(profiles.length>1){
     const allOpt=el('option',profSel,tr('Все профили (','All profiles (')+profiles.length+')');allOpt.value='all'
    }

    const opts=el('div',card);opts.className='kr-browser-opts'
    const mkOpt=(label)=>{
     const l=el('label',opts);const cb=el('input',l);cb.type='checkbox'
     el('span',l,label)
     return cb
    }
    const cbTablo=mkOpt(tr('Табло','Speed Dial'))
    const cbBm=mkOpt(tr('Закладки','Bookmarks'))
    const cbHist=mkOpt(tr('История','History'))

    function syncProfileAvail(){
     const sel=profSel.value
     const active=sel==='all'?{
      hasTablo:profiles.some(x=>x.hasTablo),
      hasBookmarks:profiles.some(x=>x.hasBookmarks),
      hasHistory:profiles.some(x=>x.hasHistory)
     }:(profiles.find(x=>x.id===sel)||profiles[0])
     cbTablo.disabled=!active.hasTablo;cbTablo.checked=!!active.hasTablo
     cbBm.disabled=!active.hasBookmarks;cbBm.checked=!!active.hasBookmarks
     cbHist.disabled=!active.hasHistory;cbHist.checked=!!active.hasHistory
    }
    profSel.onchange=syncProfileAvail
    syncProfileAvail()

    go.onclick=async()=>{
     if(!cbTablo.checked&&!cbBm.checked&&!cbHist.checked){
      status.textContent=tr('Выбери хотя бы один пункт для переноса.','Select at least one category.')
      return
     }
     go.disabled=true;status.textContent=tr('Переношу данные из ','Importing from ')+tr(b.nameRu,b.nameEn)+' ('+profSel.value+')…'
     const res=await call({op:'import-browser',id:b.id,profile:profSel.value,tablo:cbTablo.checked,bookmarks:cbBm.checked,history:cbHist.checked}).catch(()=>null)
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

  // Dismissible 1-click import banner only when board is empty and user hasn't dismissed it.
  // Never reads bookmarks/tiles content before user explicitly clicks Import.
  setTimeout(async()=>{
   if(localStorage.getItem(impDismissKey)==='1')return
   if(document.querySelectorAll('.tile:not(.empty)').length>0)return
   const r=await call({op:'import-detect'}).catch(()=>null)
   if(!r||!r.ok||!r.browsers||!r.browsers.length)return
   if(localStorage.getItem(impDismissKey)==='1'||document.querySelectorAll('.tile:not(.empty)').length>0)return
   const b=el('div',document.body);b.id='krAutoImportBanner'
   const names=r.browsers.map(x=>tr(x.nameRu,x.nameEn)).join(' · ')
   const txt=el('div',b)
   el('strong',txt,tr('Перенести Табло, закладки и историю в 1 клик','Import tiles, bookmarks & history in 1 click'))
   el('small',txt,' — '+names)
   const actions=el('div',b);actions.className='kr-banner-actions'
   const act=el('button',actions,tr('Выбрать и перенести','Choose & Import'))
   act.type='button';act.className='primary';act.onclick=()=>impBtn.click()
   const dismiss=el('button',actions,'✕')
   dismiss.type='button';dismiss.id='krAutoImportDismiss';dismiss.className='kr-banner-close'
   dismiss.title=tr('Скрыть плашку','Hide banner')
   dismiss.onclick=hideBanner
   const main=document.querySelector('main')||document.querySelector('header')
   if(main)main.after(b)
  },700)
 }
