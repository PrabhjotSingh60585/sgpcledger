import { createHash } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getApprovalPolicy } from '@/lib/approval-policy';
import { isBabaAjapalIdentifier } from '@/lib/branch-alias-resolver';
import { evaluatePayrollSubmissionGate } from '@/lib/payroll/payroll-integrity';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const caller = await getAdminRequestContext(request);
    if (!caller) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    if (caller.canonicalRole !== 'branch' && caller.canonicalRole !== 'principal') {
      return NextResponse.json({ success: false, error: 'Only an institution or its Principal can submit salary for approval.' }, { status: 403 });
    }
    const db = getAdminDb();
    if (!db) return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 503 });
    const { salaryId } = await request.json();
    if (!salaryId) return NextResponse.json({ success: false, error: 'Salary record identifier is required.' }, { status: 400 });
    const registeredBranchIds = new Set([
      caller.profile.branchId, caller.profile.branchCode, caller.uid, caller.authEmail, caller.profile.email,
    ].map((value) => String(value || '').trim()).filter(Boolean));
    const registeredBabaIdentity = [caller.uid, caller.authEmail, caller.profile.email, caller.profile.branchId, caller.profile.branchCode]
      .some((value) => isBabaAjapalIdentifier(String(value || '')));

    const salaryRef = db.collection('salaries').doc(String(salaryId));
    const now = new Date().toISOString();
    let approvalId = '';
    let branchId = '';
    await db.runTransaction(async (transaction) => {
      const salarySnapshot = await transaction.get(salaryRef);
      if (!salarySnapshot.exists) throw new Error('Salary record not found.');
      const salary = salarySnapshot.data() as any;
      branchId = String(salary.branchId || '').trim();
      if (!branchId || (!registeredBranchIds.has(branchId) && !(registeredBabaIdentity && isBabaAjapalIdentifier(branchId)))) {
        throw new Error('Salary record belongs to a different or unresolved institution.');
      }
      if (!['draft', 'review', 'submitted'].includes(String(salary.status || '').toLowerCase())) {
        throw new Error('Only a draft or previously submitted salary record can enter approval.');
      }
      const payrollGate = evaluatePayrollSubmissionGate({ salary });
      if (!payrollGate.allowed) {
        throw new Error(`Payroll cannot be submitted: ${payrollGate.blockers.join(' ')}`);
      }
      const stableSourceKey = `${branchId}:Salary:${salaryRef.id}`;
      approvalId = `approval_${createHash('sha256').update(stableSourceKey).digest('hex').slice(0, 32)}`;
      const approvalRef = db.collection('approval_requests').doc(approvalId);
      const existing = await transaction.get(approvalRef);
      if (existing.exists) {
        const saved = existing.data() as any;
        if (saved.sourceRecordId !== salaryRef.id || saved.branchId !== branchId) throw new Error('Approval identifier collision. Contact support.');
        if (saved.status === 'Pending' || saved.status === 'Approved') return;
        if (saved.status === 'Cancelled') {
          const amount = Number(salary.netSalary || salary.netPayable || salary.amount || 0);
          const actorName = caller.profile.displayName || caller.profile.name || caller.authEmail || 'Institutional User';
          transaction.update(approvalRef, {
            status: 'Pending', approvalStage: 'principal', currentStage: 'principal', currentApproverRole: 'principal',
            currentStepIndex: 0, approvalStatus: 'Pending Principal', version: Number(saved.version || 0) + 1,
            attendanceVerification: payrollGate.verification, payrollGateFlags: payrollGate.flags,
            history: [...(saved.history || []), { stepIndex: 0, stepRole: 'Requester', action: 'Resubmitted', actionBy: caller.uid, actionByName: actorName, timestamp: now, comments: 'Submitted again after cancellation.' }],
            updatedAt: now,
          });
          transaction.update(salaryRef, { status: 'submitted', approvalRequestId: approvalId, approvalStatus: 'Pending Principal', updatedAt: now });
          const auditRef = db.collection('workflow_audit_logs').doc();
          transaction.create(auditRef, { approvalId, sourceRecordId: salaryRef.id, sourceCollection: 'salaries', branchId, module: 'Salary', action: 'RESUBMIT', actorUid: caller.uid, timestamp: now, amount });
          return;
        }
        throw new Error('An earlier approval request exists. Use its resubmission or recovery path.');
      }
      const amount = Number(salary.netSalary || salary.netPayable || salary.amount || 0);
      const workflowPolicy = getApprovalPolicy('Salary', amount);
      const actorName = caller.profile.displayName || caller.profile.name || caller.authEmail || 'Institutional User';
      transaction.create(approvalRef, {
        id: approvalId,
        approvalId,
        canonicalWorkflow: true,
        institutionId: branchId,
        branchId,
        module: 'Salary',
        sourceCollection: 'salaries',
        sourceRecordId: salaryRef.id,
        sourceRecordPath: `salaries/${salaryRef.id}`,
        referenceId: salaryRef.id,
        referenceTitle: `Salary Bill ${salary.month || ''}/${salary.year || ''}`.trim(),
        amount,
        financialYear: String(salary.financialYear || ''),
        requestedBy: caller.uid,
        requestedByName: actorName,
        submittedBy: caller.uid,
        submittedAt: now,
        workflowId: 'salary_v1',
        workflowVersion: 1,
        requiredApprovalStages: workflowPolicy.requiredStages,
        currentStage: 'principal',
        currentApproverRole: 'principal',
        approvalStage: 'principal',
        currentStepIndex: 0,
        status: 'Pending',
        approvalStatus: 'Pending Principal',
        attendanceVerification: payrollGate.verification,
        payrollGateFlags: payrollGate.flags,
        disbursementStatus: 'Not Started',
        accountingStatus: 'Not Posted',
        supportingDocuments: salary.supportingDocuments || salary.documents || [],
        history: [{ stepIndex: 0, stepRole: 'Requester', action: 'Submitted', actionBy: caller.uid, actionByName: actorName, timestamp: now, comments: 'Salary submitted for multi-level approval.' }],
        createdAt: now,
        updatedAt: now,
        version: 1,
      });
      transaction.update(salaryRef, {
        status: 'submitted', approvalRequestId: approvalId, approvalStatus: 'Pending Principal', updatedAt: now,
      });
      const auditRef = db.collection('workflow_audit_logs').doc();
      transaction.create(auditRef, { approvalId, sourceRecordId: salaryRef.id, sourceCollection: 'salaries', branchId, module: 'Salary', action: 'SUBMIT', actorUid: caller.uid, timestamp: now, amount });
    });
    return NextResponse.json({ success: true, approvalId });
  } catch (error: unknown) {
    const message = error instanceof Error ? (error instanceof Error ? error.message : String(error)) : 'Salary approval submission failed.';
    const forbidden = /different or unresolved institution/i.test(message);
    return NextResponse.json({ success: false, error: message }, { status: forbidden ? 403 : 400 });
  }
}
