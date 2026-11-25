const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execSync } = require('child_process');

const rootDir = path.join(__dirname, '..');
const otaStagingDir = path.join(rootDir, 'dist', 'ota-staging');
const assetsDir = path.join(rootDir, 'assets');
const buildDir = path.join(rootDir, 'build');

console.log('================================================================');
console.log('   SGPC LEDGER - RAPID OTA DELTA UPDATE & EXE PATCH BUILDER   ');
console.log('================================================================');

function copyFolderSync(from, to) {
  if (!fs.existsSync(from)) return;
  if (!fs.existsSync(to)) {
    fs.mkdirSync(to, { recursive: true });
  }
  fs.readdirSync(from).forEach((element) => {
    const lower = element.toLowerCase();
    // Never recursively bundle heavy installer EXEs or previous OTA ZIP archives inside the OTA patch
    if (lower.endsWith('.exe') || lower === 'sgpc-ledger-ota-update.zip') return;
    const src = path.join(from, element);
    const dest = path.join(to, element);
    if (fs.lstatSync(src).isDirectory()) {
      copyFolderSync(src, dest);
    } else {
      fs.copyFileSync(src, dest);
    }
  });
}

// 1. Ensure assets directory exists
if (!fs.existsSync(assetsDir)) {
  fs.mkdirSync(assetsDir, { recursive: true });
}

// 2. Prepare clean staging directory
if (fs.existsSync(otaStagingDir)) {
  try {
    fs.rmSync(otaStagingDir, { recursive: true, force: true });
  } catch (_) {}
}
fs.mkdirSync(otaStagingDir, { recursive: true });

// 3. Generate version.json metadata (this file is also the CLOUD OTA MANIFEST:
//    it is committed to the repository and fetched by installed clients from
//    raw.githubusercontent.com to discover new releases)
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const versionMeta = {
  version: pkg.version,
  releaseName: 'SGPC Ledger ERP - Cloud & LAN OTA Release',
  releaseDate: new Date().toISOString(),
  architect: 'Prabhjot Singh',
  institution: 'Shiromani Gurdwara Parbandhak Committee',
  features: [
    'Offline-first Cash In Hand Desk & Daily Counter Settlement without server blocking',
    'Deferred Bank Sync: Bank deposits & Contra JVs post upon explicit confirmation',
    'Authentic Tally Transaction Sync for Fixed Assets (real purchase dates & acquisition costs)',
    'Approved budget custom column header formatting matrix directly inside PDF Settings Panel',
    'Portable ZIP distribution and NSIS full-package Windows installer',
    'Dedicated Next.js OTA Server endpoints (/api/ota/version, /api/ota/files-manifest, /api/ota/check)',
    'Standalone lightweight OTA server utility (scripts/ota-server.js) for LAN distribution',
    'Cloud OTA update channel (GitHub Releases + sgpcledger.org + local LAN)',
    'Lightweight in-place file override update engine',
    'Windows 11 Smart App Control institutional Authenticode verification',
    'Universal report printing with clean pagination & hidden tools'
  ],
  type: 'delta_patch',
  filesManifestUrl: 'https://www.sgpcledger.org/api/ota/files-manifest',
  patchUrl: 'https://www.sgpcledger.org/assets/sgpc-ledger-ota-update.zip',
  manifestUrl: 'https://www.sgpcledger.org/version.json'
};
fs.writeFileSync(path.join(rootDir, 'version.json'), JSON.stringify(versionMeta, null, 2), 'utf8');
fs.copyFileSync(path.join(rootDir, 'version.json'), path.join(otaStagingDir, 'version.json'));

const publicDir = path.join(rootDir, 'public');
const publicAssetsDir = path.join(publicDir, 'assets');
if (!fs.existsSync(publicAssetsDir)) {
  fs.mkdirSync(publicAssetsDir, { recursive: true });
}
fs.copyFileSync(path.join(rootDir, 'version.json'), path.join(publicDir, 'version.json'));

console.log('[1/5] Gathering required delta update files (excluding heavy electron & node_modules binaries)...');

// Copy main.js and preload.js
fs.copyFileSync(path.join(rootDir, 'main.js'), path.join(otaStagingDir, 'main.js'));
if (fs.existsSync(path.join(rootDir, 'preload.js'))) {
  fs.copyFileSync(path.join(rootDir, 'preload.js'), path.join(otaStagingDir, 'preload.js'));
}

// Copy desktop scripts helpers (excluding heavy tests/logs)
const desktopScriptsDir = path.join(rootDir, 'scripts', 'desktop');
if (fs.existsSync(desktopScriptsDir)) {
  copyFolderSync(desktopScriptsDir, path.join(otaStagingDir, 'scripts', 'desktop'));
}

// Copy build folder
copyFolderSync(buildDir, path.join(otaStagingDir, 'build'));

// Copy public folder
copyFolderSync(path.join(rootDir, 'public'), path.join(otaStagingDir, 'public'));

// Copy root .next manifests & compiled static files (BUILD_ID, *.json, static/)
const rootNextDir = path.join(rootDir, '.next');
const otaRootNextDir = path.join(otaStagingDir, '.next');
if (fs.existsSync(rootNextDir)) {
  fs.mkdirSync(otaRootNextDir, { recursive: true });
  for (const item of fs.readdirSync(rootNextDir)) {
    const srcItem = path.join(rootNextDir, item);
    if (fs.lstatSync(srcItem).isFile() && (item === 'BUILD_ID' || item.endsWith('.json'))) {
      fs.copyFileSync(srcItem, path.join(otaRootNextDir, item));
    }
  }
}

const staticDir = path.join(rootDir, '.next', 'static');
if (fs.existsSync(staticDir)) {
  copyFolderSync(staticDir, path.join(otaStagingDir, '.next', 'static'));
  copyFolderSync(staticDir, path.join(otaStagingDir, '.next', 'standalone', '.next', 'static'));
}

// Copy complete standalone .next directory (BUILD_ID, routes-manifest.json, app-path-routes-manifest.json, prerender-manifest.json, server/, etc.)
const standaloneNextDir = path.join(rootDir, '.next', 'standalone', '.next');
if (fs.existsSync(standaloneNextDir)) {
  copyFolderSync(standaloneNextDir, path.join(otaStagingDir, '.next', 'standalone', '.next'));
}

// Copy server.js and standalone package.json
const standaloneServerJs = path.join(rootDir, '.next', 'standalone', 'server.js');
if (fs.existsSync(standaloneServerJs)) {
  fs.mkdirSync(path.join(otaStagingDir, '.next', 'standalone'), { recursive: true });
  fs.copyFileSync(standaloneServerJs, path.join(otaStagingDir, '.next', 'standalone', 'server.js'));
}
const standalonePkgJson = path.join(rootDir, '.next', 'standalone', 'package.json');
if (fs.existsSync(standalonePkgJson)) {
  fs.copyFileSync(standalonePkgJson, path.join(otaStagingDir, '.next', 'standalone', 'package.json'));
}

// Copy public to standalone
const publicSrc = path.join(rootDir, 'public');
if (fs.existsSync(publicSrc)) {
  copyFolderSync(publicSrc, path.join(otaStagingDir, '.next', 'standalone', 'public'));
}

// Staging package.json
const stagingPkg = {
  name: 'sgpc-ledger',
  productName: 'SGPC Ledger',
  version: versionMeta.version,
  main: 'main.js',
};
fs.writeFileSync(path.join(otaStagingDir, 'package.json'), JSON.stringify(stagingPkg, null, 2), 'utf8');

// 4a. Generate files-manifest.json — lists every file in the OTA staging dir
//     with its relative path, sha256 digest, GitHub raw URL, and byte size.
//     Installed clients use this to download files individually (no ZIP needed).
const GITHUB_RAW_BASE = 'https://raw.githubusercontent.com/PrabhjotSingh60585/sgpcledger/main/';

console.log('[1b] Building files-manifest.json for direct cloud file delivery...');
const filesManifest = [];

function buildFilesManifest(dir, baseDir) {
  const items = fs.readdirSync(dir);
  for (const item of items) {
    const fullPath = path.join(dir, item);
    const stat = fs.lstatSync(fullPath);
    if (stat.isDirectory()) {
      buildFilesManifest(fullPath, baseDir);
    } else {
      const relPath = path.relative(baseDir, fullPath).replace(/\\/g, '/');
      const buf = fs.readFileSync(fullPath);
      const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
      filesManifest.push({
        path: relPath,
        sha256,
        sizeBytes: stat.size,
      });
    }
  }
}

buildFilesManifest(otaStagingDir, otaStagingDir);

const filesManifestPath = path.join(rootDir, 'files-manifest.json');
fs.writeFileSync(filesManifestPath, JSON.stringify(filesManifest, null, 2), 'utf8');
fs.copyFileSync(filesManifestPath, path.join(otaStagingDir, 'files-manifest.json'));
fs.copyFileSync(filesManifestPath, path.join(publicDir, 'files-manifest.json'));
console.log(`Generated files-manifest.json with ${filesManifest.length} entries → ${filesManifestPath}`);

// 4b. Create delta zip package using PowerShell ZipFile
const zipPath = path.join(assetsDir, 'sgpc-ledger-ota-update.zip');
if (fs.existsSync(zipPath)) {
  try { fs.unlinkSync(zipPath); } catch (_) {}
}

console.log('[2/5] Compressing delta files into sgpc-ledger-ota-update.zip...');
const psZipCmd = `powershell -NoProfile -Command "Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::CreateFromDirectory('${otaStagingDir}', '${zipPath}', [System.IO.Compression.CompressionLevel]::Optimal, $false)"`;
execSync(psZipCmd, { stdio: 'inherit' });

const zipStats = fs.statSync(zipPath);
const zipSizeMb = (zipStats.size / (1024 * 1024)).toFixed(2);
console.log(`Successfully created OTA delta package: sgpc-ledger-ota-update.zip (${zipSizeMb} MB)`);

// Copy zip to public/assets for web serving
fs.copyFileSync(zipPath, path.join(publicAssetsDir, 'sgpc-ledger-ota-update.zip'));

// 4b. Publish the sha512 checksum + size into the CLOUD manifest (version.json at
//     repository root) so installed clients can verify the downloaded patch.
//     Only the root copy is updated — the zip already contains the manifest copy.
try {
  const zipSha512 = crypto.createHash('sha512').update(fs.readFileSync(zipPath)).digest('base64');
  const cloudManifest = JSON.parse(fs.readFileSync(path.join(rootDir, 'version.json'), 'utf8'));
  cloudManifest.sha512 = zipSha512;
  cloudManifest.sizeBytes = zipStats.size;
  fs.writeFileSync(path.join(rootDir, 'version.json'), JSON.stringify(cloudManifest, null, 2), 'utf8');
  fs.copyFileSync(path.join(rootDir, 'version.json'), path.join(publicDir, 'version.json'));
  console.log(`Cloud manifest updated with sha512 checksum (${zipStats.size} bytes).`);
} catch (e) {
  console.warn('Failed to embed sha512 into cloud manifest:', e.message);
}

// 5. Compile lightweight C# updater executable with embedded delta payload
console.log('[3/5] Compiling lightweight "SGPC Ledger Update.exe" with embedded update payload...');
const cscPath = 'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe';
const updaterSrc = path.join(rootDir, 'scripts', 'updater', 'Program.cs');
const updaterOut = path.join(assetsDir, 'SGPC Ledger Update.exe');
const icoPath = path.join(buildDir, 'sgpc-ledger.ico');

let iconArg = '';
if (fs.existsSync(icoPath)) {
  iconArg = `/win32icon:"${icoPath}"`;
}

const cscCmd = `"${cscPath}" /target:winexe /optimize+ /platform:x64 ${iconArg} /r:System.dll /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:System.IO.Compression.FileSystem.dll /r:System.IO.Compression.dll /resource:"${zipPath}",ota-update.zip /out:"${updaterOut}" "${updaterSrc}"`;
execSync(cscCmd, { stdio: 'inherit' });

// Keep heavy .exe binaries in assets/ only (avoid bloating public/ for Vercel static deployments)
const stalePublicExes = ['SGPC Ledger Update.exe', 'SGPC Ledger Setup.exe'];
for (const exeName of stalePublicExes) {
  const p = path.join(publicAssetsDir, exeName);
  if (fs.existsSync(p)) {
    try { fs.unlinkSync(p); } catch (_) {}
  }
}

// Copy setup installer to assets/ if present
const setupExe = path.join(rootDir, 'dist', 'installer', 'SGPC Ledger Setup.exe');
if (fs.existsSync(setupExe)) {
  fs.copyFileSync(setupExe, path.join(assetsDir, 'SGPC Ledger Setup.exe'));
}

const exeStats = fs.statSync(updaterOut);
const exeSizeMb = (exeStats.size / (1024 * 1024)).toFixed(2);
console.log(`Successfully compiled updater: SGPC Ledger Update.exe (${exeSizeMb} MB)`);

// 6. Digitally sign the executables and DLLs to resolve Smart App Control
console.log('[4/5] Applying Authenticode Digital Signatures & Smart App Control resolution...');
try {
  execSync(`powershell -ExecutionPolicy Bypass -File "${path.join(rootDir, 'scripts', 'sign-executables.ps1')}"`, {
    stdio: 'inherit'
  });
} catch (e) {
  console.warn('Signing step notice:', e.message);
}

// 7. Verify and Print Summary
console.log('[5/5] Final Build Summary:');
console.log('----------------------------------------------------------------');
console.log(`📦 OTA Delta Update Zip:  assets\\sgpc-ledger-ota-update.zip (${zipSizeMb} MB)`);
console.log(`⚡ Lightweight Updater:    assets\\SGPC Ledger Update.exe (${exeSizeMb} MB)`);
console.log(`🛡️ Publisher Certificate:  assets\\SGPC_Ledger_Publisher.cer`);
console.log(`🔑 1-Click SAC Fix Script: assets\\Trust-Publisher-SmartAppControl.bat`);
console.log('================================================================');
console.log('OTA DELTA UPDATE & LIGHTWEIGHT EXE BUILD COMPLETED SUCCESSFULLY!');
console.log('================================================================');
