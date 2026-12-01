import type { BudgetDocument } from '@/types/budget-builder';
import type { AccountHead } from '@/lib/types';

/** Build stable institution account identities from an approved budget. */
export function buildBudgetChartAccounts(budget: BudgetDocument, branchId: string): AccountHead[] {
  const institution = String(budget.institutionId || branchId).trim();
  const institutionKey = institution.toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 100);
  const now = new Date().toISOString();

  return (budget.heads || []).map((head) => {
    const approvedAmount = Number(head.approvedAmount ?? head.proposedAmount ?? 0) || 0;
    // Support heads remain fund/equity accounts until an institution's policy
    // explicitly classifies them as grant income.
    const category: AccountHead['category'] = head.category === 'income'
      ? 'Income'
      : head.category === 'pl_support'
        ? 'Equity'
        : 'Expense';
    const name = String(head.punjabiName || head.englishName || head.headCode).trim();
    return {
      id: `budget-${institutionKey}-${String(head.headId || head.headCode).replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 100)}`,
      code: String(head.headCode || head.headId).slice(0, 40),
      name,
      punjabiName: head.punjabiName || undefined,
      category,
      subCategory: String(head.subCategory || (category === 'Income' ? 'Budget Income' : category === 'Equity' ? 'Institutional Support' : 'Budget Expense')),
      accountGroup: category === 'Income' ? 'Income' : category === 'Equity' ? 'Capital & Fund Ledgers' : 'Expense',
      openingBalance: 0,
      balanceType: 'Dr',
      currentBalance: 0,
      description: `Generated from approved budget ${budget.budgetId} (${budget.financialYear}); English name: ${head.englishName || name}`,
      isActive: true,
      status: 'Active',
      branchId,
      createdAt: now,
      source: 'approved_budget',
      budgetId: budget.budgetId,
      budgetHeadId: head.headId,
      financialYear: budget.financialYear,
      approvedAmount,
      proposedAmount: Number(head.proposedAmount) || 0,
      revisedAmount: approvedAmount,
    } as AccountHead;
  });
}
