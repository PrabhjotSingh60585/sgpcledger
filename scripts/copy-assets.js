const fs = require('fs');
const path = require('path');

function copyFolderSync(from, to) {
  if (!fs.existsSync(from)) return;
  if (!fs.existsSync(to)) {
    fs.mkdirSync(to, { recursive: true });
  }
  fs.readdirSync(from).forEach(element => {
    const fromPath = path.join(from, element);
    const toPath = path.join(to, element);
    if (fs.lstatSync(fromPath).isDirectory()) {
      copyFolderSync(fromPath, toPath);
    } else {
      fs.copyFileSync(fromPath, toPath);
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

// Sync FULL offline bundle to Android assets folder
const androidAssetsDir = path.join(rootDir, 'android', 'app', 'src', 'main', 'assets', 'public');
if (fs.existsSync(path.join(rootDir, 'android'))) {
  console.log('Bundling full offline web & desktop resources into Android assets...');

  // Copy public folder
  copyFolderSync(path.join(rootDir, 'public'), androidAssetsDir);

  // Copy build folder
  copyFolderSync(path.join(rootDir, 'build'), path.join(androidAssetsDir, 'build'));

  // Copy .next/static folder
  copyFolderSync(path.join(rootDir, '.next', 'static'), path.join(androidAssetsDir, '_next', 'static'));

  // Copy full .next/standalone server bundle (116 MB) into Android assets
  if (fs.existsSync(standaloneDir)) {
    console.log('Copying full 116 MB standalone server bundle into Android assets...');
    copyFolderSync(standaloneDir, path.join(androidAssetsDir, 'standalone'));
  }

  // Copy local database & config files
  const bioDb = path.join(rootDir, 'local_biometric_db.json');
  if (fs.existsSync(bioDb)) fs.copyFileSync(bioDb, path.join(androidAssetsDir, 'local_biometric_db.json'));

  const bioConfig = path.join(rootDir, 'biometric.config.json');
  if (fs.existsSync(bioConfig)) fs.copyFileSync(bioConfig, path.join(androidAssetsDir, 'biometric.config.json'));

  const verJson = path.join(rootDir, 'version.json');
  if (fs.existsSync(verJson)) fs.copyFileSync(verJson, path.join(androidAssetsDir, 'version.json'));

  const xlsx1 = path.join(rootDir, 'Budget_Report_2025.xlsx');
  if (fs.existsSync(xlsx1)) fs.copyFileSync(xlsx1, path.join(androidAssetsDir, 'Budget_Report_2025.xlsx'));

  const xlsx2 = path.join(rootDir, 'MnPerformance_1.xlsx');
  if (fs.existsSync(xlsx2)) fs.copyFileSync(xlsx2, path.join(androidAssetsDir, 'MnPerformance_1.xlsx'));

  const attDir = path.join(rootDir, 'Attendance.in');
  if (fs.existsSync(attDir)) copyFolderSync(attDir, path.join(androidAssetsDir, 'Attendance.in'));

  const apiDir = path.join(rootDir, 'Api_Realtime.com');
  if (fs.existsSync(apiDir)) copyFolderSync(apiDir, path.join(androidAssetsDir, 'Api_Realtime.com'));
}

console.log('Full offline desktop & Android asset bundle prepared successfully!');
