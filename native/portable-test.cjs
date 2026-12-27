const fs=require('fs'),path=require('path'),http=require('http'),{once}=require('events'),assert=require('assert/strict')
const {chromium}=require('playwright-core')
const temp=fs.mkdtempSync(path.resolve('work/portable-')),file=path.join(temp,'fixture.krboard')
const ext=path.join(temp,'driver')
fs.mkdirSync(ext)
fs.writeFileSync(path.join(ext,'manifest.json'),JSON.stringify({manifest_version:3,name:'KR migration fixture',version:'1',permissions:['tabs','bookmarks'],background:{service_worker:'driver.js'}}))
fs.writeFileSync(path.join(ext,'driver.js'),'chrome.runtime.onInstalled.addListener(()=>{})')
const server=http.createServer((req,res)=>res.end('<title>sample</title>'))
const pass='temporary fixture password'
let c,w,p
async function launch(name){
 const profile=path.join(temp,name)
 c=await chromium.launchPersistentContext(profile,{executablePath:path.resolve('native/src/out/KR/chrome.exe'),headless:true,chromiumSandbox:true,ignoreDefaultArgs:true,viewport:{width:1250,height:940},downloadsPath:temp,acceptDownloads:true,args:[
 '--headless=new','--user-data-dir='+profile,'--remote-debugging-pipe','--lang=ru','--load-extension='+ext,'--no-first-run','--no-default-browser-check'
 ]})
 const match=s=>s.url().endsWith('/driver.js')
 w=c.serviceWorkers().find(match)||await c.waitForEvent('serviceworker',{predicate:match,timeout:10000})
 p=c.pages()[0]||await c.waitForEvent('page')
 p.setDefaultTimeout(9000)
 p.on('pageerror',e=>console.log('UI error',e.message.slice(0,160)))
 p.on('dialog',d=>d.accept())
 await p.goto('chrome://new-tab-page-third-party/')
 await p.waitForSelector('#board .tile')
}
async function submit(){
 await p.locator('dialog[open] .primary').last().click()
 await p.waitForTimeout(650)
 const err=await p.locator('dialog[open] [role=alert]').allTextContents()
 if(err.length)console.log(err)
}
;(async()=>{
 server.listen(0,'127.0.0.1');await once(server,'listening')
 const origin='http://127.0.0.1:'+server.address().port
 await launch('source')
 const history=process.argv.includes('--history')
 let stamps=[]
 if(history){
  const page=await c.newPage()
  for(const url of ['/read','/next','/read']){await page.goto(origin+url);await page.waitForTimeout(200)}
  await page.close();await p.bringToFront()
  const snapshot=await p.evaluate(()=>window.krPortable({op:'portable-read',history:true}))
  stamps=snapshot.data.history.filter(v=>v.url===origin+'/read').map(v=>v.at).sort()
  assert.equal(stamps.length,2)
 }
 await w.evaluate(async origin=>{
  const parent=await chrome.bookmarks.create({title:'KR-source-folder'})
  await chrome.bookmarks.create({parentId:parent.id,url:origin+'/book',title:'KR fixture'})
  await chrome.tabs.create({url:origin+'/tab',active:false,pinned:true})
 },origin)
 await p.bringToFront()
 await p.waitForTimeout(650)
 await p.evaluate(origin=>window.krPortable({op:'portable-restore',data:{prefs:{sound:{[origin]:85},theme:{mode:1},folders:8,language:'en'}}}),origin)
 // Test opening via chrome://new-tab-page-third-party/#kr-settings/import (verifies kr:// reverse-rewrite history export fix!)
 if(history){
  await p.goto('chrome://new-tab-page-third-party/#kr-settings/import')
  await p.waitForSelector('#krControlCenter.open')
  await p.locator('#krControlCenter button', {hasText:/Создать копию|Create Backup/}).click()
 }else{
  await p.click('#settings')
  await p.getByRole('button',{name:/Создать копию|Back up/}).click()
 }
 for(const id of ['bookmarks','tabs','rules','prefs'])await p.check('#krCopy-'+id)
 if(history)await p.check('#krCopy-history')
 await p.fill('#krPassword',pass);await p.fill('#krRepeat',pass)
 const [d]=await Promise.all([p.waitForEvent('download',{timeout:10000}),submit()])
 await d.saveAs(file)
 const bytes=fs.readFileSync(file)
 assert.equal(bytes.subarray(0,8).toString(),'KRBOARD2')
 assert(!bytes.includes('KR-source-folder'))
 console.log('Encrypted file',bytes.length)
 await c.close();c=null
 await launch('target')
 await w.evaluate(()=>chrome.bookmarks.create({title:'Existing folder'}))
 await p.goto('chrome://new-tab-page-third-party/#kr-settings/import')
 await p.waitForSelector('#krControlCenter.open')
 await p.locator('#krControlCenter button', {hasText:/Восстановить копию|Restore Backup/}).click()
 await p.setInputFiles('#krFile',file);await p.fill('#krPassword',pass);await submit()
 assert(!await p.isChecked('#krRestore-tabs'));assert(!await p.isChecked('#krRestore-rules'))
 if(history){
  assert(!await p.isChecked('#krRestore-history'))
  await p.check('#krRestore-history')
 }
 await p.check('#krRestore-tabs');await p.check('#krRestore-rules');await submit()
 console.log(await p.evaluate(()=>[...document.querySelectorAll('dialog[open] input')].map(n=>[n.id,n.checkValidity(),n.disabled,n.checked])))
 await p.locator('#krPassword').waitFor({state:'detached',timeout:6000})
 const actual=await w.evaluate(async()=>({
  folders:(await chrome.bookmarks.search('folder')).map(n=>n.title),
  items:await chrome.bookmarks.search('KR fixture'),
  tabs:(await chrome.tabs.query({pinned:true})).map(t=>t.url||t.pendingUrl)
 }))
 assert(actual.folders.includes('Existing folder')&&actual.folders.includes('KR-source-folder'))
 assert.equal(actual.items[0].url,origin+'/book')
 assert(actual.tabs.includes(origin+'/tab'))
 const result=await p.evaluate(()=>window.krPortable({op:'portable-read',prefs:true}))
 assert.equal(result.data.prefs.sound[origin],85)
 assert.equal(result.data.prefs.folders,8)
 if(history){
  const copy=await p.evaluate(()=>window.krPortable({op:'portable-read',history:true}))
  assert.deepEqual(copy.data.history.filter(v=>v.url===origin+'/read').map(v=>v.at).sort(),stamps)
  console.log('Both history visits restored at original times')
 }
 console.log('Bookmarks merged, pinned tab, audio and sorting restored in a new profile')
})().catch(e=>{console.error(e.stack.slice(0,800));process.exitCode=1}).finally(async()=>{if(c)await c.close();server.close()})
