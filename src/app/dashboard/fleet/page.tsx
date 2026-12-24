import { Metadata } from 'next';
import { FleetClient } from './fleet-client';
import { AssetPortal } from '@/components/dashboard/admin-itg-control-centres';

export const metadata: Metadata = {
  title: 'Transport Management | SGPC Ledger',
  description: 'Manage institutional transport, vehicles, fuel expenses, trip logs, routes, and maintenance schedules.',
};

export default function FleetPage() {
  return <AssetPortal domain="transport"><FleetClient /></AssetPortal>;
}
