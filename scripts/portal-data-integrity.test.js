/**
 * Regression tests for the Auditor/Admin portal data integrity plan.
 * Run with: node --test scripts/portal-data-integrity.test.js
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');

function transpile(relPath, customRequire = require) {
  const abs = path.join(root, relPath);
  const source = fs.readFileSync(abs, 'utf8');
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
      jsx: ts.JsxEmit.React,
    },
    fileName: abs,
  }).outputText;
  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', output);
  fn(customRequire, mod, mod.exports);
  return mod.exports;
}

function loadCacheIdentity() {
  return transpile('src/firebase/firestore/cache-identity.ts');
}

function loadUseCollection(identity = loadCacheIdentity()) {
  return transpile('src/firebase/firestore/use-collection.tsx', (req) => {
    if (req === 'react') return require('react');
    if (req === 'firebase/firestore') return {};
    if (req === '@/firebase/error-emitter') return { errorEmitter: { emit() {} } };
    if (req === '@/firebase/errors') return { FirestorePermissionError: class extends Error {} };
    if (req === './cache-identity') return identity;
    return require(req);
  });
}

function loadPortalScope() {
  return transpile('src/lib/portal-scope.ts');
}

function loadAliasResolver() {
  return transpile('src/lib/branch-alias-resolver.ts');
}

function loadReportAdapter() {
  const alias = loadAliasResolver();
  const definition = {
    title: 'Test report',
    description: 'Test report',
    fields: [
      { id: 'class_name', label: 'Class', type: 'text' },
      { id: 'student_count', label: 'Active Students', type: 'number' },
      { id: 'gross_demand', label: 'Gross Demand', type: 'currency' },
      { id: 'concessions', label: 'Concessions', type: 'currency' },
      { id: 'net_demand', label: 'Net Demand', type: 'currency' },
      { id: 'actual_collected', label: 'Collected', type: 'currency' },
      { id: 'pending_outstanding', label: 'Outstanding', type: 'currency' },
    ],
  };
  return transpile('src/lib/reporting/universal-report-data-adapter.ts', (req) => {
    if (req === './report-types') return {};
    if (req === '@/lib/report-designer/report-registry') {
      return { getReportDefinition: () => definition };
    }
    if (req === '@/lib/branch-alias-resolver') return alias;
    if (req === '@/lib/accounting/tally-statements') {
      return {
        buildTallyBalanceSheet: () => ({ liabilities: [], equity: [], assets: [], netProfit: 0, netLoss: 0 }),
        buildTallyBookRegister: () => [],
        buildTallyTrialBalance: () => ({ rows: [] }),
      };
    }
    return require(req);
  });
}

test('S01: portal scope is explicit and rejects unauthorized institutions', () => {
  const { resolvePortalScope, isBranchInScope, assertBranchInScope } = loadPortalScope();

  const all = resolvePortalScope({
    selectedBranchId: null,
    authorizedBranchIds: ['A', 'B'],
    directoryReady: true,
  });
  assert.deepEqual(all, { mode: 'ALL_AUTHORIZED', authorizedBranchIds: ['A', 'B'] });
  assert.equal(isBranchInScope(all, 'A'), true);
  assert.equal(isBranchInScope(all, 'C'), false);

  const one = resolvePortalScope({
    selectedBranchId: 'B',
    authorizedBranchIds: ['A', 'B'],
    directoryReady: true,
  });
  assert.deepEqual(one, { mode: 'ONE_INSTITUTION', branchId: 'B' });
  assert.equal(isBranchInScope(one, 'A'), false);
  assert.equal(assertBranchInScope(one, 'B'), 'B');
  assert.throws(() => assertBranchInScope(one, 'A'), /outside the authorized portal scope/);

  const bad = resolvePortalScope({
    selectedBranchId: 'C',
    authorizedBranchIds: ['A', 'B'],
    directoryReady: true,
  });
  assert.equal(bad.mode, 'UNRESOLVED');
  assert.equal(isBranchInScope(bad, 'A'), false);

  const loading = resolvePortalScope({
    selectedBranchId: 'A',
    authorizedBranchIds: ['A'],
    directoryReady: false,
  });
  assert.equal(loading.mode, 'UNRESOLVED');
});

test('S03: query cache key separates collection group, limit, filter, cursor and principal', () => {
  const identity = loadCacheIdentity();
  const { getQueryCacheKey, clearGlobalQueryCache } = loadUseCollection(identity);
  identity.resetCacheIdentityForTests();

  const makeQuery = (overrides = {}) => ({
    type: 'query',
    firestore: { _databaseId: { projectId: 'proj', database: '(default)' } },
    _query: {
      path: { canonicalString: () => 'parties' },
      collectionGroup: overrides.collectionGroup ?? { canonicalString: () => 'parties' },
      explicitOrderBy: overrides.order ?? [{ field: { canonicalString: () => 'date' }, dir: 'desc' }],
      filters: overrides.filters ?? [{ field: { canonicalString: () => 'branchId' }, op: '==', value: { value: 'A' } }],
      limit: overrides.limit ?? 10,
      limitType: 'First',
      ...(overrides.startAt ? { startAt: overrides.startAt } : {}),
      ...(overrides.endAt ? { endAt: overrides.endAt } : {}),
    },
  });

  const base = makeQuery();
  const equivalent = makeQuery();
  assert.equal(getQueryCacheKey(base), getQueryCacheKey(equivalent));

  assert.notEqual(getQueryCacheKey(base), getQueryCacheKey(makeQuery({ collectionGroup: { canonicalString: () => 'advances' } })));
  assert.notEqual(getQueryCacheKey(base), getQueryCacheKey(makeQuery({ limit: 100 })));
  assert.notEqual(
    getQueryCacheKey(base),
    getQueryCacheKey(makeQuery({ filters: [{ field: { canonicalString: () => 'branchId' }, op: '==', value: { value: 'B' } }] })),
  );
  assert.notEqual(getQueryCacheKey(base), getQueryCacheKey(makeQuery({ startAt: { fields: [{ canonicalString: () => 'doc-1' }], before: true } })));
  assert.notEqual(getQueryCacheKey(base), getQueryCacheKey(makeQuery({ order: [{ field: { canonicalString: () => 'date' }, dir: 'asc' }] })));

  identity.setCachePrincipal('user-a');
  const userAKey = getQueryCacheKey(base);
  identity.setCachePrincipal('user-b');
  const userBKey = getQueryCacheKey(base);
  assert.notEqual(userAKey, userBKey);

  clearGlobalQueryCache();
  assert.notEqual(userBKey, getQueryCacheKey(base));
});

test('S04: authoritative owner wins over creator; missing owner is quarantined', () => {
  const { matchesBranchKeys, resolveBranchKeys } = loadAliasResolver();
  const keysA = resolveBranchKeys('A');

  assert.equal(
    matchesBranchKeys({ branchId: 'B', createdBy: 'A', userId: 'A' }, keysA),
    false,
    'A creator must not pull a branch-B record into branch A',
  );
  assert.equal(matchesBranchKeys({ createdBy: 'A', userId: 'A' }, keysA), false);
  assert.equal(matchesBranchKeys({ branchId: 'A' }, keysA), true);
  assert.equal(matchesBranchKeys({ branchCode: 'A' }, keysA), true);
  assert.equal(matchesBranchKeys({ branchId: 'B' }, keysA, 'B'), false);
  assert.equal(matchesBranchKeys(null, keysA), false);
});

test('S05: accounting sync requires an explicit branch and never auto-seeds missing remote data', () => {
  const source = fs.readFileSync(path.join(root, 'src/lib/server-accounting-sync.ts'), 'utf8');
  assert.doesNotMatch(source, /activeBranchScope\s*\|\|\s*'central'/);
  assert.doesNotMatch(source, /branchId\s*\|\|\s*'central'/);
  assert.doesNotMatch(source, /localStorage\.getItem\(/);
  const missingBranch = source.match(/if \(!snap\.exists\(\)\) \{([\s\S]*?)\r?\n\s*return;\r?\n\s*\}/);
  assert.ok(missingBranch, 'Missing remote snapshot branch must exist');
  assert.doesNotMatch(missingBranch[1], /writeScopedDataset|setItem|dispatchEvent/);
  assert.doesNotMatch(source, /writeScopedDataset\(dataset,\s*\[\]/);
  assert.match(source, /if \(!isValidBranch\(branchId\)\)[\s\S]*?return \(\) => \{\};/);

  const listeners = [];
  const localWrites = [];
  const events = [];
  const previousWindow = global.window;
  global.window = {
    localStorage: {
      setItem(key, value) {
        localWrites.push({ key, value });
      },
    },
    dispatchEvent(event) {
      events.push(event.type);
    },
  };
  let sync;
  try {
    sync = transpile('src/lib/server-accounting-sync.ts', (req) => {
      if (req === 'firebase/firestore') {
        return {
          doc: (...args) => ({ args }),
          onSnapshot: (target, onNext) => {
            listeners.push({ target, onNext });
            return () => {};
          },
          getDoc: async () => ({ exists: () => false }),
          setDoc: async () => {},
          serverTimestamp: () => ({}),
        };
      }
      if (req === '@/lib/types') return {};
      if (req === '@/lib/tally-importer') return {};
      return require(req);
    });
    const cleanup = sync.initServerAccountingSync(
      { _databaseId: { projectId: 'proj', database: '(default)' } },
      'branch-A',
      'staff@example.com',
      'u1'
    );
    assert.equal(listeners.length, 4, 'Each accounting dataset must have a listener');
    for (const listener of listeners) {
      listener.onNext({ exists: () => false, data: () => undefined });
    }
    assert.equal(localWrites.length, 0, 'Missing remote data must not write an empty array or any local cache');
    assert.equal(events.length, 4, 'Missing remote data must notify UI listeners without writing local data');
    cleanup();
  } finally {
    if (previousWindow === undefined) delete global.window;
    else global.window = previousWindow;
  }
  assert.equal(sync.getScopedAccountingStorageKey('day_book', 'central', 'u1'), null);
  assert.equal(sync.getScopedAccountingStorageKey('day_book', 'ALL', 'u1'), null);
  assert.equal(sync.getScopedAccountingStorageKey('day_book', '', 'u1'), null);
  const aKey = sync.getScopedAccountingStorageKey('day_book', 'branch-A', 'u1');
  const bKey = sync.getScopedAccountingStorageKey('day_book', 'branch-B', 'u1');
  const otherUserKey = sync.getScopedAccountingStorageKey('day_book', 'branch-A', 'u2');
  assert.ok(aKey && bKey && otherUserKey);
  assert.notEqual(aKey, bKey);
  assert.notEqual(aKey, otherUserKey);
  assert.match(aKey, /branch-A/);
  assert.match(aKey, /u1/);
});

test('S06: accounting store reads scoped sync keys and hides missing remote data', () => {
  const storage = new Map();
  const localWrites = [];
  const events = [];
  const listeners = new Map();
  const previousWindow = global.window;
  const previousLocalStorage = global.localStorage;
  const local = {
    getItem(key) {
      return storage.has(key) ? storage.get(key) : null;
    },
    setItem(key, value) {
      localWrites.push({ key, value: String(value) });
      storage.set(key, String(value));
    },
    removeItem(key) {
      storage.delete(key);
    },
  };
  global.window = {
    localStorage: local,
    dispatchEvent(event) {
      events.push(event.type);
    },
  };
  global.localStorage = local;

  try {
    storage.set('sgpc_accounts_heads_v1', JSON.stringify([
      { id: 'legacy-account', code: 'OLD', name: 'Legacy Account', category: 'Asset', balanceType: 'Dr', openingBalance: 0, currentBalance: 0 },
    ]));
    storage.set('sgpc_day_book_v1', JSON.stringify([
      { id: 'legacy-daybook', date: '2026-04-01', voucherNumber: 'OLD-1', voucherType: 'Receipt', particulars: 'Legacy entry', amount: 100 },
    ]));

    const sync = transpile('src/lib/server-accounting-sync.ts', (req) => {
      if (req === 'firebase/firestore') {
        return {
          doc: (...args) => ({ args }),
          onSnapshot: (target, onNext) => {
            listeners.set(target.args[4], onNext);
            return () => {};
          },
          getDoc: async () => ({ exists: () => false }),
          setDoc: async () => {},
          serverTimestamp: () => ({}),
        };
      }
      if (req === '@/lib/types') return {};
      if (req === '@/lib/tally-importer') return {};
      return require(req);
    });
    const store = transpile('src/lib/accounts-store.ts', (req) => {
      if (req === './server-accounting-sync') return sync;
      if (req === './types') return {};
      return require(req);
    });

    const cleanup = sync.initServerAccountingSync(
      { _databaseId: { projectId: 'proj', database: '(default)' } },
      'branch-A',
      'staff@example.com',
      'u1'
    );

    assert.deepEqual(store.getStoredAccounts(), [], 'Active branch must not fall back to shared legacy accounts');
    assert.deepEqual(store.getStoredDayBook(), [], 'Active branch must not fall back to shared legacy day book');

    const remoteAccount = { id: 'remote-account', code: 'R1', name: 'Remote Bank', category: 'Asset', balanceType: 'Dr', openingBalance: 0, currentBalance: 500 };
    listeners.get('chart_of_accounts')({
      exists: () => true,
      data: () => ({ accounts: [remoteAccount] }),
    });
    assert.deepEqual(store.getStoredAccounts(), [remoteAccount], 'Store must read scoped accounts written by sync');
    assert.ok(events.includes('sgpc:accounts-updated'));

    const remoteEntry = { id: 'remote-daybook', date: '2026-05-01', voucherNumber: 'R-1', voucherType: 'Payment', particulars: 'Remote entry', amount: 250 };
    listeners.get('day_book')({
      exists: () => true,
      data: () => ({ entries: [remoteEntry] }),
    });
    assert.deepEqual(store.getStoredDayBook(), [remoteEntry], 'Store must read scoped day book written by sync');

    const writesBeforeMissing = localWrites.length;
    listeners.get('day_book')({ exists: () => false, data: () => undefined });
    assert.equal(localWrites.length, writesBeforeMissing, 'Missing remote data must not write local storage');
    assert.deepEqual(store.getStoredDayBook(), [], 'Missing remote data must hide stale scoped data in the UI');
    cleanup();
  } finally {
    if (previousWindow === undefined) delete global.window;
    else global.window = previousWindow;
    if (previousLocalStorage === undefined) delete global.localStorage;
    else global.localStorage = previousLocalStorage;
  }
});

test('S07/S13: fee report uses real demand, active strength and actual receipts; unsupported reports are blocked', () => {
  const { generateUniversalReportData } = loadReportAdapter();
  const base = { financialYear: '2026-27' };
  const contextData = {
    branches: [{ id: 'A', branchId: 'A' }, { id: 'B', branchId: 'B' }],
    students: [
      { id: 's1', name: 'Active One', className: 'Class 1', status: 'active', annualFee: 10000, ...base, branchId: 'A' },
      { id: 's2', name: 'Active Two', className: 'Class 1', status: 'active', totalFee: 8000, ...base, branchId: 'A' },
      { id: 's3', name: 'Historical Inactive', className: 'Class 1', status: 'inactive', annualFee: 2000, ...base, branchId: 'A' },
    ],
    studentReceipts: [
      { id: 'r1', studentId: 's1', className: 'Class 1', amount: 7000, status: 'paid', ...base, branchId: 'A' },
      { id: 'r2', studentId: 's2', className: 'Class 1', amount: 8000, status: 'paid', ...base, branchId: 'A' },
      { id: 'r3', studentId: 's3', className: 'Class 1', amount: 1500, status: 'paid', ...base, branchId: 'A' },
      { id: 'void', studentId: 's1', className: 'Class 1', amount: 99999, status: 'cancelled', ...base, branchId: 'A' },
    ],
  };

  const report = generateUniversalReportData('fee_demand_vs_collection', contextData, {
    branchId: 'A',
    financialYear: '2026-27',
  });
  assert.equal(report.state, 'verified');
  assert.equal(report.rows.length, 1);
  assert.equal(report.rows[0].student_count, 2, 'Only active students count in current strength');
  assert.equal(report.rows[0].inactive_student_count, 1);
  assert.equal(report.rows[0].gross_demand, 20000);
  assert.equal(report.rows[0].concessions, 0);
  assert.equal(report.rows[0].net_demand, 20000);
  assert.equal(report.rows[0].actual_collected, 16500);
  assert.equal(report.rows[0].pending_outstanding, 3500);

  const grantReport = generateUniversalReportData('grant_receipt_vs_utilization', contextData, {
    branchId: 'A',
    financialYear: '2026-27',
  });
  assert.equal(grantReport.state, 'source-unavailable');
  assert.equal(grantReport.rows.length, 0, 'No hardcoded grant rows may be returned');
  assert.equal(grantReport.hasAuthenticData, false);

  const acadReport = generateUniversalReportData('acad_syllabus_completion', contextData, {
    branchId: 'A',
    financialYear: '2026-27',
  });
  assert.equal(acadReport.state, 'source-unavailable');
  assert.equal(acadReport.rows.length, 0, 'No hardcoded subjects or teachers may be returned');

  const missingFy = generateUniversalReportData('fee_demand_vs_collection', {
    ...contextData,
    studentReceipts: [],
    students: [{ id: 'x', className: 'Class 1', status: 'active', annualFee: 5000, branchId: 'A' }],
  }, { branchId: 'A', financialYear: '2026-27' });
  assert.equal(missingFy.rows.length, 0, 'A record with no FY is not assigned to the selected FY');

  const noOwner = generateUniversalReportData('fee_demand_vs_collection', {
    ...contextData,
    studentReceipts: [],
    students: [{ id: 'x', className: 'Class 1', status: 'active', annualFee: 5000, ...base }],
  }, { branchId: 'A', financialYear: '2026-27' });
  assert.equal(noOwner.rows.length, 0, 'A record with no branch owner is excluded');
});

test('S14: transport actual receipts use realized collections, not gross demand', () => {
  const engine = transpile('src/lib/transport/transport-financial-engine.ts');
  const receipts = [
    { id: 'r1', amount: 6000, status: 'paid', feeHead: 'Transport Fee' },
    { id: 'r2', amount: 10000, status: 'cancelled', feeHead: 'Transport Fee' },
    { id: 'r3', amount: 5000, status: 'paid', feeHead: 'Tuition Fee' },
    { id: 'r4', status: 'paid', feeAllocations: [{ feeHead: 'Transport Fee', amount: 2500 }, { feeHead: 'Tuition Fee', amount: 5000 }] },
  ];
  assert.equal(engine.isActiveTransportStudent({ transportEnrolled: false, transportFee: 1000 }), false);
  assert.equal(engine.isActiveTransportStudent({ transportFee: 1000 }), true);
  assert.equal(engine.isActiveTransportStudent({ transportEnrolled: true }), true);
  const actualReceived = engine.sumActualTransportFeeReceipts(receipts);
  assert.equal(actualReceived, 8500);
  const position = engine.computeTransportFinancialPosition({
    periodLabel: 'Test',
    grossFeeDemand: 10000,
    concessionsAndAdjustments: 0,
    actualFeeReceived: engine.sumActualTransportFeeReceipts([{ amount: 6000, status: 'paid', feeHead: 'Transport Fee' }]),
    fuelExpenditure: 0,
    maintenanceExpenditure: 0,
    contractorCosts: 0,
    driverSalaryCosts: 0,
    insuranceAndPermits: 0,
  });
  assert.equal(position.actualFeeReceived, 6000);
  assert.equal(position.outstandingFees, 4000);
});

test('official exports are blocked for source-unavailable reports', () => {
  const reportsPage = fs.readFileSync(path.join(root, 'src/app/dashboard/reports/page.tsx'), 'utf8');
  const viewer = fs.readFileSync(path.join(root, 'src/app/dashboard/reports/universal-report-viewer-dialog.tsx'), 'utf8');
  assert.match(reportsPage, /reportData\.state === 'source-unavailable'[\s\S]*?Official export blocked/);
  assert.match(viewer, /reportData\.state === 'source-unavailable'[\s\S]*?Placeholder figures are blocked from export/);
});
