/**
 * SGPC Ledger — Examination Centre 4.0 Engine
 *
 * Pure deterministic engines for:
 *  - 9-Workspace Navigation & Legacy Tab Compatibility
 *  - Intelligent Examination Blueprint Designer & Paper Assembly
 *  - Question Paper Quality Control
 *  - Deterministic Result Calculation & Grading
 *  - Academic Intelligence & Remedial Gap Detection
 */

export type ExamWorkspaceId =
  | 'overview'
  | 'planning'
  | 'paper_studio'
  | 'operations'
  | 'evaluation'
  | 'results'
  | 'analytics'
  | 'reports'
  | 'administration';

export const EXAM_WORKSPACES_4: Array<{ id: ExamWorkspaceId; label: string; description: string }> = [
  { id: 'overview', label: 'Overview', description: 'Examination pipeline, KPIs & quick launch' },
  { id: 'planning', label: 'Planning', description: 'Master sessions, syllabus & conflict-aware date sheets' },
  { id: 'paper_studio', label: 'Paper Studio', description: 'PDF Lab, Question Bank, Blueprint, Paper Designer & Moderation' },
  { id: 'operations', label: 'Exam Operations', description: 'Rooms, seating plans, invigilation, QR admit cards & booklet custody' },
  { id: 'evaluation', label: 'Evaluation', description: 'Marks grid, rubric, oral/practical, OMR & rechecking' },
  { id: 'results', label: 'Results', description: 'Calculation engine, approval, Report Card Designer 4.0 & publication' },
  { id: 'analytics', label: 'Analytics', description: 'Academic intelligence, question difficulty & remedial plans' },
  { id: 'reports', label: 'Reports', description: 'Centralized examination reports library' },
  { id: 'administration', label: 'Administration', description: 'Student promotion, academic history, archive & audit' },
];

const LEGACY_TAB_MAP: Record<string, ExamWorkspaceId> = {
  overview: 'overview',
  planning: 'planning',
  timetable: 'planning',
  papers: 'paper_studio',
  paper_studio: 'paper_studio',
  duty: 'operations',
  admit: 'operations',
  operations: 'operations',
  marks: 'evaluation',
  evaluation: 'evaluation',
  results: 'results',
  cards: 'results',
  analytics: 'analytics',
  reports: 'reports',
  promotion: 'administration',
  history: 'administration',
  archive: 'administration',
  administration: 'administration',
};

export function resolveExamWorkspaceTab(raw?: string | null): ExamWorkspaceId {
  const key = String(raw || '').trim().toLowerCase();
  return LEGACY_TAB_MAP[key] || 'overview';
}

export interface BlueprintConfig {
  maxMarks: number;
  easyPct: number;
  mediumPct: number;
  hardPct: number;
  bloomDistribution?: Record<'Remembering' | 'Understanding' | 'Applying' | 'Analysing' | 'Evaluating' | 'Creating', number>;
}

export interface BankQuestionItem {
  id: string;
  className: string;
  subject: string;
  chapter?: string;
  difficulty: 'Easy' | 'Medium' | 'Hard' | string;
  marks: number;
  question: string;
  answer?: string;
}

export function validateBlueprintConfig(bp: BlueprintConfig): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!Number.isFinite(bp.maxMarks) || bp.maxMarks <= 0) {
    errors.push('Maximum marks must be greater than 0.');
  }
  const diffSum = Math.round((bp.easyPct + bp.mediumPct + bp.hardPct) * 100) / 100;
  if (Math.abs(diffSum - 100) > 0.01) {
    errors.push(`Difficulty percentages must sum to 100% (currently ${diffSum}%).`);
  }
  if (bp.bloomDistribution) {
    const bloomSum = Object.values(bp.bloomDistribution).reduce((s, v) => s + Number(v || 0), 0);
    if (Math.abs(bloomSum - 100) > 0.01) {
      errors.push(`Bloom's Taxonomy percentages must sum to 100% (currently ${bloomSum}%).`);
    }
  }
  return { valid: errors.length === 0, errors };
}

export function assemblePaperFromBlueprint(params: {
  blueprint: BlueprintConfig;
  bank: BankQuestionItem[];
}): {
  success: boolean;
  selected: BankQuestionItem[];
  totalMarks: number;
  unmetConstraints: string[];
} {
  const cfgCheck = validateBlueprintConfig(params.blueprint);
  if (!cfgCheck.valid) {
    return { success: false, selected: [], totalMarks: 0, unmetConstraints: cfgCheck.errors };
  }

  const targetEasy = Math.round((params.blueprint.maxMarks * params.blueprint.easyPct) / 100);
  const targetHard = Math.round((params.blueprint.maxMarks * params.blueprint.hardPct) / 100);
  const targetMed = params.blueprint.maxMarks - targetEasy - targetHard;

  const pickBucket = (diff: string, target: number, used: Set<string>) => {
    const pool = params.bank.filter(
      (q) => !used.has(q.id) && q.difficulty.toLowerCase() === diff.toLowerCase() && Number(q.marks) > 0
    );
    const chosen: BankQuestionItem[] = [];
    let sum = 0;
    for (const q of pool) {
      if (sum + Number(q.marks) <= target) {
        chosen.push(q);
        used.add(q.id);
        sum += Number(q.marks);
      }
      if (sum === target) break;
    }
    return { chosen, sum };
  };

  const used = new Set<string>();
  const easy = pickBucket('Easy', targetEasy, used);
  const med = pickBucket('Medium', targetMed, used);
  const hard = pickBucket('Hard', targetHard, used);

  const unmet: string[] = [];
  if (easy.sum !== targetEasy) unmet.push(`Easy marks: needed ${targetEasy}, available ${easy.sum}`);
  if (med.sum !== targetMed) unmet.push(`Medium marks: needed ${targetMed}, available ${med.sum}`);
  if (hard.sum !== targetHard) unmet.push(`Hard marks: needed ${targetHard}, available ${hard.sum}`);

  const selected = [...easy.chosen, ...med.chosen, ...hard.chosen];
  const totalMarks = easy.sum + med.sum + hard.sum;

  return {
    success: unmet.length === 0 && totalMarks === params.blueprint.maxMarks,
    selected,
    totalMarks,
    unmetConstraints: unmet,
  };
}

export function runPaperQualityControl(params: {
  questions: BankQuestionItem[];
  expectedMaxMarks: number;
  durationMinutes: number;
}): {
  passed: boolean;
  blockers: string[];
  warnings: string[];
} {
  const blockers: string[] = [];
  const warnings: string[] = [];

  if (!params.questions.length) {
    blockers.push('Paper contains zero questions.');
  }
  const totalMarks = params.questions.reduce((s, q) => s + Number(q.marks || 0), 0);
  if (Math.abs(totalMarks - params.expectedMaxMarks) > 0.01) {
    blockers.push(`Total marks mismatch: paper has ${totalMarks}, expected ${params.expectedMaxMarks}.`);
  }
  const seenText = new Set<string>();
  for (const q of params.questions) {
    const norm = String(q.question || '').trim().toLowerCase();
    if (!norm) blockers.push(`Question ${q.id} has empty text.`);
    if (seenText.has(norm)) warnings.push(`Duplicate question detected: "${q.question.slice(0, 48)}..."`);
    seenText.add(norm);
    if (!String(q.answer || '').trim()) {
      warnings.push(`Missing teacher answer key for question "${q.question.slice(0, 40)}..."`);
    }
  }
  if (params.durationMinutes < 15 || params.durationMinutes > 240) {
    warnings.push(`Unusual examination duration (${params.durationMinutes} min).`);
  }

  return { passed: blockers.length === 0, blockers, warnings };
}

export function calculateStudentResult(params: {
  marks: number | null;
  maxMarks: number;
  passMarks: number;
  attendanceStatus: 'Present' | 'Absent' | 'Exempt';
}): {
  percentage: number | null;
  grade: string;
  outcome: 'Pass' | 'Needs Review' | 'Absent' | 'Exempt' | 'Pending';
} {
  if (params.attendanceStatus === 'Absent') return { percentage: null, grade: 'AB', outcome: 'Absent' };
  if (params.attendanceStatus === 'Exempt') return { percentage: null, grade: 'EX', outcome: 'Exempt' };
  if (params.marks === null || !Number.isFinite(params.marks)) {
    return { percentage: null, grade: '-', outcome: 'Pending' };
  }
  const pct = params.maxMarks > 0 ? Math.round((params.marks / params.maxMarks) * 1000) / 10 : 0;
  const grade =
    pct >= 91 ? 'A1' : pct >= 81 ? 'A2' : pct >= 71 ? 'B1' : pct >= 61 ? 'B2' : pct >= 51 ? 'C1' : pct >= 41 ? 'C2' : pct >= 33 ? 'D' : 'E';
  return {
    percentage: pct,
    grade,
    outcome: params.marks >= params.passMarks ? 'Pass' : 'Needs Review',
  };
}
