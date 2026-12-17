const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

test('G01: Enterprise Phase 0 capability inventory and G01-G31 gate register are valid', () => {
  const inventory = fs.readFileSync(path.join(ROOT, 'docs/enterprise/enterprise-capability-inventory.md'), 'utf8');
  const baseline = fs.readFileSync(path.join(ROOT, 'docs/enterprise/enterprise-phase0-baseline.md'), 'utf8');
  const gates = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/enterprise/enterprise-release-gates.json'), 'utf8'));

  assert.equal(inventory.includes('dcdc87df189b2100efff03264dc73445b09449e9'), true);
  assert.equal(baseline.includes('NEXT_PUBLIC_GMAIL_APP_PASSWORD'), true);
  assert.equal(gates.gates.length, 31);
  assert.equal(gates.gates[0].id, 'G01');
  assert.equal(gates.gates[0].status, 'PASS');
  assert.equal(gates.gates[30].id, 'G31');
  assert.equal(gates.gates[30].status, 'NOT-RUN');

  const permMatrix = fs.readFileSync(path.join(ROOT, 'docs/enterprise/role-tenant-permission-matrix.md'), 'utf8');
  const tenantAdr = fs.readFileSync(path.join(ROOT, 'docs/enterprise/tenant-architecture-and-migration-adr.md'), 'utf8');
  const opsRunbook = fs.readFileSync(path.join(ROOT, 'docs/enterprise/operations-dr-and-handover-runbook.md'), 'utf8');
  assert.equal(permMatrix.includes('PortalId'), true);
  assert.equal(tenantAdr.includes('approval_requests'), true);
  assert.equal(opsRunbook.includes('npm run test:release-validation'), true);
});
