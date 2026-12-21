param([Parameter(Mandatory)][int]$Controller)
$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot\.."
$process=Get-Process -Id $Controller -ErrorAction SilentlyContinue
if($process){
 $command=Get-CimInstance Win32_Process -Filter "ProcessId=$Controller"
 if($command.CommandLine -notmatch 'native\\compile\.ps1'){throw 'Unexpected controller'}
 $process.WaitForExit()
}
$tail=Get-Content work/pipeline.log -Tail 2
if($tail[0] -notlike "*Start native-test (controller $Controller)" -or $tail[1] -notmatch 'native-test OK$'){throw 'No successful launch in this build'}
if(Get-Process siso,gn -ErrorAction SilentlyContinue){throw 'Another build active'}
node native/privacy-test.cjs
exit $LASTEXITCODE
