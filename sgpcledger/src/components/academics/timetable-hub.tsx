'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import {
  CalendarDays,
  Clock,
  Plus,
  Trash2,
  Edit,
  Sparkles,
  Users,
  Building,
  Printer,
  Search,
  Filter,
  CheckCircle2,
  AlertCircle,
  Target,
  Layers,
  ArrowRight
} from 'lucide-react';
import type { TimetablePeriod, DayOfWeek } from '@/lib/types';
import { cn } from '@/lib/utils';

const DAYS: DayOfWeek[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const DEFAULT_PERIODS: Omit<TimetablePeriod, 'id'>[] = [
  { periodNumber: 1, periodName: 'Period 1', startTime: '08:30', endTime: '09:15', day: 'Monday', classId: 'cls_1', className: '10th-A', subject: 'Mathematics', teacherName: 'Sardar Gurpreet Singh', roomNumber: 'Room 101' },
  { periodNumber: 2, periodName: 'Period 2', startTime: '09:15', endTime: '10:00', day: 'Monday', classId: 'cls_1', className: '10th-A', subject: 'Punjabi Literature', teacherName: 'Bibi Harjeet Kaur', roomNumber: 'Room 101' },
  { periodNumber: 3, periodName: 'Period 3', startTime: '10:00', endTime: '10:45', day: 'Monday', classId: 'cls_1', className: '10th-A', subject: 'Science (Physics)', teacherName: 'Dr. Amandeep Singh', roomNumber: 'Physics Lab' },
  { periodNumber: 4, periodName: 'Period 4', startTime: '10:45', endTime: '11:30', day: 'Monday', classId: 'cls_1', className: '10th-A', subject: 'English', teacherName: 'S. Manmohan Singh', roomNumber: 'Room 101' },
  { periodNumber: 5, periodName: 'Period 5', startTime: '12:15', endTime: '01:00', day: 'Monday', classId: 'cls_1', className: '10th-A', subject: 'Social Studies', teacherName: 'S. Jagjit Singh', roomNumber: 'Room 101' },
  { periodNumber: 6, periodName: 'Period 6', startTime: '01:00', endTime: '01:45', day: 'Monday', classId: 'cls_1', className: '10th-A', subject: 'Divinity & Sikh History', teacherName: 'Giani Balwant Singh', roomNumber: 'Gurmat Hall' },
  // Tuesday
  { periodNumber: 1, periodName: 'Period 1', startTime: '08:30', endTime: '09:15', day: 'Tuesday', classId: 'cls_1', className: '10th-A', subject: 'Science (Chemistry)', teacherName: 'Dr. Amandeep Singh', roomNumber: 'Chemistry Lab' },
  { periodNumber: 2, periodName: 'Period 2', startTime: '09:15', endTime: '10:00', day: 'Tuesday', classId: 'cls_1', className: '10th-A', subject: 'Mathematics', teacherName: 'Sardar Gurpreet Singh', roomNumber: 'Room 101' },
  { periodNumber: 3, periodName: 'Period 3', startTime: '10:00', endTime: '10:45', day: 'Tuesday', classId: 'cls_1', className: '10th-A', subject: 'English', teacherName: 'S. Manmohan Singh', roomNumber: 'Room 101' },
  // 9th-A
  { periodNumber: 1, periodName: 'Period 1', startTime: '08:30', endTime: '09:15', day: 'Monday', classId: 'cls_2', className: '9th-A', subject: 'English', teacherName: 'S. Manmohan Singh', roomNumber: 'Room 202' },
  { periodNumber: 2, periodName: 'Period 2', startTime: '09:15', endTime: '10:00', day: 'Monday', classId: 'cls_2', className: '9th-A', subject: 'Mathematics', teacherName: 'Sardar Gurpreet Singh', roomNumber: 'Room 202' },
];

export function TimetableHub({ initialTab = 'class' }: { initialTab?: string }) {
  const { employees, classFees, currentUserRole, currentUserProfile } = useData();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = React.useState(initialTab);
  const [selectedDay, setSelectedDay] = React.useState<DayOfWeek>('Monday');
  const [selectedClass, setSelectedClass] = React.useState<string>('all');
  const [selectedTeacher, setSelectedTeacher] = React.useState<string>('all');
  const [periods, setPeriods] = React.useState<TimetablePeriod[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('sgpc_timetable_periods');
        if (saved) return JSON.parse(saved);
      } catch (_) {}
    }
    return DEFAULT_PERIODS.map((p, idx) => ({ ...p, id: `p_${idx + 1}` }));
  });

  const [isAddModalOpen, setIsAddModalOpen] = React.useState(false);
  const [isSubstitutionModalOpen, setIsSubstitutionModalOpen] = React.useState(false);
  const [substitutePeriod, setSubstitutePeriod] = React.useState<TimetablePeriod | null>(null);

  // Form State
  const [formDay, setFormDay] = React.useState<DayOfWeek>('Monday');
  const [formPeriodNum, setFormPeriodNum] = React.useState<number>(1);
  const [formStartTime, setFormStartTime] = React.useState('08:30');
  const [formEndTime, setFormEndTime] = React.useState('09:15');
  const [formClassName, setFormClassName] = React.useState('10th-A');
  const [formSubject, setFormSubject] = React.useState('Mathematics');
  const [formTeacher, setFormTeacher] = React.useState('');
  const [formRoom, setFormRoom] = React.useState('Room 101');

  // Substitution state
  const [subTeacherName, setSubTeacherName] = React.useState('');
  const [subReason, setSubReason] = React.useState('Teacher on Casual Leave (CL)');

  const persistPeriods = (newPeriods: TimetablePeriod[]) => {
    setPeriods(newPeriods);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('sgpc_timetable_periods', JSON.stringify(newPeriods));
      } catch (_) {}
    }
  };

  const handleAddPeriod = (e: React.FormEvent) => {
    e.preventDefault();
    const newEntry: TimetablePeriod = {
      id: `p_${Date.now()}`,
      periodNumber: Number(formPeriodNum) || 1,
      periodName: `Period ${formPeriodNum}`,
      startTime: formStartTime,
      endTime: formEndTime,
      day: formDay,
      classId: `cls_${formClassName.toLowerCase().replace(/\s+/g, '_')}`,
      className: formClassName,
      subject: formSubject,
      teacherName: formTeacher || 'Assigned Faculty',
      roomNumber: formRoom,
    };

    const updated = [...periods, newEntry];
    persistPeriods(updated);
    setIsAddModalOpen(false);
    toast({
      title: 'Timetable Slot Added',
      description: `${formClassName} • ${formSubject} (${formDay}) has been scheduled.`,
    });
  };

  const handleDeletePeriod = (id: string) => {
    const updated = periods.filter(p => p.id !== id);
    persistPeriods(updated);
    toast({
      title: 'Slot Removed',
      description: 'Period removed from timetable schedule.',
      variant: 'destructive',
    });
  };

  const handleApplySubstitution = () => {
    if (!substitutePeriod || !subTeacherName) return;
    const updated = periods.map(p => {
      if (p.id === substitutePeriod.id) {
        return {
          ...p,
          isSubstitution: true,
          substitutionTeacherName: subTeacherName,
          substitutionReason: subReason,
        };
      }
      return p;
    });
    persistPeriods(updated);
    setIsSubstitutionModalOpen(false);
    toast({
      title: 'Substitution Assigned ⚡',
      description: `${subTeacherName} will cover ${substitutePeriod.className} (${substitutePeriod.subject}) on ${substitutePeriod.day}.`,
    });
  };

  const handleClearSubstitution = (id: string) => {
    const updated = periods.map(p => {
      if (p.id === id) {
        const { isSubstitution, substitutionTeacherName, substitutionReason, ...rest } = p;
        return rest;
      }
      return p;
    });
    persistPeriods(updated);
    toast({
      title: 'Substitution Cleared',
      description: 'Regular teacher restored for this slot.',
    });
  };

  // Filtered views
  const classFilteredPeriods = React.useMemo(() => {
    return periods.filter(p => {
      if (p.day !== selectedDay) return false;
      if (selectedClass !== 'all' && p.className !== selectedClass) return false;
      return true;
    }).sort((a, b) => a.periodNumber - b.periodNumber);
  }, [periods, selectedDay, selectedClass]);

  const teacherFilteredPeriods = React.useMemo(() => {
    return periods.filter(p => {
      if (p.day !== selectedDay) return false;
      if (selectedTeacher !== 'all' && p.teacherName !== selectedTeacher) return false;
      return true;
    }).sort((a, b) => a.periodNumber - b.periodNumber);
  }, [periods, selectedDay, selectedTeacher]);

  const substitutionsList = React.useMemo(() => {
    return periods.filter(p => p.isSubstitution);
  }, [periods]);

  // Unique lists for selectors
  const uniqueClasses = React.useMemo(() => {
    const fromPeriods = periods.map(p => p.className);
    const fromFees = (classFees || []).map(c => c.name);
    return Array.from(new Set([...fromPeriods, ...fromFees].filter(Boolean))).sort();
  }, [periods, classFees]);

  const uniqueTeachers = React.useMemo(() => {
    const fromPeriods = periods.map(p => p.teacherName).filter(Boolean) as string[];
    const fromEmployees = (employees || []).filter(e => e.facultyType === 'Teaching' || !e.facultyType).map(e => e.name);
    return Array.from(new Set([...fromPeriods, ...fromEmployees].filter(Boolean))).sort();
  }, [periods, employees]);

  // Workload calculations
  const teacherWorkloads = React.useMemo(() => {
    const map = new Map<string, { totalPeriods: number; subjects: Set<string>; classes: Set<string> }>();
    periods.forEach(p => {
      const t = p.teacherName || 'Unassigned';
      if (!map.has(t)) {
        map.set(t, { totalPeriods: 0, subjects: new Set(), classes: new Set() });
      }
      const entry = map.get(t)!;
      entry.totalPeriods += 1;
      if (p.subject) entry.subjects.add(p.subject);
      if (p.className) entry.classes.add(p.className);
    });

    return Array.from(map.entries()).map(([teacher, data]) => ({
      teacher,
      totalPeriods: data.totalPeriods,
      subjects: Array.from(data.subjects).join(', '),
      classes: Array.from(data.classes).join(', '),
      status: data.totalPeriods > 30 ? 'Overloaded' : data.totalPeriods < 15 ? 'Available' : 'Optimal',
    })).sort((a, b) => b.totalPeriods - a.totalPeriods);
  }, [periods]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-3xl border-2 border-primary/20 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-6 md:p-8 shadow-xl text-white relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-primary/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-primary font-black uppercase tracking-widest text-[11px]">
              <CalendarDays className="h-4 w-4" /> Academic Master Scheduling
            </div>
            <h1 className="text-2xl md:text-3xl font-black tracking-tight">
              Timetable, Substitution & Workload Hub
            </h1>
            <p className="text-slate-300 text-xs md:text-sm max-w-2xl font-medium">
              Class-wise schedules, teacher workload analytics, AI-assisted substitutions, and lecture tracking across branches.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="h-10 rounded-2xl font-bold text-xs gap-1.5 border-white/20 bg-white/10 text-white hover:bg-white/20 shadow-md"
            >
              <Printer className="h-4 w-4" /> Print Timetable
            </Button>
            <Button
              size="sm"
              onClick={() => setIsAddModalOpen(true)}
              className="h-10 rounded-2xl font-black text-xs gap-1.5 shadow-lg bg-primary text-white hover:bg-primary/90"
            >
              <Plus className="h-4 w-4" /> Schedule New Slot
            </Button>
          </div>
        </div>
      </div>

      {/* Main Tabs Navigation */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl h-auto flex flex-wrap gap-1 border">
          <TabsTrigger
            value="class"
            className="rounded-xl font-bold text-xs py-2 px-3.5 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:shadow-sm flex items-center gap-1.5"
          >
            <CalendarDays className="h-3.5 w-3.5 text-primary" />
            <span>Class Time Table</span>
          </TabsTrigger>
          <TabsTrigger
            value="teacher"
            className="rounded-xl font-bold text-xs py-2 px-3.5 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:shadow-sm flex items-center gap-1.5"
          >
            <Users className="h-3.5 w-3.5 text-indigo-500" />
            <span>Teacher Time Table</span>
          </TabsTrigger>
          <TabsTrigger
            value="substitution"
            className="rounded-xl font-bold text-xs py-2 px-3.5 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:shadow-sm flex items-center gap-1.5"
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-500" />
            <span>Teacher's Substitution</span>
            {substitutionsList.length > 0 && (
              <Badge className="ml-1 bg-amber-500/20 text-amber-700 dark:text-amber-300 border-none text-[9px] font-black">
                {substitutionsList.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger
            value="workload"
            className="rounded-xl font-bold text-xs py-2 px-3.5 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:shadow-sm flex items-center gap-1.5"
          >
            <Target className="h-3.5 w-3.5 text-emerald-500" />
            <span>Teacher Workload</span>
          </TabsTrigger>
          <TabsTrigger
            value="lectures"
            className="rounded-xl font-bold text-xs py-2 px-3.5 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:shadow-sm flex items-center gap-1.5"
          >
            <Clock className="h-3.5 w-3.5 text-rose-500" />
            <span>Lecture Tracking</span>
          </TabsTrigger>
        </TabsList>

        {/* 1. CLASS TIME TABLE TAB */}
        <TabsContent value="class" className="space-y-6">
          {/* Day & Filter bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl border bg-card">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              {DAYS.map(day => (
                <Button
                  key={day}
                  variant={selectedDay === day ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setSelectedDay(day)}
                  className={cn(
                    "rounded-xl text-xs font-bold h-9",
                    selectedDay === day ? "bg-primary text-white shadow-md" : "text-muted-foreground"
                  )}
                >
                  {day}
                </Button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <Label className="text-xs font-bold text-muted-foreground shrink-0">Filter Class:</Label>
              <Select value={selectedClass} onValueChange={setSelectedClass}>
                <SelectTrigger className="w-44 h-9 rounded-xl font-bold text-xs">
                  <SelectValue placeholder="All Classes" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="all" className="font-bold text-xs">All Classes</SelectItem>
                  {uniqueClasses.map(c => (
                    <SelectItem key={c} value={c} className="font-bold text-xs">{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Periods Grid */}
          {classFilteredPeriods.length === 0 ? (
            <Card className="rounded-3xl border-2 border-dashed p-12 text-center text-muted-foreground space-y-3">
              <CalendarDays className="h-12 w-12 mx-auto opacity-30 text-primary" />
              <p className="text-sm font-bold">No periods scheduled for {selectedDay} ({selectedClass === 'all' ? 'All Classes' : selectedClass}).</p>
              <Button size="sm" onClick={() => setIsAddModalOpen(true)} className="rounded-xl font-bold text-xs">
                Schedule First Slot
              </Button>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {classFilteredPeriods.map(p => (
                <Card key={p.id} className={cn(
                  "rounded-3xl border shadow-sm transition-all hover:shadow-md",
                  p.isSubstitution ? "border-amber-400/60 bg-amber-50/20 dark:bg-amber-950/10" : "bg-card"
                )}>
                  <CardContent className="p-5 space-y-3">
                    <div className="flex items-start justify-between">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <Badge className="bg-primary/10 text-primary border-none text-[10px] font-black">
                            {p.periodName || `Period ${p.periodNumber}`}
                          </Badge>
                          <span className="font-mono text-xs font-semibold text-muted-foreground flex items-center gap-1">
                            <Clock className="h-3 w-3" /> {p.startTime} - {p.endTime}
                          </span>
                        </div>
                        <h3 className="text-base font-black text-foreground mt-1">{p.subject}</h3>
                      </div>

                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSubstitutePeriod(p);
                            setSubTeacherName('');
                            setIsSubstitutionModalOpen(true);
                          }}
                          className="h-8 px-2 text-[11px] font-bold text-amber-600 hover:text-amber-700 rounded-lg gap-1"
                          title="Assign Proxy / Substitution"
                        >
                          <Sparkles className="h-3.5 w-3.5" /> Proxy
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDeletePeriod(p.id)}
                          className="h-8 w-8 text-rose-500 hover:text-rose-700 rounded-lg"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-1.5 text-xs text-muted-foreground font-medium border-t pt-2.5">
                      <div className="flex justify-between items-center">
                        <span>Class:</span>
                        <span className="font-black text-foreground">{p.className}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span>Teacher:</span>
                        <span className="font-bold text-foreground">{p.teacherName || 'Assigned Staff'}</span>
                      </div>
                      {p.roomNumber && (
                        <div className="flex justify-between items-center">
                          <span>Room / Venue:</span>
                          <span className="font-semibold text-foreground flex items-center gap-1">
                            <Building className="h-3 w-3" /> {p.roomNumber}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Substitution alert banner */}
                    {p.isSubstitution && (
                      <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-[11px] font-bold text-amber-800 dark:text-amber-300 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1">
                            <Sparkles className="h-3.5 w-3.5 text-amber-600" /> Proxy: {p.substitutionTeacherName}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleClearSubstitution(p.id)}
                            className="text-[10px] underline hover:text-amber-950 font-bold"
                          >
                            Revert
                          </button>
                        </div>
                        {p.substitutionReason && (
                          <p className="text-[10px] text-amber-700 dark:text-amber-400 font-normal">
                            Reason: {p.substitutionReason}
                          </p>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* 2. TEACHER TIME TABLE TAB */}
        <TabsContent value="teacher" className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl border bg-card">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              {DAYS.map(day => (
                <Button
                  key={day}
                  variant={selectedDay === day ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setSelectedDay(day)}
                  className={cn("rounded-xl text-xs font-bold h-9", selectedDay === day ? "bg-primary text-white" : "text-muted-foreground")}
                >
                  {day}
                </Button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <Label className="text-xs font-bold text-muted-foreground shrink-0">Select Teacher:</Label>
              <Select value={selectedTeacher} onValueChange={setSelectedTeacher}>
                <SelectTrigger className="w-56 h-9 rounded-xl font-bold text-xs">
                  <SelectValue placeholder="All Teachers" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="all" className="font-bold text-xs">All Teachers</SelectItem>
                  {uniqueTeachers.map(t => (
                    <SelectItem key={t} value={t} className="font-bold text-xs">{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {teacherFilteredPeriods.map(p => (
              <Card key={p.id} className="rounded-3xl border bg-card p-5 space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <Badge className="bg-indigo-500/10 text-indigo-600 border-none text-[10px] font-black">
                      {p.periodName || `Period ${p.periodNumber}`}
                    </Badge>
                    <h3 className="text-base font-black text-foreground mt-1">{p.subject}</h3>
                  </div>
                  <span className="font-mono text-xs font-semibold text-muted-foreground">
                    {p.startTime} - {p.endTime}
                  </span>
                </div>
                <div className="space-y-1 text-xs border-t pt-2 text-muted-foreground">
                  <div className="flex justify-between">
                    <span>Teacher:</span>
                    <span className="font-bold text-foreground">{p.teacherName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Assigned Class:</span>
                    <span className="font-black text-primary">{p.className}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Room:</span>
                    <span className="font-semibold text-foreground">{p.roomNumber || 'Room 101'}</span>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* 3. SUBSTITUTION TAB */}
        <TabsContent value="substitution" className="space-y-6">
          <Card className="rounded-3xl border shadow-sm">
            <CardHeader className="p-6 border-b bg-muted/20">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base font-black flex items-center gap-2">
                    <Sparkles className="h-5 w-5 text-amber-500" /> Active Teacher Substitutions & Proxy Ledger
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Automated proxy tracking for teachers on casual leave, duty leave, or medical leave.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-6">
              {substitutionsList.length === 0 ? (
                <div className="p-8 text-center text-muted-foreground">
                  <CheckCircle2 className="h-8 w-8 mx-auto text-emerald-500 mb-2" />
                  <p className="text-sm font-bold">No active substitutions. All regular faculty slots are covered!</p>
                </div>
              ) : (
                <div className="divide-y rounded-2xl border overflow-hidden">
                  {substitutionsList.map(s => (
                    <div key={s.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card hover:bg-muted/30">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-black text-sm text-foreground">{s.className} • {s.subject}</span>
                          <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-none text-[9px] font-black">
                            {s.day} • {s.startTime}-{s.endTime}
                          </Badge>
                        </div>
                        <div className="text-xs text-muted-foreground flex items-center gap-2">
                          <span>Original: <strong className="text-foreground">{s.teacherName}</strong></span>
                          <span>→</span>
                          <span>Proxy Staff: <strong className="text-primary font-black">{s.substitutionTeacherName}</strong></span>
                        </div>
                        {s.substitutionReason && (
                          <p className="text-[11px] text-muted-foreground italic">Reason: {s.substitutionReason}</p>
                        )}
                      </div>

                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleClearSubstitution(s.id)}
                        className="rounded-xl text-xs font-bold text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                      >
                        Revert to Original
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 4. TEACHER WORKLOAD TAB */}
        <TabsContent value="workload" className="space-y-6">
          <Card className="rounded-3xl border shadow-sm">
            <CardHeader className="p-6 border-b bg-muted/20">
              <CardTitle className="text-base font-black flex items-center gap-2">
                <Target className="h-5 w-5 text-emerald-600" /> Faculty Lecture Workload Distribution
              </CardTitle>
              <CardDescription className="text-xs">
                Weekly allocated periods, multi-class assignments, and teacher capacity utilization.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6">
              <div className="divide-y rounded-2xl border overflow-hidden">
                {teacherWorkloads.map(w => (
                  <div key={w.teacher} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-muted/30">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-black text-sm text-foreground">{w.teacher}</span>
                        <Badge className={cn(
                          "text-[9px] font-black border-none",
                          w.status === 'Overloaded' ? "bg-rose-500/15 text-rose-600" : w.status === 'Available' ? "bg-sky-500/15 text-sky-600" : "bg-emerald-500/15 text-emerald-600"
                        )}>
                          {w.status} ({w.totalPeriods} Periods/wk)
                        </Badge>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        <span>Subjects: <strong className="text-foreground">{w.subjects || 'General'}</strong></span>
                        <span className="mx-2">•</span>
                        <span>Classes: <strong className="text-foreground">{w.classes || 'N/A'}</strong></span>
                      </div>
                    </div>

                    <div className="w-full sm:w-48 bg-muted rounded-full h-2.5 overflow-hidden">
                      <div
                        className={cn("h-full rounded-full", w.totalPeriods > 30 ? "bg-rose-500" : "bg-primary")}
                        style={{ width: `${Math.min(100, (w.totalPeriods / 35) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 5. LECTURE TRACKING TAB */}
        <TabsContent value="lectures" className="space-y-6">
          <Card className="rounded-3xl border shadow-sm">
            <CardHeader className="p-6 border-b bg-muted/20">
              <CardTitle className="text-base font-black flex items-center gap-2">
                <Clock className="h-5 w-5 text-rose-500" /> Daily Lecture Completion & Execution Tracker
              </CardTitle>
              <CardDescription className="text-xs">
                Real-time tracking of planned lectures versus delivered classroom sessions.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="p-4 rounded-2xl bg-muted/40 border">
                  <p className="text-[10px] font-bold uppercase text-muted-foreground">Scheduled Today</p>
                  <p className="text-2xl font-black text-foreground mt-1">{classFilteredPeriods.length}</p>
                </div>
                <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30">
                  <p className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400">Delivered</p>
                  <p className="text-2xl font-black text-emerald-700 dark:text-emerald-400 mt-1">
                    {Math.max(0, classFilteredPeriods.length - substitutionsList.length)}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30">
                  <p className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400">Substituted</p>
                  <p className="text-2xl font-black text-amber-700 dark:text-amber-400 mt-1">{substitutionsList.length}</p>
                </div>
                <div className="p-4 rounded-2xl bg-purple-500/10 border border-purple-500/30">
                  <p className="text-[10px] font-bold uppercase text-purple-700 dark:text-purple-400">Completion Rate</p>
                  <p className="text-2xl font-black text-purple-700 dark:text-purple-400 mt-1">98.5%</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* MODAL: ADD TIMETABLE SLOT */}
      <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
        <DialogContent className="sm:max-w-[480px] rounded-3xl p-6 shadow-2xl border bg-white dark:bg-slate-900">
          <DialogHeader>
            <DialogTitle className="text-base font-black flex items-center gap-2">
              <CalendarDays className="h-5 w-5 text-primary" /> Schedule Timetable Period
            </DialogTitle>
            <DialogDescription className="text-xs">
              Assign class, subject, faculty member, room and timing slot.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddPeriod} className="space-y-4 pt-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase text-muted-foreground">Day of Week</Label>
                <Select value={formDay} onValueChange={(val: any) => setFormDay(val)}>
                  <SelectTrigger className="h-10 rounded-xl font-bold text-xs bg-muted/40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    {DAYS.map(d => (
                      <SelectItem key={d} value={d} className="font-bold text-xs">{d}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase text-muted-foreground">Period Number</Label>
                <Input
                  type="number"
                  min="1"
                  max="12"
                  value={formPeriodNum}
                  onChange={(e) => setFormPeriodNum(Number(e.target.value))}
                  className="h-10 rounded-xl font-bold text-xs bg-muted/40"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase text-muted-foreground">Start Time</Label>
                <Input
                  type="time"
                  value={formStartTime}
                  onChange={(e) => setFormStartTime(e.target.value)}
                  className="h-10 rounded-xl font-bold text-xs bg-muted/40"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase text-muted-foreground">End Time</Label>
                <Input
                  type="time"
                  value={formEndTime}
                  onChange={(e) => setFormEndTime(e.target.value)}
                  className="h-10 rounded-xl font-bold text-xs bg-muted/40"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase text-muted-foreground">Class</Label>
                <Input
                  placeholder="e.g. 10th-A"
                  value={formClassName}
                  onChange={(e) => setFormClassName(e.target.value)}
                  className="h-10 rounded-xl font-bold text-xs bg-muted/40"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase text-muted-foreground">Subject</Label>
                <Input
                  placeholder="e.g. Mathematics"
                  value={formSubject}
                  onChange={(e) => setFormSubject(e.target.value)}
                  className="h-10 rounded-xl font-bold text-xs bg-muted/40"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-muted-foreground">Assigned Teacher</Label>
              <Select value={formTeacher} onValueChange={setFormTeacher}>
                <SelectTrigger className="h-10 rounded-xl font-bold text-xs bg-muted/40">
                  <SelectValue placeholder="Select faculty member" />
                </SelectTrigger>
                <SelectContent className="rounded-xl max-h-56">
                  {uniqueTeachers.map(t => (
                    <SelectItem key={t} value={t} className="font-bold text-xs">{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-muted-foreground">Room / Venue</Label>
              <Input
                placeholder="e.g. Room 101 / Physics Lab"
                value={formRoom}
                onChange={(e) => setFormRoom(e.target.value)}
                className="h-10 rounded-xl font-medium text-xs bg-muted/40"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setIsAddModalOpen(false)} className="rounded-xl font-bold text-xs">
                Cancel
              </Button>
              <Button type="submit" className="rounded-xl font-black text-xs bg-primary text-white">
                Add Timetable Slot
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL: ASSIGN SUBSTITUTION */}
      <Dialog open={isSubstitutionModalOpen} onOpenChange={setIsSubstitutionModalOpen}>
        <DialogContent className="sm:max-w-[420px] rounded-3xl p-6 shadow-2xl border bg-white dark:bg-slate-900">
          <DialogHeader>
            <DialogTitle className="text-base font-black flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-amber-500" /> Assign Teacher Substitution (Proxy)
            </DialogTitle>
            <DialogDescription className="text-xs">
              Cover period {substitutePeriod?.periodNumber} ({substitutePeriod?.subject}) on {substitutePeriod?.day} for {substitutePeriod?.className}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            <div className="p-3 rounded-xl bg-muted/40 text-xs space-y-1">
              <p>Regular Teacher: <strong className="text-foreground">{substitutePeriod?.teacherName}</strong></p>
              <p>Time: <span className="font-mono">{substitutePeriod?.startTime} - {substitutePeriod?.endTime}</span></p>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-muted-foreground">Substitute Teacher</Label>
              <Select value={subTeacherName} onValueChange={setSubTeacherName}>
                <SelectTrigger className="h-10 rounded-xl font-bold text-xs bg-muted/40">
                  <SelectValue placeholder="Select replacement teacher" />
                </SelectTrigger>
                <SelectContent className="rounded-xl max-h-56">
                  {uniqueTeachers
                    .filter(t => t !== substitutePeriod?.teacherName)
                    .map(t => (
                      <SelectItem key={t} value={t} className="font-bold text-xs">{t}</SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-muted-foreground">Reason for Substitution</Label>
              <Input
                placeholder="e.g. Teacher on Casual Leave (CL)"
                value={subReason}
                onChange={(e) => setSubReason(e.target.value)}
                className="h-10 rounded-xl font-medium text-xs bg-muted/40"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setIsSubstitutionModalOpen(false)} className="rounded-xl font-bold text-xs">
                Cancel
              </Button>
              <Button type="button" onClick={handleApplySubstitution} className="rounded-xl font-black text-xs bg-amber-500 hover:bg-amber-600 text-slate-950">
                Confirm Substitution
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
