$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot\.."
$d=New-Item -ItemType Directory work\streams -Force
Push-Location $d
try{
 $source=@('-v','error','-nostdin','-y','-f','lavfi','-i','testsrc2=size=320x180:rate=12','-f','lavfi','-i','sine=frequency=440','-t','3','-c:v','libx264','-threads','2','-preset','ultrafast','-g','12','-c:a','aac')
 ffmpeg @source -f hls -hls_time 1 -hls_list_size 0 -hls_segment_filename 'chunk%d.ts' main.m3u8
 if($LASTEXITCODE){throw 'HLS fixture failed'}
 ffmpeg @source -f dash -seg_duration 1 -use_template 1 -use_timeline 1 video.mpd
 if($LASTEXITCODE){throw 'DASH fixture failed'}
 ffmpeg @source -vf scale=160:90 -f hls -hls_time 1 -hls_list_size 0 -hls_segment_filename 'low%d.ts' low.m3u8
 if($LASTEXITCODE){throw 'Low HLS fixture failed'}
}finally{Pop-Location}
