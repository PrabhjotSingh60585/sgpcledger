const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (file) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');
const route = read('src/app/api/institutional-operations/route.ts');
const ui = read('src/components/institutional-operations/institutional-operations-hub.tsx');
const sidebar = read('src/components/layout/sidebar.tsx');
const registry = read('src/lib/central-permission-registry.ts');
const granular = read('src/lib/granular-permissions.ts');

test('institutional operations API verifies Firebase identity and active account status', () => {
  assert.match(route, /verifyIdToken\(token\)/);
  assert.match(route, /\['suspended', 'deleted', 'inactive'\]/);
  assert.match(route, /twoFactorEnabled/);
  assert.match(route, /twoFactorVerifiedAt/);
});

test('institutional operations uses an explicit register allowlist', () => {
  assert.match(route, /welfare: 'student_welfare_cases'/);
  assert.match(route, /facilities: 'facility_work_orders'/);
  assert.match(route, /compliance: 'institutional_compliance_items'/);
  assert.match(route, /if \(!\(type in COLLECTIONS\)\)/);
});

test('branch users are restricted to their own branch on reads and writes', () => {
  assert.match(route, /function resolveBranch\(context: OperationsContext/);
  assert.match(route, /(context\.branchId|own) && \(!requested \|\| requested\.toLowerCase\(\) === (context\.branchId|own)\.toLowerCase\(\)/);
  assert.match(route, /Cross-branch access denied/);
  assert.match(route, /Branch scope mismatch/);
});

test('create and status changes generate server-side audit records', () => {
  assert.match(route, /batch\.create\(auditRef/);
  assert.match(route, /tx\.create\(auditRef/);
  assert.match(route, /runTransaction/);
  assert.match(route, /reason of at least 8 characters/);
  assert.match(route, /open: \['in_review', 'in_progress', 'awaiting_evidence', 'rejected'\]/);
  assert.match(route, /parsed\.toISOString\(\)\.slice\(0, 10\) === value/);
  assert.match(route, /reopening a completed record requires central authorization/i);
});

test('operations UI uses authenticated API requests and exposes all three registers', () => {
    assert.match(ui, /Authorization.*Bearer/);
  assert.match(ui, /Student Welfare/);
  assert.match(ui, /Facilities & Maintenance/);
  assert.match(ui, /Compliance Register/);
  assert.match(sidebar, /\/dashboard\/institutional-operations/);
  assert.match(registry, /id: 'institutional_operations'/);
  assert.match(granular, /id: 'institutional_operations'/);
});
