'use client';

import * as React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  Clock,
  Plus,
  Trash2,
  GripVertical,
  AlertCircle,
  Building,
  User,
  BookOpen,
  Sparkles,
  Link2,
  CheckCircle2,
  Layers,
  ChevronRight,
  Filter,
} from 'lucide-react';
import type {
  TimetablePeriod,
  DayOfWeek,
  TeacherSubjectMapping,
  TeacherAvailability,
  AcademicSubject,
  Employee,
} from '@/lib/types';
import { validateTimetableSlot } from '@/lib/timetable-engine';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

const DAYS: DayOfWeek[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const PERIOD_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8];

interface VisualTimetableBuilderProps {
  periods: TimetablePeriod[];
  mappings: TeacherSubjectMapping[];
  availabilities: TeacherAvailability[];
  employees: Employee[];
  subjects: AcademicSubject[];
  officialClasses: string[];
  classInChargeStaffIds?: string[];
  selectedClass: string;
  selectedBranchId: string;
  onSaveSlot: (slot: TimetablePeriod) => Promise<void>;
  onDeleteSlot: (slotId: string) => Promise<void>;
  isReadOnly?: boolean;
}

export function VisualTimetableBuilder({
  periods,
  mappings,
  availabilities,
  employees,
  subjects,
  officialClasses,
  classInChargeStaffIds = [],
  selectedClass,
  selectedBranchId,
  onSaveSlot,
  onDeleteSlot,
  isReadOnly = false,
}: VisualTimetableBuilderProps) {
  const { toast } = useToast();

  // Drag and drop state
  const [draggedPeriod, setDraggedPeriod] = React.useState<TimetablePeriod | null>(null);
  const [draggedTeacherSubject, setDraggedTeacherSubject] = React.useState<{
    teacherId: string;
    teacherName: string;
    subject: string;
  } | null>(null);
  const draggedItemRef = React.useRef<
    | { type: 'teacher'; item: { teacherId: string; teacherName: string; subject: string } }
    | { type: 'period'; item: TimetablePeriod }
    | null
  >(null);
  const [dragOverTarget, setDragOverTarget] = React.useState<{ day: DayOfWeek; periodNumber: number } | null>(null);

  // Filter state for upper teacher drawer
  const [teacherSearch, setTeacherSearch] = React.useState('');
  const [teacherSubjectFilter, setTeacherSubjectFilter] = React.useState('all');

  // Edit / Add modal state
  const [isSlotModalOpen, setIsSlotModalOpen] = React.useState(false);
  const [editingSlotId, setEditingSlotId] = React.useState<string | null>(null);
  const [slotDay, setSlotDay] = React.useState<DayOfWeek>('Monday');
  const [slotPeriodNum, setSlotPeriodNum] = React.useState<number>(1);
  const [slotStartTime, setSlotStartTime] = React.useState('08:30');
  const [slotEndTime, setSlotEndTime] = React.useState('09:15');
  const [slotSubject, setSlotSubject] = React.useState(subjects[0]?.name || 'Mathematics');
  const [slotTeacherName, setSlotTeacherName] = React.useState('');
  const [slotRoom, setSlotRoom] = React.useState('Room 101');
  const [overrideConflict, setOverrideConflict] = React.useState(false);
  const [conflictWarning, setConflictWarning] = React.useState<string | null>(null);
  const [isSaving, setIsSaving] = React.useState(false);

  // Teaching staff
  const teachingStaff = React.useMemo(() => {
    return (employees || [])
      .filter(e => {
        const identifiers = [e.id, e.userId, e.employeeId, e.staffId].filter(Boolean);
        const isClassInCharge = classInChargeStaffIds.some(id => identifiers.includes(id));
        const type = String(e.facultyType || e.employeeCategory || e.category || e.staffCategory || '').trim().toLowerCase();
        const explicitlyNonTeaching = ['non-teaching', 'administrative', 'support', 'driver'].includes(type) || e.isTeacher === false || e.isDriver === true;
        const isTeacher = e.isTeacher === true || type === 'teaching' || Boolean(e.primarySubject) || Boolean(e.subjects?.length) ||
          /teacher|lecturer|professor|instructor|headmaster|principal|educator|faculty/i.test(String(e.designation || ''));
        const assignedToClass = (e.teachingClasses || []).some(name => name.trim().toLowerCase() === selectedClass.trim().toLowerCase());
        const inBranch = selectedBranchId === 'ALL' || !e.branchId || e.branchId === selectedBranchId;
        return inBranch && isClassInCharge || inBranch && !explicitlyNonTeaching && isTeacher && assignedToClass;
      })
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [employees, classInChargeStaffIds, selectedClass, selectedBranchId]);

  // Combined Teacher-Subject Cards for upper drawer
  const teacherCards = React.useMemo(() => {
    const list: Array<{
      teacherId: string;
      teacherName: string;
      designation: string;
      subject: string;
      isMapped: boolean;
      periodsScheduled: number;
    }> = [];

    // First add from official mappings
    mappings.forEach(m => {
      const assignedTeacher = teachingStaff.find(teacher => teacher.id === m.teacherId ||
        (teacher.name || '').trim().toLowerCase() === (m.teacherName || '').trim().toLowerCase());
      if (!assignedTeacher) return;
      const allSubjs = [...(m.primarySubjects || []), ...(m.secondarySubjects || [])];
      allSubjs.forEach(subj => {
        const count = periods.filter(
          p => (p.teacherId === assignedTeacher.id || p.teacherName === assignedTeacher.name) && p.subject === subj
        ).length;
        list.push({
          teacherId: assignedTeacher.id,
          teacherName: assignedTeacher.name || m.teacherName,
          designation: assignedTeacher.designation || 'Faculty',
          subject: subj,
          isMapped: true,
          periodsScheduled: count,
        });
      });
    });

    // Also populate teaching staff who have default or common subjects
    teachingStaff.forEach(t => {
      const alreadyHas = list.some(item => item.teacherId === t.id);
      if (!alreadyHas) {
        const defaultSubj = t.designation?.includes('Math')
          ? 'Mathematics'
          : t.designation?.includes('Science')
          ? 'Science (Physics)'
          : t.designation?.includes('English')
          ? 'English Literature'
          : t.designation?.includes('Punjabi')
          ? 'Punjabi Literature & Grammer'
          : subjects[0]?.name || 'Mathematics';

        const count = periods.filter(p => p.teacherId === t.id || p.teacherName === t.name).length;
        list.push({
          teacherId: t.id,
          teacherName: t.name || 'Faculty Member',
          designation: t.designation || 'Teacher',
          subject: defaultSubj,
          isMapped: false,
          periodsScheduled: count,
        });
      }
    });

    return list.filter(item => {
      if (teacherSearch.trim()) {
        const q = teacherSearch.toLowerCase();
        const matchesName = item.teacherName.toLowerCase().includes(q);
        const matchesSubj = item.subject.toLowerCase().includes(q);
        if (!matchesName && !matchesSubj) return false;
      }
      if (teacherSubjectFilter !== 'all' && item.subject !== teacherSubjectFilter) {
        return false;
      }
      return true;
    });
  }, [mappings, teachingStaff, periods, subjects, teacherSearch, teacherSubjectFilter]);

  // Quick open slot for direct inline editing or empty creation
  const handleOpenSlot = (day: DayOfWeek, periodNumber: number, existing?: TimetablePeriod) => {
    if (isReadOnly) return;
    setSlotDay(day);
    setSlotPeriodNum(periodNumber);
    setOverrideConflict(false);
    setConflictWarning(null);

    if (existing) {
      setEditingSlotId(existing.id);
      setSlotStartTime(existing.startTime);
      setSlotEndTime(existing.endTime);
      setSlotSubject(existing.subject);
      setSlotTeacherName(existing.teacherName || '');
      setSlotRoom(existing.roomNumber || 'Room 101');
    } else {
      setEditingSlotId(null);
      const peer = periods.find(p => p.periodNumber === periodNumber);
      setSlotStartTime(peer?.startTime || '08:30');
      setSlotEndTime(peer?.endTime || '09:15');
      setSlotSubject(subjects[0]?.name || 'Mathematics');
      setSlotTeacherName(teachingStaff[0]?.name || '');
      setSlotRoom('Room 101');
    }

    setIsSlotModalOpen(true);
  };

  // Drag handlers for existing periods
  const handleDragStartPeriod = (e: React.DragEvent, period: TimetablePeriod) => {
    if (isReadOnly) return;
    setDraggedPeriod(period);
    setDraggedTeacherSubject(null);
    draggedItemRef.current = { type: 'period', item: period };
    e.dataTransfer.setData('text/plain', period.id);
    e.dataTransfer.setData('application/x-sgpc-timetable-item', JSON.stringify({ type: 'period', item: period }));
    e.dataTransfer.effectAllowed = 'move';
  };

  // Drag handler from UPPER TEACHER DRAWER
  const handleDragStartTeacher = (
    e: React.DragEvent,
    item: { teacherId: string; teacherName: string; subject: string }
  ) => {
    if (isReadOnly) return;
    setDraggedTeacherSubject(item);
    setDraggedPeriod(null);
    draggedItemRef.current = { type: 'teacher', item };
    const serialized = JSON.stringify({ type: 'teacher', item });
    e.dataTransfer.setData('application/x-sgpc-timetable-item', serialized);
    e.dataTransfer.setData('application/json', JSON.stringify(item));
    e.dataTransfer.setData('text/plain', serialized);
    e.dataTransfer.effectAllowed = 'copyMove';
  };

  const handleDragOver = (e: React.DragEvent, day: DayOfWeek, periodNumber: number) => {
    e.preventDefault();
    if (isReadOnly) return;
    e.dataTransfer.dropEffect = draggedTeacherSubject ? 'copy' : 'move';
    if (!dragOverTarget || dragOverTarget.day !== day || dragOverTarget.periodNumber !== periodNumber) {
      setDragOverTarget({ day, periodNumber });
    }
  };

  const handleDragLeave = () => {
    setDragOverTarget(null);
  };

  const handleDrop = async (e: React.DragEvent, targetDay: DayOfWeek, targetPeriodNum: number) => {
    e.preventDefault();
    setDragOverTarget(null);
    if (isReadOnly) return;

    let droppedTeacherSubject = draggedItemRef.current?.type === 'teacher'
      ? draggedItemRef.current.item
      : draggedTeacherSubject;
    let droppedPeriod = draggedItemRef.current?.type === 'period'
      ? draggedItemRef.current.item
      : draggedPeriod;
    const transferredText = e.dataTransfer.getData('application/x-sgpc-timetable-item') ||
      e.dataTransfer.getData('application/json') || e.dataTransfer.getData('text/plain');
    if (!droppedTeacherSubject) {
      try {
        const candidate = JSON.parse(transferredText);
        const teacher = candidate?.type === 'teacher' ? candidate.item : candidate;
        if (teacher?.teacherId && teacher?.teacherName && teacher?.subject) droppedTeacherSubject = teacher;
      } catch { /* Existing timetable periods use a plain ID and are handled below. */ }
    }
    if (!droppedPeriod && transferredText) {
      try {
        const candidate = JSON.parse(transferredText);
        if (candidate?.type === 'period' && candidate.item?.id) droppedPeriod = candidate.item;
      } catch {
        const periodId = transferredText.startsWith('{') ? '' : transferredText;
        if (periodId) droppedPeriod = periods.find(period => period.id === periodId) || null;
      }
    }

    // SCENARIO 1: Dropping Teacher + Subject Card from Upper Drawer
    if (droppedTeacherSubject) {
      const peer = periods.find(p => p.periodNumber === targetPeriodNum);
      const existingInSlot = periods.find(
        p =>
          p.day === targetDay &&
          p.periodNumber === targetPeriodNum &&
          p.className.trim().toLowerCase() === selectedClass.trim().toLowerCase()
      );

      // Validate conflict
      const validation = validateTimetableSlot({
        candidate: {
          day: targetDay,
          periodNumber: targetPeriodNum,
          className: selectedClass,
          subject: droppedTeacherSubject.subject,
          teacherName: droppedTeacherSubject.teacherName,
          teacherId: droppedTeacherSubject.teacherId,
          roomNumber: existingInSlot?.roomNumber || 'TBA',
          branchId: selectedBranchId !== 'ALL' ? selectedBranchId : 'main_branch',
        },
        existingPeriods: periods,
        mappings,
        availabilities,
        excludePeriodId: existingInSlot?.id,
        allowSubjectOverride: false,
      });

      if (validation.hasConflict) {
        toast({
          title: 'Scheduling Conflict',
          description: validation.message,
          variant: 'destructive',
        });
        setDraggedTeacherSubject(null);
        draggedItemRef.current = null;
        return;
      }

      const slotPayload: TimetablePeriod = {
        id: existingInSlot?.id || `p_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        branchId: selectedBranchId !== 'ALL' ? selectedBranchId : 'main_branch',
        periodNumber: targetPeriodNum,
        periodName: `Period ${targetPeriodNum}`,
        startTime: peer?.startTime || '08:30',
        endTime: peer?.endTime || '09:15',
        day: targetDay,
        classId: `cls_${selectedClass.toLowerCase().replace(/\s+/g, '_')}`,
        className: selectedClass,
        subject: droppedTeacherSubject.subject,
        teacherId: droppedTeacherSubject.teacherId,
        teacherName: droppedTeacherSubject.teacherName,
        roomNumber: existingInSlot?.roomNumber || 'TBA',
      };

      try {
        await onSaveSlot(slotPayload);
        toast({
          title: 'Teacher & Subject Allocated 🎯',
          description: `${droppedTeacherSubject.teacherName} allocated for ${droppedTeacherSubject.subject} in ${selectedClass} (${targetDay}, P${targetPeriodNum}).`,
        });
      } catch (err: unknown) {
        toast({ title: 'Allocation Failed', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
      } finally {
        setDraggedTeacherSubject(null);
        draggedItemRef.current = null;
      }
      return;
    }

    // SCENARIO 2: Rescheduling an existing slot within grid
    if (droppedPeriod) {
      if (droppedPeriod.day === targetDay && droppedPeriod.periodNumber === targetPeriodNum) {
        setDraggedPeriod(null);
        return;
      }

      const validation = validateTimetableSlot({
        candidate: {
          day: targetDay,
          periodNumber: targetPeriodNum,
          className: droppedPeriod.className,
          subject: droppedPeriod.subject,
          teacherName: droppedPeriod.teacherName,
          teacherId: droppedPeriod.teacherId,
          roomNumber: droppedPeriod.roomNumber,
          branchId: droppedPeriod.branchId,
        },
        existingPeriods: periods,
        mappings,
        availabilities,
        excludePeriodId: droppedPeriod.id,
        allowSubjectOverride: false,
      });

      if (validation.hasConflict) {
        toast({
          title: 'Move Blocked by Conflict Rules',
          description: validation.message,
          variant: 'destructive',
        });
        setDraggedPeriod(null);
        return;
      }

      const peer = periods.find(p => p.periodNumber === targetPeriodNum);
      const updatedSlot: TimetablePeriod = {
        ...droppedPeriod,
        day: targetDay,
        periodNumber: targetPeriodNum,
        startTime: peer?.startTime || droppedPeriod.startTime,
        endTime: peer?.endTime || droppedPeriod.endTime,
      };

      try {
        await onSaveSlot(updatedSlot);
        toast({
          title: 'Period Moved Successfully',
          description: `${droppedPeriod.subject} moved to ${targetDay}, Period ${targetPeriodNum}.`,
        });
      } catch (err: unknown) {
        toast({ title: 'Move Failed', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
      } finally {
        setDraggedPeriod(null);
        draggedItemRef.current = null;
      }
    }
  };

  // Save from dialog
  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const teacher = teachingStaff.find(t => t.name === slotTeacherName);

    const validation = validateTimetableSlot({
      candidate: {
        day: slotDay,
        periodNumber: slotPeriodNum,
        className: selectedClass,
        subject: slotSubject,
        teacherName: slotTeacherName,
        teacherId: teacher?.id,
        roomNumber: slotRoom,
        branchId: selectedBranchId !== 'ALL' ? selectedBranchId : 'main_branch',
      },
      existingPeriods: periods,
      mappings,
      availabilities,
      excludePeriodId: editingSlotId || undefined,
      allowSubjectOverride: overrideConflict,
    });

    if (validation.hasConflict && !overrideConflict) {
      setConflictWarning(validation.message || 'Scheduling conflict detected.');
      return;
    }

    setIsSaving(true);
    try {
      const payload: TimetablePeriod = {
        id: editingSlotId || `p_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        branchId: selectedBranchId !== 'ALL' ? selectedBranchId : teacher?.branchId || 'main_branch',
        periodNumber: slotPeriodNum,
        periodName: `Period ${slotPeriodNum}`,
        startTime: slotStartTime,
        endTime: slotEndTime,
        day: slotDay,
        classId: `cls_${selectedClass.toLowerCase().replace(/\s+/g, '_')}`,
        className: selectedClass,
        subject: slotSubject,
        teacherId: teacher?.id,
        teacherName: slotTeacherName || 'Assigned Faculty',
        roomNumber: slotRoom,
      };

      await onSaveSlot(payload);
      setIsSlotModalOpen(false);
      toast({
        title: 'Timetable Slot Saved',
        description: `${selectedClass} • ${slotSubject} on ${slotDay} (Period ${slotPeriodNum}).`,
      });
    } catch (err: unknown) {
      toast({ title: 'Save Failed', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteCurrentSlot = async () => {
    if (!editingSlotId) return;
    try {
      await onDeleteSlot(editingSlotId);
      setIsSlotModalOpen(false);
      toast({ title: 'Slot Deleted', description: 'Timetable slot removed.' });
    } catch (err: unknown) {
      toast({ title: 'Delete Failed', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    }
  };

  return (
    <div className="space-y-4">
      {/* UPPER SIDE TEACHER & SUBJECT DRAGGABLE DOCK */}
      <div className="rounded-3xl border border-indigo-200 bg-gradient-to-r from-indigo-900 via-slate-900 to-indigo-950 p-5 text-white shadow-xl space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-indigo-800/80 pb-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-amber-400 text-indigo-950 flex items-center justify-center font-black shadow-md shadow-amber-400/20">
              <User className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-black uppercase tracking-tight text-white flex items-center gap-2">
                  <span>Faculty &amp; Subject Palette</span>
                  <Badge className="bg-amber-400 text-slate-950 text-[9px] font-black px-1.5 py-0 border-none">
                    Drag to Slot
                  </Badge>
                </h4>
              </div>
              <p className="text-[11px] text-indigo-200/80 font-medium">
                Drag any teacher badge directly into an empty or existing period slot below to instantly allocate and sync.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Input
              placeholder="Search faculty or subject..."
              value={teacherSearch}
              onChange={e => setTeacherSearch(e.target.value)}
              className="h-8 text-xs w-44 rounded-xl bg-white/10 border-white/20 text-white placeholder:text-indigo-200/60"
            />
            <select
              value={teacherSubjectFilter}
              onChange={e => setTeacherSubjectFilter(e.target.value)}
              className="h-8 text-xs rounded-xl bg-white/10 border border-white/20 px-2 text-white font-bold"
            >
              <option value="all" className="text-slate-900">All Subjects</option>
              {subjects.map(s => (
                <option key={s.id} value={s.name} className="text-slate-900">
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Horizontal Scrollable Teacher Badges */}
        <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar py-1">
          {teacherCards.map((item, idx) => (
            <div
              key={`${item.teacherId}-${item.subject}-${idx}`}
              draggable={!isReadOnly}
              onDragStart={e => handleDragStartTeacher(e, item)}
              onDragEnd={() => { draggedItemRef.current = null; }}
              className="shrink-0 flex items-center gap-2 px-3 py-2 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 cursor-grab active:cursor-grabbing transition-all hover:scale-[1.02] shadow-sm select-none"
              title="Drag this faculty & subject into any timetable cell below"
            >
              <div className="h-7 w-7 rounded-xl bg-indigo-500/40 text-amber-300 flex items-center justify-center font-bold text-xs shrink-0">
                <GripVertical className="h-3.5 w-3.5 opacity-60" />
              </div>
              <div className="text-left leading-tight">
                <div className="text-xs font-black text-white truncate max-w-[140px]">
                  {item.teacherName}
                </div>
                <div className="text-[10px] font-semibold text-amber-300 flex items-center gap-1">
                  <span className="truncate max-w-[130px]">{item.subject}</span>
                  {item.isMapped && (
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" title="Officially Mapped" />
                  )}
                </div>
              </div>
              <Badge className="ml-1 bg-black/30 text-indigo-200 text-[9px] font-mono border-none px-1 py-0">
                {item.periodsScheduled}P
              </Badge>
            </div>
          ))}

          {teacherCards.length === 0 && (
            <div className="text-xs text-indigo-300/70 py-2">
              No faculty found matching search filters.
            </div>
          )}
        </div>
      </div>

      {/* Interactive Drag & Drop Workspace Matrix */}
      <div className="rounded-3xl border bg-card p-5 shadow-xs overflow-x-auto">
        <div className="flex items-center justify-between pb-4 mb-4 border-b">
          <div>
            <h4 className="text-base font-black text-slate-900 flex items-center gap-2">
              <Clock className="h-4 w-4 text-indigo-600" />
              Weekly Interactive Master Schedule · Class: {selectedClass}
            </h4>
            <p className="text-xs text-muted-foreground font-medium mt-0.5">
              Drag periods across days or drag teachers from the upper palette directly into slots.
            </p>
          </div>
          <Badge
            variant="outline"
            className="text-xs font-black uppercase border-indigo-200 text-indigo-700 bg-indigo-50"
          >
            {periods.filter(p => p.className === selectedClass).length} Scheduled Slots
          </Badge>
        </div>

        <table className="w-full min-w-[950px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b bg-slate-50 dark:bg-slate-900/50">
              <th className="p-3 font-black text-slate-600 w-28 uppercase text-[11px]">Period / Day</th>
              {DAYS.map(day => (
                <th key={day} className="p-3 font-black text-slate-800 text-center uppercase text-[11px]">
                  {day}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {PERIOD_NUMBERS.map(periodNum => {
              const peer = periods.find(p => p.periodNumber === periodNum);
              const timeRange = peer ? `${peer.startTime} - ${peer.endTime}` : `Period ${periodNum}`;

              return (
                <tr key={periodNum} className="hover:bg-slate-50/30 transition-colors">
                  <td className="p-3 align-top font-bold text-slate-800 bg-slate-50/60 dark:bg-slate-900/20 border-r">
                    <div className="text-xs font-black text-slate-900">Period {periodNum}</div>
                    <div className="text-[10px] text-muted-foreground font-semibold flex items-center gap-1 mt-0.5">
                      <Clock className="h-2.5 w-2.5" /> {timeRange}
                    </div>
                  </td>

                  {DAYS.map(day => {
                    const period = periods.find(
                      p =>
                        p.day === day &&
                        p.periodNumber === periodNum &&
                        p.className.trim().toLowerCase() === selectedClass.trim().toLowerCase()
                    );

                    const isOver = dragOverTarget?.day === day && dragOverTarget?.periodNumber === periodNum;

                    return (
                      <td
                        key={day}
                        onDragOver={e => handleDragOver(e, day, periodNum)}
                        onDragLeave={handleDragLeave}
                        onDrop={e => handleDrop(e, day, periodNum)}
                        className={`p-2 align-top h-24 transition-colors border-r last:border-r-0 ${
                          isOver ? 'bg-indigo-100/70 border-2 border-dashed border-indigo-500' : ''
                        }`}
                      >
                        {period ? (
                          <div
                            draggable={!isReadOnly}
                            onDragStart={e => handleDragStartPeriod(e, period)}
                            onDragEnd={() => { draggedItemRef.current = null; }}
                            onClick={() => handleOpenSlot(day, periodNum, period)}
                            className={`group relative p-2.5 rounded-2xl border text-xs cursor-pointer shadow-xs transition-all hover:shadow-md ${
                              period.isSubstitution
                                ? 'bg-amber-50 border-amber-300 text-amber-950'
                                : 'bg-white dark:bg-slate-900 border-slate-200 hover:border-indigo-400'
                            }`}
                          >
                            {!isReadOnly && (
                              <div className="absolute right-1.5 top-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                <GripVertical className="h-3.5 w-3.5 text-slate-400 cursor-grab" />
                              </div>
                            )}

                            <div className="font-black text-slate-900 text-xs truncate pr-4">
                              {period.subject}
                            </div>

                            <div className="text-[11px] font-bold text-indigo-700 dark:text-indigo-400 mt-1 flex items-center gap-1 truncate">
                              <User className="h-3 w-3 shrink-0" />
                              <span className="truncate">{period.teacherName || 'Faculty'}</span>
                            </div>

                            <div className="text-[10px] text-muted-foreground font-medium mt-1 flex items-center justify-between">
                              <span className="flex items-center gap-0.5">
                                <Building className="h-2.5 w-2.5" /> {period.roomNumber || 'R-101'}
                              </span>
                              {period.isSubstitution && (
                                <Badge className="bg-amber-500 text-white text-[8px] font-black px-1 py-0">
                                  Proxy
                                </Badge>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div
                            onClick={() => handleOpenSlot(day, periodNum)}
                            className="h-full min-h-[5rem] rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-300 hover:text-indigo-600 hover:border-indigo-300 hover:bg-indigo-50/30 cursor-pointer transition-all"
                          >
                            <Plus className="h-4 w-4" />
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Direct Slot Edit & Conflict Modal */}
      <Dialog open={isSlotModalOpen} onOpenChange={setIsSlotModalOpen}>
        <DialogContent className="max-w-md rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-black flex items-center gap-2">
              <Clock className="h-5 w-5 text-indigo-600" />
              {editingSlotId ? 'Edit Scheduled Period' : 'Assign New Period Slot'}
            </DialogTitle>
            <DialogDescription className="text-xs font-semibold text-muted-foreground">
              {selectedClass} • {slotDay} (Period {slotPeriodNum})
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveModal} className="space-y-4 pt-2">
            {conflictWarning && (
              <div className="p-3 rounded-2xl bg-rose-50 border border-rose-300 text-rose-800 space-y-2 text-xs">
                <div className="flex items-center gap-2 font-black">
                  <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
                  <span>Scheduling Conflict Detected</span>
                </div>
                <p className="text-[11px] font-semibold">{conflictWarning}</p>
                <div className="flex items-center gap-2 pt-1 border-t border-rose-200">
                  <input
                    type="checkbox"
                    id="overrideCheck"
                    checked={overrideConflict}
                    onChange={e => setOverrideConflict(e.target.checked)}
                    className="h-4 w-4 rounded text-rose-600 font-bold"
                  />
                  <label htmlFor="overrideCheck" className="text-[11px] font-bold cursor-pointer">
                    Authorise override &amp; schedule anyway
                  </label>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase text-slate-600">Subject</Label>
              <select
                value={slotSubject}
                onChange={e => setSlotSubject(e.target.value)}
                className="w-full h-10 rounded-xl border border-input bg-white px-3 font-bold text-xs text-slate-900"
              >
                {subjects.map(s => (
                  <option key={s.id} value={s.name}>
                    {s.name} ({s.category})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase text-slate-600">Teacher / Faculty</Label>
              <select
                value={slotTeacherName}
                onChange={e => setSlotTeacherName(e.target.value)}
                className="w-full h-10 rounded-xl border border-input bg-white px-3 font-bold text-xs text-slate-900"
              >
                <option value="">Unassigned</option>
                {teachingStaff.map(t => (
                  <option key={t.id} value={t.name}>
                    {t.name} ({t.designation || 'Faculty'})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-slate-600">Start Time</Label>
                <Input
                  type="time"
                  value={slotStartTime}
                  onChange={e => setSlotStartTime(e.target.value)}
                  className="h-10 rounded-xl font-bold text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-slate-600">End Time</Label>
                <Input
                  type="time"
                  value={slotEndTime}
                  onChange={e => setSlotEndTime(e.target.value)}
                  className="h-10 rounded-xl font-bold text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase text-slate-600">Room / Hall</Label>
              <Input
                value={slotRoom}
                onChange={e => setSlotRoom(e.target.value)}
                placeholder="Room 101 / Physics Lab"
                className="h-10 rounded-xl font-bold text-xs"
              />
            </div>

            <DialogFooter className="flex items-center justify-between pt-3 gap-2">
              {editingSlotId ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={handleDeleteCurrentSlot}
                  className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 text-xs font-bold"
                >
                  <Trash2 className="h-4 w-4 mr-1" /> Delete Slot
                </Button>
              ) : (
                <div />
              )}

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsSlotModalOpen(false)}
                  className="rounded-xl font-bold"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-xl font-black bg-indigo-600 hover:bg-indigo-700 text-white"
                >
                  {isSaving ? 'Saving...' : 'Save Slot'}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
