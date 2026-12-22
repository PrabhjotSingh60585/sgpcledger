'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CalendarClock,
  Cloud,
  FileCheck2,
  Fingerprint,
  Wallet,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useData } from '@/context/data-context';
import { cn } from '@/lib/utils';

/**
 * Attendance Desk 2.0 — Cross-Module Integration Command Bar
 *
 * Connects the 4 core attendance-driven ERP workflows from one live view:
 *  1. Biometric Cloud Centre 2.0  (raw device logs & ID mapping)
 *  2. Leave Management             (pending & approved leaves, separate from absence)
 *  3. Timetable Studio 2.0         (substitution & vacant-period coordination)
 *  4. Salary Approval              (verified attendance → payable days)
 *
 * Strictly zero fake/demo numbers — computed solely from live branch-scoped `useData()`.
 */
export function AttendanceDeskIntegrationsBar() {
  const data = useData() as unknown as Record<string, unknown>;
  const { currentBranchId, currentUserProfile } = useData();
  const activeBranch = String(currentBranchId || currentUserProfile?.branchId || '').trim();

  const stats = React.useMemo(() => {
    const scope = (arr: unknown): Record<string, unknown>[] => {
      if (!Array.isArray(arr)) return [];
      return (arr as Record<string, unknown>[]).filter(
        (r) => !activeBranch || !r.branchId || String(r.branchId) === activeBranch
      );
    };

    const employees = scope(data.employees || data.staff);
    const mappedBiometric = employees.filter((e) =>
      Boolean(String(e.biometricId || e.biometricCode || e.empCode || '').trim())
    ).length;

    const leaves = scope(data.leaveRequests || data.leaves);
    const pendingLeaves = leaves.filter((l) =>
      ['pending', 'submitted', 'in_review'].includes(String(l.status || '').toLowerCase())
    ).length;
    const approvedLeaves = leaves.filter(
      (l) => String(l.status || '').toLowerCase() === 'approved'
    ).length;

    const teachingStaff = employees.filter(
      (e) =>
        e.employeeCategory === 'Teaching' ||
        Boolean(e.isTeacher) ||
        /teacher|lecturer|professor|instructor|headmaster|principal|educator/i.test(
          String(e.designation || '')
        )
    ).length;

    const salaries = scope(data.salaries);
    const pendingSalaries = salaries.filter(
      (s) => !['approved', 'paid', 'disbursed', 'locked'].includes(String(s.status || '').toLowerCase())
    ).length;

    const bioLogsCount = Array.isArray(data.biometricData) ? data.biometricData.length : 0;

    return {
      totalEmployees: employees.length,
      mappedBiometric,
      unmappedBiometric: Math.max(0, employees.length - mappedBiometric),
      pendingLeaves,
      approvedLeaves,
      teachingStaff,
      pendingSalaries,
      salariesTotal: salaries.length,
      bioLogsCount,
    };
  }, [activeBranch, data]);

  const cards = [
    {
      title: 'Biometric Cloud 2.0',
      metric: `${stats.mappedBiometric} / ${stats.totalEmployees}`,
      sub:
        stats.unmappedBiometric > 0
          ? `${stats.unmappedBiometric} staff missing biometric ID`
          : 'All staff biometric IDs mapped',
      badge: `${stats.bioLogsCount} logs`,
      href: '/dashboard/attendance?tab=biometric',
      icon: Cloud,
      topAccent: 'border-t-emerald-500',
      iconClass: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
    },
    {
      title: 'Leave Integration',
      metric: `${stats.pendingLeaves} pending`,
      sub: `${stats.approvedLeaves} approved (separate from absence)`,
      badge: 'Live Sync',
      href: '/dashboard/leaves',
      icon: FileCheck2,
      topAccent: stats.pendingLeaves > 0 ? 'border-t-amber-500' : 'border-t-teal-500',
      iconClass: 'bg-amber-50 text-amber-700 ring-amber-100',
    },
    {
      title: 'Timetable Studio 2.0',
      metric: `${stats.teachingStaff} faculty`,
      sub: 'Clash-free substitution & period checks',
      badge: 'Auto-Plan',
      href: '/dashboard/timetable?tab=substitution',
      icon: CalendarClock,
      topAccent: 'border-t-indigo-500',
      iconClass: 'bg-indigo-50 text-indigo-700 ring-indigo-100',
    },
    {
      title: 'Salary Approval Link',
      metric: `${stats.pendingSalaries} draft`,
      sub: `${stats.salariesTotal} payroll record(s) in scope`,
      badge: 'Payroll Ready',
      href: '/dashboard/salary',
      icon: Wallet,
      topAccent: 'border-t-blue-500',
      iconClass: 'bg-blue-50 text-blue-700 ring-blue-100',
    },
  ];

  return (
    <section
      aria-label="Attendance Desk Integrations"
      className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      {/* Executive Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-slate-950 via-[#0f2744] to-emerald-950 px-5 py-3.5 text-white">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-300/30 bg-emerald-500/20 text-emerald-300 shadow-xs">
            <Fingerprint className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-sm font-black tracking-tight text-white">
              Attendance Desk 2.0 — Connected Workforce Integrations
            </h2>
            <p className="text-[11px] font-medium text-slate-300">
              Biometric punches · Leave approvals · Timetable substitutions · Salary calculations{activeBranch ? ` · Branch ${activeBranch}` : ''}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="border-emerald-300/40 bg-emerald-500/15 text-[10px] font-bold text-emerald-100">
            Live DB · No Demo Data
          </Badge>
        </div>
      </div>

      {/* Elevated 4-Card Integration Strip */}
      <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.title}
              href={card.href}
              className={cn(
                'group flex flex-col justify-between gap-2.5 rounded-xl border border-slate-200/90 border-t-[3px] bg-slate-50/40 p-3.5 transition-all hover:-translate-y-0.5 hover:bg-white hover:shadow-md dark:border-slate-800 dark:bg-slate-950/40',
                card.topAccent
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    {card.title}
                  </p>
                  <p className="mt-1 truncate text-lg font-black tabular-nums text-slate-950 dark:text-white">
                    {card.metric}
                  </p>
                </div>
                <span
                  className={cn(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1',
                    card.iconClass
                  )}
                >
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate font-medium text-muted-foreground">{card.sub}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
