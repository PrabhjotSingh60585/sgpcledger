import { NextRequest, NextResponse } from 'next/server';
import { v4 as uuidv4 } from 'uuid';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { mergeAdminBranches } from '@/lib/admin-branches-workflows';

export const dynamic = 'force-dynamic';

function isCentralOversightCaller(caller: Awaited<ReturnType<typeof getAdminRequestContext>>) {
  if (!caller) return false;
  return Boolean(
    caller.isSuperAdmin ||
      caller.isAdmin ||
      caller.isAuditor ||
      caller.isExecutive ||
      caller.isHeadOffice
  );
}

export async function GET(req: NextRequest) {
  try {
    const caller = await getAdminRequestContext(req);
    if (!caller) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (!isCentralOversightCaller(caller)) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database unavailable' }, { status: 500 });
    }

    const [branchesSnap, usersSnap, workflowsSnap, requestsSnap, submissionsSnap] = await Promise.all([
      db.collection('branches').get(),
      db.collection('users').get(),
      db.collection('workflow_definitions').get(),
      db.collection('approval_requests').get(),
      db.collection('workflow_submissions').get(),
    ]);

    const branchDocs = branchesSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const userDocs = usersSnap.docs.map((d) => ({ uid: d.id, id: d.id, ...d.data() }));
    const branches = mergeAdminBranches(branchDocs, userDocs);

    const workflowDefinitions = workflowsSnap.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    }));
    const approvalRequests = requestsSnap.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    }));
    const workflowSubmissions = submissionsSnap.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    }));

    return NextResponse.json(
      {
        success: true,
        branches,
        workflowDefinitions,
        approvalRequests,
        workflowSubmissions,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, error: (error instanceof Error ? error.message : String(error)) || 'Failed to load admin branches and workflows.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const caller = await getAdminRequestContext(req);
    if (!caller) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (caller.isSuperAdmin || caller.isDeveloper) {
      return NextResponse.json(
        { success: false, error: 'Developer / Super Admin cannot modify operational approval workflows.' },
        { status: 403 }
      );
    }
    if (!caller.isAdmin && !caller.isAuditor) {
      return NextResponse.json({ success: false, error: 'Admin clearance required.' }, { status: 403 });
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database unavailable' }, { status: 500 });
    }

    const body = await req.json();
    const action = String(body?.action || '').trim();

    if (action === 'create_workflow_definition') {
      const id = uuidv4();
      const payload = {
        ...(body.definition || {}),
        id,
        branchId: String(body?.definition?.branchId || 'central').trim() || 'central',
        createdAt: new Date().toISOString(),
        createdBy: caller.uid,
      };
      await db.collection('workflow_definitions').doc(id).set(payload);
      return NextResponse.json({ success: true, definition: payload });
    }

    if (action === 'update_workflow_definition') {
      const id = String(body?.id || '').trim();
      if (!id) {
        return NextResponse.json({ success: false, error: 'Workflow definition id required.' }, { status: 400 });
      }
      await db.collection('workflow_definitions').doc(id).set(
        {
          ...(body.updates || {}),
          updatedAt: new Date().toISOString(),
          updatedBy: caller.uid,
        },
        { merge: true }
      );
      return NextResponse.json({ success: true });
    }

    if (action === 'delete_workflow_definition') {
      const id = String(body?.id || '').trim();
      if (!id) {
        return NextResponse.json({ success: false, error: 'Workflow definition id required.' }, { status: 400 });
      }
      await db.collection('workflow_definitions').doc(id).delete();
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ success: false, error: 'Unsupported action.' }, { status: 400 });
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, error: (error instanceof Error ? error.message : String(error)) || 'Failed to update workflow definition.' },
      { status: 500 }
    );
  }
}
