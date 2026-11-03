import { createHash } from 'crypto';
import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';
import { canPostAccountingEvent, validateAccountingSourceEvent } from '@/lib/accounting-integration';
import { buildApprovedSalaryAccrual } from '@/lib/verified-payroll-accounting';

export const dynamic = 'force-dynamic';

const CENTRAL_ROLES = ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director'];
const BRANCH_ROLES = ['branch', 'branch_manager', 'principal'];
const jsonError = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

export async function POST(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return jsonError('Authentication required.', 401);
  if (!(await hasCompletedAccountingTwoFactor(request, principal))) {
    return jsonError('Complete two-factor verification before creating payroll accounting entries.', 403);
  }
  const role = String(principal.role || '').toLowerCase();
  if (String(principal.profile?.status || 'active').toLowerCase() !== 'active') {
    return jsonError('Your account is not active.', 403);
  }
  if (principal.isSuperAdmin || (!CENTRAL_ROLES.includes(role) && !BRANCH_ROLES.includes(role))) {
    return jsonError('You do not have permission to create payroll accounting entries.', 403);
  }
  const db = getAdminDb();
  if (!db) return jsonError('Accounting database is unavailable.', 503);

  let body: any;
  try { body = await request.json(); }
  catch { return jsonError('Request body must be valid JSON.', 400); }
  const salaryIds: string[] = Array.isArray(body.salaryIds)
    ? Array.from(new Set<string>(
        body.salaryIds
          .map((id: unknown): string => String(id || '').trim())
          .filter((id: string): id is string => Boolean(id))
      ))
    : [];
  if (!salaryIds.length || salaryIds.length > 100 || salaryIds.some((id: string) => id.length > 180 || id.includes('/'))) {
    return jsonError('Submit between 1 and 100 valid salary record IDs.', 400);
  }

  const ownBranch = String(principal.branchId || principal.profile?.branchId || principal.profile?.branchCode || '').trim();
  const results: any[] = [];
  for (const salaryId of salaryIds) {
    try {
      const salaryRef = db.collection('salaries').doc(salaryId);
      const salarySnapshot = await salaryRef.get();
      if (!salarySnapshot.exists) {
        results.push({ salaryId, status: 'not_found', reason: 'Salary record was not found.' });
        continue;
      }
      const salary = salarySnapshot.data() || {};
      const branchId = String(salary.branchId || '').trim();
      if (!branchId || !canPostAccountingEvent(principal, branchId) ||
          (BRANCH_ROLES.includes(role) && branchId !== ownBranch)) {
        results.push({ salaryId, status: 'forbidden', reason: 'Salary record is outside your authorized branch scope.' });
        continue;
      }
      if (String(salary.status || '').toLowerCase() !== 'approved') {
        results.push({ salaryId, status: 'not_approved', reason: 'Only approved salary records can be accrued.' });
        continue;
      }

      const mappingRef = db.collection('accounting_posting_mappings').doc(branchId);
      const eventId = `payroll_accrual_${createHash('sha256').update(salaryId).digest('hex').slice(0, 40)}`;
      const eventRef = db.collection('accounting_source_events').doc(eventId);
      const journalRef = db.collection('accounting_journal_entries').doc(eventId);
      const exceptionRef = db.collection('accounting_posting_exceptions').doc(eventId);
      const auditRef = db.collection('audit_logs').doc();
      const now = new Date().toISOString();

      const result = await db.runTransaction(async (tx: any) => {
        const [freshSalarySnapshot, mappingSnapshot, existingJournal, existingEvent, lockedPeriods] = await Promise.all([
          tx.get(salaryRef),
          tx.get(mappingRef),
          tx.get(journalRef),
          tx.get(eventRef),
          tx.get(db.collection('accounting_periods').where('isLocked', '==', true)),
        ]);
        if (existingJournal.exists) return { status: 'already_posted' };
        if (!freshSalarySnapshot.exists) return { status: 'not_found', reason: 'Salary record no longer exists.' };
        const freshSalary = freshSalarySnapshot.data() || {};
        if (String(freshSalary.status || '').toLowerCase() !== 'approved' ||
            String(freshSalary.branchId || '') !== branchId) {
          return { status: 'not_approved', reason: 'Salary approval or branch changed during accounting sync.' };
        }
        const mapping = mappingSnapshot.exists ? mappingSnapshot.data() || {} : {};
        const built = buildApprovedSalaryAccrual({ ...freshSalary, id: salaryId, branchId }, mapping);
        const event = {
          eventId,
          sourceModule: 'payroll_accrual',
          sourceRecordId: salaryId,
          branchId,
          accountingDate: built.accountingDate,
          currency: 'INR',
          narration: `Payroll accrual ${freshSalary.month}/${freshSalary.year} — employee ${freshSalary.employeeId || 'staff'}`,
          amount: built.amount,
          status: built.lines ? 'approved' : 'awaiting_mapping',
          postingStatus: 'awaiting_mapping',
          lines: built.lines || [],
          salaryId,
          employeeId: String(freshSalary.employeeId || ''),
          payrollMonth: Number(freshSalary.month),
          payrollYear: Number(freshSalary.year),
          createdAt: existingEvent.exists ? (existingEvent.data()?.createdAt || now) : now,
          updatedAt: now,
        };
        const periodRows = lockedPeriods.docs
          .map((doc: any) => ({ id: doc.id, ...(doc.data() || {}) }))
          .filter((period: any) => !period.branchId || period.branchId === 'all' || period.branchId === branchId);
        const validation = built.lines
          ? validateAccountingSourceEvent(event, { lockedPeriods: periodRows })
          : { ok: false as const, error: built.error || 'Payroll account mapping is incomplete.' };
        if (!validation.ok) {
          tx.set(eventRef, { ...event, status: 'awaiting_mapping', postingStatus: 'awaiting_mapping', exception: validation.error }, { merge: true });
          tx.set(exceptionRef, {
            eventId, branchId, sourceModule: 'payroll_accrual', sourceRecordId: salaryId,
            reason: validation.error, expectedAmount: built.amount, actualAmount: 0,
            status: 'open', updatedAt: now,
          }, { merge: true });
          return { status: 'awaiting_mapping', reason: validation.error };
        }
        const lines = built.lines!.map((line, index) => ({
          lineNo: index + 1, accountId: line.accountId,
          debit: Number(Number(line.debit).toFixed(2)),
          credit: Number(Number(line.credit).toFixed(2)),
          narration: String(line.narration || '').slice(0, 500),
        }));
        tx.set(eventRef, { ...event, status: 'approved', postingStatus: 'posted', journalEntryId: eventId, postedAt: now, postedBy: principal.uid }, { merge: true });
        tx.create(journalRef, {
          id: eventId, eventId, sourceModule: 'payroll_accrual', sourceRecordId: salaryId,
          branchId, accountingDate: built.accountingDate, currency: 'INR', narration: event.narration,
          lines, totalDebit: validation.totalDebit, totalCredit: validation.totalCredit,
          status: 'posted', postedBy: principal.uid, postedRole: role, postedAt: now,
          createdAt: now, idempotencyKey: eventId,
        });
        tx.delete(exceptionRef);
        tx.create(auditRef, {
          action: 'PAYROLL_ACCRUAL_POSTED', module: 'payroll', recordId: salaryId,
          accountingEventId: eventId, journalEntryId: eventId, branchId,
          actorUid: principal.uid, actorRole: role, createdAt: now,
        });
        return { status: 'posted' };
      });
      results.push({ salaryId, ...result });
    } catch (error) {
      console.error('[Payroll accrual] Failed for salary', salaryId, error);
      results.push({ salaryId, status: 'failed', reason: 'Payroll accounting event could not be saved.' });
    }
  }

  return NextResponse.json({
    success: true,
    processed: results.length,
    posted: results.filter(item => item.status === 'posted' || item.status === 'already_posted').length,
    awaitingMapping: results.filter(item => item.status === 'awaiting_mapping').length,
    rejected: results.filter(item => ['not_found', 'forbidden', 'not_approved'].includes(item.status)).length,
    results,
    note: 'This records payroll accrual liabilities only. It does not represent bank disbursement or salary payment.',
  }, { headers: { 'Cache-Control': 'no-store' } });
}
