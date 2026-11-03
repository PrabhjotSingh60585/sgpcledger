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

/**
 * Read-only operational view of the central accounting engine.
 *
 * The dashboard deliberately reads the server-side event, journal and
 * exception collections. It does not infer official balances from module
 * screens or browser storage. Only posted journal entries are authoritative.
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

  const requestedLimit = Number(params.get('limit') || 100);
  const limit = Number.isFinite(requestedLimit)
    ? Math.max(10, Math.min(300, Math.floor(requestedLimit)))
    : 100;

  try {
    const readCollection = async (name: string) => {
      let query: any = db.collection(name);
      if (branchId) query = query.where('branchId', '==', branchId);
      const snapshot = await query.limit(limit).get();
      return snapshot.docs.map((doc: any) => ({ id: doc.id, ...doc.data() }));
    };

    const [events, journals, exceptions] = await Promise.all([
      readCollection('accounting_source_events'),
      readCollection('accounting_journal_entries'),
      readCollection('accounting_posting_exceptions'),
    ]);

    const eventRows = events
      .map((event: any) => ({
        id: event.id || event.eventId,
        eventId: event.eventId || event.id,
        sourceModule: String(event.sourceModule || 'unknown'),
        sourceRecordId: String(event.sourceRecordId || ''),
        branchId: String(event.branchId || ''),
        accountingDate: String(event.accountingDate || ''),
        narration: String(event.narration || ''),
        amount: Number(event.amount || 0),
        currency: String(event.currency || 'INR'),
        sourceStatus: String(event.status || 'unknown'),
        postingStatus: String(event.postingStatus || 'pending'),
        journalEntryId: event.journalEntryId || null,
        exception: event.exception || null,
        createdAt: event.createdAt || null,
        updatedAt: event.updatedAt || null,
      }))
      .sort((a: any, b: any) =>
        String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''))
      );

    const journalRows = journals
      .filter((entry: any) => entry.status === 'posted')
      .map((entry: any) => ({
        id: entry.id,
        eventId: entry.eventId || null,
        sourceModule: entry.sourceModule || 'unknown',
        sourceRecordId: entry.sourceRecordId || '',
        branchId: entry.branchId || '',
        accountingDate: entry.accountingDate || '',
        narration: entry.narration || '',
        totalDebit: Number(entry.totalDebit || 0),
        totalCredit: Number(entry.totalCredit || 0),
        currency: entry.currency || 'INR',
        postedAt: entry.postedAt || null,
      }))
      .sort((a: any, b: any) => String(b.postedAt || '').localeCompare(String(a.postedAt || '')));

    const exceptionRows = exceptions
      .filter((item: any) => String(item.status || 'open') !== 'resolved')
      .map((item: any) => ({
        id: item.id || item.eventId,
        eventId: item.eventId || item.id,
        branchId: item.branchId || '',
        sourceModule: item.sourceModule || 'unknown',
        sourceRecordId: item.sourceRecordId || '',
        reason: item.reason || item.exception || 'Accounting exception requires review.',
        expectedAmount: Number(item.expectedAmount || 0),
        actualAmount: Number(item.actualAmount ?? item.breakdownAmount ?? 0),
        status: item.status || 'open',
        updatedAt: item.updatedAt || null,
      }))
      .sort((a: any, b: any) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));

    const counts = {
      eventsReceived: eventRows.length,
      posted: eventRows.filter((item: any) => item.postingStatus === 'posted').length,
      awaitingMapping: eventRows.filter((item: any) => item.postingStatus === 'awaiting_mapping').length,
      pending: eventRows.filter((item: any) => !['posted', 'awaiting_mapping'].includes(item.postingStatus)).length,
      postedJournals: journalRows.length,
      openExceptions: exceptionRows.length,
      debitTotal: Number(journalRows.reduce((sum: number, item: any) => sum + item.totalDebit, 0).toFixed(2)),
      creditTotal: Number(journalRows.reduce((sum: number, item: any) => sum + item.totalCredit, 0).toFixed(2)),
    };

    return NextResponse.json({
      success: true,
      scope: { branchId: branchId || 'all' },
      counts,
      events: eventRows,
      journals: journalRows,
      exceptions: exceptionRows,
      generatedAt: new Date().toISOString(),
      note: 'Counts cover the latest bounded records returned by this endpoint. Official balances must be calculated from the complete posted journal ledger, not these queue counts.',
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[Accounting engine] Failed to load control-centre data', error);
    return jsonError('Unable to load Accounting Engine data.', 500);
  }
}
