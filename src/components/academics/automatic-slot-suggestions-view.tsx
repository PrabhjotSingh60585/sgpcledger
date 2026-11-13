'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Sparkles, CheckCircle2, UserCheck, ShieldAlert, ArrowRight, Clock, Award } from 'lucide-react';
import type { DayOfWeek, TimetablePeriod, TeacherSubjectMapping, TeacherAvailability, Employee, AcademicSubject } from '@/lib/types';
import { getAutomaticTeacherSuggestions, type TeacherSlotSuggestion } from '@/lib/timetable-engine';

const DAYS: DayOfWeek[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const PERIOD_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8];

interface AutomaticSlotSuggestionsViewProps {
  periods: TimetablePeriod[];
  mappings: TeacherSubjectMapping[];
  availabilities: TeacherAvailability[];
  employees: Employee[];
  subjects: AcademicSubject[];
  officialClasses: string[];
  selectedBranchId: string;
  onAssignTeacherToSlot: (slotData: {
    day: DayOfWeek;
    periodNumber: number;
    className: string;
    subject: string;
    teacherId: string;
    teacherName: string;
    startTime: string;
    endTime: string;
  }) => Promise<void>;
  isReadOnly?: boolean;
}

export function AutomaticSlotSuggestionsView({
  periods,
  mappings,
  availabilities,
  employees,
  subjects,
  officialClasses,
  selectedBranchId,
  onAssignTeacherToSlot,
  isReadOnly = false,
}: AutomaticSlotSuggestionsViewProps) {
  const [selectedDay, setSelectedDay] = React.useState<DayOfWeek>('Monday');
  const [selectedPeriodNum, setSelectedPeriodNum] = React.useState<number>(1);
  const [selectedClass, setSelectedClass] = React.useState<string>(officialClasses[0] || '10th-A');
  const [selectedSubject, setSelectedSubject] = React.useState<string>(subjects[0]?.name || 'Mathematics');
  const [isAssigning, setIsAssigning] = React.useState(false);

  // Check if slot already has an assignment
  const existingAssignment = React.useMemo(() => {
    return periods.find(
      p => p.day === selectedDay &&
           p.periodNumber === selectedPeriodNum &&
           p.className.trim().toLowerCase() === selectedClass.trim().toLowerCase()
    );
  }, [periods, selectedDay, selectedPeriodNum, selectedClass]);

  // Compute suggestions using deterministic rule engine
  const suggestions = React.useMemo(() => {
    return getAutomaticTeacherSuggestions({
      day: selectedDay,
      periodNumber: selectedPeriodNum,
      className: selectedClass,
      subject: selectedSubject,
      employees,
      mappings,
      availabilities,
      existingPeriods: periods,
    });
  }, [selectedDay, selectedPeriodNum, selectedClass, selectedSubject, employees, mappings, availabilities, periods]);

  const handleApply = async (suggestion: TeacherSlotSuggestion) => {
    setIsAssigning(true);
    try {
      await onAssignTeacherToSlot({
        day: selectedDay,
        periodNumber: selectedPeriodNum,
        className: selectedClass,
        subject: selectedSubject,
        teacherId: suggestion.teacherId || '',
        teacherName: suggestion.teacherName,
        startTime: existingAssignment?.startTime || '08:30',
        endTime: existingAssignment?.endTime || '09:15',
      });
    } finally {
      setIsAssigning(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="p-5 rounded-3xl border bg-card shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-xl font-black tracking-tight text-slate-900 flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-amber-500" />
            Automatic Slot Suggestions (Deterministic Rule-Based)
          </h3>
          <p className="text-xs text-muted-foreground font-semibold mt-1">
            Rule-based – 100% deterministic evaluation based on subject qualification, class mapping, availability blockouts, and daily/weekly workload caps.
          </p>
        </div>
      </div>

      {/* Target Selector Toolbar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-5 rounded-2xl border bg-slate-50 dark:bg-slate-900/50">
        <div className="space-y-1.5">
          <Label className="text-xs font-black uppercase text-slate-600">1. Select Target Class</Label>
          <select
            value={selectedClass}
            onChange={e => setSelectedClass(e.target.value)}
            className="w-full h-11 rounded-xl border border-input bg-white px-3 font-bold text-xs text-slate-900"
          >
            {officialClasses.map(c => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs font-black uppercase text-slate-600">2. Select Subject</Label>
          <select
            value={selectedSubject}
            onChange={e => setSelectedSubject(e.target.value)}
            className="w-full h-11 rounded-xl border border-input bg-white px-3 font-bold text-xs text-slate-900"
          >
            {subjects.map(s => (
              <option key={s.id} value={s.name}>
                {s.name} ({s.category})
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs font-black uppercase text-slate-600">3. Weekday</Label>
          <select
            value={selectedDay}
            onChange={e => setSelectedDay(e.target.value as DayOfWeek)}
            className="w-full h-11 rounded-xl border border-input bg-white px-3 font-bold text-xs text-slate-900"
          >
            {DAYS.map(d => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs font-black uppercase text-slate-600">4. Period Number</Label>
          <select
            value={selectedPeriodNum}
            onChange={e => setSelectedPeriodNum(Number(e.target.value))}
            className="w-full h-11 rounded-xl border border-input bg-white px-3 font-bold text-xs text-slate-900"
          >
            {PERIOD_NUMBERS.map(p => (
              <option key={p} value={p}>
                Period {p}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Current Slot Status Notification */}
      {existingAssignment ? (
        <div className="p-4 rounded-2xl border border-amber-200 bg-amber-50/80 flex items-center justify-between text-xs">
          <div className="flex items-center gap-3">
            <Clock className="h-5 w-5 text-amber-600 shrink-0" />
            <div>
              <span className="font-black text-amber-900">Current Occupant: </span>
              <span className="font-bold text-amber-800">
                {existingAssignment.subject} taught by {existingAssignment.teacherName || 'Faculty'} (Period {selectedPeriodNum}, {selectedDay})
              </span>
            </div>
          </div>
          <Badge className="bg-amber-200 text-amber-900 border-none font-bold">Occupied Slot</Badge>
        </div>
      ) : (
        <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/80 flex items-center justify-between text-xs">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
            <span className="font-black text-emerald-900">
              This slot is currently empty and open for assignment.
            </span>
          </div>
          <Badge className="bg-emerald-200 text-emerald-900 border-none font-bold">Open Slot</Badge>
        </div>
      )}

      {/* Ranked Suggestions Table */}
      <Card className="rounded-2xl border overflow-hidden shadow-xs">
        <CardHeader className="bg-slate-50 dark:bg-slate-900/50 border-b py-4 px-6">
          <CardTitle className="text-sm font-black uppercase tracking-wider text-slate-700">
            Eligible Faculty Candidates for {selectedClass} • {selectedSubject}
          </CardTitle>
          <CardDescription className="text-xs font-semibold">
            Ranked by primary qualification, grade mapping, and current available periods.
          </CardDescription>
        </CardHeader>
        <Table>
          <TableHeader className="bg-slate-100 dark:bg-slate-800">
            <TableRow>
              <TableHead className="font-black text-xs">Rank</TableHead>
              <TableHead className="font-black text-xs">Teacher Name</TableHead>
              <TableHead className="font-black text-xs">Subject Qualification</TableHead>
              <TableHead className="font-black text-xs">Grade Mapping</TableHead>
              <TableHead className="font-black text-xs text-center">Workload (Day / Week)</TableHead>
              <TableHead className="font-black text-xs">Scheduling Criteria</TableHead>
              {!isReadOnly && <TableHead className="font-black text-xs text-right">Assign Action</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {suggestions.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-12 text-muted-foreground text-xs font-bold">
                  <div className="flex flex-col items-center gap-2">
                    <ShieldAlert className="h-8 w-8 text-amber-500" />
                    <span>No eligible faculty members are currently free for this slot without conflict.</span>
                    <span className="text-[11px] text-slate-400 font-normal">
                      Check Teacher Availability to unblock periods, or adjust Teacher–Subject mappings.
                    </span>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              suggestions.map((s, idx) => (
                <TableRow key={s.teacherId || idx} className="hover:bg-slate-50/50">
                  <TableCell className="font-black text-xs text-slate-500">
                    #{idx + 1}
                  </TableCell>
                  <TableCell className="font-bold text-xs text-slate-900">
                    <div className="flex items-center gap-2">
                      <UserCheck className="h-4 w-4 text-emerald-600" />
                      <span>{s.teacherName}</span>
                    </div>
                  </TableCell>
                  <TableCell>
                    {s.isPrimarySubject ? (
                      <Badge className="bg-indigo-600 text-white font-bold text-[10px]">
                        Primary Expert
                      </Badge>
                    ) : s.isSecondarySubject ? (
                      <Badge variant="outline" className="border-indigo-300 text-indigo-700 bg-indigo-50 text-[10px]">
                        Secondary Qualified
                      </Badge>
                    ) : (
                      <span className="text-slate-400 text-xs italic">Unmapped</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {s.isClassMapped ? (
                      <Badge variant="secondary" className="bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                        Mapped to {selectedClass}
                      </Badge>
                    ) : (
                      <span className="text-slate-400 text-xs italic">General Faculty</span>
                    )}
                  </TableCell>
                  <TableCell className="text-center font-black text-xs">
                    <span className="text-slate-700">{s.currentDayPeriods}/{s.maxDailyPeriods} day</span>
                    <span className="text-muted-foreground font-normal mx-1">·</span>
                    <span className="text-indigo-600">{s.currentWeeklyPeriods}/{s.maxWeeklyPeriods} wk</span>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {s.reasons.map((r, rIdx) => (
                        <span key={rIdx} className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-semibold">
                          {r}
                        </span>
                      ))}
                    </div>
                  </TableCell>
                  {!isReadOnly && (
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        disabled={isAssigning}
                        onClick={() => handleApply(s)}
                        className="rounded-xl font-black text-xs gap-1.5 bg-slate-900 hover:bg-indigo-700 text-white shadow-xs"
                      >
                        Assign <ArrowRight className="h-3 w-3" />
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}

