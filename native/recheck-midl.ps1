param([Parameter(Mandatory)] [string]$First)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
if(Get-Process siso -ErrorAction SilentlyContinue){throw 'Wait for siso to exit'}
$env:TEMP=$env:TMP=(Resolve-Path ../work).Path
if($First -notmatch '^tmp[a-zA-Z0-9_]+$'){throw 'Expected temporary directory basename'}
$scriptDir=$PSScriptRoot
Set-Location src/out/KR
$lines=@(Get-Content siso_failed_commands.bat|Where-Object {$_ -like '../../third_party/cpython3/host/bin/python3 ../../build/toolchain/win/midl.py environment.x64 *'})
if($lines.Count -ne 1){throw 'Expected one MIDL failure'}
$argsList=$lines[0].Split(' ',[System.StringSplitOptions]::RemoveEmptyEntries)
$py=$argsList[0]
$params=$argsList[1..($argsList.Length-1)]
if($params[2] -notmatch '^\.\./\.\./third_party/win_build_output/midl/[a-zA-Z0-9_/]+$' -or $params[5] -notmatch '^[a-zA-Z0-9_]+\.tlb$'){throw 'Unexpected MIDL job'}
$path=$params[2].Substring(6)+'/x64'
$baseline="$scriptDir/src/$path"
$repeat=& $py @params
if($LASTEXITCODE -ne 1){throw 'Cannot reproduce failure'}
$match=@($repeat|Where-Object {$_ -match 'copy /y '})
if($match.Count -ne 1 -or $match[0] -notmatch 'copy /y (.+)\\\* '){throw 'No local baseline generated'}
$second=$Matches[1]
if((Split-Path $second) -ne $env:TEMP){throw 'Unexpected path'}
$source=Join-Path $env:TEMP $First
foreach($file in Get-ChildItem $source -File){
 if((Get-FileHash $file.FullName).Hash -ne (Get-FileHash "$second/$($file.Name)").Hash){throw 'Not reproducible'}
 if($file.Name -ne $params[5] -and (Get-FileHash $file.FullName).Hash -ne (Get-FileHash "$baseline/$($file.Name)").Hash){throw "Different file $($file.Name)"}
}
$tlb=$params[5]
node "$scriptDir/baseline.cjs" record "$path/$tlb" "$source/$tlb" "$second/$tlb"
if($LASTEXITCODE){throw 'Baseline checks failed'}
& $py @params
if($LASTEXITCODE){throw 'Verification failed'}
Write-Output "Matched local output twice and verified $tlb"
