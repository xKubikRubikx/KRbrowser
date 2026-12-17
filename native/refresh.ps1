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
 foreach($script in @('baseline','brand','webui','controls','media','pin','network','filters/overlay')){
   node "native/$script.cjs"
   if($LASTEXITCODE){throw "Overlay failed: $script"}
 }
 $dest="$root\native\src\out\KR\licenses\KRShield"
 New-Item -ItemType Directory -Force $dest|Out-Null
 Copy-Item native/filters/README.md,native/filters/data/attribution.json -Destination $dest
 git -C native/src apply --reverse --check ../matte.patch
 if($LASTEXITCODE){throw 'Views patch mismatch'}
 git -C native/src diff --check -- chrome/browser/ui chrome/browser/net services/network
 if($LASTEXITCODE){throw 'Source formatting check failed'}
}finally{Pop-Location}
