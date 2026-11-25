'use client';

import {
  StudentReceipt,
  PurchaseOrder,
  Expense,
  Bill,
  Advance,
  Salary,
  Donation,
  GolakCount,
  FiscalBudget,
  Employee,
  Party,
  DayBookEntry,
  AccountHead,
} from '@/lib/types';
import { SGPC_PREDEFINED_BUDGET_HEADS, SgpcBudgetHeadTemplate } from '@/app/dashboard/budgets/budget-heads-data';
import { SGPC_OFFICIAL_ACCOUNT_HEADS } from '@/app/dashboard/budgets/budget-master-heads';
import { isDayBookEntryIncludedInFinancialReports } from '@/lib/day-book-report-eligibility';
import { getSuppressedErpTransactionIds, type TallyErpMapping } from '@/lib/tally-erp-bridge';
import { getStoredTallyAccountMappings } from '@/lib/tally-account-identity-service';
import { getStoredAccounts } from '@/lib/accounts-store';

export type FinancialTransactionType = 'income' | 'expenditure';

export type FinancialSourceType =
  | 'student_receipt'
  | 'donation'
  | 'golak'
  | 'purchase_order'
  | 'expense'
  | 'advance'
  | 'salary'
  | 'day_book';

export interface FinancialTransaction {
  id: string;
  type: FinancialTransactionType;
  source: FinancialSourceType;
  date: string; // YYYY-MM-DD
  fiscalYear: string; // e.g. "2026-2027"
  quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
  monthKey: string; // "2026-04"
  monthName: string; // "April 2026"
  amount: number;
  category: string;
  budgetHeadId?: string;
  budgetHeadName?: string;
  particulars: string;
  /** Original narration imported from Tally; never overwrite or normalize this value. */
  narration?: string;
  /** Original Tally ledger names retained for bank and audit traceability. */
  debitAccount?: string;
  creditAccount?: string;
  bankAccount?: string;
  voucherType?: string;
  voucherNumber?: string;
  accountingSource?: 'TALLY' | 'SGPC_LEDGER';
  referenceNo: string;
  branchId: string;
  paymentMode: string;
  status: string;
  linkedEntityId?: string;
  rawEntity?: any;
  /**
   * Whether this transaction represents a budget encumbrance / commitment only
   * (e.g. approved salary sanction) rather than a cash/bank payment disbursement.
   */
  isBudgetCommitmentOnly?: boolean;
}

export interface CategorySummary {
  category: string;
  amount: number;
  transactionCount: number;
  percentage: number;
}

/** Contributions to the Accounts dashboard after branch, period and source filters. */
export function summarizeExpenditureSources(transactions: FinancialTransaction[]) {
  const amounts = {
    'Direct Expense Ledger': 0,
    'Payroll': 0,
    'Purchases': 0,
    'Advances': 0,
    'Posted Day Book vouchers': 0,
    'Tally vouchers': 0,
  };
  for (const tx of transactions) {
    if (tx.type !== 'expenditure') continue;
    if (tx.isBudgetCommitmentOnly) continue;
    switch (tx.source) {
      case 'expense':
        amounts[tx.rawEntity?.poId ? 'Purchases' : 'Direct Expense Ledger'] += tx.amount;
        break;
      case 'salary': amounts.Payroll += tx.amount; break;
      case 'purchase_order': amounts.Purchases += tx.amount; break;
      case 'advance': amounts.Advances += tx.amount; break;
      case 'day_book':
        amounts[tx.accountingSource === 'TALLY' ? 'Tally vouchers' : 'Posted Day Book vouchers'] += tx.amount;
        break;
    }
  }
  return amounts;
}

export interface PeriodSummary {
  periodLabel: string;
  totalIncome: number;
  totalExpenditure: number;
  netSurplus: number;
  incomeCategories: CategorySummary[];
  expenditureCategories: CategorySummary[];
  transactions: FinancialTransaction[];
}

export interface BudgetVsActualItem {
  id: string;
  budgetHeadId: string;
  budgetHeadName: string;
  category: string;
  headType: 'income' | 'expense';
  fiscalYear: string;
  branchId?: string;
  plannedAmount: number;
  actualAmount: number;
  remainingAmount: number;
  percentageUsed: number;
  isOverBudget: boolean;
  isOverThreshold: boolean;
  warningThresholdPercent: number;
  hardStop: boolean;
  quarterly: {
    q1: { planned: number; actual: number; remaining: number };
    q2: { planned: number; actual: number; remaining: number };
    q3: { planned: number; actual: number; remaining: number };
    q4: { planned: number; actual: number; remaining: number };
  };
  transactions: FinancialTransaction[];
}

/**
 * Universal fiscal year normalizer for SGPC Accounting
 * Converts strings like "2023-24", "2023-2024", "FY 2023-24", "FY 2023-2024" to canonical "2023-2024".
 */
export function normalizeFiscalYearKey(fy?: string | null): string {
  if (!fy || fy === 'ALL') return 'ALL';
  const clean = String(fy).trim().replace(/^FY\s*/i, '');
  const m = clean.match(/^(\d{4})-(\d{2,4})$/);
  if (!m) return clean;
  const y1 = m[1];
  const y2 = m[2].length === 2 ? `20${m[2]}` : m[2];
  return `${y1}-${y2}`;
}

/**
 * Checks whether a record's fiscal year matches the selected target fiscal year.
 * Handles both "2023-24" (short) and "2023-2024" (long) representations seamlessly.
 */
export function isFiscalYearMatch(recordFy?: string | null, selectedFy?: string | null): boolean {
  if (!selectedFy || selectedFy === 'ALL') return true;
  if (!recordFy) return false;
  return normalizeFiscalYearKey(recordFy) === normalizeFiscalYearKey(selectedFy);
}

/**
 * Determine Indian / SGPC Fiscal Year from a date string (April 1 to March 31).
 * Uses timezone-immune string parsing to avoid UTC-offset month regressions.
 */
export function getFiscalYear(dateStr?: string | null): string {
  const fallbackFY = () => {
    const n = new Date();
    const y = n.getFullYear();
    return n.getMonth() + 1 >= 4 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
  };
  if (!dateStr) return fallbackFY();
  try {
    const clean = String(dateStr).trim().slice(0, 10);
    const parts = clean.split('-');
    if (parts.length >= 2) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10);
      if (!isNaN(year) && !isNaN(month)) {
        return month >= 4 ? `${year}-${year + 1}` : `${year - 1}-${year}`;
      }
    }
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return fallbackFY();
    const year = d.getFullYear();
    const month = d.getMonth() + 1; // 1-12
    return month >= 4 ? `${year}-${year + 1}` : `${year - 1}-${year}`;
  } catch {
    return fallbackFY();
  }
}

/**
 * Determine Fiscal Quarter (Q1: Apr-Jun, Q2: Jul-Sep, Q3: Oct-Dec, Q4: Jan-Mar).
 * Uses timezone-immune string parsing.
 */
export function getFiscalQuarter(dateStr?: string | null): 'Q1' | 'Q2' | 'Q3' | 'Q4' {
  if (!dateStr) return 'Q1';
  try {
    const clean = String(dateStr).trim().slice(0, 10);
    const parts = clean.split('-');
    if (parts.length >= 2) {
      const month = parseInt(parts[1], 10);
      if (!isNaN(month)) {
        if (month >= 4 && month <= 6) return 'Q1';
        if (month >= 7 && month <= 9) return 'Q2';
        if (month >= 10 && month <= 12) return 'Q3';
        return 'Q4';
      }
    }
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return 'Q1';
    const month = d.getMonth() + 1;
    if (month >= 4 && month <= 6) return 'Q1';
    if (month >= 7 && month <= 9) return 'Q2';
    if (month >= 10 && month <= 12) return 'Q3';
    return 'Q4'; // Jan, Feb, Mar
  } catch {
    return 'Q1';
  }
}

export function getMonthKeyAndName(dateStr?: string | null): { monthKey: string; monthName: string } {
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const fallbackMonth = () => {
    const n = new Date();
    return {
      monthKey: `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`,
      monthName: `${monthNames[n.getMonth()]} ${n.getFullYear()}`,
    };
  };
  if (!dateStr) return fallbackMonth();
  try {
    const clean = String(dateStr).trim().slice(0, 10);
    const parts = clean.split('-');
    if (parts.length >= 2) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10);
      if (!isNaN(year) && !isNaN(month) && month >= 1 && month <= 12) {
        return {
          monthKey: `${year}-${String(month).padStart(2, '0')}`,
          monthName: `${monthNames[month - 1]} ${year}`,
        };
      }
    }
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return fallbackMonth();
    const y = d.getFullYear();
    const m = d.getMonth();
    const mStr = String(m + 1).padStart(2, '0');
    return {
      monthKey: `${y}-${mStr}`,
      monthName: `${monthNames[m]} ${y}`,
    };
  } catch {
    return fallbackMonth();
  }
}

/**
 * Normalizes strings for matching
 */
function normalize(str?: string | null): string {
  return (str || '').toLowerCase().trim();
}

/**
 * Smart Budget Head Matcher:
 * Connects any real transaction to an SGPC budget head either by direct budgetHeadId
 * or by category / title semantic keywords.
 */
export function matchTransactionToBudgetHead(
  budgetHeadId: string | undefined,
  titleOrDesc: string,
  type: 'income' | 'expense',
  availableBudgets: FiscalBudget[] = [],
  availableParties: Party[] = []
): { budgetHeadId: string; budgetHeadName: string; category: string } {
  const normTitle = normalize(titleOrDesc);

  // 1. Direct match by budgetHeadId against active fiscal budgets
  if (budgetHeadId) {
    const directBudget = availableBudgets.find(
      b => b.id === budgetHeadId || normalize(b.budgetHeadId) === normalize(budgetHeadId) || normalize(b.budgetHeadName) === normalize(budgetHeadId)
    );
    if (directBudget) {
      return {
        budgetHeadId: directBudget.id,
        budgetHeadName: directBudget.budgetHeadName,
        category: (directBudget as any).category || (type === 'income' ? 'Academic Fee Revenue' : 'General Expenditure'),
      };
    }

    // Direct match against predefined templates
    const directTemplate = SGPC_PREDEFINED_BUDGET_HEADS.find(
      t => normalize(t.code) === normalize(budgetHeadId) || normalize(t.englishName) === normalize(budgetHeadId)
    );
    if (directTemplate) {
      return {
        budgetHeadId: directTemplate.code,
        budgetHeadName: `${directTemplate.punjabiName} (${directTemplate.englishName})`,
        category: directTemplate.category,
      };
    }

    // Direct match against official SGPC Master Heads (INC-01..12, PL-01..04, EXP-01..61)
    const officialHeadMatch = SGPC_OFFICIAL_ACCOUNT_HEADS.find(
      h =>
        normalize(h.headId) === normalize(budgetHeadId) ||
        normalize(h.headCode) === normalize(budgetHeadId) ||
        normalize(h.englishName) === normalize(budgetHeadId) ||
        normalize(h.punjabiName) === normalize(budgetHeadId)
    );
    if (officialHeadMatch) {
      return {
        budgetHeadId: officialHeadMatch.headCode,
        budgetHeadName: `${officialHeadMatch.punjabiName} (${officialHeadMatch.englishName})`,
        category: officialHeadMatch.category === 'income'
          ? (officialHeadMatch.subCategory || 'Academic Fee Revenue')
          : officialHeadMatch.category === 'pl_support'
            ? 'SGPC Central Fund Support'
            : (officialHeadMatch.subCategory || 'General Expenditure'),
      };
    }

    // 1b. Direct match by party ID/name against live Budget Head / Grant
    // allocations. POs, advances and expenses reference these party IDs as
    // their budgetHeadId/partyId, so grant-funded spending attributes to the
    // grant itself instead of falling through to keyword heuristics.
    if (availableParties.length) {
      const normKey = normalize(budgetHeadId);
      const party = availableParties.find(
        p =>
          (p.type === 'Budget Head' || p.type === 'Grant') &&
          (normalize(p.id) === normKey || normalize(p.name) === normKey)
      );
      if (party) {
        // Derive the report category from the party name via the same chain
        // (fiscal budget name match, then keyword heuristics).
        const derived = matchTransactionToBudgetHead(undefined, party.name, type, availableBudgets);
        return { budgetHeadId: party.id, budgetHeadName: party.name, category: derived.category };
      }
    }
  }

  // 2. Direct name substring matching with active fiscal budgets
  const activeBudgetMatch = availableBudgets.find(b => {
    const bName = normalize(b.budgetHeadName);
    return bName.includes(normTitle.slice(0, 8)) || normTitle.includes(bName.slice(0, 8));
  });
  if (activeBudgetMatch) {
    return {
      budgetHeadId: activeBudgetMatch.id,
      budgetHeadName: activeBudgetMatch.budgetHeadName,
      category: (activeBudgetMatch as any).category || (type === 'income' ? 'Academic Fee Revenue' : 'General Expenditure'),
    };
  }

  // 2b. Direct name or code matching against official SGPC Master Heads
  const officialByName = SGPC_OFFICIAL_ACCOUNT_HEADS.find(h => {
    const eng = normalize(h.englishName);
    const pun = normalize(h.punjabiName);
    const code = normalize(h.headCode);
    return normTitle === eng || normTitle === pun || normTitle === code ||
      normTitle.includes(eng) || eng.includes(normTitle) ||
      (pun && (normTitle.includes(pun) || pun.includes(normTitle)));
  });
  if (officialByName) {
    return {
      budgetHeadId: officialByName.headCode,
      budgetHeadName: `${officialByName.punjabiName} (${officialByName.englishName})`,
      category: officialByName.category === 'income'
        ? (officialByName.subCategory || 'Academic Fee Revenue')
        : officialByName.category === 'pl_support'
          ? 'SGPC Central Fund Support'
          : (officialByName.subCategory || 'General Expenditure'),
    };
  }

  // 3. Heuristic matching by keyword for Income Heads
  if (type === 'income') {
    if (normTitle.includes('tuition') || (normTitle.includes('ਟਿਉਸ਼ਨ') || normTitle.includes('ਟਿਊਸ਼ਨ')) || normTitle.includes('quarterly fee')) {
      return { budgetHeadId: 'SGPC-INC-01', budgetHeadName: 'ਟਿਊਸ਼ਨ ਫ਼ੀਸ (Student Tuition Fee Collections)', category: 'Academic Fee Revenue' };
    }
    if (normTitle.includes('annual') || (normTitle.includes('ਸਲਾਨਾ') || normTitle.includes('ਸਾਲਾਨਾ')) || normTitle.includes('development') || normTitle.includes('exam')) {
      return { budgetHeadId: 'SGPC-INC-02', budgetHeadName: 'ਸਾਲਾਨਾ ਫ਼ੀਸ ਅਤੇ ਵਿਦਿਅਕ ਫ਼ੰਡ (Annual Composite Fee)', category: 'Academic Fee Revenue' };
    }
    if (normTitle.includes('admission') || (normTitle.includes('ਦਾਖਲਾ') || normTitle.includes('ਦਾਖ਼ਲਾ')) || normTitle.includes('registration') || normTitle.includes('new student')) {
      return { budgetHeadId: 'SGPC-INC-03', budgetHeadName: 'ਦਾਖ਼ਲਾ ਫ਼ੀਸ (New Student Admission Fee)', category: 'Admissions Revenue' };
    }
    if (normTitle.includes('bus') || normTitle.includes('transport') || normTitle.includes('ਟਰਾਂਸਪੋਰਟ') || normTitle.includes('ਕਿਰਾਇਆ') || normTitle.includes('fleet')) {
      return { budgetHeadId: 'SGPC-INC-04', budgetHeadName: 'ਪ੍ਰਾਈਵੇਟ ਬੱਸ ਕਿਰਾਇਆ ਫ਼ੀਸ (Student Fleet Transportation)', category: 'Transport Revenue' };
    }
    if (normTitle.includes('interest') || normTitle.includes('ਵਿਆਜ਼') || normTitle.includes('fdr') || normTitle.includes('bank dividend')) {
      return { budgetHeadId: 'SGPC-INC-05', budgetHeadName: 'ਸੇਵਿੰਗ ਬੈਂਕ ਖਾਤੇ ਦਾ ਵਿਆਜ਼ (Bank Interest & FDR Yields)', category: 'Treasury Interest' };
    }
    if (normTitle.includes('donation') || normTitle.includes('ਦਾਨ') || normTitle.includes('golak') || normTitle.includes('ਗੋਲਕ') || normTitle.includes('daswandh') || normTitle.includes('bheta')) {
      return { budgetHeadId: 'SGPC-INC-06', budgetHeadName: 'ਦਾਨ, ਗੋਲਕ ਭੇਟਾ ਤੇ ਸਹਿਯੋਗ (Charitable Donations & Daswandh)', category: 'Philanthropic Receipts' };
    }
    return { budgetHeadId: 'SGPC-INC-GEN', budgetHeadName: 'ਸਾਧਾਰਨ ਵਿਦਿਅਕ ਆਮਦਨ (General Institutional Income)', category: 'Academic Fee Revenue' };
  }

  // 4. Heuristic matching by keyword for Expense Heads
  if (normTitle.includes('salary') || normTitle.includes('ਤਨਖਾਹ') || normTitle.includes('payroll') || normTitle.includes('teaching') || normTitle.includes('faculty')) {
    return { budgetHeadId: 'SGPC-SCH-01', budgetHeadName: 'ਤਨਖ਼ਾਹ ਟੀਚਿੰਗ ਸਟਾਫ਼ (Teaching Faculty Salaries)', category: 'School Payroll & Academics' };
  }
  if (normTitle.includes('clerical') || normTitle.includes('non-teaching') || normTitle.includes('staff')) {
    return { budgetHeadId: 'SGPC-SCH-02', budgetHeadName: 'ਤਨਖਾਹ ਨਾਨ-ਟੀਚਿੰਗ ਸਟਾਫ (Non-Teaching Salaries)', category: 'School Payroll & Admin' };
  }
  if (normTitle.includes('bus hire') || normTitle.includes('bus contractor') || normTitle.includes('route contractor') || normTitle.includes('private bus')) {
    return { budgetHeadId: 'SGPC-SCH-03', budgetHeadName: 'ਪ੍ਰਾਇਵੇਟ ਬੱਸਾਂ ਦਾ ਖਰਚਾ (Private Bus Fleet Subcontracts)', category: 'Student Fleet & Transport' };
  }
  if (normTitle.includes('diesel') || normTitle.includes('ਡੀਜ਼ਲ') || normTitle.includes('fuel') || normTitle.includes('petrol')) {
    return { budgetHeadId: 'SGPC-SCH-04', budgetHeadName: 'ਸਕੂਲ ਬੱਸਾਂ ਦਾ ਡੀਜ਼ਲ ਖਰਚ (Bus Diesel & Fleet Fuel)', category: 'Student Fleet & Transport' };
  }
  if (normTitle.includes('bus repair') || normTitle.includes('rto') || normTitle.includes('fitness') || normTitle.includes('road tax') || normTitle.includes('fleet insurance')) {
    return { budgetHeadId: 'SGPC-SCH-05', budgetHeadName: 'ਸਕੂਲ ਬੱਸ ਰਿਪੇਅਰ, ਟੈਕਸ, ਬੀਮਾ (Vehicle Fleet Repairs & Tax)', category: 'Student Fleet & Transport' };
  }
  if (normTitle.includes('construction') || normTitle.includes('ਉਸਾਰੀ') || normTitle.includes('building') || normTitle.includes('hostel') || normTitle.includes('civil')) {
    return { budgetHeadId: 'SGPC-SCH-06', budgetHeadName: 'ਨਵੀਂ ਇਮਾਰਤ ਉਸਾਰੀ (Campus Building Construction)', category: 'Campus Infrastructure' };
  }
  if (normTitle.includes('sanitation') || normTitle.includes('plumbing') || normTitle.includes('ਮੁਰੰਮਤ') || normTitle.includes('repair') || normTitle.includes('maintenance')) {
    return { budgetHeadId: 'SGPC-SCH-07', budgetHeadName: 'ਮੁਰੰਮਤ (Campus Sanitation & Maintenance)', category: 'Campus Maintenance' };
  }
  if (normTitle.includes('langar') || normTitle.includes('ਲੰਗਰ') || normTitle.includes('rasad') || normTitle.includes('flour') || normTitle.includes('rice') || normTitle.includes('milk')) {
    return { budgetHeadId: 'SGPC-BUD-01', budgetHeadName: 'ਗੁਰੂ ਕਾ ਲੰਗਰ ਰਸਦ ਅਤੇ ਦੁੱਧ (Guru Ka Langar Provisions)', category: 'Langar & Provisions' };
  }
  if (normTitle.includes('electricity') || normTitle.includes('ਬਿਜਲੀ') || normTitle.includes('solar') || normTitle.includes('generator') || normTitle.includes('water')) {
    return { budgetHeadId: 'SGPC-BUD-07', budgetHeadName: 'ਬਿਜਲੀ, ਸੋਲਰ ਪਲਾਂਟ, ਪਾਣੀ (Electricity Bills & Utilities)', category: 'Utilities & Energy' };
  }
  if (normTitle.includes('stationery') || normTitle.includes('ਸਟੇਸ਼ਨਰੀ') || normTitle.includes('printing') || normTitle.includes('computer') || normTitle.includes('software') || normTitle.includes('it')) {
    return { budgetHeadId: 'SGPC-BUD-09', budgetHeadName: 'ਸਟੇਸ਼ਨਰੀ, ਪ੍ਰਿੰਟਿੰਗ ਤੇ ਕੰਪਿਊਟਰ ਆਈ.ਟੀ. (Office Stationery & IT)', category: 'Administration & IT' };
  }
  if (normTitle.includes('security') || normTitle.includes('cctv') || normTitle.includes('ਗਾਰਡ') || normTitle.includes('fire')) {
    return { budgetHeadId: 'SGPC-BUD-10', budgetHeadName: 'ਸੁਰੱਖਿਆ, ਸੀ.ਸੀ.ਟੀ.ਵੀ. ਨਿਗਰਾਨੀ (Security Guard Force & CCTV)', category: 'Security & Safety' };
  }

  return {
    budgetHeadId: 'SGPC-EXP-GEN',
    budgetHeadName: 'ਸਾਧਾਰਨ ਸੰਸਥਾਗਤ ਖਰਚ (General Institutional Expenditure)',
    category: 'Campus Operations',
  };
}

export interface BuildFinancialLedgerInput {
  studentReceipts?: StudentReceipt[];
  donations?: Donation[];
  golakCounts?: GolakCount[];
  purchaseOrders?: PurchaseOrder[];
  expenses?: Expense[];
  bills?: Bill[];
  advances?: Advance[];
  salaries?: Salary[];
  employees?: Employee[];
  fiscalBudgets?: FiscalBudget[];
  /** Live Budget Head / Grant parties — enables grant & budget-head attribution. */
  parties?: Party[];
  /** Posted Tally/Day Book rows; Receipt/Payment vouchers feed the statement. */
  dayBookEntries?: DayBookEntry[];
  /** Confirmed one-to-one Tally↔ERP links shared by every financial consumer. */
  tallyErpMappings?: TallyErpMapping[];
  /** Reconciliation UI needs both source sides; reporting consumers use the default suppressed view. */
  includeReconciledPairs?: boolean;
  branchId?: string | null;
}

/**
 * CORE ENGINE: Builds the single unified financial transaction ledger.
 * Connects all transactional operations without creating duplicate entries or copies.
 */
export function buildIntegratedFinancialLedger(input: BuildFinancialLedgerInput): {
  incomeTransactions: FinancialTransaction[];
  expenditureTransactions: FinancialTransaction[];
  budgetUtilizationTransactions: FinancialTransaction[];
  allTransactions: FinancialTransaction[];
} {
  const {
    studentReceipts = [],
    donations = [],
    golakCounts = [],
    purchaseOrders = [],
    expenses = [],
    advances = [],
    salaries = [],
    employees = [],
    fiscalBudgets = [],
    parties = [],
    dayBookEntries = [],
    tallyErpMappings = [],
    includeReconciledPairs = false,
    branchId,
  } = input;

  const isBranchMatch = (recordBranchId?: string, recordCreatedBy?: string, recordUserId?: string): boolean => {
    if (!branchId || branchId === 'ALL' || branchId === 'central') return true;
    const isAjapalTarget = branchId === 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2' || String(branchId).includes('babaajapal');
    const isAjapalRecord = [recordBranchId, recordCreatedBy, recordUserId].some(
      id => id && (id === 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2' || String(id).includes('babaajapal'))
    );
    if (isAjapalTarget && isAjapalRecord) return true;
    if (recordBranchId && recordBranchId === branchId) return true;
    if (recordCreatedBy && recordCreatedBy === branchId) return true;
    if (recordUserId && recordUserId === branchId) return true;
    if (!recordBranchId && !recordCreatedBy && !recordUserId) return true;
    return false;
  };

  // Build employee lookup map
  const employeeMap = new Map<string, Employee>();
  employees.forEach(emp => {
    if (emp.id) employeeMap.set(emp.id, emp);
  });

  const incomeTransactions: FinancialTransaction[] = [];
  const expenditureTransactions: FinancialTransaction[] = [];

  // Track reconciled POs and Advances to avoid double-counting
  const poIdsInExpenses = new Set<string>();
  expenses.forEach(e => {
    if (branchId && !isBranchMatch(e.branchId, (e as any).createdBy, (e as any).userId)) return;
    if (e.poId && !['Draft', 'Rejected'].includes(e.status) && Number(e.amount) > 0) {
      poIdsInExpenses.add(e.poId);
    }
  });

  const advanceAdjustedAmounts = new Map<string, number>();
  expenses.forEach(e => {
    (e.adjustments || []).forEach(adj => {
      if (adj.advanceId) {
        const prev = advanceAdjustedAmounts.get(adj.advanceId) || 0;
        advanceAdjustedAmounts.set(adj.advanceId, prev + (Number(adj.amount) || 0));
      }
    });
  });

  // Duplicate ERP/Tally pairs are reconciled by the explicit Tally–ERP bridge.
  // Do not suppress an entire branch/fiscal year merely because one Tally
  // Payment exists; that can hide unrelated ERP expenses and salary records.

  // =========================================================================
  // 1. INCOME: STUDENT FEE COLLECTIONS (StudentReceipt)
  // =========================================================================
  studentReceipts.forEach(receipt => {
    if (receipt.status === 'Cancelled') return;
    if (branchId && !isBranchMatch(receipt.branchId, (receipt as any).createdBy, (receipt as any).userId)) return;

    const receiptDate = receipt.transactionDate || receipt.receivedOn || new Date().toISOString().slice(0, 10);
    const amount = Number(receipt.amount) || 0;
    if (amount <= 0) return;

    const fy = getFiscalYear(receiptDate);
    const quarter = getFiscalQuarter(receiptDate);
    const { monthKey, monthName } = getMonthKeyAndName(receiptDate);

    // If items exist, map to specific fee heads or combined
    const itemsDescription = (receipt.items || []).map(i => i.headName).filter(Boolean).join(', ');
    const particulars = itemsDescription ? `Fee Collection: ${itemsDescription}` : `Student Tuition & Institutional Fee (Receipt #${receipt.receiptNo || receipt.id})`;

    const matchedHead = matchTransactionToBudgetHead(
      receipt.items?.[0]?.headId,
      itemsDescription || 'Tuition Fee',
      'income',
      fiscalBudgets
    );

    incomeTransactions.push({
      id: `inc-rec-${receipt.id}`,
      type: 'income',
      source: 'student_receipt',
      date: receiptDate,
      fiscalYear: fy,
      quarter,
      monthKey,
      monthName,
      amount,
      category: matchedHead.category,
      budgetHeadId: matchedHead.budgetHeadId,
      budgetHeadName: matchedHead.budgetHeadName,
      particulars,
      referenceNo: receipt.receiptNo || receipt.transactionId || receipt.id,
      branchId: receipt.branchId || branchId || 'main',
      paymentMode: receipt.paymentMode || receipt.mode || 'Cash',
      status: receipt.status || 'Paid',
      linkedEntityId: receipt.id,
      rawEntity: receipt,
    });
  });

  // =========================================================================
  // 2. INCOME: DONATIONS & DASWANDH (Donation)
  // =========================================================================
  donations.forEach(donation => {
    if (donation.status === 'Bounced') return;
    if (branchId && !isBranchMatch(donation.branchId, (donation as any).createdBy, (donation as any).userId)) return;

    const dDate = donation.date || donation.createdAt?.slice(0, 10) || new Date().toISOString().slice(0, 10);
    const amount = Number(donation.amount) || 0;
    if (amount <= 0) return;

    const fy = getFiscalYear(dDate);
    const quarter = getFiscalQuarter(dDate);
    const { monthKey, monthName } = getMonthKeyAndName(dDate);

    const matchedHead = matchTransactionToBudgetHead(
      undefined,
      donation.fundType ? `Donation ${donation.fundType}` : 'Donation',
      'income',
      fiscalBudgets
    );

    incomeTransactions.push({
      id: `inc-don-${donation.id}`,
      type: 'income',
      source: 'donation',
      date: dDate,
      fiscalYear: fy,
      quarter,
      monthKey,
      monthName,
      amount,
      category: matchedHead.category,
      budgetHeadId: matchedHead.budgetHeadId,
      budgetHeadName: matchedHead.budgetHeadName,
      particulars: `Donation [${donation.fundType || 'General'}]: ${donation.donorName || 'Devotee Sangat'}`,
      referenceNo: donation.receiptNo || donation.referenceNo || donation.id,
      branchId: donation.branchId || branchId || 'main',
      paymentMode: donation.paymentMode || 'Cash',
      status: donation.status || 'Realized',
      linkedEntityId: donation.id,
      rawEntity: donation,
    });
  });

  // =========================================================================
  // 3. INCOME: GOLAK OFFERINGS (GolakCount)
  // =========================================================================
  golakCounts.forEach(golak => {
    if (golak.status === 'Draft') return;
    if (branchId && !isBranchMatch(golak.branchId, (golak as any).createdBy, (golak as any).userId)) return;

    const gDate = golak.date || golak.createdAt?.slice(0, 10) || new Date().toISOString().slice(0, 10);
    const amount = Number(golak.totalAmount) || 0;
    if (amount <= 0) return;

    const fy = getFiscalYear(gDate);
    const quarter = getFiscalQuarter(gDate);
    const { monthKey, monthName } = getMonthKeyAndName(gDate);

    const matchedHead = matchTransactionToBudgetHead(
      undefined,
      'Golak Bheta Offerings',
      'income',
      fiscalBudgets
    );

    incomeTransactions.push({
      id: `inc-glk-${golak.id}`,
      type: 'income',
      source: 'golak',
      date: gDate,
      fiscalYear: fy,
      quarter,
      monthKey,
      monthName,
      amount,
      category: matchedHead.category,
      budgetHeadId: matchedHead.budgetHeadId,
      budgetHeadName: matchedHead.budgetHeadName,
      particulars: `Golak Offerings: ${golak.golakName || 'Main Sanctum Golak'}`,
      referenceNo: golak.bankDepositReference || golak.id,
      branchId: golak.branchId || branchId || 'main',
      paymentMode: 'Cash / Bank Deposit',
      status: golak.status || 'Verified',
      linkedEntityId: golak.id,
      rawEntity: golak,
    });
  });

  // =========================================================================
  // 4. EXPENDITURE: PURCHASES (PurchaseOrder)
  // Automatic flow: Purchase created -> expenditure -> budget actual -> reports
  // =========================================================================
  purchaseOrders.forEach(po => {
    // An order alone is a commitment. Count an unvouchered purchase only
    // when the purchase workflow records payment.
    if (po.status !== 'Paid' && !(po.status === 'Closed' && po.paymentDetails?.paidAt)) return;
    if (branchId && !isBranchMatch(po.branchId, (po as any).createdBy, (po as any).userId)) return;

    // Check if this purchase is already converted into an Expense voucher.
    // If so, we avoid double counting: the expense voucher will account for it.
    if (poIdsInExpenses.has(po.id)) return;

    const poDate = po.paymentDetails?.paidAt?.slice(0, 10) || po.purchaseDetails?.purchaseDate || po.createdAt?.slice(0, 10) || new Date().toISOString().slice(0, 10);
    
    // Calculate total amount
    let amount = 0;
    if (po.purchaseDetails?.items?.length) {
      amount = po.purchaseDetails.items.reduce((sum, it) => sum + (Number(it.quantity) || 0) * (Number(it.rate) || 0), 0);
    } else if (po.items?.length) {
      amount = po.items.reduce((sum, it) => sum + (Number(it.estimatedAmount) || 0), 0);
    }
    if (amount <= 0) return;

    const fy = getFiscalYear(poDate);
    const quarter = getFiscalQuarter(poDate);
    const { monthKey, monthName } = getMonthKeyAndName(poDate);

    const itemsSummary = (po.items || []).map(i => i.name).filter(Boolean).join(', ');
    const particulars = `Procurement & Purchase: ${po.purpose || itemsSummary || 'Institutional Supplies'}`;

    const matchedHead = matchTransactionToBudgetHead(
      po.budgetHeadId,
      po.purpose || itemsSummary,
      'expense',
      fiscalBudgets,
      parties
    );

    expenditureTransactions.push({
      id: `exp-po-${po.id}`,
      type: 'expenditure',
      source: 'purchase_order',
      date: poDate,
      fiscalYear: fy,
      quarter,
      monthKey,
      monthName,
      amount,
      category: matchedHead.category,
      budgetHeadId: matchedHead.budgetHeadId,
      budgetHeadName: matchedHead.budgetHeadName,
      particulars,
      referenceNo: po.purchaseDetails?.billNumber || `PO-${po.id.slice(0, 8)}`,
      branchId: po.branchId || branchId || 'main',
      paymentMode: po.paymentDetails?.mode || 'To be Paid',
      status: po.status,
      linkedEntityId: po.id,
      rawEntity: po,
    });
  });

  // =========================================================================
  // 5. EXPENDITURE: DIRECT EXPENSES & BILLS (Expense)
  // Strict Governance: Submitted or pending expenses must NEVER touch accounts
  // or expenditure totals. Only approved, passed, or paid bills qualify.
  // =========================================================================
  expenses.forEach(exp => {
    if (!exp) return;
    if ((exp as any).isDeleted || (exp as any).deleted) return;
    const expStatus = String(exp.status || '').trim();
    const billStatus = String(exp.billStatus || '').trim();

    // Strictly exclude draft, pending, submitted, or unpassed items
    if (['Draft', 'Rejected', 'Submitted', 'Pending', 'With Accountant', 'Unpassed Bill', 'under_review'].some(s => s.toLowerCase() === expStatus.toLowerCase())) return;
    const isApprovedOrPassed = ['Approved', 'Passed Bill', 'Paid', 'Disbursed', 'Settled'].some(s => s.toLowerCase() === expStatus.toLowerCase()) ||
                               ['Passed Bill', 'Approved', 'Paid'].some(s => s.toLowerCase() === billStatus.toLowerCase());
    if (!isApprovedOrPassed) return;
    if (branchId && !isBranchMatch(exp.branchId, (exp as any).createdBy, (exp as any).userId)) return;

    const expDate = exp.date || new Date().toISOString().slice(0, 10);
    const amount = Number(exp.amount) || 0;
    if (amount <= 0) return;

    const fy = getFiscalYear(expDate);
    const quarter = getFiscalQuarter(expDate);
    const { monthKey, monthName } = getMonthKeyAndName(expDate);

    const matchedHead = matchTransactionToBudgetHead(
      exp.partyId,
      exp.description,
      'expense',
      fiscalBudgets,
      parties
    );

    expenditureTransactions.push({
      id: `exp-bill-${exp.id}`,
      type: 'expenditure',
      source: 'expense',
      date: expDate,
      fiscalYear: fy,
      quarter,
      monthKey,
      monthName,
      amount,
      category: matchedHead.category,
      budgetHeadId: matchedHead.budgetHeadId,
      budgetHeadName: matchedHead.budgetHeadName,
      particulars: `Operational Expense: ${exp.description || 'Institutional Bill'}`,
      referenceNo: exp.billNo || exp.letterNo || `EXP-${exp.id.slice(0, 8)}`,
      branchId: exp.branchId || branchId || 'main',
      paymentMode: exp.paymentMode || 'Bank',
      status: exp.status || 'Approved',
      linkedEntityId: exp.id,
      rawEntity: exp,
      isBudgetCommitmentOnly: false,
    });
  });

  // =========================================================================
  // 6. EXPENDITURE: SALARIES (Salary)
  // Core Institutional Mandate:
  // 1. Submitted / Draft / Review / Pending / Rejected salaries are strictly excluded from accounts.
  // 2. Approved salaries UTILIZE THE BUDGET (Staff Salaries SGPC-SCH-01), but are NOT the source
  //    of truth for amount-based cash/bank accounts entries until disbursed.
  // 3. Salary disbursement posts the journal voucher (Dr Salary Payable / Cr Bank) and creates
  //    the financial payment entry in the expenditure ledger.
  // =========================================================================
  const budgetUtilizationCommitments: FinancialTransaction[] = [];

  salaries.forEach(sal => {
    if (!sal) return;
    if ((sal as any).isDeleted || (sal as any).deleted || (sal.status as any) === 'deleted') return;
    const salStatus = String(sal.status || '').toLowerCase().trim();

    // Submitted, review, pending, or draft records have zero financial/accounts authority
    if (!['approved', 'disbursed'].includes(salStatus)) return;
    if (branchId && !isBranchMatch(sal.branchId, (sal as any).createdBy, (sal as any).userId)) return;

    const year = sal.year || 2026;
    const month = sal.month || 4;
    const salDate = `${year}-${String(month).padStart(2, '0')}-01`;
    const amount = Number(sal.netSalary) || Number(sal.grossSalary) || 0;
    if (amount <= 0) return;

    const fy = getFiscalYear(salDate);
    const quarter = getFiscalQuarter(salDate);
    const { monthKey, monthName } = getMonthKeyAndName(salDate);

    const matchedHead = matchTransactionToBudgetHead(
      'SGPC-SCH-01',
      'Staff Salaries & Payroll',
      'expense',
      fiscalBudgets
    );

    const emp = sal.employeeId ? employeeMap.get(sal.employeeId) : undefined;
    const empTitle = emp ? `${emp.srNo ? `${emp.srNo}. ` : ''}${emp.name}${emp.designation ? ` (${emp.designation})` : ''}` : (sal.description || 'Staff Member');
    const isDisbursed = salStatus === 'disbursed' || Boolean((sal as any).isDisbursed);

    const salaryDetails = isDisbursed
      ? `Staff Salary Disbursement: ${empTitle} - ${monthName} (Gross: ₹${(Number(sal.grossSalary) || Number(sal.baseAmount) || 0).toLocaleString('en-IN')}, Net: ₹${amount.toLocaleString('en-IN')})`
      : `Approved Salary Sanction [Budget Encumbrance]: ${empTitle} - ${monthName} (Gross: ₹${(Number(sal.grossSalary) || Number(sal.baseAmount) || 0).toLocaleString('en-IN')}, Net: ₹${amount.toLocaleString('en-IN')})`;

    const tx: FinancialTransaction = {
      id: `exp-sal-${sal.id}`,
      type: 'expenditure',
      source: 'salary',
      date: salDate,
      fiscalYear: fy,
      quarter,
      monthKey,
      monthName,
      amount,
      category: matchedHead.category,
      budgetHeadId: matchedHead.budgetHeadId,
      budgetHeadName: matchedHead.budgetHeadName,
      particulars: salaryDetails,
      referenceNo: `SAL-${year}-${String(month).padStart(2, '0')}-${sal.id.slice(0, 6).toUpperCase()}`,
      branchId: sal.branchId || branchId || 'main',
      paymentMode: isDisbursed ? 'Bank Transfer / Direct Disbursal' : 'Pending Bank Disbursement',
      status: sal.status,
      linkedEntityId: sal.id,
      rawEntity: sal,
      isBudgetCommitmentOnly: !isDisbursed,
    };

    // Both approved and disbursed salaries UTILIZE THE BUDGET
    budgetUtilizationCommitments.push(tx);

    // ONLY disbursed salary creates an amount-based payment entry in the expenditure ledger!
    if (isDisbursed) {
      expenditureTransactions.push(tx);
    }
  });

  // =========================================================================
  // 7. EXPENDITURE: ADVANCES (Advance - Unadjusted Component)
  // Advances disburse funds. When fully adjusted, expense accounts for it.
  // Submitted, Draft, Pending, or IN_SUMMARY advances must NEVER count as expenditure.
  // =========================================================================
  advances.forEach(adv => {
    if (!adv) return;
    // Exclude soft-deleted or purged records
    if ((adv as any).isDeleted || (adv as any).deleted || (adv.status as any) === 'Deleted') return;
    // Exclude manual credit and opening balance records (these are opening balance sheet entries, never operational cash expenditures)
    if (adv.type === 'manual_credit' || (adv as any).isManualCredit) return;
    if (adv.budget === 'Opening Balance' || adv.description === 'Bank Opening Balance' || (adv.purpose && /opening balance/i.test(adv.purpose))) return;

    // Strictly exclude Draft, Pending, Submitted, IN_SUMMARY advances
    const advStatus = String(adv.status || '').trim();
    if (['Draft', 'Pending', 'Submitted', 'IN_SUMMARY', 'Rejected', 'Cancelled', 'Deleted'].some(s => s.toLowerCase() === advStatus.toLowerCase())) return;
    // Only approved, disbursed, or settled advances represent actual disbursements
    if (!['Approved', 'Disbursed', 'Settled'].some(s => s.toLowerCase() === advStatus.toLowerCase())) return;
    if (branchId && !isBranchMatch(adv.branchId, (adv as any).createdBy, (adv as any).userId)) return;

    const advDate = adv.date || new Date().toISOString().slice(0, 10);
    const totalAdvAmount = Number(adv.amount) || 0;
    const recordedAdjusted = Number(adv.adjustedAmount) || 0;
    const expenseAdjusted = advanceAdjustedAmounts.get(adv.id) || 0;
    const totalAdjusted = Math.max(recordedAdjusted, expenseAdjusted);
    
    // The net unadjusted advance represents current net cash outflow before bill submission
    const netOutstandingAdvance = Math.max(0, totalAdvAmount - totalAdjusted);
    if (netOutstandingAdvance <= 0) return;

    const fy = getFiscalYear(advDate);
    const quarter = getFiscalQuarter(advDate);
    const { monthKey, monthName } = getMonthKeyAndName(advDate);

    const matchedHead = matchTransactionToBudgetHead(
      adv.budgetHeadId,
      adv.purpose || adv.budget || 'Advance Disbursement',
      'expense',
      fiscalBudgets,
      parties
    );

    expenditureTransactions.push({
      id: `exp-adv-${adv.id}`,
      type: 'expenditure',
      source: 'advance',
      date: advDate,
      fiscalYear: fy,
      quarter,
      monthKey,
      monthName,
      amount: netOutstandingAdvance,
      category: matchedHead.category,
      budgetHeadId: matchedHead.budgetHeadId,
      budgetHeadName: matchedHead.budgetHeadName,
      particulars: `Advance Disbursement [Net Outstanding]: ${adv.purpose || 'Official Advance'}`,
      referenceNo: `ADV-${adv.id.slice(0, 8)}`,
      branchId: adv.branchId || branchId || 'main',
      paymentMode: 'Bank / Cash',
      status: adv.status,
      linkedEntityId: adv.id,
      rawEntity: adv,
      isBudgetCommitmentOnly: false,
    });
  });

  // =========================================================================
  // 8. POSTED TALLY DAY BOOK: include imported Receipt/Payment/Journal/Sales vouchers.
  // Contra transfers are excluded because they move money between accounts,
  // not income or expenditure. Use stable imported row IDs to avoid counting
  // ordinary manual day-book entries alongside the operational modules.
  // =========================================================================
  const storedAccountMappings = typeof window !== 'undefined' ? getStoredTallyAccountMappings() : [];
  const mappingByLedger = new Map<string, typeof storedAccountMappings[0]>();
  storedAccountMappings.forEach(m => {
    if (m.tallyLedgerName) {
      mappingByLedger.set(m.tallyLedgerName.toLowerCase().trim(), m);
      mappingByLedger.set(m.tallyLedgerName.toLowerCase().replace(/[^a-z0-9]/g, ''), m);
    }
  });

  const storedAccounts = typeof window !== 'undefined' ? getStoredAccounts() : [];
  const accountByName = new Map<string, AccountHead>();
  storedAccounts.forEach(a => {
    if (a.name) {
      accountByName.set(a.name.toLowerCase().trim(), a);
      accountByName.set(a.name.toLowerCase().replace(/[^a-z0-9]/g, ''), a);
    }
  });

  const isIncomeAccount = (accountName: string, groupName?: string): boolean => {
    const norm = (accountName || '').toLowerCase().trim();
    const grp = (groupName || '').toLowerCase().trim();
    if (/direct income|indirect income|income \(direct\)|income \(indirect\)|revenue|sales account|fee collection|institutional revenue|incomes/i.test(grp)) return true;
    if (mappingByLedger.has(norm) || mappingByLedger.has(norm.replace(/[^a-z0-9]/g, ''))) {
      const mapItem = mappingByLedger.get(norm) || mappingByLedger.get(norm.replace(/[^a-z0-9]/g, ''));
      if (mapItem?.tallyGroup && /income|revenue|sale|fee|grant|support/i.test(mapItem.tallyGroup)) return true;
      if (mapItem?.erpAccountName && /fee|tuition|admission|annual|bus|donation|golak|interest|grant|income/i.test(mapItem.erpAccountName)) return true;
    }
    // Check against live Chart of Accounts
    if (accountByName.has(norm) || accountByName.has(norm.replace(/[^a-z0-9]/g, ''))) {
      const acc = accountByName.get(norm) || accountByName.get(norm.replace(/[^a-z0-9]/g, ''));
      if (acc && (acc.category === 'Income' || acc.subCategory?.toLowerCase().includes('income') || acc.subCategory?.toLowerCase().includes('revenue'))) {
        return true;
      }
    }
    // Match against official SGPC Master Heads
    const officialHead = SGPC_OFFICIAL_ACCOUNT_HEADS.find(h =>
      (h.category === 'income' || h.category === 'pl_support') &&
      (norm.includes(h.englishName.toLowerCase()) || norm.includes(h.punjabiName.toLowerCase()) || norm === h.headCode.toLowerCase())
    );
    if (officialHead) return true;
    // Common school income keywords
    if (/fee|tuition|admission|annual fee|bus fee|transport fee|fare|donation|dan|golak|bheta|daswandh|scrap|waste sale|book sale|stationery sale|photostat|interest|dividend|grant|aid/i.test(norm)) {
      if (!/fee paid|charges paid|rent paid|salary|expense/i.test(norm)) return true;
    }
    return false;
  };

  const isExpenseAccount = (accountName: string): boolean => {
    const norm = (accountName || '').toLowerCase().trim();
    if (accountByName.has(norm) || accountByName.has(norm.replace(/[^a-z0-9]/g, ''))) {
      const acc = accountByName.get(norm) || accountByName.get(norm.replace(/[^a-z0-9]/g, ''));
      if (acc && (acc.category === 'Expense' || acc.subCategory?.toLowerCase().includes('expense'))) {
        return true;
      }
    }
    const officialHead = SGPC_OFFICIAL_ACCOUNT_HEADS.find(h =>
      h.category === 'expense' &&
      (norm.includes(h.englishName.toLowerCase()) || norm.includes(h.punjabiName.toLowerCase()) || norm === h.headCode.toLowerCase())
    );
    if (officialHead) return true;
    return /salary|wages|repair|electricity|diesel|fuel|travel|audit|maintenance|printing|stationery|advertisement|legal|telephone|newspaper|postage|refreshment|expense|charges paid|rent paid/i.test(norm);
  };

  dayBookEntries.forEach(entry => {
    // Only include transactions that originate inside Account Management:
    // Tally-imported rows (tdb- IDs) and explicit manual/accounting vouchers.
    // Fee, expense, advance and other ERP-generated day-book mirrors stay excluded
    // here because their originating modules already feed the integrated ledger.
    // Keep bank-statement evidence and unposted/manual drafts out of official
    // income and expenditure totals. The helper is unit-tested independently.
    if (!isDayBookEntryIncludedInFinancialReports(entry)) return;
    if (branchId && !isBranchMatch(entry.branchId, (entry as any).createdBy, (entry as any).userId)) return;
    const isTallyImport = entry.accountingSource === 'TALLY' || String(entry.id || '').startsWith('tdb-') || String((entry as any).sourceType || '').toLowerCase() === 'tally';
    const date = entry.date;
    const amount = Number(entry.amount) || 0;
    if (!date || amount <= 0) return;
    const rawVoucherType = String(entry.voucherType || entry.type || '').toLowerCase();
    if (rawVoucherType === 'contra') return;

    const debitAccount = String(entry.debitAccount || '').trim();
    const creditAccount = String(entry.creditAccount || '').trim();

    // Determine direction (Income vs Expenditure):
    // 1. Receipt voucher is income.
    // 2. Sales / Direct Incomes / Credit Note voucher is income.
    // 3. Payment / Purchase voucher is expenditure.
    // 4. Journal voucher: if credit side is an Income head, it is Income; if debit side is Expense, it is Expenditure.
    let isIncome = false;
    let isExpenditure = false;

    if (rawVoucherType === 'receipt' || rawVoucherType === 'rcpt' || rawVoucherType === 'income' || rawVoucherType === 'sale' || rawVoucherType === 'sales') {
      isIncome = true;
    } else if (rawVoucherType === 'payment' || rawVoucherType === 'pmt' || rawVoucherType === 'purchase') {
      isExpenditure = true;
    } else {
      // Journal or unspecified voucher type: Inspect credited / debited accounts
      const creditIsIncome = isIncomeAccount(creditAccount);
      const debitIsIncome = isIncomeAccount(debitAccount);
      const debitIsExpense = isExpenseAccount(debitAccount);
      const creditIsExpense = isExpenseAccount(creditAccount);

      if (creditIsIncome && !debitIsIncome) {
        isIncome = true;
      } else if (debitIsIncome && !creditIsIncome) {
        // Debit to an income head could be refund or reversal; treat as expenditure
        isExpenditure = true;
      } else if (debitIsExpense && !creditIsExpense) {
        isExpenditure = true;
      } else if (rawVoucherType === 'journal') {
        // Standard double entry journal: if credit has income keyword, it is revenue
        if (creditIsIncome) {
          isIncome = true;
        } else if (debitIsExpense) {
          isExpenditure = true;
        } else {
          // If neither side matches directly, check credit for income
          isIncome = creditIsIncome;
          isExpenditure = !creditIsIncome;
        }
      } else {
        return; // Ignore other non-financial / non-operational voucher types
      }
    }

    if (!isIncome && !isExpenditure) return;

    // Preserve the source narration verbatim. Keep the bank ledger separately so
    // reports can show both the human explanation and the exact account used.
    const narration = String(entry.particulars || '').trim();
    const bankAccount = [debitAccount, creditAccount].find(name =>
      /bank|sbi|hdfc|pnb|icici|axis|canara|baroda|current|saving|treasury/i.test(name)
    ) || '';
    const particulars = narration || entry.voucherNumber || 'Tally voucher';
    const accountHead = isIncome ? creditAccount : debitAccount;
    const matchedHead = matchTransactionToBudgetHead(
      undefined,
      accountHead || particulars,
      isIncome ? 'income' : 'expense',
      fiscalBudgets,
      parties
    );
    const fy = getFiscalYear(date);
    const quarter = getFiscalQuarter(date);
    const { monthKey, monthName } = getMonthKeyAndName(date);
    const tx: FinancialTransaction = {
      id: isTallyImport ? `tally-${entry.id}` : `account-management-${entry.id}`,
      type: isIncome ? 'income' : 'expenditure',
      source: 'day_book',
      date, fiscalYear: fy, quarter, monthKey, monthName, amount,
      category: matchedHead.category,
      budgetHeadId: matchedHead.budgetHeadId,
      budgetHeadName: matchedHead.budgetHeadName,
      particulars: bankAccount ? `${particulars} | Bank ledger: ${bankAccount}` : particulars,
      narration,
      debitAccount,
      creditAccount,
      bankAccount: bankAccount || undefined,
      voucherType: entry.voucherType || entry.type || undefined,
      voucherNumber: entry.voucherNumber || undefined,
      accountingSource: isTallyImport ? 'TALLY' : 'SGPC_LEDGER',
      referenceNo: entry.voucherNumber || entry.chequeOrRefNo || entry.id,
      branchId: entry.branchId || branchId || 'main',
      paymentMode: entry.paymentMode || 'Bank',
      status: isTallyImport ? 'Imported' : 'Posted',
      linkedEntityId: entry.id,
      rawEntity: entry,
    };
    (isIncome ? incomeTransactions : expenditureTransactions).push(tx);
  });

  // Apply one shared Tally↔ERP deduplication decision before returning the
  // ledger. Every consumer (I&E, budget actuals, executive dashboard and
  // in-app ledger sync) now sees the same pair-level suppression.
  const combinedTransactions = [...incomeTransactions, ...expenditureTransactions];
  const suppressedErpIds = getSuppressedErpTransactionIds(combinedTransactions, tallyErpMappings);
  const reportableIncome = includeReconciledPairs
    ? [...incomeTransactions]
    : incomeTransactions.filter(transaction => !suppressedErpIds.has(transaction.id));
  const reportableExpenditure = includeReconciledPairs
    ? [...expenditureTransactions]
    : expenditureTransactions.filter(transaction => !suppressedErpIds.has(transaction.id));

  reportableIncome.sort((a, b) => b.date.localeCompare(a.date));
  reportableExpenditure.sort((a, b) => b.date.localeCompare(a.date));
  const allTransactions = [...reportableIncome, ...reportableExpenditure].sort(
    (a, b) => b.date.localeCompare(a.date)
  );

  // Budget utilization includes all verified expenditures PLUS approved salary commitments
  // (which encumber/utilize the budget before bank disbursement).
  const budgetUtilizationTransactions = [
    ...reportableExpenditure,
    ...budgetUtilizationCommitments.filter(tx => tx.isBudgetCommitmentOnly && !suppressedErpIds.has(tx.id)),
  ].sort((a, b) => b.date.localeCompare(a.date));

  return {
    incomeTransactions: reportableIncome,
    expenditureTransactions: reportableExpenditure,
    budgetUtilizationTransactions,
    allTransactions,
  };
}

/**
 * Groups and aggregates transactions by Category
 */
export function aggregateCategories(transactions: FinancialTransaction[]): CategorySummary[] {
  const map = new Map<string, { amount: number; count: number }>();
  let total = 0;

  transactions.forEach(t => {
    if (t.isBudgetCommitmentOnly) return;
    const cat = t.category || 'General';
    const curr = map.get(cat) || { amount: 0, count: 0 };
    curr.amount += t.amount;
    curr.count += 1;
    total += t.amount;
    map.set(cat, curr);
  });

  const list: CategorySummary[] = [];
  map.forEach((val, category) => {
    list.push({
      category,
      amount: val.amount,
      transactionCount: val.count,
      percentage: total > 0 ? Math.round((val.amount / total) * 100) : 0,
    });
  });

  return list.sort((a, b) => b.amount - a.amount);
}

/**
 * Filter transactions by Period
 */
export function filterTransactionsByPeriod(
  transactions: FinancialTransaction[],
  fiscalYear: string,
  periodType: 'all' | 'Q1' | 'Q2' | 'Q3' | 'Q4' | string
): FinancialTransaction[] {
  return transactions.filter(t => {
    if (fiscalYear && fiscalYear !== 'ALL' && !isFiscalYearMatch(t.fiscalYear, fiscalYear)) return false;
    if (periodType === 'all') return true;
    if (['Q1', 'Q2', 'Q3', 'Q4'].includes(periodType)) {
      return t.quarter === periodType;
    }
    // Specific month (e.g. "2026-04")
    return t.monthKey === periodType;
  });
}

/**
 * Compute full Income & Expenditure Statement for a chosen period
 */
export function computeIncomeAndExpenditureStatement(
  allTransactions: FinancialTransaction[],
  fiscalYear: string = getFiscalYear(),
  periodType: 'all' | 'Q1' | 'Q2' | 'Q3' | 'Q4' | string = 'all'
): PeriodSummary {
  const filtered = filterTransactionsByPeriod(allTransactions, fiscalYear, periodType);
  const incomeTx = filtered.filter(t => t.type === 'income');
  const expenseTx = filtered.filter(t => t.type === 'expenditure' && !t.isBudgetCommitmentOnly);

  const totalIncome = incomeTx.reduce((sum, t) => sum + t.amount, 0);
  const totalExpenditure = expenseTx.reduce((sum, t) => sum + t.amount, 0);
  const netSurplus = totalIncome - totalExpenditure;

  const incomeCategories = aggregateCategories(incomeTx);
  const expenditureCategories = aggregateCategories(expenseTx);

  const periodLabel =
    fiscalYear === 'ALL' && periodType === 'all'
      ? 'All Financial Years (Total)'
      : periodType === 'all'
      ? `Full Financial Year (${fiscalYear})`
      : ['Q1', 'Q2', 'Q3', 'Q4'].includes(periodType)
      ? `${periodType} (${fiscalYear})`
      : `${periodType}`;

  return {
    periodLabel,
    totalIncome,
    totalExpenditure,
    netSurplus,
    incomeCategories,
    expenditureCategories,
    transactions: filtered,
  };
}

/**
 * Computes live Budget vs Actuals using the exact same underlying transactions.
 * Approved salary commitments and realized expenditures utilize the budget.
 */
export function computeBudgetVsActual(
  fiscalBudgets: FiscalBudget[],
  transactions: FinancialTransaction[],
  fiscalYear: string = getFiscalYear(),
  additionalBudgetCommitments: FinancialTransaction[] = []
): BudgetVsActualItem[] {
  const fyBudgets = (fiscalBudgets || []).filter(b => isFiscalYearMatch(b.fiscalYear, fiscalYear));
  const combinedTransactions = [...transactions, ...additionalBudgetCommitments];
  const fyTransactions = combinedTransactions.filter(t => isFiscalYearMatch(t.fiscalYear, fiscalYear));

  return fyBudgets.map(b => {
    const normHeadName = normalize(b.budgetHeadName);
    const normHeadCode = normalize(b.budgetHeadId);

    // Matching transactions
    const matchingTx = fyTransactions.filter(t => {
      if (t.budgetHeadId && (t.budgetHeadId === b.id || normalize(t.budgetHeadId) === normHeadCode)) {
        return true;
      }
      if (t.budgetHeadName && normalize(t.budgetHeadName) === normHeadName) {
        return true;
      }
      if (normHeadName && normalize(t.particulars).includes(normHeadName.slice(0, 8))) {
        return true;
      }
      return false;
    });

    const plannedAmount = b.revisedAmount || b.allocatedAmount || 0;
    const actualAmount = matchingTx.reduce((sum, t) => sum + t.amount, 0);
    const remainingAmount = plannedAmount - actualAmount;
    const percentageUsed = plannedAmount > 0 ? Math.round((actualAmount / plannedAmount) * 100) : 0;
    const isOverThreshold = percentageUsed >= (b.warningThresholdPercent || 80);
    const isOverBudget = percentageUsed > 100;

    // Quarterly breakdown
    const q1Actual = matchingTx.filter(t => t.quarter === 'Q1').reduce((s, t) => s + t.amount, 0);
    const q2Actual = matchingTx.filter(t => t.quarter === 'Q2').reduce((s, t) => s + t.amount, 0);
    const q3Actual = matchingTx.filter(t => t.quarter === 'Q3').reduce((s, t) => s + t.amount, 0);
    const q4Actual = matchingTx.filter(t => t.quarter === 'Q4').reduce((s, t) => s + t.amount, 0);

    const q1Limit = b.quarterlyLimits?.q1 ?? Math.round(plannedAmount * 0.25);
    const q2Limit = b.quarterlyLimits?.q2 ?? Math.round(plannedAmount * 0.25);
    const q3Limit = b.quarterlyLimits?.q3 ?? Math.round(plannedAmount * 0.25);
    const q4Limit = b.quarterlyLimits?.q4 ?? Math.round(plannedAmount * 0.25);

    // Determine head type
    const isIncome = normHeadName.includes('fee') || normHeadName.includes('ਫੀਸ') || normHeadName.includes('income') || normHeadName.includes('ਆਮਦਨ') || normHeadName.includes('donation') || normHeadName.includes('ਦਾਨ') || normHeadCode.startsWith('sgpc-inc');

    return {
      id: b.id,
      budgetHeadId: b.budgetHeadId || b.id,
      budgetHeadName: b.budgetHeadName,
      category: (b as any).category || (isIncome ? 'Academic Fee Revenue' : 'Campus Operations'),
      headType: isIncome ? 'income' : 'expense',
      fiscalYear: b.fiscalYear,
      branchId: b.branchId,
      plannedAmount,
      actualAmount,
      remainingAmount,
      percentageUsed,
      isOverBudget,
      isOverThreshold,
      warningThresholdPercent: b.warningThresholdPercent || 80,
      hardStop: Boolean(b.hardStop),
      quarterly: {
        q1: { planned: q1Limit, actual: q1Actual, remaining: q1Limit - q1Actual },
        q2: { planned: q2Limit, actual: q2Actual, remaining: q2Limit - q2Actual },
        q3: { planned: q3Limit, actual: q3Actual, remaining: q3Limit - q3Actual },
        q4: { planned: q4Limit, actual: q4Actual, remaining: q4Limit - q4Actual },
      },
      transactions: matchingTx,
    };
  });
}
