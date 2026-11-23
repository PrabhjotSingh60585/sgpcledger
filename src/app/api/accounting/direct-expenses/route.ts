import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const respond = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status, headers: { 'Cache-Control': 'no-store' } });

const FINANCE_ROLES = new Set([
  'superadmin', 'super_admin', 'super-admin', 'developer',
  'admin', 'auditor', 'executive', 'secretary_education', 'assistant_director',
  'head_office', 'branch', 'branch_manager', 'branch_head', 'branch_admin',
  'principal', 'accounts_officer', 'accountant',
]);
const CENTRAL_ROLES = new Set([
  'superadmin', 'super_admin', 'super-admin', 'developer',
  'admin', 'auditor', 'executive', 'secretary_education', 'assistant_director', 'head_office',
]);
const norm = (value: unknown) => String(value || '').trim().toLowerCase();

/**
 * Branch-scoped view of already POSTED Tally expense voucher lines.
 *
 * The current chart of accounts decides whether a debit or credit belongs to
 * an Expense account. Journal lines preserve original Tally ledger identities.
 * Day Book lines are only a fallback for Tally imports lacking a posted JV.
 * This endpoint never reads unapproved staging rows or mutates ERP data.
 */
export async function GET(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return respond('Authentication is required.', 401);
  const db = getAdminDb();
  if (!db) return respond('Accounting database is unavailable.', 503);

  // getRequestPrincipal supports legacy fallback roles for other workflows.
  // Never grant financial access based on a fallback: verify the stored role.
  const verifiedProfile = await db.collection('users').doc(principal.uid).get();
  if (!verifiedProfile.exists) return respond('Verified finance profile is required.', 403);
  const profile = verifiedProfile.data() || {};
  const role = norm(profile.role || profile.systemRole).replace(/[\s-]/g, '_');
  if (!FINANCE_ROLES.has(role) || norm(profile.status || 'active') !== 'active') {
    return respond('Finance permission is required.', 403);
  }
  if (profile.twoFactorEnabled !== true || !(await hasCompletedAccountingTwoFactor(request, principal))) {
    return respond('Enable and complete two-factor verification before viewing the ledger.', 403);
  }

  const branchId = new URL(request.url).searchParams.get('branchId')?.trim() || '';
  if (!branchId || branchId.length > 180 || !/^[a-zA-Z0-9_-]+$/.test(branchId)) {
    return respond('Select a valid institution before loading its ledger.', 400);
  }
  const ownBranch = String(profile.branchId || profile.branchCode || '').trim();
  if (!CENTRAL_ROLES.has(role) && (!ownBranch || ownBranch !== branchId)) {
    return respond('You can only view your own institution.', 403);
  }

  try {
    const base = db.collection('branch_accounting_store').doc(branchId).collection('datasets');
    const [dayBookSnap, journalSnap, accountsSnap] = await Promise.all([
      base.doc('day_book').get(),
      base.doc('journal_vouchers').get(),
      base.doc('chart_of_accounts').get(),
    ]);
    const entries: any[] = Array.isArray(dayBookSnap.data()?.entries) ? dayBookSnap.data()!.entries : [];
    const journals: any[] = Array.isArray(journalSnap.data()?.vouchers) ? journalSnap.data()!.vouchers : [];
    const accounts: any[] = Array.isArray(accountsSnap.data()?.accounts) ? accountsSnap.data()!.accounts : [];
    const accountsById = new Map<string, any>();
    const expenseNames = new Set<string>();
    for (const account of accounts) {
      if (!account || norm(account.category) !== 'expense') continue;
      if (account.id) accountsById.set(String(account.id), account);
      for (const name of [account.name, account.tallyLedgerName]) {
        if (norm(name)) expenseNames.add(norm(name));
      }
    }

    type LedgerRow = {
      id: string; date: string; voucherNumber: string; voucherType: string;
      tallyLedger: string; budgetHead: string; narration: string; amount: number;
      paymentMode: string; reference: string; source: 'TALLY';
    };
    const rows: LedgerRow[] = [];
    const seenIds = new Set<string>();
    const postedVoucherKeys = new Set<string>();
    let excluded = 0;

    // Prefer line-level journals: they hold each original Tally account name,
    // including multiple expense heads in a single balanced voucher.
    for (const voucher of journals) {
      if (!voucher || voucher.isReversal || !['posted', 'reconciled', 'closed'].includes(norm(voucher.status))) continue;
      if (voucher.branchId && String(voucher.branchId) !== branchId) continue;
      const lines: any[] = Array.isArray(voucher.entries) ? voucher.entries : [];
      if (!lines.length || !lines.every(line => line?.accountingSource === 'TALLY')) continue;
      const key = String(voucher.date || '') + '|' + String(voucher.voucherNumber || '');
      postedVoucherKeys.add(key);
      for (const [index, line] of lines.entries()) {
        const account = accountsById.get(String(line.accountId || ''));
        if (!account) continue;
        const amount = Number(line.debit || 0) - Number(line.credit || 0);
        if (!Number.isFinite(amount) || Math.abs(amount) < 0.005) continue;
        const id = String(voucher.id || '') + ':' + String(line.id || index);
        if (!voucher.id || seenIds.has(id)) continue;
        seenIds.add(id);
        rows.push({
          id,
          date: String(voucher.date || ''),
          voucherNumber: String(line.tallyVoucherNumber || voucher.voucherNumber || ''),
          voucherType: String(voucher.voucherType || 'Journal'),
          tallyLedger: String(line.tallyLedgerName || ''),
          budgetHead: String(line.erpBudgetHeadName || account.name || ''),
          narration: String(line.particulars || voucher.narration || ''),
          amount,
          paymentMode: 'Tally',
          reference: String(voucher.referenceNumber || ''),
          source: 'TALLY',
        });
      }
    }

    // Legacy imports may have a Day Book row but no journal; count it once.
    for (const entry of entries) {
      if (!entry || entry.accountingSource !== 'TALLY' || entry.isReversal ||
          entry.reconciliationStatus === 'superseded') continue;
      if (entry.branchId && String(entry.branchId) !== branchId) continue;
      const voucherType = norm(entry.voucherType || entry.type);
      if (!['payment', 'journal'].includes(voucherType)) continue;
      const key = String(entry.date || '') + '|' +
        String(entry.tallyVoucherNumber || entry.voucherNumber || entry.voucherNo || '');
      if (postedVoucherKeys.has(key)) continue;
      const debit = String(entry.debitAccount || '').trim();
      const credit = String(entry.creditAccount || '').trim();
      const debitExpense = expenseNames.has(norm(debit));
      const creditExpense = expenseNames.has(norm(credit));
      // Ambiguous paired/multi-ledger rows need a split JV, not an estimate.
      if (debitExpense === creditExpense) { excluded += 1; continue; }
      const rawAmount = Number(entry.amount);
      if (!Number.isFinite(rawAmount) || rawAmount <= 0) { excluded += 1; continue; }
      const id = String(entry.id || '');
      if (!id || seenIds.has(id)) { excluded += 1; continue; }
      seenIds.add(id);
      const name = debitExpense ? debit : credit;
      rows.push({
        id,
        date: String(entry.date || ''),
        voucherNumber: String(entry.tallyVoucherNumber || entry.voucherNumber || entry.voucherNo || ''),
        voucherType: String(entry.voucherType || entry.type || ''),
        tallyLedger: String(entry.tallyLedgerName || ''),
        budgetHead: String(entry.erpBudgetHeadName || name),
        narration: String(entry.particulars || ''),
        amount: debitExpense ? rawAmount : -rawAmount,
        paymentMode: String(entry.paymentMode || ''),
        reference: String(entry.chequeOrRefNo || ''),
        source: 'TALLY',
      });
    }
    rows.sort((a, b) => b.date.localeCompare(a.date) || a.voucherNumber.localeCompare(b.voucherNumber));
    const status = !entries.length && !journals.length ? 'NO_POSTED_TALLY_DATA' : 'POSTED_TALLY_ONLY';
    return NextResponse.json({ success: true, branchId, rows, excluded, status },
      { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[Direct expenses] Unable to read posted Tally expense ledger:', error);
    return respond('Unable to load verified Tally accounting entries.', 500);
  }
}
