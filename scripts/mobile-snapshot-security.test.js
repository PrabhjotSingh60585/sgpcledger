const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const snapshot = fs.readFileSync(path.join(__dirname, '../src/app/api/mobile/v1/snapshot/route.ts'), 'utf8');
const identity = fs.readFileSync(path.join(__dirname, '../src/app/api/mobile/v1/identity/route.ts'), 'utf8');

test('mobile routes verify revoked Firebase tokens and require current-session 2FA', () => {
  for (const source of [snapshot, identity]) {
    assert.match(source, /verifyIdToken\([^\n]+, true\)/);
    assert.match(source, /twoFactorVerifiedAt/);
    assert.match(source, /auth_time/);
  }
});
test('mobile identity is resolved from UID-linked ERP dossiers', () => {
  for (const source of [snapshot, identity]) {
    assert.match(source, /portalUserId/);
    assert.match(source, /userId/);
    assert.match(source, /decoded\.uid|token\.uid/);
  }
});
test('mobile snapshots retain size limits and field allowlist', () => {
  assert.match(snapshot, /1024 \* 1024/);
  assert.match(snapshot, /allowedFields/);
  assert.match(snapshot, /limit\(501\)/);
});
test('student academic content checks publication and targeting', () => {
  assert.match(snapshot, /targetStudentIds/);
  assert.match(snapshot, /sections/);
  assert.match(snapshot, /published/);
  assert.match(snapshot, /publicationStatus/);
});
test('legacy records enforce branch scope', () => {
  assert.match(snapshot, /ownership\.get\(identifier\)\?\.has\(branch\)/);
  assert.match(snapshot, /studentBranches/);
  assert.match(snapshot, /staffBranches/);
});
test('snapshot never accepts caller-selected identity parameters', () => {
  assert.doesNotMatch(snapshot, /searchParams\.get\(['"](?:studentId|employeeId|uid|branchId)['"]\)/);
});
