import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';
import type { Query, QueryDocumentSnapshot } from 'firebase-admin/firestore';
import {
  buildAuthoritativeTrialBalance,
  type AccountCategory,
  type OpeningBalanceInput,
  type PostedJournalInput,
} from '@/lib/accounting/trial-balance-engine';
import {
  runThreeWayReconciliation,
  type BankStatementRow,
  type TallyStagingRow,
} from '@/lib/accounting/three-way-reconciliation';
import {
  buildAuthoritativeStatements,
  runContinuousFinancialAudit,
  buildCashFlowForecast,
} from '@/lib/accounting/statements-and-audit-engine';

export const dynamic = 'force-dynamic';

const jsonError = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

const CENTRAL_ROLES = ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director', 'head_office'];
const BRANCH_ROLES = ['branch', 'branch_manager', 'principal'];
const PAGE_SIZE = 500;
const MAX_SCAN_DOCS = 10000;

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/**
 * Authoritative Financial Control Centre API (Accounting Management 2.0)
 *
 * Scans all posted double-entry journals via cursor-based batching so official
 * Trial Balance, Income, Expenditure, and Book Bank Balance are never derived
 * from incomplete paginated slices.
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
    return jsonError('You do not have permission to view the Financial Control Centre.', 403);
  }

  const db = getAdminDb();
  if (!db) return jsonError('Accounting database is unavailable.', 503);

  const params = new URL(request.url).searchParams;
  const requestedBranch = String(params.get('branchId') || '').trim();
  const ownBranch = String(
    principal.branchId || principal.profile?.branchId || principal.profile?.branchCode || ''
  ).trim();
  if (isBranchRole && (!ownBranch || (requestedBranch && requestedBranch !== ownBranch))) {
    return jsonError('You can only view the Financial Control Centre for your own branch.', 403);
  }
  const branchId = isBranchRole ? ownBranch : requestedBranch;

  const from = String(params.get('from') || '').trim();
  const to = String(params.get('to') || '').trim();
  if ((from && !validDate(from)) || (to && !validDate(to)) || (from && to && from > to)) {
    return jsonError('Use real YYYY-MM-DD dates and ensure from is not after to.', 400);
  }

  try {
    const journals: PostedJournalInput[] = [];
    let lastDoc: QueryDocumentSnapshot | null = null;
    let isCompleteScan = true;

    while (journals.length < MAX_SCAN_DOCS) {
      let query: Query = db.collection('accounting_journal_entries').where('status', '==', 'posted');
      if (branchId) query = query.where('branchId', '==', branchId);
      if (from) query = query.where('accountingDate', '>=', from);
      if (to) query = query.where('accountingDate', '<=', to);
      query = query.orderBy('accountingDate', 'desc').limit(PAGE_SIZE);
      if (lastDoc) query = query.startAfter(lastDoc);

      const snap = await query.get();
      if (snap.empty) break;

      for (const doc of snap.docs) {
        const d = doc.data() || {};
        if (d.isDemo === true) continue;
        journals.push({
          id: doc.id,
          eventId: d.eventId || null,
          sourceModule: String(d.sourceModule || 'unknown'),
          sourceRecordId: String(d.sourceRecordId || ''),
          branchId: String(d.branchId || ''),
          accountingDate: String(d.accountingDate || ''),
          narration: String(d.narration || ''),
          status: String(d.status || 'posted'),
          isDemo: Boolean(d.isDemo),
          totalDebit: Number(d.totalDebit || 0),
          totalCredit: Number(d.totalCredit || 0),
          lines: Array.isArray(d.lines) ? d.lines : undefined,
        });
      }

      if (snap.docs.length < PAGE_SIZE) break;
      lastDoc = snap.docs[snap.docs.length - 1];
      if (journals.length >= MAX_SCAN_DOCS) {
        isCompleteScan = false;
        break;
      }
    }

    // Load pending source events, open exceptions, Tally unmapped ledgers, opening balances, bank statement rows with cursor pagination
    const scanSupportCollection = async (colName: string): Promise<{ docs: QueryDocumentSnapshot[]; truncated: boolean }> => {
      const docs: QueryDocumentSnapshot[] = [];
      let cursor: QueryDocumentSnapshot | null = null;
      let truncated = false;
      while (docs.length < MAX_SCAN_DOCS) {
        let q: Query = db.collection(colName).orderBy('__name__');
        if (branchId) q = q.where('branchId', '==', branchId);
        if (cursor) q = q.startAfter(cursor);
        const snap = await q.limit(500).get();
        if (snap.empty) break;
        docs.push(...snap.docs);
        cursor = snap.docs[snap.docs.length - 1];
        if (snap.docs.length < 500) break;
      }
      if (docs.length >= MAX_SCAN_DOCS) truncated = true;
      return { docs, truncated };
    };

    const [eventsRes, exceptionsRes, tallyRes, openingRes, bankRes] = await Promise.all([
      scanSupportCollection('accounting_source_events'),
      scanSupportCollection('accounting_posting_exceptions'),
      scanSupportCollection('tally_import_staging'),
      scanSupportCollection('accounting_opening_balances'),
      scanSupportCollection('bank_statement_entries'),
    ]);
    const eventsSnap = { docs: eventsRes.docs };
    const exceptionsSnap = { docs: exceptionsRes.docs };
    const tallySnap = { docs: tallyRes.docs };
    const openingSnap = { docs: openingRes.docs };
    const bankSnap = { docs: bankRes.docs };
    if (eventsRes.truncated || exceptionsRes.truncated || tallyRes.truncated || openingRes.truncated || bankRes.truncated) {
      isCompleteScan = false;
    }

    const missingAccountingEntries = eventsSnap.docs.filter((doc: QueryDocumentSnapshot) => {
      const d = doc.data() || {};
      const st = String(d.postingStatus || d.status || '').toLowerCase();
      return st !== 'posted';
    }).length;

    const openExceptions = exceptionsSnap.docs
      .map((doc: QueryDocumentSnapshot): Record<string, unknown> => ({ id: doc.id, ...(doc.data() || {}) }))
      .filter((item) => String(item.status || 'open') !== 'resolved');

    const unmappedLedgerNames = new Set<string>();
    for (const doc of tallySnap.docs) {
      const d = doc.data() || {};
      if (d.mappingStatus === 'unmapped' || !d.mappedAccountId) {
        const lines = Array.isArray(d.lines) ? d.lines : [];
        for (const line of lines) {
          if (!line.mappedAccountId && line.ledgerName) {
            unmappedLedgerNames.add(String(line.ledgerName));
          }
        }
        if (lines.length === 0 && d.ledgerName) {
          unmappedLedgerNames.add(String(d.ledgerName));
        }
      }
    }

    const openingBalances: OpeningBalanceInput[] = openingSnap.docs.map((doc: QueryDocumentSnapshot) => {
      const d = doc.data() || {};
      return {
        accountId: String(d.accountId || doc.id),
        accountName: String(d.accountName || d.accountId || doc.id),
        category: d.category as AccountCategory | undefined,
        openingDebit: Number(d.openingDebit || 0),
        openingCredit: Number(d.openingCredit || 0),
      };
    });

    const tallyRows: TallyStagingRow[] = tallySnap.docs.map((doc: QueryDocumentSnapshot) => {
      const d = doc.data() || {};
      return {
        id: doc.id,
        branchId: String(d.branchId || ''),
        voucherDate: String(d.voucherDate || d.date || ''),
        voucherNumber: String(d.voucherNumber || ''),
        voucherType: String(d.voucherType || ''),
        amount: Number(d.amount || 0),
        utrNumber: d.utrNumber ? String(d.utrNumber) : undefined,
      };
    });

    const bankRows: BankStatementRow[] = bankSnap.docs.map((doc: QueryDocumentSnapshot) => {
      const d = doc.data() || {};
      return {
        id: doc.id,
        branchId: String(d.branchId || ''),
        transactionDate: String(d.transactionDate || d.date || ''),
        utrNumber: d.utrNumber ? String(d.utrNumber) : undefined,
        description: String(d.description || d.narration || ''),
        creditAmount: Number(d.creditAmount ?? d.credit ?? 0),
        debitAmount: Number(d.debitAmount ?? d.debit ?? 0),
        closingBalance: d.closingBalance !== undefined && d.closingBalance !== null ? Number(d.closingBalance) : null,
      };
    });

    const threeWayReconciliation = runThreeWayReconciliation({
      journals,
      tallyRows,
      bankRows,
    });

    const report = buildAuthoritativeTrialBalance({
      journals,
      openingBalances,
      statementBankBalance: threeWayReconciliation.summary.statementBankBalance,
      missingAccountingEntries: missingAccountingEntries + openExceptions.length,
      unmappedTallyLedgers: unmappedLedgerNames.size,
      isCompleteScan,
    });

    const statements = buildAuthoritativeStatements(report);
    const continuousAudit = runContinuousFinancialAudit(report, threeWayReconciliation);
    const cashFlowForecast = buildCashFlowForecast({ report });

    return NextResponse.json(
      {
        success: true,
        scope: { branchId: branchId || 'all', from: from || null, to: to || null },
        ...report,
        threeWayReconciliation,
        statements,
        continuousAudit,
        cashFlowForecast,
        openExceptions: openExceptions.slice(0, 50),
        generatedAt: new Date().toISOString(),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('[Accounting control-centre] Failed to aggregate authoritative balances', error);
    return jsonError('Unable to load Financial Control Centre.', 500);
  }
}
