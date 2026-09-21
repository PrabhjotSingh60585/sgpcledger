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

console.log('Copying static assets to standalone directory...');

// Copy .next/static to .next/standalone/.next/static
copyFolderSync(
  path.join(rootDir, '.next', 'static'),
  path.join(standaloneDir, '.next', 'static')
);

// Copy public to .next/standalone/public
copyFolderSync(
  path.join(rootDir, 'public'),
  path.join(standaloneDir, 'public')
);

// Copy build to .next/standalone/build
copyFolderSync(
  path.join(rootDir, 'build'),
  path.join(standaloneDir, 'build')
);

// Sync public assets to Android assets folder for Capacitor offline support
const androidAssetsDir = path.join(rootDir, 'android', 'app', 'src', 'main', 'assets', 'public');
copyFolderSync(
  path.join(rootDir, 'public'),
  androidAssetsDir
);

console.log('Desktop & Android assets prepared successfully!');
