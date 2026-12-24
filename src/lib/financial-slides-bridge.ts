/**
 * SGPC Ledger — Financial Management Slides Cross-Integration Bridge
 * 
 * Enforces automated synchronization across all 15 Financial Management Slides:
 * - Slide 01: Master Chart of Accounts (COA Source of Truth)
 * - Slide 02: Budget Allocation (Ceilings, Commitments & Overrun Guard)
 * - Slide 03 & 05: Income & Expense (Day Book & Balanced Double Entry)
 * - Slide 04: Fee Collection (Management Accounts & Receipting)
 * - Slide 06: Bill Management (Vendor Liabilities & Verification)
 * - Slide 07: Advances & Grants (Disbursement, Settlement against Bills, Recovery)
 * - Slide 08: Purchase Orders (Budget Commitment & Procurement)
 * - Slide 09: Salary & Payroll (Statutory EPF/TDS & Net Bank Disbursement)
 * - Slide 10: Bank & Cash (Authorized Accounts & Cheque Register)
 * - Slide 11: Bank Reconciliation (BRS Statement & Unpresented Cheque Matching)
 * - Slide 12: Journal & Double Entry Vouchers
 * - Slide 13: Financial Approval Centre (Rs. 5,000 Threshold Workflow)
 */

import type {
  AccountHead,
  DayBookEntry,
  JournalVoucher,
  Cheque,
  UnifiedFinancialTransaction,
} from '@/lib/types';
import {
  getStoredAccounts,
  saveStoredAccounts,
  getStoredDayBook,
  saveStoredDayBook,
  getStoredJournalVouchers,
  saveStoredJournalVouchers,
} from '@/lib/accounts-store';
import {
  getStoredUnifiedTransactions,
  saveStoredUnifiedTransactions,
  getFiscalYearFromDate,
} from '@/lib/financial-master-service';

export const BUDGET_ALLOCATIONS_STORAGE_KEY = 'sgpc_budget_allocations_v1';
export const CHEQUES_STORAGE_KEY = 'sgpc_cheque_register_v1';

export interface BudgetCheckResult {
  budgetHeadId: string;
  budgetHeadName: string;
  allocatedAmount: number;
  committedAmount: number;
  spentAmount: number;
  availableAmount: number;
  requestedAmount: number;
  isAllowed: boolean;
  budgetStatus?: 'CONFIGURED' | 'UNCONFIGURED';
  utilizationPercent: number;
  approvalTier: 'Principal / Admin Level' | 'Secretary Education (>= ₹5,000 Threshold)';
  warning?: string;
}

export interface AdvanceSettlementParams {
  advanceId: string;
  billId?: string;
  staffName?: string;
  settlementAmount: number;
  returnedAmount?: number;
  refundAccountId?: string;
  expenseHeadName?: string;
  notes?: string;
  user?: string;
  branchId?: string;
}

export interface ChequeBRSSyncItem {
  id: string;
  chequeNo: string;
  type: 'Inbound' | 'Outbound';
  date: string;
  amount: number;
  partyName: string;
  bankName: string;
  brsCategory: 'Unpresented Cheque (Outbound)' | 'Uncredited Cheque (Inbound)';
  status: string;
}

/**
 * Slide 13: Resolve statutory approval tier based on ₹5,000 threshold
 */
export function resolveApprovalTier(amount: number): 'Principal / Admin Level' | 'Secretary Education (>= ₹5,000 Threshold)' {
  return Number(amount) >= 5000
    ? 'Secretary Education (>= ₹5,000 Threshold)'
    : 'Principal / Admin Level';
}

/**
 * Slide 02 <-> Slide 06/08: Check budget availability and commitment ceilings
 */
export function checkBudgetAvailability(params: {
  budgetHeadId: string;
  amount: number;
  branchId?: string;
  fiscalYear?: string;
}): BudgetCheckResult {
  const { budgetHeadId, amount } = params;
  const accounts = getStoredAccounts();
  const targetAccount = accounts.find(
    (a) => a.id === budgetHeadId || a.code === budgetHeadId || a.name.toLowerCase() === budgetHeadId.toLowerCase()
  );

  // Check stored budget allocations — NEVER invent a default ₹5,00,000 ceiling
  let allocated: number | null = null;
  let committed = 0;
  let spent = 0;
  let hasConfiguredAllocation = false;

  if (typeof window !== 'undefined') {
    try {
      const rawBudgets = localStorage.getItem(BUDGET_ALLOCATIONS_STORAGE_KEY);
      if (rawBudgets) {
        const budgets = JSON.parse(rawBudgets);
        const targetName = targetAccount?.name;
        const item = budgets.find(
          (b: any) => b.headId === budgetHeadId || (targetName && b.accountName === targetName)
        );
        if (item && Number.isFinite(Number(item.allocatedAmount ?? item.limit))) {
          allocated = Number(item.allocatedAmount ?? item.limit);
          committed = Number(item.committedAmount || 0);
          spent = Number(item.spentAmount || 0);
          hasConfiguredAllocation = true;
        }
      }
    } catch {
      hasConfiguredAllocation = false;
    }
  }

  // Also accumulate real expenses from DayBook
  const dayBook = getStoredDayBook();
  const lookupName = targetAccount?.name || budgetHeadId;
  const dayBookSpent = dayBook
    .filter((e) => e.debitAccount === lookupName || e.accountHead === lookupName)
    .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  spent = Math.max(spent, dayBookSpent);
  const approvalTier = resolveApprovalTier(amount);

  if (!hasConfiguredAllocation || allocated === null) {
    return {
      budgetHeadId: targetAccount?.id || budgetHeadId,
      budgetHeadName: lookupName,
      allocatedAmount: 0,
      committedAmount: committed,
      spentAmount: spent,
      availableAmount: 0,
      requestedAmount: amount,
      isAllowed: false,
      budgetStatus: 'UNCONFIGURED',
      utilizationPercent: 0,
      approvalTier,
      warning: `UNCONFIGURED: No approved budget allocation found for "${lookupName}". Configure an approved budget ceiling before approving expenditure.`,
    };
  }

  const availableAmount = Math.max(0, allocated - committed - spent);
  const isAllowed = availableAmount >= amount;
  const utilizationPercent = allocated > 0 ? Math.min(100, Math.round(((spent + committed + amount) / allocated) * 100)) : 0;

  return {
    budgetHeadId: targetAccount?.id || budgetHeadId,
    budgetHeadName: lookupName,
    allocatedAmount: allocated,
    committedAmount: committed,
    spentAmount: spent,
    availableAmount,
    requestedAmount: amount,
    isAllowed,
    budgetStatus: 'CONFIGURED',
    utilizationPercent,
    approvalTier,
    warning: !isAllowed
      ? `Budget exceeded: Available ceiling ₹${availableAmount.toLocaleString('en-IN')}, requested ₹${amount.toLocaleString('en-IN')}. Secretary Education approval required.`
      : undefined,
  };
}

/**
 * Slide 07 <-> Slide 06 & Slide 12: Settle Advance against Vendor Bill with Balanced Double Entry
 */
export function settleAdvanceAgainstBill(params: AdvanceSettlementParams): {
  success: boolean;
  message: string;
  journalVoucherId?: string;
  transactionId?: string;
} {
  const {
    advanceId,
    billId,
    staffName = 'Staff Member',
    settlementAmount,
    returnedAmount = 0,
    refundAccountId,
    expenseHeadName = 'Institutional General Operations Expense',
    notes,
    user = 'Accounts Officer',
    branchId = 'main_branch',
  } = params;

  if (!advanceId || settlementAmount <= 0) {
    return { success: false, message: 'Invalid settlement parameters.' };
  }

  try {
    const today = new Date().toISOString().slice(0, 10);
    const timeStr = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    const jvId = `JV-ADV-SETTLE-${Date.now().toString().slice(-6)}`;
    const advanceControlLedger = 'Staff Advance & Imprest Receivable (Control)';
    const accounts = getStoredAccounts();

    // 1. Post Balanced Journal Voucher (Slide 12)
    // Dr. Expense Head (settlementAmount)
    // Cr. Advance Receivable Ledger (settlementAmount)
    const journalVouchers = getStoredJournalVouchers();
    const newJv: JournalVoucher = {
      id: jvId,
      voucherNumber: jvId,
      date: today,
      narration: notes || `Settlement of Advance #${advanceId} against verified bill ${billId || ''} for ${staffName}`,
      entries: [
        {
          id: `${jvId}-1`,
          accountId: 'acc-exp-adv',
          accountName: expenseHeadName,
          accountCode: 'EXP-ADV',
          debit: settlementAmount,
          credit: 0,
          particulars: `Expense passed for ${staffName}`,
        },
        {
          id: `${jvId}-2`,
          accountId: 'acc-adv-recv',
          accountName: advanceControlLedger,
          accountCode: 'ADV-CTRL',
          debit: 0,
          credit: settlementAmount,
          particulars: `Advance settled for ${staffName}`,
        },
      ],
      totalDebit: settlementAmount,
      totalCredit: settlementAmount,
      status: 'Approved',
      preparedBy: user,
      approvedBy: user,
      createdAt: new Date().toISOString(),
      branchId,
    };
    saveStoredJournalVouchers([newJv, ...journalVouchers]);

    // 2. If excess amount is returned by staff, record in Day Book (Slide 05 / 10)
    // Dr. Bank/Cash (returnedAmount), Cr. Advance Receivable (returnedAmount)
    if (returnedAmount > 0) {
      const dayBook = getStoredDayBook();
      const refundTarget = accounts.find((a) => a.id === refundAccountId) || accounts.find((a) => a.subCategory === 'Bank Accounts' && a.isActive) || {
        name: 'State Bank of India (Treasury A/c)',
      };
      const refundEntry: DayBookEntry = {
        id: `DB-ADV-REFUND-${Date.now().toString().slice(-6)}`,
        date: today,
        time: timeStr,
        voucherNumber: `RCPT-ADV-${advanceId.slice(-4)}`,
        voucherNo: `RCPT-ADV-${advanceId.slice(-4)}`,
        voucherType: 'Receipt',
        type: 'Receipt',
        debitAccount: refundTarget.name,
        creditAccount: advanceControlLedger,
        accountHead: advanceControlLedger,
        particulars: `Unspent Advance Refund: ${staffName} (Adv: #${advanceId})`,
        paymentMode: refundTarget.name.toLowerCase().includes('cash') ? 'Cash' : 'Bank',
        chequeOrRefNo: `REFUND-${advanceId}`,
        amount: returnedAmount,
        sourceType: 'advance',
        sourceId: advanceId,
        branchId,
      };
      saveStoredDayBook([refundEntry, ...dayBook]);
    }

    // 3. Update Master Account Balances
    const expAcc = accounts.find((a) => a.name === expenseHeadName);
    const advAcc = accounts.find((a) => a.name === advanceControlLedger);
    if (expAcc) expAcc.currentBalance += settlementAmount;
    if (advAcc) advAcc.currentBalance = Math.max(0, advAcc.currentBalance - (settlementAmount + returnedAmount));
    saveStoredAccounts(accounts);

    // 4. Log Unified Financial Transaction
    const txns = getStoredUnifiedTransactions();
    const txnId = `TXN-ADVSETTLE-${Date.now().toString().slice(-6)}`;
    const unifiedTx: UnifiedFinancialTransaction = {
      transactionId: txnId,
      branchId,
      accountId: 'acc-exp-adv',
      ledgerId: 'acc-adv-recv',
      transactionDate: today,
      financialYear: getFiscalYearFromDate(today),
      amount: settlementAmount,
      currency: 'INR',
      sourceModule: 'advance_settlement',
      approvalStatus: 'Approved',
      paymentStatus: 'Reconciled',
      narration: notes || `Advance settlement #${advanceId} for ${staffName}`,
      particulars: `Advance settlement #${advanceId}`,
      debitAccountId: 'acc-exp-adv',
      creditAccountId: 'acc-adv-recv',
      debitAccountName: expenseHeadName,
      creditAccountName: advanceControlLedger,
      debitAmount: settlementAmount,
      creditAmount: settlementAmount,
      auditHistory: [
        {
          action: 'ADVANCE_SETTLED_AGAINST_BILL',
          timestamp: new Date().toISOString(),
          user,
          details: `Settled ₹${settlementAmount} against bill ${billId || 'Direct'}. Returned: ₹${returnedAmount}`,
        },
      ],
      createdAt: new Date().toISOString(),
      createdBy: user,
    };
    saveStoredUnifiedTransactions([unifiedTx, ...txns]);

    // 5. Notify listeners across the entire ERP
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('sgpc:advances-updated'));
      window.dispatchEvent(new CustomEvent('sgpc:bills-updated'));
      window.dispatchEvent(new CustomEvent('sgpc:accounts-updated'));
      window.dispatchEvent(new CustomEvent('sgpc:daybook-updated'));
    }

    return {
      success: true,
      message: `Advance #${advanceId} settled successfully for ₹${settlementAmount.toLocaleString('en-IN')}. JV #${jvId} recorded.`,
      journalVoucherId: jvId,
      transactionId: txnId,
    };
  } catch (err: unknown) {
    return { success: false, message: (err instanceof Error ? err.message : String(err)) || 'Settlement failed.' };
  }
}

/**
 * Slide 10 <-> Slide 11: Get Unpresented & Uncredited Cheques for BRS Bank Reconciliation
 */
export function getUnreconciledChequesForBRS(bankAccountId?: string, branchId?: string): {
  unpresentedCheques: ChequeBRSSyncItem[];
  uncreditedCheques: ChequeBRSSyncItem[];
  totalUnpresentedAmount: number;
  totalUncreditedAmount: number;
} {
  let cheques: Cheque[] = [];
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(CHEQUES_STORAGE_KEY);
      if (raw) cheques = JSON.parse(raw);
    } catch {
      cheques = [];
    }
  }

  // Also query DayBook entries marked with paymentMode 'Cheque'
  const dayBook = getStoredDayBook();
  const dayBookCheques: ChequeBRSSyncItem[] = dayBook
    .filter((e) => e.paymentMode === 'Cheque')
    .map((e) => ({
      id: e.id,
      chequeNo: e.chequeOrRefNo || e.voucherNumber || 'CHQ-DB',
      type: (e.type === 'Receipt' ? 'Inbound' : 'Outbound') as 'Inbound' | 'Outbound',
      date: e.date,
      amount: Number(e.amount) || 0,
      partyName: e.debitAccount || e.creditAccount || 'Counterparty',
      bankName: e.accountHead || 'Primary Bank',
      brsCategory: (e.type === 'Receipt' ? 'Uncredited Cheque (Inbound)' : 'Unpresented Cheque (Outbound)') as any,
      status: 'Pending Clearance',
    }));

  const allItems: ChequeBRSSyncItem[] = [
    ...cheques
      .filter((c) => c.status !== 'Cleared' && c.status !== 'Cancelled')
      .map((c) => ({
        id: c.id,
        chequeNo: c.chequeNo,
        type: c.type,
        date: c.date,
        amount: Number(c.amount) || 0,
        partyName: c.partyId || 'Party',
        bankName: c.bankName,
        brsCategory: (c.type === 'Outbound' ? 'Unpresented Cheque (Outbound)' : 'Uncredited Cheque (Inbound)') as any,
        status: c.status,
      })),
    ...dayBookCheques,
  ];

  // Deduplicate by chequeNo
  const seen = new Set<string>();
  const uniqueItems = allItems.filter((item) => {
    if (seen.has(item.chequeNo)) return false;
    seen.add(item.chequeNo);
    return true;
  });

  const unpresentedCheques = uniqueItems.filter((i) => i.type === 'Outbound');
  const uncreditedCheques = uniqueItems.filter((i) => i.type === 'Inbound');

  return {
    unpresentedCheques,
    uncreditedCheques,
    totalUnpresentedAmount: unpresentedCheques.reduce((s, c) => s + c.amount, 0),
    totalUncreditedAmount: uncreditedCheques.reduce((s, c) => s + c.amount, 0),
  };
}

/**
 * Slide 09 <-> Slide 10 & 12: Disburse Payroll through Authorized Bank Account
 */
export function disbursePayrollViaBank(params: {
  payrollBatchId: string;
  totalGross: number;
  totalEpf: number;
  totalTds: number;
  netDisbursement: number;
  bankAccountId: string;
  user?: string;
  branchId?: string;
}): { success: boolean; message: string; journalVoucherId?: string } {
  const {
    payrollBatchId,
    totalGross,
    totalEpf,
    totalTds,
    netDisbursement,
    bankAccountId,
    user = 'Payroll Officer',
    branchId = 'main_branch',
  } = params;

  if (netDisbursement <= 0) {
    return { success: false, message: 'Disbursement amount must be greater than zero.' };
  }

  if (Math.abs(totalGross - (totalEpf + totalTds + netDisbursement)) >= 0.05) {
    return {
      success: false,
      message: 'Payroll journal is unbalanced: gross salary must equal EPF + TDS + net disbursement.',
    };
  }

  try {
    const today = new Date().toISOString().slice(0, 10);
    const accounts = getStoredAccounts();
    const bankAccount = accounts.find(
      (a) => (a.id === bankAccountId || a.code === bankAccountId) && a.isActive !== false
    );
    if (!bankAccount) {
      return {
        success: false,
        message: 'Authorized active bank account is required for payroll disbursement. No assumed fallback account or balance is allowed.',
      };
    }

    const jvId = `JV-PAYROLL-${Date.now().toString().slice(-6)}`;
    const journalVouchers = getStoredJournalVouchers();

    // Balanced JV:
    // Debit: Salary & Allowances Expense (totalGross)
    // Credit: Employee Provident Fund (EPF) Payable (totalEpf)
    // Credit: Income Tax (TDS) Payable (totalTds)
    // Credit: Authorized Bank Account (netDisbursement)
    const newJv: JournalVoucher = {
      id: jvId,
      voucherNumber: jvId,
      date: today,
      narration: `Payroll Disbursement: Batch ${payrollBatchId} via ${bankAccount.name}`,
      entries: [
        {
          id: `${jvId}-1`,
          accountId: 'acc-exp-sal',
          accountName: 'Staff Salary & Allowances Expense',
          accountCode: 'EXP-SAL',
          debit: totalGross,
          credit: 0,
          particulars: 'Gross Salary Expense',
        },
        {
          id: `${jvId}-2`,
          accountId: 'acc-liab-epf',
          accountName: 'Employee Provident Fund (EPF) Payable',
          accountCode: 'LIAB-EPF',
          debit: 0,
          credit: totalEpf,
          particulars: 'EPF Deduction Statutory Liability',
        },
        {
          id: `${jvId}-3`,
          accountId: 'acc-liab-tds',
          accountName: 'Income Tax (TDS) Payable',
          accountCode: 'LIAB-TDS',
          debit: 0,
          credit: totalTds,
          particulars: 'TDS Deduction Statutory Liability',
        },
        {
          id: `${jvId}-4`,
          accountId: bankAccount.id,
          accountName: bankAccount.name,
          accountCode: 'BANK-SAL',
          debit: 0,
          credit: netDisbursement,
          particulars: 'Net Bank Disbursement',
        },
      ],
      totalDebit: totalGross,
      totalCredit: totalEpf + totalTds + netDisbursement,
      status: 'Approved',
      preparedBy: user,
      approvedBy: user,
      createdAt: new Date().toISOString(),
      branchId,
    };

    saveStoredJournalVouchers([newJv, ...journalVouchers]);

    // Update bank balance
    const bankIdx = accounts.findIndex((a) => a.id === bankAccount.id || a.name === bankAccount.name);
    if (bankIdx >= 0) {
      accounts[bankIdx].currentBalance -= netDisbursement;
      saveStoredAccounts(accounts);
    }

    // Post to Day Book
    const dayBook = getStoredDayBook();
    const dayBookEntry: DayBookEntry = {
      id: `DB-PAYROLL-${Date.now().toString().slice(-6)}`,
      date: today,
      time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      voucherNumber: jvId,
      voucherNo: jvId,
      voucherType: 'Payment',
      type: 'Payment',
      debitAccount: 'Staff Salary & Allowances Expense',
      creditAccount: bankAccount.name,
      accountHead: 'Staff Salary & Allowances Expense',
      particulars: `Monthly Staff Salary Disbursement (Batch: ${payrollBatchId})`,
      paymentMode: 'Bank',
      chequeOrRefNo: `NET-RTGS-${payrollBatchId.slice(-6)}`,
      amount: netDisbursement,
      sourceType: 'voucher',
      sourceId: payrollBatchId,
      branchId,
    };
    saveStoredDayBook([dayBookEntry, ...dayBook]);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('sgpc:salary-updated'));
      window.dispatchEvent(new CustomEvent('sgpc:accounts-updated'));
      window.dispatchEvent(new CustomEvent('sgpc:daybook-updated'));
    }

    return {
      success: true,
      message: `Payroll disbursed successfully: ₹${netDisbursement.toLocaleString('en-IN')} deducted from ${bankAccount.name}. Balanced JV #${jvId} posted.`,
      journalVoucherId: jvId,
    };
  } catch (err: unknown) {
    return { success: false, message: (err instanceof Error ? err.message : String(err)) || 'Disbursement failed.' };
  }
}
