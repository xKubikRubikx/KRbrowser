param([Parameter(Mandatory=$true)][string]$OutDir)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$root=(Resolve-Path "$PSScriptRoot\..").Path
New-Item -ItemType Directory -Force $OutDir | Out-Null

# 1. Dialog bitmap (493x312): Dark Liquid Matte left panel (164px) + clean white right content area
$dlg = New-Object System.Drawing.Bitmap(493, 312, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
$g = [System.Drawing.Graphics]::FromImage($dlg)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit
$g.Clear([System.Drawing.Color]::White)
$gradRect = New-Object System.Drawing.Rectangle(0, 0, 164, 312)
$grad = New-Object System.Drawing.Drawing2D.LinearGradientBrush($gradRect, [System.Drawing.Color]::FromArgb(16, 18, 22), [System.Drawing.Color]::FromArgb(27, 35, 46), 60.0)
$g.FillRectangle($grad, $gradRect)
$accentPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(168, 207, 224), 2)
$g.DrawLine($accentPen, 163, 0, 163, 312)
$logoPath = Join-Path $root 'app\kr\128.png'
if (Test-Path $logoPath) {
  $logo = [System.Drawing.Image]::FromFile($logoPath)
  $g.DrawImage($logo, 42, 46, 80, 80)
  $logo.Dispose()
}
$titleFont = New-Object System.Drawing.Font('Segoe UI', 14, [System.Drawing.FontStyle]::Bold)
$subFont = New-Object System.Drawing.Font('Segoe UI', 8.5, [System.Drawing.FontStyle]::Regular)
$brandFont = New-Object System.Drawing.Font('Segoe UI', 8, [System.Drawing.FontStyle]::Regular)
$whiteBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(238, 245, 250))
$iceBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(168, 207, 224))
$mutedBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(148, 163, 180))
$sf = New-Object System.Drawing.StringFormat
$sf.Alignment = [System.Drawing.StringAlignment]::Center
$g.DrawString('KRbrowser', $titleFont, $whiteBrush, (New-Object System.Drawing.RectangleF(8, 140, 148, 30)), $sf)
$g.DrawString("Твой интернет.`nТвои правила.", $subFont, $iceBrush, (New-Object System.Drawing.RectangleF(10, 174, 144, 42)), $sf)
$g.DrawString('Kubik Rubik', $brandFont, $mutedBrush, (New-Object System.Drawing.RectangleF(10, 276, 144, 22)), $sf)
$dlg.Save((Join-Path $OutDir 'dialog.bmp'), [System.Drawing.Imaging.ImageFormat]::Bmp)
$g.Dispose(); $dlg.Dispose(); $grad.Dispose(); $accentPen.Dispose(); $titleFont.Dispose(); $subFont.Dispose(); $brandFont.Dispose(); $whiteBrush.Dispose(); $iceBrush.Dispose(); $mutedBrush.Dispose(); $sf.Dispose()

# 2. Top banner bitmap (493x58): crisp white background for readable header text + KR logo badge on right + accent divider
$ban = New-Object System.Drawing.Bitmap(493, 58, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
$gb = [System.Drawing.Graphics]::FromImage($ban)
$gb.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$gb.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$gb.Clear([System.Drawing.Color]::White)
$darkBg = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(20, 25, 32))
$gb.FillRectangle($darkBg, 434, 0, 59, 57)
$logo48 = Join-Path $root 'app\kr\48.png'
if (Test-Path $logo48) {
  $img48 = [System.Drawing.Image]::FromFile($logo48)
  $gb.DrawImage($img48, 446, 11, 35, 35)
  $img48.Dispose()
}
$divPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(168, 207, 224), 2)
$gb.DrawLine($divPen, 0, 57, 493, 57)
$ban.Save((Join-Path $OutDir 'banner.bmp'), [System.Drawing.Imaging.ImageFormat]::Bmp)
$gb.Dispose(); $ban.Dispose(); $darkBg.Dispose(); $divPen.Dispose()
Write-Output 'Generated installer art (dialog.bmp, banner.bmp)'
