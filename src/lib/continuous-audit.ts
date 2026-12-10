export type AuditSeverity = 'passed' | 'info' | 'warning' | 'critical' | 'blocker';
export type AuditStatus = 'open' | 'acknowledged' | 'resolved' | 'ignored';

export interface ContinuousAuditFinding {
  findingId: string;
  branchId: string;
  module: 'accounting' | 'fee' | 'salary' | 'purchase' | 'inventory' | 'transport' | 'hr' | 'timetable' | 'student' | 'examination' | 'bank' | 'budget' | 'tally';
  severity: AuditSeverity;
  status: AuditStatus;
  ruleId: string;
  title: string;
  message: string;
  sourceModule: string;
  sourceRecordId: string;
  sourceRevision?: number;
  evidence?: Record<string, unknown>;
  detectedAt: string;
  resolvedAt?: string;
}

export interface ContinuousAuditInput {
  branchId: string;
  ruleId: string;
  module: ContinuousAuditFinding['module'];
  severity: AuditSeverity;
  title: string;
  message: string;
  sourceRecordId: string;
  sourceRevision?: number;
  evidence?: Record<string, unknown>;
  detectedAt?: string;
}

export function buildContinuousAuditFinding(input: ContinuousAuditInput): ContinuousAuditFinding {
  const branchId = String(input.branchId || '').trim();
  const sourceRecordId = String(input.sourceRecordId || '').trim();
  const ruleId = String(input.ruleId || '').trim();
  if (!branchId || !sourceRecordId || !ruleId || !input.title.trim() || !input.message.trim()) {
    throw new Error('Audit findings require branch, rule, title, message and source record identity.');
  }
  const findingId = `${branchId}_${input.module}_${ruleId}_${sourceRecordId}`
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 180);
  return {
    findingId,
    branchId,
    module: input.module,
    severity: input.severity,
    status: input.severity === 'passed' ? 'resolved' : 'open',
    ruleId,
    title: input.title.trim(),
    message: input.message.trim(),
    sourceModule: input.module,
    sourceRecordId,
    sourceRevision: input.sourceRevision,
    evidence: input.evidence,
    detectedAt: input.detectedAt || new Date().toISOString(),
  };
}

export function summarizeContinuousAudit(findings: ContinuousAuditFinding[]) {
  const open = findings.filter((finding) => finding.status === 'open');
  const acknowledged = findings.filter((finding) => finding.status === 'acknowledged');
  const resolved = findings.filter((finding) => finding.status === 'resolved');
  const counts = {
    passed: findings.filter((finding) => finding.severity === 'passed').length,
    warnings: findings.filter((finding) => finding.severity === 'warning').length,
    critical: findings.filter((finding) => finding.severity === 'critical').length,
    blockers: findings.filter((finding) => finding.severity === 'blocker').length,
  };
  const scoreBase = findings.length ? findings.length : 1;
  const penalty = counts.warnings * 2 + counts.critical * 8 + counts.blockers * 20;
  const score = Math.max(0, Math.min(100, 100 - Math.round(penalty / scoreBase * 100) / 10));
  return {
    score,
    total: findings.length,
    open: open.length,
    acknowledged: acknowledged.length,
    resolved: resolved.length,
    ...counts,
  };
}

export interface DuplicateReferenceInput {
  reference: string;
  existingReferences: string[];
}

export function detectDuplicateReference(input: DuplicateReferenceInput): boolean {
  const normalize = (value: string) => String(value || '').trim().replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  const reference = normalize(input.reference);
  if (!reference) return false;
  return input.existingReferences.some((existing) => normalize(existing) === reference);
}
