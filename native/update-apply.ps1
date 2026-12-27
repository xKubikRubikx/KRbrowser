param(
  [Parameter(Mandatory=$true)][string]$InstallDir,
  [Parameter(Mandatory=$true)][string]$ZipPath,
  [string]$ExpectedSha256='',
  [string]$ManifestPath='',
  [switch]$AllowUnsigned
)
$ErrorActionPreference='Stop'
$target=(Resolve-Path -LiteralPath $InstallDir).Path
$archive=(Resolve-Path -LiteralPath $ZipPath).Path

$pubPemPath=Join-Path $PSScriptRoot 'updater_pubkey.pem'
$verifiedSigned=$false

if($ManifestPath){
  $mPath=(Resolve-Path -LiteralPath $ManifestPath).Path
  $m=Get-Content -LiteralPath $mPath -Raw | ConvertFrom-Json
  if(!$m.version -or !$m.sha256 -or !$m.url -or !$m.signature){
    throw 'Unsigned or incomplete update manifest'
  }
  if(!(Test-Path -LiteralPath $pubPemPath)){
    throw 'Missing KRbrowser update public key (updater_pubkey.pem)'
  }
  $canonical="KRUPDATE1`n$($m.version)`n$($m.sha256.ToUpperInvariant())`n$($m.url)"
  $payloadBytes=[Text.Encoding]::UTF8.GetBytes($canonical)
  $sigBytes=[Convert]::FromBase64String($m.signature)
  $pubPem=Get-Content -LiteralPath $pubPemPath -Raw
  $ec=[System.Security.Cryptography.ECDsa]::Create()
  try{
    $ec.ImportFromPem($pubPem)
    $sigOk=$ec.VerifyData($payloadBytes,$sigBytes,[System.Security.Cryptography.HashAlgorithmName]::SHA256,[System.Security.Cryptography.DSASignatureFormat]::Rfc3279DerSequence)
    if(!$sigOk){ throw 'Manifest ECDSA P-256 signature verification FAILED' }
  }finally{ $ec.Dispose() }
  $ExpectedSha256=$m.sha256.ToUpperInvariant()
  $verifiedSigned=$true
}elseif($ExpectedSha256){
  if(!$AllowUnsigned){
    Write-Warning 'Applying update using SHA-256 integrity only (no signed manifest provided). Pass -ManifestPath for ECDSA P-256 authenticity verification.'
  }
}else{
  throw 'Provide -ManifestPath (signed) or -ExpectedSha256'
}

$actual=(Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash
if($actual -ne $ExpectedSha256.Trim().ToUpperInvariant()){
  throw "SHA-256 mismatch: expected $ExpectedSha256 got $actual"
}
# Ensure no running browser process from this install directory
$running=Get-Process chrome -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($target, [StringComparison]::OrdinalIgnoreCase) }
if($running){ throw 'Close KRbrowser before applying update' }

$parent=Split-Path $target -Parent
$stage=Join-Path $parent ('.kr-update-stage-' + [guid]::NewGuid().ToString('N'))
$backup=Join-Path $parent ('.kr-update-rollback-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $stage -Force | Out-Null

try{
  tar.exe -xf $archive -C $stage
  if($LASTEXITCODE -ne 0){ throw 'Archive extraction failed' }
  $roots=@(Get-ChildItem -LiteralPath $stage -Directory)
  if($roots.Count -ne 1){ throw 'Unexpected archive root structure' }
  $src=$roots[0].FullName
  if(Test-Path (Join-Path $src 'Data')){ throw 'Refusing archive containing Data directory' }
  $sumsPath=Join-Path $src 'SHA256SUMS.txt'
  if(!(Test-Path $sumsPath)){ throw 'Missing SHA256SUMS.txt in update archive' }
  $listed=@{}
  foreach($line in Get-Content -LiteralPath $sumsPath){
    if($line -notmatch '^[0-9a-fA-F]{64}  [^:]+$'){ throw 'Invalid SHA256SUMS.txt line' }
    $rel=$line.Substring(66)
    if([IO.Path]::IsPathRooted($rel) -or $rel.Contains('..') -or $listed.ContainsKey($rel)){ throw 'Unsafe path in SHA256SUMS.txt' }
    $listed[$rel]=$true
    $full=Join-Path $src $rel
    if(!(Test-Path -LiteralPath $full) -or (Get-FileHash -LiteralPath $full -Algorithm SHA256).Hash -ne $line.Substring(0,64).ToUpperInvariant()){
      throw "Corrupted update file: $rel"
    }
  }
  foreach($file in Get-ChildItem -LiteralPath $src -Recurse -File -Force){
    $rel=$file.FullName.Substring($src.Length+1)
    if($rel -ne 'SHA256SUMS.txt' -and !$listed.ContainsKey($rel)){ throw "Unlisted update file: $rel" }
  }

  # Snapshot current installation (excluding Data) for atomic rollback
  New-Item -ItemType Directory -Path $backup -Force | Out-Null
  foreach($item in Get-ChildItem -LiteralPath $target -Force){
    if($item.Name -eq 'Data'){ continue }
    Move-Item -LiteralPath $item.FullName -Destination $backup
  }
  try{
    foreach($item in Get-ChildItem -LiteralPath $src -Force){
      Move-Item -LiteralPath $item.FullName -Destination $target
    }
  }catch{
    # Rollback on failure without touching Data
    foreach($item in Get-ChildItem -LiteralPath $target -Force){
      if($item.Name -eq 'Data'){ continue }
      Remove-Item -LiteralPath $item.FullName -Recurse -Force -ErrorAction SilentlyContinue
    }
    foreach($item in Get-ChildItem -LiteralPath $backup -Force){
      Move-Item -LiteralPath $item.FullName -Destination $target
    }
    throw "Update failed and rolled back cleanly: $($_.Exception.Message)"
  }
  Remove-Item -LiteralPath $backup -Recurse -Force
  if($verifiedSigned){
    Write-Output 'Signed update (ECDSA P-256 + SHA-256) verified and applied without touching Data.'
  }else{
    Write-Output 'Update SHA-256 verified (unsigned mode) and applied without touching Data.'
  }
}finally{
  if(Test-Path -LiteralPath $stage){ Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue }
}
