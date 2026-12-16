const {chromium}=require('playwright-core'),http=require('http'),path=require('path'),assert=require('node:assert/strict')
;(async()=>{
async function fixture(msg){
const s=http.createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'});res.end(msg)})
await new Promise(r=>s.listen(0,'127.0.0.1',r))
return s}
let proxy=await fixture('proxied'),direct=await fixture('direct')
let profile=path.resolve('work/net'+Date.now()),ext=path.resolve('app/kr')
let c=await chromium.launchPersistentContext(profile,{executablePath:path.resolve('app/core/chrome.exe'),headless:false,chromiumSandbox:true,ignoreDefaultArgs:true,args:['--remote-debugging-pipe','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--load-extension='+ext,'--host-resolver-rules=MAP *.kr.test 127.0.0.1']})
try{
let a=await c.newPage();a.setDefaultTimeout(5000);await a.goto('chrome-extension://oemlhdakdllmalgjiokmknpgmpjcpihj/panel.html')
await a.click('summary');await a.fill('#server','http://127.0.0.1:'+proxy.address().port);await a.fill('#domains','chosen.kr.test')
for(const mode of ['only','except']){
await a.selectOption('#mode',mode);await a.click('#route button');await a.waitForTimeout(700)
console.log(await a.locator('#status').textContent())
for(let h of ['chosen.kr.test','other.kr.test']){
let p=await c.newPage()
await p.goto('http://'+h+':'+direct.address().port+'/'+mode,{timeout:6000})
let s=await p.locator('body').innerText()
console.log(mode,h,s.slice(0,70));assert.equal(s,(mode==='only')===h.startsWith('chosen')?'proxied':'direct');await p.close()
}}
}finally{await c.close();proxy.close();direct.close()}
})().catch(e=>{console.error(e);process.exit(1)})
