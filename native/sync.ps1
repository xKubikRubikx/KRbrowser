$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$env:Path="$PWD\depot_tools;$env:Path"
$env:DEPOT_TOOLS_WIN_TOOLCHAIN='0'
$env:DEPOT_TOOLS_UPDATE='0'
$env:CIPD_CACHE_DIR="$PWD\..\work\cipd"
$env:TEMP=$env:TMP="$PWD\..\work"
$env:GIT_CONFIG_COUNT='2'
$env:GIT_CONFIG_KEY_0='core.longpaths'
$env:GIT_CONFIG_VALUE_0='true'
$env:GIT_CONFIG_KEY_1='core.autocrlf'
$env:GIT_CONFIG_VALUE_1='false'
if((git -C src rev-parse HEAD) -ne '2a7b1f031fc4b877e64bbd3fd319b8ebe3d95db2'){throw 'Wrong revision'}
git -C src apply --check ../matte.patch
if(!$LASTEXITCODE){git -C src apply ../matte.patch}
git -C src apply --reverse --check ../matte.patch
if($LASTEXITCODE){throw 'Patch conflict'}
cmd.exe /c 'gclient sync --no-history --nohooks --jobs 5 > ..\work\sync.log 2>&1'
exit $LASTEXITCODE
