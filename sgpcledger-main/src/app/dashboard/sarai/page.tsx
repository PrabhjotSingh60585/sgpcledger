import { Metadata } from 'next';
import { SaraiClient } from './sarai-client';

export const metadata: Metadata = {
  title: 'Sarai & Guest House | SGPC Ledger',
  description: 'Manage room inventory, pilgrim check-ins, guest identity verification, and anti-counterfeit booking slips.',
};

export default function SaraiPage() {
  return <SaraiClient />;
}
