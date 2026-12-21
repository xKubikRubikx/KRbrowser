const fs=require('fs'),path=require('path'),assert=require('assert/strict')
const {chromium}=require('playwright-core')
const profile=fs.mkdtempSync(path.resolve('work/dns-'))
let c
;(async()=>{
 c=await chromium.launchPersistentContext(profile,{executablePath:path.resolve('native/src/out/KR/chrome.exe'),headless:true,chromiumSandbox:true,ignoreDefaultArgs:true,viewport:{width:1280,height:950},args:[
 '--headless=new','--user-data-dir='+profile,'--remote-debugging-pipe','--lang=ru','--no-first-run','--no-default-browser-check'
 ]})
 const p=c.pages()[0]||await c.waitForEvent('page')
 p.setDefaultTimeout(7000)
 p.on('pageerror',e=>console.log(e.message.slice(0,150)))
 await p.goto('chrome://new-tab-page-third-party/')
 async function open(){
  await p.click('#krShieldOpen')
  await p.click('#krDnsOpen')
  await p.waitForSelector('#krDns .primary:enabled')
 }
 await open()
 const count=await p.locator('#krDnsProvider option').count()
 console.log('Provider choices',count)
 assert(count>1)
 await p.selectOption('#krDnsMode','secure')
 await p.fill('#krDnsUrl','http://127.0.0.1/dns-query')
 await p.click('#krDns .primary')
 await p.waitForFunction(()=>/Не применено|Not applied/.test(document.querySelector('#krDns [role=status]').textContent))
 const url='https://127.0.0.1:65534/dns-query'
 await p.fill('#krDnsUrl',url)
 await p.click('#krDns .primary')
 await p.waitForFunction(()=>/Сохранено|Saved/.test(document.querySelector('#krDns [role=status]').textContent))
 await p.reload()
 await open()
 assert.equal(await p.inputValue('#krDnsMode'),'secure')
 assert.equal(await p.inputValue('#krDnsUrl'),url)
 assert.match(await p.locator('#krDns p').first().textContent(),/DNS over HTTPS/)
 console.log('Rejected plain HTTP, persisted custom DoH and verified resolver mode')
})().catch(e=>{console.error(e.stack.slice(0,800));process.exitCode=1}).finally(async()=>{if(c)await c.close()})
