/**
 * SGPC Ledger 5.1 – Phases 6 & 7: Idempotent Automation Studio & Document Verification
 */

export interface AutomationRuleDef {
  id: string;
  version: number;
  enabled: boolean;
  triggerEvent: string;
  consequentialFinanceOrApproval: boolean;
}

export type AutomationExecutionStatus =
  | 'pending'
  | 'running'
  | 'succeeded'
  | 'failed'
  | 'skipped'
  | 'duplicate';

export interface CanonicalAutomationEvent {
  eventId: string;
  eventType: string;
  branchId: string;
  sourceModule: string;
  sourceRecordId: string;
  sourceRevision: number;
  latestAuthoritativeRevision: number;
  verificationState: 'verified' | 'unverified' | 'missing';
  occurredAt: string;
  dedupeKey: string;
}

export interface AutomationExecutionAttempt {
  executionId: string;
  eventId: string;
  ruleId: string;
  ruleVersion: number;
  branchId: string;
  status: AutomationExecutionStatus;
  mode: 'draft_suggestion' | 'notification' | 'skipped';
  dedupeKey: string;
  retryCount: number;
  startedAt: string;
  completedAt?: string;
  reason?: string;
}

export interface AutomationExecutionResult {
  executed: boolean;
  mode: 'draft_suggestion' | 'notification' | 'skipped';
  dedupeKey: string;
  reason?: string;
}

export function buildAutomationDedupeKey(params: {
  eventId: string;
  ruleId: string;
  ruleVersion: number;
}): string {
  return `${params.eventId}::${params.ruleId}::v${params.ruleVersion}`;
}

export function createCanonicalAutomationEvent(params: {
  eventId: string;
  eventType: string;
  branchId: string;
  sourceModule: string;
  sourceRecordId: string;
  sourceRevision: number;
  latestAuthoritativeRevision?: number;
  verificationState: CanonicalAutomationEvent['verificationState'];
  occurredAt?: string;
  ruleId?: string;
  ruleVersion?: number;
}): CanonicalAutomationEvent {
  const latest = params.latestAuthoritativeRevision ?? params.sourceRevision;
  const eventId = String(params.eventId || '').trim();
  const eventType = String(params.eventType || '').trim();
  const branchId = String(params.branchId || '').trim();
  const sourceModule = String(params.sourceModule || '').trim();
  const sourceRecordId = String(params.sourceRecordId || '').trim();
  if (!eventId || !eventType || !branchId || !sourceModule || !sourceRecordId) {
    throw new Error('Canonical automation event requires eventId, eventType, branchId, sourceModule and sourceRecordId.');
  }
  if (!Number.isFinite(params.sourceRevision) || params.sourceRevision < 0 || !Number.isFinite(latest) || latest < 0) {
    throw new Error('Automation source revisions must be finite non-negative numbers.');
  }
  return {
    eventId,
    eventType,
    branchId,
    sourceModule,
    sourceRecordId,
    sourceRevision: params.sourceRevision,
    latestAuthoritativeRevision: latest,
    verificationState: params.verificationState,
    occurredAt: params.occurredAt || new Date().toISOString(),
    dedupeKey: params.ruleId
      ? buildAutomationDedupeKey({ eventId, ruleId: params.ruleId, ruleVersion: params.ruleVersion || 1 })
      : eventId,
  };
}

export function evaluateAutomationExecution(params: {
  event: Pick<CanonicalAutomationEvent, 'eventId' | 'sourceRevision' | 'latestAuthoritativeRevision' | 'verificationState' | 'branchId'>;
  rule: AutomationRuleDef;
  executedKeys: Set<string>;
  retryCount?: number;
  now?: string;
}): AutomationExecutionAttempt {
  const dedupeKey = buildAutomationDedupeKey({
    eventId: params.event.eventId,
    ruleId: params.rule.id,
    ruleVersion: params.rule.version,
  });
  const base: AutomationExecutionAttempt = {
    executionId: dedupeKey,
    eventId: params.event.eventId,
    ruleId: params.rule.id,
    ruleVersion: params.rule.version,
    branchId: params.event.branchId,
    status: 'pending',
    mode: 'skipped',
    dedupeKey,
    retryCount: params.retryCount || 0,
    startedAt: params.now || new Date().toISOString(),
  };
  if (!params.rule.enabled) {
    return { ...base, status: 'skipped', reason: 'Rule is disabled.', completedAt: base.startedAt };
  }
  if (params.executedKeys.has(dedupeKey)) {
    return { ...base, status: 'duplicate', reason: 'Duplicate event ignored.', completedAt: base.startedAt };
  }
  if (params.event.verificationState !== 'verified') {
    return { ...base, status: 'skipped', reason: 'Source event is not verified.', completedAt: base.startedAt };
  }
  if (params.event.sourceRevision < params.event.latestAuthoritativeRevision) {
    return { ...base, status: 'skipped', reason: 'Stale revision ignored.', completedAt: base.startedAt };
  }
  params.executedKeys.add(dedupeKey);
  return {
    ...base,
    status: 'succeeded',
    mode: params.rule.consequentialFinanceOrApproval ? 'draft_suggestion' : 'notification',
  };
}

/**
 * Executes an automation rule idempotently. Consequential financial or approval
 * actions default strictly to 'draft_suggestion' and never auto-approve or post.
 */
export function executeAutomationRuleIdempotently(params: {
  rule: AutomationRuleDef;
  sourceEventId: string;
  sourceRevision: number;
  latestAuthoritativeRevision: number;
  executedKeys: Set<string>;
}): AutomationExecutionResult {
  const dedupeKey = buildAutomationDedupeKey({
    eventId: params.sourceEventId,
    ruleId: params.rule.id,
    ruleVersion: params.rule.version,
  });

  const attempt = evaluateAutomationExecution({
    event: {
      eventId: params.sourceEventId,
      branchId: '',
      sourceRevision: params.sourceRevision,
      latestAuthoritativeRevision: params.latestAuthoritativeRevision,
      verificationState: 'verified',
    },
    rule: params.rule,
    executedKeys: params.executedKeys,
  });

  return {
    executed: attempt.status === 'succeeded',
    mode: attempt.mode,
    dedupeKey,
    reason: attempt.reason,
  };
}

export interface OfficialDocumentRecord {
  documentId: string;
  revision: number;
  checksum: string;
  status: 'Issued' | 'Revoked';
  institutionName: string;
  documentType: string;
}

export function verifyOfficialDocumentToken(
  record: OfficialDocumentRecord | null | undefined,
  presentedChecksum: string
): { valid: boolean; status: 'Verified' | 'Revoked' | 'Invalid'; summary?: string } {
  if (!record) {
    return { valid: false, status: 'Invalid' };
  }
  if (record.status === 'Revoked') {
    return { valid: false, status: 'Revoked' };
  }
  if (record.checksum !== presentedChecksum) {
    return { valid: false, status: 'Invalid' };
  }
  return {
    valid: true,
    status: 'Verified',
    summary: `${record.documentType} (${record.institutionName}) · Rev ${record.revision}`,
  };
}
