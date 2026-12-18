import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getApprovalPolicy, normalizeApprovalRole } from '@/lib/approval-policy';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const caller = await getAdminRequestContext(request);
    if (!caller) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    const db = getAdminDb();
    if (!db) return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 503 });

    const { requestId, action, comments = '' } = await request.json();
    if (!requestId || !['Approved', 'Rejected', 'Sent Back', 'Cancelled'].includes(action)) {
      return NextResponse.json({ success: false, error: 'Invalid approval action.' }, { status: 400 });
    }
    if (action !== 'Approved' && action !== 'Cancelled' && String(comments).trim().length < 5) {
      return NextResponse.json({ success: false, error: 'A reason of at least 5 characters is required.' }, { status: 400 });
    }

    const ref = db.collection('approval_requests').doc(String(requestId));
    const now = new Date().toISOString();
    let finalStatus = '';
    await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists) throw new Error('Approval request not found.');
      const data = snapshot.data() as any;
      const role = normalizeApprovalRole(String(caller.canonicalRole || caller.profile.role || ''));
      const stage = String(data.approvalStage || 'principal').toLowerCase();
      if (action === 'Cancelled') {
        if (data.requestedBy !== caller.uid || stage !== 'principal' || Number(data.currentStepIndex || 0) !== 0) {
          throw new Error('Only the requester can cancel a request before its first review.');
        }
        const cancellationSource = data.module === 'Salary' && data.referenceId
          ? db.collection('salaries').doc(data.referenceId)
          : data.module === 'Advance' && data.branchId && data.referenceId
            ? db.collection('users').doc(data.branchId).collection('advances').doc(data.referenceId) : null;
        const sourceSnapshot = cancellationSource ? await transaction.get(cancellationSource) : null;
        finalStatus = 'Cancelled';
        transaction.update(ref, {
          status: 'Cancelled', approvalStage: 'cancelled', currentStage: 'cancelled',
          approvalStatus: 'Cancelled', version: Number(data.version || 0) + 1, updatedAt: now,
          history: [...(data.history || []), {
            stepIndex: 0, stepRole: 'Requester', action: 'Cancelled', actionBy: caller.uid,
            actionByName: caller.profile.displayName || caller.authEmail || 'Requester',
            timestamp: now, comments: String(comments || 'Cancelled by requester.'),
          }],
        });
        if (cancellationSource && sourceSnapshot?.exists) {
          transaction.update(cancellationSource, { status: data.module === 'Salary' ? 'draft' : 'Draft', approvalStatus: 'Cancelled', updatedAt: now });
        }
        return;
      }
      if (data.requestedBy && data.requestedBy === caller.uid) throw new Error('Self-approval is prohibited.');
      if (role === 'developer' || role === 'super_admin' || role === 'superadmin' || role === 'assistant_director' || role === 'head_office') {
        throw new Error('This account does not have operational financial sanction authority.');
      }
      const expectedRole = stage === 'principal' ? 'principal' : stage === 'admin' || stage === 'auditor' ? 'auditor' : stage === 'secretary_education' ? 'secretary_education' : '';
      if (!expectedRole) throw new Error('This request is already complete or has no active approval stage.');
      if (role !== expectedRole) throw new Error(`This request is awaiting ${expectedRole.replace(/_/g, ' ')} approval.`);
      if (expectedRole === 'principal') {
        const branchId = caller.profile.branchId || caller.profile.branchCode;
        if (!branchId || branchId !== data.branchId) throw new Error('Principal can only review requests for their assigned institution.');
      }

      const actorName = caller.profile.displayName || caller.profile.name || caller.authEmail || 'Approver';
      const history = [...(data.history || []), {
        stepIndex: data.currentStepIndex || 0,
        stepRole: expectedRole === 'auditor' ? 'Auditor' : expectedRole.replace(/_/g, ' ').replace(/\b\w/g, (s: string) => s.toUpperCase()),
        action, actionBy: caller.uid, actionByName: actorName, timestamp: now, comments: String(comments || ''),
      }];
      let nextStage = stage;
      finalStatus = action === 'Rejected' ? 'Rejected' : action === 'Sent Back' ? 'Sent Back' : 'Pending';
      const update: Record<string, any> = { history, status: finalStatus, updatedAt: now, version: Number(data.version || 0) + 1 };
      if (action === 'Rejected') nextStage = 'rejected';
      else if (action === 'Sent Back') nextStage = stage === 'secretary_education' ? 'admin' : stage === 'admin' || stage === 'auditor' ? 'principal' : 'principal';
      else if (stage === 'principal') {
        nextStage = 'admin';
        update.principalApprovedBy = caller.uid;
        update.principalApprovedByName = actorName;
        update.principalApprovedAt = now;
        update.currentStepIndex = Number(data.currentStepIndex || 0) + 1;
      } else if (stage === 'admin' || stage === 'auditor') {
        const secretaryRequired = getApprovalPolicy(data.module, Number(data.amount) || 0).requiredStages.includes('secretary_education');
        nextStage = secretaryRequired ? 'secretary_education' : 'complete';
        update.adminApprovedBy = caller.uid;
        update.adminApprovedByName = actorName;
        update.adminApprovedAt = now;
        update.currentStepIndex = Number(data.currentStepIndex || 0) + 1;
        if (!secretaryRequired) {
          finalStatus = 'Approved';
          update.status = finalStatus;
          update.finalApprovedBy = caller.uid;
          update.finalApprovedByName = actorName;
          update.finalApprovedAt = now;
        }
      } else {
        nextStage = 'complete';
        finalStatus = 'Approved';
        update.status = finalStatus;
        update.finalApprovedBy = caller.uid;
        update.finalApprovedByName = actorName;
        update.finalApprovedAt = now;
        update.currentStepIndex = Number(data.currentStepIndex || 0) + 1;
      }
      if (action === 'Sent Back') update.currentStepIndex = Math.max(0, Number(data.currentStepIndex || 0) - 1);
      update.approvalStage = nextStage;
      update.currentStage = nextStage;
      update.approvalStatus = finalStatus === 'Approved' ? 'Finally Approved' : finalStatus;

      const sourceRef = data.branchId && data.referenceId
        ? data.module === 'Expenditure' || data.module === 'Advance'
          ? db.collection('users').doc(data.branchId).collection(data.module === 'Expenditure' ? 'expenses' : 'advances').doc(data.referenceId)
          : data.module === 'Procurement' ? db.collection('purchase_orders').doc(data.referenceId)
            : data.module === 'Salary' ? db.collection('salaries').doc(data.referenceId)
              : data.module === 'Budget' ? db.collection('fiscal_budgets').doc(data.referenceId)
                : data.module === 'Grant' && data.branchId ? db.collection('users').doc(data.branchId).collection('purchase_permissions').doc(data.referenceId) : null
        : null;
      const sourceSnapshot = sourceRef ? await transaction.get(sourceRef) : null;
      let employeeRef: FirebaseFirestore.DocumentReference | null = null;
      let employeeSnapshot: FirebaseFirestore.DocumentSnapshot | null = null;
      const employeeUpdates: Record<string, any> = {};
      const salaryUpdates: Record<string, any> = {};
      let leaveLedgerRef: FirebaseFirestore.DocumentReference | null = null;
      let leaveLedgerEntry: Record<string, any> | null = null;
      if (data.module === 'Salary' && sourceSnapshot?.exists && action === 'Approved' && finalStatus === 'Approved') {
        const salary = sourceSnapshot.data() as any;
        if (salary.branchId !== data.branchId) throw new Error('Salary institution mismatch.');
        if (['approved', 'disbursed'].includes(String(salary.status))) throw new Error('Salary already finalized.');
        if (salary.employeeId) {
          employeeRef = db.collection('employees').doc(String(salary.employeeId));
          employeeSnapshot = await transaction.get(employeeRef);
          if (employeeSnapshot.exists) {
            const employee = employeeSnapshot.data() as any;
            if (employee.branchId !== salary.branchId) throw new Error('Employee institution mismatch.');
            const clTaken = Number(salary.cl || 0);
            const mlTaken = Number(salary.ml || 0);
            if (![clTaken, mlTaken].every(v => Number.isFinite(v) && v >= 0)) throw new Error('Invalid salary leave totals.');
            leaveLedgerRef = sourceRef!.collection('leave_reconciliation').doc('final_approval');
            const previous = await transaction.get(leaveLedgerRef);
            if (previous.exists) throw new Error('Leave reconciliation already recorded; use controlled adjustment.');
            leaveLedgerEntry = { branchId: salary.branchId, employeeId: salary.employeeId, salaryId: sourceRef!.id, month: salary.month, year: salary.year, cl: clTaken, ml: mlTaken, lwp: Number(salary.lwp || 0), approvalRequestId: requestId, approvedBy: caller.uid, approvedAt: now };
            if (clTaken > 0 || mlTaken > 0) {
              const usedCL = (Number(employee.usedCL) || 0) + clTaken;
              const usedML = (Number(employee.usedML) || 0) + mlTaken;
              employeeUpdates.usedCL = usedCL;
              employeeUpdates.usedML = usedML;
              employeeUpdates.remainingCL = Math.max(0, (employee.allowedCL ?? 12) + (employee.carriedForwardLeaves ?? 0) - usedCL);
              employeeUpdates.remainingML = Math.max(0, (employee.allowedML ?? 10) - usedML);
            }
            const adjustment = salary.salaryAdjustment;
            const changeAmount = Number(adjustment?.amount) || 0;
            const changePercentage = Number(adjustment?.percentage) || 0;
            if (adjustment && (changeAmount !== 0 || changePercentage !== 0)) {
              const effectiveDate = new Date(Number(salary.year), Number(salary.month) - 1, 1).toISOString();
              const remarks = `Automated from Salary Hub (${salary.month}/${salary.year})`;
              const increments = employee.increments || [];
              const alreadyRecorded = increments.some((increment: any) => increment.remarks === remarks && increment.effectiveDate === effectiveDate);
              if (!salary.salaryIncrementAppliedAt && !alreadyRecorded) {
                const previousAmount = Number(employee.amount) || Number(salary.baseAmount) || 0;
                const direction = adjustment.type === 'decrease' ? -1 : 1;
                const calculated = previousAmount + direction * (changeAmount + previousAmount * changePercentage / 100);
                const newAmount = salary.salaryAdjustmentNewBaseAmount != null && Number.isFinite(Number(salary.salaryAdjustmentNewBaseAmount))
                  ? Number(salary.salaryAdjustmentNewBaseAmount) : Math.round(calculated);
                const extraBenefits = employee.extraBenefits || [];
                const extraBenefitsTotal = extraBenefits.reduce((sum: number, benefit: any) => sum + (Number(benefit.amount) || 0), 0);
                employeeUpdates.amount = newAmount;
                employeeUpdates.increments = [...increments, {
                  id: `salary-${salary.id}`, date: now, previousAmount, newAmount, type: adjustment.type,
                  changeType: changeAmount > 0 ? 'fixed' : 'percentage',
                  changeValue: changeAmount > 0 ? changeAmount : changePercentage,
                  effectiveDate, remarks, extraBenefits, extraBenefitsTotal, newGrossAmount: newAmount + extraBenefitsTotal,
                }];
              }
              salaryUpdates.salaryIncrementAppliedAt = now;
            }
          }
        }
      }
      if (leaveLedgerRef && leaveLedgerEntry) transaction.create(leaveLedgerRef, leaveLedgerEntry);
      transaction.update(ref, update);
      if (sourceRef && sourceSnapshot?.exists) {
        const sourceStatus = data.module === 'Salary'
          ? action === 'Rejected' ? 'rejected' : action === 'Sent Back' ? 'draft' : finalStatus === 'Approved' ? 'approved' : 'review'
          : data.module === 'Advance'
            ? action === 'Rejected' ? 'Rejected' : action === 'Sent Back' ? 'Draft' : finalStatus === 'Approved' ? 'Approved' : 'IN_SUMMARY'
            : data.module === 'Budget'
              ? action === 'Rejected' ? 'rejected' : action === 'Sent Back' ? 'draft' : finalStatus === 'Approved' ? 'approved' : 'under_review'
              : action === 'Rejected' ? 'Rejected' : action === 'Sent Back' ? 'Draft' : finalStatus === 'Approved' ? 'Approved' : 'Pending';
        transaction.update(sourceRef, {
          ...salaryUpdates,
          status: sourceStatus,
          updatedAt: now,
          ...(data.module === 'Salary' && finalStatus === 'Approved' ? { approvedAt: now, approvedBy: caller.uid } : {}),
        });
      }
      if (employeeRef && employeeSnapshot?.exists && Object.keys(employeeUpdates).length) transaction.update(employeeRef, employeeUpdates);
    });
    return NextResponse.json({ success: true, requestId, status: finalStatus });
  } catch (error: unknown) {
    const message = error instanceof Error ? (error instanceof Error ? error.message : String(error)) : 'Approval action failed.';
    const forbidden = /prohibited|authority|awaiting|assigned institution|requester can cancel/i.test(message);
    return NextResponse.json({ success: false, error: message }, { status: forbidden ? 403 : 400 });
  }
}
