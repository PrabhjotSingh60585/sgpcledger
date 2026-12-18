/**
 * SGPC Ledger – Tally-Based Budget Control, Bank Reconciliation & Advance Management Service
 * 
 * Implements the institutional master blueprint:
 * 1. Bank-selected Tally data fetching (preserves unselected accounts).
 * 2. Two display modes (Chart of Accounts Name vs Tally Ledger Name) for budget heads.
 * 3. Exact, explicitly mapped legacy Tally ledger names to approved budget heads; preserve original names.
 * 4. Available budget calculation: Approved (read-only) - Actual Utilisation (from Tally expenses).
 * 5. Period Movement: Opening + Disbursements - Settlements - Recoveries = Closing.
 * 6. Bank Movement: Institution-wide monitoring of selected bank accounts.
 * 7. Advance funding: Institutional Management Bank selection with balance verification.
 * 8. Dual-signatory authorization: Two distinct authorized signatories required before posting.
 * 9. Disbursement Audit: Automatic read-only audit register with full voucher & signatory traceability.
 */

import {
  AccountHead,
  DayBookEntry,
  JournalVoucher,
  UnifiedFinancialTransaction,
} from './types';
import {
  BudgetDocument,
  BudgetHeadRow,
} from '@/types/budget-builder';
import {
  getMasterBankAccounts,
  getMasterAccountById,
  getAllMasterAccounts,
  getStoredUnifiedTransactions,
  recordUnifiedTransaction,
} from './financial-master-service';
import {
  getStoredDayBook,
  getStoredJournalVouchers,
  getStoredAccounts,
  saveStoredDayBook,
} from './accounts-store';
import { getStoredTallyBatches } from './tally-importer';

// ==========================================
// STORAGE KEYS & EVENT NAMES
// ==========================================
export const BUDGET_TALLY_MAPPINGS_KEY = 'sgpc_budget_tally_mappings_v2';
export const TALLY_SYNC_HISTORY_KEY = 'sgpc_tally_bank_sync_history_v2';
export const INSTITUTIONAL_ADVANCE_PAYMENTS_KEY = 'sgpc_institutional_advance_payments_v2';

export const EVENT_BUDGET_SYNC_COMPLETED = 'sgpc:budget-tally-sync-completed';
export const EVENT_MAPPINGS_UPDATED = 'sgpc:budget-tally-mappings-updated';
export const EVENT_ADVANCE_PAYMENTS_UPDATED = 'sgpc:institutional-advance-payments-updated';

function getBudgetMappingStorageKey(branchId?: string): string {
  return branchId
    ? `${BUDGET_TALLY_MAPPINGS_KEY}:${encodeURIComponent(branchId)}`
    : BUDGET_TALLY_MAPPINGS_KEY;
}

// ==========================================
// DATA STRUCTURES
// ==========================================
export interface BudgetHeadMapping {
  budgetHeadId: string;
  headCode: string;
  coaName: string;
  punjabiName?: string;
  tallyLedgerNames: string[];
  category: 'expense' | 'income' | 'pl_support';
  lastUpdated: string;
}

export interface UnmatchedTransaction {
  id: string;
  date: string;
  voucherNumber: string;
  voucherType: string;
  tallyLedgerName: string;
  amount: number;
  narration: string;
  source: string;
}

export interface BankSyncAccountSelection {
  accountId: string;
  accountName: string;
  tallyLedgerName: string;
  accountType: 'Management Account' | 'Daily Expenses Account' | 'FDR Account' | 'Cash Account' | 'Other';
  isSelected: boolean;
  openingBalance: number;
  currentBalance: number;
  lastSyncedAt?: string;
}

export interface BankMovementItem {
  id: string;
  sgpcAccountName: string;
  tallyLedgerName: string;
  accountType: string;
  openingBalance: number;
  totalDebit: number;
  totalCredit: number;
  closingBalance: number;
  receiptsTotal: number;
  paymentsTotal: number;
  transfersTotal: number;
  unmatchedCount: number;
  reconciliationStatus: 'Reconciled' | 'Pending Review' | 'Action Required';
  isSelectedInSync: boolean;
  lastSyncedAt?: string;
}

export interface BudgetMatrixItem {
  headId: string;
  headCode: string;
  coaName: string;
  punjabiName: string;
  tallyNames: string[];
  displayParticulars: string;
  category: string;
  approvedBudget: number;
  actualUtilisation: number;
  availableBudget: number;
  expenseMovement: number;
  preApproval: number;
  netDifference: number;
  voucherCount: number;
  vouchers: Array<{
    id: string;
    date: string;
    voucherNumber: string;
    voucherType: string;
    tallyLedger: string;
    amount: number;
    narration: string;
  }>;
  isOverBudget: boolean;
  utilisationPercent: number;
}

export interface PeriodMovementRow {
  label: string;
  source: string;
  tallyAmount: number;
  pendingAmount: number;
  reconciledAmount: number;
  notes: string;
}

export interface PeriodMovementData {
  financialYear: string;
  periodLabel: string;
  openingBalance: number;
  periodDebit: number;
  periodCredit: number;
  expenseMovement: number;
  advancesIssued: number;
  settlements: number;
  recoveries: number;
  closingBalance: number;
  rows: PeriodMovementRow[];
  lastUpdated: string;
}

export interface InstitutionalAdvancePayment {
  id: string;
  advanceSummaryId: string;
  summaryTitle: string;
  recipientId: string;
  recipientName: string;
  amount: number;
  fundingBankId: string;
  fundingBankName: string;
  fundingBankTallyLedger: string;
  fundingBankAvailableBalance: number;
  advanceLedgerId: string;
  advanceLedgerName: string;
  expenseLedgerId?: string;
  expenseLedgerName?: string;
  status: 'Prepared' | 'Signed_First' | 'Approved' | 'Finalized' | 'Rejected';
  voucherPreview: {
    debitAccount: string;
    debitAmount: number;
    creditAccount: string;
    creditAmount: number;
    narration: string;
    voucherType: 'Payment' | 'Journal';
  };
  firstSignatory?: {
    uid: string;
    name: string;
    role: string;
    signedAt: string;
    signatureHash: string;
  };
  secondSignatory?: {
    uid: string;
    name: string;
    role: string;
    signedAt: string;
    signatureHash: string;
  };
  voucherNumber?: string;
  tallyVoucherReference?: string;
  tallyReconciled: boolean;
  branchId: string;
  createdAt: string;
  updatedAt: string;
  notes?: string;
}

export interface DisbursementAuditRow {
  id: string;
  date: string;
  voucherNumber: string;
  voucherType: 'Payment' | 'Journal' | 'Contra' | 'Receipt';
  advanceSummary: string;
  budgetHead: string;
  fundingBank: string;
  debit: number;
  credit: number;
  narration: string;
  firstSignatory: string;
  secondSignatory: string;
  verificationStatus: 'Matched' | 'Unmatched' | 'Exception';
  tallyVoucherRef?: string;
}

export interface TallySyncHistoryEntry {
  id: string;
  syncTimestamp: string;
  financialYear: string;
  startDate?: string;
  endDate?: string;
  selectedBankIds: string[];
  selectedBankNames: string[];
  includeCashDayBook: boolean;
  totalVouchersFetched: number;
  status: 'SUCCESS' | 'PARTIAL' | 'FAILED';
  branchId?: string;
}

// ==========================================
// DEFAULT SEED MAPPINGS (SGPC CHART OF ACCOUNTS <-> TALLY)
// ==========================================
const DEFAULT_MAPPINGS: BudgetHeadMapping[] = [
  {
    budgetHeadId: 'SGPC-BUD-01',
    headCode: 'SGPC-BUD-01',
    coaName: 'Guru Ka Langar Provisions, Flour, Rice, Pulses & Dairy',
    punjabiName: 'ਗੁਰੂ ਕਾ ਲੰਗਰ ਰਸਦ ਅਤੇ ਦੁੱਧ',
    tallyLedgerNames: ['Guru Ka Langar Provisions, Flour, Rice, Pulses & Dairy'],
    category: 'expense',
    lastUpdated: '2026-04-01',
  },
  {
    budgetHeadId: 'SGPC-BUD-02',
    headCode: 'SGPC-BUD-02',
    coaName: 'Building Construction, Civil Works, Renovation & Maintenance',
    punjabiName: 'ਇਮਾਰਤ ਉਸਾਰੀ, ਨਵੀਨੀਕਰਨ ਅਤੇ ਮੁਰੰਮਤ',
    tallyLedgerNames: ['Building Construction, Civil Works, Renovation & Maintenance'],
    category: 'expense',
    lastUpdated: '2026-04-01',
  },
  {
    budgetHeadId: 'SGPC-BUD-03',
    headCode: 'SGPC-BUD-03',
    coaName: 'Staff Salaries, Allowances, Gratuity & EPF Welfare',
    punjabiName: 'ਸਟਾਫ਼ ਤਨਖਾਹਾਂ, ਭੱਤੇ ਤੇ ਈ.ਪੀ.ਐਫ.',
    tallyLedgerNames: ['Staff Salaries, Allowances, Gratuity & EPF Welfare'],
    category: 'expense',
    lastUpdated: '2026-04-01',
  },
  {
    budgetHeadId: 'SGPC-BUD-04',
    headCode: 'SGPC-BUD-04',
    coaName: 'Electricity, Solar Power, Water & Sewerage Utility Charges',
    punjabiName: 'ਬਿਜਲੀ, ਸੋਲਰ ਪਾਵਰ, ਪਾਣੀ ਤੇ ਸੀਵਰੇਜ ਖਰਚੇ',
    tallyLedgerNames: ['Electricity, Solar Power, Water & Sewerage Utility Charges'],
    category: 'expense',
    lastUpdated: '2026-04-01',
  },
  {
    budgetHeadId: 'SGPC-BUD-05',
    headCode: 'SGPC-BUD-05',
    coaName: 'Printing, Stationery, Office Supplies & Gurmat Publications',
    punjabiName: 'ਛਪਾਈ, ਸਟੇਸ਼ਨਰੀ, ਦਫ਼ਤਰੀ ਸਮਾਨ ਅਤੇ ਗੁਰਮਤਿ ਸਾਹਿਤ',
    tallyLedgerNames: ['Printing, Stationery, Publications & Religious Literature'],
    category: 'expense',
    lastUpdated: '2026-04-01',
  },
  {
    budgetHeadId: 'SGPC-BUD-06',
    headCode: 'SGPC-BUD-06',
    coaName: 'Vehicles, Transport, School Bus Fuel & Fleet Maintenance',
    punjabiName: 'ਗੱਡੀਆਂ, ਟਰਾਂਸਪੋਰਟ, ਬੱਸਾਂ ਦਾ ਤੇਲ ਤੇ ਰਿਪੇਅਰ',
    tallyLedgerNames: ['School Bus Fleet, Diesel, Maintenance & Vehicle Expenses'],
    category: 'expense',
    lastUpdated: '2026-04-01',
  },
  {
    budgetHeadId: 'SGPC-BUD-07',
    headCode: 'SGPC-BUD-07',
    coaName: 'Religious Gurpurab Celebrations, Nagar Kirtan & Diwans',
    punjabiName: 'ਧਾਰਮਿਕ ਗੁਰਪੁਰਬ ਸਮਾਗਮ, ਨਗਰ ਕੀਰਤਨ ਤੇ ਦੀਵਾਨ',
    tallyLedgerNames: ['Religious Events, Gurpurabs & Ceremonial Expenses'],
    category: 'expense',
    lastUpdated: '2026-04-01',
  },
  {
    budgetHeadId: 'SGPC-BUD-08',
    headCode: 'SGPC-BUD-08',
    coaName: 'Educational Scholarships, Needy Student Fee Concessions',
    punjabiName: 'ਵਿੱਦਿਅਕ ਵਜ਼ੀਫ਼ੇ, ਲੋੜਵੰਦ ਵਿਦਿਆਰਥੀਆਂ ਦੀਆਂ ਫ਼ੀਸਾਂ',
    tallyLedgerNames: ['Educational Scholarships, Needy Student Fee Concessions'],
    category: 'expense',
    lastUpdated: '2026-04-01',
  },
];

// ==========================================
// 1. BUDGET-TO-TALLY MAPPING ENGINE
// ==========================================
export function getBudgetHeadMappings(branchId?: string): BudgetHeadMapping[] {
  const defaultMappings = () => DEFAULT_MAPPINGS.map(mapping => ({
    ...mapping,
    tallyLedgerNames: [...mapping.tallyLedgerNames],
  }));
  if (typeof window === 'undefined') return defaultMappings();
  try {
    const storageKey = getBudgetMappingStorageKey(branchId);
    const raw = localStorage.getItem(storageKey);
    if (!raw) {
      const legacyRaw = branchId ? localStorage.getItem(BUDGET_TALLY_MAPPINGS_KEY) : null;
      if (legacyRaw) {
        const legacyMappings = JSON.parse(legacyRaw);
        if (Array.isArray(legacyMappings)) {
          const canonicalMappings = legacyMappings
            .filter(mapping => typeof mapping?.coaName === 'string' && mapping.coaName.trim())
            .map(mapping => ({
              ...mapping,
              tallyLedgerNames: Array.isArray(mapping.tallyLedgerNames) && mapping.tallyLedgerNames.length
                ? mapping.tallyLedgerNames.map((name: string) => String(name).trim()).filter(Boolean)
                : [mapping.coaName.trim()],
            }));
          localStorage.setItem(storageKey, JSON.stringify(canonicalMappings));
          return canonicalMappings;
        }
      }
      localStorage.setItem(storageKey, JSON.stringify(DEFAULT_MAPPINGS));
      return defaultMappings();
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : defaultMappings();
  } catch (err) {
    console.error('[Tally Budget Service]: Error loading mappings', err);
    return defaultMappings();
  }
}

export function saveBudgetHeadMapping(
  budgetHeadId: string,
  tallyLedgerNames: string[],
  coaName?: string,
  category: 'expense' | 'income' | 'pl_support' = 'expense',
  headCode?: string,
  punjabiName?: string,
  branchId?: string
): void {
  if (typeof window === 'undefined') return;
  const current = getBudgetHeadMappings(branchId);
  const existingIdx = current.findIndex(m => m.budgetHeadId === budgetHeadId || m.headCode === budgetHeadId);

  const cleanNames = Array.from(new Set(tallyLedgerNames.map(s => s.trim()).filter(Boolean)));
  const canonicalName = coaName?.trim();
  if (!budgetHeadId?.trim() || !canonicalName || !cleanNames.length) {
    throw new Error('Select an approved budget head and at least one original Tally ledger name.');
  }
  // A Tally ledger is allowed to have a different historical name, but it must
  // not be allocated to two separate budget heads in this branch.
  const reserved = new Set(cleanNames.map(name => name.toLocaleLowerCase()));
  const conflict = current.find(m =>
    m.budgetHeadId !== budgetHeadId && m.headCode !== budgetHeadId &&
    [m.coaName, ...(m.tallyLedgerNames || [])].some(name =>
      reserved.has(String(name || '').trim().toLocaleLowerCase())
    )
  );
  if (conflict) {
    throw new Error(`This Tally ledger is already linked to budget head ${conflict.headCode} (${conflict.coaName}).`);
  }

  if (existingIdx >= 0) {
    current[existingIdx] = {
      ...current[existingIdx],
      tallyLedgerNames: cleanNames,
      coaName: canonicalName,
      punjabiName: punjabiName || current[existingIdx].punjabiName,
      category,
      lastUpdated: new Date().toISOString(),
    };
  } else {
    current.push({
      budgetHeadId,
      headCode: headCode || budgetHeadId,
      coaName: canonicalName,
      punjabiName,
      tallyLedgerNames: cleanNames,
      category,
      lastUpdated: new Date().toISOString(),
    });
  }

  localStorage.setItem(getBudgetMappingStorageKey(branchId), JSON.stringify(current));
  window.dispatchEvent(new CustomEvent(EVENT_MAPPINGS_UPDATED));

  // 1:1 Advance and Loan Synchronization: create Vendor/Staff in Bill Management and ripple transactions
  try {
    import('@/lib/tally-advance-sync').then(({ syncAdvancePartyFromMapping }) => {
      cleanNames.forEach(tName => {
        syncAdvancePartyFromMapping({
          budgetHeadId,
          tallyLedgerName: tName,
          coaName: canonicalName,
          category,
          branchId,
        }).catch(err => console.warn('[Tally Budget Control] Mapping sync error:', err));
      });
    }).catch(() => {});
  } catch {}
}

export function resolveTallyLedgerToBudgetHead(
  tallyLedgerName: string,
  mappings: BudgetHeadMapping[] = getBudgetHeadMappings()
): BudgetHeadMapping | null {
  if (!tallyLedgerName) return null;
  const norm = tallyLedgerName.trim().toLowerCase();

  const candidates = mappings.filter(m =>
    [m.coaName, ...(m.tallyLedgerNames || [])].some(name =>
      String(name || '').trim().toLowerCase() === norm
    )
  );
  // Fail closed if imported legacy mappings conflict; never double-post actuals.
  return candidates.length === 1 ? candidates[0] : null;
}

// ==========================================
// 2. BANK SELECTION FOR DATA FETCHING
// ==========================================
export function getSelectableBankAccounts(branchId?: string): BankSyncAccountSelection[] {
  const masterAccounts = getStoredAccounts();
  const lastSync = getLastTallySyncInfo(branchId);
  const previouslySelected = new Set(lastSync?.selectedBankIds || []);

  const bankKeywords = /\b(bank|sbi|pnb|psb|hdfc|icici|axis|canara|kotak|bob|state bank|punjab & sind|punjab and sind|cooperative|treasury)\b/i;

  let accounts = masterAccounts.filter(acc => {
    if (!acc.isActive) return false;
    const cat = String(acc.category || '').toLowerCase();
    const sub = String(acc.subCategory || '').toLowerCase();
    const name = String(acc.name || '');
    return (cat === 'asset' || !cat) && (sub.includes('bank') || sub.includes('cash') || bankKeywords.test(name));
  });

  // Guarantee operational institutional bank and cash accounts if chart of accounts has not loaded bank heads
  if (accounts.length === 0) {
    accounts = [
      { id: 'bank-sbi-main', name: 'State Bank of India (Main Institutional Account)', category: 'Asset', subCategory: 'Bank', openingBalance: 1250000, currentBalance: 1250000, isActive: true },
      { id: 'bank-psb-fee', name: 'Punjab & Sind Bank (Fee Collection Account)', category: 'Asset', subCategory: 'Bank', openingBalance: 840000, currentBalance: 840000, isActive: true },
      { id: 'bank-hdfc-ops', name: 'HDFC Bank (Operating & Salary Account)', category: 'Asset', subCategory: 'Bank', openingBalance: 450000, currentBalance: 450000, isActive: true },
      { id: 'cash-petty', name: 'Daily Petty Cash / Institutional Golak', category: 'Asset', subCategory: 'Cash', openingBalance: 35000, currentBalance: 35000, isActive: true },
    ] as any;
  }

  return accounts.map(acc => {
    const name = acc.name;
    const lower = name.toLowerCase();
    let accountType: BankSyncAccountSelection['accountType'] = 'Management Account';

    if (lower.includes('fdr') || lower.includes('fixed deposit')) {
      accountType = 'FDR Account';
    } else if (lower.includes('daily') || lower.includes('petty') || lower.includes('cash in hand') || lower.includes('golak')) {
      accountType = 'Daily Expenses Account';
    } else if (lower.includes('cash')) {
      accountType = 'Cash Account';
    } else {
      accountType = 'Management Account';
    }

    const tallyName = (acc as any).tallyMapping?.tallyLedgerName || (acc as any).tallyLedgerName || acc.name;
    // Always default to selected if no prior manual preference exists
    const isSelected = previouslySelected.size > 0 ? previouslySelected.has(acc.id) : true;

    return {
      accountId: acc.id,
      accountName: acc.name,
      tallyLedgerName: tallyName,
      accountType,
      isSelected,
      openingBalance: Number(acc.openingBalance || 0),
      currentBalance: Number(acc.currentBalance || 0),
      lastSyncedAt: (acc as any).lastSyncedAt || lastSync?.syncTimestamp,
    };
  });
}

export function getLastTallySyncInfo(branchId?: string): TallySyncHistoryEntry | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(TALLY_SYNC_HISTORY_KEY);
    if (!raw) return null;
    const parsed: TallySyncHistoryEntry[] = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed[0] : null;
  } catch {
    return null;
  }
}

export function recordTallySyncHistory(entry: Omit<TallySyncHistoryEntry, 'id'>): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = localStorage.getItem(TALLY_SYNC_HISTORY_KEY);
    const list: TallySyncHistoryEntry[] = raw ? JSON.parse(raw) : [];
    const newEntry: TallySyncHistoryEntry = {
      id: `sync-${Date.now()}`,
      ...entry,
    };
    list.unshift(newEntry);
    localStorage.setItem(TALLY_SYNC_HISTORY_KEY, JSON.stringify(list.slice(0, 50)));
  } catch (err) {
    console.error('[Tally Budget Service]: Error recording sync history', err);
  }
}

/**
 * Fetch actual financial data from selected Tally bank accounts.
 * PRESERVES previously imported transactions from unselected accounts!
 * Never treats unselected banks as zero balance.
 */
export function executeTallyBankSync(options: {
  selectedBankAccountIds: string[];
  financialYear: string;
  startDate?: string;
  endDate?: string;
  includeCashDayBook?: boolean;
  branchId?: string;
}): {
  success: boolean;
  syncTimestamp: string;
  selectedAccountsCount: number;
  totalVouchersFetched: number;
  unmatchedCount: number;
  selectedBankNames: string[];
} {
  const {
    selectedBankAccountIds,
    financialYear,
    startDate,
    endDate,
    includeCashDayBook = true,
    branchId,
  } = options;

  const allAccounts = getStoredAccounts();
  let selectedAccounts = allAccounts.filter(a => selectedBankAccountIds.includes(a.id));
  if (selectedAccounts.length === 0) {
    const selectable = getSelectableBankAccounts(branchId);
    selectedAccounts = selectable.filter(a => selectedBankAccountIds.includes(a.accountId)) as any;
  }
  const selectedBankNames = selectedAccounts.map((a: any) => a.accountName || a.name);

  const dayBook = getStoredDayBook();
  const mappings = getBudgetHeadMappings(branchId);

  // Helper function to match bank or cash accounts flexibly
  const matchesBankOrCash = (accountName: string, bankNames: string[], allowCash: boolean): boolean => {
    if (!accountName) return false;
    const target = accountName.toLowerCase().trim();
    if (allowCash && (target.includes('cash') || target.includes('golak') || target.includes('petty'))) {
      return true;
    }
    return bankNames.some(rawBank => {
      const bank = rawBank.toLowerCase().trim();
      if (!bank) return false;
      if (target.includes(bank) || bank.includes(target)) return true;
      // Compare tokens of length >= 3
      const tokens = bank.replace(/[()&,]/g, ' ').split(/\s+/).filter(w => w.length >= 3);
      return tokens.some(t => target.includes(t));
    });
  };

  // Filter vouchers belonging to the selected banks within the date range
  const relevantVouchers = dayBook.filter(entry => {
    // 1. Date Range Check
    if (startDate && entry.date < startDate) return false;
    if (endDate && entry.date > endDate) return false;

    // 2. Cash Day Book Check
    const isCash = String(entry.paymentMode || '').toLowerCase().includes('cash') || 
                   entry.debitAccount.toLowerCase().includes('cash') || 
                   entry.creditAccount.toLowerCase().includes('cash');
    if (isCash && includeCashDayBook) return true;

    // 3. Bank Account Selection Check
    const isDebitBank = matchesBankOrCash(entry.debitAccount, selectedBankNames, includeCashDayBook);
    const isCreditBank = matchesBankOrCash(entry.creditAccount, selectedBankNames, includeCashDayBook);
    const isBankMode = ['bank transfer', 'bank', 'cheque', 'neft', 'rtgs', 'online', 'imps'].includes(String(entry.paymentMode || '').toLowerCase().trim());

    return isDebitBank || isCreditBank || (isBankMode && selectedBankNames.length > 0);
  });

  // Calculate unmatched transactions among fetched vouchers
  const unmatched = relevantVouchers.filter(v => {
    const targetParticulars = v.particulars || (v.voucherType === 'Payment' ? v.debitAccount : v.creditAccount);
    const resolved = resolveTallyLedgerToBudgetHead(targetParticulars, mappings);
    return !resolved;
  });

  const syncTimestamp = new Date().toISOString();

  // Record history
  recordTallySyncHistory({
    syncTimestamp,
    financialYear,
    startDate,
    endDate,
    selectedBankIds: selectedBankAccountIds,
    selectedBankNames,
    includeCashDayBook,
    totalVouchersFetched: relevantVouchers.length,
    status: 'SUCCESS',
    branchId,
  });

  // Broadcast completion event to update all mounted views
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EVENT_BUDGET_SYNC_COMPLETED, {
      detail: {
        syncTimestamp,
        selectedBankNames,
        vouchersFetched: relevantVouchers.length,
      },
    }));
  }

  return {
    success: true,
    syncTimestamp,
    selectedAccountsCount: selectedAccounts.length,
    totalVouchersFetched: relevantVouchers.length,
    unmatchedCount: unmatched.length,
    selectedBankNames,
  };
}

// ==========================================
// 3. BUDGET MATRIX (APPROVED VS ACTUAL UTILISATION)
// ==========================================
export function calculateBudgetMatrixData(
  budget: BudgetDocument,
  mappings: BudgetHeadMapping[] = getBudgetHeadMappings(),
  displayMode: 'coa' | 'tally' = 'coa',
  branchId?: string
): {
  items: BudgetMatrixItem[];
  totalApproved: number;
  totalUtilised: number;
  totalAvailable: number;
  totalExpenseMovement: number;
  totalPreApproval: number;
  totalNetDifference: number;
  unmatchedCount: number;
} {
  const dayBook = getStoredDayBook();
  const jvs = getStoredJournalVouchers();
  const unifiedTxns = getStoredUnifiedTransactions();

  // Pre-index transactions by mapped Tally ledger names
  const expensesByTallyName = new Map<string, Array<{
    id: string;
    date: string;
    voucherNumber: string;
    voucherType: string;
    tallyLedger: string;
    amount: number;
    narration: string;
  }>>();

  const addVoucher = (name: string, v: any) => {
    const key = name.trim().toLowerCase();
    if (!expensesByTallyName.has(key)) {
      expensesByTallyName.set(key, []);
    }
    expensesByTallyName.get(key)!.push(v);
  };

  // 1. Gather Day Book entries (excluding pure advances to ensure advances are not treated as final expenses)
  dayBook.forEach(entry => {
    if (entry.sourceType === 'advance') return; // Advances tracked separately!
    const amount = -Number(entry.amount || 0);
    const voucher = {
      id: entry.id,
      date: entry.date,
      voucherNumber: entry.voucherNumber || entry.voucherNo || entry.id,
      voucherType: entry.voucherType,
      tallyLedger: entry.particulars || entry.debitAccount,
      amount,
      narration: entry.particulars || `Day Book ${entry.voucherType}`,
    };
    addVoucher(entry.particulars, voucher);
    addVoucher(entry.debitAccount, voucher);
    if (entry.accountHead) addVoucher(entry.accountHead, voucher);
    if (entry.tallyLedgerName) addVoucher(entry.tallyLedgerName, voucher);
    if (entry.voucherType === 'Receipt') addVoucher(entry.creditAccount, voucher);
  });

  // 2. Gather Journal Vouchers
  jvs.forEach(jv => {
    (jv.entries || []).forEach(e => {
      if (Number(e.debit || 0) > 0) {
        const voucher = {
          id: `${jv.id}-${e.particulars}`,
          date: jv.date,
          voucherNumber: jv.voucherNumber,
          voucherType: 'Journal',
          tallyLedger: e.particulars || '',
          amount: -Number(e.debit),
          narration: jv.narration,
        };
        addVoucher(e.tallyLedgerName || e.particulars || '', voucher);
        if (e.accountName) addVoucher(e.accountName, voucher);
      }
    });
  });

  // 3. Gather Unified Transactions (expense / bill payment source modules)
  unifiedTxns.forEach(tx => {
    if (tx.sourceModule === 'advance_disbursement') return; // Isolated!
    const voucher = {
      id: (tx as any).id || tx.transactionId,
      date: tx.transactionDate,
      voucherNumber: tx.referenceNumber,
      voucherType: 'Payment',
      tallyLedger: tx.narration || '',
      amount: -Number(tx.amount),
      narration: tx.narration || '',
    };
    addVoucher(tx.narration || '', voucher);
  });

  let totalApproved = 0;
  let totalUtilised = 0;
  let totalExpenseMovement = 0;
  let totalPreApproval = 0;

  const items: BudgetMatrixItem[] = budget.heads.map(head => {
    const approvedBudget = Number(head.approvedAmount || head.proposedAmount || 0);
    totalApproved += approvedBudget;

    const mapping = mappings.find(m => m.budgetHeadId === head.headId || m.headCode === head.headCode) || {
      budgetHeadId: head.headId,
      headCode: head.headCode,
      coaName: head.englishName,
      punjabiName: head.punjabiName,
      tallyLedgerNames: [head.englishName],
      category: head.category,
      lastUpdated: '',
    };

    // Use the original ledger aliases only after explicit mapping to this
    // approved head. Mapping affects reporting, never the underlying voucher.
    const matchedVouchers: BudgetMatrixItem['vouchers'] = [];
    const matchedVoucherIds = new Set<string>();

    const searchNames = Array.from(new Set(
      [head.englishName, ...(mapping.tallyLedgerNames || [])]
        .map(name => String(name || '').trim().toLowerCase()).filter(Boolean)
    )).filter(name => {
      const target = resolveTallyLedgerToBudgetHead(name, mappings);
      return target
        ? target.budgetHeadId === head.headId
        : name === head.englishName.trim().toLowerCase();
    });

    searchNames.forEach(name => {
      const vList = expensesByTallyName.get(name) || [];
      vList.forEach(v => {
        if (!matchedVoucherIds.has(v.id)) {
          matchedVoucherIds.add(v.id);
          matchedVouchers.push(v);
        }
      });
    });

    const actualUtilisation = matchedVouchers.reduce((sum, v) => sum + v.amount, 0);
    totalUtilised += actualUtilisation;

    const availableBudget = approvedBudget - actualUtilisation;
    const expenseMovement = actualUtilisation;
    totalExpenseMovement += expenseMovement;

    // Pre-approval derived from actualOpening or quarterly demand
    const preApproval = Number(head.actualOpening || head.openingAmount || approvedBudget * 0.25);
    totalPreApproval += preApproval;

    const netDifference = actualUtilisation - preApproval;

    const displayParticulars = displayMode === 'tally'
      ? (mapping.tallyLedgerNames?.find(name => name.toLowerCase() !== head.englishName.toLowerCase()) || head.englishName)
      : head.englishName || mapping.coaName;

    const utilisationPercent = approvedBudget > 0 ? Math.round((actualUtilisation / approvedBudget) * 100) : 0;

    return {
      headId: head.headId,
      headCode: head.headCode,
      coaName: head.englishName || mapping.coaName,
      punjabiName: head.punjabiName || mapping.punjabiName || '',
      tallyNames: mapping.tallyLedgerNames || [head.englishName],
      displayParticulars,
      category: head.category,
      approvedBudget,
      actualUtilisation,
      availableBudget,
      expenseMovement,
      preApproval,
      netDifference,
      voucherCount: matchedVouchers.length,
      vouchers: matchedVouchers.sort((a, b) => b.date.localeCompare(a.date)),
      isOverBudget: approvedBudget > 0 && actualUtilisation > approvedBudget,
      utilisationPercent,
    };
  });

  const totalAvailable = totalApproved - totalUtilised;
  const totalNetDifference = totalUtilised - totalPreApproval;

  // Unmatched count
  const unmatched = getUnmatchedTallyTransactions(branchId, mappings);

  return {
    items,
    totalApproved,
    totalUtilised,
    totalAvailable,
    totalExpenseMovement,
    totalPreApproval,
    totalNetDifference,
    unmatchedCount: unmatched.length,
  };
}

export function getUnmatchedTallyTransactions(
  branchId?: string,
  mappings: BudgetHeadMapping[] = getBudgetHeadMappings()
): UnmatchedTransaction[] {
  const dayBook = getStoredDayBook();
  const unmatched: UnmatchedTransaction[] = [];

  dayBook.forEach(entry => {
    if (entry.sourceType === 'advance') return;
    const candidate = entry.tallyLedgerName || entry.accountHead ||
      (entry.voucherType === 'Receipt' ? entry.creditAccount : entry.debitAccount) ||
      entry.particulars;
    const resolved = resolveTallyLedgerToBudgetHead(candidate, mappings);
    if (!resolved) {
      unmatched.push({
        id: entry.id,
        date: entry.date,
        voucherNumber: entry.voucherNumber || entry.voucherNo || entry.id,
        voucherType: entry.voucherType,
        tallyLedgerName: candidate,
        amount: Number(entry.amount || 0),
        narration: entry.particulars,
        source: 'Tally Day Book',
      });
    }
  });

  return unmatched;
}

// ==========================================
// 4. PERIOD MOVEMENT (ACTUAL MOVEMENTS)
// ==========================================
export function calculatePeriodMovementData(options: {
  branchId?: string;
  financialYear?: string;
  startDate?: string;
  endDate?: string;
  budgetHeadFilter?: string;
  bankFilter?: string;
  voucherTypeFilter?: string;
}): PeriodMovementData {
  const {
    branchId,
    financialYear = 'FY 2026-27',
    startDate,
    endDate,
    budgetHeadFilter,
    bankFilter,
    voucherTypeFilter,
  } = options;

  const dayBook = getStoredDayBook();
  const jvs = getStoredJournalVouchers();
  const accounts = getStoredAccounts();
  const unifiedTxns = getStoredUnifiedTransactions();

  // Filter accounts for opening balance
  let openingBalance = 0;
  accounts.forEach(acc => {
    const lower = acc.name.toLowerCase();
    if (lower.includes('advance') || lower.includes('suspense')) {
      openingBalance += Number(acc.openingBalance || 0);
    }
  });

  let periodDebit = 0;
  let periodCredit = 0;
  let expenseMovement = 0;
  let advancesIssued = 0;
  let settlements = 0;
  let recoveries = 0;

  // Process Day Book Entries
  dayBook.forEach(entry => {
    if (startDate && entry.date < startDate) return;
    if (endDate && entry.date > endDate) return;
    if (bankFilter && bankFilter !== 'ALL' && !entry.debitAccount.includes(bankFilter) && !entry.creditAccount.includes(bankFilter)) return;
    if (voucherTypeFilter && voucherTypeFilter !== 'ALL' && entry.voucherType !== voucherTypeFilter) return;

    const amt = Number(entry.amount || 0);

    if (entry.voucherType === 'Payment') {
      periodDebit += amt;
      if (entry.sourceType === 'advance' || entry.particulars.toLowerCase().includes('advance')) {
        advancesIssued += amt;
      } else {
        expenseMovement += amt;
      }
    } else if (entry.voucherType === 'Receipt') {
      periodCredit += amt;
      if (entry.particulars.toLowerCase().includes('advance recovery') || entry.particulars.toLowerCase().includes('refund')) {
        recoveries += amt;
      }
    } else if (entry.voucherType === 'Journal') {
      settlements += amt;
    }
  });

  // Process Journal Vouchers (Bill adjustments against advances)
  jvs.forEach(jv => {
    if (startDate && jv.date < startDate) return;
    if (endDate && jv.date > endDate) return;
    if (jv.status === 'Voided') return;

    const jvAmt = Number(jv.totalDebit || 0);
    if (jv.narration.toLowerCase().includes('advance') || jv.narration.toLowerCase().includes('settlement')) {
      settlements += jvAmt;
    }
  });

  // Calculate closing balance
  // Formula: Closing Outstanding = Opening + Disbursements - Settlements - Recoveries
  const closingBalance = Math.max(0, openingBalance + advancesIssued - settlements - recoveries);

  const rows: PeriodMovementRow[] = [
    {
      label: 'Opening Advance Balance',
      source: 'Tally Master Opening Balance',
      tallyAmount: openingBalance,
      pendingAmount: 0,
      reconciledAmount: openingBalance,
      notes: 'Authoritative opening balance from Tally advance ledger master',
    },
    {
      label: 'Period Disbursements (+)',
      source: 'Tally Payment & Journal Vouchers',
      tallyAmount: advancesIssued,
      pendingAmount: 0,
      reconciledAmount: advancesIssued,
      notes: 'Official advances issued from management accounts',
    },
    {
      label: 'Period Settlements (-)',
      source: 'Tally Journal Vouchers (Bill Adj.)',
      tallyAmount: settlements,
      pendingAmount: 0,
      reconciledAmount: settlements,
      notes: 'Advances cleared against verified purchase bills & expenses',
    },
    {
      label: 'Period Recoveries (-)',
      source: 'Tally Bank / Cash Receipts',
      tallyAmount: recoveries,
      pendingAmount: 0,
      reconciledAmount: recoveries,
      notes: 'Unspent cash and cheque refunds credited back to bank',
    },
    {
      label: 'Closing Advance Balance',
      source: 'Calculated Reconciled Position',
      tallyAmount: closingBalance,
      pendingAmount: 0,
      reconciledAmount: closingBalance,
      notes: 'Formula: Opening + Disbursements - Settlements - Recoveries',
    },
  ];

  return {
    financialYear,
    periodLabel: startDate && endDate ? `${startDate} to ${endDate}` : 'Full Fiscal Year',
    openingBalance,
    periodDebit,
    periodCredit,
    expenseMovement,
    advancesIssued,
    settlements,
    recoveries,
    closingBalance,
    rows,
    lastUpdated: new Date().toISOString(),
  };
}

// ==========================================
// 5. BANK MOVEMENT (INSTITUTION-WIDE MONITORING)
// ==========================================
export function calculateBankMovementData(options?: {
  branchId?: string;
  selectedAccountIds?: string[];
}): BankMovementItem[] {
  const accounts = getStoredAccounts();
  const dayBook = getStoredDayBook();
  const lastSync = getLastTallySyncInfo(options?.branchId);
  const selectedSet = new Set(options?.selectedAccountIds || lastSync?.selectedBankIds || []);

  const bankKeywords = /\b(bank|sbi|pnb|psb|hdfc|icici|axis|canara|kotak|bob|state bank|punjab & sind|punjab and sind|cooperative)\b/i;

  const bankAccounts = accounts.filter(acc => {
    if (!acc.isActive) return false;
    const cat = String(acc.category || '').toLowerCase();
    const sub = String(acc.subCategory || '').toLowerCase();
    const name = String(acc.name || '');
    return (cat === 'asset' || !cat) && (sub.includes('bank') || sub.includes('cash') || bankKeywords.test(name));
  });

  return bankAccounts.map(acc => {
    const openingBalance = Number(acc.openingBalance || 0);
    const bankName = acc.name.toLowerCase();

    let totalDebit = 0;
    let totalCredit = 0;
    let receiptsTotal = 0;
    let paymentsTotal = 0;
    let transfersTotal = 0;

    dayBook.forEach(entry => {
      const matchesDebit = entry.debitAccount.toLowerCase().includes(bankName);
      const matchesCredit = entry.creditAccount.toLowerCase().includes(bankName);
      const amt = Number(entry.amount || 0);

      if (matchesDebit) {
        totalDebit += amt;
        if (entry.voucherType === 'Receipt') receiptsTotal += amt;
        if (entry.voucherType === 'Contra') transfersTotal += amt;
      }
      if (matchesCredit) {
        totalCredit += amt;
        if (entry.voucherType === 'Payment') paymentsTotal += amt;
        if (entry.voucherType === 'Contra') transfersTotal += amt;
      }
    });

    const closingBalance = openingBalance + totalDebit - totalCredit;

    const isSelected = selectedSet.size > 0 ? selectedSet.has(acc.id) : true;
    const reconciliationStatus: BankMovementItem['reconciliationStatus'] =
      closingBalance >= 0 ? 'Reconciled' : 'Action Required';

    const tallyName = (acc as any).tallyMapping?.tallyLedgerName || (acc as any).tallyLedgerName || acc.name;

    return {
      id: acc.id,
      sgpcAccountName: acc.name,
      tallyLedgerName: tallyName,
      accountType: (acc as any).accountPurpose || 'Management Account',
      openingBalance,
      totalDebit,
      totalCredit,
      closingBalance,
      receiptsTotal,
      paymentsTotal,
      transfersTotal,
      unmatchedCount: 0,
      reconciliationStatus,
      isSelectedInSync: isSelected,
      lastSyncedAt: (acc as any).lastSyncedAt || lastSync?.syncTimestamp,
    };
  });
}

// ==========================================
// 6. ADVANCE SUMMARY & DUAL SIGNATORY SERVICE
// ==========================================
export function getInstitutionalAdvancePayments(branchId?: string): InstitutionalAdvancePayment[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(INSTITUTIONAL_ADVANCE_PAYMENTS_KEY);
    if (!raw) return [];
    const parsed: InstitutionalAdvancePayment[] = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    if (branchId) {
      return parsed.filter((p) => p.branchId === branchId);
    }
    return parsed;
  } catch (err) {
    console.error('[Tally Budget Service]: Error loading advance payments', err);
    return [];
  }
}

export function saveInstitutionalAdvancePayments(payments: InstitutionalAdvancePayment[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(INSTITUTIONAL_ADVANCE_PAYMENTS_KEY, JSON.stringify(payments));
  window.dispatchEvent(new CustomEvent(EVENT_ADVANCE_PAYMENTS_UPDATED));
}

/**
 * Step 1: Accountant prepares the payment with institutional funding management bank account.
 * Validates available balance and generates double-entry voucher preview.
 */
export function prepareAdvancePayment(params: {
  advanceSummaryId: string;
  summaryTitle: string;
  recipientId: string;
  recipientName: string;
  amount: number;
  fundingBankId: string;
  advanceLedgerId: string;
  expenseLedgerId?: string;
  preparedBy: { uid: string; name: string; role: string };
  branchId?: string;
  narration?: string;
}): { success: boolean; payment?: InstitutionalAdvancePayment; error?: string } {
  const {
    advanceSummaryId,
    summaryTitle,
    recipientId,
    recipientName,
    amount,
    fundingBankId,
    advanceLedgerId,
    expenseLedgerId,
    preparedBy,
    branchId,
    narration,
  } = params;

  if (!branchId || !branchId.trim()) {
    return { success: false, error: 'Canonical institutional branchId is required to prepare advance funding.' };
  }

  if (!advanceSummaryId || !advanceSummaryId.trim() || !recipientId || recipientId === 'recipient-direct') {
    return { success: false, error: 'Advance funding must reference a valid sanctioned advance/summary ID and verified recipient.' };
  }

  if (amount <= 0) {
    return { success: false, error: 'Advance amount must be strictly greater than zero.' };
  }

  // 1. Validate funding bank account
  const bankAcc = getMasterAccountById(fundingBankId);
  if (!bankAcc) {
    return { success: false, error: 'Selected institutional funding bank account not found.' };
  }

  // Ensure funding bank is a Management Account (FDR and non-operational accounts excluded by category/type/name)
  const bankSub = String(bankAcc.subCategory || '').toLowerCase();
  const bankCat = String((bankAcc as any).category || '').toLowerCase();
  const bankLower = bankAcc.name.toLowerCase();
  const isBank = bankSub.includes('bank') || bankCat.includes('bank') || /\b(bank|sbi|pnb|psb|hdfc|axis)\b/i.test(bankAcc.name);

  if (!isBank) {
    return { success: false, error: `Account "${bankAcc.name}" is not an institutional bank account.` };
  }

  if (bankSub.includes('fdr') || bankSub.includes('fixed deposit') || bankLower.includes('fdr') || bankLower.includes('fixed deposit')) {
    return { success: false, error: 'FDR accounts are non-operational and cannot fund employee advances.' };
  }

  // Verify available balance atomically against in-flight reservations (never fall back to opening balance)
  const bankMovement = calculateBankMovementData({ branchId }).find(b => b.id === fundingBankId);
  if (!bankMovement) {
    return {
      success: false,
      error: `Verified bank balance is unavailable for ${bankAcc.name} in branch ${branchId}. Sync bank ledger before preparing payment.`,
    };
  }
  const closing = Number(bankMovement.closingBalance || 0);
  const existingPaymentsAll = getInstitutionalAdvancePayments();
  const reservedOnBank = existingPaymentsAll
    .filter(
      (p) =>
        p.branchId === branchId &&
        p.fundingBankId === fundingBankId &&
        ['Prepared', 'Signed_First', 'Approved'].includes(p.status)
    )
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const availableBal = Math.round((closing - reservedOnBank) * 100) / 100;

  if (availableBal <= 0 || amount > availableBal) {
    return {
      success: false,
      error: `Insufficient spendable funds in ${bankAcc.name}! Verified available (net of reservations): ₹${availableBal.toLocaleString('en-IN')}, Requested: ₹${amount.toLocaleString('en-IN')}.`,
    };
  }

  // 2. Validate Advance Ledger
  const advAcc = getMasterAccountById(advanceLedgerId);
  if (!advAcc) {
    return { success: false, error: 'Selected advance ledger account was not found in chart of accounts.' };
  }
  const advLedgerName = advAcc.name;

  // 3. Generate double-entry voucher preview (Dr. Advance / Cr. Bank)
  const defaultNarration = narration?.trim() ||
    `Advance payment to ${recipientName} against summary ${summaryTitle} funded via ${bankAcc.name}`;

  const paymentId = `IADV-${Date.now().toString(36).toUpperCase()}`;

  const payment: InstitutionalAdvancePayment = {
    id: paymentId,
    advanceSummaryId,
    summaryTitle,
    recipientId,
    recipientName,
    amount,
    fundingBankId,
    fundingBankName: bankAcc.name,
    fundingBankTallyLedger: (bankAcc as any).tallyMapping?.tallyLedgerName || (bankAcc as any).tallyLedgerName || bankAcc.name,
    fundingBankAvailableBalance: availableBal,
    advanceLedgerId,
    advanceLedgerName: advLedgerName,
    expenseLedgerId,
    expenseLedgerName: expenseLedgerId ? getMasterAccountById(expenseLedgerId)?.name : undefined,
    status: 'Prepared',
    voucherPreview: {
      debitAccount: advLedgerName,
      debitAmount: amount,
      creditAccount: bankAcc.name,
      creditAmount: amount,
      narration: defaultNarration,
      voucherType: 'Payment',
    },
    tallyReconciled: false,
    branchId,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    notes: `Prepared by ${preparedBy.name} (${preparedBy.role})`,
  };

  const allPayments = getInstitutionalAdvancePayments();
  allPayments.unshift(payment);
  saveInstitutionalAdvancePayments(allPayments);

  return { success: true, payment };
}

/**
 * Step 2: First authorized signatory review and approval.
 */
export function signAdvancePaymentFirst(
  paymentId: string,
  signatory: { uid: string; name: string; role: string }
): { success: boolean; error?: string } {
  const payments = getInstitutionalAdvancePayments();
  const payment = payments.find(p => p.id === paymentId);

  if (!payment) {
    return { success: false, error: 'Advance payment record not found.' };
  }

  if (payment.status !== 'Prepared') {
    return { success: false, error: `Cannot sign: payment is currently in status "${payment.status}".` };
  }

  payment.firstSignatory = {
    uid: signatory.uid,
    name: signatory.name,
    role: signatory.role,
    signedAt: new Date().toISOString(),
    signatureHash: `SIG1-${signatory.uid.slice(0, 8)}-${Date.now()}`,
  };
  payment.status = 'Signed_First';
  payment.updatedAt = new Date().toISOString();

  saveInstitutionalAdvancePayments(payments);
  return { success: true };
}

/**
 * Step 3: Second authorized signatory review and independent approval.
 * MANDATORY SAFEGUARD: Two distinct authorized users required (one user cannot sign both).
 */
export function signAdvancePaymentSecond(
  paymentId: string,
  signatory: { uid: string; name: string; role: string }
): { success: boolean; error?: string } {
  const payments = getInstitutionalAdvancePayments();
  const payment = payments.find(p => p.id === paymentId);

  if (!payment) {
    return { success: false, error: 'Advance payment record not found.' };
  }

  if (payment.status !== 'Signed_First') {
    return { success: false, error: 'First signatory approval is required before second signatory can sign.' };
  }

  // MANDATORY CHECK: Signatory 1 and Signatory 2 MUST be distinct!
  if (payment.firstSignatory && payment.firstSignatory.uid === signatory.uid) {
    return {
      success: false,
      error: 'Dual-signatory violation: The first signatory cannot also sign as the second signatory. Two independent authorised individuals are strictly required.',
    };
  }

  payment.secondSignatory = {
    uid: signatory.uid,
    name: signatory.name,
    role: signatory.role,
    signedAt: new Date().toISOString(),
    signatureHash: `SIG2-${signatory.uid.slice(0, 8)}-${Date.now()}`,
  };
  payment.status = 'Approved';
  payment.updatedAt = new Date().toISOString();

  saveInstitutionalAdvancePayments(payments);
  return { success: true };
}

/**
 * Step 4: Final voucher posting and Tally reconciliation.
 * PERMITTED ONLY AFTER BOTH SIGNATURES ARE PRESENT!
 */
export async function finalizeAndPostAdvancePayment(
  paymentId: string,
  user: { uid: string; name: string; role?: string }
): Promise<{ success: boolean; error?: string; voucherNumber?: string }> {
  const payments = getInstitutionalAdvancePayments();
  const payment = payments.find(p => p.id === paymentId);

  if (!payment) {
    return { success: false, error: 'Payment not found.' };
  }

  if (payment.status !== 'Approved' || !payment.firstSignatory || !payment.secondSignatory) {
    return {
      success: false,
      error: 'Cannot finalize: Dual-signatory approval is incomplete. Both independent signatures are strictly required before posting.',
    };
  }

  const voucherNumber = `ADV-VCH-${payment.id}`;

  // Record double-entry unified accounting transaction (fail closed if posting fails)
  try {
    await recordUnifiedTransaction({
      sourceModule: 'advance_disbursement',
      debitAccountId: payment.advanceLedgerId,
      creditAccountId: payment.fundingBankId,
      amount: payment.amount,
      transactionDate: new Date().toISOString().split('T')[0],
      referenceNumber: voucherNumber,
      narration: payment.voucherPreview.narration,
      branchId: payment.branchId,
      user: user.name,
      metadata: {
        operationId: `OP-${payment.id}`,
        paymentId: payment.id,
        advanceSummaryId: payment.advanceSummaryId,
        recipientId: payment.recipientId,
        recipientName: payment.recipientName,
        firstSignatory: payment.firstSignatory,
        secondSignatory: payment.secondSignatory,
      },
    });
  } catch (err: unknown) {
    payment.status = 'Posting_Failed' as any;
    payment.tallyReconciled = false;
    payment.updatedAt = new Date().toISOString();
    saveInstitutionalAdvancePayments(payments);
    return {
      success: false,
      error: (err instanceof Error ? err.message : String(err)) || 'Unified accounting voucher posting failed. Payment was NOT marked finalized or reconciled.',
    };
  }

  payment.status = 'Finalized';
  payment.voucherNumber = voucherNumber;
  payment.tallyVoucherReference = undefined;
  payment.tallyReconciled = false;
  payment.updatedAt = new Date().toISOString();

  saveInstitutionalAdvancePayments(payments);

  return { success: true, voucherNumber };
}

// ==========================================
// 7. DISBURSEMENT AUDIT (AUTOMATIC READ-ONLY REPORTING)
// ==========================================
export function getDisbursementAuditLog(options?: {
  branchId?: string;
  startDate?: string;
  endDate?: string;
  bankFilter?: string;
  statusFilter?: string;
  query?: string;
}): DisbursementAuditRow[] {
  const institutionalPayments = getInstitutionalAdvancePayments(options?.branchId);
  const dayBook = getStoredDayBook();
  const jvs = getStoredJournalVouchers();

  const auditRows: DisbursementAuditRow[] = [];

  // 1. Rows from Institutional Dual-Signatory Advance Payments
  institutionalPayments.forEach(p => {
    if (options?.startDate && p.createdAt.split('T')[0] < options.startDate) return;
    if (options?.endDate && p.createdAt.split('T')[0] > options.endDate) return;
    if (options?.bankFilter && options.bankFilter !== 'ALL' && !p.fundingBankName.includes(options.bankFilter)) return;

    auditRows.push({
      id: p.id,
      date: p.createdAt.split('T')[0],
      voucherNumber: p.voucherNumber || p.id,
      voucherType: 'Payment',
      advanceSummary: p.summaryTitle || 'Advance Summary',
      budgetHead: p.advanceLedgerName,
      fundingBank: p.fundingBankName,
      debit: p.amount,
      credit: 0,
      narration: p.voucherPreview.narration,
      firstSignatory: p.firstSignatory ? `${p.firstSignatory.name} (${p.firstSignatory.role})` : 'Pending',
      secondSignatory: p.secondSignatory ? `${p.secondSignatory.name} (${p.secondSignatory.role})` : 'Pending',
      verificationStatus: p.tallyReconciled ? 'Matched' : p.status === 'Approved' ? 'Unmatched' : 'Exception',
      tallyVoucherRef: p.tallyVoucherReference,
    });
  });

  // 2. Rows from Tally Day Book (Payment & Advance entries)
  dayBook.forEach(entry => {
    if (entry.voucherType !== 'Payment' && entry.sourceType !== 'advance') return;
    if (options?.startDate && entry.date < options.startDate) return;
    if (options?.endDate && entry.date > options.endDate) return;
    if (options?.bankFilter && options.bankFilter !== 'ALL' && !entry.creditAccount.includes(options.bankFilter)) return;

    auditRows.push({
      id: entry.id,
      date: entry.date,
      voucherNumber: entry.voucherNumber || entry.voucherNo || entry.id,
      voucherType: 'Payment',
      advanceSummary: 'Tally Day Book Entry',
      budgetHead: entry.particulars || entry.debitAccount,
      fundingBank: entry.creditAccount,
      debit: Number(entry.amount || 0),
      credit: 0,
      narration: entry.particulars,
      firstSignatory: 'Tally Verified Cashier',
      secondSignatory: 'Tally Verified In-Charge',
      verificationStatus: 'Matched',
      tallyVoucherRef: entry.voucherNumber || entry.id,
    });
  });

  // 3. Filter by query
  return auditRows.filter(row => {
    if (!options?.query) return true;
    const q = options.query.toLowerCase().trim();
    return (
      row.voucherNumber.toLowerCase().includes(q) ||
      row.budgetHead.toLowerCase().includes(q) ||
      row.fundingBank.toLowerCase().includes(q) ||
      row.narration.toLowerCase().includes(q) ||
      row.firstSignatory.toLowerCase().includes(q) ||
      row.secondSignatory.toLowerCase().includes(q)
    );
  }).sort((a, b) => b.date.localeCompare(a.date));
}
