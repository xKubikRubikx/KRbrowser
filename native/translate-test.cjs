const fs=require('fs'),path=require('path'),http=require('http'),{once}=require('events')
const {chromium}=require('playwright-core'),assert=require('assert/strict')
const run=require('util').promisify(require('child_process').execFile)
const profile=fs.mkdtempSync(path.resolve('work/panel-'))
const text='Тихий лес на рассвете'
const server=http.createServer((req,res)=>res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end('<!doctype html><meta charset="utf-8"><title>KR-phrase</title><textarea rows=5 cols=60>'+text+'</textarea><input type=password><input autocomplete=cc-number><div contenteditable>hello</div>'))
let c
;(async()=>{
 server.listen(0,'127.0.0.1');await once(server,'listening')
 c=await chromium.launchPersistentContext(profile,{executablePath:path.resolve('native/src/out/KR/chrome.exe'),headless:false,chromiumSandbox:true,ignoreDefaultArgs:true,viewport:null,args:[
 '--user-data-dir='+profile,'--remote-debugging-pipe','--lang=ru','--no-first-run','--no-default-browser-check','--force-renderer-accessibility','--window-size=1280,900'
 ]})
 const p=c.pages()[0]||await c.waitForEvent('page')
 await p.goto('http://127.0.0.1:'+server.address().port)
 const script=fs.readFileSync('native/selection.js','utf8')
 assert.equal(await p.locator('input').count(),2)
 for (const field of await p.locator('input').all()){
  await field.fill('example');await field.selectText()
  assert.equal(await p.evaluate('('+script+')("inspect")'),null)
 }
 const edit=p.locator('textarea')
 await edit.click();await p.keyboard.press('Control+a')
 await p.waitForTimeout(600)
 const invoke=action=>run('pwsh.exe',['-NoProfile','-NonInteractive','-File',path.resolve('native/panel-uia.ps1'),'-Profile',profile,'-Marker','KR-phrase','-Action',action],{windowsHide:true,timeout:22000})
 for(const action of ['translate','replaceText']){
  await invoke(action)
  console.log(action)
 }
 await p.waitForTimeout(700)
 const result=await edit.inputValue()
 console.log(result)
 assert.match(result,/forest/i)
 await p.keyboard.press('Control+z')
 assert.equal(await edit.inputValue(),text)
 console.log('Translation, replacement and undo OK')
})().catch(e=>{console.error(e.message.slice(0,1250));process.exitCode=1}).finally(async()=>{if(c)await c.close();server.close()})
