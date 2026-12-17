'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { Clock, Calendar, Check, X, Search, ShieldCheck, AlertCircle, Edit, Save } from 'lucide-react';
import type { TeacherAvailability, DayOfWeek, Employee, TimetablePeriod } from '@/lib/types';

const DAYS: DayOfWeek[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const PERIOD_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8];

interface TeacherAvailabilityViewProps {
  availabilities: TeacherAvailability[];
  employees: Employee[];
  periods: TimetablePeriod[];
  selectedBranchId: string;
  onSaveAvailability: (availability: TeacherAvailability) => Promise<void>;
  isReadOnly?: boolean;
}

export function TeacherAvailabilityView({
  availabilities,
  employees,
  periods,
  selectedBranchId,
  onSaveAvailability,
  isReadOnly = false,
}: TeacherAvailabilityViewProps) {
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = React.useState('');
  const [selectedTeacherId, setSelectedTeacherId] = React.useState<string>('');

  const [isEditDialogOpen, setIsEditDialogOpen] = React.useState(false);
  const [activeTeacher, setActiveTeacher] = React.useState<Employee | null>(null);

  // Form states for modal
  const [formDays, setFormDays] = React.useState<DayOfWeek[]>(DAYS);
  const [formMaxDaily, setFormMaxDaily] = React.useState<number>(6);
  const [formMaxWeekly, setFormMaxWeekly] = React.useState<number>(30);
  const [formUnavail, setFormUnavail] = React.useState<Partial<Record<DayOfWeek, number[]>>>({});
  const [formNotes, setFormNotes] = React.useState('');
  const [isSaving, setIsSaving] = React.useState(false);

  const teachingStaff = React.useMemo(() => {
    return (employees || [])
      .filter(e => e.facultyType === 'Teaching' || !e.facultyType)
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [employees]);

  // Open availability config for a teacher
  const openConfig = (teacher: Employee) => {
    setActiveTeacher(teacher);
    const existing = availabilities.find(a => a.teacherId === teacher.id);
    if (existing) {
      setFormDays(existing.availableDays || DAYS);
      setFormMaxDaily(existing.maxDailyPeriods || 6);
      setFormMaxWeekly(existing.maxWeeklyPeriods || 30);
      setFormUnavail(existing.unavailablePeriods || {});
      setFormNotes(existing.notes || '');
    } else {
      setFormDays(DAYS);
      setFormMaxDaily(6);
      setFormMaxWeekly(30);
      setFormUnavail({});
      setFormNotes('');
    }
    setIsEditDialogOpen(true);
  };

  const toggleDay = (day: DayOfWeek) => {
    setFormDays(prev => (prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day]));
  };

  const togglePeriodAvailability = (day: DayOfWeek, periodNum: number) => {
    setFormUnavail(prev => {
      const current = prev[day] || [];
      const updated = current.includes(periodNum)
        ? current.filter(p => p !== periodNum)
        : [...current, periodNum];
      return { ...prev, [day]: updated };
    });
  };

  const handleSave = async () => {
    if (!activeTeacher) return;
    setIsSaving(true);
    try {
      const teacherName = activeTeacher.name || `${activeTeacher.firstName || ''} ${activeTeacher.lastName || ''}`.trim() || 'Staff';
      const existing = availabilities.find(a => a.teacherId === activeTeacher.id);
      const payload: TeacherAvailability = {
        id: existing?.id || `avail_${activeTeacher.id}`,
        teacherId: activeTeacher.id,
        teacherName,
        branchId: selectedBranchId !== 'ALL' ? selectedBranchId : (activeTeacher.branchId || 'main_branch'),
        availableDays: formDays,
        maxDailyPeriods: Number(formMaxDaily) || 6,
        maxWeeklyPeriods: Number(formMaxWeekly) || 30,
        unavailablePeriods: formUnavail,
        notes: formNotes,
        updatedAt: new Date().toISOString(),
      };

      await onSaveAvailability(payload);
      setIsEditDialogOpen(false);
      toast({
        title: 'Availability Saved',
        description: `Working calendar & period rules updated for ${teacherName}.`,
      });
    } catch (e: unknown) {
      toast({ title: 'Save Failed', description: (e instanceof Error ? e.message : String(e)), variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  // Compute workload overview for all teaching staff
  const staffSummary = React.useMemo(() => {
    return teachingStaff.map(t => {
      const tName = t.name || `${t.firstName || ''} ${t.lastName || ''}`.trim();
      const avail = availabilities.find(a => a.teacherId === t.id);
      const assignedPeriods = periods.filter(
        p => p.teacherId === t.id || (p.teacherName && p.teacherName.trim().toLowerCase() === tName.toLowerCase())
      );

      const maxDaily = avail?.maxDailyPeriods || 6;
      const maxWeekly = avail?.maxWeeklyPeriods || 30;
      const totalAssigned = assignedPeriods.length;
      const remainingWeekly = Math.max(0, maxWeekly - totalAssigned);

      let totalUnavailableSlots = 0;
      if (avail?.unavailablePeriods) {
        Object.values(avail.unavailablePeriods).forEach(arr => {
          if (Array.isArray(arr)) totalUnavailableSlots += arr.length;
        });
      }

      return {
        teacher: t,
        teacherName: tName,
        availableDays: avail?.availableDays || DAYS,
        maxDaily,
        maxWeekly,
        totalAssigned,
        remainingWeekly,
        totalUnavailableSlots,
        hasCustomRules: Boolean(avail),
      };
    });
  }, [teachingStaff, availabilities, periods]);

  const filteredStaff = React.useMemo(() => {
    return staffSummary.filter(s => {
      const q = searchTerm.toLowerCase();
      return !q || s.teacherName.toLowerCase().includes(q) || (s.teacher.designation || '').toLowerCase().includes(q);
    });
  }, [staffSummary, searchTerm]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-3xl border bg-card shadow-xs">
        <div>
          <h3 className="text-xl font-black tracking-tight text-slate-900 flex items-center gap-2">
            <Clock className="h-5 w-5 text-emerald-600" />
            Teacher Availability & Period Rule Management
          </h3>
          <p className="text-xs text-muted-foreground font-semibold mt-1">
            Configure working weekdays, mark free/unavailable periods, and set daily & weekly maximum quotas.
          </p>
        </div>
        <div className="w-full md:w-72">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Search faculty..."
              className="pl-9 h-10 rounded-xl bg-white text-xs font-bold"
            />
          </div>
        </div>
      </div>

      {/* Staff Availability Roster Table */}
      <Card className="rounded-2xl border overflow-hidden shadow-xs">
        <Table>
          <TableHeader className="bg-slate-100 dark:bg-slate-800">
            <TableRow>
              <TableHead className="font-black text-xs">Faculty Member</TableHead>
              <TableHead className="font-black text-xs">Active Weekdays</TableHead>
              <TableHead className="font-black text-xs text-center">Daily Cap</TableHead>
              <TableHead className="font-black text-xs text-center">Weekly Cap</TableHead>
              <TableHead className="font-black text-xs text-center">Assigned / Remaining</TableHead>
              <TableHead className="font-black text-xs text-center">Free / Blocked Slots</TableHead>
              {!isReadOnly && <TableHead className="font-black text-xs text-right">Configure</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredStaff.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-10 text-muted-foreground text-xs font-bold">
                  No teaching staff records found.
                </TableCell>
              </TableRow>
            ) : (
              filteredStaff.map(s => (
                <TableRow key={s.teacher.id} className="hover:bg-slate-50/50">
                  <TableCell className="font-bold text-xs text-slate-900">
                    <div>{s.teacherName}</div>
                    <div className="text-[10px] text-muted-foreground font-normal">{s.teacher.designation || 'Faculty'}</div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {DAYS.map(day => {
                        const isAvail = s.availableDays.includes(day);
                        return (
                          <span
                            key={day}
                            className={`text-[9px] font-black px-1.5 py-0.5 rounded ${
                              isAvail ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-400 line-through'
                            }`}
                          >
                            {day.slice(0, 3)}
                          </span>
                        );
                      })}
                    </div>
                  </TableCell>
                  <TableCell className="text-center font-black text-xs text-slate-700">
                    {s.maxDaily} / day
                  </TableCell>
                  <TableCell className="text-center font-black text-xs text-indigo-700">
                    {s.maxWeekly} / wk
                  </TableCell>
                  <TableCell className="text-center">
                    <span className="font-black text-xs text-slate-900">{s.totalAssigned}</span>
                    <span className="text-muted-foreground font-normal text-xs mx-1">/</span>
                    <span className="font-black text-xs text-emerald-600">{s.remainingWeekly} left</span>
                  </TableCell>
                  <TableCell className="text-center">
                    {s.totalUnavailableSlots > 0 ? (
                      <Badge variant="outline" className="border-amber-300 text-amber-800 bg-amber-50 text-[10px] font-bold">
                        {s.totalUnavailableSlots} blocked
                      </Badge>
                    ) : (
                      <span className="text-slate-400 text-xs italic">All Open</span>
                    )}
                  </TableCell>
                  {!isReadOnly && (
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openConfig(s.teacher)}
                        className="rounded-xl font-bold text-xs gap-1 border-slate-300 hover:bg-emerald-50 hover:text-emerald-700"
                      >
                        <Edit className="h-3.5 w-3.5" /> Set Rules
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      {/* Teacher Availability Modal */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-black flex items-center gap-2">
              <Clock className="h-5 w-5 text-emerald-600" />
              Configure Teacher Availability: {activeTeacher?.name}
            </DialogTitle>
            <DialogDescription className="text-xs font-medium text-muted-foreground">
              Mark weekdays and specific period blocks as available, free, or unavailable for timetable scheduling.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6 pt-3">
            {/* Weekday Toggles */}
            <div className="space-y-2">
              <Label className="text-xs font-black uppercase text-slate-700">Available Working Days</Label>
              <div className="flex flex-wrap gap-2">
                {DAYS.map(day => {
                  const isActive = formDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDay(day)}
                      className={`px-4 py-2 rounded-xl text-xs font-black transition-all border ${
                        isActive
                          ? 'bg-emerald-600 border-emerald-700 text-white shadow-xs'
                          : 'bg-white border-slate-200 text-slate-400 hover:border-slate-300'
                      }`}
                    >
                      {isActive ? '✓ ' : ''}{day}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Daily & Weekly Max Caps */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-slate-700">Max Periods Per Day</Label>
                <Input
                  type="number"
                  min={1}
                  max={8}
                  value={formMaxDaily}
                  onChange={e => setFormMaxDaily(Number(e.target.value))}
                  className="h-10 rounded-xl font-bold text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-slate-700">Max Periods Per Week</Label>
                <Input
                  type="number"
                  min={1}
                  max={48}
                  value={formMaxWeekly}
                  onChange={e => setFormMaxWeekly(Number(e.target.value))}
                  className="h-10 rounded-xl font-bold text-sm"
                />
              </div>
            </div>

            {/* Matrix of Periods & Days */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-black uppercase text-slate-700">Period Slot Blockout Matrix</Label>
                <span className="text-[10px] text-muted-foreground font-semibold">
                  Green = Available · Red = Free/Unavailable (Cannot be scheduled)
                </span>
              </div>

              <div className="border rounded-2xl overflow-x-auto bg-slate-50 p-3">
                <table className="w-full text-center text-xs">
                  <thead>
                    <tr>
                      <th className="p-2 text-left font-black text-slate-600">Day</th>
                      {PERIOD_NUMBERS.map(p => (
                        <th key={p} className="p-2 font-black text-slate-600">
                          P{p}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {DAYS.map(day => {
                      const isDayActive = formDays.includes(day);
                      const unavail = formUnavail[day] || [];
                      return (
                        <tr key={day} className="border-t">
                          <td className="p-2 text-left font-bold text-slate-800">
                            {day}
                            {!isDayActive && <span className="text-[10px] text-rose-500 ml-1">(Off)</span>}
                          </td>
                          {PERIOD_NUMBERS.map(num => {
                            const isBlocked = !isDayActive || unavail.includes(num);
                            return (
                              <td key={num} className="p-1">
                                <button
                                  type="button"
                                  disabled={!isDayActive}
                                  onClick={() => togglePeriodAvailability(day, num)}
                                  className={`w-9 h-8 rounded-lg font-black text-[11px] transition-all ${
                                    !isDayActive
                                      ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                                      : isBlocked
                                      ? 'bg-rose-500 text-white shadow-xs'
                                      : 'bg-emerald-500 text-white hover:bg-emerald-600 shadow-xs'
                                  }`}
                                  title={isBlocked ? `Period ${num} Blocked on ${day}` : `Period ${num} Available on ${day}`}
                                >
                                  {isBlocked ? '✕' : '✓'}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Notes */}
            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase text-slate-700">Administrative Notes / Reasons</Label>
              <Input
                value={formNotes}
                onChange={e => setFormNotes(e.target.value)}
                placeholder="e.g. Assigned to library in period 4; sports coach duties on Saturday."
                className="h-10 rounded-xl text-xs font-medium"
              />
            </div>
          </div>

          <DialogFooter className="gap-2 pt-4">
            <Button variant="outline" onClick={() => setIsEditDialogOpen(false)} className="rounded-xl font-bold">
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={isSaving} className="rounded-xl font-black bg-emerald-600 hover:bg-emerald-700 text-white">
              {isSaving ? 'Saving...' : 'Save Availability Rules'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

