// Optional live test. No credentials or real profiles. No TLS error overrides.
// HTTPS response status is irrelevant. The gate is the validated TLS session.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {chromium}=require('playwright-core')
const profile=fs.mkdtempSync(path.resolve('work/ca-test-'))
const executablePath=path.resolve('native/src/out/KR/chrome.exe')
let c,board
async function start(){
 c=await chromium.launchPersistentContext(profile,{executablePath,headless:true,chromiumSandbox:true,ignoreDefaultArgs:true,args:[
 '--headless=new','--user-data-dir='+profile,'--remote-debugging-pipe','--lang=ru','--no-first-run','--no-default-browser-check'
 ]})
 board=c.pages()[0]||await c.waitForEvent('page')
 await board.goto('chrome://new-tab-page-third-party/')
 board.setDefaultTimeout(12000)
 await board.click('#krShieldOpen')
 await board.click('#krCertificates')
 await board.waitForSelector('#krTrust textarea:enabled')
}
async function check(trusted,stage){
 const p=await c.newPage()
 const cdp=await c.newCDPSession(p)
 await cdp.send('Network.enable')
 let secure=false
 cdp.on('Network.responseReceived',({type,response:r})=>{
  if(type==='Document'&&new URL(r.url).hostname==='hdrc.yandex.net'&&r.securityState==='secure'&&r.securityDetails?.issuer==='Russian Trusted Sub CA'){
   secure=true
   console.log(stage,r.securityDetails.protocol,r.securityDetails.issuer,r.status)
  }
 })
 let rejected=false
 try{await p.goto('https://hdrc.yandex.net/',{waitUntil:'commit',timeout:18000})}
 catch(e){
  if(e.message.includes('ERR_CERT_AUTHORITY_INVALID')||(stage==='unrelated'&&/ERR_CERT_(INVALID|NAME_CONSTRAINT_VIOLATION)/.test(e.message)))rejected=e.message.match(/ERR_CERT_[A-Z_]+/)[0]
  else if(!secure||!e.message.includes('ERR_ABORTED'))throw e
 }
 await p.close()
 if(rejected)console.log(stage,rejected)
 assert.equal(Boolean(rejected),!trusted,stage)
 assert.equal(secure,trusted,stage)
}
async function save(hosts,accept=true){
 const field=board.locator('#krTrust textarea')
 await field.fill(hosts)
 if(hosts)board.once('dialog',dialog=>accept?dialog.accept():dialog.dismiss())
 await board.click('#krTrust .primary')
 if(accept)await board.locator('#krTrust [role=status]').filter({hasText:'Сохранено'}).waitFor()
}
;(async()=>{
 await start()
 assert.equal(await board.locator('#krTrust textarea').inputValue(),'')
 await check(false,'empty')
 await save('hdrc.yandex.net',false)
 await c.close()
 await start()
 assert.equal(await board.locator('#krTrust textarea').inputValue(),'')
 await save('example.ru')
 await c.close()
 await start()
 await check(false,'unrelated')
 await save('hdrc.yandex.net')
 await c.close()
 await start()
 assert.equal(await board.locator('#krTrust textarea').inputValue(),'hdrc.yandex.net')
 await check(true,'selected')
 await save('')
 await c.close()
 await start()
 await check(false,'revoked')
 console.log('Fresh profile, cancellation, wrong hostname, scoped opt-in, persistence and revocation OK')
})().catch(e=>{console.error(e.stack.slice(0,750));process.exitCode=1}).finally(async()=>{if(c)await c.close()})
