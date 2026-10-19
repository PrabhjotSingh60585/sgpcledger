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
  DialogTrigger,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  BookOpen,
  CalendarDays,
  Target,
  Sparkles,
  ClipboardList,
  Plus,
  CheckCircle2,
  Clock,
  ArrowRight,
  UserCheck,
  Search,
  Filter,
  BarChart3,
  Bot,
  FileText,
} from 'lucide-react';
import { AcademicChapter, LessonPlanEntry } from '@/lib/types';

// Mock initial data if collections are freshly provisioned
const INITIAL_CHAPTERS: AcademicChapter[] = [
  {
    id: 'ch-1',
    subjectId: 'sub-punjabi',
    subjectName: 'Punjabi Literature',
    classId: 'cls-10',
    className: 'Class 10th',
    chapterNumber: 1,
    title: 'Gurmukhi Kavita Te Vartak',
    punjabiTitle: 'ਗੁਰਮੁਖੀ ਕਵਿਤਾ ਅਤੇ ਵਾਰਤਕ',
    learningOutcomes: [
      'Understand foundational Punjabi metre and rhyme',
      'Analyze historical background of 18th century Sikh literature',
      'Recite selected poetic verses with appropriate intonation'
    ],
    plannedHours: 12,
    completedHours: 10,
    status: 'published',
    version: 1,
    createdBy: 'system',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'ch-2',
    subjectId: 'sub-history',
    subjectName: 'Sikh History & Heritage',
    classId: 'cls-10',
    className: 'Class 10th',
    chapterNumber: 2,
    title: 'Banda Singh Bahadur & The Khalsa Raj',
    punjabiTitle: 'ਬਾਬਾ ਬੰਦਾ ਸਿੰਘ ਬਹਾਦਰ ਅਤੇ ਖ਼ਾਲਸਾ ਰਾਜ',
    learningOutcomes: [
      'Chronicle the battle of Chappar Chiri',
      'Evaluate land reforms and abolition of the Zamindari system',
      'Explain the first Sikh coins struck in the name of the Gurus'
    ],
    plannedHours: 15,
    completedHours: 9,
    status: 'published',
    version: 2,
    createdBy: 'system',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'ch-3',
    subjectId: 'sub-science',
    subjectName: 'General Science & Physics',
    classId: 'cls-9',
    className: 'Class 9th',
    chapterNumber: 1,
    title: 'Laws of Motion and Force',
    punjabiTitle: 'ਗਤੀ ਦੇ ਨਿਯਮ ਅਤੇ ਬਲ',
    learningOutcomes: [
      'State Newton three laws of motion',
      'Calculate momentum and impulse in collision scenarios',
      'Apply conservation of momentum in everyday physical phenomena'
    ],
    plannedHours: 10,
    completedHours: 4,
    status: 'under_review',
    version: 1,
    createdBy: 'system',
    createdAt: new Date().toISOString(),
  },
];

const INITIAL_LESSON_PLANS: LessonPlanEntry[] = [
  {
    id: 'lp-1',
    teacherId: 'emp-101',
    teacherName: 'S. Gurpreet Singh',
    classId: 'cls-10',
    className: 'Class 10th',
    section: 'A',
    subjectId: 'sub-history',
    subjectName: 'Sikh History & Heritage',
    chapterId: 'ch-2',
    chapterTitle: 'Banda Singh Bahadur & The Khalsa Raj',
    planDate: new Date().toISOString().split('T')[0],
    topicsPlanned: ['Battle of Samana', 'Land distribution to peasants'],
    topicsTaught: ['Battle of Samana'],
    homeworkAssigned: 'Write a 200-word essay on the significance of the abolition of the Zamindari system.',
    status: 'Completed',
    branchId: 'main',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'lp-2',
    teacherId: 'emp-102',
    teacherName: 'Harpreet Kaur',
    classId: 'cls-9',
    className: 'Class 9th',
    section: 'B',
    subjectId: 'sub-science',
    subjectName: 'General Science & Physics',
    chapterId: 'ch-3',
    chapterTitle: 'Laws of Motion and Force',
    planDate: new Date().toISOString().split('T')[0],
    topicsPlanned: ['First Law of Motion & Inertia', 'Practical inertia demo'],
    topicsTaught: [],
    homeworkAssigned: 'Complete exercise questions 1-5 from page 42.',
    status: 'Handed Over',
    substituteTeacherId: 'emp-105',
    substituteTeacherName: 'Jaswinder Singh',
    handoverRemarks: 'Teacher on sanctioned medical leave. Demo kit is pre-set on Lab Table 2.',
    branchId: 'main',
    createdAt: new Date().toISOString(),
  },
];

export function AcademicPlannerHub() {
  const { isPunjabi } = useLanguage();
  const { currentUserProfile, employees } = useData();

  const [chapters, setChapters] = useState<AcademicChapter[]>(INITIAL_CHAPTERS);
  const [lessonPlans, setLessonPlans] = useState<LessonPlanEntry[]>(INITIAL_LESSON_PLANS);
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Dialog State
  const [isNewChapterOpen, setIsNewChapterOpen] = useState(false);
  const [isNewPlanOpen, setIsNewPlanOpen] = useState(false);
  const [isAiLessonDialogOpen, setIsAiLessonDialogOpen] = useState(false);

  // New Chapter Form
  const [newTitle, setNewTitle] = useState('');
  const [newPunjabiTitle, setNewPunjabiTitle] = useState('');
  const [newSubject, setNewSubject] = useState('Punjabi Literature');
  const [newClass, setNewClass] = useState('Class 10th');
  const [newPlannedHours, setNewPlannedHours] = useState('10');
  const [newOutcomes, setNewOutcomes] = useState('');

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

  const handleAddChapter = () => {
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
    setChapters([item, ...chapters]);
    setNewTitle('');
    setNewPunjabiTitle('');
    setNewOutcomes('');
    setIsNewChapterOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-3xl bg-gradient-to-r from-blue-900/40 via-indigo-900/30 to-slate-900/40 border border-white/10 backdrop-blur-xl shadow-2xl">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-2xl bg-blue-500/20 text-blue-400 border border-blue-500/30">
              <Target className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-black tracking-tight text-white">
                {isPunjabi ? 'ਅਕਾਦਮਿਕ ਯੋਜਨਾਬੰਦੀ ਅਤੇ ਸਿਲੇਬਸ ਪ੍ਰਬੰਧਨ' : 'Academic Planner & Syllabus Control'}
              </h1>
              <p className="text-xs text-white/60 font-medium">
                {isPunjabi
                  ? 'ਜਮਾਤ-ਵਾਰ ਸਿਲੇਬਸ ਵੰਡ, ਪਾਠ ਯੋਜਨਾਵਾਂ, ਅਤੇ ਅਧਿਆਪਕ ਤਬਦੀਲੀ ਹੈਂਡਓਵਰ'
                  : 'Curriculum pacing, daily teacher lesson diary, learning outcomes, and substitute handover'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            onClick={() => setIsAiLessonDialogOpen(true)}
            className="rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-xs shadow-lg shadow-indigo-500/20 border border-white/10"
          >
            <Bot className="h-4 w-4 mr-1.5" />
            {isPunjabi ? 'AI ਪਾਠ ਯੋਜਨਾ ਬਣਾਓ' : 'AI Lesson Generator'}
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
        <Card className="rounded-3xl border-white/10 bg-slate-900/50 backdrop-blur-md shadow-lg">
          <CardHeader className="pb-2">
            <CardDescription className="text-white/60 text-xs font-semibold">
              {isPunjabi ? 'ਕੁੱਲ ਸਿਲੇਬਸ ਮੁਕੰਮਲਤਾ' : 'Curriculum Completed'}
            </CardDescription>
            <CardTitle className="text-3xl font-black text-white flex items-center justify-between">
              {syllabusProgress}%
              <BarChart3 className="h-6 w-6 text-blue-400" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="w-full bg-white/10 h-2 rounded-full overflow-hidden">
              <div
                className="bg-gradient-to-r from-blue-500 to-emerald-400 h-full rounded-full transition-all duration-500"
                style={{ width: `${syllabusProgress}%` }}
              />
            </div>
            <p className="text-[11px] text-white/50 mt-2">
              {totalCompletedHours} of {totalPlannedHours} planned hours taught
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-white/10 bg-slate-900/50 backdrop-blur-md shadow-lg">
          <CardHeader className="pb-2">
            <CardDescription className="text-white/60 text-xs font-semibold">
              {isPunjabi ? 'ਸਰਗਰਮ ਅਧਿਆਇ' : 'Active Chapters'}
            </CardDescription>
            <CardTitle className="text-3xl font-black text-white flex items-center justify-between">
              {chapters.length}
              <BookOpen className="h-6 w-6 text-indigo-400" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-[11px] text-white/50">Across all registered classes & subjects</p>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-white/10 bg-slate-900/50 backdrop-blur-md shadow-lg">
          <CardHeader className="pb-2">
            <CardDescription className="text-white/60 text-xs font-semibold">
              {isPunjabi ? 'ਦਰਜ ਪਾਠ ਯੋਜਨਾਵਾਂ' : 'Daily Lesson Plans'}
            </CardDescription>
            <CardTitle className="text-3xl font-black text-white flex items-center justify-between">
              {lessonPlans.length}
              <CalendarDays className="h-6 w-6 text-emerald-400" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-[11px] text-emerald-400 font-medium">Logged & verified by teachers</p>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-white/10 bg-slate-900/50 backdrop-blur-md shadow-lg">
          <CardHeader className="pb-2">
            <CardDescription className="text-white/60 text-xs font-semibold">
              {isPunjabi ? 'ਤਬਦੀਲ ਅਧਿਆਪਕ ਹੈਂਡਓਵਰ' : 'Substitute Handovers'}
            </CardDescription>
            <CardTitle className="text-3xl font-black text-white flex items-center justify-between">
              {lessonPlans.filter((lp) => lp.status === 'Handed Over').length}
              <UserCheck className="h-6 w-6 text-amber-400" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-[11px] text-amber-400 font-medium">Seamless coverage during staff leave</p>
          </CardContent>
        </Card>
      </div>

      {/* Main Tabbed Interface */}
      <Tabs defaultValue="syllabus" className="w-full">
        <TabsList className="bg-slate-900/60 p-1.5 rounded-2xl border border-white/10 backdrop-blur-md flex flex-wrap gap-1">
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
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-900/40 border border-white/10 backdrop-blur-md">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-white/40" />
              <Input
                placeholder={isPunjabi ? 'ਅਧਿਆਇ ਜਾਂ ਵਿਸ਼ਾ ਖੋਜੋ...' : 'Search chapter or subject...'}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 bg-slate-800/60 border-white/10 rounded-xl text-xs text-white"
              />
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="text-xs text-white/50 font-medium">Class:</span>
              <select
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className="bg-slate-800/80 border border-white/10 rounded-xl text-xs text-white px-3 py-1.5 outline-none"
              >
                <option value="all">All Classes</option>
                <option value="Class 10th">Class 10th</option>
                <option value="Class 9th">Class 9th</option>
                <option value="Class 8th">Class 8th</option>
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
                  className="rounded-3xl border-white/10 bg-slate-900/60 backdrop-blur-md shadow-xl hover:border-blue-500/40 transition-all flex flex-col justify-between"
                >
                  <CardHeader className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Badge className="bg-blue-500/20 text-blue-300 border border-blue-500/30 text-[10px] font-bold">
                        {ch.className} • Ch {ch.chapterNumber}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={`text-[10px] font-bold ${
                          ch.status === 'published'
                            ? 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10'
                            : 'text-amber-400 border-amber-500/30 bg-amber-500/10'
                        }`}
                      >
                        {ch.status.toUpperCase()}
                      </Badge>
                    </div>

                    <div>
                      <CardTitle className="text-base font-black text-white leading-tight">
                        {ch.title}
                      </CardTitle>
                      {ch.punjabiTitle && (
                        <p className="text-xs font-bold text-accent mt-0.5">{ch.punjabiTitle}</p>
                      )}
                      <p className="text-xs text-white/50 font-medium mt-1">{ch.subjectName}</p>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-3">
                    <div className="space-y-1">
                      <p className="text-[10px] font-black uppercase text-white/40 tracking-wider">
                        Learning Outcomes
                      </p>
                      <ul className="space-y-1">
                        {ch.learningOutcomes.slice(0, 2).map((lo: string, idx: number) => (
                          <li key={idx} className="text-xs text-white/70 flex items-start gap-1.5">
                            <span className="text-blue-400 font-bold">•</span>
                            <span className="line-clamp-1">{lo}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="pt-2 border-t border-white/5 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-white/60">Pacing Completion</span>
                        <span className="font-bold text-white">{progressPct}%</span>
                      </div>
                      <div className="w-full bg-white/10 h-1.5 rounded-full overflow-hidden">
                        <div
                          className="bg-blue-500 h-full rounded-full transition-all duration-300"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-white/40">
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
          <div className="p-4 rounded-3xl bg-slate-900/50 border border-white/10 backdrop-blur-md">
            <h3 className="text-base font-bold text-white mb-3">Logged Daily Lesson Plans</h3>
            <div className="divide-y divide-white/5">
              {lessonPlans.map((lp) => (
                <div key={lp.id} className="py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white">{lp.teacherName}</span>
                      <Badge className="bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-[10px]">
                        {lp.className} - {lp.section} • {lp.subjectName}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={`text-[10px] ${
                          lp.status === 'Completed'
                            ? 'text-emerald-400 border-emerald-500/30'
                            : 'text-amber-400 border-amber-500/30'
                        }`}
                      >
                        {lp.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-white/70 font-semibold">{lp.chapterTitle}</p>
                    <p className="text-xs text-white/50">
                      <strong>Topics:</strong> {lp.topicsPlanned.join(', ')}
                    </p>
                    {lp.homeworkAssigned && (
                      <p className="text-xs text-accent">
                        <strong>HW:</strong> {lp.homeworkAssigned}
                      </p>
                    )}
                  </div>

                  <div className="text-right text-xs text-white/40">
                    <p>{lp.planDate}</p>
                    {lp.substituteTeacherName && (
                      <p className="text-amber-300 font-medium">Sub: {lp.substituteTeacherName}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </TabsContent>

        {/* Tab 3: Substitute Handover Desk */}
        <TabsContent value="handover" className="space-y-4 mt-4">
          <Card className="rounded-3xl border-white/10 bg-slate-900/60 backdrop-blur-md p-6">
            <CardHeader className="p-0 pb-4">
              <CardTitle className="text-lg font-bold text-white flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-amber-400" />
                Active Lesson Handovers for Absent Teachers
              </CardTitle>
              <CardDescription className="text-xs text-white/60">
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
                        <Badge className="bg-amber-500/20 text-amber-300 border border-amber-500/30 font-bold text-xs">
                          {lp.className} - {lp.section}
                        </Badge>
                        <span className="text-xs font-bold text-white">{lp.subjectName}</span>
                      </div>
                      <Badge variant="outline" className="text-amber-400 border-amber-400/40 text-[10px]">
                        Pending Substitute Delivery
                      </Badge>
                    </div>

                    <div className="text-xs text-white/80 space-y-1">
                      <p>
                        <strong>Original Teacher:</strong> {lp.teacherName} (On Leave)
                      </p>
                      <p>
                        <strong>Assigned Substitute:</strong> {lp.substituteTeacherName || 'Unassigned'}
                      </p>
                      <p>
                        <strong>Handover Notes:</strong> {lp.handoverRemarks}
                      </p>
                      <p className="text-blue-300">
                        <strong>Target Topics:</strong> {lp.topicsPlanned.join(', ')}
                      </p>
                    </div>
                  </div>
                ))}
            </div>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Dialog: Add New Chapter */}
      <Dialog open={isNewChapterOpen} onOpenChange={setIsNewChapterOpen}>
        <DialogContent className="sm:max-w-[500px] bg-slate-900 border border-white/10 text-white rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-black">Add Curriculum Chapter</DialogTitle>
            <DialogDescription className="text-xs text-white/60">
              Configure a new syllabus chapter with expected learning outcomes and planned instructional hours.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div>
              <label className="text-white/70 font-semibold mb-1 block">Chapter Title (English)</label>
              <Input
                placeholder="e.g. Gurmukhi Kavita Te Vartak"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="bg-slate-800/80 border-white/10 rounded-xl text-white text-xs"
              />
            </div>

            <div>
              <label className="text-white/70 font-semibold mb-1 block">Chapter Title (Gurmukhi / Punjabi)</label>
              <Input
                placeholder="e.g. ਗੁਰਮੁਖੀ ਕਵਿਤਾ ਅਤੇ ਵਾਰਤਕ"
                value={newPunjabiTitle}
                onChange={(e) => setNewPunjabiTitle(e.target.value)}
                className="bg-slate-800/80 border-white/10 rounded-xl text-white text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-white/70 font-semibold mb-1 block">Subject</label>
                <select
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  className="w-full bg-slate-800/80 border border-white/10 rounded-xl text-xs text-white p-2"
                >
                  <option value="Punjabi Literature">Punjabi Literature</option>
                  <option value="Sikh History & Heritage">Sikh History & Heritage</option>
                  <option value="General Science & Physics">General Science & Physics</option>
                  <option value="Mathematics">Mathematics</option>
                  <option value="English Language">English Language</option>
                </select>
              </div>

              <div>
                <label className="text-white/70 font-semibold mb-1 block">Class</label>
                <select
                  value={newClass}
                  onChange={(e) => setNewClass(e.target.value)}
                  className="w-full bg-slate-800/80 border border-white/10 rounded-xl text-xs text-white p-2"
                >
                  <option value="Class 10th">Class 10th</option>
                  <option value="Class 9th">Class 9th</option>
                  <option value="Class 8th">Class 8th</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-white/70 font-semibold mb-1 block">Planned Teaching Hours</label>
              <Input
                type="number"
                value={newPlannedHours}
                onChange={(e) => setNewPlannedHours(e.target.value)}
                className="bg-slate-800/80 border-white/10 rounded-xl text-white text-xs"
              />
            </div>

            <div>
              <label className="text-white/70 font-semibold mb-1 block">Expected Learning Outcomes (One per line)</label>
              <textarea
                rows={3}
                placeholder="Understand rhyme structure&#10;Analyze historical context"
                value={newOutcomes}
                onChange={(e) => setNewOutcomes(e.target.value)}
                className="w-full bg-slate-800/80 border border-white/10 rounded-xl text-white text-xs p-2 outline-none"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsNewChapterOpen(false)}
              className="rounded-xl border-white/10 text-white"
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

      {/* Dialog: AI Lesson Plan Assistant */}
      <Dialog open={isAiLessonDialogOpen} onOpenChange={setIsAiLessonDialogOpen}>
        <DialogContent className="sm:max-w-[550px] bg-slate-900 border border-white/10 text-white rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-black flex items-center gap-2">
              <Bot className="h-5 w-5 text-purple-400" />
              AI Lesson Plan & Pacing Assistant
            </DialogTitle>
            <DialogDescription className="text-xs text-white/60">
              Generate curriculum-aligned lesson structures, interactive class activities, and homework assignments using school-approved curriculum standards.
            </DialogDescription>
          </DialogHeader>

          <div className="p-4 rounded-2xl bg-purple-500/10 border border-purple-500/20 text-xs text-purple-200 space-y-2">
            <p className="font-semibold">Ready to draft lesson plan for:</p>
            <p className="text-white font-bold">• Banda Singh Bahadur & The Khalsa Raj (Class 10th)</p>
            <p className="text-white/70">
              The assistant will formulate daily 45-minute lesson breakdowns, suggested visual aids, formative check questions, and age-adapted homework.
            </p>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsAiLessonDialogOpen(false)}
              className="rounded-xl border-white/10 text-white"
            >
              Close
            </Button>
            <Button
              onClick={() => {
                setIsAiLessonDialogOpen(false);
              }}
              className="rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold"
            >
              Generate Plan Draft
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
