'use client';

import React, { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import {
  CalendarDays,
  Sparkles,
  ArrowRight,
  Clock,
  ShieldCheck,
  CheckCircle2,
  Calendar,
  ChevronRight,
  Printer,
} from 'lucide-react';
import {
  calculate89DayCycle,
  generateAnnual89DaySchedule,
  format89DayDate,
  format89DayShortDate,
  toDateString,
  getFinancialYearStartDate,
  calculate89DayEndDate,
} from '@/lib/eighty-nine-days';
import { Employee, EightyNineDayCycle, HolidayItem } from '@/lib/types';
import { EightyNineDaySchedulerDialog } from './eighty-nine-day-scheduler-dialog';

interface EightyNineDayCardProps {
  employee?: Employee | null;
  startDate?: string;
  endDate?: string;
  breakWorkingDays?: number;
  customHolidays?: (HolidayItem | string)[];
  onApplyDates?: (startDate: string, endDate: string, cycles?: EightyNineDayCycle[]) => void;
  branchName?: string;
  className?: string;
}

export function EightyNineDayCard({
  employee,
  startDate,
  endDate,
  breakWorkingDays = 2,
  customHolidays = [],
  onApplyDates,
  branchName,
  className = '',
}: EightyNineDayCardProps) {
  const [schedulerOpen, setSchedulerOpen] = useState(false);

  const effectiveStart = startDate || employee?.contractStartDate?.split('T')[0] || toDateString(new Date());

  const currentCycle = React.useMemo(() => {
    if (!effectiveStart) return null;
    return calculate89DayCycle({
      startDate: effectiveStart,
      cycleNumber: 1,
      breakWorkingDays: breakWorkingDays || 2,
      customHolidays,
    });
  }, [effectiveStart, breakWorkingDays, customHolidays]);

  const handleApplyFY = (mode: 'current' | 'upcoming' = 'current') => {
    const fyStart = getFinancialYearStartDate(new Date(), mode);
    const fyEnd = calculate89DayEndDate(fyStart);
    if (onApplyDates) {
      onApplyDates(fyStart, fyEnd);
    }
  };

  if (!currentCycle) return null;

  return (
    <>
      <div
        className={`p-4 rounded-2xl bg-gradient-to-r from-amber-500/10 via-amber-400/5 to-emerald-500/5 border border-amber-300/50 dark:border-amber-800/50 shadow-sm space-y-3 ${className}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Badge className="bg-amber-500 hover:bg-amber-500 text-white font-extrabold text-[10px] tracking-wider uppercase flex items-center gap-1">
              <Sparkles className="w-3 h-3" /> 89-Day Tenure Engine
            </Badge>
            <span className="text-xs font-black text-slate-800 dark:text-slate-200">
              {currentCycle.status === 'Active'
                ? `Active Term (${currentCycle.remainingActiveDays} Days Remaining)`
                : currentCycle.status === 'In Break'
                ? `Mandatory Break (${currentCycle.breakWorkingDaysCount} Working Days)`
                : currentCycle.status}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {onApplyDates && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleApplyFY('current')}
                className="h-7 text-xs font-black rounded-lg border-amber-300 dark:border-amber-700 bg-amber-50/80 hover:bg-amber-100 text-amber-900 dark:text-amber-200 flex items-center gap-1 shadow-xs"
                title="Align contract with Start of Financial Year (1st April)"
              >
                <Calendar className="w-3 h-3 text-amber-600" />
                Start of FY (1 Apr)
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSchedulerOpen(true)}
              className="h-7 text-xs font-bold rounded-lg border-amber-300 dark:border-amber-700 bg-white/80 dark:bg-slate-900/80 hover:bg-amber-100 dark:hover:bg-amber-950/40 text-amber-900 dark:text-amber-200 flex items-center gap-1 shadow-sm"
            >
              <CalendarDays className="w-3.5 h-3.5 text-amber-600" />
              Annual Schedule / Print
              <ChevronRight className="w-3 h-3" />
            </Button>
          </div>
        </div>

        {/* Tenure Details Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs bg-white/90 dark:bg-slate-900/90 p-3 rounded-xl border border-amber-100 dark:border-slate-800">
          <div>
            <span className="text-[10px] font-bold text-muted-foreground uppercase block">
              89-Day Contract Term
            </span>
            <span className="font-extrabold text-slate-900 dark:text-white">
              {format89DayShortDate(currentCycle.startDate)} → {format89DayShortDate(currentCycle.endDate)}
            </span>
            <span className="block text-[10px] text-muted-foreground">
              Exact 89 Calendar Days
            </span>
          </div>

          <div>
            <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 uppercase block">
              2 Working Days Break
            </span>
            <span className="font-bold text-slate-800 dark:text-slate-200">
              {format89DayShortDate(currentCycle.breakStartDate)} → {format89DayShortDate(currentCycle.breakEndDate)}
            </span>
            <span className="block text-[10px] text-muted-foreground">
              Sundays/Holidays Skipped
            </span>
          </div>

          <div>
            <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 uppercase block flex items-center gap-1">
              <ArrowRight className="w-3 h-3" /> Next Resumption
            </span>
            <span className="font-black text-emerald-700 dark:text-emerald-400">
              {format89DayDate(currentCycle.nextCycleStartDate)}
            </span>
            <span className="block text-[10px] text-emerald-600/80 dark:text-emerald-400/80">
              Cycle 2 Starts
            </span>
          </div>
        </div>

        {/* Progress Bar if active */}
        {currentCycle.status === 'Active' && (
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] font-bold text-slate-600 dark:text-slate-400">
              <span>Elapsed: {89 - (currentCycle.remainingActiveDays ?? 0)} days</span>
              <span>{currentCycle.progressPercentage}% Completed</span>
            </div>
            <Progress
              value={currentCycle.progressPercentage}
              className="h-1.5 rounded-full bg-amber-100 dark:bg-amber-950 [&>div]:bg-amber-500"
            />
          </div>
        )}
      </div>

      <EightyNineDaySchedulerDialog
        open={schedulerOpen}
        onOpenChange={setSchedulerOpen}
        employee={employee}
        initialStartDate={effectiveStart}
        customHolidays={customHolidays}
        branchName={branchName}
        onApplySchedule={(schedule) => {
          if (onApplyDates) {
            onApplyDates(schedule.startDate, schedule.endDate, schedule.cycles);
          }
        }}
      />
    </>
  );
}
