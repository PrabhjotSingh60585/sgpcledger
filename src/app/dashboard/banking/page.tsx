import { redirect } from 'next/navigation';

// Legacy route: all banking workflows now live inside Accounts Management.
export default function BankingPage() {
  redirect('/dashboard/accounts');
}
