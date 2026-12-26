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
 $objects+='obj/chrome/browser/ui/layout_constants/layout_constants.obj'
 $objects+='obj/chrome/browser/ui/views/bookmarks/impl/bookmark_bar_view.obj'
 $objects+='obj/chrome/browser/ui/views/frame/windows_caption_button_impl/windows_caption_button.obj'
 $objects+='obj/ui/color/mixers/sys_color_mixer.obj'
 $objects+='obj/chrome/browser/ui/omnibox/impl/ai_mode_page_action_controller.obj'
 $objects+=@(
  'obj/services/audio/audio/service.obj',
  'obj/services/audio/audio/stream_factory.obj',
  'obj/services/audio/audio/output_stream.obj',
  'obj/services/audio/audio/output_controller.obj',
  'obj/net/net/cert_verify_proc_builtin.obj',
  'obj/chrome/browser/download/impl/download_target_determiner.obj',
  'obj/chrome/browser/ui/webui/settings/impl/settings_localized_strings_provider.obj',
  'obj/chrome/browser/ui/webui/settings/impl/settings_ui.obj',
  'obj/components/url_formatter/url_formatter/url_fixer.obj',
  'obj/components/autofill/core/browser/browser/payments_autofill_table.obj',
  'obj/chrome/browser/sessions/impl/exit_type_service.obj',
  'obj/chrome/browser/prefs/util_impl/session_startup_pref.obj',
  'obj/chrome/browser/core/chrome_content_browser_client.obj',
  'obj/chrome/renderer/renderer/chrome_render_frame_observer.obj',
  'obj/chrome/browser/net/impl/profile_network_context_service.obj',
  'obj/chrome/browser/net/impl/proxy_config_monitor.obj',
  'obj/third_party/blink/renderer/platform/platform/dark_mode_filter.obj',
  'obj/components/autofill/core/common/common/autofill_prefs.obj',
  'obj/third_party/blink/renderer/core/core/frame_painter.obj',
  'obj/services/network/network_service/network_context.obj',
  'obj/services/network/network_service/network_service_network_delegate.obj',
  'obj/services/network/network_service/kr_matcher.obj',
  'obj/chrome/browser/ui/webui/new_tab_page_third_party/impl/kr_network.obj'
 )
 $objects+=@(
   'obj/components/content_settings/browser/browser/page_specific_content_settings.obj',
   'obj/components/client_hints/browser/browser/client_hints.obj',
   'obj/third_party/blink/common/common/navigation_params.obj',
   'obj/third_party/blink/renderer/modules/peerconnection/peerconnection/rtc_peer_connection.obj',
   'obj/third_party/blink/renderer/modules/webaudio/webaudio/offline_audio_context.obj',
   'obj/third_party/blink/renderer/modules/webaudio/webaudio/analyser_node.obj',
   'obj/third_party/blink/renderer/modules/webgl/webgl/webgl_debug_renderer_info.obj',
   'obj/third_party/blink/renderer/modules/webgl/webgl/webgl_rendering_context_base.obj',
   'obj/third_party/blink/renderer/modules/webgpu/webgpu/gpu.obj',
   'obj/third_party/blink/renderer/modules/webgpu/webgpu/gpu_adapter.obj',
   'obj/third_party/blink/renderer/modules/battery/battery/battery_manager.obj',
   'obj/third_party/blink/renderer/modules/canvas/canvas/base_rendering_context_2d.obj',
   'obj/third_party/blink/renderer/modules/netinfo/netinfo/network_information.obj',
   'obj/third_party/blink/renderer/modules/speech/speech/speech_synthesis.obj'
 )
 $objects+=@('screen','media_values','css_font_selector','local_dom_window','navigator','canvas_async_blob_creator','dedicated_worker','frame_fetch_context','html_canvas_element','navigator_base','navigator_ua_data','offscreen_canvas','worker_global_scope')|ForEach-Object {"obj/third_party/blink/renderer/core/core/$_.obj"}
 InvokeStage 'kr-objects' "autoninja -C out\KR -j 8 $($objects -join ' ')"
 InvokeStage 'kr-chrome' 'autoninja -C out\KR -j 8 chrome'
 if(!(Test-Path out/KR/chrome.exe)){throw 'No chrome.exe'}
 InvokeStage 'native-test' 'node ..\smoke.cjs'
} catch {WriteStage $_.Exception.Message;exit 1}


