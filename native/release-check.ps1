# Unified pre-release verification suite for KRbrowser.
# Run before every GitHub release: powershell -NoProfile -ExecutionPolicy Bypass -File native/release-check.ps1
param([switch]$SkipUpgrade)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot\..").Path
Set-Location $root

Write-Output "=== [1/7] Deterministic Overlay Check (assemble.cjs --test) ==="
node native/assemble.cjs --test
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Output "=== [2/7] Binary & Manifest Version Parity + ECDSA P-256 ==="
$shellExe = if (Test-Path "$PSHOME\pwsh.exe") { "$PSHOME\pwsh.exe" } else { "$PSHOME\powershell.exe" }
& $shellExe -NoProfile -ExecutionPolicy Bypass -File native/verify-versions.ps1
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Output "=== [3/7] Core Startup & Persistence (smoke.cjs) ==="
node native/smoke.cjs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Output "=== [4/7] Dark Liquid Matte UI & Localization (liquid-test.cjs) ==="
node native/liquid-test.cjs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Output "=== [5/7] Notebook IndexedDB, Quota, Backup & Multi-Window (notes-storage-test.cjs) ==="
node native/notes-storage-test.cjs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Output "=== [6/7] KR Dock Helpers, Fullscreen, Memory, Studio & Crash (dock-integration-test.cjs) ==="
node native/dock-integration-test.cjs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

if (-not $SkipUpgrade) {
  Write-Output "=== [7/7] Isolated Signed Upgrade Test (upgrade-test.cjs) ==="
  node native/upgrade-test.cjs
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

Write-Output "`nALL_RELEASE_CHECKS_PASS"
