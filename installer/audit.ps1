param([string]$Version='')
$ErrorActionPreference='Stop'
$project=(Resolve-Path "$PSScriptRoot\..").Path
if(!$Version){ $Version=(Get-Content -LiteralPath "$project\VERSION" -Raw).Trim() }
if($Version -notmatch '^\d+\.\d+\.\d+$'){ throw "Invalid version: $Version" }
Set-Location "$project\work\wix-local"
$msi=(Resolve-Path "KRbrowser-$Version-x64.msi").Path
$stage=Join-Path "$pwd" ("audit-"+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory $stage|Out-Null
& .\bin\wix.exe msi decompile -x "$stage\files" -out "$stage\tables.wxs" $msi >"$stage\decompile.log" 2>&1
if($LASTEXITCODE){throw "Could not inspect MSI, see $stage"}
Write-Output $stage
[xml]$xml=Get-Content "$stage\tables.wxs" -Raw
$nodes=$xml.SelectNodes("//*[local-name()='File']")
$base="$project\release\KRbrowser-$Version-dev"
$expected=@{}
foreach($line in Get-Content "$base\SHA256SUMS.txt"){
 $name=$line.Substring(66)
 $digest=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes($name.ToLowerInvariant()))).ToLowerInvariant()
 $id=if($name -eq 'KRbrowser.exe'){'KrLauncher'}else{'fr'+$digest.Substring(0,30)}
 $expected[$id]=$line.Substring(0,64)
}
$id='fr'+[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes('sha256sums.txt'))).ToLowerInvariant().Substring(0,30)
$expected[$id]=(Get-FileHash "$base\SHA256SUMS.txt").Hash
if($nodes.Count -ne $expected.Count){throw 'Payload count mismatch'}
$items=@{}
foreach($item in Get-ChildItem "$stage\files" -Recurse -File){$items[$item.Name]=$item.FullName}
foreach($file in $nodes){
 $id=$file.GetAttribute('Id')
 if(!$expected.ContainsKey($id) -or !$items.ContainsKey($id)){throw "Unexpected or absent MSI payload $id"}
 if((Get-FileHash -LiteralPath $items[$id]).Hash -ne $expected[$id]){throw "Payload mismatch $id"}
 $expected.Remove($id)
}
if($expected.Count){throw 'Missing payload'}
$shortcuts=$xml.SelectNodes("//*[local-name()='Shortcut']")
if($shortcuts.Count -ne 2){throw 'Expected menu and desktop shortcuts'}
$raw=$xml.OuterXml
foreach($needed in @('RegisteredApplications','URLAssociations','KRbrowser.Url','LocalAppDataFolder','DesktopFolder','ProgramMenuFolder','KrLauncher','perUser')){
 if(!$raw.Contains($needed)){throw "Missing installation field $needed"}
}
if($raw.Contains('UserChoice') -or $raw.Contains('RemoveFolderEx') -or $xml.SelectNodes("//*[local-name()='RemoveFile']").Count){throw 'Unexpected data removal or forced association'}
"MSI verified $($nodes.Count) file hashes, user-scope metadata and $($shortcuts.Count) shortcuts."
