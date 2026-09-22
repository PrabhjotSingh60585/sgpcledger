import { Metadata } from 'next';
import { FleetClient } from './fleet-client';

export const metadata: Metadata = {
  title: 'Fleet & Transport Logistics | SGPC Ledger',
  description: 'Manage institutional vehicles, fuel expenses, trip logs, and maintenance schedules.',
};

export default function FleetPage() {
  return <FleetClient />;
}
