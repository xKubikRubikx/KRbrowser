# Unified pre-release verification suite for KRbrowser.
# Run before every GitHub release: powershell -NoProfile -ExecutionPolicy Bypass -File native/release-check.ps1
param([switch]$SkipUpgrade)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot\..").Path
Set-Location $root

Write-Output "=== [1/8] Deterministic Overlay Check (assemble.cjs --test) ==="
node native/assemble.cjs --test
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Output "=== [2/8] Binary & Manifest Version Parity + ECDSA P-256 ==="
$shellExe = if (Test-Path "$PSHOME\pwsh.exe") { "$PSHOME\pwsh.exe" } else { "$PSHOME\powershell.exe" }
& $shellExe -NoProfile -ExecutionPolicy Bypass -File native/verify-versions.ps1
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Output "=== [3/8] Core Startup & Persistence (smoke.cjs) ==="
node native/smoke.cjs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Output "=== [4/8] Dark Liquid Matte UI & Localization (liquid-test.cjs) ==="
node native/liquid-test.cjs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Output "=== [5/8] Notebook IndexedDB, Quota, Backup & Multi-Window (notes-storage-test.cjs) ==="
node native/notes-storage-test.cjs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Output "=== [6/8] KR Dock Helpers, Fullscreen, Memory, Studio & Crash (dock-integration-test.cjs) ==="
node native/dock-integration-test.cjs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Output "=== [7/8] Split View In-Pane Video Fullscreen & Esc Exit (split-fullscreen-test.cjs) ==="
node native/split-fullscreen-test.cjs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

if (-not $SkipUpgrade) {
  Write-Output "=== [8/8] Isolated Signed Upgrade Test (upgrade-test.cjs) ==="
  node native/upgrade-test.cjs
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

Write-Output "`nALL_RELEASE_CHECKS_PASS"
