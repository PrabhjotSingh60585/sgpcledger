const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '../src/components/expenses/add-expense-dialog.tsx'), 'utf8');

test('P06 expense editor exposes its live posting context while editing line items', () => {
  assert.match(source, /const paymentMode = form\.watch\('paymentMode'\)/);
  assert.match(source, /const bankAccountId = form\.watch\('bankAccountId'\)/);
  assert.match(source, /const billStatus = form\.watch\('billStatus'\)/);
  assert.match(source, /const selectedSourceAccount = availableSourceAccounts\.find\(\(account\) => account\.id === bankAccountId\)/);
  assert.match(source, /aria-label="Current posting context"/);
  assert.match(source, /Settlement source/);
  assert.match(source, /grandBaseTotal\.toLocaleString\('en-IN'\)/);
  assert.match(source, /grandTaxTotal\.toLocaleString\('en-IN'\)/);
  assert.match(source, /grandPayableTotal\.toLocaleString\('en-IN'\)/);
});

test('P06 context display leaves the existing bill validation and submit flow in place', () => {
  assert.match(source, /paymentMode: z\.enum\(\['Bank', 'Cash', 'To be Paid', 'Cheque', 'Advance'\]\)/);
  assert.match(source, /billStatus: z\.enum\(\['Passed Bill', 'Unpassed Bill'\]\)/);
  assert.match(source, /items: z\.array\(expenseItemSchema\)\.min\(1/);
  assert.match(source, /path: \["bankAccountId"\]/);
  assert.match(source, /<form onSubmit=\{form\.handleSubmit\(onSubmit\)\}/);
  assert.match(source, /await addExpense\(/);
});
