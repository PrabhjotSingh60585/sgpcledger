import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  extractDeviceIdentity,
  verifyRegisteredDeviceBranch,
  detectDuplicateDeviceRegistrations,
} from '../src/lib/biometric-device-identity.ts';

const registry = [
  {
    id: 'doc-1',
    deviceId: 'RT-DEV-1001',
    cloudDeviceId: 'CLOUD-A1',
    serialNumber: 'T304F-SN-9901',
    branchId: 'BR-01',
    status: 'active',
  },
  {
    id: 'doc-2',
    deviceId: 'RT-DEV-2002',
    serialNumber: 'T304F-SN-9902',
    branchId: 'BR-02',
    status: 'inactive',
  },
];

test('extractDeviceIdentity never accepts generic BIOMETRIC_DEVICE placeholders', () => {
  assert.equal(extractDeviceIdentity({}).isPresent, false);
  assert.equal(extractDeviceIdentity({ dev_id: 'BIOMETRIC_DEVICE' }).isPresent, false);
  const real = extractDeviceIdentity({ dev_id: 'RT-DEV-1001', device_sn: 'T304F-SN-9901' });
  assert.equal(real.isPresent, true);
  assert.equal(real.serialNumber, 'T304F-SN-9901');
  assert.equal(real.rawDeviceId, 'RT-DEV-1001');
});

test('verifyRegisteredDeviceBranch enforces registration, active status, employee separation, and branch ownership', () => {
  const missing = verifyRegisteredDeviceBranch({
    extracted: extractDeviceIdentity({}),
    authenticatedBranchId: 'BR-01',
    devices: registry,
  });
  assert.equal(missing.ok, false);
  assert.equal(missing.code, 'missing_device_identity');

  const empAsDev = verifyRegisteredDeviceBranch({
    extracted: extractDeviceIdentity({ dev_id: 'EMP-77' }),
    authenticatedBranchId: 'BR-01',
    employeeBiometricId: 'EMP-77',
    devices: registry,
  });
  assert.equal(empAsDev.ok, false);
  assert.equal(empAsDev.code, 'employee_id_as_device_id');

  const crossBranch = verifyRegisteredDeviceBranch({
    extracted: extractDeviceIdentity({ dev_id: 'RT-DEV-1001' }),
    authenticatedBranchId: 'BR-99',
    devices: registry,
  });
  assert.equal(crossBranch.ok, false);
  assert.equal(crossBranch.code, 'cross_branch_mismatch');

  const inactive = verifyRegisteredDeviceBranch({
    extracted: extractDeviceIdentity({ dev_id: 'RT-DEV-2002' }),
    authenticatedBranchId: 'BR-02',
    devices: registry,
  });
  assert.equal(inactive.ok, false);
  assert.equal(inactive.code, 'device_inactive');

  const valid = verifyRegisteredDeviceBranch({
    extracted: extractDeviceIdentity({ device_sn: 'T304F-SN-9901' }),
    authenticatedBranchId: 'BR-01',
    employeeBiometricId: 'EMP-77',
    devices: registry,
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.device.id, 'doc-1');
});

test('detectDuplicateDeviceRegistrations flags duplicate active serial/device IDs', () => {
  const dupes = detectDuplicateDeviceRegistrations([
    { id: 'd1', deviceId: 'RT-1', serialNumber: 'SN-1', branchId: 'BR-01', status: 'active' },
    { id: 'd2', deviceId: 'RT-2', serialNumber: 'SN-1', branchId: 'BR-02', status: 'active' },
  ]);
  assert.deepEqual(dupes, ['SN-1']);
});

test('attendance-ingest.ts removes silent BIOMETRIC_DEVICE fallback', () => {
  const src = fs.readFileSync(path.join(process.cwd(), 'src/lib/attendance-ingest.ts'), 'utf8');
  assert.doesNotMatch(src, /'BIOMETRIC_DEVICE'/);
  assert.match(src, /extractDeviceIdentity/);
});
