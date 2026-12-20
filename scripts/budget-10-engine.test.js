import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sumExactPaise,
  formatBudgetAmount,
  computeEncumbrance,
  canCommitBudgetAmount,
  mergeBudgetCatalog,
  computeBurnRateAlert,
  computeYearEndRollover,
  validateVirementTransfer,
  computeBranchBenchmark,
} from '../src/lib/budget-10-engine.ts';

test('sumExactPaise eliminates floating-point drift on multi-billion INR totals', () => {
  const total = sumExactPaise([0.1, 0.2, 10_000_000_000, 25_000_000_000.7]);
  assert.equal(total, 35_000_000_001);
});

test('formatBudgetAmount supports exact INR, Lakhs, and Crores', () => {
  assert.equal(formatBudgetAmount(250_000_000, 'CRORE'), '₹25.00 Cr');
  assert.equal(formatBudgetAmount(500_000, 'LAKH'), '₹5.00 L');
  assert.match(formatBudgetAmount(125000, 'INR'), /1,25,000/);
});

test('computeEncumbrance applies 85% soft warning and 100% hard block', () => {
  const ok = computeEncumbrance({ approved: 1000, committed: 200, actual: 300, pending: 100 });
  assert.equal(ok.available, 400);
  assert.equal(ok.status, 'ok');
  assert.equal(canCommitBudgetAmount(ok, 400).allowed, true);
  assert.equal(canCommitBudgetAmount(ok, 401).allowed, false);

  const soft = computeEncumbrance({ approved: 1000, committed: 500, actual: 350 });
  assert.equal(soft.status, 'soft_warning');

  const blocked = computeEncumbrance({ approved: 1000, actual: 1000 });
  assert.equal(blocked.status, 'hard_blocked');
  assert.equal(canCommitBudgetAmount(blocked, 1).allowed, false);
});

test('mergeBudgetCatalog protects predefined SGPC heads from override and filters archived', () => {
  const predefined = [{ id: 'h1', code: 'HD-001', nameEn: 'Tuition Fee' }];
  const custom = [
    { id: 'h1', code: 'HD-001', nameEn: 'Attempted Override', archived: false },
    { id: 'c1', code: 'HD-078', nameEn: 'Solar Maintenance', archived: false },
    { id: 'c2', code: 'HD-079', nameEn: 'Old Head', archived: true },
  ];
  const active = mergeBudgetCatalog(predefined, custom, false);
  assert.equal(active.length, 2);
  assert.equal(active[0].nameEn, 'Tuition Fee');
  assert.equal(active[0].isPredefined, true);
  assert.equal(active[1].code, 'HD-078');
  assert.equal(active[1].isPredefined, false);
  assert.equal(mergeBudgetCatalog(predefined, custom, true).length, 3);
});

test('burn-rate alert, year-end rollover, virement validation, and benchmarking', () => {
  assert.equal(computeBurnRateAlert(computeEncumbrance({ approved: 1000, actual: 760 })), 'watch_75');
  assert.equal(computeBurnRateAlert(computeEncumbrance({ approved: 1000, actual: 860 })), 'soft_85');
  assert.equal(computeBurnRateAlert(computeEncumbrance({ approved: 1000, actual: 1050 })), 'hard_100');

  const rollover = computeYearEndRollover([
    { id: 'cap1', category: 'capital', available: 500_000 },
    { id: 'op1', category: 'operating_expenditure', available: 125_000 },
  ]);
  assert.equal(rollover.carryForwardTotal, 500_000);
  assert.equal(rollover.lapsedTotal, 125_000);

  const src = computeEncumbrance({ approved: 1000, actual: 400 });
  assert.equal(validateVirementTransfer(src, 250).valid, true);
  assert.equal(validateVirementTransfer(src, 700).valid, false);

  const bench = computeBranchBenchmark({
    totalIncome: 10_000_000,
    totalExpenditure: 8_000_000,
    totalSalary: 5_000_000,
    transportFee: 900_000,
    transportExpense: 1_000_000,
    activeStudents: 400,
  });
  assert.equal(bench.surplus, 2_000_000);
  assert.equal(bench.costPerStudent, 20_000);
  assert.equal(bench.salaryToIncomePct, 50);
  assert.equal(bench.transportRecoveryPct, 90);
});
