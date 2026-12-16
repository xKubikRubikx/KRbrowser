const path=require('path'),http=require('http'),fs=require('fs'),assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
;(async()=>{
let root=path.resolve('native/src/chrome/browser/resources/kr')
let server=http.createServer((req,res)=>{
 let file=req.url.slice(1),mime={'home.html':'text/html','home.js':'text/javascript','ui.css':'text/css','32.png':'image/png'}[file]
 if(typeof mime!=='string'){res.writeHead(404);return res.end()}
 res.writeHead(200,{'Content-Type':mime,'Content-Security-Policy':"script-src 'self'; object-src 'none'; require-trusted-types-for 'script'"})
 res.end(fs.readFileSync(path.join(root,file)))
})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
let browser=await chromium.launch({executablePath:path.resolve('app/core/chrome.exe'),chromiumSandbox:true,headless:true})
try{
let page=await browser.newPage(),url='http://127.0.0.1:'+server.address().port+'/home.html'
page.setDefaultTimeout(3500)
page.on('pageerror',e=>console.log(e.message))
await page.goto(url);await page.waitForSelector('.empty')
await page.click('#add');await page.fill('#fields input >> nth=0','example.com');await page.fill('#fields input >> nth=1','Sample');await page.click('#ok')
await page.waitForSelector('.tile a');await page.reload();await page.waitForSelector('.tile a')
assert.equal(await page.locator('.tile a').getAttribute('href'),'https://example.com/')
await page.hover('.tile');await page.click('.more');await page.fill('#fields input >> nth=1','Edited');await page.fill('#fields input >> nth=2','Group');await page.fill('#fields input >> nth=3','Folder');await page.click('#ok')
await page.getByText('Folder').click();assert.equal(await page.locator('.tile a').innerText(),'Edited')
console.log('IndexedDB add, reload, edit, grouping, folder OK')
}finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)})
