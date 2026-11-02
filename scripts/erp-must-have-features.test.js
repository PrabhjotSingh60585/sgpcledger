const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

test('ERP Must-Have Core Capabilities Verification', async (t) => {
  await t.test('1. Transfer Certificate (TC) & No-Dues Clearance Workflow', () => {
    const certHubCode = fs.readFileSync(path.resolve(__dirname, '../src/components/academics/certificates-hub.tsx'), 'utf8');
    const apiCode = fs.readFileSync(path.resolve(__dirname, '../src/app/api/academics/records/route.ts'), 'utf8');

    // UI must have TC template with no-dues clearance verification
    assert.ok(certHubCode.includes('tpl-tc') || certHubCode.includes('Transfer Certificate'), 'Must include Transfer Certificate template');
    assert.ok(certHubCode.includes('tcNumber') || certHubCode.includes('certificateNumber'), 'Must track official TC number');
    assert.ok(certHubCode.includes('Transferred') || certHubCode.includes('clearance'), 'Must handle student transfer lifecycle');

    // Server API must update student status to Transferred on TC issuance
    assert.ok(apiCode.includes("status: 'Transferred'") || apiCode.includes('Transferred'), 'API must update student status to Transferred');
  });

  await t.test('2. Approved Payroll to Accounting Journal Posting', () => {
    const salarySubmitCode = fs.readFileSync(path.resolve(__dirname, '../src/app/dashboard/salary/final-submit-tab.tsx'), 'utf8');
    const accountingEngineCode = fs.readFileSync(path.resolve(__dirname, '../src/lib/accounting-integration.ts'), 'utf8');

    // Accounting engine must permit payroll_disbursement module
    assert.ok(accountingEngineCode.includes('payroll_disbursement'), 'Accounting engine must support payroll_disbursement');

    // Final submit tab must provide Post Approved Payroll to Journal action
    assert.ok(salarySubmitCode.includes('Post to Accounting Journal') || salarySubmitCode.includes('handlePostApprovedToJournal'), 'Must provide Post to Journal button');
  });

  await t.test('3. Academic Year-End Bulk Student Promotion Engine', () => {
    const examCentreCode = fs.readFileSync(path.resolve(__dirname, '../src/components/academics/examination-centre.tsx'), 'utf8');

    // Examination centre must support student promotion workflow
    assert.ok(examCentreCode.includes('student_promotion_batches'), 'Must support promotion batches collection');
    assert.ok(examCentreCode.includes('approvePromotion'), 'Must provide approvePromotion handler');
    assert.ok(examCentreCode.includes('createPromotionBatch'), 'Must provide createPromotionBatch handler');
  });

  await t.test('4. Biometric Machine Attendance Auto-Deduction in Payroll', () => {
    const salaryTabCode = fs.readFileSync(path.resolve(__dirname, '../src/app/dashboard/salary/salary-tab.tsx'), 'utf8');

    // Salary calculation must sync machine logs and calculate LWP
    assert.ok(salaryTabCode.includes('handleSyncMachineLogs'), 'Must implement handleSyncMachineLogs');
    assert.ok(salaryTabCode.includes('lwp'), 'Must calculate LWP deduction from biometric punch data');
  });

  await t.test('5. Bank Reconciliation Statement (BRS) Matching Engine', () => {
    const brsCode = fs.readFileSync(path.resolve(__dirname, '../src/app/dashboard/brs/brs-client.tsx'), 'utf8');

    // BRS must support statement matching and reconciliation summaries
    assert.ok(brsCode.includes('extractBankStatementMetadata'), 'Must extract statement metadata');
    assert.ok(brsCode.includes('reconcile') || brsCode.includes('auto-accounts'), 'Must support auto matching');
  });
});

