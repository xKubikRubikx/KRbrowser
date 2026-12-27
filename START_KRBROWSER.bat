@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"
set "VER="
if exist "%~dp0VERSION" (
  set /p VER=<"%~dp0VERSION"
)
if not "!VER!"=="" (
  if exist "%~dp0release\KRbrowser-!VER!-dev\KRbrowser.exe" (
    start "" "%~dp0release\KRbrowser-!VER!-dev\KRbrowser.exe"
    exit /b 0
  )
  if exist "%~dp0release\KRbrowser-!VER!\KRbrowser.exe" (
    start "" "%~dp0release\KRbrowser-!VER!\KRbrowser.exe"
    exit /b 0
  )
)
if exist "%LOCALAPPDATA%\Programs\KRbrowser\KRbrowser.exe" (
  start "" "%LOCALAPPDATA%\Programs\KRbrowser\KRbrowser.exe"
  exit /b 0
)
echo KRbrowser executable not found. Run installer from dist\KRbrowser-Setup-!VER!-x64.exe
pause
exit /b 1
