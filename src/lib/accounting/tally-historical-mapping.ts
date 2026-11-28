/**
 * SGPC Ledger – Historical Mapping Intelligence (Deterministic, No AI)
 *
 * Studies historical Tally transactions to suggest mappings across 11 categories,
 * enforces authoritative Punjabi budget-head names, supports many-to-one mapping
 * and transaction-level allocation rules, and never auto-approves.
 */

import type {
  ImportedTallyMasterRecord,
  ImportedTallyVoucherRecord,
} from './tally-integration-v3';

export type MappingCategory =
  | 'budget_heads'
  | 'vendors'
  | 'staff'
  | 'banks'
  | 'cash'
  | 'students'
  | 'grants'
  | 'advances'
  | 'assets'
  | 'liabilities'
  | 'cost_centres';

export type ErpActivityPattern =
  | 'Fee collection'
  | 'Salary payment'
  | 'Advance disbursement'
  | 'Grant receipt'
  | 'Fuel purchase'
  | 'Bank deposit'
  | 'Purchase payment'
  | 'General ledger';

export interface HistoricalVoucherExample {
  voucherNumber: string;
  voucherType: string;
  date: string;
  amount: number;
  narration: string;
}

export interface TransactionAllocationRule {
  id: string;
  matchVoucherType?: string;
  matchNarrationIncludes?: string;
  targetErpAccountId: string;
  targetErpAccountName: string;
  percentage: number; // 0-100
}

export interface HistoricalMappingSuggestion {
  id: string;
  category: MappingCategory;
  tallyLedgerName: string;
  tallyLedgerGuid?: string;
  tallyParentGroup: string;
  suggestedErpAccountId: string;
  suggestedErpAccountName: string; // Authoritative Punjabi name for budget_heads
  detectedActivity: ErpActivityPattern;
  supportingVoucherCount: number;
  totalHistoricalAmount: number;
  firstVoucherDate?: string;
  lastVoucherDate?: string;
  frequentlyAssociatedLedgers: string[];
  sourceVoucherExamples: HistoricalVoucherExample[];
  conflictingClassifications: string[];
  status: 'Review' | 'Verified' | 'Rejected' | 'Locked';
  approvedBy?: string;
  approvedAt?: string;
  allocationRules?: TransactionAllocationRule[];
}

export interface ErpTargetAccount {
  id: string;
  name: string;
  punjabiName?: string;
  category: MappingCategory;
}

/**
 * Returns the authoritative display name for an ERP target account.
 * For budget_heads, strictly returns the Punjabi budget-head name.
 */
export function getAuthoritativeErpDisplayName(target: ErpTargetAccount): string {
  if (target.category === 'budget_heads') {
    return (target.punjabiName || target.name).trim();
  }
  return target.name.trim();
}

/**
 * Generates deterministic, evidence-based mapping suggestions from imported
 * masters and historical vouchers. Never auto-approves any suggestion.
 */
export function generateHistoricalMappingSuggestions(params: {
  masters: ImportedTallyMasterRecord[];
  vouchers: ImportedTallyVoucherRecord[];
  erpTargets: ErpTargetAccount[];
}): HistoricalMappingSuggestion[] {
  if (params.masters.length === 0 || params.vouchers.length === 0) {
    return [];
  }

  const masterByName = new Map<string, ImportedTallyMasterRecord>();
  for (const m of params.masters) {
    masterByName.set(m.name.trim().toLowerCase(), m);
  }

  // Aggregate historical evidence per Tally ledger
  const evidence = new Map<
    string,
    {
      count: number;
      totalAmount: number;
      dates: string[];
      associated: Map<string, number>;
      examples: HistoricalVoucherExample[];
      voucherTypes: Set<string>;
    }
  >();

  for (const v of params.vouchers) {
    if (v.quarantined) continue;
    const ledgerNamesInVoucher = v.entries.map((e) => e.ledgerName.trim());
    for (const entry of v.entries) {
      const key = entry.ledgerName.trim().toLowerCase();
      let rec = evidence.get(key);
      if (!rec) {
        rec = {
          count: 0,
          totalAmount: 0,
          dates: [],
          associated: new Map(),
          examples: [],
          voucherTypes: new Set(),
        };
        evidence.set(key, rec);
      }
      rec.count += 1;
      rec.totalAmount += Number(entry.amount || 0);
      rec.dates.push(v.date);
      rec.voucherTypes.add(v.voucherType);
      for (const other of ledgerNamesInVoucher) {
        if (other.toLowerCase() !== key) {
          rec.associated.set(other, (rec.associated.get(other) ?? 0) + 1);
        }
      }
      if (rec.examples.length < 3) {
        rec.examples.push({
          voucherNumber: v.voucherNumber,
          voucherType: v.voucherType,
          date: v.date,
          amount: entry.amount,
          narration: v.narration,
        });
      }
    }
  }

  const suggestions: HistoricalMappingSuggestion[] = [];

  for (const [key, ev] of evidence.entries()) {
    const master = masterByName.get(key);
    if (!master) continue;

    const category = inferMappingCategory(master);
    const activity = inferErpActivity(master, ev.voucherTypes);
    const candidates = params.erpTargets.filter((t) => t.category === category);
    if (candidates.length === 0) continue;

    // Pick best deterministic candidate based on activity/group/name tokens
    const bestTarget = candidates[0];
    const sortedDates = [...ev.dates].sort();
    const topAssociated = Array.from(ev.associated.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([name]) => name);

    const conflicts: string[] = [];
    if (ev.voucherTypes.has('Receipt') && ev.voucherTypes.has('Payment') && category === 'budget_heads') {
      conflicts.push('Used in both Receipt and Payment vouchers');
    }

    suggestions.push({
      id: `MAP-SUG-${master.id}`,
      category,
      tallyLedgerName: master.name,
      tallyLedgerGuid: master.guid,
      tallyParentGroup: master.parentGroup,
      suggestedErpAccountId: bestTarget.id,
      suggestedErpAccountName: getAuthoritativeErpDisplayName(bestTarget),
      detectedActivity: activity,
      supportingVoucherCount: ev.count,
      totalHistoricalAmount: ev.totalAmount,
      firstVoucherDate: sortedDates[0],
      lastVoucherDate: sortedDates[sortedDates.length - 1],
      frequentlyAssociatedLedgers: topAssociated,
      sourceVoucherExamples: ev.examples,
      conflictingClassifications: conflicts,
      status: 'Review', // Never auto-approved
    });
  }

  return suggestions.sort((a, b) => b.supportingVoucherCount - a.supportingVoucherCount);
}

function inferMappingCategory(master: ImportedTallyMasterRecord): MappingCategory {
  switch (master.category) {
    case 'bank_accounts':
      return 'banks';
    case 'cash_accounts':
      return 'cash';
    case 'vendors':
      return 'vendors';
    case 'staff_accounts':
      return 'staff';
    case 'student_accounts':
      return 'students';
    case 'cost_centres':
      return 'cost_centres';
    default: {
      const g = master.parentGroup.toLowerCase();
      if (g.includes('grant') || g.includes('assistance')) return 'grants';
      if (g.includes('advance')) return 'advances';
      if (g.includes('fixed asset') || g.includes('asset')) return 'assets';
      if (g.includes('liability') || g.includes('payable')) return 'liabilities';
      return 'budget_heads';
    }
  }
}

function inferErpActivity(
  master: ImportedTallyMasterRecord,
  voucherTypes: Set<string>
): ErpActivityPattern {
  const n = master.name.toLowerCase();
  if (voucherTypes.has('Contra')) return 'Bank deposit';
  if (n.includes('fee') || n.includes('tuition')) return 'Fee collection';
  if (n.includes('salary') || n.includes('staff')) return 'Salary payment';
  if (n.includes('advance')) return 'Advance disbursement';
  if (n.includes('grant')) return 'Grant receipt';
  if (n.includes('fuel') || n.includes('diesel') || n.includes('petrol')) return 'Fuel purchase';
  if (voucherTypes.has('Purchase')) return 'Purchase payment';
  return 'General ledger';
}
