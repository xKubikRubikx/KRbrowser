param(
 [ValidateSet('absent','download')][string]$Action,
 [string]$Profile,[string]$WindowTitle,[switch]$Reference
)
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
$ui=[System.Windows.Automation.AutomationElement]
$scope=[System.Windows.Automation.TreeScope]
$prop=[System.Windows.Automation.PropertyCondition]
if($Reference -and $Action -ne 'absent'){throw 'Reference mode only supports observation'}
$binary=if($Reference){(Resolve-Path "$PSScriptRoot\..\app\core\chrome.exe").Path}else{"$PSScriptRoot\src\out\KR\chrome.exe"}
$target=Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object {
 $_.CommandLine -and $_.CommandLine.Contains("--user-data-dir=$Profile") -and !$_.CommandLine.Contains('--type=') -and
 $_.ExecutablePath -eq $binary
}
if(@($target).Count -ne 1){throw 'Need one isolated KR instance'}
$byProcess=[System.Windows.Automation.PropertyCondition]::new($ui::ProcessIdProperty,[int]$target.ProcessId)
$button=[System.Windows.Automation.PropertyCondition]::new($ui::ControlTypeProperty,[System.Windows.Automation.ControlType]::Button)
function Find-KrMediaButton([string]$pattern){
 foreach($win in $ui::RootElement.FindAll($scope::Children,$byProcess)){
  if($win.Current.Name -like "*$WindowTitle*"){$script:seen=$true}
  foreach($b in $win.FindAll($scope::Descendants,$button)){
   if(!$b.Current.IsOffscreen -and $b.Current.Name -match $pattern){return $b}
  }
 }
}
function Invoke-KrTestButton([string]$pattern){
 $deadline=(Get-Date).AddSeconds(10)
 do {
  $found=Find-KrMediaButton $pattern
  if($found -and $script:seen){
   if($found.Current.Name -match '^\u2193 1$' -and $found.Current.IsKeyboardFocusable){
      $found.SetFocus()
      Start-Sleep -Milliseconds 125
     }
     $found.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
   return
  }
  Start-Sleep -Milliseconds 200
 }while((Get-Date) -lt $deadline)
 $names=foreach($win in $ui::RootElement.FindAll($scope::Children,$byProcess)){
  foreach($b in $win.FindAll($scope::Descendants,$button)){
   "$($b.Current.Name)=$($b.Current.IsOffscreen)"
  }
 }
 throw "Button not found in isolated test: $pattern ($($names -join ', '))"
}
$script:seen=$false
if($Action -eq 'absent'){
 Start-Sleep -Milliseconds 800
 if(Find-KrMediaButton '^\u2193 \d+$'){throw 'Unexpected media indicator'}
 if(!$script:seen){throw 'Test window not accessible'}
}else{
 Start-Sleep -Milliseconds 900
 Invoke-KrTestButton '^\u2193 1$'
 Start-Sleep -Milliseconds 650
 Invoke-KrTestButton '^\u2193 1\s+mp4\s'
}
