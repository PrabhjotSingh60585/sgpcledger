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

export interface AutomationExecutionResult {
  executed: boolean;
  mode: 'draft_suggestion' | 'notification' | 'skipped';
  dedupeKey: string;
  reason?: string;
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
  const dedupeKey = `${params.sourceEventId}::${params.rule.id}::v${params.rule.version}`;

  if (!params.rule.enabled) {
    return { executed: false, mode: 'skipped', dedupeKey, reason: 'Rule is disabled.' };
  }
  if (params.executedKeys.has(dedupeKey)) {
    return { executed: false, mode: 'skipped', dedupeKey, reason: 'Duplicate event ignored.' };
  }
  if (params.sourceRevision < params.latestAuthoritativeRevision) {
    return { executed: false, mode: 'skipped', dedupeKey, reason: 'Stale revision ignored.' };
  }

  params.executedKeys.add(dedupeKey);
  return {
    executed: true,
    mode: params.rule.consequentialFinanceOrApproval ? 'draft_suggestion' : 'notification',
    dedupeKey,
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
