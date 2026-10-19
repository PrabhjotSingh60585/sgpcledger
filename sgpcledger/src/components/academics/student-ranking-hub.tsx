'use client';

import React, { useState, useMemo } from 'react';
import { useLanguage } from '@/context/language-context';
import { useData } from '@/context/data-context';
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

// Initial Mock Evaluations
const INITIAL_EVALUATIONS: StudentMonthlyEvaluation[] = [
  {
    id: 'eval-1',
    studentId: 'std-101',
    studentName: 'Simranjeet Kaur',
    rollNumber: '10-A-01',
    classId: 'cls-10',
    className: 'Class 10th',
    section: 'A',
    branchId: 'main',
    month: '2026-03',
    academicSession: '2026-2027',
    academicScore: 96,
    behaviourScore: 98,
    classworkScore: 95,
    homeworkScore: 97,
    attendanceScore: 100,
    overallScore: 97.2,
    subjectLevels: {
      'Punjabi Literature': 'Level 5 — Enrichment',
      'Sikh History & Heritage': 'Level 5 — Enrichment',
      'General Science': 'Level 4 — Advanced',
      Mathematics: 'Level 4 — Advanced',
    },
    teacherRemarks: 'Exceptional dedication to academic excellence and moral leadership.',
    coordinatorRemarks: 'Strong candidate for All-Round Student of the Month.',
    strengths: ['Analytical writing', 'Peer mentoring', 'Impeccable discipline'],
    areasOfImprovement: ['Competitive exam time management'],
    recommendedInterventions: ['Enroll in state science Olympiad challenge kit'],
    nominatedForRecognition: ['Academic Excellence', 'All-Round Performance'],
    status: 'Approved',
    approvedBy: 'Central Principal Office',
    approvedByName: 'Principal S. Balwinder Singh',
    approvalDate: '2026-03-25',
    evaluatedBy: 'emp-101',
    evaluatedByName: 'S. Gurpreet Singh',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'eval-2',
    studentId: 'std-102',
    studentName: 'Harman Singh',
    rollNumber: '10-A-04',
    classId: 'cls-10',
    className: 'Class 10th',
    section: 'A',
    branchId: 'main',
    month: '2026-03',
    academicSession: '2026-2027',
    academicScore: 94,
    behaviourScore: 96,
    classworkScore: 92,
    homeworkScore: 95,
    attendanceScore: 98,
    overallScore: 95.0,
    subjectLevels: {
      'Punjabi Literature': 'Level 4 — Advanced',
      'Sikh History & Heritage': 'Level 5 — Enrichment',
      'General Science': 'Level 3 — Proficient',
      Mathematics: 'Level 4 — Advanced',
    },
    teacherRemarks: 'Consistently submits high-quality notebook work and actively participates in classroom discussions.',
    coordinatorRemarks: 'Recommended for Best Homework award.',
    strengths: ['Conceptual clarity in History', 'Neat homework presentation'],
    areasOfImprovement: ['Science practical diagram labeling'],
    recommendedInterventions: ['Assign Level 4 application problem sets'],
    nominatedForRecognition: ['Best Homework', 'Consistent Effort'],
    status: 'Approved',
    approvedBy: 'Central Principal Office',
    approvedByName: 'Principal S. Balwinder Singh',
    approvalDate: '2026-03-25',
    evaluatedBy: 'emp-101',
    evaluatedByName: 'S. Gurpreet Singh',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'eval-3',
    studentId: 'std-103',
    studentName: 'Gurleen Kaur',
    rollNumber: '10-A-09',
    classId: 'cls-10',
    className: 'Class 10th',
    section: 'A',
    branchId: 'main',
    month: '2026-03',
    academicSession: '2026-2027',
    academicScore: 78,
    behaviourScore: 95,
    classworkScore: 84,
    homeworkScore: 82,
    attendanceScore: 96,
    overallScore: 87.0,
    subjectLevels: {
      'Punjabi Literature': 'Level 3 — Proficient',
      'Sikh History & Heritage': 'Level 3 — Proficient',
      'General Science': 'Level 2 — Developing',
      Mathematics: 'Level 2 — Developing',
    },
    teacherRemarks: 'Showing steady progress in mathematics; improved from 65% to 78% this month.',
    coordinatorRemarks: 'Prime candidate for Most Improved Student recognition.',
    strengths: ['Sincere effort', 'Punctuality', 'Respectful deportment'],
    areasOfImprovement: ['Algebraic equations', 'Newtonian mechanics formulas'],
    recommendedInterventions: ['Targeted Level 2 remedial practice worksheets and step-by-step videos'],
    nominatedForRecognition: ['Most Improved Student'],
    status: 'Approved',
    approvedBy: 'Central Principal Office',
    approvedByName: 'Principal S. Balwinder Singh',
    approvalDate: '2026-03-25',
    evaluatedBy: 'emp-101',
    evaluatedByName: 'S. Gurpreet Singh',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

// Initial Approved Awards
const INITIAL_AWARDS: StudentOfTheMonthAward[] = [
  {
    id: 'award-1',
    studentId: 'std-101',
    studentName: 'Simranjeet Kaur',
    rollNumber: '10-A-01',
    className: 'Class 10th',
    section: 'A',
    branchId: 'main',
    month: '2026-03',
    academicSession: '2026-2027',
    category: 'All-Round Performance',
    citation: 'For maintaining exemplary academic rigor (97.2% composite score) and demonstrating humble, values-based community leadership across all school activities.',
    nominationScore: 97.2,
    status: 'Published',
    approvedBy: 'Academic Council SGPC',
    approvedDate: '2026-03-26',
    certificateGenerated: true,
    certificateUrl: '#',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'award-2',
    studentId: 'std-103',
    studentName: 'Gurleen Kaur',
    rollNumber: '10-A-09',
    className: 'Class 10th',
    section: 'A',
    branchId: 'main',
    month: '2026-03',
    academicSession: '2026-2027',
    category: 'Most Improved Student',
    citation: 'For demonstrating extraordinary determination, advancing two learning levels in mathematics and raising academic performance by over 13% within a single evaluation cycle.',
    nominationScore: 87.0,
    status: 'Published',
    approvedBy: 'Academic Council SGPC',
    approvedDate: '2026-03-26',
    certificateGenerated: true,
    certificateUrl: '#',
    createdAt: new Date().toISOString(),
  },
];

export function StudentRankingHub() {
  const { isPunjabi } = useLanguage();
  const { currentUserProfile } = useData();

  const [evaluations, setEvaluations] = useState<StudentMonthlyEvaluation[]>(INITIAL_EVALUATIONS);
  const [awards, setAwards] = useState<StudentOfTheMonthAward[]>(INITIAL_AWARDS);
  const [selectedClass, setSelectedClass] = useState<string>('Class 10th');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Dialog State
  const [isNewEvalOpen, setIsNewEvalOpen] = useState(false);
  const [selectedStudentForLevel, setSelectedStudentForLevel] = useState<StudentMonthlyEvaluation | null>(null);

  // New Eval Form
  const [evalStudentName, setEvalStudentName] = useState('');
  const [evalRollNo, setEvalRollNo] = useState('');
  const [evalAcademic, setEvalAcademic] = useState('85');
  const [evalBehaviour, setEvalBehaviour] = useState('90');
  const [evalClasswork, setEvalClasswork] = useState('88');
  const [evalHomework, setEvalHomework] = useState('87');
  const [evalAttendance, setEvalAttendance] = useState('95');
  const [evalRemarks, setEvalRemarks] = useState('');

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

  const handleAddEvaluation = () => {
    if (!evalStudentName.trim()) return;
    const a = Number(evalAcademic) || 0;
    const b = Number(evalBehaviour) || 0;
    const c = Number(evalClasswork) || 0;
    const h = Number(evalHomework) || 0;
    const att = Number(evalAttendance) || 0;
    const overall = Number((a * 0.4 + b * 0.15 + c * 0.15 + h * 0.15 + att * 0.15).toFixed(1));

    const newEval: StudentMonthlyEvaluation = {
      id: `eval-${Date.now()}`,
      studentId: `std-${Date.now()}`,
      studentName: evalStudentName,
      rollNumber: evalRollNo || '10-A-12',
      classId: 'cls-10',
      className: selectedClass,
      section: 'A',
      branchId: currentUserProfile?.branchId || 'main',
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
    setIsNewEvalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-amber-950/60 via-yellow-950/40 to-slate-900 border border-amber-500/20 backdrop-blur-xl shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <div className="p-2.5 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
              <Trophy className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-black text-white tracking-tight">
                {isPunjabi ? 'ਵਿਦਿਆਰਥੀ ਦਰਜਾਬੰਦੀ ਅਤੇ ਮਹੀਨੇ ਦਾ ਸਨਮਾਨ' : 'Student Performance, Ranking & Awards'}
              </h1>
              <p className="text-xs text-white/60 font-medium">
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
            className="rounded-2xl border-white/10 text-white hover:bg-white/10 text-xs font-bold"
          >
            <Printer className="h-4 w-4 mr-1.5" />
            {isPunjabi ? 'ਰਿਪੋਰਟ ਪ੍ਰਿੰਟ ਕਰੋ' : 'Print Rankings'}
          </Button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-3xl border-white/10 bg-slate-900/60 backdrop-blur-md shadow-lg">
          <CardHeader className="pb-2">
            <CardDescription className="text-white/60 text-xs font-semibold">
              {isPunjabi ? 'ਜਮਾਤ ਦਾ ਚੋਟੀ ਦਾ ਰੈਂਕ' : 'Top Class Rank'}
            </CardDescription>
            <CardTitle className="text-xl font-black text-amber-400 flex items-center justify-between">
              {rankings[0]?.studentName || 'N/A'}
              <CrownIcon className="h-6 w-6 text-amber-400" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-[11px] text-white/50">
              Score: <strong>{rankings[0]?.overallScore}%</strong> • Roll No: {rankings[0]?.rollNumber}
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-white/10 bg-slate-900/60 backdrop-blur-md shadow-lg">
          <CardHeader className="pb-2">
            <CardDescription className="text-white/60 text-xs font-semibold">
              {isPunjabi ? 'ਮਹੀਨੇ ਦੇ ਸਨਮਾਨਿਤ ਵਿਦਿਆਰਥੀ' : 'Students of the Month'}
            </CardDescription>
            <CardTitle className="text-3xl font-black text-white flex items-center justify-between">
              {awards.length}
              <Star className="h-6 w-6 text-yellow-400 fill-yellow-400" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-[11px] text-emerald-400 font-medium">Approved & Certificates Issued</p>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-white/10 bg-slate-900/60 backdrop-blur-md shadow-lg">
          <CardHeader className="pb-2">
            <CardDescription className="text-white/60 text-xs font-semibold">
              {isPunjabi ? 'ਮੁਕੰਮਲ ਮੁਲਾਂਕਣ' : 'Evaluations Logged'}
            </CardDescription>
            <CardTitle className="text-3xl font-black text-white flex items-center justify-between">
              {evaluations.length}
              <ClipboardList className="h-6 w-6 text-blue-400" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-[11px] text-white/50">Class 10th - March 2026</p>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-white/10 bg-slate-900/60 backdrop-blur-md shadow-lg">
          <CardHeader className="pb-2">
            <CardDescription className="text-white/60 text-xs font-semibold">
              {isPunjabi ? 'ਅਨੁਕੂਲ ਸਿੱਖਿਆ ਪੱਧਰ' : 'Adaptive Upgrades'}
            </CardDescription>
            <CardTitle className="text-3xl font-black text-purple-400 flex items-center justify-between">
              Level 4 - 5
              <Sparkles className="h-6 w-6 text-purple-400" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-[11px] text-purple-300 font-medium">Enriched exercise pathways active</p>
          </CardContent>
        </Card>
      </div>

      {/* Main Tabs */}
      <Tabs defaultValue="rankings" className="w-full">
        <TabsList className="bg-slate-900/60 p-1.5 rounded-2xl border border-white/10 backdrop-blur-md flex flex-wrap gap-1">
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
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-900/40 border border-white/10 backdrop-blur-md">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-white/40" />
              <Input
                placeholder="Search student or roll number..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 bg-slate-800/60 border-white/10 rounded-xl text-xs text-white"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-white/50 font-medium">Class:</span>
              <select
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className="bg-slate-800/80 border border-white/10 rounded-xl text-xs text-white px-3 py-1.5 outline-none font-bold"
              >
                <option value="Class 10th">Class 10th - Section A</option>
                <option value="Class 9th">Class 9th - Section A</option>
                <option value="Class 8th">Class 8th - Section A</option>
              </select>
            </div>
          </div>

          {/* Transparent Scoring Formula Notice */}
          <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-200/90 flex items-center justify-between">
            <span>
              <strong>Scoring Formula:</strong> Academic (40%) + Behaviour (15%) + Classwork (15%) + Homework (15%) + Attendance (15%). Joint ranks applied automatically for identical scores.
            </span>
            <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/30 text-[10px]">
              SGPC Policy Compliant
            </Badge>
          </div>

          {/* Rankings Table */}
          <Card className="rounded-3xl border-white/10 bg-slate-900/60 backdrop-blur-md overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-white/80">
                <thead className="bg-white/5 text-white/40 uppercase text-[10px] font-black tracking-wider">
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
                <tbody className="divide-y divide-white/5">
                  {rankings
                    .filter((r) =>
                      !searchQuery ||
                      r.studentName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                      r.rollNumber.toLowerCase().includes(searchQuery.toLowerCase())
                    )
                    .map((r) => (
                      <tr key={r.studentId} className="hover:bg-white/5 transition-colors">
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
                              <span className="text-sm font-bold text-white/70">#{r.rank}</span>
                            )}
                            {r.isJointRank && (
                              <span className="text-[9px] text-white/40 uppercase tracking-tighter">
                                (Joint)
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-4">
                          <div>
                            <span className="font-bold text-white text-sm">{r.studentName}</span>
                            <p className="text-[11px] text-white/40 font-mono">Roll: {r.rollNumber}</p>
                          </div>
                        </td>
                        <td className="p-4 font-mono font-bold text-blue-300">{r.academicScore}%</td>
                        <td className="p-4 font-mono font-bold text-emerald-300">{r.behaviourScore}%</td>
                        <td className="p-4 font-mono font-bold text-purple-300">{r.classworkScore}%</td>
                        <td className="p-4 font-mono font-bold text-indigo-300">{r.homeworkScore}%</td>
                        <td className="p-4 font-mono font-bold text-teal-300">{r.attendanceScore}%</td>
                        <td className="p-4">
                          <Badge className="bg-amber-500/20 text-amber-300 border border-amber-500/30 font-black font-mono text-xs">
                            {r.overallScore}%
                          </Badge>
                        </td>
                        <td className="p-4 text-[11px] text-white/60 max-w-xs truncate">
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
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {awards.map((award) => (
              <Card
                key={award.id}
                className="rounded-3xl border-amber-500/30 bg-gradient-to-br from-amber-950/40 via-slate-900 to-slate-950 backdrop-blur-md p-6 space-y-4 shadow-2xl relative overflow-hidden"
              >
                <div className="absolute top-0 right-0 p-6 opacity-10">
                  <Trophy className="h-32 w-32 text-yellow-400" />
                </div>

                <div className="flex items-center justify-between">
                  <Badge className="bg-yellow-500/20 text-yellow-300 border border-yellow-500/40 font-black text-xs px-3 py-1 flex items-center gap-1.5">
                    <Star className="h-3.5 w-3.5 fill-yellow-400" />
                    {award.category.toUpperCase()}
                  </Badge>
                  <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold">
                    Official Awardee • {award.month}
                  </Badge>
                </div>

                <div className="space-y-1">
                  <h3 className="text-2xl font-black text-white">{award.studentName}</h3>
                  <p className="text-xs text-white/50 font-semibold">
                    {award.className} - {award.section} • Roll Number: {award.rollNumber}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white/5 border border-white/10 text-xs text-white/80 leading-relaxed italic">
                  &ldquo;{award.citation}&rdquo;
                </div>

                <div className="pt-2 border-t border-white/5 flex items-center justify-between text-xs">
                  <div className="text-white/40">
                    Approved by: <strong className="text-white/70">{award.approvedBy}</strong>
                  </div>
                  <Button
                    size="sm"
                    className="rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs gap-1.5 shadow-md shadow-amber-500/20"
                    onClick={() => window.print()}
                  >
                    <Printer className="h-3.5 w-3.5" /> Print Certificate
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* Tab 3: Adaptive Learning Paths */}
        <TabsContent value="adaptive" className="space-y-4 mt-4">
          <Card className="rounded-3xl border-white/10 bg-slate-900/60 backdrop-blur-md p-6 space-y-4">
            <CardHeader className="p-0">
              <CardTitle className="text-base font-bold text-white flex items-center gap-2">
                <Target className="h-4 w-4 text-purple-400" />
                Performance-Based Adaptive Academic Levels
              </CardTitle>
              <CardDescription className="text-xs text-white/60">
                Curriculum activities adapt dynamically per subject based on verified assessment performance without assigning a permanent global label to the student.
              </CardDescription>
            </CardHeader>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {evaluations.map((ev) => (
                <div
                  key={ev.id}
                  onClick={() => setSelectedStudentForLevel(ev)}
                  className="p-4 rounded-2xl bg-slate-800/40 border border-white/10 hover:border-purple-500/40 cursor-pointer transition-all space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-white text-sm">{ev.studentName}</h4>
                      <p className="text-[11px] text-white/40 font-mono">Roll: {ev.rollNumber}</p>
                    </div>
                    <Badge className="bg-purple-500/20 text-purple-300 border border-purple-500/30 text-[10px] font-bold">
                      {ev.overallScore}% Overall
                    </Badge>
                  </div>

                  <div className="space-y-1.5 text-xs">
                    <p className="text-[10px] uppercase font-bold text-white/40 tracking-wider">
                      Subject Mastery Tiers
                    </p>
                    {Object.entries(ev.subjectLevels).map(([subj, lvl]) => (
                      <div key={subj} className="flex items-center justify-between text-[11px]">
                        <span className="text-white/70">{subj}</span>
                        <Badge
                          variant="outline"
                          className={`text-[9px] font-bold ${
                            lvl.includes('Enrichment')
                              ? 'text-yellow-400 border-yellow-400/40 bg-yellow-500/10'
                              : lvl.includes('Advanced')
                              ? 'text-purple-400 border-purple-400/40 bg-purple-500/10'
                              : lvl.includes('Developing')
                              ? 'text-amber-400 border-amber-400/40 bg-amber-500/10'
                              : 'text-blue-400 border-blue-400/40 bg-blue-500/10'
                          }`}
                        >
                          {lvl}
                        </Badge>
                      </div>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[11px] text-purple-300">
                    <span>View Recommended Interventions</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </TabsContent>

        {/* Tab 4: Evaluation Records */}
        <TabsContent value="evaluations" className="space-y-4 mt-4">
          <div className="space-y-3">
            {evaluations.map((ev) => (
              <Card key={ev.id} className="rounded-3xl border-white/10 bg-slate-900/60 backdrop-blur-md p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-white">{ev.studentName}</span>
                      <Badge className="bg-white/10 text-white text-[10px]">Roll: {ev.rollNumber}</Badge>
                      <Badge
                        className={`text-[10px] ${
                          ev.status === 'Approved'
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                            : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                        }`}
                      >
                        {ev.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-white/50 mt-0.5">
                      Evaluated by {ev.evaluatedByName} • Session {ev.academicSession}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs text-white/60">Overall Score:</span>
                    <Badge className="bg-amber-500/20 text-amber-300 border border-amber-500/30 font-black font-mono text-xs">
                      {ev.overallScore}%
                    </Badge>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-2xl bg-white/5 space-y-1">
                    <strong className="text-white">Teacher Observations:</strong>
                    <p className="text-white/70">{ev.teacherRemarks}</p>
                  </div>
                  <div className="p-3 rounded-2xl bg-white/5 space-y-1">
                    <strong className="text-white">Coordinator Remarks:</strong>
                    <p className="text-white/70">{ev.coordinatorRemarks}</p>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      {/* Dialog: Log Monthly Student Evaluation */}
      <Dialog open={isNewEvalOpen} onOpenChange={setIsNewEvalOpen}>
        <DialogContent className="sm:max-w-[550px] bg-slate-900 border border-white/10 text-white rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-black">Monthly Student Evaluation Entry</DialogTitle>
            <DialogDescription className="text-xs text-white/60">
              Submit verified monthly performance scores across academic, behavioural, classwork, and homework categories.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-white/70 font-semibold mb-1 block">Student Name</label>
                <Input
                  placeholder="e.g. Navjot Singh"
                  value={evalStudentName}
                  onChange={(e) => setEvalStudentName(e.target.value)}
                  className="bg-slate-800/80 border-white/10 rounded-xl text-white text-xs"
                />
              </div>
              <div>
                <label className="text-white/70 font-semibold mb-1 block">Roll Number</label>
                <Input
                  placeholder="e.g. 10-A-15"
                  value={evalRollNo}
                  onChange={(e) => setEvalRollNo(e.target.value)}
                  className="bg-slate-800/80 border-white/10 rounded-xl text-white text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-white/70 font-semibold mb-1 block">Academic (40%)</label>
                <Input
                  type="number"
                  value={evalAcademic}
                  onChange={(e) => setEvalAcademic(e.target.value)}
                  className="bg-slate-800/80 border-white/10 rounded-xl text-white text-xs"
                />
              </div>
              <div>
                <label className="text-white/70 font-semibold mb-1 block">Behaviour (15%)</label>
                <Input
                  type="number"
                  value={evalBehaviour}
                  onChange={(e) => setEvalBehaviour(e.target.value)}
                  className="bg-slate-800/80 border-white/10 rounded-xl text-white text-xs"
                />
              </div>
              <div>
                <label className="text-white/70 font-semibold mb-1 block">Classwork (15%)</label>
                <Input
                  type="number"
                  value={evalClasswork}
                  onChange={(e) => setEvalClasswork(e.target.value)}
                  className="bg-slate-800/80 border-white/10 rounded-xl text-white text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-white/70 font-semibold mb-1 block">Homework (15%)</label>
                <Input
                  type="number"
                  value={evalHomework}
                  onChange={(e) => setEvalHomework(e.target.value)}
                  className="bg-slate-800/80 border-white/10 rounded-xl text-white text-xs"
                />
              </div>
              <div>
                <label className="text-white/70 font-semibold mb-1 block">Attendance (15%)</label>
                <Input
                  type="number"
                  value={evalAttendance}
                  onChange={(e) => setEvalAttendance(e.target.value)}
                  className="bg-slate-800/80 border-white/10 rounded-xl text-white text-xs"
                />
              </div>
            </div>

            <div>
              <label className="text-white/70 font-semibold mb-1 block">Teacher Observations & Remarks</label>
              <textarea
                rows={3}
                placeholder="Details of student classroom participation, concept strengths, and areas requiring attention..."
                value={evalRemarks}
                onChange={(e) => setEvalRemarks(e.target.value)}
                className="w-full bg-slate-800/80 border border-white/10 rounded-xl text-white text-xs p-2.5 outline-none"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsNewEvalOpen(false)}
              className="rounded-xl border-white/10 text-white"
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
          <DialogContent className="sm:max-w-[550px] bg-slate-900 border border-white/10 text-white rounded-3xl">
            <DialogHeader>
              <DialogTitle className="text-lg font-black flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-purple-400" />
                Adaptive Learning Path: {selectedStudentForLevel.studentName}
              </DialogTitle>
              <DialogDescription className="text-xs text-white/60">
                Automated curriculum adjustments and targeted interventions based on March 2026 evaluation.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 py-2 text-xs">
              <div className="p-3.5 rounded-2xl bg-purple-500/10 border border-purple-500/20 space-y-1.5">
                <strong className="text-purple-300 block">Identified Concept Strengths:</strong>
                <ul className="list-disc list-inside text-white/80 space-y-0.5">
                  {selectedStudentForLevel.strengths.map((s: string, idx: number) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ul>
              </div>

              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 space-y-1.5">
                <strong className="text-amber-300 block">Target Intervention Areas:</strong>
                <ul className="list-disc list-inside text-white/80 space-y-0.5">
                  {selectedStudentForLevel.areasOfImprovement.map((a: string, idx: number) => (
                    <li key={idx}>{a}</li>
                  ))}
                </ul>
              </div>

              <div className="p-3.5 rounded-2xl bg-blue-500/10 border border-blue-500/20 space-y-1.5">
                <strong className="text-blue-300 block">Recommended Learning Interventions:</strong>
                <ul className="list-disc list-inside text-white/80 space-y-0.5">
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
