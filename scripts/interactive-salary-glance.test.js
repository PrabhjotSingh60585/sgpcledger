/**
 * SGPC Ledger — Interactive Salary Glance Sheet Tests
 * Run with: node --test scripts/interactive-salary-glance.test.js
 */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');

function loadTs(relPath) {
  const fullPath = path.join(ROOT, relPath);
  const src = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: fullPath,
  }).outputText;

  const mod = { exports: {} };
  const dir = path.dirname(fullPath);
  const localRequire = (specifier) => {
    if (specifier.startsWith('@/')) {
      const target = path.join(ROOT, 'src', specifier.slice(2));
      return loadTs(path.relative(ROOT, /\.tsx?$/.test(target) ? target : `${target}.ts`));
    }
    if (specifier.startsWith('.')) {
      const target = path.resolve(dir, specifier);
      return loadTs(path.relative(ROOT, /\.tsx?$/.test(target) ? target : `${target}.ts`));
    }
    return require(specifier);
  };
  const fn = new Function('exports', 'require', 'module', '__filename', '__dirname', transpiled);
  fn(mod.exports, localRequire, mod, fullPath, dir);
  return mod.exports;
}

const glance = loadTs('src/lib/interactive-salary-glance.ts');

test('Shows ONLY applied salary structure heads (hides 0-value unconfigured HRA/DA/TDS/Allowances) and sorts by staff Sr. No.', () => {
  const structures = [
    {
      id: 'st-1',
      name: 'Teaching Scale',
      paymentMode: 'Fully SGPC Paid',
      earnings: [
        { id: '1', name: 'HRA', isCustom: false, calculationType: 'Percentage', value: 20, isAttendanceBased: true },
        { id: '2', name: 'DA', isCustom: false, calculationType: 'Percentage', value: 0, isAttendanceBased: true },
        { id: '3', name: 'Medical Allowance', isCustom: false, calculationType: 'Fixed', value: 0, isAttendanceBased: false },
        { id: '4', name: 'Special Allowance', isCustom: false, calculationType: 'Fixed', value: 1500, isAttendanceBased: false },
      ],
      deductions: [
        { id: 'd1', name: 'EPF', isCustom: false, calculationType: 'Percentage', value: 0, isAttendanceBased: true },
        { id: 'd2', name: 'ESI', isCustom: false, calculationType: 'Percentage', value: 0, isAttendanceBased: true },
        { id: 'd3', name: 'TDS', isCustom: false, calculationType: 'Fixed', value: 1000, isAttendanceBased: false },
      ],
    },
    {
      id: 'st-unused',
      name: 'Other Unused Structure',
      paymentMode: 'Fully SGPC Paid',
      earnings: [
        { id: '5', name: 'Transport Allowance', isCustom: false, calculationType: 'Fixed', value: 3000, isAttendanceBased: false },
      ],
      deductions: [],
    },
  ];

  // Employees given out of Sr. No. order; one has no structure so must be excluded
  const employees = [
    { id: 'e-3', srNo: 12, name: 'Amritpal Kaur', designation: 'TGT', salaryStructureId: 'st-1', amount: 25000, status: 'Active' },
    { id: 'e-1', srNo: 2, name: 'Baljit Singh', designation: 'Principal', salaryStructureId: 'st-1', amount: 40000, status: 'Active' },
    { id: 'e-nostruct', srNo: 1, name: 'Unassigned Helper', designation: 'Helper', salaryStructureId: '', amount: 12000, status: 'Active' },
  ];

  const salaries = [
    {
      id: 'sal-2',
      employeeId: 'e-1',
      month: 11,
      year: 2026,
      payableDays: 30,
      basicSalary: 40000,
      grossSalary: 49500,
      totalDeductions: 1000,
      netSalary: 48500,
      earnings: [
        { name: 'HRA', value: 8000 },
        { name: 'DA', value: 0 },
        { name: 'Medical Allowance', value: 0 },
        { name: 'Special Allowance', value: 1500 },
      ],
      deductions: [
        { name: 'EPF', value: 0 },
        { name: 'ESI', value: 0 },
        { name: 'TDS', value: 1000 },
      ],
      status: 'Draft',
    },
  ];

  const res = glance.buildInteractiveSalaryGlanceData({
    employees,
    salaries,
    salaryStructures: structures,
    leaveRequests: [],
    month: 11,
    year: 2026,
  });

  // Excluded unassigned staff; sorted strictly by staff srNo ascending (2 then 12)
  assert.strictEqual(res.rows.length, 2);
  assert.strictEqual(res.rows[0].sr, 2);
  assert.strictEqual(res.rows[0].name, 'Baljit Singh');
  assert.strictEqual(res.rows[1].sr, 12);
  assert.strictEqual(res.rows[1].name, 'Amritpal Kaur');

  // Shows ONLY applied components (HRA & Special Allowance; TDS) — hides zero-value DA, Medical, EPF, ESI, and unused structure's Transport Allowance
  assert.deepStrictEqual(res.earningCols, ['HRA', 'Special Allowance']);
  assert.deepStrictEqual(res.deductionCols, ['TDS']);
});
