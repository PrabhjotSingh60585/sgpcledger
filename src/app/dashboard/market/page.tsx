import * as React from 'react';
import { Metadata } from 'next';
import { MarketClient } from './market-client';

export const metadata: Metadata = {
  title: 'Demand & Quotations | SGPC Ledger',
  description: 'Collect demand, invite vendors and compare quotations. The market never places an order.',
};

export default function MarketPage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-sm font-bold text-slate-500">Loading procurement market...</div>}>
      <MarketClient />
    </React.Suspense>
  );
}
