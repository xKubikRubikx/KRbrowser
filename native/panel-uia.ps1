param(
 [ValidateSet('vpn','shield','colors','pin','permissions')][string]$Action,
 [string]$Profile,[string]$Marker,[switch]$Preview
)
$ErrorActionPreference='Stop'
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
  if(!($windows|Where-Object {$_.Current.Name.Contains($Marker)})){throw 'Test marker not in window title'}
  foreach($win in $windows){
   foreach($b in $win.FindAll($scope::Descendants,$buttons)){
    if(!$b.Current.IsOffscreen -and $b.Current.IsEnabled -and $b.Current.Name -match $pattern){
      $b.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
      return
    }
   }
  }
  Start-Sleep -Milliseconds 200
 }while((Get-Date) -lt $until)
 throw "Missing control $pattern"
}
Invoke-KrPanelButton '^KR$'
Start-Sleep -Milliseconds 650
$names=@{vpn='^VPN$';shield='^Защита$';colors='^Цвета$';pin='Добавить на табло$';permissions='^Разрешения сайта$'}
Invoke-KrPanelButton $names[$Action]
if($Action -eq 'permissions'){
 Start-Sleep -Milliseconds 850
 foreach($win in $ui::RootElement.FindAll($scope::Children,$pidFilter)){
  foreach($b in $win.FindAll($scope::Descendants,$buttons)){
   if(!$b.Current.IsOffscreen -and $b.Current.Name -match 'Настройки сайта|Файлы cookie и данные сайтов|Настройки сайтов'){return}
  }
 }
 throw 'No page info controls'
}
