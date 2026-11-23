#!/usr/bin/env node

/**
 * SGPC LEDGER - STANDALONE OTA UPDATE SERVER
 * 
 * Provides an instant local or LAN Over-The-Air (OTA) update server.
 * Enables desktop clients to discover, verify, download, and apply in-place
 * updates across the institutional network without requiring internet/GitHub.
 * 
 * Usage:
 *   node scripts/ota-server.js [port]
 *   npm run ota:server
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT = parseInt(process.env.OTA_PORT || process.argv[2] || '34568', 10);
const rootDir = path.join(__dirname, '..');
const assetsDir = path.join(rootDir, 'assets');
const stagingDir = path.join(rootDir, 'dist', 'ota-staging');

function getLocalIpAddresses() {
  const interfaces = os.networkInterfaces();
  const addresses = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        addresses.push(iface.address);
      }
    }
  }
  return addresses;
}

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.json': return 'application/json; charset=utf-8';
    case '.zip': return 'application/zip';
    case '.exe': return 'application/vnd.microsoft.portable-executable';
    case '.js': return 'application/javascript; charset=utf-8';
    case '.css': return 'text/css; charset=utf-8';
    case '.html': return 'text/html; charset=utf-8';
    case '.png': return 'image/png';
    case '.ico': return 'image/x-icon';
    case '.cer': return 'application/x-x509-ca-cert';
    default: return 'application/octet-stream';
  }
}

function sendJson(res, statusCode, data) {
  const body = JSON.stringify(data, null, 2);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, User-Agent',
    'Cache-Control': 'no-store, no-cache, must-revalidate',
  });
  res.end(body);
}

function sendFile(res, filePath) {
  if (!fs.existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(`404 Not Found: ${path.basename(filePath)}`);
    return;
  }

  const stat = fs.statSync(filePath);
  const mime = getMimeType(filePath);

  res.writeHead(200, {
    'Content-Type': mime,
    'Content-Length': stat.size,
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, User-Agent',
    'Cache-Control': 'no-store, no-cache, must-revalidate',
  });

  const stream = fs.createReadStream(filePath);
  stream.pipe(res);
}

const server = http.createServer((req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(parsedUrl.pathname);

  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, User-Agent',
    });
    res.end();
    return;
  }

  console.log(`[OTA Server] ${new Date().toLocaleTimeString()} ${req.method} ${pathname}`);

  // 1. Version manifest
  if (pathname === '/version.json' || pathname === '/api/ota/version') {
    const versionPath = path.join(rootDir, 'version.json');
    if (fs.existsSync(versionPath)) {
      try {
        const data = JSON.parse(fs.readFileSync(versionPath, 'utf8'));
        sendJson(res, 200, data);
        return;
      } catch (err) {
        sendJson(res, 500, { error: 'Failed to read version.json', details: err.message });
        return;
      }
    }
  }

  // 2. Files manifest (per-file direct download)
  if (pathname === '/files-manifest.json' || pathname === '/api/ota/files-manifest') {
    const filesPath = path.join(rootDir, 'files-manifest.json');
    if (fs.existsSync(filesPath)) {
      try {
        const data = JSON.parse(fs.readFileSync(filesPath, 'utf8'));
        sendJson(res, 200, data);
        return;
      } catch (err) {
        sendJson(res, 500, { error: 'Failed to read files-manifest.json', details: err.message });
        return;
      }
    }
  }

  // 3. Update check endpoint
  if (pathname === '/api/ota/check') {
    const clientVersion = parsedUrl.searchParams.get('version') || '1.0.0';
    const versionPath = path.join(rootDir, 'version.json');
    let manifest = { version: '1.0.7', releaseName: 'SGPC Ledger OTA Update' };
    if (fs.existsSync(versionPath)) {
      try { manifest = JSON.parse(fs.readFileSync(versionPath, 'utf8')); } catch (_) {}
    }
    const updateAvailable = String(manifest.version) !== String(clientVersion);
    sendJson(res, 200, {
      updateAvailable,
      clientVersion,
      latestVersion: manifest.version,
      releaseName: manifest.releaseName || 'SGPC Ledger ERP Release',
      releaseDate: manifest.releaseDate || new Date().toISOString(),
      features: manifest.features || [],
      patchUrl: `/assets/sgpc-ledger-ota-update.zip`,
      filesManifestUrl: `/files-manifest.json`,
      sha512: manifest.sha512 || null,
      sizeBytes: manifest.sizeBytes || null,
    });
    return;
  }

  // 4. Download delta zip package
  if (
    pathname === '/assets/sgpc-ledger-ota-update.zip' ||
    pathname === '/api/ota/download' ||
    pathname === '/sgpc-ledger-ota-update.zip'
  ) {
    const zipCandidates = [
      path.join(assetsDir, 'sgpc-ledger-ota-update.zip'),
      path.join(rootDir, 'public', 'assets', 'sgpc-ledger-ota-update.zip'),
    ];
    const zipPath = zipCandidates.find(p => fs.existsSync(p)) || zipCandidates[0];
    sendFile(res, zipPath);
    return;
  }

  // 5. Download standalone updater executable
  if (pathname === '/assets/SGPC Ledger Update.exe' || pathname === '/SGPC Ledger Update.exe') {
    const exePath = path.join(assetsDir, 'SGPC Ledger Update.exe');
    sendFile(res, exePath);
    return;
  }

  // 6. Download full setup installer
  if (pathname === '/assets/SGPC Ledger Setup.exe' || pathname === '/SGPC Ledger Setup.exe') {
    const setupPath = path.join(rootDir, 'dist', 'installer', 'SGPC Ledger Setup.exe');
    sendFile(res, setupPath);
    return;
  }

  // 7. Direct file download from staging directory (for per-file OTA engine)
  const relFile = pathname.replace(/^\/+/, '');
  const stagingFile = path.join(stagingDir, relFile);
  if (fs.existsSync(stagingFile) && !fs.lstatSync(stagingFile).isDirectory()) {
    sendFile(res, stagingFile);
    return;
  }

  // 8. Direct file from root directory fallback
  const rootFile = path.join(rootDir, relFile);
  if (fs.existsSync(rootFile) && !fs.lstatSync(rootFile).isDirectory()) {
    sendFile(res, rootFile);
    return;
  }

  // 404 handler
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(`404 Not Found: ${pathname}`);
});

server.listen(PORT, '0.0.0.0', () => {
  const ips = getLocalIpAddresses();
  console.log('================================================================');
  console.log('       SGPC LEDGER - INSTITUTIONAL OTA UPDATE SERVER            ');
  console.log('================================================================');
  console.log(`Port:             ${PORT}`);
  console.log(`Local Access:     http://localhost:${PORT}`);
  console.log(`                  http://127.0.0.1:${PORT}`);
  ips.forEach(ip => {
    console.log(`LAN Network:      http://${ip}:${PORT}`);
  });
  console.log('----------------------------------------------------------------');
  console.log(`Release Manifest: http://localhost:${PORT}/version.json`);
  console.log(`Files Manifest:   http://localhost:${PORT}/files-manifest.json`);
  console.log(`Check API:        http://localhost:${PORT}/api/ota/check?version=1.0.6`);
  console.log(`Patch Download:   http://localhost:${PORT}/assets/sgpc-ledger-ota-update.zip`);
  console.log(`Rapid Updater:    http://localhost:${PORT}/assets/SGPC Ledger Update.exe`);
  console.log('================================================================');
  console.log('Ready to serve OTA updates to all desktop clients.');
});
