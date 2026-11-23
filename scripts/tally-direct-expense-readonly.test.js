const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const fromRepo = (name) => fs.readFileSync(path.resolve(__dirname, '..', name), 'utf8');

test('direct-expenses endpoint is read-only and requires verified finance identity and branch', () => {
  const route = fromRepo('src/app/api/accounting/direct-expenses/route.ts');
  assert.match(route, /export async function GET\(/);
  assert.doesNotMatch(route, /export async function (?:POST|PUT|PATCH|DELETE)\(/);
  assert.match(route, /getRequestPrincipal\(request\)/);
  assert.match(route, /verifiedProfile\.exists/);
  assert.match(route, /hasCompletedAccountingTwoFactor/);
  assert.match(route, /ownBranch !== branchId/);
  assert.match(route, /entry\.accountingSource !== 'TALLY'/);
  assert.match(route, /line\?\.accountingSource === 'TALLY'/);
  assert.match(route, /source: 'TALLY'/);
  assert.match(route, /line\.debit \|\| 0\).*Number\(line\.credit \|\| 0\)/);
});

test('expense ledger screens expose no manual add edit or delete controls', () => {
  const page = fromRepo('src/app/dashboard/expenses/page.tsx');
  const billHub = fromRepo('src/app/dashboard/bill-management/bill-management-client.tsx');
  const ledger = fromRepo('src/components/expenses/tally-direct-expenses-ledger.tsx');
  assert.match(page, /<TallyDirectExpensesLedger\s*\/>/);
  assert.match(billHub, /<TallyDirectExpensesLedger\s*\/>/);
  for (const source of [page, billHub, ledger]) {
    assert.doesNotMatch(source, /<AddExpenseDialog\b/);
    assert.doesNotMatch(source, /<EditExpenseDialog\b/);
    assert.doesNotMatch(source, /deleteExpense\(/);
  }
  assert.match(page, /Supporting Bills/);
  assert.match(page, /Operational Pending Payments/);
});

test('ledger keeps mapped names and original Tally references with PDF and Excel export', () => {
  const ledger = fromRepo('src/components/expenses/tally-direct-expenses-ledger.tsx');
  assert.match(ledger, /resolveTallyLedgerToBudgetHead/);
  assert.match(ledger, /Original Tally Ledger/);
  assert.match(ledger, /voucherNumber/);
  assert.match(ledger, /XLSX\.writeFile/);
  assert.match(ledger, /pdf\.save/);
  assert.doesNotMatch(ledger, /addDoc\(|deleteDoc\(|setDoc\(/);
});
