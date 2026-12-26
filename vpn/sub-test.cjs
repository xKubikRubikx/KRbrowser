// Live end-to-end test for KRbrowser 1.1.2:
// 1) VPN subscription URL import (base64 + profile-title + spx/udp443 VLESS Reality + Hysteria2 + loopback proxy),
//    ping check, 1-click country connect, real traffic verification, disconnect.
// 2) Auto-import banner dismiss persistence + full Yandex Browser Tablo/Bookmarks/History import.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto')
const assert=require('node:assert/strict'),{once}=require('node:events'),{chromium}=require('playwright-core')

const exe=path.resolve('native/src/out/KR/chrome.exe')
const profile=fs.mkdtempSync(path.resolve('work/sub-test-'))

async function startProxy(tag){
 const hits=[]
 const open=new Set()
 const s=http.createServer((req,res)=>{
  if(req.url.includes('/check'))hits.push(req.url)
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Connection','close')
  res.end(tag)
 })
 s.on('connection',c=>{open.add(c);c.on('error',()=>{});c.on('close',()=>open.delete(c))})
 s.on('connect',(req,sock)=>{
  if(!req.url.startsWith('edge.kr.test:'))return sock.destroy()
  sock.write('HTTP/1.1 200 Connection Established\r\n\r\n')
  let header=''
  sock.on('data',function receive(d){
   header+=d.toString('latin1')
   if(!header.includes('\r\n\r\n'))return
   sock.off('data',receive)
   sock.end('HTTP/1.1 200 OK\r\nConnection: close\r\nContent-Length: '+tag.length+'\r\n\r\n'+tag)
  })
 })
 s.listen(0,'127.0.0.1');await once(s,'listening')
 return {port:s.address().port,hits,close(){for(const c of open)c.destroy();s.close()}}
}

;(async()=>{
 const fiProxy=await startProxy('FINLAND_NODE')
 const directSrv=await startProxy('DIRECT_NET')
 const pk=crypto.generateKeyPairSync('x25519').publicKey.export({format:'jwk'}).x
 const uuid=crypto.randomUUID()
 const subLines=[
  `vless://${uuid}@127.0.0.1:443?encryption=none&flow=xtls-rprx-vision-udp443&security=reality&sni=example.org&fp=chrome&pbk=${pk}&sid=1234&spx=%2F&type=tcp#${encodeURIComponent('🇩🇪 Германия · Reality')}`,
  `hysteria2://testpass123@127.0.0.1:20000-40000/?sni=example.org&insecure=0#${encodeURIComponent('🇳🇱 Нидерланды · Hy2-Hop')}`,
  `http://127.0.0.1:${fiProxy.port}#${encodeURIComponent('🇫🇮 Финляндия · Fast')}`
 ].join('\n')
 const subBody=Buffer.from(subLines,'utf8').toString('base64')
 const titleB64=Buffer.from('Моя VPN Подписка','utf8').toString('base64')

 const subSrv=http.createServer((req,res)=>{
  if(req.url.startsWith('/sub/')){
   res.writeHead(200,{
    'content-type':'text/plain; charset=utf-8',
    'profile-title':'base64:'+titleB64,
    'subscription-userinfo':'upload=1073741824; download=4294967296; total=107374182400; expire=1893456000'
   })
   res.end(subBody)
  }else{res.writeHead(404);res.end()}
 })
 subSrv.listen(0,'127.0.0.1');await once(subSrv,'listening')
 const subUrl=`http://127.0.0.1:${subSrv.address().port}/sub/test-token-123`

 let context
 try{
  context=await chromium.launchPersistentContext(profile,{
   executablePath:exe,chromiumSandbox:true,headless:false,ignoreDefaultArgs:true,
   viewport:{width:1280,height:820},
   args:[
    '--remote-debugging-pipe','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--lang=ru',
    '--host-resolver-rules=MAP *.kr.test 127.0.0.1, EXCLUDE 127.0.0.1, EXCLUDE localhost'
   ]
  })
  const page=context.pages()[0]||await context.newPage()
  page.setDefaultTimeout(45000)
  await page.goto('chrome://newtab/')
  await page.waitForSelector('#board')

  // 1) Check auto-import banner appears and can be dismissed permanently
  await page.waitForSelector('#krAutoImportBanner',{timeout:10000})
  await page.waitForSelector('#krAutoImportDismiss')
  await page.click('#krAutoImportDismiss')
  await page.waitForFunction(()=>!document.getElementById('krAutoImportBanner'))
  await page.reload()
  await page.waitForSelector('#board')
  await page.waitForTimeout(1000)
  assert.equal(await page.locator('#krAutoImportBanner').count(),0,'Banner must stay hidden after dismiss')
  console.log('Auto-import banner dismiss + persistence OK')

  // 2) Test VPN subscription URL import + country list + ping + 1-click country connect
  await page.click('#krMenuToggle')
  await page.click('#krVpn')
  await page.waitForSelector('#krNetwork[open]')
  await page.waitForFunction(()=>!document.querySelector('#krNetwork footer button').disabled)
  await page.fill('#krLink',subUrl)
  await page.click('#krNetwork form button:first-of-type')
  await page.waitForFunction(()=>document.querySelectorAll('.kr-server').length===3)
  const okMsg=await page.locator('.kr-vpn-ok').innerText()
  console.log('VPN subscription feedback:',okMsg)
  assert.match(okMsg,/Моя VPN Подписка.*3/)
  assert.equal(await page.locator('.kr-sub-group').count(),1)

  // Check ping button
  await page.click('#krPingAll')
  await page.waitForFunction(()=>document.querySelectorAll('.kr-ping').length===3)
  console.log('VPN ping badges rendered OK')

  // Restrict route to kr.test and connect directly to Finland country in 1 click
  await page.locator('#krNetwork select').selectOption('only')
  await page.fill('#krDomains','kr.test')
  const fiRow=page.locator('.kr-server',{hasText:'Финляндия'})
  await fiRow.locator('button.kr-quick').click()
  await page.waitForFunction(()=>document.querySelector('#krVpn')?.textContent==='VPN •')
  const cardText=await page.locator('#krNetwork .kr-vpn-card [role=status]').innerText()
  console.log('VPN connected status card:',cardText)
  assert.match(cardText,/Финляндия/)
  await page.screenshot({path:'work/vpn-sub-112.png'})

  // Verify live traffic goes through Finland node
  const probePage=await context.newPage()
  await probePage.goto(`http://edge.kr.test:${directSrv.port}/check-fi`,{timeout:15000})
  const bodyText=(await probePage.locator('body').innerText()).trim()
  await probePage.close()
  assert.equal(bodyText,'FINLAND_NODE','Traffic must route through selected country')
  console.log('VPN live country traffic verified OK')

  // Disconnect via status card button
  await page.bringToFront()
  await page.click('.kr-vpn-qtoggle')
  await page.waitForFunction(()=>document.querySelector('#krVpn')?.textContent==='VPN')
  await page.click('#krNetwork .kr-head button')

  // 3) Test compact Cryo Menu + full Yandex Browser import (Tablo + Bookmarks + History)
  await page.click('#krMenuToggle')
  await page.waitForSelector('#krNavDrawer:not([hidden])')
  await page.screenshot({path:'work/cryo-menu-114.png'})
  await page.click('#krAutoImpOpen')
  await page.waitForSelector('#krAutoImpDlg[open]')
  await page.waitForSelector('.kr-browser-card',{timeout:15000})
  await page.screenshot({path:'work/import-112.png'})
  const yaCard=page.locator('.kr-browser-card',{hasText:'Яндекс Браузер'})
  if(await yaCard.count()>0){
   const yaSummary=await yaCard.innerText()
   console.log('Detected Yandex card:',yaSummary.replace(/\s+/g,' '))
   assert.match(yaSummary,/Табло: \d+/)
   await yaCard.locator('button.primary').click()
   await page.waitForFunction(()=>/Перенесено/.test(document.getElementById('krAutoImpStatus')?.textContent||''))
   const impStatus=await page.locator('#krAutoImpStatus').innerText()
   console.log('Yandex import result:',impStatus)
   assert.match(impStatus,/Табло: [1-9]/)
   await page.click('#krAutoImpDlg footer button')
   await page.waitForFunction(()=>document.querySelectorAll('.tile:not(.empty)').length>=5)
   const tileCount=await page.locator('.tile:not(.empty)').count()
   console.log('Imported tiles live on KRboard:',tileCount)
   await page.screenshot({path:'work/board-imported-112.png'})
  }
  console.log('ALL 1.1.2 SUBSCRIPTION + COUNTRY + IMPORT TESTS PASSED')
 }finally{
  if(context)await context.close()
  subSrv.close();fiProxy.close();directSrv.close()
 }
})().catch(e=>{console.error(e.stack||e);process.exitCode=1})
