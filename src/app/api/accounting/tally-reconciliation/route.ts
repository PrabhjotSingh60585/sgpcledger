import { createHash } from 'crypto';
import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';

export const dynamic = 'force-dynamic';

const CENTRAL_ROLES = ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director', 'head_office'];
const BRANCH_ROLES = ['branch', 'branch_manager', 'principal'];

const jsonError = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);
const paise = (value: number) => Math.round((Number(value) || 0) * 100) / 100;

async function authorize(request: Request, requireTwoFactor: boolean) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return { error: jsonError('Authentication required.', 401) };
  if (requireTwoFactor && !(await hasCompletedAccountingTwoFactor(request, principal))) {
    return { error: jsonError('Complete two-factor verification before signing off reconciliation.', 403) };
  }
  const role = String(principal.role || '').toLowerCase();
  if (principal.isSuperAdmin || (!CENTRAL_ROLES.includes(role) && !BRANCH_ROLES.includes(role))) {
    return { error: jsonError('You do not have permission to reconcile Tally against the ERP ledger.', 403) };
  }
  if (String((principal as any).profile?.status || 'active').toLowerCase() !== 'active') {
    return { error: jsonError('Your account is not active.', 403) };
  }
  return { principal, role, isBranchRole: BRANCH_ROLES.includes(role) };
}

function resolveBranch(
  requestedBranch: string,
  principal: any,
  isBranchRole: boolean
): { branchId: string } | { error: NextResponse } {
  const ownBranch = String(principal.branchId || principal.profile?.branchId || principal.profile?.branchCode || '').trim();
  if (requestedBranch && (requestedBranch.length > 180 || requestedBranch.includes('/'))) {
    return { error: jsonError('Invalid branch scope.', 400) };
  }
  if (isBranchRole && (!ownBranch || (requestedBranch && requestedBranch !== ownBranch))) {
    return { error: jsonError('You can only reconcile your own branch.', 403) };
  }
  return { branchId: isBranchRole ? ownBranch : requestedBranch };
}

/**
 * Phase 5: posted ERP ledger totals per account for a period, so they can be
 * compared with a Tally trial balance. Paginated over posted journal entries.
 */
export async function GET(request: Request) {
  const auth = await authorize(request, false);
  if ('error' in auth) return auth.error;

  const params = new URL(request.url).searchParams;
  const branch = resolveBranch(String(params.get('branchId') || '').trim(), auth.principal, auth.isBranchRole);
  if ('error' in branch) return branch.error;

  const from = String(params.get('from') || '').trim();
  const to = String(params.get('to') || '').trim();
  if (!validDate(from) || !validDate(to) || from > to) {
    return jsonError('Provide a valid YYYY-MM-DD period where from is not after to.', 400);
  }

  const db = getAdminDb();
  if (!db) return jsonError('Accounting database is unavailable.', 503);

  try {
    const totals = new Map<string, { debit: number; credit: number; lines: number; lastEntryDate: string }>();
    let scanned = 0;
    let cursor: any = null;
    let truncated = false;

    // Bounded scan: 40 pages × 300 entries. Beyond that the caller is told to narrow the period.
    for (let page = 0; page < 40; page += 1) {
      let query: any = db
        .collection('accounting_journal_entries')
        .where('status', '==', 'posted')
        .where('accountingDate', '>=', from)
        .where('accountingDate', '<=', to);
      if (branch.branchId) query = query.where('branchId', '==', branch.branchId);
      query = query.orderBy('accountingDate', 'asc').limit(300);
      if (cursor) query = query.startAfter(cursor);

      const snapshot = await query.get();
      if (!snapshot.size) break;
      scanned += snapshot.size;

      snapshot.docs.forEach((doc: any) => {
        const entry = doc.data() || {};
        const entryDate = String(entry.accountingDate || '');
        (Array.isArray(entry.lines) ? entry.lines : []).forEach((line: any) => {
          const accountId = String(line?.accountId || '').trim();
          if (!accountId) return;
          const current = totals.get(accountId) || { debit: 0, credit: 0, lines: 0, lastEntryDate: '' };
          current.debit += Number(line.debit || 0);
          current.credit += Number(line.credit || 0);
          current.lines += 1;
          if (entryDate > current.lastEntryDate) current.lastEntryDate = entryDate;
          totals.set(accountId, current);
        });
      });

      cursor = snapshot.docs[snapshot.docs.length - 1];
      if (snapshot.size < 300) break;
      if (page === 39) truncated = true;
    }

    return NextResponse.json(
      {
        success: true,
        branchId: branch.branchId || null,
        from,
        to,
        scannedEntries: scanned,
        truncated,
        totals: Array.from(totals.entries()).map(([accountId, value]) => ({
          accountId,
          debit: paise(value.debit),
          credit: paise(value.credit),
          net: paise(value.debit - value.credit),
          lines: value.lines,
          lastEntryDate: value.lastEntryDate || null,
        })),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('[Tally reconciliation] Ledger aggregation failed', error);
    return jsonError('Unable to read posted ERP ledger totals for this period.', 500);
  }
}

function signoffLockId(branchId: string, financialYear: string): string {
  return `${branchId}_${financialYear}`.replace(/[/\s]+/g, '-');
}

/** Governance: a central role reopens a locked period (the sign-off record is kept). */
export async function DELETE(request: Request) {
  const auth = await authorize(request, true);
  if ('error' in auth) return auth.error;
  if (!auth.principal.isSuperAdmin && !['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director', 'head_office'].includes(auth.role)) {
    return jsonError('Only central finance roles may reopen a reconciled period.', 403);
  }

  const db = getAdminDb();
  if (!db) return jsonError('Accounting database is unavailable.', 503);

  let body: any;
  try {
    body = await request.json();
  } catch {
    return jsonError('Invalid JSON body.', 400);
  }

  const branch = resolveBranch(String(body.branchId || '').trim(), auth.principal, auth.isBranchRole);
  if ('error' in branch) return branch.error;
  const branchId = branch.branchId || String(auth.principal.branchId || '').trim();
  const financialYear = String(body.financialYear || '').trim().slice(0, 20) || 'ALL';
  const reason = String(body.reason || '').trim().slice(0, 500);
  if (!branchId) return jsonError('A branch is required to reopen a reconciled period.', 400);
  if (!reason) return jsonError('A reason is required to reopen a locked period.', 400);

  const actor = String(auth.principal.profile?.name || auth.principal.authEmail || auth.principal.uid || 'unknown');
  try {
    await db.collection('tally_reconciliation_locks').doc(signoffLockId(branchId, financialYear)).set(
      {
        branchId,
        financialYear,
        locked: false,
        reopenedAt: new Date().toISOString(),
        reopenedBy: actor,
        reopenReason: reason,
      },
      { merge: true }
    );
    await db.collection('audit_logs').add({
      action: 'tally_reconciliation_reopen',
      actor,
      actorUid: String(auth.principal.uid || ''),
      branchId,
      financialYear,
      reason,
      createdAt: new Date().toISOString(),
    });
    return NextResponse.json({ success: true, locked: false });
  } catch (error) {
    console.error('[Tally reconciliation] Reopen failed', error);
    return jsonError('Unable to reopen the reconciled period.', 500);
  }
}

/**
 * Phase 5/6: sign off (and lock) a reconciled period. Differences must be
 * acknowledged explicitly, and the stored digest makes later tampering visible.
 */
export async function POST(request: Request) {
  const auth = await authorize(request, true);
  if ('error' in auth) return auth.error;

  const db = getAdminDb();
  if (!db) return jsonError('Accounting database is unavailable.', 503);

  let body: any;
  try {
    body = await request.json();
  } catch {
    return jsonError('Invalid JSON body.', 400);
  }

  const branch = resolveBranch(String(body.branchId || '').trim(), auth.principal, auth.isBranchRole);
  if ('error' in branch) return branch.error;
  const branchId = branch.branchId || String(auth.principal.branchId || '').trim();
  if (!branchId) return jsonError('A branch is required to sign off reconciliation.', 400);

  const from = String(body.from || '').trim();
  const to = String(body.to || '').trim();
  if (!validDate(from) || !validDate(to) || from > to) {
    return jsonError('Provide a valid period (from/to) to sign off.', 400);
  }

  const rows = (Array.isArray(body.rows) ? body.rows : [])
    .map((row: any) => {
      const source = ['both', 'tally-only', 'erp-only'].includes(row.source) ? row.source : 'both';
      // A Tally line with no ERP head has no ERP side at all: the whole balance is the difference.
      const erpNet = source === 'tally-only' ? 0 : paise(row.erpNet);
      const tallyNet = paise(row.tallyNet);
      return {
        accountId: String(row.accountId || '').trim(),
        code: String(row.code || '').trim(),
        name: String(row.name || '').trim().slice(0, 200),
        erpNet,
        tallyNet,
        difference: paise(tallyNet - erpNet),
        source,
      };
    })
    .filter((row: any) => row.accountId);

  if (!rows.length) return jsonError('No reconciled rows were supplied.', 400);

  const unmatchedTallyRows = rows.filter((row: any) => row.source === 'tally-only');
  const unmatchedTallyAmount = paise(
    unmatchedTallyRows.reduce((sum: number, row: any) => sum + Math.abs(row.difference), 0)
  );
  const totalAbsDifference = paise(rows.reduce((sum: number, row: any) => sum + Math.abs(row.difference), 0));
  const tolerance = Math.max(0, paise(body.tolerance ?? 1));
  const acknowledge = body.acknowledgeDifferences === true;
  // Unmatched Tally ledgers require an explicit acknowledgement on their own, so a
  // small or zero balance cannot slip past the tolerance and get locked silently.
  const requiresAcknowledgement = totalAbsDifference > tolerance || unmatchedTallyRows.length > 0;
  if (requiresAcknowledgement && !acknowledge) {
    const unmatchedNote = unmatchedTallyRows.length
      ? ` ₹${unmatchedTallyAmount.toFixed(2)} of it sits in ${unmatchedTallyRows.length} Tally ledger${unmatchedTallyRows.length === 1 ? '' : 's'} with no ERP head.`
      : '';
    const message = totalAbsDifference > tolerance
      ? `Unreconciled difference of ₹${totalAbsDifference.toFixed(2)} exceeds the ₹${tolerance.toFixed(2)} tolerance.${unmatchedNote} Acknowledge the differences to sign off.`
      : `${unmatchedTallyRows.length} Tally ledger${unmatchedTallyRows.length === 1 ? '' : 's'} with no matching ERP head (₹${unmatchedTallyAmount.toFixed(2)}) must be acknowledged before sign-off.`;
    return jsonError(message, 409);
  }

  const financialYear = String(body.financialYear || '').trim().slice(0, 20) || 'ALL';
  const docId = `${branchId}_${from}_${to}`.replace(/[/\s]+/g, '-');
  const digest = createHash('sha256')
    .update(JSON.stringify(rows.map((row: any) => [row.accountId, row.erpNet, row.tallyNet])))
    .digest('hex');
  const actor = String(auth.principal.profile?.name || auth.principal.authEmail || auth.principal.uid || 'unknown');

  try {
    const docRef = db.collection('tally_reconciliation_signoffs').doc(docId);
    await docRef.set({
      branchId,
      financialYear,
      from,
      to,
      rows,
      rowCount: rows.length,
      totalAbsDifference,
      unmatchedTallyCount: unmatchedTallyRows.length,
      unmatchedTallyAmount,
      tolerance,
      digest,
      locked: true,
      signedOffBy: actor,
      signedOffByUid: String(auth.principal.uid || ''),
      signedOffAt: new Date().toISOString(),
      acknowledgedDifferences: acknowledge && requiresAcknowledgement,
    });
    await db.collection('tally_reconciliation_locks').doc(`${branchId}_${financialYear}`.replace(/[/\s]+/g, '-')).set({
      branchId,
      financialYear,
      from,
      to,
      locked: true,
      signoffId: docId,
      digest,
      lockedAt: new Date().toISOString(),
      lockedBy: actor,
    });
    await db.collection('audit_logs').add({
      action: 'tally_reconciliation_signoff',
      actor,
      actorUid: String(auth.principal.uid || ''),
      branchId,
      financialYear,
      from,
      to,
      rowCount: rows.length,
      totalAbsDifference,
      unmatchedTallyCount: unmatchedTallyRows.length,
      unmatchedTallyAmount,
      digest,
      createdAt: new Date().toISOString(),
    });
    return NextResponse.json({ success: true, id: docId, digest, totalAbsDifference, locked: true });
  } catch (error) {
    console.error('[Tally reconciliation] Sign-off failed', error);
    return jsonError('Unable to store the reconciliation sign-off.', 500);
  }
}
