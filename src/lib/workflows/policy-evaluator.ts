/**
 * A08 — Truthful Workflow Policy Evaluator (Dry-Run)
 * Replaces canned "Policy Gate PASSED" strings with real evaluation against
 * workspace records, roles, thresholds, and evidence requirements.
 */

export type WorkflowRuleId =
  | 'bank_utr_to_journal'
  | 'fee_cash_deposit_threshold'
  | 'exam_paper_moderator_routing';

export interface WorkflowDryRunResult {
  ruleId: WorkflowRuleId;
  ruleName: string;
  outcome: 'PASSED' | 'BLOCKED' | 'NO_MATCH';
  matchedCount: number;
  blockedReasons: string[];
  summary: string;
  evaluatedAt: string;
}

export function evaluateWorkflowRuleDryRun({
  ruleId,
  userRole,
  cashReceiptsToday = 0,
  depositThreshold = 50000,
  unmatchedBankTxns = 0,
  pendingApprovals = 0,
  draftExamPapers = 0,
}: {
  ruleId: WorkflowRuleId;
  userRole?: string;
  cashReceiptsToday?: number;
  depositThreshold?: number;
  unmatchedBankTxns?: number;
  pendingApprovals?: number;
  draftExamPapers?: number;
}): WorkflowDryRunResult {
  const evaluatedAt = new Date().toISOString();
  const roleLower = String(userRole || '').toLowerCase();
  const blockedReasons: string[] = [];

  if (roleLower === 'student' || roleLower === 'guest') {
    return {
      ruleId,
      ruleName: ruleId,
      outcome: 'BLOCKED',
      matchedCount: 0,
      blockedReasons: ['Unauthorized role: operational workflow triggers are disabled for Student/Guest portals.'],
      summary: 'Policy Gate BLOCKED: Insufficient role authority.',
      evaluatedAt,
    };
  }

  if (ruleId === 'bank_utr_to_journal') {
    const name = 'Bank Payment Confirmation → Accounting Event';
    if (pendingApprovals > 0 && unmatchedBankTxns === 0) {
      blockedReasons.push(`${pendingApprovals} pending item(s) lack verified UTR/bank match.`);
    }
    if (unmatchedBankTxns === 0 && pendingApprovals === 0) {
      return {
        ruleId,
        ruleName: name,
        outcome: 'NO_MATCH',
        matchedCount: 0,
        blockedReasons: [],
        summary: 'Dry-Run NO_MATCH: 0 verified UTR events awaiting journal queueing.',
        evaluatedAt,
      };
    }
    return {
      ruleId,
      ruleName: name,
      outcome: blockedReasons.length ? 'BLOCKED' : 'PASSED',
      matchedCount: unmatchedBankTxns,
      blockedReasons,
      summary: blockedReasons.length
        ? `Policy Gate BLOCKED: ${blockedReasons.join(' ')}`
        : `Dry-Run PASSED: ${unmatchedBankTxns} bank-verified event(s) eligible for accountant review queue (no auto-posting).`,
      evaluatedAt,
    };
  }

  if (ruleId === 'fee_cash_deposit_threshold') {
    const name = `Fee Cash Collection ≥ ₹${depositThreshold.toLocaleString('en-IN')} → Deposit Reminder`;
    if (cashReceiptsToday < depositThreshold) {
      return {
        ruleId,
        ruleName: name,
        outcome: 'NO_MATCH',
        matchedCount: 0,
        blockedReasons: [],
        summary: `Dry-Run NO_MATCH: Today cash (₹${cashReceiptsToday.toLocaleString('en-IN')}) is below policy threshold ₹${depositThreshold.toLocaleString('en-IN')}.`,
        evaluatedAt,
      };
    }
    return {
      ruleId,
      ruleName: name,
      outcome: 'PASSED',
      matchedCount: 1,
      blockedReasons: [],
      summary: `Dry-Run PASSED: Cash custody ₹${cashReceiptsToday.toLocaleString('en-IN')} exceeds ₹${depositThreshold.toLocaleString('en-IN')}; deposit reminder task eligible.`,
      evaluatedAt,
    };
  }

  // exam_paper_moderator_routing
  const name = 'Exam Paper Submitted → Moderator Routing';
  if (draftExamPapers === 0) {
    return {
      ruleId,
      ruleName: name,
      outcome: 'NO_MATCH',
      matchedCount: 0,
      blockedReasons: [],
      summary: 'Dry-Run NO_MATCH: No newly submitted exam paper drafts awaiting moderator routing.',
      evaluatedAt,
    };
  }
  return {
    ruleId,
    ruleName: name,
    outcome: 'PASSED',
    matchedCount: draftExamPapers,
    blockedReasons: [],
    summary: `Dry-Run PASSED: ${draftExamPapers} submitted draft(s) ready for authorized moderator assignment.`,
    evaluatedAt,
  };
}
