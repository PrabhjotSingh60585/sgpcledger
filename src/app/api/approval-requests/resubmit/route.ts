import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getAdminRequestContext } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const caller = await getAdminRequestContext(request);
    if (!caller) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    const db = getAdminDb();
    if (!db) return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 503 });
    const { requestId, corrections = {} } = await request.json();
    if (!requestId) return NextResponse.json({ success: false, error: 'Request identifier is required.' }, { status: 400 });

    const ref = db.collection('approval_requests').doc(String(requestId));
    const now = new Date().toISOString();
    await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists) throw new Error('Approval request not found.');
      const data = snapshot.data() as any;
      if (data.status !== 'Sent Back') throw new Error('Only requests returned for correction can be resubmitted.');
      if (data.requestedBy !== caller.uid) throw new Error('Only the original requester can resubmit this request.');
      const sourceRef = data.module === 'Salary' && data.referenceId
        ? db.collection('salaries').doc(data.referenceId)
        : data.module === 'Expenditure' && data.branchId && data.referenceId
          ? db.collection('users').doc(data.branchId).collection('expenses').doc(data.referenceId)
          : data.module === 'Advance' && data.branchId && data.referenceId
            ? db.collection('users').doc(data.branchId).collection('advances').doc(data.referenceId)
            : data.module === 'Procurement' && data.referenceId
              ? db.collection('purchase_orders').doc(data.referenceId)
              : data.module === 'Budget' && data.referenceId
                ? db.collection('fiscal_budgets').doc(data.referenceId) : null;
      const sourceSnapshot = sourceRef ? await transaction.get(sourceRef) : null;
      const history = [...(data.history || []), {
        stepIndex: 0, stepRole: 'Requester', action: 'Resubmitted', actionBy: caller.uid,
        actionByName: caller.profile.displayName || caller.authEmail || 'Requester', timestamp: now,
        comments: 'Resubmitted after correction.',
      }];
      transaction.update(ref, {
        ...(typeof corrections?.referenceTitle === 'string' ? { referenceTitle: corrections.referenceTitle } : {}),
        id: data.id || requestId,
        branchId: data.branchId,
        requestedBy: data.requestedBy,
        module: data.module,
        referenceId: data.referenceId,
        amount: data.amount,
        currentStepIndex: 0,
        approvalStage: 'principal',
        currentStage: 'principal',
        currentApproverRole: 'principal',
        status: 'Pending',
        approvalStatus: 'Pending Principal',
        version: Number(data.version || 0) + 1,
        history,
        updatedAt: now,
      });
      if (sourceRef && sourceSnapshot?.exists) {
        transaction.update(sourceRef, {
          status: data.module === 'Salary' ? 'submitted' : data.module === 'Advance' ? 'IN_SUMMARY' : data.module === 'Budget' ? 'under_review' : data.module === 'Procurement' ? 'Submitted' : 'Pending',
          approvalRequestId: requestId,
          updatedAt: now,
        });
      }
    });
    return NextResponse.json({ success: true, requestId });
  } catch (error: unknown) {
    const message = error instanceof Error ? (error instanceof Error ? error.message : String(error)) : 'Could not resubmit request.';
    const forbidden = /original requester/i.test(message);
    return NextResponse.json({ success: false, error: message }, { status: forbidden ? 403 : 400 });
  }
}
