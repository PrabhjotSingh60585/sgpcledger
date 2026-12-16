import { createHash } from 'crypto';
import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';

export const dynamic = 'force-dynamic';

const CENTRAL_ROLES = ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director', 'head_office'];
const jsonError = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

type TallyVoucherInput = {
  voucherType?: string;
  voucherNumber?: string;
  date?: string;
  amount?: number;
  direction?: 'income' | 'expenditure' | 'transfer' | 'journal';
  narration?: string;
  partyLedger?: string;
  debitLedger?: string;
  creditLedger?: string;
  rawXml?: string;
  ledgerEntries?: { ledgerName?: string; amount?: number; side?: 'debit' | 'credit' }[];
};

/**
 * Immutable Tally voucher staging boundary.
 *
 * Staging is intentionally not posting: no journal is created and no official
 * report/balance changes. An auditor must map accounts and reconcile each
 * voucher before a separate approved accounting source event can be posted.
 */
export async function POST(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return jsonError('Authentication required.', 401);

  const role = String(principal.role || '').toLowerCase();
  const isAuthorized =
    principal.isSuperAdmin ||
    principal.isAdmin ||
    principal.isExecutive ||
    principal.isManagement ||
    CENTRAL_ROLES.includes(role) ||
    ['branch', 'branch_manager', 'principal', 'accounts_officer', 'accountant'].includes(role);

  if (!isAuthorized) {
    return jsonError('Only authorised finance roles may stage Tally vouchers.', 403);
  }
  if (String(principal.profile?.status || 'active').toLowerCase() !== 'active') {
    return jsonError('Your account is not active.', 403);
  }
  // Do not permit a missing/invalid second-factor claim to bypass finance controls.
  if (!(await hasCompletedAccountingTwoFactor(request, principal))) {
    return jsonError('Complete two-factor verification before staging Tally data.', 403);
  }

  const db = getAdminDb();
  if (!db) return jsonError('Accounting database is unavailable.', 503);

  let body: any;
  try { body = await request.json(); }
  catch { return jsonError('Request body must be valid JSON.', 400); }

  const branchId = String(body.branchId || '').trim();
  const batchId = String(body.batchId || '').trim();
  const vouchers = body.vouchers;
  if (!branchId || branchId.length > 180 || branchId.includes('/')) return jsonError('A valid branch ID is required.', 400);
  const branchRoles = ['branch', 'branch_manager', 'principal', 'accounts_officer', 'accountant'];
  const ownBranch = String(principal.branchId || principal.profile?.branchId || principal.profile?.branchCode || '').trim();
  if (branchRoles.includes(role) && (!ownBranch || branchId !== ownBranch)) {
    return jsonError('Tally vouchers can only be staged for your own branch.', 403);
  }
  if (!batchId || batchId.length > 180 || batchId.includes('/')) return jsonError('A stable import batch ID is required.', 400);
  if (!Array.isArray(vouchers) || vouchers.length < 1 || vouchers.length > 498) {
    return jsonError("Submit between 1 and 498 vouchers per batch so voucher, batch and audit writes fit within Firestore transaction limits.", 400);
  }

  const normalized = [];
  const batchFingerprints = new Set<string>();
  for (let index = 0; index < vouchers.length; index++) {
    const row = vouchers[index] as TallyVoucherInput;
    const voucherType = String(row?.voucherType || '').trim().slice(0, 80);
    const voucherNumber = String(row?.voucherNumber || '').trim().slice(0, 120);
    const date = String(row?.date || '').trim();
    const amount = Number(row?.amount);
    const direction = row?.direction;
    if (!voucherType || !voucherNumber) return jsonError('Every voucher requires its original type and voucher number.', 400);
    const [year, month, day] = date.split('-').map(Number);
    const parsedDate = new Date(Date.UTC(year, month - 1, day));
    const isRealDate = /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      parsedDate.getUTCFullYear() === year &&
      parsedDate.getUTCMonth() === month - 1 &&
      parsedDate.getUTCDate() === day;
    if (!isRealDate) {
      return jsonError(`Voucher ${voucherNumber} has an invalid YYYY-MM-DD date.`, 400);
    }
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000_000_000) {
      return jsonError(`Voucher ${voucherNumber} has an invalid amount.`, 400);
    }
    if (!['income', 'expenditure', 'transfer', 'journal'].includes(String(direction))) {
      return jsonError(`Voucher ${voucherNumber} requires an income, expenditure, transfer or journal category.`, 400);
    }
    if (!Array.isArray(row.ledgerEntries) || row.ledgerEntries.length < 2 || row.ledgerEntries.length > 200) {
      return jsonError(`Voucher ${voucherNumber} must include between 2 and 200 original ledger lines.`, 400);
    }
    const invalidLedgerLineIndex = row.ledgerEntries.findIndex((entry) => {
      const ledgerName = String(entry?.ledgerName || '').trim();
      const lineAmount = Number(entry?.amount);
      const side = String(entry?.side || '').toLowerCase();
      return !ledgerName || !Number.isFinite(lineAmount) || lineAmount <= 0 ||
        !['debit', 'credit'].includes(side);
    });
    if (invalidLedgerLineIndex >= 0) {
      return jsonError(`Voucher ${voucherNumber} has an invalid ledger line at position ${invalidLedgerLineIndex + 1}.`, 400);
    }
    let ledgerDebit = 0;
    let ledgerCredit = 0;
    const ledgerEntries = row.ledgerEntries.map((entry, entryIndex) => {
      const ledgerName = String(entry.ledgerName || '').trim().slice(0, 200);
      const lineAmount = Number(Number(entry.amount).toFixed(2));
      const side = String(entry.side || '').toLowerCase() as 'debit' | 'credit';
      if (side === 'debit') ledgerDebit += lineAmount;
      else ledgerCredit += lineAmount;
      return { lineNumber: entryIndex + 1, ledgerName, amount: lineAmount, side };
    });
    if (Math.abs(ledgerDebit - ledgerCredit) > 0.005 || Math.abs(ledgerDebit - Number(amount.toFixed(2))) > 0.005) {
      return jsonError(`Voucher ${voucherNumber} ledger lines do not balance to the voucher amount.`, 400);
    }
    const rawXml = String(row.rawXml || '');
    if (rawXml.length > 200_000 || /<!ENTITY/i.test(rawXml) || /<!DOCTYPE[^>]*(SYSTEM|PUBLIC)/i.test(rawXml)) {
      return jsonError(`Voucher ${voucherNumber} contains oversized or unsafe raw XML.`, 400);
    }
    const original = {
      voucherType, voucherNumber, date, amount: Number(amount.toFixed(2)), direction,
      narration: String(row.narration || '').slice(0, 2000),
      partyLedger: String(row.partyLedger || '').slice(0, 200),
      debitLedger: String(row.debitLedger || '').slice(0, 200),
      creditLedger: String(row.creditLedger || '').slice(0, 200),
      ledgerEntries,
      rawXml,
    };
    const rowExtra = row as typeof row & { companyGuid?: string; companyName?: string; financialYear?: string };
    const companyKey = String(rowExtra.companyGuid || rowExtra.companyName || body?.companyGuid || '').trim().toLowerCase();
    const fyKey = String(rowExtra.financialYear || body?.financialYear || '').trim();
    const linesDigest = createHash('sha256')
      .update(JSON.stringify(ledgerEntries.map((l: any) => ({
        ledger: String(l?.ledgerName || l?.ledger || '').trim().toLowerCase(),
        amount: Number(l?.amount || 0).toFixed(2),
        isDeemedPositive: Boolean(l?.isDeemedPositive),
      }))))
      .digest('hex')
      .slice(0, 16);
    const fingerprint = createHash('sha256')
      .update([branchId, companyKey, fyKey, voucherType.toLowerCase(), voucherNumber.toLowerCase(), date, amount.toFixed(2), linesDigest].join('|'))
      .digest('hex');
    if (batchFingerprints.has(fingerprint)) return jsonError(`Duplicate voucher ${voucherNumber} appears more than once in this batch.`, 409);
    batchFingerprints.add(fingerprint);
    normalized.push({ ...original, fingerprint, rowNumber: index + 1 });
  }

  const now = new Date().toISOString();
  const batchRef = db.collection('tally_import_batches').doc(batchId);
  const batchVouchers = normalized.map(item => ({
    ref: db.collection('tally_import_staging').doc(item.fingerprint),
    item,
  }));

  try {
    const result = await db.runTransaction(async tx => {
      const existingBatch = await tx.get(batchRef);
      if (existingBatch.exists) {
        const data = existingBatch.data() || {};
        if (data.branchId !== branchId) return { status: 409, body: { success: false, error: 'Batch ID already belongs to another branch.' } };
        return { status: 200, body: { success: true, alreadyStaged: true, batchId, accepted: data.acceptedCount || 0, duplicates: data.duplicateCount || 0, status: data.status || 'staged' } };
      }
      const snapshots = await Promise.all(batchVouchers.map(({ ref }) => tx.get(ref)));
      const accepted: typeof batchVouchers = [];
      const duplicates: string[] = [];
      snapshots.forEach((snapshot, index) => {
        if (snapshot.exists) duplicates.push(batchVouchers[index].item.voucherNumber);
        else accepted.push(batchVouchers[index]);
      });
      for (const entry of accepted) {
        tx.create(entry.ref, {
          ...entry.item, batchId, branchId, source: 'TALLY', status: 'awaiting_mapping',
          postingStatus: 'not_posted', importedBy: principal.uid, importedRole: role,
          importedAt: now, immutableOriginal: true,
        });
      }
      tx.create(batchRef, {
        batchId, branchId, status: 'staged', totalCount: normalized.length,
        acceptedCount: accepted.length, duplicateCount: duplicates.length,
        duplicateVoucherNumbers: duplicates.slice(0, 100),
        importedBy: principal.uid, importedRole: role, createdAt: now, updatedAt: now,
      });
      tx.create(db.collection('audit_logs').doc(), {
        action: 'TALLY_VOUCHERS_STAGED', module: 'tally_import', recordId: batchId,
        branchId, acceptedCount: accepted.length, duplicateCount: duplicates.length,
        actorUid: principal.uid, actorRole: role, createdAt: now,
      });
      return { status: 200, body: { success: true, alreadyStaged: false, batchId, accepted: accepted.length, duplicates: duplicates.length, duplicateVoucherNumbers: duplicates.slice(0, 100), status: 'staged' } };
    });

    return NextResponse.json(result.body, { status: result.status, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[Tally staging] Failed to stage voucher batch', error);
    return jsonError('Unable to stage Tally vouchers. No journal entries were created.', 500);
  }
}


/** Read-only staged voucher queue for central finance and Auditor review. */
export async function GET(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return jsonError('Authentication required.', 401);
  if (!(await hasCompletedAccountingTwoFactor(request, principal))) {
    return jsonError('Complete two-factor verification before viewing staged financial data.', 403);
  }
  const role = String(principal.role || '').toLowerCase();
  const central = ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director', 'head_office'];
  const branchRoles = ['branch', 'branch_manager', 'principal'];
  if (principal.isSuperAdmin || (!central.includes(role) && !branchRoles.includes(role))) {
    return jsonError('You do not have permission to inspect Tally staging.', 403);
  }
  if (String(principal.profile?.status || 'active').toLowerCase() !== 'active') {
    return jsonError('Your account is not active.', 403);
  }
  const db = getAdminDb();
  if (!db) return jsonError('Accounting database is unavailable.', 503);
  const params = new URL(request.url).searchParams;
  const requestedBranch = String(params.get('branchId') || '').trim();
  const ownBranch = String(principal.branchId || principal.profile?.branchId || principal.profile?.branchCode || '').trim();
  const branchId = branchRoles.includes(role) ? ownBranch : requestedBranch;
  if (branchRoles.includes(role) && (!ownBranch || (requestedBranch && requestedBranch !== ownBranch))) {
    return jsonError('You can only inspect your own branch Tally staging.', 403);
  }
  const requestedLimit = Number(params.get('limit') || 100);
  const limit = Number.isFinite(requestedLimit) ? Math.max(1, Math.min(300, Math.floor(requestedLimit))) : 100;
  try {
    let query: any = db.collection('tally_import_staging');
    if (branchId) query = query.where('branchId', '==', branchId);
    const snapshot = await query.limit(limit).get();
    const vouchers = snapshot.docs.map((doc: any) => {
      const row = doc.data() || {};
      return {
        id: doc.id, batchId: row.batchId || '', branchId: row.branchId || '',
        voucherType: row.voucherType || '', voucherNumber: row.voucherNumber || '',
        date: row.date || '', amount: Number(row.amount || 0), direction: row.direction || '',
        narration: row.narration || '', partyLedger: row.partyLedger || '',
        debitLedger: row.debitLedger || '', creditLedger: row.creditLedger || '',
        ledgerEntries: Array.isArray(row.ledgerEntries) ? row.ledgerEntries : [],
        status: row.status || 'awaiting_mapping', postingStatus: row.postingStatus || 'not_posted',
        importedAt: row.importedAt || null, importedBy: row.importedBy || '',
      };
    }).sort((a: any, b: any) => String(b.importedAt || '').localeCompare(String(a.importedAt || '')));
    return NextResponse.json({
      success: true, scope: { branchId: branchId || 'all' }, count: vouchers.length, vouchers,
      note: 'This is a bounded staging queue. Staged vouchers are not posted journals and do not affect official financial statements.',
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[Tally staging] Failed to read staging queue', error);
    return jsonError('Unable to load staged Tally vouchers.', 500);
  }
}
