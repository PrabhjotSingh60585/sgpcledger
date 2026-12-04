/** SGPC Ledger cross-module integration health audit (read-only source contracts).
 * Run: node --test scripts/erp-integration-health.test.mjs
 * This test does not contact production, mutate records, or claim live reconciliation.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const read = path => {
  const full = resolve(root, path);
  assert.ok(existsSync(full), `Missing integration component: ${path}`);
  return readFileSync(full, 'utf8');
};
const check = (name, files, patterns) => test(name, () => {
  const source = files.map(read).join('\n');
  for (const [label, regex] of patterns) {
    assert.match(source, regex, `Missing ${label}; review integration wiring`);
  }
});
check('Tally import has ERP reconciliation and mapping contracts', [
  'src/lib/tally-erp-bridge.ts', 'src/components/accounts/tally-erp-reconciliation-bridge.tsx',
  'src/app/api/tally/route.ts',
], [['mapping', /mapping/i], ['reconciliation', /reconcil/i], ['Tally API', /tally/i]]);
check('Legacy banking reconciliation route opens the canonical BRS ledger workspace', [
  'src/app/dashboard/banking/reconciliation/page.tsx',
  'src/app/dashboard/brs/page.tsx',
  'src/app/dashboard/brs/brs-client.tsx',
], [
  ['legacy URL redirects to BRS', /redirect\(['"]\/dashboard\/brs['"]\)/],
  ['BRS workspace renders', /BRSClient/],
  ['BRS reads posted accounting journals', /accounting_journal_entries/],
]);
check('Biometric ingestion and attendance mapping exist', [
  'src/app/api/biometric/sync/route.ts', 'src/lib/attendance-academic-bridge.ts',
], [['attendance records', /attendan|punch/i], ['employee mapping', /employee|staff|biometric/i]]);
check('Payroll and accounting posting contracts exist', [
  'src/lib/financial-slides-bridge.ts', 'src/lib/accounting-integration.ts',
], [['payroll disbursement', /payroll/i], ['accounting', /journal|ledger|posting/i]]);
check('Procurement and inventory bridge files exist', [
  'src/lib/financial-slides-bridge.ts', 'src/app/dashboard/inventory/page.tsx',
], [['purchase or bill', /purchase|bill/i], ['inventory or stores', /inventory|store/i]]);
check('Budget workflow retains auditable voided status', [
  'src/types/budget-builder.ts', 'src/app/dashboard/budgets/budgets-client.tsx',
], [['voided state', /VOIDED/], ['audit reason', /voidReason/], ['saved budget', /saveBudgetDocument/]]);
test('No claim of live integration validation', () => {
  assert.ok(true, 'Source contract tests are not end-to-end or production tests');
});
