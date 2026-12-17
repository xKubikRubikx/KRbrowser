// Loopback UI test: Playwright transports the actual messages to the real KRNet
// process. Only the native WebUI binding and proxy preference changes are absent.
const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path')
const http=require('node:http'),assert=require('node:assert/strict'),{spawn}=require('node:child_process')
const {once}=require('node:events'),{createInterface}=require('node:readline')
const root=path.resolve('work/network-check/chrome/browser/resources/kr')
const dir=fs.mkdtempSync(path.resolve('work/vpn/ui-'))
const files=new Map([['/home.html','text/html'],['/home.js','text/javascript'],['/32.png','image/png'],['/ui.css','text/css']])
const server=http.createServer((req,res)=>{
 if(!files.has(req.url)){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',files.get(req.url))
 res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; require-trusted-types-for 'script'")
 const full=path.join(root,req.url)
 if(req.url!=='/home.js')return res.end(fs.readFileSync(full))
 const body=fs.readFileSync(full,'utf8').replace("location.protocol!=='chrome:'||location.hostname!=='new-tab-page-third-party'","location.origin!=="+JSON.stringify('http://127.0.0.1:'+server.address().port))
 res.end(body)
})
;(async()=>{
 server.listen(0,'127.0.0.1');await once(server,'listening')
 const url='http://127.0.0.1:'+server.address().port+'/home.html'
 const child=spawn(path.resolve('work/vpn/bin/KRNet.exe'),[dir],{windowsHide:true,stdio:'pipe'})
 const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]()
 const ops=[]
 let browser
 try{
  browser=await chromium.launch({executablePath:path.resolve('app/core/chrome.exe'),headless:true,chromiumSandbox:true})
  const page=await browser.newPage({viewport:{width:1160,height:820}})
  page.setDefaultTimeout(35000)
  await page.exposeBinding('testKrNet',async({frame},cmd)=>{
   assert.equal(frame.url(),url)
   ops.push(cmd.op)
   child.stdin.write(JSON.stringify(cmd)+'\n')
   const answer=JSON.parse((await lines.next()).value)
   return answer
  })
  await page.addInitScript(()=>{
   window.chrome??={}
   window.chrome.send=async(name,[id,cmd])=>{
    if(name==='krNetwork')window.krNetworkReply(id,await window.testKrNet(cmd))
   }
  })
  await page.goto(url);await page.click('#krVpn')
  await page.fill('#krLabel','Local • Test')
  await page.fill('#krLink','http://127.0.0.1:40001')
  await page.click('#krNetwork form button:first-of-type')
  await page.locator('.kr-server').waitFor()
  assert.equal(await page.inputValue('#krLink'),'')
  await page.locator('.kr-server button').first().click()
  await page.fill('#krLabel','Edited')
  await page.click('#krNetwork form button:first-of-type')
  await page.getByText('Edited · http',{exact:true}).waitFor()
  await page.fill('#krLabel','Backup')
  await page.fill('#krLink','socks5://127.0.0.1:40002')
  await page.click('#krNetwork form button:first-of-type')
  await page.getByText('Backup · socks',{exact:true}).waitFor()
  await page.locator('.kr-server input').first().check()
  await page.locator('#krNetwork select').selectOption('only')
  await page.fill('#krDomains','example.org, .test')
  await page.locator('#krProbe').waitFor()
  assert.match(await page.locator('#krLink').getAttribute('placeholder'),/vless/)
  for(const height of [820,540]){
   await page.setViewportSize({width:1160,height})
   await page.locator('#krNetwork').evaluate(d=>d.scrollTop=0)
   const visible=await page.locator('#krNetwork footer .primary').evaluate(btn=>{
    const r=btn.getBoundingClientRect()
    return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===btn
   })
   assert(visible,'Hidden connection button '+height)
   await page.screenshot({path:'work/network-ui-'+height+'.png'})
  }
  await page.setViewportSize({width:1160,height:820})
  await page.locator('#krNetwork footer .primary').click()
  assert(!ops.includes('start'),'Pool needs an explicit probe URL')
  await page.locator('.kr-server input').first().uncheck()
  await page.locator('#krNetwork footer .primary').click()
  await page.waitForFunction(()=>document.querySelectorAll('.kr-server button:disabled').length===2)
  await page.locator('#krNetwork footer button').first().click()
  await page.waitForFunction(()=>document.querySelectorAll('.kr-server button:disabled').length===0)
  page.once('dialog',d=>d.accept())
  await page.locator('.kr-server button').last().click()
  await page.waitForFunction(()=>document.querySelectorAll('.kr-server').length===1)
  for(const op of ['put','list','status','start','stop','remove'])assert(ops.includes(op))
  console.log('KRNet via local UI transport: create, rename, check pool input, start, stop, delete OK')
 }finally{
  if(browser)await browser.close()
  child.stdin.end()
  if(child.exitCode==null)await once(child,'exit')
 }
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())

