import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('financial-slides-bridge.ts removes dangerous hardcoded ₹5L budget and ₹10L bank fallbacks', () => {
  const src = fs.readFileSync(path.join(process.cwd(), 'src/lib/financial-slides-bridge.ts'), 'utf8');
  assert.doesNotMatch(src, /allocated\s*=\s*500000/);
  assert.doesNotMatch(src, /\|\|\s*500000\)/);
  assert.doesNotMatch(src, /currentBalance:\s*1000000/);
  assert.match(src, /budgetStatus:\s*'UNCONFIGURED'/);
  assert.match(src, /Authorized active bank account is required for payroll disbursement/);
  assert.match(src, /Payroll journal is unbalanced/);
});
