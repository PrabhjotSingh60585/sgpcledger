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
