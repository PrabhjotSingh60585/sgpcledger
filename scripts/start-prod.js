require('./patch-firestore-assert.js');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const root = path.join(__dirname, '..');
const standaloneDirect = path.join(root, '.next', 'standalone', 'server.js');
const standaloneNested = path.join(root, '.next', 'standalone', 'sgpcledger', 'server.js');

const port = process.env.PORT || '3000';
// In containers (Railway, Docker), process.env.HOSTNAME often resolves to the container hash (e.g. 6246a7eb44f2),
// which prevents Next.js from binding to 0.0.0.0. Force 0.0.0.0 unless explicitly configured.
const host = process.env.HOST || (process.env.HOSTNAME && process.env.HOSTNAME !== 'localhost' && !/^[0-9a-f]{12}$/i.test(process.env.HOSTNAME) ? process.env.HOSTNAME : '0.0.0.0');

process.env.PORT = String(port);
process.env.HOSTNAME = '0.0.0.0';
process.env.HOST = '0.0.0.0';
process.env.NODE_ENV = 'production';

let targetServer = null;

if (fs.existsSync(standaloneDirect)) {
  targetServer = standaloneDirect;
} else if (fs.existsSync(standaloneNested)) {
  targetServer = standaloneNested;
}

if (targetServer) {
  console.log(`Starting production server on http://0.0.0.0:${port}...`);
  // Ensure working directory is set appropriately for asset resolution
  try {
    process.chdir(path.dirname(targetServer));
  } catch (e) {
    // Ignore chdir failure
  }
  require(targetServer);
} else {
  console.log(`Starting Next.js production server on http://0.0.0.0:${port}...`);
  const nextBin = path.join(root, 'node_modules', 'next', 'dist', 'bin', 'next');
  const child = spawn(process.execPath, [nextBin, 'start', '-p', port, '-H', '0.0.0.0'], {
    cwd: root,
    stdio: 'inherit',
    env: process.env,
  });
  child.on('exit', (code) => process.exit(code || 0));
}
