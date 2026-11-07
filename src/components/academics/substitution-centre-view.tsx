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
import { Sparkles, Calendar, Clock, Undo2, CheckCircle2, ShieldAlert, Search, Filter, History, UserCheck } from 'lucide-react';
import type { TimetablePeriod, TimetableSubstitutionLog, TeacherSubjectMapping, TeacherAvailability, Employee, DayOfWeek } from '@/lib/types';
import { getAutomaticTeacherSuggestions } from '@/lib/timetable-engine';

const DAYS: DayOfWeek[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

interface SubstitutionCentreViewProps {
  periods: TimetablePeriod[];
  substitutions: TimetableSubstitutionLog[];
  mappings: TeacherSubjectMapping[];
  availabilities: TeacherAvailability[];
  employees: Employee[];
  selectedBranchId: string;
  onApplySubstitution: (payload: {
    period: TimetablePeriod;
    substituteTeacherId: string;
    substituteTeacherName: string;
    reason: string;
    date: string;
  }) => Promise<void>;
  onRestoreOriginalTeacher: (periodId: string, substitutionLogId?: string) => Promise<void>;
  isReadOnly?: boolean;
}

export function SubstitutionCentreView({
  periods,
  substitutions,
  mappings,
  availabilities,
  employees,
  selectedBranchId,
  onApplySubstitution,
  onRestoreOriginalTeacher,
  isReadOnly = false,
}: SubstitutionCentreViewProps) {
  const { toast } = useToast();
  const [selectedDay, setSelectedDay] = React.useState<DayOfWeek>('Monday');
  const [absentTeacherName, setAbsentTeacherName] = React.useState<string>('all');
  const [subDate, setSubDate] = React.useState<string>(new Date().toISOString().slice(0, 10));

  // Modal dialog states
  const [isModalOpen, setIsModalOpen] = React.useState(false);
  const [activeSlot, setActiveSlot] = React.useState<TimetablePeriod | null>(null);
  const [selectedSubTeacher, setSelectedSubTeacher] = React.useState<{ id: string; name: string } | null>(null);
  const [subReason, setSubReason] = React.useState('Teacher on Casual Leave (CL)');
  const [isSaving, setIsSaving] = React.useState(false);

  // Teaching staff list
  const teachingStaff = React.useMemo(() => {
    return (employees || [])
      .filter(e => e.facultyType === 'Teaching' || !e.facultyType)
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [employees]);

  // Teachers who have scheduled periods
  const teachersWithClasses = React.useMemo(() => {
    const set = new Set<string>();
    periods.forEach(p => {
      if (p.teacherName) set.add(p.teacherName);
    });
    return Array.from(set).sort();
  }, [periods]);

  // Affected periods for the selected day & absent teacher
  const affectedPeriods = React.useMemo(() => {
    return periods
      .filter(p => {
        if (p.day !== selectedDay) return false;
        if (absentTeacherName !== 'all' && p.teacherName !== absentTeacherName) return false;
        return true;
      })
      .sort((a, b) => a.periodNumber - b.periodNumber);
  }, [periods, selectedDay, absentTeacherName]);

  // Open substitute selection modal
  const openSubstitutePicker = (period: TimetablePeriod) => {
    setActiveSlot(period);
    setSelectedSubTeacher(null);
    setSubReason('Teacher on Casual Leave (CL)');
    setIsModalOpen(true);
  };

  // Compute eligible substitutes using deterministic rules
  const eligibleSubstitutes = React.useMemo(() => {
    if (!activeSlot) return [];
    return getAutomaticTeacherSuggestions({
      day: activeSlot.day,
      periodNumber: activeSlot.periodNumber,
      className: activeSlot.className,
      subject: activeSlot.subject,
      employees,
      mappings,
      availabilities,
      existingPeriods: periods,
    }).filter(s => s.teacherName !== activeSlot.teacherName); // filter out the absent teacher
  }, [activeSlot, employees, mappings, availabilities, periods]);

  const handleConfirmSubstitution = async () => {
    if (!activeSlot || !selectedSubTeacher) {
      toast({ title: 'Select Substitute', description: 'Please choose an available substitute teacher.', variant: 'destructive' });
      return;
    }
    setIsSaving(true);
    try {
      await onApplySubstitution({
        period: activeSlot,
        substituteTeacherId: selectedSubTeacher.id,
        substituteTeacherName: selectedSubTeacher.name,
        reason: subReason,
        date: subDate,
      });
      setIsModalOpen(false);
      toast({
        title: 'Substitution Confirmed ⚡',
        description: `${selectedSubTeacher.name} assigned to cover ${activeSlot.className} (${activeSlot.subject}).`,
      });
    } catch (e: any) {
      toast({ title: 'Substitution Failed', description: e.message, variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleRestore = async (p: TimetablePeriod) => {
    try {
      await onRestoreOriginalTeacher(p.id);
      toast({
        title: 'Original Teacher Restored',
        description: `${p.originalTeacherName || p.teacherName} restored to this slot.`,
      });
    } catch (e: any) {
      toast({ title: 'Restore Failed', description: e.message, variant: 'destructive' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="p-5 rounded-3xl border bg-card shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-xl font-black tracking-tight text-slate-900 flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-amber-500" />
            Institutional Substitution Centre
          </h3>
          <p className="text-xs text-muted-foreground font-semibold mt-1">
            Detect affected slots when teachers are absent, prioritize same-subject and secondary qualified faculty, and track complete substitution logs.
          </p>
        </div>
      </div>

      {/* Filter and Absence Selector */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-5 rounded-2xl border bg-slate-50 dark:bg-slate-900/50">
        <div className="space-y-1.5">
          <Label className="text-xs font-black uppercase text-slate-600">Select Date</Label>
          <Input
            type="date"
            value={subDate}
            onChange={e => setSubDate(e.target.value)}
            className="h-10 rounded-xl bg-white font-bold text-xs"
          />
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs font-black uppercase text-slate-600">Weekday</Label>
          <select
            value={selectedDay}
            onChange={e => setSelectedDay(e.target.value as DayOfWeek)}
            className="w-full h-10 rounded-xl border border-input bg-white px-3 font-bold text-xs text-slate-900"
          >
            {DAYS.map(d => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs font-black uppercase text-slate-600">Absent Teacher / Staff</Label>
          <select
            value={absentTeacherName}
            onChange={e => setAbsentTeacherName(e.target.value)}
            className="w-full h-10 rounded-xl border border-input bg-white px-3 font-bold text-xs text-slate-900"
          >
            <option value="all">View All Scheduled Staff ({teachersWithClasses.length})</option>
            {teachersWithClasses.map(t => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Affected Slots Roster */}
      <Card className="rounded-2xl border overflow-hidden shadow-xs">
        <CardHeader className="bg-slate-50 dark:bg-slate-900/50 border-b py-4 px-6">
          <CardTitle className="text-sm font-black uppercase tracking-wider text-slate-700">
            {absentTeacherName === 'all'
              ? `Scheduled Periods on ${selectedDay}`
              : `Affected Periods for ${absentTeacherName} on ${selectedDay}`}
          </CardTitle>
          <CardDescription className="text-xs font-semibold">
            Click "Assign Substitute" to view eligible alternative teachers filtered by availability and subject competency.
          </CardDescription>
        </CardHeader>

        <Table>
          <TableHeader className="bg-slate-100 dark:bg-slate-800">
            <TableRow>
              <TableHead className="font-black text-xs">Period / Time</TableHead>
              <TableHead className="font-black text-xs">Class & Section</TableHead>
              <TableHead className="font-black text-xs">Curriculum Subject</TableHead>
              <TableHead className="font-black text-xs">Regular Teacher</TableHead>
              <TableHead className="font-black text-xs">Substitution State</TableHead>
              {!isReadOnly && <TableHead className="font-black text-xs text-right">Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {affectedPeriods.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-10 text-muted-foreground text-xs font-bold">
                  No scheduled periods found matching the selected day and teacher filter.
                </TableCell>
              </TableRow>
            ) : (
              affectedPeriods.map(p => (
                <TableRow key={p.id} className="hover:bg-slate-50/50">
                  <TableCell className="font-black text-xs text-slate-800">
                    <div>Period {p.periodNumber}</div>
                    <div className="text-[10px] text-muted-foreground font-normal">
                      {p.startTime} - {p.endTime}
                    </div>
                  </TableCell>
                  <TableCell className="font-bold text-xs text-slate-900">
                    {p.className} {p.section ? `(${p.section})` : ''}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="font-bold text-xs bg-white text-slate-800">
                      {p.subject}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs font-bold text-slate-700">
                    {p.originalTeacherName || p.teacherName || 'Assigned Faculty'}
                  </TableCell>
                  <TableCell>
                    {p.isSubstitution ? (
                      <div className="space-y-1">
                        <Badge className="bg-amber-500 text-white font-bold text-[10px] gap-1">
                          <Sparkles className="h-3 w-3" /> Covered by: {p.substitutionTeacherName}
                        </Badge>
                        {p.substitutionReason && (
                          <div className="text-[10px] text-muted-foreground font-medium italic">
                            Reason: {p.substitutionReason}
                          </div>
                        )}
                      </div>
                    ) : (
                      <Badge variant="secondary" className="bg-slate-100 text-slate-600 font-bold text-[10px]">
                        Regular Faculty
                      </Badge>
                    )}
                  </TableCell>
                  {!isReadOnly && (
                    <TableCell className="text-right">
                      {p.isSubstitution ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleRestore(p)}
                          className="rounded-xl font-bold text-xs gap-1 border-rose-300 text-rose-700 hover:bg-rose-50"
                        >
                          <Undo2 className="h-3.5 w-3.5" /> Restore
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          onClick={() => openSubstitutePicker(p)}
                          className="rounded-xl font-black text-xs gap-1 bg-amber-600 hover:bg-amber-700 text-white shadow-xs"
                        >
                          <Sparkles className="h-3 w-3" /> Assign Substitute
                        </Button>
                      )}
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      {/* Historical Substitution Audit Log */}
      <Card className="rounded-2xl border overflow-hidden shadow-xs">
        <CardHeader className="bg-slate-50 dark:bg-slate-900/50 border-b py-4 px-6 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-sm font-black uppercase tracking-wider text-slate-700 flex items-center gap-2">
              <History className="h-4 w-4 text-slate-500" />
              Substitution Historical Log
            </CardTitle>
            <CardDescription className="text-xs font-semibold">
              Permanent audit trail of previous faculty leaves and proxy arrangements.
            </CardDescription>
          </div>
          <Badge variant="outline" className="font-mono text-xs font-bold">
            {substitutions.length} Logs
          </Badge>
        </CardHeader>
        <Table>
          <TableHeader className="bg-slate-100 dark:bg-slate-800">
            <TableRow>
              <TableHead className="font-black text-xs">Date</TableHead>
              <TableHead className="font-black text-xs">Slot</TableHead>
              <TableHead className="font-black text-xs">Class & Subject</TableHead>
              <TableHead className="font-black text-xs">Original Faculty</TableHead>
              <TableHead className="font-black text-xs">Substitute Teacher</TableHead>
              <TableHead className="font-black text-xs">Reason</TableHead>
              <TableHead className="font-black text-xs text-right">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {substitutions.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-6 text-muted-foreground text-xs font-bold">
                  No historical substitution records logged yet.
                </TableCell>
              </TableRow>
            ) : (
              substitutions.slice(0, 15).map(log => (
                <TableRow key={log.id} className="hover:bg-slate-50/50">
                  <TableCell className="font-mono text-xs font-bold text-slate-700">{log.date}</TableCell>
                  <TableCell className="font-bold text-xs text-slate-800">
                    {log.day}, P{log.periodNumber}
                  </TableCell>
                  <TableCell className="text-xs font-bold text-slate-900">
                    {log.className} • {log.subject}
                  </TableCell>
                  <TableCell className="text-xs font-semibold text-rose-700">{log.originalTeacherName}</TableCell>
                  <TableCell className="text-xs font-bold text-emerald-700">{log.substituteTeacherName}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{log.reason}</TableCell>
                  <TableCell className="text-right">
                    <Badge
                      className={`text-[9px] font-black uppercase ${
                        log.status === 'active' ? 'bg-amber-500 text-white' : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {log.status}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      {/* Assign Substitute Dialog */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-black flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-amber-500" />
              Assign Substitute Teacher
            </DialogTitle>
            <DialogDescription className="text-xs font-medium text-muted-foreground">
              Slot: {activeSlot?.className} • {activeSlot?.subject} ({activeSlot?.day}, Period {activeSlot?.periodNumber})
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase text-slate-700">Absence Reason</Label>
              <select
                value={subReason}
                onChange={e => setSubReason(e.target.value)}
                className="w-full h-10 rounded-xl border border-input bg-white px-3 font-bold text-xs text-slate-900"
              >
                <option value="Teacher on Casual Leave (CL)">Teacher on Casual Leave (CL)</option>
                <option value="Teacher on Medical Leave (ML)">Teacher on Medical Leave (ML)</option>
                <option value="Official SGPC Deputation / Duty">Official SGPC Deputation / Duty</option>
                <option value="Examination / Evaluation Invigilation">Examination / Evaluation Invigilation</option>
                <option value="Emergency Leave / Personal">Emergency Leave / Personal</option>
              </select>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-black uppercase text-slate-700">
                Eligible Free Faculty (Rule-Ranked)
              </Label>
              <div className="max-h-60 overflow-y-auto border rounded-xl divide-y bg-slate-50">
                {eligibleSubstitutes.length === 0 ? (
                  <div className="p-4 text-center text-xs text-muted-foreground font-bold">
                    No free teachers found without schedule clashes. You can still manually choose from all staff below.
                  </div>
                ) : (
                  eligibleSubstitutes.map(s => {
                    const isSelected = selectedSubTeacher?.name === s.teacherName;
                    return (
                      <div
                        key={s.teacherId || s.teacherName}
                        onClick={() => setSelectedSubTeacher({ id: s.teacherId || '', name: s.teacherName })}
                        className={`p-3 flex items-center justify-between cursor-pointer transition-colors ${
                          isSelected ? 'bg-amber-100 border-l-4 border-amber-600' : 'hover:bg-white'
                        }`}
                      >
                        <div>
                          <div className="font-bold text-xs text-slate-900 flex items-center gap-2">
                            <UserCheck className="h-4 w-4 text-emerald-600" />
                            <span>{s.teacherName}</span>
                            {s.isPrimarySubject && (
                              <Badge className="bg-indigo-600 text-white text-[9px] font-bold">Primary Expert</Badge>
                            )}
                            {s.isSecondarySubject && (
                              <Badge variant="outline" className="border-indigo-300 text-indigo-700 text-[9px]">
                                Secondary Qualified
                              </Badge>
                            )}
                          </div>
                          <div className="text-[10px] text-muted-foreground mt-0.5">
                            Today: {s.currentDayPeriods}/{s.maxDailyPeriods} periods · Week: {s.currentWeeklyPeriods}/{s.maxWeeklyPeriods}
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant={isSelected ? 'default' : 'outline'}
                          className={`rounded-xl text-xs font-bold ${isSelected ? 'bg-amber-600 text-white' : ''}`}
                        >
                          {isSelected ? 'Selected' : 'Select'}
                        </Button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Manual fallback selector */}
            <div className="space-y-1.5 pt-2 border-t">
              <Label className="text-xs font-black uppercase text-slate-600">
                Or Select From All Teaching Staff (Administrative Override)
              </Label>
              <select
                value={selectedSubTeacher?.name || ''}
                onChange={e => {
                  const staff = teachingStaff.find(t => t.name === e.target.value);
                  if (staff) {
                    setSelectedSubTeacher({ id: staff.id, name: staff.name });
                  }
                }}
                className="w-full h-10 rounded-xl border border-input bg-white px-3 font-bold text-xs text-slate-900"
              >
                <option value="">Choose teacher...</option>
                {teachingStaff.map(t => (
                  <option key={t.id} value={t.name}>
                    {t.name} ({t.designation || 'Faculty'})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <DialogFooter className="gap-2 pt-4">
            <Button variant="outline" onClick={() => setIsModalOpen(false)} className="rounded-xl font-bold">
              Cancel
            </Button>
            <Button
              onClick={handleConfirmSubstitution}
              disabled={isSaving || !selectedSubTeacher}
              className="rounded-xl font-black bg-amber-600 hover:bg-amber-700 text-white"
            >
              {isSaving ? 'Assigning...' : 'Confirm Substitution'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

