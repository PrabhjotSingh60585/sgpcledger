const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync, execSync } = require('node:child_process');

const rootDir = path.join(__dirname, '..');

test('OTA build configuration excludes installer and includes full desktop runtime', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  const buildScript = fs.readFileSync(path.join(rootDir, 'scripts', 'build-ota-patch.js'), 'utf8');
  const updaterSrc = fs.readFileSync(path.join(rootDir, 'scripts', 'updater', 'Program.cs'), 'utf8');
  const mainJs = fs.readFileSync(path.join(rootDir, 'main.js'), 'utf8');

  assert.equal(pkg.version, '2.3.0');
  assert.ok(!buildScript.includes("fs.copyFileSync(setupExe"), 'build-ota-patch.js must not copy SGPC Ledger Setup.exe');
  assert.ok(buildScript.includes('-TargetFile'), 'sign-executables.ps1 should target only SGPC Ledger Update.exe');
  assert.ok(updaterSrc.includes('CloseRunningProcesses(installPath)'), 'Updater must close running Electron and Node child processes');
  assert.ok(updaterSrc.includes('FolderBrowserDialog'), 'Updater must include folder picker fallback for custom install locations');
  assert.ok(updaterSrc.includes('DeleteDirectoryWithRetries(stale)'), 'Updater must prune stale Next.js chunks before extracting');
  assert.ok(updaterSrc.includes('failedFiles.Count > 0'), 'Updater must fail loudly on locked files rather than swallowing errors');
  assert.ok(mainJs.includes('const localDigest = fileSha512Base64(localZip);'), 'main.js must ignore stale local ZIPs whose sha512 mismatches cloud release');
});

test('Generated OTA ZIP, version.json, files-manifest.json, and SGPC Ledger Update.exe are valid and synced', () => {
  const versionJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'version.json'), 'utf8'));
  const publicVersionJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'public', 'version.json'), 'utf8'));
  const filesManifest = JSON.parse(fs.readFileSync(path.join(rootDir, 'files-manifest.json'), 'utf8'));
  const assetsZip = path.join(rootDir, 'assets', 'sgpc-ledger-ota-update.zip');
  const publicZip = path.join(rootDir, 'public', 'assets', 'sgpc-ledger-ota-update.zip');
  const updaterExe = path.join(rootDir, 'assets', 'SGPC Ledger Update.exe');

  assert.equal(versionJson.version, '2.3.0');
  assert.equal(publicVersionJson.version, '2.3.0');
  assert.ok(versionJson.sha512 && versionJson.sha512.length > 20, 'version.json must include sha512');
  assert.ok(fs.existsSync(assetsZip), 'assets/sgpc-ledger-ota-update.zip must exist');
  assert.ok(fs.existsSync(publicZip), 'public/assets/sgpc-ledger-ota-update.zip must exist');
  assert.ok(fs.existsSync(updaterExe), 'assets/SGPC Ledger Update.exe must exist');
  assert.equal(fs.statSync(assetsZip).size, fs.statSync(publicZip).size, 'assets and public OTA zips must match');
  assert.ok(fs.statSync(publicZip).size < 100 * 1024 * 1024, 'public OTA zip must stay under GitHub 100MB limit');

  const manifestPaths = new Set(filesManifest.map((e) => e.path));
  for (const required of [
    'main.js',
    'preload.js',
    'package.json',
    'version.json',
    '.next/standalone/server.js',
    'scripts/desktop/biometric-direct-manager.js',
    'scripts/scanner/wia-scan.ps1',
  ]) {
    assert.ok(manifestPaths.has(required), `files-manifest.json missing required entry: ${required}`);
  }
  assert.ok(!manifestPaths.has('public/assets/SGPC Ledger Setup.exe'), 'Installer must not be inside OTA payload');
  assert.ok(!fs.existsSync(path.join(rootDir, 'public', 'assets', 'SGPC Ledger Setup.exe')), 'Stale installer must not exist in public/assets');
  assert.ok(!fs.existsSync(path.join(rootDir, 'public', 'assets', 'SGPC Ledger Update.exe')), 'Stale updater exe must not exist in public/assets');
});

test('SGPC Ledger Update.exe applies update in-place to mock install dir while preserving user data and pruning stale chunks', () => {
  const updaterExe = path.join(rootDir, 'assets', 'SGPC Ledger Update.exe');
  assert.ok(fs.existsSync(updaterExe), 'assets/SGPC Ledger Update.exe must exist');

  const mockInstall = fs.mkdtempSync(path.join(os.tmpdir(), 'sgpc-ota-test-'));
  try {
    const appDir = path.join(mockInstall, 'resources', 'app');
    const staleChunksDir = path.join(appDir, '.next', 'static', 'chunks');
    fs.mkdirSync(staleChunksDir, { recursive: true });
    fs.writeFileSync(path.join(mockInstall, 'SGPC Ledger.exe'), 'mock-electron-binary');
    fs.writeFileSync(path.join(appDir, 'main.js'), '// old 2.1.0 main.js');
    fs.writeFileSync(path.join(staleChunksDir, 'stale-old-chunk-999.js'), 'stale');
    fs.writeFileSync(path.join(appDir, '.env.local'), 'KEEP_SECRET=true\n');
    fs.writeFileSync(path.join(appDir, 'local_biometric_db.json'), '{"punches":[123]}');
    fs.writeFileSync(path.join(appDir, 'desktop-config.json'), '{"mode":"local"}');

    execFileSync(updaterExe, ['--target', mockInstall, '--no-relaunch', '--silent'], {
      timeout: 120000,
      windowsHide: true,
    });

    const updatedVersion = JSON.parse(fs.readFileSync(path.join(appDir, 'version.json'), 'utf8'));
    assert.equal(updatedVersion.version, '2.3.0');
    assert.ok(fs.existsSync(path.join(appDir, '.next', 'standalone', 'server.js')), 'Standalone server.js must be extracted');
    assert.ok(fs.existsSync(path.join(appDir, 'scripts', 'desktop', 'biometric-direct-manager.js')), 'Desktop scripts must be extracted');
    assert.equal(fs.existsSync(path.join(staleChunksDir, 'stale-old-chunk-999.js')), false, 'Stale old chunk must be pruned');
    assert.equal(fs.readFileSync(path.join(appDir, '.env.local'), 'utf8'), 'KEEP_SECRET=true\n');
    assert.equal(fs.readFileSync(path.join(appDir, 'local_biometric_db.json'), 'utf8'), '{"punches":[123]}');
    assert.equal(fs.readFileSync(path.join(appDir, 'desktop-config.json'), 'utf8'), '{"mode":"local"}');
  } finally {
    fs.rmSync(mockInstall, { recursive: true, force: true });
  }
});
