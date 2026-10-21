import { Suspense } from 'react';
import type { Metadata } from 'next';
import { ExecutiveDashboardClient } from '../executive/executive-dashboard-client';

export const metadata: Metadata = {
  title: 'Assistant Director Portal | SGPC Ledger',
  description: 'Assistant Director dashboard with the current Secretary Education approval and oversight permissions.',
};

export default function AssistantDirectorDashboardPage() {
  return <Suspense fallback={<div className="p-8 text-center text-sm font-semibold text-muted-foreground">Loading Assistant Director Portal...</div>}><ExecutiveDashboardClient /></Suspense>;
}
