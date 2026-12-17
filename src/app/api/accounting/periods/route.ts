import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';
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
  const role = String(principal.role || '').toLowerCase();
  const branchRoles = ['branch', 'branch_manager', 'principal'];
  const centralRoles = ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director'];
  if (!branchRoles.includes(role) && !centralRoles.includes(role)) return jsonError('You do not have permission to view accounting periods.', 403);
  const ownBranch = String(principal.branchId || principal.profile.branchId || principal.profile.branchCode || '').trim();
  const requestedBranch = String(searchParams.get('branchId') || '').trim();
  if (branchRoles.includes(role) && (!ownBranch || (requestedBranch && requestedBranch.toLowerCase() !== ownBranch.toLowerCase()))) return jsonError('You can only view accounting periods for your own branch.', 403);
  const branchId = branchRoles.includes(role) ? ownBranch : (requestedBranch || 'all');

  try {
    const snap = await db.collection('accounting_periods').get();
    const periods: AccountingPeriod[] = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as any) }))
      .filter((p) => !p.branchId || p.branchId === 'all' || p.branchId === branchId);

    return NextResponse.json({ success: true, periods }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err: unknown) {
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

  if (!(await hasCompletedAccountingTwoFactor(request, principal))) return jsonError('Complete accounting two-factor verification before changing period locks.', 403);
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
  const isLocked = body.isLocked === true;
  const lockReason = String(body.lockReason || '').trim();

  if (!periodId || !startDate || !endDate || !branchId) return jsonError('Period ID, branch, start date, and end date are required.', 400);
  if (typeof body.isLocked !== 'boolean') return jsonError('isLocked must be a boolean value.', 400);
  const validDate = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parts = value.split('-').map(Number);
    const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    return date.getUTCFullYear() === parts[0] && date.getUTCMonth() === parts[1] - 1 && date.getUTCDate() === parts[2];
  };
  if (!validDate(startDate) || !validDate(endDate) || startDate > endDate) return jsonError('Accounting period dates must be valid YYYY-MM-DD dates and start before or on the end date.', 400);

  if (lockReason.length < 5) {
    return jsonError('An audit lock reason of at least 5 characters is required.', 400);
  }

  if (['branch', 'branch_manager', 'principal'].includes(role)) return jsonError('Branch users cannot lock or unlock accounting periods.', 403);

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
  } catch (err: unknown) {
    console.error('[Accounting periods] Failed to update period lock', err);
    return jsonError('Unable to update accounting period.', 500);
  }
}
