'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useData } from '@/context/data-context';
import { AdminMultiBranchApprovalsHub } from '@/components/dashboard/admin-multi-branch-approvals';
import { AdminInstitutionalReadDesk } from '@/components/dashboard/admin-institutional-read-desk';
import { AdminItgControlCentres } from '@/components/dashboard/admin-itg-control-centres';
import { AdminPortal4Navigation, type AdminPortalGroupKey } from '@/components/dashboard/admin-portal-4-navigation';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AuditorControlCentreView } from '@/components/dashboard/auditor-control-centre-view';
import {
  Activity, ArrowUpRight, Award, Building2, Bus, ChartNoAxesCombined, ClipboardCheck,
  FileBarChart, GraduationCap, Landmark, LockKeyhole, MessageSquare,
  Package, ShieldCheck, Users, Wallet, Banknote, CalendarDays, BookOpen, AlertTriangle,
} from 'lucide-react';

type ModuleLink = { title: string; description: string; href: string; icon: React.ElementType; tag?: string };
type AdminTab = 'overview' | 'approvals' | 'auditor' | 'records' | 'finance' | 'institution' | 'people' | 'operations' | 'governance';

const ADMIN_TABS = new Set<string>([
  'overview',
  'approvals',
  'auditor',
  'records',
  'finance',
  'institution',
  'people',
  'operations',
  'governance',
]);

function isAdminTab(value: string | null): value is AdminTab {
  return value !== null && ADMIN_TABS.has(value);
}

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
      { title: 'Fee Management', description: 'Review fee operations and collection records.', href: '/dashboard/fee-management', icon: Banknote },
      { title: 'Salary Approval', description: 'Verify, audit, and approve institutional salary batches.', href: '/dashboard/salary', icon: Banknote },
      { title: 'Accounts & Ledgers', description: 'Open the central accounting workspace, journals and ledger reports.', href: '/dashboard/accounts', icon: Landmark },
      { title: 'Advances', description: 'Review staff advances, recovery and settlement workflows.', href: '/dashboard/advances', icon: Wallet },
      { title: 'Grants', description: 'Review grant records, allocation and utilization.', href: '/dashboard/grant', icon: Banknote },
      { title: 'Bills & Expenditure', description: 'Inspect bill submissions and expenditure processing.', href: '/dashboard/bill-management', icon: ClipboardCheck },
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
  const branches = data.branches || [];
  const users = data.allUsers?.length ? data.allUsers : data.safeNonAdminUsers || [];
  const requests = data.approvalRequests || [];
  const pending = requests.filter((r: any) => String(r.status || '').toLowerCase() === 'pending');
  const openObjectionsCount = requests.filter((r: any) =>
    ['returned_for_correction', 'sent back', 'objection', 'flagged'].includes(String(r.status || '').toLowerCase())
  ).length;
  const activeBranchId = String(data.currentBranchId || '').trim();
  const activeBranchMatch = activeBranchId && activeBranchId !== 'central' && activeBranchId !== 'ALL'
    ? branches.find((b: any) => b.id === activeBranchId || b.uid === activeBranchId || b.branchCode === activeBranchId)
    : null;
  const selectedScopeLabel = activeBranchMatch
    ? String((activeBranchMatch as any).name || (activeBranchMatch as any).branchName || activeBranchId)
    : activeBranchId && activeBranchId !== 'central' && activeBranchId !== 'ALL'
      ? activeBranchId
      : 'All Authorized Institutions';
  const activeBranchCount = branches.filter((b: any) => b.status !== 'inactive' && b.isActive !== false).length;
  const [activeTab, setActiveTab] = React.useState<AdminTab>('overview');
  const [itgDomain, setItgDomain] = React.useState<'inventory' | 'transport' | 'grant'>('inventory');
  React.useEffect(() => {
    const requested = searchParams.get('tab');
    const tab = requested === 'data-access' ? 'records' : requested;
    setActiveTab(isAdminTab(tab) ? tab : 'overview');
  }, [searchParams]);
  const changeTab = (tab: string) => {
    if (!isAdminTab(tab)) return;
    const selectedTab = tab;
    setActiveTab(selectedTab);
    const query = selectedTab === 'records' ? 'data-access' : selectedTab;
    router.replace(selectedTab === 'overview' ? '/dashboard' : `/dashboard?tab=${query}`, { scroll: false });
  };

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6 pb-10">
      <div className="relative overflow-hidden rounded-3xl border bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-5 text-white shadow-lg md:p-8">
        <div className="pointer-events-none absolute -right-8 -top-10 opacity-[0.08]"><Landmark className="h-64 w-64" /></div>
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl space-y-2">
            <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.22em] text-sky-300"><ShieldCheck className="h-4 w-4" /> Central Institutional Control Centre</div>
            <h1 className="text-2xl font-black tracking-tight md:text-4xl">Auditor / Admin Portal</h1>
            <p className="max-w-2xl text-sm leading-relaxed text-slate-300">One institutional workspace for branch oversight, financial review, approvals, audit and reporting. Branch source records remain owned by their originating branch; review and sanction actions stay in their dedicated workflows.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="secondary" className="rounded-xl"><Link href="/dashboard?tab=approvals"><ClipboardCheck className="mr-2 h-4 w-4" />Open approval queue</Link></Button>
            <Button asChild variant="outline" className="rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white"><Link href="/dashboard?tab=data-access"><Activity className="mr-2 h-4 w-4" />Inspect branch records</Link></Button>
            <Button type="button" variant="outline" onClick={() => { setItgDomain('inventory'); changeTab('operations'); }} className="rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white"><Package className="mr-2 h-4 w-4" />Inventory Control</Button>
            <Button type="button" variant="outline" onClick={() => { setItgDomain('transport'); changeTab('operations'); }} className="rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white"><Bus className="mr-2 h-4 w-4" />Transport Control</Button>
            <Button type="button" variant="outline" onClick={() => { setItgDomain('grant'); changeTab('operations'); }} className="rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white"><Award className="mr-2 h-4 w-4" />Grant Control</Button>
          </div>
        </div>
        <div className="relative mt-7 grid grid-cols-2 gap-3 xl:grid-cols-4">
          <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4"><p className="text-xs text-slate-300">Branches in directory</p><p className="mt-1 text-3xl font-black tabular-nums">{branches.length}</p><p className="mt-1 text-[10px] text-slate-400">{activeBranchCount} active by available status fields</p></div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4"><p className="text-xs text-slate-300">User accounts loaded</p><p className="mt-1 text-3xl font-black tabular-nums">{users.length}</p><p className="mt-1 text-[10px] text-slate-400">Current session data scope</p></div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4"><p className="text-xs text-slate-300">Pending approval requests</p><p className="mt-1 text-3xl font-black tabular-nums">{pending.length}</p><p className="mt-1 text-[10px] text-slate-400">Across loaded workflow records</p></div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4"><p className="text-xs text-slate-300">Governance model</p><p className="mt-1 text-xl font-black">Role separated</p><p className="mt-1 text-[10px] text-slate-400">Auditor review · Secretary sanction · Developer technical</p></div>
        </div>
      </div>

      <AdminPortal4Navigation
        activeGroup={
          activeTab === 'approvals' ? 'approvals'
          : activeTab === 'finance' ? 'finance'
          : activeTab === 'operations' ? 'assets_transport'
          : activeTab === 'institution' ? 'institutions'
          : activeTab === 'people' ? 'establishment'
          : activeTab === 'governance' || activeTab === 'auditor' ? 'audit'
          : 'command'
        }
        onSelectGroup={(group: AdminPortalGroupKey) => {
          if (group === 'reports') {
            router.push('/dashboard/reports');
            return;
          }
          const map: Record<AdminPortalGroupKey, string> = {
            command: 'overview',
            institutions: 'institution',
            finance: 'finance',
            assets_transport: 'operations',
            approvals: 'approvals',
            establishment: 'people',
            audit: 'auditor',
            reports: 'auditor',
            security: 'governance',
          };
          changeTab(map[group]);
        }}
        institutionCount={branches.length}
        pendingApprovalCount={pending.length}
        openObjectionsCount={openObjectionsCount}
        selectedScopeLabel={selectedScopeLabel}
      />

      <Tabs value={activeTab} onValueChange={changeTab} className="space-y-5">
        <div className="overflow-x-auto pb-1">
          <TabsList className="inline-flex h-auto min-w-full justify-start gap-1 rounded-2xl border bg-card p-1 md:min-w-0">
            <TabsTrigger value="overview" className="rounded-xl px-4 py-2.5">Overview</TabsTrigger>
            <TabsTrigger value="approvals" className="rounded-xl px-4 py-2.5 flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-emerald-600" /> Multi-Branch Approvals</TabsTrigger>
            <TabsTrigger value="auditor" className="rounded-xl px-4 py-2.5 flex items-center gap-1.5"><AlertTriangle className="h-4 w-4 text-amber-500" /> Auditor Control Centre</TabsTrigger>
            <TabsTrigger value="records" className="rounded-xl px-4 py-2.5 flex items-center gap-1.5"><Activity className="h-4 w-4 text-sky-500" /> Branch Records</TabsTrigger>
            <TabsTrigger value="finance" className="rounded-xl px-4 py-2.5">Finance</TabsTrigger>
            <TabsTrigger value="institution" className="rounded-xl px-4 py-2.5">Institution & Branches</TabsTrigger>
            <TabsTrigger value="people" className="rounded-xl px-4 py-2.5">Workforce & Staff</TabsTrigger>
            <TabsTrigger value="operations" className="rounded-xl px-4 py-2.5">Operations</TabsTrigger>
            <TabsTrigger value="governance" className="rounded-xl px-4 py-2.5">Audit & Governance</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="overview" className="mt-0 space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric label="Branches" value={branches.length} hint="Directory records available to this session" icon={Building2} />
            <Metric label="User accounts" value={users.length} hint="Loaded user directory records" icon={Users} />
            <Metric label="Approval requests" value={requests.length} hint="Workflow records currently loaded" icon={ClipboardCheck} />
            <Metric label="Awaiting review" value={pending.length} hint="Requests marked Pending" icon={Activity} />
          </div>
          <div className="grid gap-4 xl:grid-cols-[1.35fr_1fr]">
            <Card className="rounded-2xl"><CardHeader><CardTitle className="text-base">Institutional workspaces</CardTitle><CardDescription>Choose a function to open its existing module.</CardDescription></CardHeader><CardContent className="grid gap-3 sm:grid-cols-2">{groups.map(group => <button key={group.id} onClick={() => changeTab(group.id)} className="flex items-center justify-between rounded-xl border p-4 text-left transition hover:border-primary/50 hover:bg-muted/50"><span><span className="block text-sm font-bold">{group.title}</span><span className="mt-1 block text-xs text-muted-foreground">{group.items.length} workspaces</span></span><ArrowUpRight className="h-4 w-4 text-muted-foreground" /></button>)}</CardContent></Card>
            <Card className="rounded-2xl"><CardHeader><CardTitle className="text-base">Control boundaries</CardTitle><CardDescription>Keep data ownership and institutional authority clear.</CardDescription></CardHeader><CardContent className="space-y-3 text-sm"><div className="rounded-xl bg-muted/50 p-3"><p className="font-bold">Branch & Principal</p><p className="text-xs text-muted-foreground">Create, verify and submit branch-originated operational records.</p></div><div className="rounded-xl bg-muted/50 p-3"><p className="font-bold">Auditor / Admin</p><p className="text-xs text-muted-foreground">Cross-branch inspection, financial scrutiny and first-stage approval.</p></div><div className="rounded-xl bg-muted/50 p-3"><p className="font-bold">Secretary Education</p><p className="text-xs text-muted-foreground">Final sanction where the configured approval policy requires it.</p></div><div className="rounded-xl bg-muted/50 p-3"><p className="font-bold">Developer</p><p className="text-xs text-muted-foreground">Technical governance only; no operational approval or accounting posting.</p></div></CardContent></Card>
          </div>
          <ModuleGrid items={groups.flatMap(g => g.items).slice(0, 8)} />
        </TabsContent>

        {groups.map(group => (
          <TabsContent key={group.id} value={group.id} className="mt-0 space-y-4">
            <div>
              <h2 className="text-xl font-black">{group.title}</h2>
              <p className="text-sm text-muted-foreground">{group.description}</p>
            </div>
            {group.id === 'operations' && <AdminItgControlCentres initialDomain={itgDomain} />}
            <ModuleGrid items={group.items} />
          </TabsContent>
        ))}
        <TabsContent value="approvals" className="mt-0"><AdminMultiBranchApprovalsHub /></TabsContent>
        <TabsContent value="auditor" className="mt-0"><AuditorControlCentreView /></TabsContent>
        <TabsContent value="records" className="mt-0"><AdminInstitutionalReadDesk /></TabsContent>
      </Tabs>
    </div>
  );
}

function ModuleGrid({ items }: { items: ModuleLink[] }) {
  return <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{items.map(item => { const Icon = item.icon; return <Card key={item.title} className="rounded-2xl transition hover:border-primary/40 hover:shadow-md"><CardContent className="flex h-full flex-col p-4"><div className="flex items-start justify-between gap-3"><div className="rounded-xl bg-primary/10 p-2.5 text-primary"><Icon className="h-5 w-5" /></div>{item.tag && <Badge variant="secondary">{item.tag}</Badge>}</div><h3 className="mt-3 text-sm font-bold">{item.title}</h3><p className="mt-1 flex-1 text-xs leading-relaxed text-muted-foreground">{item.description}</p><Button asChild variant="ghost" size="sm" className="mt-3 h-9 justify-between px-2"><Link href={item.href}>Open workspace <ArrowUpRight className="h-4 w-4" /></Link></Button></CardContent></Card>; })}</div>;
}
