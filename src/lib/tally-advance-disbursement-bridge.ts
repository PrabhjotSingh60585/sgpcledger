import { getStoredDayBook } from '@/lib/accounts-store';
import { getStoredAccounts } from '@/lib/accounts-store';
import { getStoredTallyBatches } from '@/lib/tally-importer';
import { 
  getBudgetHeadMappings, 
  getLastTallySyncInfo,
  resolveTallyLedgerToBudgetHead,
  BudgetHeadMapping 
} from '@/lib/tally-budget-control-service';
import type { DayBookEntry, AccountHead } from '@/lib/types';
import { startOfDay, parseISO, isWithinInterval } from 'date-fns';

export interface TallyDisbursementTransaction {
  id: string;
  voucherNumber: string;
  voucherType: string;
  date: string;
  bankPaymentDate: string;
  amount: number;
  bankPaymentAmount: string;
  expenseDetails: string; // narration / particulars
  bankAccountId: string;
  bankAccountName: string;
  tallyLedgerName: string;
  matchedBudgetHeadId?: string;
  matchedBudgetHeadName?: string;
}

export interface BudgetHeadTallyAggregates {
  budgetHeadName: string;
  budgetHeadId?: string;
  tallyExpenseForPeriod: number;
  tallyUtilizedForFiscalYear: number;
  disbursementTransactions: TallyDisbursementTransaction[];
}

/**
 * Normalizes a string for fuzzy matching (lowercase, alphanumeric only).
 */
function normalizeName(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Checks if a Tally entry matches a budget head either through:
 * 1. Saved BudgetHeadMapping (tallyLedgerNames, coaName, headCode)
 * 2. Direct name matching or containment
 */
export function matchEntryToBudgetHead(
  entryLedger: string,
  entryNarration: string,
  budgetHeadName: string,
  budgetHeadId: string | undefined,
  mappings: BudgetHeadMapping[]
): boolean {
  const normLedger = normalizeName(entryLedger);
  const normHead = normalizeName(budgetHeadName);
  const normNarration = normalizeName(entryNarration || '');

  // 1. Direct match with budget head name
  if (normLedger.includes(normHead) || normHead.includes(normLedger)) {
    return true;
  }

  // 2. Check saved budget mappings
  const resolved = resolveTallyLedgerToBudgetHead(entryLedger, mappings);
  if (resolved) {
    if (budgetHeadId && (resolved.budgetHeadId === budgetHeadId || resolved.headCode === budgetHeadId)) {
      return true;
    }
    const normResolvedCoa = normalizeName(resolved.coaName);
    if (normResolvedCoa === normHead || normResolvedCoa.includes(normHead) || normHead.includes(normResolvedCoa)) {
      return true;
    }
  }

  // 3. Fallback: match inside narration if specific head keywords appear
  if (normNarration.length > 5 && normNarration.includes(normHead)) {
    return true;
  }

  return false;
}

/**
 * Fetches real disbursement transactions and period expense movements from
 * Day Book / Tally imported vouchers for selected bank accounts.
 */
export function getRealTallyAdvanceData(options: {
  startDate: string;
  endDate: string;
  fiscalStartDate: Date;
  isStrictFiscal: boolean;
  branchId?: string;
  selectedBankAccountIds?: string[];
  budgetHeadList: { id: string; name: string }[];
}): {
  hasTallyData: boolean;
  activeBatchCount: number;
  selectedBanksCount: number;
  selectedBankNames: string[];
  lastSyncTimestamp?: string;
  headAggregates: Map<string, BudgetHeadTallyAggregates>;
} {
  const {
    startDate,
    endDate,
    fiscalStartDate,
    isStrictFiscal,
    branchId,
    selectedBankAccountIds,
    budgetHeadList,
  } = options;

  const dayBook = getStoredDayBook();
  const allAccounts = getStoredAccounts();
  const batches = getStoredTallyBatches().filter(b => b.status === 'Active');
  const mappings = getBudgetHeadMappings(branchId);
  const lastSync = getLastTallySyncInfo(branchId);

  // Determine active bank accounts from:
  // 1. Explicitly passed selectedBankAccountIds
  // 2. Or previously synced banks from getLastTallySyncInfo
  // 3. Or all active Bank/Cash master accounts
  let bankAccounts: AccountHead[] = [];
  if (selectedBankAccountIds && selectedBankAccountIds.length > 0) {
    bankAccounts = allAccounts.filter(a => selectedBankAccountIds.includes(a.id));
  } else if (lastSync?.selectedBankIds && lastSync.selectedBankIds.length > 0) {
    bankAccounts = allAccounts.filter(a => lastSync.selectedBankIds.includes(a.id));
  } else {
    // Default to active bank accounts
    const bankKeywords = /\b(bank|sbi|pnb|psb|hdfc|icici|axis|canara|kotak|bob|state bank|punjab & sind|punjab and sind|cooperative|cash)\b/i;
    bankAccounts = allAccounts.filter(acc => {
      if (!acc.isActive) return false;
      const sub = String(acc.subCategory || '').toLowerCase();
      const cat = String(acc.category || '').toLowerCase();
      return (cat === 'asset' || !cat) && (sub.includes('bank') || sub.includes('cash') || bankKeywords.test(acc.name));
    });
  }

  const selectedBankNames = bankAccounts.map(b => b.name);
  const bankNamesNorm = selectedBankNames.map(normalizeName);

  const start = startOfDay(parseISO(startDate));
  const end = parseISO(endDate);
  end.setHours(23, 59, 59, 999);
  const periodInterval = { start, end };

  // Filter DayBook entries that touch selected bank accounts and are outgoing expenses / disbursements
  const relevantBankEntries: DayBookEntry[] = [];
  const allFiscalBankEntries: DayBookEntry[] = [];

  dayBook.forEach(entry => {
    // Check if this entry involves a selected bank account (credit side for payments/disbursements)
    const normCredit = normalizeName(entry.creditAccount || '');
    const normDebit = normalizeName(entry.debitAccount || '');
    const isBankDisbursement = bankNamesNorm.some(b => normCredit.includes(b) || b.includes(normCredit));
    const isDirectExpense = entry.voucherType === 'Payment' || entry.paymentMode === 'Bank' || entry.paymentMode === 'Cheque';

    if (!isBankDisbursement && !isDirectExpense) return;

    let entryDate: Date;
    try {
      entryDate = parseISO(entry.date);
    } catch {
      return;
    }

    // Fiscal year check
    if (!isStrictFiscal || entryDate >= fiscalStartDate) {
      allFiscalBankEntries.push(entry);
    }

    // Period check
    if (isWithinInterval(entryDate, periodInterval)) {
      relevantBankEntries.push(entry);
    }
  });

  // Build Aggregates per Budget Head
  const headAggregates = new Map<string, BudgetHeadTallyAggregates>();

  budgetHeadList.forEach(head => {
    // 1. Transactions in period for this budget head
    const periodTransactions: TallyDisbursementTransaction[] = [];
    let periodExpense = 0;

    relevantBankEntries.forEach(entry => {
      const entryParticulars = entry.particulars || entry.debitAccount || '';
      const isMatched = matchEntryToBudgetHead(
        entry.debitAccount,
        entryParticulars,
        head.name,
        head.id,
        mappings
      );

      if (isMatched) {
        periodExpense += Number(entry.amount || 0);
        periodTransactions.push({
          id: entry.id,
          voucherNumber: entry.voucherNumber || entry.voucherNo || '',
          voucherType: entry.voucherType,
          date: entry.date,
          bankPaymentDate: entry.date,
          amount: entry.amount,
          bankPaymentAmount: new Intl.NumberFormat('en-IN').format(entry.amount),
          expenseDetails: entry.particulars || entry.debitAccount || 'Tally Bank Payment',
          bankAccountId: entry.creditAccount,
          bankAccountName: entry.creditAccount,
          tallyLedgerName: entry.debitAccount,
          matchedBudgetHeadId: head.id,
          matchedBudgetHeadName: head.name,
        });
      }
    });

    // 2. Total utilized in budget year
    let fiscalUtilized = 0;
    allFiscalBankEntries.forEach(entry => {
      const entryParticulars = entry.particulars || entry.debitAccount || '';
      const isMatched = matchEntryToBudgetHead(
        entry.debitAccount,
        entryParticulars,
        head.name,
        head.id,
        mappings
      );
      if (isMatched) {
        fiscalUtilized += Number(entry.amount || 0);
      }
    });

    headAggregates.set(head.name, {
      budgetHeadName: head.name,
      budgetHeadId: head.id,
      tallyExpenseForPeriod: periodExpense,
      tallyUtilizedForFiscalYear: fiscalUtilized,
      disbursementTransactions: periodTransactions,
    });
  });

  return {
    hasTallyData: dayBook.length > 0 || batches.length > 0,
    activeBatchCount: batches.length,
    selectedBanksCount: selectedBankNames.length,
    selectedBankNames,
    lastSyncTimestamp: lastSync?.syncTimestamp,
    headAggregates,
  };
}

