import type { Metadata } from 'next';
import { InfrastructureClient } from './infrastructure-client';

export const metadata: Metadata = {
  title: 'Infrastructure Management | SGPC Ledger',
  description: 'Institutional property, facilities, safety, compliance and maintenance registers.',
};

export default function InfrastructurePage() {
  return <InfrastructureClient />;
}
