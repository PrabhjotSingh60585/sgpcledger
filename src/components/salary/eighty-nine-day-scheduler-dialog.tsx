'use client';

import React, { useState, useMemo } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Printer,
  CalendarDays,
  ShieldCheck,
  RefreshCw,
  Sun,
  Flame,
  ArrowRight,
  Info,
  CalendarCheck,
  Download,
  Mail,
  Send,
  Loader2,
} from 'lucide-react';
import {
  generateAnnual89DaySchedule,
  format89DayDate,
  format89DayShortDate,
  toDateString,
  getFinancialYearStartDate,
} from '@/lib/eighty-nine-days';
import { Employee, EightyNineDayCycle, HolidayItem } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { send89DayContractNotificationAction } from '@/app/actions';

interface EightyNineDaySchedulerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee?: Employee | null;
  initialStartDate?: string;
  customHolidays?: (HolidayItem | string)[];
  onApplySchedule?: (schedule: {
    startDate: string;
    endDate: string;
    cycles: EightyNineDayCycle[];
  }) => void;
  branchName?: string;
}

export function EightyNineDaySchedulerDialog({
  open,
  onOpenChange,
  employee,
  initialStartDate,
  customHolidays = [],
  onApplySchedule,
  branchName = 'SGPC Educational / Institutional Branch',
}: EightyNineDaySchedulerDialogProps) {
  const { toast } = useToast();

  const defaultStart = useMemo(() => {
    if (initialStartDate) return initialStartDate.split('T')[0];
    if (employee?.contractStartDate) return employee.contractStartDate.split('T')[0];
    return toDateString(new Date());
  }, [initialStartDate, employee]);

  const [startDate, setStartDate] = useState<string>(defaultStart);
  const [totalCycles, setTotalCycles] = useState<number>(4);
  const [breakWorkingDays, setBreakWorkingDays] = useState<number>(2);
  const [includePunjabGovt, setIncludePunjabGovt] = useState<boolean>(true);
  const [includeSgpc, setIncludeSgpc] = useState<boolean>(true);
  const [isSendingEmail, setIsSendingEmail] = useState<string | null>(null);

  const handleSendBreakEmail = async (cycle: EightyNineDayCycle) => {
    const targetEmail = employee?.officialEmail || employee?.personalEmail || employee?.email;
    if (!targetEmail) {
      toast({
        variant: 'destructive',
        title: 'Email Address Missing',
        description: `Please configure an email address in ${employee?.name || 'Staff'}'s dossier profile.`,
      });
      return;
    }
    setIsSendingEmail(`break-${cycle.cycleNumber}`);
    try {
      const res = await send89DayContractNotificationAction({
        type: 'break_reminder',
        employeeName: employee?.name || 'Staff Member',
        recipientEmail: targetEmail,
        designation: employee?.designation || 'Staff',
        cycleNumber: cycle.cycleNumber,
        contractEndDate: format89DayDate(cycle.endDate),
        breakStartDate: format89DayShortDate(cycle.breakStartDate),
        breakEndDate: format89DayShortDate(cycle.breakEndDate),
        nextCycleStartDate: format89DayDate(cycle.nextCycleStartDate),
        branchName,
      });
      if (res.isLiveEmailSent) {
        toast({
          title: 'Break Reminder Sent',
          description: `Delivered 89-day break notification to ${targetEmail}.`,
        });
      } else {
        toast({
          variant: 'destructive',
          title: 'Email Notice',
          description: res.error || 'Failed to dispatch email.',
        });
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message });
    } finally {
      setIsSendingEmail(null);
    }
  };

  const handleSendJoiningEmail = async (cycle: EightyNineDayCycle) => {
    const targetEmail = employee?.officialEmail || employee?.personalEmail || employee?.email;
    if (!targetEmail) {
      toast({
        variant: 'destructive',
        title: 'Email Address Missing',
        description: `Please configure an email address in ${employee?.name || 'Staff'}'s dossier profile.`,
      });
      return;
    }
    setIsSendingEmail(`join-${cycle.cycleNumber}`);
    try {
      const res = await send89DayContractNotificationAction({
        type: 'joining_reminder',
        employeeName: employee?.name || 'Staff Member',
        recipientEmail: targetEmail,
        designation: employee?.designation || 'Staff',
        cycleNumber: (cycle.cycleNumber || 1) + 1,
        nextCycleStartDate: format89DayDate(cycle.nextCycleStartDate),
        reportingTime: '09:00 AM',
        branchName,
      });
      if (res.isLiveEmailSent) {
        toast({
          title: 'Re-Joining Notice Sent',
          description: `Delivered next cycle resumption notice to ${targetEmail}.`,
        });
      } else {
        toast({
          variant: 'destructive',
          title: 'Email Notice',
          description: res.error || 'Failed to dispatch email.',
        });
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message });
    } finally {
      setIsSendingEmail(null);
    }
  };

  // Sync when dialog opens or defaults change
  React.useEffect(() => {
    if (open) {
      if (initialStartDate) {
        setStartDate(initialStartDate.split('T')[0]);
      } else if (employee?.contractStartDate) {
        setStartDate(employee.contractStartDate.split('T')[0]);
      } else {
        setStartDate(toDateString(new Date()));
      }
    }
  }, [open, initialStartDate, employee]);

  // Compute full annual schedule
  const scheduleResult = useMemo(() => {
    if (!startDate) return null;
    return generateAnnual89DaySchedule({
      startDate,
      totalCycles,
      breakWorkingDays,
      customHolidays,
      includePunjabGovtHolidays: includePunjabGovt,
      includeSgpcHolidays: includeSgpc,
    });
  }, [startDate, totalCycles, breakWorkingDays, customHolidays, includePunjabGovt, includeSgpc]);

  const handleApply = () => {
    if (!scheduleResult || scheduleResult.cycles.length === 0) return;
    const cycle1 = scheduleResult.cycles[0];
    if (onApplySchedule) {
      onApplySchedule({
        startDate: cycle1.startDate,
        endDate: cycle1.endDate,
        cycles: scheduleResult.cycles,
      });
    }
    toast({
      title: '89-Day Schedule Computed & Applied',
      description: `Contract set: ${format89DayShortDate(cycle1.startDate)} to ${format89DayShortDate(
        cycle1.endDate
      )} (89 Days). Next resumption: ${format89DayShortDate(cycle1.nextCycleStartDate)}.`,
    });
    onOpenChange(false);
  };

  const handlePrint = () => {
    if (!scheduleResult) return;
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      toast({
        title: 'Pop-up Blocked',
        description: 'Please allow pop-ups to print the 89-Day Contract Ledger.',
        variant: 'destructive',
      });
      return;
    }

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>89-Day Contract Annual Service Ledger - ${employee?.name || 'Staff'}</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Cinzel:wght@700&family=Inter:wght@400;600;700&display=swap');
            body {
              font-family: 'Inter', sans-serif;
              padding: 24px;
              color: #0f172a;
              background: #fff;
            }
            .header {
              text-align: center;
              border-bottom: 2px solid #0f172a;
              padding-bottom: 12px;
              margin-bottom: 20px;
            }
            .inst-title {
              font-family: 'Cinzel', serif;
              font-size: 18pt;
              font-weight: bold;
              letter-spacing: 1px;
              color: #0f172a;
              margin: 0;
            }
            .sub-title {
              font-size: 11pt;
              color: #475569;
              margin-top: 4px;
              font-weight: 600;
              text-transform: uppercase;
            }
            .staff-card {
              background: #f8fafc;
              border: 1px solid #e2e8f0;
              border-radius: 8px;
              padding: 12px 16px;
              margin-bottom: 20px;
              display: grid;
              grid-template-columns: 1fr 1fr 1fr;
              gap: 12px;
              font-size: 10pt;
            }
            .staff-card div b {
              color: #334155;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin-top: 10px;
              font-size: 9.5pt;
            }
            th, td {
              border: 1px solid #cbd5e1;
              padding: 8px 10px;
              text-align: left;
            }
            th {
              background: #0f172a;
              color: #fff;
              font-weight: 600;
              text-transform: uppercase;
              font-size: 8.5pt;
              letter-spacing: 0.5px;
            }
            tr:nth-child(even) {
              background: #f8fafc;
            }
            .badge-active {
              background: #dcfce7;
              color: #166534;
              padding: 2px 6px;
              border-radius: 4px;
              font-weight: 700;
              font-size: 8pt;
            }
            .break-reason {
              font-size: 8pt;
              color: #64748b;
              margin-top: 3px;
            }
            .footer {
              margin-top: 40px;
              display: flex;
              justify-content: space-between;
              padding-top: 20px;
              font-size: 10pt;
            }
            .sig-line {
              border-top: 1px solid #475569;
              width: 200px;
              text-align: center;
              padding-top: 4px;
            }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="inst-title">${branchName}</div>
            <div class="sub-title">Official 89-Day Contractual Service & Tenure Ledger</div>
            <div style="font-size: 9pt; color: #64748b; margin-top: 4px;">Formulated under SGPC Service Rules & Punjab Working Break Regulations</div>
          </div>

          <div class="staff-card">
            <div><b>Staff Name:</b> ${employee?.name || 'General / Proposed'}</div>
            <div><b>Designation:</b> ${employee?.designation || 'Staff'}</div>
            <div><b>Contract Type:</b> 89 Days Contractual</div>
            <div><b>Session Start:</b> ${format89DayDate(scheduleResult.sessionStartDate)}</div>
            <div><b>Session End:</b> ${format89DayDate(scheduleResult.sessionEndDate)}</div>
            <div><b>Mandatory Break:</b> ${breakWorkingDays} Working Days (Sundays/Holidays Excluded)</div>
          </div>

          <table>
            <thead>
              <tr>
                <th style="width: 8%;">Cycle</th>
                <th style="width: 25%;">Tenure Period (89 Days)</th>
                <th style="width: 25%;">Break Period & Audit</th>
                <th style="width: 22%;">Next Resumption</th>
                <th style="width: 20%;">Status</th>
              </tr>
            </thead>
            <tbody>
              ${scheduleResult.cycles
                .map(
                  (c) => `
                <tr>
                  <td style="font-weight: bold; text-align: center;">Cycle ${c.cycleNumber}</td>
                  <td>
                    <b>${format89DayDate(c.startDate)}</b><br/>
                    to <b>${format89DayDate(c.endDate)}</b><br/>
                    <small style="color: #475569;">Exact 89 Calendar Days</small>
                  </td>
                  <td>
                    <b>${format89DayShortDate(c.breakStartDate)}</b> to <b>${format89DayShortDate(c.breakEndDate)}</b><br/>
                    <small><b>${c.breakWorkingDaysCount} Working Days</b> (${c.breakTotalCalendarDays} Total Days)</small>
                    <div class="break-reason">
                      ${c.breakDetails.map((d) => `• ${d.date} (${d.dayOfWeek}): ${d.reason}`).join('<br/>')}
                    </div>
                  </td>
                  <td>
                    <b style="color: #047857;">${format89DayDate(c.nextCycleStartDate)}</b>
                  </td>
                  <td>
                    <span class="badge-active">${c.status.toUpperCase()}</span>
                    ${
                      c.status === 'Active'
                        ? `<br/><small style="color: #047857; font-weight: bold;">${c.remainingActiveDays} days remaining</small>`
                        : ''
                    }
                  </td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>

          <div class="footer">
            <div class="sig-line">Prepared by (Dealing Clerk)</div>
            <div class="sig-line">Accountant / Superintendent</div>
            <div class="sig-line">Principal / Incharge / President</div>
          </div>
          <script>
            window.onload = function() { window.print(); }
          </script>
        </body>
      </html>
    `;
    printWindow.document.write(html);
    printWindow.document.close();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[92vh] overflow-y-auto p-0 rounded-3xl border border-amber-200/50 dark:border-slate-800 shadow-2xl bg-gradient-to-b from-white to-slate-50 dark:from-slate-950 dark:to-slate-900">
        {/* Header */}
        <div className="p-6 pb-4 bg-gradient-to-r from-amber-500/10 via-amber-400/5 to-transparent border-b border-amber-200/40 dark:border-slate-800">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Badge className="bg-amber-500 text-white dark:bg-amber-600 font-bold px-2.5 py-0.5 shadow-sm text-[11px] tracking-wide uppercase flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" /> 89-Day Contract Engine
                </Badge>
                {employee && (
                  <Badge variant="outline" className="text-xs font-bold border-slate-300 dark:border-slate-700">
                    {employee.name} ({employee.designation})
                  </Badge>
                )}
              </div>
              <DialogTitle className="text-xl md:text-2xl font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                <CalendarDays className="w-6 h-6 text-amber-500" />
                Annual 89-Day Tenure & Break Calculator
              </DialogTitle>
              <DialogDescription className="text-xs md:text-sm text-slate-600 dark:text-slate-400 font-medium">
                Accurately automates 89-day cycles, 2 working days break, skipping Sundays & official Punjab Govt / SGPC holidays.
              </DialogDescription>
            </div>

            {/* Print & Quick Actions */}
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handlePrint}
                className="rounded-xl font-bold border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                Print Ledger
              </Button>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {/* Top Controls Grid */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 p-4 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 shadow-sm">
            {/* Start Date & Financial Year Presets */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-amber-500" /> Contract Start Date
                </Label>
              </div>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-10 rounded-xl font-bold bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white shadow-inner"
              />
              <div className="flex items-center gap-1.5 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setStartDate(getFinancialYearStartDate(new Date(), 'current'))}
                  className="h-6 text-[10px] font-black px-2 rounded-lg border-amber-300 dark:border-amber-700 bg-amber-50/70 hover:bg-amber-100 text-amber-900 dark:text-amber-200"
                  title="Start at Beginning of Current Financial Year (1st April)"
                >
                  <Sparkles className="w-2.5 h-2.5 mr-1 text-amber-600" /> Start of FY (1 Apr)
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setStartDate(getFinancialYearStartDate(new Date(), 'upcoming'))}
                  className="h-6 text-[10px] font-bold px-2 rounded-lg text-slate-600 hover:bg-slate-100"
                  title="Start at Upcoming Financial Year (Next 1st April)"
                >
                  Next FY
                </Button>
              </div>
            </div>

            {/* Number of Cycles */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                <RefreshCw className="w-3.5 h-3.5 text-amber-500" /> Annual Cycles
              </Label>
              <Select
                value={String(totalCycles)}
                onValueChange={(v) => setTotalCycles(parseInt(v, 10))}
              >
                <SelectTrigger className="h-10 rounded-xl font-bold bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700">
                  <SelectValue placeholder="Cycles" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="1">1 Cycle (89 Days)</SelectItem>
                  <SelectItem value="2">2 Cycles (~6 Months)</SelectItem>
                  <SelectItem value="3">3 Cycles (~9 Months)</SelectItem>
                  <SelectItem value="4">4 Cycles (Full Year / ~365 Days)</SelectItem>
                  <SelectItem value="5">5 Cycles</SelectItem>
                  <SelectItem value="6">6 Cycles (~1.5 Years)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Break Duration in Working Days */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-500" /> Break Working Days
              </Label>
              <Select
                value={String(breakWorkingDays)}
                onValueChange={(v) => setBreakWorkingDays(parseInt(v, 10))}
              >
                <SelectTrigger className="h-10 rounded-xl font-bold bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700">
                  <SelectValue placeholder="Break Days" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="1">1 Working Day</SelectItem>
                  <SelectItem value="2">2 Working Days (SGPC Norm)</SelectItem>
                  <SelectItem value="3">3 Working Days</SelectItem>
                  <SelectItem value="4">4 Working Days</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Rules & Toggles */}
            <div className="space-y-2 flex flex-col justify-center">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                <span className="flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" /> Skip Punjab / SGPC Offs
                </span>
                <Switch
                  checked={includePunjabGovt && includeSgpc}
                  onCheckedChange={(checked) => {
                    setIncludePunjabGovt(checked);
                    setIncludeSgpc(checked);
                  }}
                />
              </div>
              <p className="text-[10px] text-muted-foreground leading-tight">
                Sundays & Official Holidays automatically extend break.
              </p>
            </div>
          </div>

          {/* Active Cycle Quick Status Banner */}
          {scheduleResult && scheduleResult.activeCycle && (
            <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-amber-500/10 border border-emerald-500/30 dark:border-emerald-500/20 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="relative flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                  </span>
                  <span className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">
                    {scheduleResult.isCurrentlyInBreak
                      ? `Currently in Mandatory Break (Cycle ${scheduleResult.activeCycle.cycleNumber})`
                      : `Currently Active: Cycle ${scheduleResult.activeCycle.cycleNumber} of ${totalCycles}`}
                  </span>
                </div>

                <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white font-bold px-3 py-1 text-xs">
                  {scheduleResult.isCurrentlyInBreak
                    ? `Resumes ${format89DayDate(scheduleResult.activeCycle.nextCycleStartDate)}`
                    : `${scheduleResult.daysRemainingInCurrentCycle} Days Remaining in 89-Day Term`}
                </Badge>
              </div>

              {!scheduleResult.isCurrentlyInBreak && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-bold text-slate-600 dark:text-slate-400">
                    <span>Term Progress: {scheduleResult.activeCycle.progressPercentage}%</span>
                    <span>
                      {89 - (scheduleResult.activeCycle.remainingActiveDays ?? 0)} of 89 Days Completed
                    </span>
                  </div>
                  <Progress
                    value={scheduleResult.activeCycle.progressPercentage}
                    className="h-2.5 rounded-full bg-emerald-100 dark:bg-emerald-950/40 [&>div]:bg-emerald-500"
                  />
                </div>
              )}
            </div>
          )}

          {/* Multi-Cycle Cards & Breakdown */}
          {scheduleResult && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <CalendarCheck className="w-4 h-4 text-amber-500" />
                  Multi-Cycle Annual Schedule ({totalCycles} Tenures • {scheduleResult.totalActiveDays} Total Days)
                </h3>
                <span className="text-xs text-muted-foreground font-medium">
                  Covering {format89DayShortDate(scheduleResult.sessionStartDate)} to{' '}
                  {format89DayShortDate(scheduleResult.sessionEndDate)}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4">
                {scheduleResult.cycles.map((cycle) => {
                  const isActive = cycle.status === 'Active';
                  const isInBreak = cycle.status === 'In Break';
                  const isCompleted = cycle.status === 'Completed';

                  return (
                    <div
                      key={cycle.cycleNumber}
                      className={`p-5 rounded-2xl border transition-all duration-200 ${
                        isActive
                          ? 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-300 dark:border-amber-700 shadow-md ring-1 ring-amber-400/40'
                          : isInBreak
                          ? 'bg-blue-50/70 dark:bg-blue-950/20 border-blue-300 dark:border-blue-700 shadow-sm'
                          : isCompleted
                          ? 'bg-slate-50/70 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 opacity-80'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        {/* Cycle Badge & Status */}
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-10 h-10 rounded-2xl flex items-center justify-center font-black text-sm shadow-inner ${
                              isActive
                                ? 'bg-amber-500 text-white'
                                : isInBreak
                                ? 'bg-blue-600 text-white'
                                : isCompleted
                                ? 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            C{cycle.cycleNumber}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="text-base font-black text-slate-900 dark:text-white">
                                Cycle {cycle.cycleNumber}
                              </h4>
                              <Badge
                                variant={
                                  isActive
                                    ? 'default'
                                    : isInBreak
                                    ? 'secondary'
                                    : isCompleted
                                    ? 'outline'
                                    : 'outline'
                                }
                                className={`text-[10px] font-extrabold uppercase px-2 py-0.5 ${
                                  isActive
                                    ? 'bg-amber-500 hover:bg-amber-500 text-white'
                                    : isInBreak
                                    ? 'bg-blue-600 text-white'
                                    : ''
                                }`}
                              >
                                {cycle.status}
                              </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground font-medium">
                              Exact 89 Calendar Days
                            </p>
                          </div>
                        </div>

                        {/* Date Range Display */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-white dark:bg-slate-950/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                          {/* Tenure Range */}
                          <div>
                            <span className="text-[10px] uppercase font-bold text-muted-foreground block">
                              Active 89-Day Tenure
                            </span>
                            <span className="font-extrabold text-slate-900 dark:text-slate-100 text-xs">
                              {format89DayDate(cycle.startDate)}
                            </span>
                            <span className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                              to {format89DayDate(cycle.endDate)}
                            </span>
                          </div>

                          {/* Break Details */}
                          <div>
                            <span className="text-[10px] uppercase font-bold text-amber-600 dark:text-amber-400 block">
                              Mandatory Break ({cycle.breakWorkingDaysCount} Working Days)
                            </span>
                            <span className="font-bold text-slate-800 dark:text-slate-200">
                              {format89DayShortDate(cycle.breakStartDate)} → {format89DayShortDate(cycle.breakEndDate)}
                            </span>
                            <span className="block text-[10px] text-muted-foreground">
                              {cycle.breakTotalCalendarDays} calendar day(s) total
                            </span>
                          </div>

                          {/* Resumption Date */}
                          <div>
                            <span className="text-[10px] uppercase font-bold text-emerald-600 dark:text-emerald-400 block flex items-center gap-1">
                              <ArrowRight className="w-3 h-3" /> Next Resumption
                            </span>
                            <span className="font-black text-emerald-700 dark:text-emerald-400 text-xs">
                              {format89DayDate(cycle.nextCycleStartDate)}
                            </span>
                          </div>
                        </div>

                        {/* Automated Gmail Dispatch Action Bar */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-dashed border-slate-200 dark:border-slate-800">
                          <span className="text-[10px] font-bold uppercase text-muted-foreground flex items-center gap-1">
                            <Mail className="w-3 h-3 text-primary" /> Automated Gmail Alerts:
                          </span>
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={Boolean(isSendingEmail)}
                              onClick={() => handleSendBreakEmail(cycle)}
                              className="h-7 text-[10px] font-black uppercase rounded-lg border-amber-300 bg-amber-50/50 hover:bg-amber-100 text-amber-900 dark:bg-amber-950/30 dark:text-amber-300"
                            >
                              {isSendingEmail === `break-${cycle.cycleNumber}` ? (
                                <Loader2 className="w-3 h-3 animate-spin mr-1" />
                              ) : (
                                <Send className="w-3 h-3 mr-1 text-amber-600" />
                              )}
                              Break Reminder Email
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={Boolean(isSendingEmail)}
                              onClick={() => handleSendJoiningEmail(cycle)}
                              className="h-7 text-[10px] font-black uppercase rounded-lg border-emerald-300 bg-emerald-50/50 hover:bg-emerald-100 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300"
                            >
                              {isSendingEmail === `join-${cycle.cycleNumber}` ? (
                                <Loader2 className="w-3 h-3 animate-spin mr-1" />
                              ) : (
                                <Send className="w-3 h-3 mr-1 text-emerald-600" />
                              )}
                              Re-Joining Email
                            </Button>
                          </div>
                        </div>
                      </div>

                      {/* Break Audit / Holiday Details */}
                      {cycle.breakDetails.length > 0 && (
                        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                          <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5 flex items-center gap-1">
                            <Info className="w-3.5 h-3.5 text-blue-500" /> Break Period Day-by-Day Audit:
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {cycle.breakDetails.map((detail, idx) => (
                              <Badge
                                key={idx}
                                variant="outline"
                                className={`text-[10px] py-0.5 px-2 font-medium ${
                                  detail.isWorkingDay
                                    ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                                    : 'bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                                }`}
                              >
                                <b>{format89DayShortDate(detail.date)} ({detail.dayOfWeek.slice(0, 3)})</b>: {detail.reason}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <DialogFooter className="p-6 pt-4 bg-slate-50/80 dark:bg-slate-900/80 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-xs text-muted-foreground flex items-center gap-1.5 font-medium">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            Fully compliant with SGPC 89-day contractual norms and holiday rules.
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="rounded-xl font-bold border-slate-300 dark:border-slate-700"
            >
              Close
            </Button>

            {onApplySchedule && (
              <Button
                onClick={handleApply}
                className="rounded-xl font-black bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white shadow-md shadow-amber-500/20 flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                Apply Contract Dates
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
