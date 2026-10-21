import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getAdminRequestContext } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

type Decision = 'Approved' | 'Rejected' | 'Sent Back';
const isBranchRole = (role: unknown) => ['branch', 'branch_manager'].includes(String(role || '').toLowerCase());

async function resolveBranchIdentifiers(db: FirebaseFirestore.Firestore, branchId: string) {
  const identifiers = new Set<string>([branchId]);
  const users = db.collection('users');
  const direct = await users.doc(branchId).get();
  if (direct.exists) {
    const profile = direct.data() || {};
    [direct.id, profile.uid, profile.branchId, profile.branchCode, profile.email]
      .forEach((value) => { if (typeof value === 'string' && value.trim()) identifiers.add(value.trim()); });
  }
  const matches = await Promise.all([
    users.where('branchId', '==', branchId).limit(10).get(),
    users.where('branchCode', '==', branchId).limit(10).get(),
    users.where('email', '==', branchId).limit(10).get(),
  ]);
  matches.forEach((snapshot) => snapshot.docs.forEach((doc) => {
    const profile = doc.data();
    [doc.id, profile.uid, profile.branchId, profile.branchCode, profile.email]
      .forEach((value) => { if (typeof value === 'string' && value.trim()) identifiers.add(value.trim()); });
  }));
  return Array.from(identifiers);
}

async function adminCanAccessBranch(db: FirebaseFirestore.Firestore, requester: Awaited<ReturnType<typeof getAdminRequestContext>>, branchId: string) {
  if (!requester?.isAdmin || requester.isSuperAdmin) return false;
  const governed = (requester.profile.governedBranchIds || []).map((value: string) => String(value));
  if (governed.includes(branchId)) return true;

  const users = db.collection('users');
  const direct = await users.doc(branchId).get();
  if (direct.exists) {
    const profile = direct.data() || {};
    const identifiers = [branchId, profile.uid, profile.branchId, profile.branchCode, profile.email].map((value) => String(value || ''));
    if (isBranchRole(profile.role) && (
      profile.adminId === requester.uid ||
      profile.createdBy === requester.uid ||
      identifiers.some((identifier) => governed.includes(identifier))
    )) return true;
  }

  const matches = await Promise.all([
    users.where('branchId', '==', branchId).limit(10).get(),
    users.where('branchCode', '==', branchId).limit(10).get(),
    users.where('email', '==', branchId).limit(10).get(),
  ]);
  return matches.some((snapshot) => snapshot.docs.some((doc) => {
    const profile = doc.data();
    return isBranchRole(profile.role) &&
      (profile.adminId === requester.uid || profile.createdBy === requester.uid ||
       governed.includes(doc.id) || governed.includes(String(profile.branchId || '')) ||
       governed.includes(String(profile.branchCode || '')));
  }));
}

export async function POST(req: Request) {
  const requester = await getAdminRequestContext(req);
  if (!requester) {
    return NextResponse.json({ success: false, error: 'Administrator authentication required.' }, { status: 401 });
  }
  if (!requester.isAdmin || requester.isSuperAdmin) {
    return NextResponse.json({ success: false, error: 'Only an operational Admin can decide branch approval requests.' }, { status: 403 });
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database connection unavailable.' }, { status: 500 });
  }

  try {
    const body = await req.json();
    const requestId = typeof body.requestId === 'string' ? body.requestId.trim() : '';
    const action = body.action as Decision;
    const comments = typeof body.comments === 'string' ? body.comments.trim().slice(0, 1000) : '';

    if (!requestId || !['Approved', 'Rejected', 'Sent Back'].includes(action)) {
      return NextResponse.json({ success: false, error: 'A valid request ID and decision are required.' }, { status: 400 });
    }

    const requestRef = db.collection('approval_requests').doc(requestId);
    const requestSnapshot = await requestRef.get();
    if (!requestSnapshot.exists) {
      return NextResponse.json({ success: false, error: 'Approval request not found.' }, { status: 404 });
    }

    const requestData = requestSnapshot.data() as Record<string, any>;
    if (!requestData.branchId || !(await adminCanAccessBranch(db, requester, String(requestData.branchId)))) {
      return NextResponse.json({ success: false, error: 'This request is outside your authorized branch scope.' }, { status: 403 });
    }
    if (requestData.status !== 'Pending') {
      return NextResponse.json({ success: false, error: 'Only pending requests can be decided.' }, { status: 409 });
    }

    const branchIdentifiers = await resolveBranchIdentifiers(db, String(requestData.branchId));
    const workflowSnapshot = await db.collection('workflow_definitions')
      .where('module', '==', requestData.module)
      .where('isActive', '==', true)
      .get();
    const workflowDoc = workflowSnapshot.docs.find((doc) =>
      branchIdentifiers.includes(String(doc.data().branchId || ''))
    );
    const workflow = workflowDoc?.data() || null;
    if (!workflow || !Array.isArray(workflow.steps) || workflow.steps.length === 0) {
      return NextResponse.json({ success: false, error: 'No active approval policy is configured for this branch and module. Configure the workflow before deciding this request.' }, { status: 409 });
    }

    const stepIndex = Number(requestData.currentStepIndex || 0);
    const currentStep = workflow.steps[stepIndex];
    if (!currentStep) {
      return NextResponse.json({ success: false, error: 'The request step does not match its active workflow. Review the approval policy before continuing.' }, { status: 409 });
    }
    const expectedRole = String(currentStep.role || '').toLowerCase();
    const adminStep = /\\b(admin|administrator|central|finance|approver|directorate|executive|secretary)\\b/.test(expectedRole) && !/\\b(not|non|without|except)\\s+(admin|administrator|central|finance|approver)\\b/.test(expectedRole);
    const explicitlyAssigned = currentStep.assignedUserId === requester.uid;
    if (!adminStep && !explicitlyAssigned) {
      return NextResponse.json({ success: false, error: 'The current workflow step is not assigned to Admin. The request cannot skip its configured approver.' }, { status: 403 });
    }

    const now = new Date().toISOString();
    const auditRef = db.collection('audit_logs').doc();
    const result = await db.runTransaction(async (transaction) => {
      const latestSnapshot = await transaction.get(requestRef);
      if (!latestSnapshot.exists) throw new Error('REQUEST_NOT_FOUND');
      const latest = latestSnapshot.data() as Record<string, any>;
      if (latest.status !== 'Pending' || Number(latest.currentStepIndex || 0) !== stepIndex) {
        throw new Error('REQUEST_CHANGED');
      }

      const history = Array.isArray(latest.history) ? latest.history : [];
      const nextHistory = [...history, {
        stepIndex,
        stepRole: String(currentStep.role || 'Admin Approver'),
        action,
        actionBy: requester.uid,
        actionByName: requester.profile.displayName || requester.profile.name || requester.authEmail || 'Admin',
        timestamp: now,
        comments,
      }];

      let update: Record<string, any>;
      if (action === 'Rejected') {
        update = { status: 'Rejected', history: nextHistory, updatedAt: now };
      } else if (action === 'Sent Back') {
        update = {
          status: 'Sent Back',
          currentStepIndex: Math.max(0, stepIndex - 1),
          history: nextHistory,
          updatedAt: now,
        };
      } else {
        const nextStep = stepIndex + 1;
        const isFinal = nextStep >= workflow.steps.length;
        update = {
          currentStepIndex: nextStep,
          status: isFinal ? 'Approved' : 'Pending',
          history: nextHistory,
          updatedAt: now,
        };
      }

      transaction.update(requestRef, update);
      transaction.set(auditRef, {
        id: auditRef.id,
        timestamp: now,
        action: 'APPROVAL_DECISION',
        userId: requester.uid,
        performedBy: requester.uid,
        performerEmail: requester.authEmail || requester.profile.email || '',
        performerRole: 'admin',
        adminId: requester.uid,
        branchId: requestData.branchId,
        resource: 'approval_requests',
        resourceId: requestId,
        success: true,
        details: { decision: action, module: requestData.module, referenceId: requestData.referenceId, comments },
      });
      return { status: update.status, currentStepIndex: update.currentStepIndex ?? stepIndex };
    });

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message === 'REQUEST_NOT_FOUND') {
      return NextResponse.json({ success: false, error: 'Approval request not found.' }, { status: 404 });
    }
    if (message === 'REQUEST_CHANGED') {
      return NextResponse.json({ success: false, error: 'This request changed while you were reviewing it. Refresh the queue and try again.' }, { status: 409 });
    }
    console.error('[Admin Approval Action] Failed to record decision:', error);
    return NextResponse.json({ success: false, error: 'Could not save the approval decision. Please refresh and retry.' }, { status: 500 });
  }
}
