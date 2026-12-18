// KR Board v1. The header authenticates the format, salt and nonce.
const boardBackup=(()=>{
 const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true})
 const magic=enc.encode('KRBOARD1')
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
  if(!record||record.version!==1||(!record.tiles&&!record.appearance))invalid()
  const result={}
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
 async function seal(password,includeTiles,includeStyle){
  if(!includeTiles&&!includeStyle)throw Error(tr('Выбери данные для копии','Select at least one item to back up'))
  if(password.length<12)throw Error(tr('Для копии нужен пароль от 12 символов','Use at least 12 characters for your backup password'))
  const {tiles,...appearance}=await boardStore.get(defaults)
  const payload={version:1}
  if(includeTiles)payload.tiles=tiles
  if(includeStyle)payload.appearance=appearance
  validate(payload)
  const header=crypto.getRandomValues(new Uint8Array(36))
  header.set(magic)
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
  if(!magic.every((n,i)=>n===header[i]))invalid()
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
  el('h2',form,restore?tr('Восстановить табло','Restore board'):tr('Зашифрованная копия табло','Encrypted board backup'))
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
  const pass=field(tr('Пароль восстановления','Recovery password'),'password','krPassword')
  const repeat=restore?null:field(tr('Повтор пароля','Confirm password'),'password','krRepeat')
  el('small',form,restore?tr('Перед записью появится список изменений.','You can review the changes before restoring.'):tr('Минимум 12 символов. Без пароля восстановление невозможно.','At least 12 characters. Your password is required to restore the backup.'))
  const status=el('p',form);status.setAttribute('role','alert')
  const buttons=el('footer',form),cancel=el('button',buttons,tr('Отмена','Cancel'))
  cancel.type='button';cancel.onclick=()=>sheet.close()
  const go=el('button',buttons,restore?tr('Проверить','Check backup'):tr('Сохранить файл','Save file'))
  go.className='primary'
  sheet.onclose=()=>{form.reset();sheet.remove()}
  form.onsubmit=async e=>{
   e.preventDefault()
   if(go.disabled)return
   go.disabled=true
   try{
    if(restore){
     const result=await unseal(pass.value,file.files[0])
     if(!sheet.open)return
     const sections=[]
     if(result.tiles)sections.push(tr('Сайты и папки (','Sites and folders (')+result.tiles.length+tr(' плиток)',' tiles)'))
     if(result.ice)sections.push(tr('Оформление и поисковик','Appearance and search engine'))
     if(!confirm(tr('Заменить текущие данные из копии?\n','Restore the following data?\n')+sections.join('\n')+tr('\nТекущие значения будут перезаписаны.','\nCurrent values will be overwritten.')))return
     await boardStore.set(result)
    }else{
     if(pass.value!==repeat.value)throw Error(tr('Пароли не совпадают','Passwords do not match'))
     const file=await seal(pass.value,tiles.checked,style.checked)
     if(!sheet.open)return
     const link=el('a',sheet)
     link.href=URL.createObjectURL(file)
     link.download='KRbrowser-'+new Date().toISOString().slice(0,10)+'.krboard'
     link.click()
     setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    }
    sheet.close()
   }catch(err){status.textContent=err.message}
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
 return {seal,unseal}
})()
