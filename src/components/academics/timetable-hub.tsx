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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import { useAuth } from '@/firebase/provider';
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
  ArrowRight,
  Download,
  Upload,
  BookOpen,
  FileSpreadsheet,
  FileText,
  Palette,
  RefreshCw,
} from 'lucide-react';
import type { TimetablePeriod, DayOfWeek, SubjectCategory, AcademicSubject, TeacherSubjectMapping, TeacherAvailability, TimetableSubstitutionLog } from '@/lib/types';
import { cn } from '@/lib/utils';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import { AcademicAppearanceStudio, AcademicThemeConfig, ACADEMIC_THEME_PRESETS } from './theme-design-studio';
import { TeacherSubjectMappingView } from './teacher-subject-mapping-view';
import { TeacherAvailabilityView } from './teacher-availability-view';
import { AutomaticSlotSuggestionsView } from './automatic-slot-suggestions-view';
import { SubstitutionCentreView } from './substitution-centre-view';
import { WorkloadAndReportsView } from './workload-and-reports-view';
import { VisualTimetableBuilder } from './visual-timetable-builder';
import { WholeSchoolMasterTimetableView } from './whole-school-master-timetable-view';
import { getOrderedClassList } from '@/lib/class-order-helper';
import { DEFAULT_ACADEMIC_SUBJECTS, BOARD_CURRICULUM_SEEDS } from '@/lib/academic-subjects';
import type { AcademicBoard } from '@/lib/types';

const DAYS: DayOfWeek[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const SUBJECT_CATEGORIES: SubjectCategory[] = [
  'Core Academic',
  'Science & Lab',
  'Languages',
  'Divinity & Moral Science',
  'Vocational & Computer',
  'Sports & Co-Curricular',
  'Other'
];

export const INITIAL_SUBJECTS: AcademicSubject[] = DEFAULT_ACADEMIC_SUBJECTS;

export function TimetableHub({ initialTab = 'class' }: { initialTab?: string }) {
  const { employees, classFees, branches, currentUser, currentUserRole, currentUserProfile, holidays, biometricData, leaveRequests } = useData();
  const { toast } = useToast();
  const auth = useAuth();

  const isExecutiveOrAdmin =
    currentUserRole === 'executive' ||
    currentUserRole === 'superadmin' ||
    (currentUserRole as string) === 'super-admin' ||
    currentUserRole === 'admin';
  const canEditClassTimetable = isExecutiveOrAdmin ||
    currentUserRole === 'branch' || currentUserRole === 'branch_manager' || currentUserRole === 'principal' ||
    currentUserProfile?.assignedDuties?.['canManageTimetable'] === true;

  const defaultBranchId = currentUserProfile?.branchId || (branches && branches[0]?.id) || 'main_branch';
  const [selectedBranchId, setSelectedBranchId] = React.useState<string>(isExecutiveOrAdmin ? 'ALL' : defaultBranchId);

  const [activeTab, setActiveTab] = React.useState(initialTab);
  const [selectedDay, setSelectedDay] = React.useState<DayOfWeek>('Monday');
  const [selectedClass, setSelectedClass] = React.useState<string>('all');
  const [selectedTeacher, setSelectedTeacher] = React.useState<string>('all');
  const [selectedCategory, setSelectedCategory] = React.useState<string>('all');

  // Subjects registry state
  const [subjects, setSubjects] = React.useState<AcademicSubject[]>(INITIAL_SUBJECTS);

  // Master periods state
  const [periods, setPeriods] = React.useState<TimetablePeriod[]>([]);
  const [teacherMappings, setTeacherMappings] = React.useState<TeacherSubjectMapping[]>([]);
  const [teacherAvailabilities, setTeacherAvailabilities] = React.useState<TeacherAvailability[]>([]);
  const [substitutionLogs, setSubstitutionLogs] = React.useState<TimetableSubstitutionLog[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);

  // Theme Studio State
  const [isThemeOpen, setIsThemeOpen] = React.useState(false);
  const [activeTheme, setActiveTheme] = React.useState<AcademicThemeConfig>(ACADEMIC_THEME_PRESETS[0]);

  // Modal Dialog states
  const [isAddModalOpen, setIsAddModalOpen] = React.useState(false);
  const [isBulkTimeModalOpen, setIsBulkTimeModalOpen] = React.useState(false);
  const [isSubjectModalOpen, setIsSubjectModalOpen] = React.useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = React.useState(false);
  const [isSubstitutionModalOpen, setIsSubstitutionModalOpen] = React.useState(false);
  const [substitutePeriod, setSubstitutePeriod] = React.useState<TimetablePeriod | null>(null);

  // Form State for Individual Period Slot
  const [formDay, setFormDay] = React.useState<DayOfWeek>('Monday');
  const [formPeriodNum, setFormPeriodNum] = React.useState<number>(1);
  const [formStartTime, setFormStartTime] = React.useState('08:30');
  const [formEndTime, setFormEndTime] = React.useState('09:15');
  const [formClassName, setFormClassName] = React.useState('');
  const [formSubject, setFormSubject] = React.useState('');
  const [formSubjectCategory, setFormSubjectCategory] = React.useState<SubjectCategory>('Core Academic');
  const [formTeacher, setFormTeacher] = React.useState('');
  const [formRoom, setFormRoom] = React.useState('Room 101');
  const [formBranchId, setFormBranchId] = React.useState<string>(defaultBranchId);

  // Form State for Subject Creation
  const [newSubjName, setNewSubjName] = React.useState('');
  const [newSubjCode, setNewSubjCode] = React.useState('');
  const [newSubjCategory, setNewSubjCategory] = React.useState<SubjectCategory>('Core Academic');
  const [newSubjBoard, setNewSubjBoard] = React.useState<AcademicBoard>('PSEB');
  const [selectedBoardFilter, setSelectedBoardFilter] = React.useState<string>('all');

  // Bulk Time Update State (update timing across entire school at once)
  const [bulkPeriodNum, setBulkPeriodNum] = React.useState<number>(1);
  const [bulkStartTime, setBulkStartTime] = React.useState('08:30');
  const [bulkEndTime, setBulkEndTime] = React.useState('09:15');
  const [bulkTargetDay, setBulkTargetDay] = React.useState<string>('all');

  // Substitution state
  const [subTeacherName, setSubTeacherName] = React.useState('');
  const [subReason, setSubReason] = React.useState('Teacher on Casual Leave (CL)');

  const getAuthToken = React.useCallback(async () => {
    // Wait for Firebase to restore a real online session before falling back to
    // the app context, which may contain a synthetic offline user.
    try {
      await (auth as any)?.authStateReady?.();
    } catch {}
    const signedInUser = auth?.currentUser || currentUser;
    if (!signedInUser) {
      throw new Error('Your sign-in session is not ready. Refresh the page and sign in again before changing the timetable.');
    }
    try {
      const token = await signedInUser.getIdToken(true);
      if (!token || token === 'offline-token') {
        throw new Error('');
      }
      return token;
    } catch {
      throw new Error('Timetable changes need an online sign-in. Reconnect to the internet and sign in again, then retry.');
    }
  }, [auth, currentUser]);

  // Load cloud timetable periods, mappings, availabilities and substitutions
  const loadCloudTimetable = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const token = await getAuthToken();
      const bId = selectedBranchId !== 'ALL' ? selectedBranchId : '';
      
      const subjectBranchId = selectedBranchId !== 'ALL' ? selectedBranchId : defaultBranchId;
      const [periodsRes, mappingsRes, availRes, subsRes, subjectsRes] = await Promise.all([
        fetch(`/api/academics/records?module=timetable&branchId=${bId}`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`/api/academics/records?module=teacher_subjects&branchId=${bId}`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`/api/academics/records?module=teacher_availability&branchId=${bId}`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`/api/academics/records?module=substitutions&branchId=${bId}`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`/api/academics/records?module=subjects&branchId=${subjectBranchId}`, { headers: { Authorization: `Bearer ${token}` } }),
      ]);

      if (periodsRes.ok) {
        const data = await periodsRes.json();
        setPeriods(data.records || []);
      }
      if (mappingsRes.ok) {
        const data = await mappingsRes.json();
        setTeacherMappings(data.records || []);
      }
      if (availRes.ok) {
        const data = await availRes.json();
        setTeacherAvailabilities(data.records || []);
      }
      if (subsRes.ok) {
        const data = await subsRes.json();
        setSubstitutionLogs(data.records || []);
      }
      if (subjectsRes.ok) {
        const data = await subjectsRes.json();
        const registry = new Map(INITIAL_SUBJECTS.map(subject => [subject.id, subject]));
        for (const subject of data.records || []) {
          if (subject.isActive === false) registry.delete(subject.id);
          else registry.set(subject.id, subject);
        }
        setSubjects(Array.from(registry.values()));
      }
    } catch (e) {
      console.warn('Could not load timetable data from cloud:', e);
    } finally {
      setIsLoading(false);
    }
  }, [getAuthToken, selectedBranchId, defaultBranchId]);

  React.useEffect(() => {
    loadCloudTimetable();
  }, [loadCloudTimetable]);

  // Persistence helpers
  const persistPeriods = async (newPeriods: TimetablePeriod[], affectedPeriod?: TimetablePeriod) => {
    if (affectedPeriod) {
      const token = await getAuthToken();
      const response = await fetch('/api/academics/records', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          module: 'timetable',
          action: 'save',
          recordId: affectedPeriod.id,
          recordData: affectedPeriod,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.success === false) throw new Error(result.error || 'Timetable slot could not be saved.');
    }
    setPeriods(newPeriods);
  };

  // Teacher-Subject Mapping handlers
  const handleSaveTeacherMapping = async (mapping: TeacherSubjectMapping) => {
    setTeacherMappings(prev => {
      const idx = prev.findIndex(m => m.id === mapping.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = mapping;
        return copy;
      }
      return [...prev, mapping];
    });

    try {
      const token = await getAuthToken();
      await fetch('/api/academics/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          module: 'teacher_subjects',
          action: 'save',
          recordId: mapping.id,
          recordData: mapping,
        }),
      });
    } catch (err) {
      console.error('Failed to save mapping to cloud:', err);
    }
  };

  const handleDeleteTeacherMapping = async (id: string) => {
    setTeacherMappings(prev => prev.filter(m => m.id !== id));
    try {
      const token = await getAuthToken();
      await fetch('/api/academics/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          module: 'teacher_subjects',
          action: 'delete',
          recordId: id,
        }),
      });
      toast({ title: 'Mapping Deleted', description: 'Subject mapping removed.' });
    } catch (err: any) {
      toast({ title: 'Delete Failed', description: err.message, variant: 'destructive' });
    }
  };

  // Teacher Availability handlers
  const handleSaveTeacherAvailability = async (availability: TeacherAvailability) => {
    setTeacherAvailabilities(prev => {
      const idx = prev.findIndex(a => a.id === availability.id || a.teacherId === availability.teacherId);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = availability;
        return copy;
      }
      return [...prev, availability];
    });

    try {
      const token = await getAuthToken();
      await fetch('/api/academics/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          module: 'teacher_availability',
          action: 'save',
          recordId: availability.id,
          recordData: availability,
        }),
      });
    } catch (err) {
      console.error('Failed to save availability to cloud:', err);
    }
  };

  // Advanced Substitution Handlers
  const handleApplyAdvancedSubstitution = async ({
    period,
    substituteTeacherId,
    substituteTeacherName,
    reason,
    date,
  }: {
    period: TimetablePeriod;
    substituteTeacherId: string;
    substituteTeacherName: string;
    reason: string;
    date: string;
  }) => {
    const originalTeacherId = period.originalTeacherId || period.teacherId;
    const originalTeacherName = period.originalTeacherName || period.teacherName || 'Assigned Faculty';

    const updatedPeriod: TimetablePeriod = {
      ...period,
      isSubstitution: true,
      substitutionTeacherId: substituteTeacherId,
      substitutionTeacherName: substituteTeacherName,
      substitutionReason: reason,
      originalTeacherId,
      originalTeacherName,
      substitutionDate: date,
    };

    const newLog: TimetableSubstitutionLog = {
      id: `sublog_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      periodId: period.id,
      branchId: period.branchId || selectedBranchId || 'main_branch',
      date,
      day: period.day,
      periodNumber: period.periodNumber,
      className: period.className,
      section: period.section,
      subject: period.subject,
      originalTeacherId: originalTeacherId || '',
      originalTeacherName,
      substituteTeacherId,
      substituteTeacherName,
      reason,
      status: 'active',
      createdAt: new Date().toISOString(),
    };

    // Update state
    setPeriods(prev => prev.map(p => (p.id === period.id ? updatedPeriod : p)));
    setSubstitutionLogs(prev => [newLog, ...prev]);

    // Persist both
    const token = await getAuthToken();
    await Promise.all([
      fetch('/api/academics/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          module: 'timetable',
          action: 'save',
          recordId: updatedPeriod.id,
          recordData: updatedPeriod,
        }),
      }),
      fetch('/api/academics/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          module: 'substitutions',
          action: 'save',
          recordId: newLog.id,
          recordData: newLog,
        }),
      }),
    ]);
  };

  const handleRestoreOriginalTeacher = async (periodId: string) => {
    const targetPeriod = periods.find(p => p.id === periodId);
    if (!targetPeriod) return;

    const restoredPeriod: TimetablePeriod = {
      ...targetPeriod,
      isSubstitution: false,
      substitutionTeacherId: undefined,
      substitutionTeacherName: undefined,
      substitutionReason: undefined,
      teacherId: targetPeriod.originalTeacherId || targetPeriod.teacherId,
      teacherName: targetPeriod.originalTeacherName || targetPeriod.teacherName,
    };

    setPeriods(prev => prev.map(p => (p.id === periodId ? restoredPeriod : p)));
    setSubstitutionLogs(prev =>
      prev.map(l => (l.periodId === periodId && l.status === 'active' ? { ...l, status: 'cancelled' } : l))
    );

    const token = await getAuthToken();
    await fetch('/api/academics/records', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        module: 'timetable',
        action: 'save',
        recordId: restoredPeriod.id,
        recordData: restoredPeriod,
      }),
    });
  };

  // Direct slot update from Visual Timetable Builder or Automatic Slot suggestions
  const handleSaveVisualSlot = async (slot: TimetablePeriod) => {
    // 1. Persist the timetable slot
    await persistPeriods(
      periods.some(p => p.id === slot.id) ? periods.map(p => (p.id === slot.id ? slot : p)) : [...periods, slot],
      slot
    );

    // 2. Automatically sync teacher-subject mapping if faculty is assigned
    if (slot.teacherName && slot.subject) {
      const matchedTeacher = (employees || []).find(
        e => e.name === slot.teacherName || (slot.teacherId && e.id === slot.teacherId)
      );
      const targetTeacherId = slot.teacherId || matchedTeacher?.id || `emp_${slot.teacherName.toLowerCase().replace(/\s+/g, '_')}`;

      const existingMapping = teacherMappings.find(
        m => m.teacherId === targetTeacherId || m.teacherName === slot.teacherName
      );

      if (existingMapping) {
        const primary = existingMapping.primarySubjects || [];
        const secondary = existingMapping.secondarySubjects || [];
        const classes = existingMapping.classes || [];
        const needsSubject = !primary.includes(slot.subject) && !secondary.includes(slot.subject);
        const needsClass = slot.className && !classes.includes(slot.className);

        if (needsSubject || needsClass) {
          const updatedMapping: TeacherSubjectMapping = {
            ...existingMapping,
            primarySubjects: needsSubject ? [...primary, slot.subject] : primary,
            classes: needsClass ? [...classes, slot.className] : classes,
          };
          await handleSaveTeacherMapping(updatedMapping);
        }
      } else {
        // Create new mapping automatically
        const newMapping: TeacherSubjectMapping = {
          id: `tsm_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          teacherId: targetTeacherId,
          teacherName: slot.teacherName,
          primarySubjects: [slot.subject],
          secondarySubjects: [],
          classes: slot.className ? [slot.className] : [],
          maxPeriodsPerDay: 6,
          maxPeriodsPerWeek: 30,
          branchId: selectedBranchId !== 'ALL' ? selectedBranchId : defaultBranchId,
        };
        await handleSaveTeacherMapping(newMapping);
      }
    }
  };

  const handleDeleteVisualSlot = async (slotId: string) => {
    handleDeletePeriod(slotId);
  };

  const handleAssignTeacherFromSuggestions = async (slotData: {
    day: DayOfWeek;
    periodNumber: number;
    className: string;
    subject: string;
    teacherId: string;
    teacherName: string;
    startTime: string;
    endTime: string;
  }) => {
    const existing = periods.find(
      p => p.day === slotData.day &&
           p.periodNumber === slotData.periodNumber &&
           p.className.trim().toLowerCase() === slotData.className.trim().toLowerCase()
    );

    const slotPayload: TimetablePeriod = {
      id: existing?.id || `p_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      branchId: selectedBranchId !== 'ALL' ? selectedBranchId : 'main_branch',
      periodNumber: slotData.periodNumber,
      periodName: `Period ${slotData.periodNumber}`,
      startTime: slotData.startTime,
      endTime: slotData.endTime,
      day: slotData.day,
      classId: `cls_${slotData.className.toLowerCase().replace(/\s+/g, '_')}`,
      className: slotData.className,
      subject: slotData.subject,
      teacherId: slotData.teacherId,
      teacherName: slotData.teacherName,
      roomNumber: existing?.roomNumber || 'Room 101',
    };

    await handleSaveVisualSlot(slotPayload);
    toast({
      title: 'Teacher Allocated',
      description: `${slotData.teacherName} assigned to ${slotData.className} • ${slotData.subject} (${slotData.day}, Period ${slotData.periodNumber}).`,
    });
  };

  const persistSubjects = (newSubjects: AcademicSubject[]) => {
    const previousSubjects = subjects;
    setSubjects(newSubjects);
    const branchId = selectedBranchId !== 'ALL' ? selectedBranchId : defaultBranchId;
    void (async () => {
      const token = await getAuthToken();
      const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
      const added = newSubjects.filter(subject => !previousSubjects.some(existing => existing.id === subject.id));
      const removed = previousSubjects.filter(subject => !newSubjects.some(next => next.id === subject.id));
      const responses = await Promise.all([
        ...added.map(subject => fetch('/api/academics/records', { method: 'POST', headers, body: JSON.stringify({ module: 'subjects', action: 'save', recordId: subject.id, recordData: { ...subject, branchId } }) })),
        ...removed.map(subject => fetch('/api/academics/records', { method: 'POST', headers, body: JSON.stringify({ module: 'subjects', action: 'save', recordId: subject.id, recordData: { ...subject, branchId, isActive: false } }) })),
      ]);
      if (responses.some(response => !response.ok)) throw new Error('Some subject changes could not be saved to the academic registry.');
    })().catch(error => {
      toast({ title: 'Subject registry not saved', description: error.message || 'Could not sync subjects to the ERP.', variant: 'destructive' });
    });
  };

  // Synchronize available classes strictly from the institutional Fee Hub (classFees) respecting srNo order
  const officialClasses = React.useMemo(() => {
    const fromPeriods = periods.map(p => p.className).filter(Boolean);
    return getOrderedClassList(classFees, fromPeriods);
  }, [classFees, periods]);

  const selectedClassInChargeStaffIds = React.useMemo(() => {
    return Array.from(new Set((classFees || [])
      .filter(item => (item.name || item.className) === selectedClass &&
        (selectedBranchId === 'ALL' || item.branchId === selectedBranchId))
      .flatMap(item => item.inChargeStaffIds || [])));
  }, [classFees, selectedClass, selectedBranchId]);

  // Default selectedClass to the first ordered class so timetable builder is immediately active
  React.useEffect(() => {
    if (selectedClass === 'all' && officialClasses.length > 0) {
      setSelectedClass(officialClasses[0]);
    }
  }, [officialClasses, selectedClass]);

  // Set initial form class if available
  React.useEffect(() => {
    if (!formClassName && officialClasses.length > 0) {
      setFormClassName(officialClasses[0]);
    }
  }, [officialClasses, formClassName]);

  // Unique teachers list from official HR staff registry
  const uniqueTeachers = React.useMemo(() => {
    const fromEmployees = (employees || [])
      .filter(e => e.facultyType === 'Teaching' || !e.facultyType)
      .map(e => e.name || `${e.firstName || ''} ${e.lastName || ''}`.trim())
      .filter(Boolean);
    const fromPeriods = periods.map(p => p.teacherName).filter(Boolean) as string[];
    return Array.from(new Set([...fromEmployees, ...fromPeriods])).sort();
  }, [employees, periods]);

  // Branch names mapping helper
  const getBranchName = React.useCallback((bId?: string) => {
    if (!bId || bId === 'ALL') return 'All Branches / Central Secretariat';
    const found = (branches || []).find(b => b.id === bId);
    return found ? (found.name || (found as any).branchName || bId) : bId;
  }, [branches]);

  // Filtered Periods by Branch, Day, Class, Category, and Teacher
  const branchScopedPeriods = React.useMemo(() => {
    return periods.filter(p => {
      if (selectedBranchId !== 'ALL' && p.branchId && p.branchId !== selectedBranchId) {
        return false;
      }
      return true;
    });
  }, [periods, selectedBranchId]);

  const classFilteredPeriods = React.useMemo(() => {
    return branchScopedPeriods.filter(p => {
      if (p.day !== selectedDay) return false;
      if (selectedClass !== 'all' && p.className !== selectedClass) return false;
      if (selectedCategory !== 'all' && p.subjectCategory !== selectedCategory) return false;
      return true;
    }).sort((a, b) => a.periodNumber - b.periodNumber);
  }, [branchScopedPeriods, selectedDay, selectedClass, selectedCategory]);

  const teacherFilteredPeriods = React.useMemo(() => {
    return branchScopedPeriods.filter(p => {
      if (p.day !== selectedDay) return false;
      if (selectedTeacher !== 'all' && p.teacherName !== selectedTeacher) return false;
      if (selectedCategory !== 'all' && p.subjectCategory !== selectedCategory) return false;
      return true;
    }).sort((a, b) => a.periodNumber - b.periodNumber);
  }, [branchScopedPeriods, selectedDay, selectedTeacher, selectedCategory]);

  const substitutionsList = React.useMemo(() => {
    return branchScopedPeriods.filter(p => p.isSubstitution);
  }, [branchScopedPeriods]);

  // Teacher Workload computation
  const teacherWorkloads = React.useMemo(() => {
    const map = new Map<string, { totalPeriods: number; subjects: Set<string>; classes: Set<string>; branchId?: string }>();
    branchScopedPeriods.forEach(p => {
      const t = p.teacherName || 'Unassigned';
      if (!map.has(t)) {
        map.set(t, { totalPeriods: 0, subjects: new Set(), classes: new Set(), branchId: p.branchId });
      }
      const entry = map.get(t)!;
      entry.totalPeriods += 1;
      if (p.subject) entry.subjects.add(p.subject);
      if (p.className) entry.classes.add(p.className);
    });

    return Array.from(map.entries()).map(([teacher, data]) => ({
      teacher,
      branchName: getBranchName(data.branchId),
      totalPeriods: data.totalPeriods,
      subjects: Array.from(data.subjects).join(', '),
      classes: Array.from(data.classes).join(', '),
      status: data.totalPeriods > 30 ? 'Overloaded' : data.totalPeriods < 15 ? 'Available' : 'Optimal',
    })).sort((a, b) => b.totalPeriods - a.totalPeriods);
  }, [branchScopedPeriods, getBranchName]);

  // Handlers
  const handleAddPeriod = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formClassName) {
      toast({ title: 'Class Required', description: 'Please choose an official class from the Fee Hub.', variant: 'destructive' });
      return;
    }
    if (!formSubject) {
      toast({ title: 'Subject Required', description: 'Please specify or select a subject.', variant: 'destructive' });
      return;
    }

    const newEntry: TimetablePeriod = {
      id: `p_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      branchId: formBranchId || defaultBranchId,
      periodNumber: Number(formPeriodNum) || 1,
      periodName: `Period ${formPeriodNum}`,
      startTime: formStartTime,
      endTime: formEndTime,
      day: formDay,
      classId: `cls_${formClassName.toLowerCase().replace(/\s+/g, '_')}`,
      className: formClassName,
      subject: formSubject,
      subjectCategory: formSubjectCategory,
      teacherName: formTeacher || 'Assigned Faculty',
      roomNumber: formRoom,
    };

    const updated = [...periods, newEntry];
    persistPeriods(updated);
    setIsAddModalOpen(false);
    toast({
      title: 'Timetable Slot Scheduled',
      description: `${formClassName} • ${formSubject} (${formDay}, Period ${formPeriodNum}) added successfully.`,
    });
  };

  const handleBulkTimeUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    let count = 0;
    const updated = periods.map(p => {
      const matchPeriod = p.periodNumber === Number(bulkPeriodNum);
      const matchDay = bulkTargetDay === 'all' || p.day === bulkTargetDay;
      const matchBranch = selectedBranchId === 'ALL' || !p.branchId || p.branchId === selectedBranchId;
      if (matchPeriod && matchDay && matchBranch) {
        count++;
        return {
          ...p,
          startTime: bulkStartTime,
          endTime: bulkEndTime,
        };
      }
      return p;
    });

    persistPeriods(updated);
    setIsBulkTimeModalOpen(false);
    toast({
      title: 'Master Period Timings Synchronized ⚡',
      description: `Updated Period ${bulkPeriodNum} timing (${bulkStartTime} - ${bulkEndTime}) across ${count} scheduled classes.`,
    });
  };

  const handleCreateSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubjName.trim()) return;
    const item: AcademicSubject = {
      id: `sub_${Date.now()}`,
      name: newSubjName.trim(),
      code: newSubjCode.trim() || undefined,
      category: newSubjCategory,
      board: newSubjBoard,
      branchId: selectedBranchId !== 'ALL' ? selectedBranchId : defaultBranchId,
    };
    const updated = [...subjects, item];
    persistSubjects(updated);
    setFormSubject(item.name);
    setFormSubjectCategory(item.category);
    setNewSubjName('');
    setNewSubjCode('');
    setIsSubjectModalOpen(false);
    toast({
      title: 'Curriculum Subject Registered',
      description: `${item.name} added under ${item.category} (${newSubjBoard}).`,
    });
  };

  const handleSeedBoardCurriculum = (board: AcademicBoard) => {
    const seeds = BOARD_CURRICULUM_SEEDS[board] || [];
    const currentNames = new Set(subjects.map(s => s.name.trim().toLowerCase()));
    const newItems: AcademicSubject[] = [];

    seeds.forEach(s => {
      if (!currentNames.has(s.name.trim().toLowerCase())) {
        newItems.push({
          ...s,
          id: `sub_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          branchId: selectedBranchId !== 'ALL' ? selectedBranchId : defaultBranchId,
        });
      }
    });

    if (newItems.length === 0) {
      toast({
        title: `${board} Subjects Already Populated`,
        description: `All standardized subjects for ${board} already exist in your registry.`,
      });
      return;
    }

    const updated = [...subjects, ...newItems];
    persistSubjects(updated);
    toast({
      title: `${board} Curriculum Ingested 📚`,
      description: `Added ${newItems.length} official subjects for ${board} board curriculum.`,
    });
  };

  const handleDeletePeriod = (id: string) => {
    const updated = periods.filter(p => p.id !== id);
    persistPeriods(updated);
    toast({
      title: 'Slot Removed',
      description: 'Period removed from master schedule.',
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

  // EXCEL EXPORT
  const handleExportExcel = () => {
    const dataToExport = branchScopedPeriods.map(p => ({
      'Branch': getBranchName(p.branchId),
      'Day': p.day,
      'Period': p.periodNumber,
      'Period Name': p.periodName || `Period ${p.periodNumber}`,
      'Start Time': p.startTime,
      'End Time': p.endTime,
      'Class': p.className,
      'Subject': p.subject,
      'Category': p.subjectCategory || 'Core Academic',
      'Teacher': p.teacherName || 'Assigned Staff',
      'Room / Venue': p.roomNumber || '',
      'Is Proxy / Sub': p.isSubstitution ? 'Yes' : 'No',
      'Proxy Teacher': p.substitutionTeacherName || '',
      'Proxy Reason': p.substitutionReason || '',
    }));

    const ws = XLSX.utils.json_to_sheet(dataToExport);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Academic_Timetable');
    XLSX.writeFile(wb, `SGPC_Academic_Timetable_${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast({
      title: 'Excel Export Complete 📊',
      description: 'Master academic timetable sheet downloaded successfully.',
    });
  };

  // PDF EXPORT
  const handleExportPdf = () => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    doc.setFontSize(16);
    doc.text('SGPC ACADEMIC & INSTITUTIONAL TIMETABLE REPORT', 40, 40);
    doc.setFontSize(10);
    doc.text(`Scope: ${selectedBranchId === 'ALL' ? 'Consolidated All Institutions' : getBranchName(selectedBranchId)} | Date: ${new Date().toLocaleDateString()}`, 40, 60);

    const rows = branchScopedPeriods.map(p => [
      p.day,
      `P${p.periodNumber}`,
      `${p.startTime}-${p.endTime}`,
      p.className,
      p.subject,
      p.subjectCategory || 'Core',
      p.isSubstitution ? `${p.teacherName} (Proxy: ${p.substitutionTeacherName})` : (p.teacherName || 'Staff'),
      p.roomNumber || 'Room 101'
    ]);

    if ((doc as any).autoTable) {
      (doc as any).autoTable({
        head: [['Day', 'Slot', 'Time', 'Class', 'Subject', 'Category', 'Faculty / Proxy', 'Room']],
        body: rows,
        startY: 75,
        theme: 'grid',
        styles: { fontSize: 8 },
        headStyles: { fillColor: [15, 23, 42] }
      });
    }

    doc.save(`SGPC_Timetable_${new Date().toISOString().slice(0, 10)}.pdf`);
    toast({
      title: 'PDF Timetable Generated 📄',
      description: 'Print-ready institutional master timetable exported.',
    });
  };

  // EXCEL TEMPLATE DOWNLOAD
  const handleDownloadSampleExcel = () => {
    const sample = [
      {
        'Day*': 'Monday',
        'PeriodNumber*': 1,
        'StartTime*': '08:30',
        'EndTime*': '09:15',
        'Class*': officialClasses[0] || '10th-A',
        'Subject*': 'Mathematics',
        'Category': 'Core Academic',
        'Teacher': uniqueTeachers[0] || 'Sardar Gurpreet Singh',
        'Room': 'Room 101'
      },
      {
        'Day*': 'Monday',
        'PeriodNumber*': 2,
        'StartTime*': '09:15',
        'EndTime*': '10:00',
        'Class*': officialClasses[0] || '10th-A',
        'Subject*': 'Punjabi Literature',
        'Category': 'Languages',
        'Teacher': uniqueTeachers[1] || 'Bibi Harjeet Kaur',
        'Room': 'Room 101'
      }
    ];

    const ws = XLSX.utils.json_to_sheet(sample);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Sample_Timetable');
    XLSX.writeFile(wb, 'SGPC_Timetable_Import_Template.xlsx');
  };

  // EXCEL / SPREADSHEET IMPORT
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = evt.target?.result;
        if (!data) throw new Error('File is empty.');
        const wb = XLSX.read(data, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rawJson: any[] = XLSX.utils.sheet_to_json(ws);

        if (!Array.isArray(rawJson) || rawJson.length === 0) {
          throw new Error('No valid records found in spreadsheet.');
        }

        const importedPeriods: TimetablePeriod[] = [];
        rawJson.forEach((row, idx) => {
          const mapped: any = {};
          Object.keys(row).forEach(k => {
            const clean = k.trim().toLowerCase().replace('*', '').replace(/\s+/g, '');
            mapped[clean] = row[k];
          });

          const day = (mapped.day || 'Monday') as DayOfWeek;
          const periodNumber = Number(mapped.periodnumber || mapped.period || idx + 1);
          const className = String(mapped.class || mapped.classname || '10th-A').trim();
          const subject = String(mapped.subject || 'General Studies').trim();
          const category = (mapped.category || 'Core Academic') as SubjectCategory;
          const teacher = String(mapped.teacher || mapped.teachername || 'Assigned Faculty').trim();
          const startTime = String(mapped.starttime || '08:30').trim();
          const endTime = String(mapped.endtime || '09:15').trim();
          const roomNumber = String(mapped.room || mapped.roomnumber || 'Room 101').trim();

          importedPeriods.push({
            id: `p_imp_${Date.now()}_${idx}`,
            branchId: selectedBranchId !== 'ALL' ? selectedBranchId : defaultBranchId,
            periodNumber,
            periodName: `Period ${periodNumber}`,
            startTime,
            endTime,
            day: DAYS.includes(day) ? day : 'Monday',
            classId: `cls_${className.toLowerCase().replace(/\s+/g, '_')}`,
            className,
            subject,
            subjectCategory: SUBJECT_CATEGORIES.includes(category) ? category : 'Core Academic',
            teacherName: teacher,
            roomNumber,
          });
        });

        const merged = [...periods, ...importedPeriods];
        persistPeriods(merged);
        setIsImportModalOpen(false);
        toast({
          title: 'Timetable Spreadsheet Imported 🎉',
          description: `Successfully loaded ${importedPeriods.length} period slots into the master database.`,
        });
      } catch (err: any) {
        toast({
          title: 'Import Failed',
          description: err.message || 'Unable to parse spreadsheet file.',
          variant: 'destructive',
        });
      }
    };
    reader.readAsArrayBuffer(file);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-3xl border-2 border-primary/20 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-6 md:p-8 shadow-xl text-white relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-primary/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-primary font-black uppercase tracking-widest text-[11px]">
              <CalendarDays className="h-4 w-4" /> Academic Master Scheduling & Multi-Branch Studio
            </div>
            <h1 className="text-2xl md:text-3xl font-black tracking-tight">
              Institutional Timetable & Curriculum Studio
            </h1>
            <p className="text-slate-300 text-xs md:text-sm max-w-2xl font-medium">
              School-wide period breakdowns, subject categorized curriculum, instant timing updates, teacher substitution proxies, and PDF/Excel sync.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportExcel}
              className="h-10 rounded-2xl font-bold text-xs gap-1.5 border-white/20 bg-white/10 text-white hover:bg-white/20 shadow-md"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-400" /> Export Excel
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportPdf}
              className="h-10 rounded-2xl font-bold text-xs gap-1.5 border-white/20 bg-white/10 text-white hover:bg-white/20 shadow-md"
            >
              <FileText className="h-4 w-4 text-rose-400" /> Export PDF
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsImportModalOpen(true)}
              className="h-10 rounded-2xl font-bold text-xs gap-1.5 border-white/20 bg-white/10 text-white hover:bg-white/20 shadow-md"
            >
              <Upload className="h-4 w-4 text-sky-400" /> Import Excel
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsBulkTimeModalOpen(true)}
              className="h-10 rounded-2xl font-bold text-xs gap-1.5 border-amber-400/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 shadow-md"
            >
              <Clock className="h-4 w-4 text-amber-400" /> Bulk Timing Update
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsThemeOpen(true)}
              className="h-10 rounded-2xl font-bold text-xs gap-1.5 border-white/20 bg-white/10 text-white hover:bg-white/20 shadow-md"
            >
              <Palette className="h-4 w-4" style={{ color: activeTheme.accentColor }} /> Theme Studio
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={loadCloudTimetable}
              className="h-10 w-10 p-0 rounded-2xl border-white/20 bg-white/10 text-white hover:bg-white/20 shadow-md"
              title="Refresh Schedule"
            >
              <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
            </Button>
            <Button
              size="sm"
              onClick={() => setIsAddModalOpen(true)}
              className="h-10 rounded-2xl font-black text-xs gap-1.5 shadow-lg bg-primary text-white hover:bg-primary/90"
            >
              <Plus className="h-4 w-4" /> Schedule Slot
            </Button>
          </div>
        </div>
      </div>

      {/* Cross-Institution Filter Bar (For Executive & Central Admins) */}
      {isExecutiveOrAdmin && (
        <Card className="rounded-2xl border bg-card p-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Building className="h-4 w-4 text-primary" />
              <span className="text-xs font-black uppercase text-foreground">Select Institution / Branch:</span>
            </div>
            <div className="w-full sm:w-80">
              <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
                <SelectTrigger className="h-10 rounded-xl font-bold text-xs">
                  <SelectValue placeholder="All Affiliated Branches" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="ALL" className="font-bold text-xs">
                    Consolidated View (All SGPC Institutions)
                  </SelectItem>
                  {(branches || []).map(b => (
                    <SelectItem key={b.id} value={b.id} className="font-bold text-xs">
                      {b.name || (b as any).branchName || b.id} {b.city ? `(${b.city})` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </Card>
      )}

      {/* Main Tabs Navigation */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl h-auto flex flex-wrap gap-1 border">
          <TabsTrigger
            value="class"
            className="rounded-xl font-bold text-xs py-2 px-3.5 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:shadow-sm flex items-center gap-1.5"
          >
            <CalendarDays className="h-3.5 w-3.5 text-primary" />
            <span>Class Timetable</span>
          </TabsTrigger>
          <TabsTrigger
            value="whole-school"
            className="rounded-xl font-bold text-xs py-2 px-3.5 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:shadow-sm flex items-center gap-1.5"
          >
            <Building className="h-3.5 w-3.5 text-emerald-600" />
            <span>Whole School Timetable</span>
            <Badge className="ml-1 bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border-none text-[9px] font-black">
              Master
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="teacher"
            className="rounded-xl font-bold text-xs py-2 px-3.5 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:shadow-sm flex items-center gap-1.5"
          >
            <Users className="h-3.5 w-3.5 text-indigo-500" />
            <span>Teacher Timetable</span>
          </TabsTrigger>
          <TabsTrigger
            value="mapping"
            className="rounded-xl font-bold text-xs py-2 px-3.5 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:shadow-sm flex items-center gap-1.5"
          >
            <BookOpen className="h-3.5 w-3.5 text-indigo-600" />
            <span>Teacher–Subject Mapping</span>
            {teacherMappings.length > 0 && (
              <Badge className="ml-1 bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border-none text-[9px] font-black">
                {teacherMappings.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger
            value="availability"
            className="rounded-xl font-bold text-xs py-2 px-3.5 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:shadow-sm flex items-center gap-1.5"
          >
            <Clock className="h-3.5 w-3.5 text-emerald-600" />
            <span>Teacher Availability</span>
          </TabsTrigger>
          <TabsTrigger
            value="suggestions"
            className="rounded-xl font-bold text-xs py-2 px-3.5 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:shadow-sm flex items-center gap-1.5"
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-500" />
            <span>Automatic Slot Suggestions</span>
          </TabsTrigger>
          <TabsTrigger
            value="substitution"
            className="rounded-xl font-bold text-xs py-2 px-3.5 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:shadow-sm flex items-center gap-1.5"
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-600" />
            <span>Substitution Centre</span>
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
            <span>Workload & Reports</span>
          </TabsTrigger>
          <TabsTrigger
            value="subjects"
            className="rounded-xl font-bold text-xs py-2 px-3.5 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:shadow-sm flex items-center gap-1.5"
          >
            <Layers className="h-3.5 w-3.5 text-slate-500" />
            <span>Curriculum Subjects</span>
          </TabsTrigger>
        </TabsList>

        {/* 1. CLASS TIME TABLE TAB */}
        <TabsContent value="class" className="space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 rounded-2xl border bg-card">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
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

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <Label className="text-xs font-bold text-muted-foreground shrink-0">Class:</Label>
                <Select value={selectedClass} onValueChange={setSelectedClass}>
                  <SelectTrigger className="w-40 h-9 rounded-xl font-bold text-xs">
                    <SelectValue placeholder="All Classes" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="all" className="font-bold text-xs">All Classes</SelectItem>
                    {officialClasses.map(c => (
                      <SelectItem key={c} value={c} className="font-bold text-xs">{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-2">
                <Label className="text-xs font-bold text-muted-foreground shrink-0">Category:</Label>
                <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                  <SelectTrigger className="w-44 h-9 rounded-xl font-bold text-xs">
                    <SelectValue placeholder="All Categories" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="all" className="font-bold text-xs">All Categories</SelectItem>
                    {SUBJECT_CATEGORIES.map(cat => (
                      <SelectItem key={cat} value={cat} className="font-bold text-xs">{cat}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          {/* Drag & Drop Visual Builder When Specific Class Selected */}
          {selectedClass !== 'all' ? (
            <VisualTimetableBuilder
              periods={branchScopedPeriods}
              mappings={teacherMappings}
              availabilities={teacherAvailabilities}
              employees={employees}
              subjects={subjects}
              officialClasses={officialClasses}
              classInChargeStaffIds={selectedClassInChargeStaffIds}
              selectedClass={selectedClass}
              selectedBranchId={selectedBranchId}
              onSaveSlot={handleSaveVisualSlot}
              onDeleteSlot={handleDeleteVisualSlot}
              isReadOnly={!canEditClassTimetable}
            />
          ) : (
            <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 text-xs font-bold text-indigo-900 flex items-center justify-between">
              <span>Select an individual class above to unlock the interactive Drag & Drop master timetable builder.</span>
              <Button size="sm" onClick={() => setSelectedClass(officialClasses[0] || '10th-A')} className="rounded-xl font-black text-xs bg-indigo-600 text-white hover:bg-indigo-700">
                Open {officialClasses[0] || '10th-A'} Builder
              </Button>
            </div>
          )}

          {/* Periods Grid */}
          {classFilteredPeriods.length === 0 ? (
            <Card className="rounded-3xl border-2 border-dashed p-12 text-center text-muted-foreground space-y-3">
              <CalendarDays className="h-12 w-12 mx-auto opacity-30 text-primary" />
              <p className="text-sm font-bold">
                No periods scheduled for {selectedDay} ({selectedClass === 'all' ? 'All Classes' : selectedClass}).
              </p>
              <div className="flex items-center justify-center gap-3 pt-2">
                <Button size="sm" onClick={() => setIsAddModalOpen(true)} className="rounded-xl font-bold text-xs">
                  Schedule First Slot
                </Button>
                <Button size="sm" variant="outline" onClick={() => setIsImportModalOpen(true)} className="rounded-xl font-bold text-xs">
                  Upload Excel
                </Button>
              </div>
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
                        {p.subjectCategory && (
                          <Badge variant="outline" className="text-[9px] font-bold text-muted-foreground border-slate-200">
                            {p.subjectCategory}
                          </Badge>
                        )}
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
                      {p.branchId && selectedBranchId === 'ALL' && (
                        <div className="flex justify-between items-center text-[10px] text-muted-foreground">
                          <span>Institution:</span>
                          <span className="font-semibold">{getBranchName(p.branchId)}</span>
                        </div>
                      )}
                    </div>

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

        {/* WHOLE SCHOOL MASTER TIMETABLE TAB */}
        <TabsContent value="whole-school" className="space-y-6">
          <WholeSchoolMasterTimetableView
            periods={branchScopedPeriods}
            officialClasses={officialClasses}
            selectedDay={selectedDay}
            onSelectDay={setSelectedDay}
            onOpenClassSlot={(className) => {
              setSelectedClass(className);
              setActiveTab('class');
            }}
          />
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
              <Card key={p.id} className="p-5 rounded-3xl border shadow-sm space-y-3 bg-card">
                <div className="flex justify-between items-start">
                  <div>
                    <Badge variant="outline" className="font-black text-[10px] border-primary/30 text-primary">
                      {p.day} • {p.periodName || `Period ${p.periodNumber}`}
                    </Badge>
                    <h4 className="font-black text-base text-foreground mt-1">{p.subject}</h4>
                    {p.subjectCategory && (
                      <span className="text-[10px] text-muted-foreground font-semibold">
                        Category: {p.subjectCategory}
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-xs font-semibold text-muted-foreground">
                    {p.startTime} - {p.endTime}
                  </span>
                </div>
                <div className="border-t pt-2.5 text-xs text-muted-foreground space-y-1">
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

        {/* 3. TEACHER-SUBJECT MAPPING TAB */}
        <TabsContent value="mapping" className="space-y-6">
          <TeacherSubjectMappingView
            mappings={teacherMappings}
            employees={employees}
            subjects={subjects}
            officialClasses={officialClasses}
            selectedBranchId={selectedBranchId}
            onSaveMapping={handleSaveTeacherMapping}
            onDeleteMapping={handleDeleteTeacherMapping}
            isReadOnly={!isExecutiveOrAdmin}
          />
        </TabsContent>

        {/* 4. TEACHER AVAILABILITY TAB */}
        <TabsContent value="availability" className="space-y-6">
          <TeacherAvailabilityView
            availabilities={teacherAvailabilities}
            employees={employees}
            periods={branchScopedPeriods}
            selectedBranchId={selectedBranchId}
            onSaveAvailability={handleSaveTeacherAvailability}
            isReadOnly={!isExecutiveOrAdmin}
          />
        </TabsContent>

        {/* 5. AUTOMATIC SLOT SUGGESTIONS TAB */}
        <TabsContent value="suggestions" className="space-y-6">
          <AutomaticSlotSuggestionsView
            periods={branchScopedPeriods}
            mappings={teacherMappings}
            availabilities={teacherAvailabilities}
            employees={employees}
            subjects={subjects}
            officialClasses={officialClasses}
            selectedBranchId={selectedBranchId}
            onAssignTeacherToSlot={handleAssignTeacherFromSuggestions}
            isReadOnly={!isExecutiveOrAdmin}
          />
        </TabsContent>

        {/* 6. SUBSTITUTION CENTRE TAB */}
        <TabsContent value="substitution" className="space-y-6">
          <SubstitutionCentreView
            periods={branchScopedPeriods}
            substitutions={substitutionLogs}
            mappings={teacherMappings}
            availabilities={teacherAvailabilities}
            employees={employees}
            selectedBranchId={selectedBranchId}
            biometricRecords={biometricData?.data || []}
            holidays={holidays}
            leaveRequests={leaveRequests}
            onApplySubstitution={handleApplyAdvancedSubstitution}
            onRestoreOriginalTeacher={handleRestoreOriginalTeacher}
            isReadOnly={!isExecutiveOrAdmin}
          />
        </TabsContent>

        {/* 7. WORKLOAD & REPORTS TAB */}
        <TabsContent value="workload" className="space-y-6">
          <WorkloadAndReportsView
            periods={branchScopedPeriods}
            mappings={teacherMappings}
            availabilities={teacherAvailabilities}
            employees={employees}
            officialClasses={officialClasses}
            selectedBranchId={selectedBranchId}
            getBranchName={getBranchName}
          />
        </TabsContent>

        {/* 8. SUBJECTS & CATEGORIES REGISTRY TAB */}
        <TabsContent value="subjects" className="space-y-6">
          {/* Quick Curriculum Seeding by Board */}
          <Card className="rounded-3xl border border-indigo-200 bg-gradient-to-r from-indigo-50/80 via-white to-sky-50/50 p-6 shadow-xs space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700 bg-indigo-100/70 px-2.5 py-1 rounded-md">
                  Standardized Board Curriculum Seeding
                </span>
                <h3 className="text-base font-black text-indigo-950 mt-1 flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-amber-500" />
                  Instant Subject Ingestion by Academic Board
                </h3>
                <p className="text-xs text-indigo-900/70 max-w-2xl mt-0.5">
                  Populate standard syllabus subjects, codes, and official curriculum categories in 1-click for PSEB, CBSE, ICSE, or Cambridge/IB boards.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {(['PSEB', 'CBSE', 'ICSE', 'Cambridge / IB', 'General'] as AcademicBoard[]).map(b => (
                  <Button
                    key={b}
                    size="sm"
                    variant="outline"
                    onClick={() => handleSeedBoardCurriculum(b)}
                    className="h-9 px-3 rounded-xl font-black text-xs border-indigo-200 bg-white hover:bg-indigo-600 hover:text-white transition-all shadow-xs"
                  >
                    + Seed {b}
                  </Button>
                ))}
              </div>
            </div>
          </Card>

          <Card className="rounded-3xl border shadow-sm">
            <CardHeader className="p-6 border-b bg-muted/20">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base font-black flex items-center gap-2">
                    <BookOpen className="h-5 w-5 text-emerald-600" /> Academic Subjects &amp; Curriculum Category Registry
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Define standardized school subjects with categories (Core, Lab, Languages, Divinity, Sports, Vocational) and Board affiliations.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={selectedBoardFilter}
                    onChange={(e) => setSelectedBoardFilter(e.target.value)}
                    className="h-9 px-3 text-xs rounded-xl border border-slate-200 bg-white font-bold"
                  >
                    <option value="all">All Boards</option>
                    <option value="PSEB">PSEB</option>
                    <option value="CBSE">CBSE</option>
                    <option value="ICSE">ICSE</option>
                    <option value="Cambridge / IB">Cambridge / IB</option>
                    <option value="General">General</option>
                  </select>
                  <Button
                    size="sm"
                    onClick={() => setIsSubjectModalOpen(true)}
                    className="rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                  >
                    <Plus className="h-4 w-4" /> Add New Subject
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-6">
              <div className="rounded-2xl border overflow-hidden">
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow>
                      <TableHead className="text-xs font-bold">Subject Name</TableHead>
                      <TableHead className="text-xs font-bold">Code</TableHead>
                      <TableHead className="text-xs font-bold">Affiliated Board</TableHead>
                      <TableHead className="text-xs font-bold">Curriculum Category</TableHead>
                      <TableHead className="text-xs font-bold text-center">Periods In Schedule</TableHead>
                      <TableHead className="text-xs font-bold text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {subjects
                      .filter(s => selectedBoardFilter === 'all' || s.board === selectedBoardFilter || (!s.board && selectedBoardFilter === 'General'))
                      .map(s => {
                      const count = periods.filter(p => p.subject.toLowerCase() === s.name.toLowerCase()).length;
                      return (
                        <TableRow key={s.id} className="hover:bg-muted/30">
                          <TableCell className="font-bold text-xs text-foreground">
                            {s.name}
                          </TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground">
                            {s.code || '—'}
                          </TableCell>
                          <TableCell className="text-xs">
                            <Badge variant="outline" className="text-[10px] font-bold border-indigo-200 text-indigo-700 bg-indigo-50/50">
                              {s.board || 'General'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs">
                            <Badge className={cn(
                              "text-[10px] font-bold border-none",
                              s.category === 'Core Academic' ? "bg-blue-100 text-blue-800" :
                              s.category === 'Science & Lab' ? "bg-emerald-100 text-emerald-800" :
                              s.category === 'Languages' ? "bg-amber-100 text-amber-800" :
                              s.category === 'Divinity & Moral Science' ? "bg-purple-100 text-purple-800" :
                              "bg-slate-100 text-slate-800"
                            )}>
                              {s.category}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs font-black text-center text-primary">
                            {count}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                const updated = subjects.filter(sub => sub.id !== s.id);
                                persistSubjects(updated);
                                toast({ title: 'Subject Deleted', description: `${s.name} removed.` });
                              }}
                              className="h-7 w-7 p-0 text-rose-500 hover:text-rose-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 4. SUBSTITUTION TAB */}
        <TabsContent value="substitution" className="space-y-6">
          <Card className="rounded-3xl border shadow-sm">
            <CardHeader className="p-6 border-b bg-muted/20">
              <CardTitle className="text-base font-black flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-amber-500" /> Active Teacher Substitutions & Proxy Ledger
              </CardTitle>
              <CardDescription className="text-xs">
                Automated proxy tracking for teachers on casual leave, duty leave, or medical leave.
              </CardDescription>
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

        {/* 5. TEACHER WORKLOAD TAB */}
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

        {/* 6. LECTURE TRACKING TAB */}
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
                  <p className="text-[10px] font-bold uppercase text-purple-700 dark:text-purple-400">Total Curriculum Slots</p>
                  <p className="text-2xl font-black text-purple-700 dark:text-purple-400 mt-1">{periods.length}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* MODAL 1: ADD TIMETABLE SLOT */}
      <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
        <DialogContent className="sm:max-w-[500px] rounded-3xl p-6 shadow-2xl border bg-white dark:bg-slate-900">
          <DialogHeader>
            <DialogTitle className="text-base font-black flex items-center gap-2">
              <CalendarDays className="h-5 w-5 text-primary" /> Schedule Timetable Period Slot
            </DialogTitle>
            <DialogDescription className="text-xs">
              Assign class from Fee Hub, select subject with category, timing, faculty, and room.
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
                <Label className="text-[10px] font-black uppercase text-muted-foreground">Class (From Fee Hub)</Label>
                <Select value={formClassName} onValueChange={setFormClassName}>
                  <SelectTrigger className="h-10 rounded-xl font-bold text-xs bg-muted/40">
                    <SelectValue placeholder="Select class" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl max-h-56">
                    {officialClasses.map(c => (
                      <SelectItem key={c} value={c} className="font-bold text-xs">{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-[10px] font-black uppercase text-muted-foreground">Subject</Label>
                  <button
                    type="button"
                    onClick={() => setIsSubjectModalOpen(true)}
                    className="text-[10px] font-bold text-primary hover:underline"
                  >
                    + New
                  </button>
                </div>
                <Select
                  value={formSubject}
                  onValueChange={(val) => {
                    setFormSubject(val);
                    const found = subjects.find(s => s.name === val);
                    if (found) setFormSubjectCategory(found.category);
                  }}
                >
                  <SelectTrigger className="h-10 rounded-xl font-bold text-xs bg-muted/40">
                    <SelectValue placeholder="Select subject" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl max-h-56">
                    {subjects.map(s => (
                      <SelectItem key={s.id} value={s.name} className="font-bold text-xs">
                        {s.name} ({s.category})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-muted-foreground">Subject Category</Label>
              <Select value={formSubjectCategory} onValueChange={(val: any) => setFormSubjectCategory(val)}>
                <SelectTrigger className="h-10 rounded-xl font-bold text-xs bg-muted/40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {SUBJECT_CATEGORIES.map(cat => (
                    <SelectItem key={cat} value={cat} className="font-bold text-xs">{cat}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
                placeholder="e.g. Room 101 / Physics Lab / Gurmat Hall"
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

      {/* MODAL 2: BULK TIMING UPDATE */}
      <Dialog open={isBulkTimeModalOpen} onOpenChange={setIsBulkTimeModalOpen}>
        <DialogContent className="sm:max-w-[460px] rounded-3xl p-6 shadow-2xl border bg-white dark:bg-slate-900">
          <DialogHeader>
            <DialogTitle className="text-base font-black flex items-center gap-2">
              <Clock className="h-5 w-5 text-amber-500" /> Bulk School Period Timing Update
            </DialogTitle>
            <DialogDescription className="text-xs">
              Change start & end times for an entire period across all classes in one action.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleBulkTimeUpdate} className="space-y-4 pt-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase text-muted-foreground">Select Period Number</Label>
                <Input
                  type="number"
                  min="1"
                  max="12"
                  value={bulkPeriodNum}
                  onChange={(e) => setBulkPeriodNum(Number(e.target.value))}
                  className="h-10 rounded-xl font-bold text-xs bg-muted/40"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase text-muted-foreground">Target Day</Label>
                <Select value={bulkTargetDay} onValueChange={setBulkTargetDay}>
                  <SelectTrigger className="h-10 rounded-xl font-bold text-xs bg-muted/40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="all" className="font-bold text-xs">All Days (Mon-Sat)</SelectItem>
                    {DAYS.map(d => (
                      <SelectItem key={d} value={d} className="font-bold text-xs">{d}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase text-muted-foreground">New Start Time</Label>
                <Input
                  type="time"
                  value={bulkStartTime}
                  onChange={(e) => setBulkStartTime(e.target.value)}
                  className="h-10 rounded-xl font-bold text-xs bg-muted/40"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase text-muted-foreground">New End Time</Label>
                <Input
                  type="time"
                  value={bulkEndTime}
                  onChange={(e) => setBulkEndTime(e.target.value)}
                  className="h-10 rounded-xl font-bold text-xs bg-muted/40"
                  required
                />
              </div>
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setIsBulkTimeModalOpen(false)} className="rounded-xl font-bold text-xs">
                Cancel
              </Button>
              <Button type="submit" className="rounded-xl font-black text-xs bg-amber-500 hover:bg-amber-600 text-slate-950">
                Update All Slots
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL 3: ADD NEW SUBJECT WITH CATEGORY */}
      <Dialog open={isSubjectModalOpen} onOpenChange={setIsSubjectModalOpen}>
        <DialogContent className="sm:max-w-[420px] rounded-3xl p-6 shadow-2xl border bg-white dark:bg-slate-900">
          <DialogHeader>
            <DialogTitle className="text-base font-black flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-emerald-600" /> Register Academic Subject
            </DialogTitle>
            <DialogDescription className="text-xs">
              Define curriculum subject and map to official category.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateSubject} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-muted-foreground">Subject Name</Label>
              <Input
                placeholder="e.g. Science (Biology)"
                value={newSubjName}
                onChange={(e) => setNewSubjName(e.target.value)}
                className="h-10 rounded-xl font-bold text-xs bg-muted/40"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-muted-foreground">Subject Code (Optional)</Label>
              <Input
                placeholder="e.g. BIO-101"
                value={newSubjCode}
                onChange={(e) => setNewSubjCode(e.target.value)}
                className="h-10 rounded-xl font-mono text-xs bg-muted/40"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-muted-foreground">Academic Board</Label>
              <Select value={newSubjBoard} onValueChange={(val: any) => setNewSubjBoard(val)}>
                <SelectTrigger className="h-10 rounded-xl font-bold text-xs bg-muted/40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {(['PSEB', 'CBSE', 'ICSE', 'Cambridge / IB', 'General'] as AcademicBoard[]).map(b => (
                    <SelectItem key={b} value={b} className="font-bold text-xs">{b}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-muted-foreground">Curriculum Category</Label>
              <Select value={newSubjCategory} onValueChange={(val: any) => setNewSubjCategory(val)}>
                <SelectTrigger className="h-10 rounded-xl font-bold text-xs bg-muted/40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {SUBJECT_CATEGORIES.map(cat => (
                    <SelectItem key={cat} value={cat} className="font-bold text-xs">{cat}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setIsSubjectModalOpen(false)} className="rounded-xl font-bold text-xs">
                Cancel
              </Button>
              <Button type="submit" className="rounded-xl font-black text-xs bg-emerald-600 text-white">
                Save Subject
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL 4: EXCEL IMPORT */}
      <Dialog open={isImportModalOpen} onOpenChange={setIsImportModalOpen}>
        <DialogContent className="sm:max-w-[480px] rounded-3xl p-6 shadow-2xl border bg-white dark:bg-slate-900">
          <DialogHeader>
            <DialogTitle className="text-base font-black flex items-center gap-2">
              <Upload className="h-5 w-5 text-sky-500" /> Upload Timetable Spreadsheet (.xlsx, .xls)
            </DialogTitle>
            <DialogDescription className="text-xs">
              Bulk populate complete school timetable from your Excel spreadsheet.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            <div className="p-4 rounded-2xl bg-sky-50/50 border border-sky-200 text-xs text-sky-900 space-y-2">
              <p className="font-bold">Required Columns in Excel:</p>
              <p className="font-mono text-[11px] text-muted-foreground">
                Day, PeriodNumber, StartTime, EndTime, Class, Subject, Category, Teacher, Room
              </p>
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={handleDownloadSampleExcel}
                className="p-0 h-auto font-bold text-xs text-sky-700 underline flex items-center gap-1"
              >
                <Download className="h-3.5 w-3.5" /> Download Sample Excel Template
              </Button>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-muted-foreground">Select Excel File</Label>
              <Input
                type="file"
                accept=".xlsx, .xls, .csv"
                onChange={handleFileUpload}
                className="h-12 rounded-2xl bg-muted/40 font-bold pt-3"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setIsImportModalOpen(false)} className="rounded-xl font-bold text-xs">
                Close
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* MODAL 5: ASSIGN SUBSTITUTION */}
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

      {/* Appearance Modal */}
      <AcademicAppearanceStudio
        isOpen={isThemeOpen}
        onClose={() => setIsThemeOpen(false)}
        moduleName="timetable"
        currentTheme={activeTheme}
        onApplyTheme={setActiveTheme}
      />
    </div>
  );
}
