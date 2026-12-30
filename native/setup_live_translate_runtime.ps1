# On-demand lightweight Python 3.11 embeddable runtime installer for KR Live Translate (Subtitles Edition).
# Runs ONLY once on first user click on the CC button if no local Python runtime is installed yet.
# Installs strictly into %LOCALAPPDATA%\KRbrowser\LiveTranslate\python (no admin rights, no system Python touched).
param([string]$TargetDir = "")
$ErrorActionPreference = "Stop"

if (-not $TargetDir) {
  $TargetDir = Join-Path $env:LOCALAPPDATA "KRbrowser\LiveTranslate\python"
}
$pyExe = Join-Path $TargetDir "python.exe"
$pywExe = Join-Path $TargetDir "pythonw.exe"
$readyFlag = Join-Path $TargetDir ".kr_runtime_ready_v1"

if ((Test-Path $pywExe) -and (Test-Path $readyFlag)) {
  Write-Output "RUNTIME_ALREADY_READY"
  exit 0
}

$stage = "${TargetDir}_staging"
if (Test-Path $stage) { Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue }
New-Item -ItemType Directory -Path $stage -Force | Out-Null

$embedUrl = "https://www.python.org/ftp/python/3.11.9/python-3.11.9-embed-amd64.zip"
$getPipUrl = "https://bootstrap.pypa.io/get-pip.py"
$embedZip = Join-Path $stage "python-embed.zip"
$getPip = Join-Path $stage "get-pip.py"

& curl.exe -fsSL --retry 3 --connect-timeout 20 -o $embedZip $embedUrl
if ($LASTEXITCODE -ne 0) { throw "Failed to download Python 3.11 embeddable runtime" }

& tar.exe -xf $embedZip -C $stage
if ($LASTEXITCODE -ne 0) { throw "Failed to extract Python 3.11 embeddable runtime" }
Remove-Item -LiteralPath $embedZip -Force -ErrorAction SilentlyContinue

# Enable site-packages in python311._pth
$pth = Join-Path $stage "python311._pth"
if (Test-Path $pth) {
  $lines = Get-Content -LiteralPath $pth
  $lines = $lines | ForEach-Object { $_ -replace '^#import site$', 'import site' }
  Set-Content -LiteralPath $pth -Value $lines -Encoding ASCII
}

& curl.exe -fsSL --retry 3 --connect-timeout 20 -o $getPip $getPipUrl
if ($LASTEXITCODE -ne 0) { throw "Failed to download get-pip.py" }

$stagePy = Join-Path $stage "python.exe"
& $stagePy $getPip --no-warn-script-location --quiet
if ($LASTEXITCODE -ne 0) { throw "Failed to bootstrap pip" }
Remove-Item -LiteralPath $getPip -Force -ErrorAction SilentlyContinue

# Install ONLY the 5 lightweight CPU subtitle dependencies (no PySide6, no Torch, no TTS, no ONNX)
& $stagePy -m pip install --no-cache-dir --no-warn-script-location --quiet ctranslate2 sentencepiece numpy PyAudioWPatch psutil
if ($LASTEXITCODE -ne 0) { throw "Failed to install subtitle engine packages" }

Set-Content -LiteralPath (Join-Path $stage ".kr_runtime_ready_v1") -Value "4.4.0" -Encoding ASCII
if (Test-Path $TargetDir) { Remove-Item -LiteralPath $TargetDir -Recurse -Force -ErrorAction SilentlyContinue }
New-Item -ItemType Directory -Path (Split-Path $TargetDir -Parent) -Force | Out-Null
Move-Item -LiteralPath $stage -Destination $TargetDir -Force
Write-Output "RUNTIME_INSTALL_OK"
