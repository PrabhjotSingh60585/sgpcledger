import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createTsLoader } from './support/load-ts.mjs';

const loadTs = createTsLoader();
const { calculateSalaryForEmployee } = loadTs(
  fileURLToPath(new URL('../src/lib/payroll/attendance-salary-calculator.ts', import.meta.url))
);

const employee = { amount: 30000 };
const base = { totalDays: 30, cl: 0, ml: 0, lwp: 0, breakDays: 0, od: 0, hd: 0 };
for (const [name, changes, expected] of [
  ['full attendance', {}, 30],
  ['unpaid leave and break deducted once', { lwp: 2, breakDays: 1 }, 27],
  ['half days', { hd: 2 }, 29],
  ['on duty is paid', { od: 3 }, 30],
  ['combined deductions', { lwp: 2, breakDays: 1, hd: 2 }, 26],
  ['zero payable days', { lwp: 30 }, 0],
]) {
  test(name, () => {
    const result = calculateSalaryForEmployee(employee, undefined, { ...base, ...changes }, []);
    assert.equal(result.payableDays, expected);
    assert.equal(result.netSalary, expected * 1000);
  });
}
