'use client';
import MonthlySummaryReport from '../../advances/summary-report';
import { useSearchParams } from 'next/navigation';
import * as React from 'react';
import { Suspense } from 'react';
import { Loader2 } from 'lucide-react';

export const dynamic = 'force-dynamic';

function MonthlySummaryContent() {
    const searchParams = useSearchParams();
    const userId = searchParams.get('userId') || undefined;

    return <MonthlySummaryReport userId={userId} />;
}

export default function MonthlySummaryReportPage() {
  return (
    <Suspense fallback={
        <div className="flex h-[60svh] w-full items-center justify-center">
            <div className="flex flex-col items-center gap-4 text-slate-900">
                <Loader2 className="h-10 w-10 animate-spin text-primary opacity-20" />
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground animate-pulse">Syncing Multi-Month Audit...</p>
            </div>
        </div>
    }>
      <MonthlySummaryContent />
    </Suspense>
  )
}
