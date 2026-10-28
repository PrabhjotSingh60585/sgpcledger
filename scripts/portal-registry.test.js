const test = require('node:test');
const assert = require('node:assert/strict');

// Canonical role resolution logic mirroring src/lib/portal-registry.ts
function resolvePortalId(effectiveRole, profileRole) {
  const normEffective = String(effectiveRole || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  const normProfile = String(profileRole || '').trim().toLowerCase().replace(/[\s-]+/g, '_');

  if (normEffective === 'superadmin' || normEffective === 'super_admin' || normProfile === 'super_admin' || normProfile === 'superadmin') {
    return 'super_admin';
  }
  if (normProfile === 'assistant_director' || normEffective === 'assistant_director') {
    return 'assistant_director';
  }
  if (normProfile === 'head_office' || normEffective === 'head_office') {
    return 'head_office';
  }
  if (
    normEffective === 'executive' ||
    normProfile === 'executive' ||
    normEffective === 'secretary_education' ||
    normProfile === 'secretary_education'
  ) {
    return 'secretary_education';
  }
  if (normEffective === 'principal' || normProfile === 'principal') {
    return 'principal';
  }
  if (normEffective === 'admin' || normProfile === 'admin' || normEffective === 'auditor' || normProfile === 'auditor') {
    return 'auditor';
  }
  if (
    normEffective === 'branch' ||
    normProfile === 'branch' ||
    normEffective === 'branch_manager' ||
    normProfile === 'branch_manager' ||
    normEffective === 'branch_head' ||
    normProfile === 'branch_head'
  ) {
    return 'branch';
  }
  if (normEffective === 'student' || normProfile === 'student') {
    return 'student';
  }
  return 'staff';
}

test('1. Super Admin resolves to super_admin', () => {
  assert.equal(resolvePortalId('superadmin', 'superadmin'), 'super_admin');
  assert.equal(resolvePortalId('super_admin', undefined), 'super_admin');
});

test('2. Auditor & Admin resolve to auditor', () => {
  assert.equal(resolvePortalId('admin', 'admin'), 'auditor');
  assert.equal(resolvePortalId('auditor', 'auditor'), 'auditor');
});

test('3. Executive resolves to secretary_education', () => {
  assert.equal(resolvePortalId('executive', 'executive'), 'secretary_education');
  assert.equal(resolvePortalId('executive', 'secretary_education'), 'secretary_education');
});

test('4. Assistant Director resolves to assistant_director', () => {
  assert.equal(resolvePortalId('executive', 'assistant_director'), 'assistant_director');
  assert.equal(resolvePortalId('assistant_director', 'assistant_director'), 'assistant_director');
});

test('5. Head Office resolves to head_office', () => {
  assert.equal(resolvePortalId('head_office', 'head_office'), 'head_office');
  assert.equal(resolvePortalId('user', 'head_office'), 'head_office');
});

test('6. Principal resolves to principal', () => {
  assert.equal(resolvePortalId('principal', 'principal'), 'principal');
});

test('7. Branch Manager & Branch aliases resolve to branch', () => {
  assert.equal(resolvePortalId('branch', 'branch'), 'branch');
  assert.equal(resolvePortalId('branch_manager', 'branch_manager'), 'branch');
  assert.equal(resolvePortalId('branch-head', 'branch_head'), 'branch');
});

test('8. Staff & User default to staff', () => {
  assert.equal(resolvePortalId('user', 'user'), 'staff');
  assert.equal(resolvePortalId('staff', 'staff'), 'staff');
  assert.equal(resolvePortalId('', ''), 'staff');
});

test('9. Student resolves to student', () => {
  assert.equal(resolvePortalId('student', 'student'), 'student');
});
