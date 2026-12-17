@echo off
setlocal
cd /d "%~dp0app"
if not exist Data\Default\Preferences (
 mkdir Data\Default 2>nul
 echo {"session":{"restore_on_startup":1},"browser":{"check_default_browser":false},"translate":{"enabled":false},"background_mode":{"enabled":false}} > Data\Default\Preferences
)
start "" "%CD%\core\chrome.exe" --no-first-run --no-default-browser-check --force-dark-mode --lang=ru --user-data-dir="%CD%\Data" --load-extension="%CD%\kr"
