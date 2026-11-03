import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';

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
 * Paginated account activity derived only from posted server-side journal lines.
 * Page totals are deliberately labelled as page totals; they are not opening or
 * closing balances. Consumers must retrieve all pages and apply verified
 * opening balances before publishing an official trial balance or statement.
 */
export async function GET(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return jsonError('Authentication required.', 401);
  if (!(await hasCompletedAccountingTwoFactor(request, principal))) {
    return jsonError('Complete two-factor verification before viewing financial data.', 403);
  }

  const role = String(principal.role || '').toLowerCase();
  const isBranchRole = BRANCH_ROLES.includes(role);
  if (principal.isSuperAdmin || (!CENTRAL_ROLES.includes(role) && !isBranchRole)) {
    return jsonError('You do not have permission to view the General Ledger.', 403);
  }

  const db = getAdminDb();
  if (!db) return jsonError('Accounting database is unavailable.', 503);

  const params = new URL(request.url).searchParams;
  const requestedBranch = String(params.get('branchId') || '').trim();
  const ownBranch = String(principal.branchId || principal.profile?.branchId || principal.profile?.branchCode || '').trim();
  if (isBranchRole && (!ownBranch || (requestedBranch && requestedBranch !== ownBranch))) {
    return jsonError('You can only view your own branch ledger.', 403);
  }
  const branchId = isBranchRole ? ownBranch : requestedBranch;
  const accountId = String(params.get('accountId') || '').trim();
  if (!accountId || accountId.length > 180 || accountId.includes('/')) {
    return jsonError('A valid Chart of Accounts accountId is required.', 400);
  }

  const from = String(params.get('from') || '').trim();
  const to = String(params.get('to') || '').trim();
  if ((from && !validDate(from)) || (to && !validDate(to)) || (from && to && from > to)) {
    return jsonError('Use real YYYY-MM-DD dates and ensure from is not after to.', 400);
  }

  const requestedLimit = Number(params.get('limit') || 100);
  const limit = Number.isFinite(requestedLimit) ? Math.max(1, Math.min(300, Math.floor(requestedLimit))) : 100;
  const cursor = String(params.get('cursor') || '').trim();
  if (cursor.length > 180 || cursor.includes('/')) return jsonError('Invalid pagination cursor.', 400);

  try {
    let query: any = db.collection('accounting_journal_entries').where('status', '==', 'posted');
    if (branchId) query = query.where('branchId', '==', branchId);
    if (from) query = query.where('accountingDate', '>=', from);
    if (to) query = query.where('accountingDate', '<=', to);
    query = query.orderBy('accountingDate', 'desc');

    if (cursor) {
      const cursorSnapshot = await db.collection('accounting_journal_entries').doc(cursor).get();
      const cursorData = cursorSnapshot.data() || {};
      const cursorDate = String(cursorData.accountingDate || '');
      // The cursor marks the last journal document scanned, not necessarily
      // one containing this account. Sparse accounts legitimately have pages
      // where intermediate journals contain no matching account line.
      if (!cursorSnapshot.exists || cursorData.status !== 'posted' ||
          (branchId && cursorData.branchId !== branchId) ||
          (from && cursorDate < from) || (to && cursorDate > to)) {
        return jsonError('Pagination cursor is not valid for this ledger scope.', 400);
      }
      query = query.startAfter(cursorSnapshot);
    }

    const snapshot = await query.limit(limit + 1).get();
    const hasMore = snapshot.docs.length > limit;
    const pageDocs = hasMore ? snapshot.docs.slice(0, limit) : snapshot.docs;
    const rows: any[] = [];
    let pageDebit = 0;
    let pageCredit = 0;

    for (const doc of pageDocs) {
      const entry = doc.data() || {};
      const matchingLines = (Array.isArray(entry.lines) ? entry.lines : [])
        .filter((line: any) => String(line.accountId || '') === accountId)
        .map((line: any) => ({
          lineNo: Number(line.lineNo || 0),
          debit: Number(line.debit || 0),
          credit: Number(line.credit || 0),
          narration: String(line.narration || entry.narration || '').slice(0, 500),
        }));
      if (!matchingLines.length) continue;
      for (const line of matchingLines) {
        pageDebit += line.debit;
        pageCredit += line.credit;
      }
      rows.push({
        journalEntryId: doc.id,
        eventId: entry.eventId || null,
        sourceModule: entry.sourceModule || 'unknown',
        sourceRecordId: entry.sourceRecordId || '',
        accountingDate: entry.accountingDate || '',
        branchId: entry.branchId || '',
        narration: String(entry.narration || '').slice(0, 1000),
        currency: entry.currency || 'INR',
        postedAt: entry.postedAt || null,
        lines: matchingLines,
      });
    }

    const lastDoc = pageDocs[pageDocs.length - 1];
    return NextResponse.json({
      success: true,
      scope: { branchId: branchId || 'all', accountId, from: from || null, to: to || null },
      rows,
      pagination: { limit, hasMore, nextCursor: hasMore && lastDoc ? lastDoc.id : null },
      pageTotals: {
        debit: Number(pageDebit.toFixed(2)),
        credit: Number(pageCredit.toFixed(2)),
        netDebit: Number((pageDebit - pageCredit).toFixed(2)),
      },
      note: 'Page totals only. This endpoint does not calculate opening/closing balances or an official trial balance. Retrieve every page and reconcile opening balances before publishing official statements.',
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[Accounting ledger] Failed to load account activity', error);
    return jsonError('Unable to load posted account activity.', 500);
  }
}
