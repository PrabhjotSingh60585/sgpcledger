import { redirect } from 'next/navigation';

/** Keep the legacy Banking reconciliation URL pointed at the canonical BRS workspace. */
export default function BankingReconciliationRedirect() {
  redirect('/dashboard/brs');
}
