import {
  AcademicAssignmentPhase,
  AcademicAssignmentStatus,
  AcademicFileRef,
  AcademicMaterialKind,
  AcademicNotificationEvent,
  AcademicSubmissionState,
  AcademicSubmissionStats,
  AcademicSubmissionStatus,
  AcademicWorkType,
  ChapterAssignment,
  ChapterSubmission,
} from '@/lib/types';
import { differenceInCalendarDays, isToday, isTomorrow, parseISO, isValid } from 'date-fns';

// ---------------------------------------------------------------------------
// CANONICAL ACADEMIC SUBJECTS (shared by planner, e-learning & chapter workspace)
// ---------------------------------------------------------------------------

export const ACADEMIC_SUBJECTS: string[] = [
  'Mathematics',
  'Science (Physics)',
  'Science (Chemistry)',
  'English Literature',
  'Punjabi Literature & Grammer',
  'Divinity & Sikh History (Gurmat)',
  'Social Studies & Geography',
  'Computer Applications & Coding',
  'Physical Education & Gatka',
  'History & Culture',
  'Punjabi Language & Grammar',
];

// ---------------------------------------------------------------------------
// WORK TYPE META
// ---------------------------------------------------------------------------

export type AcademicWorkTypeMeta = {
  label: string;
  color: string;
  /** Deadline is mandatory for these work types when publishing to students. */
  requiresDeadline: boolean;
  /** Default Digital Diary activity label. */
  diaryLabel: string;
};

export const ACADEMIC_WORK_TYPE_META: Record<AcademicWorkType, AcademicWorkTypeMeta> = {
  homework: {
    label: 'Homework',
    color: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30',
    requiresDeadline: true,
    diaryLabel: 'Home Assignment / Homework',
  },
  classwork: {
    label: 'Classwork',
    color: 'bg-blue-500/10 text-blue-600 border-blue-500/30',
    requiresDeadline: true,
    diaryLabel: 'Classwork / In-class Task',
  },
  notebook: {
    label: 'Notebook Task',
    color: 'bg-amber-500/10 text-amber-600 border-amber-500/30',
    requiresDeadline: true,
    diaryLabel: 'Notebook Work',
  },
  worksheet: {
    label: 'Worksheet',
    color: 'bg-purple-500/10 text-purple-600 border-purple-500/30',
    requiresDeadline: true,
    diaryLabel: 'Worksheet Practice',
  },
  announcement: {
    label: 'Announcement',
    color: 'bg-sky-500/10 text-sky-600 border-sky-500/30',
    requiresDeadline: false,
    diaryLabel: 'Announcement',
  },
  deadline: {
    label: 'Deadline Alert',
    color: 'bg-rose-500/10 text-rose-600 border-rose-500/30',
    requiresDeadline: true,
    diaryLabel: 'Upcoming Deadline',
  },
};

export const ACADEMIC_MATERIAL_KIND_META: Record<
  AcademicMaterialKind,
  { label: string; color: string; description: string }
> = {
  notebook: {
    label: 'Notebook Work',
    color: 'bg-amber-500/10 text-amber-600 border-amber-500/30',
    description: 'Handwritten notebook pages, class notes and fair copies',
  },
  bookwork: {
    label: 'Bookwork',
    color: 'bg-blue-500/10 text-blue-600 border-blue-500/30',
    description: 'Textbook exercises, solved examples and book questions',
  },
  worksheet: {
    label: 'Worksheet',
    color: 'bg-purple-500/10 text-purple-600 border-purple-500/30',
    description: 'Practice sheets, question banks and printable worksheets',
  },
  reference: {
    label: 'Reference Material',
    color: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30',
    description: 'Reference PDFs, diagrams and supplementary reading',
  },
  other: {
    label: 'Other File',
    color: 'bg-slate-500/10 text-slate-500 border-slate-500/30',
    description: 'Any other chapter-linked learning file',
  },
};

// ---------------------------------------------------------------------------
// ASSIGNMENT / SUBMISSION STATUS META + TRANSITIONS
// ---------------------------------------------------------------------------

export const ASSIGNMENT_STATUS_META: Record<
  AcademicAssignmentStatus,
  { label: string; color: string; description: string }
> = {
  draft: {
    label: 'Draft',
    color: 'bg-slate-500/10 text-slate-500 border-slate-500/30',
    description: 'Not visible to students or parents yet',
  },
  published: {
    label: 'Published',
    color: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30',
    description: 'Visible in the Digital Diary and accepting submissions',
  },
  closed: {
    label: 'Closed',
    color: 'bg-orange-500/10 text-orange-600 border-orange-500/30',
    description: 'No further submissions accepted',
  },
  completed: {
    label: 'Completed',
    color: 'bg-blue-500/10 text-blue-600 border-blue-500/30',
    description: 'Review and marking finished for this task',
  },
  cancelled: {
    label: 'Cancelled',
    color: 'bg-rose-500/10 text-rose-600 border-rose-500/30',
    description: 'Withdrawn from the class',
  },
};

export const ASSIGNMENT_PHASE_META: Record<AcademicAssignmentPhase, { label: string; color: string }> = {
  upcoming: { label: 'Upcoming', color: 'bg-sky-500/10 text-sky-600 border-sky-500/30' },
  due_soon: { label: 'Due Soon', color: 'bg-amber-500/15 text-amber-600 border-amber-500/40' },
  overdue: { label: 'Overdue', color: 'bg-rose-500/15 text-rose-600 border-rose-500/40' },
  closed: { label: 'Closed', color: 'bg-slate-500/10 text-slate-500 border-slate-500/30' },
};

export const SUBMISSION_STATUS_META: Record<
  AcademicSubmissionState,
  { label: string; color: string; description: string }
> = {
  not_submitted: {
    label: 'Not Submitted',
    color: 'bg-slate-500/10 text-slate-500 border-slate-500/30',
    description: 'Deadline is still open',
  },
  missing: {
    label: 'Missing',
    color: 'bg-rose-500/15 text-rose-600 border-rose-500/40',
    description: 'Deadline passed with no hand-in',
  },
  submitted: {
    label: 'Submitted',
    color: 'bg-blue-500/10 text-blue-600 border-blue-500/30',
    description: 'Waiting for the teacher to start review',
  },
  under_review: {
    label: 'Under Review',
    color: 'bg-amber-500/15 text-amber-600 border-amber-500/40',
    description: 'Teacher is reviewing the work',
  },
  changes_requested: {
    label: 'Corrections Requested',
    color: 'bg-orange-500/15 text-orange-600 border-orange-500/40',
    description: 'Teacher asked for corrections — resubmit before the deadline',
  },
  resubmitted: {
    label: 'Resubmitted',
    color: 'bg-indigo-500/10 text-indigo-600 border-indigo-500/30',
    description: 'New attempt sent after corrections',
  },
  reviewed: {
    label: 'Reviewed',
    color: 'bg-purple-500/10 text-purple-600 border-purple-500/30',
    description: 'Marks and remarks recorded by the teacher',
  },
  completed: {
    label: 'Completed',
    color: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30',
    description: 'Work accepted and closed',
  },
};

/** Allowed assignment lifecycle transitions (server enforces these). */
export const ASSIGNMENT_STATUS_TRANSITIONS: Record<AcademicAssignmentStatus, AcademicAssignmentStatus[]> = {
  draft: ['published', 'cancelled'],
  published: ['closed', 'completed', 'cancelled', 'draft'],
  closed: ['published', 'completed', 'cancelled'],
  completed: ['published', 'closed'],
  cancelled: ['draft', 'published'],
};

export function canTransitionAssignmentStatus(from: AcademicAssignmentStatus, to: AcademicAssignmentStatus): boolean {
  if (from === to) return true;
  return (ASSIGNMENT_STATUS_TRANSITIONS[from] || []).includes(to);
}

/** Allowed submission lifecycle transitions (server enforces these). */
export const SUBMISSION_STATUS_TRANSITIONS: Record<AcademicSubmissionStatus, AcademicSubmissionStatus[]> = {
  submitted: ['under_review', 'changes_requested', 'reviewed', 'completed'],
  under_review: ['changes_requested', 'reviewed', 'completed'],
  changes_requested: ['resubmitted', 'submitted'],
  resubmitted: ['under_review', 'changes_requested', 'reviewed', 'completed'],
  reviewed: ['completed', 'under_review'],
  completed: ['reviewed'],
};

export function canTransitionSubmissionStatus(from: AcademicSubmissionStatus, to: AcademicSubmissionStatus): boolean {
  if (from === to) return true;
  return (SUBMISSION_STATUS_TRANSITIONS[from] || []).includes(to);
}

// ---------------------------------------------------------------------------
// DEADLINE MATH, PHASES & DERIVED SUBMISSION STATE
// ---------------------------------------------------------------------------

export const DUE_SOON_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Accepts `YYYY-MM-DD` (treated as end of day) or a full ISO timestamp. */
export function deadlineEndDate(deadline?: string | null): Date | null {
  if (!deadline) return null;
  const raw = deadline.trim();
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const parsed = parseISO(`${raw}T23:59:59`);
    return isValid(parsed) ? parsed : null;
  }
  const parsed = parseISO(raw);
  return isValid(parsed) ? parsed : null;
}

export function isDeadlinePassed(deadline?: string | null, now: Date = new Date()): boolean {
  const end = deadlineEndDate(deadline);
  return !!end && now.getTime() > end.getTime();
}

export function isDueSoon(deadline?: string | null, now: Date = new Date()): boolean {
  const end = deadlineEndDate(deadline);
  if (!end) return false;
  const diff = end.getTime() - now.getTime();
  return diff > 0 && diff <= DUE_SOON_WINDOW_MS;
}

/** Derived deadline phase — never persisted, always computed. */
export function getAssignmentPhase(
  assignment: Pick<ChapterAssignment, 'status' | 'deadline'>,
  now: Date = new Date()
): AcademicAssignmentPhase {
  if (assignment.status === 'closed' || assignment.status === 'completed' || assignment.status === 'cancelled') {
    return 'closed';
  }
  if (isDeadlinePassed(assignment.deadline, now)) return 'overdue';
  if (isDueSoon(assignment.deadline, now)) return 'due_soon';
  return 'upcoming';
}

export function isAssignmentOpenForSubmission(
  assignment: Pick<ChapterAssignment, 'status'>,
  now: Date = new Date()
): boolean {
  return assignment.status === 'published';
}

/** Human friendly deadline label used across the diary, workspace and portal. */
export function formatDeadline(deadline?: string | null, now: Date = new Date()): string {
  const end = deadlineEndDate(deadline);
  if (!end) return 'No deadline';
  const days = differenceInCalendarDays(end, now);
  if (isToday(end)) return 'Due today';
  if (isTomorrow(end)) return 'Due tomorrow';
  if (days < 0) return `${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'} overdue`;
  return `Due in ${days} day${days === 1 ? '' : 's'}`;
}

/** Resolves the stored submission status or the derived not_submitted/missing state. */
export function getSubmissionState(
  submission: Pick<ChapterSubmission, 'status'> | null | undefined,
  assignment: Pick<ChapterAssignment, 'deadline' | 'status'>,
  now: Date = new Date()
): AcademicSubmissionState {
  if (submission) return submission.status;
  if (assignment.status === 'cancelled') return 'not_submitted';
  return isDeadlinePassed(assignment.deadline, now) ? 'missing' : 'not_submitted';
}

export function emptySubmissionStats(total = 0): AcademicSubmissionStats {
  return { total, submitted: 0, pending: total, reviewed: 0, completed: 0, missing: 0 };
}

/**
 * Roll-up used by the chapter workspace, the Digital Diary and the Student Portal
 * so all three surfaces always agree on submission counts.
 */
export function computeSubmissionStats(
  submissions: Pick<ChapterSubmission, 'status'>[],
  totalStudents: number,
  assignment: Pick<ChapterAssignment, 'deadline' | 'status'>,
  now: Date = new Date()
): AcademicSubmissionStats {
  const submitted = submissions.length;
  const reviewed = submissions.filter((s) => s.status === 'reviewed' || s.status === 'completed').length;
  const completed = submissions.filter((s) => s.status === 'completed').length;
  const deadlinePassed = isDeadlinePassed(assignment.deadline, now);
  const missing = deadlinePassed ? Math.max(0, totalStudents - submitted) : 0;
  return {
    total: totalStudents,
    submitted,
    pending: Math.max(0, totalStudents - submitted),
    reviewed,
    completed,
    missing,
  };
}

/** Flexible class label comparison: "10th" matches "Class 10th". */
export function normalizeClassLabel(value?: string | null): string {
  return (value || '')
    .trim()
    .toLowerCase()
    .replace(/^class\s*/i, '')
    .replace(/\s+/g, ' ');
}

export function classLabelsMatch(a?: string | null, b?: string | null): boolean {
  const left = normalizeClassLabel(a);
  const right = normalizeClassLabel(b);
  if (!left || !right) return false;
  return left === right || left.includes(right) || right.includes(left);
}

/** Sections a submission/assignment targets — `all` matches every section. */
export function sectionMatches(assignmentSections: string[] | undefined, studentSection?: string | null): boolean {
  if (!assignmentSections || assignmentSections.length === 0) return true;
  if (assignmentSections.includes('all')) return true;
  const section = (studentSection || '').trim().toLowerCase();
  if (!section) return true;
  return assignmentSections.some((s) => (s || '').trim().toLowerCase() === section);
}

// ---------------------------------------------------------------------------
// UPLOAD VALIDATION (JPG / PNG / PDF only) + CHUNKED STORAGE HELPERS
// ---------------------------------------------------------------------------

export const ACADEMIC_ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'application/pdf'] as const;
export const ACADEMIC_ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.pdf'] as const;
/** 8 MB per file — matches the staff document upload ceiling. */
export const MAX_ACADEMIC_FILE_BYTES = 8 * 1024 * 1024;
export const MAX_ACADEMIC_FILES_PER_BATCH = 6;
/** Firestore documents are capped at 1 MB — keep every chunk safely below it. */
export const ACADEMIC_FILE_CHUNK_CHARS = 600_000;
export const ACADEMIC_FILE_ACCEPT = '.jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf';

export function isPreviewableAcademicFile(mimeType?: string | null): boolean {
  return mimeType === 'image/jpeg' || mimeType === 'image/png' || mimeType === 'application/pdf';
}

export function getFileExtension(name?: string | null): string {
  const match = /\.(.[a-z0-9]+)$/i.exec((name || '').trim());
  return match ? match[1].toLowerCase() : '';
}

export type AcademicFileValidation = { valid: boolean; error?: string };

export function validateAcademicFile(file: {
  name?: string | null;
  mimeType?: string | null;
  sizeBytes?: number | null;
}): AcademicFileValidation {
  const name = (file.name || '').trim();
  if (!name) return { valid: false, error: 'File name is required.' };

  const ext = getFileExtension(name);
  const extOk = (ACADEMIC_ALLOWED_EXTENSIONS as readonly string[]).includes(`.${ext}`);
  const mimeOk = (ACADEMIC_ALLOWED_MIME_TYPES as readonly string[]).includes((file.mimeType || '').toLowerCase());
  if (!extOk || !mimeOk) {
    return { valid: false, error: `"${name}" is not allowed. Upload JPG, PNG or PDF files only.` };
  }

  const size = Number(file.sizeBytes || 0);
  if (size <= 0) return { valid: false, error: `"${name}" appears to be empty.` };
  if (size > MAX_ACADEMIC_FILE_BYTES) {
    return { valid: false, error: `"${name}" is larger than ${Math.round(MAX_ACADEMIC_FILE_BYTES / (1024 * 1024))} MB.` };
  }
  return { valid: true };
}

export function parseDataUrl(dataUrl?: string | null): { mimeType: string; base64: string } | null {
  if (!dataUrl) return null;
  const match = /^data:([^;,]+);base64,([\s\S]+)$/.exec(dataUrl.trim());
  if (!match) return null;
  return { mimeType: match[1].toLowerCase(), base64: match[2] };
}

export function buildDataUrl(mimeType: string, base64: string): string {
  return `data:${mimeType};base64,${base64}`;
}

/** Splits a base64 payload into Firestore-safe chunks. */
export function chunkBase64(base64: string, chunkChars: number = ACADEMIC_FILE_CHUNK_CHARS): string[] {
  const chunks: string[] = [];
  for (let i = 0; i < base64.length; i += chunkChars) {
    chunks.push(base64.slice(i, i + chunkChars));
  }
  return chunks.length > 0 ? chunks : [''];
}

export function joinBase64Chunks(chunks: (string | undefined)[]): string {
  return chunks.filter(Boolean).join('');
}

export function approxBase64Bytes(base64: string): number {
  return Math.round((base64.length * 3) / 4);
}

export function isAcademicFileRef(value: unknown): value is AcademicFileRef {
  const ref = value as AcademicFileRef | null;
  return !!ref && typeof ref.id === 'string' && ref.id.length > 0 && typeof ref.name === 'string';
}

/** Browser-only helper: reads a File/Blob into a data URL for upload. */
export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Could not read "${file.name}".`));
    reader.readAsDataURL(file);
  });
}

// ---------------------------------------------------------------------------
// NOTIFICATION RULES (single source of truth for academic in-app alerts)
// ---------------------------------------------------------------------------
//
//  event                  -> audience            -> delivery
//  assignment_published   -> students of class   -> on draft -> published transition
//  material_published     -> students of class   -> on material publish (opt-in flag)
//  reminder_due_soon      -> students + teacher  -> once, <= 24h before deadline
//  reminder_overdue       -> students + teacher  -> once, after deadline (work still open)
//  submission_received    -> owning teacher      -> on every student hand-in / resubmission
//  corrections_requested  -> submitting student  -> when teacher requests corrections
//  work_reviewed          -> submitting student  -> when marks/remarks are saved
//  work_completed         -> submitting student  -> when teacher marks the work completed
//
// Reminders are idempotent: the assignment stores `remindersSent.dueSoon` and
// `remindersSent.overdue` (ISO date) so the same reminder is never pushed twice.

export type AcademicNotificationRule = {
  audience: 'students' | 'teacher';
  type: 'info' | 'success' | 'warning' | 'error';
  summary: string;
};

export const ACADEMIC_NOTIFICATION_RULES: Record<AcademicNotificationEvent, AcademicNotificationRule> = {
  assignment_published: {
    audience: 'students',
    type: 'info',
    summary: 'New chapter task published — students of the class are notified with the deadline.',
  },
  material_published: {
    audience: 'students',
    type: 'info',
    summary: 'Chapter learning material shared with the class.',
  },
  reminder_due_soon: {
    audience: 'students',
    type: 'warning',
    summary: 'One "due within 24 hours" reminder per assignment.',
  },
  reminder_overdue: {
    audience: 'students',
    type: 'error',
    summary: 'One "deadline passed" reminder per assignment for pending students.',
  },
  submission_received: {
    audience: 'teacher',
    type: 'info',
    summary: 'Teacher is notified whenever a student hands in or resubmits work.',
  },
  corrections_requested: {
    audience: 'students',
    type: 'warning',
    summary: 'Student is asked to correct and resubmit the work.',
  },
  work_reviewed: {
    audience: 'students',
    type: 'success',
    summary: 'Student sees marks and remarks for the reviewed work.',
  },
  work_completed: {
    audience: 'students',
    type: 'success',
    summary: 'Student is told the work is accepted and completed.',
  },
};

export type AcademicNotificationContext = {
  className?: string;
  section?: string;
  subjectName?: string;
  chapterTitle?: string;
  workType?: AcademicWorkType;
  title?: string;
  deadline?: string;
  teacherName?: string;
  studentName?: string;
  marks?: number;
  maxMarks?: number;
  remarks?: string;
  attempt?: number;
};

function contextSubjectLine(ctx: AcademicNotificationContext): string {
  const parts: string[] = [];
  if (ctx.workType) parts.push(ACADEMIC_WORK_TYPE_META[ctx.workType]?.label || ctx.workType);
  if (ctx.className) parts.push(`Class ${ctx.className}${ctx.section && ctx.section !== 'all' ? `-${ctx.section}` : ''}`);
  if (ctx.subjectName) parts.push(ctx.subjectName);
  return parts.join(' • ');
}

/** Builds the in-app notification payload for an academic workflow event. */
export function buildAcademicNotification(
  event: AcademicNotificationEvent,
  ctx: AcademicNotificationContext
): { title: string; message: string; type: 'info' | 'success' | 'warning' | 'error' } {
  const rule = ACADEMIC_NOTIFICATION_RULES[event];
  const line = contextSubjectLine(ctx);
  const chapter = ctx.chapterTitle ? ` [Chapter: ${ctx.chapterTitle}]` : '';
  const due = ctx.deadline ? ` Deadline: ${ctx.deadline}.` : '';

  switch (event) {
    case 'assignment_published':
      return {
        title: 'New Task Published',
        message: `${ctx.title || 'A new task'} — ${line}${chapter}.${due}`,
        type: rule.type,
      };
    case 'material_published':
      return {
        title: 'New Chapter Material',
        message: `${ctx.title || 'Learning material'} shared for ${line}${chapter}.${due}`,
        type: rule.type,
      };
    case 'reminder_due_soon':
      return {
        title: 'Reminder: Due Within 24 Hours',
        message: `${ctx.title || 'Your pending task'} — ${line}${chapter}.${due}`,
        type: rule.type,
      };
    case 'reminder_overdue':
      return {
        title: 'Reminder: Deadline Passed',
        message: `${ctx.title || 'Your task'} for ${line}${chapter} is past its deadline. Submit as soon as possible.${due}`,
        type: rule.type,
      };
    case 'submission_received':
      return {
        title: 'New Student Submission',
        message: `${ctx.studentName || 'A student'} submitted ${ctx.title || 'a task'} (${line})${ctx.attempt && ctx.attempt > 1 ? `, attempt #${ctx.attempt}` : ''}.`,
        type: rule.type,
      };
    case 'corrections_requested':
      return {
        title: 'Corrections Requested',
        message: `Your teacher requested corrections for "${ctx.title || 'your submission'}" (${line}).${ctx.remarks ? ` Remark: ${ctx.remarks}` : ''}`,
        type: rule.type,
      };
    case 'work_reviewed':
      return {
        title: 'Work Reviewed',
        message: `"${ctx.title || 'Your submission'}" (${line}) was reviewed. Marks: ${ctx.marks ?? '—'}${ctx.maxMarks ? `/${ctx.maxMarks}` : ''}.${ctx.remarks ? ` Remark: ${ctx.remarks}` : ''}`,
        type: rule.type,
      };
    case 'work_completed':
      return {
        title: 'Work Completed',
        message: `"${ctx.title || 'Your submission'}" (${line}) has been marked completed by ${ctx.teacherName || 'your teacher'}.`,
        type: rule.type,
      };
    default:
      return { title: 'Academic Update', message: line, type: 'info' };
  }
}

// ---------------------------------------------------------------------------
// REMINDER RULES (idempotent — one send per assignment per rule)
// ---------------------------------------------------------------------------

/** True when the assignment is inside the 24h window and no reminder went out yet. */
export function shouldSendDueSoonReminder(
  assignment: Pick<ChapterAssignment, 'deadline' | 'status' | 'remindersSent'>,
  now: Date = new Date()
): boolean {
  if (assignment.status !== 'published') return false;
  if (assignment.remindersSent?.dueSoon) return false;
  return isDueSoon(assignment.deadline, now);
}

/** True when the deadline passed, work is still open, and no overdue reminder went out yet. */
export function shouldSendOverdueReminder(
  assignment: Pick<ChapterAssignment, 'deadline' | 'status' | 'remindersSent'>,
  now: Date = new Date()
): boolean {
  if (assignment.status !== 'published') return false;
  if (assignment.remindersSent?.overdue) return false;
  return isDeadlinePassed(assignment.deadline, now);
}

export type AcademicReminderKind = 'due_soon' | 'overdue';

export function reminderKindLabel(kind: AcademicReminderKind): string {
  return kind === 'due_soon' ? 'Due-soon reminder (24h)' : 'Overdue reminder';
}



