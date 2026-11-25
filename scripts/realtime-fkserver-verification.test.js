const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('1. RealTime FK Server configuration allows enabled: true without 409 error', () => {
  const root = path.resolve(__dirname, '..');
  const routeContent = fs.readFileSync(path.join(root, 'src/app/api/biometric/sql-webhook/route.ts'), 'utf8');

  // Verify that the blocking 409 error is completely removed
  assert.equal(
    /FK Server attendance cannot be enabled until the vendor-confirmed API route/.test(routeContent),
    false,
    'Blocking 409 condition must be removed'
  );

  // Verify that enabled is accepted and saved
  assert.match(routeContent, /enabled:\s*Boolean\(enabled\)/);
  assert.match(routeContent, /action === 'test_fk_server_connection'/);
  assert.match(routeContent, /action === 'live_pull_fkserver'/);
});

test('2. RealTime FKWeb adapter accepts pushes from local app and bridge', () => {
  const root = path.resolve(__dirname, '..');
  const fkwebRoute = fs.readFileSync(path.join(root, 'src/app/api/biometric/realtime-fkweb/route.ts'), 'utf8');

  // Does not restrict strictly to firestore_api_key only
  assert.equal(
    /auth\.via !== 'firestore_api_key'/.test(fkwebRoute),
    false,
    'Should permit both local desktop keys and cloud keys'
  );
  assert.match(fkwebRoute, /ingestAttendance/);
  assert.match(fkwebRoute, /REALTIME_FKWEB_PUSH/);
});

test('3. RealTime API Local Bridge permits localhost HTTP destination for local app', () => {
  const root = path.resolve(__dirname, '..');
  const bridgeScript = fs.readFileSync(path.join(root, 'scripts/realtime-api-local-bridge.cjs'), 'utf8');

  // Permits HTTP for localhost / 127.0.0.1
  assert.match(bridgeScript, /localhost/);
  assert.match(bridgeScript, /127\.0\.0\.1/);
  assert.equal(
    /if \(destination\.protocol !== 'https:'\) throw new Error\('SGPC_URL must use HTTPS'\);/.test(bridgeScript),
    false,
    'Should not strictly force HTTPS on localhost'
  );
});

test('4. Desktop Main Process auto-provisions Realsoftwebuser and Realtime DeviceLogs_2026', () => {
  const root = path.resolve(__dirname, '..');
  const mainJs = fs.readFileSync(path.join(root, 'main.js'), 'utf8');

  assert.match(mainJs, /CREATE DATABASE IF NOT EXISTS `Realsoftwebuser`/);
  assert.match(mainJs, /CREATE TABLE IF NOT EXISTS DeviceLogs_2026/);
  assert.match(mainJs, /CREATE TABLE IF NOT EXISTS AttendanceLogs/);
  assert.match(mainJs, /RealTime & FK Server Integration Hub/);
});

test('5. Unified Biometric Hub delegates Desktop Online Biometric Pull Center with FKWeb & TCP controls', () => {
  const root = path.resolve(__dirname, '..');
  const hubContent = fs.readFileSync(path.join(root, 'src/components/salary/unified-biometric-setup-hub.tsx'), 'utf8');
  const desktopContent = fs.readFileSync(path.join(root, 'src/components/salary/desktop-direct-biometric-hub.tsx'), 'utf8');

  assert.match(hubContent, /<DesktopDirectBiometricHub/);
  assert.match(hubContent, /<OfflineBiometricImporter/);
  assert.match(desktopContent, /Online Biometric Pull Center/);
  assert.match(desktopContent, /handlePullTcpPunches/);
  assert.match(desktopContent, /handleQueueSdkCommand/);
});
