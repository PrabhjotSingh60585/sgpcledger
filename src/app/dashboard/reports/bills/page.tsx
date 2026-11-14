'use client';

import * as React from 'react';
import { Suspense } from 'react';
import { PurchaseBillReportsHub } from '@/components/reports/purchase-bill-reports-hub';
import { Loader2 } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default function BillReportPage() {
  return (
    <div className="space-y-6 text-slate-900">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between border-b pb-4">
        <div>
          <h1 className="text-2xl font-black uppercase tracking-tight md:text-3xl text-slate-900">
            Purchase Bill &amp; Store Dossier Reports
          </h1>
          <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-0.5">
            Institutional Invoice Evidence, Physical Store Receipts &amp; Audit Dossier Hub
          </p>
        </div>
      </div>

      <Suspense fallback={
        <div className="flex h-[60svh] w-full items-center justify-center">
          <div className="flex flex-col items-center gap-4 text-slate-900">
            <Loader2 className="h-10 w-10 animate-spin text-primary opacity-20" />
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground animate-pulse">Syncing Evidence Archive...</p>
          </div>
        </div>
      }>
        <PurchaseBillReportsHub />
      </Suspense>
    </div>
  );
}

