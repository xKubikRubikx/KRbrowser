const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{once}=require('node:events')
const {chromium}=require('playwright-core'),{randomUUID}=require('node:crypto'),assert=require('node:assert/strict')
const run=require('node:util').promisify(require('node:child_process').execFile)
const preview=process.argv.includes('--preview'),profile=fs.mkdtempSync(path.resolve('work/panel-'))
const exe=path.resolve(preview?'release/KRbrowser-0.1-dev/Application/chrome.exe':'native/src/out/KR/chrome.exe')
const marker='Panel-'+randomUUID().slice(0,12)
const server=http.createServer((req,res)=>res.end('<title>'+marker+'</title><p>local test</p>'))
let context
;(async()=>{
 server.listen(0,'127.0.0.1');await once(server,'listening')
 const url='http://127.0.0.1:'+server.address().port+'/watch?fixture=private#anchor'
 context=await chromium.launchPersistentContext(profile,{headless:false,chromiumSandbox:true,ignoreDefaultArgs:true,executablePath:exe,args:[
 '--remote-debugging-pipe','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--lang=ru','--force-renderer-accessibility'
 ]})
 const p=context.pages()[0]||await context.waitForEvent('page',{timeout:15000})
 await p.goto(url)
 assert.equal(await p.title(),marker)
 async function click(name){
  await p.bringToFront()
  await p.waitForTimeout(1100)
  const {stdout}=await run('pwsh.exe',['-NoProfile','-NonInteractive','-File',path.resolve('native/panel-uia.ps1'),'-Profile',profile,'-Marker',marker,'-Action',name,...(preview?['-Preview']:[])],{windowsHide:true,timeout:23000})
  if(stdout.trim())console.log(name,stdout.trim())
 }
 const panels={pin:'#fields input',vpn:'#krNetwork[open]',shield:'#krShield[open]',colors:'#krAppearance[open]'}
 for(const [name,selector] of Object.entries(panels)){
  if(process.argv.includes("--permissions"))continue
  if(preview&&name!=='pin')continue
  const [tab]=await Promise.all([context.waitForEvent('page',{timeout:25000}),click(name)])
  await tab.locator(selector).first().waitFor({timeout:12000})
  assert(tab.url().startsWith('chrome://new-tab-page-third-party/'))
  if(name==='pin')assert.equal(await tab.locator(selector).first().inputValue(),url)
  assert.equal(await tab.locator('dialog[open]').count(),1)
  await tab.close()
  console.log('Native control opened',name)
 }
 if(!preview){
  const [permissions]=await Promise.all([context.waitForEvent('page',{timeout:25000}),click('permissions')])
  await permissions.waitForURL('chrome://settings/content/siteDetails**',{timeout:15000})
  const target=new URL(permissions.url())
  assert.deepEqual([...target.searchParams],[['site',new URL(url).origin]])
  assert(!target.hash)
  await permissions.locator('site-details-permission:visible').first().waitFor({timeout:15000})
  console.log('Site permissions opened for origin only')
 }
})().catch(e=>{console.error(e.message.slice(-700),e.stderr?.slice(-400));process.exitCode=1}).finally(async()=>{if(context)await context.close();server.close()})
