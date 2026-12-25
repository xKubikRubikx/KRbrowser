const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const run=require('node:util').promisify(require('node:child_process').execFile)
const profile=fs.mkdtempSync(path.resolve('work/polish-'))
const exe=path.resolve('native/src/out/KR/chrome.exe')
let context
;(async()=>{
 context=await chromium.launchPersistentContext(profile,{headless:false,chromiumSandbox:true,ignoreDefaultArgs:true,executablePath:exe,args:[
  '--remote-debugging-pipe','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--lang=ru','--force-renderer-accessibility'
 ]})
 const tab=context.pages()[0]||await context.waitForEvent('page',{timeout:15000})
 await tab.goto('chrome://new-tab-page-third-party/')
 await tab.waitForSelector('#krPerfOpen',{timeout:15000})
 // Verify via UIA that AI Mode button and Profile Avatar button are absent in normal window
 const uiaScript=`
  [Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
  Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
  $ui=[System.Windows.Automation.AutomationElement]
  $scope=[System.Windows.Automation.TreeScope]
  $proc=Get-CimInstance Win32_Process -Filter "Name='chrome.exe'"|Where-Object { !$_.CommandLine.Contains('--type=') -and $_.CommandLine.Replace('"','').Contains('--user-data-dir=${profile}') }|Select-Object -First 1
  if(!$proc){throw 'Process not found'}
  $cond=[System.Windows.Automation.PropertyCondition]::new($ui::ProcessIdProperty,[int]$proc.ProcessId)
  $btnCond=[System.Windows.Automation.PropertyCondition]::new($ui::ControlTypeProperty,[System.Windows.Automation.ControlType]::Button)
  $names=@()
  foreach($w in $ui::RootElement.FindAll($scope::Children,$cond)){
   foreach($b in $w.FindAll($scope::Descendants,$btnCond)){ if(!$b.Current.IsOffscreen){ $names+=$b.Current.Name } }
  }
  $names -join ' | '
 `
 const {stdout}=await run('pwsh.exe',['-NoProfile','-NonInteractive','-Command',uiaScript],{windowsHide:true,timeout:20000})
 console.log('Visible toolbar buttons:',stdout.trim())
 assert(!/Режим ИИ|AI Mode/i.test(stdout),'AI Mode button must be hidden')
 assert(!/\bПрофиль\b|\bYou\b|\bAvatar\b/i.test(stdout),'Profile avatar button must be hidden in normal window')
 assert(/\bKR\b/.test(stdout),'KR button must be present')
 // Open Performance dialog and configure Memory Saver + exceptions + reduced motion
 await tab.click('#krPerfOpen')
 await tab.waitForSelector('#krPerf[open]')
 await tab.locator('#krPerfEnabled').setChecked(true)
 await tab.selectOption('#krPerfMode','2')
 await tab.selectOption('#krPerfMinutes','60')
 await tab.fill('#krPerfExceptions','example.com\nmusic.yandex.ru')
 await tab.locator('#krPerfReduced').setChecked(true)
 await tab.screenshot({path:'work/perf09.png'})
 await tab.locator('#krPerf button[type=submit]').click()
 await tab.waitForSelector('#krPerf',{state:'hidden'})
 const hasReduced=await tab.evaluate(()=>document.documentElement.classList.contains('kr-reduced'))
 assert.equal(hasReduced,true,'kr-reduced class must be active')
 // Reload and confirm persistence from Chromium prefs / Local State
 await tab.reload()
 await tab.waitForSelector('#krPerfOpen')
 await tab.click('#krPerfOpen')
 await tab.waitForSelector('#krPerf[open]')
 assert.equal(await tab.locator('#krPerfEnabled').isChecked(),true)
 assert.equal(await tab.locator('#krPerfMode').inputValue(),'2')
 assert.equal(await tab.locator('#krPerfMinutes').inputValue(),'60')
 assert.equal(await tab.locator('#krPerfReduced').isChecked(),true)
 const exVal=await tab.locator('#krPerfExceptions').inputValue()
 assert(exVal.includes('example.com')&&exVal.includes('music.yandex.ru'),'Exceptions must persist')
 console.log('AI Mode hidden, Avatar hidden, Performance & Memory Saver prefs persisted OK')
})().catch(e=>{console.error(e.stack||e);process.exitCode=1}).finally(async()=>{if(context)await context.close()})
