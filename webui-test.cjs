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
const context=await browser.newContext()
let page=await context.newPage(),url='http://127.0.0.1:'+server.address().port+'/home.html'
page.setDefaultTimeout(30000)
page.on('pageerror',e=>console.log(e.message))
await page.goto(url);await page.waitForSelector('.empty')
await page.click('#add');await page.fill('#fields input >> nth=0','example.com');await page.fill('#fields input >> nth=1','Sample');await page.click('#ok')
await page.waitForSelector('.tile a');await page.reload();await page.waitForSelector('.tile a')
assert.equal(await page.locator('.tile a').getAttribute('href'),'https://example.com/')
await page.hover('.tile');await page.click('.more');await page.fill('#fields input >> nth=1','Edited');await page.fill('#fields input >> nth=2','Group');await page.fill('#fields input >> nth=3','Folder');await page.click('#ok')
await page.getByText('Folder').click();assert.equal(await page.locator('.tile a').innerText(),'Edited')
console.log('IndexedDB add, reload, edit, grouping, folder OK')
const second=await page.context().newPage()
second.setDefaultTimeout(30000)
await second.goto(url);await second.getByText('Folder').waitFor()
const burst=(p,prefix)=>p.evaluate(async prefix=>{
 await Promise.all(Array.from({length:40},(_,i)=>mutate(rows=>rows.push({id:prefix+i,url:'https://example.org/',name:prefix+i,group:'Burst'}))))
},prefix)
await Promise.all([burst(page,'A'),burst(second,'B')])
for(const p of [page,second]){
 await p.waitForFunction(()=>document.querySelectorAll('.tile a').length===80)
 const ids=await p.evaluate(async()=>(await boardStore.get('tiles')).tiles.map(x=>x.id))
 assert.equal(ids.length,81)
 assert.equal(new Set(ids).size,81)
}
console.log('Parallel insert from two pages OK')
const formFor=async(p,name)=>{
 let tile=p.locator('.tile').filter({has:p.getByText(name,{exact:true})})
 await tile.hover()
 await tile.locator('.more').click()
}
await Promise.all([formFor(page,'A0'),formFor(second,'A0')])
await page.fill('#fields input >> nth=1','First')
await page.click('#ok')
await second.getByText('First',{exact:true}).waitFor()
let msg=''
second.on('dialog',async d=>{msg=d.message();await d.accept()})
await second.fill('#fields input >> nth=1','Stale')
await second.click('#ok')
await second.waitForFunction(()=>!document.querySelector('#ok').disabled)
assert.match(msg,/другом окне/)
await second.click('#cancel')
await Promise.all([formFor(page,'First'),formFor(second,'First')])
page.once('dialog',d=>d.accept())
await page.getByText('Удалить сайт').click()
await second.getByText('First',{exact:true}).waitFor({state:'detached'})
msg=''
await second.click('#ok')
await second.waitForFunction(()=>!document.querySelector('#ok').disabled)
assert.match(msg,/другом окне/)
await second.reload();await second.getByText('Folder').waitFor()
assert.equal(await second.locator('.tile a').count(),79)
console.log('Stale edit rejected after update and delete; persisted OK')

await second.evaluate(()=>{
 for(const s of ['javascript:alert(1)','file:///C:/','chrome://settings','https://u:p@example.com/'])krOfferPin(s,'untrusted')
})
assert.equal(await second.locator('dialog').isVisible(),false)
const title='Page <img onerror=alert(1)> & quotes " '
await second.evaluate(t=>krOfferPin('https://example.org/abc?x=1#frag',t),title)
assert.equal(await second.locator('#fields input').nth(1).inputValue(),title)
assert.equal(await second.locator('#fields img').count(),0)
await second.click('#cancel')
assert.equal((await second.evaluate(async()=>(await boardStore.get('tiles')).tiles.length)),80)
await second.evaluate(()=>krOfferPin('https://example.org/abc?x=1#frag','Pinned'))
await second.click('#ok')
await page.getByText('Pinned',{exact:true}).waitFor()
assert.equal(await page.locator('.tile a').filter({hasText:'Pinned'}).getAttribute('href'),'https://example.org/abc?x=1#frag')
console.log('Pin draft validation, cancel, commit and broadcast OK')
await require('./backup-test.cjs')(browser,page,url)
await page.click('#language')
await page.waitForSelector('html[lang=en] .tile')
await page.getByText('Pinned',{exact:true}).waitFor()
await page.click('#add')
await page.getByRole('heading',{name:'Add site'}).waitFor()
await page.click('#cancel')
await page.click('#settings')
await page.getByText('Back up',{exact:true}).click()
await page.getByText('Recovery password',{exact:true}).waitFor()
await page.screenshot({path:'work/backup-en.png'})
await page.getByRole('button',{name:'Cancel',exact:true}).click()
await page.reload();await page.waitForSelector('html[lang=en] .tile')
await page.click('#language')
await page.waitForSelector('html[lang=ru] .tile')
await page.getByText('Pinned',{exact:true}).waitFor()
console.log('RU to EN, dialog labels, restart and RU again OK')

}finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)})





