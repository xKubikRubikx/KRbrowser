// Exercise site settings through the visible controls on a synthetic profile.
// No camera, microphone, clipboard content, notifications or location requested.
const {chromium}=require('playwright-core')
const path=require('node:path'),fs=require('node:fs'),http=require('node:http')
const {once}=require('node:events'),assert=require('node:assert/strict')
const profile=fs.mkdtempSync(path.resolve('work/permission-'))
const executablePath=path.resolve('native/src/out/KR/chrome.exe')
const server=http.createServer((req,res)=>{
 res.setHeader('Content-Type','text/html')
 res.setHeader('Cache-Control','no-store')
 res.end('<title>plain</title><script>document.title="ran"</script>')
})
let context
async function open(){
 context=await chromium.launchPersistentContext(profile,{executablePath,chromiumSandbox:true,ignoreDefaultArgs:true,headless:true,args:[
 '--headless=new','--remote-debugging-pipe','--no-first-run','--no-default-browser-check','--user-data-dir='+profile,
 '--host-resolver-rules=MAP localhost 127.0.0.1, MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--lang=ru'
 ]})
}
const keys={'media-stream-camera':'camera','media-stream-mic':'microphone',location:'geolocation',notifications:'notifications',clipboard:'clipboard-read',popups:null,javascript:null}
async function settings(origin){
 const page=await context.newPage()
 await page.goto('chrome://settings/content/siteDetails?site='+encodeURIComponent(origin))
 await page.locator('site-details-permission:visible').first().waitFor({timeout:15000})
 const rows=page.locator('site-details-permission:visible')
 const map=new Map()
 for(const row of await rows.all()){
  const key=await row.evaluate(el=>el.category)
  if(Object.hasOwn(keys,key))map.set(key,row.locator('select#permission'))
 }
 assert.deepEqual([...map.keys()].sort(),Object.keys(keys).sort())
 return {page,map}
}
async function verify(origin,blocked){
 const p=await context.newPage()
 try{
  await p.goto(origin)
  assert.equal(await p.title(),blocked?'plain':'ran')
  const state=await p.evaluate(async names=>{
   const statuses={}
   for(const name of names)statuses[name]=(await navigator.permissions.query({name})).state
   return statuses
  },Object.values(keys).filter(Boolean))
  console.log('Page JS',await p.title(),state)
  if(blocked)for(const [key,value] of Object.entries(state))assert.equal(value,'denied',key)
  else assert.equal(state.geolocation,'prompt')
 }finally{await p.close()}
}
;(async()=>{
 server.listen(0,'127.0.0.1');await once(server,'listening')
 const port=server.address().port
 const origin='http://127.0.0.1:'+port,other='http://localhost:'+port
 await open()
 await verify(origin,false)
 let form=await settings(origin)
 for(const [key,control] of form.map){
  await control.selectOption('block',{timeout:8000})
  assert.equal(await control.inputValue(),'block',key)
 }
 await verify(origin,true)
 await verify(other,false)
 await context.close();context=null
 await open()
 await verify(origin,true)
 form=await settings(origin)
 for(const [key,control] of form.map){
  assert.equal(await control.inputValue(),'block',key)
  await control.selectOption('default',{timeout:8000})
 }
 await verify(origin,false)
 console.log('Origin-specific permission controls, restart and defaults OK')
})().catch(e=>{console.error(e.stack.slice(0,850));process.exitCode=1}).finally(async()=>{if(context)await context.close();server.close()})
