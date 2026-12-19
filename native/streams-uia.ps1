param([Parameter(Mandatory)][string]$Profile,[string]$Marker,[int]$Index,
 [ValidateSet('HLS','DASH')][string]$Format,
 [ValidateSet('90','180','cancel','range','mix','audio','origin','protected','live')][string]$Kind)
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
$ui=[System.Windows.Automation.AutomationElement]
$scope=[System.Windows.Automation.TreeScope]
$root=(Resolve-Path "$PSScriptRoot\..").Path
if([IO.Path]::GetDirectoryName($Profile) -ne "$root\work" -or [IO.Path]::GetFileName($Profile) -notmatch '^stream-browser-[a-zA-Z0-9_-]{6}$' -or $Marker -notmatch '^KR-stream-[a-f0-9]{10}$'){throw 'Test scope required'}
$target=@(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'"|Where-Object {
 $_.ExecutablePath -eq "$PSScriptRoot\src\out\KR\chrome.exe" -and !$_.CommandLine.Contains('--type=') -and $_.CommandLine.Replace('"','').Contains("--user-data-dir=$Profile ")
})
if($target.Count -ne 1){throw 'Expected only test browser'}
$filter=[System.Windows.Automation.PropertyCondition]::new($ui::ProcessIdProperty,[int]$target[0].ProcessId)
function Find-KrStreamControl([string]$pattern,[switch]$Any){
 $windows=$ui::RootElement.FindAll($scope::Children,$filter)
 if(!($windows|Where-Object {$_.Current.Name.Contains($Marker)})){return}
 foreach($win in $windows){
  foreach($b in $win.FindAll($scope::Descendants,[System.Windows.Automation.Condition]::TrueCondition)){
   if(!$b.Current.IsOffscreen -and $b.Current.Name -match $pattern -and ($Any -or $b.Current.ControlType -eq [System.Windows.Automation.ControlType]::Button)){return $b}
  }
 }
}
function Invoke-KrStreamControl([string]$pattern,[int]$seconds=6,[switch]$Inspect){
 $end=(Get-Date).AddSeconds($seconds)
 do{
  try{$found=Find-KrStreamControl $pattern -Any:$Inspect}
  catch [System.Management.Automation.MethodInvocationException]{
   Start-Sleep -Milliseconds 140
   continue
  }
  if($found){
   if($Inspect){return $true}
   $invoke=$null
   if($found.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern,[ref]$invoke)){
    if($found.Current.Name -eq '↓ 1' -and $found.Current.IsKeyboardFocusable){$found.SetFocus();Start-Sleep -Milliseconds 150}
    $invoke.Invoke()
    return $true
   }
  }
  Start-Sleep -Milliseconds 175
 }while((Get-Date) -lt $end)
 return $false
}
$selected=$false
for($i=0;$i -lt 3 -and !$selected;$i++){
 if(!(Invoke-KrStreamControl '^↓ 1$' 3)){throw 'Missing detection indicator'}
 Start-Sleep -Milliseconds 350
 $selected=Invoke-KrStreamControl "^↓ 1\s+$Format\s" 2
}
if(!$selected){
 $names=foreach($win in $ui::RootElement.FindAll($scope::Children,$filter)){
  foreach($b in $win.FindAll($scope::Descendants,[System.Windows.Automation.Condition]::TrueCondition)){
   if(!$b.Current.IsOffscreen -and $b.Current.Name){$b.Current.Name}
  }
 }
 throw "Could not select $Format. Found $names"
}
$label=@{'90'='^↓ 90p';'180'='^↓ 180p';cancel='^↓ MPEG-TS';range='^↓ MPEG-TS';mix='^↓ 180p [+] Audio';audio='^↓ Audio';live='Эфир ещё не завершён';protected='Защищённый поток';origin='Другой источник фрагментов'}
Start-Sleep -Milliseconds 500
$reject=$Kind -in @('live','protected','origin')
$reached=$false
for($attempt=0;$attempt -lt 3;$attempt++){
 if(Invoke-KrStreamControl $label[$Kind] 2 -Inspect:$reject){$reached=$true;break}
 if($attempt -eq 2){break}
 if(!(Invoke-KrStreamControl '^(Отменить|Media Hunter|Выбери качество или дорожку)$' 1 -Inspect)){
   Write-Output "Reopening dismissed stream bubble"
   if(!(Invoke-KrStreamControl '^↓ 1$' 2)){break}
   Start-Sleep -Milliseconds 350
 }
}
if(!$reached){
 $names=foreach($win in $ui::RootElement.FindAll($scope::Children,$filter)){
  foreach($b in $win.FindAll($scope::Descendants,[System.Windows.Automation.Condition]::TrueCondition)){
   if(!$b.Current.IsOffscreen -and $b.Current.Name){$b.Current.Name}
  }
 }
 throw "No expected $Format result for $Kind. $names"
}
"Views $Format $Kind"

if($Kind -eq 'cancel'){Start-Sleep -Milliseconds 700;if(!(Invoke-KrStreamControl '^Отменить$' 6)){throw 'Missing cancel action'}}
