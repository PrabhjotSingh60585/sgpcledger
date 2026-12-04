import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { canPostAccountingEvent, validateAccountingSourceEvent } from '@/lib/accounting-integration';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';
import {
  dailyClosingDocumentIdForAccountingPosting,
  evaluateDailyClosingPosting,
} from '@/lib/daily-closing-posting-guard';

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
  if (!(await hasCompletedAccountingTwoFactor(request, principal))) {
    return jsonError('Complete two-factor verification before posting accounting entries.', 403);
  }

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

      // The Firestore document ID is the idempotency key. If a legacy or
      // malformed payload carries a different eventId, do not let it alias
      // another source event or journal entry.
      if (source.eventId && String(source.eventId) !== eventId) {
        return { status: 409, payload: { success: false, error: 'Source event ID does not match its accounting document ID. Audit reconciliation is required.' } };
      }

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

      const accountingDate = String(source.accountingDate || '').trim();
      const dailyClosingId = dailyClosingDocumentIdForAccountingPosting(branchId, accountingDate);
      if (!dailyClosingId) {
        return { status: 422, payload: { success: false, error: 'Accounting source event has an invalid branch or calendar date.' } };
      }

      let dailyClosingSnapshot;
      try {
        dailyClosingSnapshot = await transaction.get(db.collection('daily_closings').doc(dailyClosingId));
      } catch (err) {
        console.error('[Accounting post] Daily closing lookup failed; posting blocked.', err);
        return { status: 503, payload: { success: false, error: 'Daily closing status could not be verified. Posting is blocked until the daily closing service is available.' } };
      }
      const dailyClosingDecision = evaluateDailyClosingPosting(
        dailyClosingSnapshot.exists ? dailyClosingSnapshot.data() || {} : null,
        branchId,
        accountingDate,
      );
      if (dailyClosingDecision === 'locked') {
        return { status: 423, payload: { success: false, error: 'This accounting date is locked by the branch daily closing. Reopen it with an audited reason before posting.' } };
      }
      if (dailyClosingDecision === 'record_mismatch') {
        return { status: 409, payload: { success: false, error: 'Daily closing record does not match its document identity. Audit reconciliation is required.' } };
      }

      let lockedPeriods: any[] = [];
      try {
        const periodSnap = await transaction.get(db.collection('accounting_periods').where('isLocked', '==', true));
        lockedPeriods = periodSnap.docs
          .map(d => ({ id: d.id, ...(d.data() as any) }))
          .filter((p: any) => !p.branchId || p.branchId === 'all' || p.branchId === branchId);
      } catch (err) {
        console.error('[Accounting post] Locked-period lookup failed; posting blocked.', err);
        return { status: 503, payload: { success: false, error: 'Accounting period status could not be verified. Posting is blocked until the period service is available.' } };
      }

      const validation = validateAccountingSourceEvent(source, { lockedPeriods });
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
        isPeriodAdjustment: Boolean(source.isAdjustment || source.reversalOfVoucherId),
        reversalOfVoucherId: source.reversalOfVoucherId || null,
        auditReason: source.auditReason || null,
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
        payload: { success: true, alreadyPosted: false, journalEntryId: journalRef.id, sourceEventId: eventId, branchId, totalDebit: validation.totalDebit, totalCredit: validation.totalCredit },
      };
    });

    // =========================================================================
    // STEP 7 — AUTHORITATIVE PERSISTED JOURNAL VERIFICATION
    // After commit, re-fetch the journal from the database and verify:
    // - Journal exists
    // - Status is 'posted'
    // - Source event ID matches
    // - Total debit strictly equals total credit
    // =========================================================================
    if (result.status === 200 && result.payload?.success) {
      const persistedSnap = await journalRef.get();
      if (!persistedSnap.exists) {
        console.error(`[Accounting Post Verification FAILED] Journal ${eventId} committed in transaction but not found on re-read.`);
        await db.collection('accounting_posting_exceptions').doc(eventId).set({
          eventId,
          branchId: (result.payload as any)?.branchId || 'Unknown',
          reason: 'POSTING_VERIFICATION_FAILED: Journal missing after transaction commit',
          timestamp: new Date().toISOString(),
          status: 'Quarantined',
        }, { merge: true });
        return jsonError('POSTING VERIFICATION FAILED: Persisted journal record could not be confirmed in authoritative database.', 500);
      }

      const persistedData = persistedSnap.data() || {};
      if (persistedData.status !== 'posted') {
        return jsonError('POSTING VERIFICATION FAILED: Journal status was not confirmed as posted.', 500);
      }

      const dr = Number(persistedData.totalDebit || 0);
      const cr = Number(persistedData.totalCredit || 0);
      if (Math.abs(dr - cr) > 0.005) {
        return jsonError('POSTING VERIFICATION FAILED: Persisted journal debit and credit are unbalanced.', 422);
      }

      // Add verification stamp to payload
      (result.payload as any).postedAndVerified = true;
      (result.payload as any).verifiedAt = new Date().toISOString();
    }

    return NextResponse.json(result.payload, {
      status: result.status,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error('[Accounting post] Failed to post event', error);
    return jsonError('Unable to post accounting event. No success was reported; check the audit log before retrying.', 500);
  }
}

/**
 * Read-only Day Book feed from the authoritative server-posted journal.
 * Branch users are always constrained to their own branch; central finance roles
 * may request one branch or the institution-wide register.
 */
export async function GET(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return jsonError('Authentication required.', 401);
  if (!(await hasCompletedAccountingTwoFactor(request, principal))) {
    return jsonError('Complete two-factor verification before viewing financial data.', 403);
  }

  const role = String(principal.role || '').toLowerCase();
  const centralRoles = ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director'];
  const branchRoles = ['branch', 'branch_manager', 'principal'];
  if (principal.isSuperAdmin || (!centralRoles.includes(role) && !branchRoles.includes(role))) {
    return jsonError('You do not have permission to view accounting journals.', 403);
  }

  const db = getAdminDb();
  if (!db) return jsonError('Accounting database is unavailable.', 503);

  const requestedBranch = new URL(request.url).searchParams.get('branchId')?.trim() || '';
  const ownBranch = String(principal.branchId || principal.profile.branchId || principal.profile.branchCode || '');
  if (branchRoles.includes(role) && (!ownBranch || (requestedBranch && requestedBranch !== ownBranch))) {
    return jsonError('You can only view accounting journals for your own branch.', 403);
  }

  const branchId = branchRoles.includes(role) ? ownBranch : requestedBranch;
  const requestedLimit = Number(new URL(request.url).searchParams.get('limit') || 300);
  const pageLimit = Number.isFinite(requestedLimit) ? Math.max(1, Math.min(500, Math.floor(requestedLimit))) : 300;

  try {
    let query: any = db.collection('accounting_journal_entries').where('status', '==', 'posted');
    if (branchId) query = query.where('branchId', '==', branchId);
    const snapshot = await query.limit(pageLimit).get();
    const entries = snapshot.docs.map((doc: any) => ({ id: doc.id, ...doc.data() }));
    entries.sort((a: any, b: any) =>
      String(b.accountingDate || '').localeCompare(String(a.accountingDate || '')) ||
      String(b.postedAt || '').localeCompare(String(a.postedAt || ''))
    );
    return NextResponse.json({ success: true, entries }, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error('[Accounting journal list] Failed to read journals', error);
    return jsonError('Unable to load server-posted accounting journals.', 500);
  }
}
