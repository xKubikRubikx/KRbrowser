$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$root=(Resolve-Path ..).Path
$env:Path="$PWD\depot_tools;$env:Path"
$env:DEPOT_TOOLS_UPDATE='0'
$env:DEPOT_TOOLS_WIN_TOOLCHAIN='0'
$env:vs2026_install="$root\work\VS18"
$env:TEMP=$env:TMP="$root\work"
$env:CIPD_CACHE_DIR="$root\work\cipd"
$env:GYP_MSVS_VERSION='2026'
Set-Location src
function WriteStage([string]$text){
 Add-Content "$root\work\pipeline.log" "$(Get-Date -Format s) $text"
}
function InvokeStage([string]$id,[string]$command) {
 if((Get-PSDrive D).Free -lt 30GB){throw "Free space below 30 GiB before $id"}
 WriteStage "Start $id (controller $PID)"
 $log="$root\work\$id.log"
 if(Test-Path $log){Copy-Item $log "$log.$(Get-Date -Format yyyyMMddHHmmss)"}
 cmd.exe /d /c "$command > $log 2>&1"
 if($LASTEXITCODE -ne 0){throw "$id exited $LASTEXITCODE"}
 WriteStage "$id OK"
}
try{
 $objects=@('views/toolbar/impl/toolbar_view','tabs/impl/tab_features','tabs/impl/kr_media','views/location_bar/impl/location_bar_view','views/tabs/common/impl/horizontal_tab_style_views','views/tabs/common/impl/vertical_tab_style_views','color/mixers/material_tab_strip_color_mixer','webui/new_tab_page/impl/new_tab_page_ui','webui/new_tab_page_third_party/impl/new_tab_page_third_party_ui') | ForEach-Object {"obj/chrome/browser/ui/$_.obj"}
 $objects+='obj/chrome/browser/search/search/search.obj'
 InvokeStage 'kr-objects' "autoninja -C out\KR -j 8 $($objects -join ' ')"
 InvokeStage 'kr-chrome' 'autoninja -C out\KR -j 8 chrome'
 if(!(Test-Path out/KR/chrome.exe)){throw 'No chrome.exe'}
 InvokeStage 'native-test' 'node ..\smoke.cjs'
} catch {WriteStage $_.Exception.Message;exit 1}

