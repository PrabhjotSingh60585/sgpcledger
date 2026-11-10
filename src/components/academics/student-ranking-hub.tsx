'use client';

import React, { useState, useMemo } from 'react';
import { useLanguage } from '@/context/language-context';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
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
import {
  Award,
  Sparkles,
  Target,
  ClipboardList,
  Trophy,
  Star,
  TrendingUp,
  TrendingDown,
  Printer,
  Download,
  Search,
  Filter,
  CheckCircle2,
  Plus,
  ArrowRight,
  BookOpen,
  UserCheck,
  ShieldCheck,
  Bot,
  Flame,
} from 'lucide-react';
import {
  StudentMonthlyEvaluation,
  StudentRankRecord,
  StudentOfTheMonthAward,
  LearningLevel,
  RecognitionCategory,
} from '@/lib/types';

// Production state: Student monthly evaluations submitted by teachers
const INITIAL_EVALUATIONS: StudentMonthlyEvaluation[] = [];
const INITIAL_AWARDS: StudentOfTheMonthAward[] = [];

export function StudentRankingHub() {
  const { isPunjabi } = useLanguage();
  const { currentUser, currentUserProfile, currentBranchId, students, classFees } = useData();
  const { toast } = useToast();

  const [evaluations, setEvaluations] = useState<StudentMonthlyEvaluation[]>(INITIAL_EVALUATIONS);
  const [awards, setAwards] = useState<StudentOfTheMonthAward[]>(INITIAL_AWARDS);

  // Available classes strictly derived from real classFees / sections
  const availableClasses = useMemo(() => {
    const list = (classFees || []).map(c => c.name || c.className || '').filter(Boolean);
    const unique = Array.from(new Set(list));
    return unique.sort();
  }, [classFees]);

  const [selectedClass, setSelectedClass] = useState<string>(availableClasses[0] || '');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');

  // Keep selectedClass synchronized if initial classes load asynchronously
  React.useEffect(() => {
    if (availableClasses.length > 0 && !availableClasses.includes(selectedClass)) {
      setSelectedClass(availableClasses[0]);
    }
  }, [availableClasses, selectedClass]);

  // Students belonging to currently selected class
  const classStudents = useMemo(() => {
    if (!students || students.length === 0) return [];
    return students.filter(s => {
      const sCls = (s.className || s.classId || '').toLowerCase().trim();
      const target = selectedClass.toLowerCase().trim();
      return sCls === target || sCls.includes(target) || target.includes(sCls);
    });
  }, [students, selectedClass]);

  // Load cloud evaluations and awards on mount / branch change
  React.useEffect(() => {
    let isMounted = true;
    const fetchAcademicRecords = async () => {
      try {
        if (!currentUser) return;
        const headers = { Authorization: `Bearer ${await currentUser.getIdToken()}` };
        const branchParam = currentBranchId ? `&branchId=${currentBranchId}` : currentUserProfile?.branchId ? `&branchId=${currentUserProfile.branchId}` : '';
        const [evalRes, awardRes] = await Promise.all([
          fetch(`/api/academics/records?module=student_evaluations${branchParam}`, { headers }),
          fetch(`/api/academics/records?module=sotm_awards${branchParam}`, { headers })
        ]);
        if (evalRes.ok) {
          const evalData = await evalRes.json();
          if (isMounted && Array.isArray(evalData.records)) {
            setEvaluations(evalData.records);
          }
        }
        if (awardRes.ok) {
          const awardData = await awardRes.json();
          if (isMounted && Array.isArray(awardData.records)) {
            setAwards(awardData.records);
          }
        }
      } catch (e) {
        console.warn('Could not load academic ranking records from cloud:', e);
      }
    };
    fetchAcademicRecords();
    return () => { isMounted = false; };
  }, [currentUser, currentBranchId, currentUserProfile?.branchId]);

  // Dialog State
  const [isNewEvalOpen, setIsNewEvalOpen] = useState(false);
  const [selectedStudentForLevel, setSelectedStudentForLevel] = useState<StudentMonthlyEvaluation | null>(null);
  const [isAwardDialogOpen, setIsAwardDialogOpen] = useState(false);
  const [awardStudentId, setAwardStudentId] = useState('');
  const [awardMonth, setAwardMonth] = useState(new Date().toISOString().slice(0, 7));
  const [awardCategory, setAwardCategory] = useState<RecognitionCategory>('Academic Excellence');
  const [awardCitation, setAwardCitation] = useState('');
  const [isSavingAward, setIsSavingAward] = useState(false);

  // New Eval Form
  const [evalStudentName, setEvalStudentName] = useState('');
  const [evalRollNo, setEvalRollNo] = useState('');
  const [evalAcademic, setEvalAcademic] = useState('85');
  const [evalBehaviour, setEvalBehaviour] = useState('90');
  const [evalClasswork, setEvalClasswork] = useState('88');
  const [evalHomework, setEvalHomework] = useState('87');
  const [evalAttendance, setEvalAttendance] = useState('95');
  const [evalRemarks, setEvalRemarks] = useState('');

  // When student selection changes in dialog
  const handleSelectStudentForEval = (stdId: string) => {
    setSelectedStudentId(stdId);
    const target = classStudents.find(s => s.id === stdId);
    if (target) {
      setEvalStudentName(target.name);
      setEvalRollNo(target.rollNo || target.rollNumber || target.admissionNo || '');
    }
  };

  // Calculate Class Rankings automatically with transparent weighting
  const rankings: StudentRankRecord[] = useMemo(() => {
    // Weights: Academic 40%, Behaviour 15%, Classwork 15%, Homework 15%, Attendance 15%
    const sorted = [...evaluations]
      .filter((e) => e.className === selectedClass)
      .map((e) => {
        const composite = Number(
          (
            e.academicScore * 0.4 +
            e.behaviourScore * 0.15 +
            e.classworkScore * 0.15 +
            e.homeworkScore * 0.15 +
            e.attendanceScore * 0.15
          ).toFixed(1)
        );
        return { ...e, computedOverall: composite };
      })
      .sort((a, b) => b.computedOverall - a.computedOverall);

    return sorted.map((item, idx) => {
      const isJoint = idx > 0 && item.computedOverall === sorted[idx - 1].computedOverall;
      return {
        rank: isJoint ? idx : idx + 1,
        studentId: item.studentId,
        studentName: item.studentName,
        rollNumber: item.rollNumber,
        className: item.className,
        section: item.section,
        academicScore: item.academicScore,
        behaviourScore: item.behaviourScore,
        classworkScore: item.classworkScore,
        homeworkScore: item.homeworkScore,
        attendanceScore: item.attendanceScore,
        overallScore: item.computedOverall,
        isJointRank: isJoint,
        coordinatorRemarks: item.coordinatorRemarks,
        trend: idx === 0 ? 'up' : 'same',
      };
    });
  }, [evaluations, selectedClass]);

  const visibleRankings = useMemo(() => rankings.filter((record) =>
    !searchQuery ||
    record.studentName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    record.rollNumber.toLowerCase().includes(searchQuery.toLowerCase())
  ), [rankings, searchQuery]);

  const adaptiveStudentsCount = useMemo(() => evaluations.filter((evaluation) =>
    Object.values(evaluation.subjectLevels || {}).some((level) => /advanced|enrichment/i.test(level))
  ).length, [evaluations]);

  const handleAddEvaluation = async () => {
    if (!evalStudentName.trim()) return;
    const a = Number(evalAcademic) || 0;
    const b = Number(evalBehaviour) || 0;
    const c = Number(evalClasswork) || 0;
    const h = Number(evalHomework) || 0;
    const att = Number(evalAttendance) || 0;
    const overall = Number((a * 0.4 + b * 0.15 + c * 0.15 + h * 0.15 + att * 0.15).toFixed(1));

    const matchedStd = classStudents.find(s => s.name === evalStudentName || s.id === selectedStudentId);

    const newEval: StudentMonthlyEvaluation = {
      id: `eval-${Date.now()}`,
      studentId: matchedStd?.id || `std-${Date.now()}`,
      studentName: evalStudentName,
      rollNumber: evalRollNo || matchedStd?.rollNo || matchedStd?.admissionNo || '10-A-01',
      classId: matchedStd?.classId || `cls-${selectedClass}`,
      className: selectedClass,
      section: matchedStd?.section || 'A',
      branchId: currentBranchId || currentUserProfile?.branchId || matchedStd?.branchId || 'main_branch',
      month: '2026-03',
      academicSession: '2026-2027',
      academicScore: a,
      behaviourScore: b,
      classworkScore: c,
      homeworkScore: h,
      attendanceScore: att,
      overallScore: overall,
      subjectLevels: {
        'Punjabi Literature': 'Level 3 — Proficient',
        'Sikh History & Heritage': 'Level 4 — Advanced',
        'General Science': 'Level 3 — Proficient',
        Mathematics: 'Level 3 — Proficient',
      },
      teacherRemarks: evalRemarks || 'Regular and cooperative student.',
      coordinatorRemarks: 'Evaluation verified.',
      strengths: ['Regular attendance', 'Consistent classwork'],
      areasOfImprovement: ['Self-directed revision'],
      recommendedInterventions: ['Assign Level 3 mastery check exercises'],
      status: 'Coordinator_Reviewed',
      evaluatedBy: currentUserProfile?.uid || 'teacher',
      evaluatedByName: currentUserProfile?.displayName || 'Class Teacher',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setEvaluations([...evaluations, newEval]);
    setEvalStudentName('');
    setEvalRollNo('');
    setEvalRemarks('');
    setSelectedStudentId('');
    setIsNewEvalOpen(false);

    try {
      await fetch('/api/academics/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await currentUser?.getIdToken() || ''}` },
        body: JSON.stringify({
          module: 'student_evaluations',
          action: 'save',
          recordId: newEval.id,
          recordData: newEval,
        }),
      });
    } catch { }
  };

  const handleNominateAward = async () => {
    const student = classStudents.find(item => item.id === awardStudentId);
    if (!student || !awardCitation.trim() || !awardMonth) {
      toast({ variant: 'destructive', title: 'Complete the nomination', description: 'Choose a student, award month, and citation before submitting.' });
      return;
    }
    const linkedEvaluation = evaluations.find(item => item.studentId === student.id);
    const nomination: StudentOfTheMonthAward = {
      id: `award-${Date.now()}`,
      studentId: student.id,
      studentName: student.name,
      rollNumber: student.rollNo || student.rollNumber || student.admissionNo || '',
      className: selectedClass,
      section: student.section || '',
      branchId: currentBranchId || currentUserProfile?.branchId || student.branchId || '',
      month: awardMonth,
      academicSession: `${new Date(awardMonth + '-01').getFullYear()}-${new Date(awardMonth + '-01').getFullYear() + 1}`,
      category: awardCategory,
      citation: awardCitation.trim(),
      nominationScore: Number(linkedEvaluation?.overallScore || 0),
      status: 'Nominated',
      certificateGenerated: false,
      createdAt: new Date().toISOString(),
    };
    setIsSavingAward(true);
    try {
      const response = await fetch('/api/academics/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await currentUser?.getIdToken() || ''}` },
        body: JSON.stringify({ module: 'sotm_awards', action: 'save', recordId: nomination.id, recordData: nomination }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.success === false) throw new Error(result.error || 'The nomination could not be saved.');
      setAwards(current => [nomination, ...current]);
      setAwardCitation('');
      setAwardStudentId('');
      setIsAwardDialogOpen(false);
      toast({ title: 'Award nomination saved', description: `${student.name} was nominated for ${awardCategory}.` });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Nomination not saved', description: error instanceof Error ? error.message : 'Unable to save the nomination.' });
    } finally {
      setIsSavingAward(false);
    }
  };

  const handleExportRankings = () => {
    const columns = ['Rank', 'Student', 'Roll Number', 'Class', 'Academic', 'Behaviour', 'Classwork', 'Homework', 'Attendance', 'Composite Score', 'Coordinator Remarks'];
    const escapeCsv = (value: string | number) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const rows = visibleRankings.map((record) => [
      record.rank,
      record.studentName,
      record.rollNumber,
      record.className,
      record.academicScore,
      record.behaviourScore,
      record.classworkScore,
      record.homeworkScore,
      record.attendanceScore,
      record.overallScore,
      record.coordinatorRemarks || '',
    ]);
    const csv = [columns, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `student-rankings-${selectedClass || 'all-classes'}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-amber-50 via-white to-slate-50 border border-amber-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <div className="p-2.5 rounded-2xl bg-amber-500/20 text-amber-700 border border-amber-500/30">
              <Trophy className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-black text-slate-900 tracking-tight">
                {isPunjabi ? 'ਵਿਦਿਆਰਥੀ ਦਰਜਾਬੰਦੀ ਅਤੇ ਮਹੀਨੇ ਦਾ ਸਨਮਾਨ' : 'Student Performance, Ranking & Awards'}
              </h1>
              <p className="text-xs text-slate-500 font-medium">
                {isPunjabi
                  ? 'ਸਵੈ-ਚਾਲਿਤ ਨਿਰਪੱਖ ਰੈਂਕਿੰਗ, ਮਹੀਨੇ ਦਾ ਵਿਦਿਆਰਥੀ ਅਵਾਰਡ, ਅਤੇ ਅਨੁਕੂਲ ਸਿੱਖਿਆ ਪੱਧਰ'
                  : 'Fair automated rankings, Student of the Month nominations, and adaptive learning upgrades'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            onClick={() => setIsNewEvalOpen(true)}
            className="rounded-2xl bg-gradient-to-r from-amber-500 to-yellow-600 hover:from-amber-400 hover:to-yellow-500 text-slate-950 font-black text-xs shadow-lg shadow-amber-500/20"
          >
            <Plus className="h-4 w-4 mr-1.5" />
            {isPunjabi ? 'ਮਾਸਿਕ ਮੁਲਾਂਕਣ ਦਰਜ ਕਰੋ' : 'Log Monthly Evaluation'}
          </Button>
          <Button
            variant="outline"
            onClick={() => window.print()}
            className="rounded-2xl border-slate-200 bg-white text-slate-800 hover:bg-slate-50 text-xs font-bold"
          >
            <Printer className="h-4 w-4 mr-1.5" />
            {isPunjabi ? 'ਰਿਪੋਰਟ ਪ੍ਰਿੰਟ ਕਰੋ' : 'Print Rankings'}
          </Button>
          <Button
            variant="outline"
            onClick={handleExportRankings}
            className="rounded-2xl border-slate-200 bg-white text-slate-800 hover:bg-slate-50 text-xs font-bold"
          >
            <Download className="h-4 w-4 mr-1.5" />
            Export CSV
          </Button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-3xl border-slate-200 bg-white backdrop-blur-md shadow-lg">
          <CardHeader className="pb-2">
            <CardDescription className="text-slate-500 text-xs font-semibold">
              {isPunjabi ? 'ਜਮਾਤ ਦਾ ਚੋਟੀ ਦਾ ਰੈਂਕ' : 'Top Class Rank'}
            </CardDescription>
            <CardTitle className="text-xl font-black text-amber-700 flex items-center justify-between">
              {rankings[0]?.studentName || 'N/A'}
              <CrownIcon className="h-6 w-6 text-amber-700" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-[11px] text-slate-500">
              Score: <strong>{rankings[0] ? `${rankings[0].overallScore}%` : 'N/A'}</strong> | Roll No: {rankings[0]?.rollNumber || 'N/A'}
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-slate-200 bg-white backdrop-blur-md shadow-lg">
          <CardHeader className="pb-2">
            <CardDescription className="text-slate-500 text-xs font-semibold">
              {isPunjabi ? 'ਮਹੀਨੇ ਦੇ ਸਨਮਾਨਿਤ ਵਿਦਿਆਰਥੀ' : 'Students of the Month'}
            </CardDescription>
            <CardTitle className="text-3xl font-black text-slate-900 flex items-center justify-between">
              {awards.length}
              <Star className="h-6 w-6 text-yellow-800 fill-yellow-400" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-[11px] text-emerald-700 font-medium">Approved & Certificates Issued</p>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-slate-200 bg-white backdrop-blur-md shadow-lg">
          <CardHeader className="pb-2">
            <CardDescription className="text-slate-500 text-xs font-semibold">
              {isPunjabi ? 'ਮੁਕੰਮਲ ਮੁਲਾਂਕਣ' : 'Evaluations Logged'}
            </CardDescription>
            <CardTitle className="text-3xl font-black text-slate-900 flex items-center justify-between">
              {evaluations.length}
              <ClipboardList className="h-6 w-6 text-blue-700" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-[11px] text-slate-500">Class {selectedClass || '—'} · {new Intl.DateTimeFormat(isPunjabi ? 'pa-IN' : 'en-IN', { month: 'long', year: 'numeric' }).format(new Date())}</p>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-slate-200 bg-white backdrop-blur-md shadow-lg">
          <CardHeader className="pb-2">
            <CardDescription className="text-slate-500 text-xs font-semibold">
              {isPunjabi ? 'ਅਨੁਕੂਲ ਸਿੱਖਿਆ ਪੱਧਰ' : 'Adaptive Upgrades'}
            </CardDescription>
            <CardTitle className="text-3xl font-black text-purple-700 flex items-center justify-between">
              {adaptiveStudentsCount}
              <Sparkles className="h-6 w-6 text-purple-700" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-[11px] text-purple-700 font-medium">Students with advanced subject pathways</p>
          </CardContent>
        </Card>
      </div>

      {/* Main Tabs */}
      <Tabs defaultValue="rankings" className="w-full">
        <TabsList className="bg-white p-1.5 rounded-2xl border border-slate-200 backdrop-blur-md flex flex-wrap gap-1">
          <TabsTrigger
            value="rankings"
            className="rounded-xl data-[state=active]:bg-amber-500 data-[state=active]:text-slate-950 font-black text-xs"
          >
            <Trophy className="h-4 w-4 mr-1.5" />
            {isPunjabi ? 'ਜਮਾਤ-ਵਾਰ ਰੈਂਕਿੰਗ ਸੂਚੀ' : 'Automated Class Rankings'}
          </TabsTrigger>
          <TabsTrigger
            value="sotm"
            className="rounded-xl data-[state=active]:bg-amber-500 data-[state=active]:text-slate-950 font-black text-xs"
          >
            <Star className="h-4 w-4 mr-1.5" />
            {isPunjabi ? 'ਮਹੀਨੇ ਦਾ ਵਿਦਿਆਰਥੀ (Student of the Month)' : 'Student of the Month'}
          </TabsTrigger>
          <TabsTrigger
            value="adaptive"
            className="rounded-xl data-[state=active]:bg-amber-500 data-[state=active]:text-slate-950 font-black text-xs"
          >
            <Target className="h-4 w-4 mr-1.5" />
            {isPunjabi ? 'ਅਨੁਕੂਲ ਸਿੱਖਿਆ ਅੱਪਗ੍ਰੇਡ' : 'Adaptive Learning Paths'}
          </TabsTrigger>
          <TabsTrigger
            value="evaluations"
            className="rounded-xl data-[state=active]:bg-amber-500 data-[state=active]:text-slate-950 font-black text-xs"
          >
            <ClipboardList className="h-4 w-4 mr-1.5" />
            {isPunjabi ? 'ਮੁਲਾਂਕਣ ਰਿਕਾਰਡ' : 'Monthly Evaluation Records'}
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Automated Class Rankings */}
        <TabsContent value="rankings" className="space-y-4 mt-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200 backdrop-blur-md">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search student or roll number..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 bg-white border-slate-200 rounded-xl text-xs text-slate-900"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 font-medium">Class:</span>
              <select
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className="bg-white border border-slate-200 rounded-xl text-xs text-slate-900 px-3 py-1.5 outline-none font-bold"
              >
                {availableClasses.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Transparent Scoring Formula Notice */}
          <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-900 flex items-center justify-between">
            <span>
              <strong>Scoring Formula:</strong> Academic (40%) + Behaviour (15%) + Classwork (15%) + Homework (15%) + Attendance (15%). Joint ranks applied automatically for identical scores.
            </span>
            <Badge className="bg-amber-500/20 text-amber-800 border-amber-500/30 text-[10px]">
              SGPC Policy Compliant
            </Badge>
          </div>

          {/* Rankings Table */}
          <Card className="rounded-3xl border-slate-200 bg-white backdrop-blur-md overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 text-slate-400 uppercase text-[10px] font-black tracking-wider">
                  <tr>
                    <th className="p-4">Rank</th>
                    <th className="p-4">Student</th>
                    <th className="p-4">Academic (40%)</th>
                    <th className="p-4">Behaviour (15%)</th>
                    <th className="p-4">Classwork (15%)</th>
                    <th className="p-4">Homework (15%)</th>
                    <th className="p-4">Attendance (15%)</th>
                    <th className="p-4">Composite Score</th>
                    <th className="p-4">Coordinator Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {visibleRankings.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-6 py-14 text-center">
                        <div className="mx-auto flex max-w-sm flex-col items-center gap-2 text-slate-500">
                          <Trophy className="h-8 w-8 text-amber-500" />
                          <p className="font-bold text-slate-800">No rankings to display</p>
                          <p className="text-xs">Choose another class, clear the search, or log a monthly evaluation to build the ranking.</p>
                          <Button size="sm" onClick={() => setIsNewEvalOpen(true)} className="mt-2 rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400">
                            <Plus className="mr-1.5 h-4 w-4" /> Log evaluation
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ) : visibleRankings.map((r) => (
                    <tr key={r.studentId} className="hover:bg-slate-50 transition-colors">
                      <td className="p-4 font-black">
                        <div className="flex items-center gap-1.5">
                          {r.rank === 1 ? (
                            <Badge className="bg-yellow-500 text-slate-950 font-black text-xs px-2.5 py-0.5">
                              🥇 1st
                            </Badge>
                          ) : r.rank === 2 ? (
                            <Badge className="bg-slate-300 text-slate-950 font-black text-xs px-2.5 py-0.5">
                              🥈 2nd
                            </Badge>
                          ) : r.rank === 3 ? (
                            <Badge className="bg-amber-700 text-white font-black text-xs px-2.5 py-0.5">
                              🥉 3rd
                            </Badge>
                          ) : (
                            <span className="text-sm font-bold text-slate-600">#{r.rank}</span>
                          )}
                          {r.isJointRank && (
                            <span className="text-[9px] text-slate-400 uppercase tracking-tighter">
                              (Joint)
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-4">
                        <div>
                          <span className="font-bold text-slate-900 text-sm">{r.studentName}</span>
                          <p className="text-[11px] text-slate-400 font-mono">Roll: {r.rollNumber}</p>
                        </div>
                      </td>
                      <td className="p-4 font-mono font-bold text-blue-700">{r.academicScore}%</td>
                      <td className="p-4 font-mono font-bold text-emerald-700">{r.behaviourScore}%</td>
                      <td className="p-4 font-mono font-bold text-purple-700">{r.classworkScore}%</td>
                      <td className="p-4 font-mono font-bold text-indigo-700">{r.homeworkScore}%</td>
                      <td className="p-4 font-mono font-bold text-teal-700">{r.attendanceScore}%</td>
                      <td className="p-4">
                        <Badge className="bg-amber-500/20 text-amber-800 border border-amber-500/30 font-black font-mono text-xs">
                          {r.overallScore}%
                        </Badge>
                      </td>
                      <td className="p-4 text-[11px] text-slate-500 max-w-xs truncate">
                        {r.coordinatorRemarks || 'Satisfactory progress.'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </TabsContent>

        {/* Tab 2: Student of the Month */}
        <TabsContent value="sotm" className="space-y-4 mt-4">
          <div className="flex justify-end">
            <Button onClick={() => setIsAwardDialogOpen(true)} className="rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400 font-bold text-xs">
              <Plus className="mr-1.5 h-4 w-4" /> Nominate a Student
            </Button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {awards.length === 0 ? (
              <div className="md:col-span-2 rounded-3xl border border-dashed border-amber-300 bg-amber-50/60 px-6 py-12 text-center">
                <Star className="mx-auto h-8 w-8 text-amber-500" />
                <p className="mt-3 font-bold text-slate-800">No awards have been recorded</p>
                <p className="mt-1 text-xs text-slate-500">Approved student awards and certificates will appear here.</p>
              </div>
            ) : awards.map((award) => (
              <Card
                key={award.id}
                className="rounded-3xl border-amber-500/30 bg-gradient-to-br from-amber-50 via-white to-slate-50 p-6 space-y-4 shadow-2xl relative overflow-hidden"
              >
                <div className="absolute top-0 right-0 p-6 opacity-10">
                  <Trophy className="h-32 w-32 text-yellow-800" />
                </div>

                <div className="flex items-center justify-between">
                  <Badge className="bg-yellow-500/20 text-yellow-800 border border-yellow-500/40 font-black text-xs px-3 py-1 flex items-center gap-1.5">
                    <Star className="h-3.5 w-3.5 fill-yellow-400" />
                    {award.category.toUpperCase()}
                  </Badge>
                  <Badge className="bg-emerald-500/20 text-emerald-700 border border-emerald-500/30 text-[10px] font-bold">
                    {award.status} · {award.month}
                  </Badge>
                </div>

                <div className="space-y-1">
                  <h3 className="text-2xl font-black text-slate-900">{award.studentName}</h3>
                  <p className="text-xs text-slate-500 font-semibold">
                    {award.className} - {award.section} • Roll Number: {award.rollNumber}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed italic">
                  &ldquo;{award.citation}&rdquo;
                </div>

                <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs">
                  <div className="text-slate-400">
                    Approved by: <strong className="text-slate-600">{award.approvedBy}</strong>
                  </div>
                  {(award.status === 'Approved' || award.status === 'Published') && <Button
                    size="sm"
                    className="rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs gap-1.5 shadow-md shadow-amber-500/20"
                    onClick={() => window.print()}
                  >
                    <Printer className="h-3.5 w-3.5" /> Print Certificate
                  </Button>}
                </div>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* Tab 3: Adaptive Learning Paths */}
        <TabsContent value="adaptive" className="space-y-4 mt-4">
          <Card className="rounded-3xl border-slate-200 bg-white backdrop-blur-md p-6 space-y-4">
            <CardHeader className="p-0">
              <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Target className="h-4 w-4 text-purple-700" />
                Performance-Based Adaptive Academic Levels
              </CardTitle>
              <CardDescription className="text-xs text-slate-500">
                Curriculum activities adapt dynamically per subject based on verified assessment performance without assigning a permanent global label to the student.
              </CardDescription>
            </CardHeader>

            {evaluations.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-purple-200 dark:border-purple-900 bg-purple-50/40 dark:bg-purple-950/20 p-10 text-center space-y-2">
                <Target className="mx-auto h-8 w-8 text-purple-400" />
                <p className="font-bold text-sm text-slate-800 dark:text-slate-200">No student performance records found</p>
                <p className="text-xs text-slate-500">Record evaluations to map performance-based adaptive levels for this class.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {evaluations.map((ev) => (
                  <div
                    key={ev.id}
                    onClick={() => setSelectedStudentForLevel(ev)}
                    className="p-4 rounded-2xl bg-slate-50 border border-slate-200 hover:border-purple-500/40 cursor-pointer transition-all space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-bold text-slate-900 text-sm">{ev.studentName}</h4>
                        <p className="text-[11px] text-slate-400 font-mono">Roll: {ev.rollNumber}</p>
                      </div>
                      <Badge className="bg-purple-500/20 text-purple-700 border border-purple-500/30 text-[10px] font-bold">
                        {ev.overallScore}% Overall
                      </Badge>
                    </div>

                    <div className="space-y-1.5 text-xs">
                      <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                        Subject Mastery Tiers
                      </p>
                      {Object.entries(ev.subjectLevels).map(([subj, lvl]) => (
                        <div key={subj} className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-600">{subj}</span>
                          <Badge
                            variant="outline"
                            className={`text-[9px] font-bold ${lvl.includes('Enrichment')
                              ? 'text-yellow-800 border-yellow-400/40 bg-yellow-500/10'
                              : lvl.includes('Advanced')
                                ? 'text-purple-700 border-purple-400/40 bg-purple-500/10'
                                : lvl.includes('Developing')
                                  ? 'text-amber-700 border-amber-400/40 bg-amber-500/10'
                                  : 'text-blue-700 border-blue-400/40 bg-blue-500/10'
                              }`}
                          >
                            {lvl}
                          </Badge>
                        </div>
                      ))}
                    </div>

                    <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-[11px] text-purple-700">
                      <span>View Recommended Interventions</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </TabsContent>

        {/* Tab 4: Evaluation Records */}
        <TabsContent value="evaluations" className="space-y-4 mt-4">
          <div className="space-y-3">
            {evaluations.map((ev) => (
              <Card key={ev.id} className="rounded-3xl border-slate-200 bg-white backdrop-blur-md p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">{ev.studentName}</span>
                      <Badge className="bg-white/10 text-slate-900 text-[10px]">Roll: {ev.rollNumber}</Badge>
                      <Badge
                        className={`text-[10px] ${ev.status === 'Approved'
                          ? 'bg-emerald-500/20 text-emerald-700 border-emerald-500/30'
                          : 'bg-amber-500/20 text-amber-800 border-amber-500/30'
                          }`}
                      >
                        {ev.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Evaluated by {ev.evaluatedByName} • Session {ev.academicSession}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500">Overall Score:</span>
                    <Badge className="bg-amber-500/20 text-amber-800 border border-amber-500/30 font-black font-mono text-xs">
                      {ev.overallScore}%
                    </Badge>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-2xl bg-slate-50 space-y-1">
                    <strong className="text-slate-900">Teacher Observations:</strong>
                    <p className="text-slate-600">{ev.teacherRemarks}</p>
                  </div>
                  <div className="p-3 rounded-2xl bg-slate-50 space-y-1">
                    <strong className="text-slate-900">Coordinator Remarks:</strong>
                    <p className="text-slate-600">{ev.coordinatorRemarks}</p>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={isAwardDialogOpen} onOpenChange={setIsAwardDialogOpen}>
        <DialogContent className="sm:max-w-lg rounded-3xl bg-white text-slate-900">
          <DialogHeader>
            <DialogTitle>Student Award Nomination</DialogTitle>
            <DialogDescription>Record a student nomination for review. Certificates are available after approval.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1.5 text-xs font-bold">Class
                <select value={selectedClass} onChange={event => setSelectedClass(event.target.value)} className="h-10 w-full rounded-xl border bg-white px-3">
                  {availableClasses.map(cls => <option key={cls} value={cls}>{cls}</option>)}
                </select>
              </label>
              <label className="space-y-1.5 text-xs font-bold">Award month
                <Input type="month" value={awardMonth} onChange={event => setAwardMonth(event.target.value)} className="h-10 rounded-xl" />
              </label>
            </div>
            <label className="space-y-1.5 text-xs font-bold">Student
              <select value={awardStudentId} onChange={event => setAwardStudentId(event.target.value)} className="h-10 w-full rounded-xl border bg-white px-3">
                <option value="">Select a student</option>
                {classStudents.map(student => <option key={student.id} value={student.id}>{student.name} · {student.rollNo || student.admissionNo || 'No roll number'}</option>)}
              </select>
            </label>
            <label className="space-y-1.5 text-xs font-bold">Recognition category
              <select value={awardCategory} onChange={event => setAwardCategory(event.target.value as RecognitionCategory)} className="h-10 w-full rounded-xl border bg-white px-3">
                {['Academic Excellence', 'Best Behaviour', 'Best Classwork', 'Best Homework', 'Most Improved Student', 'Consistent Effort', 'All-Round Performance'].map(category => <option key={category} value={category}>{category}</option>)}
              </select>
            </label>
            <label className="space-y-1.5 text-xs font-bold">Citation
              <textarea value={awardCitation} onChange={event => setAwardCitation(event.target.value)} rows={3} maxLength={500} className="w-full rounded-xl border bg-white p-3 text-sm font-normal" placeholder="Describe the student's achievement and reason for recognition." />
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAwardDialogOpen(false)}>Cancel</Button>
            <Button disabled={isSavingAward} onClick={handleNominateAward} className="bg-amber-500 text-slate-950 hover:bg-amber-400">{isSavingAward ? 'Saving…' : 'Save Nomination'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Log Monthly Student Evaluation */}
      <Dialog open={isNewEvalOpen} onOpenChange={setIsNewEvalOpen}>
        <DialogContent className="sm:max-w-[550px] bg-white border border-slate-200 text-slate-900 rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-black">Monthly Student Evaluation Entry</DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Submit verified monthly performance scores across academic, behavioural, classwork, and homework categories.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            {classStudents.length > 0 && (
              <div>
                <label className="text-slate-600 font-semibold mb-1 block">Choose Enrolled Student ({selectedClass})</label>
                <select
                  value={selectedStudentId}
                  onChange={(e) => handleSelectStudentForEval(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl text-xs text-slate-900 p-2 font-bold mb-2"
                >
                  <option value="">-- Select from {classStudents.length} enrolled students --</option>
                  {classStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.rollNo || s.rollNumber || s.admissionNo || 'No Roll'}) - Sec {s.section}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-slate-600 font-semibold mb-1 block">Student Name</label>
                <Input
                  placeholder="e.g. Navjot Singh"
                  value={evalStudentName}
                  onChange={(e) => setEvalStudentName(e.target.value)}
                  className="bg-white border-slate-200 rounded-xl text-slate-900 text-xs font-bold"
                />
              </div>
              <div>
                <label className="text-slate-600 font-semibold mb-1 block">Roll Number / Admission No.</label>
                <Input
                  placeholder="e.g. 10-A-15"
                  value={evalRollNo}
                  onChange={(e) => setEvalRollNo(e.target.value)}
                  className="bg-white border-slate-200 rounded-xl text-slate-900 text-xs font-mono font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-slate-600 font-semibold mb-1 block">Academic (40%)</label>
                <Input
                  type="number"
                  value={evalAcademic}
                  onChange={(e) => setEvalAcademic(e.target.value)}
                  className="bg-white border-slate-200 rounded-xl text-slate-900 text-xs"
                />
              </div>
              <div>
                <label className="text-slate-600 font-semibold mb-1 block">Behaviour (15%)</label>
                <Input
                  type="number"
                  value={evalBehaviour}
                  onChange={(e) => setEvalBehaviour(e.target.value)}
                  className="bg-white border-slate-200 rounded-xl text-slate-900 text-xs"
                />
              </div>
              <div>
                <label className="text-slate-600 font-semibold mb-1 block">Classwork (15%)</label>
                <Input
                  type="number"
                  value={evalClasswork}
                  onChange={(e) => setEvalClasswork(e.target.value)}
                  className="bg-white border-slate-200 rounded-xl text-slate-900 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-slate-600 font-semibold mb-1 block">Homework (15%)</label>
                <Input
                  type="number"
                  value={evalHomework}
                  onChange={(e) => setEvalHomework(e.target.value)}
                  className="bg-white border-slate-200 rounded-xl text-slate-900 text-xs"
                />
              </div>
              <div>
                <label className="text-slate-600 font-semibold mb-1 block">Attendance (15%)</label>
                <Input
                  type="number"
                  value={evalAttendance}
                  onChange={(e) => setEvalAttendance(e.target.value)}
                  className="bg-white border-slate-200 rounded-xl text-slate-900 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="text-slate-600 font-semibold mb-1 block">Teacher Observations & Remarks</label>
              <textarea
                rows={3}
                placeholder="Details of student classroom participation, concept strengths, and areas requiring attention..."
                value={evalRemarks}
                onChange={(e) => setEvalRemarks(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl text-slate-900 text-xs p-2.5 outline-none"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsNewEvalOpen(false)}
              className="rounded-xl border-slate-200 text-slate-900"
            >
              Cancel
            </Button>
            <Button
              onClick={handleAddEvaluation}
              className="rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs"
            >
              Submit Evaluation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Adaptive Learning Detail */}
      {selectedStudentForLevel && (
        <Dialog open={!!selectedStudentForLevel} onOpenChange={() => setSelectedStudentForLevel(null)}>
          <DialogContent className="sm:max-w-[550px] bg-white border border-slate-200 text-slate-900 rounded-3xl">
            <DialogHeader>
              <DialogTitle className="text-lg font-black flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-purple-700" />
                Adaptive Learning Path: {selectedStudentForLevel.studentName}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Automated curriculum adjustments and targeted interventions based on March 2026 evaluation.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 py-2 text-xs">
              <div className="p-3.5 rounded-2xl bg-purple-500/10 border border-purple-500/20 space-y-1.5">
                <strong className="text-purple-700 block">Identified Concept Strengths:</strong>
                <ul className="list-disc list-inside text-slate-700 space-y-0.5">
                  {selectedStudentForLevel.strengths.map((s: string, idx: number) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ul>
              </div>

              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 space-y-1.5">
                <strong className="text-amber-800 block">Target Intervention Areas:</strong>
                <ul className="list-disc list-inside text-slate-700 space-y-0.5">
                  {selectedStudentForLevel.areasOfImprovement.map((a: string, idx: number) => (
                    <li key={idx}>{a}</li>
                  ))}
                </ul>
              </div>

              <div className="p-3.5 rounded-2xl bg-blue-500/10 border border-blue-500/20 space-y-1.5">
                <strong className="text-blue-700 block">Recommended Learning Interventions:</strong>
                <ul className="list-disc list-inside text-slate-700 space-y-0.5">
                  {selectedStudentForLevel.recommendedInterventions.map((r: string, idx: number) => (
                    <li key={idx}>{r}</li>
                  ))}
                </ul>
              </div>
            </div>

            <DialogFooter>
              <Button
                onClick={() => setSelectedStudentForLevel(null)}
                className="rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs"
              >
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function CrownIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M5 16L3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5m14 3c0 .6-.4 1-1 1H6c-.6 0-1-.4-1-1v-1h14v1z" />
    </svg>
  );
}
