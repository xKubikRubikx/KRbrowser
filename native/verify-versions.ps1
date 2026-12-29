param([string]$Version='')
$ErrorActionPreference='Stop'
$root=(Resolve-Path "$PSScriptRoot\..").Path
if(!$Version){ $Version=(Get-Content -LiteralPath "$root\VERSION" -Raw).Trim() }
if($Version -notmatch '^\d+\.\d+\.\d+$'){ throw "Invalid VERSION: $Version" }
$expectedAsm="$Version.0"

$launcherPath="$root\release\KRbrowser-$Version-dev\KRbrowser.exe"
$setupPath="$root\dist\KRbrowser-Setup-$Version-x64.exe"
$zipPath="$root\dist\KRbrowser-Portable-$Version-x64.zip"
$manifestPath="$root\dist\update-manifest.json"

foreach($p in @($launcherPath,$setupPath,$zipPath,$manifestPath)){
  if(!(Test-Path -LiteralPath $p)){ throw "Missing release artifact: $p" }
}

$launcherVer=(Get-Item -LiteralPath $launcherPath).VersionInfo.FileVersion
$setupVer=(Get-Item -LiteralPath $setupPath).VersionInfo.FileVersion
if($launcherVer -ne $expectedAsm){ throw "KRbrowser.exe FileVersion mismatch: expected $expectedAsm, got $launcherVer" }
if($setupVer -ne $expectedAsm){ throw "Setup.exe FileVersion mismatch: expected $expectedAsm, got $setupVer" }

$m=Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
if($m.version -ne $Version){ throw "Manifest version mismatch: expected $Version, got $($m.version)" }
$zipHash=(Get-FileHash -LiteralPath $zipPath -Algorithm SHA256).Hash.ToUpperInvariant()
$setupHash=(Get-FileHash -LiteralPath $setupPath -Algorithm SHA256).Hash.ToUpperInvariant()
if($m.sha256.ToUpperInvariant() -ne $zipHash){ throw "Manifest zip SHA-256 mismatch" }
if($m.setupSha256.ToUpperInvariant() -ne $setupHash){ throw "Manifest setup SHA-256 mismatch" }

node "$PSScriptRoot\sign-manifest.cjs" verify "$manifestPath"
if($LASTEXITCODE -ne 0){ throw "Manifest ECDSA P-256 signature verification failed" }

Write-Output "VERSION_PARITY_OK: VERSION=$Version Launcher=$launcherVer Setup=$setupVer Manifest=$($m.version) ECDSA=PASS"
