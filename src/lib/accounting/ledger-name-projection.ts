/**
 * Read-only ledger-name projection for SGPC Accounting Integration exports.
 *
 * Imported Tally names and voucher amounts are never modified. Only an
 * explicitly approved Tally -> approved Budget-head link changes the exported
 * display name. Unknown, ambiguous and non-budget (bank/party) ledgers keep
 * their original names. This is NOT the posting/mapping approval authority.
 */
import type { TallyAccountMapping } from '@/lib/tally-account-identity-service';
import type { BudgetDocument } from '@/types/budget-builder';

export type ExportLedgerNameMode = 'original_tally' | 'budget_head';

const normalized = (name: unknown): string =>
  String(name || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();

const financialYearStart = (value: string): string =>
  String(value || '').match(/(?:19|20)\d{2}/)?.[0] || '';

export function buildApprovedBudgetLedgerProjection(options: {
  mappings: TallyAccountMapping[];
  budgets: BudgetDocument[];
  branchId: string;
  financialYear: string;
}): {
  resolve: (originalLedgerName: string) => string;
  mappedNames: number;
  approvedHeads: number;
  conflicts: string[];
} {
  const { mappings, budgets, branchId, financialYear } = options;
  const year = financialYearStart(financialYear);
  if (!branchId || !year) {
    return { resolve: name => name, mappedNames: 0, approvedHeads: 0, conflicts: [] };
  }

  const approved = budgets
    .filter(doc =>
      ['APPROVED', 'REGISTERED', 'ACTIVE'].includes(doc.status) &&
      (doc.branchId || doc.institutionId) === branchId &&
      financialYearStart(doc.effectiveFinancialYear || doc.financialYear) === year
    )
    .sort((a, b) =>
      (Number(b.version || 0) - Number(a.version || 0)) ||
      String(b.approvedAt || '').localeCompare(String(a.approvedAt || ''))
    );
  const latest = approved[0];
  if (!latest) {
    return { resolve: name => name, mappedNames: 0, approvedHeads: 0, conflicts: [] };
  }

  const heads = latest.heads.filter(h => h.headId && h.englishName?.trim());
  const byId = new Map(heads.map(h => [normalized(h.headId), h]));
  const byCode = new Map(heads.map(h => [normalized(h.headCode), h]));
  const byName = new Map(heads.map(h => [normalized(h.englishName), h]));
  const aliases = new Map<string, string>();
  const blocked = new Set<string>();

  for (const mapping of mappings) {
    // Only centrally approved mappings may affect the official export view.
    if (mapping.status !== 'approved' || mapping.branchId !== branchId) continue;
    const mappingYear = String(mapping.financialYear || '');
    if (mappingYear !== 'ALL' && financialYearStart(mappingYear) !== year) continue;

    const targetType = mapping.erpTargetType || (mapping.erpBudgetHeadId ? 'budget_head' : 'account');
    if (targetType !== 'budget_head' && !mapping.erpBudgetHeadId) continue;
    const targetHead =
      byId.get(normalized(mapping.erpBudgetHeadId || mapping.erpTargetId)) ||
      byCode.get(normalized(mapping.erpTargetCode || mapping.erpAccountCode)) ||
      byName.get(normalized(mapping.erpTargetName || mapping.erpBudgetHeadName));
    if (!targetHead) continue;

    for (const original of [mapping.tallyLedgerName, ...(mapping.tallyAliases || [])]) {
      const key = normalized(original);
      if (!key || blocked.has(key)) continue;
      const existing = aliases.get(key);
      if (existing && existing !== targetHead.englishName) {
        blocked.add(key);
        aliases.delete(key);
        continue;
      }
      aliases.set(key, targetHead.englishName);
    }
  }

  return {
    resolve: name => {
      const original = String(name || '');
      return aliases.get(normalized(original)) || original;
    },
    mappedNames: aliases.size,
    approvedHeads: heads.length,
    conflicts: Array.from(blocked),
  };
}
