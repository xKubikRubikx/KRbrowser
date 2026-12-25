 {
  const dlg=el('dialog',document.body);dlg.id='krUpdateDlg'
  const form=el('form',dlg);form.method='dialog'
  el('h2',form,tr('Обновления KRbrowser','KRbrowser updates'))
  const cur=el('p',form,'…');cur.id='krUpdCurrent'
  el('small',form,tr('Проверка выполняется только по нажатию кнопки. Скачанные файлы никогда не запускаются автоматически; перед установкой сверяется SHA-256. Профиль Data сохраняется.','Checks run only when you click. Downloaded packages are never auto-executed; SHA-256 is verified first. Your Data profile is preserved.'))
  const lUrl=el('label',form,tr('URL манифеста обновлений (JSON)','Update manifest URL (JSON)'))
  const iUrl=el('input',lUrl);iUrl.id='krUpdUrl';iUrl.type='url';iUrl.placeholder='https://.../manifest.json'
  const actRow=el('div',form);actRow.className='row'
  const saveUrlBtn=el('button',actRow,tr('Сохранить URL','Save URL'));saveUrlBtn.type='button';saveUrlBtn.id='krUpdSave'
  const checkBtn=el('button',actRow,tr('Проверить обновления','Check for updates'));checkBtn.type='button';checkBtn.className='primary';checkBtn.id='krUpdCheck'
  const info=el('div',form);info.id='krUpdInfo';info.style.cssText='margin:12px 0;padding:12px;border-radius:14px;background:#111821;border:1px solid #ffffff14;overflow-wrap:anywhere'
  info.hidden=true
  const lSha=el('label',form,tr('Эталонный SHA-256 пакета','Expected package SHA-256'))
  const iSha=el('input',lSha);iSha.id='krUpdSha';iSha.placeholder='64 hex'
  const lPkg=el('label',form,tr('Проверить скачанный файл (.zip / .msi)','Verify downloaded package (.zip / .msi)'))
  const iPkg=el('input',lPkg);iPkg.id='krUpdFile';iPkg.type='file';iPkg.accept='.zip,.msi'
  const verifyRes=el('p',form,'');verifyRes.id='krUpdVerify';verifyRes.setAttribute('role','status')
  const foot=el('footer',form);foot.className='row'
  const cls=el('button',foot,tr('Закрыть','Close'));cls.type='button';cls.onclick=()=>dlg.close()

  async function openUpd(){
   info.hidden=true;verifyRes.textContent='';iPkg.value='';dlg.showModal()
   const r=await call({op:'update-read'}).catch(()=>null)
   if(!r||!r.ok){cur.textContent=tr('Не удалось прочитать сведения о версии','Failed to read version info');return}
   cur.textContent=tr('Текущая версия: KRbrowser ','Current version: KRbrowser ')+r.current+' · Chromium '+r.chromium
   iUrl.value=r.url||''
  }
  saveUrlBtn.onclick=async()=>{
   verifyRes.textContent=''
   const r=await call({op:'update-set',url:iUrl.value.trim()}).catch(()=>null)
   verifyRes.textContent=r&&r.ok?tr('Адрес манифеста сохранён','Manifest URL saved'):tr('Допустим только HTTPS или http://127.0.0.1','Only HTTPS or http://127.0.0.1 is allowed')
  }
  checkBtn.onclick=async()=>{
   checkBtn.disabled=true;verifyRes.textContent='';info.hidden=false;info.textContent=tr('Проверяю…','Checking…')
   const r=await call({op:'update-check'}).catch(()=>null)
   checkBtn.disabled=false
   if(!r||!r.ok){
    const msg=r?.error==='no-manifest'?tr('Сначала укажи и сохрани URL манифеста.','Set and save a manifest URL first.'):tr('Не удалось получить манифест обновлений.','Could not fetch update manifest.')
    info.textContent=msg;return
   }
   iSha.value=r.sha256
   info.replaceChildren()
   el('strong',info,r.available?tr('Доступна новая версия: ','New version available: ')+r.version:tr('Установлена актуальная версия: ','Up to date: ')+r.current)
   if(r.notes){const p=el('p',info,r.notes);p.style.margin='6px 0'}
   el('small',info,'SHA-256: '+r.sha256)
  }
  iPkg.onchange=async()=>{
   const f=iPkg.files[0]
   if(!f)return
   verifyRes.textContent=tr('Вычисляю SHA-256…','Computing SHA-256…')
   try{
    const buf=await f.arrayBuffer()
    const digest=await crypto.subtle.digest('SHA-256',buf)
    const hex=[...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('').toUpperCase()
    const expected=iSha.value.trim().toUpperCase()
    if(!expected){
     verifyRes.textContent='SHA-256: '+hex
    }else if(hex===expected){
     verifyRes.textContent=tr('SHA-256 подтверждён. Пакет подлинный. Обнови через native/update-apply.ps1 или MSI без потери Data.','SHA-256 verified. Package intact. Apply via native/update-apply.ps1 or MSI without losing Data.')
    }else{
     verifyRes.textContent=tr('Ошибка целостности SHA-256! Файл повреждён или подменён.','SHA-256 integrity mismatch! File is damaged or tampered.')
    }
   }catch{verifyRes.textContent=tr('Не удалось прочитать файл','Failed to read file')}
  }
  const prevSettings=$('#settings').onclick
  $('#settings').onclick=()=>{
   prevSettings()
   const b=el('button',$('#fields'),tr('Обновления','Updates'))
   b.id='krUpdOpen';b.type='button';b.onclick=()=>{dialog.close();openUpd()}
  }
 }
