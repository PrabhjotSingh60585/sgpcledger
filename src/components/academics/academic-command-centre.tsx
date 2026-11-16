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
  ArrowRight,
  CalendarOff,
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
import { buildAbsentStaffIds, getHolidayForDate } from '@/lib/attendance-academic-bridge';
import type { TimetablePeriod, TeacherSubjectMapping, TeacherAvailability, TimetableSubstitutionLog, AcademicSubject } from '@/lib/types';

export function AcademicCommandCentre() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const tabParam = searchParams.get('tab') || 'overview';
  const teacherFilterParam = searchParams.get('teacherId') || '';
  const [activeTab, setActiveTab] = React.useState<string>(tabParam);

  const { employees, classFees, branches, currentUserRole, currentUserProfile, leaveRequests, biometricData, holidays } = useData();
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

  // The Timetable Studio (Class / Teacher / Mapping / Availability / Suggestions /
  // Substitution / Workload / Subjects) is ONE workspace that already owns its
  // own view selector. It used to be mounted from five separate outer tabs,
  // which stacked two navigation bars and produced duplicate entries, so any
  // other entry point now resolves into that single studio tab.
  const TIMETABLE_STUDIO_TABS = ['timetable-editor', 'mapping', 'workload', 'substitution', 'reports', 'settings'];
  const activeTopTab = TIMETABLE_STUDIO_TABS.includes(activeTab) ? 'studio' : activeTab;
  const studioInitialTab =
    activeTab === 'mapping' ? 'mapping'
      : activeTab === 'substitution' ? 'substitution'
        : activeTab === 'settings' ? 'availability'
          : activeTab === 'workload' || activeTab === 'reports' ? 'workload'
            : 'class';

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
    return set.size;
  }, [classFees]);

  // Absent teachers today — biometric attendance matrix + approved leave, holiday aware.
  const todayStr = new Date().toISOString().split('T')[0];
  const todayHoliday = React.useMemo(() => getHolidayForDate(holidays, todayStr), [holidays, todayStr]);
  const absentTeachersToday = React.useMemo(() => {
    const absentIds = buildAbsentStaffIds({
      employees: teachingStaff,
      records: biometricData?.data || [],
      date: todayStr,
      holidays,
      leaveRequests,
    });
    return teachingStaff.filter(t => absentIds.has(t.id));
  }, [leaveRequests, teachingStaff, todayStr, biometricData, holidays]);

  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-6 p-4 pb-12 md:p-8">
      {/* Executive Academic Header */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-violet-950 via-fuchsia-900 to-indigo-950 p-6 md:p-8 text-white shadow-2xl border border-fuchsia-800/40">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 text-fuchsia-300">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-fuchsia-500/20 text-fuchsia-300">
                <GraduationCap className="h-5 w-5" />
              </span>
              <span className="text-xs font-black uppercase tracking-[0.25em]">Institutional Academic Management</span>
              <Badge className="bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/30 text-[10px] font-black uppercase">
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
              className="rounded-2xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-bold text-xs h-10 px-4 shadow-lg shadow-fuchsia-900/40"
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
      <Tabs value={activeTopTab} onValueChange={handleTabChange} className="space-y-6">
        <div className="w-full">
          <TabsList className="h-auto w-full min-w-full bg-slate-100/90 dark:bg-slate-800/90 p-2 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-8 gap-2 backdrop-blur-md shadow-sm">
            {[
              { value: 'overview', label: 'Overview', icon: BarChart3, color: 'indigo' },
              { value: 'students', label: 'Students & Admissions', icon: Users, color: 'emerald' },
              { value: 'classes', label: 'Classes & Sections', icon: Layers, color: 'blue' },
              { value: 'promotions_credentials', label: 'Promotions & Credentials', icon: GraduationCap, color: 'violet' },
              { value: 'studio', label: 'Timetable Studio', icon: CalendarDays, color: 'amber' },
              { value: 'teacher-availability', label: 'Teacher Availability', icon: Clock, color: 'rose' },
              { value: 'substitution', label: 'Substitution & Relief', icon: Sparkles, color: 'cyan' },
              { value: 'workload-reports', label: 'Workload Reports', icon: Target, color: 'orange' },
            ].map(tab => (
              <TabsTrigger
                key={tab.value}
                value={tab.value}
                className={`flex items-center justify-center gap-1.5 h-11 px-2.5 rounded-xl text-xs font-black transition-all data-[state=active]:shadow-md truncate ${tab.color === 'indigo' ? 'data-[state=active]:bg-indigo-600 data-[state=active]:text-white' : tab.color === 'emerald' ? 'data-[state=active]:bg-emerald-600 data-[state=active]:text-white' : tab.color === 'blue' ? 'data-[state=active]:bg-blue-600 data-[state=active]:text-white' : tab.color === 'violet' ? 'data-[state=active]:bg-violet-600 data-[state=active]:text-white' : tab.color === 'amber' ? 'data-[state=active]:bg-amber-600 data-[state=active]:text-white' : tab.color === 'rose' ? 'data-[state=active]:bg-rose-600 data-[state=active]:text-white' : tab.color === 'cyan' ? 'data-[state=active]:bg-cyan-600 data-[state=active]:text-white' : tab.color === 'orange' ? 'data-[state=active]:bg-orange-600 data-[state=active]:text-white' : 'data-[state=active]:bg-slate-800 data-[state=active]:text-white'}`}
              >
                <tab.icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </TabsTrigger>
            ))}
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
                  <p className="text-xs text-fuchsia-600 font-semibold mt-1">From central staff directory</p>
                </div>
                <div className="h-12 w-12 rounded-2xl bg-fuchsia-50 flex items-center justify-center text-fuchsia-600">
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
                  <p className="text-xs text-rose-600 font-semibold mt-1">
                    {absentTeachersToday.length > 0 ? 'Relief required' : 'All faculty active'}
                  </p>
                </div>
                <div className="h-12 w-12 rounded-2xl bg-rose-50 flex items-center justify-center text-rose-600">
                  <Clock className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-slate-200 shadow-xs hover:shadow-md transition-shadow">
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Timetable Status</p>
                  <p className="text-2xl font-black text-emerald-700 mt-1">{periods.length ? 'Configured' : 'Not configured'}</p>
                  <p className="text-xs text-slate-500 font-semibold mt-1">Current timetable status</p>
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
                <Button size="sm" variant="ghost" onClick={() => handleTabChange('timetable-editor')} className="text-xs font-bold text-fuchsia-600">
                  View Full Timetable →
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div
                  onClick={() => handleTabChange('mapping')}
                  className="p-4 rounded-2xl border border-fuchsia-100 bg-fuchsia-50/50 hover:bg-fuchsia-50 cursor-pointer transition-colors space-y-2"
                >
                  <div className="flex items-center gap-2 text-fuchsia-900 font-black text-sm">
                    <BookOpen className="h-4 w-4 text-fuchsia-600" /> Teacher–Subject Mapping
                  </div>
                  <p className="text-xs text-slate-600">
                    Assign teachers to primary, secondary and elective subjects across classes and sections.
                  </p>
                  <span className="text-[11px] font-bold text-fuchsia-700">Open Mapping Matrix →</span>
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

              {todayHoliday ? (
                <div className="p-8 text-center space-y-2">
                  <CalendarOff className="h-8 w-8 text-amber-500 mx-auto" />
                  <p className="text-xs font-bold text-slate-700">Holiday — {todayHoliday.name}</p>
                  <p className="text-[11px] text-slate-500">
                    Follows the institutional holiday calendar. Classes are suspended, so no staff absence or relief is recorded today.
                  </p>
                </div>
              ) : absentTeachersToday.length === 0 ? (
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

        {/* TIMETABLE, MAPPING, WORKLOAD, SUBSTITUTION & REPORTS — ONE STUDIO */}
        <TabsContent value="studio" className="space-y-6 m-0">
          <TimetableHub key={studioInitialTab} initialTab={studioInitialTab} />
        </TabsContent>

        {/* TEACHER AVAILABILITY TAB - redirects to Timetable Studio */}
        <TabsContent value="teacher-availability" className="space-y-6 m-0">
          <div className="flex items-center justify-center py-12">
            <div className="text-center max-w-lg">
              <Clock className="h-12 w-12 text-rose-500 mx-auto mb-4" />
              <h3 className="text-xl font-black text-slate-900 mb-2">Teacher Availability Management</h3>
              <p className="text-sm text-slate-600 mb-6">
                Configure teacher working days, period blocks, and availability rules.
              </p>
              <Button
                onClick={() => handleTabChange('studio')}
                className="rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-bold px-6"
              >
                Open in Timetable Studio
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </div>
        </TabsContent>

        {/* SUBSTITUTION & RELIEF TAB - redirects to Timetable Studio */}
        <TabsContent value="substitution" className="space-y-6 m-0">
          <div className="flex items-center justify-center py-12">
            <div className="text-center max-w-lg">
              <Sparkles className="h-12 w-12 text-cyan-500 mx-auto mb-4" />
              <h3 className="text-xl font-black text-slate-900 mb-2">Substitution & Relief Management</h3>
              <p className="text-sm text-slate-600 mb-6">
                Assign relief teachers for absent staff and manage substitution logs.
              </p>
              <Button
                onClick={() => handleTabChange('studio')}
                className="rounded-2xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold px-6"
              >
                Open in Timetable Studio
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </div>
        </TabsContent>

        {/* WORKLOAD REPORTS TAB - redirects to Timetable Studio */}
        <TabsContent value="workload-reports" className="space-y-6 m-0">
          <div className="flex items-center justify-center py-12">
            <div className="text-center max-w-lg">
              <Target className="h-12 w-12 text-orange-500 mx-auto mb-4" />
              <h3 className="text-xl font-black text-slate-900 mb-2">Workload Reports & Analytics</h3>
              <p className="text-sm text-slate-600 mb-6">
                View teaching workload distribution, period allocations, and staff load reports.
              </p>
              <Button
                onClick={() => handleTabChange('studio')}
                className="rounded-2xl bg-orange-600 hover:bg-orange-700 text-white font-bold px-6"
              >
                Open in Timetable Studio
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
