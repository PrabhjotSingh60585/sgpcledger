const fs = require('fs');
const path = require('path');

function copyFolderSync(from, to) {
  if (!fs.existsSync(from)) return;
  if (!fs.existsSync(to)) {
    fs.mkdirSync(to, { recursive: true });
  }
  fs.readdirSync(from).forEach(element => {
    if (fs.lstatSync(path.join(from, element)).isDirectory()) {
      copyFolderSync(path.join(from, element), path.join(to, element));
    } else {
      fs.copyFileSync(path.join(from, element), path.join(to, element));
    }
  });
}

const rootDir = path.join(__dirname, '..');
const standaloneDir = path.join(rootDir, '.next', 'standalone');
const nestedStandaloneDir = path.join(standaloneDir, 'sgpcledger');

console.log('Copying static assets and runtime configuration to standalone directories...');

// Ensure standalone directories receive static files
const targetDirs = [standaloneDir];
if (fs.existsSync(nestedStandaloneDir)) {
  targetDirs.push(nestedStandaloneDir);
}

targetDirs.forEach((dir) => {
  // 1. Copy .next/static
  copyFolderSync(
    path.join(rootDir, '.next', 'static'),
    path.join(dir, '.next', 'static')
  );

  // 2. Copy public directory
  copyFolderSync(
    path.join(rootDir, 'public'),
    path.join(dir, 'public')
  );

  // 3. Copy build directory
  copyFolderSync(
    path.join(rootDir, 'build'),
    path.join(dir, 'build')
  );

  // 4. Copy environment configuration
  const envLocal = path.join(rootDir, '.env.local');
  if (fs.existsSync(envLocal)) {
    fs.copyFileSync(envLocal, path.join(dir, '.env.local'));
    fs.copyFileSync(envLocal, path.join(dir, '.env.production'));
  }
  const envFile = path.join(rootDir, '.env');
  if (fs.existsSync(envFile)) {
    fs.copyFileSync(envFile, path.join(dir, '.env'));
  }

  // 5. Copy biometric configurations and local database
  const bioConfig = path.join(rootDir, 'biometric.config.json');
  if (fs.existsSync(bioConfig)) {
    fs.copyFileSync(bioConfig, path.join(dir, 'biometric.config.json'));
  }
  const bioDb = path.join(rootDir, 'local_biometric_db.json');
  if (fs.existsSync(bioDb)) {
    fs.copyFileSync(bioDb, path.join(dir, 'local_biometric_db.json'));
  }

  // 6. Copy permanent SMTP configuration
  const smtpConfig = path.join(rootDir, 'src', 'lib', 'smtp-config.json');
  if (fs.existsSync(smtpConfig)) {
    const targetLib = path.join(dir, 'src', 'lib');
    if (!fs.existsSync(targetLib)) fs.mkdirSync(targetLib, { recursive: true });
    fs.copyFileSync(smtpConfig, path.join(targetLib, 'smtp-config.json'));
  }
});

// Ensure server.js exists at both direct standaloneDir and nestedStandaloneDir
const directServer = path.join(standaloneDir, 'server.js');
const nestedServer = path.join(nestedStandaloneDir, 'server.js');

if (fs.existsSync(nestedServer) && !fs.existsSync(directServer)) {
  fs.copyFileSync(nestedServer, directServer);
  console.log('Synchronized server.js to root standalone directory.');
} else if (fs.existsSync(directServer) && fs.existsSync(nestedStandaloneDir) && !fs.existsSync(nestedServer)) {
  fs.copyFileSync(directServer, nestedServer);
  console.log('Synchronized server.js to nested standalone directory.');
}

// Sync public assets to Android assets folder for Capacitor offline support
const androidAssetsDir = path.join(rootDir, 'android', 'app', 'src', 'main', 'assets', 'public');
if (fs.existsSync(path.join(rootDir, 'android'))) {
  copyFolderSync(
    path.join(rootDir, 'public'),
    androidAssetsDir
  );
}

console.log('Desktop & Android assets prepared successfully!');
