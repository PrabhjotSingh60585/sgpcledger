const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const ROOT = path.join(__dirname, '..');

function loadTsModule(relPath) {
  const fullPath = path.join(ROOT, relPath);
  const source = fs.readFileSync(fullPath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', compiled);
  fn(
    (id) => {
      if (id.startsWith('@/')) {
        const target = path.join(ROOT, 'src', id.slice(2));
        if (fs.existsSync(target + '.ts')) return loadTsModule(path.relative(ROOT, target + '.ts'));
      }
      if (id.startsWith('./') || id.startsWith('../')) {
        const resolved = path.resolve(path.dirname(fullPath), id);
        if (fs.existsSync(resolved + '.ts')) return loadTsModule(path.relative(ROOT, resolved + '.ts'));
      }
      return require(id);
    },
    mod,
    mod.exports,
    fullPath,
    path.dirname(fullPath)
  );
  return mod.exports;
}

const linkage = loadTsModule('src/lib/reporting/report-linkage-registry.ts');
const tallyStatements = loadTsModule('src/lib/accounting/tally-statements.ts');

test('1. All 17 Tally-style accounting reports are active in REPORT_LINKAGE_REGISTRY with permanent template IDs', () => {
  const requiredIds = [
    'acc_day_book', 'acc_cash_book', 'acc_bank_book', 'acc_journal_register',
    'acc_receipt_register', 'acc_payment_register', 'acc_contra_register', 'acc_group_summary',
    'acc_trial_balance_tally', 'acc_balance_sheet_tally', 'acc_income_expenditure_tally',
    'acc_cash_flow_statement', 'acc_receivables_ageing', 'acc_payables_ageing',
    'acc_cheque_register', 'acc_period_closing_audit', 'acc_reversal_register',
  ];
  for (const id of requiredIds) {
    const entry = linkage.getReportLinkage(id);
    assert.ok(entry, `Missing linkage for ${id}`);
    assert.equal(entry.status, 'active');
    assert.equal(entry.templateId, id);
    assert.equal(entry.pdfHandler, 'buildPdfReport');
    assert.equal(entry.excelHandler, 'buildExcelReport');
  }
});

test('2. buildTallyBookRegister produces Day Book, Cash Book, Contra, and Group Summary rows', () => {
  const accounts = [
    { id: 'cash', code: '1001', name: 'Cash in Hand', category: 'Asset', subCategory: 'Cash-in-Hand' },
    { id: 'bank', code: '1002', name: 'HDFC Bank', category: 'Asset', subCategory: 'Bank Accounts' },
    { id: 'fee', code: '3001', name: 'Tuition Fee Income', category: 'Income', subCategory: 'Direct Incomes' },
  ];
  const journals = [
    {
      id: 'j1',
      accountingDate: '2026-11-10',
      narration: 'Fee received in cash',
      lines: [
        { accountId: 'cash', debit: 5000, credit: 0 },
        { accountId: 'fee', debit: 0, credit: 5000 },
      ],
    },
    {
      id: 'j2',
      accountingDate: '2026-11-11',
      narration: 'Cash deposited to HDFC',
      lines: [
        { accountId: 'bank', debit: 5000, credit: 0 },
        { accountId: 'cash', debit: 0, credit: 5000 },
      ],
    },
  ];

  assert.equal(tallyStatements.buildTallyBookRegister({ kind: 'day_book', accounts, journals }).length, 2);
  assert.equal(tallyStatements.buildTallyBookRegister({ kind: 'contra_register', accounts, journals }).length, 1);
  assert.equal(tallyStatements.buildTallyBookRegister({ kind: 'receipt_register', accounts, journals }).length, 1);
  assert.equal(tallyStatements.buildTallyBookRegister({ kind: 'group_summary', accounts, journals }).length, 3);
});

test('3. Report Centre page wires direct PDF, Excel, and Print export handlers & bidirectional template adapter exists', () => {
  const reportsSrc = fs.readFileSync(path.join(ROOT, 'src/app/dashboard/reports/page.tsx'), 'utf8');
  assert.ok(reportsSrc.includes("directAction('pdf')"));
  assert.ok(reportsSrc.includes("directAction('excel')"));
  assert.ok(reportsSrc.includes("directAction('print')"));

  const storeSrc = fs.readFileSync(path.join(ROOT, 'src/lib/report-designer/template-store.ts'), 'utf8');
  assert.ok(storeSrc.includes('syncDedicatedSettingsToCentralTemplate'));
});
