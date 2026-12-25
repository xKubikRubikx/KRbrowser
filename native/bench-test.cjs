const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{once}=require('node:events')
const {chromium}=require('playwright-core'),{execFileSync}=require('node:child_process')

const profile=fs.mkdtempSync(path.resolve('work/bench-'))
const exe=path.resolve('native/src/out/KR/chrome.exe')
const server=http.createServer((req,res)=>{
 res.writeHead(200,{'content-type':'text/html; charset=utf-8'})
 res.end('<!doctype html><title>Bench</title><main style="height:2000px;background:#101216;color:#eee"><h1>KRbrowser Benchmark</h1><canvas id="c" width="400" height="200"></canvas><script>const g=c.getContext("2d");g.fillStyle="#a8cfe0";g.fillRect(10,10,200,80);</script></main>')
})
let context
;(async()=>{
 server.listen(0,'127.0.0.1');await once(server,'listening')
 const url='http://127.0.0.1:'+server.address().port+'/'
 const t0=Date.now()
 context=await chromium.launchPersistentContext(profile,{headless:false,chromiumSandbox:true,ignoreDefaultArgs:true,executablePath:exe,args:[
  '--remote-debugging-pipe','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--lang=ru'
 ]})
 const p1=context.pages()[0]||await context.waitForEvent('page',{timeout:15000})
 await p1.goto('chrome://new-tab-page-third-party/')
 await p1.waitForSelector('#krPerfOpen')
 const startupMs=Date.now()-t0
 const p2=await context.newPage();await p2.goto(url)
 const p3=await context.newPage();await p3.goto(url)
 await p1.waitForTimeout(3000)
 const ps=`
  $procs=Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.ExecutablePath -eq '${exe}' }
  $root=$procs | Where-Object { !$_.CommandLine.Contains('--type=') -and $_.CommandLine.Replace('"','').Contains('--user-data-dir=${profile}') } | Select-Object -First 1
  if(!$root){throw 'Root process not found'}
  $ids=@($root.ProcessId)
  $changed=$true
  while($changed){
   $changed=$false
   foreach($p in $procs){
    if(($ids -contains $p.ParentProcessId) -and !($ids -contains $p.ProcessId)){$ids+=$p.ProcessId;$changed=$true}
   }
  }
  $live=Get-Process -Id $ids -ErrorAction SilentlyContinue
  $ramMB=[math]::Round((($live | Measure-Object WorkingSet64 -Sum).Sum / 1MB),1)
  $privMB=[math]::Round((($live | Measure-Object PrivateMemorySize64 -Sum).Sum / 1MB),1)
  $cpuSec=[math]::Round((($live | Measure-Object CPU -Sum).Sum),2)
  "$($live.Count) procs | WorkingSet=\${ramMB} MiB | Private=\${privMB} MiB | TotalCPU=\${cpuSec}s"
 `
 const stats=execFileSync('pwsh.exe',['-NoProfile','-NonInteractive','-Command',ps],{encoding:'utf8'}).trim()
 console.log(`Startup to interactive board: ${startupMs} ms | 3 tabs (${stats})`)
})().catch(e=>{console.error(e.stack||e);process.exitCode=1}).finally(async()=>{if(context)await context.close();server.close()})
