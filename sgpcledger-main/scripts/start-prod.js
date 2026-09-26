const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const root = path.join(__dirname, '..');
const standaloneDirect = path.join(root, '.next', 'standalone', 'server.js');
const standaloneNested = path.join(root, '.next', 'standalone', 'sgpcledger', 'server.js');

const port = process.env.PORT || '3000';
const host = process.env.HOSTNAME || '0.0.0.0';

process.env.PORT = port;
process.env.HOSTNAME = host;
process.env.NODE_ENV = 'production';

let targetServer = null;

if (fs.existsSync(standaloneDirect)) {
  targetServer = standaloneDirect;
} else if (fs.existsSync(standaloneNested)) {
  targetServer = standaloneNested;
}

if (targetServer) {
  console.log(`Starting production server on http://${host === '0.0.0.0' ? 'localhost' : host}:${port}...`);
  // Ensure working directory is set appropriately for asset resolution
  try {
    process.chdir(path.dirname(targetServer));
  } catch (e) {
    // Ignore chdir failure
  }
  require(targetServer);
} else {
  console.log(`Starting Next.js production server on http://${host === '0.0.0.0' ? 'localhost' : host}:${port}...`);
  const nextBin = path.join(root, 'node_modules', 'next', 'dist', 'bin', 'next');
  const child = spawn(process.execPath, [nextBin, 'start', '-p', port, '-H', host], {
    cwd: root,
    stdio: 'inherit',
    env: process.env,
  });
  child.on('exit', (code) => process.exit(code || 0));
}
