$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$cache="$PWD\..\work\vpn"
$env:DOTNET_CLI_HOME=$cache
$env:NUGET_PACKAGES="$cache\nuget"
$env:DOTNET_CLI_TELEMETRY_OPTOUT='1'
$env:DOTNET_NOLOGO='1'
$version='1.14.9'
$package="sing-box-$version-windows-amd64"
New-Item -ItemType Directory -Force $cache|Out-Null
if(!(Test-Path "$cache\core.zip")){
 curl.exe -fsSL --retry 2 "https://github.com/SagerNet/sing-box/releases/download/v$version/$package.zip" -o "$cache\core.zip"
 if($LASTEXITCODE){throw 'Network core download failed'}
}
if((Get-FileHash "$cache\core.zip").Hash -ne '51fe912f6b357aca1863a747e9e521603c922fdc1557eecbef5f1271186c76f1'){throw 'Unexpected sing-box digest'}
tar -xf "$cache\core.zip" -C $cache
if($LASTEXITCODE){throw 'Unpack failed'}
dotnet publish KRNet.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -p:EnableCompressionInSingleFile=true -p:DebugType=None -p:DebugSymbols=false --nologo -o "$cache\bin"
if($LASTEXITCODE){throw 'Build failed'}
Copy-Item -LiteralPath "$cache\$package\sing-box.exe","$cache\$package\libcronet.dll","$cache\$package\LICENSE" -Destination "$cache\bin"

