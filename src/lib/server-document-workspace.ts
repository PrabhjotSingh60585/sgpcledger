import type { AdminRequestContext } from '@/lib/api-auth';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';

export const documentBranchId = /^[\p{L}\p{N}_.@+ -]{1,180}$/u;

export function canAccessDocumentBranch(caller: AdminRequestContext, branchId: string) {
  if (!documentBranchId.test(branchId) || branchId === 'all-branches') return false;
  if (caller.isAdmin || caller.isSuperAdmin || caller.isHeadOffice || caller.isExecutive) return true;
  const scope = [caller.uid, caller.profile.branchId, caller.profile.branchCode, caller.authEmail, caller.profile.email];
  return scope.some((value) => value?.trim().toLowerCase() === branchId.toLowerCase());
}

export function canManageDocumentTemplates(caller: AdminRequestContext, branchId: string) {
  return canAccessDocumentBranch(caller, branchId) && Boolean(
    caller.isSuperAdmin || caller.isAdmin || caller.isExecutive || caller.isHeadOffice || caller.isBranch || caller.isPrincipal,
  );
}

export function documentAuditEntry(caller: AdminRequestContext, branchId: string, action: string, title: string, reportId?: string) {
  return {
    userId: caller.uid,
    userName: caller.profile.displayName || caller.profile.name || caller.uid,
    userRole: caller.profile.role,
    branchId,
    action,
    resource: 'document_workspace',
    resourceId: reportId || '',
    details: { title },
    success: true,
    timestamp: FieldValue.serverTimestamp(),
  };
}

export async function writeDocumentAudit(db: Firestore, caller: AdminRequestContext, branchId: string, action: string, title: string, reportId?: string) {
  await db.collection('audit_logs').add(documentAuditEntry(caller, branchId, action, title, reportId));
}
