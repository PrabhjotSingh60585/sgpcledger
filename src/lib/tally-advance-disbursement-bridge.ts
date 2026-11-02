import { getStoredDayBook, getStoredJournalVouchers, getStoredAccounts } from '@/lib/accounts-store';
import { getStoredTallyBatches } from '@/lib/tally-importer';
import { getStoredUnifiedTransactions } from '@/lib/financial-master-service';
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
export function normalizeName(str: string): string {
  return String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Checks if a Tally entry matches a budget head either through:
 * 1. Saved BudgetHeadMapping (tallyLedgerNames, coaName, headCode)
 * 2. Direct name matching or containment across ledger, narration, or account head
 * 3. Token-based keyword matching
 */
export function matchEntryToBudgetHead(
  entryLedger: string,
  entryNarration: string,
  budgetHeadName: string,
  budgetHeadId: string | undefined,
  mappings: BudgetHeadMapping[],
  extraFields: string[] = []
): boolean {
  if (!budgetHeadName) return false;

  const normHead = normalizeName(budgetHeadName);
  if (!normHead) return false;

  const candidateStrings = [entryLedger, entryNarration, ...extraFields].filter(Boolean);

  // 1. Direct match with any candidate string
  for (const text of candidateStrings) {
    const normText = normalizeName(text);
    if (!normText) continue;
    if (normText === normHead || normText.includes(normHead) || normHead.includes(normText)) {
      return true;
    }
  }

  // 2. Check saved budget mappings
  for (const text of candidateStrings) {
    const resolved = resolveTallyLedgerToBudgetHead(text, mappings);
    if (resolved) {
      if (budgetHeadId && (resolved.budgetHeadId === budgetHeadId || resolved.headCode === budgetHeadId)) {
        return true;
      }
      const normResolvedCoa = normalizeName(resolved.coaName);
      if (normResolvedCoa && (normResolvedCoa === normHead || normResolvedCoa.includes(normHead) || normHead.includes(normResolvedCoa))) {
        return true;
      }
    }
  }

  // 3. Significant Token Matching:
  // e.g., "Diesel / Fuel Expenses" -> matches "Fuel" or "Diesel"
  // "Printing & Stationery" -> matches "Stationery" or "Printing"
  const ignoredTokens = new Set(['account', 'acc', 'a/c', 'expense', 'expenses', 'exp', 'charges', 'cost', 'fee', 'fund', 'general', 'direct', 'indirect', 'misc', 'miscellaneous']);
  const headTokens = budgetHeadName
    .toLowerCase()
    .split(/[\s&/,\-_()]+/)
    .map(t => t.trim())
    .filter(t => t.length >= 3 && !ignoredTokens.has(t));

  if (headTokens.length > 0) {
    for (const text of candidateStrings) {
      const lower = text.toLowerCase();
      // If any distinctive token (length >= 4) matches exactly as word or substring
      for (const token of headTokens) {
        if (token.length >= 4 && lower.includes(token)) {
          return true;
        }
      }
    }
  }

  return false;
}

/**
 * Fetches real disbursement transactions and period expense movements from
 * Day Book / Tally imported vouchers / Journal Vouchers for selected bank accounts.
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
  const batches = getStoredTallyBatches().filter(b => !b.status || b.status === 'Active' || b.status !== 'Rolled Back');
  const journalVouchers = getStoredJournalVouchers().filter(jv => jv.status !== 'Voided');
  const unifiedTxns = getStoredUnifiedTransactions().filter(tx => !tx.isReversed);
  const mappings = getBudgetHeadMappings(branchId);
  const lastSync = getLastTallySyncInfo(branchId);

  // Combine vouchers from Day Book and Tally Import Batches
  const combinedEntries: DayBookEntry[] = [...dayBook];
  const seenVoucherKeys = new Set<string>(
    dayBook.map(e => `${e.date}_${e.voucherNumber || e.voucherNo}_${e.amount}`)
  );

  // Ingest batch vouchers if available (unpacking ParsedTallyVoucher entries)
  batches.forEach(b => {
    const batchVouchers = Array.isArray(b.vouchers) ? b.vouchers : [];
    batchVouchers.forEach((bv: any) => {
      const rawEntries = Array.isArray(bv.entries) ? bv.entries : [];
      const actualDrLines = rawEntries.filter((e: any) => e.isDebit);
      const actualCrLines = rawEntries.filter((e: any) => !e.isDebit);

      const debitLines = actualDrLines.length > 0 ? actualDrLines : (bv.debitAccount ? [{ ledgerName: bv.debitAccount, amount: bv.amount || bv.totalDebit, isDebit: true }] : []);
      const creditLines = actualCrLines.length > 0 ? actualCrLines : (bv.creditAccount ? [{ ledgerName: bv.creditAccount, amount: bv.amount || bv.totalCredit, isDebit: false }] : []);
      const creditAccountName = creditLines.map((c: any) => c.mappedAccountName || c.ledgerName).filter(Boolean).join(', ') || bv.creditAccount || bv.bankAccount || 'Bank Account';

      if (debitLines.length > 0) {
        debitLines.forEach((de: any, idx: number) => {
          const deAmount = Number(de.amount || bv.amount || bv.totalDebit || 0);
          if (deAmount <= 0) return;
          const deName = de.mappedAccountName || de.ledgerName || bv.debitAccount || '';
          const key = `${bv.date}_${bv.voucherNo || bv.voucherNumber}_${deName}_${deAmount}`;
          if (!seenVoucherKeys.has(key)) {
            seenVoucherKeys.add(key);
            combinedEntries.push({
              id: bv.id ? `${bv.id}-${idx}` : `batch-${key}`,
              date: bv.date || b.importedAt?.slice(0, 10) || new Date().toISOString().slice(0, 10),
              voucherNumber: bv.voucherNo || bv.voucherNumber || 'TALLY-IMP',
              voucherNo: bv.voucherNo || bv.voucherNumber,
              voucherType: (bv.voucherType as any) || 'Payment',
              debitAccount: deName,
              creditAccount: creditAccountName,
              accountHead: deName,
              particulars: bv.narration || deName,
              paymentMode: 'Bank',
              amount: deAmount,
              sourceType: 'voucher',
              branchId: b.branchId || branchId,
            });
          }
        });
      } else {
        const fallbackAmount = Number(bv.amount || bv.totalDebit || bv.totalCredit || 0);
        if (fallbackAmount > 0) {
          const key = `${bv.date}_${bv.voucherNo || bv.voucherNumber}_${fallbackAmount}`;
          if (!seenVoucherKeys.has(key)) {
            seenVoucherKeys.add(key);
            combinedEntries.push({
              id: bv.id || `batch-${key}`,
              date: bv.date || b.importedAt?.slice(0, 10) || new Date().toISOString().slice(0, 10),
              voucherNumber: bv.voucherNo || bv.voucherNumber || 'TALLY-IMP',
              voucherNo: bv.voucherNo || bv.voucherNumber,
              voucherType: (bv.voucherType as any) || 'Payment',
              debitAccount: bv.debitAccount || bv.particulars || 'Operational Expense',
              creditAccount: bv.creditAccount || bv.bankAccount || 'Bank Account',
              accountHead: bv.accountHead || bv.debitAccount,
              particulars: bv.particulars || bv.narration || '',
              paymentMode: 'Bank',
              amount: fallbackAmount,
              sourceType: 'voucher',
              branchId: b.branchId || branchId,
            });
          }
        }
      }
    });
  });

  // Also ingest bank payments from Journal Vouchers
  journalVouchers.forEach(jv => {
    const entries = Array.isArray(jv.entries) ? jv.entries : [];
    const bankCredits = entries.filter(e => Number(e.credit || 0) > 0);
    const expenseDebits = entries.filter(e => Number(e.debit || 0) > 0);
    if (bankCredits.length > 0 && expenseDebits.length > 0) {
      const bankNames = bankCredits.map(b => b.accountName).join(', ');
      expenseDebits.forEach((ed, idx) => {
        const key = `${jv.date}_${jv.voucherNumber}_${ed.accountName}_${ed.debit}`;
        if (!seenVoucherKeys.has(key)) {
          seenVoucherKeys.add(key);
          combinedEntries.push({
            id: `jv-${jv.id}-${ed.id || idx}`,
            date: jv.date,
            voucherNumber: jv.voucherNumber,
            voucherType: 'Payment',
            debitAccount: ed.accountName || '',
            creditAccount: bankNames || 'Bank Account',
            accountHead: ed.accountName,
            particulars: ed.particulars || jv.narration || '',
            paymentMode: 'Bank',
            amount: Number(ed.debit) || 0,
            sourceType: 'voucher',
            branchId: jv.branchId || branchId,
          });
        }
      });
    }
  });

  // Also ingest unified financial transactions
  unifiedTxns.forEach(tx => {
    const key = `${tx.transactionDate}_${tx.transactionId}_${tx.amount}`;
    if (!seenVoucherKeys.has(key)) {
      seenVoucherKeys.add(key);
      combinedEntries.push({
        id: `utx-${tx.transactionId}`,
        date: tx.transactionDate,
        voucherNumber: tx.referenceNumber || tx.transactionId,
        voucherType: 'Payment',
        debitAccount: tx.debitAccountName || '',
        creditAccount: tx.creditAccountName || '',
        accountHead: tx.debitAccountName || '',
        particulars: tx.narration || '',
        paymentMode: 'Bank',
        amount: Number(tx.amount) || 0,
        sourceType: 'voucher',
        branchId: tx.branchId || branchId,
      });
    }
  });

  // Determine active bank accounts
  let bankAccounts: AccountHead[] = [];
  if (selectedBankAccountIds && selectedBankAccountIds.length > 0) {
    bankAccounts = allAccounts.filter(a => selectedBankAccountIds.includes(a.id));
  } else if (lastSync?.selectedBankIds && lastSync.selectedBankIds.length > 0) {
    bankAccounts = allAccounts.filter(a => lastSync.selectedBankIds.includes(a.id));
  }
  
  // If no bank accounts selected yet, default to all operational bank & cash accounts
  const bankKeywords = /\b(bank|sbi|pnb|psb|hdfc|icici|axis|canara|kotak|bob|state bank|punjab & sind|punjab and sind|cooperative|cash)\b/i;
  if (bankAccounts.length === 0) {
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

  combinedEntries.forEach(entry => {
    // Check if this entry involves a selected bank account (credit side for payments/disbursements)
    const normCredit = normalizeName(entry.creditAccount || '');
    const isKnownBank = bankNamesNorm.some(b => normCredit.includes(b) || b.includes(normCredit));
    const isBankKeyword = bankKeywords.test(entry.creditAccount || '') || bankKeywords.test(entry.accountHead || '');
    const isBankDisbursement = isKnownBank || isBankKeyword;
    const isDirectExpense = entry.voucherType === 'Payment' || 
                            entry.paymentMode === 'Bank' || 
                            entry.paymentMode === 'Cheque' || 
                            entry.paymentMode === 'Online';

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
        mappings,
        [entry.accountHead, entry.creditAccount].filter(Boolean) as string[]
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
          tallyLedgerName: entry.debitAccount || entry.accountHead || 'Tally Ledger',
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
        mappings,
        [entry.accountHead, entry.creditAccount].filter(Boolean) as string[]
      );
      if (isMatched) {
        fiscalUtilized += Number(entry.amount || 0);
      }
    });

    const aggregate: BudgetHeadTallyAggregates = {
      budgetHeadName: head.name,
      budgetHeadId: head.id,
      tallyExpenseForPeriod: periodExpense,
      tallyUtilizedForFiscalYear: fiscalUtilized,
      disbursementTransactions: periodTransactions,
    };

    // Index by multiple keys for guaranteed lookup
    headAggregates.set(head.name, aggregate);
    headAggregates.set(head.name.trim().toLowerCase(), aggregate);
    headAggregates.set(normalizeName(head.name), aggregate);
    if (head.id) headAggregates.set(head.id, aggregate);
  });

  return {
    hasTallyData: combinedEntries.length > 0 || batches.length > 0,
    activeBatchCount: batches.length,
    selectedBanksCount: selectedBankNames.length,
    selectedBankNames,
    lastSyncTimestamp: lastSync?.syncTimestamp,
    headAggregates,
  };
}
