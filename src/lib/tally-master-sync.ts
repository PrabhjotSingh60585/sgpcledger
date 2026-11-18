'use client';

import { getStoredAccounts, saveStoredAccounts } from './accounts-store';
import { normalizeLedgerName, roundToPaise } from './tally-matching-engine';
import type { AccountCategory, AccountHead } from './types';

/**
 * Tally master ingestion (Phases 2 and 4 of the mapping plan).
 *
 * Turns a pasted/exported Tally ledger list into reviewed ERP chart-of-accounts
 * records, or into a field-level enrichment diff against an existing head — so a
 * ledger no longer has to be renamed in Tally to match the ERP spelling.
 */

export type TallyLedgerInput = {
  name: string;
  group?: string;
  code?: string;
  openingBalance?: number;
  openingType?: 'Dr' | 'Cr';
};

const HEADER_HINTS = ['ledger', 'name', 'group', 'opening', 'balance', 'code', 'debit', 'credit'];

function splitCells(line: string, delimiter: string): string[] {
  return line.split(delimiter).map(cell => cell.trim().replace(/^"|"$/g, ''));
}

function detectDelimiter(line: string): string {
  const candidates = ['\t', '|', ';', ','];
  let best = '';
  let bestCount = 0;
  candidates.forEach(delimiter => {
    const count = line.split(delimiter).length - 1;
    if (count > bestCount) {
      best = delimiter;
      bestCount = count;
    }
  });
  return best;
}

export function parseTallyLedgerInput(text: string): TallyLedgerInput[] {
  const rawLines = String(text || '')
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);
  if (!rawLines.length) return [];

  const delimiter = detectDelimiter(rawLines.find(line => /[\t|;,]/.test(line)) || '');
  const rows = rawLines.map(line =>
    delimiter ? splitCells(line, delimiter) : [line]
  );

  const firstRowLooksLikeHeader = rows[0].some(cell => HEADER_HINTS.includes(normalizeLedgerName(cell).split(' ')[0]));
  const body = firstRowLooksLikeHeader ? rows.slice(1) : rows;

  const results: TallyLedgerInput[] = [];
  for (const cells of body) {
    const name = String(cells[0] || '').trim();
    if (!name || /^(total|grand total|sub total)$/i.test(name)) continue;

    const group = delimiter ? String(cells[1] || '').trim() : '';
    const code = delimiter ? String(cells[2] || '').trim() : '';
    const balanceCell = delimiter ? String(cells[3] || '').trim() : '';

    let openingBalance: number | undefined;
    let openingType: 'Dr' | 'Cr' | undefined;
    if (balanceCell) {
      const isCredit = /cr\b|credit/i.test(balanceCell);
      const isDebit = /dr\b|debit/i.test(balanceCell);
      const numeric = Number(balanceCell.replace(/[^0-9.-]+/g, ''));
      if (Number.isFinite(numeric) && numeric !== 0) {
        openingBalance = Math.abs(roundToPaise(numeric));
        openingType = isCredit ? 'Cr' : isDebit ? 'Dr' : numeric < 0 ? 'Cr' : 'Dr';
      }
    }

    results.push({
      name,
      group: group || undefined,
      code: code && /^[A-Za-z0-9/-]+$/.test(code) ? code : undefined,
      openingBalance,
      openingType,
    });
  }
  return results;
}

export function tallyGroupToCategory(group?: string): AccountCategory {
  const value = normalizeLedgerName(group);
  if (!value) return 'Expense';
  if (/(income|revenue|sales|receipt)/.test(value)) return 'Income';
  if (/(expense|expenditure|purchase|consumption)/.test(value)) return 'Expense';
  if (/(capital|equity|reserve|corpus|fund)\b/.test(value)) return 'Equity';
  if (/(liabilit|creditor|payable|duties|provision|loan|advance received)/.test(value)) return 'Liability';
  if (/(asset|bank|cash|debtor|receivable|stock|fixed)/.test(value)) return 'Asset';
  return 'Expense';
}

export function tallyGroupToSubCategory(group?: string): string {
  const value = String(group || '').trim();
  return value || 'Imported from Tally';
}

function highestNumericCode(accounts: AccountHead[]): number {
  let highest = 1000;
  accounts.forEach(account => {
    const numeric = Number(String(account.code || '').replace(/[^0-9]/g, ''));
    if (Number.isFinite(numeric) && numeric > highest) highest = numeric;
  });
  return highest;
}

export type AccountProposal = {
  key: string;
  tally: TallyLedgerInput;
  account: AccountHead;
  duplicateOf?: AccountHead;
};

/**
 * Builds the ERP account a Tally ledger would create. Existing heads are matched
 * on normalised name or code so a re-import never duplicates a ledger.
 */
export function proposeAccountsFromTallyLedgers(
  ledgers: TallyLedgerInput[],
  existingAccounts: AccountHead[] = getStoredAccounts()
): AccountProposal[] {
  const existing = [...existingAccounts];
  let nextCode = highestNumericCode(existingAccounts) + 10;
  const usedCodes = new Set(existingAccounts.map(account => String(account.code || '').toLowerCase()));
  const usedNames = new Map<string, AccountHead>();
  existingAccounts.forEach(account => usedNames.set(normalizeLedgerName(account.name), account));

  return ledgers.map(ledger => {
    const duplicate =
      usedNames.get(normalizeLedgerName(ledger.name)) ||
      (ledger.code ? existing.find(account => String(account.code || '').toLowerCase() === ledger.code!.toLowerCase()) : undefined);

    let code = ledger.code && !usedCodes.has(ledger.code.toLowerCase()) ? ledger.code : '';
    if (!code) {
      while (usedCodes.has(String(nextCode))) nextCode += 10;
      code = String(nextCode);
      nextCode += 10;
    }
    usedCodes.add(code.toLowerCase());

    const category = tallyGroupToCategory(ledger.group);
    const openingBalance = roundToPaise(ledger.openingBalance || 0);
    const balanceType: 'Dr' | 'Cr' = ledger.openingType || (category === 'Asset' || category === 'Expense' ? 'Dr' : 'Cr');

    const account: AccountHead = {
      id: duplicate?.id || `acc-tally-${normalizeLedgerName(ledger.name).replace(/\s+/g, '-').slice(0, 60)}-${code}`,
      code,
      name: ledger.name,
      category,
      subCategory: tallyGroupToSubCategory(ledger.group),
      openingBalance,
      openingBalanceType: balanceType,
      balanceType,
      currentBalance: openingBalance,
      isActive: true,
      status: 'Active',
      createdAt: new Date().toISOString(),
      tallyLedgerName: ledger.name,
      description: `Created from Tally ledger${ledger.group ? ` (group: ${ledger.group})` : ''}`,
    };

    existing.push(account);
    usedNames.set(normalizeLedgerName(account.name), account);

    return {
      key: `${normalizeLedgerName(ledger.name)}|${code}`,
      tally: ledger,
      account,
      duplicateOf: duplicate,
    };
  });
}

/** Adds reviewed proposals to the chart of accounts; duplicates keep their ERP record. */
export function applyAccountProposals(
  proposals: AccountProposal[],
  existingAccounts: AccountHead[] = getStoredAccounts()
): { accounts: AccountHead[]; created: number; skipped: number } {
  const next = [...existingAccounts];
  const known = new Set(next.map(account => normalizeLedgerName(account.name)));
  const knownCodes = new Set(next.map(account => String(account.code || '').toLowerCase()));
  let created = 0;
  let skipped = 0;

  proposals.forEach(proposal => {
    const nameKey = normalizeLedgerName(proposal.tally.name);
    const codeKey = String(proposal.account.code || '').toLowerCase();
    if (known.has(nameKey) || knownCodes.has(codeKey)) {
      skipped += 1;
      return;
    }
    next.push({ ...proposal.account });
    known.add(nameKey);
    knownCodes.add(codeKey);
    created += 1;
  });

  if (created > 0) saveStoredAccounts(next);
  return { accounts: next, created, skipped };
}

export type EnrichmentField = {
  field: keyof AccountHead | 'openingBalance';
  label: string;
  erpValue: string;
  tallyValue: string;
  apply: boolean;
  /** Locked heads keep their ERP values untouched. */
  locked: boolean;
};

/**
 * Field-level diff for "enrich an existing head with Tally data". Blank Tally
 * values are never applied, so an import can only add information.
 */
export function buildAccountEnrichmentDiff(
  account: AccountHead,
  tally: TallyLedgerInput
): EnrichmentField[] {
  const locked = Boolean((account as any).isLocked) || account.status === 'Locked';
  const proposedName = tally.name?.trim() || '';
  const proposedSubCategory = tallyGroupToSubCategory(tally.group);
  const proposedCategory = tallyGroupToCategory(tally.group);
  const proposedOpening = tally.openingBalance ? roundToPaise(tally.openingBalance) : 0;

  const rows: EnrichmentField[] = [
    {
      field: 'name',
      label: 'Account name',
      erpValue: String(account.name || ''),
      tallyValue: proposedName,
      apply: false,
      locked,
    },
    {
      field: 'subCategory',
      label: 'Group / sub-category',
      erpValue: String(account.subCategory || ''),
      tallyValue: proposedSubCategory,
      apply: false,
      locked,
    },
    {
      field: 'category',
      label: 'Category',
      erpValue: String(account.category || ''),
      tallyValue: proposedCategory,
      apply: false,
      locked,
    },
    {
      field: 'openingBalance',
      label: 'Opening balance',
      erpValue: String(account.openingBalance ?? 0),
      tallyValue: proposedOpening ? `${proposedOpening} ${tally.openingType || ''}`.trim() : '',
      apply: false,
      locked,
    },
  ];

  return rows.map(row => ({
    ...row,
    apply: Boolean(row.tallyValue) && row.tallyValue !== row.erpValue && !row.locked,
  }));
}

export function applyEnrichmentToAccount(
  account: AccountHead,
  tally: TallyLedgerInput,
  selectedFields: Array<EnrichmentField['field']>
): AccountHead {
  const updated: AccountHead = { ...account, tallyLedgerName: tally.name || account.tallyLedgerName };
  const selected = new Set(selectedFields);

  if (selected.has('name') && tally.name?.trim()) updated.name = tally.name.trim();
  if (selected.has('subCategory')) updated.subCategory = tallyGroupToSubCategory(tally.group);
  if (selected.has('category')) updated.category = tallyGroupToCategory(tally.group);
  if (selected.has('openingBalance') && tally.openingBalance) {
    updated.openingBalance = roundToPaise(tally.openingBalance);
    updated.openingBalanceType = tally.openingType || updated.openingBalanceType;
    updated.balanceType = tally.openingType || updated.balanceType;
  }
  return updated;
}
