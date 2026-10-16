const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const apiDir = path.join(__dirname, '../src/app/api');
const tempApiDir = path.join(__dirname, '../src/app/_api_temp');
const roleDir = path.join(__dirname, '../src/app/login/[role]');
const tempRoleDir = path.join(__dirname, '../src/app/login/_role_temp');
const payDir = path.join(__dirname, '../src/app/pay/[studentId]');
const tempPayDir = path.join(__dirname, '../src/app/pay/_studentId_temp');

console.log('--- Preparing for Capacitor Static Build ---');
// 1. Hide API and dynamic directories to prevent Next.js static export errors
if (fs.existsSync(apiDir)) {
  fs.renameSync(apiDir, tempApiDir);
}
if (fs.existsSync(roleDir)) {
  fs.renameSync(roleDir, tempRoleDir);
}
if (fs.existsSync(payDir)) {
  fs.renameSync(payDir, tempPayDir);
}

try {
  // 2. Run the Next.js static build
  console.log('Running Next.js export build...');
  execSync('npx cross-env CAPACITOR_STATIC_EXPORT=true next build', { stdio: 'inherit' });
} catch (err) {
  console.error('Build failed!', err);
  process.exitCode = 1;
} finally {
  // 3. Always restore the directories
  if (fs.existsSync(tempApiDir)) {
    fs.renameSync(tempApiDir, apiDir);
  }
  if (fs.existsSync(tempRoleDir)) {
    fs.renameSync(tempRoleDir, roleDir);
  }
  if (fs.existsSync(tempPayDir)) {
    fs.renameSync(tempPayDir, payDir);
  }
}

// 4. If build succeeded, copy assets and sync
if (process.exitCode !== 1) {
  console.log('Copying assets...');
  execSync('node scripts/copy-assets.js', { stdio: 'inherit' });
  console.log('Syncing Capacitor Android...');
  execSync('npx cap sync android', { stdio: 'inherit' });
}
