# Run from pwsh. All browser tests create new profiles under work.
$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot\.."
if(Get-Process siso,gn -ErrorAction SilentlyContinue){throw 'Wait for build to finish'}
$last=Get-Content work/pipeline.log -Tail 1
if($last -notmatch 'native-test OK$'){throw "No successful smoke for latest build ($last)"}
$engine='native/src/out/KR'
$run=Join-Path "$pwd\work" ('regression-'+(Get-Date -Format yyyyMMdd-HHmmss))
New-Item -ItemType Directory -Path $run|Out-Null
$manifest=@('chrome.exe','chrome.dll','resources.pak','locales\ru.pak','locales\en-US.pak','KRNet\KRNet.dll','KRNet\sing-box.exe')
function Get-KrInputs {
 foreach($name in $manifest){
  "$((Get-FileHash -LiteralPath "$engine\$name").Hash)  $name"
 }
}
$initial=Get-KrInputs
Set-Content "$run\inputs.sha256" $initial
$failures=@()
function Invoke-KrRegression([string]$test,[string]$program,[string[]]$options){
 if(Get-Process siso,gn -ErrorAction SilentlyContinue){throw 'Build started during tests'}
 $log="$run\$test.log"
 Write-Output "$(Get-Date -Format T) $test"
 & $program @options >$log 2>&1
 $status=$LASTEXITCODE
 if($status){$script:failures+=$test}
 $result="$(Get-Date -Format s) $test exit=$status"
 Add-Content "$run\results.log" $result
 Write-Output $result
}
Write-Output $run
Invoke-KrRegression 'sources' node @('replay-test.cjs')
Invoke-KrRegression 'resources' node @('native/check-pak.cjs','--titles')
Invoke-KrRegression 'panels' node @('native/panel-test.cjs')
Invoke-KrRegression 'gain-processing' cmd.exe @('/d','/c','native\gain-test.cmd')
Invoke-KrRegression 'tab-audio' node @('native/audio-test.cjs')
Invoke-KrRegression 'split' node @('native/split-test.cjs')
Invoke-KrRegression 'permissions' node @('native/permissions-test.cjs')
Invoke-KrRegression 'payments' node @('native/payments-test.cjs')
Invoke-KrRegression 'palette' node @('native/palette-test.cjs')
Invoke-KrRegression 'installer-prompt' node @('native/installer-prompt.cjs')
Invoke-KrRegression 'session' node @('native/session-test.cjs')
Invoke-KrRegression 'crash' "$PSHOME\pwsh.exe" @('-NoProfile','-File','native/crash-test.ps1')
Invoke-KrRegression 'theme' node @('native/theme/test.cjs')
Invoke-KrRegression 'filter' node @('native/filters/browser-test.cjs')
Invoke-KrRegression 'media' node @('native/media-test.cjs')
Invoke-KrRegression 'stream-fixtures' "$PSHOME\pwsh.exe" @('-NoProfile','-File','native/streams-fixture.ps1')
Invoke-KrRegression 'streams' node @('native/streams-test.cjs','--native')
Invoke-KrRegression 'network' node @('vpn/native-test.cjs')
if(Compare-Object $initial (Get-KrInputs)){throw 'Binary inputs changed during tests'}
if($failures.Count){throw "Failed: $failures. See $run"}
Add-Content "$run\results.log" 'PASS'
