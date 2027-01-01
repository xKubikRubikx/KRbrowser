'use strict'
const {chromium}=require('playwright-core')
const fs=require('fs'),path=require('path'),http=require('http'),assert=require('node:assert/strict')
const root=path.join(__dirname,'..'),work=path.join(root,'work','kr-support')
fs.mkdirSync(work,{recursive:true})
const profile=fs.mkdtempSync(path.join(root,'work','panel-'))
const exe=process.env.KR_CHROME||path.join(work,'Preview/Application/chrome.exe')
const lang=process.argv.includes('--en')?'en':'ru'
const delay=n=>new Promise(r=>setTimeout(r,n))
let ctx,page,p,src,app
const requests=[]
function startServer(){
 const server=http.createServer((req,res)=>{
  requests.push(req.url)
  if(req.url==='/redirect'){res.writeHead(302,{Location:app+'/after'});return res.end()}
  if(req.url==='/file'){res.writeHead(200,{'Content-Disposition':'attachment;filename=fixture.txt'});return res.end('fixture')}
  res.writeHead(200,{'Content-Type':'text/html','X-Frame-Options':'DENY'})
  res.end('<!doctype html><title>KR test</title><a href="'+app+'/chat/42?x=1#msg">link</a><form method="post" action="'+app+'/submit"><button>send</button></form>')
 })
 return new Promise(ok=>server.listen(0,'127.0.0.1',()=>ok(server)))
}
async function start(){
 ctx=await chromium.launchPersistentContext(profile,{executablePath:exe,headless:false,chromiumSandbox:true,ignoreDefaultArgs:true,
  viewport:{width:1260,height:775},args:['--remote-debugging-pipe','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--force-dark-mode','--force-renderer-accessibility','--lang='+lang,'about:blank']})
 ctx.setDefaultTimeout(5000)
 page=ctx.pages()[0]||await ctx.newPage()
 page.on('pageerror',e=>console.log('UI error',e.message.slice(0,100)))
 await page.goto('chrome://new-tab-page-third-party/')
 await page.waitForFunction(()=>window.krOpenControlCenter)
 await delay(500)
}
async function call(cmd={}){
 const result=await page.evaluate(cmd=>new Promise(resolve=>{
  const old=window.krNetworkReply,id=8654551
  window.krNetworkReply=(k,r)=>{if(k===id){window.krNetworkReply=old;resolve(r)}else old(k,r)}
  chrome.send('krNetwork',[id,{op:'dock-read',...cmd}]);setTimeout(()=>resolve(null),3000)
 }),cmd)
 assert(result?.ok,JSON.stringify(result));return result
}
const save=patch=>call({op:'dock-save',...patch})
const snap=async n=>{await delay(460);await page.screenshot({path:path.join(work,lang+'-'+n+'.png')})}
async function ui(){
 const hits=[]
 await ctx.route(/^https:\/\/(www\.donationalerts\.com|vk\.ru|blook\.app|t\.me)\//,r=>{hits.push(r.request().url());return r.fulfill({contentType:'text/html',body:'link test'})})
 async function link(locator,url){
  const n=hits.length
  const popup=ctx.waitForEvent('page')
  await locator.click()
  const t=await popup;await t.waitForLoadState()
  assert.deepEqual(hits.slice(n),[url]);await t.close()
 }
 const heart=page.locator('#krSupportHeart')
 assert.equal(await heart.count(),1)
 await snap('start');assert.equal(hits.length,0)
 await link(heart,'https://www.donationalerts.com/r/xkubikrubikx')
 await page.evaluate(()=>krOpenControlCenter('about'))
 await page.locator('#krSupportCard').scrollIntoViewIfNeeded();await snap('support')
 await link(page.locator('#krSupportCard button').last(),'https://vk.ru/krstudioo')
 await link(page.locator('#krSupportCard button').first(),'https://www.donationalerts.com/r/xkubikrubikx')
 await page.goto('chrome://newtab/');await page.waitForFunction(()=>document.querySelector('#krVpn'))
 assert.equal(await heart.count(),1)
 await page.evaluate(()=>document.querySelector('#krVpn').click())
 await page.locator('#krPartner summary').click();await snap('vpn')
 assert.equal(hits.length,3)
 const ways=page.locator('.kr-partner-actions button')
 await link(ways.first(),'https://blook.app/auth?ref=1388717400-r1')
 await link(ways.last(),'https://t.me/blookvpnbot?start=1388717400-r1')
 await page.keyboard.press('Escape')
 await page.evaluate(()=>krOpenControlCenter('dock'))
 const toggle=page.locator('#krDockRouteLinks input')
 await toggle.waitFor({state:'attached'})
 assert.equal((await call()).routeLinks,false)
 await page.locator('#krDockRouteLinks .kr-cc-slider').click()
 await delay(300);assert.equal((await call()).routeLinks,true)
 await snap('dock')
 if(process.argv.includes('--native')){
  const exec=require('util').promisify(require('child_process').execFile)
  await page.goto('chrome://new-tab-page-third-party/');await delay(700)
  await page.evaluate(()=>document.title='KR-links-test')
  for(const [cmd,url] of [['donate','https://www.donationalerts.com/r/xkubikrubikx'],['community','https://vk.ru/krstudioo']]){
   const popup=ctx.waitForEvent('page',{timeout:18000})
   await exec('powershell.exe',['-NoProfile','-File',path.join(root,'native/panel-uia.ps1'),'-Action','support','-Profile',profile,'-Marker','KR-links-test','-Adjust',cmd],{env:{...process.env,KR_CHROME:exe},windowsHide:true})
   const q=await popup;await q.waitForLoadState('domcontentloaded');assert.equal(q.url(),url);await q.close()
  }
  console.log('Native KR menu PASS')
 }
 console.log(lang,'support, VK, VPN links, no unsolicited navigation, toggle PASS')
}
async function click(href,attrs={},options={}){
 await p.goto(src);await p.bringToFront()
 await p.locator('a').evaluate((a,[url,attrs])=>{a.href=url;for(const [k,v] of Object.entries(attrs))a.setAttribute(k,v)},[href,attrs])
 await p.locator('a').click({noWaitAfter:true,...options});await delay(520)
}
async function route(){
 const cfg=mode=>({id:'custom',name:'KRFixture',url:app+'/',width:430,mode})
 await save({routeLinks:true,enabled:false,apps:[cfg('active')]})
 p=await ctx.newPage()
 await click(app+'/chat/42?x=1#msg')
 const status=await call()
 console.log('initial',p.url(),status.enabled,status.runtime,requests.slice(-6))
 assert.equal(p.url(),src)
 assert(status.enabled && status.runtime.some(a=>a.active&&a.url===app+'/chat/42?x=1#msg'))
 for(const mode of ['active','eco','unload']){
  await save({apps:[cfg(mode)]})
  await click(app+'/'+mode)
  assert.equal(p.url(),src);assert((await call()).runtime.some(a=>a.active&&a.url===app+'/'+mode))
  await call({op:'dock-action',action:'close'});await delay(350)
  const r=(await call()).runtime[0]
  assert(!r.active);if(mode==='unload')assert(!r.loaded)
 }
 console.log('hidden, active, eco, unload PASS')
 for(const url of [app+'/oauth/authorize',app+'/target?code=123',app+'/callback',app+'/signin',src+'unmatched']){
  await click(url);assert.equal(p.url(),url)
 }
 await click(src+'redirect');assert.equal(p.url(),app+'/after')
 await p.goto(src);await p.locator('button').click();await p.waitForURL(app+'/submit')
 await p.goto(src);await p.evaluate(u=>{const f=document.createElement('iframe');f.src=u;document.body.append(f)},app+'/child')
 await delay(350);assert(!(await call()).runtime[0].active)
 for(const opt of [{modifiers:['Control']},{button:'middle'}]){
  const t=ctx.waitForEvent('page');await click(app+'/manual',{},opt);const opened=await t;assert.equal(opened.url(),app+'/manual');await opened.close()
 }
 console.log('auth, redirects, forms, iframe, Ctrl and middle PASS')
 await click(app+'/blank',{target:'_blank'});assert.equal(ctx.pages().length,2)
 assert((await call()).runtime.some(a=>a.active&&a.url===app+'/blank'))
 console.log('target=_blank without extra tab PASS')
 await p.bringToFront();await save({routeLinks:false});await click(app+'/disabled');assert.equal(p.url(),app+'/disabled')
 await save({routeLinks:true})
 await ctx.close();await start()
 assert.equal((await call()).routeLinks,true)
 console.log('disabled routing and restart PASS')
}
async function services(){
 const tg='https://web.telegram.org/a/'
 const fixture=u=>({id:'tg',name:'Telegram Web',url:u,mode:'active',width:420})
 await save({routeLinks:true,enabled:true,apps:[fixture(tg)]})
 p=await ctx.newPage()
 // Keep service fixtures isolated and never log in, accept invites or send messages.
 await ctx.route(/^https:\/\/(web\.telegram\.org|web\.telegram\.org\.example|web\.whatsapp\.com|discord\.com|discord\.gg|wa\.me)\//,
     r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Local service stub</title>'}))
 await click('https://web.telegram.org.example/a/#123')
 assert.equal(p.url(),'https://web.telegram.org.example/a/#123')
 assert(!(await call()).runtime[0].loaded)
 await click(tg+'#123')
 assert.equal(p.url(),src)
 let r=(await call()).runtime[0];assert(r.loaded&&r.active)
 for(let i=0;i<14&&r.url===tg;i++){await delay(500);r=(await call()).runtime[0]}
 console.log('Telegram Web, lookalike',r.url,r.title,ctx.pages().map(x=>x.url()))
 await click(tg+'#456')
 assert.equal(p.url(),src)
 r=(await call()).runtime[0];assert(r.active)
 for(let i=0;i<14&&r.url!==tg+'#456';i++){await delay(500);r=(await call()).runtime[0]}
 assert.equal(r.url,tg+'#456');console.log('second link',r.url,r.title)
 await save({apps:[{...fixture(app+'/'),id:'files'}]})
 await p.goto(src)
 const popup=ctx.waitForEvent('page')
 await p.evaluate(link=>window.open(link,'kr_test_popup','width=470,height=360')&&true,app+'/auth/callback?code=example')
 const child=await popup;await child.waitForLoadState();assert(child.url().includes('callback'));await child.close()
 assert(!(await call()).runtime[0].loaded)
 await p.bringToFront()
 await p.goto(app+'/origin')
 const downloading=p.waitForEvent('download')
 await p.locator('a').evaluate((a,u)=>{a.download='fixture.txt';a.href=u},app+'/file')
 await p.locator('a').click({noWaitAfter:true});const dl=await downloading;await dl.cancel()
 assert(!(await call()).runtime[0].loaded)
 console.log('OAuth popup and explicit download PASS')
 await save({apps:[{...fixture(app+'/one'),id:'one'},{...fixture(app+'/two'),id:'two'}]})
 await click(app+'/two/thread?q=123#page')
 assert((await call()).runtime.some(a=>a.active&&a.id==='two'&&a.url===app+'/two/thread?q=123#page'))
 await click(app+'/other');assert.equal(p.url(),app+'/other')
 console.log('same origin paths and ambiguous services PASS')
}
;(async()=>{
 const a=await startServer(),b=await startServer()
 src='http://127.0.0.1:'+a.address().port+'/';app='http://127.0.0.1:'+b.address().port
 try{await start();if(process.argv.includes("--services")){await services();return}if(!process.argv.includes('--route'))await ui();if(!process.argv.includes('--ui'))await route()}
 finally{if(ctx)await ctx.close();a.close();b.close()}
})().catch(e=>{console.error(e.stack.slice(0,780));process.exitCode=1})
