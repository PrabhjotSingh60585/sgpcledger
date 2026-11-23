'use client';

import { TallyDirectExpensesLedger } from '@/components/expenses/tally-direct-expenses-ledger';

/**
 * Historical ERP expense records remain untouched in Firestore for audit.
 * This operational route now presents only posted and mapped Tally expenses.
 * Any manual expense or deletion UI was deliberately removed from this route.
 */
export default function ExpensesPage() {
  return (
    <main className="mx-auto max-w-[1600px] space-y-6 pb-16">
      <TallyDirectExpensesLedger />
    </main>
  );
}
