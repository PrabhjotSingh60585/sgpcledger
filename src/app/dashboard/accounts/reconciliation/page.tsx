import type { Metadata } from 'next';
import { FinancialReconciliationCentre } from '@/components/accounts/financial-reconciliation-centre';
import { TallyReadinessGuard } from '@/components/accounts/tally-readiness-guard';

export const metadata: Metadata = {
  title: 'Financial Reconciliation Centre | SGPC Institutional Ledger',
  description: 'Authoritative reconciliation and transaction matching centre for Tally ERP, bank statements, and SGPC General Ledger books.',
};

export const dynamic = 'force-dynamic';

export default function FinancialReconciliationPage() {
  return (
    <div className="mx-auto w-full max-w-[1800px] p-4 sm:p-6 space-y-6">
      <TallyReadinessGuard featureName="Financial Reconciliation Centre &amp; Tally Transaction Matching">
        <FinancialReconciliationCentre />
      </TallyReadinessGuard>
    </div>
  );
}

