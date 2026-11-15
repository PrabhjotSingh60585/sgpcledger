'use client';

import * as React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Clock, Building, User, Users, CalendarDays, Search, Filter } from 'lucide-react';
import type { TimetablePeriod, DayOfWeek } from '@/lib/types';
import { cn } from '@/lib/utils';

const DAYS: DayOfWeek[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const PERIOD_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8];

interface WholeSchoolMasterTimetableViewProps {
  periods: TimetablePeriod[];
  officialClasses: string[];
  selectedDay: DayOfWeek;
  onSelectDay: (day: DayOfWeek) => void;
  onOpenClassSlot?: (className: string, day: DayOfWeek, periodNumber: number) => void;
}

export function WholeSchoolMasterTimetableView({
  periods,
  officialClasses,
  selectedDay,
  onSelectDay,
  onOpenClassSlot,
}: WholeSchoolMasterTimetableViewProps) {
  const [classFilter, setClassFilter] = React.useState('all');
  const [searchQuery, setSearchQuery] = React.useState('');

  const displayClasses = React.useMemo(() => {
    return officialClasses.filter(cls => {
      if (classFilter !== 'all' && cls !== classFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return cls.toLowerCase().includes(q);
      }
      return true;
    });
  }, [officialClasses, classFilter, searchQuery]);

  return (
    <div className="space-y-4">
      {/* Day Selector & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 rounded-3xl border bg-card shadow-xs">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
          {DAYS.map(day => (
            <Button
              key={day}
              variant={selectedDay === day ? 'default' : 'outline'}
              size="sm"
              onClick={() => onSelectDay(day)}
              className={cn(
                'rounded-xl text-xs font-black uppercase tracking-wider h-9 transition-all',
                selectedDay === day
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              {day}
            </Button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search class..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="h-9 pl-8 pr-3 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white"
            />
          </div>

          <select
            value={classFilter}
            onChange={e => setClassFilter(e.target.value)}
            className="h-9 px-3 text-xs rounded-xl border border-slate-200 bg-slate-50 font-bold"
          >
            <option value="all">All Classes ({officialClasses.length})</option>
            {officialClasses.map(c => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Institutional School-Wide Matrix (Classes x Periods) */}
      <div className="rounded-3xl border bg-card p-5 shadow-xs overflow-x-auto">
        <div className="flex items-center justify-between pb-4 mb-4 border-b">
          <div>
            <h4 className="text-base font-black text-slate-900 flex items-center gap-2">
              <CalendarDays className="h-5 w-5 text-indigo-600" />
              Whole School Real-Time Master Schedule · {selectedDay}
            </h4>
            <p className="text-xs text-muted-foreground font-medium mt-0.5">
              Unified institutional view across all classes and grades. Updates in real-time as individual class schedules change.
            </p>
          </div>
          <Badge className="bg-emerald-600 text-white text-xs font-black uppercase px-2.5 py-1">
            Live Synced with All Classes
          </Badge>
        </div>

        <table className="w-full min-w-[1000px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b bg-slate-50 dark:bg-slate-900/50">
              <th className="p-3 font-black text-slate-700 w-32 uppercase text-[11px] sticky left-0 bg-slate-50 dark:bg-slate-900 z-10 border-r">
                Class / Grade
              </th>
              {PERIOD_NUMBERS.map(periodNum => {
                const peer = periods.find(p => p.periodNumber === periodNum);
                const timeRange = peer ? `${peer.startTime} - ${peer.endTime}` : `P${periodNum}`;
                return (
                  <th key={periodNum} className="p-3 font-black text-slate-800 text-center uppercase text-[11px]">
                    <div>Period {periodNum}</div>
                    <div className="text-[9px] text-slate-400 font-mono font-medium lowercase">
                      {timeRange}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y">
            {displayClasses.map(cls => (
              <tr key={cls} className="hover:bg-slate-50/40 transition-colors">
                <td className="p-3 align-middle font-black text-slate-900 bg-slate-50/70 dark:bg-slate-900/40 border-r sticky left-0 z-10">
                  <div className="text-xs font-black text-indigo-950 flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-indigo-600" />
                    <span>{cls}</span>
                  </div>
                  <div className="text-[10px] text-slate-400 font-semibold mt-0.5">
                    {periods.filter(p => p.day === selectedDay && p.className.trim().toLowerCase() === cls.trim().toLowerCase()).length} / 8 slots
                  </div>
                </td>

                {PERIOD_NUMBERS.map(periodNum => {
                  const period = periods.find(
                    p =>
                      p.day === selectedDay &&
                      p.periodNumber === periodNum &&
                      p.className.trim().toLowerCase() === cls.trim().toLowerCase()
                  );

                  return (
                    <td
                      key={periodNum}
                      onClick={() => onOpenClassSlot && onOpenClassSlot(cls, selectedDay, periodNum)}
                      className="p-1.5 align-top h-20 border-r last:border-r-0 cursor-pointer hover:bg-indigo-50/30 transition-all"
                    >
                      {period ? (
                        <div
                          className={cn(
                            'p-2 rounded-xl border text-xs h-full flex flex-col justify-between shadow-xs transition-all hover:scale-[1.01]',
                            period.isSubstitution
                              ? 'bg-amber-50/80 border-amber-300 text-amber-950'
                              : 'bg-white dark:bg-slate-900 border-slate-200'
                          )}
                        >
                          <div>
                            <div className="font-black text-slate-900 text-[11px] truncate leading-tight">
                              {period.subject}
                            </div>
                            <div className="text-[10px] font-bold text-indigo-700 dark:text-indigo-400 flex items-center gap-1 mt-0.5 truncate">
                              <User className="h-2.5 w-2.5 shrink-0" />
                              <span className="truncate">{period.teacherName || 'Staff'}</span>
                            </div>
                          </div>
                          <div className="text-[9px] text-slate-400 flex items-center justify-between pt-1">
                            <span>{period.roomNumber || 'R101'}</span>
                            {period.isSubstitution && (
                              <Badge className="bg-amber-500 text-white text-[7px] font-black px-1 py-0">
                                Proxy
                              </Badge>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="h-full min-h-[4rem] rounded-xl border border-dashed border-slate-200/80 dark:border-slate-800 flex items-center justify-center text-slate-300 text-[10px] font-semibold">
                          —
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}

            {displayClasses.length === 0 && (
              <tr>
                <td colSpan={9} className="p-8 text-center text-xs text-slate-400">
                  No classes matching filter criteria.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
