param([string]$Version='1.1.4-dev',[switch]$CaptureOnly)
$ErrorActionPreference='Stop'
if($Version -notmatch '^[0-9]+\.[0-9]+(?:\.[0-9]+)?-dev[0-9]*$'){throw 'Invalid build name'}
Set-Location "$PSScriptRoot\.."
$stage=Join-Path "$PWD\work" ("package-test-"+[Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory $stage|Out-Null
tar -xf "release/KRbrowser-$Version.zip" -C $stage
if($LASTEXITCODE){throw 'Unpack failed'}
$dir="$stage\KRbrowser-$Version"
if(Test-Path "$dir\Data"){throw 'Unexpected profile in archive'}
$files=@{}
foreach($line in Get-Content "$dir\SHA256SUMS.txt"){
 if($line -notmatch '^[0-9a-fA-F]{64}  [^:]+$'){throw 'Unexpected manifest format'}
 $name=$line.Substring(66)
 if([IO.Path]::IsPathRooted($name) -or $name.Contains('..') -or $files.ContainsKey($name)){throw 'Unsafe or repeated file name'}
 $files[$name]=$true
 if((Get-FileHash -LiteralPath "$dir\$name").Hash -ne $line.Substring(0,64)){throw "Mismatch $name"}
}
foreach($file in Get-ChildItem $dir -Recurse -File -Force){
 $relative=$file.FullName.Substring($dir.Length+1)
 if($relative -ne 'SHA256SUMS.txt' -and !$files.ContainsKey($relative)){throw "Unlisted file $relative"}
}
if($Version -ne '0.1-dev'){
 foreach($item in @('KRbrowser.exe','Application\chrome.exe','Application\chrome.dll','Application\KRNet\sing-box.exe','Application\KRNet\KRNet.exe','Application\KRNet\LICENSE','Application\Media\yt-dlp.exe','Application\Media\ffmpeg.exe','Application\licenses\KRShield\attribution.json')){
  if(!$files.ContainsKey($item)){throw "Missing required file $item"}
 }
}
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class KrWindowCapture {
 [StructLayout(LayoutKind.Sequential)] public struct Rect {public int left,top,right,bottom;}
 [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr handle,out Rect rect);
 [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr handle, IntPtr after, int x, int y, int w, int h, uint flags);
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
 Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
 $uia=[System.Windows.Automation.AutomationElement]
 $scope=[System.Windows.Automation.TreeScope]
 $rootWindow=$uia::FromHandle($window)
 $button=[System.Windows.Automation.PropertyCondition]::new($uia::ControlTypeProperty,[System.Windows.Automation.ControlType]::Button)
 $labels=@($rootWindow.FindAll($scope::Descendants,$button)|ForEach-Object {$_.Current.Name})
 if($labels -contains 'KR' -and $labels -contains 'VPN'){'UIA confirmed KR toolbar and board controls'}

 $r=New-Object KrWindowCapture+Rect
 if(![KrWindowCapture]::GetWindowRect($window,[ref]$r)){throw 'No window bounds'}
 $b=[Drawing.Bitmap]::new(($r.right-$r.left),($r.bottom-$r.top))
 $ready=$false
 for($attempt=1;$attempt -le 12;$attempt++){
  $surface=[Drawing.Graphics]::FromImage($b)
  $dc=$surface.GetHdc()
  try{if(![KrWindowCapture]::PrintWindow($window,$dc,2)){throw 'PrintWindow failed'}}
  finally{$surface.ReleaseHdc($dc);$surface.Dispose()}
  # Confirm that the frame actually contains painted labels or icons.
  for($y=0;$y -lt [Math]::Min($b.Height,250) -and !$ready;$y+=2){
   for($x=0;$x -lt $b.Width;$x+=2){
    if($b.GetPixel($x,$y).GetBrightness() -gt 0.7){$ready=$true;break}
   }
  }
  if($ready){break}
  if($attempt -eq 3 -and $proc.Path -eq "$dir\Application\chrome.exe"){
   # Request a fresh compositor frame from this disposable window without
   # changing focus, position or z-order. Never capture the whole desktop.
   [void][KrWindowCapture]::SetWindowPos($window,[IntPtr]::Zero,0,0,$b.Width+1,$b.Height,22)
   Start-Sleep -Milliseconds 300
   [void][KrWindowCapture]::SetWindowPos($window,[IntPtr]::Zero,0,0,$b.Width,$b.Height,22)
  }
  Start-Sleep -Seconds 1
 }
 if(!$ready){Write-Warning 'Window capture remained blank. Continuing independent checks.'}else{
 $b.Save("$pwd\work\native-window-$Version.png",[Drawing.Imaging.ImageFormat]::Png)
 }
 $b.Dispose()
 if($Version -ne '0.1-dev' -and $proc.MainWindowTitle -match 'Chromium'){throw 'Legacy title in window'}
 if($proc.MainWindowTitle -notlike '*KRbrowser*'){throw 'Unexpected title'}
}finally{
 if($proc -and !$proc.HasExited -and $proc.Path -eq "$dir\Application\chrome.exe"){
  [void]$proc.CloseMainWindow()
  if(!$proc.WaitForExit(15000)){throw 'Package did not exit normally'}
 }
}
$preferences=Get-Content "$dir\Data\Default\Preferences" -Raw|ConvertFrom-Json -AsHashtable
if($preferences.autofill.payment_cvc_storage -ne $false){throw 'CVC setting missing'}
if($CaptureOnly -and !$ready){throw 'Empty window capture'}
if($CaptureOnly){'Capture only, no restart checks';return}
if($Version -eq '0.1-dev'){
 if($preferences.session.restore_on_startup -ne 1){throw 'Missing legacy session seed'}
 'Legacy launch only. Session seed does not prove session persistence.'
}else{
 & "$PSHOME\pwsh.exe" -NoProfile -File "$PSScriptRoot\crash-test.ps1" -Package $dir
 if($LASTEXITCODE){throw 'Packaged clean or crash restart failed'}
}
'Package hashes, launch, CVC setting and shutdown OK'

if(!$ready){throw 'Window capture remained blank'}
