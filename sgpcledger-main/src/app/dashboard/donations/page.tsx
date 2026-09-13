import { Metadata } from 'next';
import { DonationsClient } from './donations-client';

export const metadata: Metadata = {
  title: 'Donations & Golak | SGPC Ledger',
  description: 'Manage offerings, donations, and Golak counts',
};

export default function DonationsPage() {
  return <DonationsClient />;
}
