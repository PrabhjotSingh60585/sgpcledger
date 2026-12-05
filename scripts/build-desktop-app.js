const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const rootDir = path.join(__dirname, '..');
const standaloneDir = path.join(rootDir, '.next', 'standalone');
const stagingDir = path.join(rootDir, 'dist', 'staging');
const outputDir = path.join(rootDir, 'dist', 'installer');
const assetsDir = path.join(rootDir, 'assets');

console.log('=== SGPC LEDGER DESKTOP APPLICATION BUILDER ===');

function copyFolderSync(from, to) {
  if (!fs.existsSync(from)) return;
  if (!fs.existsSync(to)) {
    fs.mkdirSync(to, { recursive: true });
  }
  fs.readdirSync(from).forEach((element) => {
    const lower = element.toLowerCase();
    if (lower === '.env' || lower.startsWith('.env.') || lower === 'local_biometric_db.json' || lower === 'desktop-config.json' ||
      lower === 'serviceaccountkey.json' || /-firebase-adminsdk-.*\.json$/.test(lower)) {
      return;
    }
    // Skip embedded OTA zip archives / installers / build outputs when assembling desktop runtime directories
    if (lower === 'sgpc-ledger-ota-update.zip' || ((lower.endsWith('.exe') || lower.endsWith('.msi')) && (from.includes('public') || from.includes('assets')))) {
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

const rootPkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const manifestOnly = process.argv.includes('--manifest-only');
const artifactOnly = process.argv.includes('--artifact-only');
if (manifestOnly && artifactOnly) {
  throw new Error('--manifest-only and --artifact-only cannot be combined');
}

// 1. Run Next.js production build to compile latest code changes
const skipBuild = process.argv.includes('--skip-next-build');
if (!manifestOnly) {
if (!skipBuild) {
  console.log('Executing Next.js production build from the canonical root source...');
  execSync('cmd.exe /c "npm run build"', { cwd: rootDir, stdio: 'inherit' });
} else {
  console.log('Using existing standalone build (--skip-next-build specified)...');
}

// 2. Synchronize standalone assets
console.log('Synchronizing standalone assets...');
require('./copy-assets.js');

// 3. Prepare clean staging directory
if (fs.existsSync(stagingDir)) {
  fs.rmSync(stagingDir, { recursive: true, force: true });
}
fs.mkdirSync(stagingDir, { recursive: true });

console.log('Assembling full data packages and runtime inside desktop staging bundle...');

// Copy main.js, preload.js, and splash-preload.js
fs.copyFileSync(path.join(rootDir, 'main.js'), path.join(stagingDir, 'main.js'));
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

// Skip duplicating rootPkg definition since it is parsed above
let installedElectronVer = '45.2.3';
try {
  const electronPkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'node_modules', 'electron', 'package.json'), 'utf8'));
  if (electronPkg && electronPkg.version) installedElectronVer = String(electronPkg.version);
} catch (_) { }

// Write freshly synced version.json (matching rootPkg.version) & files-manifest.json into stagingDir
const publicVersionPath = path.join(rootDir, 'public', 'version.json');
const rootVersionPath = path.join(rootDir, 'version.json');
const versionSource = fs.existsSync(publicVersionPath) ? publicVersionPath : rootVersionPath;
if (fs.existsSync(versionSource)) {
  try {
    const verData = JSON.parse(fs.readFileSync(versionSource, 'utf8'));
    verData.version = rootPkg.version;
    verData.releaseName = `SGPC Ledger Desktop ${rootPkg.version} — Native Windows MSI`;
    verData.type = 'msi';
    verData.installerType = 'msi';
    fs.writeFileSync(path.join(stagingDir, 'version.json'), JSON.stringify(verData, null, 2), 'utf8');
  } catch (_) {
    fs.copyFileSync(versionSource, path.join(stagingDir, 'version.json'));
  }
}
const manifestSrc = path.join(rootDir, 'files-manifest.json');
if (fs.existsSync(manifestSrc)) {
  fs.copyFileSync(manifestSrc, path.join(stagingDir, 'files-manifest.json'));
}

const stagingPkg = {
  name: 'sgpc-ledger',
  productName: 'SGPC Institutional Ledger ERP',
  // Installer version is locked to the repository release version so the
  // installer, OTA delta and cloud manifest can never drift apart.
  version: rootPkg.version,
  description: 'SGPC Institutional Ledger ERP - Official Desktop Suite',
  author: 'Prabhjot Singh',
  publisher: 'Prabhjot Singh',
  main: 'main.js',
  devDependencies: {
    electron: installedElectronVer,
  },
};

// Prepare WiX MSI license.rtf and logo bitmaps (banner/dialog) + stage MSI project hook
const { prepareMsiAssets } = require('./desktop/prepare-msi-assets');
prepareMsiAssets();
const stagingDesktopScriptsDir = path.join(stagingDir, 'scripts', 'desktop');
if (!fs.existsSync(stagingDesktopScriptsDir)) fs.mkdirSync(stagingDesktopScriptsDir, { recursive: true });
for (const scriptFile of ['prepare-msi-assets.js', 'msi-project-created.js']) {
  const srcHook = path.join(rootDir, 'scripts', 'desktop', scriptFile);
  if (fs.existsSync(srcHook)) {
    fs.copyFileSync(srcHook, path.join(stagingDesktopScriptsDir, scriptFile));
  }
}
const stagingLicenseTxt = path.join(stagingDir, 'build', 'license.txt');
if (fs.existsSync(path.join(rootDir, 'build', 'license.txt'))) {
  if (!fs.existsSync(path.dirname(stagingLicenseTxt))) fs.mkdirSync(path.dirname(stagingLicenseTxt), { recursive: true });
  fs.copyFileSync(path.join(rootDir, 'build', 'license.txt'), stagingLicenseTxt);
}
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
    '!scripts/**/*',
    '!local_biometric_db.json',
    '!biometric.config.json',
  ],
  msiProjectCreated: './scripts/desktop/msi-project-created.js',
  win: {
    target: [
      { target: 'msi', arch: ['x64'] }
    ],
    icon: path.join(rootDir, 'build', 'sgpc-ledger.ico'),
    artifactName: 'SGPC-Ledger-${version}-${arch}.msi',
    signExecutable: Boolean(process.env.WIN_CSC_LINK || process.env.CSC_LINK),
    forceCodeSigning: process.env.REQUIRE_CODE_SIGN === '1',
  },
  msi: {
    oneClick: false,
    perMachine: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    upgradeCode: 'E5B3A7D2-9C41-4F8B-A10E-510C9A2B3D77',
    runAfterFinish: true,
  },
  publish: null,
};

fs.writeFileSync(builderConfigFile, JSON.stringify(builderConfig, null, 2), 'utf8');

// 5. Run electron-builder for native MSI exclusively (WiX Toolset)
const hasSigningCert = Boolean(process.env.WIN_CSC_LINK || process.env.CSC_LINK);
console.log(
  hasSigningCert
    ? 'Invoking electron-builder to generate Authenticode-signed native Windows MSI...'
    : 'Invoking electron-builder to generate native Windows MSI via WiX Toolset (signing afterwards)...'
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
  execSync(`node "${builderCli}" --win msi --x64 --publish never --project "${stagingDir}" --config "${builderConfigFile}"`, {
    cwd: stagingDir,
    stdio: 'inherit',
    env: builderEnv,
  });
  console.log('Native MSI installer packaged successfully!');
} catch (err) {
  console.error('electron-builder MSI execution failed:', err);
  process.exit(1);
}

// 6. Release packaging keeps the legacy cleanup/copy behavior. Artifact-only builds
// leave release assets and feeds untouched and retain the MSI in dist/installer.
if (!artifactOnly) {
  if (!fs.existsSync(assetsDir)) {
    fs.mkdirSync(assetsDir, { recursive: true });
  }

  for (const existingName of fs.readdirSync(assetsDir)) {
    if (
      /^SGPC Ledger Setup.*\.exe$/i.test(existingName) ||
      existingName.toLowerCase() === 'sgpc ledger update.exe' ||
      existingName.toLowerCase() === 'autoinstall.exe' ||
      existingName.toLowerCase().endsWith('.blockmap')
    ) {
      try {
        fs.unlinkSync(path.join(assetsDir, existingName));
        console.log(`Removed legacy EXE artifact from assets/: ${existingName}`);
      } catch (_) { }
    }
  }

  if (fs.existsSync(outputDir)) {
    const files = fs.readdirSync(outputDir);
    for (const file of files) {
      if (file.toLowerCase().endsWith('.msi')) {
        const srcPath = path.join(outputDir, file);
        const destPath = path.join(assetsDir, file);
        fs.copyFileSync(srcPath, destPath);
        console.log(`Copied native MSI ${file} to assets/ directory.`);
      } else if (/^(AutoInstall\.exe|SGPC Ledger Setup.*\.exe.*|latest\.yml)$/i.test(file)) {
        try { fs.unlinkSync(path.join(outputDir, file)); } catch (_) {}
      }
    }
  }
} else {
  console.log('Artifact-only build: retaining the MSI in dist/installer and leaving release assets untouched.');
}
} else {
  console.log('Manifest-only mode specified: skipping Next.js & Electron packaging...');
}

const msiFileName = `SGPC-Ledger-${rootPkg.version}-x64.msi`;

if (!artifactOnly) {
  // 7. Authenticode-sign executables, DLLs & native MSI package
  console.log('Signing generated MSI and application binaries...');
  try {
    const signScript = path.join(__dirname, 'sign-executables.ps1');
    if (fs.existsSync(signScript)) {
      execSync(`powershell -NoProfile -ExecutionPolicy Bypass -File "${signScript}"`, { stdio: 'inherit' });
    }
  } catch (err) {
    console.warn('Notice: Code signing completed with notice:', err.message);
  }

  // 8. Compute post-signing checksums and generate the signed update manifest.
  const finalMsiPath = path.join(assetsDir, msiFileName);
  if (fs.existsSync(finalMsiPath)) {
  const crypto = require('crypto');
  const msiBuf = fs.readFileSync(finalMsiPath);
  const sha256 = crypto.createHash('sha256').update(msiBuf).digest('hex');
  const sha512 = crypto.createHash('sha512').update(msiBuf).digest('base64');
  const sizeBytes = msiBuf.length;
  const sizeMB = (sizeBytes / (1024 * 1024)).toFixed(2);
  console.log(`Post-signing MSI: ${msiFileName} (${sizeMB} MB, ${sizeBytes} bytes)`);
  console.log(`SHA-256: ${sha256}`);

  const manifestPayload = {
    version: rootPkg.version,
    buildNumber: '2026.12.04-D600',
    platform: 'win32',
    architecture: 'x64',
    installerType: 'msi',
    channel: 'stable',
    mandatory: false,
    upgradeCode: 'E5B3A7D2-9C41-4F8B-A10E-510C9A2B3D77',
    fileName: msiFileName,
    downloadUrl: `https://github.com/PrabhjotSingh60585/sgpcledger/releases/download/v${rootPkg.version}/${msiFileName}`,
    sha256,
    sha512,
    sizeBytes,
    releaseDate: new Date().toISOString(),
    releaseNotes: `SGPC Ledger Desktop ${rootPkg.version} Native MSI release — preserves all Firebase auth, 2FA, Tally Live Sync, biometric hardware bridge, offline AES-GCM vault, and institutional data.`,
    minimumSupportedVersion: '5.0.0',
    publisher: 'Prabhjot Singh',
  };

  // Sign update-manifest.json deterministically using release private key when configured;
  // publish public verification key inside build/ota-manifest-public.pem (never commit private keys).
  let privPem = process.env.RELEASE_MANIFEST_PRIVATE_KEY || '';
  const localDevKeyPath = path.join(process.env.LOCALAPPDATA || require('os').tmpdir(), 'sgpc-ledger-signing', 'ota-manifest-private.pem');
  const publicKeyPath = path.join(rootDir, 'build', 'ota-manifest-public.pem');
  if (!privPem) {
    if (fs.existsSync(localDevKeyPath)) {
      privPem = fs.readFileSync(localDevKeyPath, 'utf8');
    } else {
      const pair = crypto.generateKeyPairSync('rsa', {
        modulusLength: 2048,
        publicKeyEncoding: { type: 'spki', format: 'pem' },
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      });
      privPem = pair.privateKey;
      fs.mkdirSync(path.dirname(localDevKeyPath), { recursive: true });
      fs.writeFileSync(localDevKeyPath, pair.privateKey, 'utf8');
      fs.writeFileSync(publicKeyPath, pair.publicKey, 'utf8');
    }
  }
  if (!fs.existsSync(publicKeyPath) && privPem) {
    const pubObj = crypto.createPublicKey(privPem);
    fs.writeFileSync(publicKeyPath, pubObj.export({ type: 'spki', format: 'pem' }), 'utf8');
  }

  const canonical = JSON.stringify({
    version: manifestPayload.version,
    platform: manifestPayload.platform,
    architecture: manifestPayload.architecture,
    installerType: manifestPayload.installerType,
    channel: manifestPayload.channel,
    mandatory: manifestPayload.mandatory,
    upgradeCode: manifestPayload.upgradeCode,
    fileName: manifestPayload.fileName,
    downloadUrl: manifestPayload.downloadUrl,
    sha256: manifestPayload.sha256,
    minimumSupportedVersion: manifestPayload.minimumSupportedVersion,
  });
  const sigBase64 = privPem ? crypto.sign('sha256', Buffer.from(canonical, 'utf8'), privPem).toString('base64') : '';
  const signedManifest = {
    ...manifestPayload,
    signatureAlgorithm: 'RSA-SHA256',
    manifestSignature: sigBase64,
  };

  fs.writeFileSync(path.join(assetsDir, 'update-manifest.json'), JSON.stringify(signedManifest, null, 2), 'utf8');
  fs.writeFileSync(path.join(assetsDir, 'update-manifest.json.sig'), sigBase64, 'utf8');
  fs.writeFileSync(path.join(rootDir, 'public', 'update-manifest.json'), JSON.stringify(signedManifest, null, 2), 'utf8');
  fs.writeFileSync(path.join(assetsDir, 'SHA256SUMS.txt'), `${sha256}  ${msiFileName}\n`, 'utf8');
  fs.writeFileSync(
    path.join(assetsDir, 'RELEASE_NOTES.md'),
    `# SGPC Ledger Desktop ${rootPkg.version} (Native Windows MSI)\n\n` +
    `- Package: \`${msiFileName}\` (${sizeMB} MB)\n` +
    `- UpgradeCode: \`{E5B3A7D2-9C41-4F8B-A10E-510C9A2B3D77}\`\n` +
    `- SHA-256: \`${sha256}\`\n\n` +
    `## Installation & Silent Deployment\n` +
    `\`\`\`powershell\n` +
    `msiexec /i "${msiFileName}"\n` +
    `msiexec /i "${msiFileName}" /qn /norestart\n` +
    `msiexec /i "${msiFileName}" /L*v "%TEMP%\\SGPCLedger.log"\n` +
    `\`\`\`\n`,
    'utf8'
  );

  // Sync both public/version.json and root version.json strictly with the signed MSI release metadata
  const versionJsonTargets = [
    path.join(rootDir, 'public', 'version.json'),
    path.join(rootDir, 'version.json'),
  ];
  for (const versionJsonPath of versionJsonTargets) {
    if (fs.existsSync(versionJsonPath) || versionJsonPath.endsWith('public\\version.json')) {
      try {
        const basePath = fs.existsSync(versionJsonPath) ? versionJsonPath : path.join(rootDir, 'public', 'version.json');
        const existingVj = fs.existsSync(basePath) ? JSON.parse(fs.readFileSync(basePath, 'utf8')) : {};
        const syncedVj = {
          ...existingVj,
          version: rootPkg.version,
          buildNumber: manifestPayload.buildNumber,
          releaseName: `SGPC Ledger Desktop ${rootPkg.version} — Native Windows MSI`,
          releaseDate: manifestPayload.releaseDate,
          architect: 'Prabhjot Singh',
          credit: 'Developed by Prabhjot Singh',
          publisher: 'Prabhjot Singh',
          type: 'msi',
          installerType: 'msi',
          architecture: 'x64',
          upgradeCode: manifestPayload.upgradeCode,
          fileName: msiFileName,
          downloadUrl: manifestPayload.downloadUrl,
          manifestUrl: 'https://www.sgpcledger.org/update-manifest.json',
          sha256,
          sha512,
          sizeBytes,
          minimumSupportedVersion: manifestPayload.minimumSupportedVersion,
        };
        delete syncedVj.updaterUrl;
        delete syncedVj.patchUrl;
        delete syncedVj.updaterSha512;
        delete syncedVj.zipSha512;
        delete syncedVj.updaterSizeBytes;
        fs.writeFileSync(versionJsonPath, JSON.stringify(syncedVj, null, 2), 'utf8');
      } catch (_) { }
    }
  }
  }
} else {
  console.log('Artifact-only build: Authenticode certificate-store changes and release/update manifests are skipped.');
}

// 9. Clean up intermediate staging caches to conserve disk space
console.log('Cleaning intermediate staging directories...');
try {
  if (fs.existsSync(stagingDir)) fs.rmSync(stagingDir, { recursive: true, force: true });
  if (!artifactOnly) {
    const otaStaging = path.join(rootDir, 'dist', 'ota-staging');
    if (fs.existsSync(otaStaging)) fs.rmSync(otaStaging, { recursive: true, force: true });
  }
} catch (_) { }

console.log('=== NATIVE MSI BUILD PROCESS COMPLETE ===');
