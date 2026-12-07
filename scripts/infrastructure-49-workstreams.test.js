const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function loadTsModule(relPath) {
  const fullPath = path.join(__dirname, '..', relPath);
  const source = fs.readFileSync(fullPath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', compiled);
  fn((id) => require(id), mod, mod.exports, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const ws = loadTsModule('src/lib/infrastructure-workstreams.ts');

test('1. All 49 Infrastructure workstreams (WS-01..WS-49) are registered with unique IDs', () => {
  assert.equal(ws.INFRASTRUCTURE_49_WORKSTREAMS.length, 49);
  const ids = new Set(ws.INFRASTRUCTURE_49_WORKSTREAMS.map((w) => w.id));
  assert.equal(ids.size, 49);
  assert.equal(ws.INFRASTRUCTURE_49_WORKSTREAMS[0].id, 'WS-01');
  assert.equal(ws.INFRASTRUCTURE_49_WORKSTREAMS[48].id, 'WS-49');
});

test('2. WS-03 Land area conversions (Kanal/Marla/Acre/SqFt) and lease expiry work accurately', () => {
  assert.equal(ws.convertLandArea(1, 'kanal', 'marla'), 20);
  assert.equal(ws.convertLandArea(8, 'kanal', 'acre'), 1);
  assert.equal(ws.convertLandArea(1, 'kanal', 'sqft'), 5445);
  assert.equal(ws.isLeaseExpired('2020-01-01', new Date('2026-12-07T00:00:00Z')), true);
  assert.equal(ws.isLeaseExpired('2030-01-01', new Date('2026-12-07T00:00:00Z')), false);
});

test('3. WS-04/06 Room assignment blocks unsafe/closed buildings and capacity breaches', () => {
  assert.equal(ws.canAssignRoom('Unsafe', 'Active', 20, 40).allowed, false);
  assert.equal(ws.canAssignRoom('Good', 'Closed', 20, 40).allowed, false);
  assert.equal(ws.canAssignRoom('Good', 'Active', 45, 40).allowed, false);
  assert.equal(ws.canAssignRoom('Good', 'Active', 35, 40).allowed, true);
});

test('4. WS-13/14 Sanitation ratio and electrical meter rollover calculations handle edge cases', () => {
  assert.equal(ws.computeFunctionalToiletRatio(0, 500), null);
  assert.equal(ws.computeFunctionalToiletRatio(10, 250), 25);
  assert.deepEqual(ws.computeMeterConsumption(99850, 120, 100_000), { consumption: 270, rolledOver: true });
  assert.deepEqual(ws.computeMeterConsumption(1000, 1250, 100_000), { consumption: 250, rolledOver: false });
  assert.deepEqual(ws.computeMeterConsumption(null, 1250), { consumption: null, rolledOver: false });
});

test('5. WS-21/24/30/31/35 Asset tag uniqueness, PM idempotency, MB over-measurement, cycle detection, and compliance rules', () => {
  assert.equal(ws.hasDuplicateAssetTag([{ id: '1', tag: 'QR-101' }], 'qr-101'), true);
  assert.equal(ws.hasDuplicateAssetTag([{ id: '1', tag: 'QR-101' }], 'qr-101', '1'), false);
  assert.equal(ws.buildIdempotentMaintenanceKey('A1', 30, '2026-12-01'), 'pm:A1:30:2026-12-01');

  assert.equal(ws.validateMeasurementEntry(100, 80, 25, false).allowed, false);
  assert.equal(ws.validateMeasurementEntry(100, 80, 25, true).allowed, true);
  assert.equal(ws.validateMeasurementEntry(100, 80, 20, false).allowed, true);

  assert.equal(ws.detectScheduleDependencyCycle([{ id: 'A', dependsOn: ['B'] }, { id: 'B', dependsOn: ['A'] }]), true);
  assert.equal(ws.detectScheduleDependencyCycle([{ id: 'A', dependsOn: ['B'] }, { id: 'B', dependsOn: [] }]), false);

  assert.equal(ws.evaluateComplianceStatus(false, false, '2030-01-01'), 'Pending Evidence');
  assert.equal(ws.evaluateComplianceStatus(true, true, '2030-01-01'), 'Non-Compliant');
  assert.equal(ws.evaluateComplianceStatus(true, false, '2030-01-01'), 'Compliant');
});
