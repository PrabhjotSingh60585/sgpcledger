const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const rootDir = path.join(__dirname, '..');
const binDir = path.join(rootDir, 'bin');
const targetMysqlDir = path.join(binDir, 'mysql');
const targetMysqld = path.join(targetMysqlDir, 'bin', 'mysqld.exe');

console.log('=== SGPC LEDGER PORTABLE MYSQL SETUP ===');

function copyFolderSync(from, to) {
  if (!fs.existsSync(from)) return;
  if (!fs.existsSync(to)) {
    fs.mkdirSync(to, { recursive: true });
  }
  fs.readdirSync(from).forEach((element) => {
    // Skip data directory to keep package clean and fresh
    if (element === 'data') return;
    const src = path.join(from, element);
    const dest = path.join(to, element);
    if (fs.lstatSync(src).isDirectory()) {
      copyFolderSync(src, dest);
    } else {
      fs.copyFileSync(src, dest);
    }
  });
}

if (fs.existsSync(targetMysqld)) {
  console.log(`[OK] Portable MySQL already configured at: ${targetMysqld}`);
  process.exit(0);
}

// 1. Check if local XAMPP exists to extract portable binaries from
const candidateSources = [
  'C:\\xampp\\mysql',
  'D:\\xampp\\mysql',
  path.join(process.env.LOCALAPPDATA || '', 'Programs', 'mysql'),
];

let foundSource = null;
for (const cand of candidateSources) {
  if (fs.existsSync(path.join(cand, 'bin', 'mysqld.exe'))) {
    foundSource = cand;
    break;
  }
}

if (foundSource) {
  console.log(`Extracting portable MySQL from ${foundSource} to ${targetMysqlDir}...`);
  if (!fs.existsSync(binDir)) fs.mkdirSync(binDir, { recursive: true });
  copyFolderSync(foundSource, targetMysqlDir);
  console.log('[OK] Portable MySQL successfully bundled into bin/mysql for 100% standalone zero-XAMPP distribution!');
  process.exit(0);
}

console.log('Portable MySQL binary not found in standard paths.');
console.log('To bundle MySQL into the standalone desktop build:');
console.log('  1. Place portable mysqld.exe into bin/mysql/bin/mysqld.exe');
console.log('  2. Or if XAMPP is installed on your development PC, re-run: npm run setup:mysql');
console.log('The desktop app automatically detects and runs it silently on port 3306 without requiring any user setup.');
