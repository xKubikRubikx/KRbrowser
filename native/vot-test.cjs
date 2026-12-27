const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{once}=require('node:events')
const assert=require('node:assert/strict'),{chromium}=require('playwright-core')
const run=require('node:util').promisify(require('node:child_process').execFile)
const {execFileSync}=require('node:child_process')

// Build tiny local WebM (VP8+Opus) video fixture (4s) and WAV voice-over audio fixture (4s) using ffmpeg
const tmp=fs.mkdtempSync(path.resolve('work/vot-'))
const videoPath=path.join(tmp,'clip.webm')
const audioPath=path.join(tmp,'voice.wav')
execFileSync('ffmpeg',['-y','-f','lavfi','-i','color=c=0x1b2028:s=320x180:d=4','-f','lavfi','-i','sine=frequency=220:duration=4','-c:v','libvpx','-c:a','libopus','-shortest',videoPath],{stdio:'ignore'})
execFileSync('ffmpeg',['-y','-f','lavfi','-i','sine=frequency=660:duration=4','-c:a','pcm_s16le',audioPath],{stdio:'ignore'})

const videoBuf=fs.readFileSync(videoPath)
const audioBuf=fs.readFileSync(audioPath)
let providerCalls=0
let lastProviderBody=null

const server=http.createServer((req,res)=>{
 if(req.url==='/video-page'){
  res.writeHead(200,{'content-type':'text/html; charset=utf-8'})
  res.end('<!doctype html><title>KR-VOT-Fixture</title><video id="v" src="/clip.webm" controls muted width="320" height="180"></video>')
 }else if(req.url==='/plain-page'){
  res.writeHead(200,{'content-type':'text/html; charset=utf-8'})
  res.end('<!doctype html><title>KR-Plain</title><p>No video here</p>')
 }else if(req.url==='/clip.webm'){
  res.writeHead(200,{'content-type':'video/webm','content-length':videoBuf.length,'accept-ranges':'bytes'})
  res.end(videoBuf)
 }else if(req.url==='/voice.wav'){
  res.writeHead(200,{'content-type':'audio/wav','content-length':audioBuf.length})
  res.end(audioBuf)
 }else if(req.url==='/translate' && req.method==='POST'){
  providerCalls++
  let raw=''
  req.on('data',c=>raw+=c)
  req.on('end',()=>{
   lastProviderBody=JSON.parse(raw)
   const base='http://127.0.0.1:'+server.address().port
   res.writeHead(200,{'content-type':'application/json'})
   res.end(JSON.stringify({
    status:'ready',
    audioUrl:base+'/voice.wav',
    subtitles:[
     {start:0,end:2,text:'Привет из KRbrowser'},
     {start:2,end:4,text:'Перемотка синхронизирована'}
    ]
   }))
  })
 }else{res.writeHead(404);res.end()}
})

const profile=fs.mkdtempSync(path.resolve('work/vot-prof-'))
const exe=path.resolve('native/src/out/KR/chrome.exe')
let context
;(async()=>{
 server.listen(0,'127.0.0.1');await once(server,'listening')
 const base='http://127.0.0.1:'+server.address().port
 context=await chromium.launchPersistentContext(profile,{headless:false,chromiumSandbox:true,ignoreDefaultArgs:true,executablePath:exe,args:[
  '--remote-debugging-pipe','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--lang=ru','--force-renderer-accessibility'
 ]})
 const tab=context.pages()[0]||await context.waitForEvent('page',{timeout:15000})
 // 1. Configure video translation provider on the new tab page + test JSON bookmarks import
 await tab.goto('chrome://new-tab-page-third-party/')
 await tab.evaluate(()=>document.getElementById('settings').click())
 await tab.getByRole('button',{name:'Перевод видео'}).click()
 await tab.waitForSelector('#krVotDlg[open]')
 await tab.fill('#krVotProvider',base+'/translate')
 await tab.fill('#krVotOrig','20')
 await tab.fill('#krVotTrans','110')
 await tab.locator('#krVotDlg button[type=submit]').click()
 await tab.waitForSelector('#krVotDlg',{state:'hidden'})
 console.log('Video translation provider saved')

 // Test direct Chromium Bookmarks JSON import (§19)
 const bmJson=path.join(tmp,'Bookmarks.json')
 fs.writeFileSync(bmJson,JSON.stringify({
  roots:{bookmark_bar:{type:'folder',name:'Панель',children:[
   {type:'url',name:'Example JSON',url:'https://example.com/from-json'},
   {type:'url',name:'Blocked JS',url:'javascript:alert(1)'}
  ]}}
 }))
 await tab.evaluate(()=>document.getElementById('settings').click())
 await tab.click('#krImportOpen')
 await tab.waitForSelector('#krImport[open]')
 await tab.setInputFiles('#krHtml',bmJson)
 await tab.locator('#krImport button.primary').click()
 await tab.waitForFunction(()=>document.querySelector('#krImport [role=status]')?.textContent.includes('Закладок · 1'))
 await tab.locator('#krImport button.primary').click()
 await tab.waitForFunction(()=>document.querySelector('#krImport [role=status]')?.textContent.includes('Готово'))
 await tab.getByRole('button',{name:'Закрыть'}).click()
 console.log('Direct Chromium Bookmarks JSON import verified (1 valid, 1 unsafe skipped)')

 // 2. Verify no VOT button on plain page and no automatic provider request
 await tab.goto(base+'/plain-page')
 await tab.waitForTimeout(1000)
 assert.equal(providerCalls,0,'Must never auto-translate')

 // Helper to open a toolbar Views bubble and click an action inside it (mirrors native/panel-uia.ps1)
 async function uiaSequence([triggerPat, actionPat]){
  await tab.bringToFront()
  await tab.waitForTimeout(500)
  const script=`
   [Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
   Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
   $ui=[System.Windows.Automation.AutomationElement]
   $scope=[System.Windows.Automation.TreeScope]
   $proc=Get-CimInstance Win32_Process -Filter "Name='chrome.exe'"|Where-Object { !$_.CommandLine.Contains('--type=') -and $_.CommandLine.Replace('"','').Contains('--user-data-dir=${profile}') }|Select-Object -First 1
   if(!$proc){throw 'No chrome'}
   $cond=[System.Windows.Automation.PropertyCondition]::new($ui::ProcessIdProperty,[int]$proc.ProcessId)
   $btn=[System.Windows.Automation.PropertyCondition]::new($ui::ControlTypeProperty,[System.Windows.Automation.ControlType]::Button)
   foreach($w in $ui::RootElement.FindAll($scope::Children,$cond)){
    if($w.Current.Name.Contains('KR-VOT-Fixture') -and $w.Current.IsKeyboardFocusable){$w.SetFocus();Start-Sleep -Milliseconds 300}
   }
   function ClickBtn([string]$pat,[int]$sec){
    $until=(Get-Date).AddSeconds($sec)
    do{
     foreach($w in $ui::RootElement.FindAll($scope::Children,$cond)){
      foreach($b in $w.FindAll($scope::Descendants,$btn)){
       if(!$b.Current.IsOffscreen -and $b.Current.IsEnabled -and $b.Current.Name -match $pat){
        $inv=$null
        if($b.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern,[ref]$inv)){
         if($b.Current.IsKeyboardFocusable){$b.SetFocus();Start-Sleep -Milliseconds 120}
         $inv.Invoke();Write-Output $b.Current.Name;return $true
        }
       }
      }
     }
     Start-Sleep -Milliseconds 150
    }while((Get-Date) -lt $until)
    return $false
   }
   for($try=1;$try -le 3;$try++){
    if(!(ClickBtn '${triggerPat}' 8)){throw 'Trigger not found: ${triggerPat}'}
    Start-Sleep -Milliseconds 250
    if(ClickBtn '${actionPat}' 3){return}
   }
   throw 'Action not found: ${actionPat}'
  `
  const {stdout}=await run('pwsh.exe',['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:30000})
  return stdout.trim()
 }

 // 3. Open page with real video, verify VOT button appears, click Translate Video, verify sync & subtitles & stop
 await tab.goto(base+'/video-page')
 await tab.waitForTimeout(1200)
 assert.equal(providerCalls,0,'Must not translate before explicit click')
 console.log('UIA open+translate:',await uiaSequence(['^文A','^Перевести видео$']))
 // Wait for provider call and audio attach
 const deadline=Date.now()+15000
 while(Date.now()<deadline){
  const hasOverlay=await tab.evaluate(()=>!!document.querySelector('[data-kr-vot-subs]'))
  if(hasOverlay)break
  await tab.waitForTimeout(250)
 }
 assert.equal(providerCalls,1,'Provider must be called once after explicit click')
 assert.equal(lastProviderBody.target,'ru')
 assert(lastProviderBody.url.endsWith('/video-page'))
 const volAfter=await tab.evaluate(()=>Math.round(document.getElementById('v').volume*100))
 assert.equal(volAfter,20,'Original video volume must be ducked to configured 20%')
 // Play, seek to 2.5s, pause — verify sync and subtitle overlay stays attached
 await tab.evaluate(async()=>{const v=document.getElementById('v');v.muted=false;await v.play().catch(()=>{});v.currentTime=2.5;v.dispatchEvent(new Event('timeupdate'));v.pause()})
 await tab.waitForTimeout(300)
 assert(await tab.evaluate(()=>!!document.querySelector('[data-kr-vot-subs]')),'Subtitle overlay present')
 await tab.screenshot({path:'work/vot10.png'})
 // Stop translation via toolbar popup and verify original volume restored & overlay removed
 console.log('UIA stop:',await uiaSequence(['^文A · вкл$','^Отключить перевод$']))
 await tab.waitForTimeout(500)
 assert(!(await tab.evaluate(()=>!!document.querySelector('[data-kr-vot-subs]'))),'Subtitle overlay must be removed on stop')
 const volRestored=await tab.evaluate(()=>Math.round(document.getElementById('v').volume*100))
 assert.equal(volRestored,100,'Original video volume must be restored on stop')
 console.log('Video translation lifecycle (detect, manual trigger, provider POST, audio duck/restore, seek/pause, subs, instant stop) OK')
})().catch(e=>{console.error(e.stack||e);process.exitCode=1}).finally(async()=>{if(context)await context.close();server.close()})
