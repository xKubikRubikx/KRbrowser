const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const {execFileSync} = require('node:child_process')
const {chromium} = require('playwright-core')

// Explicit opt-in: this test clicks the labelled yadown.ru action on your public song.
const link = new URL(process.argv[2])
assert.equal(link.origin, 'https://suno.com')
assert.match(link.pathname, /^\/(?:s\/[A-Za-z0-9_-]+|song\/[a-f0-9-]{36})$/i)
const preview = process.argv.includes('--preview')
const exe = path.resolve(process.env.KR_TEST_EXE || 'native/src/out/KR/chrome.exe')
const profile = fs.mkdtempSync(path.resolve('work/song-test-'))
const downloads = path.join(profile, 'downloads')
fs.mkdirSync(downloads)
fs.mkdirSync(path.join(profile,'Default'))
fs.writeFileSync(path.join(profile,'Default/Preferences'), JSON.stringify({download:{default_directory:downloads,prompt_for_download:false}}))

async function main(){
 const c = await chromium.launchPersistentContext(profile, {executablePath:exe,chromiumSandbox:true,ignoreDefaultArgs:true,
  args:['--headless=new','--remote-debugging-pipe','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--lang=ru']})
 try {
  const p = c.pages()[0] || await c.newPage()
  await p.goto(link.href,{waitUntil:'domcontentloaded',timeout:30000})
  await p.locator('button[aria-label="Play"]').first().click({timeout:20000})
  const id = new URL(p.url()).pathname.split('/')[2]
  assert.match(id,/^[a-f0-9-]{36}$/i)
  await p.waitForFunction(id=>[...document.links].some(a=>a.pathname==='/song/'+id && a.getBoundingClientRect().top>innerHeight-90),id)
  const session = await c.newCDPSession(p)
  let selector='[data-kr-media-pill]'
  let matched=false
  if(preview){
   selector='[data-preview-pill]'
   const source=fs.readFileSync('native/media_overlay.js','utf8').replaceAll('data-kr-media-pill','data-preview-pill')
   const {frameTree}=await session.send('Page.getFrameTree')
   const {executionContextId}=await session.send('Page.createIsolatedWorld',{frameId:frameTree.frame.id,worldName:'test-overlay'})
   await session.send('Runtime.evaluate',{contextId:executionContextId,expression:'('+source+')("preview",true)'})
   p.on('console',msg=>{if(msg.text().startsWith('__KR_DLP__:preview:6:0:'+encodeURIComponent('https://suno.com/song/'+id)+':'))matched=true})
  }
  const pill=p.locator(selector).first()
  // Wait for Suno hydration and the browser's isolated overlay listener.
  for(let i=0;i<45;i++){
   await p.mouse.move(i%2 ? 113 : 130,686)
   await p.waitForTimeout(180)
   if(await pill.isVisible())break
  }
  assert(await pill.isVisible(),'Missing Media Hunter overlay')
  await p.waitForTimeout(260)
  const b=await pill.boundingBox()
  await p.mouse.click(b.x+b.width/2,b.y+b.height/2)
  await p.waitForTimeout(250)
  const {root}=await session.send('DOM.getDocument',{depth:-1,pierce:true})
  const {nodeId}=await session.send('DOM.querySelector',{nodeId:root.nodeId,selector})
  const {node}=await session.send('DOM.describeNode',{nodeId,depth:-1,pierce:true})
  function find(n){
   if(n.nodeName==='BUTTON' && n.children?.some(s=>s.children?.some(t=>t.nodeValue==='yadown.ru')))return n
   for(const child of n.children||[]){const found=find(child);if(found)return found}
  }
  const item=find(node.shadowRoots[0])
  assert(item,'Missing MP3 action')
  const {model}=await session.send('DOM.getBoxModel',{backendNodeId:item.backendNodeId})
  const [x,y,,,x2,y2]=model.border
  assert(y>=0 && y2<=720 && x>=0 && x2<=1280,'Button outside viewport')
  await p.mouse.click((x+x2)/2,(y+y2)/2)
  console.log('Clicked floating MP3 action in bottom player')
  if(preview){
   await p.waitForTimeout(400)
   assert(matched,'Wrong song')
   console.log('Selected track ID OK')
   return
  }
  for(let i=0;i<120;i++){
   await p.waitForTimeout(500)
   const file=fs.readdirSync(downloads).find(f=>f.endsWith('.mp3'))
   if(!file)continue
   const target=path.join(downloads,file)
   if(!fs.statSync(target).size)continue
   await p.waitForTimeout(800)
   execFileSync(path.join(path.dirname(exe),'Media/ffmpeg.exe'),['-v','error','-xerror','-i',target,'-map','0:a:0','-f','null','-'])
   console.log('Decoded complete MP3',fs.statSync(target).size,'bytes')
   return
  }
  throw Error('No MP3 in isolated download folder')
 } finally {await c.close()}
}
main().catch(e=>{console.error(e.message.slice(0,250));process.exitCode=1})
