const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const rootDir = path.resolve(__dirname, '..', '..');
const buildDir = path.join(rootDir, 'build');

function escapeRtf(text) {
  return String(text)
    .replace(/\\/g, '\\\\')
    .replace(/\{/g, '\\{')
    .replace(/\}/g, '\\}')
    .replace(/[^\x00-\x7F]/g, (ch) => {
      const code = ch.charCodeAt(0);
      return `\\u${code}?`;
    });
}

function generateLicenseRtf() {
  const txtPath = path.join(buildDir, 'license.txt');
  const rtfPath = path.join(buildDir, 'license.rtf');
  const raw = fs.existsSync(txtPath)
    ? fs.readFileSync(txtPath, 'utf8')
    : 'SGPC Ledger Desktop 6.0 End User License Agreement.';

  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const rtfLines = [
    '{\\rtf1\\ansi\\ansicpg1252\\deff0\\nouicompat',
    '{\\fonttbl{\\f0\\fswiss\\fcharset0 Segoe UI;}{\\f1\\fswiss\\fcharset0 Arial;}}',
    '{\\colortbl ;\\red10\\green29\\blue55;\\red180\\green132\\blue28;\\red30\\green41\\blue59;\\red71\\green85\\blue105;}',
    '\\viewkind4\\uc1\\pard\\sa120\\sl252\\slmult1\\f0\\fs19\\cf1\\b SGPC LEDGER DESKTOP — END USER LICENSE AGREEMENT\\b0\\par',
    '\\pard\\sa140\\f0\\fs17\\cf2\\b Verified Publisher: Prabhjot Singh \\bullet{} Institutional Suite: SGPC Ledger ERP (.msi)\\b0\\par',
  ];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || /^=+$/.test(trimmed) || /^-+$/.test(trimmed)) {
      continue;
    }
    if (/^\d+\.\s+[A-Z0-9 &/-]+$/.test(trimmed)) {
      rtfLines.push(`\\pard\\sb140\\sa60\\f0\\fs18\\cf1\\b ${escapeRtf(trimmed)}\\b0\\par`);
      continue;
    }
    if (trimmed.startsWith('IMPORTANT') || trimmed.startsWith('SGPC LEDGER')) {
      rtfLines.push(`\\pard\\sa80\\f0\\fs17\\cf1\\b ${escapeRtf(trimmed)}\\b0\\par`);
      continue;
    }
    rtfLines.push(`\\pard\\sa60\\f0\\fs17\\cf3 ${escapeRtf(trimmed)}\\par`);
  }

  rtfLines.push('}');
  fs.writeFileSync(rtfPath, rtfLines.join('\r\n'), 'utf8');
  return rtfPath;
}

function generateWixBitmaps() {
  const logoCandidates = [
    path.join(buildDir, 'sgpc-desktop-crest-2025.png'),
    path.join(buildDir, 'sgpc-ledger.png'),
  ];
  const logoPath = logoCandidates.find((p) => fs.existsSync(p));
  if (!logoPath) {
    throw new Error('No source PNG logo found in build/ for WiX bitmaps.');
  }

  const bannerPath = path.join(buildDir, 'wix-banner.bmp');
  const dialogPath = path.join(buildDir, 'wix-dialog.bmp');

  const psScript = `
Add-Type -AssemblyName System.Drawing
$logo = [System.Drawing.Image]::FromFile('${logoPath.replace(/'/g, "''")}')

# 1. WiX Top Banner Bitmap (exact 493x58, 24bpp RGB)
$bannerW = 493
$bannerH = 58
$bannerBmp = New-Object System.Drawing.Bitmap($bannerW, $bannerH, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
$gb = [System.Drawing.Graphics]::FromImage($bannerBmp)
$gb.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$gb.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$gb.Clear([System.Drawing.Color]::White)

$navyAccent = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(10, 29, 55))
$goldAccent = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(212, 168, 67))
$gb.FillRectangle($navyAccent, 0, $bannerH - 3, $bannerW, 1)
$gb.FillRectangle($goldAccent, 0, $bannerH - 2, $bannerW, 2)

# Place crisp SGPC logo crest on top-right corner clear of WiX title text
$gb.DrawImage($logo, 439, 5, 44, 44)
$gb.Dispose()
$navyAccent.Dispose()
$goldAccent.Dispose()
$bannerBmp.Save('${bannerPath.replace(/'/g, "''")}', [System.Drawing.Imaging.ImageFormat]::Bmp)
$bannerBmp.Dispose()

# 2. WiX Welcome/Finish/Uninstall Dialog Bitmap (exact 493x312, 24bpp RGB)
$dlgW = 493
$dlgH = 312
$panelW = 160
$dlgBmp = New-Object System.Drawing.Bitmap($dlgW, $dlgH, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
$gd = [System.Drawing.Graphics]::FromImage($dlgBmp)
$gd.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$gd.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$gd.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit
$gd.Clear([System.Drawing.Color]::White)

$panelRect = New-Object System.Drawing.Rectangle(0, 0, $panelW, $dlgH)
$gradBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
  $panelRect,
  [System.Drawing.Color]::FromArgb(6, 19, 37),
  [System.Drawing.Color]::FromArgb(14, 41, 75),
  [System.Drawing.Drawing2D.LinearGradientMode]::Vertical
)
$gd.FillRectangle($gradBrush, $panelRect)

$goldBar = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(212, 168, 67))
$gd.FillRectangle($goldBar, $panelW, 0, 3, $dlgH)

# Crest halo & logo
$haloBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(24, 212, 168, 67))
$gd.FillEllipse($haloBrush, 24, 22, 112, 112)
$haloPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(212, 168, 67), 1.5)
$gd.DrawEllipse($haloPen, 24, 22, 112, 112)
$gd.DrawImage($logo, 32, 30, 96, 96)

# Institutional branding & Verified Publisher label on left panel
$sf = New-Object System.Drawing.StringFormat
$sf.Alignment = [System.Drawing.StringAlignment]::Center

$fontTitle = New-Object System.Drawing.Font('Segoe UI', 10.5, [System.Drawing.FontStyle]::Bold)
$fontSub = New-Object System.Drawing.Font('Segoe UI', 8, [System.Drawing.FontStyle]::Bold)
$fontMuted = New-Object System.Drawing.Font('Segoe UI', 7.2, [System.Drawing.FontStyle]::Regular)
$fontPub = New-Object System.Drawing.Font('Segoe UI', 8.8, [System.Drawing.FontStyle]::Bold)
$fontMsi = New-Object System.Drawing.Font('Segoe UI', 7.2, [System.Drawing.FontStyle]::Bold)

$goldBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(248, 210, 106))
$whiteBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
$slateBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(148, 163, 184))

$gd.DrawString('SGPC LEDGER', $fontTitle, $goldBrush, (New-Object System.Drawing.RectangleF(4, 150, 152, 22)), $sf)
$gd.DrawString('DESKTOP ERP', $fontSub, $whiteBrush, (New-Object System.Drawing.RectangleF(4, 171, 152, 18)), $sf)

$rulePen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(95, 212, 168, 67), 1)
$gd.DrawLine($rulePen, 28, 198, 132, 198)

$gd.DrawString('Verified Publisher', $fontMuted, $slateBrush, (New-Object System.Drawing.RectangleF(4, 210, 152, 16)), $sf)
$gd.DrawString('Prabhjot Singh', $fontPub, $whiteBrush, (New-Object System.Drawing.RectangleF(4, 226, 152, 20)), $sf)
$gd.DrawString('Native Windows Installer', $fontMsi, $goldBrush, (New-Object System.Drawing.RectangleF(4, 272, 152, 18)), $sf)

$gd.Dispose()
$gradBrush.Dispose()
$goldBar.Dispose()
$haloBrush.Dispose()
$haloPen.Dispose()
$rulePen.Dispose()
$goldBrush.Dispose()
$whiteBrush.Dispose()
$slateBrush.Dispose()
$fontTitle.Dispose()
$fontSub.Dispose()
$fontMuted.Dispose()
$fontPub.Dispose()
$fontMsi.Dispose()
$sf.Dispose()

$dlgBmp.Save('${dialogPath.replace(/'/g, "''")}', [System.Drawing.Imaging.ImageFormat]::Bmp)
$dlgBmp.Dispose()
$logo.Dispose()
Write-Output 'WIX_BITMAPS_OK'
`;

  execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psScript], {
    stdio: 'inherit',
  });

  return { bannerPath, dialogPath };
}

function generateShortcutIco() {
  const crestPath = path.join(buildDir, 'sgpc-desktop-crest-2025.png');
  const icoPath = path.join(buildDir, 'sgpc-ledger.ico');
  const pngOutPath = path.join(buildDir, 'sgpc-ledger.png');
  if (!fs.existsSync(crestPath)) return icoPath;

  const psIco = `
Add-Type -AssemblyName System.Drawing
$src = [System.Drawing.Image]::FromFile('${crestPath.replace(/'/g, "''")}')
$sizes = @(16, 24, 32, 48, 64, 128, 256)
$pngStreams = @()
foreach ($sz in $sizes) {
  $bmp = New-Object System.Drawing.Bitmap($sz, $sz, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.Clear([System.Drawing.Color]::Transparent)
  $g.DrawImage($src, 0, 0, $sz, $sz)
  $g.Dispose()
  $ms = New-Object System.IO.MemoryStream
  $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
  if ($sz -eq 256) {
    $bmp.Save('${pngOutPath.replace(/'/g, "''")}', [System.Drawing.Imaging.ImageFormat]::Png)
  }
  $bmp.Dispose()
  $pngStreams += ,($ms.ToArray())
  $ms.Dispose()
}
$src.Dispose()

$out = New-Object System.IO.MemoryStream
$bw = New-Object System.IO.BinaryWriter($out)
$bw.Write([UInt16]0) # Reserved
$bw.Write([UInt16]1) # Type: ICO
$bw.Write([UInt16]$sizes.Count)
$offset = 6 + (16 * $sizes.Count)
for ($i = 0; $i -lt $sizes.Count; $i++) {
  $sz = $sizes[$i]
  $data = $pngStreams[$i]
  $dim = if ($sz -eq 256) { [byte]0 } else { [byte]$sz }
  $bw.Write($dim)
  $bw.Write($dim)
  $bw.Write([byte]0)
  $bw.Write([byte]0)
  $bw.Write([UInt16]1)
  $bw.Write([UInt16]32)
  $bw.Write([UInt32]$data.Length)
  $bw.Write([UInt32]$offset)
  $offset += $data.Length
}
for ($i = 0; $i -lt $sizes.Count; $i++) {
  $bw.Write($pngStreams[$i])
}
$bw.Flush()
[System.IO.File]::WriteAllBytes('${icoPath.replace(/'/g, "''")}', $out.ToArray())
$bw.Dispose()
$out.Dispose()
Write-Output 'SHORTCUT_ICO_OK'
`;

  execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psIco], {
    stdio: 'inherit',
  });
  return icoPath;
}

function prepareMsiAssets() {
  const licenseRtf = generateLicenseRtf();
  const icoPath = generateShortcutIco();
  const { bannerPath, dialogPath } = generateWixBitmaps();
  return { licenseRtf, icoPath, bannerPath, dialogPath };
}

if (require.main === module) {
  const result = prepareMsiAssets();
  console.log('Prepared MSI UI assets:', result);
}

module.exports = { prepareMsiAssets, generateLicenseRtf, generateWixBitmaps };
