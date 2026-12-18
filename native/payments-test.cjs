// Synthetic test data, local profiles only. Never read a daily-use profile.
const {chromium}=require('playwright-core'),{DatabaseSync}=require('node:sqlite')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const profile=fs.mkdtempSync(path.resolve('work/cvc-'))
const exe=path.resolve('native/src/out/KR/chrome.exe')
const fixture={name:'KR TEST',cardNumber:'4111111111111111',expirationYear:'2035',expirationMonth:'10',nickname:'Fixture'}
async function visit(action){
 const context=await chromium.launchPersistentContext(profile,{executablePath:exe,chromiumSandbox:true,headless:true,ignoreDefaultArgs:true,args:[
 '--headless=new','--remote-debugging-pipe','--no-first-run','--no-default-browser-check','--user-data-dir='+profile,
 '--host-resolver-rules=MAP * ~NOTFOUND','--lang=ru'
 ]})
 try{
  const p=await context.newPage()
  await p.goto('chrome://settings/payments')
  await p.locator('settings-payments-page').waitFor({state:'attached',timeout:15000})
  assert.equal(await p.locator('#cvcStorageToggle').count(),0)
  await p.waitForFunction(async()=>{
   try{return Array.isArray(await chrome.autofillPrivate.getCreditCardList())}catch{return false}
  },null,{timeout:10000})
  const initial=await p.evaluate(async()=> (await chrome.settingsPrivate.getPref('autofill.payment_cvc_storage')).value)
  assert.equal(initial,false)
  await action(p)
 }finally{await context.close()}
}
function inspect(count){
 const db=new DatabaseSync(path.join(profile,'Default','Web Data'),{readOnly:true})
 try{
  for(const table of ['local_stored_cvc','server_stored_cvc']){
   assert.equal(db.prepare('SELECT count(*) AS n FROM '+table).get().n,0,table)
  }
  const rows=db.prepare('SELECT card_number_encrypted AS ciphertext FROM credit_cards').all()
  assert.equal(rows.length,count)
  for(const {ciphertext} of rows){
   assert(ciphertext.length>0)
   assert(!Buffer.from(ciphertext).includes(fixture.cardNumber))
   assert(!Buffer.from(ciphertext).includes(Buffer.from(fixture.cardNumber,'utf16le')))
  }
  console.log('Cards',count,'local and server CVC rows 0')
 }finally{db.close()}
}
async function waitCard(p,nickname){
 await p.waitForFunction(async label=>{
  const cards=await chrome.autofillPrivate.getCreditCardList()
  return label?cards.length===1&&cards[0].nickname===label:cards.length===0
 },nickname,{timeout:12000})
}
;(async()=>{
 await visit(async p=>{
  await waitCard(p,null)
  await p.evaluate(card=>chrome.autofillPrivate.saveCreditCard({...card,cvc:'123'}),fixture)
  await waitCard(p,fixture.nickname)
 })
 inspect(1)
 await visit(async p=>{
  await waitCard(p,fixture.nickname)
  await p.evaluate(async()=>{
   const [card]=await chrome.autofillPrivate.getCreditCardList()
   if(card.cvc)throw Error('Unexpected CVC after restart')
   chrome.autofillPrivate.saveCreditCard({guid:card.guid,nickname:'Changed',cvc:'456'})
  })
  await waitCard(p,'Changed')
 })
 inspect(1)
 await visit(async p=>{
  await waitCard(p,'Changed')
  await p.evaluate(async()=>{
   const [card]=await chrome.autofillPrivate.getCreditCardList()
   if(card.cvc)throw Error('Unexpected CVC after edit')
   chrome.autofillPrivate.removePaymentsEntity(card.guid)
  })
  await waitCard(p,null)
 })
 inspect(0)
 console.log('No CVC toggle, synthetic add, edit, delete and persistence OK')
})().catch(e=>{console.error(e.stack.slice(0,700));process.exitCode=1})
