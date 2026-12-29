param([string]$Version='')
$ErrorActionPreference='Stop'
$root=(Resolve-Path "$PSScriptRoot\..").Path
if(!$Version){ $Version=(Get-Content -LiteralPath "$root\VERSION" -Raw).Trim() }
if($Version -notmatch '^\d+\.\d+\.\d+$'){ throw "Invalid version: $Version" }
$msi="$root\work\wix-local\KRbrowser-$Version-x64.msi"
if(!(Test-Path -LiteralPath $msi)){ throw "MSI not found: $msi" }
$dist="$root\dist"
New-Item -ItemType Directory -Force $dist | Out-Null
$hash=(Get-FileHash -LiteralPath $msi -Algorithm SHA256).Hash
$shaFile="$root\work\wix-local\msi.sha256"
Set-Content -Path $shaFile -Value $hash -NoNewline -Encoding ASCII
$verFile="$root\work\wix-local\version.txt"
Set-Content -Path $verFile -Value $Version -NoNewline -Encoding ASCII
$asmVer="$Version.0"
$verCs="$root\work\wix-local\SetupVersionInfo.cs"
Set-Content -Path $verCs -Encoding UTF8 -Value @(
  'using System.Reflection;',
  "[assembly: AssemblyVersion(`"$asmVer`")]",
  "[assembly: AssemblyFileVersion(`"$asmVer`")]",
  "[assembly: AssemblyInformationalVersion(`"$Version`")]"
)
$outExe="$dist\KRbrowser-Setup-$Version-x64.exe"
$csc="$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
& $csc /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 `
  "/out:$outExe" `
  "/win32icon:$root\logo.ico" `
  "/resource:$msi,payload.msi" `
  "/resource:$shaFile,msi.sha256" `
  "/resource:$verFile,version.txt" `
  "/resource:$root\logo.ico,KR.ico" `
  "/resource:$root\app\kr\128.png,logo.png" `
  /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Web.Extensions.dll `
  "$PSScriptRoot\Setup.cs" "$verCs"
if($LASTEXITCODE -ne 0){ throw "Setup.cs compile failed ($LASTEXITCODE)" }
$actualVer=(Get-Item -LiteralPath $outExe).VersionInfo.FileVersion
if($actualVer -ne $asmVer){ throw "Setup.exe FileVersion mismatch: expected $asmVer, got $actualVer" }
# Visual smoke test: render setup window screenshot without installing
$snap="$root\work\setup-ui-$Version.png"
$p = Start-Process -FilePath $outExe -ArgumentList @('--screenshot', "`"$snap`"") -Wait -PassThru
if($p.ExitCode -ne 0 -or !(Test-Path $snap)){ throw "Setup UI capture failed ($($p.ExitCode))" }
$exeHash=(Get-FileHash -LiteralPath $outExe -Algorithm SHA256).Hash
$sizeMB=[math]::Round((Get-Item $outExe).Length / 1MB, 1)
Set-Content -Path "$dist\SHA256.txt" -Value @(
  "$exeHash  KRbrowser-Setup-$Version-x64.exe",
  "$hash  KRbrowser-Setup-$Version-x64.msi"
)
Write-Output "BUILT: $outExe ($sizeMB MiB) SHA256=$exeHash"
