const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function loadTsModule(relPath) {
  const fullPath = path.join(__dirname, '..', relPath);
  const source = fs.readFileSync(fullPath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', compiled);
  fn((id) => require(id), mod, mod.exports, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const acad = loadTsModule('src/lib/academics/exam-and-academic-v5.ts');
const auto = loadTsModule('src/lib/automation/automation-studio-v5.ts');
const audit = loadTsModule('src/lib/continuous-audit.ts');
const closing = loadTsModule('src/lib/institutional-day-closing.ts');

test('1. Exam blueprint sum, absent mark handling, and unpublished result isolation', () => {
  assert.equal(
    acad.validateExamBlueprintTotal(100, [
      { sectionName: 'A', questionCount: 10, marksPerQuestion: 2 },
      { sectionName: 'B', questionCount: 16, marksPerQuestion: 5 },
    ]).valid,
    true
  );
  assert.equal(
    acad.validateExamBlueprintTotal(100, [{ sectionName: 'A', questionCount: 10, marksPerQuestion: 5 }]).valid,
    false
  );

  const abs = acad.evaluateStudentMark({ studentId: 'S1', subjectId: 'MATH', maxMarks: 100, marksObtained: null, absent: true });
  assert.equal(abs.status, 'Absent');
  assert.equal(abs.effectiveMarks, null);

  const visible = acad.filterPublishedResultsForStudent(
    [
      { studentId: 'S1', published: true },
      { studentId: 'S1', published: false },
      { studentId: 'S2', published: true },
    ],
    'S1',
    []
  );
  assert.equal(visible.length, 1);
  assert.equal(visible[0].published, true);
});

test('2. Timetable conflict detection & session promotion history preservation', () => {
  const conflicts = acad.detectTimetableConflicts([
    { id: '1', day: 'Mon', period: 1, classId: '10A', teacherId: 'T1', roomId: 'R1' },
    { id: '2', day: 'Mon', period: 1, classId: '10B', teacherId: 'T1', roomId: 'R2' },
  ]);
  assert.equal(conflicts.length, 1);

  const promo = acad.promoteStudentSession(
    { studentId: 'S1', sessionId: '2025-26', classId: '9', section: 'A', status: 'Active' },
    '2026-27',
    '10',
    'A'
  );
  assert.equal(promo.archivedPrevious.status, 'Promoted');
  assert.equal(promo.nextEnrolment.classId, '10');
});

test('3. Automation Studio idempotency, stale revision guard, and document verification', () => {
  const executedKeys = new Set();
  const rule = { id: 'R-1', version: 1, enabled: true, triggerEvent: 'po.submitted', consequentialFinanceOrApproval: true };

  const first = auto.executeAutomationRuleIdempotently({
    rule,
    sourceEventId: 'EV-1',
    sourceRevision: 2,
    latestAuthoritativeRevision: 2,
    executedKeys,
  });
  assert.equal(first.executed, true);
  assert.equal(first.mode, 'draft_suggestion');

  const dup = auto.executeAutomationRuleIdempotently({
    rule,
    sourceEventId: 'EV-1',
    sourceRevision: 2,
    latestAuthoritativeRevision: 2,
    executedKeys,
  });
  assert.equal(dup.executed, false);

  const docOk = auto.verifyOfficialDocumentToken(
    { documentId: 'D1', revision: 1, checksum: 'abc', status: 'Issued', institutionName: 'School A', documentType: 'TC' },
    'abc'
  );
  assert.equal(docOk.valid, true);
  assert.equal(auto.verifyOfficialDocumentToken({ documentId: 'D1', revision: 1, checksum: 'abc', status: 'Revoked', institutionName: 'School A', documentType: 'TC' }, 'abc').status, 'Revoked');
});

test('4. Shared automation foundation requires canonical identity, verification and authoritative revision', () => {
  const event = auto.createCanonicalAutomationEvent({
    eventId: 'fee_razorpay_pay_123',
    eventType: 'fee.payment.verified',
    branchId: 'branch-a',
    sourceModule: 'fee_collection',
    sourceRecordId: 'receipt-123',
    sourceRevision: 4,
    latestAuthoritativeRevision: 4,
    verificationState: 'verified',
  });
  assert.equal(event.branchId, 'branch-a');
  assert.equal(event.dedupeKey, 'fee_razorpay_pay_123');

  const rule = { id: 'fee-to-journal', version: 2, enabled: true, triggerEvent: 'fee.payment.verified', consequentialFinanceOrApproval: true };
  const executedKeys = new Set();
  const attempt = auto.evaluateAutomationExecution({ event, rule, executedKeys });
  assert.equal(attempt.status, 'succeeded');
  assert.equal(attempt.mode, 'draft_suggestion');
  assert.equal(attempt.dedupeKey, 'fee_razorpay_pay_123::fee-to-journal::v2');

  const duplicate = auto.evaluateAutomationExecution({ event, rule, executedKeys });
  assert.equal(duplicate.status, 'duplicate');

  const stale = auto.evaluateAutomationExecution({
    event: { ...event, eventId: 'fee_stale', sourceRevision: 3, latestAuthoritativeRevision: 4 },
    rule,
    executedKeys: new Set(),
  });
  assert.equal(stale.status, 'skipped');
  assert.equal(stale.reason, 'Stale revision ignored.');

  const unverified = auto.evaluateAutomationExecution({
    event: { ...event, eventId: 'fee_unverified', verificationState: 'unverified' },
    rule,
    executedKeys: new Set(),
  });
  assert.equal(unverified.status, 'skipped');
  assert.equal(unverified.reason, 'Source event is not verified.');

  assert.throws(() => auto.createCanonicalAutomationEvent({
    eventId: '', eventType: 'fee.payment.verified', branchId: 'branch-a', sourceModule: 'fee_collection',
    sourceRecordId: 'receipt-123', sourceRevision: 1, verificationState: 'verified',
  }), /requires eventId/);
});

test('5. Continuous audit finding identities and institutional day closing readiness', () => {
  const finding = audit.buildContinuousAuditFinding({
    branchId: 'branch-a',
    ruleId: 'bank-utr-duplicate',
    module: 'bank',
    severity: 'critical',
    title: 'Duplicate UTR',
    message: 'The UTR is already reconciled to another transaction.',
    sourceRecordId: 'UTR-123',
  });
  assert.equal(finding.status, 'open');
  assert.equal(finding.severity, 'critical');
  assert.equal(finding.findingId, 'branch-a_bank_bank-utr-duplicate_UTR-123');

  const summary = audit.summarizeContinuousAudit([
    finding,
    audit.buildContinuousAuditFinding({
      branchId: 'branch-a', ruleId: 'bank-balance', module: 'bank', severity: 'passed',
      title: 'Bank balance', message: 'Bank balance reconciles.', sourceRecordId: 'BANK-1',
    }),
  ]);
  assert.equal(summary.open, 1);
  assert.equal(summary.resolved, 1);
  assert.equal(summary.critical, 1);

  assert.equal(audit.detectDuplicateReference({ reference: 'UTR 123', existingReferences: ['UTR123'] }), true);

  const readiness = closing.buildInstitutionalDayClosingReadiness({
    feeCollectionVerified: true,
    feeCollectionCount: 12,
    feeCollectionVariance: 0,
    cashCustodyVerified: true,
    cashCountVariance: 0,
    bankDepositsMatched: true,
    bankDepositVariance: 0,
    attendanceVerified: true,
    attendanceVerifiedCount: 40,
    attendanceExpectedCount: 40,
    purchasesReviewed: true,
    pendingPurchaseCount: 0,
    accountingVouchersReconciled: true,
    accountingVariance: 0,
    openExceptionCount: 0,
    snapshotGenerated: true,
  });
  assert.equal(readiness.readinessPercent, 100);
  assert.equal(readiness.pendingCheckCount, 0);
  assert.equal(readiness.canLock, true);

  const incomplete = closing.buildInstitutionalDayClosingReadiness({
    feeCollectionVerified: false,
    feeCollectionCount: 0,
    feeCollectionVariance: 1,
    cashCustodyVerified: false,
    cashCountVariance: 1,
    bankDepositsMatched: false,
    bankDepositVariance: 1,
    attendanceVerified: false,
    attendanceVerifiedCount: 20,
    attendanceExpectedCount: 40,
    purchasesReviewed: false,
    pendingPurchaseCount: 2,
    accountingVouchersReconciled: false,
    accountingVariance: 1,
    openExceptionCount: 3,
    snapshotGenerated: false,
  });
  assert.equal(incomplete.canLock, false);
  assert.ok(incomplete.pendingCheckCount >= 6);
});
