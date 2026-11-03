import { createHash } from 'crypto';
import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';
import { canPostAccountingEvent, validateAccountingSourceEvent } from '@/lib/accounting-integration';

export const dynamic = 'force-dynamic';

const CENTRAL_ROLES = ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director', 'head_office'];
const BRANCH_ROLES = ['branch', 'branch_manager', 'principal'];
const jsonError = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

function approvalRoles(history: any[]): string[] {
  const roles = new Set<string>();
  for (const item of history) {
    if (String(item?.toStatus || '').toLowerCase() === 'rejected' ||
        String(item?.toStatus || '').toLowerCase() === 'draft') continue;
    const role = String(item?.actorRole || '').toLowerCase();
    if (role === 'principal') roles.add('principal');
    if (['admin', 'auditor', 'accountant'].includes(role)) roles.add('admin');
    if (['secretary_education', 'executive', 'assistant_director'].includes(role)) roles.add('secretary_education');
  }
  return [...roles];
}

/**
 * Recognize an approved vendor bill as expense + payable. This endpoint never
 * marks the bill paid and never creates a bank/cash movement. Settlement is a
 * separate workflow backed by bank evidence.
 */
export async function POST(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return jsonError('Authentication required.', 401);
  if (!(await hasCompletedAccountingTwoFactor(request, principal))) {
    return jsonError('Complete two-factor verification before posting vendor bills.', 403);
  }
  if (String(principal.profile?.status || 'active').toLowerCase() !== 'active') {
    return jsonError('Your account is not active.', 403);
  }
  const role = String(principal.role || '').toLowerCase();
  if (principal.isSuperAdmin || (!CENTRAL_ROLES.includes(role) && !BRANCH_ROLES.includes(role))) {
    return jsonError('You do not have permission to recognize vendor bills.', 403);
  }
  const db = getAdminDb();
  if (!db) return jsonError('Accounting database is unavailable.', 503);

  let body: any;
  try { body = await request.json(); }
  catch { return jsonError('Request body must be valid JSON.', 400); }
  const expenseId = String(body.expenseId || '').trim();
  if (!expenseId || expenseId.length > 180 || expenseId.includes('/')) {
    return jsonError('A valid expense ID is required.', 400);
  }

  const requestedBranch = String(body.branchId || '').trim();
  const ownBranch = String(principal.branchId || principal.profile?.branchId || principal.profile?.branchCode || '').trim();
  if (BRANCH_ROLES.includes(role) && requestedBranch && requestedBranch !== ownBranch) {
    return jsonError('You can only recognize bills for your own branch.', 403);
  }
  const branchId = BRANCH_ROLES.includes(role) ? ownBranch : requestedBranch;
  if (!branchId || branchId.length > 180 || branchId.includes('/')) {
    return jsonError('A valid branch scope is required.', 400);
  }
  if (!canPostAccountingEvent(principal, branchId)) {
    return jsonError('You do not have posting permission for this branch.', 403);
  }

  const expenseRef = db.collection('users').doc(branchId).collection('expenses').doc(expenseId);
  const mappingRef = db.collection('accounting_posting_mappings').doc(branchId);
  const eventId = `vendor_bill_${createHash('sha256').update(`${branchId}|${expenseId}`).digest('hex').slice(0, 40)}`;
  const eventRef = db.collection('accounting_source_events').doc(eventId);
  const journalRef = db.collection('accounting_journal_entries').doc(eventId);
  const exceptionRef = db.collection('accounting_posting_exceptions').doc(eventId);
  const auditRef = db.collection('audit_logs').doc();
  const now = new Date().toISOString();

  try {
    const result = await db.runTransaction(async (tx: any) => {
      const [expenseSnapshot, mappingSnapshot, existingJournal, existingEvent, lockedPeriods] = await Promise.all([
        tx.get(expenseRef), tx.get(mappingRef), tx.get(journalRef), tx.get(eventRef),
        tx.get(db.collection('accounting_periods').where('isLocked', '==', true)),
      ]);
      if (existingJournal.exists) return { status: 'already_posted' };
      if (!expenseSnapshot.exists) return { status: 'not_found', reason: 'Expense / bill record was not found.' };
      const expense = expenseSnapshot.data() || {};
      if (String(expense.branchId || '') !== branchId) {
        return { status: 'forbidden', reason: 'Expense record does not belong to the requested branch.' };
      }
      if (String(expense.status || '').toLowerCase() !== 'approved') {
        return { status: 'not_approved', reason: 'Only finally approved bills can be recognized.' };
      }
      if (String(expense.billStatus || '').toLowerCase() !== 'passed bill') {
        return { status: 'bill_not_passed', reason: 'The bill must be marked Passed Bill before accounting recognition.' };
      }
      if (!Array.isArray(expense.billIds) || expense.billIds.length === 0) {
        return { status: 'missing_evidence', reason: 'Attach at least one supporting bill before accounting recognition.' };
      }
      const amount = Number(expense.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        return { status: 'invalid_amount', reason: 'The approved bill amount must be a positive number.' };
      }

      const completedApprovals = approvalRoles(Array.isArray(expense.approvalHistory) ? expense.approvalHistory : []);
      const requiredApprovals = amount >= 5000
        ? ['principal', 'admin', 'secretary_education']
        : ['principal', 'admin'];
      const missingApprovals = requiredApprovals.filter(item => !completedApprovals.includes(item));
      if (missingApprovals.length) {
        return { status: 'approval_incomplete', reason: `Missing required approvals: ${missingApprovals.join(', ')}.` };
      }

      const mapping = mappingSnapshot.exists ? mappingSnapshot.data() || {} : {};
      const accountingDate = String(expense.date || '').slice(0, 10);
      const lines = [
        { accountId: String(mapping.expenseAccountId || '').trim(), debit: amount, credit: 0, narration: String(expense.description || 'Approved vendor expense').slice(0, 500) },
        { accountId: String(mapping.accountsPayableAccountId || '').trim(), debit: 0, credit: amount, narration: `Payable — ${String(expense.firmName || expense.partyId || 'Vendor').slice(0, 120)}` },
      ];
      const event = {
        eventId, sourceModule: 'vendor_bill', sourceRecordId: expenseId, branchId,
        accountingDate, currency: 'INR', narration: String(expense.description || 'Approved vendor bill').slice(0, 500),
        amount, status: 'approved', postingStatus: 'awaiting_mapping', completedApprovals,
        lines, vendorName: String(expense.firmName || ''), billNumber: String(expense.billNo || ''),
        createdAt: existingEvent.exists ? (existingEvent.data()?.createdAt || now) : now, updatedAt: now,
      };
      const periodRows = lockedPeriods.docs
        .map((doc: any) => ({ id: doc.id, ...(doc.data() || {}) }))
        .filter((period: any) => !period.branchId || period.branchId === 'all' || period.branchId === branchId);
      const validation = validateAccountingSourceEvent(event, { lockedPeriods: periodRows });
      if (!validation.ok) {
        const missingMapping = !lines[0].accountId || !lines[1].accountId;
        if (!missingMapping) return { status: 'blocked', reason: validation.error };
        tx.set(eventRef, { ...event, postingStatus: 'awaiting_mapping', exception: validation.error }, { merge: true });
        tx.set(exceptionRef, {
          eventId, branchId, sourceModule: 'vendor_bill', sourceRecordId: expenseId,
          reason: validation.error, expectedAmount: amount, actualAmount: 0, status: 'open', updatedAt: now,
        }, { merge: true });
        return { status: 'awaiting_mapping', reason: validation.error };
      }

      const journalLines = lines.map((line, index) => ({
        lineNo: index + 1, accountId: line.accountId,
        debit: Number(line.debit.toFixed(2)), credit: Number(line.credit.toFixed(2)),
        narration: line.narration,
      }));
      tx.set(eventRef, { ...event, postingStatus: 'posted', journalEntryId: eventId, postedAt: now, postedBy: principal.uid }, { merge: true });
      tx.create(journalRef, {
        id: eventId, eventId, sourceModule: 'vendor_bill', sourceRecordId: expenseId,
        branchId, accountingDate, currency: 'INR', narration: event.narration,
        lines: journalLines, totalDebit: validation.totalDebit, totalCredit: validation.totalCredit,
        status: 'posted', postedBy: principal.uid, postedRole: role, postedAt: now,
        createdAt: now, idempotencyKey: eventId,
      });
      tx.delete(exceptionRef);
      tx.create(auditRef, {
        action: 'VENDOR_BILL_RECOGNIZED', module: 'accounting', recordId: expenseId,
        accountingEventId: eventId, journalEntryId: eventId, branchId,
        actorUid: principal.uid, actorRole: role, createdAt: now,
        details: { amount, expenseAccountId: lines[0].accountId, accountsPayableAccountId: lines[1].accountId },
      });
      return { status: 'posted', amount };
    });

    return NextResponse.json({ success: true, processed: 1, results: [{ expenseId, ...result }],
      note: 'Bill recognition records expense and accounts payable only. No bank payment or settlement is recorded.' },
      { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[Vendor bill accounting] Failed', error);
    return jsonError('Vendor bill accounting could not be completed.', 500);
  }
}
