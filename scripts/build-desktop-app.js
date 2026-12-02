const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const rootDir = path.join(__dirname, '..');
const standaloneDir = path.join(rootDir, '.next', 'standalone');
const stagingDir = path.join(rootDir, 'dist', 'staging');
const outputDir = path.join(rootDir, 'dist', 'installer');
const assetsDir = path.join(rootDir, 'assets');
const installerOnly = process.argv.includes('--installer-only');
const skipSigning = process.argv.includes('--skip-signing');

console.log('=== SGPC LEDGER DESKTOP APPLICATION BUILDER ===');

function copyFolderSync(from, to) {
  if (!fs.existsSync(from)) return;
  if (!fs.existsSync(to)) {
    fs.mkdirSync(to, { recursive: true });
  }
  fs.readdirSync(from).forEach((element) => {
    const lower = element.toLowerCase();
    if (lower === '.env' || lower.startsWith('.env.') || lower === 'local_biometric_db.json' || lower === 'desktop-config.json') {
      return;
    }
    // Skip embedded OTA zip archives / installers / build outputs when assembling desktop runtime directories
    if (lower === 'sgpc-ledger-ota-update.zip' || (lower.endsWith('.exe') && (from.includes('public') || from.includes('assets')))) {
      return;
    }
    if (path.resolve(from) === path.resolve(standaloneDir) && (lower === 'dist' || lower === 'assets' || lower === 'docs')) {
      return;
    }
    const src = path.join(from, element);
    const dest = path.join(to, element);
    if (fs.lstatSync(src).isDirectory()) {
      copyFolderSync(src, dest);
    } else {
      fs.copyFileSync(src, dest);
    }
  });
}

// 1. Run Next.js production build to compile latest code changes
const skipBuild = process.argv.includes('--skip-next-build');
if (!skipBuild) {
  console.log('Executing Next.js production build from the canonical root source...');
  execSync('cmd.exe /c "npm run build"', { cwd: rootDir, stdio: 'inherit' });
} else {
  console.log('Using existing standalone build (--skip-next-build specified)...');
}

// 2. Synchronize standalone assets
console.log('Synchronizing standalone assets...');
require('./copy-assets.js');

// OTA generation is optional so an installer-only release does not rebuild the
// ZIP payload or updater executable.
if (!installerOnly) {
  console.log('Building OTA delta package and lightweight SGPC Ledger Update.exe...');
  const updaterArgs = ['--skip-next-build'];
  if (skipSigning) updaterArgs.push('--skip-signing');
  execSync(`node "${path.join(__dirname, 'build-ota-patch.js')}" ${updaterArgs.join(' ')}`, { stdio: 'inherit' });
} else {
  console.log('Installer-only mode: skipping OTA ZIP and updater generation.');
}
// 3. Prepare clean staging directory
if (fs.existsSync(stagingDir)) {
  try {
    fs.rmSync(stagingDir, { recursive: true, force: true });
  } catch (_) {}
}
fs.mkdirSync(stagingDir, { recursive: true });

console.log('Assembling full data packages and runtime inside desktop staging bundle...');

// Copy main.js, preload.js, and splash-preload.js
fs.copyFileSync(path.join(rootDir, 'main.js'), path.join(stagingDir, 'main.js'));
fs.copyFileSync(path.join(rootDir, 'desktop-spreadsheets.js'), path.join(stagingDir, 'desktop-spreadsheets.js'));
if (fs.existsSync(path.join(rootDir, 'preload.js'))) {
  fs.copyFileSync(path.join(rootDir, 'preload.js'), path.join(stagingDir, 'preload.js'));
}
if (fs.existsSync(path.join(rootDir, 'splash-preload.js'))) {
  fs.copyFileSync(path.join(rootDir, 'splash-preload.js'), path.join(stagingDir, 'splash-preload.js'));
}

// Copy scripts folder (native scanner WIA bridges, utility helpers)
const scriptsSrc = path.join(rootDir, 'scripts');
if (fs.existsSync(scriptsSrc)) {
  copyFolderSync(scriptsSrc, path.join(stagingDir, 'scripts'));
}

// Copy build folder (icons, license, metadata)
copyFolderSync(path.join(rootDir, 'build'), path.join(stagingDir, 'build'));

// Copy public directory
copyFolderSync(path.join(rootDir, 'public'), path.join(stagingDir, 'public'));

// Copy bin folder (bundled portable tools such as MySQL binaries if present)
const binSrc = path.join(rootDir, 'bin');
if (fs.existsSync(binSrc)) {
  console.log('Copying bundled bin/ utilities (portable MySQL)...');
  copyFolderSync(binSrc, path.join(stagingDir, 'bin'));
}

// Copy complete standalone runtime (including all traced production node_modules)
console.log('Copying Next.js standalone runtime with complete node_modules packages...');
copyFolderSync(standaloneDir, path.join(stagingDir, '.next', 'standalone'));

// Copy static assets into standalone so Next.js standalone can serve CSS, JS, and media
const nextStaticSrc = path.join(rootDir, '.next', 'static');
if (fs.existsSync(nextStaticSrc)) {
  copyFolderSync(nextStaticSrc, path.join(stagingDir, '.next', 'static'));
  copyFolderSync(nextStaticSrc, path.join(stagingDir, '.next', 'standalone', '.next', 'static'));
  const nestedStandaloneDir = path.join(stagingDir, '.next', 'standalone', 'sgpcledger');
  if (fs.existsSync(nestedStandaloneDir)) {
    copyFolderSync(nextStaticSrc, path.join(nestedStandaloneDir, '.next', 'static'));
  }
}

// Copy public assets into standalone directories
const publicSrc = path.join(rootDir, 'public');
if (fs.existsSync(publicSrc)) {
  copyFolderSync(publicSrc, path.join(stagingDir, '.next', 'standalone', 'public'));
  const nestedStandaloneDir = path.join(stagingDir, '.next', 'standalone', 'sgpcledger');
  if (fs.existsSync(nestedStandaloneDir)) {
    copyFolderSync(publicSrc, path.join(nestedStandaloneDir, 'public'));
  }
}

// Copy checked-in hardware and SMTP templates. Provision local credentials at runtime.
const bioConfigSrc = path.join(rootDir, 'biometric.config.json');
if (fs.existsSync(bioConfigSrc)) {
  fs.copyFileSync(bioConfigSrc, path.join(stagingDir, 'biometric.config.json'));
  fs.copyFileSync(bioConfigSrc, path.join(stagingDir, '.next', 'standalone', 'biometric.config.json'));
}

const smtpConfigSrc = path.join(rootDir, 'src', 'lib', 'smtp-config.json');
if (fs.existsSync(smtpConfigSrc)) {
  const stagingSmtpDir = path.join(stagingDir, 'src', 'lib');
  if (!fs.existsSync(stagingSmtpDir)) fs.mkdirSync(stagingSmtpDir, { recursive: true });
  fs.copyFileSync(smtpConfigSrc, path.join(stagingSmtpDir, 'smtp-config.json'));

  const standaloneSmtpDir = path.join(stagingDir, '.next', 'standalone', 'src', 'lib');
  if (!fs.existsSync(standaloneSmtpDir)) fs.mkdirSync(standaloneSmtpDir, { recursive: true });
  fs.copyFileSync(smtpConfigSrc, path.join(standaloneSmtpDir, 'smtp-config.json'));

  const nestedSmtpDir = path.join(stagingDir, '.next', 'standalone', 'sgpcledger', 'src', 'lib');
  if (fs.existsSync(path.join(stagingDir, '.next', 'standalone', 'sgpcledger'))) {
    if (!fs.existsSync(nestedSmtpDir)) fs.mkdirSync(nestedSmtpDir, { recursive: true });
    fs.copyFileSync(smtpConfigSrc, path.join(nestedSmtpDir, 'smtp-config.json'));
  }
}

// Ensure server.js exists at both direct and nested standalone locations
const directServer = path.join(stagingDir, '.next', 'standalone', 'server.js');
const nestedServer = path.join(stagingDir, '.next', 'standalone', 'sgpcledger', 'server.js');
if (fs.existsSync(nestedServer) && !fs.existsSync(directServer)) {
  fs.copyFileSync(nestedServer, directServer);
} else if (fs.existsSync(directServer) && fs.existsSync(path.join(stagingDir, '.next', 'standalone', 'sgpcledger')) && !fs.existsSync(nestedServer)) {
  fs.copyFileSync(directServer, nestedServer);
}

// Write clean staging package.json
const rootPkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
let installedElectronVer = '45.2.3';
try {
  const electronPkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'node_modules', 'electron', 'package.json'), 'utf8'));
  if (electronPkg && electronPkg.version) installedElectronVer = String(electronPkg.version);
} catch (_) {}

// Copy version.json & files-manifest.json if present so fresh desktop installs carry exact release version
for (const metaFile of ['version.json', 'files-manifest.json']) {
  const metaSrc = path.join(rootDir, metaFile);
  if (fs.existsSync(metaSrc)) {
    fs.copyFileSync(metaSrc, path.join(stagingDir, metaFile));
  }
}

const stagingPkg = {
  name: 'sgpc-ledger',
  productName: 'SGPC Institutional Ledger ERP',
  // Installer version is locked to the repository release version so the
  // installer, OTA delta and cloud manifest can never drift apart.
  version: rootPkg.version,
  description: 'SGPC Institutional Ledger ERP - Official Desktop Suite',
  author: 'Prabhjot Singh',
  publisher: 'Shiromani Gurdwara Parbandhak Committee (SGPC)',
  main: 'main.js',
  devDependencies: {
    electron: installedElectronVer,
  },
};
fs.writeFileSync(
  path.join(stagingDir, 'package.json'),
  JSON.stringify(stagingPkg, null, 2),
  'utf8'
);

// Ensure staging has node_modules marker so electron-builder treats stagingDir as self-contained project
const stagingModules = path.join(stagingDir, 'node_modules');
if (!fs.existsSync(stagingModules)) {
  fs.mkdirSync(stagingModules, { recursive: true });
  fs.writeFileSync(path.join(stagingModules, '.keep'), '', 'utf8');
}

// 4. Create electron-builder configuration file
const builderConfigFile = path.join(rootDir, 'dist', 'builder-config.json');
const localElectronDist = path.join(rootDir, 'node_modules', 'electron', 'dist');
const builderConfig = {
  appId: 'org.sgpcledger.app',
  productName: 'SGPC Ledger',
  electronVersion: installedElectronVer,
  ...(fs.existsSync(path.join(localElectronDist, 'electron.exe')) ? { electronDist: localElectronDist } : {}),
  directories: {
    output: outputDir,
  },
  asar: false, // Ensure real directory structure so standalone server.js and child_process execute without virtual FS errors
  nodeGypRebuild: false,
  npmRebuild: false,
  files: [
    '**/*',
    '!.env.local',
    '!.env.production',
    '!.env',
    '.next/**/*',
    'public/**/*',
    'build/**/*',
    'bin/**/*',
    '!local_biometric_db.json',
    '!biometric.config.json',
  ],
  win: {
    target: [
      { target: 'nsis', arch: ['x64'] }
    ],
    icon: path.join(rootDir, 'build', 'sgpc-desktop-crest-2025.png'),
    artifactName: 'SGPC Ledger Setup.${ext}',
    signExecutable: Boolean(process.env.WIN_CSC_LINK || process.env.CSC_LINK),
    forceCodeSigning: process.env.REQUIRE_CODE_SIGN === '1',
  },
  nsis: {
    oneClick: false,
    perMachine: true,
    allowElevation: true,
    allowToChangeInstallationDirectory: true,
    packElevateHelper: false,
    include: path.join(rootDir, 'build', 'installer.nsh'),
    license: path.join(rootDir, 'build', 'license.txt'),
    installerIcon: path.join(rootDir, 'build', 'sgpc-ledger.ico'),
    uninstallerIcon: path.join(rootDir, 'build', 'sgpc-ledger.ico'),
    installerHeaderIcon: path.join(rootDir, 'build', 'sgpc-ledger.ico'),
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: 'SGPC Ledger',
    uninstallDisplayName: 'SGPC Ledger Desktop ERP',
    runAfterFinish: true,
  },
  publish: null,
};

fs.writeFileSync(builderConfigFile, JSON.stringify(builderConfig, null, 2), 'utf8');

// 5. Run electron-builder directly from stagingDir
const hasSigningCert = Boolean(process.env.WIN_CSC_LINK || process.env.CSC_LINK);
console.log(
  hasSigningCert
    ? 'Invoking electron-builder to generate Authenticode-signed Windows NSIS installer...'
    : 'Invoking electron-builder to generate Windows NSIS installer (unsigned; set WIN_CSC_LINK/CSC_LINK for Authenticode signing)...'
);
try {
  const builderCli = path.join(rootDir, 'node_modules', 'electron-builder', 'cli.js');
  const builderEnv = {
    ...process.env,
    NODE_OPTIONS: '--max-old-space-size=4096',
  };
  if (!hasSigningCert) {
    builderEnv.CSC_IDENTITY_AUTO_DISCOVERY = 'false';
    builderEnv.WIN_CSC_LINK = '';
    builderEnv.CSC_LINK = '';
  }
  execSync(`node "${builderCli}" --win --x64 --publish never --project "${stagingDir}" --config "${builderConfigFile}"`, {
    cwd: stagingDir,
    stdio: 'inherit',
    env: builderEnv,
  });
  console.log('Desktop installer packaged successfully!');
} catch (err) {
  console.error('electron-builder execution failed:', err);
  process.exit(1);
}

// 6. Copy NSIS installer artifact to assets/ and compute SHA-256 checksum
if (!fs.existsSync(assetsDir)) {
  fs.mkdirSync(assetsDir, { recursive: true });
}

if (fs.existsSync(outputDir)) {
  const crypto = require('crypto');
  const files = fs.readdirSync(outputDir);
  for (const file of files) {
    if (file.endsWith('.exe') && (!installerOnly || file === 'SGPC Ledger Setup.exe')) {
      const srcPath = path.join(outputDir, file);
      const destPath = path.join(assetsDir, file);
      fs.copyFileSync(srcPath, destPath);
      const stats = fs.statSync(destPath);
      const sizeMb = (stats.size / (1024 * 1024)).toFixed(2);
      const sha256 = crypto.createHash('sha256').update(fs.readFileSync(destPath)).digest('hex');
      console.log(`Copied ${file} (${sizeMb} MB) to assets/ directory!`);
      console.log(`SHA-256 Checksum (${file}): ${sha256}`);
    }
  }
}

// Also copy direct standalone executable from win-unpacked and generate Portable ZIP
const unpackedDir = path.join(outputDir, 'win-unpacked');
if (!installerOnly && fs.existsSync(unpackedDir)) {
  const unpackedExe = path.join(unpackedDir, 'SGPC Ledger.exe');
  if (fs.existsSync(unpackedExe)) {
    const destDirectExe = path.join(assetsDir, 'SGPC Ledger.exe');
    fs.copyFileSync(unpackedExe, destDirectExe);
    const stats = fs.statSync(destDirectExe);
    const sizeMb = (stats.size / (1024 * 1024)).toFixed(2);
    console.log(`Copied standalone executable SGPC Ledger.exe (${sizeMb} MB) to assets/ directory!`);
  }

  const portableZip = path.join(assetsDir, 'SGPC Ledger Portable.zip');
  if (fs.existsSync(portableZip)) {
    try { fs.unlinkSync(portableZip); } catch (_) {}
  }
  console.log('Generating SGPC Ledger Portable.zip from unpacked binaries...');
  try {
    const psZip = `powershell -NoProfile -Command "Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::CreateFromDirectory('${unpackedDir}', '${portableZip}', [System.IO.Compression.CompressionLevel]::Optimal, $false)"`;
    execSync(psZip, { stdio: 'inherit' });
    const stats = fs.statSync(portableZip);
    const sizeMb = (stats.size / (1024 * 1024)).toFixed(2);
    console.log(`Successfully created SGPC Ledger Portable.zip (${sizeMb} MB) in assets/!`);
  } catch (err) {
    console.warn('Notice: Portable ZIP compression notice:', err.message);
  }
}
// 7. Sign all executables and sync AutoInstall helper scripts
console.log('Signing all generated binaries and synchronizing 1-Click AutoInstaller...');
try {
  const signScript = path.join(__dirname, 'sign-executables.ps1');
  if (skipSigning) {
    console.log('Signing skipped (--skip-signing).');
  } else if (fs.existsSync(signScript)) {
    execSync(`powershell -NoProfile -ExecutionPolicy Bypass -File "${signScript}"`, { stdio: 'inherit' });
  }
} catch (err) {
  console.warn('Notice: Code signing completed with notice:', err.message);
}

// 8. Clean up intermediate staging caches to conserve disk space
console.log('Cleaning intermediate staging directories...');
try {
  if (fs.existsSync(stagingDir)) fs.rmSync(stagingDir, { recursive: true, force: true });
  const otaStaging = path.join(rootDir, 'dist', 'ota-staging');
  if (fs.existsSync(otaStaging)) fs.rmSync(otaStaging, { recursive: true, force: true });
} catch (_) {}

console.log('=== DESKTOP EXE & RAPID UPDATER BUILD COMPLETE ===');
