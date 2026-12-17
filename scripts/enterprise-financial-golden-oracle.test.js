const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith('@/')) {
    const target = path.resolve(__dirname, '..', 'src', request.slice(2));
    if (fs.existsSync(target + '.ts')) return target + '.ts';
    if (fs.existsSync(target + '.tsx')) return target + '.tsx';
    if (fs.existsSync(target + '.js')) return target + '.js';
    if (fs.existsSync(target)) return target;
  }
  return origResolve.call(this, request, parent, isMain, options);
};

require.extensions['.ts'] = function (module, filename) {
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  module._compile(compiled, filename);
};

const fixtures = JSON.parse(
  fs.readFileSync(
    path.resolve(__dirname, '..', 'docs/enterprise/financial-oracle-fixtures.json'),
    'utf8'
  )
);

const { calculateStudentFeeSummary } = require(
  path.resolve(__dirname, '..', 'src/lib/fee-calculation.ts')
);
const { calculateSalaryForEmployee } = require(
  path.resolve(__dirname, '..', 'src/lib/payroll/attendance-salary-calculator.ts')
);
const { computeClosingStockBalance } = require(
  path.resolve(__dirname, '..', 'src/lib/inventory/inventory-v3-engine.ts')
);

test('G05 Fee Oracle: calculateStudentFeeSummary matches independent golden conservation fixtures', () => {
  for (const fc of fixtures.fee_cases) {
    const summary = calculateStudentFeeSummary({
      student: fc.student,
      studentReceipts: fc.receipts,
      feeStructures: fc.feeStructures,
      feeDiscounts: fc.feeDiscounts,
      monthsElapsed: fc.monthsElapsed,
    });
    assert.equal(summary.grossDues, fc.expected.grossDues, `${fc.id}: grossDues`);
    assert.equal(summary.approvedDiscount, fc.expected.approvedDiscount, `${fc.id}: approvedDiscount`);
    assert.equal(summary.paidAmount, fc.expected.paidAmount, `${fc.id}: paidAmount`);
    assert.equal(summary.netOutstanding, fc.expected.netOutstanding, `${fc.id}: netOutstanding`);
    assert.equal(
      summary.grossDues - summary.approvedDiscount + summary.effectiveFine - summary.paidAmount,
      summary.netOutstanding,
      `${fc.id}: fee conservation invariant`
    );
  }
});

test('G05 Payroll Oracle: calculateSalaryForEmployee matches independent golden fixtures', () => {
  for (const pc of fixtures.payroll_cases) {
    const result = calculateSalaryForEmployee(
      pc.employee,
      undefined,
      pc.attendance,
      [],
      true,
      pc.monthKey
    );
    assert.equal(result.payableDays, pc.expected.payableDays, `${pc.id}: payableDays`);
    assert.equal(result.netSalary, pc.expected.netSalary, `${pc.id}: netSalary`);
  }
});

test('G05 Inventory Oracle: computeClosingStockBalance enforces stock conservation and blocks negative stock', () => {
  for (const ic of fixtures.inventory_cases) {
    const result = computeClosingStockBalance(ic.input);
    assert.equal(result.closing, ic.expected.closing, `${ic.id}: closing`);
    assert.equal(result.valid, ic.expected.valid, `${ic.id}: valid`);
  }
});
