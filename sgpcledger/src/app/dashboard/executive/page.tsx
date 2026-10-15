import { Metadata } from 'next';
import { ExecutiveDashboardClient } from './executive-dashboard-client';

export const metadata: Metadata = {
  title: 'Executive Secretariat Dashboard | SGPC Ledger',
  description: 'Centralized administrative monitoring, high-level approvals, and multi-institution consolidated financial governance for the Secretary and Directorate.',
};

export default function ExecutiveDashboardPage() {
  return <ExecutiveDashboardClient />;
}
