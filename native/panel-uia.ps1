param(
 [ValidateSet('vpn','shield','colors','pin','permissions','gain','split')][string]$Action,
 [string]$Profile,[string]$Marker,[switch]$Preview,[int]$ExpectedGain=100,[string]$Adjust
)
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
$ui=[System.Windows.Automation.AutomationElement]
$scope=[System.Windows.Automation.TreeScope]
$root=(Resolve-Path "$PSScriptRoot\..").Path
$exe=if($Preview){"$root\release\KRbrowser-0.1-dev\Application\chrome.exe"}else{"$root\native\src\out\KR\chrome.exe"}
if([IO.Path]::GetDirectoryName($Profile) -ne "$root\work" -or [IO.Path]::GetFileName($Profile) -notmatch '^panel-[a-zA-Z0-9_-]{6}$'){throw 'Expected isolated panel profile'}
$target=@(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'"|Where-Object {
 $_.ExecutablePath -eq $exe -and !$_.CommandLine.Contains('--type=') -and $_.CommandLine.Replace('"','').Contains("--user-data-dir=$Profile ")
})
if($target.Count -ne 1){throw 'Expected unique test process'}
$pidFilter=[System.Windows.Automation.PropertyCondition]::new($ui::ProcessIdProperty,[int]$target[0].ProcessId)
$buttons=[System.Windows.Automation.PropertyCondition]::new($ui::ControlTypeProperty,[System.Windows.Automation.ControlType]::Button)
function Invoke-KrPanelButton([string]$pattern){
 $until=(Get-Date).AddSeconds(10)
 do{
  $windows=$ui::RootElement.FindAll($scope::Children,$pidFilter)
  if(!($windows|Where-Object {$_.Current.Name.Contains($Marker)})){
   Start-Sleep -Milliseconds 200
   continue
  }
  foreach($win in $windows){
   foreach($b in $win.FindAll($scope::Descendants,$buttons)){
    if(!$b.Current.IsOffscreen -and $b.Current.IsEnabled -and $b.Current.Name -match $pattern){
     $invoke=$null
     if(!$b.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern,[ref]$invoke)){continue}
     if($b.Current.Name -eq 'KR' -and $b.Current.IsKeyboardFocusable){
      $b.SetFocus()
      Start-Sleep -Milliseconds 125
     }
     $invoke.Invoke()
     return
    }
   }
  }
  Start-Sleep -Milliseconds 200
 }while((Get-Date) -lt $until)
 $titles=foreach($w in $windows){$w.Current.Name}
 $names=foreach($w in $windows){foreach($b in $w.FindAll($scope::Descendants,$buttons)){$b.Current.Name}}
 throw "Missing control $pattern. Test windows: $titles. Buttons: $names"
}
foreach($window in $ui::RootElement.FindAll($scope::Children,$pidFilter)){
 if($window.Current.Name.Contains($Marker) -and $window.Current.IsKeyboardFocusable){
  $window.SetFocus()
  Start-Sleep -Milliseconds 300
 }
}
# A Views bubble dismisses on deactivation. Reacquire only a lost bubble,
# never replay any of the selected actions.
$open=$false
for($attempt=1;$attempt -le 3 -and !$open;$attempt++){
 Invoke-KrPanelButton '^KR$'
 $deadline=(Get-Date).AddMilliseconds(1800)
 do{
  Start-Sleep -Milliseconds 130
  foreach($win in $ui::RootElement.FindAll($scope::Children,$pidFilter)){
   foreach($button in $win.FindAll($scope::Descendants,$buttons)){
    if(!$button.Current.IsOffscreen -and $button.Current.Name -match 'Добавить на табло$'){$open=$true;break}
   }
  }
 }while(!$open -and (Get-Date) -lt $deadline)
 if(!$open){Write-Output "KR bubble absent after invoke $attempt"}
}
if(!$open){throw 'KR bubble did not stay open'}
if($Action -eq 'split'){
 $actions=@{join='^В паре со следующей$';joinprev='^В паре с предыдущей$';row='^Рядом$';stack='^Друг над другом$';swap='^Поменять местами$';separate='^Разъединить$';next='^Заменить на следующую$';prev='^Заменить на предыдущую$';half='^50/50$';wide='^70/30$';narrow='^30/70$'}
 if(!$actions.ContainsKey($Adjust)){throw 'Unexpected layout action'}
 Invoke-KrPanelButton $actions[$Adjust]
 return
}
if($Action -eq 'gain'){
 function Get-KrTabLevel {
  foreach($win in $ui::RootElement.FindAll($scope::Children,$pidFilter)){
   foreach($b in $win.FindAll($scope::Descendants,$buttons)){
    if(!$b.Current.IsOffscreen -and $b.Current.Name -match '^(\d{1,3})%$'){return [int]$Matches[1]}
   }
  }
  return -1
 }
 $actual=Get-KrTabLevel
 if($actual -ne $ExpectedGain){throw "Expected $ExpectedGain got $actual"}
 $names=@{up='^[+]$';down='^−$';mute='^Без звука$';unmute='^Вернуть звук$';reset='^\d+%$'}
 if($Adjust){
  if(!$names.ContainsKey($Adjust)){throw 'Unknown volume action'}
  Invoke-KrPanelButton $names[$Adjust]
  Start-Sleep -Milliseconds 350
 }
 Write-Output "GAIN=$actual"
 return
}
$names=@{vpn='^VPN$';shield='^Защита$';colors='^Цвета$';pin='Добавить на табло$';permissions='^Разрешения сайта$'}
Invoke-KrPanelButton $names[$Action]
