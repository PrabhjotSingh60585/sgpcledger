import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';
import { canPostAccountingEvent, validateAccountingSourceEvent } from '@/lib/accounting-integration';

export const dynamic = 'force-dynamic';

const jsonError = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

const CENTRAL_ROLES = ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director'];

/**
 * POST /api/accounting/replay
 * Replays an eligible unposted source event safely and idempotently.
 * Never creates a duplicate journal if the event is already posted.
 */
export async function POST(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return jsonError('Authentication required.', 401);
  if (!(await hasCompletedAccountingTwoFactor(request, principal))) {
    return jsonError('Two-factor verification required for replay actions.', 403);
  }

  const role = String(principal.role || '').toLowerCase();
  if (principal.isSuperAdmin || !CENTRAL_ROLES.includes(role)) {
    return jsonError('Only authorized central finance roles can replay accounting events.', 403);
  }

  const db = getAdminDb();
  if (!db) return jsonError('Database unavailable.', 503);

  let body: any;
  try {
    body = await request.json();
  } catch {
    return jsonError('Invalid JSON body.', 400);
  }

  const eventId = String(body.eventId || '').trim();
  const reason = String(body.reason || '').trim();

  if (!eventId) return jsonError('A valid eventId is required.', 400);
  if (reason.length < 5) return jsonError('An audit justification of at least 5 characters is required.', 400);

  const sourceRef = db.collection('accounting_source_events').doc(eventId);
  const journalRef = db.collection('accounting_journal_entries').doc(eventId);
  const auditRef = db.collection('audit_logs').doc();

  try {
    const replayResult = await db.runTransaction(async (transaction) => {
      const [sourceSnapshot, journalSnapshot] = await Promise.all([
        transaction.get(sourceRef),
        transaction.get(journalRef),
      ]);

      if (!sourceSnapshot.exists) {
        return { status: 404, payload: { success: false, error: 'Source event not found.' } };
      }

      const source = sourceSnapshot.data() || {};
      const branchId = String(source.branchId || '');

      if (!canPostAccountingEvent(principal, branchId)) {
        return { status: 403, payload: { success: false, error: 'Unauthorized for this branch.' } };
      }

      // 1. If already posted, return existing journal (strictly idempotent)
      if (journalSnapshot.exists) {
        const existing = journalSnapshot.data() || {};
        return {
          status: 200,
          payload: {
            success: true,
            alreadyPosted: true,
            message: 'Event is already posted. No duplicate journal created.',
            journalEntryId: journalRef.id,
            totalDebit: existing.totalDebit,
            totalCredit: existing.totalCredit,
          },
        };
      }

      // 2. Check period lock
      const periodSnap = await transaction.get(
        db.collection('accounting_periods').where('isLocked', '==', true)
      );
      const lockedPeriods = periodSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as any) }))
        .filter((p: any) => !p.branchId || p.branchId === 'all' || p.branchId === branchId);

      const validation = validateAccountingSourceEvent(source, { lockedPeriods });
      if (!validation.ok) {
        return {
          status: 422,
          payload: {
            success: false,
            error: `Replay validation blocked: ${validation.error}`,
          },
        };
      }

      const now = new Date().toISOString();
      const lines = source.lines || [];

      // 3. Post immutable journal entry
      transaction.set(journalRef, {
        id: journalRef.id,
        eventId,
        sourceModule: source.sourceModule,
        sourceRecordId: source.sourceRecordId,
        branchId: source.branchId,
        accountingDate: source.accountingDate,
        currency: source.currency || 'INR',
        narration: source.narration || 'Replayed accounting source event',
        totalDebit: validation.totalDebit,
        totalCredit: validation.totalCredit,
        lines,
        status: 'posted',
        postedAt: now,
        postedBy: String(principal.profile?.displayName || principal.authEmail || principal.uid),
        isReplay: true,
        replayReason: reason,
      });

      // 4. Update source event status
      transaction.update(sourceRef, {
        postingStatus: 'posted',
        journalEntryId: journalRef.id,
        exception: null,
        replayedAt: now,
        replayedBy: String(principal.profile?.displayName || principal.authEmail || principal.uid),
        updatedAt: now,
      });

      // 5. Audit record
      transaction.set(auditRef, {
        action: 'ACCOUNTING_EVENT_REPLAY',
        eventId,
        journalId: journalRef.id,
        actor: String(principal.profile?.displayName || principal.authEmail || principal.uid),
        role: principal.role,
        reason,
        timestamp: now,
      });

      return {
        status: 200,
        payload: {
          success: true,
          message: 'Source event replayed and posted to journal successfully.',
          journalEntryId: journalRef.id,
          totalDebit: validation.totalDebit,
          totalCredit: validation.totalCredit,
        },
      };
    });

    return NextResponse.json(replayResult.payload, { status: replayResult.status });
  } catch (err: unknown) {
    console.error('[Accounting Replay POST] Replay failed', err);
    return jsonError('Failed to execute replay transaction.', 500);
  }
}
