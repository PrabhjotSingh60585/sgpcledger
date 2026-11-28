#!/usr/bin/env node
/**
 * SGPC Ledger Desktop 3.2 — Concept C Logo & Multi-Resolution Asset Generator
 *
 * Generates original Navy & Gold Digital Accounting Ledger vector SVGs,
 * light/dark/monochrome variants, transparent PNGs (16px to 1024px),
 * monochrome system tray icons, and multi-resolution Windows .ico files.
 *
 * Preserves public website assets (public/sgpc-3d-logo.png, public/favicon.ico).
 */

const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const rootDir = path.join(__dirname, '..');
const buildDir = path.join(rootDir, 'build');
const buildIconsDir = path.join(buildDir, 'icons');
const publicDir = path.join(rootDir, 'public');
const publicIconsDir = path.join(publicDir, 'icons');

for (const dir of [buildDir, buildIconsDir, publicIconsDir]) {
  fs.mkdirSync(dir, { recursive: true });
}

/**
 * Concept C — Original Digital Accounting Ledger SVG
 * Deep Navy (#0A1D37 / #102D50) + Institutional Gold (#D4A843 / #F5C34B)
 * Built on a bold 512x512 grid so lines stay crisp down to 16x16.
 */
function buildMasterSvg({ variant = 'master' } = {}) {
  if (variant === 'tray') {
    // High-contrast simplified monochrome ledger + growth bars for Windows system tray
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <rect x="64" y="48" width="384" height="416" rx="64" stroke="#FFFFFF" stroke-width="40" fill="none"/>
  <path d="M156 48V464" stroke="#FFFFFF" stroke-width="34" stroke-linecap="round"/>
  <rect x="212" y="296" width="44" height="104" rx="10" fill="#FFFFFF"/>
  <rect x="284" y="232" width="44" height="168" rx="10" fill="#FFFFFF"/>
  <rect x="356" y="164" width="44" height="236" rx="10" fill="#FFFFFF"/>
  <path d="M214 216L294 156L378 104" stroke="#FFFFFF" stroke-width="28" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="382" cy="102" r="24" fill="#FFFFFF"/>
</svg>`;
  }

  const isLight = variant === 'light';
  const shieldFillStart = isLight ? '#FFFFFF' : '#13345D';
  const shieldFillEnd = isLight ? '#EEF3F9' : '#08172C';
  const spineBg = isLight ? '#102D50' : '#0B203B';
  const lineColor = isLight ? '#1E4678' : '#E2E8F0';
  const borderStroke = isLight ? '#102D50' : 'url(#goldGrad)';
  const innerStroke = isLight ? '#D4A843' : 'rgba(212, 168, 67, 0.38)';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <defs>
    <linearGradient id="navyBg" x1="48" y1="32" x2="464" y2="480" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${shieldFillStart}"/>
      <stop offset="100%" stop-color="${shieldFillEnd}"/>
    </linearGradient>
    <linearGradient id="goldGrad" x1="80" y1="64" x2="432" y2="448" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#F8D26A"/>
      <stop offset="50%" stop-color="#D4A843"/>
      <stop offset="100%" stop-color="#B3831E"/>
    </linearGradient>
    <linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FBE08C"/>
      <stop offset="100%" stop-color="#C89226"/>
    </linearGradient>
    <linearGradient id="cyanPulse" x1="190" y1="220" x2="404" y2="112" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#38BDF8"/>
      <stop offset="100%" stop-color="#F8D26A"/>
    </linearGradient>
  </defs>

  <!-- Outer Digital Ledger Chassis -->
  <rect x="36" y="36" width="440" height="440" rx="96" fill="url(#navyBg)" stroke="${borderStroke}" stroke-width="20"/>
  <!-- Inner Precision Rule -->
  <rect x="64" y="64" width="384" height="384" rx="72" stroke="${innerStroke}" stroke-width="4"/>

  <!-- Left Ledger Spine Binding -->
  <path d="M128 66H156V446H128C93 446 66 419 66 384V128C66 93 93 66 128 66Z" fill="${spineBg}"/>
  <line x1="156" y1="68" x2="156" y2="444" stroke="url(#goldGrad)" stroke-width="8"/>

  <!-- Binding Clasps -->
  <rect x="86" y="136" width="50" height="22" rx="11" fill="url(#goldGrad)"/>
  <rect x="86" y="245" width="50" height="22" rx="11" fill="url(#goldGrad)"/>
  <rect x="86" y="354" width="50" height="22" rx="11" fill="url(#goldGrad)"/>

  <!-- Accounting Ledger Header Rule -->
  <rect x="192" y="116" width="132" height="16" rx="8" fill="${lineColor}" fill-opacity="0.88"/>
  <rect x="192" y="152" width="92" height="12" rx="6" fill="${lineColor}" fill-opacity="0.45"/>

  <!-- Subtle Horizontal Accounting Ruled Lines -->
  <line x1="192" y1="208" x2="412" y2="208" stroke="${lineColor}" stroke-opacity="0.16" stroke-width="4" stroke-linecap="round"/>
  <line x1="192" y1="264" x2="412" y2="264" stroke="${lineColor}" stroke-opacity="0.16" stroke-width="4" stroke-linecap="round"/>
  <line x1="192" y1="320" x2="412" y2="320" stroke="${lineColor}" stroke-opacity="0.16" stroke-width="4" stroke-linecap="round"/>
  <line x1="192" y1="388" x2="412" y2="388" stroke="url(#goldGrad)" stroke-opacity="0.85" stroke-width="6" stroke-linecap="round"/>

  <!-- Financial Ledger Growth Bars -->
  <rect x="200" y="294" width="44" height="84" rx="10" fill="url(#barGrad)" fill-opacity="0.85"/>
  <rect x="272" y="240" width="44" height="138" rx="10" fill="url(#barGrad)" fill-opacity="0.95"/>
  <rect x="344" y="178" width="44" height="200" rx="10" fill="url(#goldGrad)"/>

  <!-- Digital Connectivity & Trend Arc -->
  <path d="M214 236L294 176L382 118" stroke="url(#cyanPulse)" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="214" cy="236" r="13" fill="#38BDF8" stroke="#08172C" stroke-width="5"/>
  <circle cx="294" cy="176" r="13" fill="#F8D26A" stroke="#08172C" stroke-width="5"/>
  <circle cx="386" cy="116" r="22" fill="#F8D26A" stroke="#08172C" stroke-width="7"/>
</svg>`;
}

/**
 * Compact geometric mark optimized specifically for 16x16 and 24x24 pixels
 * so small taskbar/shortcut icons remain razor sharp at 100%-200% Windows DPI.
 */
function buildSmallPixelCrispSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <rect x="4" y="4" width="56" height="56" rx="13" fill="#0B2240" stroke="#E5B74C" stroke-width="4"/>
  <line x1="19" y1="8" x2="19" y2="56" stroke="#E5B74C" stroke-width="3.5"/>
  <rect x="10" y="17" width="6" height="4" rx="2" fill="#E5B74C"/>
  <rect x="10" y="30" width="6" height="4" rx="2" fill="#E5B74C"/>
  <rect x="10" y="43" width="6" height="4" rx="2" fill="#E5B74C"/>
  <rect x="25" y="37" width="7" height="13" rx="1.5" fill="#D4A843"/>
  <rect x="35" y="29" width="7" height="21" rx="1.5" fill="#E5B74C"/>
  <rect x="45" y="21" width="7" height="29" rx="1.5" fill="#F8D26A"/>
  <path d="M27 28L38 20L49 13" stroke="#38BDF8" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="49" cy="13" r="3.5" fill="#F8D26A"/>
</svg>`;
}

/**
 * Packs PNG buffers into a multi-resolution Windows .ico file.
 * Uses classic 32-bit BGRA BMP DIB entries for sizes <= 64px (universal compatibility
 * with csc.exe, System.Drawing.Icon, NSIS, and Windows shell) and PNG entry for 256px.
 */
async function buildIcoFromPngs(entries) {
  // entries: Array<{ size: number, pngBuffer: Buffer }>
  const count = entries.length;
  const headerSize = 6;
  const dirEntrySize = 16;
  const dataParts = [];

  for (const entry of entries) {
    if (entry.size >= 256) {
      // Standard PNG-compressed icon payload for 256x256
      dataParts.push({ size: entry.size, buf: entry.pngBuffer });
    } else {
      // Extract raw RGBA pixels via sharp and encode BMP DIB + 1-bit AND mask
      const { data: rgba } = await sharp(entry.pngBuffer)
        .ensureAlpha()
        .resize(entry.size, entry.size)
        .raw()
        .toBuffer({ resolveWithObject: true });

      const w = entry.size;
      const h = entry.size;
      const bmpHeaderSize = 40;
      const xorSize = w * h * 4;
      const andRowBytes = Math.ceil(w / 32) * 4;
      const andSize = andRowBytes * h;
      const dib = Buffer.alloc(bmpHeaderSize + xorSize + andSize, 0);

      dib.writeUInt32LE(bmpHeaderSize, 0);
      dib.writeInt32LE(w, 4);
      dib.writeInt32LE(h * 2, 8); // Combined XOR + AND height
      dib.writeUInt16LE(1, 12); // Planes
      dib.writeUInt16LE(32, 14); // 32 bpp BGRA
      dib.writeUInt32LE(0, 16); // BI_RGB
      dib.writeUInt32LE(xorSize + andSize, 20);

      // Write bottom-up BGRA rows
      let offset = bmpHeaderSize;
      for (let y = h - 1; y >= 0; y--) {
        for (let x = 0; x < w; x++) {
          const srcIdx = (y * w + x) * 4;
          dib[offset++] = rgba[srcIdx + 2]; // B
          dib[offset++] = rgba[srcIdx + 1]; // G
          dib[offset++] = rgba[srcIdx + 0]; // R
          dib[offset++] = rgba[srcIdx + 3]; // A
        }
      }

      // Write bottom-up 1-bit AND mask (alpha === 0 => transparent bit = 1)
      const maskStart = bmpHeaderSize + xorSize;
      for (let y = h - 1; y >= 0; y--) {
        const rowOffset = maskStart + (h - 1 - y) * andRowBytes;
        for (let x = 0; x < w; x++) {
          const alpha = rgba[(y * w + x) * 4 + 3];
          if (alpha < 128) {
            const byteIdx = rowOffset + Math.floor(x / 8);
            const bitMask = 1 << (7 - (x % 8));
            dib[byteIdx] |= bitMask;
          }
        }
      }

      dataParts.push({ size: entry.size, buf: dib });
    }
  }

  const totalHeader = headerSize + count * dirEntrySize;
  const header = Buffer.alloc(totalHeader, 0);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Type 1 = ICO
  header.writeUInt16LE(count, 4);

  let currentOffset = totalHeader;
  for (let i = 0; i < count; i++) {
    const part = dataParts[i];
    const entryOffset = headerSize + i * dirEntrySize;
    header.writeUInt8(part.size >= 256 ? 0 : part.size, entryOffset + 0); // Width (0 = 256)
    header.writeUInt8(part.size >= 256 ? 0 : part.size, entryOffset + 1); // Height
    header.writeUInt8(0, entryOffset + 2); // Color palette
    header.writeUInt8(0, entryOffset + 3); // Reserved
    header.writeUInt16LE(1, entryOffset + 4); // Color planes
    header.writeUInt16LE(32, entryOffset + 6); // Bits per pixel
    header.writeUInt32LE(part.buf.length, entryOffset + 8);
    header.writeUInt32LE(currentOffset, entryOffset + 12);
    currentOffset += part.buf.length;
  }

  return Buffer.concat([header, ...dataParts.map((p) => p.buf)]);
}

async function main() {
  const masterSvg = buildMasterSvg({ variant: 'master' });
  const lightSvg = buildMasterSvg({ variant: 'light' });
  const darkSvg = buildMasterSvg({ variant: 'dark' });
  const traySvg = buildMasterSvg({ variant: 'tray' });
  const smallSvg = buildSmallPixelCrispSvg();

  // Save vector SVGs
  fs.writeFileSync(path.join(buildDir, 'sgpc-ledger-logo.svg'), masterSvg, 'utf8');
  fs.writeFileSync(path.join(buildIconsDir, 'sgpc-ledger-master.svg'), masterSvg, 'utf8');
  fs.writeFileSync(path.join(buildIconsDir, 'sgpc-ledger-light.svg'), lightSvg, 'utf8');
  fs.writeFileSync(path.join(buildIconsDir, 'sgpc-ledger-dark.svg'), darkSvg, 'utf8');
  fs.writeFileSync(path.join(buildIconsDir, 'sgpc-tray-mono.svg'), traySvg, 'utf8');

  fs.writeFileSync(path.join(publicDir, 'sgpc-desktop-logo.svg'), masterSvg, 'utf8');
  fs.writeFileSync(path.join(publicIconsDir, 'sgpc-desktop-light.svg'), lightSvg, 'utf8');
  fs.writeFileSync(path.join(publicIconsDir, 'sgpc-desktop-dark.svg'), darkSvg, 'utf8');
  fs.writeFileSync(path.join(publicIconsDir, 'sgpc-tray-mono.svg'), traySvg, 'utf8');

  const sizes = [16, 24, 32, 48, 64, 128, 256, 512, 1024];
  const icoEntries = [];

  for (const size of sizes) {
    const svgSrc = size <= 24 ? smallSvg : masterSvg;
    const pngBuffer = await sharp(Buffer.from(svgSrc))
      .resize(size, size)
      .png({ compressionLevel: 9 })
      .toBuffer();

    const outPath = path.join(buildIconsDir, `icon-${size}x${size}.png`);
    fs.writeFileSync(outPath, pngBuffer);

    if ([64, 128, 256, 512].includes(size)) {
      fs.writeFileSync(path.join(publicIconsDir, `desktop-${size}x${size}.png`), pngBuffer);
    }

    if ([16, 24, 32, 48, 64, 256].includes(size)) {
      icoEntries.push({ size, pngBuffer });
    }
  }

  // Light and dark PNG variants (256 & 512)
  for (const [name, svg] of [
    ['light', lightSvg],
    ['dark', darkSvg],
  ]) {
    for (const sz of [128, 256, 512]) {
      const buf = await sharp(Buffer.from(svg)).resize(sz, sz).png({ compressionLevel: 9 }).toBuffer();
      fs.writeFileSync(path.join(buildIconsDir, `icon-${name}-${sz}x${sz}.png`), buf);
      if (sz === 256) {
        fs.writeFileSync(path.join(publicIconsDir, `desktop-${name}-256.png`), buf);
      }
    }
  }

  // Monochrome System Tray PNGs & ICO
  const trayEntries = [];
  for (const sz of [16, 24, 32, 48]) {
    const trayPng = await sharp(Buffer.from(traySvg))
      .resize(sz, sz)
      .png({ compressionLevel: 9 })
      .toBuffer();
    fs.writeFileSync(path.join(buildIconsDir, `tray-${sz}x${sz}.png`), trayPng);
    if (sz === 32) {
      fs.writeFileSync(path.join(buildDir, 'tray-icon.png'), trayPng);
      fs.writeFileSync(path.join(publicIconsDir, 'tray-32x32.png'), trayPng);
    }
    trayEntries.push({ size: sz, pngBuffer: trayPng });
  }

  // Canonical Electron / NSIS icon PNG (512x512) + public desktop emblem
  fs.copyFileSync(path.join(buildIconsDir, 'icon-512x512.png'), path.join(buildDir, 'sgpc-ledger.png'));
  fs.copyFileSync(path.join(buildIconsDir, 'icon-512x512.png'), path.join(publicDir, 'sgpc-desktop-logo.png'));

  // Build Windows Multi-Resolution ICOs
  const mainIcoBuf = await buildIcoFromPngs(icoEntries);
  fs.writeFileSync(path.join(buildDir, 'sgpc-ledger.ico'), mainIcoBuf);

  const trayIcoBuf = await buildIcoFromPngs(trayEntries);
  fs.writeFileSync(path.join(buildDir, 'tray-icon.ico'), trayIcoBuf);

  console.log('Generated SGPC Ledger Desktop 3.2 Concept C Logo Assets:');
  console.log('  - Master SVG & variants: build/sgpc-ledger-logo.svg, build/icons/*.svg, public/sgpc-desktop-logo.svg');
  console.log('  - PNG resolutions: 16, 24, 32, 48, 64, 128, 256, 512, 1024 in build/icons/');
  console.log(`  - Multi-resolution ICO: build/sgpc-ledger.ico (${mainIcoBuf.length} bytes)`);
  console.log(`  - Monochrome Tray ICO/PNG: build/tray-icon.ico, build/tray-icon.png`);
}

main().catch((err) => {
  console.error('Failed to generate branding assets:', err);
  process.exit(1);
});
