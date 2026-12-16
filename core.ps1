$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$n='ungoogled-chromium_159.0.8154.58-1.1_windows_x64'
curl.exe -fL --retry 3 -sS "https://github.com/ungoogled-software/ungoogled-chromium-windows/releases/download/159.0.8154.58-1.1/$n.zip" -o work/core.zip
if((Get-FileHash work/core.zip).Hash -ne '2d0d7967644adf1c96c668bb998fef14ff631c7cfc6ccd9af451a7dd49326d83'){throw 'checksum'}
tar -xf work/core.zip -C work
Move-Item -LiteralPath "work/$n" -Destination app/core
