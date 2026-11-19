'use client';

import { v4 as uuidv4 } from 'uuid';
import type { AccountHead } from '@/lib/types';
import { SGPC_OFFICIAL_ACCOUNT_HEADS } from '@/app/dashboard/budgets/budget-master-heads';

// ============================================================
// Three-identity model for every imported transaction
// ============================================================

/** Every ERP master a Tally ledger may be resolved to. */
export type ErpTargetType = 'account' | 'budget_head' | 'party' | 'grant' | 'fixed_asset' | 'bank';

export const ERP_TARGET_LABELS: Record<ErpTargetType, string> = {
  account: 'Chart of Accounts',
  budget_head: 'Budget Heads',
  party: 'Beneficiaries & Parties',
  grant: 'Grants',
  fixed_asset: 'Fixed Assets',
  bank: 'Bank Accounts',
};

export interface TallyAccountMapping {
  id: string;
  tallyLedgerName: string;        // e.g. "Electricity Expenses"
  tallyGroup?: string;            // e.g. "Indirect Expenses"
  erpAccountId: string;           // e.g. "acc-5020"
  erpAccountName: string;         // e.g. "Electricity Charges"
  erpAccountCode: string;         // e.g. "5020"
  erpBudgetHeadId?: string;
  erpBudgetHeadName?: string;     // e.g. "Electricity Charges" (what reports show)
  /** Which ERP master this ledger resolves to. Defaults to 'account' for legacy rows. */
  erpTargetType?: ErpTargetType;
  erpTargetId?: string;
  erpTargetName?: string;
  erpTargetCode?: string;
  /** Other Tally spellings that resolve to this same approved mapping. */
  tallyAliases?: string[];
  confidence: number;             // 0–1
  matchType: 'exact' | 'normalized' | 'category' | 'ai_suggested' | 'manual' | 'proposed_new' | 'unmapped';
  status: 'pending_review' | 'approved' | 'rejected' | 'auto_approved';
  proposedNewAccount?: {
    name: string;
    category: 'Asset' | 'Liability' | 'Income' | 'Expense' | 'Equity';
    subCategory: string;
    suggestedCode: string;
  };
  approvedBy?: string;
  approvedAt?: string;
  branchId: string;
  financialYear: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================
// Storage constants
// ============================================================
export const TALLY_ACCOUNT_MAPPINGS_KEY = 'sgpc.tallyAccountMappings.v1';
export const TALLY_ACCOUNT_MAPPINGS_EVENT = 'sgpc:tally-account-mappings-updated';

// ============================================================
// CRUD helpers — localStorage (mirrors tally-erp-bridge.ts)
// ============================================================

/**
 * Generate default seed mappings from standard SGPC Institutional Chart of Accounts & Budget Heads.
 * This guarantees the system always has active, verified 1:1 ledger mappings ready for instant use.
 */
export function getDefaultTallyAccountMappings(branchId: string = 'main', financialYear: string = 'ALL'): TallyAccountMapping[] {
  const now = '2026-04-01T00:00:00.000Z';
  return SGPC_OFFICIAL_ACCOUNT_HEADS.map((head, idx) => {
    const isIncome = head.category === 'income';
    const isSupport = head.category === 'pl_support';
    const groupName = isIncome
      ? 'Direct Incomes'
      : isSupport
        ? 'Grants & Institutional Support'
        : (head.subCategory || 'Indirect Expenses');

    return {
      id: `default-map-${head.headCode.toLowerCase()}-${head.headId}`,
      tallyLedgerName: head.englishName,
      tallyGroup: groupName,
      erpAccountId: `acc-${head.headId}`,
      erpAccountName: head.englishName,
      erpAccountCode: head.headCode,
      erpBudgetHeadId: head.headId,
      erpBudgetHeadName: `${head.punjabiName} (${head.englishName})`,
      confidence: 1.0,
      matchType: 'exact',
      status: 'auto_approved',
      branchId,
      financialYear,
      createdAt: now,
      updatedAt: now,
    };
  });
}

export function getStoredTallyAccountMappings(): TallyAccountMapping[] {
  if (typeof window === 'undefined') return getDefaultTallyAccountMappings();
  try {
    const parsed = JSON.parse(localStorage.getItem(TALLY_ACCOUNT_MAPPINGS_KEY) || '[]');
    if (Array.isArray(parsed) && parsed.length > 0) {
      const valid = parsed.filter((item): item is TallyAccountMapping =>
        Boolean(
          item &&
          typeof item.id === 'string' &&
          typeof item.tallyLedgerName === 'string' &&
          typeof item.erpAccountId === 'string'
        )
      );
      if (valid.length > 0) return valid;
    }
    // Storage is empty or cleared; populate and return defaults
    const defaults = getDefaultTallyAccountMappings();
    localStorage.setItem(TALLY_ACCOUNT_MAPPINGS_KEY, JSON.stringify(defaults));
    return defaults;
  } catch {
    return getDefaultTallyAccountMappings();
  }
}

export function saveTallyAccountMappings(mappings: TallyAccountMapping[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(TALLY_ACCOUNT_MAPPINGS_KEY, JSON.stringify(mappings));
    window.dispatchEvent(new CustomEvent(TALLY_ACCOUNT_MAPPINGS_EVENT));
  } catch (error) {
    console.error('[TallyAccountIdentity] Failed to persist account mappings', error);
  }
}

export function upsertTallyAccountMapping(mapping: TallyAccountMapping): void {
  const all = getStoredTallyAccountMappings();
  const idx = all.findIndex(m => m.id === mapping.id);
  if (idx >= 0) {
    all[idx] = { ...mapping, updatedAt: new Date().toISOString() };
  } else {
    all.push(mapping);
  }
  saveTallyAccountMappings(all);
}

export function approveTallyAccountMapping(id: string, approvedBy: string): void {
  const all = getStoredTallyAccountMappings();
  const idx = all.findIndex(m => m.id === id);
  if (idx < 0) return;
  all[idx] = {
    ...all[idx],
    status: 'approved',
    approvedBy,
    approvedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  saveTallyAccountMappings(all);
}

export function rejectTallyAccountMapping(id: string): void {
  const all = getStoredTallyAccountMappings();
  const idx = all.findIndex(m => m.id === id);
  if (idx < 0) return;
  all[idx] = {
    ...all[idx],
    status: 'rejected',
    updatedAt: new Date().toISOString(),
  };
  saveTallyAccountMappings(all);
}

// ============================================================
// Internal helpers
// ============================================================

/** Lowercase, strip punctuation, collapse spaces (Unicode-safe for Gurmukhi). */
function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Alias map: given a normalised Tally ledger name, returns
 * one or more search tokens that should match an ERP account name.
 */
const ALIAS_RULES: Array<{ test: RegExp; tokens: string[] }> = [
  { test: /^electricity/,                    tokens: ['electricity'] },
  { test: /^(salary|salaries|pay\b|payroll)/, tokens: ['salary', 'staff'] },
  { test: /^(telephone|communication|mobile|phone)/, tokens: ['communication', 'telephone'] },
  { test: /^(repair|maintenance|building repair)/, tokens: ['maintenance', 'repair'] },
  { test: /^(printing|stationery|stationary)/, tokens: ['stationery', 'printing'] },
  { test: /^water/,                          tokens: ['water'] },
  { test: /^(fuel|petrol|diesel)/,           tokens: ['fuel', 'vehicle'] },
  { test: /^(computer|software|it |information tech)/, tokens: ['computer', 'it'] },
  { test: /^(cash|rokar|petty cash)/,        tokens: ['cash'] },
  { test: /^bank/,                           tokens: ['bank'] },
];

/** Try alias map; returns matched AccountHead or undefined */
function tryAliasMatch(
  normalizedLedger: string,
  erpAccounts: AccountHead[],
  expectedCategory?: AccountHead['category']
): { account: AccountHead; confidence: number } | undefined {
  for (const rule of ALIAS_RULES) {
    if (!rule.test.test(normalizedLedger)) continue;
    for (const token of rule.tokens) {
      const hits = erpAccounts.filter(a =>
        normalizeName(a.name).includes(token) &&
        (!expectedCategory || a.category === expectedCategory)
      );
      // Ambiguous aliases (several candidate heads) are left for manual review.
      if (hits.length === 1) return { account: hits[0], confidence: 0.75 };
      if (hits.length > 1) return undefined;
    }
  }
  return undefined;
}

// ============================================================
// Approved budget-head resolution (Phase 2)
// ============================================================

/**
 * Institutional keyword → approved budget-head token rules. These mirror the
 * Tally spellings seen in the field but always resolve to an official SGPC
 * budget head, never to a new name invented by the import.
 */
const BUDGET_HEAD_ALIAS_RULES: Array<{ test: RegExp; tokens: string[] }> = [
  { test: /electricity|power|bijli/, tokens: ['electricity'] },
  { test: /salary|salaries|payroll|wages/, tokens: ['salary'] },
  { test: /water|filtration/, tokens: ['water'] },
  { test: /telephone|internet|broadband|wifi|communication/, tokens: ['telephone', 'internet'] },
  { test: /stationery|stationary|printing/, tokens: ['stationery', 'printing'] },
  { test: /fuel|petrol|diesel|generator/, tokens: ['fuel', 'generator'] },
  { test: /rent/, tokens: ['rent'] },
  { test: /repair|maintenance/, tokens: ['repair', 'maintenance'] },
  { test: /audit/, tokens: ['audit'] },
  { test: /transport|vehicle|bus/, tokens: ['transport', 'vehicle'] },
  { test: /medical|hospital|medicine/, tokens: ['medical'] },
  { test: /furniture|fixture/, tokens: ['furniture'] },
  { test: /computer|software|information tech/, tokens: ['computer', 'software'] },
  { test: /scholarship/, tokens: ['scholarship'] },
  { test: /grant/, tokens: ['grant'] },
  { test: /donation|golak|offering/, tokens: ['donation', 'golak'] },
  { test: /tuition/, tokens: ['tuition'] },
  { test: /admission/, tokens: ['admission'] },
];

function budgetHeadCategory(head: (typeof SGPC_OFFICIAL_ACCOUNT_HEADS)[number]): AccountHead['category'] {
  if (head.category === 'income' || head.category === 'pl_support') return 'Income';
  return 'Expense';
}

/**
 * Find the official, approved budget head that a Tally ledger belongs to.
 * Exact English/Punjabi names win; otherwise a single unambiguous institutional
 * keyword (e.g. "Electricity Expenses" → "Electricity Utility Bills") is used.
 * Ambiguous keywords return undefined so the ledger is proposed for review.
 */
export function findApprovedBudgetHeadForLedger(
  tallyLedgerName: string
): (typeof SGPC_OFFICIAL_ACCOUNT_HEADS)[number] | undefined {
  const normalized = normalizeName(tallyLedgerName);
  if (!normalized) return undefined;

  const exact = SGPC_OFFICIAL_ACCOUNT_HEADS.find(head =>
    normalizeName(head.englishName) === normalized ||
    normalizeName(head.punjabiName) === normalized ||
    normalizeName(head.headCode) === normalized
  );
  if (exact) return exact;

  const contained = SGPC_OFFICIAL_ACCOUNT_HEADS.find(head => {
    const headName = normalizeName(head.englishName);
    return headName.length >= 6 && (normalized.includes(headName) || headName.includes(normalized));
  });
  if (contained) return contained;

  for (const rule of BUDGET_HEAD_ALIAS_RULES) {
    if (!rule.test.test(normalized)) continue;
    for (const token of rule.tokens) {
      const hits = SGPC_OFFICIAL_ACCOUNT_HEADS.filter(head => normalizeName(head.englishName).includes(token));
      if (hits.length === 1) return hits[0];
      if (hits.length > 1) return undefined;
    }
  }
  return undefined;
}

/** Resolve the live Chart of Accounts entry that belongs to an approved budget head. */
export function resolveAccountForBudgetHead(
  head: (typeof SGPC_OFFICIAL_ACCOUNT_HEADS)[number],
  erpAccounts: AccountHead[]
): AccountHead | undefined {
  return erpAccounts.find(account => account.id === `acc-${head.headId}`) ||
    erpAccounts.find(account => normalizeName(account.code) === normalizeName(head.headCode)) ||
    erpAccounts.find(account => normalizeName(account.name) === normalizeName(head.englishName));
}

function inferCategoryFromTallyGroup(group?: string): AccountHead['category'] | undefined {
  const g = normalizeName(group || '');
  if (/fixed asset|current asset|cash in hand|bank account|receivable|advance|stock in hand/.test(g)) return 'Asset';
  if (/liabilit|payable|loan|creditor|duties|provision|deposit/.test(g)) return 'Liability';
  if (/income|revenue|sales account|donation|grant|fee/.test(g)) return 'Income';
  if (/expense|purchase|cost/.test(g)) return 'Expense';
  if (/equity|capital|reserve|fund/.test(g)) return 'Equity';
  return undefined;
}

/** Look up an approved mapping by ledger name or one of its saved aliases. */
export function findApprovedTallyMapping(
  tallyLedgerName: string,
  mappings: TallyAccountMapping[]
): TallyAccountMapping | undefined {
  const normalized = normalizeName(tallyLedgerName);
  if (!normalized) return undefined;
  return mappings.find(
    m =>
      (m.status === 'approved' || m.status === 'auto_approved') &&
      (normalizeName(m.tallyLedgerName) === normalized ||
        (m.tallyAliases || []).some(alias => normalizeName(alias) === normalized))
  );
}

/** Generate a suggestedCode beyond the last ERP account code */
function suggestNewCode(erpAccounts: AccountHead[]): string {
  const codes = erpAccounts
    .map(a => parseInt(a.code, 10))
    .filter(n => !isNaN(n));
  const max = codes.length ? Math.max(...codes) : 5000;
  return String(max + 10);
}

// ============================================================
// Core matching engine
// ============================================================

export function matchTallyLedgerToErpAccount(
  tallyLedgerName: string,
  tallyGroup: string | undefined,
  erpAccounts: AccountHead[],
  existingMappings: TallyAccountMapping[]
): Omit<TallyAccountMapping, 'id' | 'branchId' | 'financialYear' | 'createdAt' | 'updatedAt'> {

  const normalizedLedger = normalizeName(tallyLedgerName);
  const expectedCategory = inferCategoryFromTallyGroup(tallyGroup);

  // ── Step 1: an approved mapping for this ledger name or one of its aliases
  // A single ledger alias must not point to multiple approved ERP identities.
  const conflictingApproved = existingMappings.filter(m =>
    (m.status === 'approved' || m.status === 'auto_approved') &&
    (normalizeName(m.tallyLedgerName) === normalizedLedger ||
      (m.tallyAliases || []).some(alias => normalizeName(alias) === normalizedLedger))
  );
  if (new Set(conflictingApproved.map(m => m.erpAccountId)).size > 1) {
    return { tallyLedgerName, tallyGroup, erpAccountId: '',
      erpAccountName: '', erpAccountCode: '', confidence: 0,
      matchType: 'manual', status: 'pending_review' };
  }
  const exactExisting = existingMappings.find(
    m =>
      (m.status === 'approved' || m.status === 'auto_approved') &&
      (normalizeName(m.tallyLedgerName) === normalizedLedger ||
        (m.tallyAliases || []).some(alias => normalizeName(alias) === normalizedLedger))
  );
  if (exactExisting) {
    // An approved mapping must still resolve to a real ERP account.
    // Stale IDs cannot be reused to authorize voucher posting.
    const approvedAccount = erpAccounts.find(account => account.id === exactExisting.erpAccountId);
    if (!approvedAccount) {
      return {
        tallyLedgerName, tallyGroup,
        erpAccountId: '',
        erpAccountName: exactExisting.erpAccountName,
        erpAccountCode: exactExisting.erpAccountCode,
        erpBudgetHeadId: exactExisting.erpBudgetHeadId,
        erpBudgetHeadName: exactExisting.erpBudgetHeadName,
        confidence: 0,
        matchType: 'manual',
        status: 'pending_review',
      };
    }
    return {
      tallyLedgerName,
      tallyGroup,
      erpAccountId:    exactExisting.erpAccountId,
      erpAccountName:  exactExisting.erpAccountName,
      erpAccountCode:  exactExisting.erpAccountCode,
      erpBudgetHeadId:   exactExisting.erpBudgetHeadId,
      erpBudgetHeadName: exactExisting.erpBudgetHeadName,
      tallyAliases: exactExisting.tallyAliases,
      confidence: 1.0,
      matchType: 'exact',
      status: 'auto_approved',
      approvedBy: exactExisting.approvedBy,
      approvedAt: exactExisting.approvedAt,
    };
  }

  // ── Step 2: approved budget head (official name wins over Tally spelling)
  const budgetHead = findApprovedBudgetHeadForLedger(tallyLedgerName);
  if (budgetHead) {
    const account = resolveAccountForBudgetHead(budgetHead, erpAccounts);
    if (account) {
      return {
        tallyLedgerName,
        tallyGroup,
        erpAccountId: account.id,
        erpAccountName: account.name,
        erpAccountCode: account.code,
        erpBudgetHeadId: budgetHead.headId,
        erpBudgetHeadName: budgetHead.englishName,
        confidence: 0.98,
        matchType: 'exact',
        status: 'auto_approved',
      };
    }
    // The approved head exists but has no Chart of Accounts entry yet: propose
    // that head (its name and code), never a renamed Tally ledger.
    return {
      tallyLedgerName,
      tallyGroup,
      erpAccountId: '',
      erpAccountName: budgetHead.englishName,
      erpAccountCode: budgetHead.headCode,
      erpBudgetHeadId: budgetHead.headId,
      erpBudgetHeadName: budgetHead.englishName,
      confidence: 0.9,
      matchType: 'exact',
      status: 'pending_review',
      proposedNewAccount: {
        name: budgetHead.englishName,
        category: budgetHeadCategory(budgetHead),
        subCategory: budgetHead.subCategory || tallyGroup || 'Tally Masters',
        suggestedCode: budgetHead.headCode,
      },
    };
  }

  // ── Step 3: exact name match in erpAccounts ─────────────────
  const directExact = erpAccounts.find(
    a => normalizeName(a.name) === normalizedLedger
  );
  if (directExact) {
    return {
      tallyLedgerName,
      tallyGroup,
      erpAccountId:    directExact.id,
      erpAccountName:  directExact.name,
      erpAccountCode:  directExact.code,
      erpBudgetHeadName: directExact.name,
      confidence: 0.95,
      matchType: 'normalized',
      status: 'auto_approved',
    };
  }

  // Partial names are suggestions only. Never silently approve a ledger
  // based on substring containment: e.g. Staff Advance vs Staff Loan.
  const substringCandidates = erpAccounts.filter(a => {
    const accountName = normalizeName(a.name);
    return normalizedLedger.length >= 5 && accountName.length >= 5 &&
      (!expectedCategory || a.category === expectedCategory) &&
      (accountName.includes(normalizedLedger) || normalizedLedger.includes(accountName));
  });
  if (substringCandidates.length === 1) {
    const account = substringCandidates[0];
    return {
      tallyLedgerName,
      tallyGroup,
      erpAccountId: account.id,
      erpAccountName: account.name,
      erpAccountCode: account.code,
      confidence: 0.75,
      matchType: 'normalized',
      status: 'pending_review',
    };
  }

  // ── Step 4: keyword alias map, category-compatible only ─────
  const aliasResult = tryAliasMatch(normalizedLedger, erpAccounts, expectedCategory);
  if (aliasResult) {
    const { account, confidence } = aliasResult;
    return {
      tallyLedgerName,
      tallyGroup,
      erpAccountId:    account.id,
      erpAccountName:  account.name,
      erpAccountCode:  account.code,
      erpBudgetHeadName: account.name,
      confidence,
      matchType: 'category',
      status: 'pending_review',
    };
  }

  // ── Step 4: no match — propose new account ───────────────────
  // Infer category from tallyGroup or ledger name heuristics
  let category: NonNullable<TallyAccountMapping['proposedNewAccount']>['category'] = 'Expense';
  const g = (tallyGroup || '').toLowerCase();
  if (/asset|fixed|current|cash|bank|receivable|advance/.test(g)) category = 'Asset';
  else if (/liability|payable|loan|creditor|deposit/.test(g))       category = 'Liability';
  else if (/income|receipt|revenue|donation|grant/.test(g))         category = 'Income';
  else if (/equity|capital|fund|reserve/.test(g))                   category = 'Equity';

  const suggestedCode = suggestNewCode(erpAccounts);

  return {
    tallyLedgerName,
    tallyGroup,
    erpAccountId:    `acc-proposed-${suggestedCode}`,
    erpAccountName:  tallyLedgerName,
    erpAccountCode:  suggestedCode,
    erpBudgetHeadName: tallyLedgerName,
    confidence: 0,
    matchType: 'proposed_new',
    status: 'pending_review',
    proposedNewAccount: {
      name: tallyLedgerName,
      category,
      subCategory: tallyGroup || `${category}s`,
      suggestedCode,
    },
  };
}

// ============================================================
// Batch matching
// ============================================================

export function batchMatchTallyLedgers(
  ledgers: Array<{ name: string; group?: string }>,
  erpAccounts: AccountHead[],
  branchId: string,
  financialYear: string
): TallyAccountMapping[] {
  const existing = getStoredTallyAccountMappings();
  const now = new Date().toISOString();
  const results: TallyAccountMapping[] = [];

  for (const ledger of ledgers) {
    // Skip duplicates already in results
    if (results.some(r => r.tallyLedgerName === ledger.name)) continue;

    // An approved mapping (including one saved through an alias) survives
    // re-imports: same id, same approval, same budget-head identity.
    const approved = findApprovedTallyMapping(ledger.name, existing);
    if (approved) {
      results.push({ ...approved, tallyGroup: ledger.group ?? approved.tallyGroup, updatedAt: now });
      continue;
    }

    const matchResult = matchTallyLedgerToErpAccount(
      ledger.name,
      ledger.group,
      erpAccounts,
      existing
    );

    // Determine auto-approve threshold
    const status: TallyAccountMapping['status'] =
      matchResult.confidence >= 0.9 ? 'auto_approved' : matchResult.status;

    const mapping: TallyAccountMapping = {
      id: uuidv4(),
      branchId,
      financialYear,
      createdAt: now,
      updatedAt: now,
      ...matchResult,
      status,
    };

    results.push(mapping);
  }

  return results;
}

// ============================================================
// Resolve identity for a voucher entry
// ============================================================

export function resolveEntryIdentity(
  tallyLedgerName: string,
  mappings: TallyAccountMapping[]
): { erpAccountId: string; erpAccountName: string; erpBudgetHeadName: string } | null {
  const mapping = mappings.find(
    m =>
      m.tallyLedgerName === tallyLedgerName &&
      (m.status === 'approved' || m.status === 'auto_approved')
  );
  if (!mapping) return null;
  return {
    erpAccountId:    mapping.erpAccountId,
    erpAccountName:  mapping.erpAccountName,
    erpBudgetHeadName: mapping.erpBudgetHeadName ?? mapping.erpAccountName,
  };
}

// ============================================================
// Display name helper — always returns a string (used by reports)
// ============================================================

export function getDisplayName(
  tallyLedgerName: string | undefined,
  erpBudgetHeadName: string | undefined,
  erpAccountName: string | undefined
): string {
  return erpBudgetHeadName?.trim() ||
         erpAccountName?.trim() ||
         tallyLedgerName?.trim() ||
         'Unknown Account';
}
