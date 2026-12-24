/**
 * SGPC Ledger — compliance comparison
 *
 * Reads the existing `institutional_compliance_items` records (requirement,
 * framework, owner, due date, evidence, status) and adds overdue, due-soon and
 * branch comparison views. It writes nothing and creates no master data.
 *
 * A missing due date is "unavailable", never overdue. A branch with too few
 * obligations is excluded from ranking instead of scoring zero.
 *
 * Framework-free so node:test can exercise it directly.
 */

export interface ComplianceRecord {
  id?: string;
  branchId?: string;
  title?: string;
  description?: string;
  status?: string;
  priority?: string;
  dueDate?: string;
  framework?: string;
  owner?: string;
  evidenceUrl?: string;
}

export type ComplianceBucket = 'Overdue' | 'Due Soon' | 'Open' | 'Awaiting Evidence' | 'Completed' | 'Rejected';

const COMPLETED_STATUSES = new Set(['resolved', 'closed']);
const REJECTED_STATUS = 'rejected';

function normStatus(value: unknown): string {
  return String(value ?? 'open').trim().toLowerCase().replace(/\s+/g, '_');
}

function isoDate(value: unknown): string | null {
  const text = String(value ?? '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null;
}

function startOfDay(date: Date | string): number {
  const value = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(value.getTime())) return Number.NaN;
  return Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate());
}

export interface ComplianceAssessment {
  bucket: ComplianceBucket;
  /** Null when the record has no valid due date. */
  daysUntilDue: number | null;
  hasDueDate: boolean;
  evidenceMissing: boolean;
  ownerMissing: boolean;
  framework: string;
}

/** Classify one record for the desk. */
export function classifyComplianceItem(
  record: ComplianceRecord,
  today: Date | string = new Date(),
  soonDays = 14
): ComplianceAssessment {
  const status = normStatus(record.status);
  const due = isoDate(record.dueDate);
  const todayStart = startOfDay(today);
  const dueStart = due ? Date.parse(`${due}T00:00:00Z`) : Number.NaN;
  const hasDueDate = due !== null && Number.isFinite(dueStart);
  const daysUntilDue = hasDueDate ? Math.round((dueStart - todayStart) / 86400000) : null;

  let bucket: ComplianceBucket;
  if (COMPLETED_STATUSES.has(status)) bucket = 'Completed';
  else if (status === REJECTED_STATUS) bucket = 'Rejected';
  else if (daysUntilDue !== null && daysUntilDue < 0) bucket = 'Overdue';
  else if (daysUntilDue !== null && daysUntilDue <= soonDays) bucket = 'Due Soon';
  else if (status === 'awaiting_evidence') bucket = 'Awaiting Evidence';
  else bucket = 'Open';

  return {
    bucket,
    daysUntilDue,
    hasDueDate,
    evidenceMissing: status !== REJECTED_STATUS && !String(record.evidenceUrl ?? '').trim(),
    ownerMissing: !String(record.owner ?? '').trim(),
    framework: String(record.framework ?? '').trim() || 'Framework not recorded',
  };
}

export interface ComplianceSummary {
  total: number;
  overdue: number;
  dueSoon: number;
  awaitingEvidence: number;
  open: number;
  completed: number;
  rejected: number;
  evidenceMissing: number;
  ownerMissing: number;
  noDueDate: number;
  /** Null when there is no record to divide by. */
  completionRate: number | null;
  overdueRate: number | null;
}

/** Counts for one branch, or for the whole set of records given. */
export function summariseCompliance(
  records: ComplianceRecord[] | null | undefined,
  today: Date | string = new Date(),
  soonDays = 14
): ComplianceSummary {
  const list = Array.isArray(records) ? records : [];
  const summary: ComplianceSummary = {
    total: list.length,
    overdue: 0,
    dueSoon: 0,
    awaitingEvidence: 0,
    open: 0,
    completed: 0,
    rejected: 0,
    evidenceMissing: 0,
    ownerMissing: 0,
    noDueDate: 0,
    completionRate: null,
    overdueRate: null,
  };

  for (const record of list) {
    const assessment = classifyComplianceItem(record, today, soonDays);
    if (assessment.bucket === 'Overdue') summary.overdue += 1;
    else if (assessment.bucket === 'Due Soon') summary.dueSoon += 1;
    else if (assessment.bucket === 'Awaiting Evidence') summary.awaitingEvidence += 1;
    else if (assessment.bucket === 'Completed') summary.completed += 1;
    else if (assessment.bucket === 'Rejected') summary.rejected += 1;
    else summary.open += 1;
    if (assessment.evidenceMissing) summary.evidenceMissing += 1;
    if (assessment.ownerMissing) summary.ownerMissing += 1;
    if (!assessment.hasDueDate) summary.noDueDate += 1;
  }

  if (summary.total > 0) {
    summary.completionRate = Math.round((summary.completed / summary.total) * 1000) / 10;
    summary.overdueRate = Math.round((summary.overdue / summary.total) * 1000) / 10;
  }
  return summary;
}

export interface ComplianceBranchRow {
  branchId: string;
  summary: ComplianceSummary;
  /** False when the branch has too few obligations to compare. */
  comparable: boolean;
  rank: number | null;
}

export interface ComplianceBranchComparison {
  rows: ComplianceBranchRow[];
  comparableCount: number;
  suppressedCount: number;
  medianCompletionRate: number | null;
  bestBranchId: string | null;
  worstBranchId: string | null;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

/**
 * Compare branches on the same records. Branches below `minimumItems` are shown
 * but not ranked, so a new branch with one obligation does not look best.
 */
export function compareComplianceBranches(
  records: ComplianceRecord[] | null | undefined,
  today: Date | string = new Date(),
  soonDays = 14,
  minimumItems = 3
): ComplianceBranchComparison {
  const groups = new Map<string, ComplianceRecord[]>();
  for (const record of Array.isArray(records) ? records : []) {
    const branchId = String(record.branchId ?? '').trim() || 'Unassigned';
    const list = groups.get(branchId) || [];
    list.push(record);
    groups.set(branchId, list);
  }

  const rows: ComplianceBranchRow[] = Array.from(groups.entries()).map(([branchId, list]) => ({
    branchId,
    summary: summariseCompliance(list, today, soonDays),
    comparable: list.length >= minimumItems,
    rank: null,
  }));

  const rankable = rows
    .filter((row) => row.comparable)
    .sort((left, right) => {
      if (left.summary.overdue !== right.summary.overdue) return left.summary.overdue - right.summary.overdue;
      const leftRate = left.summary.completionRate ?? -1;
      const rightRate = right.summary.completionRate ?? -1;
      if (leftRate !== rightRate) return rightRate - leftRate;
      return left.branchId.localeCompare(right.branchId);
    });

  rankable.forEach((row, index) => {
    row.rank = index + 1;
  });

  const rates = rankable
    .map((row) => row.summary.completionRate)
    .filter((value): value is number => value !== null);
  const medianRate = median(rates);

  rows.sort((left, right) => {
    if (left.rank !== null && right.rank !== null) return left.rank - right.rank;
    if (left.rank !== null) return -1;
    if (right.rank !== null) return 1;
    return left.branchId.localeCompare(right.branchId);
  });

  return {
    rows,
    comparableCount: rankable.length,
    suppressedCount: rows.length - rankable.length,
    medianCompletionRate: medianRate === null ? null : Math.round(medianRate * 10) / 10,
    bestBranchId: rankable[0]?.branchId ?? null,
    worstBranchId: rankable.length > 1 ? rankable[rankable.length - 1].branchId : null,
  };
}

export interface ComplianceWatchRow extends ComplianceAssessment {
  id: string;
  branchId: string;
  title: string;
  owner: string;
  dueDate: string | null;
}

/** Overdue first, then nearest due date. Completed and rejected records are left out. */
export function complianceWatchlist(
  records: ComplianceRecord[] | null | undefined,
  today: Date | string = new Date(),
  limit = 8
): ComplianceWatchRow[] {
  const rows: ComplianceWatchRow[] = [];
  for (const record of Array.isArray(records) ? records : []) {
    const assessment = classifyComplianceItem(record, today);
    if (assessment.bucket === 'Completed' || assessment.bucket === 'Rejected') continue;
    rows.push({
      ...assessment,
      id: String(record.id ?? ''),
      branchId: String(record.branchId ?? '').trim() || 'Unassigned',
      title: String(record.title ?? '').trim() || 'Untitled requirement',
      owner: String(record.owner ?? '').trim(),
      dueDate: isoDate(record.dueDate),
    });
  }

  rows.sort((left, right) => {
    if (left.bucket === 'Overdue' && right.bucket !== 'Overdue') return -1;
    if (right.bucket === 'Overdue' && left.bucket !== 'Overdue') return 1;
    if (left.daysUntilDue === null && right.daysUntilDue === null) return left.title.localeCompare(right.title);
    if (left.daysUntilDue === null) return 1;
    if (right.daysUntilDue === null) return -1;
    return left.daysUntilDue - right.daysUntilDue;
  });

  return rows.slice(0, Math.max(0, limit));
}

export interface RequirementRow {
  framework: string;
  total: number;
  overdue: number;
  dueSoon: number;
  completed: number;
  completionRate: number | null;
}

/** Group by framework or authority. */
export function requirementBreakdown(
  records: ComplianceRecord[] | null | undefined,
  today: Date | string = new Date()
): RequirementRow[] {
  const groups = new Map<string, ComplianceRecord[]>();
  for (const record of Array.isArray(records) ? records : []) {
    const framework = classifyComplianceItem(record, today).framework;
    const list = groups.get(framework) || [];
    list.push(record);
    groups.set(framework, list);
  }

  return Array.from(groups.entries())
    .map(([framework, list]) => {
      const summary = summariseCompliance(list, today);
      return {
        framework,
        total: summary.total,
        overdue: summary.overdue,
        dueSoon: summary.dueSoon,
        completed: summary.completed,
        completionRate: summary.completionRate,
      };
    })
    .sort((left, right) => right.overdue - left.overdue || right.total - left.total);
}
