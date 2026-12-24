/**
 * SGPC Ledger — Smart Navigation 2.0
 *
 * Task-based navigation, personalized favourites, Next Action Navigator,
 * Related Record Navigator, and Guided Workflow sequences over existing
 * authorized ERP routes (zero parallel approvals or permission bypasses).
 *
 * Framework-free for direct node:test verification.
 */

export interface SmartTaskDef {
  id: string;
  label: string;
  punjabiLabel: string;
  description: string;
  href: string;
  shortcut?: string;
  category: 'finance' | 'staff' | 'students' | 'operations' | 'reports';
  relatedHrefs: Array<{ label: string; href: string }>;
}

export interface WorkflowSequenceStep {
  id: string;
  label: string;
  punjabiLabel: string;
  href: string;
  hint: string;
  requiresApprovalNote?: string;
}

export interface WorkflowSequence {
  id: string;
  title: string;
  punjabiTitle: string;
  steps: WorkflowSequenceStep[];
}

export const SMART_TASKS: SmartTaskDef[] = [
  {
    id: 'collect-fee',
    label: 'Collect Fee',
    punjabiLabel: 'ਫ਼ੀਸ ਵਸੂਲੀ',
    description: 'Search student, collect fee counter receipt, or verify UTR.',
    href: '/dashboard/fee-management',
    shortcut: 'Alt+F',
    category: 'finance',
    relatedHrefs: [
      { label: 'Fee Reports', href: '/dashboard/fee-management?tab=reports' },
      { label: 'Cash Handover', href: '/dashboard/fees/cash-in-hand' },
      { label: 'Day Book', href: '/dashboard/accounts/day-book' },
    ],
  },
  {
    id: 'prepare-salary',
    label: 'Prepare Salary',
    punjabiLabel: 'ਤਨਖ਼ਾਹ ਤਿਆਰੀ',
    description: 'Follow Attendance → Leaves → Calculation → Audit → Review → Disbursement.',
    href: '/dashboard/salary',
    shortcut: 'Alt+S',
    category: 'staff',
    relatedHrefs: [
      { label: 'Attendance Matrix', href: '/dashboard/attendance' },
      { label: 'Leave Verification', href: '/dashboard/leaves' },
      { label: 'Salary Audit', href: '/dashboard/salary?tab=audit' },
    ],
  },
  {
    id: 'check-attendance',
    label: 'Check Attendance',
    punjabiLabel: 'ਹਾਜ਼ਰੀ ਜਾਂਚ',
    description: 'Review daily muster, biometric sync, and leave adjustments.',
    href: '/dashboard/attendance',
    shortcut: 'Alt+A',
    category: 'staff',
    relatedHrefs: [
      { label: 'Leave Hub', href: '/dashboard/leaves' },
      { label: 'Salary Desk', href: '/dashboard/salary' },
      { label: 'Substitution', href: '/dashboard/timetable?tab=substitution' },
    ],
  },
  {
    id: 'create-voucher',
    label: 'Create Voucher',
    punjabiLabel: 'ਵਾਊਚਰ ਬਣਾਓ',
    description: 'Open Day Book & Cash Book for verified voucher entry.',
    href: '/dashboard/accounts/day-book',
    shortcut: 'Alt+D',
    category: 'finance',
    relatedHrefs: [
      { label: 'Accounts & Tally', href: '/dashboard/accounts' },
      { label: 'Bank Reconciliation', href: '/dashboard/accounts?tab=brs' },
      { label: 'Trial Balance', href: '/dashboard/accounts?tab=trial_balance' },
    ],
  },
  {
    id: 'make-purchase',
    label: 'Make Purchase',
    punjabiLabel: 'ਖ਼ਰੀਦ ਪ੍ਰਕਿਰਿਆ',
    description: 'Compare RFQ quotes, raise PR draft, or upload vendor bill.',
    href: '/dashboard/market',
    category: 'operations',
    relatedHrefs: [
      { label: 'Bill Management', href: '/dashboard/bill-management' },
      { label: 'Approvals', href: '/dashboard/approvals' },
      { label: 'Budgets', href: '/dashboard/budgets' },
    ],
  },
  {
    id: 'settle-advance',
    label: 'Settle Advance',
    punjabiLabel: 'ਪੇਸ਼ਗੀ ਨਿਪਟਾਰਾ',
    description: 'Track open staff advances and submit settlement bills.',
    href: '/dashboard/advances',
    category: 'finance',
    relatedHrefs: [
      { label: 'Day Book', href: '/dashboard/accounts/day-book' },
      { label: 'Approvals', href: '/dashboard/approvals' },
    ],
  },
  {
    id: 'view-reports',
    label: 'View Reports',
    punjabiLabel: 'ਰਿਪੋਰਟਾਂ ਦੇਖੋ',
    description: 'Generate verified PDF and Excel institutional reports.',
    href: '/dashboard/reports',
    shortcut: 'F10',
    category: 'reports',
    relatedHrefs: [
      { label: 'Benchmarking', href: '/dashboard/reports/benchmark' },
      { label: 'Fee Reports', href: '/dashboard/fee-management?tab=reports' },
    ],
  },
  {
    id: 'pending-work',
    label: 'Pending Work',
    punjabiLabel: 'ਬਕਾਇਆ ਕੰਮ',
    description: 'Review returned approvals, unverified UPI receipts, and tasks.',
    href: '/dashboard/approvals',
    category: 'operations',
    relatedHrefs: [
      { label: 'Daily Operations', href: '/dashboard#daily-operations-monitor' },
      { label: 'Workflows', href: '/dashboard/workflows' },
    ],
  },
  {
    id: 'close-day',
    label: 'Close Day',
    punjabiLabel: 'ਦਿਨ ਬੰਦ ਕਰੋ',
    description: 'Reconcile today’s cash custody, deposits, and exceptions.',
    href: '/dashboard#daily-operations-monitor',
    category: 'finance',
    relatedHrefs: [
      { label: 'Cash Book', href: '/dashboard/accounts/day-book' },
      { label: 'Fee Hub', href: '/dashboard/fee-management' },
    ],
  },
];

export const WORKFLOW_SEQUENCES: WorkflowSequence[] = [
  {
    id: 'salary-cycle',
    title: 'Monthly Salary Workflow',
    punjabiTitle: 'ਮਹੀਨਾਵਾਰ ਤਨਖ਼ਾਹ ਪ੍ਰਕਿਰਿਆ',
    steps: [
      { id: 'attendance', label: 'Attendance Matrix', punjabiLabel: 'ਹਾਜ਼ਰੀ ਮੈਟ੍ਰਿਕਸ', href: '/dashboard/attendance', hint: 'Save & lock monthly payable days.' },
      { id: 'leaves', label: 'Leave Verification', punjabiLabel: 'ਛੁੱਟੀ ਪੜਤਾਲ', href: '/dashboard/leaves', hint: 'Verify CL/ML/LWP rules before payroll.' },
      { id: 'process', label: 'Salary Calculation', punjabiLabel: 'ਤਨਖ਼ਾਹ ਗਣਨਾ', href: '/dashboard/salary?tab=process', hint: 'Compute draft salary using unified engine.' },
      { id: 'audit', label: 'Salary Audit', punjabiLabel: 'ਤਨਖ਼ਾਹ ਆਡਿਟ', href: '/dashboard/salary?tab=audit', hint: 'Inspect variances, holds, and zero-day flags.' },
      { id: 'review', label: 'Final Review', punjabiLabel: 'ਅੰਤਿਮ ਸਮੀਖਿਆ', href: '/dashboard/salary?tab=review', hint: 'Principal/authorized sanction required.', requiresApprovalNote: 'Approval chain mandatory' },
      { id: 'disburse', label: 'Disbursement', punjabiLabel: 'ਭੁਗਤਾਨ', href: '/dashboard/salary?tab=disbursement', hint: 'Verify bank payout & voucher posting.', requiresApprovalNote: 'Posted after sanction' },
    ],
  },
  {
    id: 'procurement-cycle',
    title: 'Procurement & Bill Workflow',
    punjabiTitle: 'ਖ਼ਰੀਦ ਅਤੇ ਬਿੱਲ ਪ੍ਰਕਿਰਿਆ',
    steps: [
      { id: 'rfq', label: 'RFQ & Quotes', punjabiLabel: 'ਕੋਟੇਸ਼ਨ ਤੁਲਨਾ', href: '/dashboard/market', hint: 'Collect vendor quotes & mark preferred.' },
      { id: 'bill', label: 'Purchase / Bill Draft', punjabiLabel: 'ਖ਼ਰੀਦ / ਬਿੱਲ ਖਰੜਾ', href: '/dashboard/bill-management', hint: 'Attach GST bill & check budget head.' },
      { id: 'approve', label: 'Approval Dispatch', punjabiLabel: 'ਮਨਜ਼ੂਰੀ ਕਤਾਰ', href: '/dashboard/approvals', hint: 'Submit through threshold approval chain.', requiresApprovalNote: 'Human sanction mandatory' },
      { id: 'voucher', label: 'Day Book / Tally', punjabiLabel: 'ਦਿਨ ਬਹੀ / ਟੈਲੀ', href: '/dashboard/accounts/day-book', hint: 'Reconcile posted voucher and ledger.' },
    ],
  },
];

function pathMatches(authorizedPaths: ReadonlySet<string>, href: string): boolean {
  const base = href.split('?')[0].split('#')[0];
  if (base === '/dashboard') return true;
  if (authorizedPaths.has(base)) return true;
  for (const allowed of authorizedPaths) {
    if (allowed.split('?')[0] === base) return true;
  }
  return false;
}

export function getAuthorizedSmartTasks(authorizedPaths: ReadonlySet<string>): SmartTaskDef[] {
  return SMART_TASKS.filter((task) => pathMatches(authorizedPaths, task.href));
}

export function getNextWorkflowActions(
  currentHref: string,
  authorizedPaths: ReadonlySet<string>
): { sequence: WorkflowSequence; currentIndex: number; nextStep: WorkflowSequenceStep | null } | null {
  const cleanHref = currentHref.split('#')[0];
  const basePath = cleanHref.split('?')[0];
  for (const seq of WORKFLOW_SEQUENCES) {
    const exactIdx = seq.steps.findIndex((s) => s.href === cleanHref);
    const baseIdx = exactIdx >= 0 ? exactIdx : seq.steps.findIndex((s) => s.href.split('?')[0] === basePath);
    if (baseIdx >= 0) {
      const candidateNext = seq.steps.slice(baseIdx + 1).find((step) => pathMatches(authorizedPaths, step.href)) || null;
      return { sequence: seq, currentIndex: baseIdx, nextStep: candidateNext };
    }
  }
  return null;
}

export function getRelatedRecordLinks(
  currentPathname: string,
  authorizedPaths: ReadonlySet<string>
): Array<{ label: string; href: string }> {
  const base = currentPathname.split('?')[0].split('#')[0];
  const matched = SMART_TASKS.find((t) => t.href.split('?')[0].split('#')[0] === base);
  if (!matched) return [];
  return matched.relatedHrefs.filter((r) => pathMatches(authorizedPaths, r.href));
}

const PINNED_KEY_PREFIX = 'sgpc_smart_nav_pins_v1:';
const GUIDED_KEY_PREFIX = 'sgpc_smart_nav_guided_v1:';

export function readPinnedTasks(uid: string | null | undefined): string[] {
  if (typeof window === 'undefined' || !uid) return [];
  try {
    const raw = window.localStorage.getItem(`${PINNED_KEY_PREFIX}${uid}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string').slice(0, 12) : [];
  } catch {
    return [];
  }
}

export function togglePinnedTask(uid: string | null | undefined, taskId: string): string[] {
  const current = readPinnedTasks(uid);
  const next = current.includes(taskId)
    ? current.filter((id) => id !== taskId)
    : [...current, taskId].slice(0, 12);
  if (typeof window !== 'undefined' && uid) {
    try {
      window.localStorage.setItem(`${PINNED_KEY_PREFIX}${uid}`, JSON.stringify(next));
    } catch {
      /* Storage unavailable. */
    }
  }
  return next;
}

export function readGuidedMode(uid: string | null | undefined): boolean {
  if (typeof window === 'undefined' || !uid) return false;
  try {
    return window.localStorage.getItem(`${GUIDED_KEY_PREFIX}${uid}`) === '1';
  } catch {
    return false;
  }
}

export function writeGuidedMode(uid: string | null | undefined, enabled: boolean): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(`${GUIDED_KEY_PREFIX}${uid}`, enabled ? '1' : '0');
  } catch {
    /* Storage unavailable. */
  }
}
