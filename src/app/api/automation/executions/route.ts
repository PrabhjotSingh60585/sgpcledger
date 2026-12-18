import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';
import { FieldValue } from 'firebase-admin/firestore';
import {
  buildAutomationDedupeKey,
  createCanonicalAutomationEvent,
  type AutomationExecutionStatus,
} from '@/lib/automation/automation-studio-v5';

export const dynamic = 'force-dynamic';

const CENTRAL_ROLES = new Set(['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director']);
const BRANCH_ROLES = new Set(['branch', 'branch_manager', 'principal']);

function error(message: string, status: number) {
  return NextResponse.json({ success: false, error: message }, { status });
}

export async function GET(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return error('Authentication required.', 401);

  const role = String(principal.role || '').toLowerCase();
  if (!CENTRAL_ROLES.has(role) && !BRANCH_ROLES.has(role)) {
    return error('Unauthorized to view automation history.', 403);
  }

  const db = getAdminDb();
  if (!db) return error('Database unavailable.', 503);

  const { searchParams } = new URL(request.url);
  const requestedBranch = searchParams.get('branchId') || '';
  const branchId = BRANCH_ROLES.has(role)
    ? String(principal.branchId || principal.profile?.branchId || '')
    : requestedBranch;
  if (BRANCH_ROLES.has(role) && !branchId) return error('Branch context is required.', 400);

  try {
    let query: FirebaseFirestore.Query = db.collection('automation_events');
    if (branchId && branchId !== 'all') query = query.where('branchId', '==', branchId);

    const snapshot = await query.limit(100).get();
    const events = await Promise.all(snapshot.docs.map(async (eventDoc) => {
      const event = eventDoc.data();
      const executions = await eventDoc.ref.collection('executions').limit(20).get();
      const executionRows = executions.docs
        .map((executionDoc) => ({ id: executionDoc.id, ...executionDoc.data() }))
        .sort((a: any, b: any) => String(b.startedAt || '').localeCompare(String(a.startedAt || '')));
      return {
        id: eventDoc.id,
        ...event,
        executions: executionRows,
      };
    }));

    events.sort((a: any, b: any) => String(b.occurredAt || '').localeCompare(String(a.occurredAt || '')));
    return NextResponse.json({ success: true, events }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err: unknown) {
    console.error('[Automation Executions GET]', err);
    return error('Unable to load automation execution history.', 500);
  }
}

export async function POST(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return error('Authentication required.', 401);

  const role = String(principal.role || '').toLowerCase();
  if (!principal.isSuperAdmin && !CENTRAL_ROLES.has(role) && !BRANCH_ROLES.has(role)) {
    return error('Unauthorized to record automation execution.', 403);
  }
  if (!(await hasCompletedAccountingTwoFactor(request, principal))) {
    return error('Two-factor verification required for automation execution.', 403);
  }

  const db = getAdminDb();
  if (!db) return error('Database unavailable.', 503);

  let body: any;
  try {
    body = await request.json();
  } catch {
    return error('Invalid JSON body.', 400);
  }

  const action = String(body.action || '').trim();
  if (action !== 'record_event' && action !== 'retry_execution' && action !== 'set_execution_status') {
    return error(`Unknown action '${action}'.`, 400);
  }

  if (action === 'retry_execution' || action === 'set_execution_status') {
    const eventId = String(body.eventId || '').trim();
    const executionId = String(body.executionId || body.dedupeKey || '').trim();
    if (!eventId || !executionId) return error('eventId and executionId are required.', 400);

    const eventRef = db.collection('automation_events').doc(eventId);
    const eventSnap = await eventRef.get();
    if (!eventSnap.exists) return error('Automation event not found.', 404);
    const event = eventSnap.data() as any;
    const eventBranch = String(event?.branchId || '').trim();
    if (BRANCH_ROLES.has(role) && eventBranch !== String(principal.branchId || principal.profile?.branchId || '')) {
      return error('Branch users cannot retry events outside their branch.', 403);
    }

    const attemptRef = eventRef.collection('executions').doc(executionId);
    const result = await db.runTransaction(async (tx) => {
      const attemptSnap = await tx.get(attemptRef);
      if (!attemptSnap.exists) return { status: 404, error: 'Automation execution not found.' };
      const attempt = attemptSnap.data() as any;

      if (action === 'set_execution_status') {
        const nextStatus = String(body.status || '').trim();
        const allowed = new Set(['pending', 'running', 'succeeded', 'failed', 'skipped', 'duplicate']);
        if (!allowed.has(nextStatus)) return { status: 400, error: 'Invalid automation execution status.' };
        tx.set(attemptRef, {
          status: nextStatus,
          reason: body.reason ? String(body.reason).slice(0, 500) : attempt.reason,
          ...(nextStatus === 'pending' || nextStatus === 'running'
            ? {}
            : { completedAt: new Date().toISOString() }),
          updatedAt: new Date().toISOString(),
          updatedByUid: principal.uid,
          updatedByRole: role,
        }, { merge: true });
        return { status: 200, result: { retry: false, executionStatus: nextStatus } };
      }

      const retryCount = Number(attempt.retryCount || 0);
      if (retryCount >= 3) return { status: 409, error: 'Maximum retry count reached. Manual recovery is required.' };
      if (!['failed', 'skipped'].includes(String(attempt.status || ''))) {
        return { status: 409, error: 'Only failed or skipped executions can be retried.' };
      }
      if (event.verificationState !== 'verified') {
        return { status: 409, error: 'Source event is not verified.' };
      }
      if (Number(event.sourceRevision) < Number(event.latestAuthoritativeRevision)) {
        return { status: 409, error: 'Stale source revision cannot be retried.' };
      }

      tx.set(attemptRef, {
        status: 'pending',
        mode: attempt.mode || 'notification',
        retryCount: retryCount + 1,
        reason: 'Manual retry requested.',
        startedAt: new Date().toISOString(),
        completedAt: FieldValue.delete(),
        updatedAt: new Date().toISOString(),
        retryRequestedByUid: principal.uid,
        retryRequestedByRole: role,
      }, { merge: true });
      return { status: 200, result: { retry: true, executionStatus: 'pending', retryCount: retryCount + 1 } };
    });

    if (result.status !== 200) return error(result.error || 'Retry failed.', result.status);
    return NextResponse.json({ success: true, ...result.result });
  }

  const requestedBranch = String(body.branchId || principal.branchId || principal.profile?.branchId || '').trim();
  if (!requestedBranch) return error('Branch context is required.', 400);
  if (BRANCH_ROLES.has(role) && requestedBranch !== String(principal.branchId || principal.profile?.branchId || '')) {
    return error('Branch users cannot record events outside their branch.', 403);
  }

  try {
    const event = createCanonicalAutomationEvent({
      eventId: body.eventId,
      eventType: body.eventType,
      branchId: requestedBranch,
      sourceModule: body.sourceModule,
      sourceRecordId: body.sourceRecordId,
      sourceRevision: Number(body.sourceRevision),
      latestAuthoritativeRevision:
        body.latestAuthoritativeRevision === undefined
          ? Number(body.sourceRevision)
          : Number(body.latestAuthoritativeRevision),
      verificationState:
        body.verificationState === 'verified' ? 'verified'
          : body.verificationState === 'unverified' ? 'unverified'
            : 'missing',
      occurredAt: body.occurredAt,
    });

    const ruleId = String(body.ruleId || '').trim();
    const ruleVersion = Number(body.ruleVersion || 1);
    if (!ruleId || !Number.isInteger(ruleVersion) || ruleVersion < 1) {
      return error('ruleId and positive integer ruleVersion are required.', 400);
    }

    const dedupeKey = buildAutomationDedupeKey({
      eventId: event.eventId,
      ruleId,
      ruleVersion,
    });

    const result = await db.runTransaction(async (tx) => {
      const eventRef = db.collection('automation_events').doc(event.eventId);
      const attemptRef = eventRef.collection('executions').doc(dedupeKey);
      const [eventSnap, attemptSnap] = await Promise.all([tx.get(eventRef), tx.get(attemptRef)]);

      if (attemptSnap.exists) {
        return { recorded: false, status: 'duplicate' as AutomationExecutionStatus, dedupeKey };
      }

      tx.set(eventRef, {
        ...event,
        createdAt: eventSnap.exists ? eventSnap.data()?.createdAt : event.occurredAt,
        updatedAt: new Date().toISOString(),
      }, { merge: true });

      const status: AutomationExecutionStatus = event.verificationState !== 'verified'
        ? 'skipped'
        : event.sourceRevision < event.latestAuthoritativeRevision
          ? 'skipped'
          : String(body.ruleEnabled) === 'false'
            ? 'skipped'
            : 'pending';

      const reason = status === 'skipped'
        ? event.verificationState !== 'verified'
          ? 'Source event is not verified.'
          : event.sourceRevision < event.latestAuthoritativeRevision
            ? 'Stale revision ignored.'
            : 'Rule is disabled.'
        : undefined;

      tx.set(attemptRef, {
        executionId: dedupeKey,
        eventId: event.eventId,
        ruleId,
        ruleVersion,
        branchId: event.branchId,
        status,
        mode: status === 'pending' ? (body.consequentialFinanceOrApproval ? 'draft_suggestion' : 'notification') : 'skipped',
        dedupeKey,
        retryCount: 0,
        startedAt: new Date().toISOString(),
        ...(reason ? { reason, completedAt: new Date().toISOString() } : {}),
        recordedByUid: principal.uid,
        recordedByRole: role,
      });

      return { recorded: true, status, dedupeKey };
    });

    return NextResponse.json({ success: true, ...result });
  } catch (err: unknown) {
    console.error('[Automation Executions POST]', err);
    return error((err instanceof Error ? err.message : String(err)) || 'Unable to record automation execution.', 400);
  }
}
