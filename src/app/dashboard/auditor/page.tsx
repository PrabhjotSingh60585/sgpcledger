'use client';

import * as React from 'react';
import Link from 'next/link';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { AlertTriangle, ArrowRight, ClipboardCheck, FileSearch, Landmark, Wallet } from 'lucide-react';

/**
 * Read-first institutional audit landing page.
 * The authenticated portal role remains "admin"; Auditor is the portal label.
 * This page summarizes the currently loaded workspace data and links to existing
 * modules. It does not claim server-side verification or mutate financial records.
 */
export default function AuditorControlCentrePage() {
  const {
    currentUserRole,
    currentUserProfile,
    approvalRequests = [],
    salaries = [],
    advances = [],
    employees = [],
    isProfileLoading,
  } = useData();

  const isAdmin = String(currentUserRole || currentUserProfile?.role || '').toLowerCase() === 'admin';
  const [showAll, setShowAll] = React.useState(false);

  if (isProfileLoading) {
    return <main className="p-6"><p className="text-sm text-muted-foreground">Loading Auditor Control Centre…</p></main>;
  }

  if (!isAdmin) {
    return (
      <main className="mx-auto max-w-3xl p-6">
        <Card><CardHeader><CardTitle>Auditor access required</CardTitle></CardHeader>
          <CardContent className="text-sm text-muted-foreground">This workspace is available to accounts assigned the existing admin authentication role.</CardContent>
        </Card>
      </main>
    );
  }

  const pendingApprovals = approvalRequests.filter((item: any) => ['pending', 'submitted', 'under_review'].includes(String(item.status || '').toLowerCase()));
  const submittedSalaries = salaries.filter((item: any) => ['submitted', 'pending', 'in_summary'].includes(String(item.status || '').toLowerCase()));
  const pendingAdvances = advances.filter((item: any) => ['pending', 'in_summary', 'submitted'].includes(String(item.status || '').toLowerCase()));
  const visibleApprovals = showAll ? pendingApprovals : pendingApprovals.slice(0, 8);

  const links = [
    { title: 'Branch approvals', description: 'Review records at the current workflow stage.', href: '/dashboard?tab=approvals', icon: ClipboardCheck },
    { title: 'Salary audit', description: 'Compare payroll submissions and employee records.', href: '/dashboard/reports/salary-audit', icon: Wallet },
    { title: 'Advance review', description: 'Inspect pending advance requests and recoveries.', href: '/dashboard/advances', icon: FileSearch },
    { title: 'Bills approval', description: 'Review bills using the configured approval workflow.', href: '/dashboard/bills-approval', icon: Landmark },
  ];

  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 p-4 md:p-8">
      <section className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-600">Central oversight · Read-first workspace</p>
          <h1 className="mt-2 text-2xl font-black tracking-tight md:text-3xl">Auditor Control Centre</h1>
          <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
            Review branch submissions, spot exceptions and open the existing approval and audit modules.
            Portal name is Auditor; the underlying authentication role remains admin.
          </p>
        </div>
        <Badge variant="outline" className="w-fit">Audit workspace</Badge>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Pending workflow items', value: pendingApprovals.length, note: 'Approval requests', icon: ClipboardCheck },
          { label: 'Payroll to inspect', value: submittedSalaries.length, note: 'Submitted / pending salary records', icon: Wallet },
          { label: 'Advances to inspect', value: pendingAdvances.length, note: 'Pending advance records', icon: Landmark },
          { label: 'Employee records loaded', value: employees.length, note: 'Loaded workspace count; not a verified institution total', icon: FileSearch },
        ].map(({ label, value, note, icon: Icon }) => (
          <Card key={label}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-semibold">{label}</CardTitle><Icon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent><div className="text-3xl font-black tabular-nums">{value}</div><p className="mt-1 text-xs text-muted-foreground">{note}</p></CardContent>
          </Card>
        ))}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        {links.map(({ title, description, href, icon: Icon }) => (
          <Card key={href} className="transition-shadow hover:shadow-md">
            <CardContent className="flex items-center gap-4 p-5">
              <div className="rounded-xl bg-indigo-500/10 p-3 text-indigo-600"><Icon className="h-5 w-5" /></div>
              <div className="min-w-0 flex-1"><h2 className="font-bold">{title}</h2><p className="mt-1 text-sm text-muted-foreground">{description}</p></div>
              <Link href={href} aria-label={`Open ${title}`} className="rounded-lg p-2 hover:bg-muted"><ArrowRight className="h-4 w-4" /></Link>
            </CardContent>
          </Card>
        ))}
      </section>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <div><CardTitle>Pending approval queue</CardTitle><p className="mt-1 text-sm text-muted-foreground">A convenience view of requests already loaded by the app.</p></div>
          <button type="button" onClick={() => setShowAll(value => !value)} className="text-sm font-semibold text-indigo-600 hover:underline">
            {showAll ? 'Show fewer' : 'Show all'}
          </button>
        </CardHeader>
        <CardContent>
          {visibleApprovals.length === 0 ? (
            <div className="flex items-center gap-3 rounded-xl border border-dashed p-5 text-sm text-muted-foreground">
              <AlertTriangle className="h-5 w-5 shrink-0" />No pending items are present in the currently loaded approval data.
            </div>
          ) : (
            <div className="space-y-2">
              {visibleApprovals.map((item: any, index: number) => (
                <div key={String(item.id || item.requestId || index)} className="flex flex-col gap-2 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div><p className="font-semibold">{String(item.title || item.type || item.module || 'Approval request')}</p>
                    <p className="text-xs text-muted-foreground">{[item.branchName || item.branchId, item.createdByName || item.createdBy, item.reference || item.id].filter(Boolean).join(' · ') || 'Branch/reference details not provided in loaded record'}</p>
                  </div>
                  <Badge variant="secondary">{String(item.status || 'Unknown')}</Badge>
                </div>
              ))}
            </div>
          )}
          <p className="mt-4 text-xs text-muted-foreground">Counts reflect data exposed to the current client session. They are not a substitute for server-authorized consolidated queries, and no financial action is executed from this overview.</p>
        </CardContent>
      </Card>
    </main>
  );
}
