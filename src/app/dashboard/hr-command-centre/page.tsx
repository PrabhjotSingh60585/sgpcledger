'use client';

import * as React from 'react';
import Link from 'next/link';
import { useData } from '@/context/data-context';
import {
  Activity, ArrowRight, CalendarDays, ClipboardCheck, FileCheck2,
  Fingerprint, GraduationCap, ShieldCheck, Users, Wallet, BriefcaseBusiness,
  BookOpenCheck, ChartNoAxesCombined,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

type ModuleCard = {
  title: string;
  description: string;
  href: string;
  icon: React.ElementType;
  status?: 'live' | 'planned';
};

const modules: ModuleCard[] = [
  { title: 'Staff Directory & Dossiers', description: 'Employee records, service documents, verification and profile corrections.', href: '/dashboard/staff-documents', icon: Users, status: 'live' },
  { title: 'Salary & Payroll', description: 'Salary setup, calculations, drafts, review and payroll audit.', href: '/dashboard/salary', icon: Wallet, status: 'live' },
  { title: 'Staff Attendance Desk', description: 'Offline attendance imports, attendance rules, shifts and monthly matrix.', href: '/dashboard/attendance', icon: Fingerprint, status: 'live' },
  { title: 'Leave Management', description: 'HR review, branch approval, staff balances, audit history and absence calendar.', href: '/dashboard/leaves', icon: CalendarDays, status: 'live' },
  { title: 'Users & Access', description: 'Staff login accounts, onboarding, roles, permissions and two-factor security.', href: '/dashboard/user-management', icon: ShieldCheck, status: 'live' },
  { title: 'HR Reports', description: 'Open consolidated salary and staff reporting.', href: '/dashboard/reports?category=Salary%20%26%20Staff', icon: ChartNoAxesCombined, status: 'live' },
];

const plannedWorkflows = [
  { title: 'Recruitment & Vacancy Management', description: 'Sanctioned posts, requisitions, applicant pipeline, interview records and appointment approvals.', icon: BriefcaseBusiness },
  { title: 'Employee Service Book', description: 'A unified chronology for joining, confirmation, transfers, promotions, increments and relieving. Reuse the existing staff dossier as the source record.', icon: BookOpenCheck },
  { title: 'Performance & Training', description: 'Appraisals, teacher observations, induction workshops, training certificates and development plans.', icon: GraduationCap },
];

function MetricCard({ label, value, helper, icon: Icon, href }: {
  label: string; value: number | string; helper: string; icon: React.ElementType; href: string;
}) {
  return (
    <Link href={href} className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl">
      <Card className="h-full rounded-2xl border-slate-200/80 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md">
        <CardContent className="flex items-start justify-between gap-3 p-4 md:p-5">
          <div className="min-w-0">
            <p className="text-xs font-bold text-muted-foreground">{label}</p>
            <p className="mt-2 text-2xl font-black tracking-tight tabular-nums">{value}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">{helper}</p>
          </div>
          <span className="rounded-xl bg-primary/10 p-2.5 text-primary"><Icon className="h-5 w-5" /></span>
        </CardContent>
      </Card>
    </Link>
  );
}

export default function HRCommandCentrePage() {
  const { allUsers, salaries, leaveRequests, staffDocuments, currentUserProfile, isLoading } = useData();

  const pendingSalaries = React.useMemo(
    () => (salaries || []).filter((item: any) => item.status === 'submitted').length,
    [salaries]
  );
  const pendingLeaves = React.useMemo(
    () => (leaveRequests || []).filter((item: any) => item.status === 'Pending' || item.status === 'HR_Verified').length,
    [leaveRequests]
  );
  const pendingDocuments = React.useMemo(
    () => (staffDocuments || []).filter((item: any) => item.status === 'Pending').length,
    [staffDocuments]
  );

  if (isLoading) {
    return <div className="flex min-h-[50vh] items-center justify-center text-sm text-muted-foreground">Loading workforce information…</div>;
  }

  return (
    <main className="w-full space-y-6 pb-8">
      <header className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 p-5 text-white shadow-sm md:flex-row md:items-end md:justify-between md:p-7">
        <div className="max-w-2xl space-y-2">
          <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.22em] text-indigo-200">
            <Activity className="h-4 w-4" /> Workforce administration
          </div>
          <h1 className="text-2xl font-black tracking-tight md:text-3xl">HR Command Centre</h1>
          <p className="text-sm leading-relaxed text-slate-300">
            One operational entry point for staff records, attendance, leave, payroll, access and HR reporting.
          </p>
          {currentUserProfile?.branchId && (
            <p className="text-xs font-semibold text-indigo-200">Branch scope: {currentUserProfile.branchId}</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild className="rounded-xl bg-white text-slate-900 hover:bg-slate-100">
            <Link href="/dashboard/staff-documents">Open staff dossiers <ArrowRight className="ml-2 h-4 w-4" /></Link>
          </Button>
          <Button asChild variant="outline" className="rounded-xl border-white/30 bg-white/5 text-white hover:bg-white/10 hover:text-white">
            <Link href="/dashboard/reports?category=Salary%20%26%20Staff">HR reports</Link>
          </Button>
        </div>
      </header>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="User accounts in directory" value={allUsers?.length ?? 0} helper="Account count, not verified employee headcount" icon={Users} href="/dashboard/user-management" />
        <MetricCard label="Submitted salary items" value={pendingSalaries} helper="Awaiting payroll review" icon={Wallet} href="/dashboard/salary?tab=review" />
        <MetricCard label="Leave items awaiting action" value={pendingLeaves} helper="Pending or HR-verified requests" icon={CalendarDays} href="/dashboard/leaves" />
        <MetricCard label="Documents awaiting verification" value={pendingDocuments} helper="Staff dossier verification queue" icon={FileCheck2} href="/dashboard/staff-documents" />
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-black tracking-tight">HR operational modules</h2>
            <p className="text-xs text-muted-foreground">Open the existing source module for each workflow.</p>
          </div>
          <Badge variant="outline" className="rounded-lg">Live module links</Badge>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {modules.map(({ title, description, href, icon: Icon }) => (
            <Link key={href} href={href} className="group block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <Card className="h-full rounded-2xl border-slate-200/80 transition-all group-hover:border-primary/40 group-hover:shadow-md">
                <CardHeader className="flex flex-row items-start gap-3 space-y-0 p-4">
                  <span className="rounded-xl bg-primary/10 p-2.5 text-primary"><Icon className="h-5 w-5" /></span>
                  <div className="min-w-0 flex-1">
                    <CardTitle className="text-sm font-extrabold">{title}</CardTitle>
                    <CardDescription className="mt-1 text-xs leading-relaxed">{description}</CardDescription>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1" />
                </CardHeader>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-black tracking-tight">Next HR workflow expansions</h2>
          <p className="text-xs text-muted-foreground">These require dedicated data models, approval rules and audit trails before they can be treated as operational modules.</p>
        </div>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {plannedWorkflows.map(({ title, description, icon: Icon }) => (
            <Card key={title} className="rounded-2xl border-dashed border-slate-300 bg-slate-50/70">
              <CardContent className="space-y-3 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-xl bg-slate-200 p-2 text-slate-700"><Icon className="h-5 w-5" /></span>
                  <Badge variant="secondary" className="rounded-lg">Design required</Badge>
                </div>
                <div>
                  <h3 className="text-sm font-extrabold">{title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <Card className="rounded-2xl border-indigo-200 bg-indigo-50/60">
        <CardContent className="flex flex-col gap-3 p-4 md:flex-row md:items-center">
          <ClipboardCheck className="h-5 w-5 shrink-0 text-indigo-700" />
          <div className="flex-1">
            <p className="text-sm font-extrabold text-indigo-950">Data integrity rule</p>
            <p className="text-xs leading-relaxed text-indigo-900/80">
              The dashboard reports source-module counts only. It does not create employee records or approve payroll, leave or document changes. Those actions remain in their authorised workflows.
            </p>
          </div>
          <Button asChild variant="outline" className="rounded-xl border-indigo-300 bg-white">
            <Link href="/dashboard/attendance">Attendance controls <ArrowRight className="ml-2 h-4 w-4" /></Link>
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
