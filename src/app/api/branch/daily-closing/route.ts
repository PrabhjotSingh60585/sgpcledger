import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import type { DailyClosingRecord } from '@/lib/types';
import { buildInstitutionalDayClosingReadiness } from '@/lib/institutional-day-closing';

export const dynamic = 'force-dynamic';

const jsonError = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

/**
 * GET /api/branch/daily-closing?branchId=...&date=YYYY-MM-DD
 * Retrieves the daily closing record for a specific branch and calendar date.
 */
export async function GET(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return jsonError('Authentication required.', 401);

  const { searchParams } = new URL(request.url);
  const date = searchParams.get('date') || new Date().toISOString().split('T')[0];
  const reqBranchId = searchParams.get('branchId') || principal.branchId;

  if (!reqBranchId) {
    return jsonError('Branch ID is required.', 400);
  }

  // Branch isolation check: branch users cannot inspect another branch's closing records
  const role = String(principal.role || '').toLowerCase();
  const isCentral = ['admin', 'auditor', 'executive', 'secretary_education', 'head_office'].includes(role) || principal.isSuperAdmin;
  const ownBranch = String(principal.branchId || principal.profile.branchId || principal.profile.branchCode || '').trim().toLowerCase();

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
  } catch (err: unknown) {
    console.error('[Daily closing GET] Failed', err);
    return jsonError('Failed to fetch daily closing record.', 500);
  }
}

/**
 * POST /api/branch/daily-closing
 * Submits, locks, or reopens a branch's daily closing ceremony.
 */
export async function POST(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return jsonError('Authentication required.', 401);

  const db = getAdminDb();
  if (!db) return jsonError('Database unavailable.', 503);

  let body: Partial<DailyClosingRecord> & { reopenReason?: string; idempotencyKey?: string };
  try {
    body = await request.json();
  } catch {
    return jsonError('Request body must be valid JSON.', 400);
  }

  const closingDate = String(body.closingDate || '').trim();
  const branchId = String(body.branchId || principal.branchId || '').trim();

  if (!closingDate || !/^\d{4}-\d{2}-\d{2}$/.test(closingDate)) {
    return jsonError('A valid closing date formatted YYYY-MM-DD is required.', 400);
  }
  if (!branchId) {
    return jsonError('Branch identifier is required.', 400);
  }

  const role = String(principal.role || '').toLowerCase();
  const isCentral = ['admin', 'auditor', 'executive', 'secretary_education'].includes(role) || principal.isSuperAdmin;
  const isPrincipal = role === 'principal';
  const ownBranch = String(principal.branchId || principal.profile.branchId || principal.profile.branchCode || '').trim().toLowerCase();

  if (!isCentral && ownBranch !== branchId.toLowerCase()) {
    return jsonError('You cannot manage daily closings for another branch.', 403);
  }

  const docId = `CLOSING_${branchId}_${closingDate}`;
  const docRef = db.collection('daily_closings').doc(docId);
  const auditRef = db.collection('audit_logs').doc();
  const now = new Date().toISOString();

  try {
    const result = await db.runTransaction(async (t) => {
      const snap = await t.get(docRef);
      const existing = snap.exists ? (snap.data() as DailyClosingRecord) : null;

      // Reopening check
      if (body.status === 'draft' && existing && existing.status === 'locked') {
        if (!isCentral && !isPrincipal) {
          return { status: 403, error: 'Only the Principal, Auditor, or Admin may reopen a locked daily closing.' };
        }
        if (!body.reopenReason || body.reopenReason.trim().length < 8) {
          return { status: 400, error: 'Reopening a closed day requires an audit reason of at least 8 characters.' };
        }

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
          actorRole: principal.role,
          reason: body.reopenReason.trim(),
          createdAt: now,
        });

        return { status: 200, message: 'Daily closing reopened for corrections.' };
      }

      // If already locked and not reopening, enforce idempotent replay or reject locked->locked mutation
      if (existing && existing.status === 'locked' && body.status !== 'draft') {
        const incomingKey = typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';
        if (incomingKey && (existing as any).idempotencyKey === incomingKey) {
          return { status: 200, message: 'Daily closing already locked (idempotent replay).', replayed: true };
        }
        return { status: 423, error: 'This date is already closed and locked. Request authorized reopening first.' };
      }

      const validStatuses = new Set(['draft', 'submitted', 'locked']);
      const targetStatus = validStatuses.has(String(body.status)) ? String(body.status) : 'submitted';

      const numericFields = [
        body.openingCashBalance,
        body.cashReceivedToday,
        body.cashPaidToday,
        body.expectedClosingCash,
        body.actualPhysicalCash,
      ];
      if (numericFields.some((v) => v !== undefined && !Number.isFinite(Number(v)))) {
        return { status: 400, error: 'All monetary closing fields must be finite numbers.' };
      }

      const openingBal = Number(body.openingCashBalance || 0);
      const cashIn = Number(body.cashReceivedToday || 0);
      const cashOut = Number(body.cashPaidToday || 0);
      const expectedCash = Number((openingBal + cashIn - cashOut).toFixed(2));
      const actualCash = Number(body.actualPhysicalCash || 0);
      const variance = Number((actualCash - expectedCash).toFixed(2));

      const readinessInput = (body as any).institutionalReadiness;
      const institutionalReadiness = readinessInput
        ? buildInstitutionalDayClosingReadiness({
            feeCollectionVerified: Boolean(readinessInput.feeCollectionVerified),
            feeCollectionCount: Number(readinessInput.feeCollectionCount || 0),
            feeCollectionVariance: Number(readinessInput.feeCollectionVariance || 0),
            cashCustodyVerified: Boolean(readinessInput.cashCustodyVerified),
            cashCountVariance: Number(readinessInput.cashCountVariance || variance),
            bankDepositsMatched: Boolean(readinessInput.bankDepositsMatched),
            bankDepositVariance: Number(readinessInput.bankDepositVariance || 0),
            attendanceVerified: Boolean(readinessInput.attendanceVerified),
            attendanceVerifiedCount: Number(readinessInput.attendanceVerifiedCount || 0),
            attendanceExpectedCount: Number(readinessInput.attendanceExpectedCount || 0),
            purchasesReviewed: Boolean(readinessInput.purchasesReviewed),
            pendingPurchaseCount: Number(readinessInput.pendingPurchaseCount || 0),
            accountingVouchersReconciled: Boolean(readinessInput.accountingVouchersReconciled),
            accountingVariance: Number(readinessInput.accountingVariance || 0),
            openExceptionCount: Number(readinessInput.openExceptionCount || 0),
            snapshotGenerated: Boolean(readinessInput.snapshotGenerated),
          })
        : null;

      if (targetStatus === 'locked' && institutionalReadiness && !institutionalReadiness.canLock) {
        return {
          status: 409,
          error: `Institutional closing is not ready (${institutionalReadiness.pendingCheckCount} pending checks). Resolve the linked exceptions before locking.`,
        };
      }

      const payload: DailyClosingRecord & { idempotencyKey?: string; institutionalReadiness?: any } = {
        id: docId,
        branchId,
        closingDate,
        openingCashBalance: openingBal,
        cashReceivedToday: cashIn,
        cashPaidToday: cashOut,
        expectedClosingCash: expectedCash,
        actualPhysicalCash: actualCash,
        cashVariance: variance,
        bankReceiptsToday: Number(body.bankReceiptsToday || 0),
        bankPaymentsToday: Number(body.bankPaymentsToday || 0),
        digitalGatewayCollectionsToday: Number(body.digitalGatewayCollectionsToday || 0),
        unverifiedOnlinePaymentsCount: Number(body.unverifiedOnlinePaymentsCount || 0),
        vouchersGeneratedCount: Number(body.vouchersGeneratedCount || 0),
        missingSupportingDocsCount: Number(body.missingSupportingDocsCount || 0),
        status: targetStatus as DailyClosingRecord['status'],
        closedByUid: principal.uid,
        closedByName: principal.profile.displayName || principal.profile.name || principal.uid,
        closedAt: now,
        notes: String(body.notes || '').slice(0, 500),
        denominations: body.denominations || {},
        ...(institutionalReadiness ? { institutionalReadiness } : {}),
        ...(typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim()
          ? { idempotencyKey: body.idempotencyKey.trim() }
          : {}),
      };

      t.set(docRef, { ...payload, updatedAt: now }, { merge: true });

      t.create(auditRef, {
        action: payload.status === 'locked' ? 'DAILY_CLOSING_LOCKED' : 'DAILY_CLOSING_SAVED',
        branchId,
        closingDate,
        actorUid: principal.uid,
        actorRole: principal.role,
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
  } catch (err: unknown) {
    console.error('[Daily closing POST] Transaction failed', err);
    return jsonError('Unable to save daily closing record.', 500);
  }
}
