import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

const jsonError = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

const BRANCH_ROLES = ['branch', 'branch_manager', 'principal'];
const CENTRAL_ROLES = ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director'];

const isValidIsoDate = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parts = value.split('-').map(Number);
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return (
    date.getUTCFullYear() === parts[0] &&
    date.getUTCMonth() === parts[1] - 1 &&
    date.getUTCDate() === parts[2]
  );
};

/**
 * GET /api/banking/reconciliation-lock
 * Lists server-authoritative BRS period locks for the requested branch / bank account.
 */
export async function GET(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return jsonError('Authentication required.', 401);

  const db = getAdminDb();
  if (!db) return jsonError('Database unavailable.', 503);

  const role = String(principal.role || '').toLowerCase();
  if (!BRANCH_ROLES.includes(role) && !CENTRAL_ROLES.includes(role)) {
    return jsonError('You do not have permission to view BRS period locks.', 403);
  }

  const { searchParams } = new URL(request.url);
  const ownBranch = String(principal.branchId || principal.profile?.branchId || principal.profile?.branchCode || '').trim();
  const requestedBranch = String(searchParams.get('branchId') || '').trim();
  const bankAccountId = String(searchParams.get('bankAccountId') || '').trim();

  if (
    BRANCH_ROLES.includes(role) &&
    (!ownBranch || (requestedBranch && requestedBranch.toLowerCase() !== ownBranch.toLowerCase()))
  ) {
    return jsonError('You can only view BRS period locks for your own branch.', 403);
  }

  const effectiveBranch = BRANCH_ROLES.includes(role) ? ownBranch : requestedBranch;

  try {
    const snap = await db.collection('brs_period_locks').get();
    const rawLocks: Array<Record<string, unknown>> = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Record<string, unknown>),
    }));
    const locks = rawLocks.filter((lock) => {
        if (effectiveBranch && effectiveBranch !== 'all' && String(lock.branchId || '').toLowerCase() !== effectiveBranch.toLowerCase()) {
          return false;
        }
        if (bankAccountId && String(lock.bankAccountId || '') !== bankAccountId) {
          return false;
        }
        return true;
      });

    return NextResponse.json({ success: true, locks }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('[BRS lock] Failed to list locks:', err);
    return jsonError('Failed to fetch BRS period locks.', 500);
  }
}

/**
 * POST /api/banking/reconciliation-lock
 * Atomically locks or unlocks a reconciled bank statement period on the server.
 * Locking requires zero variance (bankBalance === bookBalance); unlocking requires a central finance role.
 */
export async function POST(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return jsonError('Authentication required.', 401);

  const role = String(principal.role || '').toLowerCase();
  if (principal.isSuperAdmin || (!BRANCH_ROLES.includes(role) && !CENTRAL_ROLES.includes(role))) {
    return jsonError('You do not have operational authority to lock BRS periods.', 403);
  }

  const db = getAdminDb();
  if (!db) return jsonError('Database unavailable.', 503);

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return jsonError('Request body must be valid JSON.', 400);
  }

  const ownBranch = String(principal.branchId || principal.profile?.branchId || principal.profile?.branchCode || '').trim();
  const requestedBranch = String(body.branchId || '').trim();
  const branchId = BRANCH_ROLES.includes(role) ? ownBranch : requestedBranch;

  if (!branchId) return jsonError('Canonical branchId is required to lock a BRS period.', 400);
  if (BRANCH_ROLES.includes(role) && requestedBranch && requestedBranch.toLowerCase() !== ownBranch.toLowerCase()) {
    return jsonError('Branch users can only lock BRS periods for their own branch.', 403);
  }

  const bankAccountId = String(body.bankAccountId || '').trim();
  const periodStartDate = String(body.periodStartDate || '').slice(0, 10);
  const periodEndDate = String(body.periodEndDate || '').slice(0, 10);
  const isLocked = body.isLocked !== false;
  const bankBalance = Number(body.bankBalance ?? 0);
  const bookBalance = Number(body.bookBalance ?? 0);
  const variance = Math.round((bankBalance - bookBalance) * 100) / 100;
  const reason = String(body.reason || '').trim();

  if (!bankAccountId) return jsonError('bankAccountId is required.', 400);
  if (!isValidIsoDate(periodStartDate) || !isValidIsoDate(periodEndDate) || periodStartDate > periodEndDate) {
    return jsonError('Valid YYYY-MM-DD periodStartDate and periodEndDate are required.', 400);
  }
  if (!isLocked && !CENTRAL_ROLES.includes(role)) {
    return jsonError('Only authorized central finance roles may unlock a locked BRS period.', 403);
  }
  if (!isLocked && reason.length < 8) {
    return jsonError('An audit reason of at least 8 characters is required to unlock a BRS period.', 400);
  }
  if (isLocked && Math.abs(variance) > 0.01) {
    return jsonError(`Cannot lock BRS period with non-zero audit variance (${variance}).`, 400);
  }

  const lockId = `${branchId}__${bankAccountId}__${periodStartDate}_${periodEndDate}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  const now = new Date().toISOString();
  const lockRef = db.collection('brs_period_locks').doc(lockId);
  const auditRef = db.collection('audit_logs').doc();

  try {
    const lockRecord = await db.runTransaction(async (t) => {
      const existing = await t.get(lockRef);
      if (isLocked && existing.exists && existing.data()?.isLocked === true) {
        return { id: lockId, ...(existing.data() as Record<string, unknown>), alreadyLocked: true };
      }

      const payload = {
        id: lockId,
        branchId,
        bankAccountId,
        periodStartDate,
        periodEndDate,
        bankBalance,
        bookBalance,
        variance,
        isLocked,
        lockedAt: isLocked ? now : null,
        lockedBy: isLocked ? principal.uid : null,
        lockedRole: isLocked ? principal.role : null,
        unlockedAt: !isLocked ? now : null,
        unlockedBy: !isLocked ? principal.uid : null,
        reason: reason || (isLocked ? 'Zero-variance BRS settlement committed' : ''),
        updatedAt: now,
      };

      t.set(lockRef, payload, { merge: true });
      t.create(auditRef, {
        action: isLocked ? 'BRS_PERIOD_LOCKED' : 'BRS_PERIOD_UNLOCKED',
        lockId,
        branchId,
        bankAccountId,
        periodStartDate,
        periodEndDate,
        variance,
        actorUid: principal.uid,
        actorRole: principal.role,
        reason: payload.reason,
        timestamp: now,
      });

      return payload;
    });

    return NextResponse.json({ success: true, lock: lockRecord });
  } catch (err) {
    console.error('[BRS lock] Failed to update lock:', err);
    return jsonError('Failed to update BRS period lock.', 500);
  }
}
