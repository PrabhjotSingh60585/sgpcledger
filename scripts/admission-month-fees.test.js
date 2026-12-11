const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

function loadTypeScriptModule(relativePath) {
  const absolutePath = path.resolve(__dirname, '..', relativePath);
  const source = fs.readFileSync(absolutePath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const loaded = new Module(absolutePath, module);
  loaded.filename = absolutePath;
  loaded.paths = Module._nodeModulePaths(path.dirname(absolutePath));
  loaded._compile(compiled, absolutePath);
  return loaded.exports;
}

const {
  isRealizedFeeReceipt,
  calculateStudentFeeSummary,
  getAdmissionMonthBillingWindow,
} = loadTypeScriptModule('src/lib/fee-calculation.ts');

test('only realized collections reduce dues', () => {
  assert.equal(isRealizedFeeReceipt({ amount: 100, mode: 'Cash' }), true);
  assert.equal(isRealizedFeeReceipt({ amount: 100, mode: 'UPI', source: 'online_upi', onlinePaymentStatus: 'verified' }), true);
  for (const receipt of [
    { amount: 100, source: 'online_upi' },
    { amount: 100, onlinePaymentStatus: 'pending_verification' },
    { amount: 100, mode: 'Cheque', chequeStatus: 'Pending Clearance' },
    { amount: 100, status: 'reversed' },
    { amount: NaN, mode: 'Cash' },
    { amount: -10, mode: 'Cash' },
  ]) assert.equal(isRealizedFeeReceipt(receipt), false);
});

const student = (overrides = {}) => ({
  id: 'student-1',
  admissionNo: 'ADM-001',
  name: 'Test Student',
  classId: 'class-1',
  section: 'A',
  gender: 'Other',
  phoneNumber: '',
  dateOfBirth: '2018-01-01',
  admissionDate: '2026-12-15',
  academicYear: '2026-2027',
  admissionCategory: 'Regular',
  studentType: 'New',
  fatherName: '',
  address: '',
  city: '',
  state: '',
  pincode: '',
  photoUrl: null,
  status: 'Active',
  branchId: 'branch-1',
  ...overrides,
});

const feeStructures = [{
  id: 'fees-1',
  branchId: 'branch-1',
  classId: 'class-1',
  section: 'A',
  studentCategory: 'Regular',
  stream: 'None',
  admissionType: 'New',
  heads: [
    { id: 'tuition', name: 'Tuition', collectionType: 'Monthly', monthlyAmounts: { April: 100, May: 100, June: 100, July: 100, August: 100, September: 100, October: 100, November: 100, December: 100, January: 100, February: 100, March: 100 } },
    { id: 'activity', name: 'Activity', collectionType: 'Monthly', monthlyAmounts: { April: 20, May: 20, June: 20, July: 20, August: 20, September: 20, October: 20, November: 20, December: 20, January: 20, February: 20, March: 20 } },
  ],
}];

test('a December admission starts billing in December rather than charging April through November', () => {
  const summary = calculateStudentFeeSummary({
    student: student({ transportEnrolled: true, transportFare: 50 }),
    feeStructures,
    monthsElapsed: 12,
    asOfDate: new Date(2027, 2, 1),
  });

  assert.equal(summary.heads.find((head) => head.headName === 'Tuition').dueAmount, 400);
  assert.equal(summary.heads.find((head) => head.headName === 'Activity').dueAmount, 80);
  assert.equal(summary.heads.find((head) => head.isTransport).dueAmount, 200);
  assert.equal(summary.grossDues, 680);
});

test('admission-month percentage adjusts every monthly fee head and transport, then charges later months fully', () => {
  const summary = calculateStudentFeeSummary({
    student: student({
      admissionMonthFeePercent: 50,
      transportEnrolled: true,
      transportFare: 50,
    }),
    feeStructures,
    monthsElapsed: 12,
    asOfDate: new Date(2027, 2, 1),
  });

  assert.equal(summary.heads.find((head) => head.headName === 'Tuition').dueAmount, 350);
  assert.equal(summary.heads.find((head) => head.headName === 'Activity').dueAmount, 70);
  assert.equal(summary.heads.find((head) => head.isTransport).dueAmount, 175);
  assert.equal(summary.grossDues, 595);
});

test('legacy admissions start in April and admissions after the current fiscal year are not billed early', () => {
  const asOfDate = new Date(2026, 10, 5);
  assert.deepEqual(getAdmissionMonthBillingWindow('2025-12-15', asOfDate), {
    startMonthIndex: 0,
    adjustmentMonthIndex: null,
  });
  assert.deepEqual(getAdmissionMonthBillingWindow('2027-04-01', asOfDate), {
    startMonthIndex: 12,
    adjustmentMonthIndex: null,
  });
});

test('shared accounting engine, ledger, portal, and reports use admission-aware component calculations', () => {
  const root = path.resolve(__dirname, '..');
  const ledger = fs.readFileSync(path.join(root, 'src/components/fees/student-fee-ledger.tsx'), 'utf8');
  const studentDashboard = fs.readFileSync(path.join(root, 'src/app/dashboard/student/page.tsx'), 'utf8');
  const reports = fs.readFileSync(path.join(root, 'src/lib/fee-reports-dataset.ts'), 'utf8');
  const paymentValidation = fs.readFileSync(path.join(root, 'src/lib/payments/server-fee-validation.ts'), 'utf8');

  assert.match(ledger, /getAdmissionAdjustedMonthlyFee/);
  assert.match(ledger, /admissionMonthFeePercent/);
  assert.match(studentDashboard, /calculateStudentFeeSummary/);
  assert.match(reports, /calculateStudentFeeSummary/);
  assert.match(paymentValidation, /calculateStudentFeeSummary/);
});
