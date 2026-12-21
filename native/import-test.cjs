const fs=require('fs'),path=require('path'),http=require('http'),{once}=require('events'),assert=require('assert/strict')
const {chromium}=require('playwright-core')
const temp=fs.mkdtempSync(path.resolve('work/portable-')),file=path.join(temp,'fixture.krboard')
const ext=path.join(temp,'driver')
fs.mkdirSync(ext)
fs.writeFileSync(path.join(ext,'manifest.json'),JSON.stringify({manifest_version:3,name:'KR migration fixture',version:'1',permissions:['tabs','bookmarks'],background:{service_worker:'driver.js'}}))
fs.writeFileSync(path.join(ext,'driver.js'),'chrome.runtime.onInstalled.addListener(()=>{})')
const server=http.createServer((req,res)=>res.end('<title>sample</title>'))
const pass='temporary fixture password'
let c,w,p
async function launch(name){
 const profile=path.join(temp,name)
 c=await chromium.launchPersistentContext(profile,{executablePath:path.resolve('native/src/out/KR/chrome.exe'),headless:true,chromiumSandbox:true,ignoreDefaultArgs:true,viewport:{width:1250,height:940},downloadsPath:temp,acceptDownloads:true,args:[
 '--headless=new','--user-data-dir='+profile,'--remote-debugging-pipe','--lang=ru','--load-extension='+ext,'--no-first-run','--no-default-browser-check'
 ]})
 const match=s=>s.url().endsWith('/driver.js')
 w=c.serviceWorkers().find(match)||await c.waitForEvent('serviceworker',{predicate:match,timeout:10000})
 p=c.pages()[0]||await c.waitForEvent('page')
 p.setDefaultTimeout(9000)
 p.on('pageerror',e=>console.log('UI error',e.message.slice(0,160)))
 p.on('dialog',d=>d.accept())
 await p.goto('chrome://new-tab-page-third-party/')
 await p.waitForSelector('#board .tile')
}
;(async()=>{
 await launch('importer')
 const input=path.join(temp,'fixture.html')
 const html=`<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE>
<H1>Bookmarks</H1>
<DL><p>
    <DT><H3 ADD_DATE="1700000000">Книги</H3>
    <DL><p>
        <DT><A HREF="https://example.org/read?a=1&amp;b=2" ADD_DATE="1700000000">Книга &amp; текст</A>
        <DT><A HREF="https://example.org/read?a=1&amp;b=2">Повтор</A>
        <DT><A HREF="javascript:void(0)">SkipMe</A>
        <DT><A HREF="file:///C:/NoSuchFile">SkipMe</A>
    </DL><p>
</DL><p>`
 fs.writeFileSync(input,html)
 await p.click('#settings')
 await p.click('#krImportOpen')
 await p.setInputFiles('#krHtml',input)
 const status=p.locator('#krImport [role=status]')
 await p.click('#krImport .primary')
 await p.waitForFunction(()=>document.querySelector('#krImport [role=status]').textContent.length>0)
 console.log(await status.innerText())
 assert.equal((await w.evaluate(()=>chrome.bookmarks.search('Книги'))).length,0)
 await p.getByRole('button',{name:/Добавить закладки|Add bookmarks/}).click()
 await p.waitForSelector('#krImport .primary',{state:'hidden'})
 const tree=await w.evaluate(async()=>({links:await chrome.bookmarks.search('example.org/read'),folder:await chrome.bookmarks.search('Книги'),bad:await chrome.bookmarks.search('SkipMe')}))
 assert.equal(tree.links.length,1)
 assert.equal(tree.links[0].parentId,tree.folder[0].id)
 assert.equal(tree.links[0].title,'Книга & текст')
 assert.equal(tree.bad.length,0)
 assert.equal(fs.readFileSync(input,'utf8'),html)
 console.log('Sandboxed HTML import, nested folder, duplicate and unsafe URL filtering OK')
})().catch(e=>{console.error(e.stack.slice(0,900));process.exitCode=1}).finally(async()=>{if(c)await c.close();server.close()})
