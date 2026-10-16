const fs = require('fs');
const path = require('path');

const rootDir = path.join(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const assetsDir = path.join(rootDir, 'assets');

if (!fs.existsSync(assetsDir)) {
  fs.mkdirSync(assetsDir, { recursive: true });
}

if (fs.existsSync(distDir)) {
  const files = fs.readdirSync(distDir);
  for (const file of files) {
    if (file.endsWith('.exe')) {
      const srcPath = path.join(distDir, file);
      const destPath = path.join(assetsDir, file);
      fs.copyFileSync(srcPath, destPath);
      console.log(`Copied ${file} to assets/ successfully!`);
    }
  }
}
