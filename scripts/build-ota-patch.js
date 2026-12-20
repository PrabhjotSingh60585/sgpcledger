#!/usr/bin/env node

/**
 * SGPC LEDGER - OVER-THE-AIR (OTA) DELTA UPDATE & RAPID UPDATER BUILDER
 *
 * Generates ONLY:
 *   1. assets/sgpc-ledger-ota-update.zip
 *   2. assets/SGPC Ledger Update.exe (standalone rapid updater with embedded ZIP payload)
 *   3. version.json & public/version.json (with sha512 & byte size)
 *   4. files-manifest.json & public/files-manifest.json
 *
 * Does NOT build or copy the full NSIS installer (SGPC Ledger Setup.exe).
 * Run with --skip-next-build to reuse an existing standalone Next.js build.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync, execSync } = require('child_process');

const rootDir = path.join(__dirname, '..');
const assetsDir = path.join(rootDir, 'assets');
const otaStagingDir = path.join(rootDir, 'dist', 'ota-staging');
const buildDir = path.join(rootDir, 'build');
const publicDir = path.join(rootDir, 'public');
const publicAssetsDir = path.join(publicDir, 'assets');

const skipNextBuild = process.argv.includes('--skip-next-build');
const forceNextBuild = process.argv.includes('--build');
const skipSigning = process.argv.includes('--skip-signing');
const keepZipArtifact = !process.argv.includes('--no-zip-artifact');

console.log('=== SGPC LEDGER OTA DELTA PATCH & UPDATER BUILDER (NO INSTALLER) ===');

const PROTECTED_PATTERNS = new Set([
  'local_biometric_db.json',
  '.env',
  '.env.local',
  '.env.production',
  'desktop-config.json',
]);

function copyFolderSync(from, to, options = {}) {
  const { skipDirs = [], skipAssetsFolder = false, stripDevFiles = false } = options;
  if (!fs.existsSync(from)) return;
  if (!fs.existsSync(to)) {
    fs.mkdirSync(to, { recursive: true });
  }
  fs.readdirSync(from).forEach((element) => {
    const lower = element.toLowerCase();
    // Never bundle installers, executables, OTA zips, local env secrets, or user biometric DBs
    if (lower.endsWith('.exe') || lower.endsWith('.zip') || lower.startsWith('.env.') || PROTECTED_PATTERNS.has(lower)) {
      return;
    }
    // Production Node runtime does not need source maps or bundled test suites.
    if (stripDevFiles && (
      lower.endsWith('.map') ||
      ['test', 'tests', '__tests__', '__mocks__', 'benchmark', 'benchmarks'].includes(lower)
    )) return;
    const src = path.join(from, element);
    const dest = path.join(to, element);
    const stat = fs.lstatSync(src);
    if (stat.isDirectory()) {
      if (skipAssetsFolder && lower === 'assets') return;
      if (skipDirs.includes(lower)) return;
      copyFolderSync(src, dest, options);
    } else {
      fs.copyFileSync(src, dest);
    }
  });
}

function getStandaloneSourceDir() {
  const directServer = path.join(rootDir, '.next', 'standalone', 'server.js');
  const nestedDir = path.join(rootDir, '.next', 'standalone', 'sgpcledger');
  const nestedServer = path.join(nestedDir, 'server.js');
  if (fs.existsSync(nestedServer) && !fs.existsSync(directServer)) {
    return nestedDir;
  }
  if (fs.existsSync(directServer)) {
    return path.join(rootDir, '.next', 'standalone');
  }
  return null;
}

// 0. Ensure a standalone Next.js build exists (never built with VERCEL=1)
let standaloneSrcDir = getStandaloneSourceDir();
if (forceNextBuild || (!standaloneSrcDir && !skipNextBuild)) {
  console.log('[0/5] Running clean standalone Next.js production build (VERCEL unset)...');
  const cleanEnv = { ...process.env, NODE_OPTIONS: '--max-old-space-size=6144' };
  delete cleanEnv.VERCEL;
  delete cleanEnv.VERCEL_ENV;
  execSync('node scripts/patch-firestore-assert.js', { cwd: rootDir, stdio: 'inherit', env: cleanEnv });
  execSync('node node_modules/next/dist/bin/next build', { cwd: rootDir, stdio: 'inherit', env: cleanEnv });
  execSync('node scripts/copy-assets.js', { cwd: rootDir, stdio: 'inherit', env: cleanEnv });
  standaloneSrcDir = getStandaloneSourceDir();
}

if (!standaloneSrcDir || !fs.existsSync(path.join(standaloneSrcDir, 'server.js'))) {
  console.error('ERROR: Standalone Next.js build (.next/standalone/server.js) was not found.');
  console.error('Run a non-Vercel Next.js build first (e.g. `node node_modules/next/dist/bin/next build`) without --skip-next-build.');
  process.exit(1);
}

const staticDir = path.join(rootDir, '.next', 'static');
if (!fs.existsSync(staticDir)) {
  console.error('ERROR: .next/static directory was not found. Cannot produce complete OTA update.');
  process.exit(1);
}

// 1. Ensure assets and clean staging directory
if (!fs.existsSync(assetsDir)) {
  fs.mkdirSync(assetsDir, { recursive: true });
}
if (!fs.existsSync(publicAssetsDir)) {
  fs.mkdirSync(publicAssetsDir, { recursive: true });
}

if (fs.existsSync(otaStagingDir)) {
  try {
    fs.rmSync(otaStagingDir, { recursive: true, force: true });
  } catch (_) { }
}
fs.mkdirSync(otaStagingDir, { recursive: true });

// 2. Generate version.json metadata (Cloud OTA & desktop release manifest)
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const releaseIdentity = JSON.parse(fs.readFileSync(path.join(rootDir, 'config', 'release-identity.json'), 'utf8'));
const versionMeta = {
  version: releaseIdentity.version || pkg.version,
  buildNumber: releaseIdentity.buildNumber,
  releaseName: `${releaseIdentity.productName || 'SGPC Ledger'} Desktop ${releaseIdentity.version || pkg.version}`,
  releaseDate: new Date().toISOString(),
  architect: 'Prabhjot Singh',
  credit: 'Developed by Prabhjot Singh',
  institution: 'Shiromani Gurdwara Parbandhak Committee',
  features: [
    'Workbook editing, XLSX and CSV export, native Excel and optional Google Sheets connection',
    'Permission-scoped Gateway record search and institutional dashboard date filters',
    'Shift-based automatic half-day attendance and manual employee codes in salary data',
    'Service contract end dates in salary and attendance sheets',
    'Portrait and landscape orientation for salary PDF previews',
    'Salary PDF export uses font fallback by cell text to preserve English labels and Punjabi names',
    'Tally Import & Sync dedicated slide with its own sidebar entry and TIS Gateway command',
    'Accounting Integration restored as its own slide, separate from the Tally workbench',
    'Module shortcuts strip with Help (F1), New (Ctrl+N) and Edit (Alt+E) header actions',
    'Dashboard pie charts for the financial overview',
    'Administrator feature catalogue footer across the dashboard',

    'Since 2025 crest for the main Windows app icon',
    'Automatic fullscreen for the launcher, login and desktop workspace',
    'Configurable default save folder and direct printing',
    '6-Scene Cinematic Startup Animation driven by real initialization progress',
    'Desktop Portal Launcher for six institutional portals',
    'One desktop command header and a single desktop sign-in launcher',
    'Keyboard navigation codes for registered slides, registers and reports',
    'Full-screen File Preview and permission-scoped Branch Dashboard charts',
    'Centralized Desktop Command Engine, animated Alt KeyGuide & full F1-F12 contextual actions',
    'SGPC Gateway 3.0 bilingual command search, recent/pinned commands, registers & reports',
    'Native Tally Live Sync 4.0 (127.0.0.1:9000) with idempotent posting & read-back verification',
    'Inventory 3.0 (18 registers), Transport 3.0 (13 registers), Budget 3.0 & Grant 3.0',
  ],
  type: 'updater_exe',
  filesManifestUrl: 'https://www.sgpcledger.org/api/ota/files-manifest',
  updaterUrl: 'https://www.sgpcledger.org/assets/SGPC%20Ledger%20Update.exe',
  patchUrl: 'https://www.sgpcledger.org/assets/SGPC%20Ledger%20Update.exe',
  manifestUrl: 'https://www.sgpcledger.org/version.json',
};

fs.writeFileSync(path.join(rootDir, 'version.json'), JSON.stringify(versionMeta, null, 2), 'utf8');
fs.copyFileSync(path.join(rootDir, 'version.json'), path.join(otaStagingDir, 'version.json'));
fs.copyFileSync(path.join(rootDir, 'version.json'), path.join(publicDir, 'version.json'));

console.log('[1/5] Gathering desktop runtime, Next.js standalone build, and feature assets...');

// Root runtime entrypoints & package.json (keeps Electron app.getVersion() synchronized)
fs.copyFileSync(path.join(rootDir, 'main.js'), path.join(otaStagingDir, 'main.js'));
if (fs.existsSync(path.join(rootDir, 'preload.js'))) {
  fs.copyFileSync(path.join(rootDir, 'preload.js'), path.join(otaStagingDir, 'preload.js'));
}
if (fs.existsSync(path.join(rootDir, 'splash-preload.js'))) {
  fs.copyFileSync(path.join(rootDir, 'splash-preload.js'), path.join(otaStagingDir, 'splash-preload.js'));
}
const cleanDesktopPkg = {
  name: 'sgpc-ledger',
  productName: 'SGPC Institutional Ledger ERP',
  version: pkg.version,
  description: pkg.description || 'SGPC Institutional Ledger ERP',
  author: pkg.author || 'Prabhjot Singh',
  main: 'main.js',
};
fs.writeFileSync(path.join(otaStagingDir, 'package.json'), JSON.stringify(cleanDesktopPkg, null, 2), 'utf8');

// Desktop & hardware integration scripts (biometric manager, WIA scanner, local bridges)
const scriptDirs = ['desktop', 'scanner'];
for (const sub of scriptDirs) {
  const srcSub = path.join(rootDir, 'scripts', sub);
  if (fs.existsSync(srcSub)) {
    copyFolderSync(srcSub, path.join(otaStagingDir, 'scripts', sub));
  }
}
const scriptFiles = [
  'start-prod.js',
  'patch-firestore-assert.js',
  'realtime-api-local-bridge.cjs',
  'setup-realtime-api-bridge.ps1',
  'create-desktop-shortcut.ps1',
];
fs.mkdirSync(path.join(otaStagingDir, 'scripts'), { recursive: true });
for (const fileName of scriptFiles) {
  const srcFile = path.join(rootDir, 'scripts', fileName);
  if (fs.existsSync(srcFile)) {
    fs.copyFileSync(srcFile, path.join(otaStagingDir, 'scripts', fileName));
  }
}

// Build assets (icons, splash, license, publisher cert)
if (fs.existsSync(buildDir)) {
  copyFolderSync(buildDir, path.join(otaStagingDir, 'build'));
}

// Non-sensitive runtime config templates (never overwrite user-modified destination configs during apply)
const bioConfigSrc = path.join(rootDir, 'biometric.config.json');
if (fs.existsSync(bioConfigSrc)) {
  fs.copyFileSync(bioConfigSrc, path.join(otaStagingDir, 'biometric.config.json'));
}
const smtpConfigSrc = path.join(rootDir, 'src', 'lib', 'smtp-config.json');
if (fs.existsSync(smtpConfigSrc)) {
  fs.mkdirSync(path.join(otaStagingDir, 'src', 'lib'), { recursive: true });
  fs.copyFileSync(smtpConfigSrc, path.join(otaStagingDir, 'src', 'lib', 'smtp-config.json'));
  fs.mkdirSync(path.join(otaStagingDir, '.next', 'standalone', 'src', 'lib'), { recursive: true });
  fs.copyFileSync(smtpConfigSrc, path.join(otaStagingDir, '.next', 'standalone', 'src', 'lib', 'smtp-config.json'));
}

// Public directory (skipping public/assets to avoid nesting installers/zips inside the patch).
// Keep large user-manual PDFs in .next/standalone/public (served by Next.js) without duplicating them in root public/
// so SGPC Ledger Update.exe stays comfortably below GitHub's 100 MB limit.
copyFolderSync(publicDir, path.join(otaStagingDir, 'public'), { skipAssetsFolder: true });
for (const largePdf of ['SGPC_Institution_Portal_User_Guide_English.pdf', 'SGPC_Ledger_Enterprise_User_Manual.pdf']) {
  const dupPdf = path.join(otaStagingDir, 'public', largePdf);
  if (fs.existsSync(dupPdf)) fs.unlinkSync(dupPdf);
}
copyFolderSync(publicDir, path.join(otaStagingDir, '.next', 'standalone', 'public'), { skipAssetsFolder: true });

// Root .next manifests & static chunks
const nextManifests = [
  'BUILD_ID',
  'routes-manifest.json',
  'app-path-routes-manifest.json',
  'prerender-manifest.json',
  'build-manifest.json',
  'app-build-manifest.json',
  'required-server-files.json',
  'images-manifest.json',
  'react-loadable-manifest.json',
  'export-marker.json',
  'fallback-build-manifest.json',
];
fs.mkdirSync(path.join(otaStagingDir, '.next'), { recursive: true });
nextManifests.forEach((f) => {
  const src = path.join(rootDir, '.next', f);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(otaStagingDir, '.next', f));
  }
});

// Copy .next/static into both root .next/static and .next/standalone/.next/static
copyFolderSync(staticDir, path.join(otaStagingDir, '.next', 'static'));

// Copy complete standalone .next directory, server.js, and package.json
const standaloneNextDir = path.join(standaloneSrcDir, '.next');
if (fs.existsSync(standaloneNextDir)) {
  // The desktop main process recreates this copy from root .next/static before
  // starting the standalone server. Avoid packaging the same hashed chunks twice.
  copyFolderSync(standaloneNextDir, path.join(otaStagingDir, '.next', 'standalone', '.next'), {
    skipDirs: ['static'],
  });
}

fs.mkdirSync(path.join(otaStagingDir, '.next', 'standalone'), { recursive: true });
fs.copyFileSync(
  path.join(standaloneSrcDir, 'server.js'),
  path.join(otaStagingDir, '.next', 'standalone', 'server.js')
);
const standalonePkg = path.join(standaloneSrcDir, 'package.json');
if (fs.existsSync(standalonePkg)) {
  fs.copyFileSync(standalonePkg, path.join(otaStagingDir, '.next', 'standalone', 'package.json'));
}

// Include traced standalone runtime node_modules (next, react, firebase-admin, mysql2, node-zklib, etc.)
// so SGPC Ledger Update.exe delivers a complete, self-contained standalone server runtime.
const standaloneNodeModules = path.join(standaloneSrcDir, 'node_modules');
if (fs.existsSync(standaloneNodeModules)) {
  const destNm = path.join(otaStagingDir, '.next', 'standalone', 'node_modules');
  fs.mkdirSync(destNm, { recursive: true });
  for (const entry of fs.readdirSync(standaloneNodeModules)) {
    // Skip dev-only TypeScript compiler (~8.6 MB) to keep Update.exe comfortably under GitHub's 100 MB limit
    if (entry === 'typescript' || entry === '.cache') continue;
    const srcPkgDir = path.join(standaloneNodeModules, entry);
    const destPkgDir = path.join(destNm, entry);
    if (fs.lstatSync(srcPkgDir).isDirectory()) {
      copyFolderSync(srcPkgDir, destPkgDir, { stripDevFiles: true });
    } else {
      fs.copyFileSync(srcPkgDir, destPkgDir);
    }
  }
}

// 3a. Generate files-manifest.json for direct cloud/LAN file delivery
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

console.log('[1b] Building files-manifest.json...');
buildFilesManifest(otaStagingDir, otaStagingDir);

const filesManifestPath = path.join(rootDir, 'files-manifest.json');
fs.writeFileSync(filesManifestPath, JSON.stringify(filesManifest, null, 2), 'utf8');
fs.copyFileSync(filesManifestPath, path.join(otaStagingDir, 'files-manifest.json'));
fs.copyFileSync(filesManifestPath, path.join(publicDir, 'files-manifest.json'));
console.log(`Generated files-manifest.json with ${filesManifest.length} entries.`);

// 3b. Create OTA delta zip package
const zipPath = keepZipArtifact
  ? path.join(assetsDir, 'sgpc-ledger-ota-update.zip')
  : path.join(rootDir, 'dist', 'sgpc-ledger-ota-update.zip');
if (fs.existsSync(zipPath)) {
  try { fs.unlinkSync(zipPath); } catch (_) { }
}

console.log('[2/5] Compressing OTA delta files into sgpc-ledger-ota-update.zip...');
// Use the same 7-Zip toolset as the installer. Standard Deflate is supported by both Windows patch readers.
const compressZip = `
  const { execFileSync } = require('child_process');
  const { getPath7za } = require('app-builder-lib/out/toolsets/7zip');
  const [source, destination] = process.argv.slice(1);
  getPath7za().then((sevenZip) => {
    execFileSync(sevenZip, ['a', '-tzip', '-mm=Deflate', '-mx=9', '-mfb=128', '-mpass=3', '-mtc=off', '-bsp0', destination, '*'], {
      cwd: source,
      stdio: 'inherit',
    });
  }).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
`;
execFileSync(process.execPath, ['-e', compressZip, otaStagingDir, zipPath], { cwd: rootDir, stdio: 'inherit' });

const zipStats = fs.statSync(zipPath);
const zipSizeMb = (zipStats.size / (1024 * 1024)).toFixed(2);
console.log(`Created sgpc-ledger-ota-update.zip (${zipSizeMb} MB)`);

if (zipStats.size > 98 * 1024 * 1024) {
  console.warn(`WARNING: sgpc-ledger-ota-update.zip is ${zipSizeMb} MB (close to or exceeding GitHub's 100 MB git push limit).`);
}

// Keep the ZIP locally for offline use and embed it in the published updater executable.
let zipSha512 = '';
try {
  zipSha512 = crypto.createHash('sha512').update(fs.readFileSync(zipPath)).digest('base64');
} catch (_) { }

// 4. Compile lightweight C# updater executable with embedded OTA zip payload
console.log('[3/5] Compiling "assets/SGPC Ledger Update.exe" with embedded OTA payload...');
const cscPath = 'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe';
const updaterSrc = path.join(rootDir, 'scripts', 'updater', 'Program.cs');
const updaterOut = path.join(assetsDir, 'SGPC Ledger Update.exe');
const icoPath = path.join(buildDir, 'sgpc-ledger.ico');

const iconArg = fs.existsSync(icoPath) ? `/win32icon:"${icoPath}"` : '';
const cscCmd = `"${cscPath}" /target:winexe /optimize+ /platform:x64 ${iconArg} /r:System.dll /r:System.Management.dll /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:System.IO.Compression.FileSystem.dll /r:System.IO.Compression.dll /resource:"${zipPath}",ota-update.zip /out:"${updaterOut}" "${updaterSrc}"`;
execSync(cscCmd, { stdio: 'inherit' });

// 5. Sign ONLY SGPC Ledger Update.exe BEFORE mirroring & hashing it for cloud delivery
console.log('[4/5] Applying institutional Authenticode signature to SGPC Ledger Update.exe...');
try {
  const signScript = path.join(rootDir, 'scripts', 'sign-executables.ps1');
  if (skipSigning) {
    console.log('Updater signing skipped (--skip-signing).');
  } else if (fs.existsSync(signScript)) {
    execSync(`powershell -NoProfile -ExecutionPolicy Bypass -File "${signScript}" -TargetFile "${updaterOut}"`, { stdio: 'inherit' });
  }
} catch (err) {
  console.warn('Authenticode signing notice:', err.message);
}

// Mirror the signed updater to public/assets for cloud delivery.
fs.copyFileSync(updaterOut, path.join(publicAssetsDir, 'SGPC Ledger Update.exe'));
for (const stalePublic of ['SGPC Ledger Setup.exe', 'sgpc-ledger-ota-update.zip']) {
  const p = path.join(publicAssetsDir, stalePublic);
  if (fs.existsSync(p)) {
    try { fs.unlinkSync(p); } catch (_) { }
  }
}

const exeStats = fs.statSync(updaterOut);
const exeSizeMb = (exeStats.size / (1024 * 1024)).toFixed(2);
if (exeStats.size > 98 * 1024 * 1024) {
  console.warn(`WARNING: SGPC Ledger Update.exe is ${exeSizeMb} MB (close to or exceeding GitHub's 100 MB git push limit).`);
}

// Update sha512 & byte size inside version.json (root & public) for SGPC Ledger Update.exe
try {
  const updaterSha512 = crypto.createHash('sha512').update(fs.readFileSync(updaterOut)).digest('base64');
  const cloudManifest = JSON.parse(fs.readFileSync(path.join(rootDir, 'version.json'), 'utf8'));
  cloudManifest.sha512 = updaterSha512;
  cloudManifest.updaterSha512 = updaterSha512;
  cloudManifest.zipSha512 = zipSha512;
  cloudManifest.sizeBytes = exeStats.size;
  cloudManifest.updaterSizeBytes = exeStats.size;
  fs.writeFileSync(path.join(rootDir, 'version.json'), JSON.stringify(cloudManifest, null, 2), 'utf8');
  fs.copyFileSync(path.join(rootDir, 'version.json'), path.join(publicDir, 'version.json'));
  console.log(`Updated version.json with SGPC Ledger Update.exe sha512 and sizeBytes (${exeStats.size} bytes).`);
} catch (e) {
  console.warn('Failed to embed updater sha512 into version.json:', e.message);
}

if (!keepZipArtifact && fs.existsSync(zipPath)) {
  fs.rmSync(zipPath, { force: true });
  console.log('Removed temporary OTA ZIP; only the self-contained updater executable is retained.');
}

// Clean up intermediate staging cache
try {
  if (fs.existsSync(otaStagingDir)) {
    fs.rmSync(otaStagingDir, { recursive: true, force: true });
  }
} catch (_) { }

console.log('[5/5] === UPDATER EXE & OTA BUILD COMPLETE (NO INSTALLER) ===');
console.log(`  - Updater EXE : assets/SGPC Ledger Update.exe & public/assets/SGPC Ledger Update.exe (${exeSizeMb} MB)`);
if (keepZipArtifact) {
  console.log(`  - Local ZIP   : assets/sgpc-ledger-ota-update.zip (${zipSizeMb} MB)`);
} else {
  console.log('  - Standalone OTA ZIP: not retained (--no-zip-artifact)');
}
console.log(`  - Manifests   : version.json (v${pkg.version}) & files-manifest.json (${filesManifest.length} files)`);
