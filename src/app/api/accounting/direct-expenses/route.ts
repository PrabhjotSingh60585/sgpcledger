import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const respond = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status, headers: { 'Cache-Control': 'no-store' } });

/**
 * Strictly read-only, branch-scoped Tally expense register.
 * Never reads ERP-created expenses as accounting actuals, never writes a voucher,
 * and never treats unapproved tally_import_staging rows as posted transactions.
 */
export async function GET(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return respond('Authentication is required.', 401);
  const role = String(principal.role || '').toLowerCase().replace(/[\s-]/g, '_');
  const authorized = principal.isManagement || ['accountant', 'accounts_officer', 'auditor'].includes(role);
  if (!authorized || String(principal.profile?.status || 'active').toLowerCase() !== 'active') {
    return respond('Finance permission is required.', 403);
  }
  if (!(await hasCompletedAccountingTwoFactor(request, principal))) {
    return respond('Complete two-factor verification before viewing the ledger.', 403);
  }
  const requestedBranch = new URL(request.url).searchParams.get('branchId')?.trim() || '';
  if (!requestedBranch || requestedBranch.length > 180 || !/^[a-zA-Z0-9_-]+$/.test(requestedBranch)) {
    return respond('Select a valid institution before loading its ledger.', 400);
  }
  const ownBranch = String(principal.branchId || principal.profile?.branchId || principal.profile?.branchCode || '').trim();
  const central = principal.isSuperAdmin || principal.isAdmin || principal.isExecutive ||
    ['auditor', 'head_office', 'secretary_education', 'assistant_director'].includes(role);
  if (!central && (!ownBranch || ownBranch !== requestedBranch)) {
    return respond('You can only view your own institution.', 403);
  }
  const db = getAdminDb();
  if (!db) return respond('Accounting database is unavailable.', 503);

  try {
    const base = db.collection('branch_accounting_store').doc(requestedBranch).collection('datasets');
    const [dayBookSnap, accountsSnap] = await Promise.all([
      base.doc('day_book').get(),
      base.doc('chart_of_accounts').get(),
    ]);
    const entries = dayBookSnap.data()?.entries;
    const accounts = accountsSnap.data()?.accounts;
    if (!Array.isArray(entries)) {
      return NextResponse.json({ success: true, branchId: requestedBranch, rows: [], excluded: 0, status: 'NO_POSTED_TALLY_DATA' },
        { headers: { 'Cache-Control': 'no-store' } });
    }
    const expenseNames = new Set<string>();
    for (const account of Array.isArray(accounts) ? accounts : []) {
      if (String(account?.category || '').toLowerCase() !== 'expense') continue;
      for (const name of [account.name, account.tallyLedgerName]) {
        if (typeof name === 'string' && name.trim()) expenseNames.add(name.trim().toLowerCase());
      }
    }
    const rows: Array<{
      id: string; date: string; voucherNumber: string; voucherType: string;
      tallyLedger: string; budgetHead: string; narration: string; amount: number;
      paymentMode: string; reference: string; source: 'TALLY';
    }> = [];
    let excluded = 0;
    const seen = new Set<string>();
    for (const entry of entries) {
      if (entry?.accountingSource !== 'TALLY' || entry?.isReversal || entry?.reconciliationStatus === 'superseded') continue;
      if (entry.branchId && String(entry.branchId) !== requestedBranch) continue;
      const voucherType = String(entry.voucherType || entry.type || '').toLowerCase();
      if (!['payment', 'journal'].includes(voucherType)) continue;
      const debit = String(entry.debitAccount || '').trim();
      const credit = String(entry.creditAccount || '').trim();
      const mappedHead = String(entry.erpBudgetHeadName || '').trim();
      const debitExpense = expenseNames.has(debit.toLowerCase()) ||
        (mappedHead && expenseNames.has(mappedHead.toLowerCase()));
      const creditExpense = expenseNames.has(credit.toLowerCase());
      // A Day Book row with two expense accounts cannot be safely split
      // into independent ledger lines: classify it in Tally's JV view first.
      if (debitExpense === creditExpense) { excluded += 1; continue; }
      const rawAmount = Number(entry.amount);
      if (!Number.isFinite(rawAmount) || rawAmount <= 0) { excluded += 1; continue; }
      // Credit to an expense account reduces actual expenditure.
      const amount = debitExpense ? rawAmount : -rawAmount;
      const id = String(entry.id || '');
      if (!id || seen.has(id)) { excluded += 1; continue; }
      seen.add(id);
      rows.push({
        id,
        date: String(entry.date || ''),
        voucherNumber: String(entry.tallyVoucherNumber || entry.voucherNumber || entry.voucherNo || ''),
        voucherType: String(entry.voucherType || entry.type || ''),
        tallyLedger: String(entry.tallyLedgerName || (debitExpense ? debit : credit)),
        budgetHead: mappedHead || (debitExpense ? debit : credit),
        narration: String(entry.particulars || ''),
        amount,
        paymentMode: String(entry.paymentMode || ''),
        reference: String(entry.chequeOrRefNo || ''),
        source: 'TALLY',
      });
    }
    rows.sort((a, b) => b.date.localeCompare(a.date) || a.voucherNumber.localeCompare(b.voucherNumber));
    return NextResponse.json({ success: true, branchId: requestedBranch, rows, excluded, status: 'POSTED_TALLY_ONLY' },
      { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[Direct expenses] Unable to read Tally expense ledger:', error);
    return respond('Unable to load verified Tally accounting entries.', 500);
  }
}
