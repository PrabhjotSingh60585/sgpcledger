/**
 * SGPC Ledger — Examination Centre 5.0 Engine
 *
 * Extends Examination Centre 4.0 with:
 *  - Textbook Library & Chapter Indexing types
 *  - Advanced Question Bank & Paper Slot / Formatting models
 *  - Chapter-wise & Pattern Blueprint Validation
 *  - Synchronized Answer Key & Stepwise Marking Scheme Builder
 *  - Multi-dimensional Academic Analytics & Remedial Recommendations
 */

export * from './examination-engine-4';
import type { BankQuestionItem, BlueprintConfig } from './examination-engine-4';

export interface TextbookPageText {
  pageNumber: number;
  text: string;
  ocrUsed?: boolean;
}

export interface TextbookChapter {
  chapterNumber: number;
  title: string;
  startPage: number;
  endPage: number;
  topics: string[];
}

export interface TextbookDocument {
  id: string;
  title: string;
  className: string;
  subject: string;
  academicYear: string;
  docType: 'Textbook' | 'Syllabus' | 'Reference';
  fileName: string;
  pdfUrl?: string;
  totalPages: number;
  pages: TextbookPageText[];
  chapters: TextbookChapter[];
  extractedQuestionCount: number;
  ocrMode: 'text' | 'ocr' | 'mixed';
  branchId: string;
  createdBy: string;
  createdAt?: unknown;
}

export interface BankQuestion5 extends BankQuestionItem {
  topic?: string;
  type:
    | 'MCQ'
    | 'Multiple select'
    | 'True / False'
    | 'Fill in the blanks'
    | 'Match the following'
    | 'Very short answer'
    | 'Short answer'
    | 'Long answer'
    | 'Numerical'
    | 'Diagram based'
    | 'Comprehension'
    | 'Practical'
    | string;
  bloomLevel?: 'Remembering' | 'Understanding' | 'Applying' | 'Analysing' | 'Evaluating' | 'Creating';
  options?: string[];
  stepwiseScheme?: string[];
  equationText?: string;
  diagramDataUrl?: string;
  multilingualText?: string;
  textbookId?: string;
  sourceTitle?: string;
  sourcePdfUrl?: string;
  sourcePage?: number | string;
  verified?: boolean;
  aiCorrectionNote?: string;
  branchId?: string;
  status?: string;
}

export interface PaperQuestionSlot {
  slotId: string;
  questionId: string;
  section: string;
  order: number;
  question: string;
  type: string;
  difficulty: string;
  chapter?: string;
  marks: number;
  answer?: string;
  stepwiseScheme?: string[];
  options?: string[];
  equationText?: string;
  diagramDataUrl?: string;
  multilingualText?: string;
  pageBreakBefore?: boolean;
  orAlternative?: {
    questionId: string;
    question: string;
    marks: number;
    answer?: string;
    stepwiseScheme?: string[];
    equationText?: string;
    diagramDataUrl?: string;
    multilingualText?: string;
  } | null;
  sourceTitle?: string;
  sourcePage?: number | string;
}

export interface PaperFormattingConfig {
  institutionName: string;
  branchLabel: string;
  examTitle: string;
  paperSubtitle: string;
  className: string;
  subject: string;
  academicYear: string;
  durationMinutes: number;
  maxMarks: number;
  paperSetCode: 'A' | 'B' | 'C' | 'D';
  instructions: string;
  marginTopMm: number;
  marginRightMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  fontSizePt: number;
  lineHeight: number;
  fontFamily: 'serif' | 'sans' | 'mono';
  bilingualMode: boolean;
  primaryLanguage: 'English' | 'Punjabi' | 'Hindi';
  showAnswerLines: boolean;
  showMarksPerQuestion: boolean;
  showWatermark: boolean;
  watermarkText: string;
  confidentialFooter: boolean;
}

export const DEFAULT_PAPER_FORMATTING: PaperFormattingConfig = {
  institutionName: 'S.G.P.C. INSTITUTIONAL EXAMINATION BOARD',
  branchLabel: 'Main Branch',
  examTitle: 'Periodic Assessment',
  paperSubtitle: 'Question Paper',
  className: 'Class VIII',
  subject: 'Mathematics',
  academicYear: '2026-27',
  durationMinutes: 180,
  maxMarks: 80,
  paperSetCode: 'A',
  instructions:
    '1. All questions are compulsory unless internal choice is specified.\n2. Marks are indicated against each question.\n3. Write neat, legible answers and draw labelled diagrams wherever required.',
  marginTopMm: 14,
  marginRightMm: 14,
  marginBottomMm: 14,
  marginLeftMm: 14,
  fontSizePt: 10.5,
  lineHeight: 1.4,
  fontFamily: 'serif',
  bilingualMode: false,
  primaryLanguage: 'English',
  showAnswerLines: false,
  showMarksPerQuestion: true,
  showWatermark: true,
  watermarkText: 'CONFIDENTIAL',
  confidentialFooter: true,
};

export interface ChapterWeightageRule {
  chapter: string;
  targetMarks: number;
}

export interface QuestionPatternRule {
  type: string;
  count: number;
  marksEach: number;
}

export interface ExaminationBlueprint5 extends BlueprintConfig {
  id: string;
  name: string;
  className: string;
  subject: string;
  durationMinutes: number;
  chapterWeightages: ChapterWeightageRule[];
  patternRules: QuestionPatternRule[];
  branchId?: string;
}

export interface BlueprintValidationReport {
  valid: boolean;
  totalMarks: number;
  expectedMarks: number;
  difficultyActual: { Easy: number; Medium: number; Hard: number };
  chapterActual: Array<{ chapter: string; actualMarks: number; targetMarks: number; matched: boolean }>;
  patternActual: Array<{ type: string; actualCount: number; targetCount: number; matched: boolean }>;
  errors: string[];
  warnings: string[];
}

export function validatePaperAgainstBlueprint(
  slots: PaperQuestionSlot[],
  blueprint: ExaminationBlueprint5
): BlueprintValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];

  const totalMarks = slots.reduce((sum, s) => sum + Number(s.marks || 0), 0);
  if (Math.abs(totalMarks - blueprint.maxMarks) > 0.01) {
    errors.push(`Paper total marks (${totalMarks}) must equal blueprint maximum (${blueprint.maxMarks}).`);
  }

  const diffMarks = { Easy: 0, Medium: 0, Hard: 0 };
  for (const s of slots) {
    const d = String(s.difficulty || 'Medium').toLowerCase();
    if (d === 'easy') diffMarks.Easy += Number(s.marks || 0);
    else if (d === 'hard') diffMarks.Hard += Number(s.marks || 0);
    else diffMarks.Medium += Number(s.marks || 0);
  }

  const pct = (m: number) => (totalMarks > 0 ? Math.round((m / totalMarks) * 1000) / 10 : 0);
  const difficultyActual = {
    Easy: pct(diffMarks.Easy),
    Medium: pct(diffMarks.Medium),
    Hard: pct(diffMarks.Hard),
  };

  const diffTolerance = 10;
  if (Math.abs(difficultyActual.Easy - blueprint.easyPct) > diffTolerance) {
    warnings.push(`Easy weightage is ${difficultyActual.Easy}% (target ${blueprint.easyPct}%).`);
  }
  if (Math.abs(difficultyActual.Medium - blueprint.mediumPct) > diffTolerance) {
    warnings.push(`Medium weightage is ${difficultyActual.Medium}% (target ${blueprint.mediumPct}%).`);
  }
  if (Math.abs(difficultyActual.Hard - blueprint.hardPct) > diffTolerance) {
    warnings.push(`Hard weightage is ${difficultyActual.Hard}% (target ${blueprint.hardPct}%).`);
  }

  const chapterMap = new Map<string, number>();
  for (const s of slots) {
    const ch = String(s.chapter || 'General').trim();
    chapterMap.set(ch.toLowerCase(), (chapterMap.get(ch.toLowerCase()) || 0) + Number(s.marks || 0));
  }

  const chapterActual = (blueprint.chapterWeightages || []).map((rule) => {
    const actualMarks = chapterMap.get(rule.chapter.trim().toLowerCase()) || 0;
    const matched = Math.abs(actualMarks - rule.targetMarks) <= 0.01;
    if (!matched) {
      errors.push(`Chapter "${rule.chapter}" has ${actualMarks} marks, blueprint requires ${rule.targetMarks}.`);
    }
    return { chapter: rule.chapter, actualMarks, targetMarks: rule.targetMarks, matched };
  });

  const typeCountMap = new Map<string, number>();
  for (const s of slots) {
    const t = String(s.type || 'Short answer').trim().toLowerCase();
    typeCountMap.set(t, (typeCountMap.get(t) || 0) + 1);
  }

  const patternActual = (blueprint.patternRules || []).map((rule) => {
    const actualCount = typeCountMap.get(rule.type.trim().toLowerCase()) || 0;
    const matched = actualCount === rule.count;
    if (!matched) {
      errors.push(`Pattern "${rule.type}" has ${actualCount} questions, blueprint requires ${rule.count}.`);
    }
    return { type: rule.type, actualCount, targetCount: rule.count, matched };
  });

  return {
    valid: errors.length === 0,
    totalMarks,
    expectedMarks: blueprint.maxMarks,
    difficultyActual,
    chapterActual,
    patternActual,
    errors,
    warnings,
  };
}

export interface AnswerKeyEntry {
  questionNumber: number;
  section: string;
  marks: number;
  questionPreview: string;
  modelAnswer: string;
  stepwiseScheme: Array<{ step: string; marks: number }>;
  orAlternative?: {
    modelAnswer: string;
    stepwiseScheme: Array<{ step: string; marks: number }>;
  } | null;
}

export function buildDefaultStepwiseScheme(marks: number, answerText?: string): Array<{ step: string; marks: number }> {
  const clean = String(answerText || '').trim();
  if (!clean) {
    if (marks <= 1) return [{ step: 'Correct answer / key fact', marks }];
    if (marks <= 2) {
      return [
        { step: 'Core concept / formula stated', marks: 1 },
        { step: 'Final accurate answer', marks: marks - 1 },
      ];
    }
    const base = Math.floor(marks / 3);
    const rem = marks - base * 2;
    return [
      { step: 'Given / definition & relevant principle', marks: base || 1 },
      { step: 'Method / derivation / explanation', marks: base || 1 },
      { step: 'Final conclusion / units / verification', marks: Math.max(1, rem) },
    ];
  }

  const lines = clean
    .split(/\r?\n|;\s*/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length <= 1) {
    return [{ step: clean, marks }];
  }

  const perStep = Math.round((marks / lines.length) * 100) / 100;
  let allocated = 0;
  return lines.map((step, idx) => {
    const stepMarks = idx === lines.length - 1 ? Math.round((marks - allocated) * 100) / 100 : perStep;
    allocated += stepMarks;
    return { step, marks: Math.max(0.5, stepMarks) };
  });
}

export function buildSynchronizedAnswerKey(slots: PaperQuestionSlot[]): AnswerKeyEntry[] {
  return slots.map((slot, index) => {
    const parsedSteps =
      slot.stepwiseScheme && slot.stepwiseScheme.length
        ? slot.stepwiseScheme.map((s, i) => ({
            step: s,
            marks: Math.round((slot.marks / slot.stepwiseScheme!.length) * 100) / 100 || (i === 0 ? slot.marks : 0),
          }))
        : buildDefaultStepwiseScheme(slot.marks, slot.answer);

    return {
      questionNumber: index + 1,
      section: slot.section || 'Section A',
      marks: slot.marks,
      questionPreview: slot.question.slice(0, 120),
      modelAnswer: slot.answer?.trim() || 'Teacher answer key pending verification.',
      stepwiseScheme: parsedSteps,
      orAlternative: slot.orAlternative
        ? {
            modelAnswer: slot.orAlternative.answer?.trim() || 'Alternative answer key pending verification.',
            stepwiseScheme: buildDefaultStepwiseScheme(slot.orAlternative.marks, slot.orAlternative.answer),
          }
        : null,
    };
  });
}

export interface AnalyticsSummary5 {
  overallAveragePct: number;
  passRatePct: number;
  totalEvaluated: number;
  byClass: Array<{ className: string; avgPct: number; passRatePct: number; students: number }>;
  bySubject: Array<{ subject: string; avgPct: number; passRatePct: number; exams: number }>;
  byChapterCoverage: Array<{ chapter: string; questionCount: number; totalMarks: number; avgDifficultyScore: number }>;
  remedialRecommendations: Array<{
    target: string;
    scope: 'Student' | 'Class' | 'Subject';
    metric: string;
    recommendation: string;
    priority: 'High' | 'Medium';
  }>;
}

export function computeAcademicAnalytics5(params: {
  exams: Array<{ id: string; name: string; className: string; subject: string; maxMarks: number; passMarks: number }>;
  marks: Array<{
    examId: string;
    studentId: string;
    studentName: string;
    className: string;
    subject: string;
    marks: number | null;
    attendanceStatus: string;
  }>;
  questions: BankQuestion5[];
}): AnalyticsSummary5 {
  const examMap = new Map(params.exams.map((e) => [e.id, e]));
  const presentMarks = params.marks.filter((m) => m.attendanceStatus === 'Present' && m.marks !== null);

  let totalPctSum = 0;
  let passCount = 0;
  const classAgg = new Map<string, { pctSum: number; passes: number; count: number }>();
  const subjectAgg = new Map<string, { pctSum: number; passes: number; count: number; examIds: Set<string> }>();
  const studentAgg = new Map<string, { name: string; className: string; pctSum: number; fails: number; count: number }>();

  for (const m of presentMarks) {
    const exam = examMap.get(m.examId);
    const max = Number(exam?.maxMarks || 100);
    const pass = Number(exam?.passMarks || 33);
    const score = Number(m.marks || 0);
    const pct = max > 0 ? (score / max) * 100 : 0;
    const passed = score >= pass;

    totalPctSum += pct;
    if (passed) passCount++;

    const cls = m.className || exam?.className || 'Unassigned';
    const c = classAgg.get(cls) || { pctSum: 0, passes: 0, count: 0 };
    c.pctSum += pct;
    if (passed) c.passes++;
    c.count++;
    classAgg.set(cls, c);

    const subj = m.subject || exam?.subject || 'General';
    const s = subjectAgg.get(subj) || { pctSum: 0, passes: 0, count: 0, examIds: new Set<string>() };
    s.pctSum += pct;
    if (passed) s.passes++;
    s.count++;
    s.examIds.add(m.examId);
    subjectAgg.set(subj, s);

    const st = studentAgg.get(m.studentId) || { name: m.studentName, className: cls, pctSum: 0, fails: 0, count: 0 };
    st.pctSum += pct;
    if (!passed) st.fails++;
    st.count++;
    studentAgg.set(m.studentId, st);
  }

  const chapterAgg = new Map<string, { count: number; marks: number; diffSum: number }>();
  for (const q of params.questions) {
    const ch = String(q.chapter || 'General').trim() || 'General';
    const cur = chapterAgg.get(ch) || { count: 0, marks: 0, diffSum: 0 };
    cur.count++;
    cur.marks += Number(q.marks || 0);
    cur.diffSum += q.difficulty === 'Hard' ? 3 : q.difficulty === 'Medium' ? 2 : 1;
    chapterAgg.set(ch, cur);
  }

  const byClass = [...classAgg.entries()].map(([className, d]) => ({
    className,
    avgPct: Math.round((d.pctSum / d.count) * 10) / 10,
    passRatePct: Math.round((d.passes / d.count) * 1000) / 10,
    students: d.count,
  }));

  const bySubject = [...subjectAgg.entries()].map(([subject, d]) => ({
    subject,
    avgPct: Math.round((d.pctSum / d.count) * 10) / 10,
    passRatePct: Math.round((d.passes / d.count) * 1000) / 10,
    exams: d.examIds.size,
  }));

  const byChapterCoverage = [...chapterAgg.entries()].map(([chapter, d]) => ({
    chapter,
    questionCount: d.count,
    totalMarks: d.marks,
    avgDifficultyScore: Math.round((d.diffSum / d.count) * 10) / 10,
  }));

  const remedialRecommendations: AnalyticsSummary5['remedialRecommendations'] = [];
  for (const s of bySubject) {
    if (s.avgPct < 55 || s.passRatePct < 75) {
      remedialRecommendations.push({
        target: s.subject,
        scope: 'Subject',
        metric: `${s.avgPct}% avg · ${s.passRatePct}% pass`,
        recommendation: `Schedule 2 remedial revision workshops on core concepts in ${s.subject} and assign Easy/Medium practice sets from the question bank.`,
        priority: s.avgPct < 45 ? 'High' : 'Medium',
      });
    }
  }
  for (const [, st] of studentAgg) {
    const avg = st.pctSum / st.count;
    if (st.fails > 0 || avg < 45) {
      remedialRecommendations.push({
        target: `${st.name} (${st.className})`,
        scope: 'Student',
        metric: `${Math.round(avg)}% avg · ${st.fails} below pass`,
        recommendation: 'Assign peer-guided practice workbook and parent-teacher academic review before next terminal assessment.',
        priority: avg < 35 ? 'High' : 'Medium',
      });
    }
  }

  const totalEvaluated = presentMarks.length;
  return {
    overallAveragePct: totalEvaluated ? Math.round((totalPctSum / totalEvaluated) * 10) / 10 : 0,
    passRatePct: totalEvaluated ? Math.round((passCount / totalEvaluated) * 1000) / 10 : 0,
    totalEvaluated,
    byClass,
    bySubject,
    byChapterCoverage,
    remedialRecommendations: remedialRecommendations.slice(0, 12),
  };
}
