/**
 * SGPC Ledger — Smart Punjabi Account Mapping Engine
 * 
 * Rules:
 * 1. ERP Budget Head column displays ONLY original approved Punjabi budget head names.
 *    No English translations alongside Punjabi names.
 * 2. Fetches names directly from approved budget masters / approved fiscal budgets.
 * 3. Exact spelling, numbering, sequence, and accounting classification preserved.
 * 4. Original Tally ledger names preserved in their existing language.
 * 5. Uses permanent budget head IDs for mapping rather than volatile strings.
 * 6. Intelligent Mapping Filters:
 *    - Available COA Matches: only compatible budget heads with suitable Tally candidate ledgers
 *    - All Budget Heads: complete approved Punjabi budget
 *    - Income Heads: income-related budget heads
 *    - Expenditure Heads: expense-related budget heads
 *    - Mapped: successfully mapped accounts
 *    - Unmapped: pending compatible mappings
 *    - Missing in Tally: budget heads without compatible Tally ledgers
 *    - Unused Tally Ledgers: imported accounts without ERP mapping
 *    - Duplicate Mapping: conflicting mappings
 *    - Group and Subgroup classification
 *    - Transaction Activity / Zero Activity
 */

import { SGPC_OFFICIAL_ACCOUNT_HEADS } from '@/app/dashboard/budgets/budget-master-heads';
import type { BudgetMasterHead } from '@/types/budget-builder';
import type { TallyLedgerInput } from '@/lib/tally-master-sync';
import type { TallyAccountMapping } from '@/lib/tally-account-identity-service';

export interface ProbableTallyCandidate {
  ledgerName: string;
  group?: string;
  score: number;
  reason: string;
}

export interface PunjabiBudgetHeadMappingItem {
  headId: string;
  headCode: string;
  punjabiName: string; // ONLY Punjabi name, e.g. "ਤਨਖਾਹਾਂ", "ਬਿਜਲੀ ਖਰਚ"
  internalEnglishAlias: string; // Used ONLY for background matching engine, never rendered in Punjabi column
  category: 'income' | 'expense' | 'pl_support';
  subCategory?: string;
  sortOrder: number;
  tallyLedgerName?: string;
  tallyGroup?: string;
  mappingId?: string;
  status: 'Mapped' | 'Available' | 'Missing';
  matchScore?: number;
  matchReason?: string;
  hasActivity?: boolean;
  /** Top 5 probable candidate Tally ledgers computed by multi-tier matching */
  probableCandidates?: ProbableTallyCandidate[];
}

export type SmartMappingFilter =
  | 'available_coa_matches'
  | 'all_budget_heads'
  | 'income_heads'
  | 'expenditure_heads'
  | 'mapped'
  | 'unmapped'
  | 'missing_in_tally'
  | 'unused_tally_ledgers'
  | 'duplicate_mapping'
  | 'has_activity'
  | 'zero_activity';

// Built-in intelligent alias map for matching compatibility (never displayed to user)
const PUNJABI_COMPATIBILITY_PATTERNS: Record<string, RegExp[]> = {
  // Income
  'INC-01': [/annual\s*fee/i, /admission/i, /annual\s*dues/i],
  'INC-02': [/admission\s*fee/i, /entrance/i, /registration/i],
  'INC-03': [/tuition\s*fee/i, /tution/i, /school\s*fee/i, /college\s*fee/i, /student\s*fee/i],
  'INC-04': [/previous\s*year/i, /arrear/i, /outstanding\s*fee/i],
  'INC-05': [/donation/i, /dan/i, /bheta/i, /charity/i, /contribution/i],
  'INC-06': [/transport/i, /bus\s*fee/i, /vehicle\s*fee/i, /van/i],
  'INC-07': [/hostel/i, /boarding/i, /mess\s*fee/i],
  'INC-08': [/sports\s*fee/i, /games/i, /athletic/i],
  'INC-09': [/exam/i, /examination/i, /test\s*fee/i],
  'INC-10': [/library/i, /book\s*bank/i, /reading\s*room/i],
  'INC-11': [/fine/i, /penalty/i, /late\s*fee/i],
  'INC-12': [/other\s*income/i, /misc\s*income/i, /sundry\s*receipt/i],

  // Common Expenses
  'EXP-01': [/salary/i, /salaries/i, /staff\s*pay/i, /remuneration/i, /wages/i, /honorarium/i],
  'EXP-02': [/electricity/i, /power/i, /bijli/i, /energy/i, /electric\s*bill/i],
  'EXP-03': [/telephone/i, /phone/i, /mobile/i, /broadband/i, /internet/i],
  'EXP-04': [/water/i, /jal/i, /sewerage/i],
  'EXP-05': [/stationery/i, /printing/i, /paper/i, /office\s*supplies/i],
  'EXP-06': [/building\s*repair/i, /maintenance/i, /repair\s*&\s*maint/i, /renovation/i],
  'EXP-07': [/vehicle/i, /diesel/i, /petrol/i, /fuel/i, /bus\s*repair/i],
  'EXP-08': [/audit\s*fee/i, /legal/i, /professional/i, /consultant/i],
  'EXP-09': [/bank\s*charges/i, /commission/i, /sms\s*charges/i],
  'EXP-10': [/advertisement/i, /publicity/i, /newspaper/i, /tender/i],
  'EXP-11': [/security/i, /guard/i, /watchman/i, /surveillance/i],
  'EXP-12': [/garden/i, /landscaping/i, /plantation/i],
  'EXP-13': [/lab/i, /laboratory/i, /science\s*equipment/i],
  'EXP-14': [/sports\s*material/i, /games\s*equipment/i, /tournament/i],
  'EXP-15': [/function/i, /annual\s*day/i, /gurpurab/i, /celebration/i, /program/i],
};

/**
 * Builds the authoritative Punjabi Budget Heads list directly from ERP master sources.
 * Strips out English display, keeping ONLY pure Punjabi Unicode.
 */
export function getApprovedPunjabiBudgetHeads(customBudgetHeads?: BudgetMasterHead[]): PunjabiBudgetHeadMappingItem[] {
  const masterHeads = customBudgetHeads && customBudgetHeads.length > 0
    ? customBudgetHeads
    : SGPC_OFFICIAL_ACCOUNT_HEADS;

  return masterHeads.map((head, idx) => ({
    headId: head.headId || `bh-${head.headCode.toLowerCase()}`,
    headCode: head.headCode,
    punjabiName: head.punjabiName.trim(), // PURE PUNJABI ONLY
    internalEnglishAlias: head.englishName.trim(), // internal alias for matching only
    category: head.category,
    subCategory: head.subCategory,
    sortOrder: head.sortOrder || idx + 1,
    status: 'Missing',
  }));
}

/**
 * Determines whether a Tally ledger is compatible with an approved Punjabi Budget Head,
 * and returns top scored candidates.
 */
export function findTopCompatibleTallyLedgers(
  head: PunjabiBudgetHeadMappingItem,
  tallyLedgers: Array<{ name: string; group?: string }>
): ProbableTallyCandidate[] {
  const patterns = PUNJABI_COMPATIBILITY_PATTERNS[head.headCode] || [];
  const alias = head.internalEnglishAlias.toLowerCase();
  const aliasTokens = alias.split(/\s+/).filter(t => t.length > 2);

  const scored: ProbableTallyCandidate[] = [];

  for (const ldg of tallyLedgers) {
    const ldgName = ldg.name.trim();
    if (!ldgName) continue;
    const ldgLower = ldgName.toLowerCase();
    const ldgGroup = (ldg.group || '').toLowerCase();

    // Check classification compatibility
    const isIncomeHead = head.category === 'income';
    const isExpenseHead = head.category === 'expense';
    const isIncomeGroup = /income|revenue|receipt/i.test(ldgGroup);
    const isExpenseGroup = /expense|expenditure|cost/i.test(ldgGroup);

    // If classifications directly conflict (e.g. Bank or Vendor matched with Salary expense), skip
    if (isIncomeHead && isExpenseGroup) continue;
    if (isExpenseHead && isIncomeGroup) continue;
    if (/sundry\s*debtors|sundry\s*creditors|bank\s*accounts|cash-in-hand/i.test(ldgGroup)) {
      continue;
    }

    let score = 0;
    let reason = '';

    // 1. Exact alias match
    if (ldgLower === alias) {
      score = 0.99;
      reason = 'Exact match on ledger name';
    } else {
      // 2. Direct Regex Pattern Match
      for (const pat of patterns) {
        if (pat.test(ldgLower)) {
          score = 0.95;
          reason = `Pattern match for ${head.headCode}`;
          break;
        }
      }

      // 3. Token overlap with internal alias
      if (score === 0) {
        const matchedTokens = aliasTokens.filter(t => ldgLower.includes(t));
        if (matchedTokens.length > 0) {
          const ratio = matchedTokens.length / aliasTokens.length;
          if (ratio >= 0.5) {
            score = 0.7 + ratio * 0.2;
            reason = `Keyword overlap: ${matchedTokens.join(', ')}`;
          }
        }
      }

      // 4. Group alignment nudge
      if (score === 0 && ((isIncomeHead && isIncomeGroup) || (isExpenseHead && isExpenseGroup))) {
        score = 0.45;
        reason = `Matching group category: ${ldg.group || 'Direct'}`;
      }
    }

    if (score > 0) {
      scored.push({
        ledgerName: ldgName,
        group: ldg.group,
        score: Number(score.toFixed(2)),
        reason,
      });
    }
  }

  // Sort descending by score and pick top 5
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 5);
}

export function findCompatibleTallyLedger(
  head: PunjabiBudgetHeadMappingItem,
  tallyLedgers: Array<{ name: string; group?: string }>
): { ledgerName?: string; group?: string; score: number; reason: string } | null {
  const top = findTopCompatibleTallyLedgers(head, tallyLedgers);
  return top.length > 0 ? top[0] : null;
}

/**
 * Computes Smart Account Mapping rows with intelligent filters and statistics.
 */
export function computeSmartPunjabiMappings(options: {
  punjabiBudgetHeads: PunjabiBudgetHeadMappingItem[];
  tallyLedgers: Array<{ name: string; group?: string }>;
  existingMappings: TallyAccountMapping[];
  activeFilter: SmartMappingFilter;
  activeCategory?: 'all' | 'income' | 'expense' | 'pl_support';
  searchQuery?: string;
  activityLedgers?: Set<string>;
}): {
  items: PunjabiBudgetHeadMappingItem[];
  stats: {
    totalBudgetHeads: number;
    mappedCount: number;
    unmappedCount: number;
    availableMatchesCount: number;
    missingInTallyCount: number;
    unusedTallyCount: number;
    duplicateMappingCount: number;
  };
  unusedTallyLedgers: Array<{ name: string; group?: string }>;
} {
  const {
    punjabiBudgetHeads,
    tallyLedgers,
    existingMappings,
    activeFilter,
    activeCategory = 'all',
    searchQuery = '',
    activityLedgers = new Set<string>(),
  } = options;

  // Build lookup of approved/active mappings by budget head ID or code
  const mappingByHeadId = new Map<string, TallyAccountMapping>();
  const mappingByLedgerName = new Map<string, TallyAccountMapping[]>();

  existingMappings.forEach(m => {
    const headKey = m.erpBudgetHeadId || m.erpTargetId || m.erpAccountCode;
    if (headKey) {
      mappingByHeadId.set(headKey, m);
    }
    const ldgKey = m.tallyLedgerName.toLowerCase().trim();
    const existing = mappingByLedgerName.get(ldgKey) || [];
    existing.push(m);
    mappingByLedgerName.set(ldgKey, existing);
  });

  const usedTallyLedgerSet = new Set<string>();

  // Map each budget head
  const allResolvedItems: PunjabiBudgetHeadMappingItem[] = punjabiBudgetHeads.map(head => {
    const existing = mappingByHeadId.get(head.headId) || mappingByHeadId.get(head.headCode);
    const hasActivity = activityLedgers.has(head.headId) || (existing && activityLedgers.has(existing.tallyLedgerName));

    if (existing && existing.status === 'approved') {
      usedTallyLedgerSet.add(existing.tallyLedgerName.toLowerCase().trim());
      return {
        ...head,
        tallyLedgerName: existing.tallyLedgerName,
        tallyGroup: existing.tallyGroup,
        mappingId: existing.id,
        status: 'Mapped',
        hasActivity,
      };
    }

    // Check for compatible candidates in imported Tally COA
    const topCandidates = findTopCompatibleTallyLedgers(head, tallyLedgers);
    const match = topCandidates.length > 0 ? topCandidates[0] : null;
    if (match) {
      return {
        ...head,
        tallyLedgerName: match.ledgerName,
        tallyGroup: match.group,
        status: 'Available',
        matchScore: match.score,
        matchReason: match.reason,
        hasActivity,
        probableCandidates: topCandidates,
      };
    }

    return {
      ...head,
      status: 'Missing',
      hasActivity,
      probableCandidates: topCandidates,
    };
  });

  // Calculate Unused Tally Ledgers
  const unusedTallyLedgers = tallyLedgers.filter(
    l => !usedTallyLedgerSet.has(l.name.toLowerCase().trim())
  );

  // Calculate Duplicate Mappings
  let duplicateCount = 0;
  mappingByLedgerName.forEach(list => {
    if (list.length > 1) duplicateCount += 1;
  });

  // Calculate Stats
  const totalBudgetHeads = allResolvedItems.length;
  const mappedCount = allResolvedItems.filter(i => i.status === 'Mapped').length;
  const unmappedCount = totalBudgetHeads - mappedCount;
  const availableMatchesCount = allResolvedItems.filter(i => i.status === 'Available').length;
  const missingInTallyCount = allResolvedItems.filter(i => i.status === 'Missing').length;
  const unusedTallyCount = unusedTallyLedgers.length;

  // Filter items according to active filter
  let filtered = allResolvedItems;

  if (activeCategory !== 'all') {
    filtered = filtered.filter(i => i.category === activeCategory);
  }

  switch (activeFilter) {
    case 'available_coa_matches':
      // Default recommended view: only compatible budget heads with suitable Tally candidate ledgers
      filtered = filtered.filter(i => i.status === 'Mapped' || i.status === 'Available');
      break;
    case 'mapped':
      filtered = filtered.filter(i => i.status === 'Mapped');
      break;
    case 'unmapped':
      filtered = filtered.filter(i => i.status !== 'Mapped');
      break;
    case 'missing_in_tally':
      filtered = filtered.filter(i => i.status === 'Missing');
      break;
    case 'income_heads':
      filtered = filtered.filter(i => i.category === 'income');
      break;
    case 'expenditure_heads':
      filtered = filtered.filter(i => i.category === 'expense');
      break;
    case 'has_activity':
      filtered = filtered.filter(i => i.hasActivity);
      break;
    case 'zero_activity':
      filtered = filtered.filter(i => !i.hasActivity);
      break;
    case 'duplicate_mapping':
      filtered = filtered.filter(i => {
        if (!i.tallyLedgerName) return false;
        const mappedList = mappingByLedgerName.get(i.tallyLedgerName.toLowerCase().trim()) || [];
        return mappedList.length > 1;
      });
      break;
    case 'all_budget_heads':
    default:
      // Show all
      break;
  }

  // Search query filter (search by Punjabi name, head code, or Tally ledger name)
  if (searchQuery.trim()) {
    const q = searchQuery.toLowerCase().trim();
    filtered = filtered.filter(i =>
      i.punjabiName.toLowerCase().includes(q) ||
      i.headCode.toLowerCase().includes(q) ||
      (i.tallyLedgerName && i.tallyLedgerName.toLowerCase().includes(q))
    );
  }

  return {
    items: filtered,
    stats: {
      totalBudgetHeads,
      mappedCount,
      unmappedCount,
      availableMatchesCount,
      missingInTallyCount,
      unusedTallyCount,
      duplicateMappingCount: duplicateCount,
    },
    unusedTallyLedgers,
  };
}
