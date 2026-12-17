const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
module.exports=async function(browser,page,url){
 const secret=crypto.randomUUID()
 const snapshot=await page.evaluate(async()=>{await boardStore.set({cols:7,ice:'#cc9955'});return (await boardStore.get('tiles')).tiles.length})
 await page.click('#settings');await page.getByText('Создать копию',{exact:true}).click()
 await page.fill('#krPassword',secret);await page.fill('#krRepeat',secret)
 const done=page.waitForEvent('download')
 await page.getByText('Сохранить файл',{exact:true}).click()
 const download=await done
 const bytes=fs.readFileSync(await download.path())
 assert.equal(bytes.subarray(0,8).toString(),'KRBOARD1')
 for(const term of [secret,'example.org','Pinned','#cc9955'])assert(!bytes.includes(term))
 const independent=crypto.createDecipheriv('aes-256-gcm',crypto.pbkdf2Sync(secret,bytes.subarray(8,24),600000,32,'sha256'),bytes.subarray(24,36))
 independent.setAAD(bytes.subarray(0,36));independent.setAuthTag(bytes.subarray(-16))
 const payload=JSON.parse(Buffer.concat([independent.update(bytes.subarray(36,-16)),independent.final()]))
 assert.equal(payload.tiles.length,snapshot)
 console.log('Downloaded, authenticated and decoded v1 archive independently')
 const fresh=await browser.newContext()
 const p=await fresh.newPage();p.setDefaultTimeout(20000)
 await p.goto(url);await p.waitForSelector('.empty')
 await p.click('#settings');await p.getByText('Восстановить',{exact:true}).click()
 const submit=async (b,key)=>{
  await p.setInputFiles('#krFile',{name:'example.krboard',mimeType:'application/octet-stream',buffer:b})
  await p.fill('#krPassword',key)
  await p.getByText('Проверить',{exact:true}).click()
  await p.waitForFunction(()=>!document.querySelector('#krFile')||!document.querySelector('#krFile').form.querySelector('.primary').disabled)
 }
 const bad=Buffer.from(bytes);bad[47]^=1
 for(const [file,key] of [[bytes,secret+'x'],[bad,secret]]){
  await submit(file,key)
  assert.match(await p.locator('[role=alert]').innerText(),/Неверный пароль/)
  assert.equal(await p.locator('.empty').count(),1)
 }
 p.once('dialog',d=>d.dismiss());await submit(bytes,secret)
 assert.equal(await p.locator('.empty').count(),1)
 p.once('dialog',d=>d.accept());await submit(bytes,secret)
 await p.getByText('Pinned',{exact:true}).waitFor()
 await p.reload();await p.getByText('Pinned',{exact:true}).waitFor()
 const result=await p.evaluate(async()=>{const {tiles,ice,cols}=await boardStore.get({tiles:[],ice:'',cols:0});return [tiles.length,ice,cols]})
 assert.deepEqual(result,[snapshot,'#cc9955',7])
 const partial=await p.evaluate(async pass=>{
  let flags=[]
  for(const include of [true,false]){
   const b=await boardBackup.seal(pass,include,!include)
   const parts=await boardBackup.unseal(pass,b)
   flags.push(Object.hasOwn(parts,'tiles'),Object.hasOwn(parts,'ice'))
  }
  return flags
 },secret)
 assert.deepEqual(partial,[true,false,false,true])
 console.log('Wrong password, corruption, cancellation, fresh storage restore and selective export OK')
 await fresh.close()
}
