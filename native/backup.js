// KR Board v1. The header authenticates the format, salt and nonce.
const boardBackup=(()=>{
 const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true})
 const magic=enc.encode('KRBOARD1'),extended=enc.encode('KRBOARD2')
 const defaults={tiles:[],engine:0,cols:5,size:112,ice:'#a8cfe0',bg:'',dim:55}
 const invalid=()=>{throw Error(tr('Неподдерживаемый формат копии табло','Unsupported board backup format'))}
 async function derive(password,salt,usage){
  const bytes=enc.encode(password)
  try{
   const material=await crypto.subtle.importKey('raw',bytes,'PBKDF2',false,['deriveKey'])
   return await crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,[usage])
  }finally{bytes.fill(0)}
 }
 function checkImage(s){
  if(s===undefined||s==='')return ''
  if(typeof s!=='string'||!/^data:image\/(png|webp|jpeg);base64,[a-zA-Z0-9+/]+={0,2}$/.test(s))invalid()
  return s
 }
 function validate(record){
  if(!record||![1,2].includes(record.version)||(!record.tiles&&!record.appearance&&!record.profile))invalid()
  const result={}
  if(record.version===2){
   const profile=record.profile
   if(!profile||typeof profile!=='object'||Array.isArray(profile)||!Object.keys(profile).length||
      Object.keys(profile).some(k=>!['tabs','bookmarks','rules','prefs'].includes(k)))invalid()
   for(const key of ['tabs','bookmarks']){
    if(key in profile&&!Array.isArray(profile[key]))invalid()
   }
   if('rules' in profile&&typeof profile.rules!=='string')invalid()
   if('prefs' in profile&&(!profile.prefs||typeof profile.prefs!=='object'))invalid()
   result.profile=profile
  }else if(record.profile)invalid()
  if(record.tiles!==undefined){
   if(!Array.isArray(record.tiles))invalid()
   const ids=new Set()
   result.tiles=record.tiles.map(t=>{
    if(!t||typeof t.id!=='string'||!t.id||ids.has(t.id)||typeof t.name!=='string'||typeof t.url!=='string')invalid()
    ids.add(t.id)
    const u=new URL(t.url)
    if(!['http:','https:'].includes(u.protocol)||u.username||u.password)invalid()
    if(typeof (t.group??'')!=='string'||typeof (t.folder??'')!=='string')invalid()
    return {id:t.id,name:t.name,url:u.href,group:t.group??'',folder:t.folder??'',pic:checkImage(t.pic)}
   })
  }
  if(record.appearance!==undefined){
   const {cols,size,ice,engine,bg}=record.appearance
   if(!Number.isInteger(cols)||cols<1||cols>10||!Number.isInteger(size)||size<84||size>220||
      typeof ice!=='string'||!/^#[0-9a-f]{6}$/i.test(ice)||![0,1,2].includes(engine))invalid()
   const dim=record.appearance.dim??55
   if(!Number.isInteger(dim)||dim<15||dim>90)invalid()
   Object.assign(result,{cols,size,ice,engine,dim,bg:checkImage(bg)})
  }
  return result
 }
 async function seal(password,includeTiles,includeStyle,profile){
  if(!includeTiles&&!includeStyle&&!profile)throw Error(tr('Выбери данные для копии','Select at least one item to back up'))
  if(password.length<12)throw Error(tr('Для копии нужен пароль от 12 символов','Use at least 12 characters for your backup password'))
  const {tiles,...appearance}=await boardStore.get(defaults)
  const payload=profile?{version:2,profile}:{version:1}
  if(includeTiles)payload.tiles=tiles
  if(includeStyle)payload.appearance=appearance
  validate(payload)
  const header=crypto.getRandomValues(new Uint8Array(36))
  header.set(profile?extended:magic)
  const key=await derive(password,header.slice(8,24),'encrypt')
  const plain=enc.encode(JSON.stringify(payload))
  try{
   const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv:header.slice(24),additionalData:header,tagLength:128},key,plain)
   return new Blob([header,cipher],{type:'application/octet-stream'})
  }finally{plain.fill(0)}
 }
 async function unseal(password,file){
  if(!file||file.size<52)invalid()
  const bytes=new Uint8Array(await file.arrayBuffer()),header=bytes.slice(0,36)
  if(![magic,extended].some(m=>m.every((n,i)=>n===header[i])))invalid()
  const key=await derive(password,header.slice(8,24),'decrypt')
  let plain
  try{
   plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:header.slice(24),additionalData:header,tagLength:128},key,bytes.subarray(36)))
  }catch{throw Error(tr('Неверный пароль или файл повреждён','Incorrect password or damaged file'))}
  try{return validate(JSON.parse(dec.decode(plain)))}finally{plain.fill(0)}
 }
 function open(restore){
  const sheet=el('dialog',document.body)
  const form=el('form',sheet)
  el('h2',form,restore?tr('Восстановить данные','Restore data'):tr('Зашифрованная копия','Encrypted backup'))
  const field=(name,type,id)=>{
   const label=el('label',form,name)
   const input=el('input',label)
   input.type=type;input.id=id
   if(type==='checkbox'){input.checked=true;input.style.width='auto';input.style.float='right'}
   else input.required=true
   if(type==='password')input.autocomplete='new-password'
   return input
  }
  const file=restore?field(tr('Файл KRBOARD','KRBOARD file'),'file','krFile'):null
  if(file)file.accept='.krboard'
  const tiles=restore?null:field(tr('Сайты, папки и разделы','Sites, folders and sections'),'checkbox','krSites')
  const style=restore?null:field(tr('Оформление и поисковик','Appearance and search engine'),'checkbox','krStyle')
  const choices={}
  if(!restore&&window.krPortable){
   for(const [key,name] of Object.entries({
    bookmarks:tr('Локальные закладки и папки','Local bookmarks and folders'),
    tabs:tr('Вкладки этого окна и закрепление','This window and pinned tabs'),
    rules:tr('Правила фильтра и исключения','Filter rules and exceptions'),
    prefs:tr('Громкость, темы сайтов, сортировка, язык','Sound, site themes, folders, language')
   })){
    choices[key]=field(name,'checkbox','krCopy-'+key)
    choices[key].checked=false
   }
  }
  sheet.style.maxHeight='88vh'
  sheet.style.overflowY='auto'
  const pass=field(tr('Пароль восстановления','Recovery password'),'password','krPassword')
  const repeat=restore?null:field(tr('Повтор пароля','Confirm password'),'password','krRepeat')
  el('small',form,restore?tr('Перед записью появится список изменений.','You can review the changes before restoring.'):tr('Минимум 12 символов. Без пароля восстановление невозможно.','At least 12 characters. Your password is required to restore the backup.'))
  const status=el('p',form);status.setAttribute('role','alert')
  const buttons=el('footer',form),cancel=el('button',buttons,tr('Отмена','Cancel'))
  cancel.type='button';cancel.onclick=()=>sheet.close()
  const go=el('button',buttons,restore?tr('Проверить','Check backup'):tr('Сохранить файл','Save file'))
  go.className='primary'
  let pending=null
  sheet.onclose=()=>{pending=null;form.reset();sheet.remove()}
  form.onsubmit=async e=>{
   e.preventDefault()
   if(go.disabled)return
   go.disabled=true
   try{
    status.style.color='#9ecae8'
    if(restore){
     status.textContent=pending?tr('Восстанавливаю выбранные разделы…','Restoring selected sections…'):tr('Проверяю и расшифровываю файл…','Checking and decrypting backup…')
     const result=pending||await unseal(pass.value,file.files[0])
     if(!sheet.open)return
     const sections=[]
     if(result.tiles)sections.push(tr('Сайты и папки (','Sites and folders (')+result.tiles.length+tr(' плиток)',' tiles)'))
     if(result.ice)sections.push(tr('Оформление и поисковик','Appearance and search engine'))
     if(result.profile&&!pending){
      const p=result.profile
      status.textContent=tr('Выбери, что восстановить. Текущие закладки и вкладки сохранятся. Остальные выбранные настройки будут заменены.','Choose what to restore. Bookmarks and tabs are added. Selected settings are replaced.')
      for(const [key,title] of Object.entries({
       bookmarks:tr('Добавить закладки и папки','Append bookmarks and folders'),
       tabs:tr('Открыть сайты из копии','Open sites from the backup'),
       rules:tr('Заменить правила и исключения','Replace rules and exceptions'),
       prefs:tr('Заменить настройки сайтов, приватности и языка','Replace site, privacy and language settings')
      })){
       if(!(key in p))continue
       const box=field(title+(Array.isArray(p[key])?' · '+p[key].length:''),'checkbox','krRestore-'+key)
       box.checked=key!=='tabs'&&key!=='rules'
       choices[key]=box
       buttons.before(box.parentElement)
       if(key==='tabs'){
        const urls=el('details',form)
        el('summary',urls,tr('Адреса для открытия','URLs to open'))
        for(const tab of p.tabs)el('div',urls,tab.url)
        urls.style.overflowWrap='anywhere'
        buttons.before(urls)
       }
      }
      if(p.prefs&&Array.isArray(p.prefs.nuc)&&p.prefs.nuc.length){
       const nucList=p.prefs.nuc.slice(0,5).join(', ')+(p.prefs.nuc.length>5?'…':'')
       const nucBox=field(tr('⚠ Подтвердить замену доверенных хостов НУЦ Минцифры (','⚠ Confirm replacing trusted NUC CA hosts (')+p.prefs.nuc.length+': '+nucList+')','checkbox','krRestore-confirmNuc')
       nucBox.checked=false
       choices.confirmNuc=nucBox
       buttons.before(nucBox.parentElement)
      }
      if(p.prefs&&p.prefs.videoTranslate&&typeof p.prefs.videoTranslate.provider==='string'&&p.prefs.videoTranslate.provider){
       const votBox=field(tr('⚠ Подтвердить замену внешнего провайдера видеоперевода (','⚠ Confirm replacing external video translation provider (')+p.prefs.videoTranslate.provider+')','checkbox','krRestore-confirmVotProvider')
       votBox.checked=false
       choices.confirmVotProvider=votBox
       buttons.before(votBox.parentElement)
      }
      if(sections.length){
       const board=field(sections.join(' · '),'checkbox','krRestore-board')
       choices.board=board
       buttons.before(board.parentElement)
      }
      file.disabled=true;pass.value='';pass.disabled=true
      go.textContent=tr('Восстановить выбранное','Restore selected')
      pending=result
      return
     }
     if(result.profile){
      const data=Object.fromEntries(Object.entries(result.profile).filter(([key])=>choices[key]?.checked))
      if(!Object.keys(data).length&&!choices.board?.checked)throw Error(tr('Выбери данные','Select data'))
      if(Object.keys(data).length){
       const confirmNuc=!!choices.confirmNuc?.checked
       const confirmVotProvider=!!choices.confirmVotProvider?.checked
       await window.krPortable({op:'portable-restore',data,confirmNuc,confirmVotProvider})
       for(const key of Object.keys(data)){choices[key].checked=false;choices[key].disabled=true}
      }
      if(choices.board?.checked){
       const {profile,...board}=result
       await boardStore.set(board)
      }
     }else{
     if(!confirm(tr('Заменить текущие данные из копии?\n','Restore the following data?\n')+sections.join('\n')+tr('\nТекущие значения будут перезаписаны.','\nCurrent values will be overwritten.')))return
     await boardStore.set(result)
     }
    }else{
     if(pass.value!==repeat.value)throw Error(tr('Пароли не совпадают','Passwords do not match'))
     if(pass.value.length<12)throw Error(tr('Минимум 12 символов','At least 12 characters'))
     const options=Object.fromEntries(Object.entries(choices).map(([k,v])=>[k,v.checked]))
     const wantProfile=Object.values(options).some(Boolean)
     if(wantProfile){
      status.textContent=options.history?tr('Собираю данные профиля и историю посещений…','Collecting profile data and browsing history…'):tr('Собираю данные профиля…','Collecting profile data…')
     }
     const snapshot=wantProfile?await window.krPortable({op:'portable-read',...options}):null
     if(snapshot?.skipped&&!confirm(tr('Пропущено служебных или неподдерживаемых адресов: ','Skipped internal or unsupported URLs: ')+snapshot.skipped))return
     status.textContent=tr('Шифрую резервную копию (AES-256-GCM)…','Encrypting backup (AES-256-GCM)…')
     const file=await seal(pass.value,tiles.checked,style.checked,snapshot?.data)
     if(!sheet.open)return
     const blobUrl=URL.createObjectURL(file)
     const filename='KRbrowser-'+new Date().toISOString().slice(0,10)+'.krboard'
     const link=document.createElement('a')
     link.href=blobUrl
     link.download=filename
     link.style.display='none'
     document.body.appendChild(link)
     link.click()
     setTimeout(()=>{link.remove();URL.revokeObjectURL(blobUrl)},60000)
     status.style.color='#8ff5cb'
     status.textContent=tr('✓ Файл сохраняется: ','✓ Downloading backup: ')+filename
     await new Promise(r=>setTimeout(r,350))
    }
    sheet.close()
   }catch(err){status.style.color='#ffbbab';status.textContent=err.message||tr('Ошибка операции','Operation failed')}
   finally{go.disabled=false}
  }
  sheet.showModal()
 }
 const settings=$('#settings').onclick
 $('#settings').onclick=()=>{
  settings()
  const row=el('div',$('#fields'));row.className='row'
  for(const restore of [false,true]){
   const btn=el('button',row,restore?tr('Восстановить','Restore'):tr('Создать копию','Back up'))
   btn.type='button';btn.onclick=()=>{dialog.close();open(restore)}
  }
 }
 window.krOpenBackup=open
 window.krBoardStore=boardStore
 return {seal,unseal,open}
})()
