param([string]$Profile,[int]$Port)
$ErrorActionPreference='Stop'
$root=(Resolve-Path "$PSScriptRoot\..").Path
if((Split-Path $Profile) -ne "$root\work\vpn" -or (Split-Path $Profile -Leaf) -notmatch '^browser-[a-zA-Z0-9_-]+$'){throw 'Unexpected test profile'}
$listener=@(Get-NetTCPConnection -State Listen -LocalPort $Port -LocalAddress '127.0.0.1')
if($listener.Count -ne 1){throw 'Ambiguous listener'}
$child=Get-CimInstance Win32_Process -Filter "ProcessId=$($listener[0].OwningProcess)"
if($child.ExecutablePath -ne "$root\native\src\out\KR\KRNet\sing-box.exe"){throw 'Not the expected test executable'}
$broker=Get-CimInstance Win32_Process -Filter "ProcessId=$($child.ParentProcessId)"
if($broker.ExecutablePath -ne "$root\native\src\out\KR\KRNet\KRNet.exe" -or !$broker.CommandLine.Contains("$Profile\Default\KRNet")){throw 'Unexpected parent profile'}
$browser=Get-CimInstance Win32_Process -Filter "ProcessId=$($broker.ParentProcessId)"
if($browser.ExecutablePath -ne "$root\native\src\out\KR\chrome.exe" -or !$browser.CommandLine.Contains("--user-data-dir=$Profile")){throw 'Unexpected test browser'}
Write-Output $child.ProcessId
