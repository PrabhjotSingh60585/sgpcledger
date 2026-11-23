'use client';

import { getStoredAccounts, saveStoredAccounts } from './accounts-store';
import { normalizeLedgerName, roundToPaise } from './tally-matching-engine';
import { isTallyAdvanceOrLoanLedger, classifyAdvancePartyType } from './tally-advance-sync';
import type { AccountCategory, AccountHead, BankDetail, FixedAsset, Party } from './types';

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
  gstin?: string;
  pan?: string;
  phone?: string;
  email?: string;
  address?: string;
  ifscCode?: string;
  accountNumber?: string;
  assetTag?: string;
  location?: string;
  sanctionRef?: string;
  category?: string;
};

type ColumnMatcher = { field: keyof TallyLedgerInput | 'balance'; test: RegExp };

/** Header-driven column mapping, so an export with extra columns keeps its data. */
const COLUMN_MATCHERS: ColumnMatcher[] = [
  { field: 'name', test: /^(ledger|ledger name|name|party|party name|beneficiary|account holder|account name|asset|asset name|particulars?|description)$/ },
  { field: 'assetTag', test: /(asset tag|tag no|tag)$/ },
  { field: 'accountNumber', test: /(account no|account number|a\/c no|a\/c|acct no|acct)$/ },
  { field: 'ifscCode', test: /ifsc/ },
  { field: 'gstin', test: /gst/ },
  { field: 'pan', test: /^pan\b/ },
  { field: 'phone', test: /(phone|mobile|contact)/ },
  { field: 'email', test: /e-?mail/ },
  { field: 'address', test: /address/ },
  { field: 'location', test: /(location|place|site|building)/ },
  { field: 'sanctionRef', test: /(sanction|ref no|reference|order no)/ },
  { field: 'category', test: /(category|sub ?group|classification)/ },
  { field: 'group', test: /(group|under|parent)/ },
  { field: 'code', test: /(code|sr no|sr\.? no|alias|short code)/ },
  { field: 'balance', test: /(opening|closing|balance|amount|value|cost)/ },
];

function mapHeader(header: string[]): Partial<Record<ColumnMatcher['field'], number>> {
  const map: Partial<Record<ColumnMatcher['field'], number>> = {};
  const claimed = new Set<number>();
  header.forEach((cell, index) => {
    const normalized = normalizeLedgerName(cell);
    if (!normalized) return;
    for (const matcher of COLUMN_MATCHERS) {
      if (map[matcher.field] !== undefined || claimed.has(index)) continue;
      if (matcher.test.test(normalized)) {
        map[matcher.field] = index;
        claimed.add(index);
        break;
      }
    }
  });
  return map;
}

function parseBalanceCell(cell: string): { openingBalance?: number; openingType?: 'Dr' | 'Cr' } {
  const raw = String(cell || '').trim();
  if (!raw) return {};
  const isCredit = /cr\b|credit/i.test(raw);
  const isDebit = /dr\b|debit/i.test(raw);
  const numeric = Number(raw.replace(/[^0-9.-]+/g, ''));
  if (!Number.isFinite(numeric) || numeric === 0) return {};
  return {
    openingBalance: Math.abs(roundToPaise(numeric)),
    openingType: isCredit ? 'Cr' : isDebit ? 'Dr' : numeric < 0 ? 'Cr' : 'Dr',
  };
}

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

  const headerMap = mapHeader(rows[0]);
  const hasNamedHeader = Object.keys(headerMap).length >= 2 && headerMap.name !== undefined;
  const body = hasNamedHeader ? rows.slice(1) : rows;

  const cellAt = (cells: string[], field: ColumnMatcher['field'], fallbackIndex?: number): string => {
    const index = hasNamedHeader ? headerMap[field] : fallbackIndex;
    if (index === undefined || index === null || index < 0) return '';
    return String(cells[index] || '').trim();
  };

  const results: TallyLedgerInput[] = [];
  for (const cells of body) {
    const name = cellAt(cells, 'name', 0) || String(cells[0] || '').trim();
    if (!name || /^(total|grand total|sub total)$/i.test(name)) continue;

    const group = cellAt(cells, 'group', 1);
    const code = cellAt(cells, 'code', 2);
    const balance = parseBalanceCell(cellAt(cells, 'balance', 3));

    results.push({
      name,
      group: group || undefined,
      code: code && /^[A-Za-z0-9/_.-]+$/.test(code) ? code : undefined,
      openingBalance: balance.openingBalance,
      openingType: balance.openingType,
      gstin: cellAt(cells, 'gstin') || undefined,
      pan: cellAt(cells, 'pan') || undefined,
      phone: cellAt(cells, 'phone') || undefined,
      email: cellAt(cells, 'email') || undefined,
      address: cellAt(cells, 'address') || undefined,
      ifscCode: cellAt(cells, 'ifscCode') || undefined,
      accountNumber: cellAt(cells, 'accountNumber') || undefined,
      assetTag: cellAt(cells, 'assetTag') || undefined,
      location: cellAt(cells, 'location') || undefined,
      sanctionRef: cellAt(cells, 'sanctionRef') || undefined,
      category: cellAt(cells, 'category') || undefined,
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

// ============================================================
// Phase 2 (extended): create beneficiaries, grants, assets and banks
// ============================================================

export type PartyCreateKind = 'Vendor' | 'Staff' | 'Department' | 'School' | 'College' | 'Budget Head' | 'Grant';

export type PartyProposal = {
  key: string;
  tally: TallyLedgerInput;
  party: Omit<Party, 'id' | 'userId' | 'branchId'>;
  duplicateOf?: Party;
  issues: string[];
};

export type AssetProposal = {
  key: string;
  tally: TallyLedgerInput;
  asset: Omit<FixedAsset, 'id' | 'branchId' | 'createdBy' | 'createdAt'>;
  duplicateOf?: FixedAsset;
  issues: string[];
};

export type BankProposal = {
  key: string;
  tally: TallyLedgerInput;
  bank: Omit<BankDetail, 'id' | 'userId' | 'branchId'>;
  duplicateOf?: BankDetail;
  issues: string[];
};

const ASSET_CATEGORY_HINTS: Array<{ test: RegExp; category: string }> = [
  { test: /(land|building|gurdwara|room|hall|construction)/, category: 'Land & Buildings' },
  { test: /(gold|silver|artifact|sacred|manuscript)/, category: 'Gold, Silver & Sacred Artifacts' },
  { test: /(vehicle|truck|car|bus|tractor|fleet)/, category: 'Vehicles & Fleet' },
  { test: /(langar|kitchen|cooking|oven|fridge|freezer)/, category: 'Langar & Kitchen Machinery' },
  { test: /(computer|laptop|printer|server|sound|speaker|cctv|camera|security|it )/, category: 'IT, Sound & Security Systems' },
  { test: /(furniture|table|chair|almirah|cupboard|desk)/, category: 'Furniture & Fixtures' },
  { test: /(electric|generator|inverter|motor|wiring|transformer)/, category: 'Electrical & Generator Systems' },
  { test: /(book|library)/, category: 'Books & Historical Manuscripts' },
];

export function inferAssetCategory(text: string): string {
  const value = normalizeLedgerName(text);
  const hint = ASSET_CATEGORY_HINTS.find(entry => entry.test.test(value));
  return hint?.category || 'General Equipment';
}

/** Budget heads carry a running sr. no.; use the Tally code's number when it has one. */
function numericCode(value?: string): number | undefined {
  const digits = String(value || '').replace(/[^0-9]/g, '');
  if (!digits) return undefined;
  const parsed = Number(digits);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function nextSrNo(existing: Party[]): number {
  return existing.reduce((highest, party) => Math.max(highest, Number(party.srNo) || 0), 0) + 1;
}

export function proposePartiesFromTallyLedgers(
  ledgers: TallyLedgerInput[],
  existingParties: Party[],
  kind: PartyCreateKind,
  options: { fiscalYear?: string } = {}
): PartyProposal[] {
  const sameKind = (existingParties || []).filter(party => party.type === kind);
  let nextBudgetHeadSrNo = nextSrNo(sameKind);
  const byName = new Map(sameKind.map(party => [normalizeLedgerName(party.name), party]));
  // Beneficiary names may already exist under a different ERP party type.
  // Never create a second identity for the same PAN/GSTIN/name without review.
  const allByName = new Map((existingParties || []).map(party => [normalizeLedgerName(party.name), party]));
  const allByGstin = new Map((existingParties || []).filter(party => party.gstin)
    .map(party => [String(party.gstin).toUpperCase(), party]));
  const allByPan = new Map((existingParties || []).filter(party => party.pan)
    .map(party => [String(party.pan).toUpperCase(), party]));
  const byGstin = new Map(
    sameKind.filter(party => party.gstin).map(party => [String(party.gstin).toUpperCase(), party])
  );
  const byPan = new Map(sameKind.filter(party => party.pan).map(party => [String(party.pan).toUpperCase(), party]));
  const seen = new Set<string>();

  return ledgers.map(ledger => {
    const nameKey = normalizeLedgerName(ledger.name);
    const duplicate =
      byName.get(nameKey) ||
      (ledger.gstin ? byGstin.get(String(ledger.gstin).toUpperCase()) : undefined) ||
      (ledger.pan ? byPan.get(String(ledger.pan).toUpperCase()) : undefined) ||
      allByName.get(nameKey) ||
      (ledger.gstin ? allByGstin.get(String(ledger.gstin).toUpperCase()) : undefined) ||
      (ledger.pan ? allByPan.get(String(ledger.pan).toUpperCase()) : undefined);

    const issues: string[] = [];
    if (seen.has(nameKey)) issues.push('Repeated ledger name in this import.');
    seen.add(nameKey);

    const amount = roundToPaise(ledger.openingBalance || 0);
    const budgetHeadSrNo = kind === 'Budget Head' ? numericCode(ledger.code) || nextBudgetHeadSrNo++ : undefined;
    const effectiveKind: PartyCreateKind =
      (kind === 'Vendor' || kind === 'Staff') && isTallyAdvanceOrLoanLedger(ledger.name, ledger.group)
        ? classifyAdvancePartyType(ledger.name, ledger.group)
        : kind;
    const party: Omit<Party, 'id' | 'userId' | 'branchId'> = {
      name: ledger.name.trim(),
      type: effectiveKind,
      category: ledger.category || ledger.group || undefined,
      nature: kind === 'Grant' ? 'Income' : 'Expense',
      email: ledger.email || undefined,
      phoneNumber: ledger.phone || undefined,
      address: ledger.address || undefined,
      gstin: ledger.gstin || undefined,
      pan: ledger.pan || undefined,
      // Tally is evidence of a ledger, not institutional budget sanction.
      status: kind === 'Budget Head' ? 'Pending' : 'Approved',
      isActive: kind !== 'Budget Head',
      ...(kind === 'Budget Head'
        ? { preapprovedAmount: 0, utilizedAmount: 0, srNo: budgetHeadSrNo }
        : {}),
      ...(kind === 'Grant'
        ? {
            sanctionedAmount: amount,
            receivedAmount: 0,
            allocatedAmount: 0,
            committedAmount: 0,
            sanctionRef: ledger.sanctionRef || ledger.code || undefined,
            fiscalYear: options.fiscalYear || undefined,
            grantStatus: 'Active' as const,
          }
        : {}),
    };

    return { key: `${kind}:${nameKey}`, tally: ledger, party, duplicateOf: duplicate, issues };
  });
}

export function proposeAssetsFromTallyLedgers(
  ledgers: TallyLedgerInput[],
  existingAssets: FixedAsset[],
  defaults: { category?: string; location?: string } = {}
): AssetProposal[] {
  const byName = new Map((existingAssets || []).map(asset => [normalizeLedgerName(asset.name), asset]));
  const byTag = new Map(
    (existingAssets || []).filter(asset => asset.assetTag).map(asset => [String(asset.assetTag).toUpperCase(), asset])
  );
  const seen = new Set<string>();
  const year = new Date().getFullYear();

  return ledgers.map((ledger, index) => {
    const nameKey = normalizeLedgerName(ledger.name);
    const assetTag = (ledger.assetTag || ledger.code || `SGPC-AST-${year}-${String(index + 1).padStart(3, '0')}`).toUpperCase();
    const duplicate = byName.get(nameKey) || byTag.get(assetTag);

    const issues: string[] = [];
    if (seen.has(nameKey)) issues.push('Repeated asset name in this import.');
    seen.add(nameKey);
    if (!ledger.openingBalance) issues.push('Purchase cost is missing — add an amount column to the import.');

    const purchaseDate = (ledger as any).date || (ledger as any).effectiveDate || (ledger as any).purchaseDate || new Date().toISOString().slice(0, 10);
    const asset: Omit<FixedAsset, 'id' | 'branchId' | 'createdBy' | 'createdAt'> = {
      assetTag,
      name: ledger.name.trim(),
      category: ledger.category || inferAssetCategory(`${ledger.group || ''} ${ledger.name}`),
      description: ledger.group || undefined,
      location: ledger.location || defaults.location || 'Head Office',
      purchaseDate,
      purchaseCost: roundToPaise(ledger.openingBalance || 0),
      salvageValue: 0,
      usefulLifeYears: defaults.category === 'Land & Buildings' ? 0 : 10,
      depreciationMethod: 'Straight Line (SLM)',
      status: 'Active / In Use',
    };

    return { key: `fixed_asset:${nameKey}`, tally: ledger, asset, duplicateOf: duplicate, issues };
  });
}

export function proposeBanksFromTallyLedgers(
  ledgers: TallyLedgerInput[],
  existingBanks: BankDetail[]
): BankProposal[] {
  const byNumber = new Map(
    (existingBanks || [])
      .filter(bank => bank.accountNumber)
      .map(bank => [String(bank.accountNumber).replace(/\s+/g, ''), bank])
  );
  const byNameAndIfsc = new Map(
    (existingBanks || []).map(bank => [`${normalizeLedgerName(bank.bankName)}|${String(bank.ifscCode || '').toUpperCase()}`, bank])
  );
  const seen = new Set<string>();

  return ledgers.map(ledger => {
    const accountNumber = String(ledger.accountNumber || ledger.code || '').replace(/\s+/g, '');
    const purposeText = normalizeLedgerName(`${ledger.category || ''} ${ledger.group || ''} ${ledger.name}`);
    const accountPurpose: BankDetail['accountPurpose'] = /(fdr|fixed deposit|term deposit)/.test(purposeText)
      ? 'FDR'
      : /(daily|petty|imprest|expense)/.test(purposeText)
        ? 'Daily Expenses'
        : 'Management Account';
    // A Tally group naming the bank ("State Bank of India") is better than the
    // ledger caption; the generic "Bank Accounts" group is not.
    const groupLikeBank = [ledger.category, ledger.group].find(
      value => value && /bank/i.test(value) && !/^bank accounts?$/.test(normalizeLedgerName(value))
    );
    const bankName = groupLikeBank || ledger.name.trim();
    const ifscCode = String(ledger.ifscCode || '').toUpperCase();
    const duplicate =
      (accountNumber ? byNumber.get(accountNumber) : undefined) ||
      byNameAndIfsc.get(`${normalizeLedgerName(bankName)}|${ifscCode}`);

    const issues: string[] = [];
    if (!accountNumber) issues.push('Account number is missing — add an account-number column to the import.');
    if (seen.has(accountNumber || `${bankName}|${ifscCode}`)) issues.push('Repeated bank account in this import.');
    seen.add(accountNumber || `${bankName}|${ifscCode}`);

    const bank: Omit<BankDetail, 'id' | 'userId' | 'branchId'> = {
      bankName,
      accountHolderName: ledger.name.trim(),
      accountNumber,
      ifscCode,
      accountPurpose,
      openingBalance: roundToPaise(ledger.openingBalance || 0),
    };

    return { key: `bank:${accountNumber || normalizeLedgerName(bankName)}`, tally: ledger, bank, duplicateOf: duplicate, issues };
  });
}

export type CreatableProposal = { key: string; duplicateOf?: unknown; issues?: string[] };

/** Selected, non-duplicate, issue-free proposals — the only ones safe to create. */
export function partitionProposals<T extends CreatableProposal>(
  proposals: T[],
  selected: Record<string, boolean>
): { toCreate: T[]; skippedExisting: number; skippedIssues: number } {
  let skippedExisting = 0;
  let skippedIssues = 0;
  const toCreate: T[] = [];
  proposals.forEach(proposal => {
    if (!selected[proposal.key]) return;
    if (proposal.duplicateOf) {
      skippedExisting += 1;
      return;
    }
    if (proposal.issues && proposal.issues.length) {
      skippedIssues += 1;
      return;
    }
    toCreate.push(proposal);
  });
  return { toCreate, skippedExisting, skippedIssues };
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
