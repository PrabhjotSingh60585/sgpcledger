'use client';

import { v4 as uuidv4 } from 'uuid';
import type { AccountHead } from '@/lib/types';
import { SGPC_OFFICIAL_ACCOUNT_HEADS } from '@/app/dashboard/budgets/budget-master-heads';

// ============================================================
// Three-identity model for every imported transaction
// ============================================================
export interface TallyAccountMapping {
  id: string;
  tallyLedgerName: string;        // e.g. "Electricity Expenses"
  tallyGroup?: string;            // e.g. "Indirect Expenses"
  erpAccountId: string;           // e.g. "acc-5020"
  erpAccountName: string;         // e.g. "Electricity Charges"
  erpAccountCode: string;         // e.g. "5020"
  erpBudgetHeadId?: string;
  erpBudgetHeadName?: string;     // e.g. "Electricity Charges" (what reports show)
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

/** Lowercase, strip punctuation, collapse spaces */
function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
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
  erpAccounts: AccountHead[]
): { account: AccountHead; confidence: number } | undefined {
  for (const rule of ALIAS_RULES) {
    if (!rule.test.test(normalizedLedger)) continue;
    for (const token of rule.tokens) {
      const hit = erpAccounts.find(a =>
        normalizeName(a.name).includes(token)
      );
      if (hit) return { account: hit, confidence: 0.75 };
    }
  }
  return undefined;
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

  // ── Step 1: exact match in existingMappings ─────────────────
  const exactExisting = existingMappings.find(
    m =>
      m.tallyLedgerName === tallyLedgerName &&
      (m.status === 'approved' || m.status === 'auto_approved')
  );
  if (exactExisting) {
    return {
      tallyLedgerName,
      tallyGroup,
      erpAccountId:    exactExisting.erpAccountId,
      erpAccountName:  exactExisting.erpAccountName,
      erpAccountCode:  exactExisting.erpAccountCode,
      erpBudgetHeadId:   exactExisting.erpBudgetHeadId,
      erpBudgetHeadName: exactExisting.erpBudgetHeadName,
      confidence: 1.0,
      matchType: 'exact',
      status: 'auto_approved',
    };
  }

  const normalizedLedger = normalizeName(tallyLedgerName);

  // ── Step 2: exact name match in erpAccounts ─────────────────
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

  // ── Step 2b: normalized substring match ────────────────────
  const substringHit = erpAccounts.find(a =>
    normalizeName(a.name).includes(normalizedLedger) ||
    normalizedLedger.includes(normalizeName(a.name))
  );
  if (substringHit) {
    return {
      tallyLedgerName,
      tallyGroup,
      erpAccountId:    substringHit.id,
      erpAccountName:  substringHit.name,
      erpAccountCode:  substringHit.code,
      erpBudgetHeadName: substringHit.name,
      confidence: 0.85,
      matchType: 'normalized',
      status: 'auto_approved',
    };
  }

  // ── Step 3: alias map ────────────────────────────────────────
  const aliasResult = tryAliasMatch(normalizedLedger, erpAccounts);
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
