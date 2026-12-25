 {
  const impBtn=el('button',$('nav'),tr('Импорт','Import'))
  impBtn.id='krAutoImpOpen'
  $('#language').before(impBtn)
  const dlg=el('dialog',document.body);dlg.id='krAutoImpDlg'
  const form=el('form',dlg);form.method='dialog'
  el('h2',form,tr('Перенос из другого браузера','Import from another browser'))
  el('p',form,tr('KRbrowser сам находит установленные браузеры на этом ПК и переносит закладки в 1 клик (исходные данные других браузеров не изменяются).','KRbrowser detects installed browsers on this PC and imports bookmarks in 1 click without modifying source browsers.'))
  const list=el('div',form);list.id='krAutoImportList'
  const status=el('p',form,'');status.id='krAutoImpStatus';status.setAttribute('role','status')
  const extras=el('div',form);extras.className='row'
  const csvBtn=el('button',extras,tr('Пароли (CSV)','Passwords (CSV)'));csvBtn.type='button'
  csvBtn.onclick=()=>location.assign('chrome://password-manager/settings')
  const fileBtn=el('button',extras,tr('Файл HTML / JSON вручную','HTML / JSON file'));fileBtn.type='button'
  fileBtn.onclick=()=>{dlg.close();$('#settings').click();setTimeout(()=>document.getElementById('krImportOpen')?.click(),50)}
  const foot=el('footer',form);foot.className='row'
  const cls=el('button',foot,tr('Закрыть','Close'));cls.type='button';cls.onclick=()=>dlg.close()

  async function renderDetected(){
   list.replaceChildren();status.textContent=tr('Ищу установленные браузеры…','Scanning installed browsers…')
   const r=await call({op:'import-detect'}).catch(()=>null)
   if(!r||!r.ok){status.textContent=tr('Не удалось просканировать браузеры','Scan failed');return}
   if(!r.browsers||!r.browsers.length){
    status.textContent=tr('Другие браузеры с закладками не найдены. Используй кнопку «Файл HTML / JSON вручную».','No other browsers found. Use HTML / JSON file button below.')
    return
   }
   status.textContent=''
   for(const b of r.browsers){
    const row=el('div',list);row.className='kr-browser-row'
    const info=el('div',row)
    el('strong',info,tr(b.nameRu,b.nameEn))
    el('small',info,' · '+b.count+' '+tr('закладок','bookmarks'))
    const go=el('button',row,tr('Перенести в 1 клик','Import now'))
    go.type='button';go.className='primary'
    go.onclick=async()=>{
     go.disabled=true;status.textContent=tr('Переношу закладки…','Importing bookmarks…')
     const res=await call({op:'import-browser',id:b.id}).catch(()=>null)
     if(res&&res.ok){
      go.textContent=tr('Готово ✓','Done ✓')
      status.textContent=tr('Перенесено закладок: ','Imported bookmarks: ')+res.imported+tr('. Открой Закладки или панель сайтов.','. Open Bookmarks or Sites panel.')
     }else{
      go.disabled=false
      status.textContent=tr('Ошибка переноса','Import failed')
     }
    }
   }
  }
  impBtn.onclick=()=>{dlg.showModal();renderDetected()}

  // Subtle 1-click import banner on empty board if other browsers are detected
  setTimeout(async()=>{
   if(document.querySelectorAll('.tile:not(.empty)').length>0)return
   const r=await call({op:'import-detect'}).catch(()=>null)
   if(!r||!r.ok||!r.browsers||!r.browsers.length)return
   const b=el('div',document.body);b.id='krAutoImportBanner'
   const names=r.browsers.map(x=>tr(x.nameRu,x.nameEn)+' ('+x.count+')').join(' · ')
   const txt=el('div',b)
   el('strong',txt,tr('Перенести закладки в 1 клик','Import bookmarks in 1 click'))
   el('small',txt,' — '+names)
   const act=el('button',b,tr('Перенести','Import'))
   act.type='button';act.className='primary';act.onclick=()=>impBtn.click()
   const main=document.querySelector('main')||document.querySelector('header')
   if(main)main.after(b)
  },700)
 }
