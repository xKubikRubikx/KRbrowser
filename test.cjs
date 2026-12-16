const {chromium}=require('playwright-core'),path=require('path'),assert=require('node:assert/strict'),http=require('http'),fs=require('fs')
;(async()=>{
let server=http.createServer((req,res)=>{if(req.url==='/clip.mp4'){res.writeHead(200,{'Content-Type':'video/mp4'});return res.end(fs.readFileSync('work/sample.mp4'))}res.end('<title>Fixture</title><body>KR</body>')})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
let addr='http://127.0.0.1:'+server.address().port,ext=path.resolve('app/kr'),root='chrome-extension://oemlhdakdllmalgjiokmknpgmpjcpihj/',profile=path.resolve('work/test'+Date.now())
let launch=()=>chromium.launchPersistentContext(profile,{executablePath:path.resolve('app/core/chrome.exe'),downloadsPath:path.resolve('work'),headless:false,chromiumSandbox:true,ignoreDefaultArgs:true,args:['--user-data-dir='+profile,'--remote-debugging-pipe','--no-first-run','--no-default-browser-check','--force-dark-mode','--load-extension='+ext,'--lang=ru']})
let c=await launch()
try{
let p=c.pages()[0]||await c.newPage();p.setDefaultTimeout(4000);p.on('pageerror',e=>console.error(e.message));await p.waitForTimeout(1800);console.log('initial',p.url(),await p.title())
await p.goto('chrome://newtab/');await p.click('#add');await p.fill('#fields input:first-of-type >> nth=0',addr);await p.fill('#fields input >> nth=1','KR Test');await p.click('#ok');await p.waitForSelector('.tile a');console.log('tile',await p.locator('.tile a').innerText())
await p.setViewportSize({width:1250,height:760});await p.screenshot({path:'work/home.png'})
await p.evaluate(async()=>{let {tiles}=await chrome.storage.local.get('tiles');await chrome.storage.local.set({tiles:Array.from({length:150},(_,i)=>({...tiles[0],id:String(i),name:'KR '+i}))})})
await p.waitForFunction(()=>document.querySelectorAll('.tile a').length===150);console.log('150 OK')
await p.goto(addr);console.log('playback',await p.evaluate(async()=>{
let v=document.createElement('video');document.body.append(v);v.muted=true;v.src='/clip.mp4';await v.play();return [v.videoWidth,v.videoHeight,v.duration]
}));await p.waitForTimeout(500)
console.log('dark',await p.evaluate(()=>document.documentElement.getAttribute('data-darkreader-scheme')))
let w=c.serviceWorkers().find(x=>x.url().startsWith(root));console.log('media',await w.evaluate(()=>chrome.storage.session.get(null)))
let result=await w.evaluate(async url=>chrome.downloads.download({url,filename:'kr-test.mp4'}),addr+'/clip.mp4')
await p.waitForTimeout(800)
console.log('download',await w.evaluate(async id=>(await chrome.downloads.search({id})).map(x=>[x.state,x.bytesReceived]),result))
let a=await c.newPage();await a.goto(root+'panel.html');await a.waitForTimeout(500);console.log('panel',await a.locator('body').innerText())
await c.close();c=await launch();p=await c.newPage();await p.goto('chrome://newtab/');await p.waitForSelector('.tile a',{timeout:5000});assert.equal(await p.locator('.tile a').count(),150);console.log('persistence OK')
}finally{await c.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)})



