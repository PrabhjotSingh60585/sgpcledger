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

test('2. Web App keeps offline import and exposes secure third-party cloud webhook setup', () => {
  const hubPath = path.join(rootDir, 'src/components/salary/unified-biometric-setup-hub.tsx');
  const offlineImporterPath = path.join(rootDir, 'src/components/salary/offline-biometric-importer.tsx');
  assert.ok(fs.existsSync(hubPath), 'unified-biometric-setup-hub.tsx must exist');
  assert.ok(fs.existsSync(offlineImporterPath), 'offline-biometric-importer.tsx must exist');

  const content = fs.readFileSync(hubPath, 'utf8');
  assert.match(content, /electronAPI/, 'Must detect desktop runtime via window.electronAPI');
  assert.match(content, /<DesktopDirectBiometricHub/, 'Must render Desktop Hub only on Desktop');
  assert.match(content, /<OfflineBiometricImporter/, 'Must keep Offline USB & File Import available in Web App');
  assert.equal(/<WebOnlineBiometricHub/.test(content), false, 'Must not render duplicate WebOnlineBiometricHub');
  assert.equal(/Legacy Cloud Webhook API/.test(content), false, 'Must not show duplicate Legacy Cloud Webhook switcher');
  assert.match(content, /onOpenApiSettings/, 'Must expose a way to open the existing webhook settings from Web App');

  const attendanceTab = fs.readFileSync(path.join(rootDir, 'src/app/dashboard/salary/attendance-tab.tsx'), 'utf8');
  assert.match(attendanceTab, /onOpenApiSettings=\{\(\) => setBiometricApiOpen\(true\)\}/, 'Must wire the Web App settings action to its API dialog');
  for (const field of ['employee_code', 'log_datetime', 'log_time', 'downloaded_at', 'device_sn']) {
    assert.ok(attendanceTab.includes(field), `Third-party webhook setup must document ${field}`);
  }
  assert.match(attendanceTab, /Request Method<\/span><b>POST<\/b>/, 'Must document the supported POST request method');
  assert.match(attendanceTab, /application\/json/, 'Must document the supported JSON request body');
});

test('3. Desktop Direct Biometric Hub provides ONLY ONE Online Biometric Pull Center with all SDK_Php_Mongo parameters, Live Auto-Refresh, and preserved Offline Method', () => {
  const desktopHubPath = path.join(rootDir, 'src/components/salary/desktop-direct-biometric-hub.tsx');
  assert.ok(fs.existsSync(desktopHubPath), 'desktop-direct-biometric-hub.tsx must exist');

  const content = fs.readFileSync(desktopHubPath, 'utf8');

  // Single consolidated Online Pull Center + Preserved Offline Method
  assert.match(content, /Online Biometric Pull Center/, 'Must expose the single Online Biometric Pull Center');
  assert.match(content, /<OfflineBiometricImporter/, 'Must preserve Offline USB & File Import method');
  assert.match(content, /Offline Attendance Queue &amp; Cloud Synchronization/, 'Must preserve Offline Queue');

  // All SDK_Php_Mongo & LAN setting parameters + Live Auto-Refresh
  assert.match(content, /autoRefreshEnabled/, 'Must support live auto-refresh toggle');
  assert.match(content, /autoRefreshSec/, 'Must support configurable live refresh interval');
  assert.match(content, /alternateIoMode/, 'Must support SDK_Php_Mongo server alternating IN/OUT setting');
  assert.match(content, /logFromDate/, 'Must support GET_LOG_DATA begin_time date parameter');
  assert.match(content, /logToDate/, 'Must support GET_LOG_DATA end_time date parameter');
  assert.match(content, /fkBinDataLib/, 'Must support fk_bin_data_lib parameter');
  assert.match(content, /mongoUri/, 'Must support Mongo bridge URI parameter');
  assert.match(content, /\/api\/biometric\/commands/, 'Must dispatch SDK commands via /api/biometric/commands');

  // Desktop IPC integration
  assert.match(content, /electronAPI\.testBiometricTcp/, 'Must connect to Electron TCP testing IPC');
  assert.match(content, /electronAPI\.getBiometricQueueStatus/, 'Must connect to Electron Queue Status IPC');
  assert.match(content, /electronAPI\.flushBiometricQueue/, 'Must connect to Electron Flush Queue IPC');
});

test('4. Backend FKWeb route supports SDK_Php_Mongo receive_cmd, send_cmd_result, and GET_LOG_DATA parsing', () => {
  const fkHelper = fs.readFileSync(path.join(rootDir, 'src/lib/biometric-fk-server.ts'), 'utf8');
  const fkRoute = fs.readFileSync(path.join(rootDir, 'src/app/api/biometric/realtime-fkweb/route.ts'), 'utf8');
  const cmdRoute = fs.readFileSync(path.join(rootDir, 'src/app/api/biometric/commands/route.ts'), 'utf8');

  assert.match(fkHelper, /encodeFkCommString/, 'Must export BSComm command encoder');
  assert.match(fkHelper, /extractAllLeadingJsons/, 'Must export multi-record log extractor');
  assert.match(fkHelper, /parseFkUserIdList/, 'Must export user ID list parser');
  assert.match(fkRoute, /encodeFkCommString/, 'FKWeb receive_cmd must encode pending commands');
  assert.match(fkRoute, /GET_LOG_DATA/, 'FKWeb send_cmd_result must handle GET_LOG_DATA');
  assert.match(fkRoute, /GET_USER_ID_LIST/, 'FKWeb send_cmd_result must handle GET_USER_ID_LIST');
  assert.match(fkRoute, /alternateIoMode/, 'FKWeb realtime_glog must honor alternateIoMode setting');
  assert.match(cmdRoute, /GET_LOG_DATA/, 'Commands API must support queueing GET_LOG_DATA');
  assert.match(cmdRoute, /SET_TIME/, 'Commands API must support queueing SET_TIME');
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

test('8. Webhook connection test validates the biometric API key without ingesting punches', () => {
  const testRoute = fs.readFileSync(path.join(rootDir, 'src/app/api/biometric/test/route.ts'), 'utf8');
  const attendanceTab = fs.readFileSync(path.join(rootDir, 'src/app/dashboard/salary/attendance-tab.tsx'), 'utf8');

  assert.match(testRoute, /if \(type === 'webhook'\)/, 'Must handle webhook credential checks separately');
  assert.match(testRoute, /authenticateBiometricRequest\(req, \{ enforceIpWhitelist: false \}\)/, 'Diagnostics must validate credentials without applying the external device IP policy');
  assert.match(testRoute, /Webhook API key and branch access verified/, 'Must confirm the key and branch scope');
  assert.equal(/ingestBiometricPunches/.test(testRoute), false, 'Connection test must not write test attendance punches');
  assert.match(attendanceTab, /'Authorization': `Bearer \$\{apiKey\.key\}`/, 'Must send the generated biometric key for webhook validation');
  assert.match(attendanceTab, /disabled=\{isTestingKey \|\| !apiKey\.key\}/, 'Must disable testing when the saved key is not available');
});

test('9. Web attendance avoids SQL setup and syncs mapped punches into shared salary and academic attendance data', () => {
  const attendanceTab = fs.readFileSync(path.join(rootDir, 'src/app/dashboard/salary/attendance-tab.tsx'), 'utf8');
  const individualAttendance = fs.readFileSync(path.join(rootDir, 'src/app/dashboard/salary/individual-attendance-tab.tsx'), 'utf8');
  const detailedAttendance = fs.readFileSync(path.join(rootDir, 'src/app/dashboard/salary/detailed-attendance-report.tsx'), 'utf8');
  const mapping = fs.readFileSync(path.join(rootDir, 'src/lib/biometric-employee-mapping.ts'), 'utf8');
  const autoProcess = fs.readFileSync(path.join(rootDir, 'src/lib/attendance-auto-process.ts'), 'utf8');
  const ingest = fs.readFileSync(path.join(rootDir, 'src/lib/attendance-ingest.ts'), 'utf8');
  const setupHub = fs.readFileSync(path.join(rootDir, 'src/components/salary/unified-biometric-setup-hub.tsx'), 'utf8');

  assert.doesNotMatch(attendanceTab, /value="mysql"|value="advanced-sql"|<BiometricSqlConsole/, 'Web setup must not expose SQL configuration or console tabs');
  assert.doesNotMatch(individualAttendance, /sql-webhook|live_pull_sql/i, 'Individual web attendance reports must use saved attendance logs');
  assert.doesNotMatch(detailedAttendance, /sql-webhook|Sync Logs/i, 'Detailed web reports must use the shared saved attendance matrix');
  assert.match(mapping, /nameMatches\.length === 1/, 'Name mapping must be unique to avoid assigning ambiguous staff');
  assert.match(autoProcess, /mappedLogUpdates/, 'Automatic processing must persist resolved employee IDs on punch logs');
  assert.match(autoProcess, /matrixRef\.set/, 'Automatic processing must publish the shared matrix consumed by Salary and Academics');
  assert.match(ingest, /validPunches\.length > 0 && affectedPeriods\.size > 0/, 'Every connected punch batch must refresh its attendance periods, including duplicates');
  assert.match(setupHub, /Salary and Academics/, 'Web setup must explain where matched attendance is applied');
});
