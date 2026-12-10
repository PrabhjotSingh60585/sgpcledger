export type IntegritySeverity = 'info' | 'warning' | 'critical' | 'blocker';

export interface IntegrityFinding {
  findingId: string;
  category: 'cross_branch' | 'duplicate_employee' | 'duplicate_student' | 'broken_reference' | 'financial_year' | 'historical_record' | 'report_total' | 'sync_loss' | 'approval_permission';
  severity: IntegritySeverity;
  sourceModule: string;
  sourceRecordId: string;
  branchId: string;
  message: string;
  evidence?: Record<string, unknown>;
}

export function normalizeInstitutionRecordId(value: unknown): string {
  return String(value || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_').slice(0, 180);
}

export function detectDuplicateNormalizedRecords(records: Array<{ id?: string; name?: string; code?: string }>): Array<{ name: string; ids: string[] }> {
  const groups = new Map<string, string[]>();
  for (const record of records) {
    const identity = String(record.code || record.name || '').trim().replace(/[^a-z0-9]/gi, '').toLowerCase();
    if (!identity) continue;
    const ids = groups.get(identity) || [];
    if (record.id) ids.push(normalizeInstitutionRecordId(record.id));
    groups.set(identity, ids);
  }
  return Array.from(groups.entries())
    .filter(([, ids]) => new Set(ids).size > 1)
    .map(([name, ids]) => ({ name, ids: Array.from(new Set(ids)) }));
}

export function assertBranchReference(params: {
  ownerBranchId: unknown;
  referencedBranchId: unknown;
  sourceModule: string;
  sourceRecordId: string;
}): IntegrityFinding | null {
  const owner = normalizeInstitutionRecordId(params.ownerBranchId);
  const reference = normalizeInstitutionRecordId(params.referencedBranchId);
  if (!owner || !reference || owner === reference) return null;
  return {
    findingId: `${owner}_${params.sourceModule}_${normalizeInstitutionRecordId(params.sourceRecordId)}_cross_branch`,
    category: 'cross_branch',
    severity: 'blocker',
    sourceModule: params.sourceModule,
    sourceRecordId: normalizeInstitutionRecordId(params.sourceRecordId),
    branchId: owner,
    message: `Cross-branch reference detected: record belongs to ${owner} but references ${reference}.`,
    evidence: { ownerBranchId: owner, referencedBranchId: reference },
  };
}

export function validateBrokenReference(params: {
  sourceModule: string;
  sourceRecordId: string;
  branchId: string;
  referenceName: string;
  referenceId: unknown;
  existingIds: Iterable<unknown>;
}): IntegrityFinding | null {
  const referenceId = normalizeInstitutionRecordId(params.referenceId);
  if (!referenceId) return null;
  const existing = new Set(Array.from(params.existingIds).map(normalizeInstitutionRecordId));
  if (existing.has(referenceId)) return null;
  return {
    findingId: `${normalizeInstitutionRecordId(params.branchId)}_${params.sourceModule}_${normalizeInstitutionRecordId(params.sourceRecordId)}_${normalizeInstitutionRecordId(params.referenceName)}_broken`,
    category: 'broken_reference',
    severity: 'critical',
    sourceModule: params.sourceModule,
    sourceRecordId: normalizeInstitutionRecordId(params.sourceRecordId),
    branchId: normalizeInstitutionRecordId(params.branchId),
    message: `${params.referenceName} reference '${referenceId}' does not exist.`,
    evidence: { referenceName: params.referenceName, referenceId },
  };
}

export function validateFinancialYear(params: {
  sourceModule: string;
  sourceRecordId: string;
  branchId: string;
  date: string;
  activeFinancialYear: string;
}): IntegrityFinding | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(params.date || '').trim());
  const fyMatch = /^\s*(\d{4})\s*[-/]\s*(\d{2}|\d{4})\s*$/.exec(String(params.activeFinancialYear || '').trim());
  if (!dateMatch || !fyMatch) return null;
  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const startYear = Number(fyMatch[1]);
  const endYear = fyMatch[2].length === 2 ? startYear + 1 : Number(fyMatch[2]);
  const within = (month >= 4 && year === startYear) || (month <= 3 && year === endYear);
  if (within) return null;
  return {
    findingId: `${normalizeInstitutionRecordId(params.branchId)}_${params.sourceModule}_${normalizeInstitutionRecordId(params.sourceRecordId)}_financial_year`,
    category: 'financial_year',
    severity: 'blocker',
    sourceModule: params.sourceModule,
    sourceRecordId: normalizeInstitutionRecordId(params.sourceRecordId),
    branchId: normalizeInstitutionRecordId(params.branchId),
    message: `Transaction date ${params.date} is outside active financial year ${params.activeFinancialYear}.`,
    evidence: { date: params.date, activeFinancialYear: params.activeFinancialYear },
  };
}

export function validateReportTotal(params: {
  sourceModule: string;
  sourceRecordId: string;
  branchId: string;
  calculatedTotal: number;
  reportedTotal: number;
  tolerance?: number;
}): IntegrityFinding | null {
  const tolerance = Math.max(0, Number(params.tolerance || 0));
  const difference = Number(params.calculatedTotal) - Number(params.reportedTotal);
  if (Number.isFinite(difference) && Math.abs(difference) <= tolerance) return null;
  return {
    findingId: `${normalizeInstitutionRecordId(params.branchId)}_${params.sourceModule}_${normalizeInstitutionRecordId(params.sourceRecordId)}_report_total`,
    category: 'report_total',
    severity: 'critical',
    sourceModule: params.sourceModule,
    sourceRecordId: normalizeInstitutionRecordId(params.sourceRecordId),
    branchId: normalizeInstitutionRecordId(params.branchId),
    message: `Report total mismatch: calculated ${params.calculatedTotal}, reported ${params.reportedTotal}.`,
    evidence: { calculatedTotal: params.calculatedTotal, reportedTotal: params.reportedTotal, difference },
  };
}

export function protectHistoricalRecord(params: {
  recordStatus: string;
  mutationType: 'edit' | 'delete' | 'recalculate' | 'reverse';
  sourceModule: string;
  sourceRecordId: string;
  branchId: string;
}): { allowed: boolean; reason?: string } {
  const finalStatuses = new Set(['approved', 'disbursed', 'paid', 'posted', 'locked', 'closed', 'completed']);
  if (params.mutationType === 'reverse') return { allowed: true };
  if (finalStatuses.has(String(params.recordStatus || '').trim().toLowerCase())) {
    return { allowed: false, reason: 'Historical approved/posted/locked record cannot be edited, deleted or recalculated directly.' };
  }
  return { allowed: true };
}
