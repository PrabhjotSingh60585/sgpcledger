'use client';
import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useData } from '@/context/data-context';
import { AdminMultiBranchApprovalsHub } from '@/components/dashboard/admin-multi-branch-approvals';
import { AdminItgControlCentres } from '@/components/dashboard/admin-itg-control-centres';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Activity, ArrowUpRight, Building2, ChartNoAxesCombined, ClipboardCheck,
  Download, FileBarChart, Landmark, LockKeyhole, MessageSquare,
  Package, ShieldCheck, Users, Wallet, Banknote, CalendarDays, BookOpen, AlertTriangle,
} from 'lucide-react';
import { ADMIN_SLIDES } from '@/lib/admin-slides';
import { useLanguage } from '@/context/language-context';
import { adminTaskPunjabi } from '@/lib/admin-task-punjabi';
import { resolveBranchKeys, matchesBranchKeys } from '@/lib/branch-alias-resolver';
import { isAdminPending, isReturned } from '@/lib/admin-review-queue';

type ModuleLink = { title: string; description: string; href: string; icon: React.ElementType; tag?: string };
const groups: { id: string; title: string; description: string; items: ModuleLink[] }[] = [
  {
    id: 'institution',
    title: 'Institution & Branches',
    description: 'Institution-wide visibility, branch onboarding, identity and operational readiness.',
    items: [
      { title: 'Branch Directory', description: 'Review branch profiles, contact details and operating status.', href: '/dashboard/schools-directory', icon: Building2 },
      { title: 'Users & Access', description: 'Inspect user accounts, portal roles and delegated permissions.', href: '/dashboard/user-management', icon: Users },
      { title: 'Branch Setup', description: 'Review institutional and branch configuration.', href: '/dashboard/settings', icon: Landmark },
      { title: 'School Enquiries', description: 'Review prospective admissions and branch enquiry follow-ups.', href: '/dashboard/school-inquiries', icon: MessageSquare },
      { title: 'Institutional Operations', description: 'Review branch operational readiness and institutional tasks.', href: '/dashboard/institutional-operations', icon: Activity },
    ],
  },
  {
    id: 'finance',
    title: 'Finance & Accounting',
    description: 'Review financial operations and route each transaction through the accounting workflow.',
    items: [
      { title: 'Financial Reports', description: 'Open consolidated reports and branch-level statements.', href: '/dashboard/reports', icon: FileBarChart },
      { title: 'Budget Allocation', description: 'Review budgets, allocations and utilization.', href: '/dashboard/budgets', icon: Wallet },
      { title: 'Fee Approval', description: 'Verify, audit, and approve institutional fee collections and concessions.', href: '/dashboard/fee-management', icon: Banknote },
      { title: 'Salary Approval', description: 'Verify, audit, and approve institutional salary batches.', href: '/dashboard/salary', icon: Banknote },
      { title: 'Financial Accounting Centre', description: 'Unified workspace for accounts, Tally integration, journals, reconciliation and ledger reports.', href: '/dashboard/accounts', icon: Landmark },
      { title: 'Advances', description: 'Review staff advances, recovery and settlement workflows.', href: '/dashboard/advances', icon: Wallet },
      { title: 'Grants', description: 'Review grant records, allocation and utilization.', href: '/dashboard/grant', icon: Banknote },
      { title: 'Bill Approval', description: 'Verify, audit, and approve institutional bill submissions.', href: '/dashboard/bill-management', icon: ClipboardCheck },
    ],
  },
  {
    id: 'people',
    title: 'Workforce & Staff Administration',
    description: 'Institutional oversight of staff rosters, leave applications and employee service records.',
    items: [
      { title: 'Staff Directory', description: 'Review staff dossiers, service records and workforce deployment.', href: '/dashboard/staff-documents', icon: Users },
      { title: 'Leave Management', description: 'Review leave applications and institutional attendance status.', href: '/dashboard/leaves', icon: CalendarDays },
      { title: 'Service Book & Dossiers', description: 'Inspect employee qualifications and verification dossiers.', href: '/dashboard/staff-documents?tab=service-book', icon: BookOpen },
    ],
  },
  {
    id: 'operations',
    title: 'Procurement & Operations',
    description: 'Track requests, approvals, dispatches and institutional correspondence.',
    items: [
      { title: 'Approval Policies', description: 'Inspect configured workflow stages and approval rules.', href: '/dashboard/workflows', icon: ClipboardCheck },
      { title: 'DAK & Dispatch Hub', description: 'Manage institutional correspondence and dispatch tracking.', href: '/dashboard/communication?tab=dispatch', icon: MessageSquare },
      { title: 'Store & Inventory', description: 'Open stock, store and asset operations.', href: '/dashboard/inventory', icon: Package },
      { title: 'Fleet Management', description: 'Review transport fleet and vehicle operations.', href: '/dashboard/fleet', icon: Package },
      { title: 'Library Management', description: 'Open institutional library records and circulation.', href: '/dashboard/library', icon: BookOpen },
      { title: 'Institutional Communication', description: 'Review notices, messages, dispatch and acknowledgements.', href: '/dashboard/communication', icon: MessageSquare },
    ],
  },
  {
    id: 'governance',
    title: 'Audit, Reports & Governance',
    description: 'Separate read/review, operational approval and technical governance responsibilities.',
    items: [
      { title: 'Institutional Audit Desk', description: 'Review cross-branch source records. This desk is read-only.', href: '/dashboard?tab=data-access', icon: ShieldCheck, tag: 'Read only' },
      { title: 'Audit Reports', description: 'Review financial, operational and compliance reporting.', href: '/dashboard/reports', icon: ChartNoAxesCombined },
      { title: 'Security & Permissions', description: 'Inspect role assignments and permission boundaries.', href: '/dashboard/user-management', icon: LockKeyhole },
    ],
  },
];

function Metric({ label, value, hint, icon: Icon }: { label: string; value: number | string; hint: string; icon: React.ElementType }) {
  return <Card className="rounded-2xl border-border/70 shadow-sm"><CardContent className="flex items-start justify-between gap-3 p-4 md:p-5"><div className="min-w-0"><p className="text-xs font-semibold text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-black tracking-tight tabular-nums">{value}</p><p className="mt-1 text-[11px] text-muted-foreground">{hint}</p></div><div className="rounded-xl bg-primary/10 p-2.5 text-primary"><Icon className="h-5 w-5" /></div></CardContent></Card>;
}

export function AdminInstitutionalControlCentre() {
  const data = useData();
  const router = useRouter();
  const searchParams = useSearchParams();

  const requested = searchParams.get('tab') || 'overview';
  const { isPunjabi } = useLanguage();
  const [search, setSearch] = React.useState('');
  const deferredSearch = React.useDeferredValue(search);
  const [visibleLimit, setVisibleLimit] = React.useState(50);
  const aliases: Record<string, string> = {
    'data-access': '/dashboard/schools-directory?tab=records',
    records: '/dashboard/schools-directory?tab=records',
    auditor: '/dashboard/auditor',
    audit: '/dashboard/auditor',
    reports: '/dashboard/reports',
  };
  const destination = Object.hasOwn(aliases, requested) ? aliases[requested] : undefined;
  React.useEffect(() => {
    if (destination) router.replace(destination);
  }, [destination, router]);

  React.useEffect(() => {
    setVisibleLimit(50);
  }, [requested, deferredSearch]);

  const command = React.useMemo(() => ADMIN_SLIDES.find(slide => slide.id === 'command')!, []);
  const tabs = React.useMemo(
    () => command.tabs.map(tab => ({ ...tab, key: new URL(tab.href!, 'https://local').searchParams.get('tab') || 'overview' })),
    [command]
  );
  const active = React.useMemo(
    () => tabs.find(tab => tab.key === requested)?.key || 'overview',
    [tabs, requested]
  );

  const { branches, approvalRequests } = data;
  const scope = data.selectedUserIdForAdmin;
  const q = active === 'overview' ? '' : deferredSearch.trim().toLowerCase();

  const keys = React.useMemo(
    () => (scope ? resolveBranchKeys(scope, { branches, allUsers: data.safeNonAdminUsers }) : null),
    [scope, branches, data.safeNonAdminUsers]
  );

  const institutions = React.useMemo(
    () =>
      branches.filter(
        b =>
          (!keys || matchesBranchKeys(b, keys, b.id)) &&
          (!q || [b.branchName, b.id, b.branchId].some(v => String(v ?? '').toLowerCase().includes(q)))
      ),
    [branches, keys, q]
  );

  const requests = React.useMemo(
    () =>
      approvalRequests.filter(
        r =>
          !q ||
          [r.referenceTitle, r.referenceId, r.module, r.branchId].some(v =>
            String(v ?? '').toLowerCase().includes(q)
          )
      ),
    [approvalRequests, q]
  );

  const pending = React.useMemo(
    () => requests.filter(r => isAdminPending(r, data.currentUser?.uid)),
    [requests, data.currentUser?.uid]
  );
  const exceptions = React.useMemo(() => requests.filter(isReturned), [requests]);

  const rows = React.useMemo(() => {
    if (active === 'action') return [...pending, ...exceptions];
    if (active === 'exceptions') return exceptions;
    if (active === 'pending') return pending;
    return [...requests].sort((a, b) =>
      (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')
    );
  }, [active, pending, exceptions, requests]);

  const pendingIdSet = React.useMemo(() => new Set(pending.map(p => p.id)), [pending]);

  const tabCounts: Record<string, number> = React.useMemo(
    () => ({
      action: pending.length + exceptions.length,
      pending: pending.length,
      exceptions: exceptions.length,
      readiness: institutions.length,
      activity: requests.length,
    }),
    [pending.length, exceptions.length, institutions.length, requests.length]
  );

  const metrics = React.useMemo(
    () => [
      { label: 'Institution readiness', count: institutions.length, href: '/dashboard?tab=readiness', icon: Building2 },
      { label: 'Pending my review', count: pending.length, href: '/dashboard?tab=approvals', icon: ClipboardCheck },
      { label: 'Returned or rejected', count: exceptions.length, href: '/dashboard?tab=approvals&queue=returned', icon: AlertTriangle },
      { label: 'Workflow activity', count: requests.length, href: '/dashboard?tab=activity', icon: Activity },
    ],
    [institutions.length, pending.length, exceptions.length, requests.length]
  );

  const handleExportCsv = React.useCallback(() => {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines =
      active === 'readiness'
        ? [
            'BranchID,BranchName,Status,PrincipalVerification',
            ...institutions.map(b =>
              [esc(b.id), esc(b.branchName || b.id), esc(b.status || ''), esc(b.principalRegistrationStatus || 'Unknown')].join(',')
            ),
          ]
        : [
            'RequestID,Title,Branch,Module,Amount,Status,UpdatedAt',
            ...rows.map(r =>
              [esc(r.id), esc(r.referenceTitle || r.referenceId), esc(r.branchId), esc(r.module), Number(r.amount || 0), esc(r.status), esc(r.updatedAt || r.createdAt || '')].join(',')
            ),
          ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sgpc-admin-${active}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [active, institutions, rows]);

  if (destination) return <p role="status">Opening workspace…</p>;
  if (requested === 'approvals') return <AdminMultiBranchApprovalsHub central key={data.currentUser?.uid} />;
  // Keep existing bookmarked module collections accessible without another sidebar.
  const legacy = groups.find(group => group.id === requested);
  if (legacy) return <section className="space-y-4">
    <h1 className="text-xl font-bold">{legacy.title}</h1>
    {legacy.id === 'operations' && <AdminItgControlCentres initialDomain="inventory" />}
    <ModuleGrid items={legacy.items} />
  </section>;

  const activeList = active === 'readiness' ? institutions : rows;
  const visibleInstitutions = institutions.slice(0, visibleLimit);
  const visibleRows = rows.slice(0, visibleLimit);

  return <section className="space-y-4">
    <header className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card p-4 sm:p-5 shadow-sm">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-card-foreground sm:text-2xl">{isPunjabi ? command.titlePa : command.titleEn}</h1>
        <p className="text-sm text-muted-foreground">{scope || 'All authorized institutions'} · Loaded branch and workflow records</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {active !== 'overview' && (
          <Button variant="outline" size="sm" onClick={handleExportCsv}>
            <Download className="mr-1.5 h-4 w-4" /> Export CSV
          </Button>
        )}
        <Button variant="outline" onClick={() => router.push('/dashboard/reports')}>Report Centre</Button>
      </div>
    </header>
    <nav className="sgpc-desktop-tabs-list inline-flex h-auto max-w-full flex-wrap items-center gap-1 rounded-md bg-muted p-1 text-muted-foreground" aria-label={isPunjabi ? command.titlePa : command.titleEn}>
      {tabs.map(tab => {
        const count = tabCounts[tab.key];
        return (
          <Link key={tab.key} href={tab.href!} scroll={false} aria-current={active === tab.key ? 'page' : undefined}
            className="sgpc-desktop-tabs-trigger inline-flex items-center gap-1.5 whitespace-nowrap rounded-sm px-3 py-1.5 text-sm font-medium transition-[color,background-color,box-shadow] hover:text-foreground aria-[current=page]:bg-background aria-[current=page]:text-foreground aria-[current=page]:shadow-sm">
            <span>{isPunjabi ? adminTaskPunjabi(tab.titleEn) : tab.titleEn}</span>
            {typeof count === 'number' && count > 0 && (
              <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-primary">{count}</span>
            )}
          </Link>
        );
      })}
    </nav>
    {data.isLoading ? <p role="status">Loading records…</p> : active === 'overview' ?
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(m => <Link key={m.href} href={m.href}><Metric label={m.label} value={m.count || '—'} hint={m.count ? 'View loaded records' : 'No records available'} icon={m.icon} /></Link>)}
      </div> :
      <Card className="divide-y">
        <div className="flex flex-wrap items-center justify-between gap-2 p-3">
          <input className="min-w-0 flex-1 rounded-lg border bg-background px-3 py-2 text-sm" type="search" value={search} onChange={e => setSearch(e.target.value)} aria-label="Search loaded records" placeholder="Search loaded records" />
          <span className="text-xs text-muted-foreground tabular-nums">{activeList.length} matching</span>
        </div>
        {active === 'readiness' ? visibleInstitutions.map(b =>
          <Link key={b.id} href={'/dashboard/schools-directory?tab=setup&institution=' + encodeURIComponent(b.id)} className="flex flex-wrap justify-between gap-2 p-4 text-sm hover:bg-muted">
            <strong>{b.branchName || b.id}</strong><span>{b.status || 'Status unavailable'} · Principal verification — {b.principalRegistrationStatus || 'Unknown'}</span>
          </Link>) : visibleRows.map(r =>
          <Link key={r.id} href={'/dashboard?tab=approvals&queue=' + (isReturned(r) ? 'returned' : pendingIdSet.has(r.id) ? 'pending' : r.approvalStage === 'secretary_education' ? 'secretary' : r.approvalStage === 'principal' ? 'pending_institutions' : 'history') + '&request=' + encodeURIComponent(r.id)}
            className="flex flex-wrap justify-between gap-2 p-4 text-sm hover:bg-muted">
            <strong>{r.referenceTitle || r.referenceId} · {r.branchId}</strong><span>{r.status} · {r.updatedAt || r.createdAt || 'Date unavailable'}</span>
          </Link>)}
        {!activeList.length && <p role="status" className="p-4">No matching records loaded.</p>}
        {activeList.length > visibleLimit && (
          <div className="flex justify-center p-3">
            <Button variant="outline" size="sm" onClick={() => setVisibleLimit(prev => prev + 50)}>
              Show more ({activeList.length - visibleLimit} remaining)
            </Button>
          </div>
        )}
      </Card>}
  </section>;
}

function ModuleGrid({ items }: { items: ModuleLink[] }) {
  return <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{items.map(item => { const Icon = item.icon; return <Card key={item.title} className="rounded-2xl transition hover:border-primary/40 hover:shadow-md"><CardContent className="flex h-full flex-col p-4"><div className="flex items-start justify-between gap-3"><div className="rounded-xl bg-primary/10 p-2.5 text-primary"><Icon className="h-5 w-5" /></div>{item.tag && <Badge variant="secondary">{item.tag}</Badge>}</div><h3 className="mt-3 text-sm font-bold">{item.title}</h3><p className="mt-1 flex-1 text-xs leading-relaxed text-muted-foreground">{item.description}</p><Button asChild variant="ghost" size="sm" className="mt-3 h-9 justify-between px-2"><Link href={item.href}>Open workspace <ArrowUpRight className="h-4 w-4" /></Link></Button></CardContent></Card>; })}</div>;
}
