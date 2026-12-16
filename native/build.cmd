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
if /i not "%~1"=="synced" (
 pwsh.exe -NoProfile -File sync.ps1 || exit /b 3
)
if not exist src\buildtools\win\gn.exe echo GN will be provisioned by hooks
node brand.cjs || exit /b 4
node webui.cjs || exit /b 4
call gclient runhooks || exit /b 5
cd src
git apply --reverse --check ../matte.patch || exit /b 6
if not exist out\KR mkdir out\KR
copy /y ..\args.gn out\KR\args.gn
call gn gen out\KR --fail-on-unused-args || exit /b 7
call autoninja -C out\KR -j 8 chrome || exit /b 8
cd /d "%~dp0"
node smoke.cjs > ..\work\native-test.log 2>&1 || exit /b 9
exit /b %errorlevel%


