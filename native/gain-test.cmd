@echo off
setlocal
cd /d "%~dp0.."
if not exist work\gain mkdir work\gain
set "TEMP=%CD%\work\gain"
set "TMP=%TEMP%"
call work\VS18\VC\Auxiliary\Build\vcvars64.bat >nul || exit /b 2
cl.exe /nologo /EHsc /std:c++20 /O2 /W4 /WX /Fo:work\gain\ /Fe:work\gain\gain-test.exe native\gain-test.cc || exit /b 3
work\gain\gain-test.exe
