import { collection, addDoc, doc, updateDoc } from 'firebase/firestore';
import { firestore } from '@/firebase';
import type { ExecutiveAuditRecord, UserProfile } from '@/lib/types';
import { checkExecutiveModulePermission } from '@/lib/granular-permissions';

/**
 * Record an Executive Action Audit Entry in Firestore `audit_logs` and `executive_audit_trail`.
 * Records:
 * - User ID, email, name, role
 * - Timestamp (ISO string)
 * - Action Type (READ, CREATE, EDIT, APPROVE, REJECT, RETURN_FOR_CORRECTION)
 * - Module & Resource ID
 * - Previous Value vs Updated Value
 * - Remarks & Authorization Notes
 */
export async function logExecutiveAction(params: {
  currentUser: UserProfile;
  branchId: string;
  branchName?: string;
  actionType: 'READ' | 'CREATE' | 'EDIT' | 'APPROVE' | 'REJECT' | 'RETURN_FOR_CORRECTION';
  module: string;
  resourceId: string;
  resourceType: string;
  previousValue?: Record<string, unknown> | null;
  updatedValue?: Record<string, unknown> | null;
  remarks?: string;
}): Promise<void> {
  const {
    currentUser,
    branchId,
    branchName,
    actionType,
    module,
    resourceId,
    resourceType,
    previousValue,
    updatedValue,
    remarks,
  } = params;

  // Verify permission boundary
  const hasAuth = checkExecutiveModulePermission({
    moduleId: module,
    action: actionType.toLowerCase() as any,
  });

  if (!hasAuth && currentUser.role === 'executive') {
    console.warn(`[Executive Access Warning] Action ${actionType} on module ${module} exceeds standard Executive role parameters.`);
  }

  const auditEntry: ExecutiveAuditRecord = {
    id: `exec_audit_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    timestamp: new Date().toISOString(),
    executiveUserId: currentUser.uid,
    executiveEmail: currentUser.email || 'executive@sgpcledger.org',
    executiveName: currentUser.displayName || currentUser.name || 'Executive Officer',
    branchId: branchId || 'CENTRAL',
    branchName: branchName || 'All Authorized Branches',
    actionType,
    module,
    resourceId,
    resourceType,
    previousValue: previousValue || null,
    updatedValue: updatedValue || null,
    remarks: remarks || `Executive ${actionType} on ${resourceType}`,
  };

  try {
    if (firestore) {
      // 1. Write to centralized audit_logs collection
      await addDoc(collection(firestore, 'audit_logs'), {
        ...auditEntry,
        action: actionType === 'APPROVE'
          ? 'EXECUTIVE_APPROVAL_GRANTED'
          : actionType === 'REJECT'
          ? 'EXECUTIVE_APPROVAL_REJECTED'
          : actionType === 'RETURN_FOR_CORRECTION'
          ? 'EXECUTIVE_APPROVAL_RETURNED'
          : actionType === 'CREATE'
          ? 'EXECUTIVE_RECORD_CREATED'
          : actionType === 'EDIT'
          ? 'EXECUTIVE_RECORD_EDITED'
          : 'EXECUTIVE_ACCESS',
        resource: `${module}/${resourceType}`,
        success: true,
      });

      // 2. Write to dedicated executive_audit_trail collection for fast executive dashboard reviews
      await addDoc(collection(firestore, 'executive_audit_trail'), auditEntry);
    }
  } catch (err) {
    console.warn('[Executive Audit] Failed to persist audit entry to Firestore:', err);
  }
}
