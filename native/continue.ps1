param([int]$SyncPid)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
function WriteBuildStatus([string]$Message){
  Add-Content ../work/pipeline.log "$(Get-Date -Format s) $Message"
}
try {
  $sync=Get-CimInstance Win32_Process -Filter "ProcessId=$SyncPid"
  if(!$sync -or $sync.CommandLine -notlike '*gclient sync --no-history --nohooks*'){throw 'Expected gclient cmd not found'}
  $job=Get-Process -Id $SyncPid
  WriteBuildStatus "Waiting for gclient PID $SyncPid"
  [void]$job.Handle
  $job.WaitForExit()
  $result=$job.ExitCode
  WriteBuildStatus "gclient exit $result"
  if($result -ne 0){
    Copy-Item ../work/sync.log ../work/sync-initial.log
    WriteBuildStatus 'Retry dependency sync once'
    & "$PSHOME\pwsh.exe" -NoProfile -File ./sync.ps1
    if($LASTEXITCODE){throw "Sync failed, see work/sync.log"}
  }
  if((Get-PSDrive D).Free -lt 50GB){throw 'Less than 50 GiB left before compile'}
  WriteBuildStatus 'Running hooks, GN and autoninja'
  cmd.exe /c 'build.cmd synced > ..\work\build.log 2>&1'
  if($LASTEXITCODE){throw "Build returned $LASTEXITCODE, see work/build.log"}
  if(!(Test-Path ./src/out/KR/chrome.exe)){throw 'Missing chrome.exe'}
  WriteBuildStatus 'Compile and initial WebUI smoke passed. Full acceptance pending.'
} catch {WriteBuildStatus $_.Exception.Message;exit 1}


