'use client';

import { Suspense, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useData } from '@/context/data-context';
import { getUnifiedReportCatalog } from '@/lib/reporting/unified-report-catalog';
import { canOpenProductionReport, resolveReportInstitutionScope } from '@/lib/reporting/report-permission-engine';

const DEDICATED_REPORTS = new Map(getUnifiedReportCatalog().flatMap((report) => {
  const path = report.href?.split('?')[0];
  return path?.startsWith('/dashboard/reports/') && !report.id.startsWith('fee_recon_') ? [[path, report] as const] : [];
}));

function ReportRouteAccess({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const context = useData();
  if (pathname === '/dashboard/reports') return children;
  if (context.isProfileLoading) return null;

  const report = DEDICATED_REPORTS.get(pathname);
  const requestedInstitution = params.get('userId');
  const authorized = report && canOpenProductionReport(report, context) &&
    (!requestedInstitution || resolveReportInstitutionScope(context, requestedInstitution).allowed);

  if (authorized) return children;
  return (
    <section className="rounded-lg border bg-card p-6" aria-labelledby="report-unavailable">
      <h1 id="report-unavailable" className="text-lg font-semibold">Report unavailable</h1>
      <p className="mt-2 text-sm text-muted-foreground">This report is unavailable for your current role or institution.</p>
      <Link className="mt-4 inline-block text-sm font-medium text-primary hover:underline" href="/dashboard/reports">Open Report Centre</Link>
    </section>
  );
}

export default function ReportsLayout({ children }: { children: ReactNode }) {
  return <Suspense><ReportRouteAccess>{children}</ReportRouteAccess></Suspense>;
}
