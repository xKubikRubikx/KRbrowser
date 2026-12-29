param(
  [Parameter(Mandatory=$true)][string]$InstallDir,
  [Parameter(Mandatory=$true)][string]$ZipPath,
  [string]$ExpectedSha256='',
  [string]$ManifestPath='',
  [switch]$AllowUnsigned,
  [switch]$AllowDowngrade
)
$ErrorActionPreference='Stop'
$target=(Resolve-Path -LiteralPath $InstallDir).Path
$archive=(Resolve-Path -LiteralPath $ZipPath).Path

$pubPemPath=Join-Path $PSScriptRoot 'updater_pubkey.pem'
$verifiedSigned=$false
$manifestVersion=''

function Parse-KrVersion([string]$raw){
  if(!$raw){ return $null }
  $clean=($raw.Trim() -replace '-.*$','')
  if($clean -match '^(\d+)\.(\d+)(?:\.(\d+))?(?:\.(\d+))?$'){
    $a=[int]$Matches[1]; $b=[int]$Matches[2]
    $c=if($Matches[3]){[int]$Matches[3]}else{0}
    $d=if($Matches[4]){[int]$Matches[4]}else{0}
    return [version]::new($a,$b,$c,$d)
  }
  return $null
}

function Get-InstallVersion([string]$dir){
  $exe=Join-Path $dir 'KRbrowser.exe'
  if(Test-Path -LiteralPath $exe){
    try{
      $fv=(Get-Item -LiteralPath $exe).VersionInfo.FileVersion
      $v=Parse-KrVersion $fv
      if($v){ return $v }
    }catch{}
  }
  $verFile=Join-Path $dir 'VERSION'
  if(Test-Path -LiteralPath $verFile){
    try{ return Parse-KrVersion (Get-Content -LiteralPath $verFile -Raw) }catch{}
  }
  return $null
}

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
  $sigOk=$false
  if([System.Security.Cryptography.ECDsa].GetMethod('ImportFromPem')){
    $ec=[System.Security.Cryptography.ECDsa]::Create()
    try{
      $ec.ImportFromPem($pubPem)
      $sigOk=$ec.VerifyData($payloadBytes,$sigBytes,[System.Security.Cryptography.HashAlgorithmName]::SHA256,[System.Security.Cryptography.DSASignatureFormat]::Rfc3279DerSequence)
    }finally{ $ec.Dispose() }
  }else{
    # Windows PowerShell 5.1 (.NET 4.8) native CNG P-256 verification
    $b64=($pubPem -replace '-----BEGIN PUBLIC KEY-----','' -replace '-----END PUBLIC KEY-----','' -replace '\s+','')
    $spki=[Convert]::FromBase64String($b64)
    if($spki.Length -lt 65 -or $spki[$spki.Length-65] -ne 4){ throw 'Unsupported P-256 SPKI key format' }
    $blob=New-Object byte[] 72
    $hdr=[byte[]]@(0x45,0x43,0x53,0x31,0x20,0x00,0x00,0x00) # BCRYPT_ECDSA_PUBLIC_P256_MAGIC + cbKey=32
    [Array]::Copy($hdr,0,$blob,0,8)
    [Array]::Copy($spki,$spki.Length-64,$blob,8,64)
    # Convert ASN.1 DER signature (SEQ{INT r, INT s}) to 64-byte IEEE P1363 for ECDsaCng
    if($sigBytes.Length -lt 8 -or $sigBytes[0] -ne 0x30){ throw 'Invalid DER ECDSA signature' }
    $pos=2
    if(($sigBytes[1] -band 0x80) -ne 0){ $pos+=($sigBytes[1] -band 0x7F) }
    if($sigBytes[$pos] -ne 0x02){ throw 'Invalid DER ECDSA r' }
    $rLen=$sigBytes[$pos+1]; $rOff=$pos+2; $pos=$rOff+$rLen
    if($sigBytes[$pos] -ne 0x02){ throw 'Invalid DER ECDSA s' }
    $sLen=$sigBytes[$pos+1]; $sOff=$pos+2
    $rawSig=New-Object byte[] 64
    $rTrim=$rOff; $rCnt=$rLen; while($rCnt -gt 32 -and $sigBytes[$rTrim] -eq 0){ $rTrim++; $rCnt-- }
    $sTrim=$sOff; $sCnt=$sLen; while($sCnt -gt 32 -and $sigBytes[$sTrim] -eq 0){ $sTrim++; $sCnt-- }
    if($rCnt -gt 32 -or $sCnt -gt 32){ throw 'Invalid ECDSA scalar length' }
    [Array]::Copy($sigBytes,$rTrim,$rawSig,32-$rCnt,$rCnt)
    [Array]::Copy($sigBytes,$sTrim,$rawSig,64-$sCnt,$sCnt)
    $cng=[System.Security.Cryptography.CngKey]::Import($blob,[System.Security.Cryptography.CngKeyBlobFormat]::EccPublicBlob)
    $ec=New-Object System.Security.Cryptography.ECDsaCng($cng)
    try{
      $ec.HashAlgorithm=[System.Security.Cryptography.CngAlgorithm]::Sha256
      $sigOk=$ec.VerifyData($payloadBytes,$rawSig)
    }finally{ $ec.Dispose(); $cng.Dispose() }
  }
  if(!$sigOk){ throw 'Manifest ECDSA P-256 signature verification FAILED' }
  $ExpectedSha256=$m.sha256.ToUpperInvariant()
  $manifestVersion=[string]$m.version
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

  # Prevent accidental downgrade unless -AllowDowngrade is explicitly set
  $curVer=Get-InstallVersion $target
  $newVer=if($manifestVersion){ Parse-KrVersion $manifestVersion }else{ $null }
  if(!$newVer){ $newVer=Get-InstallVersion $src }
  if(!$AllowDowngrade -and $curVer -and $newVer -and ($newVer -lt $curVer)){
    throw "Refusing downgrade from $curVer to $newVer (pass -AllowDowngrade to override)"
  }

  # Collect ONLY KRbrowser-managed top-level entries (never touch Data or user files)
  $managed=[System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
  foreach($name in @('Application','KRbrowser.exe','LICENSE-Chromium.txt','README.txt','SHA256SUMS.txt')){
    [void]$managed.Add($name)
  }
  foreach($item in Get-ChildItem -LiteralPath $src -Force){
    if($item.Name -ne 'Data'){ [void]$managed.Add($item.Name) }
  }
  $oldSums=Join-Path $target 'SHA256SUMS.txt'
  if(Test-Path -LiteralPath $oldSums){
    foreach($line in Get-Content -LiteralPath $oldSums){
      if($line -match '^[0-9a-fA-F]{64}  ([^\\/:]+)(?:[\\/].*)?$'){
        $top=$Matches[1]
        if($top -ne 'Data' -and !$top.Contains('..')){ [void]$managed.Add($top) }
      }
    }
  }

  # Atomic two-stage swap: BOTH backup-move and install-move are protected by full rollback!
  New-Item -ItemType Directory -Path $backup -Force | Out-Null
  $movedToBackup=[System.Collections.Generic.List[string]]::new()
  $movedToTarget=[System.Collections.Generic.List[string]]::new()

  try{
    # Stage 1: move existing KRbrowser-managed entries to rollback directory
    foreach($name in $managed){
      if($name -eq 'Data'){ continue }
      $existing=Join-Path $target $name
      if(Test-Path -LiteralPath $existing){
        Move-Item -LiteralPath $existing -Destination (Join-Path $backup $name)
        [void]$movedToBackup.Add($name)
      }
    }
    # Stage 2: move verified new release entries into install directory
    foreach($item in Get-ChildItem -LiteralPath $src -Force){
      if($item.Name -eq 'Data'){ continue }
      Move-Item -LiteralPath $item.FullName -Destination (Join-Path $target $item.Name)
      [void]$movedToTarget.Add($item.Name)
    }
  }catch{
    $origErr=$_.Exception.Message
    # Rollback Stage 2: remove only newly placed items (never touch Data or user files)
    foreach($name in $movedToTarget){
      $p=Join-Path $target $name
      if(Test-Path -LiteralPath $p){
        Remove-Item -LiteralPath $p -Recurse -Force -ErrorAction SilentlyContinue
      }
    }
    # Rollback Stage 1: restore every moved original item back to install directory
    foreach($name in $movedToBackup){
      $srcBak=Join-Path $backup $name
      $dstOrig=Join-Path $target $name
      if(Test-Path -LiteralPath $srcBak){
        Move-Item -LiteralPath $srcBak -Destination $dstOrig -Force
      }
    }
    if(Test-Path -LiteralPath $backup){
      Remove-Item -LiteralPath $backup -Recurse -Force -ErrorAction SilentlyContinue
    }
    throw "Update failed and rolled back cleanly: $origErr"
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
