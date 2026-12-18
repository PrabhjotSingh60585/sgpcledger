import { createHash } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getApprovalPolicy } from '@/lib/approval-policy';
import { isBabaAjapalIdentifier } from '@/lib/branch-alias-resolver';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const caller = await getAdminRequestContext(request);
    if (!caller) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    if (caller.canonicalRole !== 'branch' && caller.canonicalRole !== 'principal') {
      return NextResponse.json({ success: false, error: 'Only an institution or its Principal can submit advances for approval.' }, { status: 403 });
    }
    const db = getAdminDb();
    if (!db) return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 503 });
    const { advanceId, branchId: requestedBranchId } = await request.json();
    if (!advanceId) return NextResponse.json({ success: false, error: 'Advance identifier is required.' }, { status: 400 });
    const allowedBranchIds = new Set([
      caller.profile.branchId, caller.profile.branchCode, caller.uid, caller.authEmail, caller.profile.email,
    ].map((value) => String(value || '').trim()).filter(Boolean));
    const babaIdentity = [caller.uid, caller.authEmail, caller.profile.email, caller.profile.branchId, caller.profile.branchCode]
      .some((value) => isBabaAjapalIdentifier(String(value || '')));

    const branchDocumentId = String(requestedBranchId || caller.profile.branchId || caller.profile.branchCode || caller.uid).trim();
    if (!allowedBranchIds.has(branchDocumentId) && !(babaIdentity && isBabaAjapalIdentifier(branchDocumentId))) {
      return NextResponse.json({ success: false, error: 'Requested institution is outside the signed-in account scope.' }, { status: 403 });
    }
    const advanceRef = db.collection('users').doc(branchDocumentId)
      .collection('advances').doc(String(advanceId));
    const now = new Date().toISOString();
    let approvalId = '';
    await db.runTransaction(async (transaction) => {
      const advanceSnapshot = await transaction.get(advanceRef);
      if (!advanceSnapshot.exists) throw new Error('Advance record not found in the signed-in institution.');
      const advance = advanceSnapshot.data() as any;
      const branchId = String(advance.branchId || '').trim();
      if (!branchId || (!allowedBranchIds.has(branchId) && !(babaIdentity && isBabaAjapalIdentifier(branchId)))) {
        throw new Error('Advance record belongs to a different or unresolved institution.');
      }
      if (!['draft', 'in_summary', 'pending', 'submitted'].includes(String(advance.status || '').toLowerCase())) {
        throw new Error('Only draft or previously submitted advances can enter approval.');
      }
      approvalId = `approval_${createHash('sha256').update(`${branchId}:Advance:${advanceRef.id}`).digest('hex').slice(0, 32)}`;
      const approvalRef = db.collection('approval_requests').doc(approvalId);
      const existing = await transaction.get(approvalRef);
      if (existing.exists) {
        const saved = existing.data() as any;
        if (saved.sourceRecordId !== advanceRef.id || saved.branchId !== branchId) throw new Error('Approval identifier collision. Contact support.');
        if (saved.status === 'Pending' || saved.status === 'Approved') return;
        if (saved.status === 'Cancelled') {
          const amount = Number(advance.amount || 0);
          const actorName = caller.profile.displayName || caller.profile.name || caller.authEmail || 'Institutional User';
          transaction.update(approvalRef, {
            status: 'Pending', approvalStage: 'principal', currentStage: 'principal', currentApproverRole: 'principal',
            currentStepIndex: 0, approvalStatus: 'Pending Principal', version: Number(saved.version || 0) + 1,
            history: [...(saved.history || []), { stepIndex: 0, stepRole: 'Requester', action: 'Resubmitted', actionBy: caller.uid, actionByName: actorName, timestamp: now, comments: 'Submitted again after cancellation.' }],
            updatedAt: now,
          });
          transaction.update(advanceRef, { status: 'IN_SUMMARY', approvalRequestId: approvalId, approvalStatus: 'Pending Principal', updatedAt: now });
          const auditRef = db.collection('workflow_audit_logs').doc();
          transaction.create(auditRef, { approvalId, sourceRecordId: advanceRef.id, sourceCollection: `users/${branchId}/advances`, branchId, module: 'Advance', action: 'RESUBMIT', actorUid: caller.uid, timestamp: now, amount });
          return;
        }
        throw new Error('An earlier approval request exists. Use its resubmission or recovery path.');
      }
      const amount = Number(advance.amount || 0);
      const policy = getApprovalPolicy(String(advance.type || 'Advance'), amount);
      const actorName = caller.profile.displayName || caller.profile.name || caller.authEmail || 'Institutional User';
      transaction.create(approvalRef, {
        id: approvalId, approvalId, canonicalWorkflow: true, institutionId: branchId, branchId,
        module: 'Advance', sourceCollection: `users/${branchId}/advances`, sourceRecordId: advanceRef.id,
        sourceRecordPath: `users/${branchId}/advances/${advanceRef.id}`, referenceId: advanceRef.id,
        referenceTitle: `Advance: ${advance.description || advance.budget || 'Institutional advance'}`,
        amount, financialYear: String(advance.financialYear || ''), requestedBy: caller.uid,
        requestedByName: actorName, submittedBy: caller.uid, submittedAt: now,
        workflowId: 'advance_v1', workflowVersion: 1, requiredApprovalStages: policy.requiredStages,
        approvalStage: 'principal', currentStage: 'principal', currentApproverRole: 'principal', currentStepIndex: 0,
        status: 'Pending', approvalStatus: 'Pending Principal', disbursementStatus: 'Not Started', accountingStatus: 'Not Posted',
        supportingDocuments: advance.supportingDocuments || advance.documents || [],
        history: [{ stepIndex: 0, stepRole: 'Requester', action: 'Submitted', actionBy: caller.uid, actionByName: actorName, timestamp: now, comments: 'Advance submitted for multi-level approval.' }],
        createdAt: now, updatedAt: now, version: 1,
      });
      transaction.update(advanceRef, { status: 'IN_SUMMARY', approvalRequestId: approvalId, approvalStatus: 'Pending Principal', updatedAt: now });
      const auditRef = db.collection('workflow_audit_logs').doc();
      transaction.create(auditRef, { approvalId, sourceRecordId: advanceRef.id, sourceCollection: `users/${branchId}/advances`, branchId, module: 'Advance', action: 'SUBMIT', actorUid: caller.uid, timestamp: now, amount });
    });
    return NextResponse.json({ success: true, approvalId });
  } catch (error: unknown) {
    const message = error instanceof Error ? (error instanceof Error ? error.message : String(error)) : 'Advance approval submission failed.';
    const forbidden = /different or unresolved institution/i.test(message);
    return NextResponse.json({ success: false, error: message }, { status: forbidden ? 403 : 400 });
  }
}
