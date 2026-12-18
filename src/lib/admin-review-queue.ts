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

export function reviewCategory({ module }: ApprovalRequest) {
  if (module === 'Salary') return 'salary';
  if (module === 'Advance') return 'advances';
  if (module === 'Procurement' || module === 'Expenditure') return 'bills';
  return 'other';
}
