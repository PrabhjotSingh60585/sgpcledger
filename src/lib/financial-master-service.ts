/**
 * SGPC Ledger – Financial Master Service
 * Central Authority for Account Master, Transaction Engine & Module Integration.
 * 
 * Rules enforced:
 * 1. ONE ACCOUNT MASTER: All financial modules retrieve accounts from this master.
 * 2. ACCOUNT STATUS: Inactive or Locked accounts strictly reject new financial entries.
 * 3. ONE TRANSACTION IDENTITY: Every financial transaction has a unique permanent ID and audit history.
 * 4. TALLY SOURCE OF TRUTH: Authoritative reconciliation without overwriting genuine records.
 * 5. IMMUTABLE AUDIT TRAIL: Reversals create explicit offset entries; originals are never deleted.
 */

import {
  AccountHead,
  AccountGroup,
  UnifiedFinancialTransaction,
  BankDetail,
  DayBookEntry,
  JournalVoucher,
} from './types';
import {
  getStoredAccounts,
  saveStoredAccounts,
  getStoredDayBook,
  saveStoredDayBook,
  getStoredJournalVouchers,
  saveStoredJournalVouchers,
} from './accounts-store';
import { getStoredTallyBatches, TallyImportBatch } from './tally-importer';

export const UNIFIED_TRANSACTIONS_STORAGE_KEY = 'sgpc_unified_financial_transactions_v1';

/**
 * Normalizes financial year from a YYYY-MM-DD date string.
 * Indian FY: April 1 - March 31
 */
export function getFiscalYearFromDate(dateStr: string): string {
  if (!dateStr) return 'FY 2026-27';
  const parts = dateStr.slice(0, 10).split('-');
  const year = Number(parts[0]) || 2026;
  const month = Number(parts[1]) || 4;
  const startYear = month >= 4 ? year : year - 1;
  return `FY ${startYear}-${String(startYear + 1).slice(-2)}`;
}

/**
 * Retrieve all Unified Financial Transactions from storage.
 */
export function getStoredUnifiedTransactions(): UnifiedFinancialTransaction[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(UNIFIED_TRANSACTIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('Failed to read unified financial transactions:', err);
    return [];
  }
}

/**
 * Persist Unified Financial Transactions.
 */
export function saveStoredUnifiedTransactions(transactions: UnifiedFinancialTransaction[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(UNIFIED_TRANSACTIONS_STORAGE_KEY, JSON.stringify(transactions));
    window.dispatchEvent(new CustomEvent('sgpc:transactions-updated'));
  } catch (err) {
    console.error('Failed to save unified financial transactions:', err);
  }
}

// =========================================================================
// 1. CENTRAL ACCOUNT MANAGEMENT (THE SINGLE MASTER SOURCE)
// =========================================================================

/**
 * Get all accounts from the master registry with optional branch scoping.
 */
export function getAllMasterAccounts(branchId?: string): AccountHead[] {
  const accounts = getStoredAccounts();
  if (!branchId) return accounts;
  return accounts.filter((a) => !a.branchId || a.branchId === branchId || a.branchId === 'ALL');
}

/**
 * Get a specific master account by unique ID or code.
 */
export function getMasterAccountById(accountIdOrCode: string, branchId?: string): AccountHead | undefined {
  if (!accountIdOrCode) return undefined;
  const clean = accountIdOrCode.trim().toLowerCase();
  const accounts = getStoredAccounts();
  return accounts.find(
    (a) =>
      (a.id.toLowerCase() === clean || a.code.toLowerCase() === clean) &&
      (!branchId || !a.branchId || a.branchId === branchId || a.branchId === 'ALL')
  );
}

/**
 * Validate if an account is eligible to participate in a new transaction.
 * Blocks Inactive, Locked, or Disabled accounts, and enforces ledger-type restrictions
 * per business module to prevent automatic entries posting to unauthorized ledgers.
 */
export function validateAccountTransactionEligibility(
  accountIdOrCode: string,
  options?: {
    action?: 'debit' | 'credit';
    userRole?: string;
    amount?: number;
    sourceModule?: UnifiedFinancialTransaction['sourceModule'];
  }
): { allowed: boolean; reason?: string; account?: AccountHead } {
  const account = getMasterAccountById(accountIdOrCode);
  if (!account) {
    return {
      allowed: false,
      reason: `Account '${accountIdOrCode}' does not exist in master Account Management.`,
    };
  }

  // Account status check
  const isExplicitlyInactive = account.status === 'Inactive' || account.isActive === false;
  const isLocked = account.status === 'Locked';

  if (isExplicitlyInactive || isLocked) {
    const statusLabel = isLocked ? 'Locked' : 'Disabled / Inactive';
    return {
      allowed: false,
      reason: `Account '${account.name}' (${account.code}) is ${statusLabel}. New financial entries are strictly blocked.`,
      account,
    };
  }

  // Module-specific ledger posting restrictions (Control automatic entry posting)
  if (options?.sourceModule) {
    const mod = options.sourceModule;
    const cat = account.category;
    const subCat = (account.subCategory || '').toLowerCase();
    const grp = (account.accountGroup || '').toLowerCase();
    const accName = account.name.toLowerCase();

    // 1. Fee collection: Can only debit Cash/Bank and credit Fee/Student Income
    if (mod === 'fee_collection') {
      if (options.action === 'debit') {
        const isLiquid = cat === 'Asset' && (subCat.includes('bank') || subCat.includes('cash') || accName.includes('bank') || accName.includes('cash'));
        if (!isLiquid) {
          return {
            allowed: false,
            reason: `Fee collection can only debit liquid Asset ledgers (Cash/Bank). Account '${account.name}' is not authorized.`,
            account,
          };
        }
      } else if (options.action === 'credit') {
        const isIncome = cat === 'Income';
        if (!isIncome) {
          return {
            allowed: false,
            reason: `Fee collection can only credit Income ledgers. Account '${account.name}' (${cat}) is not authorized.`,
            account,
          };
        }
      }
    }

    // 2. Payroll disbursement: Can only debit Salary Payable (Liability) and credit Bank
    if (mod === 'payroll_disbursement') {
      if (options.action === 'debit') {
        const isSalaryLiability = cat === 'Liability' || subCat.includes('salary') || grp.includes('salary') || accName.includes('salary');
        if (!isSalaryLiability) {
          return {
            allowed: false,
            reason: `Payroll disbursement debit must be a Salary Liability ledger. Account '${account.name}' is not authorized.`,
            account,
          };
        }
      } else if (options.action === 'credit') {
        const isBankOrCash = cat === 'Asset' && (subCat.includes('bank') || accName.includes('bank') || subCat.includes('cash'));
        if (!isBankOrCash) {
          return {
            allowed: false,
            reason: `Payroll disbursement credit must be an authorized Bank Account. Account '${account.name}' is not authorized.`,
            account,
          };
        }
      }
    }

    // 3. Bill payment: Cannot post to fee income or donation accounts
    if (mod === 'bill_payment' || mod === 'purchase_payment') {
      if (cat === 'Income') {
        return {
          allowed: false,
          reason: `Bill or purchase payments cannot post to Income ledgers. Account '${account.name}' is blocked.`,
          account,
        };
      }
    }

    // 4. Advance disbursement: Must debit Advance Control Asset and credit Bank
    if (mod === 'advance_disbursement') {
      if (options.action === 'debit') {
        const isAdvanceControl = subCat.includes('advance') || grp.includes('advance') || accName.includes('advance') || accName.includes('imprest');
        if (!isAdvanceControl) {
          return {
            allowed: false,
            reason: `Advance disbursement must debit an authorized Advance Control ledger. Account '${account.name}' is not authorized.`,
            account,
          };
        }
      }
    }

    // 5. Grant disbursement: Credit must be an authorized Bank or Cash Account
    if (mod === 'grant_disbursement') {
      if (options.action === 'credit') {
        const isBankOrCash = cat === 'Asset' && (subCat.includes('bank') || accName.includes('bank') || subCat.includes('cash'));
        if (!isBankOrCash) {
          return {
            allowed: false,
            reason: `Grant disbursement credit must be an authorized Bank or Cash Account. Account '${account.name}' is not authorized.`,
            account,
          };
        }
      }
    }
  }

  // Transaction permissions check
  if (options?.action === 'debit' && account.transactionPermissions?.allowDebit === false) {
    return {
      allowed: false,
      reason: `Debit transactions are restricted on Account '${account.name}'.`,
      account,
    };
  }
  if (options?.action === 'credit' && account.transactionPermissions?.allowCredit === false) {
    return {
      allowed: false,
      reason: `Credit transactions are restricted on Account '${account.name}'.`,
      account,
    };
  }

  return { allowed: true, account };
}

/**
 * Update an account's status (Active, Inactive, Locked) with immutable audit history.
 */
export function setAccountStatus(
  accountId: string,
  newStatus: 'Active' | 'Inactive' | 'Locked',
  user: string = 'System Admin',
  reason: string = 'Administrative status update'
): { success: boolean; account?: AccountHead; message: string } {
  const accounts = getStoredAccounts();
  const index = accounts.findIndex((a) => a.id === accountId || a.code === accountId);
  if (index === -1) {
    return { success: false, message: `Account ID '${accountId}' not found.` };
  }

  const current = accounts[index];
  const updated: AccountHead = {
    ...current,
    status: newStatus,
    isActive: newStatus === 'Active',
    auditHistory: [
      ...(current.auditHistory || []),
      {
        action: `STATUS_CHANGE_TO_${newStatus.toUpperCase()}`,
        timestamp: new Date().toISOString(),
        user,
        details: reason,
      },
    ],
  };

  accounts[index] = updated;
  saveStoredAccounts(accounts);

  return {
    success: true,
    account: updated,
    message: `Account '${updated.name}' status set to ${newStatus}.`,
  };
}

/**
 * Sync / Register a Bank Account into Account Management.
 * Enforces rule: "Add a bank account -> Available in all authorized slides"
 */
export function syncBankAccountToMaster(
  bank: Partial<BankDetail>,
  user: string = 'Finance Officer'
): AccountHead {
  const accounts = getStoredAccounts();
  const bankAccNum = String(bank.accountNumber || '').trim();
  const bankId = bank.id || `bank-${Date.now()}`;
  const existingIndex = accounts.findIndex(
    (a) =>
      a.bankDetailId === bankId ||
      (bankAccNum && a.bankAccountNumber === bankAccNum) ||
      (a.category === 'Asset' && a.subCategory === 'Bank Accounts' && a.id === bankId)
  );

  const cleanBankName = `${bank.bankName || 'Bank Account'} (${bank.accountHolderName || 'Management'} - ${bankAccNum.slice(-4)})`;
  const purpose = bank.accountPurpose || 'Management Account';

  if (existingIndex >= 0) {
    const existing = accounts[existingIndex];
    const updated: AccountHead = {
      ...existing,
      name: existing.name || cleanBankName,
      bankDetailId: bankId,
      bankName: bank.bankName || existing.bankName,
      bankAccountNumber: bankAccNum || existing.bankAccountNumber,
      ifscCode: bank.ifscCode || existing.ifscCode,
      accountPurpose: purpose,
      branchId: bank.branchId || existing.branchId,
      accountGroup: 'Bank Accounts',
      auditHistory: [
        ...(existing.auditHistory || []),
        {
          action: 'BANK_ACCOUNT_SYNC',
          timestamp: new Date().toISOString(),
          user,
          details: `Synchronized bank details (${bank.bankName} A/c ${bankAccNum})`,
        },
      ],
    };
    accounts[existingIndex] = updated;
    saveStoredAccounts(accounts);
    return updated;
  }

  // Create new Master Account for this bank
  const usedCodes = new Set(accounts.map((a) => a.code));
  let codeNum = 1045;
  while (usedCodes.has(String(codeNum))) codeNum++;

  const newAccount: AccountHead = {
    id: `acc-bank-${bankId}`,
    code: String(codeNum),
    name: cleanBankName,
    punjabiName: `${bank.bankName || 'ਬੈਂਕ ਖਾਤਾ'} (${purpose})`,
    category: 'Asset',
    subCategory: 'Bank Accounts',
    accountGroup: 'Bank Accounts',
    openingBalance: Number(bank.openingBalance) || 0,
    openingBalanceType: 'Dr',
    balanceType: 'Dr',
    currentBalance: Number(bank.openingBalance) || 0,
    description: `Authorized institutional bank account (${purpose})`,
    isActive: !bank.isLocked,
    status: bank.isLocked ? 'Locked' : 'Active',
    branchId: bank.branchId,
    createdAt: new Date().toISOString().slice(0, 10),
    bankDetailId: bankId,
    bankName: bank.bankName,
    bankAccountNumber: bankAccNum,
    ifscCode: bank.ifscCode,
    accountPurpose: purpose,
    auditHistory: [
      {
        action: 'CREATED_VIA_BANK_MANAGEMENT',
        timestamp: new Date().toISOString(),
        user,
        details: `Registered authorized bank account for ${purpose}`,
      },
    ],
  };

  accounts.push(newAccount);
  saveStoredAccounts(accounts);
  return newAccount;
}

// Categorized Selectors for Individual Slides
const INELIGIBLE_BANK_WORDS = /\b(interest|interst|intt|int\.|charges?|commission|tds|tax|loan|borrowing|overdraft|\bod\b|\bfd\b|fixed deposit|term deposit|recurring deposit|depreciation|audit fee|audit charges|salary|wages|bill|vendor|expense|expenses|income|incomes|revenue|surplus|deficit|provision|suspense)\b/i;

export function getMasterBankAccounts(branchId?: string, purpose?: string): AccountHead[] {
  const accounts = getAllMasterAccounts(branchId);
  return accounts.filter((a) => {
    const texts = [a.name, a.subCategory, a.accountGroup, a.description].filter(Boolean).map(s => String(s).trim());
    if (texts.some(t => INELIGIBLE_BANK_WORDS.test(t))) return false;
    if (a.category && a.category !== 'Asset') return false;

    const isBank =
      a.accountGroup === 'Bank Accounts' ||
      (a.category === 'Asset' && a.subCategory.toLowerCase().includes('bank')) ||
      Boolean(a.bankAccountNumber) ||
      /\b(bank|sbi|pnb|psb|hdfc|icici|axis|canara|kotak|bob|state bank|punjab & sind|punjab and sind|cooperative|current a\/c|savings? a\/c)\b/i.test(a.name);
    if (!isBank) return false;
    if (purpose && a.accountPurpose && a.accountPurpose !== purpose) return false;
    return true;
  });
}

export function getMasterCashAccounts(branchId?: string): AccountHead[] {
  const accounts = getAllMasterAccounts(branchId);
  return accounts.filter(
    (a) =>
      a.accountGroup === 'Cash & Financial Accounts' ||
      (a.category === 'Asset' &&
        (a.subCategory.toLowerCase().includes('cash') || a.name.toLowerCase().includes('cash')))
  );
}

export function getMasterIncomeLedgers(branchId?: string): AccountHead[] {
  const accounts = getAllMasterAccounts(branchId);
  return accounts.filter((a) => a.category === 'Income');
}

export function getMasterExpenseLedgers(branchId?: string): AccountHead[] {
  const accounts = getAllMasterAccounts(branchId);
  return accounts.filter((a) => a.category === 'Expense');
}

export function getMasterAdvanceControlLedgers(branchId?: string): AccountHead[] {
  const accounts = getAllMasterAccounts(branchId);
  return accounts.filter(
    (a) =>
      a.category === 'Asset' &&
      (a.subCategory.toLowerCase().includes('advance') ||
        a.name.toLowerCase().includes('advance') ||
        a.accountGroup === 'Advance Ledgers')
  );
}

export function getMasterSalaryPayableLedgers(branchId?: string): AccountHead[] {
  const accounts = getAllMasterAccounts(branchId);
  return accounts.filter(
    (a) =>
      a.category === 'Liability' &&
      (a.subCategory.toLowerCase().includes('salary') ||
        a.name.toLowerCase().includes('salary') ||
        a.accountGroup === 'Salary Payable' ||
        a.id === 'acc-2050')
  );
}

export function getMasterCreditorsLedgers(branchId?: string): AccountHead[] {
  const accounts = getAllMasterAccounts(branchId);
  return accounts.filter(
    (a) =>
      a.category === 'Liability' &&
      (a.subCategory.toLowerCase().includes('creditor') ||
        a.subCategory.toLowerCase().includes('payable') ||
        a.subCategory.toLowerCase().includes('vendor') ||
        a.name.toLowerCase().includes('creditor') ||
        a.name.toLowerCase().includes('vendor') ||
        a.name.toLowerCase().includes('payable') ||
        a.accountGroup === 'Sundry Creditors' ||
        a.id === 'acc-2010')
  );
}

// =========================================================================
// 2. COMMON TRANSACTION ENGINE (ONE TRANSACTION, ONE ACCOUNTING IDENTITY)
// =========================================================================

export interface RecordTransactionParams {
  branchId: string;
  transactionDate: string; // YYYY-MM-DD
  amount: number;
  sourceModule: UnifiedFinancialTransaction['sourceModule'];
  narration: string;
  debitAccountId: string;
  creditAccountId: string;
  referenceNumber?: string;
  tallyVoucherReference?: string;
  approvalStatus?: UnifiedFinancialTransaction['approvalStatus'];
  paymentStatus?: UnifiedFinancialTransaction['paymentStatus'];
  user?: string;
  auditReason?: string;
  metadata?: Record<string, any>;
}

/**
 * Record a financial transaction through the common accounting engine.
 * Updates master account balances, logs the unified transaction, and posts double-entry registers.
 */
export async function recordUnifiedTransaction(
  params: RecordTransactionParams
): Promise<{
  success: boolean;
  transaction?: UnifiedFinancialTransaction;
  message: string;
  error?: string;
}> {
  const {
    branchId,
    transactionDate,
    amount,
    sourceModule,
    narration,
    debitAccountId,
    creditAccountId,
    referenceNumber,
    tallyVoucherReference,
    approvalStatus = 'Pending',
    paymentStatus = 'Unpaid',
    user = 'System Officer',
    auditReason,
  } = params;

  if (!amount || amount <= 0) {
    return { success: false, message: 'Transaction amount must be strictly greater than 0.' };
  }

  // 1. Validate Debit Account
  const debitCheck = validateAccountTransactionEligibility(debitAccountId, { action: 'debit', sourceModule, amount });
  if (!debitCheck.allowed) {
    return {
      success: false,
      message: `Debit Account Invalid: ${debitCheck.reason}`,
      error: debitCheck.reason,
    };
  }
  const debitAccount = debitCheck.account!;

  // 2. Validate Credit Account
  const creditCheck = validateAccountTransactionEligibility(creditAccountId, { action: 'credit', sourceModule, amount });
  if (!creditCheck.allowed) {
    return {
      success: false,
      message: `Credit Account Invalid: ${creditCheck.reason}`,
      error: creditCheck.reason,
    };
  }
  const creditAccount = creditCheck.account!;

  if (debitAccount.id === creditAccount.id) {
    return {
      success: false,
      message: 'Debit and Credit accounts must be distinct in double-entry accounting.',
    };
  }

  if (!branchId || !branchId.trim()) {
    return { success: false, message: 'Canonical branchId is required for double-entry accounting.' };
  }

  const safeRef = (referenceNumber || '').trim();
  const transactionId = safeRef
    ? `TXN-${branchId.trim()}-${sourceModule}-${safeRef.replace(/[^a-zA-Z0-9_-]+/g, '_')}`
    : `TXN-${branchId.trim()}-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
  const financialYear = getFiscalYearFromDate(transactionDate);

  const unifiedTx: UnifiedFinancialTransaction = {
    transactionId,
    branchId: branchId.trim(),
    accountId: debitAccount.id,
    ledgerId: creditAccount.id,
    transactionDate,
    financialYear,
    amount,
    currency: 'INR',
    sourceModule,
    approvalStatus,
    paymentStatus,
    tallyVoucherReference,
    isTallyAuthoritative: Boolean(tallyVoucherReference),
    narration,
    particulars: narration,
    referenceNumber,
    debitAccountId: debitAccount.id,
    creditAccountId: creditAccount.id,
    debitAccountName: debitAccount.name,
    creditAccountName: creditAccount.name,
    debitAmount: amount,
    creditAmount: amount,
    metadata: params.metadata || {},
    auditHistory: [
      {
        action: 'POSTED_TO_ACCOUNTING_ENGINE',
        timestamp: new Date().toISOString(),
        user,
        details: auditReason || `Posted via ${sourceModule} workflow`,
      },
    ],
    createdAt: new Date().toISOString(),
    createdBy: user,
  };

  // 3. Atomically update Master Account Balances with Liquidity Protection
  // Liquid funds (Bank/Cash) must NEVER move without verified payment settlement ('Paid' or 'Reconciled').
  const isPaymentSettled = paymentStatus === 'Paid' || paymentStatus === 'Reconciled';
  const isLiquidAccount = (acc: AccountHead) => {
    const sub = (acc.subCategory || '').toLowerCase();
    const name = (acc.name || '').toLowerCase();
    return sub.includes('bank') || sub.includes('cash') || name.includes('bank') || name.includes('cash') || (acc.category === 'Asset' && (sub.includes('treasury') || sub.includes('current assets - bank')));
  };

  const debitIsLiquid = isLiquidAccount(debitAccount);
  const creditIsLiquid = isLiquidAccount(creditAccount);
  const hasLiquidSide = debitIsLiquid || creditIsLiquid;

  const accounts = getStoredAccounts();
  const dIndex = accounts.findIndex((a) => a.id === debitAccount.id);
  const cIndex = accounts.findIndex((a) => a.id === creditAccount.id);

  if (dIndex >= 0) {
    // If the transaction involves bank or cash movement, only mutate ledger balances
    // when payment is verified and cleared ('Paid' or 'Reconciled').
    // Accruals and non-cash obligations update normally under double-entry rules.
    if (!hasLiquidSide || isPaymentSettled) {
      const isNormalDr = accounts[dIndex].category === 'Asset' || accounts[dIndex].category === 'Expense';
      accounts[dIndex].currentBalance += isNormalDr ? amount : -amount;
    }
  }
  if (cIndex >= 0) {
    if (!hasLiquidSide || isPaymentSettled) {
      const isNormalCr = accounts[cIndex].category === 'Liability' || accounts[cIndex].category === 'Equity' || accounts[cIndex].category === 'Income';
      accounts[cIndex].currentBalance += isNormalCr ? amount : -amount;
    }
  }
  saveStoredAccounts(accounts);

  // 4. Record to Unified Transaction Registry
  const allTxns = getStoredUnifiedTransactions();
  allTxns.unshift(unifiedTx);
  saveStoredUnifiedTransactions(allTxns);

  // 5. Post to DayBook (Double-entry Register)
  try {
    const dayBook = getStoredDayBook();
    const isDebitExpenseOrAsset = debitAccount.category === 'Expense' || debitAccount.category === 'Asset';
    
    // An entry is ONLY a confirmed Payment or Receipt in Day Book if money has actually moved (Paid/Reconciled).
    // Unsettled / Pending / Accrual entries are recorded as 'Journal' vouchers so bank registers stay true.
    let voucherType: 'Payment' | 'Receipt' | 'Journal' = 'Journal';
    if (isPaymentSettled && (debitIsLiquid || creditIsLiquid)) {
      voucherType = isDebitExpenseOrAsset ? 'Payment' : 'Receipt';
    }

    const dayBookEntry: DayBookEntry = {
      id: `db-${transactionId}`,
      date: transactionDate,
      voucherNumber: referenceNumber || transactionId,
      voucherType,
      type: voucherType,
      debitAccount: debitAccount.name,
      creditAccount: creditAccount.name,
      accountHead: debitAccount.name,
      particulars: narration,
      paymentMode: (debitIsLiquid || creditIsLiquid)
        ? (debitAccount.subCategory.includes('Cash') || creditAccount.subCategory.includes('Cash') ? 'Cash' : 'Bank')
        : 'Journal',
      amount,
      sourceType: sourceModule === 'fee_collection' ? 'fee' : sourceModule === 'advance_disbursement' ? 'advance' : 'voucher',
      sourceId: transactionId,
      branchId,
      status: isPaymentSettled ? 'Cleared' : 'Pending',
    } as any;
    dayBook.unshift(dayBookEntry);
    saveStoredDayBook(dayBook);
  } catch (err) {
    console.warn('Could not post to daybook:', err);
  }

  return {
    success: true,
    transaction: unifiedTx,
    message: `Financial transaction #${transactionId} posted successfully.`,
  };
}

/**
 * Reverse a posted transaction.
 * Preserves the original transaction history and generates an explicit offsetting entry.
 */
export async function reverseUnifiedTransaction(
  transactionId: string,
  reversalReason: string,
  user: string = 'Auditor'
): Promise<{ success: boolean; message: string; reversalTransaction?: UnifiedFinancialTransaction }> {
  if (!reversalReason || reversalReason.trim().length < 5) {
    return {
      success: false,
      message: 'A descriptive reversal reason (minimum 5 characters) is required for audit compliance.',
    };
  }

  const allTxns = getStoredUnifiedTransactions();
  const txIndex = allTxns.findIndex((t) => t.transactionId === transactionId);
  if (txIndex === -1) {
    return { success: false, message: `Transaction #${transactionId} not found.` };
  }

  const original = allTxns[txIndex];
  if (original.isReversed) {
    return { success: false, message: `Transaction #${transactionId} has already been reversed.` };
  }

  // Mark original as reversed (never delete!)
  original.isReversed = true;
  original.reversedAt = new Date().toISOString();
  original.reversedBy = user;
  original.auditReason = reversalReason;
  original.auditHistory.push({
    action: 'REVERSED',
    timestamp: new Date().toISOString(),
    user,
    details: reversalReason,
  });

  if (!reversalReason || !reversalReason.trim() || !user || !user.trim()) {
    return { success: false, message: 'Reversal reason and authenticated actor are required.' };
  }
  if ((original as any).isReversed || (original as any).reversalTransactionId) {
    return { success: false, message: `Transaction #${transactionId} has already been reversed.` };
  }

  // Create an explicit offsetting reversal transaction (never fabricate bank Reconciled state on reversal)
  const revId = `REV-${original.transactionId}`;
  (original as any).isReversed = true;
  (original as any).reversalTransactionId = revId;

  const reversalTx: UnifiedFinancialTransaction = {
    transactionId: revId,
    branchId: original.branchId,
    accountId: original.creditAccountId || original.accountId,
    ledgerId: original.debitAccountId || original.ledgerId,
    transactionDate: new Date().toISOString().slice(0, 10),
    financialYear: original.financialYear,
    amount: original.amount,
    currency: original.currency,
    sourceModule: original.sourceModule,
    approvalStatus: 'Approved',
    paymentStatus: 'Unpaid',
    narration: `Reversal of #${original.transactionId}: ${reversalReason}`,
    particulars: `REVERSAL [${original.transactionId}] - ${reversalReason}`,
    debitAccountId: original.creditAccountId,
    creditAccountId: original.debitAccountId,
    debitAccountName: original.creditAccountName,
    creditAccountName: original.debitAccountName,
    debitAmount: original.amount,
    creditAmount: original.amount,
    reversalOfTransactionId: original.transactionId,
    auditHistory: [
      {
        action: 'CREATED_AS_REVERSAL',
        timestamp: new Date().toISOString(),
        user,
        details: `Offset entry reversing ${original.transactionId}`,
      },
    ],
    createdAt: new Date().toISOString(),
    createdBy: user,
  };

  // Reverse account balances
  const accounts = getStoredAccounts();
  if (original.debitAccountId) {
    const dIdx = accounts.findIndex((a) => a.id === original.debitAccountId);
    if (dIdx >= 0) {
      const isNormalDr = accounts[dIdx].category === 'Asset' || accounts[dIdx].category === 'Expense';
      accounts[dIdx].currentBalance -= isNormalDr ? original.amount : -original.amount;
    }
  }
  if (original.creditAccountId) {
    const cIdx = accounts.findIndex((a) => a.id === original.creditAccountId);
    if (cIdx >= 0) {
      const isNormalCr = accounts[cIdx].category === 'Liability' || accounts[cIdx].category === 'Equity' || accounts[cIdx].category === 'Income';
      accounts[cIdx].currentBalance -= isNormalCr ? original.amount : -original.amount;
    }
  }
  saveStoredAccounts(accounts);

  allTxns[txIndex] = original;
  allTxns.unshift(reversalTx);
  saveStoredUnifiedTransactions(allTxns);

  return {
    success: true,
    message: `Transaction #${transactionId} successfully reversed with offset entry #${revId}.`,
    reversalTransaction: reversalTx,
  };
}

// =========================================================================
// 3. TALLY RECONCILIATION & SOURCE OF TRUTH REPORTING
// =========================================================================

export interface TallyDifferenceReport {
  totalTallyBatches: number;
  totalTallyVouchers: number;
  totalTallyDebit: number;
  totalTallyCredit: number;
  totalAppTransactions: number;
  totalAppDebit: number;
  totalAppCredit: number;
  matchedCount: number;
  pendingReconciliationCount: number;
  unmappedLedgerCount: number;
  differenceAmount: number;
  status: 'In Sync' | 'Discrepancy Detected' | 'Pending Mapping';
}

export function generateTallyDifferenceReport(
  branchId?: string,
  financialYear?: string
): TallyDifferenceReport {
  const batches = getStoredTallyBatches();
  const appTransactions = getStoredUnifiedTransactions().filter((t) => {
    if (branchId && t.branchId !== branchId && t.branchId !== 'ALL') return false;
    if (financialYear && t.financialYear !== financialYear) return false;
    return true;
  });

  let totalTallyVouchers = 0;
  let totalTallyDebit = 0;
  let totalTallyCredit = 0;
  let unmappedLedgerCount = 0;

  batches.forEach((b) => {
    totalTallyVouchers += b.totalVouchersCount || 0;
    totalTallyDebit += b.totalDebitSum || 0;
    totalTallyCredit += b.totalCreditSum || 0;
    const unmapped = b.ledgers?.filter((l) => !l.mappedAccountId) || [];
    unmappedLedgerCount += unmapped.length;
  });

  const totalAppDebit = appTransactions.reduce((s, t) => s + (t.debitAmount || t.amount || 0), 0);
  const totalAppCredit = appTransactions.reduce((s, t) => s + (t.creditAmount || t.amount || 0), 0);
  const matchedCount = appTransactions.filter((t) => Boolean(t.tallyVoucherReference)).length;
  const pendingReconciliationCount = appTransactions.filter((t) => !t.tallyVoucherReference).length;

  const differenceAmount = Math.abs(Math.round((totalTallyDebit - totalAppDebit) * 100) / 100);

  let status: TallyDifferenceReport['status'] = 'In Sync';
  if (unmappedLedgerCount > 0) status = 'Pending Mapping';
  else if (differenceAmount > 0.05) status = 'Discrepancy Detected';

  return {
    totalTallyBatches: batches.length,
    totalTallyVouchers,
    totalTallyDebit: Math.round(totalTallyDebit * 100) / 100,
    totalTallyCredit: Math.round(totalTallyCredit * 100) / 100,
    totalAppTransactions: appTransactions.length,
    totalAppDebit: Math.round(totalAppDebit * 100) / 100,
    totalAppCredit: Math.round(totalAppCredit * 100) / 100,
    matchedCount,
    pendingReconciliationCount,
    unmappedLedgerCount,
    differenceAmount,
    status,
  };
}

