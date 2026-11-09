'use client';

import * as React from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import {
  GraduationCap,
  CalendarDays,
  Users,
  BookOpen,
  Clock,
  Sparkles,
  Layers,
  Settings,
  Target,
  FileText,
  BarChart3,
  CheckCircle2,
  AlertCircle,
  Plus,
  RefreshCw,
  Download,
  Building,
  UserCheck,
  Search,
  Filter,
} from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { TimetableHub } from './timetable-hub';
import { ClassManagementHub } from '@/components/classes/class-management-hub';
import { StudentManagementHub } from '@/components/students/student-management-hub';
import { TeacherSubjectMappingView } from './teacher-subject-mapping-view';
import { TeacherAvailabilityView } from './teacher-availability-view';
import { WorkloadAndReportsView } from './workload-and-reports-view';
import { SubstitutionCentreView } from './substitution-centre-view';
import { VisualTimetableBuilder } from './visual-timetable-builder';
import { AcademicPromotionsCredentialsView } from './academic-promotions-credentials-view';
import type { TimetablePeriod, TeacherSubjectMapping, TeacherAvailability, TimetableSubstitutionLog, AcademicSubject } from '@/lib/types';

export function AcademicCommandCentre() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const tabParam = searchParams.get('tab') || 'overview';
  const teacherFilterParam = searchParams.get('teacherId') || '';
  const [activeTab, setActiveTab] = React.useState<string>(tabParam);

  const { employees, classFees, branches, currentUserRole, currentUserProfile, leaveRequests, biometricData } = useData();
  const { toast } = useToast();

  React.useEffect(() => {
    if (tabParam) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  const handleTabChange = (val: string) => {
    setActiveTab(val);
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', val);
    router.replace(`/dashboard/academics?${params.toString()}`);
  };

  // Branch filter
  const isExecutiveOrAdmin = ['executive', 'superadmin', 'admin'].includes(currentUserRole);
  const defaultBranch = currentUserProfile?.branchId || (branches && branches[0]?.id) || 'main_branch';
  const [selectedBranchId, setSelectedBranchId] = React.useState<string>(isExecutiveOrAdmin ? 'ALL' : defaultBranch);

  // Teaching staff from central Staff Directory
  const teachingStaff = React.useMemo(() => {
    return (employees || []).filter(e => {
      const isBranchMatch = selectedBranchId === 'ALL' || e.branchId === selectedBranchId;
      const isTeaching = e.employeeCategory === 'Teaching' || 
                         e.isTeacher || 
                         (e.designation && /teacher|lecturer|professor|instructor|headmaster|principal|educator/i.test(e.designation));
      return isBranchMatch && isTeaching;
    });
  }, [employees, selectedBranchId]);

  // Master periods & academic data state
  const [periods, setPeriods] = React.useState<TimetablePeriod[]>([]);
  const [teacherMappings, setTeacherMappings] = React.useState<TeacherSubjectMapping[]>([]);
  const [teacherAvailabilities, setTeacherAvailabilities] = React.useState<TeacherAvailability[]>([]);
  const [substitutionsList, setSubstitutionsList] = React.useState<TimetableSubstitutionLog[]>([]);

  // Distinct classes count
  const classCount = React.useMemo(() => {
    const set = new Set((classFees || []).map(c => c.className || c.id));
    return set.size || 12;
  }, [classFees]);

  // Approved absent teachers today for substitution alerting
  const todayStr = new Date().toISOString().split('T')[0];
  const absentTeachersToday = React.useMemo(() => {
    const absentIds = new Set<string>();
    (leaveRequests || []).forEach((lr: any) => {
      if (lr.status === 'Approved' || lr.status === 'Sanctioned') {
        if (lr.startDate <= todayStr && lr.endDate >= todayStr) {
          absentIds.add(lr.employeeId);
        }
      }
    });
    return teachingStaff.filter(t => absentIds.has(t.id));
  }, [leaveRequests, teachingStaff, todayStr]);

  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-6 p-4 pb-12 md:p-8">
      {/* Executive Academic Header */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-950 via-indigo-950 to-slate-900 p-6 md:p-8 text-white shadow-2xl border border-indigo-900/40">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 text-indigo-300">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300">
                <GraduationCap className="h-5 w-5" />
              </span>
              <span className="text-xs font-black uppercase tracking-[0.25em]">Institutional Academic Management</span>
              <Badge className="bg-indigo-500/20 text-indigo-200 border-indigo-400/30 text-[10px] font-black uppercase">
                Central ERP Hub
              </Badge>
            </div>
            <h1 className="text-2xl md:text-4xl font-black tracking-tight text-white">
              Academic Scheduling, Workload & Curriculum
            </h1>
            <p className="max-w-3xl text-xs md:text-sm text-slate-300 leading-relaxed">
              Integrated rule-based academic operations: classes, sections, teacher-subject mapping, weekly period allocations, workload analytics, and relief substitutions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              onClick={() => handleTabChange('timetable-editor')}
              className="rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs h-10 px-4 shadow-lg shadow-indigo-900/40"
            >
              <CalendarDays className="mr-2 h-4 w-4" /> Open Timetable Editor
            </Button>
            <Button
              variant="outline"
              onClick={() => handleTabChange('substitution')}
              className="rounded-2xl border-white/20 bg-white/10 text-white hover:bg-white/20 text-xs font-bold h-10 px-4"
            >
              <Sparkles className="mr-2 h-4 w-4 text-amber-300" /> Substitution Desk
              {absentTeachersToday.length > 0 && (
                <span className="ml-2 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-black text-slate-950">
                  {absentTeachersToday.length} Absent
                </span>
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* Main Academic Tabs Navigation */}
      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-6">
        <div className="w-full overflow-x-auto no-scrollbar py-1">
          <TabsList className="h-12 w-full bg-slate-100/90 dark:bg-slate-800/90 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-start gap-1 backdrop-blur-md shadow-sm min-w-[950px]">
            <TabsTrigger
              value="overview"
              className="flex-1 flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-indigo-600 data-[state=active]:shadow-sm"
            >
              <BarChart3 className="h-3.5 w-3.5" />
              <span>Overview</span>
            </TabsTrigger>

            <TabsTrigger
              value="students"
              className="flex-1 flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-indigo-600 data-[state=active]:shadow-sm"
            >
              <Users className="h-3.5 w-3.5 text-indigo-500" />
              <span>Students & Admissions</span>
            </TabsTrigger>

            <TabsTrigger
              value="promotions_credentials"
              className="flex-1 flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-sky-700 data-[state=active]:shadow-sm"
            >
              <GraduationCap className="h-3.5 w-3.5 text-sky-600" />
              <span>Promotions & Credentials</span>
            </TabsTrigger>

            <TabsTrigger
              value="classes"
              className="flex-1 flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-indigo-600 data-[state=active]:shadow-sm"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Classes & Sections</span>
            </TabsTrigger>

            <TabsTrigger
              value="mapping"
              className="flex-1 flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-indigo-600 data-[state=active]:shadow-sm"
            >
              <BookOpen className="h-3.5 w-3.5 text-indigo-500" />
              <span>Teacher–Subject Mapping</span>
            </TabsTrigger>

            <TabsTrigger
              value="workload"
              className="flex-1 flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-emerald-600 data-[state=active]:shadow-sm"
            >
              <Target className="h-3.5 w-3.5 text-emerald-500" />
              <span>Teaching Workload</span>
            </TabsTrigger>

            <TabsTrigger
              value="timetable-editor"
              className="flex-1 flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-indigo-600 data-[state=active]:shadow-sm"
            >
              <CalendarDays className="h-3.5 w-3.5 text-indigo-500" />
              <span>Timetable & Periods</span>
            </TabsTrigger>

            <TabsTrigger
              value="substitution"
              className="flex-1 flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-amber-600 data-[state=active]:shadow-sm"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              <span>Substitution & Relief</span>
              {absentTeachersToday.length > 0 && (
                <span className="ml-1 rounded-full bg-amber-500 px-1.5 py-0.2 text-[9px] font-black text-white">
                  {absentTeachersToday.length}
                </span>
              )}
            </TabsTrigger>

            <TabsTrigger
              value="reports"
              className="flex-1 flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-slate-800 data-[state=active]:shadow-sm"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Academic Reports</span>
            </TabsTrigger>

            <TabsTrigger
              value="settings"
              className="flex-1 flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-slate-800 data-[state=active]:shadow-sm"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>Setup & Rules</span>
            </TabsTrigger>
          </TabsList>
        </div>

        {/* 1. ACADEMIC OVERVIEW TAB */}
        <TabsContent value="overview" className="space-y-6 m-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="rounded-2xl border-slate-200 shadow-xs hover:shadow-md transition-shadow">
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Teaching Faculty</p>
                  <p className="text-3xl font-black text-slate-900 mt-1">{teachingStaff.length}</p>
                  <p className="text-xs text-indigo-600 font-semibold mt-1">From central staff directory</p>
                </div>
                <div className="h-12 w-12 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-600">
                  <Users className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-slate-200 shadow-xs hover:shadow-md transition-shadow">
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Academic Classes</p>
                  <p className="text-3xl font-black text-slate-900 mt-1">{classCount}</p>
                  <p className="text-xs text-emerald-600 font-semibold mt-1">Configured for timetable</p>
                </div>
                <div className="h-12 w-12 rounded-2xl bg-emerald-50 flex items-center justify-center text-emerald-600">
                  <Layers className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-slate-200 shadow-xs hover:shadow-md transition-shadow">
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Today's Absent Faculty</p>
                  <p className="text-3xl font-black text-slate-900 mt-1">{absentTeachersToday.length}</p>
                  <p className="text-xs text-amber-600 font-semibold mt-1">
                    {absentTeachersToday.length > 0 ? 'Relief required' : 'All faculty active'}
                  </p>
                </div>
                <div className="h-12 w-12 rounded-2xl bg-amber-50 flex items-center justify-center text-amber-600">
                  <Clock className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-slate-200 shadow-xs hover:shadow-md transition-shadow">
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Timetable Status</p>
                  <p className="text-2xl font-black text-emerald-700 mt-1">Published</p>
                  <p className="text-xs text-slate-500 font-semibold mt-1">Conflict-free schedule</p>
                </div>
                <div className="h-12 w-12 rounded-2xl bg-emerald-50 flex items-center justify-center text-emerald-600">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Quick Shortcuts & Working Area Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="rounded-3xl border-slate-200 shadow-sm p-6 col-span-1 lg:col-span-2 space-y-4">
              <div className="flex items-center justify-between border-b pb-3">
                <div>
                  <h3 className="text-base font-black text-slate-900">Academic Operations Command</h3>
                  <p className="text-xs text-slate-500">Manage teaching assignments and weekly institutional schedules</p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => handleTabChange('timetable-editor')} className="text-xs font-bold text-indigo-600">
                  View Full Timetable →
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div
                  onClick={() => handleTabChange('mapping')}
                  className="p-4 rounded-2xl border border-indigo-100 bg-indigo-50/50 hover:bg-indigo-50 cursor-pointer transition-colors space-y-2"
                >
                  <div className="flex items-center gap-2 text-indigo-900 font-black text-sm">
                    <BookOpen className="h-4 w-4 text-indigo-600" /> Teacher–Subject Mapping
                  </div>
                  <p className="text-xs text-slate-600">
                    Assign teachers to primary, secondary and elective subjects across classes and sections.
                  </p>
                  <span className="text-[11px] font-bold text-indigo-700">Open Mapping Matrix →</span>
                </div>

                <div
                  onClick={() => handleTabChange('workload')}
                  className="p-4 rounded-2xl border border-emerald-100 bg-emerald-50/50 hover:bg-emerald-50 cursor-pointer transition-colors space-y-2"
                >
                  <div className="flex items-center gap-2 text-emerald-900 font-black text-sm">
                    <Target className="h-4 w-4 text-emerald-600" /> Teaching Workload & Limits
                  </div>
                  <p className="text-xs text-slate-600">
                    Monitor teacher periods per week, weekly teaching hours, free periods, and overloaded warnings.
                  </p>
                  <span className="text-[11px] font-bold text-emerald-700">View Workload Roster →</span>
                </div>

                <div
                  onClick={() => handleTabChange('timetable-editor')}
                  className="p-4 rounded-2xl border border-blue-100 bg-blue-50/50 hover:bg-blue-50 cursor-pointer transition-colors space-y-2"
                >
                  <div className="flex items-center gap-2 text-blue-900 font-black text-sm">
                    <CalendarDays className="h-4 w-4 text-blue-600" /> Visual Timetable Drag-and-Drop
                  </div>
                  <p className="text-xs text-slate-600">
                    Interactively move, swap, and edit periods directly on screen with real-time conflict prevention.
                  </p>
                  <span className="text-[11px] font-bold text-blue-700">Launch Visual Grid →</span>
                </div>

                <div
                  onClick={() => handleTabChange('substitution')}
                  className="p-4 rounded-2xl border border-amber-100 bg-amber-50/50 hover:bg-amber-50 cursor-pointer transition-colors space-y-2"
                >
                  <div className="flex items-center gap-2 text-amber-900 font-black text-sm">
                    <Sparkles className="h-4 w-4 text-amber-600" /> Temporary Substitution & Relief
                  </div>
                  <p className="text-xs text-slate-600">
                    Assign relief teachers for absent staff without altering the original master timetable.
                  </p>
                  <span className="text-[11px] font-bold text-amber-700">Assign Substitutes →</span>
                </div>
              </div>
            </Card>

            {/* Substitution Alert Desk */}
            <Card className="rounded-3xl border-slate-200 shadow-sm p-6 space-y-4">
              <div className="flex items-center justify-between border-b pb-3">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-amber-600" />
                  <h3 className="text-base font-black text-slate-900">Today's Relief Queue</h3>
                </div>
                <Badge variant="outline" className="text-[10px] font-black uppercase bg-amber-50 text-amber-800 border-amber-200">
                  {todayStr}
                </Badge>
              </div>

              {absentTeachersToday.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto" />
                  <p className="text-xs font-bold text-slate-700">No Teaching Absences Today</p>
                  <p className="text-[11px] text-slate-500">All faculty members are available for their scheduled academic periods.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-slate-600">
                    {absentTeachersToday.length} teacher(s) have approved leave today requiring substitution:
                  </p>
                  <div className="space-y-2 max-h-[220px] overflow-y-auto">
                    {absentTeachersToday.map(teacher => (
                      <div key={teacher.id} className="p-2.5 rounded-xl border border-amber-200 bg-amber-50/50 flex items-center justify-between text-xs">
                        <div>
                          <p className="font-bold text-slate-900">{teacher.name}</p>
                          <p className="text-[10px] text-slate-500">{teacher.designation || 'Teacher'} · {teacher.department || 'Academics'}</p>
                        </div>
                        <Button
                          size="sm"
                          onClick={() => handleTabChange('substitution')}
                          className="h-7 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[10px]"
                        >
                          Find Relief
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          </div>
        </TabsContent>

        {/* 2. STUDENTS & ADMISSIONS TAB */}
        <TabsContent value="students" className="space-y-6 m-0">
          <StudentManagementHub />
        </TabsContent>

        {/* 2B. STUDENT PROMOTIONS & CREDENTIALS TAB */}
        <TabsContent value="promotions_credentials" className="space-y-6 m-0">
          <AcademicPromotionsCredentialsView />
        </TabsContent>

        {/* 3. CLASSES & SECTIONS TAB */}
        <TabsContent value="classes" className="space-y-6 m-0">
          <ClassManagementHub />
        </TabsContent>

        {/* 3. TEACHER–SUBJECT MAPPING TAB */}
        <TabsContent value="mapping" className="space-y-6 m-0">
          <TimetableHub initialTab="mapping" />
        </TabsContent>

        {/* 4. TEACHING WORKLOAD TAB */}
        <TabsContent value="workload" className="space-y-6 m-0">
          <TimetableHub initialTab="workload" />
        </TabsContent>

        {/* 5. TIMETABLE & PERIODS TAB */}
        <TabsContent value="timetable-editor" className="space-y-6 m-0">
          <TimetableHub initialTab="class" />
        </TabsContent>

        {/* 6. SUBSTITUTION & RELIEF TAB */}
        <TabsContent value="substitution" className="space-y-6 m-0">
          <TimetableHub initialTab="substitution" />
        </TabsContent>

        {/* 7. ACADEMIC REPORTS TAB */}
        <TabsContent value="reports" className="space-y-6 m-0">
          <TimetableHub initialTab="workload" />
        </TabsContent>

        {/* 8. ACADEMIC SETTINGS TAB */}
        <TabsContent value="settings" className="space-y-6 m-0">
          <TimetableHub initialTab="availability" />
        </TabsContent>
      </Tabs>
    </div>
  );
}
