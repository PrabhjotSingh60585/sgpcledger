import { Suspense } from 'react';
import type { Metadata } from 'next';
import { ExecutiveDashboardClient } from '../executive/executive-dashboard-client';

export const metadata: Metadata = {
  title: 'Head Office Secretariat Portal | SGPC Ledger',
  description: 'Head Office Secretariat portal with cross-branch financial and academic oversight, audit inquiries, and official notice serving.',
};

export default function HeadOfficeDashboardPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm font-semibold text-muted-foreground">Loading Head Office Portal...</div>}>
      <ExecutiveDashboardClient forcedRole="head_office" />
    </Suspense>
  );
}
