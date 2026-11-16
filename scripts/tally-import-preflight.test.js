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
  DEFAULT_TALLY_DATE_TOLERANCE_DAYS,
  buildPreflightEntriesFromDayBook,
  buildPreflightEntriesFromJournalVouchers,
  buildPreflightEntriesFromServerJournals,
  buildTallyVoucherFingerprint,
  preflightTallyVouchers,
  tallyDateDifferenceDays,
} = loadTypeScriptModule('src/lib/accounting/tally-import-preflight.ts');

const electricityVoucher = (overrides = {}) => ({
  id: overrides.id || 'v-elec-1',
  voucherNumber: overrides.voucherNumber || 'PMT-100',
  date: overrides.date || '2026-03-13',
  guid: overrides.guid,
  narration: overrides.narration ?? 'Electricity bill payment to PSPCL',
  totalDebit: overrides.amount ?? 10000,
  entries: overrides.entries || [
    { ledgerName: 'Electricity Charges', amount: overrides.amount ?? 10000, isDebit: true, mappedAccountId: 'acc-electricity' },
    { ledgerName: 'SBI Treasury A/c', amount: overrides.amount ?? 10000, isDebit: false, mappedAccountId: 'acc-bank-sbi' },
  ],
});

const erpElectricity = (overrides = {}) => ({
  key: overrides.key || 'ERP_EXPENSE:exp-1',
  source: overrides.source || 'ERP_EXPENSE',
  date: overrides.date || '2026-03-13',
  amount: overrides.amount ?? 10000,
  debitAccounts: overrides.debitAccounts || ['acc-electricity'],
  creditAccounts: overrides.creditAccounts || [],
  voucherNumber: overrides.voucherNumber,
  label: overrides.label || 'Electricity bill payment PSPCL',
});

test('1. Same amount and date as an existing ERP entry is matched and never posted again', () => {
  const result = preflightTallyVouchers({
    vouchers: [electricityVoucher()],
    existingEntries: [erpElectricity()],
  });

  assert.equal(result.dispositions.length, 1);
  assert.equal(result.dispositions[0].status, 'exact_match');
  assert.equal(result.dispositions[0].matchedEntry.key, 'ERP_EXPENSE:exp-1');
  assert.equal(result.dispositions[0].keptDate, 'ERP');
  assert.deepEqual(result.newVoucherIds, []);
  assert.equal(result.matchedCount, 1);
});

test('2. A date shift inside ±7 days still matches and the ERP date is kept', () => {
  const result = preflightTallyVouchers({
    vouchers: [electricityVoucher({ date: '2026-03-16' })],
    existingEntries: [erpElectricity({ date: '2026-03-13' })],
  });

  const disposition = result.dispositions[0];
  assert.equal(disposition.status, 'date_shift_match');
  assert.equal(disposition.dateDifferenceDays, 3);
  assert.equal(disposition.date, '2026-03-16', 'The Tally date stays on the Tally voucher.');
  assert.equal(disposition.matchedEntry.date, '2026-03-13', 'The existing ERP date is not overwritten.');
  assert.equal(disposition.keptDate, 'ERP');
  assert.equal(result.dateShiftMatchCount, 1);
  assert.deepEqual(result.newVoucherIds, []);
});

test('3. A date shift beyond the tolerance window posts as new', () => {
  const result = preflightTallyVouchers({
    vouchers: [electricityVoucher({ date: '2026-03-21' })],
    existingEntries: [erpElectricity({ date: '2026-03-13' })],
  });

  assert.equal(result.dispositions[0].status, 'new');
  assert.deepEqual(result.newVoucherIds, ['v-elec-1']);
  assert.equal(DEFAULT_TALLY_DATE_TOLERANCE_DAYS, 7);
  assert.equal(tallyDateDifferenceDays('2026-03-13', '2026-03-21'), 8);
});

test('4. Different amount is not treated as the same transaction', () => {
  const result = preflightTallyVouchers({
    vouchers: [electricityVoucher({ amount: 10000 })],
    existingEntries: [erpElectricity({ amount: 10001 })],
  });

  assert.equal(result.dispositions[0].status, 'new');
  assert.equal(result.newVoucherIds.length, 1);
});

test('5. Same amount and date but unrelated accounts and text posts as new', () => {
  const result = preflightTallyVouchers({
    vouchers: [electricityVoucher()],
    existingEntries: [
      erpElectricity({
        key: 'ERP_EXPENSE:unrelated',
        debitAccounts: ['acc-library-books'],
        label: 'Library book purchase',
        voucherNumber: 'LIB-9',
      }),
    ],
  });

  assert.equal(result.dispositions[0].status, 'new');
});

test('6. Re-importing the same voucher fingerprint is a no-op', () => {
  const voucher = electricityVoucher({ guid: 'TALLY-GUID-8821' });
  const fingerprint = buildTallyVoucherFingerprint(voucher);
  assert.equal(fingerprint, 'guid:tally-guid-8821');

  const result = preflightTallyVouchers({
    vouchers: [voucher],
    existingEntries: [],
    importedFingerprints: [fingerprint],
  });

  assert.equal(result.dispositions[0].status, 'already_imported');
  assert.equal(result.alreadyImportedCount, 1);
  assert.deepEqual(result.newVoucherIds, []);
});

test('7. One existing ERP entry can only satisfy one Tally voucher', () => {
  const result = preflightTallyVouchers({
    vouchers: [
      electricityVoucher({ id: 'v-1', voucherNumber: 'PMT-100' }),
      electricityVoucher({ id: 'v-2', voucherNumber: 'PMT-101' }),
    ],
    existingEntries: [erpElectricity()],
  });

  assert.equal(result.matchedCount, 1);
  assert.equal(result.dispositions.filter(d => d.status === 'new').length, 1);
  assert.equal(result.newVoucherIds.length, 1);
});

test('8. Day Book, Journal Voucher and server journal adapters feed the same matcher', () => {
  const dayBookEntries = buildPreflightEntriesFromDayBook([
    {
      id: 'db-1',
      date: '2026-03-13',
      voucherNumber: 'DB-77',
      voucherType: 'Payment',
      debitAccount: 'Electricity Charges',
      creditAccount: 'SBI Treasury A/c',
      particulars: 'Electricity bill payment PSPCL',
      paymentMode: 'Bank',
      amount: 10000,
      sourceType: 'voucher',
    },
  ]);
  assert.equal(dayBookEntries.length, 1);
  assert.deepEqual(dayBookEntries[0].debitAccounts, ['Electricity Charges']);

  const journalEntries = buildPreflightEntriesFromJournalVouchers([
    {
      id: 'jv-1',
      voucherNumber: 'JV-9',
      date: '2026-03-13',
      narration: 'Electricity bill payment PSPCL',
      entries: [
        { accountId: 'acc-electricity', accountName: 'Electricity Charges', debit: 10000, credit: 0 },
        { accountId: 'acc-bank-sbi', accountName: 'SBI Treasury A/c', debit: 0, credit: 10000 },
      ],
      totalDebit: 10000,
      totalCredit: 10000,
    },
  ]);
  assert.equal(journalEntries[0].amount, 10000);

  const serverEntries = buildPreflightEntriesFromServerJournals([
    {
      id: 'sj-1',
      accountingDate: '2026-03-13',
      narration: 'Electricity bill payment PSPCL',
      lines: [
        { accountId: 'acc-electricity', debit: 10000, credit: 0 },
        { accountId: 'acc-bank-sbi', debit: 0, credit: 10000 },
      ],
    },
  ]);
  assert.equal(serverEntries[0].source, 'SERVER_JOURNAL');

  const result = preflightTallyVouchers({
    vouchers: [electricityVoucher()],
    existingEntries: [...dayBookEntries, ...journalEntries, ...serverEntries],
  });

  assert.equal(result.dispositions[0].status, 'exact_match');
  assert.equal(result.dispositions[0].matchedEntry.key, 'DAY_BOOK:db-1');
});

test('9. Account mapping resolves Tally ledger names to ERP account ids', () => {
  const voucher = electricityVoucher({
    entries: [
      { ledgerName: 'Electricity Expenses (Old Tally)', amount: 10000, isDebit: true },
      { ledgerName: 'SBI 30129', amount: 10000, isDebit: false },
    ],
  });
  const result = preflightTallyVouchers({
    vouchers: [voucher],
    existingEntries: [erpElectricity()],
    accountKeysByLedger: new Map([
      ['electricityexpensesoldtally', ['acc-electricity']],
      ['sbi30129', ['acc-bank-sbi']],
    ]),
  });

  assert.equal(result.dispositions[0].status, 'exact_match');
});

test('10. The importer preflights before posting and keeps a persistent fingerprint store', () => {
  const importer = fs.readFileSync(path.resolve(__dirname, '..', 'src/lib/tally-importer.ts'), 'utf8');
  assert.match(importer, /preflightTallyVouchers\(/);
  assert.match(importer, /buildPreflightEntriesFromDayBook\(currentDayBook\)/);
  assert.match(importer, /buildPreflightEntriesFromJournalVouchers\(currentJVs\)/);
  assert.match(importer, /getStoredTallyImportFingerprints\(\)/);
  assert.match(importer, /saveStoredTallyImportFingerprints\(/);
  assert.match(importer, /vouchersToPost = candidateVouchers\.filter/);
  assert.doesNotMatch(importer, /PREVENT DOUBLING/);
});
