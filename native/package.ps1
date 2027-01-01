param([string]$Version='')
$ErrorActionPreference='Stop'
$root=(Resolve-Path "$PSScriptRoot\..").Path
if(!$Version){ $Version=((Get-Content -LiteralPath "$root\VERSION" -Raw).Trim() + '-dev') }
if($Version -notmatch '^[0-9]+\.[0-9]+(?:\.[0-9]+)?(?:-dev[0-9]*)?$'){throw 'Invalid version'}
$from="$PSScriptRoot\src\out\KR"
$to="$root\release\KRbrowser-$Version"
if((Test-Path $to) -or (Test-Path "$to.zip")){throw 'Existing version will not be overwritten'}
if((Get-Item "$from\chrome.exe").VersionInfo.ProductName -ne 'KRbrowser'){throw 'Unexpected executable identity'}
if(Get-Process siso -ErrorAction SilentlyContinue){throw 'Build still running'}
$dir="$to\Application"
New-Item -ItemType Directory -Path "$dir\locales" -Force|Out-Null
$files=@('chrome.exe','chrome.dll','chrome_elf.dll','chrome_wer.dll','chrome_proxy.exe','notification_helper.exe','chrome_pwa_launcher.exe','chrome_100_percent.pak','chrome_200_percent.pak','resources.pak','icudtl.dat','v8_context_snapshot.bin','snapshot_blob.bin','vulkan-1.dll','vk_swiftshader.dll','vk_swiftshader_icd.json','libEGL.dll','libGLESv2.dll','d3dcompiler_47.dll','dxcompiler.dll','vcruntime140.dll','vcruntime140_1.dll','msvcp140.dll','msvcp140_atomic_wait.dll','vccorlib140.dll','eventlog_provider.dll')
foreach($file in $files){Copy-Item -LiteralPath "$from\$file" -Destination $dir}
Copy-Item "$from\*.manifest" $dir
Copy-Item "$from\locales\*.pak" "$dir\locales"
foreach($folder in @('resources','IwaKeyDistribution','hyphen-data','MEIPreload','angledata')){
 if(Test-Path "$from\$folder"){Copy-Item -LiteralPath "$from\$folder" -Destination $dir -Recurse}
}
foreach($folder in @('KRNet','Media','licenses\KRShield')){
 New-Item -ItemType Directory -Path "$dir\$folder" -Force|Out-Null
}
foreach($file in @('KRNet.exe','sing-box.exe','libcronet.dll','LICENSE')){
 Copy-Item -LiteralPath "$from\KRNet\$file" -Destination "$dir\KRNet"
}
foreach($file in @('yt-dlp.exe','ffmpeg.exe','LICENSE-ffmpeg.txt')){
 Copy-Item -LiteralPath "$from\Media\$file" -Destination "$dir\Media"
}
if(Test-Path "$from\LiveTranslate"){
 Copy-Item -LiteralPath "$from\LiveTranslate" -Destination "$dir\LiveTranslate" -Recurse -Force
 if(Test-Path "$PSScriptRoot\live_translate\run_service.py"){
  Copy-Item -LiteralPath "$PSScriptRoot\live_translate\run_service.py" -Destination "$dir\LiveTranslate\run_service.py" -Force
 }
 if(Test-Path "$PSScriptRoot\live_translate\krlive"){
  Copy-Item -LiteralPath "$PSScriptRoot\live_translate\krlive\*.py" -Destination "$dir\LiveTranslate\krlive" -Force
 }
 foreach($drop in @('models','voice_bin','python','krlive\__pycache__')){
  if(Test-Path "$dir\LiveTranslate\$drop"){ Remove-Item -LiteralPath "$dir\LiveTranslate\$drop" -Recurse -Force }
 }
}
Copy-Item -LiteralPath "$PSScriptRoot\filters\README.md","$from\licenses\KRShield\attribution.json" -Destination "$dir\licenses\KRShield"
Copy-Item "$PSScriptRoot\src\LICENSE" "$to\LICENSE-Chromium.txt"
Copy-Item "$PSScriptRoot\preview.txt" "$to\README.txt"
$baseVer=($Version -replace '-dev[0-9]*$','')
if($baseVer -notmatch '^\d+\.\d+\.\d+$'){throw "Invalid base version for assembly: $baseVer"}
$asmVer="$baseVer.0"
$verCsDir="$root\work"
New-Item -ItemType Directory -Force $verCsDir|Out-Null
$verCs="$verCsDir\LauncherVersionInfo.cs"
Set-Content -Path $verCs -Encoding UTF8 -Value @(
  'using System.Reflection;',
  "[assembly: AssemblyVersion(`"$asmVer`")]",
  "[assembly: AssemblyFileVersion(`"$asmVer`")]",
  "[assembly: AssemblyInformationalVersion(`"$baseVer`")]"
)
& "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 /r:System.Web.Extensions.dll "/out:$to\KRbrowser.exe" "/win32icon:$root\logo.ico" "$PSScriptRoot\Launcher.cs" "$verCs"
if($LASTEXITCODE){throw 'Launcher compile failed'}
$actualVer=(Get-Item -LiteralPath "$to\KRbrowser.exe").VersionInfo.FileVersion
if($actualVer -ne $asmVer){throw "KRbrowser.exe FileVersion mismatch: expected $asmVer, got $actualVer"}
$manifest=foreach($item in Get-ChildItem $to -Recurse -File){
 $hash=(Get-FileHash -LiteralPath $item.FullName).Hash
 "$hash  "+$item.FullName.Substring($to.Length+1)
}
Set-Content "$to\SHA256SUMS.txt" $manifest
tar.exe -a -cf "$to.zip" -C "$root\release" "KRbrowser-$Version"
if($LASTEXITCODE){throw 'Archive creation failed'}
Get-FileHash "$to.zip" |Format-List Path,Hash
