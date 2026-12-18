const path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto'),http=require('node:http'),assert=require('node:assert/strict')
const sharp=require('sharp'),{chromium}=require('playwright-core')
const reference=process.argv.includes('--reference')
const executablePath=path.resolve(reference?'release/KRbrowser-0.1-dev/Application/chrome.exe':'native/src/out/KR/chrome.exe')
const fixture=fs.readFileSync('work/kr-colors.webm')
const profile=fs.mkdtempSync(path.resolve('work/tone-test-'))
const server=http.createServer()
;(async()=>{
 const pic=await sharp({create:{width:480,height:270,channels:3,background:'#de7831'}}).png().toBuffer()
 server.on('request',(req,res)=>{
  if(req.url==='/img'){res.setHeader('Content-Type','image/png');return res.end(pic)}
  if(req.url==='/movie'){res.setHeader('Content-Type','video/webm');return res.end(fixture)}
  res.setHeader('Content-Type','text/html;charset=utf-8')
  res.end(`<style>body{margin:0;background:white;color:black}img,video{position:absolute;width:320px;height:180px;top:100px}img{left:0}video{left:320px}button{background:#eee;color:#111}section{position:absolute;top:0;left:480px;width:160px;height:90px;background:white;color-scheme:light dark}@media(prefers-color-scheme:dark){section{background:#162738}}</style><h2>KRbrowser</h2><button>Кнопка</button><input placeholder="Текст"><section></section><img src="/img"><video muted preload="auto" src="/movie"></video>`)
 })
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 const context=await chromium.launchPersistentContext(profile,{executablePath,headless:true,colorScheme:null,chromiumSandbox:true,ignoreDefaultArgs:true,viewport:{width:640,height:300},args:['--headless=new','--no-first-run','--no-default-browser-check','--remote-debugging-pipe','--user-data-dir='+profile,'--lang=ru']})
 try{
  const p=await context.newPage(),control=await context.newCDPSession(p)
  await p.goto('http://127.0.0.1:'+server.address().port)
  await p.waitForFunction(()=>document.querySelector('video').readyState>=2)
  let board
  if(!reference){
   board=await context.newPage();await board.goto('chrome://new-tab-page-third-party/')
  }
  async function snapshot(mode,brightness=100,contrast=100){
   if(reference){
    await control.send('Emulation.setAutoDarkModeOverride',{enabled:mode!==2})
    await p.emulateMedia({colorScheme:mode===1?'light':'dark'})
   }else{
    await board.bringToFront()
    await board.getByRole('button',{name:'Цвета сайтов',exact:true}).click()
    await board.locator('#krAppearance .primary:enabled').waitFor()
    await board.locator('#krAppearance select').selectOption(''+mode)
    if(mode!==2){
     await board.locator('#krBrightness').fill(''+brightness)
     await board.locator('#krContrast').fill(''+contrast)
    }
    await board.locator('#krAppearance .primary').click()
    await board.getByText('Сохранено',{exact:true}).waitFor()
    await board.locator('#krAppearance button[type=button]').click()
    await p.bringToFront()
   }
   await p.waitForTimeout(600)
   const raw=await p.screenshot({path:'work/colors-'+(reference?'cdp':'kr')+'-'+mode+'-'+brightness+'.png'})
   const pixel=async(left,top)=>[...await sharp(raw).extract({left,top,width:1,height:1}).removeAlpha().raw().toBuffer()]
   const hash=async left=>crypto.createHash('sha256').update(await sharp(raw).extract({left,top:104,width:312,height:172}).raw().toBuffer()).digest('hex')
   const info={page:await pixel(400,50),auto:await pixel(500,50),img:await hash(4),video:await hash(324)}
   console.log(mode,brightness,contrast,info.page,info.auto,await p.evaluate(()=>[matchMedia('(prefers-color-scheme: dark)').matches,getComputedStyle(document.querySelector('section')).backgroundColor]))
   return info
  }
  const original=await snapshot(2),automatic=await snapshot(0),forced=await snapshot(1)
  assert(original.page[0]>240)
  assert(automatic.page[0]<80&&forced.page[0]<80)
  assert.deepEqual(automatic.auto,[22,39,56])
  for(const s of [automatic,forced]){assert.equal(s.img,original.img);assert.equal(s.video,original.video)}
  if(!reference){
   const adjusted=await snapshot(1,115,90)
   assert.notDeepEqual(adjusted.page,forced.page)
   assert.equal(adjusted.img,original.img);assert.equal(adjusted.video,original.video)
  }
  console.log('Dark background, native dark section and identical image/video pixels OK')
 }finally{await context.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())
