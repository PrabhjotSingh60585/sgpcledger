'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import {
  AccountingIntegrationShell,
  type AccountingIntegrationTabKey,
} from '@/components/accounts/accounting-page-shell';

const loading = () => (
  <p role="status" className="rounded-lg border border-dashed bg-muted/30 px-4 py-8 text-center text-sm text-muted-foreground">
    Loading accounting workspace…
  </p>
);
const FinancialManagementCentre = dynamic(
  () => import('@/components/finance-centre/financial-management-centre').then((module) => module.FinancialManagementCentre),
  { loading }
);
const TallyWorkbench = dynamic(
  () => import('@/app/dashboard/accounts/tally-integration/page'),
  { loading }
);

export default function AccountingIntegrationDashboardPage() {
  const params = useSearchParams();
  const workspace = params.get('workspace');
  const view = params.get('view');
  const tab = params.get('tab');
  const isTally = workspace === 'tally';

  let activeTab: AccountingIntegrationTabKey = 'readiness';
  if (isTally && tab === 'three-way-recon') activeTab = 'reconciliation';
  else if (isTally) activeTab = 'tally';
  else if (view === 'mapping') activeTab = 'mapping';
  else if (view === 'exceptions' || view === 'event_log') activeTab = 'audit';

  return (
    <AccountingIntegrationShell activeTab={activeTab}>
      {isTally ? <TallyWorkbench /> : <FinancialManagementCentre />}
    </AccountingIntegrationShell>
  );
}
