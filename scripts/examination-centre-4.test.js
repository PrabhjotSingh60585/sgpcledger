const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const ROOT = path.join(__dirname, '..');

function loadTsModule(relPath) {
  const fullPath = path.join(ROOT, relPath);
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

const exam4 = loadTsModule('src/lib/academics/examination-engine-4.ts');

test('1. Examination Centre 4.0 defines all 9 workspaces & maps legacy tabs safely', () => {
  assert.equal(exam4.EXAM_WORKSPACES_4.length, 9);
  assert.equal(exam4.resolveExamWorkspaceTab('timetable'), 'planning');
  assert.equal(exam4.resolveExamWorkspaceTab('papers'), 'paper_studio');
  assert.equal(exam4.resolveExamWorkspaceTab('marks'), 'evaluation');
  assert.equal(exam4.resolveExamWorkspaceTab('duty'), 'operations');
  assert.equal(exam4.resolveExamWorkspaceTab('promotion'), 'administration');
});

test('2. Blueprint engine validates percentages and reports unmet constraints instead of silent failure', () => {
  const bad = exam4.validateBlueprintConfig({ maxMarks: 80, easyPct: 30, mediumPct: 40, hardPct: 20 });
  assert.equal(bad.valid, false);

  const bank = [
    { id: 'q1', className: 'VIII', subject: 'Math', difficulty: 'Easy', marks: 24, question: 'Add fractions', answer: '3/4' },
    { id: 'q2', className: 'VIII', subject: 'Math', difficulty: 'Medium', marks: 40, question: 'Solve algebra', answer: 'x=5' },
  ];
  const failRes = exam4.assemblePaperFromBlueprint({
    blueprint: { maxMarks: 80, easyPct: 30, mediumPct: 50, hardPct: 20 },
    bank,
  });
  assert.equal(failRes.success, false);
  assert.ok(failRes.unmetConstraints.some((c) => c.includes('Hard marks')));

  const okRes = exam4.assemblePaperFromBlueprint({
    blueprint: { maxMarks: 80, easyPct: 30, mediumPct: 50, hardPct: 20 },
    bank: [...bank, { id: 'q3', className: 'VIII', subject: 'Math', difficulty: 'Hard', marks: 16, question: 'Word problem', answer: '12' }],
  });
  assert.equal(okRes.success, true);
  assert.equal(okRes.totalMarks, 80);
});

test('3. Paper quality control & deterministic result calculation enforce blockers and grades', () => {
  const qc = exam4.runPaperQualityControl({
    questions: [{ id: 'q1', className: 'VIII', subject: 'Math', difficulty: 'Easy', marks: 20, question: 'Q1' }],
    expectedMaxMarks: 80,
    durationMinutes: 180,
  });
  assert.equal(qc.passed, false);
  assert.ok(qc.blockers.some((b) => b.includes('Total marks mismatch')));
  assert.ok(qc.warnings.some((w) => w.includes('Missing teacher answer key')));

  assert.equal(exam4.calculateStudentResult({ marks: 75, maxMarks: 80, passMarks: 27, attendanceStatus: 'Present' }).grade, 'A1');
  assert.equal(exam4.calculateStudentResult({ marks: null, maxMarks: 80, passMarks: 27, attendanceStatus: 'Absent' }).outcome, 'Absent');
});

test('4. Question paper approval API excludes superadmin/Developer from academic approvers', () => {
  const apiSrc = fs.readFileSync(path.join(ROOT, 'src/app/api/academics/exam-papers/route.ts'), 'utf8');
  assert.ok(!apiSrc.includes("'superadmin'"), 'exam-papers API must not grant superadmin academic approval');
});
