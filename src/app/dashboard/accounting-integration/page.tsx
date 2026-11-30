'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
const loading = () => <p role="status" className="p-4">Loading accounting workspace…</p>;
const FinancialManagementCentre = dynamic(() => import('@/components/finance-centre/financial-management-centre').then(module => module.FinancialManagementCentre), { loading });
const TallyWorkbench = dynamic(() => import('@/app/dashboard/accounts/tally-integration/page'), { loading });

export default function AccountingIntegrationDashboardPage() {
  const tally = useSearchParams().get('workspace') === 'tally';
  return (
    <div className="space-y-6 pb-20 max-w-[1600px] mx-auto text-slate-900 animate-in fade-in duration-300">
      {tally ? <TallyWorkbench /> : <FinancialManagementCentre />}
    </div>
  );
}
