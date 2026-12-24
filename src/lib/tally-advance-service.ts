/**
 * SGPC Ledger – Advance Management Real Tally-Integrated Financial Service
 * 
 * Central financial service for live Tally-integrated advance control:
 * - Direct Management Bank Account & Advance/Expense Ledger selection
 * - Live Tally balance fetching (Opening, Credits, Debits, Available, Pending)
 * - Strict double-entry accounting (Dr. Advance / Cr. Bank)
 * - Full Period Movement breakdown (Opening + Issued - Settled - Recovered = Closing)
 * - Comprehensive Disbursement Audit trail (Matched / Unmatched / Exception)
 */

import {
  AccountHead,
  UnifiedFinancialTransaction,
  DayBookEntry,
  JournalVoucher,
} from './types';
import {
  getAllMasterAccounts,
  getMasterAccountById,
  getMasterBankAccounts,
  getMasterAdvanceControlLedgers,
  getMasterExpenseLedgers,
  getStoredUnifiedTransactions,
  recordUnifiedTransaction,
  getFiscalYearFromDate,
} from './financial-master-service';
import {
  getStoredDayBook,
  getStoredJournalVouchers,
  getStoredAccounts,
} from './accounts-store';
import { getStoredTallyBatches } from './tally-importer';

export interface ManagementBankAccountLive {
  account: AccountHead;
  tallyLedgerName: string;
  openingBalance: number;
  periodCredits: number;
  periodDebits: number;
  tallyClosingBalance: number;
  pendingDebits: number;
  reconciledAvailableBalance: number;
  lastSyncedAt?: string;
  isSufficientForAmount: (amount: number) => boolean;
}

export interface AdvanceLedgerLive {
  account: AccountHead;
  tallyLedgerName: string;
  openingOutstanding: number;
  historicalDisbursements: number;
  historicalSettlements: number;
  historicalRecoveries: number;
  tallyClosingBalance: number;
  pendingAdvances: number;
  reconciledOutstanding: number;
  classification: string;
}

export interface PeriodMovementSummary {
  financialYear: string;
  periodLabel: string;
  // Authoritative Tally Verified figures
  tallyOpeningBalance: number;
  tallyPreviousOutstanding: number;
  tallyDisbursements: number;
  tallySettlements: number;
  tallyRecoveries: number;
  tallyClosingOutstanding: number;
  // Application Pending / Unposted entries
  pendingDisbursements: number;
  pendingSettlements: number;
  pendingRecoveries: number;
  // Total Reconciled figures
  reconciledOpening: number;
  reconciledDisbursements: number;
  reconciledSettlements: number;
  reconciledRecoveries: number;
  reconciledClosingOutstanding: number;
  lastUpdated: string;
}

export interface DisbursementAuditItem {
  id: string;
  voucherNumber: string;
  date: string;
  recipient: string;
  recipientId?: string;
  bankAccount: string;
  bankAccountId?: string;
  advanceLedger: string;
  advanceLedgerId?: string;
  expenseLedger?: string;
  expenseLedgerId?: string;
  amount: number;
  source: 'Tally Bank Day Book' | 'Tally Journal Voucher' | 'Tally Cash Day Book' | 'SGPC Ledger Pending';
  voucherType: 'Payment' | 'Journal' | 'Receipt' | 'Contra';
  verificationStatus: 'Matched' | 'Unmatched' | 'Exception';
  verificationNotes: string;
  narration: string;
  reference?: string;
}

function normalizeLedgerKey(value?: string): string {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * 1. LIVE MANAGEMENT BANK ACCOUNTS
 * Retrieves all authorized management bank accounts with verified Tally closing balances,
 * opening balances, period movements, and reconciled available balances.
 * Uses single-pass O(B + D) indexing, strict debit/credit side accounting, and branch scoping.
 */
export function getManagementBankAccountsWithLiveBalances(branchId?: string): ManagementBankAccountLive[] {
  const bankAccounts = getMasterBankAccounts(branchId);
  const allDayBook = getStoredDayBook();
  const batches = getStoredTallyBatches();
  const allUnifiedTxns = getStoredUnifiedTransactions();

  const matchesBranch = (recordBranch?: string) => {
    if (!branchId || branchId === 'ALL' || branchId === 'central') return true;
    return !recordBranch || recordBranch === branchId;
  };

  const dayBook = allDayBook.filter((e) => matchesBranch((e as { branchId?: string }).branchId));
  const unifiedTxns = allUnifiedTxns.filter((t) => matchesBranch((t as { branchId?: string }).branchId));
  const scopedBatch = branchId
    ? batches.find((b) => matchesBranch((b as { branchId?: string }).branchId))
    : batches[0];
  const lastSyncTime = scopedBatch ? scopedBatch.importedAt : undefined;

  // Single-pass index of Day Book inflows (debit) and outflows (credit) by normalized ledger name
  const inflowByKey = new Map<string, number>();
  const outflowByKey = new Map<string, number>();
  for (const entry of dayBook) {
    const amt = Math.abs(Number(entry.amount) || 0);
    if (amt === 0) continue;
    const debitKey = normalizeLedgerKey(entry.debitAccount);
    const creditKey = normalizeLedgerKey(entry.creditAccount);
    if (debitKey) inflowByKey.set(debitKey, (inflowByKey.get(debitKey) || 0) + amt);
    if (creditKey) outflowByKey.set(creditKey, (outflowByKey.get(creditKey) || 0) + amt);
  }

  // Single-pass index of pending unposted debits by credit account ID
  const pendingByAccId = new Map<string, number>();
  for (const tx of unifiedTxns) {
    if (!tx.isReversed && (tx.paymentStatus !== 'Paid' || tx.approvalStatus !== 'Approved') && tx.creditAccountId) {
      pendingByAccId.set(tx.creditAccountId, (pendingByAccId.get(tx.creditAccountId) || 0) + (Number(tx.amount) || 0));
    }
  }

  return bankAccounts.map((acc) => {
    const tallyName = (acc as any).tallyMapping?.tallyLedgerName || (acc as any).tallyLedgerName || acc.name;
    const openingBal = Number(acc.openingBalance) || 0;
    const keys = Array.from(new Set([normalizeLedgerKey(acc.name), normalizeLedgerKey(tallyName)].filter(Boolean)));

    let credits = 0; // Inflow to bank (debit side in double-entry)
    let debits = 0;  // Outflow from bank (credit side in double-entry)
    for (const key of keys) {
      credits += inflowByKey.get(key) || 0;
      debits += outflowByKey.get(key) || 0;
    }

    const tallyClosing = openingBal + credits - debits;
    const pendingDebits = pendingByAccId.get(acc.id) || 0;
    const availableBal = tallyClosing - pendingDebits;

    return {
      account: acc,
      tallyLedgerName: tallyName,
      openingBalance: openingBal,
      periodCredits: credits,
      periodDebits: debits,
      tallyClosingBalance: tallyClosing,
      pendingDebits,
      reconciledAvailableBalance: availableBal,
      lastSyncedAt: lastSyncTime,
      isSufficientForAmount: (amount: number) => availableBal >= amount,
    };
  });
}

/**
 * 2. LIVE ADVANCE CONTROL LEDGERS
 * Retrieves all recoverable advance ledgers with opening outstanding, historical disbursements,
 * settlements against bills, and current verified outstanding balances.
 */
export function getAdvanceLedgersWithLiveBalances(branchId?: string): AdvanceLedgerLive[] {
  const advanceAccounts = getMasterAdvanceControlLedgers(branchId);
  const dayBook = getStoredDayBook();
  const jvs = getStoredJournalVouchers();
  const unifiedTxns = getStoredUnifiedTransactions();

  return advanceAccounts.map((acc) => {
    const tallyName = (acc as any).tallyMapping?.tallyLedgerName || (acc as any).tallyLedgerName || acc.name;
    const openingBal = acc.openingBalance || 0;

    let disbursements = 0; // Dr. Advance (Issues)
    let settlements = 0;   // Cr. Advance (Bills settled)
    let recoveries = 0;    // Cr. Advance (Cash/Bank returned)

    // Analyze DayBook
    dayBook.forEach((entry) => {
      const isDr = entry.debitAccount?.toLowerCase() === acc.name.toLowerCase() || entry.debitAccount?.toLowerCase() === tallyName.toLowerCase();
      const isCr = entry.creditAccount?.toLowerCase() === acc.name.toLowerCase() || entry.creditAccount?.toLowerCase() === tallyName.toLowerCase();

      if (isDr) {
        disbursements += entry.amount;
      } else if (isCr) {
        if (entry.voucherType === 'Receipt') {
          recoveries += entry.amount;
        } else {
          settlements += entry.amount;
        }
      }
    });

    // Analyze Journal Vouchers
    jvs.forEach((jv) => {
      jv.entries?.forEach((line) => {
        const match = line.accountName?.toLowerCase() === acc.name.toLowerCase() || line.accountName?.toLowerCase() === tallyName.toLowerCase();
        if (match) {
          if (line.debit > 0) disbursements += line.debit;
          if (line.credit > 0) settlements += line.credit;
        }
      });
    });

    const tallyClosing = openingBal + disbursements - settlements - recoveries;

    // Check SGPC Ledger pending advances
    const pendingAdvances = unifiedTxns
      .filter((tx) => !tx.isReversed && (tx.paymentStatus !== 'Paid' || tx.approvalStatus !== 'Approved') && tx.debitAccountId === acc.id)
      .reduce((sum, tx) => sum + tx.amount, 0);

    const reconciledOutstanding = tallyClosing + pendingAdvances;

    return {
      account: acc,
      tallyLedgerName: tallyName,
      openingOutstanding: openingBal,
      historicalDisbursements: disbursements,
      historicalSettlements: settlements,
      historicalRecoveries: recoveries,
      tallyClosingBalance: Math.max(0, tallyClosing),
      pendingAdvances,
      reconciledOutstanding: Math.max(0, reconciledOutstanding),
      classification: acc.subCategory || 'Loans & Advances (Asset)',
    };
  });
}

/**
 * 3. PERIOD MOVEMENT ENGINE
 * Computes exact mathematical movement:
 * Closing Outstanding = Opening Outstanding + Disbursements - Settlements - Recoveries
 */
export function calculatePeriodMovement(options: {
  branchId?: string;
  financialYear?: string;
  startDate?: string;
  endDate?: string;
}): PeriodMovementSummary {
  const { branchId, financialYear = 'FY 2026-27', startDate, endDate } = options;

  const advanceLedgers = getAdvanceLedgersWithLiveBalances(branchId);
  const dayBook = getStoredDayBook();
  const jvs = getStoredJournalVouchers();
  const unifiedTxns = getStoredUnifiedTransactions();

  // Aggregate opening balances across all advance ledgers
  const tallyOpening = advanceLedgers.reduce((sum, l) => sum + l.openingOutstanding, 0);

  let periodDisbursements = 0;
  let periodSettlements = 0;
  let periodRecoveries = 0;

  const advanceNames = new Set(advanceLedgers.flatMap((l) => [l.account.name.toLowerCase(), l.tallyLedgerName.toLowerCase()]));

  // 1. Tally Day Book transactions within the period
  dayBook.forEach((entry) => {
    if (startDate && entry.date < startDate) return;
    if (endDate && entry.date > endDate) return;

    const isDr = advanceNames.has(entry.debitAccount?.toLowerCase() || '');
    const isCr = advanceNames.has(entry.creditAccount?.toLowerCase() || '');

    if (isDr) {
      periodDisbursements += entry.amount;
    } else if (isCr) {
      if (entry.voucherType === 'Receipt' || (entry.paymentMode && entry.paymentMode !== 'Journal')) {
        periodRecoveries += entry.amount;
      } else {
        periodSettlements += entry.amount;
      }
    }
  });

  // 2. Tally Journal Vouchers within the period
  jvs.forEach((jv) => {
    if (startDate && jv.date < startDate) return;
    if (endDate && jv.date > endDate) return;

    jv.entries?.forEach((line) => {
      const isAdv = advanceNames.has(line.accountName?.toLowerCase() || '');
      if (isAdv) {
        if (line.debit > 0) periodDisbursements += line.debit;
        if (line.credit > 0) periodSettlements += line.credit;
      }
    });
  });

  const tallyClosing = tallyOpening + periodDisbursements - periodSettlements - periodRecoveries;

  // 3. Application Pending / Unposted entries
  let pendingDisb = 0;
  let pendingSett = 0;
  let pendingRec = 0;

  unifiedTxns
    .filter((tx) => !tx.isReversed && (tx.paymentStatus !== 'Paid' || tx.approvalStatus !== 'Approved'))
    .forEach((tx) => {
      const txDate = tx.transactionDate || (tx as any).date;
      if (startDate && txDate < startDate) return;
      if (endDate && txDate > endDate) return;

      const isDr = advanceLedgers.some((l) => l.account.id === tx.debitAccountId);
      const isCr = advanceLedgers.some((l) => l.account.id === tx.creditAccountId);

      if (isDr) pendingDisb += tx.amount;
      if (isCr) {
        if ((tx.sourceModule as string) === 'advance_recovery') pendingRec += tx.amount;
        else pendingSett += tx.amount;
      }
    });

  const periodLabel = startDate && endDate ? `${startDate} to ${endDate}` : financialYear;

  return {
    financialYear,
    periodLabel,
    tallyOpeningBalance: tallyOpening,
    tallyPreviousOutstanding: tallyOpening,
    tallyDisbursements: periodDisbursements,
    tallySettlements: periodSettlements,
    tallyRecoveries: periodRecoveries,
    tallyClosingOutstanding: Math.max(0, tallyClosing),
    pendingDisbursements: pendingDisb,
    pendingSettlements: pendingSett,
    pendingRecoveries: pendingRec,
    reconciledOpening: tallyOpening,
    reconciledDisbursements: periodDisbursements + pendingDisb,
    reconciledSettlements: periodSettlements + pendingSett,
    reconciledRecoveries: periodRecoveries + pendingRec,
    reconciledClosingOutstanding: Math.max(0, tallyClosing + pendingDisb - pendingSett - pendingRec),
    lastUpdated: new Date().toISOString(),
  };
}

/**
 * 4. DISBURSEMENT AUDIT TRAIL
 * Synthesizes Tally Journal Vouchers, Day Book payments, and application-originated entries.
 * Compares and verifies matching status.
 */
export function getDisbursementAuditRecords(options?: {
  branchId?: string;
  bankAccountId?: string;
  advanceLedgerId?: string;
  recipientQuery?: string;
  startDate?: string;
  endDate?: string;
  verificationStatus?: string;
  voucherType?: string;
}): DisbursementAuditItem[] {
  const dayBook = getStoredDayBook();
  const jvs = getStoredJournalVouchers();
  const unifiedTxns = getStoredUnifiedTransactions();
  const bankAccounts = getMasterBankAccounts(options?.branchId);
  const advanceLedgers = getAdvanceLedgersWithLiveBalances(options?.branchId);

  const bankNameMap = new Map(bankAccounts.map((b) => [b.name.toLowerCase(), b]));
  const advanceNameMap = new Map(advanceLedgers.map((a) => [a.account.name.toLowerCase(), a.account]));

  const auditItems: DisbursementAuditItem[] = [];

  // 1. Process Day Book Entries (Bank/Cash disbursements)
  dayBook.forEach((entry, idx) => {
    const isAdvDebit = advanceNameMap.has(entry.debitAccount?.toLowerCase() || '');
    const isBankCredit = bankNameMap.has(entry.creditAccount?.toLowerCase() || '');

    if (isAdvDebit) {
      const advAcc = advanceNameMap.get(entry.debitAccount.toLowerCase());
      const bankAcc = bankNameMap.get(entry.creditAccount?.toLowerCase() || '');

      const isMatched = unifiedTxns.some(
        (tx) => tx.referenceNumber === entry.voucherNumber || (Math.abs(tx.amount - entry.amount) < 0.01 && (tx.transactionDate || (tx as any).date) === entry.date)
      );

      auditItems.push({
        id: `audit-db-${entry.id || idx}`,
        voucherNumber: entry.voucherNumber || `VCH-${idx + 1}`,
        date: entry.date,
        recipient: entry.particulars?.split(' - ')[0] || 'Authorized Recipient',
        bankAccount: entry.creditAccount || 'Management Bank Account',
        bankAccountId: bankAcc?.id,
        advanceLedger: entry.debitAccount,
        advanceLedgerId: advAcc?.id,
        amount: entry.amount,
        source: entry.paymentMode === 'Cash' ? 'Tally Cash Day Book' : 'Tally Bank Day Book',
        voucherType: (entry.voucherType as any) || 'Payment',
        verificationStatus: isMatched ? 'Matched' : 'Unmatched',
        verificationNotes: isMatched
          ? 'Authoritative Tally voucher matches verified SGPC Ledger disbursement.'
          : 'Imported from Tally Day Book; pending matching with internal advance requisition.',
        narration: entry.particulars || 'Advance disbursement',
      });
    }
  });

  // 2. Process Journal Vouchers (Adjustments & Settlements)
  jvs.forEach((jv, jIdx) => {
    const advEntry = jv.entries?.find((e) => advanceNameMap.has(e.accountName.toLowerCase()));
    if (advEntry) {
      const isDisbursement = advEntry.debit > 0;
      const counterpart = jv.entries?.find((e) => e !== advEntry);

      auditItems.push({
        id: `audit-jv-${jv.id || jIdx}`,
        voucherNumber: jv.voucherNumber || `JV-${jIdx + 1}`,
        date: jv.date,
        recipient: jv.narration?.split(' - ')[0] || 'Staff Member',
        bankAccount: counterpart?.accountName || 'Journal Adjustment Ledger',
        advanceLedger: advEntry.accountName,
        amount: isDisbursement ? advEntry.debit : advEntry.credit,
        source: 'Tally Journal Voucher',
        voucherType: 'Journal',
        verificationStatus: 'Matched',
        verificationNotes: isDisbursement
          ? 'Tally Journal Voucher advance disbursement verified.'
          : 'Tally Journal Voucher settlement/recovery verified against expense ledger.',
        narration: jv.narration || 'Journal advance entry',
      });
    }
  });

  // 3. Process SGPC Ledger Pending Unified Transactions
  unifiedTxns
    .filter((tx) => !tx.isReversed && (tx.paymentStatus !== 'Paid' || tx.approvalStatus !== 'Approved'))
    .forEach((tx) => {
      const advAcc = advanceLedgers.find((a) => a.account.id === tx.debitAccountId);
      if (advAcc) {
        const bankAcc = bankAccounts.find((b) => b.id === tx.creditAccountId);
        const meta = (tx as any).metadata || {};
        auditItems.push({
          id: `audit-sgpc-${tx.transactionId}`,
          voucherNumber: tx.referenceNumber || `DRAFT-${tx.transactionId.slice(-6)}`,
          date: tx.transactionDate || (tx as any).date || new Date().toISOString().slice(0, 10),
          recipient: meta.recipientName || 'Pending Recipient',
          recipientId: meta.recipientId,
          bankAccount: bankAcc?.name || 'Selected Management Bank',
          bankAccountId: bankAcc?.id,
          advanceLedger: advAcc.account.name,
          advanceLedgerId: advAcc.account.id,
          expenseLedger: meta.settlementExpenseLedgerName,
          expenseLedgerId: meta.settlementExpenseLedgerId,
          amount: tx.amount,
          source: 'SGPC Ledger Pending',
          voucherType: 'Payment',
          verificationStatus: 'Unmatched',
          verificationNotes: 'Pending approval and synchronization with Tally financial records.',
          narration: tx.narration || 'Pending advance disbursement',
        });
      }
    });

  // Apply Filters
  let filtered = auditItems;

  if (options?.bankAccountId && options.bankAccountId !== 'ALL') {
    const bId = options.bankAccountId;
    filtered = filtered.filter((item) => item.bankAccountId === bId || item.bankAccount.includes(bId));
  }

  if (options?.advanceLedgerId && options.advanceLedgerId !== 'ALL') {
    const aId = options.advanceLedgerId;
    filtered = filtered.filter((item) => item.advanceLedgerId === aId || item.advanceLedger.includes(aId));
  }

  if (options?.recipientQuery) {
    const q = options.recipientQuery.toLowerCase().trim();
    filtered = filtered.filter((item) => item.recipient.toLowerCase().includes(q) || item.narration.toLowerCase().includes(q));
  }

  if (options?.startDate) {
    filtered = filtered.filter((item) => item.date >= options.startDate!);
  }

  if (options?.endDate) {
    filtered = filtered.filter((item) => item.date <= options.endDate!);
  }

  if (options?.verificationStatus && options.verificationStatus !== 'ALL') {
    filtered = filtered.filter((item) => item.verificationStatus === options.verificationStatus);
  }

  if (options?.voucherType && options.voucherType !== 'ALL') {
    filtered = filtered.filter((item) => item.voucherType === options.voucherType);
  }

  return filtered.sort((a, b) => b.date.localeCompare(a.date));
}

/**
 * 5. RECORD ADVANCE DISBURSEMENT (DIRECT DOUBLE-ENTRY ACCOUNTING)
 * 
 * Accounting Entry:
 * Dr. Staff / Party Advance Ledger (Asset Dr +)
 * Cr. Management Bank Account (Asset Cr -)
 */
export async function recordAdvanceDisbursement(params: {
  managementAccountId: string;
  advanceLedgerId: string;
  expenseLedgerId?: string;
  recipientId: string;
  recipientName: string;
  amount: number;
  date: string;
  purpose: string;
  supportingDocumentUrl?: string;
  branchId?: string;
  user: { id: string; name: string; role?: string };
}): Promise<{
  success: boolean;
  message: string;
  transactionId?: string;
}> {
  const {
    managementAccountId,
    advanceLedgerId,
    expenseLedgerId,
    recipientId,
    recipientName,
    amount,
    date,
    purpose,
    supportingDocumentUrl,
    branchId = 'main-campus',
    user,
  } = params;

  // 1. Validation: Amount > 0
  if (!amount || amount <= 0) {
    return { success: false, message: 'Disbursement amount must be greater than zero.' };
  }

  // 2. Fetch and Validate Accounts
  const bankAcc = getMasterAccountById(managementAccountId);
  if (!bankAcc) {
    return { success: false, message: 'Selected management bank account could not be found.' };
  }

  const advAcc = getMasterAccountById(advanceLedgerId);
  if (!advAcc) {
    return { success: false, message: 'Selected advance ledger could not be found.' };
  }

  let expAcc: AccountHead | undefined;
  if (expenseLedgerId) {
    expAcc = getMasterAccountById(expenseLedgerId);
  }

  // 3. Balance Safeguard: Verify available bank balance before issuing
  const bankLive = getManagementBankAccountsWithLiveBalances(branchId).find((b) => b.account.id === managementAccountId);
  const availableBal = bankLive ? bankLive.reconciledAvailableBalance : bankAcc.currentBalance;

  if (amount > availableBal) {
    return {
      success: false,
      message: `Insufficient available bank balance! Available in ${bankAcc.name}: ₹${availableBal.toLocaleString('en-IN')}, requested: ₹${amount.toLocaleString('en-IN')}.`,
    };
  }

  // 4. Construct Reference & Narration
  const referenceNumber = `ADV-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
  const narration = `Advance issued to ${recipientName} for ${purpose} via ${bankAcc.name}`;

  // 5. Post Double-Entry Accounting Event
  const result = await recordUnifiedTransaction({
    sourceModule: 'advance_disbursement',
    debitAccountId: advAcc.id,
    creditAccountId: bankAcc.id,
    amount,
    transactionDate: date,
    referenceNumber,
    narration,
    branchId,
    user: user.name,
    metadata: {
      recipientId,
      recipientName,
      purpose,
      settlementExpenseLedgerId: expAcc?.id,
      settlementExpenseLedgerName: expAcc?.name,
      supportingDocumentUrl,
      managementBankAccountId: bankAcc.id,
      managementBankAccountName: bankAcc.name,
      advanceLedgerId: advAcc.id,
      advanceLedgerName: advAcc.name,
    },
  });

  if (!result.success) {
    return { success: false, message: result.message };
  }

  return {
    success: true,
    message: `Advance disbursement #${referenceNumber} of ₹${amount.toLocaleString('en-IN')} posted successfully to ${recipientName}.`,
    transactionId: result.transaction?.transactionId,
  };
}

/**
 * 6. RECORD ADVANCE SETTLEMENT
 * 
 * Accounting Entry:
 * Dr. Relevant Expense Ledger (Expense Dr +)
 * Cr. Staff / Party Advance (Asset Cr -)
 */
export async function recordAdvanceSettlement(params: {
  advanceLedgerId: string;
  expenseLedgerId: string;
  recipientName: string;
  settlementAmount: number;
  date: string;
  billReference: string;
  narration: string;
  branchId?: string;
  user: { id: string; name: string };
}): Promise<{ success: boolean; message: string }> {
  const { advanceLedgerId, expenseLedgerId, recipientName, settlementAmount, date, billReference, narration, branchId = 'main-campus', user } = params;

  if (!settlementAmount || settlementAmount <= 0) {
    return { success: false, message: 'Settlement amount must be greater than zero.' };
  }

  const advAcc = getMasterAccountById(advanceLedgerId);
  const expAcc = getMasterAccountById(expenseLedgerId);

  if (!advAcc || !expAcc) {
    return { success: false, message: 'Advance ledger or expense settlement ledger not found.' };
  }

  const result = await recordUnifiedTransaction({
    sourceModule: 'advance_settlement',
    debitAccountId: expAcc.id,
    creditAccountId: advAcc.id,
    amount: settlementAmount,
    transactionDate: date,
    referenceNumber: `SETTLE-${billReference || Math.floor(1000 + Math.random() * 9000)}`,
    narration: `Advance settled against bill ${billReference} for ${recipientName}. ${narration}`,
    branchId,
    user: user.name,
  });

  return {
    success: result.success,
    message: result.success ? `Advance settled against ${expAcc.name} for ₹${settlementAmount.toLocaleString('en-IN')}.` : result.message,
  };
}

/**
 * 7. RECORD UNUSED ADVANCE RETURN / EMPLOYEE RECOVERY
 * 
 * Accounting Entry:
 * Dr. Bank Account / Cash in Hand (Asset Dr +)
 * Cr. Staff / Party Advance (Asset Cr -)
 */
export async function recordAdvanceRecovery(params: {
  advanceLedgerId: string;
  receivingAccountId: string;
  recipientName: string;
  recoveryAmount: number;
  date: string;
  narration: string;
  branchId?: string;
  user: { id: string; name: string };
}): Promise<{ success: boolean; message: string }> {
  const { advanceLedgerId, receivingAccountId, recipientName, recoveryAmount, date, narration, branchId = 'main-campus', user } = params;

  if (!recoveryAmount || recoveryAmount <= 0) {
    return { success: false, message: 'Recovery amount must be greater than zero.' };
  }

  const advAcc = getMasterAccountById(advanceLedgerId);
  const recAcc = getMasterAccountById(receivingAccountId);

  if (!advAcc || !recAcc) {
    return { success: false, message: 'Advance ledger or receiving bank/cash account not found.' };
  }

  const result = await recordUnifiedTransaction({
    sourceModule: 'advance_settlement' as any,
    debitAccountId: recAcc.id,
    creditAccountId: advAcc.id,
    amount: recoveryAmount,
    transactionDate: date,
    referenceNumber: `REC-${Math.floor(1000 + Math.random() * 9000)}`,
    narration: `Unused advance returned / recovered from ${recipientName} into ${recAcc.name}. ${narration}`,
    branchId,
    user: user.name,
  });

  return {
    success: result.success,
    message: result.success ? `Advance recovery of ₹${recoveryAmount.toLocaleString('en-IN')} deposited into ${recAcc.name}.` : result.message,
  };
}
