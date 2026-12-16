import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';
import { buildApprovedBudgetLedgerProjection } from '@/lib/accounting/ledger-name-projection';
import type { BudgetDocument } from '@/types/budget-builder';
import type { TallyAccountMapping } from '@/lib/tally-account-identity-service';

export const dynamic = 'force-dynamic';

const error = (message: string, status: number) =>
  NextResponse.json({ success: false, error: message }, {
    status, headers: { 'Cache-Control': 'no-store' },
  });
const yearStart = (value: string) => String(value || '').match(/(?:19|20)\d{2}/)?.[0] || '';
const norm = (value: string) => String(value || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Read-only identity service shared by all 15 Financial Management workspaces
 * and the Tally XML exporter. Only finance-approved mappings + approved branch
 * Budgets may change a displayed ledger name. Source transactions never mutate.
 */
export async function GET(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return error('Authentication required.', 401);
  if (!(await hasCompletedAccountingTwoFactor(request, principal))) {
    return error('Accounting two-factor verification is required.', 403);
  }

  const params = new URL(request.url).searchParams;
  const branchId = String(params.get('branchId') || '').trim();
  const financialYear = String(params.get('financialYear') || '').trim();
  if (!branchId || branchId.length > 180 || branchId.includes('/')) {
    return error('Select a valid branch.', 400);
  }
  if (!yearStart(financialYear)) {
    return error('Select one financial year to resolve approved Budget identities.', 400);
  }
  const role = String(principal.role || principal.profile?.role || '').toLowerCase().replace(/[ -]/g, '_');
  const central = Boolean(principal.isAdmin || principal.isSuperAdmin || principal.isExecutive ||
    ['auditor', 'admin', 'executive', 'secretary_education', 'assistant_director', 'head_office'].includes(role));
  const ownBranch = String(principal.branchId || principal.profile?.branchId ||
    principal.profile?.branchCode || (principal.isBranch ? principal.uid : '') || '').trim();
  if (!central && branchId !== ownBranch) return error('Cross-branch mapping access denied.', 403);

  const db = getAdminDb();
  if (!db) return error('Accounting database unavailable.', 503);

  try {
    const [byBranch, byInstitution, mappingsSnap] = await Promise.all([
      db.collection('budget_documents').where('branchId', '==', branchId).limit(2000).get(),
      db.collection('budget_documents').where('institutionId', '==', branchId).limit(2000).get(),
      db.collection('users').doc(branchId).collection('tallyAccountMappings').limit(5000).get(),
    ]);
    // Union both supported Budget identifiers; do not allow cached/draft Budgets
    // from a local browser to authorize official ledger labels.
    const budgetDocs = new Map<string, BudgetDocument>();
    for (const doc of [...byBranch.docs, ...byInstitution.docs]) {
      const data = doc.data() as BudgetDocument;
      if ((data.branchId || data.institutionId) !== branchId) continue;
      budgetDocs.set(doc.id, data);
    }
    const budgets = [...budgetDocs.values()];
    const approved = budgets
      .filter(b => ['APPROVED', 'REGISTERED', 'ACTIVE'].includes(b.status) &&
        yearStart(b.effectiveFinancialYear || b.financialYear) === yearStart(financialYear))
      .sort((a, b) => Number(b.version || 0) - Number(a.version || 0) ||
        String(b.approvedAt || '').localeCompare(String(a.approvedAt || '')));
    const budget = approved[0];

    const mappings = mappingsSnap.docs.map(doc =>
      ({ id: doc.id, ...doc.data() }) as TallyAccountMapping);
    const projection = buildApprovedBudgetLedgerProjection({
      mappings, budgets, branchId, financialYear,
    });

    const candidates = new Set<string>();
    for (const mapping of mappings) {
      if (mapping.branchId !== branchId || mapping.status !== 'approved') continue;
      if (mapping.financialYear && mapping.financialYear !== 'ALL' &&
        yearStart(mapping.financialYear) !== yearStart(financialYear)) continue;
      const isBudget = mapping.erpTargetType === 'budget_head' ||
        Boolean(mapping.erpBudgetHeadId);
      if (!isBudget) continue;
      for (const source of [mapping.tallyLedgerName, ...(mapping.tallyAliases || [])]) {
        if (source?.trim()) candidates.add(source.trim());
      }
    }
    const aliases = [...candidates].map(originalName => {
      const budgetName = projection.resolve(originalName);
      const head = (budget?.heads || []).find(row => norm(row.englishName) === norm(budgetName));
      return {
        originalName, budgetName,
        budgetHeadId: head?.headId || '',
        budgetHeadCode: head?.headCode || '',
      };
    }).filter(pair => Boolean(pair.budgetHeadId));
    // An approved alias that collides with two Budget heads is not exposed or used.
    const blocked = new Set(projection.conflicts.map(norm));
    const safeAliases = aliases.filter(pair => !blocked.has(norm(pair.originalName)));

    return NextResponse.json({
      success: true,
      branchId,
      financialYear,
      budget: budget ? {
        id: budget.id,
        name: budget.budgetName,
        version: budget.version,
        approvedAt: budget.approvedAt || budget.registeredAt || null,
      } : null,
      approvedHeads: projection.approvedHeads,
      mappedNames: projection.mappedNames,
      conflicts: projection.conflicts,
      aliases: safeAliases,
      // This API is an identity projection, not evidence that money was posted.
      readOnly: true,
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (cause) {
    console.error('[mapping-projection]', cause);
    return error('Unable to load approved Budget/Tally identity registry.', 503);
  }
}
