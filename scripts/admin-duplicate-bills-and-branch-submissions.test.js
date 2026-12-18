const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { ADMIN_SLIDES } = require('../src/lib/admin-slides.ts');
const { isAdminPending, reviewCategory } = require('../src/lib/admin-review-queue.ts');
const read = file => fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');

// Resolve the app's @/ alias locally, without changing the process module loader.
const workflows = {};
const compiled = ts.transpileModule(read('lib/admin-branches-workflows.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
new Function('exports', 'require', compiled.outputText)(workflows, id => {
  assert.equal(id, '@/lib/branch-alias-resolver');
  return require('../src/lib/branch-alias-resolver.ts');
});

test('Admin sidebar uses one bills screen and one scoped approval queue', () => {
  const sidebar = read('components/layout/sidebar.tsx');
  assert.ok(sidebar.includes('ADMIN_SLIDES.filter(slide => slide.group === label)'));
  assert.equal(ADMIN_SLIDES.filter(s => s.href === '/dashboard/bill-management').length, 1);
  assert.equal(ADMIN_SLIDES.filter(s => s.href === '/dashboard/bills-approval').length, 0);
  const items = ADMIN_SLIDES.find(s => s.id === 'approvals').tabs;
  assert.equal(items.filter(t => t.href === '/dashboard?tab=approvals&queue=bills').length, 1);
  assert.equal((sidebar.match(/href:\s*['"]\/dashboard\/bills-approval['"]/g) || []).length, 0);
});

test('source rows can be inspected but cannot be sanctioned directly', () => {
  const hub = read('components/dashboard/admin-multi-branch-approvals.tsx');
  assert.match(hub, /salaries\.map[\s\S]*advances\.map[\s\S]*No matching workflow reference/);
  assert.match(hub, /if \(isSyn\)\s*\{\s*throw new Error[\s\S]*processApprovalAction\(req.id/);
  assert.doesNotMatch(hub, /(?:updateSalaryStatus|updateAdvance|updateExpenseStatus)\s*\(|isSynthesized:\s*true/);
  for (const [module, statuses] of Object.entries({
    Salary: ['submitted', 'draft', 'approved'], Advance: ['IN_SUMMARY', 'Draft', 'Pending', 'submitted'],
    Expenditure: ['Pending', 'Approved'],
  })) {
    for (const status of statuses) {
      assert.equal(isAdminPending({ id: 'source', branchId: 'north', module, status }, 'auditor'), false);
    }
  }
});

test('actual workflow merge preserves amounts, branch ownership and distinct request IDs', () => {
  const base = { status: 'Pending', approvalStage: 'admin', branchId: 'north', requestedBy: 'branch' };
  const bill = { ...base, id: 'bill', referenceId: 'po', module: 'Procurement', amount: 25000 };
  const submissions = [
    { id: 'salary', module: 'Salary', amount: 45000, branchId: 'north' },
    { id: 'advance', module: 'Advance', amount: 12000, branchId: 'south' },
    { id: 'expense', module: 'Expenditure', amount: 8500, branchId: 'south' },
    { id: 'po', module: 'Procurement', amount: 25000, branchId: 'north' },
  ].map(row => ({ ...row, status: 'pending_auditor', staffUid: 'branch' }));
  const rows = workflows.mergeApprovalRequests([bill, { ...bill, id: 'revision' }],
    [{ ...bill, amount: 1 }], [...submissions, ...submissions]);
  assert.equal(rows.length, 5);
  const mine = rows.filter(row => isAdminPending(row, 'auditor'));
  assert.deepEqual(mine.map(r => [r.id, reviewCategory(r), r.amount, r.branchId]).sort(), [
    ['advance', 'advances', 12000, 'south'], ['bill', 'bills', 25000, 'north'],
    ['expense', 'bills', 8500, 'south'], ['revision', 'bills', 25000, 'north'],
    ['salary', 'salary', 45000, 'north'],
  ]);
  assert.equal(rows.filter(row => isAdminPending(row, 'branch')).length, 0);
});
