import { isBabaAjapalIdentifier } from '@/lib/branch-alias-resolver';
import type { ApprovalRequest, Branch, UserProfile, WorkflowDefinition } from '@/lib/types';

const BRANCH_USER_ROLES = new Set([
  'branch',
  'branch_manager',
  'branch_head',
  'branch_admin',
]);

function normalizeText(value: unknown): string {
  return String(value ?? '').trim();
}

function normalizeKey(value: unknown): string {
  return normalizeText(value).toLowerCase();
}

function normalizeRole(value: unknown): string {
  return normalizeText(value).toLowerCase().replace(/[\s-]+/g, '_');
}

export function isBranchAccountUser(account: Partial<UserProfile> | Record<string, unknown> | null | undefined): boolean {
  if (!account) return false;
  const status = normalizeKey((account as any).status || 'active');
  if (status === 'deleted') return false;
  const role = normalizeRole((account as any).role || (account as any).systemRole);
  if (BRANCH_USER_ROLES.has(role)) return true;
  return (
    isBabaAjapalIdentifier((account as any).email) ||
    isBabaAjapalIdentifier((account as any).uid)
  );
}

/**
 * Merges Firestore `branches` documents with branch-role user profiles so Admin
 * portals always receive a complete, deduplicated institution list.
 */
export function mergeAdminBranches(
  branchDocs: Array<Partial<Branch> & Record<string, unknown>> = [],
  userDocs: Array<Partial<UserProfile> & Record<string, unknown>> = []
): Branch[] {
  const canonicalMap = new Map<string, Branch>();
  const aliasToCanonical = new Map<string, string>();

  const registerAliases = (canonicalId: string, values: unknown[]) => {
    for (const val of values) {
      const key = normalizeKey(val);
      if (key) aliasToCanonical.set(key, canonicalId);
    }
  };

  const resolveExistingCanonical = (values: unknown[]): string | null => {
    for (const val of values) {
      const key = normalizeKey(val);
      if (key && aliasToCanonical.has(key)) {
        return aliasToCanonical.get(key)!;
      }
      if (isBabaAjapalIdentifier(String(val || '')) && aliasToCanonical.has('yoruuj06y8gtoi4hhnylhuwjy7o2')) {
        return aliasToCanonical.get('yoruuj06y8gtoi4hhnylhuwjy7o2')!;
      }
    }
    return null;
  };

  for (const raw of branchDocs || []) {
    if (!raw) continue;
    if (normalizeKey(raw.status) === 'deleted') continue;

    const rawId = normalizeText(raw.id || raw.branchId || raw.branchCode || raw.contactEmail);
    if (!rawId) continue;

    const isBaba =
      isBabaAjapalIdentifier(rawId) ||
      isBabaAjapalIdentifier(raw.branchId) ||
      isBabaAjapalIdentifier(raw.contactEmail) ||
      isBabaAjapalIdentifier(raw.branchName || raw.name);

    const existingKey = resolveExistingCanonical([
      isBaba ? 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2' : null,
      raw.id,
      raw.branchId,
      raw.branchCode,
      raw.code,
      raw.contactEmail,
    ]);
    const canonicalId = existingKey || (isBaba ? 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2' : rawId);
    const existing = canonicalMap.get(canonicalId);

    const branchName =
      normalizeText(raw.branchName || raw.name || raw.schoolName) ||
      existing?.branchName ||
      rawId;

    const merged: Branch = {
      ...(existing || {}),
      ...raw,
      id: existing?.id || normalizeText(raw.id) || canonicalId,
      branchId: normalizeText(raw.branchId) || existing?.branchId || normalizeText(raw.id) || canonicalId,
      branchCode: normalizeText(raw.branchCode || raw.code) || existing?.branchCode,
      branchName,
      name: normalizeText(raw.name) || existing?.name || branchName,
      branchType: (raw.branchType || existing?.branchType || 'School/College') as Branch['branchType'],
      status: (raw.status || existing?.status || 'active') as Branch['status'],
    };

    canonicalMap.set(canonicalId, merged);
    registerAliases(canonicalId, [
      canonicalId,
      merged.id,
      merged.branchId,
      merged.branchCode,
      merged.code,
      merged.contactEmail,
    ]);
  }

  for (const user of userDocs || []) {
    if (!isBranchAccountUser(user)) continue;

    const uid = normalizeText(user.uid || user.id);
    const userBranchId = normalizeText(user.branchId);
    const email = normalizeText(user.email);
    const rawId = uid || userBranchId || email;
    if (!rawId) continue;

    const isBaba =
      isBabaAjapalIdentifier(uid) ||
      isBabaAjapalIdentifier(userBranchId) ||
      isBabaAjapalIdentifier(email);

    const existingKey = resolveExistingCanonical([
      isBaba ? 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2' : null,
      uid,
      userBranchId,
      user.branchCode,
      email,
    ]);
    const canonicalId = existingKey || (isBaba ? 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2' : rawId);
    const existing = canonicalMap.get(canonicalId);

    const displayName =
      normalizeText((user as any).branchName || user.displayName || user.name || email) ||
      existing?.branchName ||
      rawId;

    const merged: Branch = {
      ...(existing || {}),
      id: existing?.id || uid || canonicalId,
      branchId: existing?.branchId || userBranchId || uid || canonicalId,
      branchCode: existing?.branchCode || normalizeText(user.branchCode) || undefined,
      branchName: existing?.branchName || displayName,
      name: existing?.name || displayName,
      contactEmail: existing?.contactEmail || email || undefined,
      principalName: existing?.principalName || normalizeText((user as any).principalName) || undefined,
      branchType: (existing?.branchType || 'School/College') as Branch['branchType'],
      status: (existing?.status || (normalizeKey(user.status) === 'suspended' ? 'suspended' : 'active')) as Branch['status'],
      demoRecord: (existing as any)?.demoRecord ?? (user as any).demoRecord,
      demoAccount: (existing as any)?.demoAccount ?? (user as any).demoAccount,
    } as Branch;

    canonicalMap.set(canonicalId, merged);
    registerAliases(canonicalId, [
      canonicalId,
      uid,
      userBranchId,
      user.branchCode,
      email,
      merged.id,
      merged.branchId,
    ]);
  }

  return Array.from(canonicalMap.values()).sort((a, b) =>
    normalizeText(a.branchName || a.name || a.id).localeCompare(
      normalizeText(b.branchName || b.name || b.id)
    )
  );
}

export function mergeByIdPreferLive<T extends { id?: string }>(
  liveRows: T[] | null | undefined,
  fallbackRows: T[] | null | undefined
): T[] {
  const byId = new Map<string, T>();
  for (const row of fallbackRows || []) {
    if (row?.id) byId.set(row.id, row);
  }
  for (const row of liveRows || []) {
    if (row?.id) byId.set(row.id, row);
  }
  return Array.from(byId.values());
}

const VALID_WORKFLOW_MODULES = new Set<ApprovalRequest['module']>([
  'Advance',
  'Procurement',
  'Leave',
  'Salary',
  'Expenditure',
  'Budget',
  'Grant',
  'Other',
]);

function normalizeWorkflowModule(moduleName: unknown): ApprovalRequest['module'] {
  const raw = normalizeText(moduleName);
  if (VALID_WORKFLOW_MODULES.has(raw as ApprovalRequest['module'])) {
    return raw as ApprovalRequest['module'];
  }
  const lower = raw.toLowerCase();
  if (lower.includes('adv')) return 'Advance';
  if (lower.includes('procure') || lower.includes('po') || lower.includes('purchase')) return 'Procurement';
  if (lower.includes('leave')) return 'Leave';
  if (lower.includes('sal') || lower.includes('pay')) return 'Salary';
  if (lower.includes('exp') || lower.includes('bill')) return 'Expenditure';
  if (lower.includes('bud')) return 'Budget';
  if (lower.includes('grant')) return 'Grant';
  return 'Other';
}

export function mapWorkflowSubmissionToApprovalRequest(
  submission: Record<string, unknown>
): ApprovalRequest & { isWorkflowSubmission?: boolean; submissionId?: string; workflowSubmissionStatus?: string } {
  const subId = normalizeText(submission.submissionId || submission.id);
  const rawStatus = normalizeKey(submission.status || 'pending_branch_review');

  let status: ApprovalRequest['status'] = 'Pending';
  let approvalStage: ApprovalRequest['approvalStage'] = 'principal';
  let currentStepIndex = 0;

  if (rawStatus === 'approved' || rawStatus === 'branch_approved') {
    status = 'Approved';
    approvalStage = 'complete';
    currentStepIndex = 3;
  } else if (rawStatus === 'rejected') {
    status = 'Rejected';
    approvalStage = 'rejected';
    currentStepIndex = 1;
  } else if (rawStatus === 'returned_for_correction' || rawStatus === 'sent back') {
    status = 'Sent Back';
    approvalStage = 'principal';
    currentStepIndex = 0;
  } else if (rawStatus === 'pending_secretary') {
    status = 'Pending';
    approvalStage = 'secretary_education';
    currentStepIndex = 2;
  } else if (rawStatus === 'pending_auditor' || rawStatus === 'escalated_to_ho' || rawStatus === 'submitted') {
    status = 'Pending';
    approvalStage = 'admin';
    currentStepIndex = 1;
  } else {
    status = 'Pending';
    approvalStage = 'principal';
    currentStepIndex = 0;
  }

  const history = Array.isArray(submission.history)
    ? submission.history.map((entry: any, idx: number) => ({
        stepIndex: typeof entry?.stepIndex === 'number' ? entry.stepIndex : idx,
        stepRole: normalizeText(entry?.stepRole || entry?.actorRole || 'Reviewer') || 'Reviewer',
        action:
          normalizeKey(entry?.action).includes('reject')
            ? ('Rejected' as const)
            : normalizeKey(entry?.action).includes('return') || normalizeKey(entry?.action).includes('sent')
              ? ('Sent Back' as const)
              : ('Approved' as const),
        actionBy: normalizeText(entry?.actionBy || entry?.actorUid),
        actionByName: normalizeText(entry?.actionByName || entry?.actorName || 'Reviewer'),
        timestamp: normalizeText(entry?.timestamp || submission.updatedAt || submission.createdAt || new Date().toISOString()),
        comments: normalizeText(entry?.comments),
      }))
    : [];

  return {
    id: subId,
    submissionId: subId,
    isWorkflowSubmission: true,
    workflowSubmissionStatus: normalizeText(submission.status),
    branchId: normalizeText(submission.branchId),
    module: normalizeWorkflowModule(submission.module),
    referenceId: subId,
    referenceTitle: normalizeText(submission.title || submission.referenceTitle || submission.featureId || 'Workflow Submission'),
    amount: Number(submission.amount) || 0,
    requestedBy: normalizeText(submission.staffUid || submission.requestedBy),
    requestedByName: normalizeText(submission.staffName || submission.requestedByName || 'Branch Staff'),
    currentStepIndex,
    approvalStage,
    status,
    history,
    createdAt: normalizeText(submission.createdAt || new Date().toISOString()),
    updatedAt: normalizeText(submission.updatedAt || submission.createdAt || new Date().toISOString()),
  };
}

export function mergeApprovalRequests(
  liveRequests: ApprovalRequest[] | null | undefined,
  fallbackRequests: ApprovalRequest[] | null | undefined,
  workflowSubmissions: Array<Record<string, unknown>> | null | undefined = []
): ApprovalRequest[] {
  const combinedFormal = mergeByIdPreferLive(liveRequests, fallbackRequests);
  const existingKeys = new Set<string>();

  for (const req of combinedFormal) {
    if (req.id) existingKeys.add(req.id);
    if (req.referenceId) existingKeys.add(req.referenceId);
  }

  const extras: ApprovalRequest[] = [];
  for (const sub of workflowSubmissions || []) {
    const subId = normalizeText(sub?.submissionId || sub?.id);
    if (!subId || existingKeys.has(subId)) continue;
    existingKeys.add(subId);
    extras.push(mapWorkflowSubmissionToApprovalRequest(sub));
  }

  return [...combinedFormal, ...extras];
}

export function mergeWorkflowDefinitions(
  liveDefs: WorkflowDefinition[] | null | undefined,
  fallbackDefs: WorkflowDefinition[] | null | undefined
): WorkflowDefinition[] {
  return mergeByIdPreferLive(liveDefs, fallbackDefs);
}
