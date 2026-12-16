@echo off
cd /d "%~dp0"
setlocal
set "PATH=%CD%\depot_tools;%PATH%"
set DEPOT_TOOLS_WIN_TOOLCHAIN=0
set GYP_MSVS_VERSION=2026
set "TEMP=%CD%\..\work"
set "TMP=%TEMP%"
if not exist .gclient call gclient config https://chromium.googlesource.com/chromium/src.git
if not exist src\chrome\VERSION exit /b 2
call gclient sync --no-history --revision src@159.0.8154.107 --jobs 4 || exit /b 3
cd src
git apply --check ../matte.patch && git apply ../matte.patch
git apply --reverse --check ../matte.patch || exit /b 4
if not exist out\KR mkdir out\KR
copy /y ..\args.gn out\KR\args.gn
call gn gen out\KR --fail-on-unused-args || exit /b 5
call autoninja -C out\KR -j 8 chrome
