const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const rootDir = path.join(__dirname, '..');
const standaloneDir = path.join(rootDir, '.next', 'standalone');
const stagingDir = path.join(rootDir, 'dist', 'staging');
const outputDir = path.join(rootDir, 'dist', 'installer');
const assetsDir = path.join(rootDir, 'assets');

console.log('=== SGPC LEDGER DESKTOP APPLICATION BUILDER ===');

// 1. Verify standalone build exists
const directServer = path.join(standaloneDir, 'server.js');
const nestedServer = path.join(standaloneDir, 'sgpcledger', 'server.js');
if (!fs.existsSync(directServer) && !fs.existsSync(nestedServer)) {
  console.log('Standalone build not found. Running Next.js production build...');
  execSync('npm run build', { cwd: rootDir, stdio: 'inherit', shell: true });
}

// 2. Run copy-assets.js
console.log('Synchronizing standalone assets...');
require('./copy-assets.js');

// 3. Prepare staging directory
if (!fs.existsSync(stagingDir)) {
  fs.mkdirSync(stagingDir, { recursive: true });
}

function copyFolderSync(from, to) {
  if (!fs.existsSync(from)) return;
  if (!fs.existsSync(to)) {
    fs.mkdirSync(to, { recursive: true });
  }
  fs.readdirSync(from).forEach((element) => {
    const src = path.join(from, element);
    const dest = path.join(to, element);
    if (fs.lstatSync(src).isDirectory()) {
      copyFolderSync(src, dest);
    } else {
      fs.copyFileSync(src, dest);
    }
  });
}

console.log('Assembling clean desktop staging bundle...');
// Copy main.js
fs.copyFileSync(path.join(rootDir, 'main.js'), path.join(stagingDir, 'main.js'));

// Copy build folder
copyFolderSync(path.join(rootDir, 'build'), path.join(stagingDir, 'build'));

// Copy public directory for standalone server
console.log('Copying public assets...');
copyFolderSync(path.join(rootDir, 'public'), path.join(stagingDir, 'public'));

// Copy standalone directory
console.log('Copying Next.js standalone runtime...');
copyFolderSync(standaloneDir, path.join(stagingDir, '.next', 'standalone'));

// Copy environment, SMTP, and biometric configs directly to stagingDir and standalone
const envLocalSrc = path.join(rootDir, '.env.local');
if (fs.existsSync(envLocalSrc)) {
  fs.copyFileSync(envLocalSrc, path.join(stagingDir, '.env.local'));
  fs.copyFileSync(envLocalSrc, path.join(stagingDir, '.env.production'));
}
const envSrc = path.join(rootDir, '.env');
if (fs.existsSync(envSrc)) {
  fs.copyFileSync(envSrc, path.join(stagingDir, '.env'));
}
const bioConfigSrc = path.join(rootDir, 'biometric.config.json');
if (fs.existsSync(bioConfigSrc)) {
  fs.copyFileSync(bioConfigSrc, path.join(stagingDir, 'biometric.config.json'));
}
const bioDbSrc = path.join(rootDir, 'local_biometric_db.json');
if (fs.existsSync(bioDbSrc)) {
  fs.copyFileSync(bioDbSrc, path.join(stagingDir, 'local_biometric_db.json'));
}
const smtpConfigSrc = path.join(rootDir, 'src', 'lib', 'smtp-config.json');
if (fs.existsSync(smtpConfigSrc)) {
  const stagingSmtpDir = path.join(stagingDir, 'src', 'lib');
  if (!fs.existsSync(stagingSmtpDir)) fs.mkdirSync(stagingSmtpDir, { recursive: true });
  fs.copyFileSync(smtpConfigSrc, path.join(stagingSmtpDir, 'smtp-config.json'));
}

// Write clean staging package.json
const stagingPkg = {
  name: 'sgpc-ledger',
  productName: 'SGPC Ledger',
  version: '1.0.0',
  description: 'SGPC Institutional Ledger ERP Desktop Application',
  author: 'SGPC IT Division',
  main: 'main.js',
  devDependencies: {
    electron: '43.1.0',
  },
};
fs.writeFileSync(
  path.join(stagingDir, 'package.json'),
  JSON.stringify(stagingPkg, null, 2),
  'utf8'
);

// Ensure staging has node_modules marker so electron-builder doesn't climb up
const stagingModules = path.join(stagingDir, 'node_modules');
if (!fs.existsSync(stagingModules)) {
  fs.mkdirSync(stagingModules, { recursive: true });
  fs.writeFileSync(path.join(stagingModules, '.keep'), '', 'utf8');
}

// 4. Create electron-builder configuration file
const builderConfigFile = path.join(rootDir, 'dist', 'builder-config.json');
const builderConfig = {
  appId: 'com.sgpcledger.app',
  productName: 'SGPC Ledger',
  electronVersion: '43.1.0',
  directories: {
    output: outputDir,
  },
  asar: false,
  nodeGypRebuild: false,
  npmRebuild: false,
  files: [
    '**/*',
    '.env.local',
    '.next/**/*'
  ],
  win: {
    target: 'nsis',
    icon: path.join(rootDir, 'build', 'sgpc-ledger.png'),
    artifactName: 'SGPC Ledger Setup.${ext}',
  },
  nsis: {
    oneClick: false,
    perMachine: true,
    allowElevation: true,
    allowToChangeInstallationDirectory: true,
    license: path.join(rootDir, 'build', 'license.txt'),
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: 'SGPC Ledger',
    uninstallDisplayName: 'SGPC Ledger ERP',
    runAfterFinish: true,
  },
  publish: {
    provider: 'github',
    owner: 'PrabhjotSingh60585',
    repo: 'sgpcledger',
  },
};

fs.writeFileSync(builderConfigFile, JSON.stringify(builderConfig, null, 2), 'utf8');

// 5. Run electron-builder directly from stagingDir
console.log('Invoking electron-builder to generate Windows NSIS installer...');
try {
  execSync(`npx electron-builder --win --x64 --project "${stagingDir}" --config "${builderConfigFile}"`, {
    cwd: stagingDir,
    stdio: 'inherit',
    shell: true,
    env: { ...process.env, NODE_OPTIONS: '--max-old-space-size=4096' },
  });
  console.log('Desktop installer packaged successfully!');
} catch (err) {
  console.error('electron-builder execution failed:', err);
  process.exit(1);
}

// 6. Copy artifact to assets/
if (!fs.existsSync(assetsDir)) {
  fs.mkdirSync(assetsDir, { recursive: true });
}

if (fs.existsSync(outputDir)) {
  const files = fs.readdirSync(outputDir);
  for (const file of files) {
    if (file.endsWith('.exe')) {
      const srcPath = path.join(outputDir, file);
      const destPath = path.join(assetsDir, file);
      fs.copyFileSync(srcPath, destPath);
      const stats = fs.statSync(destPath);
      const sizeMb = (stats.size / (1024 * 1024)).toFixed(2);
      console.log(`Copied ${file} (${sizeMb} MB) to assets/ directory!`);
    }
  }
}

console.log('=== BUILD COMPLETE ===');
