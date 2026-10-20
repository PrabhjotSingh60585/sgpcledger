const fs = require('node:fs');
const path = require('node:path');

// When executed inside sgpcledger/scripts/
const currentDir = __dirname;
const parentDir = path.resolve(currentDir, '..', '..'); // repoRoot (sgpcledger-main)
const targetSubfolder = path.resolve(currentDir, '..'); // sgpcledger

function copyRecursiveSync(src, dest) {
  if (!fs.existsSync(src)) return;
  const stats = fs.statSync(src);
  if (stats.isDirectory()) {
    if (!fs.existsSync(dest)) {
      fs.mkdirSync(dest, { recursive: true });
    }
    fs.readdirSync(src).forEach((childItemName) => {
      copyRecursiveSync(path.join(src, childItemName), path.join(dest, childItemName));
    });
  } else {
    const destDir = path.dirname(dest);
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true });
    }
    fs.copyFileSync(src, dest);
  }
}

// If parent has a src folder (i.e. we are in a subfolder structure on Vercel/monorepo)
const parentSrc = path.join(parentDir, 'src');
const localSrc = path.join(targetSubfolder, 'src');

if (fs.existsSync(parentSrc) && fs.existsSync(localSrc)) {
  console.log('[Sync] Synchronizing parent src -> sgpcledger/src...');
  try {
    copyRecursiveSync(parentSrc, localSrc);
    console.log('[Sync] Synchronization complete.');
  } catch (err) {
    console.warn('[Sync] Warning during sync:', err.message);
  }
}
