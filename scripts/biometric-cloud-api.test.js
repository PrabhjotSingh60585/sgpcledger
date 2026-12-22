import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  evaluateCloudBiometricDiagnostics,
  DEPRECATED_BIOMETRIC_METHODS,
} from '../src/lib/biometric-cloud-diagnostics.ts';

test('evaluateCloudBiometricDiagnostics never reports Connected without real sync delivery', () => {
  const noDb = evaluateCloudBiometricDiagnostics({ firestoreOk: false, hasApiKey: true, branchId: 'B1' });
  assert.equal(noDb.status, 'error');

  const noKey = evaluateCloudBiometricDiagnostics({ firestoreOk: true, hasApiKey: false, branchId: 'B1' });
  assert.equal(noKey.status, 'misconfigured');

  const awaiting = evaluateCloudBiometricDiagnostics({ firestoreOk: true, hasApiKey: true, branchId: 'B1' });
  assert.equal(awaiting.status, 'awaiting_first_sync');
  assert.equal(awaiting.mode, 'webhook_push_only');

  const failed = evaluateCloudBiometricDiagnostics({
    firestoreOk: true,
    hasApiKey: true,
    branchId: 'B1',
    lastDeliveryAt: '2026-12-22T10:00:00Z',
    lastDeliverySuccess: false,
  });
  assert.equal(failed.status, 'error');

  const connected = evaluateCloudBiometricDiagnostics({
    firestoreOk: true,
    hasApiKey: true,
    branchId: 'B1',
    lastDeliveryAt: '2026-12-22T10:05:00Z',
    lastDeliverySuccess: true,
    recordsReceived: 10,
    recordsSaved: 8,
    recordsDuplicated: 2,
    recordsRejected: 0,
  });
  assert.equal(connected.status, 'connected');
  assert.equal(connected.metrics.saved, 8);
  assert.ok(DEPRECATED_BIOMETRIC_METHODS.length >= 4);
});

test('UnifiedBiometricSetupHub mounts BiometricCloudControlCentre and removes legacy DesktopDirectBiometricHub', () => {
  const hubSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/salary/unified-biometric-setup-hub.tsx'), 'utf8');
  const ccSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/salary/biometric-cloud-control-centre.tsx'), 'utf8');
  assert.doesNotMatch(hubSrc, /DesktopDirectBiometricHub/);
  assert.match(hubSrc, /BiometricCloudControlCentre/);
  assert.match(ccSrc, /\/api\/biometric\/sync/);
  assert.match(ccSrc, /Biometric Cloud Control Centre/);
});

test('/api/biometric/test removes MySQL and ZKLib socket probing', () => {
  const src = fs.readFileSync(path.join(process.cwd(), 'src/app/api/biometric/test/route.ts'), 'utf8');
  assert.doesNotMatch(src, /mysql2\/promise/);
  assert.doesNotMatch(src, /node-zklib/);
  assert.match(src, /evaluateCloudBiometricDiagnostics/);
});

test('GET /api/biometric/sync supports server-side date/employee/device filtering and returns discoveredDevices', () => {
  const src = fs.readFileSync(path.join(process.cwd(), 'src/app/api/biometric/sync/route.ts'), 'utf8');
  assert.match(src, /fromDate/);
  assert.match(src, /toDate/);
  assert.match(src, /discoveredDevices/);
  assert.match(src, /serialNumber/);
});
