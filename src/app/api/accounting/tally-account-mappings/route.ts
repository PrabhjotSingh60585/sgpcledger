import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';
import type { TallyAccountMapping } from '@/lib/tally-account-identity-service';

export const dynamic = 'force-dynamic';

const CENTRAL_ROLES = ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director', 'head_office'];
const BRANCH_ROLES  = ['branch', 'branch_manager', 'principal'];

const errorResponse = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

/** Strip keys whose value is `undefined` so Firestore does not reject the write. */
function sanitizeFirestoreData<T extends Record<string, unknown>>(data: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(data).filter(([, v]) => v !== undefined)
  ) as Partial<T>;
}

function safeId(value: unknown, label: string): string {
  const id = String(value || '').trim();
  if (!id || id.length > 240 || id.includes('/')) throw new Error(`${label} is invalid.`);
  return id;
}

async function getAuthorizedPrincipal(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return { error: errorResponse('Authentication required.', 401) };
  if (!(await hasCompletedAccountingTwoFactor(request, principal))) {
    return { error: errorResponse('Complete two-factor verification before managing account mappings.', 403) };
  }
  const role = String(principal.role || '').toLowerCase();
  if (!principal.isSuperAdmin && !CENTRAL_ROLES.includes(role) && !BRANCH_ROLES.includes(role)) {
    return { error: errorResponse('You do not have permission to manage Tally account mappings.', 403) };
  }
  if (String(principal.profile?.status || 'active').toLowerCase() !== 'active') {
    return { error: errorResponse('Your account is not active.', 403) };
  }
  return { principal, role };
}

/**
 * Resolve the Firestore root user ID for a given branchId.
 *
 * The app stores branch data under `users/{branchId}` where branchId is the
 * branch admin's UID (consistent with vendor-bill and team-members routes).
 * For the caller's own branch, the UID from their token is used directly.
 */
function resolveBranchRootId(
  branchId: string,
  principalUid: string,
  isBranchRole: boolean,
  ownBranch: string,
): string {
  // If a branch-scoped user is accessing their own branch, use their UID as
  // the root (matches the existing pattern used by vendor-bill route).
  if (isBranchRole) return ownBranch || principalUid;
  // Central/admin roles supply branchId explicitly; treat it as the root UID.
  return branchId;
}

// ---------------------------------------------------------------------------
// GET /api/accounting/tally-account-mappings
// ---------------------------------------------------------------------------
export async function GET(request: Request) {
  const auth = await getAuthorizedPrincipal(request);
  if ('error' in auth) return auth.error;
  const { principal, role } = auth;

  const db = getAdminDb();
  if (!db) return errorResponse('Accounting database is unavailable.', 503);

  const params = new URL(request.url).searchParams;
  const requestedBranch = String(params.get('branchId') || '').trim();
  const financialYear   = String(params.get('financialYear') || '').trim();
  const statusFilter    = String(params.get('status') || '').trim();

  if (requestedBranch && (requestedBranch.length > 180 || requestedBranch.includes('/'))) {
    return errorResponse('Invalid branch scope.', 400);
  }
  if (financialYear && (financialYear.length > 20 || !/^[\w\-/]+$/.test(financialYear))) {
    return errorResponse('Invalid financial year format.', 400);
  }

  const isBranchRole = BRANCH_ROLES.includes(role);
  const ownBranch = String(
    principal.branchId || principal.profile?.branchId || principal.profile?.branchCode || ''
  ).trim();

  if (isBranchRole && requestedBranch && requestedBranch !== ownBranch) {
    return errorResponse('You can only view account mappings for your own branch.', 403);
  }

  const isSuperAdminOrAdmin = principal.isSuperAdmin || CENTRAL_ROLES.includes(role);

  try {
    if (isSuperAdminOrAdmin && !requestedBranch) {
      // Fetch across all branches via collectionGroup query.
      let query: any = db.collectionGroup('tallyAccountMappings');
      if (financialYear) query = query.where('financialYear', '==', financialYear);
      if (statusFilter)  query = query.where('status', '==', statusFilter);
      query = query.orderBy('createdAt', 'desc').limit(500);

      const snapshot = await query.get();
      const mappings = snapshot.docs.map((doc: any) => ({ id: doc.id, ...doc.data() }));
      return NextResponse.json(
        { success: true, mappings },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }

    // Single-branch fetch.
    const branchId = requestedBranch || ownBranch;
    if (!branchId) return errorResponse('A branch scope is required.', 400);
    const branchRootId = resolveBranchRootId(branchId, principal.uid, isBranchRole, ownBranch);

    let query: any = db
      .collection('users')
      .doc(branchRootId)
      .collection('tallyAccountMappings');

    if (financialYear) query = query.where('financialYear', '==', financialYear);
    if (statusFilter)  query = query.where('status', '==', statusFilter);
    query = query.orderBy('createdAt', 'desc').limit(500);

    const snapshot = await query.get();
    const mappings = snapshot.docs.map((doc: any) => ({ id: doc.id, ...doc.data() }));
    return NextResponse.json(
      { success: true, mappings },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error('[TallyAccountMappings] GET failed', error);
    return errorResponse('Unable to load Tally account mappings.', 500);
  }
}

// ---------------------------------------------------------------------------
// POST /api/accounting/tally-account-mappings
// ---------------------------------------------------------------------------
export async function POST(request: Request) {
  const auth = await getAuthorizedPrincipal(request);
  if ('error' in auth) return auth.error;
  const { principal, role } = auth;

  const db = getAdminDb();
  if (!db) return errorResponse('Accounting database is unavailable.', 503);

  let body: any;
  try {
    body = await request.json();
  } catch {
    return errorResponse('Request body must be valid JSON.', 400);
  }

  const action = String(body.action || '').toLowerCase();
  if (!['upsert', 'approve', 'reject', 'batch_upsert', 'delete'].includes(action)) {
    return errorResponse('Action must be one of: upsert, approve, reject, batch_upsert, delete.', 400);
  }

  const isBranchRole = BRANCH_ROLES.includes(role);
  const ownBranch = String(
    principal.branchId || principal.profile?.branchId || principal.profile?.branchCode || ''
  ).trim();

  // Approve / reject restricted to central roles only.
  if ((action === 'approve' || action === 'reject') && isBranchRole) {
    return errorResponse('Only authorised central finance roles may approve or reject account mappings.', 403);
  }

  let branchId: string;
  try {
    const rawBranch = String(body.branchId || '').trim();
    if (isBranchRole) {
      if (rawBranch && rawBranch !== ownBranch) {
        return errorResponse('You can only manage account mappings for your own branch.', 403);
      }
      branchId = ownBranch;
    } else {
      branchId = rawBranch;
    }
    if (!branchId || branchId.length > 180 || branchId.includes('/')) {
      return errorResponse('A valid branch ID is required.', 400);
    }
  } catch (error: unknown) {
    return errorResponse((error instanceof Error ? error.message : String(error)) || 'Invalid branch ID.', 400);
  }

  const branchRootId = resolveBranchRootId(branchId, principal.uid, isBranchRole, ownBranch);
  const collectionRef = db.collection('users').doc(branchRootId).collection('tallyAccountMappings');
  const now = new Date().toISOString();
  const auditRef = db.collection('audit_logs').doc();

  // Governance: a signed-off (and therefore locked) reconciliation freezes the
  // mapping set for that branch + financial year until a central role reopens it.
  const lockFinancialYear = String(body.financialYear || 'ALL').trim().slice(0, 20) || 'ALL';
  try {
    const lockId = `${branchId}_${lockFinancialYear}`.replace(/[/\s]+/g, '-');
    const lockSnapshot = await db.collection('tally_reconciliation_locks').doc(lockId).get();
    if (lockSnapshot.exists && lockSnapshot.data()?.locked === true) {
      return errorResponse(
        `Tally mappings for ${lockFinancialYear} are locked by a signed-off reconciliation. A central finance approver must reopen the period before mappings change.`,
        423
      );
    }
  } catch (error) {
    console.error('[Tally mappings] Lock check failed', error);
    return errorResponse('Unable to verify whether this period is locked.', 503);
  }

  // -------------------------------------------------------------------------
  // upsert
  // -------------------------------------------------------------------------
  if (action === 'upsert') {
    let mappingId: string;
    let tallyLedgerName: string;
    let erpAccountId: string;
    try {
      mappingId      = safeId(body.id, 'Mapping ID');
      tallyLedgerName = String(body.tallyLedgerName || '').trim();
      // Mappings may target any ERP master (account, budget head, party, grant,
      // fixed asset, bank); erpAccountId stays as the stored target key.
      erpAccountId   = String(body.erpAccountId || body.erpTargetId || '').trim();
      if (!tallyLedgerName) throw new Error('tallyLedgerName is required.');
      if (!erpAccountId)    throw new Error('erpAccountId or erpTargetId is required.');
    } catch (error: unknown) {
      return errorResponse((error instanceof Error ? error.message : String(error)) || 'Invalid mapping payload.', 400);
    }

    const docRef = collectionRef.doc(mappingId);
    const data = sanitizeFirestoreData({
      ...body,
      id: mappingId,
      branchId,
      // Client writes cannot self-approve or retain a prior approval after edits.
      status: 'pending_review',
      approvedBy: null,
      approvedAt: null,
      updatedAt: now,
    } as Record<string, unknown>);
    if (!data.createdAt) data.createdAt = now;

    try {
      await docRef.set(data, { merge: true });
      const snap = await docRef.get();
      const mapping = { id: snap.id, ...snap.data() } as TallyAccountMapping;
      await auditRef.set({
        action: 'TALLY_ACCOUNT_MAPPING_UPSERT',
        module: 'accounting',
        recordId: mappingId,
        branchId,
        actorUid: principal.uid,
        actorRole: role,
        createdAt: now,
        details: { tallyLedgerName, erpAccountId },
      });
      return NextResponse.json({ success: true, mapping }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
      console.error('[TallyAccountMappings] upsert failed', error);
      return errorResponse('Unable to save account mapping.', 500);
    }
  }

  // -------------------------------------------------------------------------
  // approve
  // -------------------------------------------------------------------------
  if (action === 'approve') {
    let mappingId: string;
    try {
      mappingId = safeId(body.id, 'Mapping ID');
    } catch (error: unknown) {
      return errorResponse((error instanceof Error ? error.message : String(error)) || 'Invalid mapping ID.', 400);
    }

    const docRef = collectionRef.doc(mappingId);
    try {
      const snap = await docRef.get();
      if (!snap.exists) return errorResponse('Mapping not found.', 404);
      const existing = snap.data() || {};
      if (existing.branchId && existing.branchId !== branchId) {
        return errorResponse('Mapping does not belong to the requested branch.', 403);
      }
      const norm = (name: unknown) => String(name || '').trim().replace(/\s+/g, ' ').toLowerCase();
      const candidateNames = new Set(
        [existing.tallyLedgerName, ...(Array.isArray(existing.tallyAliases) ? existing.tallyAliases : [])]
          .map(norm).filter(Boolean)
      );
      if (!candidateNames.size) return errorResponse('Mapping requires an original Tally ledger name.', 400);
      // Do not approve overlapping source names that would map the same voucher
      // into different Budget/ERP identities in this branch and fiscal year.
      const activeSnapshot = await collectionRef.where('status', '==', 'approved').get();
      const collision = activeSnapshot.docs.find((other: any) => {
        if (other.id === mappingId) return false;
        const current = other.data() || {};
        const sameYear = current.financialYear === existing.financialYear ||
          current.financialYear === 'ALL' || existing.financialYear === 'ALL';
        if (!sameYear) return false;
        const otherNames = [current.tallyLedgerName, ...(Array.isArray(current.tallyAliases) ? current.tallyAliases : [])];
        return otherNames.some((name: string) => candidateNames.has(norm(name)));
      });
      if (collision) return errorResponse('Ledger name is already in another approved mapping; resolve the conflict before approving.', 409);

      const update = sanitizeFirestoreData({
        status: 'approved',
        approvedBy: principal.uid,
        approvedAt: now,
        updatedAt: now,
      } as Record<string, unknown>);
      await docRef.update(update);
      const updated = { id: mappingId, ...existing, ...update } as TallyAccountMapping;
      await auditRef.set({
        action: 'TALLY_ACCOUNT_MAPPING_APPROVED',
        module: 'accounting',
        recordId: mappingId,
        branchId,
        actorUid: principal.uid,
        actorRole: role,
        createdAt: now,
      });
      return NextResponse.json({ success: true, mapping: updated }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
      console.error('[TallyAccountMappings] approve failed', error);
      return errorResponse('Unable to approve account mapping.', 500);
    }
  }

  // -------------------------------------------------------------------------
  // reject
  // -------------------------------------------------------------------------
  if (action === 'reject') {
    let mappingId: string;
    try {
      mappingId = safeId(body.id, 'Mapping ID');
    } catch (error: unknown) {
      return errorResponse((error instanceof Error ? error.message : String(error)) || 'Invalid mapping ID.', 400);
    }

    const docRef = collectionRef.doc(mappingId);
    try {
      const snap = await docRef.get();
      if (!snap.exists) return errorResponse('Mapping not found.', 404);
      const existing = snap.data() || {};
      if (existing.branchId && existing.branchId !== branchId) {
        return errorResponse('Mapping does not belong to the requested branch.', 403);
      }
      const update = sanitizeFirestoreData({
        status: 'rejected',
        updatedAt: now,
      } as Record<string, unknown>);
      await docRef.update(update);
      const updated = { id: mappingId, ...existing, ...update } as TallyAccountMapping;
      await auditRef.set({
        action: 'TALLY_ACCOUNT_MAPPING_REJECTED',
        module: 'accounting',
        recordId: mappingId,
        branchId,
        actorUid: principal.uid,
        actorRole: role,
        createdAt: now,
      });
      return NextResponse.json({ success: true, mapping: updated }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
      console.error('[TallyAccountMappings] reject failed', error);
      return errorResponse('Unable to reject account mapping.', 500);
    }
  }

  // -------------------------------------------------------------------------
  // batch_upsert
  // -------------------------------------------------------------------------
  if (action === 'batch_upsert') {
    const mappings = body.mappings;
    if (!Array.isArray(mappings) || mappings.length < 1 || mappings.length > 490) {
      return errorResponse('batch_upsert requires between 1 and 490 mappings per call.', 400);
    }

    // Validate each entry before writing.
    for (let i = 0; i < mappings.length; i++) {
      const m = mappings[i];
      if (!String(m?.id || '').trim()) return errorResponse(`mappings[${i}].id is required.`, 400);
      if (!String(m?.tallyLedgerName || '').trim()) return errorResponse(`mappings[${i}].tallyLedgerName is required.`, 400);
    }

    try {
      const batch = db.batch();
      const saved: TallyAccountMapping[] = [];

      for (const m of mappings) {
        const mappingId = String(m.id).trim();
        const docRef = collectionRef.doc(mappingId);
        const data = sanitizeFirestoreData({
          ...m,
          id: mappingId,
          branchId,
          // Only the dedicated central approve action may activate a mapping.
          status: 'pending_review',
          approvedBy: null,
          approvedAt: null,
          updatedAt: now,
        } as Record<string, unknown>);
        if (!data.createdAt) data.createdAt = now;
        batch.set(docRef, data, { merge: true });
        saved.push({ id: mappingId, ...data } as TallyAccountMapping);
      }

      batch.set(auditRef, {
        action: 'TALLY_ACCOUNT_MAPPING_BATCH_UPSERT',
        module: 'accounting',
        recordId: branchId,
        branchId,
        actorUid: principal.uid,
        actorRole: role,
        createdAt: now,
        details: { count: mappings.length },
      });

      await batch.commit();
      return NextResponse.json(
        { success: true, mappings: saved },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    } catch (error) {
      console.error('[TallyAccountMappings] batch_upsert failed', error);
      return errorResponse('Unable to save batch account mappings.', 500);
    }
  }

  // -------------------------------------------------------------------------
  // delete
  // -------------------------------------------------------------------------
  if (action === 'delete') {
    let mappingId: string;
    try {
      mappingId = safeId(body.id, 'Mapping ID');
    } catch (error: unknown) {
      return errorResponse((error instanceof Error ? error.message : String(error)) || 'Invalid mapping ID.', 400);
    }

    const docRef = collectionRef.doc(mappingId);
    try {
      const snap = await docRef.get();
      if (!snap.exists) return errorResponse('Mapping not found.', 404);
      const existing = snap.data() || {};
      if (existing.branchId && existing.branchId !== branchId) {
        return errorResponse('Mapping does not belong to the requested branch.', 403);
      }
      await docRef.delete();
      await auditRef.set({
        action: 'TALLY_ACCOUNT_MAPPING_DELETED',
        module: 'accounting',
        recordId: mappingId,
        branchId,
        actorUid: principal.uid,
        actorRole: role,
        createdAt: now,
        details: { tallyLedgerName: existing.tallyLedgerName },
      });
      return NextResponse.json({ success: true }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
      console.error('[TallyAccountMappings] delete failed', error);
      return errorResponse('Unable to delete account mapping.', 500);
    }
  }

  // Should not reach here.
  return errorResponse('Unknown action.', 400);
}
