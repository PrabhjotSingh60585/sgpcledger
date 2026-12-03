const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');
const XLSX = require('xlsx');

const root = path.join(__dirname, '..');
const modules = new Map();
function loadTs(relativePath) {
  const file = path.resolve(root, relativePath);
  if (modules.has(file)) return modules.get(file).exports;
  const compiled = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const mod = { exports: {} };
  modules.set(file, mod);
  new Function('require', 'module', 'exports', '__dirname', '__filename', compiled)((id) => {
    if (id.startsWith('@/') || id.startsWith('.')) {
      const target = id.startsWith('@/') ? path.join(root, 'src', id.slice(2)) : path.join(path.dirname(file), id);
      for (const candidate of [target + '.ts', path.join(target, 'index.ts')]) {
        if (existsSync(candidate)) return loadTs(candidate);
      }
    }
    return require(id);
  }, mod, mod.exports, path.dirname(file), file);
  return mod.exports;
}

const { generateUniversalReportData, UNIVERSAL_REPORT_PROVIDER_IDS } = loadTs('src/lib/reporting/universal-report-data-adapter.ts');
const { createReportSnapshot, snapshotToReportPayload } = loadTs('src/lib/reporting/report-snapshot.ts');
const { buildExcelReport } = loadTs('src/lib/reporting/excel-report-builder.ts');
const { buildPdfReportBytes } = loadTs('src/lib/reporting/pdf-report-builder.ts');
const { buildFeeReportPayload, generateLiveDatabaseReport } = loadTs('src/lib/fee-reports-dataset.ts');
const session = { branchId: 'school-a', financialYear: '2026-27' };
const scoped = (id, record) => ({ id, branchId: 'school-a', ...record });
const actor = {
  currentUser: { uid: 'principal-a' },
  currentUserProfile: { uid: 'principal-a', role: 'principal', branchId: 'school-a' },
  branches: [{ id: 'school-a', branchCode: 'SA' }, { id: 'school-b', branchCode: 'SB' }],
};

const fixture = {
  ...actor,
  biometricData: null,
  reportBiometricRegisters: [
    { branchId: 'school-a', data: [{ employeeId: 'machine-1', inTime: '08:35', date: '2026-04-03', status: 'HD' }] },
    { branchId: 'school-b', data: [{ employeeId: 'machine-1', name: 'Other Branch Staff', inTime: '08:08', date: '2026-04-03' }] },
  ],
  employees: [scoped('employee-1', { biometricId: 'machine-1', name: 'Attendance Fixture', contractEndDate: '2027-03-21', contractType: 'Fixed term' })],
  purchaseOrders: [scoped('order-verified', {
    createdAt: '2026-04-01T00:00:00+05:30',
    status: 'Approved',
    items: [{ id: 'item-1', quantity: 3, estimatedAmount: 45.75 }],
    purchaseDetails: { billNumber: 'INVOICE-VALID', vendorName: 'Supplier Fixture', items: [{ poItemId: 'item-1', quantity: 3, rate: 15.25 }] },
    storeDetails: { grnNumber: 'GRN-REAL', items: [{ poItemId: 'item-1', receivedQuantity: 3 }] },
  })],
  bankDetails: [scoped('bank-1', { bankName: 'Bank Fixture', accountNumber: '123400075678' })],
  bankStatementUploads: [scoped('statement-1', { bankAccountId: 'bank-1' })],
  bankStatementTransactions: [scoped('bank-entry', {
    transactionDate: '2026-04-07', bankStatementUploadId: 'statement-1', bankReferenceNumber: 'BANK-REFERENCE', description: 'Withdrawal Fixture',
    type: 'Withdrawal', amount: -75.25, isMatched: false,
  })],
  stockItems: [scoped('stock-1', { name: 'Stationery Fixture', categoryId: 'category-1', quantity: 0, reorderLevel: 5 })],
  stockCategories: [scoped('category-1', { name: 'Stationery' })],
  staffDocuments: [],
};

const retained = {
  salary_biometric_missing: { text: 'Attendance Fixture', expected: { missingType: 'Missing OUT', punchDate: '2026-04-03' } },
  purchase_three_way_match: { text: 'GRN-REAL', expected: { billAmount: 45.75, receivedAmount: 45.75, variance: 0 } },
  bank_unmatched_transactions: { text: 'BANK-REFERENCE', expected: { withdrawal: -75.25, deposit: 0 } },
  stock_reorder_exceptions: { text: 'Stationery Fixture', expected: { currentQuantity: 0, reorderLevel: 5, deficitQty: 5 } },
  staff_document_expiry: { text: 'Attendance Fixture', expected: { documentType: 'Fixed term', expiryDate: '2027-03-21' } },
};

test('all enabled providers reconcile their fixture rows and generate actual PDF and XLSX files', async (t) => {
  assert.deepEqual([...UNIVERSAL_REPORT_PROVIDER_IDS].sort(), Object.keys(retained).sort());
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const standardFontDataUrl = path.join(path.dirname(require.resolve('pdfjs-dist/package.json')), 'standard_fonts').replaceAll('\\', '/') + '/';
  for (const id of UNIVERSAL_REPORT_PROVIDER_IDS) {
    await t.test(id, async () => {
      const { text, expected } = retained[id];
      const report = generateUniversalReportData(id, fixture, session);
      assert.equal(report.state, 'verified');
      assert.equal(report.totalRecordsCount, 1);
      assert.deepEqual(report.warnings, []);
      for (const [key, value] of Object.entries(expected)) assert.equal(report.rows[0][key], value);
      assert.ok(report.sourceRecordIds.length > 0);
      const snapshot = await createReportSnapshot({
        reportId: id, sourceFunctionId: id, institutionIds: [session.branchId], filters: session,
        columns: report.columns, rows: report.rows, templateVersion: 'fixture-1',
      });
      assert.equal(snapshot.completeness, 'complete');
      const payload = snapshotToReportPayload(snapshot, { title: report.title, branchName: 'Fixture Institution' });

      const workbookBytes = XLSX.write(buildExcelReport(payload), { type: 'buffer', bookType: 'xlsx' });
      const workbook = XLSX.read(workbookBytes, { type: 'buffer', cellDates: true });
      const cells = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1, raw: true });
      const xlsxRow = cells.find((row) => row.includes(text));
      assert.ok(xlsxRow, 'Worksheet is missing the fixture record.');
      for (const [key, value] of Object.entries(expected)) {
        const index = report.columns.findIndex((column) => column.id === key);
        assert.ok(index >= 0);
        const cell = xlsxRow[index];
        assert.equal(cell instanceof Date ? cell.toISOString().slice(0, 10) : cell, value);
      }

      const loadingTask = getDocument({ data: await buildPdfReportBytes(payload), standardFontDataUrl, disableFontFace: true, useSystemFonts: false });
      try {
        const document = await loadingTask.promise;
        assert.ok(document.numPages >= 1);
        const pages = await Promise.all(Array.from({ length: document.numPages }, (_, index) => document.getPage(index + 1)));
        const contents = (await Promise.all(pages.map(async (page) => (await page.getTextContent()).items.map((item) => item.str).join(' ')))).join(' ');
        assert.ok(contents.includes(text), 'PDF is missing the fixture record: ' + JSON.stringify(contents.slice(0, 1200)));
        for (const value of Object.values(expected).filter((value) => typeof value === 'number' && !Number.isInteger(value))) {
          assert.ok(contents.includes(value.toFixed(2)), 'PDF changed a currency value.');
        }
      } finally {
        await loadingTask.destroy();
      }
    });
  }
});

test('branch, actor and April–March filters deny unrelated and unverifiable records', () => {
  const inScope = fixture.bankStatementTransactions[0];
  const reportFixture = {
    ...fixture,
    bankStatementTransactions: [
      inScope,
      { ...inScope, id: 'legacy-alias', branchId: 'sa', transactionDate: '2026-03-31T20:00:00Z' },
      { ...inScope, id: 'previous-year', transactionDate: '2026-03-31' },
      { ...inScope, id: 'next-year', transactionDate: '2027-04-01' },
      { ...inScope, id: 'last-day', transactionDate: '31/03/2027' },
      { ...inScope, id: 'other-school', branchId: 'school-b' },
      { ...inScope, id: 'dated-but-not-owned', branchId: undefined },
      { ...inScope, id: 'owned-but-not-dated', transactionDate: 'invalid' },
      { ...inScope, id: 'invalid-calendar-day', transactionDate: '2026-06-31' },
    ],
  };
  const report = generateUniversalReportData('bank_unmatched_transactions', reportFixture, session);
  assert.deepEqual(report.rows.map((row) => row.transactionDate), ['2026-04-01', '2026-04-07', '2027-03-31']);
  assert.equal(report.warnings.length, 2);
  assert.equal(generateUniversalReportData('bank_unmatched_transactions', reportFixture, { ...session, branchId: 'school-b' }).state, 'source-unavailable');
  assert.equal(generateUniversalReportData('bank_unmatched_transactions', reportFixture, { ...session, branchId: 'all-users' }).state, 'source-unavailable');
  assert.equal(generateUniversalReportData('bank_unmatched_transactions', reportFixture, { ...session, financialYear: '2026-28' }).state, 'source-unavailable');
  assert.equal(generateUniversalReportData('bank_unmatched_transactions', { ...reportFixture, currentUser: null }, session).state, 'source-unavailable');
  assert.equal(generateUniversalReportData('bank_unmatched_transactions', { ...reportFixture, currentUserProfile: { role: 'student', branchId: 'school-a' } }, session).state, 'source-unavailable');
  const lastDayOnly = generateUniversalReportData('bank_unmatched_transactions', reportFixture, { ...session, dateRange: { from: '2027-03-31', to: '2027-03-31' } });
  assert.equal(lastDayOnly.totalRecordsCount, 1);
});

test('incomplete records are implementation-independent warnings and missing purchase evidence never matches', () => {
  const missing = { ...fixture.purchaseOrders[0], storeDetails: undefined, purchaseDetails: undefined };
  const result = generateUniversalReportData('purchase_three_way_match', { ...fixture, purchaseOrders: [missing] }, session);
  assert.equal(result.rows[0].matchStatus, 'Missing evidence');
  assert.equal(result.rows[0].billAmount, null);
  assert.equal(result.rows[0].receivedAmount, null);
  assert.equal(result.rows[0].mrnNumber, null);
  assert.equal(result.warnings.length, 1);
  assert.equal(generateUniversalReportData('purchase_three_way_match', { ...fixture, branchRecordStatuses: { purchaseOrders: 'error' } }, session).state, 'source-unavailable');
  assert.equal(generateUniversalReportData('purchase_three_way_match', { ...fixture, purchaseOrders: [] }, session).state, 'empty');
  for (const id of ['fee_receivable_movement', 'acad_subject_pass_pct', 'sec_2fa_compliance', 'unknown_report']) {
    assert.equal(generateUniversalReportData(id, fixture, session).state, 'not-implemented');
  }
});

test('missing-punch report processes the complete branch-owned biometric register', () => {
  const employees = Array.from({ length: 501 }, (_, index) => scoped('staff-' + index, { name: 'Staff ' + index, biometricId: String(index) }));
  const exceptions = employees.map((employee) => ({ date: '2026-04-17', employeeId: employee.biometricId, inTime: '08:13' }));
  const data = { ...fixture, employees, reportBiometricRegisters: [{ branchId: 'school-a', data: exceptions }] };
  const report = generateUniversalReportData('salary_biometric_missing', data, session);
  assert.equal(report.totalRecordsCount, 501);
  assert.deepEqual(report.warnings, []);
  assert.equal(report.rows.at(-1).employeeName, 'Staff 500');
});

test('dedicated fees exclude unproven sessions and receipts and remove certification on incomplete sources', () => {
  const classFees = [{ id: 'class-1', name: 'Class 1', section: 'A', numberOfStudents: 38, fees: [{ amount: 500 }] }];
  const student = { id: 'student-1', classId: 'class-1', section: 'A', academicYear: '2024-25', admissionDate: '2024-04-05', status: 'Active' };
  const receipt = (id, date, amount, otherFields) => ({
    id, studentId: student.id, receiptNo: id, transactionDate: date, amount, status: 'Paid', mode: 'Cash', items: [],
    ...otherFields,
  });
  const receipts = [
    receipt('current-fy', '2024-04-04', 325.25),
    receipt('next-fy', '2025-04-01', 251),
    receipt('missing-date', '', 150),
    receipt('incorrect-date', '2024-06-31', 680),
    receipt('pending', '2024-05-03', 800, { status: 'Pending' }),
    receipt('reversed', '2024-05-03', 900, { status: 'Reversed', cancelledAt: '2025-04-02' }),
  ];
  const report = generateLiveDatabaseReport('classwise-summary', [
    student, { ...student, id: 'no-year', academicYear: '' },
  ], receipts, classFees, [], 'Fee fixture', '2024-2025');
  assert.equal(report.stats.totalStudents, 1);
  assert.equal(report.stats.totalDemand, 500);
  assert.equal(report.stats.totalCollected, 325.25);
  assert.equal(report.stats.totalOutstanding, 174.75);
  assert.equal(report.rows.length, 1);
  assert.ok(report.warnings.some((warning) => warning.includes('2 receipt(s)')));
  assert.ok(report.warnings.some((warning) => warning.includes('1 student record(s)')));
  const partial = buildFeeReportPayload(report, 'Fee fixture', '2024-2025');
  assert.equal(partial.metadata.status, 'Incomplete report');
  assert.equal(partial.metadata.includeQrCode, false);
  assert.deepEqual(partial.metadata.signatories, []);

  const noRoster = generateLiveDatabaseReport('classwise-summary', [], [], classFees, [], 'Fee fixture', '2024-25');
  assert.equal(noRoster.stats.totalStudents, 0);
  assert.equal(noRoster.stats.totalDemand, 0);
  assert.ok(noRoster.warnings.some((warning) => warning.includes('no verified student roster')));
  const nextYearReversal = generateLiveDatabaseReport('reverse-fee', [student], receipts, classFees, [], 'Fee fixture', '2025-26');
  assert.equal(nextYearReversal.rows.length, 1);
  assert.equal(nextYearReversal.rows[0][2], 'reversed');
  assert.equal(nextYearReversal.rows[0][6], 900);
  assert.equal(nextYearReversal.rows[0][8], '—');
});
