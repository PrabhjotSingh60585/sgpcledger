import { Metadata } from 'next';
import { FleetClient } from './fleet-client';

export const metadata: Metadata = {
  title: 'Transport Management | SGPC Ledger',
  description: 'Manage institutional transport, vehicles, fuel expenses, trip logs, routes, and maintenance schedules.',
};

export default function FleetPage() {
  return <FleetClient />;
}
