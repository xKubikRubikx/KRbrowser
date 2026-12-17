param([switch]$Preview,[string]$Package)
$ErrorActionPreference='Stop'
$root=(Resolve-Path "$PSScriptRoot\..").Path
$token=[guid]::NewGuid().ToString('N')
if($Package){
 $dir=(Resolve-Path -LiteralPath $Package).Path
 if(!(($dir.Substring($root.Length)) -match '^\\work\\package-test-[a-f0-9]{32}\\KRbrowser-[0-9.]+-dev[0-9]*$') -or !$dir.StartsWith($root)){throw 'Requires isolated archive extraction'}
 $exe="$dir\Application\chrome.exe"
 $profile="$dir\Data"
}else{
 $exe=if($Preview){"$root\release\KRbrowser-0.1-dev\Application\chrome.exe"}else{"$root\native\src\out\KR\chrome.exe"}
 $profile="$root\work\crash-$token"
 New-Item -ItemType Directory -Path $profile|Out-Null
}
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
$ui=[System.Windows.Automation.AutomationElement]
$scope=[System.Windows.Automation.TreeScope]
$listener=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,0)
$listener.Start()
$url="http://127.0.0.1:$($listener.LocalEndpoint.Port)/$token"
$job=Start-ThreadJob -ArgumentList $listener,$token -ScriptBlock {
 param($listener,$token)
 while($true){
  $client=$listener.AcceptTcpClient()
  try{
   $io=$client.GetStream()
   $io.ReadTimeout=2000
   $reader=[IO.StreamReader]::new($io)
   $request=$reader.ReadLine()
   while($reader.ReadLine()){}
   if($request -like "GET /$token HTTP/*"){
    $body="<title>KR-$token</title>Session test"
   }else{$body=''}
   $raw=[Text.Encoding]::ASCII.GetBytes("HTTP/1.1 200 OK`r`nConnection: close`r`nContent-Type: text/html`r`nCache-Control: no-store`r`nContent-Length: $($body.Length)`r`n`r`n$body")
   $io.Write($raw,0,$raw.Length)
  }catch{}finally{$client.Dispose()}
 }
}
function Get-KrSessionWindow {
 $matchesKr=@(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'"|Where-Object {
  $_.ExecutablePath -eq $exe -and !$_.CommandLine.Contains('--type=') -and
  $_.CommandLine.Replace('"','').Contains("--user-data-dir=$profile ")
 })
 if($matchesKr.Count -gt 1){throw 'Ambiguous test process'}
 if($matchesKr.Count -eq 1){Get-Process -Id $matchesKr[0].ProcessId -ErrorAction SilentlyContinue}
}
function Open-KrSessionWindow([string]$address){
 if(Get-KrSessionWindow){throw 'Test browser already running'}
 if($Package){
  if($address){Start-Process -FilePath "$dir\KRbrowser.exe" -ArgumentList $address}
  else{Start-Process -FilePath "$dir\KRbrowser.exe"}
 }else{
  $arguments="--user-data-dir=`"$profile`" --lang=ru --no-first-run --no-default-browser-check $address"
  Start-Process -FilePath $exe -ArgumentList $arguments
 }
 $until=(Get-Date).AddSeconds(40)
 do{
  Start-Sleep -Milliseconds 400
  $proc=Get-KrSessionWindow
  if($proc -and $proc.MainWindowHandle){return $proc}
 }while((Get-Date) -lt $until)
 throw 'Test window did not open'
}
function Wait-KrSessionMarker($proc){
 $until=(Get-Date).AddSeconds(30)
 do{
  Start-Sleep -Milliseconds 350
  $proc.Refresh()
  if($proc.MainWindowTitle.Contains("KR-$token")){return}
 }while((Get-Date) -lt $until)
 throw 'Session marker did not load'
}
function Close-KrSessionWindow {
 $current=Get-KrSessionWindow
 if($current){
  [void]$current.CloseMainWindow()
  if(!$current.WaitForExit(20000)){throw 'Test browser did not close normally'}
 }
}
try{
 $first=Open-KrSessionWindow $url
 Wait-KrSessionMarker $first
 Start-Sleep -Seconds 14
 if($Package){
  Close-KrSessionWindow
  $first=Open-KrSessionWindow ''
  Wait-KrSessionMarker $first
  'Launcher reopened ordinary tab after clean shutdown'
  Start-Sleep -Seconds 4
 }
 $verified=Get-KrSessionWindow
 if(!$verified -or $verified.Id -ne $first.Id -or $verified.Path -ne $exe -or !$verified.MainWindowTitle.Contains("KR-$token")){throw 'Unverified test process'}
 $verified.Kill()
 if(!$verified.WaitForExit(10000)){throw 'Simulated crash failed'}
 Start-Sleep -Seconds 2
 if(Test-Path "$profile\Default\Preferences"){
  $settings=Get-Content "$profile\Default\Preferences" -Raw|ConvertFrom-Json -AsHashtable
  Write-Output "Exit type $($settings.profile.exit_type)"
 }else{'No preferences yet'}
 Get-ChildItem "$profile\Default\Sessions" -ErrorAction SilentlyContinue |Select-Object Name,Length

 $second=Open-KrSessionWindow ''
 $filter=[System.Windows.Automation.PropertyCondition]::new($ui::ProcessIdProperty,[int]$second.Id)
 $button=[System.Windows.Automation.PropertyCondition]::new($ui::ControlTypeProperty,[System.Windows.Automation.ControlType]::Button)
 Start-Sleep -Seconds 4
 $pane=[System.Windows.Automation.PropertyCondition]::new($ui::ControlTypeProperty,[System.Windows.Automation.ControlType]::Pane)
 $deadline=(Get-Date).AddSeconds(18)
 do{
  Start-Sleep -Milliseconds 400
  foreach($window in $ui::RootElement.FindAll($scope::Children,$filter)){
   $dialogs=$window.FindAll($scope::Descendants,$pane)|Where-Object {$_.Current.Name -match '^(Восстановить страницы|Restore pages)'}
   foreach($dialog in $dialogs){
   foreach($b in $dialog.FindAll($scope::Descendants,$button)){
    if(!$b.Current.IsOffscreen -and $b.Current.Name -match '^(Восстановить|Restore)( вкладки| tabs)?$'){
      $b.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
      Wait-KrSessionMarker $second
      'Crash restore prompt and explicit restore OK'
      return
    }
   }
  }
  }
 }while((Get-Date) -lt $deadline)
 throw 'No restore button found in test browser'
}finally{
 $listener.Stop()
 Stop-Job $job
 Remove-Job $job
 Close-KrSessionWindow
}
