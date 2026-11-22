const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');

const rootDir = path.resolve(__dirname, '..');

// Helper to compute punch hash identically to src/lib/attendance-ingest.ts
function buildPunchHash(branchId, biometricId, logDate, logTime) {
  return crypto
    .createHash('sha256')
    .update(`${branchId}_${biometricId}_${logDate}_${logTime}`)
    .digest('hex');
}

test('1. SHA-256 Punch Hash is deterministic and idempotent across sources', () => {
  const hash1 = buildPunchHash('branch_amritsar', 'EMP101', '2026-11-22', '09:00:00');
  const hash2 = buildPunchHash('branch_amritsar', 'EMP101', '2026-11-22', '09:00:00');
  const hashDifferentTime = buildPunchHash('branch_amritsar', 'EMP101', '2026-11-22', '09:00:01');
  const hashDifferentBranch = buildPunchHash('branch_delhi', 'EMP101', '2026-11-22', '09:00:00');

  assert.equal(hash1, hash2, 'Identical punch must always yield the exact same SHA-256 hash');
  assert.notEqual(hash1, hashDifferentTime, 'Different punch times must have distinct hashes');
  assert.notEqual(hash1, hashDifferentBranch, 'Different branches must isolate punch hashes');
  assert.equal(hash1.length, 64, 'SHA-256 hex digest must be 64 characters long');
});

test('2. Web Online Biometric Hub strictly excludes TCP/LAN/localhost controls', () => {
  const webHubPath = path.join(rootDir, 'src/components/salary/web-online-biometric-hub.tsx');
  assert.ok(fs.existsSync(webHubPath), 'web-online-biometric-hub.tsx must exist');
  
  const content = fs.readFileSync(webHubPath, 'utf8');

  // Verify Web Hub focuses on Online APIs
  assert.match(content, /Online Biometric Connection/i, 'Must contain Online Biometric Connection header');
  assert.match(content, /Official RealTime Cloud API/i, 'Must present Cloud API method');
  assert.match(content, /Online FK Server \/ Cloud Push/i, 'Must present Cloud Push method');

  // Verify strict Web restrictions (no TCP sockets, no localhost:34567, no MySQL, no XAMPP)
  assert.equal(/net\.Socket/.test(content), false, 'Web component must never import or reference raw net.Socket');
  assert.equal(/localhost:34567/.test(content), false, 'Web component must never reference localhost:34567');
  assert.equal(/XAMPP/i.test(content), false, 'Web component must not mention XAMPP');
  assert.equal(/electronAPI\.testBiometricTcp/.test(content), false, 'Web component must not call desktop TCP IPC');
});

test('3. Desktop Direct Biometric Hub exposes TCP, Embedded FK, and Offline Queue', () => {
  const desktopHubPath = path.join(rootDir, 'src/components/salary/desktop-direct-biometric-hub.tsx');
  assert.ok(fs.existsSync(desktopHubPath), 'desktop-direct-biometric-hub.tsx must exist');

  const content = fs.readFileSync(desktopHubPath, 'utf8');

  // Verify Desktop Hub focuses on Direct Connection
  assert.match(content, /Direct Biometric Machine Connection/i, 'Must contain Direct Biometric Machine Connection header');
  assert.match(content, /Direct LAN TCP\/IP Socket/i, 'Must present direct TCP method');
  assert.match(content, /Embedded Local FK Server/i, 'Must present embedded FK server method');
  assert.match(content, /Offline Queue & Cloud Sync/i, 'Must present offline queue method');

  // Verify Desktop IPC integration
  assert.match(content, /electronAPI\.testBiometricTcp/, 'Must connect to Electron TCP testing IPC');
  assert.match(content, /electronAPI\.getBiometricQueueStatus/, 'Must connect to Electron Queue Status IPC');
  assert.match(content, /electronAPI\.flushBiometricQueue/, 'Must connect to Electron Flush Queue IPC');
});

test('4. Unified Biometric Setup Hub uses strict platform detection', () => {
  const hubPath = path.join(rootDir, 'src/components/salary/unified-biometric-setup-hub.tsx');
  const content = fs.readFileSync(hubPath, 'utf8');

  // Checks for electronAPI availability to toggle Web vs Desktop
  assert.match(content, /electronAPI/, 'Must detect desktop via window.electronAPI');
  assert.match(content, /<DesktopDirectBiometricHub/, 'Must render Desktop Hub when running on Desktop');
  assert.match(content, /<WebOnlineBiometricHub/, 'Must render Web Hub when running on Web');
});

test('5. Desktop Direct Manager handles offline queue with persistence and deduplication', () => {
  const biometricDirectManager = require(path.join(rootDir, 'scripts/desktop/biometric-direct-manager.js'));
  
  // Create a temporary directory for isolated queue testing
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sgpc-biometric-test-'));
  
  try {
    biometricDirectManager.initQueueStorage(tempDir);

    const punch1 = {
      branchId: 'test_branch',
      biometricId: 'EMP001',
      logDate: '2026-11-22',
      logTime: '08:30:00',
      punchDirection: 'in',
    };

    // 1. Enqueue punch
    const res1 = biometricDirectManager.enqueuePunch(punch1);
    assert.equal(res1.success, true, 'First punch should enqueue successfully');
    assert.equal(res1.duplicate, false, 'First punch should not be marked duplicate');

    // 2. Enqueue identical punch -> must be detected as duplicate
    const res2 = biometricDirectManager.enqueuePunch(punch1);
    assert.equal(res2.success, true, 'Duplicate punch enqueue call should succeed');
    assert.equal(res2.duplicate, true, 'Duplicate punch must be flagged duplicate');

    // 3. Enqueue second different punch
    const punch2 = {
      branchId: 'test_branch',
      biometricId: 'EMP002',
      logDate: '2026-11-22',
      logTime: '08:35:00',
      punchDirection: 'in',
    };
    biometricDirectManager.enqueuePunch(punch2);

    // 4. Verify queue status
    const status = biometricDirectManager.getQueueStatus();
    assert.equal(status.totalQueued, 2, 'Total queued should be 2 unique punches');
    assert.ok(status.oldestPunch, 'oldestPunch should be present');
    assert.ok(status.newestPunch, 'newestPunch should be present');

    // 5. Verify file persistence on disk
    const queueFile = path.join(tempDir, 'offline_biometric_queue.json');
    assert.ok(fs.existsSync(queueFile), 'Queue file must exist on disk');
    const diskContent = JSON.parse(fs.readFileSync(queueFile, 'utf8'));
    assert.equal(Object.keys(diskContent.pending).length, 2, 'Disk file pending queue must contain 2 punches');
  } finally {
    // Cleanup temporary directory
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('6. API routes strictly lock branchId to authenticated API key', () => {
  const syncRoute = fs.readFileSync(path.join(rootDir, 'src/app/api/biometric/sync/route.ts'), 'utf8');
  const attendanceSyncRoute = fs.readFileSync(path.join(rootDir, 'src/app/api/attendance/biometric/sync/route.ts'), 'utf8');

  // Canonical sync route locks branchId to authenticated credentials
  assert.match(syncRoute, /resolveBiometricBranchId\(auth\.branchId/);
  assert.match(syncRoute, /ingestBiometricPunches/);

  // Legacy attendance sync route delegates securely to canonical handler
  assert.match(attendanceSyncRoute, /handleBiometricSync/);
});

test('7. RealTime FKWeb adapter routes punches directly to ingestBiometricPunches', () => {
  const fkwebRoute = fs.readFileSync(path.join(rootDir, 'src/app/api/biometric/realtime-fkweb/route.ts'), 'utf8');

  // No localhost:34567 loopback
  assert.equal(/127\.0\.0\.1:34567/.test(fkwebRoute), false, 'Must not forward to hardcoded 127.0.0.1:34567');
  assert.match(fkwebRoute, /ingestBiometricPunches/, 'Must call shared ingestion engine directly');
});
