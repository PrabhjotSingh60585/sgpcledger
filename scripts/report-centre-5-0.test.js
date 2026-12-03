const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadTs } = require('./report-centre-inventory');

const ROOT = path.join(__dirname, '..');

const linkage = loadTs('src/lib/reporting/report-linkage-registry.ts');
const tallyStatements = loadTs('src/lib/accounting/tally-statements.ts');
const { getUnifiedReportCatalog } = loadTs('src/lib/reporting/unified-report-catalog.ts');

test('1. All 17 legacy accounting reports retain template IDs and have a documented production disposition', () => {
  const requiredIds = [
    'acc_day_book', 'acc_cash_book', 'acc_bank_book', 'acc_journal_register',
    'acc_receipt_register', 'acc_payment_register', 'acc_contra_register', 'acc_group_summary',
    'acc_trial_balance_tally', 'acc_balance_sheet_tally', 'acc_income_expenditure_tally',
    'acc_cash_flow_statement', 'acc_receivables_ageing', 'acc_payables_ageing',
    'acc_cheque_register', 'acc_period_closing_audit', 'acc_reversal_register',
  ];
  const catalog = new Map(getUnifiedReportCatalog().map((report) => [report.id, report]));
  for (const id of requiredIds) {
    const entry = linkage.getReportLinkage(id);
    assert.ok(entry, `Missing linkage for ${id}`);
    assert.equal(entry.templateId, id);
    assert.equal(catalog.has(id), false, `${id} cannot use unpopulated generic journal arrays`);
    assert.ok(entry.reason);
    if (entry.replacementId) {
      assert.equal(entry.status, 'deprecated');
      const dedicated = catalog.get(entry.replacementId);
      assert.ok(dedicated?.href.startsWith('/dashboard/accounts'));
      assert.equal(dedicated.isExisting, true);
    } else {
      assert.equal(entry.status, 'disabled');
      assert.equal(entry.pdfHandler, '');
      assert.equal(entry.excelHandler, '');
    }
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
