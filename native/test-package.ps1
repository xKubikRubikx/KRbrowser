param([string]$Version='0.1-dev')
$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot\.."
$stage=Join-Path "$PWD\work" ("package-test-"+[Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory $stage|Out-Null
tar -xf "release/KRbrowser-$Version.zip" -C $stage
if($LASTEXITCODE){throw 'Unpack failed'}
$dir="$stage\KRbrowser-$Version"
foreach($line in Get-Content "$dir\SHA256SUMS.txt"){
 $name=$line.Substring(66)
 if((Get-FileHash -LiteralPath "$dir\$name").Hash -ne $line.Substring(0,64)){throw "Mismatch $name"}
}
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class KrWindowCapture {
 [StructLayout(LayoutKind.Sequential)] public struct Rect {public int left,top,right,bottom;}
 [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr handle,out Rect rect);
 [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr handle,IntPtr dc,uint flags);
}
"@
$launch=Start-Process -FilePath "$dir\KRbrowser.exe" -WorkingDirectory $dir -PassThru
try{
 $deadline=(Get-Date).AddSeconds(45)
 do{
  Start-Sleep -Milliseconds 750
  $proc=Get-Process chrome -ErrorAction SilentlyContinue|Where-Object {$_.Path -eq "$dir\Application\chrome.exe" -and $_.MainWindowHandle -ne 0}|Select-Object -First 1
 }until($proc -or (Get-Date) -ge $deadline)
 if(!$proc){throw 'No KR window found'}
 Start-Sleep -Seconds 3
 $proc.Refresh()
 $proc.MainWindowTitle
 $window=$proc.MainWindowHandle
 $r=New-Object KrWindowCapture+Rect
 if(![KrWindowCapture]::GetWindowRect($window,[ref]$r)){throw 'No window bounds'}
 $b=[Drawing.Bitmap]::new(($r.right-$r.left),($r.bottom-$r.top))
 $surface=[Drawing.Graphics]::FromImage($b)
 $dc=$surface.GetHdc()
 try{if(![KrWindowCapture]::PrintWindow($window,$dc,2)){throw 'PrintWindow failed'}}
 finally{$surface.ReleaseHdc($dc);$surface.Dispose()}
 $b.Save("$pwd\work\native-window-$Version.png",[Drawing.Imaging.ImageFormat]::Png)
 $b.Dispose()
 if($proc.MainWindowTitle -notlike '*KRbrowser*'){throw 'Unexpected title'}
}finally{
 if($proc -and !$proc.HasExited -and $proc.Path -eq "$dir\Application\chrome.exe"){
  [void]$proc.CloseMainWindow()
  if(!$proc.WaitForExit(15000)){throw 'Package did not exit normally'}
 }
}
$preferences=Get-Content "$dir\Data\Default\Preferences" -Raw|ConvertFrom-Json -AsHashtable
if($preferences.autofill.payment_cvc_storage -ne $false){throw 'CVC setting missing'}
if($Version -eq '0.1-dev'){
 if($preferences.session.restore_on_startup -ne 1){throw 'Missing legacy session seed'}
 'Legacy launch only. Session seed does not prove session persistence.'
}else{
 & "$PSHOME\pwsh.exe" -NoProfile -File "$PSScriptRoot\crash-test.ps1" -Package $dir
 if($LASTEXITCODE){throw 'Packaged clean or crash restart failed'}
}
'Package hashes, launch, CVC setting and shutdown OK'
