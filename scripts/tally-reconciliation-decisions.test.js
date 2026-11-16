const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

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
  applyPreflightDecisions,
  buildTallyVoucherFingerprint,
  preflightTallyVouchers,
} = loadTypeScriptModule('src/lib/accounting/tally-import-preflight.ts');
const {
  buildTallyReconciliationReportRows,
  summarizeTallyReconciliation,
  tallyReconciliationReportCsv,
} = loadTypeScriptModule('src/lib/accounting/tally-reconciliation-report.ts');

const voucher = (overrides = {}) => ({
  id: overrides.id || 'v-1',
  voucherNumber: overrides.voucherNumber || 'PMT-100',
  date: overrides.date || '2026-03-16',
  guid: overrides.guid,
  narration: 'Electricity bill payment PSPCL',
  totalDebit: 10000,
  entries: [
    { ledgerName: 'Electricity Charges', amount: 10000, isDebit: true, mappedAccountId: 'acc-electricity' },
    { ledgerName: 'SBI Treasury A/c', amount: 10000, isDebit: false, mappedAccountId: 'acc-bank-sbi' },
  ],
});

const erpEntry = {
  key: 'ERP_EXPENSE:exp-1',
  source: 'ERP_EXPENSE',
  date: '2026-03-13',
  amount: 10000,
  debitAccounts: ['acc-electricity'],
  creditAccounts: [],
  voucherNumber: 'BILL-9',
  label: 'Electricity bill payment PSPCL',
};

const baseResult = () =>
  preflightTallyVouchers({
    vouchers: [voucher()],
    existingEntries: [erpEntry],
  });

test('1. Default match links to the ERP record and posts nothing', () => {
  const result = baseResult();
  assert.equal(result.dispositions[0].status, 'date_shift_match');
  assert.deepEqual(result.newVoucherIds, []);

  const applied = applyPreflightDecisions(result, []);
  assert.deepEqual(applied.newVoucherIds, []);
  assert.equal(applied.matchedCount, 1);
  assert.equal(applied.ignoredCount, 0);
});

test('2. Keep Both posts the matched Tally voucher as a new entry', () => {
  const result = baseResult();
  const applied = applyPreflightDecisions(result, [
    {
      voucherId: 'v-1',
      fingerprint: result.dispositions[0].fingerprint,
      action: 'post_new',
      decidedBy: 'Accountant',
    },
  ]);

  assert.equal(applied.dispositions[0].status, 'new');
  assert.deepEqual(applied.newVoucherIds, ['v-1']);
  assert.equal(applied.matchedCount, 0);
  assert.match(applied.dispositions[0].reason, /Keep Both/i);
});

test('3. Ignoring a voucher quarantines it and nothing is posted', () => {
  const result = baseResult();
  const applied = applyPreflightDecisions(result, [
    { voucherId: 'v-1', fingerprint: result.dispositions[0].fingerprint, action: 'ignore' },
  ]);

  assert.equal(applied.dispositions[0].status, 'ignored');
  assert.equal(applied.ignoredCount, 1);
  assert.deepEqual(applied.newVoucherIds, []);
  assert.equal(applied.matchedCount, 0);
});

test('4. Adopting the Tally date links the record and records Tally as authoritative', () => {
  const result = baseResult();
  const applied = applyPreflightDecisions(result, [
    { voucherId: 'v-1', fingerprint: result.dispositions[0].fingerprint, action: 'accept_tally_date' },
  ]);

  assert.equal(applied.dispositions[0].status, 'date_shift_match');
  assert.equal(applied.dispositions[0].keptDate, 'TALLY');
  assert.equal(applied.dispositions[0].matchedEntry.date, '2026-03-13');
  assert.deepEqual(applied.newVoucherIds, []);
  assert.match(applied.dispositions[0].reason, /Tally date adopted/i);
});

test('5. Decisions also resolve by fingerprint when the voucher id changes', () => {
  const result = baseResult();
  const fingerprint = result.dispositions[0].fingerprint;
  const applied = applyPreflightDecisions(
    preflightTallyVouchers({ vouchers: [voucher({ id: 'different-id' })], existingEntries: [erpEntry] }),
    [{ voucherId: 'stale-id', fingerprint, action: 'ignore' }],
  );

  assert.equal(applied.dispositions[0].status, 'ignored');
});

test('6. Accountant decisions cannot resurrect an already imported voucher', () => {
  const voucherWithGuid = voucher({ guid: 'GUID-77' });
  const fingerprint = buildTallyVoucherFingerprint(voucherWithGuid);
  const result = preflightTallyVouchers({
    vouchers: [voucherWithGuid],
    existingEntries: [],
    importedFingerprints: [fingerprint],
  });
  const applied = applyPreflightDecisions(result, [
    { voucherId: 'v-1', fingerprint, action: 'post_new' },
  ]);

  assert.equal(applied.dispositions[0].status, 'already_imported');
  assert.deepEqual(applied.newVoucherIds, []);
});

test('7. Per-transaction report lists both sides, status and decision', () => {
  const result = baseResult();
  const decisions = [
    {
      voucherId: 'v-1',
      fingerprint: result.dispositions[0].fingerprint,
      action: 'accept_tally_date',
      decidedBy: 'Principal',
      decidedAt: '2026-03-17T10:00:00.000Z',
      reason: 'Tally date is the recorded bill date.',
    },
  ];
  const applied = applyPreflightDecisions(result, decisions);
  const rows = buildTallyReconciliationReportRows(applied.dispositions, decisions, {
    'v-1': { narration: 'Electricity bill payment PSPCL', tallyAccounts: ['Electricity Charges', 'SBI Treasury A/c'] },
  });

  assert.equal(rows.length, 1);
  assert.equal(rows[0].voucherNumber, 'PMT-100');
  assert.equal(rows[0].tallyDate, '2026-03-16');
  assert.equal(rows[0].erpDate, '2026-03-13');
  assert.equal(rows[0].erpSource, 'ERP_EXPENSE');
  assert.equal(rows[0].dateDifferenceDays, '3');
  assert.match(rows[0].status, /Matched/);
  assert.match(rows[0].action, /Tally date adopted/);
  assert.equal(rows[0].decidedBy, 'Principal');
  assert.equal(rows[0].tallyAccounts, 'Electricity Charges / SBI Treasury A/c');
});

test('8. CSV report is escaped and has a stable header', () => {
  const csv = tallyReconciliationReportCsv([
    {
      voucherNumber: 'PMT-100',
      tallyDate: '2026-03-16',
      amount: 10000,
      status: 'Matched - date shifted',
      action: 'Link to existing (ERP date kept)',
      tallyAccounts: 'Electricity "Charges"',
      narration: 'Bill, March',
      erpSource: 'ERP_EXPENSE',
      erpDate: '2026-03-13',
      erpVoucherNumber: 'BILL-9',
      dateDifferenceDays: '3',
      decidedBy: '',
      decidedAt: '',
      notes: 'ERP date kept',
    },
  ]);

  const [header, row] = csv.split('\r\n');
  assert.match(header, /"Tally Voucher","Tally Date","Amount \(INR\)"/);
  assert.match(row, /"PMT-100","2026-03-16","10000.00"/);
  assert.match(row, /"Electricity ""Charges"""/);
  assert.match(row, /"Bill, March"/);
});

test('9. Summary separates posted, matched, shifted, imported and ignored values', () => {
  const result = applyPreflightDecisions(
    preflightTallyVouchers({
      vouchers: [voucher({ id: 'a' }), voucher({ id: 'b', voucherNumber: 'PMT-200', guid: 'GUID-2' })],
      existingEntries: [erpEntry],
      importedFingerprints: ['guid:guid-2'],
    }),
    []
  );
  const summary = summarizeTallyReconciliation(result);

  assert.equal(summary.matched, 1);
  assert.equal(summary.dateShifted, 1);
  assert.equal(summary.alreadyImported, 1);
  assert.equal(summary.willPost, 0);
  assert.equal(summary.amountMatched, 10000);
});

test('10. Page, importer and review grid are wired to the decisions', () => {
  const page = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/app/dashboard/accounts/tally-integration/page.tsx'),
    'utf8'
  );
  const importer = fs.readFileSync(path.resolve(__dirname, '..', 'src/lib/tally-importer.ts'), 'utf8');
  const component = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/components/accounting/tally-preflight-review.tsx'),
    'utf8'
  );

  assert.match(page, /<TallyPreflightReview/);
  assert.match(page, /preflightDecisions/);
  assert.match(page, /preflightReviewEntries/);
  assert.match(importer, /applyPreflightDecisions\(rawPreflight, preflightDecisions\)/);
  assert.match(importer, /sgpc_tally_preflight_decisions_v1/);
  assert.match(component, /'accept_tally_date'/);
  assert.match(component, /'post_new'/);
  assert.match(component, /'ignore'/);
  assert.match(component, /tallyReconciliationReportCsv/);
});
