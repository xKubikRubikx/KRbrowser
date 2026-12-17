// Exercise real Chromium APIs from a locally created MV3 extension in a fresh profile.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),http=require('node:http')
const {once}=require('node:events'),assert=require('node:assert/strict'),{chromium}=require('playwright-core')
const preview=process.argv.includes('--preview')
const exe=path.resolve(preview?'release/KRbrowser-0.1-dev/Application/chrome.exe':'native/src/out/KR/chrome.exe')
const root=fs.mkdtempSync(path.resolve('work/session-')),profile=path.join(root,'Data'),ext=path.join(root,'Extension')
fs.mkdirSync(path.join(profile,'Default'),{recursive:true});fs.mkdirSync(ext)
fs.writeFileSync(path.join(profile,'Default','Preferences'),JSON.stringify({background_mode:{enabled:false}}))
fs.writeFileSync(path.join(ext,'manifest.json'),JSON.stringify({
 manifest_version:3,name:'KR local test driver',version:'1.0.0',background:{service_worker:'session-check.js'},
 permissions:['tabs','tabGroups','bookmarks','history','sessions','storage'],host_permissions:['http://127.0.0.1/*']
}))
fs.writeFileSync(path.join(ext,'session-check.js'),"chrome.runtime.onInstalled.addListener(()=>chrome.storage.local.set({installed:true}));chrome.runtime.onStartup.addListener(()=>chrome.storage.local.set({booted:true}))")
const marker=crypto.randomUUID(),sid=crypto.randomUUID()
const server=http.createServer((req,res)=>{
 res.setHeader('Cache-Control','no-store')
 if(req.url==='/sign-in'&&req.method==='POST'){
  res.setHeader('Set-Cookie','fixture='+sid+'; HttpOnly; Max-Age=2400; SameSite=Lax; Path=/')
  res.writeHead(303,{Location:'/alpha'});return res.end()
 }
 const signed=req.headers.cookie==='fixture='+sid
 res.setHeader('Content-Type','text/html; charset=utf-8')
 res.end('<title>'+marker+req.url+'</title><form action="/sign-in" method="post"><button>Sign in</button></form><output>'+(signed?'authorized':'guest')+'</output><script>document.body.dataset.js=String(6*7)</script>')
})
let c
async function open(){
 c=await chromium.launchPersistentContext(profile,{executablePath:exe,headless:false,chromiumSandbox:true,ignoreDefaultArgs:true,args:[
  ...(process.argv.includes('--control-default')?['--enable-features=SessionRestoreInfobar:continue_session/true']:[]),
  '--user-data-dir='+profile,'--load-extension='+ext,'--remote-debugging-pipe','--lang=ru','--no-first-run','--no-default-browser-check'
 ]})
 const matches=w=>w.url().endsWith('/session-check.js')
 return c.serviceWorkers().find(matches)||await c.waitForEvent('serviceworker',{predicate:matches,timeout:30000})
}
const delay=n=>new Promise(r=>setTimeout(r,n))
async function until(check,label){
 for(let i=0;i<80;i++){if(await check())return;await delay(250)}
 throw Error('Timed out: '+label)
}
;(async()=>{
 server.listen(0,'127.0.0.1');await once(server,'listening')
 const origin='http://127.0.0.1:'+server.address().port
 let w=await open()
 await until(()=>w.evaluate(async()=>!!(await chrome.storage.local.get('installed')).installed),'MV3 install')
 const p=c.pages()[0]||await c.newPage()
 await p.goto(origin)
 assert.equal(await p.locator('output').textContent(),'guest')
 await Promise.all([p.waitForURL(origin+'/alpha'),p.click('button')])
 assert.equal(await p.locator('output').textContent(),'authorized')
 assert.equal(await p.evaluate(()=>document.body.dataset.js),'42')
 assert.equal(await p.evaluate(()=>document.cookie),'')
 const second=await c.newPage();await second.goto(origin+'/beta')
 const folder=await w.evaluate(async ({origin,marker})=>{
  const dir=await chrome.bookmarks.create({title:'KR '+marker})
  await chrome.bookmarks.create({parentId:dir.id,title:'A '+marker,url:origin+'/alpha'})
  return dir.id
 },{origin,marker})
 const state=await w.evaluate(async origin=>{
  const find=async suffix=>(await chrome.tabs.query({})).find(t=>t.url===origin+suffix)
  const a=await find('/alpha'),b=await find('/beta')
  await chrome.tabs.update(a.id,{pinned:true})
  const pinned=(await chrome.tabs.get(a.id)).pinned
  const dup=await chrome.tabs.duplicate(b.id)
  await chrome.tabs.move(dup.id,{index:1})
  const moved=(await chrome.tabs.get(dup.id)).index
  const group=await chrome.tabs.group({tabIds:[b.id,dup.id]})
  await chrome.tabs.update(a.id,{active:true})
  await chrome.tabGroups.update(group,{title:'KR session',color:'blue',collapsed:true})
  const collapsed=(await chrome.tabGroups.get(group)).collapsed
  await chrome.tabGroups.update(group,{collapsed:false})
  await chrome.tabs.setZoom(b.id,1.25)
  return {pinned,moved,collapsed,zoom:await chrome.tabs.getZoom(b.id),dup:dup.id}
 },origin)
 assert(state.pinned);assert.equal(state.moved,1);assert(state.collapsed);assert(Math.abs(state.zoom-1.25)<0.01)
 await delay(1300)
 await w.evaluate(id=>chrome.tabs.remove(id),state.dup)
 await until(()=>w.evaluate(async url=>(await chrome.sessions.getRecentlyClosed()).some(x=>x.tab?.url===url),origin+'/beta'),'closed tab history')
 const restored=await w.evaluate(async url=>{
  const item=(await chrome.sessions.getRecentlyClosed()).find(x=>x.tab?.url===url)
  return (await chrome.sessions.restore(item.tab.sessionId)).tab.id
 },origin+'/beta')
 await until(()=>w.evaluate(async origin=>(await chrome.tabs.query({})).filter(t=>t.url===origin+'/beta').length===2,origin),'restored tab')
 await w.evaluate(id=>chrome.tabs.remove(id),restored)
 console.log('MV3, login, JS, pin, duplicate, move, group, collapse, zoom and closed-tab restore OK')
 const off=await c.browser().newContext()
 try{
  const tab=await off.newPage();await tab.goto(origin+'/private')
  assert.equal(await tab.locator('output').textContent(),'guest')
  await tab.evaluate(()=>localStorage.setItem('private-only','yes'))
 }finally{await off.close()}
 assert.equal(await p.evaluate(()=>localStorage.getItem('private-only')),null)
 await until(()=>w.evaluate(async marker=>(await chrome.history.search({text:marker})).length>=2,marker),'history search')
 await delay(1800)
 const tabs=()=>w.evaluate(async()=>(await chrome.tabs.query({})).map(t=>[t.url,t.pendingUrl,t.pinned,t.active]))
 console.log('before',await tabs())
 await c.close();c=null
 for(const name of ['Preferences','Secure Preferences']){
  const data=JSON.parse(fs.readFileSync(path.join(profile,'Default',name)))
  console.log(name,data.session?.restore_on_startup,data.profile?.exit_type)
 }
 w=await open()
 await delay(800)
 console.log('after',await tabs())
 await until(()=>c.pages().some(t=>t.url()===origin+'/alpha'),'alpha session restart')
 await until(()=>w.evaluate(async origin=>(await chrome.tabs.query({})).some(x=>x.url===origin+'/beta'),origin),'beta session restart')
 const saved=await w.evaluate(async ({marker,folder,origin})=>{
  const tabs=await chrome.tabs.query({}),history=await chrome.history.search({text:marker})
  return {pin:tabs.some(t=>t.pinned&&t.url===origin+'/alpha'),folder:(await chrome.bookmarks.getChildren(folder)).some(t=>t.url===origin+'/alpha'),
   history:history.map(x=>x.url),groups:(await chrome.tabGroups.query({})).map(g=>g.title)}
 },{marker,folder,origin})
 assert.deepEqual(saved.groups,['KR session'])
 assert(saved.pin);assert(saved.folder);assert(saved.history.includes(origin+'/alpha'));assert(saved.history.includes(origin+'/beta'));assert(!saved.history.includes(origin+'/private'))
 const first=c.pages().find(t=>t.url()===origin+'/alpha')
 await first.bringToFront()
 assert.equal(await first.locator('output').textContent(),'authorized')
 console.log('Separate private storage; restart preserved persistent cookie, tabs, pin, history and bookmark folder. Group titles:',saved.groups)
 const settings=await c.newPage()
 await settings.goto('chrome://settings/onStartup')
 const radio=n=>settings.locator('#onStartupRadioGroup controlled-radio-button[name="'+n+'"]')
 await radio(1).waitFor({timeout:12000})
 await until(()=>radio(1).evaluate(el=>el.checked),'continue session selected')
 await radio(5).click()
 await until(()=>radio(5).evaluate(el=>el.checked),'new tab selected')
 await settings.close()
 await delay(1200)
 await c.close();c=null
 w=await open()
 await until(()=>w.evaluate(async()=>(await chrome.tabs.query({})).some(t=>t.url==='chrome://newtab/')),'explicit new tab preference')
 assert(!(await tabs()).some(([url,pending])=>[url,pending].includes(origin+'/beta')))
 console.log('Explicit new-tab choice persisted across another restart')
})().catch(e=>{console.error(e.message.slice(0,400),e.stack?.split('\n').slice(-3));process.exitCode=1}).finally(async()=>{if(c)await c.close();server.close()})
