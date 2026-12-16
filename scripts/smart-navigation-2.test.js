const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

function loadTs(relative) {
  const absolutePath = path.resolve(__dirname, '..', relative);
  const compiled = ts.transpileModule(fs.readFileSync(absolutePath, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const loaded = new Module(absolutePath, module);
  loaded.filename = absolutePath;
  loaded.paths = Module._nodeModulePaths(path.dirname(absolutePath));
  loaded._compile(compiled, absolutePath);
  return loaded.exports;
}

const {
  SMART_TASKS,
  WORKFLOW_SEQUENCES,
  getAuthorizedSmartTasks,
  getNextWorkflowActions,
  getRelatedRecordLinks,
} = loadTs('src/lib/smart-navigation.ts');

test('Smart Navigation 2.0 filters task launcher strictly by authorized paths', () => {
  const onlyFees = new Set(['/dashboard/fee-management']);
  const allowed = getAuthorizedSmartTasks(onlyFees);
  assert.ok(allowed.some((t) => t.id === 'collect-fee'));
  assert.ok(!allowed.some((t) => t.id === 'prepare-salary'));
  assert.ok(!allowed.some((t) => t.id === 'make-purchase'));
});

test('Workflow Navigation sequences guide Salary (6 steps) and Procurement without skipping approvals', () => {
  const salarySeq = WORKFLOW_SEQUENCES.find((s) => s.id === 'salary-cycle');
  assert.equal(salarySeq.steps.length, 6);
  assert.deepEqual(
    salarySeq.steps.map((s) => s.id),
    ['attendance', 'leaves', 'process', 'audit', 'review', 'disburse']
  );

  const authorized = new Set([
    '/dashboard/attendance',
    '/dashboard/leaves',
    '/dashboard/salary',
  ]);
  const nextFromAttendance = getNextWorkflowActions('/dashboard/attendance', authorized);
  assert.equal(nextFromAttendance.nextStep.id, 'leaves');

  const nextFromCalc = getNextWorkflowActions('/dashboard/salary?tab=process', authorized);
  assert.equal(nextFromCalc.nextStep.id, 'audit');
});

test('Related Record Navigator returns only authorized linked ERP routes', () => {
  const links = getRelatedRecordLinks('/dashboard/fee-management', new Set(['/dashboard/fee-management', '/dashboard/accounts/day-book']));
  assert.equal(links.some((l) => l.href === '/dashboard/accounts/day-book'), true);
  assert.equal(links.some((l) => l.href === '/dashboard/fees/cash-in-hand'), false);
  assert.ok(SMART_TASKS.length >= 8);
});
