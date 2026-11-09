'use client';

import { AccountHead, JournalVoucher, DayBookEntry, ArchivedDayBookEntry, EventPlan } from './types';

// ==========================================
// DEFAULT CHART OF ACCOUNTS (SGPC INSTITUTIONAL) - HEADS ONLY, ALL BALANCES ZEROED
// ==========================================
export const DEFAULT_ACCOUNTS: AccountHead[] = [
  // --- ASSETS ---
  {
    id: 'acc-1010',
    code: '1010',
    name: 'Cash in Hand (General Golak & Counter)',
    punjabiName: 'ਰੋਕੜ ਰਕਮ (ਗੋਲਕ ਅਤੇ ਕਾਊਂਟਰ)',
    category: 'Asset',
    subCategory: 'Current Assets - Cash',
    openingBalance: 0,
    balanceType: 'Dr',
    currentBalance: 0,
    description: 'Main institution counter cash and daily golak collection balance',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-1020',
    code: '1020',
    name: 'State Bank of India (Treasury A/c 30129)',
    punjabiName: 'ਸਟੇਟ ਬੈਂਕ ਆਫ਼ ਇੰਡੀਆ (ਮੁੱਖ ਖ਼ਜ਼ਾਨਾ)',
    category: 'Asset',
    subCategory: 'Bank Accounts',
    openingBalance: 0,
    balanceType: 'Dr',
    currentBalance: 0,
    description: 'Central operational bank account for salaries and vendor disbursements',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-1030',
    code: '1030',
    name: 'Punjab National Bank (Development Fund 8812)',
    punjabiName: 'ਪੰਜਾਬ ਨੈਸ਼ਨਲ ਬੈਂਕ (ਵਿਕਾਸ ਫ਼ੰਡ)',
    category: 'Asset',
    subCategory: 'Bank Accounts',
    openingBalance: 0,
    balanceType: 'Dr',
    currentBalance: 0,
    description: 'Dedicated account for infrastructure building and renovations',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-1040',
    code: '1040',
    name: 'HDFC Bank (Fee Collection 4099)',
    punjabiName: 'ਐਚ.ਡੀ.ਐਫ.ਸੀ ਬੈਂਕ (ਫੀਸ ਕਲੈਕਸ਼ਨ)',
    category: 'Asset',
    subCategory: 'Bank Accounts',
    openingBalance: 0,
    balanceType: 'Dr',
    currentBalance: 0,
    description: 'Student academic fee, hostel dues, and digital POS counter collection',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-1050',
    code: '1050',
    name: 'Staff Salary & Tour Advances Receivable',
    punjabiName: 'ਸਟਾਫ਼ ਪੇਸ਼ਗੀ ਰਕਮ (ਐਡਵਾਂਸ)',
    category: 'Asset',
    subCategory: 'Loans & Advances',
    openingBalance: 0,
    balanceType: 'Dr',
    currentBalance: 0,
    description: 'Unsettled advances sanctioned to staff and faculty members',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-1110',
    code: '1110',
    name: 'Gurdwara Sahib & Institutional Buildings',
    punjabiName: 'ਇਮਾਰਤ ਗੁਰਦੁਆਰਾ ਸਾਹਿਬ ਅਤੇ ਸੰਸਥਾ',
    category: 'Asset',
    subCategory: 'Fixed Assets',
    openingBalance: 0,
    balanceType: 'Dr',
    currentBalance: 0,
    description: 'Permanent institutional buildings, halls, and sarai rooms',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-1120',
    code: '1120',
    name: 'Fleet & Institutional Vehicles',
    punjabiName: 'ਵਾਹਨ ਅਤੇ ਬੱਸਾਂ',
    category: 'Asset',
    subCategory: 'Fixed Assets',
    openingBalance: 0,
    balanceType: 'Dr',
    currentBalance: 0,
    description: 'School buses, emergency ambulance, and official staff transport vehicles',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-1130',
    code: '1130',
    name: 'Langar Rasoi Utensils & Machinery',
    punjabiName: 'ਲੰਗਰ ਰਸੋਈ ਮਸ਼ੀਨਰੀ ਅਤੇ ਭਾਂਡੇ',
    category: 'Asset',
    subCategory: 'Fixed Assets',
    openingBalance: 0,
    balanceType: 'Dr',
    currentBalance: 0,
    description: 'Heavy roti maker, dough kneaders, steam boilers, and steel utensils',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-1140',
    code: '1140',
    name: 'IT Infrastructure & Biometric Terminals',
    punjabiName: 'ਕੰਪਿਊਟਰ ਅਤੇ ਬਾਇਓਮੈਟ੍ਰਿਕ ਮਸ਼ੀਨਾਂ',
    category: 'Asset',
    subCategory: 'Fixed Assets',
    openingBalance: 0,
    balanceType: 'Dr',
    currentBalance: 0,
    description: 'Server room hardware, Realtime biometric devices, and computer labs',
    isActive: true,
    createdAt: '2026-04-01',
  },

  // --- LIABILITIES ---
  {
    id: 'acc-2010',
    code: '2010',
    name: 'Sundry Creditors (Approved Vendor Bills)',
    punjabiName: 'ਲੈਣਦਾਰ (ਸਪਲਾਇਰ ਅਤੇ ਵੈਂਡਰ)',
    category: 'Liability',
    subCategory: 'Current Liabilities',
    openingBalance: 0,
    balanceType: 'Cr',
    currentBalance: 0,
    description: 'Pending payments to store suppliers, stationery, and dairy contractors',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-2020',
    code: '2020',
    name: 'Security Deposits & Retainers',
    punjabiName: 'ਸੁਰੱਖਿਆ ਡਿਪਾਜ਼ਿਟ (ਸਕਿਓਰਟੀ)',
    category: 'Liability',
    subCategory: 'Current Liabilities',
    openingBalance: 0,
    balanceType: 'Cr',
    currentBalance: 0,
    description: 'Refundable security collected from contractors, tenants, and hostelers',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-2030',
    code: '2030',
    name: 'EPF & ESI Statutory Deductions Payable',
    punjabiName: 'ਈ.ਪੀ.ਐਫ ਅਤੇ ਈ.ਐਸ.ਆਈ ਕਟੌਤੀ',
    category: 'Liability',
    subCategory: 'Statutory Liabilities',
    openingBalance: 0,
    balanceType: 'Cr',
    currentBalance: 0,
    description: 'Employees Provident Fund and Health Insurance to be deposited with Govt',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-2040',
    code: '2040',
    name: 'SGPC Central Board Remittance Reserve',
    punjabiName: 'ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਕੇਂਦਰੀ ਦਫ਼ਤਰ ਰਕਮ',
    category: 'Liability',
    subCategory: 'Central Reserves',
    openingBalance: 0,
    balanceType: 'Cr',
    currentBalance: 0,
    description: 'Percentage dues allocated for Central Dharam Parchar & Education Board',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-2050',
    code: '2050',
    name: 'Salary Payable / Held Salary Liability',
    punjabiName: 'ਬਕਾਇਆ ਤਨਖਾਹ / ਰੋਕੀ ਗਈ ਤਨਖਾਹ ਦੇਣਦਾਰੀ',
    category: 'Liability',
    subCategory: 'Current Liabilities',
    accountGroup: 'Salary Payable',
    openingBalance: 0,
    balanceType: 'Cr',
    currentBalance: 0,
    description: 'Outstanding salary payable and undisbursed staff salaries held due to bank fund limits or verification',
    isActive: true,
    createdAt: '2026-04-01',
  },

  // --- INCOME / REVENUE ---
  {
    id: 'acc-3010',
    code: '3010',
    name: 'Golak & Gurdwara Offerings (ਗੋਲਕ ਭੇਟਾ)',
    punjabiName: 'ਗੋਲਕ ਅਤੇ ਚੜ੍ਹਾਵਾ ਭੇਟਾ',
    category: 'Income',
    subCategory: 'Direct Religious Income',
    openingBalance: 0,
    balanceType: 'Cr',
    currentBalance: 0,
    description: 'Public offerings from main darbar hall, deori, and counters',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-3020',
    code: '3020',
    name: 'Akhand Path & Ardas Bheta Bookings',
    punjabiName: 'ਅਖੰਡ ਪਾਠ ਅਤੇ ਅਰਦਾਸ ਬੁਕਿੰਗ',
    category: 'Income',
    subCategory: 'Religious Sewa Income',
    openingBalance: 0,
    balanceType: 'Cr',
    currentBalance: 0,
    description: 'Devotee bookings for Sri Akhand Path Sahib, Sehaj Path, and special Ardas',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-3030',
    code: '3030',
    name: 'Tuition & College Admission Fees',
    punjabiName: 'ਵਿਦਿਆਰਥੀ ਟਿਊਸ਼ਨ ਅਤੇ ਦਾਖ਼ਲਾ ਫ਼ੀਸ',
    category: 'Income',
    subCategory: 'Educational Income',
    openingBalance: 0,
    balanceType: 'Cr',
    currentBalance: 0,
    description: 'Semester fees, lab charges, library, and examination fees collected',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-3040',
    code: '3040',
    name: 'Special Endowment & Trust Grants',
    punjabiName: 'ਵਿਸ਼ੇਸ਼ ਟਰੱਸਟ ਅਤੇ ਸਰਕਾਰੀ ਗ੍ਰਾਂਟ',
    category: 'Income',
    subCategory: 'Grants & Endowments',
    openingBalance: 0,
    balanceType: 'Cr',
    currentBalance: 0,
    description: 'Sanctioned grants from SGPC Trust, UGC, and memorial trusts',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-3050',
    code: '3050',
    name: 'Sarai & Room Sewa Bheta',
    punjabiName: 'ਸਰਾਏ ਅਤੇ ਕਮਰਾ ਸੇਵਾ ਭੇਟਾ',
    category: 'Income',
    subCategory: 'Accommodation Services',
    openingBalance: 0,
    balanceType: 'Cr',
    currentBalance: 0,
    description: 'Maintenance contributions from Yatri Sarai rooms and guest houses',
    isActive: true,
    createdAt: '2026-04-01',
  },

  // --- EXPENSES ---
  {
    id: 'acc-4010',
    code: '4010',
    name: 'Staff Payroll, Salaries & Gratuity',
    punjabiName: 'ਸਟਾਫ਼ ਅਤੇ ਅਧਿਆਪਕ ਤਨਖ਼ਾਹਾਂ',
    category: 'Expense',
    subCategory: 'Personnel Expenses',
    openingBalance: 0,
    balanceType: 'Dr',
    currentBalance: 0,
    description: 'Monthly salaries, DA, contract honorariums, and employee benefits',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-4020',
    code: '4020',
    name: 'Guru Ka Langar Ration & Provisions',
    punjabiName: 'ਗੁਰੂ ਕਾ ਲੰਗਰ ਰਸਦ ਅਤੇ ਦੁੱਧ',
    category: 'Expense',
    subCategory: 'Langar Rasoi',
    openingBalance: 0,
    balanceType: 'Dr',
    currentBalance: 0,
    description: 'Wheat flour, pulses, desi ghee, sugar, vegetables, and milk for 24/7 langar',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-4030',
    code: '4030',
    name: 'Electricity, Water & Generator Diesel',
    punjabiName: 'ਬਿਜਲੀ, ਪਾਣੀ ਅਤੇ ਡੀਜ਼ਲ ਖ਼ਰਚ',
    category: 'Expense',
    subCategory: 'Utilities & Power',
    openingBalance: 0,
    balanceType: 'Dr',
    currentBalance: 0,
    description: 'PSPCL electricity bills, tube-well maintenance, and backup generator fuel',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-4040',
    code: '4040',
    name: 'Gurpurab & Religious Samagam Expenses',
    punjabiName: 'ਗੁਰਪੁਰਬ ਸਮਾਗਮ ਅਤੇ ਨਗਰ ਕੀਰਤਨ',
    category: 'Expense',
    subCategory: 'Religious Activities',
    openingBalance: 0,
    balanceType: 'Dr',
    currentBalance: 0,
    description: 'Flower decoration, sound system hiring, tenting, and Ragi Jatha honorariums',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-4050',
    code: '4050',
    name: 'Building Repair, White-wash & Maintenance',
    punjabiName: 'ਇਮਾਰਤ ਰਿਪੇਅਰ ਅਤੇ ਸਫ਼ੈਦੀ',
    category: 'Expense',
    subCategory: 'Repairs & Maintenance',
    openingBalance: 0,
    balanceType: 'Dr',
    currentBalance: 0,
    description: 'Masonry, sanitary fittings, marble polishing, and electrical servicing',
    isActive: true,
    createdAt: '2026-04-01',
  },
  {
    id: 'acc-4060',
    code: '4060',
    name: 'Office Stationery, Software & Audit Fees',
    punjabiName: 'ਦਫ਼ਤਰੀ ਸਟੇਸ਼ਨਰੀ ਅਤੇ ਆਡਿਟ ਫ਼ੀਸ',
    category: 'Expense',
    subCategory: 'Administrative',
    openingBalance: 0,
    balanceType: 'Dr',
    currentBalance: 0,
    description: 'Paper registers, receipt books, computer printer toner, and audit expenses',
    isActive: true,
    createdAt: '2026-04-01',
  },

  // --- EQUITY & CAPITAL ---
  {
    id: 'acc-5010',
    code: '5010',
    name: 'Institutional Capital & Corpus Endowment Fund',
    punjabiName: 'ਸੰਸਥਾਗਤ ਪੂੰਜੀ ਅਤੇ ਐਂਡੋਮੈਂਟ ਫ਼ੰਡ',
    category: 'Equity',
    subCategory: 'Corpus Fund',
    openingBalance: 0,
    balanceType: 'Cr',
    currentBalance: 0,
    description: 'Accumulated permanent capital and fixed endowment reserve of the institution',
    isActive: true,
    createdAt: '2026-04-01',
  },
];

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
const DAY_BOOK_STORAGE_KEY = 'sgpc_day_book_v1';
const ARCHIVED_DAY_BOOK_STORAGE_KEY = 'sgpc_archived_day_book_v1';
const EVENTS_STORAGE_KEY = 'sgpc_events_planner_v1';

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

export function getStoredAccounts(): AccountHead[] {
  if (typeof window === 'undefined') return DEFAULT_ACCOUNTS;
  try {
    const data = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
    if (data) {
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed)) {
        // An explicitly saved empty array means the user cleared the chart; do not reseed defaults.
        // Zero exact legacy demo balance pairs (user-edited values untouched).
        return zeroLegacyDemoBalances<AccountHead>(parsed);
      }
    }
  } catch (err) {
    console.error('Error reading stored accounts', err);
  }
  return DEFAULT_ACCOUNTS;
}

/** Returns only explicitly saved chart accounts, excluding built-in demo/default ledgers. */
export function getPersistedAccounts(): AccountHead[] {
  if (typeof window === 'undefined') return [];
  try {
    const data = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
    if (!data) return [];
    const parsed = JSON.parse(data);
    return Array.isArray(parsed) ? zeroLegacyDemoBalances<AccountHead>(parsed) : [];
  } catch (err) {
    console.error('Error reading persisted chart accounts', err);
    return [];
  }
}

export function saveStoredAccounts(accounts: AccountHead[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
    window.dispatchEvent(new Event('sgpc:accounts-updated'));
  } catch (err) {
    console.error('Error saving accounts', err);
  }
}

export function clearStoredAccounts(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify([]));
    window.dispatchEvent(new Event('sgpc:accounts-updated'));
  } catch (err) {
    console.error('Error clearing accounts', err);
  }
}

export function getStoredJournalVouchers(): JournalVoucher[] {
  if (typeof window === 'undefined') return DEFAULT_JOURNAL_VOUCHERS;
  try {
    const data = localStorage.getItem(JV_STORAGE_KEY);
    if (data) {
      const parsed = JSON.parse(data);
      const cleaned = withoutLegacyDemoRecords<JournalVoucher>(parsed);
      if (cleaned.length > 0) return cleaned;
    }
  } catch (err) {
    console.error('Error reading stored JVs', err);
  }
  return DEFAULT_JOURNAL_VOUCHERS;
}

export function saveStoredJournalVouchers(vouchers: JournalVoucher[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(JV_STORAGE_KEY, JSON.stringify(vouchers));
  } catch (err) {
    console.error('Error saving JVs', err);
  }
}

export function getStoredDayBook(): DayBookEntry[] {
  if (typeof window === 'undefined') return DEFAULT_DAY_BOOK_ENTRIES;
  try {
    const data = localStorage.getItem(DAY_BOOK_STORAGE_KEY);
    if (data) {
      const parsed = JSON.parse(data);
      const cleaned = withoutLegacyDemoRecords<DayBookEntry>(parsed);
      if (cleaned.length > 0) return cleaned;
    }
  } catch (err) {
    console.error('Error reading stored day book', err);
  }
  return DEFAULT_DAY_BOOK_ENTRIES;
}

export function saveStoredDayBook(entries: DayBookEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(DAY_BOOK_STORAGE_KEY, JSON.stringify(entries));
    // Notify mounted reports immediately after an import or day-book edit.
    window.dispatchEvent(new CustomEvent('sgpc:daybook-updated'));
  } catch (err) {
    console.error('Error saving day book', err);
  }
}

export function getStoredArchivedDayBook(): ArchivedDayBookEntry[] {
  if (typeof window === 'undefined') return DEFAULT_ARCHIVED_DAY_BOOK;
  try {
    const data = localStorage.getItem(ARCHIVED_DAY_BOOK_STORAGE_KEY);
    if (data) {
      const parsed = JSON.parse(data);
      const cleaned = withoutLegacyDemoRecords<ArchivedDayBookEntry>(parsed);
      if (cleaned.length > 0) return cleaned;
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

