import { Metadata } from 'next';
import { BudgetsClient } from './budgets-client';

export const metadata: Metadata = {
  title: 'Budget vs Actuals | SGPC Ledger',
  description: 'Manage fiscal budget allocations, track expenditure burn rates, and control financial variance.',
};

export default function BudgetsPage() {
  return <BudgetsClient />;
}
