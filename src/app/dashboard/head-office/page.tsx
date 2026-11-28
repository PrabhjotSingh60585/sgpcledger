import { Suspense } from 'react';
import type { Metadata } from 'next';
import { HeadOfficeDashboardClient } from './head-office-dashboard-client';

export const metadata: Metadata = {
  title: 'Head Office Secretariat Portal | SGPC Ledger',
  description: 'Independent Head Office Secretariat portal with departmental processing, digital file management, and institutional oversight.',
};

export default function HeadOfficeDashboardPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm font-semibold text-muted-foreground">Loading Head Office Portal...</div>}>
      <HeadOfficeDashboardClient />
    </Suspense>
  );
}
