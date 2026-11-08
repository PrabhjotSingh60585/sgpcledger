import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';

export const dynamic = 'force-dynamic';

const jsonError = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

const CENTRAL_ROLES = ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director', 'head_office'];
const BRANCH_ROLES = ['branch', 'branch_manager', 'principal'];

function ownBranchId(principal: any): string {
  return String(
    principal.branchId ||
    principal.profile?.branchId ||
    principal.profile?.branchCode ||
    ''
  ).trim();
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function normalizeRows(rows: any[], collectionName: string) {
  return rows
    .map((doc: any) => ({ id: doc.id, ...doc.data() }))
    .filter(Boolean)
    .map((item: any) => {
      if (collectionName === 'accounting_source_events') {
        return {
          id: item.id || item.eventId,
          eventId: item.eventId || item.id,
          sourceModule: String(item.sourceModule || 'unknown'),
          sourceRecordId: String(item.sourceRecordId || ''),
          branchId: String(item.branchId || ''),
          accountingDate: String(item.accountingDate || ''),
          narration: String(item.narration || ''),
          amount: Number(item.amount || 0),
          currency: String(item.currency || 'INR'),
          sourceStatus: String(item.status || 'unknown'),
          postingStatus: String(item.postingStatus || item.status || 'pending'),
          journalEntryId: item.journalEntryId || null,
          exception: item.exception || null,
          createdAt: item.createdAt || null,
          updatedAt: item.updatedAt || null,
        };
      }

      if (collectionName === 'accounting_journal_entries') {
        return {
          id: item.id || item.journalEntryId,
          eventId: item.eventId || null,
          sourceModule: item.sourceModule || 'unknown',
          sourceRecordId: item.sourceRecordId || '',
          branchId: item.branchId || '',
          accountingDate: item.accountingDate || '',
          narration: item.narration || '',
          totalDebit: Number(item.totalDebit || 0),
          totalCredit: Number(item.totalCredit || 0),
          currency: item.currency || 'INR',
          postedAt: item.postedAt || item.createdAt || null,
          status: item.status || 'posted',
        };
      }

      if (collectionName === 'accounting_posting_exceptions') {
        return {
          id: item.id || item.eventId,
          eventId: item.eventId || item.id,
          branchId: item.branchId || '',
          sourceModule: item.sourceModule || 'unknown',
          sourceRecordId: item.sourceRecordId || '',
          reason: item.reason || item.exception || 'Accounting exception requires review.',
          expectedAmount: Number(item.expectedAmount || 0),
          actualAmount: Number(item.actualAmount ?? item.breakdownAmount ?? 0),
          status: item.status || 'open',
          updatedAt: item.updatedAt || item.createdAt || null,
        };
      }

      return item;
    });
}

/**
 * Read-only operational view of the central accounting engine.
 *
 * This endpoint is intended to serve as the authoritative control-centre feed
 * for the accounting engine while keeping page-size responses bounded. Each
 * response includes a date-aware pagination block and the summary of the full
 * filtered result set for the selected branch/date window.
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
    return jsonError('You do not have permission to view the Accounting Engine.', 403);
  }

  const db = getAdminDb();
  if (!db) return jsonError('Accounting database is unavailable.', 503);

  const params = new URL(request.url).searchParams;
  const requestedBranch = String(params.get('branchId') || '').trim();
  const branchId = isBranchRole ? ownBranchId(principal) : requestedBranch;
  if (isBranchRole && (!branchId || (requestedBranch && requestedBranch !== branchId))) {
    return jsonError('You can only view the Accounting Engine for your own branch.', 403);
  }

  const from = String(params.get('from') || '').trim();
  const to = String(params.get('to') || '').trim();
  if ((from && !validDate(from)) || (to && !validDate(to)) || (from && to && from > to)) {
    return jsonError('Use real YYYY-MM-DD dates and ensure from is not after to.', 400);
  }

  const requestedLimit = Number(params.get('limit') || 100);
  const limit = Number.isFinite(requestedLimit)
    ? Math.max(10, Math.min(300, Math.floor(requestedLimit)))
    : 100;
  const cursor = String(params.get('cursor') || '').trim();
  if (cursor.length > 180 || cursor.includes('/')) return jsonError('Invalid pagination cursor.', 400);

  const withScope = (query: any, collectionName: string) => {
    let scopedQuery: any = query;
    if (branchId) scopedQuery = scopedQuery.where('branchId', '==', branchId);
    if (collectionName !== 'accounting_posting_exceptions') {
      if (from) scopedQuery = scopedQuery.where('accountingDate', '>=', from);
      if (to) scopedQuery = scopedQuery.where('accountingDate', '<=', to);
    }
    if (collectionName === 'accounting_posting_exceptions') {
      if (from) scopedQuery = scopedQuery.where('updatedAt', '>=', `${from}T00:00:00.000Z`);
      if (to) scopedQuery = scopedQuery.where('updatedAt', '<=', `${to}T23:59:59.999Z`);
    }
    return scopedQuery.orderBy(collectionName === 'accounting_posting_exceptions' ? 'updatedAt' : 'accountingDate', 'desc');
  };

  const readPage = async (collectionName: string) => {
    let query: any = db.collection(collectionName);
    query = withScope(query, collectionName);
    if (cursor) {
      const cursorDoc = await db.collection(collectionName).doc(cursor).get();
      if (!cursorDoc.exists) {
        return { rows: [], hasMore: false, nextCursor: null, total: 0 };
      }
      query = query.startAfter(cursorDoc);
    }
    const snapshot = await query.limit(limit + 1).get();
    const rows = normalizeRows(snapshot.docs, collectionName);
    const nextCursor = rows.length > limit ? rows[limit]?.id ?? null : null;
    return {
      rows: rows.slice(0, limit),
      hasMore: rows.length > limit,
      nextCursor,
      total: rows.length,
    };
  };

  const readAll = async (collectionName: string) => {
    let query: any = db.collection(collectionName);
    query = withScope(query, collectionName);
    const snapshot = await query.get();
    return normalizeRows(snapshot.docs, collectionName);
  };

  try {
    const [eventsPage, journalsPage, exceptionsPage] = await Promise.all([
      readPage('accounting_source_events'),
      readPage('accounting_journal_entries'),
      readPage('accounting_posting_exceptions'),
    ]);

    const [eventsAll, journalsAll, exceptionsAll] = await Promise.all([
      readAll('accounting_source_events'),
      readAll('accounting_journal_entries'),
      readAll('accounting_posting_exceptions'),
    ]);

    const eventRows = eventsPage.rows
      .filter((event: any) => event && typeof event === 'object')
      .sort((a: any, b: any) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));

    const journalRows = journalsPage.rows
      .filter((entry: any) => entry.status === 'posted')
      .sort((a: any, b: any) => String(b.postedAt || '').localeCompare(String(a.postedAt || '')));

    const exceptionRows = exceptionsPage.rows
      .filter((item: any) => String(item.status || 'open') !== 'resolved')
      .sort((a: any, b: any) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));

    const postedJournals = journalsAll.filter((item: any) => String(item.status || '').toLowerCase() === 'posted');
    const postedEvents = eventsAll.filter((item: any) => String(item.postingStatus || item.status || '').toLowerCase() === 'posted');

    // Aggregates are calculated from the complete branch/date-scoped result set,
    // not just the paginated rows returned to the UI.
    const monthlyMap = new Map<string, { month: string; voucherCount: number; postedValue: number }>();
    for (const journal of postedJournals) {
      const date = String(journal.accountingDate || '');
      const monthKey = /^\\d{4}-\\d{2}/.test(date) ? date.slice(0, 7) : '';
      if (!monthKey) continue;
      const row = monthlyMap.get(monthKey) || { month: monthKey, voucherCount: 0, postedValue: 0 };
      row.voucherCount += 1;
      // A balanced journal's debit total is its transaction value; never add
      // debit and credit together or the same voucher would be counted twice.
      row.postedValue += Number(journal.totalDebit || 0);
      monthlyMap.set(monthKey, row);
    }
    const monthlyActivity = Array.from(monthlyMap.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-12)
      .map((row) => ({ ...row, postedValue: Number(row.postedValue.toFixed(2)) }));

    const moduleMap = new Map<string, { module: string; eventCount: number; postedValue: number }>();
    for (const event of postedEvents) {
      const module = String(event.sourceModule || 'unknown');
      const row = moduleMap.get(module) || { module, eventCount: 0, postedValue: 0 };
      row.eventCount += 1;
      row.postedValue += Number(event.amount || 0);
      moduleMap.set(module, row);
    }
    const sourceModuleTotals = Array.from(moduleMap.values())
      .sort((a, b) => b.postedValue - a.postedValue)
      .map((row) => ({ ...row, postedValue: Number(row.postedValue.toFixed(2)) }));

    const summary = {
      eventsReceived: eventsAll.length,
      posted: postedEvents.length,
      awaitingMapping: eventsAll.filter((item: any) => String(item.postingStatus || item.status || '').toLowerCase() === 'awaiting_mapping').length,
      pending: eventsAll.filter((item: any) => !['posted', 'awaiting_mapping'].includes(String(item.postingStatus || item.status || '').toLowerCase())).length,
      unpostedEvents: eventsAll.filter((item: any) => String(item.postingStatus || item.status || '').toLowerCase() !== 'posted').length,
      postedJournals: postedJournals.length,
      openExceptions: exceptionsAll.filter((item: any) => String(item.status || 'open') !== 'resolved').length,
      debitTotal: Number(postedJournals.reduce((sum: number, item: any) => sum + Number(item.totalDebit || 0), 0).toFixed(2)),
      creditTotal: Number(postedJournals.reduce((sum: number, item: any) => sum + Number(item.totalCredit || 0), 0).toFixed(2)),
      monthlyActivity,
      sourceModuleTotals,
    };

    const counts = { ...summary };

    return NextResponse.json({
      success: true,
      scope: { branchId: branchId || 'all', from: from || null, to: to || null },
      counts,
      summary,
      pagination: {
        limit,
        hasMore: eventsPage.hasMore || journalsPage.hasMore || exceptionsPage.hasMore,
        nextCursor: eventsPage.nextCursor || journalsPage.nextCursor || exceptionsPage.nextCursor || null,
      },
      events: eventRows,
      journals: journalRows,
      exceptions: exceptionRows,
      generatedAt: new Date().toISOString(),
      note: 'This endpoint is date-aware and paginated. Summary totals cover the full filtered result set; page rows are bounded for UI responsiveness. Official balances must still be computed from the complete posted journal ledger and verified opening balances.',
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[Accounting engine] Failed to load control-centre data', error);
    return jsonError('Unable to load Accounting Engine data.', 500);
  }
}
