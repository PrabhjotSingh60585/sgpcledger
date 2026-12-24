import * as React from 'react';
import { Metadata } from 'next';
import { ContractsClient } from './contracts-client';

export const metadata: Metadata = {
  title: 'Contracts | SGPC Ledger',
  description: 'Vendor contracts with version hash, milestones and renewal reminders.',
};

export default function ContractsPage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-sm font-bold text-slate-500">Loading contract register...</div>}>
      <ContractsClient />
    </React.Suspense>
  );
}
