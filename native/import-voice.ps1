# Import only the two compatibility parameters, never run code from the archive.
param([Parameter(Mandatory=$true)][string]$Archive)
$ErrorActionPreference='Stop'
$zip=[IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $Archive).Path)
try {
  $entry=$zip.Entries | Where-Object Name -eq 'proxy.js' | Select-Object -First 1
  if(!$entry -or $entry.Length -gt 65536){throw 'Expected small proxy.js'}
  $stream=[IO.StreamReader]::new($entry.Open())
  try{$js=$stream.ReadToEnd()}finally{$stream.Dispose()}
  if($js -notmatch "const HMAC_KEY = '([a-zA-Z0-9]{32})';"){throw 'Missing client parameter'}
  $key=$Matches[1]
  if($js -notmatch "const COMP_VER = '([0-9.]{5,24})';"){throw 'Missing client version'}
  $folder=New-Item -ItemType Directory -Force "$PSScriptRoot/../work/kr-voice"
  @{client=$key;version=$Matches[1]}|ConvertTo-Json|Set-Content "$folder/config.json" -Encoding utf8NoBOM
}finally{$zip.Dispose()}
