const path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright-core')
;(async()=>{
const profile=path.resolve(__dirname,'../work/native-test-'+Date.now())
const exe=path.join(__dirname,'src/out/KR/chrome.exe')
const headed=process.argv.includes("--headed")
const launch=()=>chromium.launchPersistentContext(profile,{executablePath:exe,headless:!headed,chromiumSandbox:true,ignoreDefaultArgs:true,args:[...(headed?[]:['--headless=new']),'--remote-debugging-pipe','--user-data-dir='+profile,'--lang=ru','--force-dark-mode','--no-first-run','--no-default-browser-check','chrome://newtab/']})
let c=await launch()
try{
for(let pass=0;pass<2;pass++){
let p=c.pages()[0]||await c.waitForEvent('page',{timeout:20000})
p.on('pageerror',e=>console.error('Error',e.message))
p.setDefaultTimeout(12000)
await p.goto('chrome://newtab/')
await p.waitForSelector('#board')
assert.ok(p.url().startsWith('chrome://'))
console.log('WebUI',p.url(),await p.title())
if(pass===0){
await p.click('#add');await p.fill('#fields input >> nth=0','https://example.com/');await p.click('#ok')
}
await p.waitForSelector('.tile a');assert.equal(await p.locator('.tile a').first().getAttribute('href'),'https://example.com/')
await p.bringToFront()
await p.screenshot({timeout:35000,path:path.join(__dirname,'../work/native-board-'+pass+'.png')})
if(pass===0){await c.close();c=await launch()}
}
console.log('Native WebUI startup and persistence OK')
}finally{await c.close()}
})().catch(err=>{console.error(err);process.exit(1)})
