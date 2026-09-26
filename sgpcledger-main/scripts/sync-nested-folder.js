const fs = require('fs');
const path = require('path');

const rootDir = __dirname ? path.resolve(__dirname, '..') : process.cwd();
const targetDir = path.join(rootDir, 'sgpcledger-main');

console.log('Root Directory:', rootDir);
console.log('Target Nested Directory:', targetDir);

if (!fs.existsSync(targetDir)) {
  fs.mkdirSync(targetDir, { recursive: true });
}

const itemsToSync = [
  'src',
  'public',
  'scripts',
  'build',
  'package.json',
  'package-lock.json',
  'next.config.ts',
  'tailwind.config.ts',
  'tsconfig.json',
  'components.json',
  'firestore.rules',
  'firebase.json',
  'vercel.json',
  'local_biometric_db.json',
  'main.js',
  'README.md',
  'postcss.config.mjs'
];

function copyRecursive(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    if (!fs.existsSync(dest)) {
      fs.mkdirSync(dest, { recursive: true });
    }
    const entries = fs.readdirSync(src);
    for (const entry of entries) {
      if (entry === 'node_modules' || entry === '.next' || entry === 'dist' || entry === '.git') continue;
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
  } else {
    fs.copyFileSync(src, dest);
  }
}

for (const item of itemsToSync) {
  const srcPath = path.join(rootDir, item);
  const destPath = path.join(targetDir, item);
  if (fs.existsSync(srcPath)) {
    console.log(`Syncing ${item}...`);
    copyRecursive(srcPath, destPath);
  } else {
    console.warn(`Source item ${item} does not exist in root.`);
  }
}

console.log('Sync complete!');
