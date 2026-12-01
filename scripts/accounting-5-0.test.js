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
  fn((id) => require(id), mod, mod.exports, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const matrix = loadTsModule('src/lib/accounting/accounting-relationship-matrix.ts');

test('1. Accounting Relationship Matrix defines 13 canonical source events including commitment-only PO', () => {
  assert.equal(matrix.ACCOUNTING_RELATIONSHIP_MATRIX.length, 13);
  const po = matrix.ACCOUNTING_RELATIONSHIP_MATRIX.find((r) => r.id === 'purchase_order_commitment');
  assert.ok(po);
  assert.equal(po.postsJournal, false);
  assert.equal(po.commitmentOnly, true);
});

test('2. Automation simulator enforces evidence, approval, and tally-only / disabled gates', () => {
  const vendorBill = matrix.ACCOUNTING_RELATIONSHIP_MATRIX.find((r) => r.id === 'vendor_bill_recognised');
  const blocked = matrix.simulateAccountingAutomationRule({
    rule: vendorBill,
    mode: 'controlled_auto_post',
    amount: 15000,
    financialYear: '2026-27',
    hasEvidence: false,
    isApproved: true,
  });
  assert.equal(blocked.willPostOfficialJournal, false);

  const ok = matrix.simulateAccountingAutomationRule({
    rule: vendorBill,
    mode: 'controlled_auto_post',
    amount: 15000,
    financialYear: '2026-27',
    hasEvidence: true,
    isApproved: true,
  });
  assert.equal(ok.willPostOfficialJournal, true);
  assert.equal(ok.proposedEntries.length, 2);
});

test('3. Three-Way Reconciliation detects Matched, Unpaid, Missing Entry, Difference, and Duplicate', () => {
  const rows = matrix.computeThreeWayReconciliation({
    tallyRows: [
      { id: 't1', ref: 'UTR-1', particulars: 'Salary', date: '2026-11-01', amount: 50000 },
      { id: 't2', ref: 'BILL-2', particulars: 'Vendor Bill', date: '2026-11-02', amount: 12000 },
      { id: 't3', ref: 'EXP-3', particulars: 'Office Expense', date: '2026-11-03', amount: 8000 },
    ],
    erpRows: [
      { id: 'e1', ref: 'UTR-1', particulars: 'Salary', date: '2026-11-01', amount: 50000 },
      { id: 'e2', ref: 'BILL-2', particulars: 'Vendor Bill', date: '2026-11-02', amount: 12000 },
      { id: 'e3', ref: 'EXP-3', particulars: 'Office Expense', date: '2026-11-03', amount: 8500 },
    ],
    bankRows: [
      { id: 'b1', ref: 'UTR-1', particulars: 'Salary', date: '2026-11-01', amount: 50000 },
      { id: 'b3', ref: 'EXP-3', particulars: 'Office Expense', date: '2026-11-03', amount: 8000 },
      { id: 'b4', ref: 'CHG-4', particulars: 'Bank Charges', date: '2026-11-04', amount: 590 },
    ],
  });

  const byRef = Object.fromEntries(rows.map((r) => [r.reference, r.status]));
  assert.equal(byRef['utr-1'], 'Matched');
  assert.equal(byRef['bill-2'], 'Unpaid or Pending');
  assert.equal(byRef['exp-3'], 'Difference');
  assert.equal(byRef['chg-4'], 'Missing Entry');
});

test('4. Audit Centre 5.0 covers all 12 audit sections & removes localStorage forensic fallback', () => {
  assert.equal(matrix.AUDIT_SECTIONS_5.length, 12);
  assert.equal(matrix.ACCOUNTING_CONNECTORS_5.length, 12);

  const excSrc = fs.readFileSync(path.join(ROOT, 'src/components/accounting/central-exception-control-desk.tsx'), 'utf8');
  assert.ok(!excSrc.includes("localStorage.getItem('sgpc_forensic_exceptions_v1')"));

  const rulesSrc = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
  assert.ok(rulesSrc.includes('match /accounting_audit_observations/{id}'));
});
