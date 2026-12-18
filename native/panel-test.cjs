const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{once}=require('node:events')
const {chromium}=require('playwright-core'),{randomUUID}=require('node:crypto'),assert=require('node:assert/strict')
const run=require('node:util').promisify(require('node:child_process').execFile)
const preview=process.argv.includes('--preview'),profile=fs.mkdtempSync(path.resolve('work/panel-'))
const exe=path.resolve(preview?'release/KRbrowser-0.1-dev/Application/chrome.exe':'native/src/out/KR/chrome.exe')
const marker='Panel-'+randomUUID()
const server=http.createServer((req,res)=>res.end('<title>'+marker+'</title><p>local test</p>'))
let context
;(async()=>{
 server.listen(0,'127.0.0.1');await once(server,'listening')
 const url='http://127.0.0.1:'+server.address().port+'/'
 context=await chromium.launchPersistentContext(profile,{headless:false,chromiumSandbox:true,ignoreDefaultArgs:true,executablePath:exe,args:[
 '--remote-debugging-pipe','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--lang=ru','--force-renderer-accessibility'
 ]})
 const p=context.pages()[0]||await context.newPage()
 await p.goto(url)
 async function click(name){
  await p.bringToFront()
  await p.waitForTimeout(600)
  await run('pwsh.exe',['-NoProfile','-NonInteractive','-File',path.resolve('native/panel-uia.ps1'),'-Profile',profile,'-Marker',marker,'-Action',name,...(preview?['-Preview']:[])],{windowsHide:true,timeout:23000})
 }
 const panels={pin:'#fields input',vpn:'#krNetwork[open]',shield:'#krShield[open]',colors:'#krAppearance[open]'}
 for(const [name,selector] of Object.entries(panels)){
  if(preview&&name!=='pin')continue
  const [tab]=await Promise.all([context.waitForEvent('page',{timeout:25000}),click(name)])
  await tab.locator(selector).first().waitFor({timeout:12000})
  assert(tab.url().startsWith('chrome://new-tab-page-third-party/'))
  if(name==='pin')assert.equal(await tab.locator(selector).first().inputValue(),url)
  assert.equal(await tab.locator('dialog[open]').count(),1)
  await tab.close()
  console.log('Native control opened',name)
 }
 if(!preview){await click('permissions');console.log('Site info opened')}
})().catch(e=>{console.error(e.message.slice(-700),e.stderr?.slice(-400));process.exitCode=1}).finally(async()=>{if(context)await context.close();server.close()})
