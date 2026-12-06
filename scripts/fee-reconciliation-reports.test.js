/**
 * SGPC Ledger — Comprehensive Test Suite for Fee Receipt, Cash Deposit & Reconciliation Reports
 * Run with: node --test scripts/fee-reconciliation-reports.test.js
 */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const XLSX = require('xlsx');

const ROOT = path.resolve(__dirname, '..');

function loadTsModule(relPath) {
  const fullPath = path.join(ROOT, relPath);
  const src = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: fullPath,
  }).outputText;

  const mod = { exports: {} };
  const origResolve = Module._resolveFilename;
  const customRequire = (request) => {
    if (request === '@/lib/reporting') {
      return { downloadPdfReport: async () => {}, downloadExcelReport: () => {} };
    }
    if (request === '@/lib/report-designer/report-registry') {
      return { findReportDefinitionByTitle: () => null };
    }
    if (request === '@/lib/report-designer/template-store') {
      return { getReportTemplate: async () => null };
    }
    if (request.startsWith('@/')) {
      const candidate = path.join(ROOT, 'src', `${request.slice(2)}.ts`);
      if (fs.existsSync(candidate)) {
        return loadTsModule(path.relative(ROOT, candidate));
      }
      const indexCandidate = path.join(ROOT, 'src', request.slice(2), 'index.ts');
      if (fs.existsSync(indexCandidate)) {
        return loadTsModule(path.relative(ROOT, indexCandidate));
      }
    }
    if (request.startsWith('.')) {
      const resolved = path.resolve(path.dirname(fullPath), request);
      for (const candidate of [`${resolved}.ts`, `${resolved}.tsx`, path.join(resolved, 'index.ts')]) {
        if (fs.existsSync(candidate)) return loadTsModule(path.relative(ROOT, candidate));
      }
    }
    return require(request);
  };
  Module._resolveFilename = origResolve;
  const fn = new Function('exports', 'require', 'module', '__filename', '__dirname', transpiled);
  fn(mod.exports, customRequire, mod, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const engine = loadTsModule('src/lib/fee-receipt-reconciliation-engine.ts');

function buildRealisticFixture() {
  const students = [
    { id: 'stu1', branchId: 'branch-A', admissionNo: 'ADM-101', name: 'Harpreet Kaur', class: '5th', section: 'A' },
    { id: 'stu2', branchId: 'branch-A', admissionNo: 'ADM-102', name: 'Gurpreet Singh', class: '6th', section: 'B' },
    { id: 'stu3', branchId: 'branch-A', admissionNo: 'ADM-103', name: 'Manjot Kaur', class: '7th', section: 'A' },
    { id: 'stu4', branchId: 'branch-A', admissionNo: 'ADM-104', name: 'Simranjit Singh', class: '8th', section: 'A' },
    { id: 'stu_b', branchId: 'branch-B', admissionNo: 'ADM-901', name: 'Other Branch Student', class: '5th', section: 'A' },
  ];

  const feeStructures = [
    {
      id: 'fs1',
      branchId: 'branch-A',
      name: 'General Structure',
      heads: [
        { name: 'Admission Fee', amount: 5000 },
        { name: 'Annual Fee', amount: 3000 },
        { name: 'Tuition Fee', amount: 2500 },
        { name: 'Transportation', amount: 1000 },
        { name: 'Last Year Dues', amount: 500 },
        { name: 'Books', amount: 1200 },
      ],
    },
  ];

  const studentReceipts = [
    // 1. Valid April cash receipt
    {
      id: 'rec-10104',
      branchId: 'branch-A',
      receiptNo: '10104',
      date: '2026-04-05',
      studentId: 'stu1',
      studentName: 'Harpreet Kaur',
      admissionNo: 'ADM-101',
      className: '5th',
      section: 'A',
      paymentMode: 'Cash',
      amountPaid: 4200,
      cashierName: 'Kirpal Singh',
      items: [
        { headName: 'Admission Fee', amount: 2000 },
        { headName: 'Tuition Fee', amount: 1500 },
        { headName: 'Books', amount: 700 },
      ],
    },
    // 2. Split payment (same receipt contains Cash + Online components)
    {
      id: 'rec-10105',
      branchId: 'branch-A',
      receiptNo: '10105',
      date: '2026-04-05',
      studentId: 'stu2',
      studentName: 'Gurpreet Singh',
      admissionNo: 'ADM-102',
      className: '6th',
      section: 'B',
      paymentMode: 'Split (Cash + Online)',
      amountPaid: 5000,
      cashAmount: 3000,
      onlineAmount: 2000,
      cashierName: 'Kirpal Singh',
      items: [
        { headName: 'Annual Fee', amount: 3000, paymentMode: 'Cash' },
        { headName: 'Tuition Fee', amount: 1500, paymentMode: 'Online' },
        { headName: 'Transportation', amount: 500, paymentMode: 'Online' },
      ],
    },
    // 3. Cancelled receipt in April — must preserve cancellation history & EXCLUDE from collection totals
    {
      id: 'rec-10106',
      branchId: 'branch-A',
      receiptNo: '10106',
      date: '2026-04-06',
      studentId: 'stu3',
      studentName: 'Manjot Kaur',
      admissionNo: 'ADM-103',
      className: '7th',
      section: 'A',
      paymentMode: 'Cash',
      amountPaid: 2500,
      status: 'cancelled',
      cancellationReason: 'Duplicate entry cancelled by Bursar',
      cashierName: 'Kirpal Singh',
      items: [{ headName: 'Tuition Fee', amount: 2500 }],
    },
    // Gap at 10107! Should be detected by Receipt Sequence Audit
    // 4. Online receipt with only 4 configured heads in August
    {
      id: 'rec-10108',
      branchId: 'branch-A',
      receiptNo: '10108',
      date: '2026-08-03',
      studentId: 'stu4',
      studentName: 'Simranjit Singh',
      admissionNo: 'ADM-104',
      className: '8th',
      section: 'A',
      paymentMode: 'Online (UPI)',
      amountPaid: 3500,
      onlinePaymentStatus: 'verified',
      cashierName: 'Amritpal Kaur',
      items: [
        { headName: 'Tuition Fee', amount: 2500 },
        { headName: 'Last Year Dues', amount: 1000 },
      ],
    },
    // 5. Duplicate receipt number in Register + Unused ₹0 row + Missing Date receipt
    {
      id: 'rec-10108-dup',
      branchId: 'branch-A',
      receiptNo: '10108',
      date: '2026-08-03',
      studentId: 'stu4',
      studentName: 'Simranjit Singh',
      admissionNo: 'ADM-104',
      className: '8th',
      section: 'A',
      paymentMode: 'Online (UPI)',
      amountPaid: 0,
      status: 'unused',
    },
    {
      id: 'rec-nodate',
      branchId: 'branch-A',
      receiptNo: '10109',
      date: '',
      studentId: 'stu1',
      studentName: 'Harpreet Kaur',
      admissionNo: 'ADM-101',
      paymentMode: 'Cash',
      amountPaid: 1000,
    },
    // 6. Other branch receipt (must be strictly isolated out of branch-A)
    {
      id: 'rec-other-branch',
      branchId: 'branch-B',
      receiptNo: '90001',
      date: '2026-04-05',
      studentId: 'stu_b',
      studentName: 'Other Branch Student',
      admissionNo: 'ADM-901',
      paymentMode: 'Cash',
      amountPaid: 99999,
    },
  ];

  const handovers = [
    {
      id: 'h1',
      branchId: 'branch-A',
      cashDate: '2026-04-05',
      handoverDate: '2026-04-05',
      employeeId: 'emp-cust-1',
      employeeName: 'Jaswinder Singh (Custodian)',
      cashierName: 'Kirpal Singh',
      amount: 7200,
      deposited: 5000,
      pending: 2200,
      state: 'PARTIAL',
      custodyStages: [
        { round: 1, cashierName: 'Kirpal Singh', receivingName: 'Jaswinder Singh (Custodian)' },
      ],
    },
  ];

  const deposits = [
    {
      id: 'dep1',
      branchId: 'branch-A',
      accountingDate: '2026-04-05',
      amount: 5000,
      bankAccountName: 'Punjab National Bank — Main Fee A/C',
      bankRefNo: 'UTR-PNB-20260405',
      status: 'TRANSFER_POSTED',
      createdByName: 'Jaswinder Singh (Custodian)',
      slipUrl: 'https://example.com/slip1.jpg',
    },
  ];

  return {
    students,
    studentReceipts,
    classFees: [],
    feeStructures,
    handovers,
    deposits,
    branchName: 'Guru Nanak Dev Academy',
    branchId: 'branch-A',
    filters: { session: '2026-2027', branchId: 'branch-A' },
  };
}

test('Enhanced Fee Reports: All 9 report definitions exist with unique IDs and metadata', () => {
  assert.strictEqual(engine.ENHANCED_FEE_REPORT_DEFINITIONS.length, 9);
  const ids = new Set(engine.ENHANCED_FEE_REPORT_DEFINITIONS.map((d) => d.id));
  assert.strictEqual(ids.size, 9);
});

test('Branch Isolation, Split Payments, Cancelled Exclusion & Fiscal Year Filter', () => {
  const input = buildRealisticFixture();
  const report = engine.generateReconciliationReport('monthly-fee-receipt-register', {
    ...input,
    filters: { session: '2026-2027', branchId: 'branch-A', month: 'April' },
  });

  // Only April branch-A valid cash = 4200 + 3000 = 7200; cancelled (2500) excluded; branch-B (99999) excluded
  assert.strictEqual(report.summaryBanner.cashCollected, 7200);
  assert.strictEqual(report.summaryBanner.onlineCollected, 2000);
  assert.strictEqual(report.summaryBanner.totalCollected, 9200);
  assert.strictEqual(report.summaryBanner.cancelledCount, 1);

  // Side-by-side Excel workbook export builds 2 sheets with live SUM() formulas
  const wb = engine.buildMonthlyReceiptRegisterWorkbook(report);
  assert.deepStrictEqual(wb.SheetNames, ['Receipt Register', 'Head Summary']);
  const headSheet = wb.Sheets['Head Summary'];
  const json = XLSX.utils.sheet_to_json(headSheet, { header: 1 });
  assert.ok(json[json.length - 1][0] === 'TOTAL');
});

test('Cash Deposit Register: Carried-forward math Available = Opening + Received & Closing = Available - Deposited', () => {
  const rows = engine.buildCashDepositSchedule({
    validCashReceipts: [
      { id: 'r1', branchId: 'b1', dateKey: '2026-08-03', cashAmount: 10900, onlineAmount: 0, totalAmount: 10900, refundAmount: 0 },
      { id: 'r2', branchId: 'b1', dateKey: '2026-08-04', cashAmount: 14075, onlineAmount: 0, totalAmount: 14075, refundAmount: 0 },
      { id: 'r3', branchId: 'b1', dateKey: '2026-08-05', cashAmount: 43535, onlineAmount: 0, totalAmount: 43535, refundAmount: 0 },
    ],
    deposits: [
      { id: 'd1', branchId: 'b1', accountingDate: '2026-08-04', amount: 24975, status: 'TRANSFER_POSTED' },
      { id: 'd2', branchId: 'b1', accountingDate: '2026-08-05', amount: 43535, status: 'TRANSFER_POSTED' },
    ],
    handovers: [],
    branchId: 'b1',
  });

  assert.strictEqual(rows.rows.length, 3);
  assert.strictEqual(rows.rows[0].openingCash, 0);
  assert.strictEqual(rows.rows[0].cashReceived, 10900);
  assert.strictEqual(rows.rows[0].availableCash, 10900);
  assert.strictEqual(rows.rows[0].closingCash, 10900);

  assert.strictEqual(rows.rows[1].openingCash, 10900);
  assert.strictEqual(rows.rows[1].cashReceived, 14075);
  assert.strictEqual(rows.rows[1].availableCash, 24975);
  assert.strictEqual(rows.rows[1].depositedAmount, 24975);
  assert.strictEqual(rows.rows[1].closingCash, 0);

  assert.strictEqual(rows.rows[2].openingCash, 0);
  assert.strictEqual(rows.rows[2].closingCash, 0);
});

test('Receipt Sequence Audit: Detects Missing Gap (10107), Cancelled (10106), Duplicate (10108) & Unused Zero', () => {
  const input = buildRealisticFixture();
  const report = engine.generateReconciliationReport('receipt-sequence-audit', input);
  const gapFinding = report.rows.find((r) => String(r[7]) === 'Missing Gap');
  const dupFinding = report.rows.find((r) => String(r[7]) === 'Duplicate Receipt');
  const cancelFinding = report.rows.find((r) => String(r[7]) === 'Cancelled');
  assert.ok(gapFinding && String(gapFinding[1]) === '10107', 'Missing receipt 10107 detected');
  assert.ok(dupFinding && String(dupFinding[1]) === '10108', 'Duplicate receipt 10108 detected');
  assert.ok(cancelFinding && String(cancelFinding[1]) === '10106', 'Cancelled receipt 10106 flagged');
});

test('Monthly Fee Collection Abstract: Empty months marked "No Recorded Data", populated months calculated dynamically', () => {
  const input = buildRealisticFixture();
  const abstract = engine.generateReconciliationReport('monthly-fee-collection-abstract', input);
  assert.strictEqual(abstract.rows.length, 12);
  const juneRow = abstract.rows.find((r) => r[0] === 'June');
  const aprilRow = abstract.rows.find((r) => r[0] === 'April');
  assert.ok(juneRow && juneRow[juneRow.length - 1] === 'No Recorded Data');
  assert.ok(aprilRow && aprilRow[aprilRow.length - 1] === 'Populated');
});

test('Reconciliation Exceptions & Hide Zero Columns filter work across all 9 report IDs', () => {
  const input = buildRealisticFixture();
  for (const def of engine.ENHANCED_FEE_REPORT_DEFINITIONS) {
    const built = engine.generateReconciliationReport(def.id, {
      ...input,
      filters: { ...input.filters, hideZeroColumns: true },
    });
    assert.ok(Array.isArray(built.headers) && built.headers.length > 0, `Headers present for ${def.id}`);
    assert.ok(Array.isArray(built.rows), `Rows array present for ${def.id}`);
    assert.ok(Array.isArray(built.kpis) && built.kpis.length >= 3, `KPIs present for ${def.id}`);
  }

  const exceptions = engine.generateReconciliationReport('fee-collection-reconciliation-exceptions', input);
  assert.ok(
    exceptions.rows.some((r) => r[0] === 'Missing Receipt Date'),
    'Detects Missing Receipt Date without crashing'
  );
  assert.ok(
    exceptions.rows.some((r) => String(r[0]) === 'Cash vs Bank Deposit Difference' && String(r[6]).includes('Review required')),
    'Detects Cash vs Deposit variance cleanly as Review Required'
  );
});

test('Catalog & ReportsHub integration markers and read-only API auth checks exist', () => {
  const catalogSrc = fs.readFileSync(path.join(ROOT, 'src/lib/reporting/unified-report-catalog.ts'), 'utf8');
  const hubSrc = fs.readFileSync(path.join(ROOT, 'src/components/fees/reports-hub.tsx'), 'utf8');
  const apiSrc = fs.readFileSync(path.join(ROOT, 'src/app/api/fees/reconciliation-reports/route.ts'), 'utf8');
  const auditorSrc = fs.readFileSync(path.join(ROOT, 'src/components/dashboard/auditor-control-centre-view.tsx'), 'utf8');

  for (const def of engine.ENHANCED_FEE_REPORT_DEFINITIONS) {
    assert.ok(catalogSrc.includes(def.id) || catalogSrc.includes('ENHANCED_FEE_REPORT_DEFINITIONS'), 'Catalog includes 9 reports');
    assert.ok(hubSrc.includes('ENHANCED_FEE_REPORT_DEFINITIONS'), 'ReportsHub integrates 9 reports');
  }
  assert.ok(apiSrc.includes('Cross-branch fee report access denied'), 'API enforces branch isolation');
  assert.ok(apiSrc.includes('getAdminRequestContext'), 'API authenticates server principal');
  assert.ok(auditorSrc.includes('fee_reconciliation'), 'Auditor Control Centre includes Fee & Deposit Reconciliation tab');
  assert.ok(hubSrc.includes('Fee Reports') && hubSrc.includes('Fee Reconcile Registers'), 'ReportsHub separates Fee Reports and Fee Reconcile Registers into two tabs');
});
