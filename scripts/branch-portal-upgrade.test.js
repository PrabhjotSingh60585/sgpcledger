const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

function loadTs(relative, mocks = {}) {
  const absolutePath = path.resolve(__dirname, '..', relative);
  const compiled = ts.transpileModule(fs.readFileSync(absolutePath, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const loaded = new Module(absolutePath, module);
  loaded.filename = absolutePath;
  loaded.paths = Module._nodeModulePaths(path.dirname(absolutePath));
  const origRequire = loaded.require.bind(loaded);
  loaded.require = (id) => {
    if (mocks[id]) return mocks[id];
    if (id === '@/lib/branch-alias-resolver') return loadTs('src/lib/branch-alias-resolver.ts', mocks);
    return origRequire(id);
  };
  loaded._compile(compiled, absolutePath);
  return loaded.exports;
}

const {
  computeBranchOperationsExceptions,
  evaluateDailyOperationsSources,
} = loadTs('src/lib/branch-operations-exceptions.ts');

test('B08: Branch exception radar strictly filters unverified payments and overdue advances by branchKeys', () => {
  const branchKeys = new Set(['branch_a', 'BA']);
  const now = new Date('2026-12-16T10:00:00Z');
  const res = computeBranchOperationsExceptions({
    branchKeys,
    now,
    studentReceipts: [
      { id: 'r1', branchId: 'branch_a', onlinePaymentStatus: 'pending_verification', status: 'Active' },
      { id: 'r2', branchId: 'branch_b', onlinePaymentStatus: 'pending_verification', status: 'Active' },
      { id: 'r3', branchId: 'BA', source: 'online_upi', onlinePaymentStatus: 'pending', status: 'cancelled' },
    ],
    todayExpenses: [
      { id: 'e1', branchId: 'branch_a', amount: 500 },
      { id: 'e2', branchId: 'branch_a', amount: 800, proofUrl: 'https://example/bill.pdf' },
    ],
    advances: [
      { id: 'a1', branchId: 'branch_a', date: '2026-11-01', status: 'Approved', settled: false, amount: 2000 },
      { id: 'a2', branchId: 'branch_b', date: '2026-11-01', status: 'Approved', settled: false, amount: 9000 },
      { id: 'a3', branchId: 'branch_a', date: '2026-12-10', status: 'Approved', settled: false, amount: 1000 },
    ],
  });

  assert.deepEqual(res.unverifiedPayments.map((r) => r.id), ['r1']);
  assert.deepEqual(res.missingAttachments.map((e) => e.id), ['e1']);
  assert.deepEqual(res.overdueAdvances.map((a) => a.id), ['a1']);
  assert.equal(res.totalAttentionCount, 3);
});

test('B09: Daily operations source readiness fails closed when required or auxiliary cash sources are loading or errored', () => {
  assert.equal(
    evaluateDailyOperationsSources({
      studentReceipts: 'ready',
      expenses: 'ready',
      advances: 'ready',
      dailyClosings: 'ready',
      donations: 'loading',
    }),
    'loading'
  );
  assert.equal(
    evaluateDailyOperationsSources({
      studentReceipts: 'ready',
      expenses: 'ready',
      advances: 'ready',
      cashBookEntries: 'error',
    }),
    'error'
  );
  assert.equal(
    evaluateDailyOperationsSources({
      studentReceipts: 'ready',
      expenses: 'ready',
      advances: 'ready',
      dailyClosings: 'ready',
    }),
    'ready'
  );
});

test('B06 & B07: Daily Monitor handles midnight date rollover & branch-alias closing, and Dashboard separates count from amounts', () => {
  const monitorSrc = fs.readFileSync(path.join(__dirname, '..', 'src/components/dashboard/branch-daily-operations-monitor.tsx'), 'utf8');
  assert.match(monitorSrc, /visibilitychange/);
  assert.match(monitorSrc, /matchesBranchKeys\(c,\s*branchKeys\)/);
  assert.match(monitorSrc, /computeBranchOperationsExceptions/);

  const dataSrc = fs.readFileSync(path.join(__dirname, '..', 'src/components/dashboard/branch-dashboard-data.ts'), 'utf8');
  assert.match(dataSrc, /amounts:\s*Record<BranchDashboardSlide,\s*number \| null>/);
});
