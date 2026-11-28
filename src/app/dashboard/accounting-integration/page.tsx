'use client';

import * as React from 'react';
import { AccountingIntegrationV3Shell } from '@/components/accounting/accounting-integration-v3-shell';

export default function AccountingIntegrationDashboardPage() {
  return (
    <div className="space-y-6 pb-20 max-w-[1600px] mx-auto text-slate-900 animate-in fade-in duration-300">
      <AccountingIntegrationV3Shell />
    </div>
  );
}
