import { NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import type { DailyClosingRecord } from '@/lib/types';

export const dynamic = 'force-dynamic';

const businessDate = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
}).formatToParts(new Date()).filter(part => ['year', 'month', 'day'].includes(part.type)).sort((a, b) => ['year', 'month', 'day'].indexOf(a.type) - ['year', 'month', 'day'].indexOf(b.type)).map(part => part.value).join('-');
const dateValid = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date) &&
  Number.isFinite(Date.parse(date + 'T00:00:00Z')) && new Date(date + 'T00:00:00Z').toISOString().slice(0, 10) === date;
const money = (amount: number) => Math.round(amount * 100) / 100;

const jsonError = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

/**
 * GET /api/branch/daily-closing?branchId=...&date=YYYY-MM-DD
 * Retrieves the daily closing record for a specific branch and calendar date.
 */
export async function GET(request: Request) {
  const principal = await getAdminRequestContext(request);
  if (!principal) return jsonError('Authentication required.', 401);

  const { searchParams } = new URL(request.url);
  const date = searchParams.get('date') || businessDate();
  const reqBranchId = searchParams.get('branchId') || (principal.profile.branchId || principal.profile.branchCode || (principal.isBranch ? principal.uid : undefined));

  if (!reqBranchId || reqBranchId.includes('/')) {
    return jsonError('Branch ID is required.', 400);
  }

  // Branch isolation check: branch users cannot inspect another branch's closing records
  const role = principal.canonicalRole;
  const isCentral = role === 'auditor' || role === 'secretary_education' || role === 'head_office';
  if (!isCentral && role !== 'branch' && role !== 'principal') return jsonError('Daily closing access denied.', 403);
  if (!dateValid(date)) return jsonError('Invalid business date.', 400);
  const ownBranch = String(principal.profile.branchId || principal.profile.branchCode || (principal.isBranch ? principal.uid : '')).trim();

  if (!isCentral && ownBranch !== String(reqBranchId).trim()) {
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

  if (!body || typeof body !== 'object' || Array.isArray(body)) return jsonError('Expected a JSON object.', 400);
  const closingDate = String(body.closingDate || '').trim();
  const branchId = String(body.branchId || (principal.profile.branchId || principal.profile.branchCode || (principal.isBranch ? principal.uid : undefined)) || '').trim();

  if (!dateValid(closingDate) || closingDate > businessDate()) {
    return jsonError('A valid closing date formatted YYYY-MM-DD is required.', 400);
  }
  if (!branchId || branchId.includes('/')) {
    return jsonError('Branch identifier is required.', 400);
  }

  const role = principal.canonicalRole;
  const isCentral = role === 'auditor';
  const isPrincipal = role === 'principal';
  if (role !== 'branch' && !isCentral && !isPrincipal) return jsonError('Daily closing mutation denied.', 403);
  const requestedStatus = body.status;
  if (requestedStatus !== 'draft' && requestedStatus !== 'locked') return jsonError('Unsupported closing status.', 400);
  const ownBranch = String(principal.profile.branchId || principal.profile.branchCode || (principal.isBranch ? principal.uid : '')).trim();

  if (!isCentral && ownBranch !== branchId) {
    return jsonError('You cannot manage daily closings for another branch.', 403);
  }

  const docId = `CLOSING_${branchId}_${closingDate}`;
  const docRef = db.collection('daily_closings').doc(docId);
  const auditRef = db.collection('audit_logs').doc();
  const now = new Date().toISOString();

  try {
    const revisionRef = docRef.collection('revisions').doc();
    const result = await db.runTransaction(async (t) => {
      const snap = await t.get(docRef);
      const existing = snap.exists ? (snap.data() as DailyClosingRecord) : null;

      // Reopening check
      if (body.status === 'draft' && existing && existing.status === 'locked') {
        if (!isCentral && !isPrincipal) {
          return { status: 403, error: 'Only the Principal, Auditor, or Admin may reopen a locked daily closing.' };
        }
        if (typeof body.reopenReason !== 'string' || body.reopenReason.trim().length < 8) {
          return { status: 400, error: 'Reopening a closed day requires an audit reason of at least 8 characters.' };
        }

        t.create(revisionRef, { ...existing, archivedAt: now, archivedByUid: principal.uid });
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

      // If already locked and not reopening, disallow mutation
      if (existing && existing.status === 'locked') {
        return { status: 423, error: 'This date is already closed and locked. Request authorized reopening first.' };
      }

      // Validate all submitted preview inputs; do not trust supplied arithmetic.
      const amounts = [body.openingCashBalance, body.cashReceivedToday, body.cashPaidToday,
        body.bankReceiptsToday, body.bankPaymentsToday, body.digitalGatewayCollectionsToday];
      const counts = [body.unverifiedOnlinePaymentsCount, body.vouchersGeneratedCount, body.missingSupportingDocsCount];
      if (amounts.some(value => typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER / 100) ||
          counts.some(value => typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0)) {
        return { status: 400, error: 'Invalid closing amounts or counts.' };
      }
      if (body.denominations && (typeof body.denominations !== 'object' || Array.isArray(body.denominations))) return { status: 400, error: 'Invalid denominations.' };
      const denominations = body.denominations || {};
      const noteValues = { d500: 500, d200: 200, d100: 100, d50: 50, d20: 20, d10: 10 } as const;
      let counted = 0;
      for (const key of Object.keys(noteValues) as (keyof typeof noteValues)[]) {
        const quantity = denominations[key] ?? 0;
        if (!Number.isSafeInteger(quantity) || quantity < 0 || quantity > 10000000) return { status: 400, error: 'Invalid cash denomination quantity.' };
        counted += quantity * noteValues[key];
      }
      const coins = denominations.coins ?? 0;
      if (!Number.isFinite(coins) || coins < 0 || coins > 10000000) return { status: 400, error: 'Invalid coin amount.' };
      const expectedCash = money(Number(body.openingCashBalance) + Number(body.cashReceivedToday) - Number(body.cashPaidToday));
      const actualCash = money(counted + coins);
      const variance = money(actualCash - expectedCash);
      if (body.status === 'locked' && (expectedCash < 0 || (variance !== 0 && !String(body.notes || '').trim()))) {
        return { status: 400, error: 'Resolve negative expected cash and explain any variance before locking the closing record.' };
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
        closedByUid: principal.uid,
        closedByName: principal.profile.displayName || principal.profile.name || principal.uid,
        closedAt: now,
        notes: String(body.notes || '').slice(0, 500),
        denominations,
      };

      t.set(docRef, { ...payload, updatedAt: now }, { merge: true });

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
