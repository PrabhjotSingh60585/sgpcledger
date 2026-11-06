'use client';

import * as React from 'react';
import Link from 'next/link';
import { format } from 'date-fns';
import { useData } from '@/context/data-context';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Activity, ArrowRight, CalendarCheck, CalendarClock, Fingerprint, Users } from 'lucide-react';

export function AttendanceWorkforceOverview({ unmappedCount = 0 }: { unmappedCount?: number }) {
  const { employees = [], leaveRequests = [], currentBranchId } = useData();
  const today = format(new Date(), 'yyyy-MM-dd');

  const branchEmployees = React.useMemo(
    () => currentBranchId ? employees.filter((employee) => employee.branchId === currentBranchId) : employees,
    [employees, currentBranchId]
  );
  const branchEmployeeIds = React.useMemo(
    () => new Set(branchEmployees.map((employee) => employee.id).filter(Boolean)),
    [branchEmployees]
  );
  const branchLeaves = React.useMemo(
    () => currentBranchId
      ? leaveRequests.filter((leave) => leave.branchId === currentBranchId || branchEmployeeIds.has(leave.employeeId))
      : leaveRequests,
    [leaveRequests, currentBranchId, branchEmployeeIds]
  );

  const pendingLeaves = branchLeaves.filter((leave) =>
    leave.status === 'Pending' || leave.status === 'HR_Verified' ||
    leave.stage === 'HR_Review' || leave.stage === 'Branch_Review'
  );
  const onLeaveToday = branchLeaves.filter((leave) => {
    if (leave.status !== 'Approved') return false;
    const start = String(leave.startDate || '').slice(0, 10);
    const end = String(leave.endDate || '').slice(0, 10);
    return Boolean(start && end && start <= today && end >= today);
  });
  const awaitingBranch = branchLeaves.filter((leave) =>
    leave.status === 'HR_Verified' || leave.stage === 'Branch_Review'
  ).length;

  const metrics = [
    { label: 'Staff records', value: branchEmployees.length, detail: 'In this attendance scope', icon: Users, tone: 'text-slate-700 bg-slate-100' },
    { label: 'On leave today', value: onLeaveToday.length, detail: 'Approved leave applications', icon: CalendarCheck, tone: 'text-amber-700 bg-amber-50' },
    { label: 'Leave actions pending', value: pendingLeaves.length, detail: awaitingBranch ? `${awaitingBranch} awaiting branch approval` : 'HR / branch review queue', icon: CalendarClock, tone: 'text-blue-700 bg-blue-50' },
    { label: 'Unmapped punches', value: unmappedCount, detail: 'Biometric records to resolve', icon: Fingerprint, tone: 'text-rose-700 bg-rose-50' },
  ];

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-gradient-to-r from-slate-950 via-slate-900 to-teal-950 p-5 text-white shadow-sm md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-teal-300">
            <Activity className="h-4 w-4" /> Workforce operations
          </div>
          <h2 className="mt-2 text-xl font-black tracking-tight md:text-2xl">Attendance & Leave Control Centre</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-300">A shared view of staff attendance operations, leave approvals and biometric exceptions.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild className="rounded-xl bg-white font-bold text-slate-900 hover:bg-slate-100">
            <Link href="/dashboard/leaves">Open Leave Desk <ArrowRight className="ml-2 h-4 w-4" /></Link>
          </Button>
          <Button asChild variant="outline" className="rounded-xl border-white/30 bg-white/5 font-bold text-white hover:bg-white/10 hover:text-white">
            <Link href="/dashboard/staff-documents">Staff Directory</Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(({ label, value, detail, icon: Icon, tone }) => (
          <Card key={label} className="rounded-2xl border-slate-200 shadow-sm">
            <CardContent className="flex items-start justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">{label}</p>
                <p className="mt-2 text-3xl font-black tabular-nums text-slate-950">{value}</p>
                <p className="mt-1 text-xs text-slate-500">{detail}</p>
              </div>
              <span className={`rounded-xl p-2.5 ${tone}`}><Icon className="h-5 w-5" /></span>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="rounded-2xl border-slate-200 shadow-sm">
        <CardContent className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-3">
            <span className="rounded-xl bg-emerald-50 p-2.5 text-emerald-700"><CalendarCheck className="h-5 w-5" /></span>
            <div>
              <p className="font-bold text-slate-900">Connected leave workflow</p>
              <p className="mt-1 text-sm text-slate-600">Staff request → HR verification → branch approval → attendance and payroll review.</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="rounded-lg border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-600">One staff directory</Badge>
            <Badge variant="outline" className="rounded-lg border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-600">Shared approval queue</Badge>
            <Button asChild variant="ghost" size="sm" className="font-bold text-teal-700 hover:text-teal-800">
              <Link href="/dashboard/leaves">Review requests <ArrowRight className="ml-1 h-4 w-4" /></Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
