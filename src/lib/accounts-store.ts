'use client';

import { AccountHead, JournalVoucher, DayBookEntry, ArchivedDayBookEntry, EventPlan } from './types';
import {
  pushAccountsToServer,
  pushDayBookToServer,
  pushJournalVouchersToServer,
  DAY_BOOK_STORAGE_KEY,
  getActiveAccountingStorageKey,
  isActiveAccountingDatasetUnavailable,
  clearActiveAccountingDatasetUnavailable,
  type AccountingDataset,
} from './server-accounting-sync';
export { DAY_BOOK_STORAGE_KEY } from './server-accounting-sync';

// ==========================================
// DEFAULT CHART OF ACCOUNTS (SGPC INSTITUTIONAL) - HEADS ONLY, ALL BALANCES ZEROED
// ==========================================
export const DEFAULT_ACCOUNTS: AccountHead[] = [];

// ==========================================
// JOURNAL VOUCHERS (EMPTY BY DEFAULT - NO DEMO DATA)
// ==========================================
export const DEFAULT_JOURNAL_VOUCHERS: JournalVoucher[] = [];

// ==========================================
// DAY BOOK ENTRIES (EMPTY BY DEFAULT - NO DEMO DATA)
// ==========================================
export const DEFAULT_DAY_BOOK_ENTRIES: DayBookEntry[] = [];

// ==========================================
// ARCHIVED DAY BOOK (EMPTY BY DEFAULT - NO DEMO DATA)
// ==========================================
export const DEFAULT_ARCHIVED_DAY_BOOK: ArchivedDayBookEntry[] = [];

// ==========================================
// EVENTS PLANNER (EMPTY BY DEFAULT - NO DEMO DATA)
// ==========================================
export const DEFAULT_EVENTS: EventPlan[] = [];

// ==========================================
// LOCAL STORAGE PERSISTENCE HELPERS
// ==========================================
export const ACCOUNTS_STORAGE_KEY = 'sgpc_accounts_heads_v1';
const JV_STORAGE_KEY = 'sgpc_journal_vouchers_v1';
const ARCHIVED_DAY_BOOK_STORAGE_KEY = 'sgpc_archived_day_book_v1';
const EVENTS_STORAGE_KEY = 'sgpc_events_planner_v1';

// Read the scoped key written by server-accounting-sync when a branch/principal
// scope is active. If that scoped key is absent or marked unavailable, do not
// fall back to shared legacy keys from another scope or an older session.
function readAccountingStorage(dataset: AccountingDataset, legacyKey: string): string | null {
  const scopedKey = getActiveAccountingStorageKey(dataset);
  if (scopedKey) {
    if (isActiveAccountingDatasetUnavailable(dataset)) return null;
    return localStorage.getItem(scopedKey);
  }
  return localStorage.getItem(legacyKey);
}

function writeAccountingStorage(dataset: AccountingDataset, legacyKey: string, value: unknown): void {
  const scopedKey = getActiveAccountingStorageKey(dataset);
  const storageKey = scopedKey || legacyKey;
  localStorage.setItem(storageKey, JSON.stringify(value));
  if (scopedKey) clearActiveAccountingDatasetUnavailable(dataset);
}

// IDs of demo records that shipped with earlier builds. Returning users may
// still hold them in localStorage, so reads drop them (fresh installs never
// see them because the DEFAULT_* arrays are now empty).
const LEGACY_DEMO_RECORD_IDS = new Set<string>([
  // Journal vouchers (demo entries e-1..e-8 live inside these vouchers)
  'jv-2026-001', 'jv-2026-002', 'jv-2026-003', 'jv-2026-004',
  // Day book
  'db-01', 'db-02', 'db-03', 'db-04', 'db-05', 'db-06', 'db-07',
  // Archived day book
  'arc-01', 'arc-02', 'arc-03', 'arc-04', 'arc-05', 'arc-06',
  // Events planner
  'evt-01', 'evt-02', 'evt-03', 'evt-04',
  // Excel ledger demo rows (only reach the store if a user saved them)
  'vch-001', 'vch-002', 'vch-003', 'vch-004',
]);

function withoutLegacyDemoRecords<T extends { id: string }>(records: T[]): T[] {
  return records.filter(r => !LEGACY_DEMO_RECORD_IDS.has(r.id));
}

// Fabricated opening/current balance pairs exactly as shipped before the demo
// data strip. Zeroed on read (exact pair match only) so returning users get
// clean statements while any user-edited balance is preserved untouched.
const LEGACY_DEMO_BALANCES: Record<string, readonly [number, number]> = {
  'acc-1010': [185400, 245900],
  'acc-1020': [4560000, 4892400],
  'acc-1030': [1250000, 1315000],
  'acc-1040': [980000, 1420500],
  'acc-1050': [240000, 185000],
  'acc-1110': [24500000, 24500000],
  'acc-1120': [4200000, 3950000],
  'acc-1130': [850000, 820000],
  'acc-1140': [650000, 610000],
  'acc-2010': [320000, 285000],
  'acc-2020': [450000, 475000],
  'acc-2030': [165000, 172000],
  'acc-2040': [850000, 920000],
  'acc-3010': [0, 3450000],
  'acc-3020': [0, 820000],
  'acc-3030': [0, 4890000],
  'acc-3040': [0, 1500000],
  'acc-3050': [0, 640000],
  'acc-4010': [0, 3820000],
  'acc-4020': [0, 1250000],
  'acc-4030': [0, 420000],
  'acc-4040': [0, 310000],
  'acc-4050': [0, 290000],
  'acc-4060': [0, 115000],
  'acc-5010': [28889400, 28889400],
};

function zeroLegacyDemoBalances<T extends { id: string; openingBalance?: number; currentBalance?: number }>(accounts: T[]): T[] {
  return accounts.map(acc => {
    const demo = LEGACY_DEMO_BALANCES[acc?.id];
    if (!demo) return acc;
    if (acc.openingBalance === demo[0] && acc.currentBalance === demo[1]) {
      return { ...acc, openingBalance: 0, currentBalance: 0 };
    }
    return acc;
  });
}

// Built-in illustrative SGPC ledger heads from older releases are not real institution data.
// Remove only untouched, zero-balance seed rows; preserve user-edited and Tally-linked accounts.
const LEGACY_DEMO_ACCOUNT_NAMES = new Map<string, string>([
  ['acc-1010', "Cash in Hand (General Golak & Counter)"],
  ['acc-1020', "State Bank of India (Treasury A/c 30129)"],
  ['acc-1030', "Punjab National Bank (Development Fund 8812)"],
  ['acc-1040', "HDFC Bank (Fee Collection 4099)"],
  ['acc-1050', "Staff Salary & Tour Advances Receivable"],
  ['acc-1110', "Gurdwara Sahib & Institutional Buildings"],
  ['acc-1120', "Fleet & Institutional Vehicles"],
  ['acc-1130', "Langar Rasoi Utensils & Machinery"],
  ['acc-1140', "IT Infrastructure & Biometric Terminals"],
  ['acc-2010', "Sundry Creditors (Approved Vendor Bills)"],
  ['acc-2020', "Security Deposits & Retainers"],
  ['acc-2030', "EPF & ESI Statutory Deductions Payable"],
  ['acc-2040', "SGPC Central Board Remittance Reserve"],
  ['acc-2050', "Salary Payable / Held Salary Liability"],
  ['acc-3010', "Golak & Gurdwara Offerings (ਗੋਲਕ ਭੇਟਾ)"],
  ['acc-3020', "Akhand Path & Ardas Bheta Bookings"],
  ['acc-3030', "Tuition & College Admission Fees"],
  ['acc-3040', "Special Endowment & Trust Grants"],
  ['acc-3050', "Sarai & Room Sewa Bheta"],
  ['acc-4010', "Staff Payroll, Salaries & Gratuity"],
  ['acc-4020', "Guru Ka Langar Ration & Provisions"],
  ['acc-4030', "Electricity, Water & Generator Diesel"],
  ['acc-4040', "Gurpurab & Religious Samagam Expenses"],
  ['acc-4050', "Building Repair, White-wash & Maintenance"],
  ['acc-4060', "Office Stationery, Software & Audit Fees"],
  ['acc-5010', "Institutional Capital & Corpus Endowment Fund"],
]);

function withoutLegacyDemoAccounts(accounts: AccountHead[]): AccountHead[] {
  return accounts.filter((account) => {
    const expectedName = LEGACY_DEMO_ACCOUNT_NAMES.get(account.id);
    if (!expectedName || account.name !== expectedName) return true;
    const hasExternalIdentity = Boolean(
      (account as any).tallyLedgerName ||
      (account as any).tallyLedgerId ||
      (account as any).externalLedgerId ||
      (account as any).bankDetailId ||
      (account as any).bankAccountNumber
    );
    const isUntouchedSeed = account.createdAt === '2026-04-01' &&
      Number(account.openingBalance || 0) === 0 &&
      Number(account.currentBalance || 0) === 0 &&
      !(account.auditHistory?.length) &&
      !hasExternalIdentity;
    return !isUntouchedSeed;
  });
}

export function getStoredAccounts(): AccountHead[] {
  if (typeof window === 'undefined') return [];
  try {
    const data = readAccountingStorage('chart_of_accounts', ACCOUNTS_STORAGE_KEY);
    if (data) {
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed)) {
        // An explicitly saved empty array means the user cleared the chart; do not reseed defaults.
        // Zero exact legacy demo balance pairs (user-edited values untouched).
        return withoutLegacyDemoAccounts(zeroLegacyDemoBalances<AccountHead>(parsed));
      }
    }
  } catch (err) {
    console.error('Error reading stored accounts', err);
  }
  return [];
}

/** Returns only explicitly saved chart accounts, excluding built-in demo/default ledgers. */
export function getPersistedAccounts(): AccountHead[] {
  if (typeof window === 'undefined') return [];
  try {
    const data = readAccountingStorage('chart_of_accounts', ACCOUNTS_STORAGE_KEY);
    if (!data) return [];
    const parsed = JSON.parse(data);
    return Array.isArray(parsed) ? withoutLegacyDemoAccounts(zeroLegacyDemoBalances<AccountHead>(parsed)) : [];
  } catch (err) {
    console.error('Error reading persisted chart accounts', err);
    return [];
  }
}

export function saveStoredAccounts(accounts: AccountHead[], branchId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    writeAccountingStorage('chart_of_accounts', ACCOUNTS_STORAGE_KEY, accounts);
    window.dispatchEvent(new Event('sgpc:accounts-updated'));
    pushAccountsToServer(accounts, branchId);
  } catch (err) {
    console.error('Error saving accounts', err);
  }
}

export function clearStoredAccounts(branchId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    writeAccountingStorage('chart_of_accounts', ACCOUNTS_STORAGE_KEY, []);
    window.dispatchEvent(new Event('sgpc:accounts-updated'));
    pushAccountsToServer([], branchId);
  } catch (err) {
    console.error('Error clearing accounts', err);
  }
}

export function getStoredJournalVouchers(): JournalVoucher[] {
  if (typeof window === 'undefined') return DEFAULT_JOURNAL_VOUCHERS;
  try {
    const data = readAccountingStorage('journal_vouchers', JV_STORAGE_KEY);
    if (data !== null) {
      const parsed = JSON.parse(data);
      return Array.isArray(parsed) ? withoutLegacyDemoRecords<JournalVoucher>(parsed) : [];
    }
  } catch (err) {
    console.error('Error reading stored JVs', err);
  }
  return DEFAULT_JOURNAL_VOUCHERS;
}

export function saveStoredJournalVouchers(vouchers: JournalVoucher[], branchId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    writeAccountingStorage('journal_vouchers', JV_STORAGE_KEY, vouchers);
    window.dispatchEvent(new CustomEvent('sgpc:vouchers-updated'));
    pushJournalVouchersToServer(vouchers, branchId);
  } catch (err) {
    console.error('Error saving JVs', err);
  }
}

export function getStoredDayBook(): DayBookEntry[] {
  if (typeof window === 'undefined') return DEFAULT_DAY_BOOK_ENTRIES;
  try {
    const data = readAccountingStorage('day_book', DAY_BOOK_STORAGE_KEY);
    if (data !== null) {
      const parsed = JSON.parse(data);
      return Array.isArray(parsed) ? withoutLegacyDemoRecords<DayBookEntry>(parsed) : [];
    }
  } catch (err) {
    console.error('Error reading stored day book', err);
  }
  return DEFAULT_DAY_BOOK_ENTRIES;
}

export function saveStoredDayBook(entries: DayBookEntry[], branchId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    writeAccountingStorage('day_book', DAY_BOOK_STORAGE_KEY, entries);
    // Notify mounted reports immediately after an import or day-book edit.
    window.dispatchEvent(new CustomEvent('sgpc:daybook-updated'));
    pushDayBookToServer(entries, branchId);
  } catch (err) {
    console.error('Error saving day book', err);
  }
}

export function getStoredArchivedDayBook(): ArchivedDayBookEntry[] {
  if (typeof window === 'undefined') return DEFAULT_ARCHIVED_DAY_BOOK;
  try {
    const data = localStorage.getItem(ARCHIVED_DAY_BOOK_STORAGE_KEY);
    if (data !== null) {
      const parsed = JSON.parse(data);
      return Array.isArray(parsed) ? withoutLegacyDemoRecords<ArchivedDayBookEntry>(parsed) : [];
    }
  } catch (err) {
    console.error('Error reading stored archived day book', err);
  }
  return DEFAULT_ARCHIVED_DAY_BOOK;
}

export function saveStoredArchivedDayBook(entries: ArchivedDayBookEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ARCHIVED_DAY_BOOK_STORAGE_KEY, JSON.stringify(entries));
  } catch (err) {
    console.error('Error saving archived day book', err);
  }
}

export function getStoredEvents(): EventPlan[] {
  if (typeof window === 'undefined') return DEFAULT_EVENTS;
  try {
    const data = localStorage.getItem(EVENTS_STORAGE_KEY);
    if (data) {
      const parsed = JSON.parse(data);
      const cleaned = withoutLegacyDemoRecords<EventPlan>(parsed);
      if (cleaned.length > 0) return cleaned;
    }
  } catch (err) {
    console.error('Error reading stored events', err);
  }
  return DEFAULT_EVENTS;
}

export function saveStoredEvents(events: EventPlan[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(EVENTS_STORAGE_KEY, JSON.stringify(events));
  } catch (err) {
    console.error('Error saving events', err);
  }
}

/**
 * Automatically decrease / synchronize accounting data when an entry is deleted
 * from any integrated slide (Expenses, Advances, Purchase Orders, Student Fee Receipts).
 */
export function removeLinkedAccountingEntries(sourceId: string): { removedCount: number } {
  if (typeof window === 'undefined' || !sourceId) return { removedCount: 0 };
  try {
    const dayBook = getStoredDayBook();
    const targetId = String(sourceId).trim().toLowerCase();

    const matchedEntries = dayBook.filter(e => {
      const eId = String(e.id || '').toLowerCase();
      const sId = String(e.sourceId || '').toLowerCase();
      const vNum = String(e.voucherNumber || '').toLowerCase();
      const expId = String((e as any).expenseId || '').toLowerCase();
      const advId = String((e as any).advanceId || '').toLowerCase();
      const rcpId = String((e as any).receiptId || '').toLowerCase();
      return eId === targetId || sId === targetId || vNum.includes(targetId) || expId === targetId || advId === targetId || rcpId === targetId;
    });

    if (matchedEntries.length === 0) return { removedCount: 0 };

    // 1. Reverse account balance effects in Chart of Accounts
    const accounts = getStoredAccounts();
    matchedEntries.forEach(entry => {
      const amt = Number(entry.amount || 0);
      if (amt <= 0) return;

      // Reverse Debit account
      const debitAcc = accounts.find(a => a.name.toLowerCase() === (entry.debitAccount || '').toLowerCase());
      if (debitAcc) {
        if (debitAcc.balanceType === 'Dr') {
          debitAcc.currentBalance = Math.max(0, (debitAcc.currentBalance || 0) - amt);
        } else {
          debitAcc.currentBalance = (debitAcc.currentBalance || 0) + amt;
        }
      }

      // Reverse Credit account
      const creditAcc = accounts.find(a => a.name.toLowerCase() === (entry.creditAccount || '').toLowerCase());
      if (creditAcc) {
        if (creditAcc.balanceType === 'Cr') {
          creditAcc.currentBalance = Math.max(0, (creditAcc.currentBalance || 0) - amt);
        } else {
          creditAcc.currentBalance = (creditAcc.currentBalance || 0) + amt;
        }
      }
    });

    saveStoredAccounts(accounts);

    // 2. Remove from DayBook
    const remainingDayBook = dayBook.filter(e => !matchedEntries.includes(e));
    saveStoredDayBook(remainingDayBook);

    // 3. Remove from Journal Vouchers if present
    const jvs = getStoredJournalVouchers();
    const remainingJVs = jvs.filter(jv => {
      const jvId = String(jv.id || '').toLowerCase();
      const ref = String(jv.referenceNumber || '').toLowerCase();
      return !jvId.includes(targetId) && !ref.includes(targetId);
    });
    if (remainingJVs.length !== jvs.length) {
      saveStoredJournalVouchers(remainingJVs);
    }

    // 4. Notify all active listeners across accounting slides
    window.dispatchEvent(new CustomEvent('sgpc:daybook-updated'));
    window.dispatchEvent(new CustomEvent('sgpc:accounts-updated'));

    return { removedCount: matchedEntries.length };
  } catch (err) {
    console.error('Error removing linked accounting entries:', err);
    return { removedCount: 0 };
  }
}

