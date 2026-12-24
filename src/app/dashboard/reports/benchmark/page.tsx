import * as React from 'react';
import { Metadata } from 'next';
import { BenchmarkClient } from './benchmark-client';

export const metadata: Metadata = {
  title: 'Institutional Benchmarking | SGPC Ledger',
  description: 'Normalised KPI cohorts across branches with small-group suppression.',
};

export default function BenchmarkPage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-sm font-bold text-slate-500">Loading benchmarking...</div>}>
      <BenchmarkClient />
    </React.Suspense>
  );
}
