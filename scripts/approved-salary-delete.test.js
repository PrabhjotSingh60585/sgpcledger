const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (file) => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
const api = read('src/app/api/salary/approved-records/delete/route.ts');
const ui = read('src/app/dashboard/salary/approvals-tab.tsx');
const report = read('src/app/dashboard/reports/approved-salary/page.tsx');
const table = read('src/app/dashboard/salary/full-review-tab.tsx');
const rules = read('firestore.rules');

test('approved salary deletion requires branch session and second factor', () => {
  assert.match(api, /getRequestPrincipal\(request\)/);
  assert.match(api, /hasCompletedAccountingTwoFactor\(request, principal\)/);
  assert.match(api, /BRANCH_LOGIN_ROLES/);
  assert.match(api, /branchIdentifiers\.has\(owningBranch\.toLowerCase\(\)\)/);
});

test('only an unposted, unlocked approved salary can be deleted', () => {
  assert.match(api, /salary\.isLocked/);
  assert.match(api, /journalSnapshot\.exists/);
  assert.match(api, /event\.journalEntryId/);
  assert.match(api, /tx\.delete\(salaryRef\)/);
  assert.match(api, /salary_deleted_records/);
  assert.match(api, /APPROVED_SALARY_DELETED_BY_BRANCH/);
});

test('approved salary Delete is branch-scoped in the table', () => {
  assert.match(ui, /canDeleteApprovedSalary/);
  assert.match(ui, /actions=\{isBranch \? \['preview', 'delete'\] : \['preview'\]\}/);
  assert.match(ui, /api\/salary\/approved-records\/delete/);
  assert.match(table, /\(!canDelete \|\| canDelete\(salary\)\)/);
});

test('approved salary report also shows branch-only delete with confirmation', () => {
  assert.match(report, /canDeleteApprovedSalary\(s\)/);
  assert.match(report, /handleDeleteApprovedSalary\(s\.id\)/);
  assert.match(report, /<AlertDialog>/);
  assert.match(report, /isBranch && <TableHead/);
});

test('direct Firestore deletion of approved payroll is disabled', () => {
  const salaryRules = rules.slice(rules.indexOf('match /salaries/{id}'), rules.indexOf('match /dispatch_letters/{id}'));
  assert.match(salaryRules, /resource\.data\.status != 'approved'/);
});
