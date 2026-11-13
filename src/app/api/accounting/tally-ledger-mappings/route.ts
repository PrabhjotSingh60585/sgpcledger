import { createHash } from 'crypto';
import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';

export const dynamic = 'force-dynamic';

const CENTRAL_ROLES = ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director', 'head_office'];
const BRANCH_ROLES = ['branch', 'branch_manager', 'principal'];
const error = (message: string, status: number) => NextResponse.json({ success: false, error: message }, { status });

function cleanId(value: unknown, label: string): string {
  const result = String(value || '').trim();
  if (!result || result.length > 180 || result.includes('/')) throw new Error(`${label} is invalid.`);
  return result;
}
function hash(value: string) {
  return createHash('sha256').update(value).digest('hex');
}
async function authorize(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return { response: error('Authentication required.', 401) } as const;
  if (!(await hasCompletedAccountingTwoFactor(request, principal))) {
    return { response: error('Complete two-factor verification before viewing or changing ledger mappings.', 403) } as const;
  }
  const role = String(principal.role || '').toLowerCase();
  if (principal.isSuperAdmin || (!CENTRAL_ROLES.includes(role) && !BRANCH_ROLES.includes(role))) {
    return { response: error('You do not have permission to access Tally ledger mappings.', 403) } as const;
  }
  if (String(principal.profile?.status || 'active').toLowerCase() !== 'active') {
    return { response: error('Your account is not active.', 403) } as const;
  }
  const ownBranch = String(principal.branchId || principal.profile?.branchId || principal.profile?.branchCode || '').trim();
  return { principal, role, ownBranch, isBranch: BRANCH_ROLES.includes(role) } as const;
}

export async function GET(request: Request) {
  const auth = await authorize(request);
  if ('response' in auth) return auth.response;
  const db = getAdminDb();
  if (!db) return error('Accounting database is unavailable.', 503);
  const params = new URL(request.url).searchParams;
  const requestedBranch = String(params.get('branchId') || '').trim();
  if (requestedBranch.length > 180 || requestedBranch.includes('/')) return error('Invalid branch scope.', 400);
  if (auth.isBranch && (!auth.ownBranch || (requestedBranch && requestedBranch !== auth.ownBranch))) {
    return error('You can only view mappings for your own branch.', 403);
  }
  const branchId = auth.isBranch ? auth.ownBranch : requestedBranch;
  try {
    let query: any = db.collection('tally_ledger_mappings');
    if (branchId) query = query.where('branchId', '==', branchId);
    const [mappingSnap, stagingSnap, chartSnap] = await Promise.all([
      query.limit(1000).get(),
      (() => {
        let staging: any = db.collection('tally_import_staging');
        if (branchId) staging = staging.where('branchId', '==', branchId);
        return staging.limit(1000).get();
      })(),
      (() => {
        let chart: any = db.collection('tally_chart_of_accounts');
        if (branchId) chart = chart.where('branchId', '==', branchId);
        return chart.limit(5000).get();
      })(),
    ]);
    const ledgerMap = new Map<string, { id: string; name: string; occurrences: number }>();
    stagingSnap.docs.forEach((doc: any) => {
      const row = doc.data() || {};
      (Array.isArray(row.ledgerEntries) ? row.ledgerEntries : []).forEach((line: any) => {
        const name = String(line?.ledgerName || '').trim();
        if (!name) return;
        const id = `name:${hash(name.toLocaleLowerCase())}`;
        const prior = ledgerMap.get(id);
        ledgerMap.set(id, { id, name, occurrences: (prior?.occurrences || 0) + 1 });
      });
    });
    // Prefer stable Chart of Accounts IDs; staged voucher names are a fallback
    // for ledgers that were not present in the most recent master export.
    chartSnap.docs.forEach((doc: any) => {
      const row = doc.data() || {};
      const name = String(row.name || '').trim();
      if (!name || row.active === false) return;
      const key = name.toLocaleLowerCase();
      const prior = Array.from(ledgerMap.values()).find(item => item.name.toLocaleLowerCase() === key);
      if (prior) ledgerMap.delete(prior.id);
      ledgerMap.set(doc.id, { id: doc.id, name, occurrences: prior?.occurrences || 0 } as any);
    });
    return NextResponse.json({
      success: true,
      branchId: branchId || 'all',
      mappings: mappingSnap.docs.map((doc: any) => ({ id: doc.id, ...doc.data() })).sort((a: any, b: any) => String(a.sourceName || '').localeCompare(String(b.sourceName || ''))),
      ledgerCatalog: Array.from(ledgerMap.values()).sort((a, b) => a.name.localeCompare(b.name)),
      ledgerCatalogSource: chartSnap.empty ? 'Staged Tally voucher ledgers (sync the complete Tally Chart of Accounts for the full master list).' : 'Persisted Tally Chart of Accounts plus staged voucher ledgers.',
      chartOfAccountsCount: chartSnap.size,
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('[Tally ledger mappings] Read failed', e);
    return error('Unable to load Tally ledger mappings.', 500);
  }
}

export async function POST(request: Request) {
  const auth = await authorize(request);
  if ('response' in auth) return auth.response;
  if (!CENTRAL_ROLES.includes(auth.role)) return error('Only central finance roles may approve or change ledger mappings.', 403);
  const db = getAdminDb();
  if (!db) return error('Accounting database is unavailable.', 503);
  let body: any;
  try { body = await request.json(); } catch { return error('Request body must be valid JSON.', 400); }

  let branchId: string, sourceId: string;
  try {
    branchId = cleanId(body.branchId, 'Branch ID');
    sourceId = cleanId(body.sourceId, 'Source ID');
  } catch (e: any) { return error(e.message || 'Invalid mapping identity.', 400); }
  const kind = String(body.kind || '').trim().toLowerCase();
  if (!['budget_head', 'vendor', 'bank'].includes(kind)) return error('Mapping kind must be budget_head, vendor or bank.', 400);
  const action = String(body.action || 'save').toLowerCase();
  if (!['save', 'deactivate'].includes(action)) return error('Action must be save or deactivate.', 400);
  const sourceName = String(body.sourceName || '').trim().slice(0, 240);
  const tallyLedgerName = String(body.tallyLedgerName || '').trim().slice(0, 240);
  const tallyLedgerId = String(body.tallyLedgerId || '').trim().slice(0, 240);
  if (!sourceName) return error('A source budget head, vendor or bank name is required.', 400);
  if (action === 'save' && (!tallyLedgerName || !tallyLedgerId || tallyLedgerId.length > 240 || tallyLedgerId.includes('/'))) {
    return error('Choose a valid exact Tally ledger before saving this mapping.', 400);
  }
  const aliases = Array.isArray(body.aliases)
    ? Array.from(new Set(body.aliases.map((item: unknown) => String(item || '').trim()).filter(Boolean))).slice(0, 30)
    : [];
  if (action === 'save') {
    let verifiedLedger = false;
    const masterSnap = await db.collection('tally_chart_of_accounts').doc(tallyLedgerId).get();
    if (masterSnap.exists) {
      const master = masterSnap.data() || {};
      verifiedLedger = master.branchId === branchId && master.active !== false && String(master.name || '').trim() === tallyLedgerName;
    } else if (tallyLedgerId === `name:${hash(tallyLedgerName.toLocaleLowerCase())}`) {
      const staged = await db.collection('tally_import_staging').where('branchId', '==', branchId).limit(1000).get();
      verifiedLedger = staged.docs.some((doc: any) =>
        (Array.isArray(doc.data()?.ledgerEntries) ? doc.data().ledgerEntries : [])
          .some((line: any) => String(line?.ledgerName || '').trim() === tallyLedgerName)
      );
    }
    if (!verifiedLedger) return error('Selected Tally ledger is not present in this branch Chart of Accounts or staged ledger catalogue. Refresh the masters and select an exact ledger.', 409);
  }
  const mappingId = hash(`${branchId}|${kind}|${sourceId}`);
  const mappingRef = db.collection('tally_ledger_mappings').doc(mappingId);
  const historyRef = db.collection('tally_ledger_mapping_history').doc();
  const auditRef = db.collection('audit_logs').doc();
  const now = new Date().toISOString();
  try {
    const result = await db.runTransaction(async (tx: any) => {
      const priorSnap = await tx.get(mappingRef);
      const prior = priorSnap.exists ? priorSnap.data() || {} : null;
      const next = {
        id: mappingId, branchId, kind, sourceId, sourceName,
        aliases, tallyLedgerId: action === 'save' ? tallyLedgerId : (prior?.tallyLedgerId || ''),
        tallyLedgerName: action === 'save' ? tallyLedgerName : (prior?.tallyLedgerName || ''),
        status: action === 'save' ? 'active' : 'inactive',
        version: Number(prior?.version || 0) + 1,
        updatedAt: now, updatedBy: auth.principal.uid, updatedByRole: auth.role,
        createdAt: prior?.createdAt || now,
      };
      tx.set(mappingRef, next, { merge: true });
      tx.create(historyRef, {
        mappingId, branchId, kind, sourceId, action,
        before: prior, after: next, actorUid: auth.principal.uid,
        actorRole: auth.role, createdAt: now,
      });
      tx.create(auditRef, {
        action: action === 'save' ? 'TALLY_LEDGER_MAPPING_SAVED' : 'TALLY_LEDGER_MAPPING_DEACTIVATED',
        module: 'tally_ledger_mapping', recordId: mappingId, branchId,
        actorUid: auth.principal.uid, actorRole: auth.role, createdAt: now,
        details: { kind, sourceId, tallyLedgerId: next.tallyLedgerId, version: next.version },
      });
      return next;
    });
    return NextResponse.json({ success: true, mapping: result }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('[Tally ledger mappings] Save failed', e);
    return error('Unable to save the ledger mapping.', 500);
  }
}
