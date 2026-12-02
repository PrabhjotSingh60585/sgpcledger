const fs = require('fs');
const path = require('path');

function copyFolderSync(from, to) {
  if (!fs.existsSync(from)) return;
  if (!fs.existsSync(to)) {
    fs.mkdirSync(to, { recursive: true });
  }
  fs.readdirSync(from).forEach(element => {
    if (element.toLowerCase().endsWith('.exe')) return;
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

  // Never copy .env files into standalone output. Production secrets must be
  // injected by the runtime environment, not embedded in distributable artifacts.
  // This also avoids copying the same potentially large config files repeatedly.

  // 3. Ensure complete Next.js server runtime files (e.g. cpu-profile, get-network-host) exist in standalone
  const nextDistSrc = path.join(rootDir, 'node_modules', 'next', 'dist');
  const nextDistDest = path.join(dir, 'node_modules', 'next', 'dist');
  if (fs.existsSync(nextDistSrc) && fs.existsSync(path.join(dir, 'node_modules', 'next'))) {
    copyFolderSync(nextDistSrc, nextDistDest);
  }

  // 5. Copy biometric configurations and local database
  const bioConfig = path.join(rootDir, 'biometric.config.json');
  if (fs.existsSync(bioConfig)) {
    fs.copyFileSync(bioConfig, path.join(dir, 'biometric.config.json'));
  }
  // Runtime biometric records and SMTP credentials must be provisioned securely
  // at runtime, never embedded in distributable artifacts.
});
console.log('Standalone web assets prepared successfully!');
