'use client';

import * as React from 'react';
import Link from 'next/link';
import { format } from 'date-fns';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
  Activity, 
  ArrowRight, 
  CalendarCheck, 
  CalendarClock, 
  Fingerprint, 
  Users, 
  Sparkles, 
  CheckCircle2, 
  Building2, 
  Clock, 
  Cpu, 
  CalendarDays,
  FileSpreadsheet,
  AlertTriangle,
  Layers,
  Settings2
} from 'lucide-react';
import { cn } from '@/lib/utils';

export function AttendanceWorkforceOverview({ 
  unmappedCount = 0,
  onNavigateTab,
}: { 
  unmappedCount?: number;
  onNavigateTab?: (tab: string) => void;
}) {
  const { employees = [], leaveRequests = [], currentBranchId, currentUserProfile } = useData();
  const [isChecklistDismissed, setIsChecklistDismissed] = React.useState(false);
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

  const staffWithBiometricId = branchEmployees.filter(e => Boolean(e.biometricId)).length;
  const biometricCoveragePercent = branchEmployees.length > 0 
    ? Math.round((staffWithBiometricId / branchEmployees.length) * 100) 
    : 0;

  // Guided Readiness Checklist for Attendance & Leave Hub (like Fee Hub)
  const checklistItems = React.useMemo(() => [
    {
      id: 'biometric',
      title: 'Biometric Terminals',
      description: staffWithBiometricId > 0 
        ? `${staffWithBiometricId}/${branchEmployees.length} staff mapped (${biometricCoveragePercent}%).` 
        : 'Configure the cloud webhook or use desktop device sync.',
      done: staffWithBiometricId > 0,
      actionLabel: 'Devices & Setup',
      targetTab: 'biometric-upload',
    },
    {
      id: 'shifts',
      title: 'Shift Timings & Rules',
      description: 'Morning grace period, minimum hours, and half-day limits.',
      done: true,
      actionLabel: 'Rules & Shifts',
      targetTab: 'attendance-rules',
    },
    {
      id: 'holidays',
      title: 'Punjab & SGPC Ledger Calendar',
      description: 'Official gurpurabs & state gazetted holidays synchronized.',
      done: true,
      actionLabel: 'Holidays Calendar',
      targetTab: 'institutional-holidays',
    },
    {
      id: 'leaves',
      title: 'Leave Approval Queue',
      description: pendingLeaves.length > 0 
        ? `${pendingLeaves.length} application(s) awaiting action.` 
        : 'All leave requests processed.',
      done: pendingLeaves.length === 0,
      actionLabel: 'Leave Desk',
      targetTab: 'leave-desk',
    },
    {
      id: 'matrix',
      title: 'Monthly Muster Matrix',
      description: 'Verify payable days and commit attendance into Salary Calculator.',
      done: unmappedCount === 0,
      actionLabel: 'Audit Matrix',
      targetTab: 'detailed-report',
    },
  ], [staffWithBiometricId, branchEmployees.length, biometricCoveragePercent, pendingLeaves.length, unmappedCount]);

  const completedStages = checklistItems.filter(item => item.done).length;

  return (
    <section className="space-y-6">
      {/* Top Banner — Grand Fee Hub Style */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 bg-gradient-to-r from-slate-950 via-[#0a2338] to-slate-950 text-white p-7 md:p-8 rounded-3xl shadow-xl relative overflow-hidden border border-slate-800">
        <div className="absolute top-0 right-0 w-96 h-96 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="space-y-2 relative z-10">
          <div className="flex items-center gap-2 text-teal-300 font-black uppercase tracking-[0.2em] text-[11px]">
            <Building2 className="h-4 w-4" />
            SGPC Ledger Institutional Workforce & Biometrics Bureau
          </div>
          <h1 className="text-2xl md:text-4xl font-black tracking-tight text-white flex items-center gap-3">
            Attendance Desk
            <Badge className="bg-teal-500/20 text-teal-300 border border-teal-500/30 text-[10px] font-black uppercase px-2.5 py-0.5 rounded-lg">
              Live Biometrics
            </Badge>
          </h1>
          <p className="text-slate-300 text-xs md:text-sm max-w-3xl font-medium">
            Centralized biometric hardware synchronization, live time-clock punch ingestion, gazetted Punjab & SGPC Ledger Gurpurab holiday calendars, and integrated 3-stage leave workflows with automated draft salary push.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 relative z-10 shrink-0">
          {onNavigateTab && (
            <Button 
              onClick={() => onNavigateTab('leave-desk')}
              className="h-10 rounded-2xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 text-white font-black text-xs uppercase px-4 shadow-lg active:scale-95 transition-all gap-1.5"
            >
              <CalendarClock className="h-4 w-4" /> Leave Desk
              {pendingLeaves.length > 0 && (
                <span className="ml-1 px-1.5 py-0.5 rounded-full text-[9px] bg-white text-slate-900 font-black">
                  {pendingLeaves.length}
                </span>
              )}
            </Button>
          )}
          <Button asChild variant="outline" className="h-10 rounded-2xl border-white/20 bg-white/5 font-bold text-xs text-white hover:bg-white/10 hover:text-white px-4">
            <Link href="/dashboard/staff-documents">Staff Directory</Link>
          </Button>
          <Button asChild variant="outline" className="h-10 rounded-2xl border-white/20 bg-white/5 font-bold text-xs text-white hover:bg-white/10 hover:text-white px-4">
            <Link href="/dashboard/salary">Salary Desk</Link>
          </Button>
        </div>
      </div>

      {/* Guided Workflow & Operational Readiness Checklist (Matching Fee Hub) */}
      {!isChecklistDismissed && (
        <Card className="rounded-3xl border border-teal-200/80 bg-gradient-to-r from-teal-50/60 via-emerald-50/40 to-white shadow-xs overflow-hidden">
          <CardHeader className="py-3.5 px-6 border-b border-teal-200/50 bg-teal-100/30 flex flex-row items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-teal-600 text-white flex items-center justify-center font-black shadow-xs">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <CardTitle className="text-sm font-black text-slate-900">
                    Attendance Desk Operational Readiness Checklist
                  </CardTitle>
                  <Badge variant="outline" className="text-[10px] font-black border-teal-300 bg-teal-50 text-teal-800">
                    {completedStages} of {checklistItems.length} Stages Ready
                  </Badge>
                </div>
                <CardDescription className="text-xs text-slate-600 mt-0.5">
                  Institutional setup and audit sequence for branch accountants, superintendents, and HR managers.
                </CardDescription>
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsChecklistDismissed(true)}
              className="text-xs font-bold text-slate-500 hover:text-slate-800 hover:bg-teal-100/50 rounded-xl"
            >
              Dismiss
            </Button>
          </CardHeader>
          <CardContent className="p-4 md:p-5">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
              {checklistItems.map((item, idx) => (
                <div
                  key={item.id}
                  className={cn(
                    "p-3.5 rounded-2xl border transition-all flex flex-col justify-between",
                    item.done 
                      ? "border-emerald-200 bg-white/95 shadow-xs" 
                      : "border-amber-200 bg-white shadow-xs"
                  )}
                >
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Stage {idx + 1}</span>
                      {item.done ? (
                        <Badge className="bg-emerald-100 text-emerald-800 border-none text-[9px] font-black uppercase px-2 py-0.5 gap-1">
                          <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Complete
                        </Badge>
                      ) : (
                        <Badge className="bg-amber-100 text-amber-800 border-none text-[9px] font-black uppercase px-2 py-0.5">
                          Action Required
                        </Badge>
                      )}
                    </div>
                    <h4 className="text-xs font-black text-slate-900 leading-snug">{item.title}</h4>
                    <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">{item.description}</p>
                  </div>
                  {onNavigateTab ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onNavigateTab(item.targetTab)}
                      className="mt-3 w-full h-8 rounded-xl text-[10px] font-black uppercase tracking-wider border-slate-200 hover:bg-teal-50 hover:text-teal-900 text-slate-700"
                    >
                      {item.actionLabel} <ArrowRight className="h-3 w-3 ml-1" />
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* 4 Primary High-Impact Metric Cards (Matching Fee Hub 4-card layout) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* 1. Staff Workforce Scope */}
        <Card className="relative overflow-hidden rounded-3xl border-slate-200/80 bg-gradient-to-br from-white via-teal-50/20 to-white shadow-xs hover:shadow-md transition-all">
          <div className="absolute top-0 right-0 h-24 w-24 translate-x-6 -translate-y-6 rounded-full bg-teal-400/10 blur-xl pointer-events-none" />
          <CardHeader className="pb-2 pt-5 px-6">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Workforce</span>
              <div className="h-9 w-9 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-xs">
                <Users className="h-4 w-4" />
              </div>
            </div>
          </CardHeader>
          <CardContent className="px-6 pb-5">
            <div className="text-2xl lg:text-3xl font-black tracking-tight text-slate-900 tabular-nums">
              {branchEmployees.length} <span className="text-base font-bold text-slate-400">Staff</span>
            </div>
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-xs font-bold">
              <span className="text-slate-500 font-medium">Biometric Tagged:</span>
              <span className="text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md font-black">{biometricCoveragePercent}% Active</span>
            </div>
          </CardContent>
        </Card>

        {/* 2. On Leave Today */}
        <Card className="relative overflow-hidden rounded-3xl border-slate-200/80 bg-gradient-to-br from-white via-amber-50/20 to-white shadow-xs hover:shadow-md transition-all">
          <div className="absolute top-0 right-0 h-24 w-24 translate-x-6 -translate-y-6 rounded-full bg-amber-400/10 blur-xl pointer-events-none" />
          <CardHeader className="pb-2 pt-5 px-6">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">On Leave Today</span>
              <div className="h-9 w-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-xs">
                <CalendarCheck className="h-4 w-4" />
              </div>
            </div>
          </CardHeader>
          <CardContent className="px-6 pb-5">
            <div className="text-2xl lg:text-3xl font-black tracking-tight text-slate-900 tabular-nums">
              {onLeaveToday.length} <span className="text-base font-bold text-slate-400">Members</span>
            </div>
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-xs font-bold">
              <span className="text-slate-500 font-medium">Daily Roster Status:</span>
              <span className="text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md font-black">Authorized</span>
            </div>
          </CardContent>
        </Card>

        {/* 3. Leave Applications Pending */}
        <Card className="relative overflow-hidden rounded-3xl border-slate-200/80 bg-gradient-to-br from-white via-blue-50/20 to-white shadow-xs hover:shadow-md transition-all">
          <div className="absolute top-0 right-0 h-24 w-24 translate-x-6 -translate-y-6 rounded-full bg-blue-400/10 blur-xl pointer-events-none" />
          <CardHeader className="pb-2 pt-5 px-6">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Leave Actions</span>
              <div className="h-9 w-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
                <CalendarClock className="h-4 w-4" />
              </div>
            </div>
          </CardHeader>
          <CardContent className="px-6 pb-5">
            <div className="text-2xl lg:text-3xl font-black tracking-tight text-slate-900 tabular-nums">
              {pendingLeaves.length} <span className="text-base font-bold text-slate-400">Pending</span>
            </div>
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-xs font-bold">
              <span className="text-slate-500 font-medium">Branch Action:</span>
              <span className="text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md font-black">
                {awaitingBranch > 0 ? `${awaitingBranch} Ready` : 'Up to date'}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* 4. Unmapped Biometric Exceptions */}
        <Card className="relative overflow-hidden rounded-3xl border-slate-200/80 bg-gradient-to-br from-white via-rose-50/20 to-white shadow-xs hover:shadow-md transition-all">
          <div className="absolute top-0 right-0 h-24 w-24 translate-x-6 -translate-y-6 rounded-full bg-rose-400/10 blur-xl pointer-events-none" />
          <CardHeader className="pb-2 pt-5 px-6">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Biometric Exceptions</span>
              <div className="h-9 w-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shadow-xs">
                <Fingerprint className="h-4 w-4" />
              </div>
            </div>
          </CardHeader>
          <CardContent className="px-6 pb-5">
            <div className="text-2xl lg:text-3xl font-black tracking-tight text-slate-900 tabular-nums">
              {unmappedCount} <span className="text-base font-bold text-slate-400">Unmapped</span>
            </div>
            <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-bold">
              <span className="text-slate-500 font-medium">Sync Status:</span>
              {unmappedCount > 0 ? (
                <Badge className="bg-rose-500 text-white font-black text-[10px] px-2 py-0.5 rounded-lg animate-pulse">
                  Requires Mapping
                </Badge>
              ) : (
                <span className="text-xs font-bold text-emerald-600">All mapped ✓</span>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
