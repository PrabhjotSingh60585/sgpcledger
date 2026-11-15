import TallyIntegrationPage from '@/app/dashboard/accounts/tally-integration/page';

export const metadata = {
  title: 'Accounting Integration | SGPC Ledger',
  description: 'TallyPrime, ERP integration, live gateway connector, ledger mapping, and automated sync desk.',
};

export default function AccountingIntegrationRoute() {
  return <TallyIntegrationPage />;
}
