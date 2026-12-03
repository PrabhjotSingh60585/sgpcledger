param()
Add-Type -AssemblyName System.Drawing

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir = Resolve-Path "$scriptDir\.."
$buildDir = Join-Path $rootDir "build"

$logoPath = Join-Path $buildDir "sgpc-desktop-crest-2025.png"
if (-not (Test-Path $logoPath)) {
  $logoPath = Join-Path $buildDir "sgpc-ledger.png"
}

$bannerOut = Join-Path $buildDir "msi-banner.bmp"
$dialogOut = Join-Path $buildDir "msi-dialog.bmp"
$licenseTxt = Join-Path $buildDir "license.txt"
$licenseRtf = Join-Path $buildDir "license.rtf"

$logoImg = [System.Drawing.Image]::FromFile($logoPath)

# 1. WiX Banner BMP (493x58)
$bannerBmp = New-Object System.Drawing.Bitmap 493, 58
$gBanner = [System.Drawing.Graphics]::FromImage($bannerBmp)
$gBanner.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$gBanner.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$gBanner.Clear([System.Drawing.Color]::White)
$accentBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(15, 23, 42))
$goldPen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(217, 119, 6), 2)
$gBanner.FillRectangle($accentBrush, 0, 55, 493, 3)
$gBanner.DrawLine($goldPen, 0, 54, 493, 54)
$gBanner.DrawImage($logoImg, 438, 5, 46, 46)
$gBanner.Dispose()
$bannerBmp.Save($bannerOut, [System.Drawing.Imaging.ImageFormat]::Bmp)
$bannerBmp.Dispose()

# 2. WiX Dialog BMP (493x312) — Left 164px branded panel
$dialogBmp = New-Object System.Drawing.Bitmap 493, 312
$gDialog = [System.Drawing.Graphics]::FromImage($dialogBmp)
$gDialog.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$gDialog.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$gDialog.Clear([System.Drawing.Color]::White)
$panelBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(15, 23, 42))
$goldBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(217, 119, 6))
$gDialog.FillRectangle($panelBrush, 0, 0, 164, 312)
$gDialog.FillRectangle($goldBrush, 161, 0, 3, 312)
$gDialog.DrawImage($logoImg, 32, 36, 100, 100)
$titleFont = New-Object System.Drawing.Font("Segoe UI", 11, [System.Drawing.FontStyle]::Bold)
$subFont = New-Object System.Drawing.Font("Segoe UI", 8, [System.Drawing.FontStyle]::Regular)
$whiteBrush = [System.Drawing.Brushes]::White
$mutedBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(203, 213, 225))
$sf = New-Object System.Drawing.StringFormat
$sf.Alignment = [System.Drawing.StringAlignment]::Center
$gDialog.DrawString("SGPC LEDGER", $titleFont, $whiteBrush, (New-Object System.Drawing.RectangleF(8, 152, 148, 24)), $sf)
$gDialog.DrawString("Institutional ERP Suite`nPublisher: Prabhjot Singh", $subFont, $mutedBrush, (New-Object System.Drawing.RectangleF(8, 180, 148, 48)), $sf)
$gDialog.Dispose()
$dialogBmp.Save($dialogOut, [System.Drawing.Imaging.ImageFormat]::Bmp)
$dialogBmp.Dispose()
$logoImg.Dispose()

# 3. Convert license.txt to license.rtf for WixUILicenseRtf
if (Test-Path $licenseTxt) {
  $lines = Get-Content -Path $licenseTxt -Encoding UTF8
  $rtfLines = New-Object System.Collections.Generic.List[string]
  $rtfLines.Add("{\rtf1\ansi\deff0{\fonttbl{\f0 Segoe UI;}}\fs18")
  foreach ($line in $lines) {
    $escaped = $line.Replace("\", "\\").Replace("{", "\{").Replace("}", "\}")
    $rtfLines.Add("$escaped\par")
  }
  $rtfLines.Add("}")
  [System.IO.File]::WriteAllLines($licenseRtf, $rtfLines, [System.Text.Encoding]::ASCII)
}

Write-Host "Generated MSI branding assets: msi-banner.bmp, msi-dialog.bmp, license.rtf"
