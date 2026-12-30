# Unified pre-release verification suite for KRbrowser.
# Run before every GitHub release: powershell -NoProfile -ExecutionPolicy Bypass -File native/release-check.ps1
param([switch]$SkipUpgrade)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot\..").Path
Set-Location $root

Write-Output "=== [1/9] Deterministic Overlay Check (assemble.cjs --test) ==="
node native/assemble.cjs --test
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Output "=== [2/9] Binary & Manifest Version Parity + ECDSA P-256 ==="
$shellExe = if (Test-Path "$PSHOME\pwsh.exe") { "$PSHOME\pwsh.exe" } else { "$PSHOME\powershell.exe" }
& $shellExe -NoProfile -ExecutionPolicy Bypass -File native/verify-versions.ps1
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Output "=== [3/9] Core Startup & Persistence (smoke.cjs) ==="
node native/smoke.cjs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Output "=== [4/9] Dark Liquid Matte UI & Localization (liquid-test.cjs) ==="
node native/liquid-test.cjs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Output "=== [5/9] Notebook IndexedDB, Quota, Backup & Multi-Window (notes-storage-test.cjs) ==="
node native/notes-storage-test.cjs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Output "=== [6/9] KR Dock Helpers, Fullscreen, Memory, Studio & Crash (dock-integration-test.cjs) ==="
node native/dock-integration-test.cjs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Output "=== [7/9] Split View In-Pane Video Fullscreen & Esc Exit (split-fullscreen-test.cjs) ==="
node native/split-fullscreen-test.cjs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Output "=== [8/9] KR Live Translate (Subtitles Edition) & Trusted Types CSP (live-translate-test.cjs) ==="
node native/live-translate-test.cjs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

if (-not $SkipUpgrade) {
  Write-Output "=== [9/9] Isolated Signed Upgrade Test (upgrade-test.cjs) ==="
  node native/upgrade-test.cjs
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

Write-Output "`nALL_RELEASE_CHECKS_PASS"
