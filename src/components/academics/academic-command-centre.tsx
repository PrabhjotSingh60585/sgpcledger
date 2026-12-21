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
  Trophy,
  Heart,
} from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { TimetableHub } from './timetable-hub';
import { ClassManagementHub } from '@/components/classes/class-management-hub';
import { StudentManagementHub } from '@/components/students/student-management-hub';
import { TeacherSubjectMappingView } from './teacher-subject-mapping-view';
import { SubstitutionCentreView } from './substitution-centre-view';
import { VisualTimetableBuilder } from './visual-timetable-builder';
import { AcademicPromotionsCredentialsView } from './academic-promotions-credentials-view';
import { AcademicPerformanceDashboard } from './academic-performance-dashboard';
import { buildAbsentStaffIds, getHolidayForDate } from '@/lib/attendance-academic-bridge';
import type { TimetablePeriod, TeacherSubjectMapping, TeacherAvailability, TimetableSubstitutionLog, AcademicSubject } from '@/lib/types';
import { AcademicEnrichmentHub } from './academic-enrichment-hub';
import { CampusAlumniHub } from './campus-alumni-hub';
import { SchoolProgramsHub, PENDING_ENRICHMENT_SERVICE_MODULES } from '@/components/school-programs/school-programs-hub';
import { AcademicReportsHub } from './academic-reports-hub';

export function AcademicCommandCentre() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const tabParam = searchParams.get('tab') || 'overview';
  const serviceParam = searchParams.get('service') || '';
  const teacherFilterParam = searchParams.get('teacherId') || '';
  const [activeTab, setActiveTab] = React.useState<string>(() =>
    serviceParam && (PENDING_ENRICHMENT_SERVICE_MODULES as string[]).includes(serviceParam)
      ? 'services'
      : tabParam
  );

  const { employees, classFees, branches, currentUserRole, currentUserProfile, leaveRequests, biometricData, holidays } = useData();
  const { toast } = useToast();

  React.useEffect(() => {
    if (serviceParam && (PENDING_ENRICHMENT_SERVICE_MODULES as string[]).includes(serviceParam)) {
      setActiveTab('services');
    } else if (tabParam) {
      setActiveTab(tabParam);
    }
  }, [tabParam, serviceParam]);

  const handleTabChange = (val: string) => {
    setActiveTab(val);
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', val);
    if (val !== 'services') {
      params.delete('service');
    }
    router.replace(`/dashboard/academics?${params.toString()}`);
  };

  // The Timetable Studio (Class / Teacher / Mapping / Availability / Suggestions /
  // Substitution / Subjects) is ONE workspace that already owns its
  // own view selector. It used to be mounted from five separate outer tabs,
  // which stacked two navigation bars and produced duplicate entries, so any
  // other entry point now resolves into that single studio tab.
  const TIMETABLE_STUDIO_TABS = ['timetable-editor', 'mapping', 'workload', 'workload-reports', 'substitution', 'reports', 'settings', 'teacher-availability'];
  const activeTopTab = TIMETABLE_STUDIO_TABS.includes(activeTab) ? 'studio' : activeTab;
  const studioInitialTab =
    activeTab === 'mapping' ? 'mapping'
      : activeTab === 'substitution' ? 'substitution'
        : activeTab === 'settings' || activeTab === 'teacher-availability' ? 'availability'
          : activeTab === 'workload' || activeTab === 'workload-reports' || activeTab === 'reports' ? 'class'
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
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-indigo-950 to-fuchsia-950 p-6 md:p-8 text-white shadow-2xl border border-indigo-500/25">
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-fuchsia-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 left-1/3 h-64 w-64 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5 text-fuchsia-300">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-fuchsia-500/20 ring-1 ring-fuchsia-400/30 text-fuchsia-200">
                <GraduationCap className="h-5 w-5" />
              </span>
              <span className="text-xs font-black uppercase tracking-[0.22em]">Institutional Academic Management</span>
              <Badge className="bg-fuchsia-500/20 text-fuchsia-100 border-fuchsia-400/30 text-[10px] font-black uppercase">
                Central ERP Hub
              </Badge>
            </div>
            <h1 className="text-2xl md:text-4xl font-black tracking-tight text-white">
              Academic Command &amp; Campus Desk
            </h1>
            <p className="max-w-3xl text-xs md:text-sm text-slate-300 leading-relaxed">
              Unified workspace for student admissions, classes &amp; promotions, timetable studio, learning performance, academic enrichment, campus services, and alumni engagement.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold text-slate-100 ring-1 ring-white/15">
                <Users className="h-3.5 w-3.5 text-fuchsia-300" /> {teachingStaff.length} Faculty
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold text-slate-100 ring-1 ring-white/15">
                <Layers className="h-3.5 w-3.5 text-emerald-300" /> {classCount} Classes
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold text-slate-100 ring-1 ring-white/15">
                <Clock className="h-3.5 w-3.5 text-amber-300" /> {absentTeachersToday.length} Absent Today
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              onClick={() => handleTabChange('studio')}
              className="rounded-2xl bg-gradient-to-r from-fuchsia-600 to-indigo-600 hover:from-fuchsia-500 hover:to-indigo-500 text-white font-bold text-xs h-10 px-4 shadow-lg shadow-fuchsia-950/50 border border-white/15"
            >
              <CalendarDays className="mr-2 h-4 w-4" /> Timetable Studio
            </Button>
            <Button
              variant="outline"
              onClick={() => handleTabChange('enrichment')}
              className="rounded-2xl bg-white/10 hover:bg-white/20 text-white border-white/20 font-bold text-xs h-10 px-4"
            >
              <Trophy className="mr-2 h-4 w-4 text-rose-300" /> Enrichment
            </Button>
            <Button
              variant="outline"
              onClick={() => handleTabChange('alumni')}
              className="rounded-2xl bg-white/10 hover:bg-white/20 text-white border-white/20 font-bold text-xs h-10 px-4"
            >
              <Heart className="mr-2 h-4 w-4 text-cyan-300" /> Alumni Desk
            </Button>
          </div>
        </div>
      </div>

      {/* Main Academic Tabs Navigation */}
      <Tabs value={activeTopTab} onValueChange={handleTabChange} className="space-y-6">
        <div className="w-full">
          <TabsList className="h-auto w-full min-w-full bg-white/95 dark:bg-slate-900/90 p-2 rounded-2xl border border-slate-200/90 dark:border-slate-700/80 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-10 gap-1.5 backdrop-blur-md shadow-sm">
            {[
              { value: 'overview', label: 'Overview', icon: BarChart3, activeClass: 'data-[state=active]:bg-gradient-to-r data-[state=active]:from-indigo-600 data-[state=active]:to-violet-600 data-[state=active]:text-white' },
              { value: 'students', label: 'Students', icon: Users, activeClass: 'data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-600 data-[state=active]:to-teal-600 data-[state=active]:text-white' },
              { value: 'classes', label: 'Classes', icon: Layers, activeClass: 'data-[state=active]:bg-gradient-to-r data-[state=active]:from-blue-600 data-[state=active]:to-indigo-600 data-[state=active]:text-white' },
              { value: 'promotions_credentials', label: 'Promotions', icon: GraduationCap, activeClass: 'data-[state=active]:bg-gradient-to-r data-[state=active]:from-violet-600 data-[state=active]:to-purple-600 data-[state=active]:text-white' },
              { value: 'studio', label: 'Timetable', icon: CalendarDays, activeClass: 'data-[state=active]:bg-gradient-to-r data-[state=active]:from-amber-600 data-[state=active]:to-orange-600 data-[state=active]:text-white' },
              { value: 'performance', label: 'Performance', icon: BarChart3, activeClass: 'data-[state=active]:bg-gradient-to-r data-[state=active]:from-indigo-600 data-[state=active]:to-blue-600 data-[state=active]:text-white' },
              { value: 'academic-reports', label: 'Reports', icon: FileText, activeClass: 'data-[state=active]:bg-gradient-to-r data-[state=active]:from-teal-600 data-[state=active]:to-emerald-600 data-[state=active]:text-white' },
              { value: 'enrichment', label: 'Enrichment', icon: Trophy, activeClass: 'data-[state=active]:bg-gradient-to-r data-[state=active]:from-rose-600 data-[state=active]:to-pink-600 data-[state=active]:text-white' },
              { value: 'services', label: 'Services', icon: Building, activeClass: 'data-[state=active]:bg-gradient-to-r data-[state=active]:from-orange-600 data-[state=active]:to-amber-600 data-[state=active]:text-white' },
              { value: 'alumni', label: 'Alumni Desk', icon: Heart, activeClass: 'data-[state=active]:bg-gradient-to-r data-[state=active]:from-cyan-600 data-[state=active]:to-sky-600 data-[state=active]:text-white' },
            ].map(tab => (
              <TabsTrigger
                key={tab.value}
                value={tab.value}
                className={`flex items-center justify-center gap-1.5 h-10 px-2.5 rounded-xl text-xs font-extrabold text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 transition-all data-[state=active]:shadow-md truncate ${tab.activeClass}`}
              >
                <tab.icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        {/* 1. ACADEMIC OVERVIEW TAB */}
        <TabsContent value="overview" className="space-y-6 m-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="rounded-2xl border-slate-200/90 border-t-4 border-t-fuchsia-500 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all">
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Teaching Faculty</p>
                  <p className="text-3xl font-black text-slate-900 mt-1">{teachingStaff.length}</p>
                  <p className="text-xs text-fuchsia-600 font-semibold mt-1">From central staff directory</p>
                </div>
                <div className="h-12 w-12 rounded-2xl bg-fuchsia-50 ring-1 ring-fuchsia-100 flex items-center justify-center text-fuchsia-600">
                  <Users className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-slate-200/90 border-t-4 border-t-emerald-500 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all">
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Academic Classes</p>
                  <p className="text-3xl font-black text-slate-900 mt-1">{classCount}</p>
                  <p className="text-xs text-emerald-600 font-semibold mt-1">Configured for timetable</p>
                </div>
                <div className="h-12 w-12 rounded-2xl bg-emerald-50 ring-1 ring-emerald-100 flex items-center justify-center text-emerald-600">
                  <Layers className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-slate-200/90 border-t-4 border-t-rose-500 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all">
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Today&apos;s Absent Faculty</p>
                  <p className="text-3xl font-black text-slate-900 mt-1">{absentTeachersToday.length}</p>
                  <p className="text-xs text-rose-600 font-semibold mt-1">
                    {absentTeachersToday.length > 0 ? 'Relief required' : 'All faculty active'}
                  </p>
                </div>
                <div className="h-12 w-12 rounded-2xl bg-rose-50 ring-1 ring-rose-100 flex items-center justify-center text-rose-600">
                  <Clock className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-slate-200/90 border-t-4 border-t-indigo-500 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all">
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Timetable Status</p>
                  <p className="text-2xl font-black text-emerald-700 mt-1">{periods.length ? 'Configured' : 'Not configured'}</p>
                  <p className="text-xs text-slate-500 font-semibold mt-1">Current timetable status</p>
                </div>
                <div className="h-12 w-12 rounded-2xl bg-indigo-50 ring-1 ring-indigo-100 flex items-center justify-center text-indigo-600">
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
                  <p className="text-xs text-slate-500">Quick-launch cards across scheduling, enrichment, campus services &amp; alumni</p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => handleTabChange('studio')} className="text-xs font-bold text-fuchsia-600">
                  View Full Timetable →
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 pt-2">
                <div
                  onClick={() => handleTabChange('studio')}
                  className="p-4 rounded-2xl border border-fuchsia-100 bg-fuchsia-50/50 hover:bg-fuchsia-50 cursor-pointer transition-all hover:shadow-sm space-y-2"
                >
                  <div className="flex items-center gap-2 text-fuchsia-900 font-black text-sm">
                    <BookOpen className="h-4 w-4 text-fuchsia-600" /> Teacher–Subject Mapping
                  </div>
                  <p className="text-xs text-slate-600">
                    Assign teachers to primary, secondary and elective subjects across classes and sections.
                  </p>
                  <span className="text-[11px] font-bold text-fuchsia-700">Open Studio →</span>
                </div>

                <div
                  onClick={() => handleTabChange('studio')}
                  className="p-4 rounded-2xl border border-blue-100 bg-blue-50/50 hover:bg-blue-50 cursor-pointer transition-all hover:shadow-sm space-y-2"
                >
                  <div className="flex items-center gap-2 text-blue-900 font-black text-sm">
                    <CalendarDays className="h-4 w-4 text-blue-600" /> Visual Timetable Grid
                  </div>
                  <p className="text-xs text-slate-600">
                    Interactively move, swap, and edit periods directly on screen with real-time conflict prevention.
                  </p>
                  <span className="text-[11px] font-bold text-blue-700">Launch Visual Grid →</span>
                </div>

                <div
                  onClick={() => handleTabChange('studio')}
                  className="p-4 rounded-2xl border border-amber-100 bg-amber-50/50 hover:bg-amber-50 cursor-pointer transition-all hover:shadow-sm space-y-2"
                >
                  <div className="flex items-center gap-2 text-amber-900 font-black text-sm">
                    <Sparkles className="h-4 w-4 text-amber-600" /> Substitution &amp; Relief
                  </div>
                  <p className="text-xs text-slate-600">
                    Assign relief teachers for absent staff without altering the original master timetable.
                  </p>
                  <span className="text-[11px] font-bold text-amber-700">Assign Substitutes →</span>
                </div>

                <div
                  onClick={() => handleTabChange('enrichment')}
                  className="p-4 rounded-2xl border border-rose-100 bg-rose-50/50 hover:bg-rose-50 cursor-pointer transition-all hover:shadow-sm space-y-2"
                >
                  <div className="flex items-center gap-2 text-rose-900 font-black text-sm">
                    <Trophy className="h-4 w-4 text-rose-600" /> Academic Enrichment
                  </div>
                  <p className="text-xs text-slate-600">
                    Manage co-curricular houses, sports achievements, scholarships, and student clubs.
                  </p>
                  <span className="text-[11px] font-bold text-rose-700">Open Enrichment →</span>
                </div>

                <div
                  onClick={() => handleTabChange('services')}
                  className="p-4 rounded-2xl border border-orange-100 bg-orange-50/50 hover:bg-orange-50 cursor-pointer transition-all hover:shadow-sm space-y-2"
                >
                  <div className="flex items-center gap-2 text-orange-900 font-black text-sm">
                    <Building className="h-4 w-4 text-orange-600" /> Campus &amp; Services
                  </div>
                  <p className="text-xs text-slate-600">
                    Coordinate transport routes, hostel allocations, library desk, and campus facilities.
                  </p>
                  <span className="text-[11px] font-bold text-orange-700">Open Services →</span>
                </div>

                <div
                  onClick={() => handleTabChange('alumni')}
                  className="p-4 rounded-2xl border border-cyan-100 bg-cyan-50/50 hover:bg-cyan-50 cursor-pointer transition-all hover:shadow-sm space-y-2"
                >
                  <div className="flex items-center gap-2 text-cyan-900 font-black text-sm">
                    <Heart className="h-4 w-4 text-cyan-600" /> Alumni Desk
                  </div>
                  <p className="text-xs text-slate-600">
                    Maintain passed-out alumni records, higher studies tracking, and community outreach.
                  </p>
                  <span className="text-[11px] font-bold text-cyan-700">Open Alumni Desk →</span>
                </div>
              </div>
            </Card>

            {/* Substitution Alert Desk */}
            <Card className="rounded-3xl border-slate-200 shadow-sm p-6 space-y-4">
              <div className="flex items-center justify-between border-b pb-3">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-amber-600" />
                  <h3 className="text-base font-black text-slate-900">Today&apos;s Relief Queue</h3>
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

        <TabsContent value="performance" className="space-y-6 m-0"><AcademicPerformanceDashboard branchId={selectedBranchId} /></TabsContent>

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

        {/* ACADEMIC ENRICHMENT PROGRAMS & ACHIEVEMENTS */}
        <TabsContent value="enrichment" className="space-y-6 m-0">
          <AcademicEnrichmentHub />
        </TabsContent>

        {/* CAMPUS & STUDENT SERVICES MAIN TAB (9 PENDING OPERATIONAL REGISTERS) */}
        <TabsContent value="services" className="space-y-6 m-0">
          <SchoolProgramsHub
            embeddedPendingServices
            initialModule={serviceParam || 'laboratory'}
          />
        </TabsContent>

        {/* ACADEMIC REPORTS TAB */}
        <TabsContent value="academic-reports" className="space-y-6 m-0">
          <AcademicReportsHub
            selectedBranchId={selectedBranchId}
            onBranchChange={setSelectedBranchId}
            canSelectAllBranches={isExecutiveOrAdmin}
          />
        </TabsContent>

        {/* ALUMNI DESK */}
        <TabsContent value="alumni" className="space-y-6 m-0">
          <CampusAlumniHub />
        </TabsContent>

      </Tabs>
    </div>
  );
}
