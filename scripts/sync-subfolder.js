const fs = require('node:fs');
const path = require('node:path');

const repoRoot = path.resolve(__dirname, '..');
const subfolderRoot = path.join(repoRoot, 'sgpcledger');

function copyRecursiveSync(src, dest) {
  const exists = fs.existsSync(src);
  const stats = exists && fs.statSync(src);
  const isDirectory = exists && stats.isDirectory();
  if (isDirectory) {
    if (!fs.existsSync(dest)) {
      fs.mkdirSync(dest, { recursive: true });
    }
    fs.readdirSync(src).forEach((childItemName) => {
      copyRecursiveSync(path.join(src, childItemName), path.join(dest, childItemName));
    });
  } else {
    // Check if dest directory exists
    const destDir = path.dirname(dest);
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true });
    }
    fs.copyFileSync(src, dest);
  }
}

// 1. Sync src directory from parent if building from sgpcledger or root
if (fs.existsSync(subfolderRoot)) {
  const parentSrc = path.join(repoRoot, 'src');
  const subSrc = path.join(subfolderRoot, 'src');
  
  if (fs.existsSync(parentSrc)) {
    console.log('[Sync] Synchronizing parent src -> sgpcledger/src...');
    copyRecursiveSync(parentSrc, subSrc);
    console.log('[Sync] Synchronization complete.');
  }
}
