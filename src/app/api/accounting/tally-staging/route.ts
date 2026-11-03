import { createHash } from 'crypto';
import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

const CENTRAL_ROLES = ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director', 'head_office'];
const jsonError = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

type TallyVoucherInput = {
  voucherType?: string;
  voucherNumber?: string;
  date?: string;
  amount?: number;
  direction?: 'income' | 'expenditure';
  narration?: string;
  partyLedger?: string;
  debitLedger?: string;
  creditLedger?: string;
  rawXml?: string;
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
  if (principal.isSuperAdmin || !CENTRAL_ROLES.includes(role)) {
    return jsonError('Only authorised central finance roles may stage Tally vouchers.', 403);
  }
  if (String(principal.profile?.status || 'active').toLowerCase() !== 'active') {
    return jsonError('Your account is not active.', 403);
  }
  if (principal.profile?.twoFactorEnabled) {
    const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') || '';
    const auth = getAdminAuth();
    if (!token || !auth) return jsonError('Two-factor verification is required.', 403);
    const claims = await auth.verifyIdToken(token);
    const verifiedAt = Number((claims as any).twoFactorVerifiedAt || 0);
    const authTime = Number((claims as any).auth_time || 0);
    if (!verifiedAt || !authTime || verifiedAt < authTime - 5) {
      return jsonError('Complete two-factor verification before staging Tally data.', 403);
    }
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
  if (!batchId || batchId.length > 180 || batchId.includes('/')) return jsonError('A stable import batch ID is required.', 400);
  if (!Array.isArray(vouchers) || vouchers.length < 1 || vouchers.length > 500) {
    return jsonError('Submit between 1 and 500 vouchers per batch.', 400);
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
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date + 'T00:00:00Z'))) {
      return jsonError(`Voucher ${voucherNumber} has an invalid YYYY-MM-DD date.`, 400);
    }
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000_000_000) {
      return jsonError(`Voucher ${voucherNumber} has an invalid amount.`, 400);
    }
    if (direction !== 'income' && direction !== 'expenditure') {
      return jsonError(`Voucher ${voucherNumber} requires income or expenditure direction.`, 400);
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
      rawXml,
    };
    const fingerprint = createHash('sha256')
      .update([branchId, voucherType.toLowerCase(), voucherNumber.toLowerCase(), date, amount.toFixed(2)].join('|'))
      .digest('hex');
    if (batchFingerprints.has(fingerprint)) return jsonError(`Duplicate voucher ${voucherNumber} appears more than once in this batch.`, 409);\n    batchFingerprints.add(fingerprint);\n    normalized.push({ ...original, fingerprint, rowNumber: index + 1 });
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
