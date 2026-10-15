import { Metadata } from 'next';
import { Suspense } from 'react';
import { ExecutiveDashboardClient } from './executive-dashboard-client';

export const metadata: Metadata = {
  title: 'Executive Secretariat Dashboard | SGPC Ledger',
  description: 'Centralized administrative monitoring, high-level approvals, and multi-institution consolidated financial governance for the Secretary and Directorate.',
};

export default function ExecutiveDashboardPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm font-semibold text-muted-foreground">Loading Executive Secretariat Portal...</div>}>
      <ExecutiveDashboardClient />
    </Suspense>
  );
}
