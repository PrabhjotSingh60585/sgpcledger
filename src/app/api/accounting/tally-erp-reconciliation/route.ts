import { createHash } from 'crypto';
import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';

export const dynamic = 'force-dynamic';

const CENTRAL_ROLES = ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director', 'head_office'];
const BRANCH_ROLES = ['branch', 'branch_manager', 'principal'];
const errorResponse = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

function safeId(value: unknown, label: string): string {
  const id = String(value || '').trim();
  if (!id || id.length > 240 || id.includes('/')) throw new Error(`${label} is invalid.`);
  return id;
}

function digest(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

async function getAuthorizedPrincipal(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return { error: errorResponse('Authentication required.', 401) };
  if (!(await hasCompletedAccountingTwoFactor(request, principal))) {
    return { error: errorResponse('Complete two-factor verification before changing reconciliation links.', 403) };
  }
  const role = String(principal.role || '').toLowerCase();
  if (principal.isSuperAdmin || (!CENTRAL_ROLES.includes(role) && !BRANCH_ROLES.includes(role))) {
    return { error: errorResponse('You do not have permission to view Tally–ERP reconciliation.', 403) };
  }
  if (String(principal.profile?.status || 'active').toLowerCase() !== 'active') {
    return { error: errorResponse('Your account is not active.', 403) };
  }
  return { principal, role };
}

/** Shared, one-to-one server-side reconciliation links used by all report consumers. */
export async function GET(request: Request) {
  const auth = await getAuthorizedPrincipal(request);
  if ('error' in auth) return auth.error;
  const db = getAdminDb();
  if (!db) return errorResponse('Accounting database is unavailable.', 503);
  const requestedBranch = String(new URL(request.url).searchParams.get('branchId') || '').trim();
  const ownBranch = String(auth.principal.branchId || auth.principal.profile?.branchId || auth.principal.profile?.branchCode || '').trim();
  const isBranchRole = BRANCH_ROLES.includes(auth.role);
  if (requestedBranch && (requestedBranch.length > 180 || requestedBranch.includes('/'))) {
    return errorResponse('Invalid branch scope.', 400);
  }
  if (isBranchRole && (!ownBranch || (requestedBranch && requestedBranch !== ownBranch))) {
    return errorResponse('You can only view reconciliation links for your own branch.', 403);
  }
  const branchId = isBranchRole ? ownBranch : requestedBranch;
  const cursor = String(new URL(request.url).searchParams.get('cursor') || '').trim();
  if (cursor && (cursor.length > 180 || cursor.includes('/'))) {
    return errorResponse('Invalid reconciliation pagination cursor.', 400);
  }
  try {
    let query: any = db.collection('tally_erp_reconciliations').orderBy('__name__');
    if (branchId) query = query.where('branchId', '==', branchId);
    if (cursor) {
      const cursorSnapshot = await db.collection('tally_erp_reconciliations').doc(cursor).get();
      if (!cursorSnapshot.exists || (branchId && cursorSnapshot.data()?.branchId !== branchId)) {
        return errorResponse('Reconciliation cursor is outside the requested scope.', 400);
      }
      query = query.startAfter(cursorSnapshot);
    }
    const snapshot = await query.limit(500).get();
    const mappings = snapshot.docs.map((doc: any) => ({ id: doc.id, ...doc.data() }));
    return NextResponse.json({
      success: true,
      mappings,
      nextCursor: snapshot.size === 500 ? snapshot.docs[snapshot.docs.length - 1]?.id || null : null,
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[Tally ERP reconciliation] Read failed', error);
    return errorResponse('Unable to load institution-wide reconciliation links.', 500);
  }
}

export async function POST(request: Request) {
  const auth = await getAuthorizedPrincipal(request);
  if (auth.error) return auth.error;
  const { principal, role } = auth;
  if (!CENTRAL_ROLES.includes(role)) return errorResponse('Only authorized central finance roles may change reconciliation links.', 403);
  const db = getAdminDb();
  if (!db) return errorResponse('Accounting database is unavailable.', 503);

  let body: any;
  try {
    body = await request.json();
  } catch {
    return errorResponse('Request body must be valid JSON.', 400);
  }

  let branchId: string, tallyTransactionId: string, erpTransactionId: string;
  try {
    branchId = safeId(body.branchId, 'Branch ID');
    tallyTransactionId = safeId(body.tallyTransactionId, 'Tally transaction ID');
    erpTransactionId = safeId(body.erpTransactionId, 'ERP transaction ID');
  } catch (error: unknown) {
    return errorResponse((error instanceof Error ? error.message : String(error)) || 'Invalid reconciliation identifiers.', 400);
  }
  if (tallyTransactionId === erpTransactionId) {
    return errorResponse('A Tally row cannot be linked to itself.', 400);
  }

  const action = String(body.action || 'link').toLowerCase();
  if (!['link', 'unlink'].includes(action)) return errorResponse('Action must be link or unlink.', 400);

  // Validate both sides against authoritative stored transactions. A caller cannot
  // establish financial equivalence by supplying arbitrary IDs or client totals.
  // Unlink remains possible for historical mappings whose source was archived.
  if (action === 'link') {
    const [tallySnap, erpSnap] = await Promise.all([
      db.collection('tally_import_staging').doc(tallyTransactionId).get(),
      db.collection('accounting_source_events').doc(erpTransactionId).get(),
    ]);
    if (!tallySnap.exists || !erpSnap.exists) {
      return errorResponse('Both Tally staging voucher and ERP source event must exist before linking.', 404);
    }
    const tally = tallySnap.data() || {};
    const erp = erpSnap.data() || {};
    if (String(tally.branchId || '') !== branchId || String(erp.branchId || '') !== branchId) {
      return errorResponse('Both reconciliation records must belong to the selected branch.', 403);
    }
    const tallyAmount = Number(tally.amount);
    const erpAmount = Number(erp.amount);
    if (!Number.isFinite(tallyAmount) || !Number.isFinite(erpAmount) ||
        tallyAmount <= 0 || Math.abs(tallyAmount - Math.abs(erpAmount)) > 0.005) {
      return errorResponse('Tally and ERP transaction amounts do not agree.', 409);
    }
    const tallyDate = String(tally.date || tally.voucherDate || '');
    const erpDate = String(erp.accountingDate || '');
    if (!tallyDate || !erpDate || tallyDate !== erpDate) {
      return errorResponse('Tally and ERP accounting dates do not agree.', 409);
    }
  }

  const mappingId = digest(`${branchId}|tally|${tallyTransactionId}|erp|${erpTransactionId}`);
  const tallyLockId = digest(`${branchId}|tally|${tallyTransactionId}`);
  const erpLockId = digest(`${branchId}|erp|${erpTransactionId}`);
  const mappingRef = db.collection('tally_erp_reconciliations').doc(mappingId);
  const tallyLockRef = db.collection('tally_erp_reconciliation_locks').doc(tallyLockId);
  const erpLockRef = db.collection('tally_erp_reconciliation_locks').doc(erpLockId);
  const auditRef = db.collection('audit_logs').doc();
  const now = new Date().toISOString();

  try {
    const result = await db.runTransaction(async (tx: any) => {
      const [mappingSnap, tallyLockSnap, erpLockSnap] = await Promise.all([
        tx.get(mappingRef), tx.get(tallyLockRef), tx.get(erpLockRef),
      ]);

      if (action === 'unlink') {
        if (!mappingSnap.exists) return { status: 404, message: 'Reconciliation link was not found.' };
        const mapping = mappingSnap.data() || {};
        if (mapping.branchId !== branchId || mapping.tallyTransactionId !== tallyTransactionId ||
            mapping.erpTransactionId !== erpTransactionId) {
          return { status: 409, message: 'Reconciliation link scope does not match.' };
        }
        tx.delete(mappingRef);
        if (tallyLockSnap.exists && tallyLockSnap.data()?.mappingId === mappingId) tx.delete(tallyLockRef);
        if (erpLockSnap.exists && erpLockSnap.data()?.mappingId === mappingId) tx.delete(erpLockRef);
        tx.create(auditRef, {
          action: 'TALLY_ERP_RECONCILIATION_REMOVED', module: 'accounting', recordId: mappingId,
          branchId, actorUid: principal.uid, actorRole: role, createdAt: now,
          details: { tallyTransactionId, erpTransactionId },
        });
        return { status: 200, message: 'Reconciliation link removed.' };
      }

      if (mappingSnap.exists) {
        const existingMapping = mappingSnap.data() || {};
        if (existingMapping.branchId === branchId &&
            existingMapping.tallyTransactionId === tallyTransactionId &&
            existingMapping.erpTransactionId === erpTransactionId &&
            existingMapping.status === 'active') {
          // Repair missing lock documents idempotently if an earlier legacy
          // mapping was created before lock enforcement was introduced.
          if (!tallyLockSnap.exists) tx.create(tallyLockRef, {
            mappingId, branchId, side: 'tally', transactionId: tallyTransactionId, createdAt: now,
          });
          if (!erpLockSnap.exists) tx.create(erpLockRef, {
            mappingId, branchId, side: 'erp', transactionId: erpTransactionId, createdAt: now,
          });
          return { status: 200, message: 'Reconciliation link already exists.', mapping: existingMapping };
        }
        return { status: 409, message: 'A conflicting reconciliation mapping already exists.' };
      }
      if (tallyLockSnap.exists || erpLockSnap.exists) {
        return { status: 409, message: 'One-to-one reconciliation conflict: one of these transactions is already linked.' };
      }

      const mapping = {
        id: mappingId, branchId, tallyTransactionId, erpTransactionId,
        status: 'active', mappedAt: now, mappedBy: principal.uid, mappedByRole: role,
      };
      tx.create(mappingRef, mapping);
      tx.create(tallyLockRef, { mappingId, branchId, side: 'tally', transactionId: tallyTransactionId, createdAt: now });
      tx.create(erpLockRef, { mappingId, branchId, side: 'erp', transactionId: erpTransactionId, createdAt: now });
      tx.create(auditRef, {
        action: 'TALLY_ERP_RECONCILIATION_CONFIRMED', module: 'accounting', recordId: mappingId,
        branchId, actorUid: principal.uid, actorRole: role, createdAt: now,
        details: { tallyTransactionId, erpTransactionId },
      });
      return { status: 200, message: 'Reconciliation link saved institution-wide.', mapping };
    });

    if (result.status >= 400) return errorResponse(result.message, result.status);
    return NextResponse.json({ success: true, ...result }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[Tally ERP reconciliation] Save failed', error);
    return errorResponse('Unable to save the reconciliation link.', 500);
  }
}
