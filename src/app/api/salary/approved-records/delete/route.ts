import { createHash } from 'crypto';
import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';
import { getAdminDb } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BRANCH_LOGIN_ROLES = new Set(['branch', 'branch_manager', 'branch_head', 'branch_admin']);
const jsonError = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status, headers: { 'Cache-Control': 'no-store' } });

/**
 * Branch-only removal of an approved salary, with a recoverable server archive.
 * Never erase payroll that has already reached the accounting journal.
 */
export async function POST(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return jsonError('Authentication required.', 401);
  if (!(await hasCompletedAccountingTwoFactor(request, principal))) {
    return jsonError('Complete two-factor verification before deleting approved payroll.', 403);
  }
  const role = String(principal.role || '').trim().toLowerCase().replace(/[\\s-]+/g, '_');
  const isDesignatedBranch = principal.authEmail === 'babaajapalsingh@gmail.com';
  if (!principal.isBranch || principal.isSuperAdmin || principal.isAdmin ||
      (!BRANCH_LOGIN_ROLES.has(role) && !isDesignatedBranch)) {
    return jsonError('Only the institutional branch login can delete approved salaries.', 403);
  }
  if (String(principal.profile?.status || 'active').toLowerCase() !== 'active') {
    return jsonError('Your branch account is not active.', 403);
  }

  const body: any = await request.json().catch(() => null);
  const salaryId = typeof body?.salaryId === 'string' ? body.salaryId.trim() : '';
  if (!salaryId || salaryId.length > 180 || salaryId.includes('/')) {
    return jsonError('A valid salary record ID is required.', 400);
  }
  const branchIdentifiers = new Set([
    principal.uid, principal.authEmail, principal.branchId,
    principal.profile?.uid, principal.profile?.branchId,
    principal.profile?.branchCode, principal.profile?.email,
  ].filter(Boolean).map(value => String(value).trim().toLowerCase()));
  const db = getAdminDb();
  if (!db) return jsonError('Salary database is unavailable.', 503);

  const salaryRef = db.collection('salaries').doc(salaryId);
  const accountingId = `payroll_accrual_${createHash('sha256').update(salaryId).digest('hex').slice(0, 40)}`;
  const eventRef = db.collection('accounting_source_events').doc(accountingId);
  const journalRef = db.collection('accounting_journal_entries').doc(accountingId);
  const exceptionRef = db.collection('accounting_posting_exceptions').doc(accountingId);
  const archiveRef = db.collection('salary_deleted_records').doc();
  const auditRef = db.collection('audit_logs').doc();

  try {
    const outcome = await db.runTransaction(async (tx: any) => {
      const [salarySnapshot, eventSnapshot, journalSnapshot, exceptionSnapshot] = await Promise.all([
        tx.get(salaryRef), tx.get(eventRef), tx.get(journalRef), tx.get(exceptionRef),
      ]);
      if (!salarySnapshot.exists) return { status: 404, error: 'Salary record no longer exists.' };
      const salary = salarySnapshot.data() || {};
      const owningBranch = String(salary.branchId || '').trim();
      if (!owningBranch || !branchIdentifiers.has(owningBranch.toLowerCase())) {
        return { status: 403, error: 'You may only delete records from your own branch ID.' };
      }
      if (String(salary.status || '').toLowerCase() !== 'approved') {
        return { status: 409, error: 'This action only deletes approved salary records.' };
      }
      if (salary.isLocked) {
        return { status: 409, error: 'Locked approved salary records cannot be deleted.' };
      }
      const event = eventSnapshot.exists ? eventSnapshot.data() || {} : {};
      const isPosted = journalSnapshot.exists ||
        String(event.postingStatus || '').toLowerCase() === 'posted' ||
        String(event.status || '').toLowerCase() === 'posted' ||
        Boolean(event.journalEntryId || event.postedAt);
      if (isPosted) {
        return { status: 409, error: 'A payroll accounting journal has already been posted. Reverse the accounting entry through the authorized workflow before removing this salary.' };
      }

      const deletedAt = new Date().toISOString();
      tx.create(archiveRef, {
        originalSalaryId: salaryId,
        salaryRecord: { ...salary, id: salaryId },
        pendingAccountingEvent: eventSnapshot.exists ? event : null,
        pendingAccountingException: exceptionSnapshot.exists ? exceptionSnapshot.data() : null,
        branchId: owningBranch,
        deletedAt,
        deletedByUid: principal.uid,
        deletedByRole: role,
        action: 'APPROVED_SALARY_DELETED_BY_BRANCH',
      });
      tx.create(auditRef, {
        action: 'APPROVED_SALARY_DELETED_BY_BRANCH',
        module: 'salary',
        recordId: salaryId,
        branchId: owningBranch,
        employeeId: salary.employeeId || null,
        payrollMonth: salary.month || null,
        payrollYear: salary.year || null,
        archiveId: archiveRef.id,
        actorUid: principal.uid,
        actorRole: role,
        createdAt: deletedAt,
      });
      // Remove only unposted accrual exceptions/events; their original content
      // remains available in the archive for a later authorized restoration.
      if (eventSnapshot.exists) tx.delete(eventRef);
      if (exceptionSnapshot.exists) tx.delete(exceptionRef);
      tx.delete(salaryRef);
      return { status: 200, archiveId: archiveRef.id };
    });
    if ('error' in outcome) return jsonError(outcome.error!, outcome.status);
    return NextResponse.json({ success: true, archiveId: outcome.archiveId }, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error('[Approved salary deletion] Transaction failed:', error);
    return jsonError('Approved salary could not be deleted safely. Please retry.', 500);
  }
}
