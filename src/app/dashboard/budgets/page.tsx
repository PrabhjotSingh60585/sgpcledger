import * as React from 'react';
import { Metadata } from 'next';
import { BudgetsClient } from './budgets-client';

export const metadata: Metadata = {
  title: 'Budget Management 3.0 | EduLedger',
  description: 'Institutional Budget Planning, Sanctioning, Commitment Control, and Official EduLedger Proforma Centre.',
};

export default function BudgetsPage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-sm font-bold text-slate-500">Loading Budget Management Control Centre...</div>}>
      <BudgetsClient />
    </React.Suspense>
  );
}
