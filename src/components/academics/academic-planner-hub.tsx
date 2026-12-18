'use client';

import React, { useState, useMemo } from 'react';
import { useData } from '@/context/data-context';
import { useLanguage } from '@/context/language-context';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { getOrderedClassList } from '@/lib/class-order-helper';
import {
  BookOpen,
  CalendarDays,
  Target,
  Plus,
  CheckCircle2,
  UserCheck,
  Search,
  BarChart3,
  Sparkles,
  ListChecks,
} from 'lucide-react';
import { AcademicChapter, LessonPlanEntry } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';

// Clean production state - entries created by staff/teachers
const INITIAL_CHAPTERS: AcademicChapter[] = [];

const INITIAL_LESSON_PLANS: LessonPlanEntry[] = [];

export function AcademicPlannerHub() {
  const { isPunjabi } = useLanguage();
  const { currentUserProfile, currentBranchId, employees, classFees } = useData();
  const { toast } = useToast();

  const [chapters, setChapters] = useState<AcademicChapter[]>(INITIAL_CHAPTERS);
  const [lessonPlans, setLessonPlans] = useState<LessonPlanEntry[]>(INITIAL_LESSON_PLANS);
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isSavingPlan, setIsSavingPlan] = useState(false);
  const [diaryClassFilter, setDiaryClassFilter] = useState('all');
  const [diaryStatusFilter, setDiaryStatusFilter] = useState('all');

  // Derive genuine classes from classFees / Section registry respecting master srNo sequence
  const availableClasses = useMemo(() => {
    return getOrderedClassList(classFees);
  }, [classFees]);

  // Unified institutional subjects
  const availableSubjects = useMemo(() => {
    return [
      'Mathematics',
      'Science (Physics)',
      'Science (Chemistry)',
      'English Literature',
      'Punjabi Literature & Grammer',
      'Divinity & Sikh History (Gurmat)',
      'Social Studies & Geography',
      'Computer Applications & Coding',
      'Physical Education & Gatka'
    ];
  }, []);
  const plannerTeachers = useMemo(() => (employees || []).filter(employee => {
    const category = String(employee.employeeCategory || employee.facultyType || '').toLowerCase();
    return employee.isTeacher === true || category === 'teaching' ||
      /teacher|lecturer|professor|instructor|educator/i.test(String(employee.designation || ''));
  }).sort((a, b) => (a.name || '').localeCompare(b.name || '')), [employees]);

  // Dialog State
  const [isNewChapterOpen, setIsNewChapterOpen] = useState(false);
  const [isNewPlanOpen, setIsNewPlanOpen] = useState(false);

  // New Chapter Form
  const [newTitle, setNewTitle] = useState('');
  const [newPunjabiTitle, setNewPunjabiTitle] = useState('');
  const [newSubject, setNewSubject] = useState(availableSubjects[0]);
  const [newClass, setNewClass] = useState(availableClasses[0] || '');

  React.useEffect(() => {
    if (!newClass && availableClasses[0]) setNewClass(availableClasses[0]);
  }, [availableClasses, newClass]);
  const [newPlannedHours, setNewPlannedHours] = useState('10');
  const [newOutcomes, setNewOutcomes] = useState('');
  const [planClass, setPlanClass] = useState(availableClasses[0] || '');
  const [planSection, setPlanSection] = useState('');
  const [planTeacherId, setPlanTeacherId] = useState('');
  const [planChapterId, setPlanChapterId] = useState('');
  const [planDate, setPlanDate] = useState(new Date().toISOString().slice(0, 10));
  const [planTopics, setPlanTopics] = useState('');
  const [planHomework, setPlanHomework] = useState('');

  React.useEffect(() => {
    if (!planClass && availableClasses[0]) setPlanClass(availableClasses[0]);
  }, [availableClasses, planClass]);
  React.useEffect(() => {
    if (!planTeacherId && plannerTeachers.length) {
      const currentTeacher = plannerTeachers.find(employee => employee.userId === currentUserProfile?.uid || employee.id === currentUserProfile?.uid);
      setPlanTeacherId(currentTeacher?.id || plannerTeachers[0].id);
    }
  }, [plannerTeachers, currentUserProfile?.uid, planTeacherId]);

  // Fetch persisted chapters from academic records API
  React.useEffect(() => {
    let isMounted = true;
    const fetchChapters = async () => {
      try {
        const branchParam = currentBranchId ? `&branchId=${currentBranchId}` : currentUserProfile?.branchId ? `&branchId=${currentUserProfile.branchId}` : '';
        const [chapterRes, planRes] = await Promise.all([
          fetch(`/api/academics/records?module=chapters${branchParam}`),
          fetch(`/api/academics/records?module=lesson_plans${branchParam}`),
        ]);
        const [chapterData, planData] = await Promise.all([
          chapterRes.ok ? chapterRes.json() : Promise.resolve({ records: [] }),
          planRes.ok ? planRes.json() : Promise.resolve({ records: [] }),
        ]);
        if (isMounted && Array.isArray(chapterData.records)) setChapters(chapterData.records);
        if (isMounted && Array.isArray(planData.records)) setLessonPlans(planData.records);
      } catch (err) {
        console.warn('Could not fetch cloud chapters:', err);
      }
    };
    fetchChapters();
    return () => { isMounted = false; };
  }, [currentBranchId, currentUserProfile?.branchId]);

  // Filtered Chapters
  const filteredChapters = useMemo(() => {
    return chapters.filter((c) => {
      const matchClass = selectedClass === 'all' || c.className === selectedClass;
      const matchQuery =
        !searchQuery ||
        c.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.punjabiTitle && c.punjabiTitle.includes(searchQuery)) ||
        (c.subjectName && c.subjectName.toLowerCase().includes(searchQuery.toLowerCase()));
      return matchClass && matchQuery;
    });
  }, [chapters, selectedClass, searchQuery]);

  // Overall Stats
  const totalPlannedHours = chapters.reduce((acc, c) => acc + c.plannedHours, 0);
  const totalCompletedHours = chapters.reduce((acc, c) => acc + (c.completedHours || 0), 0);
  const syllabusProgress = totalPlannedHours > 0 ? Math.round((totalCompletedHours / totalPlannedHours) * 100) : 0;

  const planSections = useMemo(() => Array.from(new Set((classFees || [])
    .filter(item => (item.name || item.className) === planClass)
    .map(item => item.section).filter(Boolean))), [classFees, planClass]);
  const planChapters = useMemo(() => chapters.filter(chapter => chapter.className === planClass), [chapters, planClass]);
  const filteredLessonPlans = useMemo(() => lessonPlans.filter(plan =>
    (diaryClassFilter === 'all' || plan.className === diaryClassFilter) &&
    (diaryStatusFilter === 'all' || plan.status === diaryStatusFilter)
  ).sort((a, b) => b.planDate.localeCompare(a.planDate)), [lessonPlans, diaryClassFilter, diaryStatusFilter]);

  const handleAddLessonPlan = async () => {
    const chapter = chapters.find(item => item.id === planChapterId);
    const teacher = plannerTeachers.find(item => item.id === planTeacherId);
    if (!chapter || !teacher || !planDate || !planTopics.trim()) {
      toast({ title: 'Complete the lesson plan', description: 'Choose a teacher, chapter, date, and at least one planned topic.', variant: 'destructive' });
      return;
    }
    const branchId = currentBranchId || currentUserProfile?.branchId || 'main_branch';
    const item: LessonPlanEntry = {
      id: `lesson-${Date.now()}`,
      teacherId: teacher.id,
      teacherName: teacher.name,
      classId: chapter.classId,
      className: chapter.className || planClass,
      section: planSection || 'General',
      subjectId: chapter.subjectId,
      subjectName: chapter.subjectName || 'Subject',
      chapterId: chapter.id,
      chapterTitle: chapter.title,
      planDate,
      topicsPlanned: planTopics.split('\n').map(topic => topic.trim()).filter(Boolean),
      topicsTaught: [],
      homeworkAssigned: planHomework.trim() || undefined,
      status: 'Submitted',
      branchId,
      createdAt: new Date().toISOString(),
    };
    setIsSavingPlan(true);
    try {
      const response = await fetch('/api/academics/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ module: 'lesson_plans', action: 'save', recordId: item.id, recordData: item }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.success === false) throw new Error(result.error || 'Lesson plan could not be saved.');
      setLessonPlans(current => [result.record || item, ...current]);
      setPlanTopics('');
      setPlanHomework('');
      setIsNewPlanOpen(false);
      toast({ title: 'Lesson plan saved', description: `${item.className} ${item.section} · ${item.subjectName} · ${item.planDate}` });
    } catch (error: unknown) {
      toast({ title: 'Could not save lesson plan', description: (error instanceof Error ? error.message : String(error)) || 'Please try again.', variant: 'destructive' });
    } finally {
      setIsSavingPlan(false);
    }
  };

  const handleAddChapter = async () => {
    if (!newTitle.trim()) return;
    const item: AcademicChapter = {
      id: `ch-${Date.now()}`,
      subjectId: `sub-${Date.now()}`,
      subjectName: newSubject,
      classId: `cls-${newClass}`,
      className: newClass,
      chapterNumber: chapters.length + 1,
      title: newTitle,
      punjabiTitle: newPunjabiTitle || undefined,
      learningOutcomes: newOutcomes
        ? newOutcomes.split('\n').filter((s) => s.trim().length > 0)
        : ['Master chapter fundamental concepts'],
      plannedHours: parseInt(newPlannedHours, 10) || 10,
      completedHours: 0,
      status: 'published',
      version: 1,
      createdBy: currentUserProfile?.uid || 'user',
      createdAt: new Date().toISOString(),
    };
    const updated = [item, ...chapters];
    setChapters(updated);
    setNewTitle('');
    setNewPunjabiTitle('');
    setNewOutcomes('');
    setIsNewChapterOpen(false);

    try {
      await fetch('/api/academics/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          module: 'chapters',
          action: 'save',
          recordId: item.id,
          recordData: { ...item, branchId: currentBranchId || currentUserProfile?.branchId || 'main_branch' },
        }),
      });
    } catch {}
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-3xl bg-gradient-to-r from-blue-50 via-white to-indigo-50 border border-slate-200 shadow-sm">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-2xl bg-blue-500/20 text-blue-700 border border-blue-500/30">
              <Target className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-black tracking-tight text-slate-900">
                {isPunjabi ? 'ਅਕਾਦਮਿਕ ਯੋਜਨਾਬੰਦੀ ਅਤੇ ਸਿਲੇਬਸ ਪ੍ਰਬੰਧਨ' : 'Academic Planner & Syllabus Control'}
              </h1>
              <p className="text-xs text-slate-500 font-medium">
                {isPunjabi
                  ? 'ਜਮਾਤ-ਵਾਰ ਸਿਲੇਬਸ ਵੰਡ, ਪਾਠ ਯੋਜਨਾਵਾਂ, ਅਤੇ ਅਧਿਆਪਕ ਤਬਦੀਲੀ ਹੈਂਡਓਵਰ'
                  : 'Curriculum pacing, daily teacher lesson diary, learning outcomes, and substitute handover'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            onClick={() => setIsNewPlanOpen(true)}
            className="rounded-2xl border-blue-200 bg-white text-blue-700 font-bold text-xs"
          >
            <CalendarDays className="h-4 w-4 mr-1.5" /> Plan a Lesson
          </Button>
          <Button
            onClick={() => setIsNewChapterOpen(true)}
            className="rounded-2xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white font-bold text-xs shadow-lg shadow-blue-500/20"
          >
            <Plus className="h-4 w-4 mr-1.5" />
            {isPunjabi ? 'ਨਵਾਂ ਅਧਿਆਇ ਸ਼ਾਮਲ ਕਰੋ' : 'Add Chapter'}
          </Button>
        </div>
      </div>

      {/* KPI Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-3xl border-slate-200 bg-white backdrop-blur-md shadow-lg">
          <CardHeader className="pb-2">
            <CardDescription className="text-slate-500 text-xs font-semibold">
              {isPunjabi ? 'ਕੁੱਲ ਸਿਲੇਬਸ ਮੁਕੰਮਲਤਾ' : 'Curriculum Completed'}
            </CardDescription>
            <CardTitle className="text-3xl font-black text-slate-900 flex items-center justify-between">
              {syllabusProgress}%
              <BarChart3 className="h-6 w-6 text-blue-700" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="w-full bg-white/10 h-2 rounded-full overflow-hidden">
              <div
                className="bg-gradient-to-r from-blue-500 to-emerald-400 h-full rounded-full transition-all duration-500"
                style={{ width: `${syllabusProgress}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500 mt-2">
              {totalCompletedHours} of {totalPlannedHours} planned hours taught
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-slate-200 bg-white backdrop-blur-md shadow-lg">
          <CardHeader className="pb-2">
            <CardDescription className="text-slate-500 text-xs font-semibold">
              {isPunjabi ? 'ਸਰਗਰਮ ਅਧਿਆਇ' : 'Active Chapters'}
            </CardDescription>
            <CardTitle className="text-3xl font-black text-slate-900 flex items-center justify-between">
              {chapters.length}
              <BookOpen className="h-6 w-6 text-indigo-700" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-[11px] text-slate-500">Across all registered classes & subjects</p>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-slate-200 bg-white backdrop-blur-md shadow-lg">
          <CardHeader className="pb-2">
            <CardDescription className="text-slate-500 text-xs font-semibold">
              {isPunjabi ? 'ਦਰਜ ਪਾਠ ਯੋਜਨਾਵਾਂ' : 'Daily Lesson Plans'}
            </CardDescription>
            <CardTitle className="text-3xl font-black text-slate-900 flex items-center justify-between">
              {lessonPlans.length}
              <CalendarDays className="h-6 w-6 text-emerald-700" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-[11px] text-emerald-700 font-medium">Logged & verified by teachers</p>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-slate-200 bg-white backdrop-blur-md shadow-lg">
          <CardHeader className="pb-2">
            <CardDescription className="text-slate-500 text-xs font-semibold">
              {isPunjabi ? 'ਤਬਦੀਲ ਅਧਿਆਪਕ ਹੈਂਡਓਵਰ' : 'Substitute Handovers'}
            </CardDescription>
            <CardTitle className="text-3xl font-black text-slate-900 flex items-center justify-between">
              {lessonPlans.filter((lp) => lp.status === 'Handed Over').length}
              <UserCheck className="h-6 w-6 text-amber-700" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-[11px] text-amber-700 font-medium">Seamless coverage during staff leave</p>
          </CardContent>
        </Card>
      </div>

      {/* Main Tabbed Interface */}
      <Tabs defaultValue="syllabus" className="w-full">
        <TabsList className="bg-white p-1.5 rounded-2xl border border-slate-200 backdrop-blur-md flex flex-wrap gap-1">
          <TabsTrigger
            value="syllabus"
            className="rounded-xl data-[state=active]:bg-blue-600 data-[state=active]:text-white font-bold text-xs"
          >
            <BookOpen className="h-4 w-4 mr-1.5" />
            {isPunjabi ? 'ਸਿਲੇਬਸ ਵੰਡ ਅਤੇ ਅਧਿਆਇ' : 'Syllabus & Chapters'}
          </TabsTrigger>
          <TabsTrigger
            value="diary"
            className="rounded-xl data-[state=active]:bg-blue-600 data-[state=active]:text-white font-bold text-xs"
          >
            <CalendarDays className="h-4 w-4 mr-1.5" />
            {isPunjabi ? 'ਅਧਿਆਪਕ ਪਾਠ ਡਾਇਰੀ' : 'Teacher Lesson Diary'}
          </TabsTrigger>
          <TabsTrigger
            value="outcomes"
            className="rounded-xl data-[state=active]:bg-blue-600 data-[state=active]:text-white font-bold text-xs"
          >
            <ListChecks className="h-4 w-4 mr-1.5" /> Learning Outcomes
          </TabsTrigger>
          <TabsTrigger
            value="handover"
            className="rounded-xl data-[state=active]:bg-blue-600 data-[state=active]:text-white font-bold text-xs"
          >
            <Sparkles className="h-4 w-4 mr-1.5" />
            {isPunjabi ? 'ਤਬਦੀਲ ਅਧਿਆਪਕ ਹੈਂਡਓਵਰ' : 'Substitute Handover Desk'}
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Syllabus Distribution */}
        <TabsContent value="syllabus" className="space-y-4 mt-4">
          {/* Controls Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200 backdrop-blur-md">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder={isPunjabi ? 'ਅਧਿਆਇ ਜਾਂ ਵਿਸ਼ਾ ਖੋਜੋ...' : 'Search chapter or subject...'}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 bg-white border-slate-200 rounded-xl text-xs text-slate-900"
              />
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="text-xs text-slate-500 font-medium">Class:</span>
              <select
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className="bg-white border border-slate-200 rounded-xl text-xs text-slate-900 px-3 py-1.5 outline-none font-bold"
              >
                <option value="all">All Classes ({availableClasses.length})</option>
                {availableClasses.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Chapter Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredChapters.map((ch) => {
              const progressPct =
                ch.plannedHours > 0
                  ? Math.min(100, Math.round(((ch.completedHours || 0) / ch.plannedHours) * 100))
                  : 0;
              return (
                <Card
                  key={ch.id}
                  className="rounded-3xl border-slate-200 bg-white backdrop-blur-md shadow-xl hover:border-blue-500/40 transition-all flex flex-col justify-between"
                >
                  <CardHeader className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Badge className="bg-blue-500/20 text-blue-700 border border-blue-500/30 text-[10px] font-bold">
                        {ch.className} • Ch {ch.chapterNumber}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={`text-[10px] font-bold ${
                          ch.status === 'published'
                            ? 'text-emerald-700 border-emerald-500/30 bg-emerald-500/10'
                            : 'text-amber-700 border-amber-500/30 bg-amber-500/10'
                        }`}
                      >
                        {ch.status.toUpperCase()}
                      </Badge>
                    </div>

                    <div>
                      <CardTitle className="text-base font-black text-slate-900 leading-tight">
                        {ch.title}
                      </CardTitle>
                      {ch.punjabiTitle && (
                        <p className="text-xs font-bold text-accent mt-0.5">{ch.punjabiTitle}</p>
                      )}
                      <p className="text-xs text-slate-500 font-medium mt-1">{ch.subjectName}</p>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-3">
                    <div className="space-y-1">
                      <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider">
                        Learning Outcomes
                      </p>
                      <ul className="space-y-1">
                        {ch.learningOutcomes.slice(0, 2).map((lo: string, idx: number) => (
                          <li key={idx} className="text-xs text-slate-600 flex items-start gap-1.5">
                            <span className="text-blue-700 font-bold">•</span>
                            <span className="line-clamp-1">{lo}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="pt-2 border-t border-slate-200 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-500">Pacing Completion</span>
                        <span className="font-bold text-slate-900">{progressPct}%</span>
                      </div>
                      <div className="w-full bg-white/10 h-1.5 rounded-full overflow-hidden">
                        <div
                          className="bg-blue-500 h-full rounded-full transition-all duration-300"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>Planned: {ch.plannedHours} hrs</span>
                        <span>Taught: {ch.completedHours || 0} hrs</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>

        {/* Tab 2: Teacher Lesson Diary */}
        <TabsContent value="diary" className="space-y-4 mt-4">
          <div className="p-4 rounded-3xl bg-white border border-slate-200 backdrop-blur-md">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Lesson Plan Calendar & Diary</h3>
                <p className="text-xs text-slate-500">Review planned topics, homework and delivery status by class.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select value={diaryClassFilter} onChange={event => setDiaryClassFilter(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700">
                  <option value="all">All classes</option>
                  {availableClasses.map(className => <option key={className} value={className}>{className}</option>)}
                </select>
                <select value={diaryStatusFilter} onChange={event => setDiaryStatusFilter(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700">
                  <option value="all">All statuses</option>
                  {['Draft', 'Submitted', 'Approved', 'Completed', 'Handed Over'].map(status => <option key={status} value={status}>{status}</option>)}
                </select>
                <Button size="sm" onClick={() => setIsNewPlanOpen(true)} className="rounded-xl bg-blue-600 text-xs font-bold text-white"><Plus className="mr-1 h-3.5 w-3.5" />Plan lesson</Button>
              </div>
            </div>
            <div className="divide-y divide-slate-200">
              {filteredLessonPlans.map((lp) => (
                <div key={lp.id} className="py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">{lp.teacherName}</span>
                      <Badge className="bg-indigo-500/20 text-indigo-700 border border-indigo-500/30 text-[10px]">
                        {lp.className} - {lp.section} • {lp.subjectName}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={`text-[10px] ${
                          lp.status === 'Completed'
                            ? 'text-emerald-700 border-emerald-500/30'
                            : 'text-amber-700 border-amber-500/30'
                        }`}
                      >
                        {lp.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-600 font-semibold">{lp.chapterTitle}</p>
                    <p className="text-xs text-slate-500">
                      <strong>Topics:</strong> {lp.topicsPlanned.join(', ')}
                    </p>
                    {lp.homeworkAssigned && (
                      <p className="text-xs text-accent">
                        <strong>HW:</strong> {lp.homeworkAssigned}
                      </p>
                    )}
                  </div>

                  <div className="text-right text-xs text-slate-400">
                    <p>{lp.planDate}</p>
                    {lp.substituteTeacherName && (
                      <p className="text-amber-800 font-medium">Sub: {lp.substituteTeacherName}</p>
                    )}
                  </div>
                </div>
              ))}
              {!filteredLessonPlans.length && <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">No lesson plans match these filters. Create a lesson plan to start the diary.</div>}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="outcomes" className="space-y-4 mt-4">
          <Card className="rounded-3xl border-slate-200 bg-white p-5 shadow-sm">
            <CardHeader className="p-0 pb-4">
              <CardTitle className="flex items-center gap-2 text-base font-bold text-slate-900"><ListChecks className="h-5 w-5 text-blue-600" />Learning Outcomes by Chapter</CardTitle>
              <CardDescription>Track the intended learning goals across your class curriculum.</CardDescription>
            </CardHeader>
            <div className="space-y-3">
              {chapters.filter(chapter => selectedClass === 'all' || chapter.className === selectedClass).map(chapter => (
                <div key={chapter.id} className="rounded-2xl border border-slate-200 p-4">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div><p className="text-sm font-bold text-slate-900">{chapter.title}</p><p className="text-xs text-slate-500">{chapter.className} · {chapter.subjectName || 'Subject'}</p></div>
                    <Badge variant="outline">{chapter.learningOutcomes.length} outcomes</Badge>
                  </div>
                  {chapter.learningOutcomes.length ? <ul className="grid gap-2 sm:grid-cols-2">{chapter.learningOutcomes.map((outcome, index) => <li key={`${chapter.id}-${index}`} className="flex items-start gap-2 rounded-xl bg-slate-50 p-2.5 text-xs text-slate-700"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />{outcome}</li>)}</ul> : <p className="text-xs text-slate-500">No learning outcomes added to this chapter.</p>}
                </div>
              ))}
              {!chapters.length && <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-slate-500">Add syllabus chapters to build your learning outcomes map.</p>}
            </div>
          </Card>
        </TabsContent>

        {/* Tab 3: Substitute Handover Desk */}
        <TabsContent value="handover" className="space-y-4 mt-4">
          <Card className="rounded-3xl border-slate-200 bg-white backdrop-blur-md p-6">
            <CardHeader className="p-0 pb-4">
              <CardTitle className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-amber-700" />
                Active Lesson Handovers for Absent Teachers
              </CardTitle>
              <CardDescription className="text-xs text-slate-500">
                When regular teaching staff take leave, their planned syllabus and lesson instructions automatically route to the assigned substitute.
              </CardDescription>
            </CardHeader>

            <div className="space-y-3">
              {lessonPlans
                .filter((lp) => lp.status === 'Handed Over')
                .map((lp) => (
                  <div
                    key={lp.id}
                    className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Badge className="bg-amber-500/20 text-amber-800 border border-amber-500/30 font-bold text-xs">
                          {lp.className} - {lp.section}
                        </Badge>
                        <span className="text-xs font-bold text-slate-900">{lp.subjectName}</span>
                      </div>
                      <Badge variant="outline" className="text-amber-700 border-amber-400/40 text-[10px]">
                        Pending Substitute Delivery
                      </Badge>
                    </div>

                    <div className="text-xs text-slate-700 space-y-1">
                      <p>
                        <strong>Original Teacher:</strong> {lp.teacherName} (On Leave)
                      </p>
                      <p>
                        <strong>Assigned Substitute:</strong> {lp.substituteTeacherName || 'Unassigned'}
                      </p>
                      <p>
                        <strong>Handover Notes:</strong> {lp.handoverRemarks}
                      </p>
                      <p className="text-blue-700">
                        <strong>Target Topics:</strong> {lp.topicsPlanned.join(', ')}
                      </p>
                    </div>
                  </div>
                ))}
              {!lessonPlans.some(plan => plan.status === 'Handed Over') && (
                <div className="rounded-2xl border border-dashed border-amber-300 bg-amber-50/50 p-8 text-center">
                  <UserCheck className="mx-auto mb-2 h-7 w-7 text-amber-600" />
                  <p className="text-sm font-bold text-slate-800">No lesson handovers right now</p>
                  <p className="mt-1 text-xs text-slate-500">Lesson plans marked for handover will appear here with their topics and substitute details.</p>
                </div>
              )}
            </div>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={isNewPlanOpen} onOpenChange={setIsNewPlanOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-200 bg-white text-slate-900 sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-black">Plan a Lesson</DialogTitle>
            <DialogDescription>Choose the class, syllabus chapter and teacher, then record the topics and homework for the lesson.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-2 text-xs sm:grid-cols-2">
            <label className="space-y-1 font-semibold text-slate-600">Class
              <select value={planClass} onChange={event => { setPlanClass(event.target.value); setPlanSection(''); setPlanChapterId(''); }} className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-slate-900">
                {availableClasses.map(className => <option key={className} value={className}>{className}</option>)}
              </select>
            </label>
            <label className="space-y-1 font-semibold text-slate-600">Section
              <select value={planSection} onChange={event => setPlanSection(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-slate-900">
                <option value="">General / not specified</option>
                {planSections.map(section => <option key={section} value={section}>{section}</option>)}
              </select>
            </label>
            <label className="space-y-1 font-semibold text-slate-600">Teacher
              <select value={planTeacherId} onChange={event => setPlanTeacherId(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-slate-900" disabled={!plannerTeachers.length}>
                {!plannerTeachers.length && <option value="">No teaching staff found</option>}
                {plannerTeachers.map(teacher => <option key={teacher.id} value={teacher.id}>{teacher.name}</option>)}
              </select>
            </label>
            <label className="space-y-1 font-semibold text-slate-600">Lesson date
              <Input type="date" value={planDate} onChange={event => setPlanDate(event.target.value)} className="rounded-xl border-slate-200" />
            </label>
            <label className="space-y-1 font-semibold text-slate-600 sm:col-span-2">Syllabus chapter
              <select value={planChapterId} onChange={event => setPlanChapterId(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-slate-900">
                <option value="">Choose a chapter</option>
                {planChapters.map(chapter => <option key={chapter.id} value={chapter.id}>{chapter.title} · {chapter.subjectName || 'Subject'}</option>)}
              </select>
              {!planChapters.length && <span className="block font-normal text-amber-700">Add a syllabus chapter for this class before planning the lesson.</span>}
            </label>
            <label className="space-y-1 font-semibold text-slate-600 sm:col-span-2">Topics planned (one per line)
              <textarea rows={3} value={planTopics} onChange={event => setPlanTopics(event.target.value)} placeholder="Lesson focus or topics to teach" className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-slate-900 outline-none" />
            </label>
            <label className="space-y-1 font-semibold text-slate-600 sm:col-span-2">Homework / follow-up
              <textarea rows={2} value={planHomework} onChange={event => setPlanHomework(event.target.value)} placeholder="Optional homework or follow-up task" className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-slate-900 outline-none" />
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsNewPlanOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={handleAddLessonPlan} disabled={isSavingPlan || !plannerTeachers.length || !planChapters.length} className="rounded-xl bg-blue-600 font-bold text-white">{isSavingPlan ? 'Saving…' : 'Save lesson plan'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Add New Chapter */}
      <Dialog open={isNewChapterOpen} onOpenChange={setIsNewChapterOpen}>
        <DialogContent className="sm:max-w-[500px] bg-white border border-slate-200 text-slate-900 rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-black">Add Curriculum Chapter</DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Configure a new syllabus chapter with expected learning outcomes and planned instructional hours.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div>
              <label className="text-slate-600 font-semibold mb-1 block">Chapter Title (English)</label>
              <Input
                placeholder="e.g. Gurmukhi Kavita Te Vartak"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="bg-white border-slate-200 rounded-xl text-slate-900 text-xs"
              />
            </div>

            <div>
              <label className="text-slate-600 font-semibold mb-1 block">Chapter Title (Gurmukhi / Punjabi)</label>
              <Input
                placeholder="e.g. ਗੁਰਮੁਖੀ ਕਵਿਤਾ ਅਤੇ ਵਾਰਤਕ"
                value={newPunjabiTitle}
                onChange={(e) => setNewPunjabiTitle(e.target.value)}
                className="bg-white border-slate-200 rounded-xl text-slate-900 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-slate-600 font-semibold mb-1 block">Subject</label>
                <select
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl text-xs text-slate-900 p-2 font-bold"
                >
                  {availableSubjects.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-slate-600 font-semibold mb-1 block">Class</label>
                <select
                  value={newClass}
                  onChange={(e) => setNewClass(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl text-xs text-slate-900 p-2 font-bold"
                >
                  {availableClasses.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="text-slate-600 font-semibold mb-1 block">Planned Teaching Hours</label>
              <Input
                type="number"
                value={newPlannedHours}
                onChange={(e) => setNewPlannedHours(e.target.value)}
                className="bg-white border-slate-200 rounded-xl text-slate-900 text-xs"
              />
            </div>

            <div>
              <label className="text-slate-600 font-semibold mb-1 block">Expected Learning Outcomes (One per line)</label>
              <textarea
                rows={3}
                placeholder="Understand rhyme structure&#10;Analyze historical context"
                value={newOutcomes}
                onChange={(e) => setNewOutcomes(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl text-slate-900 text-xs p-2 outline-none"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsNewChapterOpen(false)}
              className="rounded-xl border-slate-200 text-slate-900"
            >
              Cancel
            </Button>
            <Button
              onClick={handleAddChapter}
              className="rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold"
            >
              Save Chapter
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>


    </div>
  );
}
