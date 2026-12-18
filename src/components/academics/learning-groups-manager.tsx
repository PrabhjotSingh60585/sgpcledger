'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useLanguage } from '@/context/language-context';
import { useData } from '@/context/data-context';
import { useAuth } from '@/firebase/provider';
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Users,
  GraduationCap,
  Sparkles,
  Calendar,
  Clock,
  Video,
  CheckCircle2,
  AlertCircle,
  Plus,
  ArrowRight,
  Target,
  Layers,
  BookOpen,
  UserCheck,
  Award,
  Loader2,
  Save,
  HelpCircle,
  TrendingUp,
} from 'lucide-react';
import { ClassLearningGroup, LearningGroupTier, RemedialClassSession, Student } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';

interface LearningGroupsManagerProps {
  className: string;
  subjectName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onGroupSelected?: (tier: LearningGroupTier) => void;
}

export function LearningGroupsManager({
  className: targetClass,
  subjectName,
  open,
  onOpenChange,
  onGroupSelected,
}: LearningGroupsManagerProps) {
  const { isPunjabi } = useLanguage();
  const { students, currentBranchId, currentUserProfile, employees } = useData();
  const { toast } = useToast();
  const auth = useAuth();

  const [activeTab, setActiveTab] = useState<'groups' | 'remedial' | 'students'>('groups');
  const [learningGroups, setLearningGroups] = useState<ClassLearningGroup[]>([]);
  const [remedialSessions, setRemedialSessions] = useState<RemedialClassSession[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // New Group Dialog State
  const [isNewGroupOpen, setIsNewGroupOpen] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupTier, setGroupTier] = useState<LearningGroupTier>('Beginner');
  const [groupDesc, setGroupDesc] = useState('');
  const [groupFocus, setGroupFocus] = useState('');
  const [enableRemedialInNewGroup, setEnableRemedialInNewGroup] = useState(true);

  // Remedial Session Schedule Dialog State
  const [isScheduleRemedialOpen, setIsScheduleRemedialOpen] = useState(false);
  const [remedialTopic, setRemedialTopic] = useState('');
  const [remedialDate, setRemedialDate] = useState(new Date().toISOString().split('T')[0]);
  const [remedialStartTime, setRemedialStartTime] = useState('03:15 PM');
  const [remedialEndTime, setRemedialEndTime] = useState('04:00 PM');
  const [remedialRoom, setRemedialRoom] = useState('Room 104 (Zero Period)');
  const [remedialInstructor, setRemedialInstructor] = useState('');
  const [selectedGroupIdForRemedial, setSelectedGroupIdForRemedial] = useState<string>('');
  const [remedialGaps, setRemedialGaps] = useState('');
  const [remedialMeetingLink, setRemedialMeetingLink] = useState('');

  // Class Students List
  const classStudents = useMemo(() => {
    if (!students || students.length === 0) return [];
    return students.filter(s => {
      const sCls = (s.className || s.classId || '').toLowerCase().trim();
      const target = (targetClass || '').toLowerCase().trim();
      return sCls === target || sCls.includes(target) || target.includes(sCls);
    });
  }, [students, targetClass]);

  // Load Groups and Sessions from API
  useEffect(() => {
    let isMounted = true;
    const loadAcademicGroupData = async () => {
      if (!open) return;
      setIsLoading(true);
      try {
        const branchParam = currentBranchId ? `&branchId=${currentBranchId}` : '';
        const [groupsRes, remedialRes] = await Promise.all([
          fetch(`/api/academics/records?module=learning_groups${branchParam}`),
          fetch(`/api/academics/records?module=remedial_classes${branchParam}`),
        ]);

        if (groupsRes.ok) {
          const gData = await groupsRes.json();
          if (isMounted && Array.isArray(gData.records)) {
            const classGroups = gData.records.filter(
              (g: ClassLearningGroup) => !g.className || g.className.toLowerCase() === targetClass.toLowerCase()
            );
            if (classGroups.length > 0) {
              setLearningGroups(classGroups);
            } else {
              // Seed 3 standard tiers if none exist yet
              seedDefaultGroups();
            }
          }
        } else {
          seedDefaultGroups();
        }

        if (remedialRes.ok) {
          const rData = await remedialRes.json();
          if (isMounted && Array.isArray(rData.records)) {
            const filtered = rData.records.filter(
              (r: RemedialClassSession) => !r.className || r.className.toLowerCase() === targetClass.toLowerCase()
            );
            setRemedialSessions(filtered);
          }
        }
      } catch (err) {
        console.warn('Error loading learning groups:', err);
        seedDefaultGroups();
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    loadAcademicGroupData();
    return () => { isMounted = false; };
  }, [open, targetClass, currentBranchId]);

  const seedDefaultGroups = () => {
    const studentCount = classStudents.length;
    // Partition students initial suggestion:
    const beginnerIds = classStudents.slice(0, Math.max(1, Math.floor(studentCount * 0.3))).map(s => s.id);
    const intermediateIds = classStudents.slice(Math.max(1, Math.floor(studentCount * 0.3)), Math.floor(studentCount * 0.75)).map(s => s.id);
    const advancedIds = classStudents.slice(Math.floor(studentCount * 0.75)).map(s => s.id);

    const defaults: ClassLearningGroup[] = [
      {
        id: `group-beginner-${targetClass.replace(/\s+/g, '-').toLowerCase()}`,
        branchId: currentBranchId || 'main_branch',
        className: targetClass,
        subjectName,
        name: 'Foundation Builders (Beginner)',
        tier: 'Beginner',
        color: 'emerald',
        teacherName: currentUserProfile?.name || 'Class Mentor',
        studentIds: beginnerIds,
        studentCount: beginnerIds.length,
        description: 'Scholars requiring foundational concept reinforcement, step-by-step guidance, and remedial classes.',
        focusConcepts: ['Core Formulae & Terms', 'Step-by-step Numericals', 'Basic Reading & Comprehension'],
        recommendedDifficulty: 'Foundation',
        remedialEnabled: true,
        remedialSchedule: {
          days: ['Monday', 'Wednesday'],
          timeSlot: '03:15 PM - 04:00 PM',
          room: 'Remedial Resource Rm 101',
          teacherName: currentUserProfile?.name || 'Special Support Faculty',
        },
        createdAt: new Date().toISOString(),
      },
      {
        id: `group-intermediate-${targetClass.replace(/\s+/g, '-').toLowerCase()}`,
        branchId: currentBranchId || 'main_branch',
        className: targetClass,
        subjectName,
        name: 'Curriculum Achievers (Intermediate)',
        tier: 'Intermediate',
        color: 'sky',
        teacherName: currentUserProfile?.name || 'Subject Educator',
        studentIds: intermediateIds,
        studentCount: intermediateIds.length,
        description: 'Scholars progressing on-grade across standard textbook chapters, textbook exercises, and regular assessments.',
        focusConcepts: ['Prescribed Board Syllabus', 'Textbook Long & Short Q&A', 'Chapter-end Exercises'],
        recommendedDifficulty: 'Standard',
        remedialEnabled: false,
        createdAt: new Date().toISOString(),
      },
      {
        id: `group-advanced-${targetClass.replace(/\s+/g, '-').toLowerCase()}`,
        branchId: currentBranchId || 'main_branch',
        className: targetClass,
        subjectName,
        name: 'Enrichment & Olympiad Scholars (Advanced)',
        tier: 'Advanced',
        color: 'purple',
        teacherName: currentUserProfile?.name || 'Academic Lead',
        studentIds: advancedIds,
        studentCount: advancedIds.length,
        description: 'High-achieving scholars working on Higher Order Thinking Skills (HOTS), multi-step problem solving, and Olympiad competition challenges.',
        focusConcepts: ['HOTS Analytical Synthesis', 'Cross-Chapter Applied Problems', 'Olympiad & NTSE Preparations'],
        recommendedDifficulty: 'Advanced',
        remedialEnabled: false,
        createdAt: new Date().toISOString(),
      },
    ];

    setLearningGroups(defaults);
  };

  // Save Group Data to Database
  const persistLearningGroups = async (updatedGroups: ClassLearningGroup[]) => {
    setIsSaving(true);
    try {
      const token = await auth?.currentUser?.getIdToken();
      if (!token) throw new Error('Authentication required');

      for (const group of updatedGroups) {
        await fetch('/api/academics/records', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            module: 'learning_groups',
            action: 'save',
            recordId: group.id,
            recordData: {
              ...group,
              className: targetClass,
              subjectName,
              branchId: currentBranchId || 'main_branch',
              studentCount: group.studentIds.length,
              updatedAt: new Date().toISOString(),
            },
          }),
        });
      }
      setLearningGroups(updatedGroups);
      toast({
        title: 'Learning Groups Saved',
        description: `Updated groups and student allocations for ${targetClass}.`,
      });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Failed to Save Groups',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not save to database.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Move Student Between Tiers
  const handleAssignStudentToTier = (studentId: string, newTier: LearningGroupTier) => {
    const updated = learningGroups.map(group => {
      const isTargetTier = group.tier === newTier;
      const filtered = group.studentIds.filter(id => id !== studentId);
      if (isTargetTier) {
        return {
          ...group,
          studentIds: [...filtered, studentId],
          studentCount: filtered.length + 1,
        };
      }
      return {
        ...group,
        studentIds: filtered,
        studentCount: filtered.length,
      };
    });

    persistLearningGroups(updated);
  };

  // Create New Custom Group
  const handleCreateGroup = () => {
    if (!groupName.trim()) return;

    const newGroup: ClassLearningGroup = {
      id: `group-${Date.now()}`,
      branchId: currentBranchId || 'main_branch',
      className: targetClass,
      subjectName,
      name: groupName.trim(),
      tier: groupTier,
      color: groupTier === 'Beginner' ? 'emerald' : groupTier === 'Intermediate' ? 'sky' : 'purple',
      description: groupDesc.trim() || `${groupTier} level cohort for targeted instruction.`,
      focusConcepts: groupFocus.split(',').map(s => s.trim()).filter(Boolean),
      recommendedDifficulty: groupTier === 'Beginner' ? 'Foundation' : groupTier === 'Intermediate' ? 'Standard' : 'Advanced',
      remedialEnabled: enableRemedialInNewGroup,
      studentIds: [],
      studentCount: 0,
      createdAt: new Date().toISOString(),
    };

    const next = [...learningGroups, newGroup];
    persistLearningGroups(next);
    setIsNewGroupOpen(false);
    setGroupName('');
    setGroupDesc('');
    setGroupFocus('');
  };

  // Schedule Remedial Class Session
  const handleScheduleRemedialSession = async () => {
    if (!remedialTopic.trim()) {
      toast({ variant: 'destructive', title: 'Missing Topic', description: 'Enter the remedial topic or concept gap.' });
      return;
    }

    const targetGroup = learningGroups.find(g => g.id === selectedGroupIdForRemedial) || learningGroups.find(g => g.tier === 'Beginner') || learningGroups[0];
    if (!targetGroup) return;

    const newSession: RemedialClassSession = {
      id: `remedial-${Date.now()}`,
      branchId: currentBranchId || 'main_branch',
      className: targetClass,
      subjectName,
      groupId: targetGroup.id,
      groupName: targetGroup.name,
      groupTier: targetGroup.tier,
      topic: remedialTopic.trim(),
      date: remedialDate,
      startTime: remedialStartTime,
      endTime: remedialEndTime,
      roomOrMode: remedialRoom.trim() || 'Remedial Classroom 102',
      instructorName: remedialInstructor.trim() || currentUserProfile?.name || 'Remedial Specialist Teacher',
      learningGapsAddressed: remedialGaps.split(',').map(s => s.trim()).filter(Boolean),
      status: 'Scheduled',
      attendanceStudentIds: [...targetGroup.studentIds],
      meetingLink: remedialMeetingLink.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    try {
      const token = await auth?.currentUser?.getIdToken();
      if (token) {
        await fetch('/api/academics/records', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            module: 'remedial_classes',
            action: 'save',
            recordId: newSession.id,
            recordData: newSession,
          }),
        });
      }

      setRemedialSessions(prev => [newSession, ...prev]);
      toast({
        title: 'Remedial Class Scheduled',
        description: `Session on "${newSession.topic}" scheduled for ${targetGroup.name} on ${newSession.date}.`,
      });
      setIsScheduleRemedialOpen(false);
      setRemedialTopic('');
      setRemedialGaps('');
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Failed to Schedule Session',
        description: (err instanceof Error ? err.message : String(err)) || 'Network error.',
      });
    }
  };

  // Mark Remedial Class as Completed
  const handleUpdateSessionStatus = async (sessionId: string, newStatus: 'Live' | 'Completed' | 'Cancelled') => {
    const updated = remedialSessions.map(s => s.id === sessionId ? { ...s, status: newStatus } : s);
    setRemedialSessions(updated);

    try {
      const token = await auth?.currentUser?.getIdToken();
      const targetSession = updated.find(s => s.id === sessionId);
      if (token && targetSession) {
        await fetch('/api/academics/records', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            module: 'remedial_classes',
            action: 'save',
            recordId: targetSession.id,
            recordData: targetSession,
          }),
        });
        toast({
          title: `Remedial Class ${newStatus}`,
          description: `Updated status for ${targetSession.topic}.`,
        });
      }
    } catch (err: unknown) {
      console.warn('Could not update status:', err);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto rounded-3xl p-6 sm:p-8">
        <DialogHeader className="border-b border-slate-100 pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Badge className="bg-indigo-600 text-white font-bold text-xs px-2.5 py-0.5">
                  {targetClass} • {subjectName}
                </Badge>
                <Badge variant="outline" className="text-xs font-semibold text-emerald-700 bg-emerald-50 border-emerald-200">
                  <Target className="h-3 w-3 mr-1" /> Multi-Tier Ability Grouping
                </Badge>
              </div>
              <DialogTitle className="text-xl sm:text-2xl font-black text-slate-900 flex items-center gap-2">
                <Users className="h-6 w-6 text-indigo-600" />
                Class Learning Groups &amp; Remedial Hub
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500 mt-1">
                Organize scholars into Beginner, Intermediate, and Advanced tiers. Schedule targeted remedial classes and tailor chapter difficulty to eliminate learning gaps.
              </DialogDescription>
            </div>

            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setIsScheduleRemedialOpen(true)}
                className="rounded-xl border-amber-300 text-amber-700 bg-amber-50 hover:bg-amber-100 font-bold text-xs gap-1.5"
              >
                <Calendar className="h-3.5 w-3.5 text-amber-600" />
                <span>Schedule Remedial Class</span>
              </Button>

              <Button
                size="sm"
                onClick={() => setIsNewGroupOpen(true)}
                className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs gap-1.5"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Group</span>
              </Button>
            </div>
          </div>
        </DialogHeader>

        {/* Navigation Tabs */}
        <Tabs value={activeTab} onValueChange={(val) => setActiveTab(val as any)} className="w-full mt-4 space-y-6">
          <TabsList className="bg-slate-100 p-1 rounded-2xl w-full sm:w-auto grid grid-cols-3">
            <TabsTrigger value="groups" className="rounded-xl font-bold text-xs data-[state=active]:bg-white data-[state=active]:text-indigo-600">
              <Layers className="h-3.5 w-3.5 mr-1.5" /> Learning Tiers ({learningGroups.length})
            </TabsTrigger>
            <TabsTrigger value="remedial" className="rounded-xl font-bold text-xs data-[state=active]:bg-white data-[state=active]:text-amber-600">
              <Clock className="h-3.5 w-3.5 mr-1.5" /> Remedial Sessions ({remedialSessions.length})
            </TabsTrigger>
            <TabsTrigger value="students" className="rounded-xl font-bold text-xs data-[state=active]:bg-white data-[state=active]:text-emerald-600">
              <GraduationCap className="h-3.5 w-3.5 mr-1.5" /> Student Allocation ({classStudents.length})
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: LEARNING TIERS OVERVIEW */}
          <TabsContent value="groups" className="m-0 space-y-6 focus-visible:ring-0">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {learningGroups.map((group) => {
                const isBeginner = group.tier === 'Beginner';
                const isAdvanced = group.tier === 'Advanced';
                const count = group.studentIds.length;

                return (
                  <Card
                    key={group.id}
                    className={`rounded-3xl border shadow-sm p-5 space-y-4 relative overflow-hidden transition-all hover:shadow-md ${
                      isBeginner
                        ? 'border-emerald-200 bg-emerald-50/30 dark:bg-emerald-950/20'
                        : isAdvanced
                        ? 'border-purple-200 bg-purple-50/30 dark:bg-purple-950/20'
                        : 'border-sky-200 bg-sky-50/30 dark:bg-sky-950/20'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <Badge
                        className={`font-black text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded-lg ${
                          isBeginner
                            ? 'bg-emerald-600 text-white'
                            : isAdvanced
                            ? 'bg-purple-600 text-white'
                            : 'bg-sky-600 text-white'
                        }`}
                      >
                        {group.tier} Tier
                      </Badge>
                      <span className="text-xs font-mono font-bold text-slate-500">
                        {count} Scholars
                      </span>
                    </div>

                    <div>
                      <h4 className="text-base font-black text-slate-900 tracking-tight">
                        {group.name}
                      </h4>
                      <p className="text-xs text-slate-600 mt-1 line-clamp-2 leading-relaxed">
                        {group.description}
                      </p>
                    </div>

                    {/* Difficulty & Remedial Settings */}
                    <div className="pt-3 border-t border-slate-200/60 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500 font-semibold">Recommended Difficulty:</span>
                        <Badge variant="outline" className="font-bold text-[10px] border-slate-300">
                          {group.recommendedDifficulty}
                        </Badge>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-slate-500 font-semibold">Remedial Class Support:</span>
                        {group.remedialEnabled ? (
                          <Badge className="bg-amber-100 text-amber-800 border-amber-300 font-bold text-[10px]">
                            <CheckCircle2 className="h-3 w-3 mr-1 text-amber-600" /> Enabled
                          </Badge>
                        ) : (
                          <span className="text-slate-400 font-medium">Standard Classwork</span>
                        )}
                      </div>

                      {group.focusConcepts && group.focusConcepts.length > 0 && (
                        <div className="space-y-1 pt-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Focus Areas:</span>
                          <div className="flex flex-wrap gap-1">
                            {group.focusConcepts.map((fc, i) => (
                              <span key={i} className="text-[10px] bg-white/80 dark:bg-slate-800 px-2 py-0.5 rounded-md border border-slate-200 font-medium text-slate-700">
                                {fc}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Action Button */}
                    <Button
                      onClick={() => {
                        if (onGroupSelected) onGroupSelected(group.tier);
                        onOpenChange(false);
                        toast({
                          title: `${group.tier} Tier Activated`,
                          description: `Learning Hub difficulty adapted to ${group.recommendedDifficulty} mode.`,
                        });
                      }}
                      className="w-full h-9 rounded-xl bg-white hover:bg-slate-100 text-slate-900 border border-slate-200 shadow-none font-bold text-xs gap-1.5 mt-2"
                    >
                      <span>Filter Learning Hub for this Tier</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Card>
                );
              })}
            </div>
          </TabsContent>

          {/* TAB 2: REMEDIAL SESSIONS HUB */}
          <TabsContent value="remedial" className="m-0 space-y-5 focus-visible:ring-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-amber-50/70 border border-amber-200 p-5 rounded-2xl">
              <div className="space-y-1">
                <h4 className="text-sm font-black text-amber-950 flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-amber-600" />
                  Scheduled Remedial Classes &amp; Doubt Clearing Clinics
                </h4>
                <p className="text-xs text-amber-800/80">
                  Targeted small-group instructional periods designed to reinforce foundational concepts for students in the Beginner and Foundation tiers.
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => setIsScheduleRemedialOpen(true)}
                className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shrink-0"
              >
                <Plus className="h-3.5 w-3.5 mr-1" /> Schedule New Session
              </Button>
            </div>

            {remedialSessions.length > 0 ? (
              <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white shadow-sm">
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow>
                      <TableHead className="text-[10px] font-black uppercase">Date &amp; Timing</TableHead>
                      <TableHead className="text-[10px] font-black uppercase">Remedial Topic &amp; Concept Gap</TableHead>
                      <TableHead className="text-[10px] font-black uppercase">Cohort / Group</TableHead>
                      <TableHead className="text-[10px] font-black uppercase">Room / Mode</TableHead>
                      <TableHead className="text-[10px] font-black uppercase">Instructor</TableHead>
                      <TableHead className="text-[10px] font-black uppercase text-center">Status</TableHead>
                      <TableHead className="text-right text-[10px] font-black uppercase">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {remedialSessions.map((session) => (
                      <TableRow key={session.id} className="hover:bg-slate-50 text-xs font-medium text-slate-800">
                        <TableCell>
                          <div className="font-bold text-slate-900">{session.date}</div>
                          <div className="text-[10px] text-slate-500 font-mono">{session.startTime} - {session.endTime}</div>
                        </TableCell>
                        <TableCell>
                          <div className="font-black text-slate-900">{session.topic}</div>
                          {session.learningGapsAddressed && session.learningGapsAddressed.length > 0 && (
                            <div className="text-[10px] text-amber-700 flex items-center gap-1 mt-0.5">
                              <Target className="h-3 w-3" />
                              <span>Gaps: {session.learningGapsAddressed.join(', ')}</span>
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="font-bold text-[10px] border-emerald-300 bg-emerald-50 text-emerald-800">
                            {session.groupName}
                          </Badge>
                          <div className="text-[10px] text-slate-400 mt-0.5">{session.attendanceStudentIds?.length || 0} enrolled</div>
                        </TableCell>
                        <TableCell>
                          <span className="font-medium">{session.roomOrMode}</span>
                          {session.meetingLink && (
                            <a href={session.meetingLink} target="_blank" rel="noreferrer" className="text-indigo-600 block text-[10px] font-bold hover:underline">
                              Join Virtual Class ↗
                            </a>
                          )}
                        </TableCell>
                        <TableCell>
                          <span className="font-semibold text-slate-700">{session.instructorName}</span>
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            className={`font-black text-[9px] uppercase ${
                              session.status === 'Completed'
                                ? 'bg-emerald-600 text-white'
                                : session.status === 'Live'
                                ? 'bg-rose-500 text-white animate-pulse'
                                : 'bg-amber-500 text-white'
                            }`}
                          >
                            {session.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          {session.status === 'Scheduled' && (
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleUpdateSessionStatus(session.id, 'Live')}
                                className="h-7 text-[10px] font-bold rounded-lg border-slate-300"
                              >
                                Start Live
                              </Button>
                              <Button
                                size="sm"
                                onClick={() => handleUpdateSessionStatus(session.id, 'Completed')}
                                className="h-7 text-[10px] font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
                              >
                                Mark Done
                              </Button>
                            </div>
                          )}
                          {session.status === 'Live' && (
                            <Button
                              size="sm"
                              onClick={() => handleUpdateSessionStatus(session.id, 'Completed')}
                              className="h-7 text-[10px] font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
                            >
                              End &amp; Mark Done
                            </Button>
                          )}
                          {session.status === 'Completed' && (
                            <span className="text-[10px] font-bold text-emerald-600 flex items-center justify-end gap-1">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Evaluated
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <div className="text-center py-12 border-2 border-dashed border-slate-200 rounded-3xl p-6 bg-slate-50/50">
                <Calendar className="h-10 w-10 text-slate-400 mx-auto mb-2" />
                <h4 className="text-sm font-bold text-slate-700">No Remedial Sessions Scheduled Yet</h4>
                <p className="text-xs text-slate-500 max-w-md mx-auto mt-1 mb-4">
                  Schedule targeted remedial sessions for students in the Beginner cohort to overcome concept gaps before terminal examinations.
                </p>
                <Button
                  size="sm"
                  onClick={() => setIsScheduleRemedialOpen(true)}
                  className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs"
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Schedule First Remedial Class
                </Button>
              </div>
            )}
          </TabsContent>

          {/* TAB 3: STUDENT ALLOCATION ROSTER */}
          <TabsContent value="students" className="m-0 space-y-4 focus-visible:ring-0">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Showing all <strong>{classStudents.length}</strong> scholars enrolled in <strong>{targetClass}</strong>. Switch tier directly from the dropdown to reorganize instructional groups.</span>
              {isSaving && <span className="font-bold text-indigo-600 flex items-center gap-1"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving changes...</span>}
            </div>

            <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white shadow-sm">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="text-[10px] font-black uppercase">Adm No</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Student Name</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Roll / Section</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Current Learning Tier</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Remedial Eligibility</TableHead>
                    <TableHead className="text-right text-[10px] font-black uppercase">Reassign Tier</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {classStudents.map((student) => {
                    const currentGroup = learningGroups.find(g => g.studentIds.includes(student.id)) || learningGroups.find(g => g.tier === 'Intermediate') || learningGroups[0];
                    const tier = currentGroup?.tier || 'Intermediate';

                    return (
                      <TableRow key={student.id} className="hover:bg-slate-50 text-xs">
                        <TableCell className="font-mono font-bold text-slate-700">
                          {student.admissionNo || '—'}
                        </TableCell>
                        <TableCell>
                          <div className="font-bold text-slate-900">{student.name}</div>
                          <div className="text-[10px] text-slate-500">S/O {student.fatherName || 'Guardian'}</div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {student.rollNo ? `Roll ${student.rollNo}` : 'Sec A'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge
                            className={`font-black text-[10px] uppercase ${
                              tier === 'Beginner'
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                : tier === 'Advanced'
                                ? 'bg-purple-100 text-purple-800 border-purple-300'
                                : 'bg-sky-100 text-sky-800 border-sky-300'
                            }`}
                          >
                            {tier} ({currentGroup?.name || 'Standard'})
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {tier === 'Beginner' ? (
                            <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200 inline-flex items-center gap-1">
                              <Target className="h-3 w-3" /> Auto-Enrolled in Remedial
                            </span>
                          ) : (
                            <span className="text-slate-400 text-[10px]">Standard Coursework</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <Select
                            value={tier}
                            onValueChange={(newTier) => handleAssignStudentToTier(student.id, newTier as LearningGroupTier)}
                          >
                            <SelectTrigger className="h-8 w-36 rounded-xl text-[11px] font-bold">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl">
                              <SelectItem value="Beginner">🟢 Beginner (Remedial)</SelectItem>
                              <SelectItem value="Intermediate">🔵 Intermediate (Standard)</SelectItem>
                              <SelectItem value="Advanced">🟣 Advanced (Olympiad)</SelectItem>
                            </SelectContent>
                          </Select>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </TabsContent>
        </Tabs>

        {/* DIALOG: CREATE NEW LEARNING GROUP */}
        <Dialog open={isNewGroupOpen} onOpenChange={setIsNewGroupOpen}>
          <DialogContent className="max-w-md rounded-3xl p-6">
            <DialogHeader>
              <DialogTitle className="text-lg font-black flex items-center gap-2 text-indigo-700">
                <Plus className="h-5 w-5" /> Add Class Learning Group
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Create a specialized ability cohort for {targetClass} in {subjectName}.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Group Name *</label>
                <Input
                  placeholder="e.g. Foundation Math Squad / Rapid Achievers"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  className="h-10 rounded-xl"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Ability &amp; Mastery Tier *</label>
                <Select value={groupTier} onValueChange={(val) => setGroupTier(val as LearningGroupTier)}>
                  <SelectTrigger className="h-10 rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="Beginner">Beginner / Foundation (Needs Remediation)</SelectItem>
                    <SelectItem value="Intermediate">Intermediate / On-Grade (Standard Curriculum)</SelectItem>
                    <SelectItem value="Advanced">Advanced / High-Order (Olympiad &amp; HOTS)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Focus Concepts (Comma Separated)</label>
                <Input
                  placeholder="e.g. Decimal division, Equation balancing, Word problems"
                  value={groupFocus}
                  onChange={(e) => setGroupFocus(e.target.value)}
                  className="h-10 rounded-xl"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Cohort Description</label>
                <Input
                  placeholder="e.g. Small group dedicated to core competency reinforcement"
                  value={groupDesc}
                  onChange={(e) => setGroupDesc(e.target.value)}
                  className="h-10 rounded-xl"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="remedialCheck"
                  checked={enableRemedialInNewGroup}
                  onChange={(e) => setEnableRemedialInNewGroup(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                />
                <label htmlFor="remedialCheck" className="font-semibold text-slate-800 cursor-pointer">
                  Enable Remedial Class Sessions for this Group
                </label>
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setIsNewGroupOpen(false)} className="rounded-xl font-bold text-xs">
                Cancel
              </Button>
              <Button onClick={handleCreateGroup} className="rounded-xl bg-indigo-600 hover:bg-indigo-700 font-bold text-xs">
                Create Group
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* DIALOG: SCHEDULE REMEDIAL CLASS */}
        <Dialog open={isScheduleRemedialOpen} onOpenChange={setIsScheduleRemedialOpen}>
          <DialogContent className="max-w-lg rounded-3xl p-6">
            <DialogHeader>
              <DialogTitle className="text-lg font-black flex items-center gap-2 text-amber-700">
                <Calendar className="h-5 w-5" /> Schedule Remedial Class Session
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Setup a focused remedial session for {targetClass} ({subjectName}) to address specific learning gaps.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Target Learning Group *</label>
                <Select value={selectedGroupIdForRemedial || learningGroups[0]?.id} onValueChange={setSelectedGroupIdForRemedial}>
                  <SelectTrigger className="h-10 rounded-xl">
                    <SelectValue placeholder="Select Group" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    {learningGroups.map(g => (
                      <SelectItem key={g.id} value={g.id}>
                        {g.tier === 'Beginner' ? '🟢' : g.tier === 'Advanced' ? '🟣' : '🔵'} {g.name} ({g.studentIds.length} Scholars)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Remedial Focus Topic / Concept Gap *</label>
                <Input
                  placeholder="e.g. Fundamentals of Chemical Formulae &amp; Valency"
                  value={remedialTopic}
                  onChange={(e) => setRemedialTopic(e.target.value)}
                  className="h-10 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Date</label>
                  <Input
                    type="date"
                    value={remedialDate}
                    onChange={(e) => setRemedialDate(e.target.value)}
                    className="h-10 rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Start Time</label>
                  <Input
                    value={remedialStartTime}
                    onChange={(e) => setRemedialStartTime(e.target.value)}
                    className="h-10 rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">End Time</label>
                  <Input
                    value={remedialEndTime}
                    onChange={(e) => setRemedialEndTime(e.target.value)}
                    className="h-10 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Room or Mode</label>
                  <Input
                    placeholder="e.g. Remedial Room 102 / Zero Period"
                    value={remedialRoom}
                    onChange={(e) => setRemedialRoom(e.target.value)}
                    className="h-10 rounded-xl"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Remedial Instructor</label>
                  <Input
                    placeholder="e.g. Jaswinder Kaur / Subject Lead"
                    value={remedialInstructor}
                    onChange={(e) => setRemedialInstructor(e.target.value)}
                    className="h-10 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Specific Learning Gaps Addressed</label>
                <Input
                  placeholder="e.g. Inability to balance coefficients, Confusion in ionic states"
                  value={remedialGaps}
                  onChange={(e) => setRemedialGaps(e.target.value)}
                  className="h-10 rounded-xl"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Optional Virtual Meeting Link (Google Meet / Zoom)</label>
                <Input
                  placeholder="https://meet.google.com/abc-defg-hij"
                  value={remedialMeetingLink}
                  onChange={(e) => setRemedialMeetingLink(e.target.value)}
                  className="h-10 rounded-xl"
                />
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setIsScheduleRemedialOpen(false)} className="rounded-xl font-bold text-xs">
                Cancel
              </Button>
              <Button onClick={handleScheduleRemedialSession} className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs">
                Schedule Remedial Session
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  );
}
