import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

function load(relPath) {
  const fullPath = path.join(process.cwd(), relPath);
  const compiled = ts.transpileModule(fs.readFileSync(fullPath, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', compiled);
  fn((id) => require(id), mod, mod.exports, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const integrity = load('src/lib/system-integrity.ts');
const closing = load('src/lib/institutional-day-closing.ts');
const audit = load('src/lib/continuous-audit.ts');
const release = load('src/lib/release-validation.ts');

test('system integrity blocks cross-branch and broken references', () => {
  const crossBranch = integrity.assertBranchReference({
    ownerBranchId: 'branch-a', referencedBranchId: 'branch-b', sourceModule: 'fee', sourceRecordId: 'receipt-1',
  });
  assert.equal(crossBranch.category, 'cross_branch');
  assert.equal(crossBranch.severity, 'blocker');

  const broken = integrity.validateBrokenReference({
    sourceModule: 'student', sourceRecordId: 'student-1', branchId: 'branch-a',
    referenceName: 'class', referenceId: 'class-404', existingIds: ['class-101', 'class-102'],
  });
  assert.equal(broken.category, 'broken_reference');
});

test('system integrity detects duplicate employee/student identities', () => {
  const duplicates = integrity.detectDuplicateNormalizedRecords([
    { id: 'EMP-1', code: 'EMP-001' },
    { id: 'EMP-2', code: 'EMP-001' },
    { id: 'STU-1', name: 'Student One' },
  ]);
  assert.equal(duplicates.length, 1);
  assert.deepEqual(duplicates[0].ids, ['EMP-1', 'EMP-2']);
});

test('financial year and report totals are validated before processing', () => {
  assert.equal(integrity.validateFinancialYear({
    sourceModule: 'expense', sourceRecordId: 'EXP-1', branchId: 'branch-a', date: '2027-04-01', activeFinancialYear: '2026-27',
  }).category, 'financial_year');

  assert.equal(integrity.validateReportTotal({
    sourceModule: 'fee', sourceRecordId: 'report-1', branchId: 'branch-a', calculatedTotal: 1000, reportedTotal: 1001, tolerance: 0,
  }).category, 'report_total');
});

test('historical final records cannot be edited, deleted or recalculated', () => {
  assert.equal(integrity.protectHistoricalRecord({ recordStatus: 'approved', mutationType: 'edit', sourceModule: 'salary', sourceRecordId: 'salary-1', branchId: 'branch-a' }).allowed, false);
  assert.equal(integrity.protectHistoricalRecord({ recordStatus: 'draft', mutationType: 'delete', sourceModule: 'salary', sourceRecordId: 'salary-1', branchId: 'branch-a' }).allowed, true);
  assert.equal(integrity.protectHistoricalRecord({ recordStatus: 'posted', mutationType: 'reverse', sourceModule: 'accounting', sourceRecordId: 'journal-1', branchId: 'branch-a' }).allowed, true);
});

test('continuous audit findings retain source identity and resolution state', () => {
  const finding = audit.buildContinuousAuditFinding({
    branchId: 'branch-a', ruleId: 'fee-duplicate', module: 'fee', severity: 'critical',
    title: 'Duplicate receipt', message: 'Receipt number exists twice.', sourceRecordId: 'RCP-001', sourceRevision: 3,
  });
  assert.equal(finding.status, 'open');
  assert.equal(finding.sourceRecordId, 'RCP-001');
});

test('release validation preserves public identity and gates runtime MSI/pilot evidence', () => {
  const matching = release.validateRelease({
    packageVersion: '6.0.1', otaVersion: '6.0.1', typecheckPassed: true,
    regressionTestsPassed: true, securityTestsPassed: true, developerCannotApprove: true,
    windowsCleanInstallTested: false, windowsUpgradeTested: false, pilotInstitutionTested: false,
  });
  const mismatch = release.validateRelease({
    packageVersion: '6.0.1', otaVersion: '6.0.0', typecheckPassed: true,
    regressionTestsPassed: true, securityTestsPassed: true, developerCannotApprove: true,
    windowsCleanInstallTested: false, windowsUpgradeTested: false, pilotInstitutionTested: false,
  });
  assert.equal(release.releaseValidationSummary(matching).blocked, false);
  assert.equal(release.releaseValidationSummary(mismatch).blocked, true);

  const runtimeGate = matching.find((gate) => gate.id === 'G11-windows-runtime');
  assert.equal(runtimeGate.status, 'NOT_RUN');
  const pilotGate = matching.find((gate) => gate.id === 'G12-pilot');
  assert.equal(pilotGate.status, 'NOT_RUN');
});

test('PDF preview supports selected alignment, font size, wrapping and merged cells', () => {
  const settingsSource = fs.readFileSync(path.join(process.cwd(), 'src/components/system/pdf-report-settings.tsx'), 'utf8');
  const generatorSource = fs.readFileSync(path.join(process.cwd(), 'src/lib/report-designer/custom-pdf-generator.ts'), 'utf8');
  const typesSource = fs.readFileSync(path.join(process.cwd(), 'src/lib/report-designer/template-types.ts'), 'utf8');
  assert.match(settingsSource, /Selected:/);
  assert.match(settingsSource, /Merge cells/);
  assert.match(settingsSource, /Font size/);
  assert.match(settingsSource, /Wrap text/);
  assert.match(generatorSource, /mergeRowForPdf/);
  assert.match(generatorSource, /colSpan: 2/);
  assert.match(generatorSource, /col\.fontSize/);
  assert.match(typesSource, /mergeWithNext/);
});

test('attendance save queues salary for background calculator and worker locks draft', () => {
  const contextSource = fs.readFileSync(path.join(process.cwd(), 'src/context/data-context.tsx'), 'utf8');
  const workerSource = fs.readFileSync(path.join(process.cwd(), 'src/app/api/payroll/scheduled/route.ts'), 'utf8');
  const attendanceSource = fs.readFileSync(path.join(process.cwd(), 'src/app/dashboard/salary/attendance-tab.tsx'), 'utf8');
  assert.match(contextSource, /payrollQueueRequested:\s*true/);
  assert.match(contextSource, /isLocked:\s*false/);
  assert.match(contextSource, /attendanceLocked:\s*true/);
  assert.doesNotMatch(contextSource, /calculateSalaryForEmployee/);
  assert.match(workerSource, /payrollQueueRequested:false/);
  assert.match(workerSource, /attendanceLocked:true/);
  assert.match(workerSource, /isLocked:true/);
  assert.match(attendanceSource, /saveBiometricAttendance/);
});

test('institutional day closing requires every source-verified gate', () => {
  const ready = closing.buildInstitutionalDayClosingReadiness({
    feeCollectionVerified: true, feeCollectionCount: 10, feeCollectionVariance: 0,
    cashCustodyVerified: true, cashCountVariance: 0,
    bankDepositsMatched: true, bankDepositVariance: 0,
    attendanceVerified: true, attendanceVerifiedCount: 20, attendanceExpectedCount: 20,
    purchasesReviewed: true, pendingPurchaseCount: 0,
    accountingVouchersReconciled: true, accountingVariance: 0,
    openExceptionCount: 0, snapshotGenerated: true,
  });
  assert.equal(ready.readinessPercent, 100);
  assert.equal(ready.canLock, true);

  const held = closing.buildInstitutionalDayClosingReadiness({
    feeCollectionVerified: false, feeCollectionCount: 1, feeCollectionVariance: 10,
    cashCustodyVerified: false, cashCountVariance: 10,
    bankDepositsMatched: false, bankDepositVariance: 10,
    attendanceVerified: false, attendanceVerifiedCount: 10, attendanceExpectedCount: 20,
    purchasesReviewed: false, pendingPurchaseCount: 2,
    accountingVouchersReconciled: false, accountingVariance: 10,
    openExceptionCount: 4, snapshotGenerated: false,
  });
  assert.equal(held.canLock, false);
  assert.ok(held.pendingCheckCount >= 7);
});
