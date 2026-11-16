import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';
import { isAccountingDateLocked, type AccountingPeriod } from '@/lib/accounting-integration';

export const dynamic = 'force-dynamic';

const jsonError = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

const CENTRAL_ROLES = ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director', 'head_office'];
const BRANCH_ROLES = ['branch', 'branch_manager', 'principal'];

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/**
 * POST /api/accounting/journal-date-adoption
 *
 * Audited re-dating of a server-posted accounting journal when the accountant
 * adopts the Tally date during reconciliation. The change is refused when the
 * Tally date falls in a locked/closed accounting period, and every applied
 * change is written to `audit_logs`.
 */
export async function POST(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return jsonError('Authentication required.', 401);
  if (!(await hasCompletedAccountingTwoFactor(request, principal))) {
    return jsonError('Complete two-factor verification before changing an accounting date.', 403);
  }

  const role = String(principal.role || '').toLowerCase();
  const isBranchRole = BRANCH_ROLES.includes(role);
  if (principal.isSuperAdmin || (!CENTRAL_ROLES.includes(role) && !isBranchRole)) {
    return jsonError('You do not have permission to re-date accounting journals.', 403);
  }

  const db = getAdminDb();
  if (!db) return jsonError('Accounting database is unavailable.', 503);

  let body: any;
  try {
    body = await request.json();
  } catch {
    return jsonError('Request body must be valid JSON.', 400);
  }

  const journalEntryId = String(body.journalEntryId || '').trim();
  if (!journalEntryId || journalEntryId.length > 180 || journalEntryId.includes('/')) {
    return jsonError('A valid journal entry ID is required.', 400);
  }

  const tallyDate = String(body.tallyDate || '').trim();
  if (!validDate(tallyDate)) {
    return jsonError('The Tally date must be a real YYYY-MM-DD date.', 400);
  }

  const reason = String(body.reason || '').trim().slice(0, 500);
  if (reason.length < 8) {
    return jsonError('An audit reason of at least 8 characters is required to adopt a Tally date.', 400);
  }

  const journalRef = db.collection('accounting_journal_entries').doc(journalEntryId);
  const journalSnapshot = await journalRef.get();
  if (!journalSnapshot.exists) {
    return jsonError('The linked posted journal was not found.', 404);
  }

  const journal = journalSnapshot.data() || {};
  if (String(journal.status || '') !== 'posted') {
    return jsonError('Only posted journals can be re-dated through reconciliation.', 409);
  }

  const branchId = String(journal.branchId || body.branchId || '').trim();
  if (!branchId) return jsonError('The journal has no branch context.', 400);

  const ownBranch = String(
    principal.branchId || principal.profile?.branchId || principal.profile?.branchCode || ''
  ).trim();
  if (isBranchRole && (!ownBranch || ownBranch.toLowerCase() !== branchId.toLowerCase())) {
    return jsonError('You can only re-date journals for your own branch.', 403);
  }

  const previousDate = String(journal.accountingDate || body.previousDate || '').trim();
  const voucherNumber = String(body.voucherNumber || '').slice(0, 120) || null;
  const batchId = String(body.batchId || '').slice(0, 120) || null;
  const now = new Date().toISOString();

  try {
    const result = await db.runTransaction(async (transaction) => {
      // Period locks are read inside the transaction so a lock committed at the
      // same moment cannot be bypassed.
      const periodsSnapshot = await transaction.get(
        db.collection('accounting_periods').where('isLocked', '==', true)
      );
      const lockedPeriods: AccountingPeriod[] = periodsSnapshot.docs
        .map(periodDoc => ({ id: periodDoc.id, ...(periodDoc.data() as any) }))
        .filter(period => !period.branchId || period.branchId === 'all' || period.branchId === branchId);

      const lockCheck = isAccountingDateLocked(tallyDate, lockedPeriods);
      if (lockCheck.isLocked) {
        const periodName = lockCheck.lockedPeriod?.name || lockCheck.lockedPeriod?.id || tallyDate.slice(0, 7);
        throw new Error(
          `Accounting period '${periodName}' is locked. Adopting the Tally date ${tallyDate} is refused; unlock the period or post an authorized adjustment voucher.`
        );
      }

      const freshSnapshot = await transaction.get(journalRef);
      if (!freshSnapshot.exists) throw new Error('The linked posted journal no longer exists.');
      const fresh = freshSnapshot.data() || {};
      if (String(fresh.status || '') !== 'posted') {
        throw new Error('Only posted journals can be re-dated through reconciliation.');
      }
      if (fresh.isLocked === true) {
        throw new Error('This journal is locked and cannot be re-dated. Unlock it through the authorized accounting control first.');
      }
      if (String(fresh.branchId || '') !== branchId) {
        throw new Error('The journal branch changed while re-dating. Reload and retry.');
      }
      if (String(fresh.accountingDate || '') === tallyDate) {
        return {
          alreadyAdopted: true,
          previousDate: String((fresh.dateAdoption as any)?.previousDate || previousDate),
          auditId: null as string | null,
        };
      }

      const auditRef = db.collection('audit_logs').doc();
      const adoptedFrom = String(fresh.accountingDate || previousDate || '');

      transaction.update(journalRef, {
        accountingDate: tallyDate,
        dateAdoption: {
          previousDate: adoptedFrom,
          adoptedDate: tallyDate,
          source: 'TALLY',
          tallyVoucherNumber: voucherNumber,
          batchId,
          adoptedBy: principal.uid,
          adoptedByName: principal.profile?.name || principal.profile?.displayName || null,
          adoptedAt: now,
          reason,
        },
        updatedAt: now,
        updatedBy: principal.uid,
      });

      transaction.create(auditRef, {
        action: 'ACCOUNTING_JOURNAL_DATE_ADOPTED',
        module: 'accounting',
        recordId: journalEntryId,
        journalEntryId,
        branchId,
        actorUid: principal.uid,
        actorRole: principal.role,
        createdAt: now,
        details: {
          previousDate: adoptedFrom,
          adoptedDate: tallyDate,
          tallyVoucherNumber: voucherNumber,
          batchId,
          reason,
          source: 'TALLY_RECONCILIATION',
        },
      });

      return { alreadyAdopted: false, previousDate: adoptedFrom, auditId: auditRef.id };
    });

    return NextResponse.json(
      {
        success: true,
        journalEntryId,
        tallyDate,
        previousDate: result.previousDate,
        alreadyAdopted: result.alreadyAdopted,
        auditId: result.auditId,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('[Accounting journal date adoption] Failed to re-date journal', error);
    const message = error instanceof Error ? error.message : 'Unable to re-date the posted journal.';
    const locked = /locked/i.test(message);
    return jsonError(message, locked ? 409 : 500);
  }
}
