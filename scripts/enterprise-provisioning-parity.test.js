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

const { calculateStudentFeeSummary } = require(
  path.resolve(__dirname, '..', 'src/lib/fee-calculation.ts')
);
const { calculateSalaryForEmployee } = require(
  path.resolve(__dirname, '..', 'src/lib/payroll/attendance-salary-calculator.ts')
);
const { validateWorkflowOnBehalfScope } = require(
  path.resolve(__dirname, '..', 'src/lib/canonical-workflow-engine.ts')
);

const SYNTHETIC_INSTITUTIONS = [
  {
    branchId: 'inst-alpha',
    tuitionMonthly: 1000,
    discountPct: 0,
    salaryMonthly: 24000,
    lwp: 0,
    expectedGross: 12000,
    expectedNetFee: 12000,
    expectedSalary: 24000,
  },
  {
    branchId: 'inst-beta',
    tuitionMonthly: 1500,
    discountPct: 10,
    salaryMonthly: 30000,
    lwp: 3,
    expectedGross: 18000,
    expectedNetFee: 16200,
    expectedSalary: 27000,
  },
  {
    branchId: 'inst-gamma',
    tuitionMonthly: 2000,
    discountPct: 25,
    salaryMonthly: 36000,
    lwp: 5,
    expectedGross: 24000,
    expectedNetFee: 18000,
    expectedSalary: 30000,
  },
];

test('G27: 3 synthetic institutions operate with distinct fee/payroll policies without source edits', () => {
  for (const inst of SYNTHETIC_INSTITUTIONS) {
    const feeSummary = calculateStudentFeeSummary({
      student: {
        id: `stu-${inst.branchId}`,
        name: `Student ${inst.branchId}`,
        classId: 'class-1',
        branchId: inst.branchId,
        discountId: inst.discountPct > 0 ? `disc-${inst.branchId}` : undefined,
        status: 'Active',
        feeStructureStartMonth: 'April',
      },
      feeStructures: [
        {
          id: `fs-${inst.branchId}`,
          branchId: inst.branchId,
          classId: 'class-1',
          heads: [
            {
              id: 'tuition',
              name: 'Tuition Fee',
              monthlyAmounts: {
                April: inst.tuitionMonthly, May: inst.tuitionMonthly, June: inst.tuitionMonthly,
                July: inst.tuitionMonthly, August: inst.tuitionMonthly, September: inst.tuitionMonthly,
                October: inst.tuitionMonthly, November: inst.tuitionMonthly, December: inst.tuitionMonthly,
                January: inst.tuitionMonthly, February: inst.tuitionMonthly, March: inst.tuitionMonthly,
              },
            },
          ],
        },
      ],
      feeDiscounts: inst.discountPct > 0 ? [
        {
          id: `disc-${inst.branchId}`,
          name: `${inst.discountPct}% Concession`,
          branchId: inst.branchId,
          discountType: 'Percentage',
          value: inst.discountPct,
          isActive: true,
        },
      ] : [],
      studentReceipts: [],
      monthsElapsed: 12,
    });

    assert.equal(feeSummary.grossDues, inst.expectedGross, `${inst.branchId} grossDues`);
    assert.equal(feeSummary.netOutstanding, inst.expectedNetFee, `${inst.branchId} netOutstanding`);

    const salary = calculateSalaryForEmployee(
      { amount: inst.salaryMonthly },
      undefined,
      { totalDays: 30, cl: 0, ml: 0, lwp: inst.lwp, breakDays: 0, od: 0, hd: 0 },
      [],
      true,
      '2026-11-01'
    );
    assert.equal(salary.netSalary, inst.expectedSalary, `${inst.branchId} netSalary`);
  }
});

test('G27/G03: provisioned institutions remain strictly isolated across workflow boundaries', () => {
  for (let i = 0; i < SYNTHETIC_INSTITUTIONS.length; i++) {
    for (let j = 0; j < SYNTHETIC_INSTITUTIONS.length; j++) {
      const caller = SYNTHETIC_INSTITUTIONS[i];
      const target = SYNTHETIC_INSTITUTIONS[j];
      const res = validateWorkflowOnBehalfScope({
        callerUid: `mgr-${caller.branchId}`,
        targetStaffUid: `staff-${target.branchId}`,
        callerCanonicalRole: 'branch',
        callerBranchId: caller.branchId,
        targetStaffBranchId: target.branchId,
        callerIsBranch: true,
        callerIsPrincipal: false,
        callerIsAdmin: false,
        callerIsDeveloper: false,
      });
      assert.equal(res.allowed, i === j, `${caller.branchId} -> ${target.branchId}`);
    }
  }
});

test('G20: desktop gateway uses fixed first-party ERP APIs without exposing server Gateway keys', () => {
  const gatewaySrc = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/lib/ai/desktop-gateway.ts'),
    'utf8'
  );
  assert.equal(gatewaySrc.includes('AI_GATEWAY_API_KEY'), false);
});
