import { NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import type { DailyClosingRecord } from '@/lib/types';

export const dynamic = 'force-dynamic';

const jsonError = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });
const isValidDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(`${value}T00:00:00Z`)) &&
  new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
const businessDate = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
}).formatToParts(new Date())
  .filter((part) => ['year', 'month', 'day'].includes(part.type))
  .sort((a, b) => ['year', 'month', 'day'].indexOf(a.type) - ['year', 'month', 'day'].indexOf(b.type))
  .map((part) => part.value)
  .join('-');
const roundMoney = (value: number) => Math.round(value * 100) / 100;

/**
 * GET /api/branch/daily-closing?branchId=...&date=YYYY-MM-DD
 * Retrieves the daily closing record for a specific branch and calendar date.
 */
export async function GET(request: Request) {
  const principal = await getAdminRequestContext(request);
  if (!principal) return jsonError('Authentication required.', 401);

  const { searchParams } = new URL(request.url);
  const date = searchParams.get('date') || businessDate();
  const reqBranchId = searchParams.get('branchId') || principal.profile.branchId || principal.profile.branchCode || (principal.isBranch ? principal.uid : undefined);

  if (!reqBranchId || reqBranchId.includes('/') || !isValidDate(date)) {
    return jsonError('Branch ID is required.', 400);
  }

  // Branch isolation check: branch users cannot inspect another branch's closing records
  const role = principal.canonicalRole;
  const isCentral = ['auditor', 'secretary_education', 'assistant_director', 'head_office', 'developer'].includes(role || '');
  if (!isCentral && role !== 'branch' && role !== 'principal') return jsonError('Daily closing access denied.', 403);
  const ownBranch = String(principal.profile.branchId || principal.profile.branchCode || (principal.isBranch ? principal.uid : '')).trim().toLowerCase();

  if (!isCentral && ownBranch !== String(reqBranchId).trim().toLowerCase()) {
    return jsonError('Access to another branch daily closing record is forbidden.', 403);
  }

  const db = getAdminDb();
  if (!db) return jsonError('Database unavailable.', 503);

  try {
    const docId = `CLOSING_${reqBranchId}_${date}`;
    const snap = await db.collection('daily_closings').doc(docId).get();

    if (!snap.exists) {
      return NextResponse.json({
        success: true,
        exists: false,
        closing: null,
      });
    }

    return NextResponse.json({
      success: true,
      exists: true,
      closing: { id: snap.id, ...(snap.data() as any) },
    });
  } catch (err: any) {
    console.error('[Daily closing GET] Failed', err);
    return jsonError('Failed to fetch daily closing record.', 500);
  }
}

/**
 * POST /api/branch/daily-closing
 * Submits, locks, or reopens a branch's daily closing ceremony.
 */
export async function POST(request: Request) {
  const principal = await getAdminRequestContext(request);
  if (!principal) return jsonError('Authentication required.', 401);

  const db = getAdminDb();
  if (!db) return jsonError('Database unavailable.', 503);

  let body: Partial<DailyClosingRecord> & { reopenReason?: string };
  try {
    body = await request.json();
  } catch {
    return jsonError('Request body must be valid JSON.', 400);
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return jsonError('Request body must be a JSON object.', 400);
  }

  const closingDate = String(body.closingDate || '').trim();
  const branchId = String(body.branchId || principal.profile.branchId || principal.profile.branchCode || (principal.isBranch ? principal.uid : '')).trim();

  if (!isValidDate(closingDate)) {
    return jsonError('A valid closing date formatted YYYY-MM-DD is required.', 400);
  }
  if (closingDate > businessDate()) {
    return jsonError('A future business date cannot be closed.', 400);
  }
  if (!branchId || branchId.includes('/')) {
    return jsonError('Branch identifier is required.', 400);
  }

  const role = principal.canonicalRole;
  const isCentral = role === 'auditor' || role === 'secretary_education';
  const isPrincipal = role === 'principal';
  const requestedStatus = body.status;
  if (requestedStatus !== 'draft' && requestedStatus !== 'submitted' && requestedStatus !== 'locked') {
    return jsonError('Closing status must be draft, submitted, or locked.', 400);
  }
  if (requestedStatus === 'locked' && !isCentral && !isPrincipal) {
    return jsonError('Only a Principal or Auditor can approve and lock a submitted closing.', 403);
  }
  if (requestedStatus !== 'locked' && role !== 'branch') {
    // Reopening a locked record is handled and audited inside the transaction.
    if (!(requestedStatus === 'draft' && (isCentral || isPrincipal))) {
      return jsonError('Only the branch can save or submit a closing.', 403);
    }
  }
  if (requestedStatus === 'submitted' && role !== 'branch') {
    return jsonError('Only the branch can submit a closing for approval.', 403);
  }
  const ownBranch = String(principal.profile.branchId || principal.profile.branchCode || (principal.isBranch ? principal.uid : '')).trim().toLowerCase();

  if (!isCentral && ownBranch !== branchId.toLowerCase()) {
    return jsonError('You cannot manage daily closings for another branch.', 403);
  }

  const docId = `CLOSING_${branchId}_${closingDate}`;
  const docRef = db.collection('daily_closings').doc(docId);
  const revisionRef = docRef.collection('revisions').doc();
  const auditRef = db.collection('audit_logs').doc();
  const now = new Date().toISOString();

  try {
    const result = await db.runTransaction(async (t) => {
      const snap = await t.get(docRef);
      const existing = snap.exists ? (snap.data() as DailyClosingRecord) : null;

      // Reopening check
      if (requestedStatus === 'draft' && existing && existing.status === 'locked') {
        if (!isCentral && !isPrincipal) {
          return { status: 403, error: 'Only the Principal, Auditor, or Admin may reopen a locked daily closing.' };
        }
        if (!body.reopenReason || body.reopenReason.trim().length < 8) {
          return { status: 400, error: 'Reopening a closed day requires an audit reason of at least 8 characters.' };
        }

        t.create(revisionRef, {
          ...existing,
          archivedAt: now,
          archivedByUid: principal.uid,
        });
        t.update(docRef, {
          status: 'draft',
          reopenedByUid: principal.uid,
          reopenedAt: now,
          reopenReason: body.reopenReason.trim(),
          updatedAt: now,
        });

        t.create(auditRef, {
          action: 'DAILY_CLOSING_REOPENED',
          branchId,
          closingDate,
          actorUid: principal.uid,
          actorRole: role || 'unknown',
          reason: body.reopenReason.trim(),
          createdAt: now,
        });

        return { status: 200, message: 'Daily closing reopened for corrections.' };
      }

      // A submitted snapshot cannot be changed by the submitter, and a final
      // approval can only lock a previously submitted record.
      if (existing?.status === 'locked') {
        return { status: 423, error: 'This date is already closed and locked. Request authorized reopening first.' };
      }
      if (role !== 'branch' && requestedStatus !== 'locked') {
        return { status: 403, error: 'Only the branch can save or submit a closing.' };
      }
      if (existing?.status === 'submitted' && requestedStatus !== 'locked') {
        return { status: 423, error: 'This closing was submitted and cannot be changed while awaiting approval.' };
      }
      if (requestedStatus === 'locked' && existing?.status !== 'submitted') {
        return { status: 409, error: 'Only a submitted closing can be approved and locked.' };
      }

      const amountInputs = [
        body.openingCashBalance,
        body.cashReceivedToday,
        body.cashPaidToday,
        body.bankReceiptsToday,
        body.bankPaymentsToday,
        body.digitalGatewayCollectionsToday,
      ];
      const countInputs = [
        body.unverifiedOnlinePaymentsCount,
        body.vouchersGeneratedCount,
        body.missingSupportingDocsCount,
      ];
      if (amountInputs.some((value) => typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER / 100) ||
          countInputs.some((value) => typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0)) {
        return { status: 400, error: 'Closing amounts and counts must be valid non-negative values.' };
      }

      const denominations = body.denominations;
      if (!denominations || typeof denominations !== 'object' || Array.isArray(denominations)) {
        return { status: 400, error: 'Cash denomination counts are required.' };
      }
      const denominationValues = { d500: 500, d200: 200, d100: 100, d50: 50, d20: 20, d10: 10 } as const;
      let actualCash = 0;
      for (const key of Object.keys(denominationValues) as (keyof typeof denominationValues)[]) {
        const quantity = denominations[key] ?? 0;
        if (!Number.isSafeInteger(quantity) || quantity < 0 || quantity > 10_000_000) {
          return { status: 400, error: 'Cash denomination counts must be non-negative whole numbers.' };
        }
        actualCash += quantity * denominationValues[key];
      }
      const coins = denominations.coins ?? 0;
      if (typeof coins !== 'number' || !Number.isFinite(coins) || coins < 0 || coins > 10_000_000) {
        return { status: 400, error: 'Coin amount must be a valid non-negative value.' };
      }
      actualCash = roundMoney(actualCash + coins);
      const expectedCash = roundMoney(Number(body.openingCashBalance) + Number(body.cashReceivedToday) - Number(body.cashPaidToday));
      const variance = roundMoney(actualCash - expectedCash);
      if (requestedStatus !== 'draft' && expectedCash < 0) {
        return { status: 400, error: 'Expected closing cash cannot be negative when submitting or approving a closing.' };
      }
      if (requestedStatus !== 'draft' && variance !== 0 && !String(body.notes || '').trim()) {
        return { status: 400, error: 'Explain the cash variance before submitting or approving the closing.' };
      }

      const payload: DailyClosingRecord = {
        id: docId,
        branchId,
        closingDate,
        openingCashBalance: Number(body.openingCashBalance || 0),
        cashReceivedToday: Number(body.cashReceivedToday || 0),
        cashPaidToday: Number(body.cashPaidToday || 0),
        expectedClosingCash: expectedCash,
        actualPhysicalCash: actualCash,
        cashVariance: variance,
        bankReceiptsToday: Number(body.bankReceiptsToday || 0),
        bankPaymentsToday: Number(body.bankPaymentsToday || 0),
        digitalGatewayCollectionsToday: Number(body.digitalGatewayCollectionsToday || 0),
        unverifiedOnlinePaymentsCount: Number(body.unverifiedOnlinePaymentsCount || 0),
        vouchersGeneratedCount: Number(body.vouchersGeneratedCount || 0),
        missingSupportingDocsCount: Number(body.missingSupportingDocsCount || 0),
        status: requestedStatus,
        closedByUid: requestedStatus === 'locked' ? (existing?.closedByUid || principal.uid) : principal.uid,
        closedByName: requestedStatus === 'locked'
          ? (existing?.closedByName || principal.profile.displayName || principal.profile.name || principal.uid)
          : (principal.profile.displayName || principal.profile.name || principal.uid),
        closedAt: requestedStatus === 'locked' ? (existing?.closedAt || now) : now,
        notes: String(body.notes || '').slice(0, 500),
        denominations,
      };

      t.set(docRef, {
        ...payload,
        ...(requestedStatus === 'locked' ? { verifiedByUid: principal.uid, verifiedAt: now } : {}),
        updatedAt: now,
      }, { merge: true });

      t.create(auditRef, {
        action: payload.status === 'locked' ? 'DAILY_CLOSING_LOCKED' : 'DAILY_CLOSING_SAVED',
        branchId,
        closingDate,
        actorUid: principal.uid,
        actorRole: role || 'unknown',
        variance,
        status: payload.status,
        createdAt: now,
      });

      return { status: 200, message: `Daily closing saved successfully as ${payload.status}.` };
    });

    if (result.error) {
      return jsonError(result.error, result.status);
    }

    return NextResponse.json({ success: true, message: result.message });
  } catch (err: any) {
    console.error('[Daily closing POST] Transaction failed', err);
    return jsonError('Unable to save daily closing record.', 500);
  }
}
