import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAccountingReport, assertAccountingReportValid } from '../src/lib/reporting/accounting-validation.ts';

const base = {
  metadata: { title: 'Fee Collection Summary' },
  tableData: {
    columns: [
      { id: 'particular', header: 'Particulars', type: 'text' },
      { id: 'amount', header: 'Amount', type: 'currency' },
      { id: 'count', header: 'Students', type: 'number' },
    ],
    rows: [
      { particular: 'Tuition', amount: '₹1,250.50', count: 10 },
      { particular: 'Transport', amount: '750.50', count: 5 },
    ],
    totalsRow: { particular: 'GRAND TOTAL', amount: 2001, count: 15 },
  },
};

test('passes independently recalculated currency and numeric totals', () => {
  const result = validateAccountingReport(base);
  assert.equal(result.ok, true);
  assert.equal(result.checksFailed, 0);
  assert.ok(result.checksPassed > 0);
});

test('blocks a mismatched supplied total and reports the difference', () => {
  const result = validateAccountingReport({
    ...base,
    tableData: { ...base.tableData, totalsRow: { particular: 'GRAND TOTAL', amount: 1999, count: 15 } },
  });
  assert.equal(result.ok, false);
  assert.equal(result.issues[0].code, 'TOTAL_MISMATCH');
  assert.equal(result.issues[0].expected, '2001.00');
  assert.equal(result.issues[0].actual, '1999.00');
  assert.equal(result.issues[0].difference, '2.00');
});

test('throws before export when a critical accounting discrepancy exists', () => {
  assert.throws(
    () => assertAccountingReportValid({
      ...base,
      tableData: { ...base.tableData, totalsRow: { particular: 'GRAND TOTAL', amount: 0, count: 15 } },
    }),
    /Accounting validation blocked/,
  );
});

test('detects row width and duplicate column identifiers', () => {
  const result = validateAccountingReport({
    metadata: { title: 'Malformed report' },
    tableData: {
      columns: [{ id: 'amount', header: 'Amount', type: 'currency' }, { id: 'amount', header: 'Duplicate', type: 'currency' }],
      rows: [[10]],
    },
  });
  assert.equal(result.ok, false);
  assert.ok(result.issues.some((issue) => issue.code === 'DUPLICATE_COLUMN'));
  assert.ok(result.issues.some((issue) => issue.code === 'ROW_WIDTH_MISMATCH'));
});

test('detects an unbalanced trial balance', () => {
  const result = validateAccountingReport({
    metadata: { title: 'Trial Balance' },
    tableData: {
      columns: [{ id: 'debit', header: 'Debit', type: 'currency' }, { id: 'credit', header: 'Credit', type: 'currency' }],
      rows: [{ debit: 1000, credit: 900 }],
    },
  });
  assert.equal(result.ok, false);
  assert.ok(result.issues.some((issue) => issue.code === 'TRIAL_BALANCE_UNBALANCED'));
});

test('validates additional Excel sheets as well as the primary sheet', () => {
  const result = validateAccountingReport({
    ...base,
    additionalSheets: [{
      name: 'Reconciliation',
      columns: [{ id: 'amount', header: 'Amount', type: 'currency' }],
      rows: [{ amount: 100 }],
      totalsRow: { amount: 90 },
    }],
  });
  assert.equal(result.ok, false);
  assert.ok(result.issues.some((issue) => issue.sheet === 'Reconciliation' && issue.code === 'TOTAL_MISMATCH'));
});

test('does not reject reports that intentionally omit a totals row', () => {
  const result = validateAccountingReport({
    ...base,
    tableData: { ...base.tableData, totalsRow: undefined },
  });
  assert.equal(result.ok, true);
});

test('recalculates net operational surplus as income less expenditure and ignores subtotal rows', () => {
  const result = validateAccountingReport({
    metadata: { title: 'Income & Expenditure Statement' },
    tableData: {
      columns: [
        { id: 'type', header: 'Section', type: 'text' },
        { id: 'amount', header: 'Amount', type: 'currency' },
      ],
      rows: [
        ['INCOME', 100],
        ['SUBTOTAL', 100],
        ['EXPENDITURE', 75],
        ['SUBTOTAL', 75],
      ],
      totalsRow: ['NET OPERATIONAL SURPLUS / (DEFICIT)', 25],
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.checksFailed, 0);
});

test('allows a Trial Balance explicitly labelled as a filtered subset while checking its supplied totals', () => {
  const result = validateAccountingReport({
    metadata: {
      title: 'Trial Balance',
      kpis: [{ label: 'Filtered Selection Check', value: 'Filtered subset' }],
    },
    tableData: {
      columns: [{ id: 'debit', header: 'Debit', type: 'currency' }, { id: 'credit', header: 'Credit', type: 'currency' }],
      rows: [{ debit: 100, credit: 40 }],
      totalsRow: { debit: 100, credit: 40 },
    },
  });
  assert.equal(result.ok, true);
});
