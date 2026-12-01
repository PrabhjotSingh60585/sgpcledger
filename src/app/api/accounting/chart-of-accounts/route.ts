import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';

export const dynamic = 'force-dynamic';

const CENTRAL_ROLES = ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director', 'head_office'];
const BRANCH_ROLES = ['branch', 'branch_manager', 'principal'];
const CATEGORIES = ['Asset', 'Liability', 'Income', 'Expense', 'Equity'];

const errorResponse = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

function sanitizeFirestoreData<T extends Record<string, unknown>>(data: T): Partial<T> {
  return Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined)) as Partial<T>;
}

const normalizeName = (value: unknown) =>
  String(value ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const paise = (value: number) => Math.round((Number(value) || 0) * 100) / 100;

async function getAuthorizedPrincipal(request: Request, requireTwoFactor: boolean) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return { error: errorResponse('Authentication required.', 401) };
  if (requireTwoFactor && !(await hasCompletedAccountingTwoFactor(request, principal))) {
    return { error: errorResponse('Complete two-factor verification before changing the chart of accounts.', 403) };
  }
  const role = String(principal.role || '').toLowerCase();
  if (!principal.isSuperAdmin && !CENTRAL_ROLES.includes(role) && !BRANCH_ROLES.includes(role)) {
    return { error: errorResponse('You do not have permission to manage the chart of accounts.', 403) };
  }
  if (String(principal.profile?.status || 'active').toLowerCase() !== 'active') {
    return { error: errorResponse('Your account is not active.', 403) };
  }
  return { principal, role, isBranchRole: BRANCH_ROLES.includes(role) };
}

function resolveBranchRootId(branchId: string, principalUid: string, isBranchRole: boolean, ownBranch: string): string {
  if (isBranchRole) return ownBranch || principalUid;
  return branchId || ownBranch || principalUid;
}

function resolveBranch(
  requestedBranch: string,
  principal: any,
  isBranchRole: boolean
): { branchId: string; branchRootId: string } | { error: NextResponse } {
  const ownBranch = String(principal.branchId || principal.profile?.branchId || principal.profile?.branchCode || '').trim();
  if (requestedBranch && (requestedBranch.length > 180 || requestedBranch.includes('/'))) {
    return { error: errorResponse('Invalid branch scope.', 400) };
  }
  if (isBranchRole && (!ownBranch || (requestedBranch && requestedBranch !== ownBranch))) {
    return { error: errorResponse('You can only manage your own branch chart of accounts.', 403) };
  }
  const branchId = isBranchRole ? ownBranch : requestedBranch || ownBranch;
  return { branchId, branchRootId: resolveBranchRootId(branchId, String(principal.uid || ''), isBranchRole, ownBranch) };
}

type AccountInput = Record<string, any>;

function validateAccount(raw: AccountInput): { account: Record<string, any> } | { error: string } {
  const id = String(raw?.id || '').trim();
  const code = String(raw?.code || '').trim();
  const name = String(raw?.name || '').trim();
  const category = String(raw?.category || '').trim();
  if (!id || id.length > 240 || id.includes('/')) return { error: 'Account id is invalid.' };
  if (!code || code.length > 40) return { error: `Account “${name || id}” needs a valid code.` };
  if (!name || name.length > 240) return { error: `Account “${code}” needs a name.` };
  if (!CATEGORIES.includes(category)) return { error: `Account “${name}” has an unknown category.` };

  const openingBalance = paise(raw?.openingBalance);
  const currentBalance = paise(raw?.currentBalance ?? openingBalance);
  const balanceType = raw?.balanceType === 'Cr' ? 'Cr' : 'Dr';

  return {
    account: {
      id,
      code,
      name,
      punjabiName: raw?.punjabiName ? String(raw.punjabiName).slice(0, 240) : undefined,
      category,
      subCategory: String(raw?.subCategory || '').slice(0, 120),
      accountGroup: raw?.accountGroup ? String(raw.accountGroup).slice(0, 120) : undefined,
      parentAccountId: raw?.parentAccountId ? String(raw.parentAccountId).slice(0, 240) : null,
      openingBalance,
      openingBalanceType: raw?.openingBalanceType === 'Cr' ? 'Cr' : raw?.openingBalanceType === 'Dr' ? 'Dr' : undefined,
      balanceType,
      currentBalance,
      description: raw?.description ? String(raw.description).slice(0, 500) : undefined,
      isActive: raw?.isActive !== false,
      status: raw?.status === 'Locked' || raw?.status === 'Inactive' ? raw.status : 'Active',
      tallyLedgerName: raw?.tallyLedgerName ? String(raw.tallyLedgerName).slice(0, 240) : undefined,
      source: raw?.source === 'approved_budget' ? 'approved_budget' : undefined,
      budgetId: raw?.budgetId ? String(raw.budgetId).slice(0, 180) : undefined,
      budgetHeadId: raw?.budgetHeadId ? String(raw.budgetHeadId).slice(0, 180) : undefined,
      financialYear: raw?.financialYear ? String(raw.financialYear).slice(0, 20) : undefined,
      approvedAmount: raw?.approvedAmount == null ? undefined : paise(raw.approvedAmount),
      proposedAmount: raw?.proposedAmount == null ? undefined : paise(raw.proposedAmount),
      revisedAmount: raw?.revisedAmount == null ? undefined : paise(raw.revisedAmount),
    },
  };
}

/** Server-side chart of accounts — the same records every browser reads. */
export async function GET(request: Request) {
  const auth = await getAuthorizedPrincipal(request, false);
  if ('error' in auth) return auth.error;

  const params = new URL(request.url).searchParams;
  const branch = resolveBranch(String(params.get('branchId') || '').trim(), auth.principal, auth.isBranchRole);
  if ('error' in branch) return branch.error;

  const db = getAdminDb();
  if (!db) return errorResponse('Accounting database is unavailable.', 503);

  try {
    const snapshot = await db
      .collection('users')
      .doc(branch.branchRootId)
      .collection('chartOfAccounts')
      .limit(2000)
      .get();
    const accounts = snapshot.docs
      .map((doc: any) => ({ id: doc.id, ...doc.data() }))
      .sort((a: any, b: any) => String(a.code || '').localeCompare(String(b.code || '')));
    return NextResponse.json(
      { success: true, branchId: branch.branchId, accounts },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('[Chart of accounts] Read failed', error);
    return errorResponse('Unable to load the chart of accounts.', 500);
  }
}

/**
 * Creates or enriches chart heads on the server. Duplicates are refused by name
 * or code so importing the same Tally ledger twice cannot fork the chart.
 */
export async function POST(request: Request) {
  const auth = await getAuthorizedPrincipal(request, true);
  if ('error' in auth) return auth.error;

  const db = getAdminDb();
  if (!db) return errorResponse('Accounting database is unavailable.', 503);

  let body: any;
  try {
    body = await request.json();
  } catch {
    return errorResponse('Request body must be valid JSON.', 400);
  }

  const action = String(body?.action || 'upsert').toLowerCase();
  if (!['upsert', 'batch_upsert'].includes(action)) {
    return errorResponse('Action must be upsert or batch_upsert.', 400);
  }

  const branch = resolveBranch(String(body?.branchId || '').trim(), auth.principal, auth.isBranchRole);
  if ('error' in branch) return branch.error;

  const rawAccounts: AccountInput[] = action === 'batch_upsert'
    ? (Array.isArray(body?.accounts) ? body.accounts : [])
    : [body?.account].filter(Boolean);
  if (!rawAccounts.length) return errorResponse('No chart head was supplied.', 400);
  if (rawAccounts.length > 200) return errorResponse('Save at most 200 chart heads at a time.', 400);

  const validated: Array<Record<string, any>> = [];
  for (const raw of rawAccounts) {
    const result = validateAccount(raw);
    if ('error' in result) return errorResponse(result.error, 400);
    validated.push(result.account);
  }

  const collectionRef = db.collection('users').doc(branch.branchRootId).collection('chartOfAccounts');
  const actor = String(auth.principal.profile?.name || auth.principal.authEmail || auth.principal.uid || 'unknown');

  try {
    const existingSnapshot = await collectionRef.limit(2000).get();
    const byId = new Map<string, any>();
    const byCode = new Map<string, string>();
    const byName = new Map<string, string>();
    existingSnapshot.docs.forEach((doc: any) => {
      const data = doc.data() || {};
      byId.set(doc.id, data);
      if (data.code) byCode.set(String(data.code).toLowerCase(), doc.id);
      if (data.name) byName.set(normalizeName(data.name), doc.id);
    });

    const created: Array<Record<string, any>> = [];
    const updated: Array<Record<string, any>> = [];
    const skipped: Array<{ id: string; code: string; name: string; reason: string; existingId: string }> = [];
    const batch = db.batch();
    const now = new Date().toISOString();

    validated.forEach(account => {
      const codeKey = String(account.code).toLowerCase();
      const nameKey = normalizeName(account.name);
      const clashId = byCode.get(codeKey) || byName.get(nameKey);
      const existing = byId.get(account.id);
      const isSameRecord = existing && (String(existing.code || '').toLowerCase() === codeKey || normalizeName(existing.name) === nameKey);

      // A duplicate (same code/name under another id) is never written.
      if (clashId && clashId !== account.id && !isSameRecord) {
        skipped.push({
          id: account.id,
          code: account.code,
          name: account.name,
          reason: 'A chart head with this code or name already exists.',
          existingId: clashId,
        });
        return;
      }

      const safeAccount = existing && account.source === 'approved_budget'
        ? {
            ...account,
            // Budget approval updates allocation metadata only; it must never
            // reset ledger balances or erase previously merged Tally identity.
            openingBalance: existing.openingBalance ?? account.openingBalance,
            openingBalanceType: existing.openingBalanceType,
            balanceType: existing.balanceType ?? account.balanceType,
            currentBalance: existing.currentBalance ?? account.currentBalance,
            tallyLedgerId: existing.tallyLedgerId,
            tallyLedgerName: existing.tallyLedgerName,
            createdAt: existing.createdAt,
          }
        : account;
      const payload = sanitizeFirestoreData({
        ...safeAccount,
        branchId: branch.branchId,
        updatedAt: now,
        updatedBy: actor,
        ...(existing ? {} : { createdAt: account.createdAt || now, createdBy: actor }),
      });
      batch.set(collectionRef.doc(account.id), payload, { merge: true });

      if (existing) {
        updated.push(account);
      } else {
        created.push(account);
        byCode.set(codeKey, account.id);
        byName.set(nameKey, account.id);
      }
      byId.set(account.id, { ...(existing || {}), ...payload });
    });

    if (created.length || updated.length) {
      await batch.commit();
      await db.collection('audit_logs').add({
        action: action === 'batch_upsert' ? 'chart_of_accounts_batch_upsert' : 'chart_of_accounts_upsert',
        actor,
        actorUid: String(auth.principal.uid || ''),
        branchId: branch.branchId,
        createdCount: created.length,
        updatedCount: updated.length,
        skippedCount: skipped.length,
        createdAt: now,
      });
    }

    return NextResponse.json({
      success: true,
      branchId: branch.branchId,
      created,
      updated,
      skipped,
      accounts: [...created, ...updated],
    });
  } catch (error) {
    console.error('[Chart of accounts] Write failed', error);
    return errorResponse('Unable to save the chart of accounts.', 500);
  }
}
