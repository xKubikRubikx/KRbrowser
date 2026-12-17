@echo off
setlocal
cd /d "%~dp0..\.."
set "TEMP=%CD%\work\filters"
set "TMP=%TEMP%"
if not exist work\filters\services\network mkdir work\filters\services\network
if not exist work\filters\services\network\public\cpp mkdir work\filters\services\network\public\cpp
copy /y native\filters\kr_rules.h work\filters\services\network\public\cpp\ >nul
node native\filters\compile.cjs || exit /b 1
copy /y native\filters\kr_matcher.h work\filters\services\network\ >nul
copy /y work\filters\kr_domains.inc work\filters\services\network\ >nul
call work\VS18\VC\Auxiliary\Build\vcvars64.bat >nul || exit /b 2
cl.exe /nologo /EHsc /std:c++20 /O2 /W4 /WX /Iwork\filters /Fo:work\filters\ /Fe:work\filters\match.exe native\filters\test.cc native\filters\kr_matcher.cc || exit /b 3
work\filters\match.exe
