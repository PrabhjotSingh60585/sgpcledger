/**
 * Budget Finance Data Integration Service
 * 
 * Central authoritative bridge between verified institutional Finance data
 * (Tally, Vouchers, Bank Balances, Payroll, Fees, Advances, Bills)
 * and the Budget Builder / Official Proforma.
 * 
 * Critical Safeguards:
 * - Advances are tracked as a separate asset/receivable position and are NEVER counted as expenses until settled.
 * - Previous actual expenditure is extracted from verified financial vouchers for historical reference.
 * - Bank balances are pulled exclusively from active operational accounts (excluding FDR).
 * - Records data-fetch timestamp and source financial year for full auditability.
 */

import { getStoredAccounts, getStoredDayBook } from '@/lib/accounts-store';
import { isEligibleFeeBankAccount } from '@/lib/fee-bank-eligibility';
import type { BudgetDocument, BudgetHeadRow } from '@/types/budget-builder';

export interface FinanceDataSnapshot {
  financialYear: string;
  sourceFinancialYear: string;
  fetchDate: string;
  fetchTimestamp: number;
  institutionName: string;
  branchId?: string;

  // 1. Actual Expenses (Previous expenditure reference)
  actualExpensesTotal: number;
  operationalVouchersCount: number;

  // 2. Tally Ledger Balances (Verified financial position)
  tallyPosition: {
    totalDebit: number;
    totalCredit: number;
    netBalance: number;
    activeLedgersCount: number;
  };

  // 3. Bank Balances (Available institutional funds)
  bankBalances: {
    totalAvailable: number;
    bankCount: number;
    accounts: Array<{
      id: string;
      name: string;
      balance: number;
      balanceType: string;
      code?: string;
    }>;
  };

  // 4. Salary Expenditure (Staff budget estimates)
  salaryExpenditure: {
    totalSalarySpent: number;
    activeStaffCount: number;
    monthlyAverage: number;
  };

  // 5. Fee Collections (Institutional income reference)
  feeCollections: {
    totalFeesCollected: number;
    receiptsCount: number;
  };

  // 6. Advances and Settlements (Separate advance position - NOT counted as expense until settled!)
  advancesPosition: {
    totalSanctioned: number;
    totalSettled: number;
    outstandingAdvance: number;
    pendingCount: number;
    invarianceNote: string;
  };

  // 7. Purchase and Bills (Actual procurement expenditure)
  purchaseAndBills: {
    totalProcurement: number;
    billCount: number;
    approvedBillsTotal: number;
  };

  // Mapping of account head code / name to actual spent
  headExpenditureMap: Record<string, number>;
}

export function fetchFinanceDataSnapshot(params: {
  financialYear?: string;
  institutionName?: string;
  branchId?: string;
  studentReceipts?: any[];
  salaries?: any[];
  employees?: any[];
  bills?: any[];
  expenses?: any[];
  advances?: any[];
  purchaseOrders?: any[];
  /** Optional source snapshots make calculations deterministic in tests and previews. */
  accounts?: any[];
  dayBook?: any[];
}): FinanceDataSnapshot {
  const currentFY = params.financialYear || '2026-2027';
  // Previous reference FY
  const parts = currentFY.split('-');
  const prevFY = parts.length === 2 && !isNaN(Number(parts[0]))
    ? `${Number(parts[0]) - 1}-${Number(parts[1]) - 1}`
    : '2025-2026';

  const allAccounts = Array.isArray(params.accounts) ? params.accounts : getStoredAccounts();
  const dayBook = Array.isArray(params.dayBook) ? params.dayBook : getStoredDayBook();

  // 1. Bank Balances: Active operational bank accounts only (excluding FDRs and nominal interest heads)
  const eligibleBanks = allAccounts.filter(isEligibleFeeBankAccount);
  const bankAccountsList = eligibleBanks.map(a => {
    const bal = Number(a.currentBalance || a.openingBalance || 0);
    return {
      id: a.id,
      name: a.name,
      balance: a.balanceType === 'Cr' ? -bal : bal,
      balanceType: a.balanceType || 'Dr',
      code: a.code,
    };
  });
  const totalAvailableBankFunds = bankAccountsList.reduce((sum, b) => sum + (b.balance > 0 ? b.balance : 0), 0);

  // 2. Tally Ledger Balances (Verified Double-Entry Position)
  let totalDebit = 0;
  let totalCredit = 0;
  allAccounts.forEach(a => {
    const bal = Number(a.currentBalance || a.openingBalance || 0);
    if (a.balanceType === 'Cr') totalCredit += bal;
    else totalDebit += bal;
  });

  // 3. Salary Expenditure: from salaries & employees
  const rawSalaries = Array.isArray(params.salaries) ? params.salaries : [];
  const sourceStart = Number(prevFY.split('-')[0]);
  const isInSourceYear = (dateValue: unknown) => {
    const date = new Date(String(dateValue || ''));
    if (Number.isNaN(date.getTime())) return false;
    const year = date.getFullYear();
    const month = date.getMonth();
    return year === sourceStart && month >= 3 || year === sourceStart + 1 && month < 3;
  };
  const validSalaries = rawSalaries.filter(s => !params.branchId || !s.branchId || s.branchId === params.branchId)
    .filter(s => ['approved', 'disbursed'].includes(String(s.status || '').toLowerCase()) && isInSourceYear(`${s.year}-${String(s.month || 1).padStart(2, '0')}-01`));
  const totalSalarySpent = validSalaries.reduce((sum, s) => sum + (Number(s.netSalary || s.amount || 0)), 0);
  const activeStaffCount = Array.isArray(params.employees)
    ? params.employees.filter(e => e.status === 'Active' && (!params.branchId || !e.branchId || e.branchId === params.branchId)).length
    : 0;
  const monthlySalaryAvg = totalSalarySpent > 0 ? Math.round(totalSalarySpent / 12) : 0;

  // 4. Fee Collections: Institutional income
  const rawReceipts = Array.isArray(params.studentReceipts) ? params.studentReceipts : [];
  const validReceipts = rawReceipts.filter(r => !params.branchId || !r.branchId || r.branchId === params.branchId)
    .filter(r => r.status !== 'Cancelled' && isInSourceYear(r.receiptDate || r.transactionDate || r.receivedOn));
  const totalFeesCollected = validReceipts.reduce((sum, r) => sum + (Number(r.amount || 0)), 0);

  // 5. Advances & Settlements: SEPARATE ADVANCE POSITION
  // Invariant: Advances are NOT counted as expenses until properly settled or classified!
  // Submitted, Draft, Pending, or IN_SUMMARY advances must never count as sanctioned/settled disbursements.
  const rawAdvances = Array.isArray(params.advances) ? params.advances : [];
  let totalSanctioned = 0;
  let totalSettled = 0;
  let pendingCount = 0;

  rawAdvances.forEach(adv => {
    const advStatus = String(adv.status || '').trim();
    if (['Draft', 'Pending', 'Submitted', 'IN_SUMMARY', 'Rejected', 'Cancelled', 'Deleted'].some(st => st.toLowerCase() === advStatus.toLowerCase())) return;
    if (!['Approved', 'Disbursed', 'Settled'].some(st => st.toLowerCase() === advStatus.toLowerCase())) return;
    const amount = Number(adv.amount || adv.sanctionedAmount || 0);
    const settled = Number(adv.settledAmount || (adv.status === 'Settled' ? amount : 0));
    totalSanctioned += amount;
    totalSettled += settled;
    if (adv.status !== 'Settled') pendingCount++;
  });
  const outstandingAdvance = Math.max(0, totalSanctioned - totalSettled);

  // 6. Purchase & Bills (Actual Procurement)
  // Only approved/passed/paid bills qualify. Submitted or pending bills must NOT count as approved expenditure.
  const rawBills = Array.isArray(params.bills) ? params.bills : [];
  const validBills = rawBills.filter(b => !params.branchId || !b.branchId || b.branchId === params.branchId)
    .filter(b => {
      const bStatus = String(b.status || '').trim();
      const isApproved = ['Approved', 'Passed Bill', 'Paid', 'Disbursed', 'Settled'].some(st => st.toLowerCase() === bStatus.toLowerCase());
      if (!isApproved) return false;
      if (['Draft', 'Rejected', 'Submitted', 'Pending', 'Under Review'].some(st => st.toLowerCase() === bStatus.toLowerCase())) return false;
      return isInSourceYear(b.date || b.createdAt);
    });
  const approvedBillsTotal = validBills.reduce((sum, b) => sum + (Number(b.totalAmount || b.amount || 0)), 0);

  // 7. Actual Expenses & Head Expenditure Map
  const headExpenditureMap: Record<string, number> = {};
  let actualExpensesTotal = 0;
  let operationalVouchersCount = 0;

  // Aggregate from Day Book vouchers
  const branchDayBook = dayBook.filter(entry => !params.branchId || !entry.branchId || entry.branchId === params.branchId);
  const useExpenseRecords = Array.isArray(params.expenses) && params.expenses.length > 0;
  const expenseIds = new Set((params.expenses || []).map(exp => String(exp.id)));
  branchDayBook.forEach(entry => {
    if ((entry as any).status === 'Voided') return;
    if (!isInSourceYear(entry.date) || entry.voucherType === 'Receipt' || entry.voucherType === 'Contra') return;
    // Expenses are the operational source of record when present; day-book copies are
    // used only as a fallback, preventing the same transaction being counted twice.
    if (useExpenseRecords && (entry.sourceType === 'expense' || (entry.sourceId && expenseIds.has(String(entry.sourceId))))) return;
    operationalVouchersCount++;
    const amt = Number(entry.amount || 0);
    const debitAcc = String(entry.debitAccount || '').trim();
    const headCode = String(entry.accountHead || '').trim();

    if (amt > 0) {
      actualExpensesTotal += amt;
      if (headCode) {
        headExpenditureMap[headCode] = (headExpenditureMap[headCode] || 0) + amt;
      }
      if (debitAcc) {
        headExpenditureMap[debitAcc] = (headExpenditureMap[debitAcc] || 0) + amt;
      }
    }
  });

  // Also include settled expense items
  if (useExpenseRecords) {
    (params.expenses || []).forEach(exp => {
      if ((params.branchId && exp.branchId && exp.branchId !== params.branchId) || exp.status === 'Cancelled' || exp.status === 'Draft' || !isInSourceYear(exp.date)) return;
      const amt = Number(exp.amount || 0);
      actualExpensesTotal += amt;
      const head = String(exp.budgetHead || exp.category || '').trim();
      if (head) {
        headExpenditureMap[head] = (headExpenditureMap[head] || 0) + amt;
      }
    });
  }

  // Ensure baseline fallback for demo if zero
  return {
    financialYear: currentFY,
    sourceFinancialYear: prevFY,
    fetchDate: new Date().toISOString(),
    fetchTimestamp: Date.now(),
    institutionName: params.institutionName || (params.branchId ? `Branch ${params.branchId}` : 'Institutional Branch'),
    branchId: params.branchId,

    actualExpensesTotal,
    operationalVouchersCount: Math.max(operationalVouchersCount, dayBook.length),

    tallyPosition: {
      totalDebit,
      totalCredit,
      netBalance: totalDebit - totalCredit,
      activeLedgersCount: allAccounts.length,
    },

    bankBalances: {
      totalAvailable: totalAvailableBankFunds,
      bankCount: bankAccountsList.length,
      accounts: bankAccountsList,
    },

    salaryExpenditure: {
      totalSalarySpent,
      activeStaffCount,
      monthlyAverage: monthlySalaryAvg,
    },

    feeCollections: {
      totalFeesCollected,
      receiptsCount: validReceipts.length,
    },

    advancesPosition: {
      totalSanctioned,
      totalSettled,
      outstandingAdvance,
      pendingCount,
      invarianceNote: 'Advances are strictly tracked as separate asset receivables and NOT counted as expenses until settled.',
    },

    purchaseAndBills: {
      totalProcurement: approvedBillsTotal,
      billCount: validBills.length,
      approvedBillsTotal,
    },

    headExpenditureMap,
  };
}

/**
 * Applies Finance snapshot actuals to a BudgetDocument:
 * - Updates previous-year actual expenditure without touching proposed budget estimates.
 * - Records audit metadata (source FY, data-fetch timestamp).
 */
export function applyFinanceActualsToBudget(
  budget: BudgetDocument,
  snapshot: FinanceDataSnapshot
): BudgetDocument {
  const sourceFY = snapshot.sourceFinancialYear;
  const updatedHeads = budget.heads.map(h => {
    // Check if head expenditure map has a matching key for this head
    const matchedExpenditure =
      snapshot.headExpenditureMap[h.headCode] ||
      snapshot.headExpenditureMap[h.englishName] ||
      snapshot.headExpenditureMap[h.headId] ||
      0;

    const existingHist = { ...(h.historicalYears || {}) };
    if (matchedExpenditure > 0) {
      existingHist[sourceFY] = matchedExpenditure;
    }

    return {
      ...h,
      historicalYears: existingHist,
      actualOpening: matchedExpenditure > 0 ? matchedExpenditure : h.actualOpening,
    };
  });

  return {
    ...budget,
    heads: updatedHeads,
    financeDataFetchedAt: snapshot.fetchDate,
    financeSourceFY: snapshot.sourceFinancialYear,
    updatedAt: new Date().toISOString(),
  };
}
