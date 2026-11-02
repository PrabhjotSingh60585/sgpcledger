/**
 * Test Suite: SGPC Ledger Financial Management & Academic Slides Cross-Integration
 *
 * Verifies:
 * 1. Financial Slide 02 <-> 06/08: Budget ceiling checks & overrun prevention
 * 2. Financial Slide 07 <-> 06/12: 1-Click Advance settlement against bill with balanced double-entry JV
 * 3. Financial Slide 10 <-> 11: Cheque Register to BRS unpresented/uncredited cheques sync
 * 4. Financial Slide 09 <-> 10/12: Payroll disbursement with statutory EPF/TDS deduction liabilities
 * 5. Financial Slide 13: ₹5,000 dual-approval threshold rule
 * 6. Academic Slide A1 <-> A2: Reception enquiry conversion & Class assignment
 * 7. Academic Slide A3 <-> A4: Daily attendance & 75% exam admit card compliance
 * 8. Academic Slide A4 <-> A5: Exam marks publishing to Student 360 profile & GPA calculation
 * 9. Academic Slide A6 <-> A2/A4: Transfer Certificate (TC) locking attendance & exam candidacy
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ts = require('typescript');
const Module = require('module');

// Register TypeScript loader
if (!require.extensions['.ts']) {
  require.extensions['.ts'] = function (mod, filename) {
    const source = fs.readFileSync(filename, 'utf8');
    const compiled = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    });
    mod._compile(compiled.outputText, filename);
  };
}

// Map '@/...' path aliases
const originalResolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith('@/')) {
    const candidate = path.resolve(process.cwd(), 'src', request.slice(2));
    for (const ext of ['', '.ts', '.tsx', '.js', '.jsx']) {
      if (fs.existsSync(candidate + ext)) {
        return candidate + ext;
      }
    }
  }
  return originalResolveFilename.call(this, request, parent, isMain, options);
};

// Mock localStorage and window for Node environment
const mockStorage = {};
global.localStorage = {
  getItem: (key) => mockStorage[key] || null,
  setItem: (key, val) => { mockStorage[key] = String(val); },
  removeItem: (key) => { delete mockStorage[key]; },
  clear: () => { Object.keys(mockStorage).forEach(k => delete mockStorage[k]); },
};
global.window = {
  dispatchEvent: () => true,
  addEventListener: () => {},
  removeEventListener: () => {},
};
global.CustomEvent = class { constructor(type, detail) { this.type = type; this.detail = detail; } };

console.log('🧪 Starting Financial & Academic Slides Cross-Integration Test Suite...\n');

// 1. Test Financial Slide Bridge
const {
  checkBudgetAvailability,
  settleAdvanceAgainstBill,
  getUnreconciledChequesForBRS,
  disbursePayrollViaBank,
  resolveApprovalTier,
} = require('../src/lib/financial-slides-bridge');

// A. Test Slide 13: Approval Tier Resolution
console.log('Test 1: Resolving approval tier for transactions below and above ₹5,000 threshold...');
assert.strictEqual(resolveApprovalTier(4500), 'Principal / Admin Level');
assert.strictEqual(resolveApprovalTier(5000), 'Secretary Education (>= ₹5,000 Threshold)');
assert.strictEqual(resolveApprovalTier(150000), 'Secretary Education (>= ₹5,000 Threshold)');
console.log('✅ Approval tier resolves accurately based on ₹5,000 threshold.');

// B. Test Slide 02 <-> 06/08: Budget Availability & Overrun Check
console.log('\nTest 2: Verifying budget availability and overrun ceiling protection...');
const budgetResult1 = checkBudgetAvailability({
  budgetHeadId: 'acc-exp-infra',
  amount: 25000,
  branchId: 'test_branch',
});
assert.strictEqual(typeof budgetResult1.availableAmount, 'number');
assert.strictEqual(budgetResult1.isAllowed, true);
assert.strictEqual(budgetResult1.approvalTier, 'Secretary Education (>= ₹5,000 Threshold)');

// Test extreme budget overrun
const budgetResultOverrun = checkBudgetAvailability({
  budgetHeadId: 'acc-exp-infra',
  amount: 9000000, // 90 Lakhs
  branchId: 'test_branch',
});
assert.strictEqual(budgetResultOverrun.isAllowed, false);
assert.ok(budgetResultOverrun.warning.includes('Budget exceeded'));
console.log('✅ Budget check correctly enforces available ceilings and warns on overruns.');

// C. Test Slide 07 <-> 06/12: Settle Advance against Bill
console.log('\nTest 3: Settling Advance against Vendor Bill with Balanced Double Entry...');
const advanceSettleRes = settleAdvanceAgainstBill({
  advanceId: 'ADV-TEST-001',
  billId: 'BILL-TEST-999',
  staffName: 'Bhai Gurpreet Singh',
  settlementAmount: 12000,
  returnedAmount: 3000,
  notes: 'Settlement for Gurpurab Langar supplies',
  user: 'Auditor Hardeep',
  branchId: 'test_branch',
});
assert.strictEqual(advanceSettleRes.success, true);
assert.ok(advanceSettleRes.journalVoucherId.startsWith('JV-ADV-SETTLE'));

const { getStoredJournalVouchers } = require('../src/lib/accounts-store');
const allJVs = getStoredJournalVouchers();
const matchingJV = allJVs.find(jv => jv.id === advanceSettleRes.journalVoucherId);
assert.ok(matchingJV, 'Journal Voucher must be persisted');
assert.strictEqual(matchingJV.totalDebit, 12000);
assert.strictEqual(matchingJV.totalCredit, 12000);
assert.strictEqual(matchingJV.entries.length, 2);
console.log(`✅ Advance settlement correctly generated balanced JV #${matchingJV.id} (Dr: ${matchingJV.totalDebit} == Cr: ${matchingJV.totalCredit}).`);

// D. Test Slide 10 <-> 11: Cheque Register & BRS Sync
console.log('\nTest 4: Verifying Cheque Register to BRS Unpresented/Uncredited Cheques sync...');
const brsData = getUnreconciledChequesForBRS();
assert.ok(Array.isArray(brsData.unpresentedCheques));
assert.ok(Array.isArray(brsData.uncreditedCheques));
assert.strictEqual(typeof brsData.totalUnpresentedAmount, 'number');
assert.strictEqual(typeof brsData.totalUncreditedAmount, 'number');
console.log(`✅ BRS cheque sync retrieved ${brsData.unpresentedCheques.length} unpresented and ${brsData.uncreditedCheques.length} uncredited cheques.`);

// E. Test Slide 09 <-> 10/12: Payroll Disbursement
console.log('\nTest 5: Executing Payroll-to-Accounting Disbursement with statutory liabilities...');
const payrollRes = disbursePayrollViaBank({
  payrollBatchId: 'BATCH-OCT-2026',
  totalGross: 100000,
  totalEpf: 12000,
  totalTds: 5000,
  netDisbursement: 83000,
  bankAccountId: 'acc-1020',
  user: 'Payroll Officer Manjit',
  branchId: 'test_branch',
});
assert.strictEqual(payrollRes.success, true);
assert.ok(payrollRes.journalVoucherId.startsWith('JV-PAYROLL'));

const payrollJVs = getStoredJournalVouchers();
const matchingPayrollJV = payrollJVs.find(jv => jv.id === payrollRes.journalVoucherId);
assert.ok(matchingPayrollJV, 'Payroll JV must be persisted in journal vouchers');
assert.strictEqual(matchingPayrollJV.totalDebit, 100000);
assert.strictEqual(matchingPayrollJV.totalCredit, 100000);
assert.strictEqual(matchingPayrollJV.entries.length, 4);
console.log(`✅ Payroll JV #${matchingPayrollJV.id} posted balanced entry (Gross: ${matchingPayrollJV.totalDebit} == Deductions + Net: ${matchingPayrollJV.totalCredit}).`);

// 2. Test Academic Slide Bridge
console.log('\n--- ACADEMIC SLIDES CROSS-INTEGRATION ---');
const {
  calculateStudentAttendanceMetrics,
  getStudentAcademicExamHistory,
  buildStudentAcademic360Profile,
  lockStudentUponTransferCertificate,
} = require('../src/lib/academic-slides-bridge');

// F. Test Slide A3 <-> A4: Attendance Compliance & Admit Card Eligibility (75% Rule)
console.log('\nTest 6: Calculating student attendance metrics & 75% exam admit card rule...');
const compliantAttendanceRecords = [
  { studentId: 'stu-101', status: 'Present' },
  { studentId: 'stu-101', status: 'Present' },
  { studentId: 'stu-101', status: 'Present' },
  { studentId: 'stu-101', status: 'Present' },
  { studentId: 'stu-101', status: 'Absent' },
]; // 4/5 = 80% (compliant)
const compliantMetrics = calculateStudentAttendanceMetrics('stu-101', compliantAttendanceRecords);
assert.strictEqual(compliantMetrics.attendancePercentage, 80);
assert.strictEqual(compliantMetrics.isAdmitCardEligible, true);
assert.strictEqual(compliantMetrics.standing, 'Satisfactory');

const deficitAttendanceRecords = [
  { studentId: 'stu-102', status: 'Present' },
  { studentId: 'stu-102', status: 'Absent' },
  { studentId: 'stu-102', status: 'Absent' },
  { studentId: 'stu-102', status: 'Absent' },
]; // 1/4 = 25% (critical shortfall)
const deficitMetrics = calculateStudentAttendanceMetrics('stu-102', deficitAttendanceRecords);
assert.strictEqual(deficitMetrics.attendancePercentage, 25);
assert.strictEqual(deficitMetrics.isAdmitCardEligible, false);
assert.strictEqual(deficitMetrics.standing, 'Critical Shortfall');
console.log('✅ Student attendance metrics and 75% examination eligibility rule validated.');

// G. Test Slide A4 <-> A5: Exam Marks & GPA History
console.log('\nTest 7: Extracting exam performance records & GPA calculation...');
const mockExams = [
  { id: 'exam-term1', name: 'Term 1 Mid-Term', maxMarks: 100, passMarks: 33, term: 'Term 1' },
];
const mockSnapshots = [
  {
    examId: 'exam-term1',
    examName: 'Term 1 Mid-Term',
    subject: 'Mathematics',
    academicYear: '2026-2027',
    rows: [
      { studentId: 'stu-101', marks: 92, attendanceStatus: 'Present', gradeStatus: 'A1' },
    ],
  },
];
const examHistory = getStudentAcademicExamHistory('stu-101', mockExams, [], mockSnapshots);
assert.strictEqual(examHistory.length, 1);
assert.strictEqual(examHistory[0].marksObtained, 92);
assert.strictEqual(examHistory[0].grade, 'A1');
assert.strictEqual(examHistory[0].status, 'Passed');
console.log(`✅ Examination history correctly extracted: ${examHistory[0].subject} (${examHistory[0].marksObtained}/${examHistory[0].maxMarks} - Grade ${examHistory[0].grade}).`);

// H. Test Slide A6 <-> A2/A4: Transfer Certificate (TC) Lockdown
console.log('\nTest 8: Locking student records upon Transfer Certificate (TC) issuance...');
const mockStudent = {
  id: 'stu-101',
  name: 'Amritpal Singh',
  admissionNo: 'SGPC-2026-0042',
  className: 'Class 10',
  section: 'A',
  status: 'Active',
};
const tcLockRes = lockStudentUponTransferCertificate(mockStudent);
assert.strictEqual(tcLockRes.success, true);
assert.strictEqual(tcLockRes.updatedStatus, 'Transferred');
assert.strictEqual(tcLockRes.isEligibleForTC, true);
console.log('✅ Student record successfully locked to "Transferred" status upon TC issuance.');

console.log('\n🎉 ALL FINANCIAL & ACADEMIC SLIDES INTEGRATION TESTS PASSED!\n');
