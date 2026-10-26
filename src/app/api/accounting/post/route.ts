import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { canPostAccountingEvent, validateAccountingSourceEvent } from '@/lib/accounting-integration';

export const dynamic = 'force-dynamic';

const jsonError = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

/**
 * Posts an already-approved accounting source event exactly once.
 * Business modules must first create the source event only after verifying
 * their own approval/payment evidence. This endpoint never accepts journal
 * lines from the browser; it loads the immutable server-side event by ID.
 */
export async function POST(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return jsonError('Authentication required.', 401);

  const db = getAdminDb();
  if (!db) return jsonError('Accounting database is unavailable.', 503);

  let body: { eventId?: string };
  try {
    body = await request.json();
  } catch {
    return jsonError('Request body must be valid JSON.', 400);
  }

  const eventId = String(body.eventId || '').trim();
  if (!eventId || eventId.length > 180 || eventId.includes('/')) {
    return jsonError('A valid accounting source event ID is required.', 400);
  }

  const sourceRef = db.collection('accounting_source_events').doc(eventId);
  const journalRef = db.collection('accounting_journal_entries').doc(eventId);
  const auditRef = db.collection('audit_logs').doc();

  try {
    const result = await db.runTransaction(async (transaction) => {
      const [sourceSnapshot, journalSnapshot] = await Promise.all([
        transaction.get(sourceRef),
        transaction.get(journalRef),
      ]);

      if (!sourceSnapshot.exists) {
        return { status: 404, payload: { success: false, error: 'Approved accounting source event was not found.' } };
      }

      const source = sourceSnapshot.data() || {};
      const branchId = String(source.branchId || '');

      // Authorize branch access before returning even idempotent status. Otherwise
      // an authenticated user who guesses an event ID could probe another branch.
      if (!canPostAccountingEvent(principal, branchId)) {
        return { status: 403, payload: { success: false, error: 'You cannot post accounting entries for this branch.' } };
      }

      if (journalSnapshot.exists) {
        const existing = journalSnapshot.data() || {};
        // A journal must remain tied to the source branch; inconsistent legacy
        // records require audit reconciliation rather than exposing their totals.
        if (String(existing.branchId || '') !== branchId) {
          return { status: 409, payload: { success: false, error: 'Journal/source branch mismatch. Audit reconciliation is required.' } };
        }
        return {
          status: 200,
          payload: { success: true, alreadyPosted: true, journalEntryId: journalRef.id, sourceEventId: eventId, totalDebit: existing.totalDebit, totalCredit: existing.totalCredit },
        };
      }

      const validation = validateAccountingSourceEvent(source);
      if (!validation.ok) {
        return { status: 422, payload: { success: false, error: validation.error } };
      }

      if (source.postingStatus === 'posted') {
        return { status: 409, payload: { success: false, error: 'Source event is marked posted but its journal entry is missing. Audit reconciliation is required.' } };
      }

      const now = new Date().toISOString();
      const lines = source.lines.map((line: any, index: number) => ({
        lineNo: index + 1,
        accountId: String(line.accountId).trim(),
        debit: Number(Number(line.debit).toFixed(2)),
        credit: Number(Number(line.credit).toFixed(2)),
        narration: typeof line.narration === 'string' ? line.narration.slice(0, 500) : '',
      }));

      transaction.create(journalRef, {
        id: journalRef.id,
        eventId,
        sourceModule: source.sourceModule,
        sourceRecordId: source.sourceRecordId,
        accountingDate: source.accountingDate,
        branchId,
        currency: source.currency || 'INR',
        narration: String(source.narration || '').slice(0, 1000),
        lines,
        totalDebit: validation.totalDebit,
        totalCredit: validation.totalCredit,
        status: 'posted',
        postedBy: principal.uid,
        postedRole: principal.role,
        postedAt: now,
        createdAt: now,
        idempotencyKey: eventId,
      });
      transaction.update(sourceRef, {
        postingStatus: 'posted',
        journalEntryId: journalRef.id,
        postedAt: now,
        postedBy: principal.uid,
      });
      transaction.create(auditRef, {
        action: 'ACCOUNTING_EVENT_POSTED',
        module: source.sourceModule,
        recordId: source.sourceRecordId,
        accountingEventId: eventId,
        journalEntryId: journalRef.id,
        branchId,
        actorUid: principal.uid,
        actorRole: principal.role,
        createdAt: now,
      });

      return {
        status: 200,
        payload: { success: true, alreadyPosted: false, journalEntryId: journalRef.id, sourceEventId: eventId, totalDebit: validation.totalDebit, totalCredit: validation.totalCredit },
      };
    });

    return NextResponse.json(result.payload, {
      status: result.status,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error('[Accounting post] Failed to post event', error);
    return jsonError('Unable to post accounting event. No success was reported; check the audit log before retrying.', 500);
  }
}
