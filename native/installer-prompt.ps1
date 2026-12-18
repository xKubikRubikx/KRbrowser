param([Parameter(Mandatory)][string]$Profile,[Parameter(Mandatory)][string]$Marker,[Parameter(Mandatory)][int]$Port)
$ErrorActionPreference='Stop'
if($Marker -notmatch '^KR-test-[0-9a-f]{32}$'){throw 'Bad marker'}
$root=(Resolve-Path "$PSScriptRoot\..").Path
if($Profile -ne "$root\work\$Marker\Data"){throw 'Requires synthetic profile'}
$exe="$PSScriptRoot\src\out\KR\chrome.exe"
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
$ui=[System.Windows.Automation.AutomationElement]
$scope=[System.Windows.Automation.TreeScope]
$process=Start-Process -FilePath $exe -ArgumentList "--user-data-dir=`"$Profile`" --no-first-run --no-default-browser-check --lang=ru http://127.0.0.1:$Port/index" -PassThru
$filter=[System.Windows.Automation.PropertyCondition]::new($ui::ProcessIdProperty,[int]$process.Id)
$button=[System.Windows.Automation.PropertyCondition]::new($ui::ControlTypeProperty,[System.Windows.Automation.ControlType]::Button)
try{
 $deadline=(Get-Date).AddSeconds(30)
 do{
  Start-Sleep -Milliseconds 300
  if($process.HasExited){throw 'Test browser closed'}
  foreach($window in $ui::RootElement.FindAll($scope::Children,[System.Windows.Automation.Condition]::TrueCondition)){
   if($window.Current.ProcessId -ne $process.Id){continue}
   $all=$window.FindAll($scope::Descendants,[System.Windows.Automation.Condition]::TrueCondition)
   $marked=$false
   $trace=@($all|Where-Object {$_.Current.Name -match 'Сохранение|Отмена|Сохранить|KR-test'}|ForEach-Object {$_.Current.Name})
   if($trace.Count){Add-Content "$root\work\prompt-trace.log" ($trace -join ' | ')}
   if(($trace -join ' ').Contains($Marker)){$marked=$true}
   foreach($entry in $all){
    if($marked){break}
    if($entry.Current.Name -eq "$Marker.EXE"){$marked=$true;break}
    $v=$null
    if($entry.Current.ControlType -eq [System.Windows.Automation.ControlType]::Edit -and $entry.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern,[ref]$v) -and $v.Current.Value.Contains($Marker)){$marked=$true;break}
   }
   if(!$marked){continue}
   $buttons=$all
   $save=$buttons|Where-Object {$_.Current.Name -match '^(Сохранить|Save)$'}
   $cancel=$buttons|Where-Object {$_.Current.Name -match '^(Отмена|Cancel)$'}|Select-Object -First 1
   if($save -and $cancel){
    $dlg=$all|Where-Object {$_.Current.Name -match '^(Сохранение|Сохранить как|Save As)$' -and $_.Current.ControlType -eq [System.Windows.Automation.ControlType]::Window}|Select-Object -First 1
    if(!$dlg){continue}
    $dlg.GetCurrentPattern([System.Windows.Automation.WindowPattern]::Pattern).Close()
    Start-Sleep -Seconds 1
    'Installer Save As found and cancelled'
    return
   }
  }
 }while((Get-Date) -lt $deadline)
 throw 'No marked installer confirmation'
}finally{
 if(!$process.HasExited -and $process.Path -eq $exe){
  $process.Refresh()
  [void]$process.CloseMainWindow()
  if(!$process.WaitForExit(3500)){
   $process.Refresh()
   [void]$process.CloseMainWindow()
   if(!$process.WaitForExit(7000)){Write-Warning 'Still closing test browser'}
  }
 }
}
