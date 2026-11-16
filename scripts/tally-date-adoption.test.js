const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

// Compile TypeScript on require and resolve the project's "@/..." alias so the
// date-adoption module can import the accounting period-lock helpers.
require.extensions['.ts'] = (loaded, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  loaded._compile(compiled, filename);
};

const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  const target = request.startsWith('@/')
    ? path.resolve(__dirname, '..', 'src', request.slice(2))
    : request;
  return originalResolve.call(this, target, parent, isMain, options);
};

function loadTypeScriptModule(relativePath) {
  const absolutePath = path.resolve(__dirname, '..', relativePath);
  const source = fs.readFileSync(absolutePath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const loaded = new Module(absolutePath, module);
  loaded.filename = absolutePath;
  loaded.paths = Module._nodeModulePaths(path.dirname(absolutePath));
  loaded._compile(compiled, absolutePath);
  return loaded.exports;
}

const {
  applyLocalTallyDateAdoptions,
  blockTallyDateAdoptionsInLockedPeriods,
  collectTallyDateAdoptions,
  summarizeTallyDateAdoptions,
} = loadTypeScriptModule('src/lib/accounting/tally-date-adoption.ts');

const disposition = (overrides = {}) => ({
  voucherId: overrides.voucherId || 'v-1',
  voucherNumber: overrides.voucherNumber || 'PMT-100',
  date: overrides.date || '2026-03-16',
  amount: 10000,
  fingerprint: overrides.fingerprint || 'fp-1',
  status: 'date_shift_match',
  matchedEntry: overrides.matchedEntry || {
    key: 'DAY_BOOK:db-1',
    source: 'DAY_BOOK',
    date: '2026-03-13',
    amount: 10000,
    debitAccounts: ['Electricity Charges'],
    creditAccounts: ['SBI Treasury A/c'],
  },
  dateDifferenceDays: 3,
  keptDate: 'ERP',
  reason: 'Tally date adopted as the authoritative date.',
});

const decision = (action = 'accept_tally_date', overrides = {}) => ({
  voucherId: overrides.voucherId || 'v-1',
  fingerprint: overrides.fingerprint || 'fp-1',
  action,
  decidedBy: 'Accountant',
  decidedAt: '2026-03-17T09:00:00.000Z',
});

const dayBookRow = {
  id: 'db-1',
  date: '2026-03-13',
  voucherNumber: 'DB-77',
  voucherType: 'Payment',
  debitAccount: 'Electricity Charges',
  creditAccount: 'SBI Treasury A/c',
  particulars: 'Electricity bill',
  paymentMode: 'Bank',
  amount: 10000,
  sourceType: 'voucher',
};

const journalVoucher = {
  id: 'jv-1',
  voucherNumber: 'JV-9',
  date: '2026-03-12',
  narration: 'Electricity bill',
  entries: [],
  totalDebit: 10000,
  totalCredit: 10000,
  status: 'Posted',
  preparedBy: 'Accountant',
  createdAt: '2026-03-12T00:00:00.000Z',
};

test('1. Only "Adopt Tally date" decisions create date adoptions', () => {
  const accepted = collectTallyDateAdoptions([disposition()], [decision('accept_tally_date')]);
  assert.equal(accepted.length, 1);
  assert.equal(accepted[0].source, 'DAY_BOOK');
  assert.equal(accepted[0].recordId, 'db-1');
  assert.equal(accepted[0].previousDate, '2026-03-13');
  assert.equal(accepted[0].tallyDate, '2026-03-16');
  assert.equal(accepted[0].target, 'LOCAL_LEDGER');

  assert.equal(collectTallyDateAdoptions([disposition()], [decision('link')]).length, 0);
  assert.equal(collectTallyDateAdoptions([disposition()], [decision('post_new')]).length, 0);
  assert.equal(collectTallyDateAdoptions([disposition()], [decision('ignore')]).length, 0);
});

test('2. Local Day Book row is re-dated in place: same row, same amount, one ledger effect', () => {
  const adoptions = collectTallyDateAdoptions([disposition()], [decision()]);
  const split = applyLocalTallyDateAdoptions(
    adoptions,
    [dayBookRow],
    [],
    { batchId: 'TBATCH-1', adoptedBy: 'Principal', now: '2026-03-17T10:00:00.000Z' }
  );

  assert.equal(split.dayBook.length, 1, 'No extra ledger row may be created.');
  assert.equal(split.dayBook[0].id, 'db-1');
  assert.equal(split.dayBook[0].amount, 10000);
  assert.equal(split.dayBook[0].date, '2026-03-16');
  assert.equal(split.dayBook[0].dateAdoption.previousDate, '2026-03-13');
  assert.equal(split.dayBook[0].dateAdoption.adoptedDate, '2026-03-16');
  assert.equal(split.dayBook[0].dateAdoption.batchId, 'TBATCH-1');
  assert.equal(split.localAppliedCount, 1);
  assert.equal(split.adoptions[0].applied, true);
});

test('3. Local Journal Voucher is re-dated without touching its lines', () => {
  const adoptions = collectTallyDateAdoptions(
    [
      disposition({
        matchedEntry: {
          key: 'JOURNAL:jv-1',
          source: 'JOURNAL',
          date: '2026-03-12',
          amount: 10000,
          debitAccounts: ['acc-electricity'],
          creditAccounts: ['acc-bank'],
        },
      }),
    ],
    [decision()]
  );
  const split = applyLocalTallyDateAdoptions(adoptions, [], [journalVoucher]);

  assert.equal(split.journals.length, 1);
  assert.equal(split.journals[0].id, 'jv-1');
  assert.equal(split.journals[0].date, '2026-03-16');
  assert.deepEqual(split.journals[0].entries, []);
  assert.equal(split.journals[0].totalDebit, 10000);
  assert.equal(split.localAppliedCount, 1);
});

test('4. Remote records stay pending for the server/ERP update', () => {
  const serverAdoption = collectTallyDateAdoptions(
    [
      disposition({
        matchedEntry: {
          key: 'SERVER_JOURNAL:sj-1',
          source: 'SERVER_JOURNAL',
          date: '2026-03-13',
          amount: 10000,
        },
      }),
      disposition({
        voucherId: 'v-2',
        fingerprint: 'fp-2',
        matchedEntry: {
          key: 'ERP_EXPENSE:exp-1',
          source: 'ERP_EXPENSE',
          date: '2026-03-13',
          amount: 10000,
        },
      }),
    ],
    [decision(), decision('accept_tally_date', { voucherId: 'v-2', fingerprint: 'fp-2' })]
  );

  assert.equal(serverAdoption[0].target, 'SERVER_JOURNAL');
  assert.equal(serverAdoption[1].target, 'ERP_DOCUMENT');
  const split = applyLocalTallyDateAdoptions(serverAdoption, [], []);
  assert.equal(split.localAppliedCount, 0);
  assert.equal(split.adoptions.every(adoption => !adoption.applied), true);
});

test('5. A missing matched record is reported, never silently re-posted', () => {
  const adoptions = collectTallyDateAdoptions([disposition()], [decision()]);
  const split = applyLocalTallyDateAdoptions(adoptions, [], []);

  assert.equal(split.dayBook.length, 0);
  assert.equal(split.localAppliedCount, 0);
  assert.equal(split.adoptions[0].applied, false);
  assert.match(split.adoptions[0].note, /no longer exists/i);
});

test('6. Invalid Tally dates are rejected instead of corrupting the ledger', () => {
  const adoptions = collectTallyDateAdoptions([disposition({ date: '16/03/2026' })], [decision()]);
  assert.equal(adoptions[0].applied, false);
  assert.match(adoptions[0].note, /invalid/i);
});

test('7. Summary states how many records were re-dated', () => {
  const adoptions = collectTallyDateAdoptions([disposition()], [decision()]);
  const split = applyLocalTallyDateAdoptions(adoptions, [dayBookRow], []);
  const summary = summarizeTallyDateAdoptions(split.adoptions);
  assert.match(summary, /Tally date adopted for 1 transaction/);
  assert.match(summary, /1 record\(s\) re-dated/);
});

test('8. Importer re-dates the linked record instead of posting an adjustment pair', () => {
  const importer = fs.readFileSync(path.resolve(__dirname, '..', 'src/lib/tally-importer.ts'), 'utf8');
  assert.match(importer, /applyLocalTallyDateAdoptions\(/);
  assert.match(importer, /collectTallyDateAdoptions\(/);
  assert.match(importer, /saveStoredDayBook\(currentDayBook\)/);
  assert.match(importer, /sgpc_tally_date_adoptions_v1/);
  assert.doesNotMatch(importer, /TALLY_DATE_ADOPTION_REVERSAL/);
  assert.doesNotMatch(importer, /TALLY_DATE_ADOPTION_REISSUE/);
});

test('9. Page re-dates server journals through the audited API and updates ERP documents', () => {
  const page = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/app/dashboard/accounts/tally-integration/page.tsx'),
    'utf8'
  );
  assert.match(page, /\/api\/accounting\/journal-date-adoption/);
  assert.match(page, /journalEntryId: adoption\.recordId/);
  assert.match(page, /updateExpense\(adoption\.recordId, currentUser\.uid, \{ date: adoption\.tallyDate \}\)/);
  assert.match(page, /updateAdvance\(adoption\.recordId, currentUser\.uid, \{ date: adoption\.tallyDate \}\)/);
  assert.match(page, /updateStudentReceipt\(adoption\.recordId, \{ transactionDate: adoption\.tallyDate \}\)/);
  assert.match(page, /applyRemoteDateAdoptions\(res\.dateAdoptions\)/);
  assert.doesNotMatch(page, /updateDoc\(/);
  assert.match(page, /lockedPeriods/);
});

test('10. A Tally date inside a locked period is refused before any local re-dating', () => {
  const adoptions = collectTallyDateAdoptions([disposition({ date: '2026-05-10' })], [decision()]);
  const lockedPeriods = [
    {
      id: 'FY-2026-Q1',
      branchId: 'all',
      name: 'Q1 2026-27',
      startDate: '2026-04-01',
      endDate: '2026-06-30',
      isLocked: true,
    },
  ];

  const blocked = blockTallyDateAdoptionsInLockedPeriods(adoptions, lockedPeriods, {
    batchId: 'TBATCH-9',
    adoptedBy: 'Principal',
  });
  assert.equal(blocked[0].applied, false);
  assert.equal(blocked[0].blockedPeriod, 'Q1 2026-27');
  assert.match(blocked[0].note, /locked/i);

  const split = applyLocalTallyDateAdoptions(blocked, [dayBookRow], []);
  assert.equal(split.dayBook[0].date, '2026-03-13', 'The locked period must block the date change.');
  assert.equal(split.localAppliedCount, 0);
});

test('11. Dates outside locked periods still adopt normally', () => {
  const adoptions = collectTallyDateAdoptions([disposition({ date: '2026-07-02' })], [decision()]);
  const lockedPeriods = [
    { id: 'FY-2026-Q1', branchId: 'all', name: 'Q1 2026-27', startDate: '2026-04-01', endDate: '2026-06-30', isLocked: true },
  ];
  const allowed = blockTallyDateAdoptionsInLockedPeriods(adoptions, lockedPeriods, {});
  assert.equal(allowed[0].applied, false);
  assert.equal(allowed[0].blockedPeriod, undefined);

  const split = applyLocalTallyDateAdoptions(allowed, [dayBookRow], []);
  assert.equal(split.dayBook[0].date, '2026-07-02');
});

test('12. Server route enforces period locks, 2FA and writes the audit log', () => {
  const route = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/app/api/accounting/journal-date-adoption/route.ts'),
    'utf8'
  );
  assert.match(route, /getRequestPrincipal\(request\)/);
  assert.match(route, /hasCompletedAccountingTwoFactor\(request, principal\)/);
  assert.match(route, /accounting_periods'\).where\('isLocked', '==', true\)/);
  assert.match(route, /isAccountingDateLocked\(tallyDate, lockedPeriods\)/);
  assert.match(route, /db\.runTransaction\(/);
  assert.match(route, /audit_logs'\).doc\(\)/);
  assert.match(route, /ACCOUNTING_JOURNAL_DATE_ADOPTED/);
  assert.match(route, /accountingDate: tallyDate/);
  assert.match(route, /locked \? 409 : 500/);
});

test('13. Importer blocks locked periods before applying local adoptions', () => {
  const importer = fs.readFileSync(path.resolve(__dirname, '..', 'src/lib/tally-importer.ts'), 'utf8');
  assert.match(importer, /blockTallyDateAdoptionsInLockedPeriods\(/);
  assert.match(importer, /lockedPeriods,/);
});
