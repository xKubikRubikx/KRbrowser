# Apply accumulated native overlays only between builds.
$ErrorActionPreference='Stop'
$root=(Resolve-Path "$PSScriptRoot\..").Path
Push-Location $root
try {
 if(Get-Process -Name siso,gn -ErrorAction SilentlyContinue){throw 'Build in progress'}
 $controllers=Get-CimInstance Win32_Process -Filter "Name='pwsh.exe'"|Where-Object {
  $_.ProcessId -ne $PID -and $_.CommandLine -match '(?i)-File\s+"?[^"]*\\native\\compile\.ps1'
 }
 if($controllers){throw 'Build controller still running'}
 if(!(Test-Path work/vpn/bin/KRNet.exe)){
   & "$PSHOME\pwsh.exe" -NoProfile -File vpn/prepare.ps1
   if($LASTEXITCODE){throw 'KRNet build failed'}
 }
 node native/assemble.cjs --apply
 if($LASTEXITCODE){throw 'Native reconstruction failed'}
 $net="$root\native\src\out\KR\KRNet"
 New-Item -ItemType Directory -Force $net|Out-Null
 foreach($file in @('KRNet.exe','KRNet.dll','KRNet.deps.json','KRNet.runtimeconfig.json','System.Security.Cryptography.ProtectedData.dll','sing-box.exe','libcronet.dll','LICENSE')){
   $inputFile="$root\work\vpn\bin\$file"
   $outputFile=Join-Path $net $file
   if(!(Test-Path $outputFile) -or (Get-FileHash $inputFile).Hash -ne (Get-FileHash $outputFile).Hash){
     Copy-Item -LiteralPath $inputFile -Destination $outputFile
   }
 }

 $dest="$root\native\src\out\KR\licenses\KRShield"
 New-Item -ItemType Directory -Force $dest|Out-Null
 Copy-Item native/filters/README.md,native/filters/data/attribution.json -Destination $dest
 git -C native/src apply --reverse --check ../matte.patch
 if($LASTEXITCODE){throw 'Views patch mismatch'}
 git -C native/src diff --check -- chrome/browser/ui chrome/browser/net services/network
 if($LASTEXITCODE){throw 'Source formatting check failed'}
}finally{Pop-Location}

