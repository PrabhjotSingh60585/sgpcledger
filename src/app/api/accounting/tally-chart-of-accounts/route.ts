import { createHash } from 'crypto';
import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';

export const dynamic = 'force-dynamic';
const CENTRAL = ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director', 'head_office'];
const BRANCH = ['branch', 'branch_manager', 'principal'];
const fail = (message: string, status: number) => NextResponse.json({ success: false, error: message }, { status });
const digest = (value: string) => createHash('sha256').update(value).digest('hex');

async function context(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return { response: fail('Authentication required.', 401) } as const;
  if (!(await hasCompletedAccountingTwoFactor(request, principal))) return { response: fail('Complete accounting two-factor verification first.', 403) } as const;
  const role = String(principal.role || '').toLowerCase();
  if (principal.isSuperAdmin || (!CENTRAL.includes(role) && !BRANCH.includes(role))) return { response: fail('Not authorised to access Tally Chart of Accounts.', 403) } as const;
  if (String(principal.profile?.status || 'active').toLowerCase() !== 'active') return { response: fail('Your account is not active.', 403) } as const;
  return { principal, role, ownBranch: String(principal.branchId || principal.profile?.branchId || principal.profile?.branchCode || '').trim() } as const;
}

export async function POST(request: Request) {
  const auth = await context(request);
  if ('response' in auth) return auth.response;
  const db = getAdminDb();
  if (!db) return fail('Accounting database is unavailable.', 503);
  let body: any;
  try { body = await request.json(); } catch { return fail('Invalid JSON body.', 400); }
  const branchId = String(body.branchId || '').trim();
  const companyName = String(body.companyName || '').trim().slice(0, 240);
  const ledgers = body.ledgers;
  if (!branchId || branchId.length > 180 || branchId.includes('/')) return fail('Valid branch ID required.', 400);
  if (BRANCH.includes(auth.role) && (!auth.ownBranch || auth.ownBranch !== branchId)) return fail('You can only sync your own branch.', 403);
  if (CENTRAL.includes(auth.role) && !BRANCH.includes(auth.role) && !branchId) return fail('Select a branch.', 400);
  if (!companyName) return fail('Tally company name is required.', 400);
  if (!Array.isArray(ledgers) || ledgers.length < 1 || ledgers.length > 5000) return fail('Submit between 1 and 5,000 ledger masters.', 400);

  const normalized: any[] = [];
  const seen = new Set<string>();
  for (const [index, raw] of ledgers.entries()) {
    const name = String(raw?.tallyName || raw?.name || '').trim().slice(0, 240);
    if (!name) continue;
    const key = name.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const openingBalance = Number(raw?.openingBalance || 0);
    if (!Number.isFinite(openingBalance) || openingBalance < 0 || openingBalance > 1e14) return fail(`Invalid opening balance for ledger ${name}.`, 400);
    const balanceType = String(raw?.balanceType || 'Dr').toUpperCase() === 'CR' ? 'Cr' : 'Dr';
    const parent = String(raw?.tallyParent || raw?.parent || 'Primary').trim().slice(0, 240);
    const tallyMasterId = String(raw?.tallyMasterId || '').trim().slice(0, 120);
    const tallyGuid = String(raw?.tallyGuid || '').trim().slice(0, 160);
    const tallyAlterId = String(raw?.tallyAlterId || '').trim().slice(0, 120);
    const nativeIdentity = tallyGuid || tallyMasterId || key;
    const ledgerId = digest(`${branchId}|${companyName.toLocaleLowerCase()}|${nativeIdentity}`);
    normalized.push({
      ledgerId, branchId, companyName, name, normalizedName: key, parent,
      tallyMasterId, tallyGuid, tallyAlterId,
      openingBalance, balanceType,
      source: 'TALLY_CHART_OF_ACCOUNTS', active: true,
      syncedAt: new Date().toISOString(), syncedBy: auth.principal.uid,
      sourceIndex: index,
    });
  }
  if (!normalized.length) return fail('No valid ledger masters were found in the submitted Chart of Accounts.', 400);

  const batchId = digest(`${branchId}|${companyName.toLocaleLowerCase()}|${normalized.map(x => x.ledgerId).sort().join('|')}`);
  const now = new Date().toISOString();
  try {
    let updated = 0;
    // Firestore batches are capped at 500 writes; keep a margin for metadata.
    for (let offset = 0; offset < normalized.length; offset += 400) {
      const batch = db.batch();
      for (const row of normalized.slice(offset, offset + 400)) {
        const ref = db.collection('tally_chart_of_accounts').doc(row.ledgerId);
        batch.set(ref, { ...row, syncBatchId: batchId, syncedAt: now }, { merge: true });
        updated += 1;
      }
      await batch.commit();
    }
    // Retire ledgers omitted from a successful full-master export while preserving their history.
    const existingSnap = await db.collection('tally_chart_of_accounts').where('branchId', '==', branchId).limit(5000).get();
    const currentIds = new Set(normalized.map(row => row.ledgerId));
    const staleDocs = existingSnap.docs.filter((doc: any) => {
      const row = doc.data() || {};
      return row.companyName === companyName && row.active !== false && !currentIds.has(doc.id);
    });
    for (let offset = 0; offset < staleDocs.length; offset += 400) {
      const staleBatch = db.batch();
      staleDocs.slice(offset, offset + 400).forEach((doc: any) => {
        staleBatch.set(doc.ref, { active: false, supersededAt: now, supersededBySyncBatchId: batchId }, { merge: true });
      });
      await staleBatch.commit();
    }
    const syncRef = db.collection('tally_chart_of_accounts_syncs').doc(batchId);
    await syncRef.set({
      id: batchId, branchId, companyName, ledgerCount: normalized.length,
      syncedAt: now, syncedBy: auth.principal.uid, syncedByRole: auth.role,
      status: 'complete',
    }, { merge: true });
    await db.collection('audit_logs').add({
      action: 'TALLY_CHART_OF_ACCOUNTS_SYNCED', module: 'tally_chart_of_accounts',
      recordId: batchId, branchId, actorUid: auth.principal.uid, actorRole: auth.role,
      ledgerCount: normalized.length, createdAt: now,
    });
    return NextResponse.json({ success: true, branchId, companyName, synced: normalized.length, updated, deactivated: staleDocs.length, syncBatchId: batchId }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[Tally Chart of Accounts] Sync failed', error);
    return fail('Unable to persist the Tally Chart of Accounts. Retry the sync; existing mappings are unchanged.', 500);
  }
}

export async function GET(request: Request) {
  const auth = await context(request);
  if ('response' in auth) return auth.response;
  const db = getAdminDb();
  if (!db) return fail('Accounting database is unavailable.', 503);
  const params = new URL(request.url).searchParams;
  const requested = String(params.get('branchId') || '').trim();
  if (BRANCH.includes(auth.role) && (!auth.ownBranch || (requested && requested !== auth.ownBranch))) return fail('You can only view your own branch Chart of Accounts.', 403);
  const branchId = BRANCH.includes(auth.role) ? auth.ownBranch : requested;
  try {
    let query: any = db.collection('tally_chart_of_accounts');
    if (branchId) query = query.where('branchId', '==', branchId);
    const snap = await query.limit(5000).get();
    const ledgers = snap.docs.map((doc: any) => ({ id: doc.id, ...doc.data() })).filter((row: any) => row.active !== false).sort((a: any, b: any) => String(a.name).localeCompare(String(b.name)));
    return NextResponse.json({ success: true, branchId: branchId || 'all', count: ledgers.length, ledgers }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[Tally Chart of Accounts] Read failed', error);
    return fail('Unable to load Tally Chart of Accounts.', 500);
  }
}
