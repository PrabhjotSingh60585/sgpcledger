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
  fn(
    (id) => {
      if (id === './examination-engine-4') {
        return loadTsModule('src/lib/academics/examination-engine-4.ts');
      }
      return require(id);
    },
    mod,
    mod.exports,
    fullPath,
    path.dirname(fullPath)
  );
  return mod.exports;
}

const exam5 = loadTsModule('src/lib/academics/examination-engine-5.ts');
const pdfEngine = loadTsModule('src/lib/academics/exam-pdf-engine.ts');

test('1. Blueprint validation verifies chapter weightage, difficulty, and pattern rules', () => {
  const blueprint = {
    id: 'bp1',
    name: 'Math Term 1',
    className: 'Class VIII',
    subject: 'Mathematics',
    maxMarks: 10,
    durationMinutes: 60,
    easyPct: 20,
    mediumPct: 30,
    hardPct: 50,
    chapterWeightages: [
      { chapter: 'Algebra', targetMarks: 5 },
      { chapter: 'Geometry', targetMarks: 5 },
    ],
    patternRules: [
      { type: 'MCQ', count: 2, marksEach: 1 },
      { type: 'Long answer', count: 1, marksEach: 5 },
    ],
  };

  const validSlots = [
    { slotId: 's1', questionId: 'q1', section: 'A', order: 1, question: 'Q1', type: 'MCQ', difficulty: 'Easy', chapter: 'Algebra', marks: 1 },
    { slotId: 's2', questionId: 'q2', section: 'A', order: 2, question: 'Q2', type: 'MCQ', difficulty: 'Easy', chapter: 'Algebra', marks: 1 },
    { slotId: 's3', questionId: 'q3', section: 'B', order: 3, question: 'Q3', type: 'Short answer', difficulty: 'Medium', chapter: 'Algebra', marks: 3 },
    { slotId: 's4', questionId: 'q4', section: 'C', order: 4, question: 'Q4', type: 'Long answer', difficulty: 'Hard', chapter: 'Geometry', marks: 5 },
  ];

  const ok = exam5.validatePaperAgainstBlueprint(validSlots, blueprint);
  assert.equal(ok.valid, true);
  assert.equal(ok.totalMarks, 10);

  const bad = exam5.validatePaperAgainstBlueprint(validSlots.slice(0, 3), blueprint);
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.some((e) => e.includes('Geometry')));
});

test('2. Synchronized answer key & stepwise marking scheme reflect slot edits and OR alternatives', () => {
  const slots = [
    {
      slotId: 's1',
      questionId: 'q1',
      section: 'Section A',
      order: 1,
      question: 'State Pythagoras theorem and prove it.',
      type: 'Long answer',
      difficulty: 'Medium',
      marks: 4,
      answer: 'In a right triangle, h^2 = p^2 + b^2; Draw altitude; Similar triangles proof',
      orAlternative: {
        questionId: 'q2',
        question: 'Prove sum of angles of a triangle is 180.',
        marks: 4,
        answer: 'Draw parallel line; Alternate interior angles',
      },
    },
  ];
  const key = exam5.buildSynchronizedAnswerKey(slots);
  assert.equal(key.length, 1);
  assert.equal(key[0].questionNumber, 1);
  assert.ok(key[0].stepwiseScheme.length >= 2);
  assert.ok(key[0].orAlternative);
});

test('3. Shared A4 pagination engine honors explicit pageBreakBefore and multi-page overflow', () => {
  const slots = [
    { slotId: 's1', questionId: 'q1', section: 'Section A', order: 1, question: 'Question one', type: 'Short answer', difficulty: 'Easy', marks: 2 },
    { slotId: 's2', questionId: 'q2', section: 'Section B', order: 2, question: 'Question two', type: 'Long answer', difficulty: 'Hard', marks: 5, pageBreakBefore: true },
  ];
  const pages = pdfEngine.computePaperLayoutPages(slots, exam5.DEFAULT_PAPER_FORMATTING);
  assert.equal(pages.length, 2);
  assert.equal(pages[0].showHeader, true);
  assert.equal(pages[1].showHeader, false);
  assert.equal(pages[1].items.some((i) => i.questionNumber === 2), true);
});

test('4. Academic analytics computes class/subject averages & remedial recommendations', () => {
  const summary = exam5.computeAcademicAnalytics5({
    exams: [{ id: 'e1', name: 'UT1', className: 'Class VIII', subject: 'Science', maxMarks: 50, passMarks: 20 }],
    marks: [
      { examId: 'e1', studentId: 'st1', studentName: 'Aman', className: 'Class VIII', subject: 'Science', marks: 12, attendanceStatus: 'Present' },
      { examId: 'e1', studentId: 'st2', studentName: 'Simran', className: 'Class VIII', subject: 'Science', marks: 42, attendanceStatus: 'Present' },
    ],
    questions: [
      { id: 'q1', className: 'Class VIII', subject: 'Science', chapter: 'Force', difficulty: 'Medium', marks: 3, type: 'Short answer', question: 'Define force.' },
    ],
  });
  assert.equal(summary.totalEvaluated, 2);
  assert.equal(summary.passRatePct, 50);
  assert.ok(summary.remedialRecommendations.some((r) => r.target.includes('Aman')));
});

test('5. Moderation API & Firestore rules cover Examination Centre 5.0 security', () => {
  const apiSrc = fs.readFileSync(path.join(ROOT, 'src/app/api/academics/exam-papers/route.ts'), 'utf8');
  assert.ok(!apiSrc.includes("'superadmin'"));
  assert.ok(apiSrc.includes('moderate_verify'));
  assert.ok(apiSrc.includes('lock_version'));
  assert.ok(apiSrc.includes('log_confidential_print'));

  const rulesSrc = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
  assert.ok(rulesSrc.includes('match /examination_textbooks/{id}'));
  assert.ok(rulesSrc.includes('match /examination_blueprints/{id}'));
  assert.ok(rulesSrc.includes('match /examination_conduct_logs/{id}'));
  assert.ok(rulesSrc.includes('match /examination_incidents/{id}'));
});
