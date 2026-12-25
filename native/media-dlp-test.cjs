const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{once}=require('node:events')
const assert=require('node:assert/strict'),{chromium}=require('playwright-core'),{execFileSync}=require('node:child_process')

const server=http.createServer((req,res)=>{
 if(req.url==='/video/test/'){
  res.writeHead(200,{'content-type':'text/html; charset=utf-8'})
  res.end('<!doctype html><title>KR-DLP-Fixture</title><p>RuTube page without raw mp4 items</p>')
 }else{res.writeHead(404);res.end()}
})

const profile=fs.mkdtempSync(path.resolve('work/dlp-test-'))
const logFile=path.join(profile,'chrome.log')
const exe=path.resolve('native/src/out/KR/chrome.exe')
let context
;(async()=>{
 server.listen(0,'127.0.0.1');await once(server,'listening')
 const port=server.address().port
 context=await chromium.launchPersistentContext(profile,{headless:false,chromiumSandbox:true,ignoreDefaultArgs:true,executablePath:exe,args:[
  '--remote-debugging-pipe','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--lang=ru','--force-renderer-accessibility',
  '--enable-logging','--v=0','--log-file='+logFile,'--host-resolver-rules=MAP rutube.ru 127.0.0.1'
 ]})
 const tab=context.pages()[0]||await context.waitForEvent('page',{timeout:15000})
 await tab.goto('http://rutube.ru:'+port+'/video/test/')
 await tab.waitForTimeout(800)
 await tab.bringToFront()
 const ps=`
  [Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
  Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
  $ui=[System.Windows.Automation.AutomationElement]
  $scope=[System.Windows.Automation.TreeScope]
  $proc=Get-CimInstance Win32_Process -Filter "Name='chrome.exe'"|Where-Object { !$_.CommandLine.Contains('--type=') -and $_.CommandLine.Replace('"','').Contains('--user-data-dir=${profile}') }|Select-Object -First 1
  if(!$proc){throw 'No chrome'}
  $cond=[System.Windows.Automation.PropertyCondition]::new($ui::ProcessIdProperty,[int]$proc.ProcessId)
  $btn=[System.Windows.Automation.PropertyCondition]::new($ui::ControlTypeProperty,[System.Windows.Automation.ControlType]::Button)
  foreach($w in $ui::RootElement.FindAll($scope::Children,$cond)){
   if($w.Current.Name.Contains('KR-DLP-Fixture') -and $w.Current.IsKeyboardFocusable){$w.SetFocus();Start-Sleep -Milliseconds 250}
  }
  function Click([string]$pat){
   $until=(Get-Date).AddSeconds(6)
   do{
    foreach($w in $ui::RootElement.FindAll($scope::Children,$cond)){
     foreach($b in $w.FindAll($scope::Descendants,$btn)){
      if(!$b.Current.IsOffscreen -and $b.Current.IsEnabled -and $b.Current.Name -match $pat){
       $inv=$null
       if($b.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern,[ref]$inv)){
        $inv.Invoke();Write-Output ('CLICKED: '+$b.Current.Name);return $true
       }
      }
     }
    }
    Start-Sleep -Milliseconds 150
   }while((Get-Date) -lt $until)
   return $false
  }
  if(!(Click '^↓')){throw 'No Media button'}
  Start-Sleep -Milliseconds 400
  if(!(Click 'Лучшее')){throw 'No Best MP4 button'}
 `
 console.log(execFileSync('pwsh.exe',['-NoProfile','-NonInteractive','-Command',ps],{encoding:'utf8'}))
 await tab.waitForTimeout(3000)
 assert.equal(await tab.title(),'KR-DLP-Fixture','Browser must stay alive after clicking download')
 console.log('DLP click survived cleanly without crash')
})().catch(e=>{
 console.error(e.stack||e.message)
 if(fs.existsSync(logFile)){
  const txt=fs.readFileSync(logFile,'utf8')
  const hits=txt.split(/\r?\n/).filter(l=>/FATAL|DCHECK|Check failed|ERROR/i.test(l)).slice(0,25)
  console.error('=== CHROME LOG ===\n'+hits.join('\n'))
 }
 process.exitCode=1
}).finally(async()=>{if(context)await context.close().catch(()=>{});server.close()})
