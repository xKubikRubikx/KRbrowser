@echo off
setlocal
cd /d "%~dp0"
set "PATH=%CD%\depot_tools;%PATH%"
set DEPOT_TOOLS_WIN_TOOLCHAIN=0
set DEPOT_TOOLS_UPDATE=0
set GYP_MSVS_VERSION=2026
set "vs2026_install=%CD%\..\work\VS18"
set "TEMP=%CD%\..\work"
set "TMP=%TEMP%"
set "CIPD_CACHE_DIR=%TEMP%\cipd"
if not exist src\chrome\VERSION exit /b 2
if not exist depot_tools\python3_bin_reldir.txt call depot_tools\bootstrap\win_tools.bat || exit /b 2
if /i not "%~1"=="synced" (
 pwsh.exe -NoProfile -File sync.ps1 || exit /b 3
)
if not exist src\buildtools\win\gn.exe echo GN will be provisioned by hooks
node baseline.cjs || exit /b 4
node brand.cjs || exit /b 4
node webui.cjs || exit /b 4
node controls.cjs || exit /b 4
node media.cjs || exit /b 4
node pin.cjs || exit /b 4
pwsh.exe -NoProfile -File ..\vpn\prepare.ps1 || exit /b 4
node network.cjs || exit /b 4
node filters\overlay.cjs || exit /b 4
call gclient runhooks || exit /b 5
cd src
git apply --reverse --check ../matte.patch || exit /b 6
if not exist out\KR mkdir out\KR
copy /y ..\args.gn out\KR\args.gn
call gn gen out\KR --fail-on-unused-args || exit /b 7
cd /d "%~dp0"
pwsh.exe -NoProfile -File compile.ps1
exit /b %errorlevel%





