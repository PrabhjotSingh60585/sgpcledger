import type { ApprovalRequest } from './types';

export function isAdminPending(request: ApprovalRequest, actor?: string) {
  if (!actor || !request.branchId || !request.id || request.requestedBy === actor) return false;
  const status = String(request.status).toLowerCase();
  if (!['pending','pending_auditor'].includes(status)) return false;
  const stage = String(request.approvalStage || (request as ApprovalRequest & { currentStage?: string }).currentStage || '').toLowerCase();
  return stage ? ['admin','auditor','pending_admin','pending_auditor'].includes(stage) : status === 'pending_auditor';
}

export function isReturned(request: ApprovalRequest) {
  return ['rejected','returned_for_correction','sent back'].includes(String(request.status).toLowerCase());
}

export function reviewCategory({ module, ...rest }: ApprovalRequest) {
  const m = String(module || '').trim().toLowerCase();
  if (m === 'salary') return 'salary';
  if (m === 'advance') return 'advances';
  if (m === 'procurement' || m === 'expenditure') return 'bills';
  if (m && m !== 'other') return 'other';

  // Legacy and workflow-submission records can omit module. Infer the review
  // queue from the recorded title or workflow id so they remain actionable.
  const meta = rest as ApprovalRequest & { title?: string; summary?: string; purpose?: string; description?: string; workflowId?: string };
  const text = [meta.title, meta.referenceTitle, meta.summary, meta.purpose, meta.description, meta.referenceId, meta.workflowId]
    .filter(Boolean).join(' ').toLowerCase();
  if (/\b(salary|payroll)\b/.test(text)) return 'salary';
  if (/\badvance\b/.test(text)) return 'advances';
  if (/\b(procurement|expenditure|purchase|bill|voucher|quotation|tender)\b/.test(text)) return 'bills';
  return 'other';
}
