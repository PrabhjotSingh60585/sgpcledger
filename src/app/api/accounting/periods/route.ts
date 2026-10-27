import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import type { AccountingPeriod } from '@/lib/accounting-integration';

export const dynamic = 'force-dynamic';

const jsonError = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

/**
 * GET /api/accounting/periods
 * Lists active accounting periods and their lock statuses.
 */
export async function GET(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return jsonError('Authentication required.', 401);

  const db = getAdminDb();
  if (!db) return jsonError('Database unavailable.', 503);

  const { searchParams } = new URL(request.url);
  const branchId = searchParams.get('branchId') || principal.branchId || 'all';

  try {
    const snap = await db.collection('accounting_periods').get();
    const periods: AccountingPeriod[] = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as any) }))
      .filter((p) => !p.branchId || p.branchId === 'all' || p.branchId === branchId);

    return NextResponse.json({ success: true, periods }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err: any) {
    console.error('[Accounting periods] Failed to list periods', err);
    return jsonError('Failed to fetch accounting periods.', 500);
  }
}

/**
 * POST /api/accounting/periods
 * Lock or unlock an accounting period.
 * Only central finance roles (Admin, Auditor, Secretary Education) can lock/unlock periods.
 */
export async function POST(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return jsonError('Authentication required.', 401);

  const role = String(principal.role || '').toLowerCase();
  if (principal.isSuperAdmin || !['admin', 'auditor', 'executive', 'secretary_education'].includes(role)) {
    return jsonError('Only authorized central finance roles may lock or unlock accounting periods.', 403);
  }

  const db = getAdminDb();
  if (!db) return jsonError('Database unavailable.', 503);

  let body: any;
  try {
    body = await request.json();
  } catch {
    return jsonError('Request body must be valid JSON.', 400);
  }

  const periodId = String(body.periodId || '').trim();
  const branchId = String(body.branchId || 'all').trim();
  const name = String(body.name || periodId).trim();
  const startDate = String(body.startDate || '').trim();
  const endDate = String(body.endDate || '').trim();
  const isLocked = Boolean(body.isLocked);
  const lockReason = String(body.lockReason || '').trim();

  if (!periodId || !startDate || !endDate) {
    return jsonError('Period ID, start date, and end date are required.', 400);
  }

  if (isLocked && lockReason.length < 5) {
    return jsonError('An audit lock reason of at least 5 characters is required.', 400);
  }

  const now = new Date().toISOString();
  const periodDoc = db.collection('accounting_periods').doc(periodId);
  const auditDoc = db.collection('audit_logs').doc();

  try {
    await db.runTransaction(async (t) => {
      t.set(periodDoc, {
        id: periodId,
        branchId,
        name,
        startDate,
        endDate,
        isLocked,
        lockedAt: isLocked ? now : null,
        lockedBy: isLocked ? principal.uid : null,
        lockedRole: isLocked ? principal.role : null,
        lockReason: isLocked ? lockReason : null,
        updatedAt: now,
      }, { merge: true });

      t.create(auditDoc, {
        action: isLocked ? 'ACCOUNTING_PERIOD_LOCKED' : 'ACCOUNTING_PERIOD_UNLOCKED',
        periodId,
        branchId,
        actorUid: principal.uid,
        actorRole: principal.role,
        reason: lockReason || 'Period unlocked by auditor',
        createdAt: now,
      });
    });

    return NextResponse.json({
      success: true,
      message: `Accounting period ${periodId} successfully ${isLocked ? 'locked' : 'unlocked'}.`,
    });
  } catch (err: any) {
    console.error('[Accounting periods] Failed to update period lock', err);
    return jsonError('Unable to update accounting period.', 500);
  }
}
