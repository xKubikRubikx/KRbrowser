param([string]$Version='')
$ErrorActionPreference='Stop'
$root=(Resolve-Path "$PSScriptRoot\..").Path
if(!$Version){ $Version=(Get-Content -LiteralPath "$root\VERSION" -Raw).Trim() }
if($Version -notmatch '^\d+\.\d+\.\d+$'){ throw "Invalid version: $Version" }
$local="$root\work\wix-local"
New-Item -ItemType Directory -Force $local|Out-Null
$env:DOTNET_CLI_HOME=$local
$env:DOTNET_CLI_TELEMETRY_OPTOUT='1'
$env:DOTNET_NOLOGO='1'
$env:NUGET_PACKAGES="$local\nuget"
$env:TEMP=$env:TMP=$local
Set-Location $local
if(Get-Process wix,wixnative -ErrorAction SilentlyContinue){throw 'Another MSI build is active'}
if(!(Test-Path .\bin\wix.exe)){
 dotnet tool install wix --version 5.0.2 --tool-path "$local\bin" --source https://api.nuget.org/v3/index.json
 if($LASTEXITCODE){throw 'WiX tool unavailable'}
}
if((Get-FileHash .\bin\.store\wix\5.0.2\wix\5.0.2\wix.5.0.2.nupkg).Hash -ne 'F30EF0C74E2A986126539C5780BE93AC24E8136EAF723B1937B26272703AE173'){throw 'Unknown WiX build'}
$extension='.\.wix\extensions\WixToolset.UI.wixext\5.0.2\wixext5\WixToolset.UI.wixext.dll'
if(!(Test-Path $extension)){
 & .\bin\wix.exe extension add WixToolset.UI.wixext/5.0.2
 if($LASTEXITCODE){throw 'Missing installer UI'}
}
if((Get-FileHash $extension).Hash -ne '5CE7F958B6A2B57BCB98C19615C5A3DA46976A6E78A6AF055FDEF99E9E9E8F06'){throw 'Unexpected UI package'}
Set-Location $root
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$PSScriptRoot\art.ps1" -OutDir $local
if($LASTEXITCODE){throw 'Installer art generation failed'}
node installer/generate.cjs $Version
if($LASTEXITCODE){throw 'Installer inputs failed verification'}
Set-Location $local
& .\bin\wix.exe build kr.wxs -arch x64 -ext WixToolset.UI.wixext -culture ru-RU -out "KRbrowser-$Version-x64.msi" >build.log 2>&1
if($LASTEXITCODE){throw "WiX failed. Review $local\build.log"}
$shellExe = if (Test-Path "$PSHOME\pwsh.exe") { "$PSHOME\pwsh.exe" } else { "$PSHOME\powershell.exe" }
& $shellExe -NoProfile -ExecutionPolicy Bypass -File "$PSScriptRoot\audit.ps1" -Version $Version
if($LASTEXITCODE){throw 'MSI audit failed'}
Get-FileHash "KRbrowser-$Version-x64.msi"
