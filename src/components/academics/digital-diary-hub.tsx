'use client';

import * as React from 'react';
import { useState, useEffect, useMemo, useCallback } from 'react';
import { useData } from '@/context/data-context';
import { useAuth } from '@/firebase/provider';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { getOrderedClassList, sortClassesBySequence } from '@/lib/class-order-helper';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Filter,
  Plus,
  Search,
  Sparkles,
  UserCheck,
  FileText,
  AlertCircle,
  Tag,
  Building,
  Palette,
  Layout,
  Trash2,
  Edit2,
  RefreshCw,
  Archive,
} from 'lucide-react';
import { DigitalDiaryEntry } from '@/lib/types';
import { AcademicAppearanceStudio, AcademicThemeConfig, ACADEMIC_THEME_PRESETS } from './theme-design-studio';

export function DigitalDiaryHub() {
  const { currentUser, currentUserProfile, classFees, employees } = useData();
  const { toast } = useToast();
  const auth = useAuth();

  const [entries, setEntries] = useState<DigitalDiaryEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClass, setSelectedClass] = useState('all');
  const [selectedSubject, setSelectedSubject] = useState('all');

  // Dialogs
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isThemeOpen, setIsThemeOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<DigitalDiaryEntry | null>(null);

  // Active theme
  const [activeTheme, setActiveTheme] = useState<AcademicThemeConfig>(ACADEMIC_THEME_PRESETS[1]); // Emerald

  // Form state
  const [newEntry, setNewEntry] = useState<Partial<DigitalDiaryEntry>>({
    class: '10th',
    section: 'A',
    subject: 'Mathematics',
    topicCovered: '',
    homeworkAssigned: '',
    submissionDeadline: new Date(Date.now() + 86400000).toISOString().split('T')[0],
    remarks: '',
    status: 'published',
  });

  const getAuthToken = useCallback(async () => {
    try {
      if (auth?.currentUser) return await auth.currentUser.getIdToken();
    } catch {}
    return '';
  }, [auth]);

  // Load entries from cloud
  const loadEntries = useCallback(async () => {
    setIsLoading(true);
    try {
      const token = await getAuthToken();
      const branchId = currentUserProfile?.branchId;
      const res = await fetch(`/api/academics/records?module=diary&branchId=${branchId || ''}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setEntries(data.records || []);
      }
    } catch (e: unknown) {
      console.warn('Could not load diary entries:', e);
    } finally {
      setIsLoading(false);
    }
  }, [currentUserProfile, getAuthToken]);

  useEffect(() => {
    loadEntries();
  }, [loadEntries]);

  const availableClasses = useMemo(() => {
    const fromFees = (classFees || []).map(c => c.name || c.className || '').filter((c): c is string => Boolean(c));
    const fromEntries = entries.map(e => e.class).filter((c): c is string => Boolean(c));
    return getOrderedClassList(classFees, [...fromFees, ...fromEntries]);
  }, [classFees, entries]);

  // Create entry mutation
  const handleCreateEntry = async () => {
    if (!newEntry.topicCovered || !newEntry.homeworkAssigned) {
      toast({
        variant: 'destructive',
        title: 'Missing Required Fields',
        description: 'Please specify the lesson topic covered and the homework assigned.',
      });
      return;
    }

    try {
      const token = await getAuthToken();
      const entryPayload = {
        branchId: currentUserProfile?.branchId || 'main_branch',
        branchName: currentUserProfile?.branchName || 'SGPC Ledger Institutional Campus',
        class: newEntry.class || '10th',
        section: newEntry.section || 'A',
        subject: newEntry.subject || 'General',
        teacherId: currentUser?.uid || 'staff-curr',
        teacherName: currentUserProfile?.displayName || currentUser?.displayName || 'Faculty Member',
        date: new Date().toISOString().split('T')[0],
        topicCovered: newEntry.topicCovered || '',
        homeworkAssigned: newEntry.homeworkAssigned || '',
        submissionDeadline: newEntry.submissionDeadline,
        status: newEntry.status || 'published',
        remarks: newEntry.remarks || '',
      };

      const res = await fetch('/api/academics/records', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          module: 'diary',
          action: 'save',
          recordData: entryPayload,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to save diary entry');
      }

      const resData = await res.json();
      setEntries(prev => [resData.record, ...prev]);

      toast({
        title: 'Diary Entry Published 🎉',
        description: `Posted for Class ${newEntry.class} (${newEntry.subject}).`,
      });

      setIsAddOpen(false);
      setNewEntry({
        class: '10th',
        section: 'A',
        subject: 'Mathematics',
        topicCovered: '',
        homeworkAssigned: '',
        submissionDeadline: new Date(Date.now() + 86400000).toISOString().split('T')[0],
        remarks: '',
        status: 'published',
      });
    } catch (e: unknown) {
      toast({
        variant: 'destructive',
        title: 'Publish Error',
        description: (e instanceof Error ? e.message : String(e)),
      });
    }
  };

  // Update entry mutation
  const handleUpdateEntry = async () => {
    if (!editingEntry) return;

    try {
      const token = await getAuthToken();
      const res = await fetch('/api/academics/records', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          module: 'diary',
          action: 'save',
          recordId: editingEntry.id,
          recordData: editingEntry,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to update entry');
      }

      setEntries(prev => prev.map(e => (e.id === editingEntry.id ? editingEntry : e)));
      toast({
        title: 'Entry Updated',
        description: 'Changes synchronized to cloud.',
      });
      setIsEditOpen(false);
      setEditingEntry(null);
    } catch (e: unknown) {
      toast({
        variant: 'destructive',
        title: 'Update Error',
        description: (e instanceof Error ? e.message : String(e)),
      });
    }
  };

  // Delete / Archive entry mutation
  const handleDeleteEntry = async (id: string, topic: string) => {
    if (!confirm(`Are you sure you want to remove this homework entry: "${topic}"?`)) {
      return;
    }

    try {
      const token = await getAuthToken();
      const res = await fetch('/api/academics/records', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          module: 'diary',
          action: 'delete',
          recordId: id,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to delete entry');
      }

      setEntries(prev => prev.filter(e => e.id !== id));
      toast({
        title: 'Entry Removed',
        description: 'Homework record removed from the classroom feed.',
      });
    } catch (e: unknown) {
      toast({
        variant: 'destructive',
        title: 'Delete Failed',
        description: (e instanceof Error ? e.message : String(e)),
      });
    }
  };

  // Filtered entries
  const filteredEntries = useMemo(() => {
    return entries.filter(e => {
      const matchesSearch =
        (e.subject || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (e.topicCovered || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (e.homeworkAssigned || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (e.teacherName || '').toLowerCase().includes(searchQuery.toLowerCase());
      const matchesClass = selectedClass === 'all' || e.class === selectedClass;
      const matchesSub = selectedSubject === 'all' || e.subject === selectedSubject;
      return matchesSearch && matchesClass && matchesSub;
    });
  }, [entries, searchQuery, selectedClass, selectedSubject]);

  const uniqueClasses = useMemo(() => {
    const raw = Array.from(new Set(entries.map(e => e.class).filter((c): c is string => Boolean(c))));
    return sortClassesBySequence(raw, classFees);
  }, [entries, classFees]);

  const uniqueSubjects = useMemo(() => {
    return Array.from(new Set(entries.map(e => e.subject).filter((s): s is string => Boolean(s)))).sort();
  }, [entries]);

  return (
    <div
      className="space-y-6"
      style={{
        fontFamily: activeTheme.typography?.fontFamily || 'inherit',
      }}
    >
      {/* Banner */}
      <div
        className="flex flex-col gap-4 rounded-3xl border p-6 md:p-8 shadow-xl text-white relative overflow-hidden md:flex-row md:items-center md:justify-between"
        style={{
          background: activeTheme.headerStyle === 'gradient'
            ? `linear-gradient(135deg, ${activeTheme.primaryColor} 0%, #064e3b 100%)`
            : activeTheme.primaryColor,
          borderColor: `${activeTheme.accentColor}40`,
          borderRadius: activeTheme.borderRadius || '24px',
        }}
      >
        <div className="relative z-10 space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-black uppercase tracking-widest bg-white/10 backdrop-blur border border-white/20">
            <Sparkles className="h-3.5 w-3.5" style={{ color: activeTheme.accentColor }} />
            <span>Digital Classroom Ledger & Syllabus Tracker</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight">
            Digital Diary & Daily Homework
          </h1>
          <p className="text-xs md:text-sm text-white/80 max-w-2xl font-medium">
            Record classroom syllabus progression, assign home tasks with verified deadlines, track student submissions, and preserve historical academic ledgers.
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsThemeOpen(true)}
            className="h-10 rounded-2xl font-bold text-xs gap-1.5 border-white/20 bg-white/10 text-white hover:bg-white/20 backdrop-blur shadow-md"
          >
            <Palette className="h-4 w-4" style={{ color: activeTheme.accentColor }} />
            Theme Studio
          </Button>

          <Button
            size="sm"
            onClick={() => setIsAddOpen(true)}
            className="h-10 rounded-2xl font-black text-xs gap-1.5 shadow-lg bg-white text-slate-950 hover:bg-white/90"
          >
            <Plus className="h-4 w-4 text-emerald-600" />
            New Diary Entry
          </Button>
        </div>
      </div>

      {/* KPI Stats */}
      <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
        <Card className="rounded-2xl border bg-card p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Total Diary Entries</p>
              <h3 className="text-2xl font-black mt-1">{entries.length}</h3>
            </div>
            <div className="rounded-2xl bg-emerald-500/10 p-2.5 text-emerald-500">
              <BookOpen className="h-5 w-5" />
            </div>
          </div>
        </Card>

        <Card className="rounded-2xl border bg-card p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Active Classes</p>
              <h3 className="text-2xl font-black mt-1">{uniqueClasses.length}</h3>
            </div>
            <div className="rounded-2xl bg-blue-500/10 p-2.5 text-blue-500">
              <Building className="h-5 w-5" />
            </div>
          </div>
        </Card>

        <Card className="rounded-2xl border bg-card p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Subjects Monitored</p>
              <h3 className="text-2xl font-black mt-1">{uniqueSubjects.length}</h3>
            </div>
            <div className="rounded-2xl bg-amber-500/10 p-2.5 text-amber-500">
              <Tag className="h-5 w-5" />
            </div>
          </div>
        </Card>

        <Card className="rounded-2xl border bg-card p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Upcoming Deadlines</p>
              <h3 className="text-2xl font-black mt-1 text-emerald-500">
                {entries.filter(e => e.submissionDeadline && new Date(e.submissionDeadline) >= new Date()).length}
              </h3>
            </div>
            <div className="rounded-2xl bg-purple-500/10 p-2.5 text-purple-500">
              <Clock className="h-5 w-5" />
            </div>
          </div>
        </Card>
      </div>

      {/* Filter toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search diary by topic, homework, subject or teacher..."
            className="pl-9 h-10 rounded-xl"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={selectedClass} onValueChange={setSelectedClass}>
            <SelectTrigger className="w-[150px] h-10 rounded-xl">
              <Filter className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
              <SelectValue placeholder="All Classes" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              <SelectItem value="all">All Classes</SelectItem>
              {uniqueClasses.map((c) => (
                <SelectItem key={c} value={c}>Class {c}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={selectedSubject} onValueChange={setSelectedSubject}>
            <SelectTrigger className="w-[160px] h-10 rounded-xl">
              <Tag className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
              <SelectValue placeholder="All Subjects" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              <SelectItem value="all">All Subjects</SelectItem>
              {uniqueSubjects.map((s) => (
                <SelectItem key={s} value={s}>{s}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            variant="outline"
            size="sm"
            onClick={loadEntries}
            className="h-10 w-10 p-0 rounded-xl"
            title="Refresh Feed"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {/* Empty State */}
      {!isLoading && filteredEntries.length === 0 && (
        <Card className="rounded-3xl border-2 border-dashed border-border/80 p-12 text-center shadow-xs">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-500">
            <BookOpen className="h-8 w-8" />
          </div>
          <h3 className="mt-4 text-lg font-bold">No Diary Entries Recorded</h3>
          <p className="mt-1 text-xs text-muted-foreground max-w-md mx-auto">
            There are no homework tasks or daily curriculum records matching this view. Faculty can post the first homework entry using the button below.
          </p>
          <div className="mt-6 flex justify-center">
            <Button
              onClick={() => setIsAddOpen(true)}
              className="gap-2 rounded-xl font-bold text-xs h-10 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Plus className="h-4 w-4" /> Post First Diary Entry
            </Button>
          </div>
        </Card>
      )}

      {/* Entries List */}
      <div className="grid gap-4 md:grid-cols-2">
        {filteredEntries.map((entry) => (
          <Card
            key={entry.id}
            className="rounded-2xl border-2 border-border/70 hover:border-emerald-500/40 transition-all shadow-sm overflow-hidden flex flex-col justify-between"
            style={{ borderRadius: activeTheme.borderRadius || '16px' }}
          >
            <div>
              <div className="p-4 border-b border-border/50 bg-muted/20 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="font-bold text-xs bg-card">
                    Class {entry.class} - Sec {entry.section || 'A'}
                  </Badge>
                  <Badge className="font-bold text-xs bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                    {entry.subject}
                  </Badge>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Calendar className="h-3.5 w-3.5" />
                  <span>{entry.date}</span>
                </div>
              </div>

              <div className="p-5 space-y-3">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Classroom Syllabus Covered:
                  </h4>
                  <p className="text-sm font-semibold text-foreground mt-0.5 leading-relaxed">
                    {entry.topicCovered}
                  </p>
                </div>

                <div className="rounded-xl bg-emerald-500/5 p-3.5 border border-emerald-500/20 space-y-1">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-black uppercase tracking-wider text-emerald-600">
                      Home Assignment / Homework:
                    </h4>
                    {entry.submissionDeadline && (
                      <span className="text-[11px] font-mono text-emerald-700 font-bold">
                        Due: {entry.submissionDeadline}
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                    {entry.homeworkAssigned}
                  </p>
                </div>

                {entry.remarks && (
                  <p className="text-[11px] text-muted-foreground italic">
                    Note: {entry.remarks}
                  </p>
                )}
              </div>
            </div>

            <div className="px-5 py-3 border-t border-border/50 bg-muted/10 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <UserCheck className="h-3.5 w-3.5 text-emerald-500" />
                <span className="font-medium text-foreground">{entry.teacherName}</span>
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    setEditingEntry(entry);
                    setIsEditOpen(true);
                  }}
                  title="Edit Entry"
                >
                  <Edit2 className="h-3.5 w-3.5" />
                </Button>

                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 w-8 p-0 text-muted-foreground hover:text-rose-500"
                  onClick={() => handleDeleteEntry(entry.id, entry.topicCovered)}
                  title="Delete Entry"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* CREATE NEW ENTRY DIALOG */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="max-w-xl rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-emerald-600" />
              <span>Post Digital Diary & Homework</span>
            </DialogTitle>
            <DialogDescription>
              Assign daily lectures, syllabus progress, and home assignments to students.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-2">
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Class *</label>
                <Select
                  value={newEntry.class}
                  onValueChange={(val) => setNewEntry({ ...newEntry, class: val })}
                >
                  <SelectTrigger className="h-10 rounded-xl">
                    <SelectValue placeholder="Class" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    {(availableClasses.length > 0 ? availableClasses : ['9th', '10th', '11th-Sci', '11th-Com', '12th-Sci', '12th-Arts']).map((c) => (
                      <SelectItem key={c} value={c}>Class {c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Section</label>
                <Input
                  className="h-10 rounded-xl"
                  value={newEntry.section}
                  onChange={(e) => setNewEntry({ ...newEntry, section: e.target.value })}
                  placeholder="A"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Subject *</label>
                <Input
                  className="h-10 rounded-xl"
                  value={newEntry.subject}
                  onChange={(e) => setNewEntry({ ...newEntry, subject: e.target.value })}
                  placeholder="e.g. Mathematics"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-muted-foreground">Topic Covered in Class *</label>
              <Input
                className="h-10 rounded-xl"
                value={newEntry.topicCovered}
                onChange={(e) => setNewEntry({ ...newEntry, topicCovered: e.target.value })}
                placeholder="e.g. Quadratic Equations - Derivation & Real roots verification"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-muted-foreground">Homework Assigned *</label>
              <Textarea
                className="rounded-xl min-h-[90px]"
                value={newEntry.homeworkAssigned}
                onChange={(e) => setNewEntry({ ...newEntry, homeworkAssigned: e.target.value })}
                placeholder="Detailed tasks, exercise numbers, problems to solve, reading assignment..."
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Submission Deadline</label>
                <Input
                  type="date"
                  className="h-10 rounded-xl"
                  value={newEntry.submissionDeadline}
                  onChange={(e) => setNewEntry({ ...newEntry, submissionDeadline: e.target.value })}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Special Instructions / Remarks</label>
                <Input
                  className="h-10 rounded-xl"
                  value={newEntry.remarks}
                  onChange={(e) => setNewEntry({ ...newEntry, remarks: e.target.value })}
                  placeholder="e.g. Bring geometry box tomorrow"
                />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" className="rounded-xl" onClick={() => setIsAddOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleCreateEntry} className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl">
              Publish Homework
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* EDIT ENTRY DIALOG */}
      {editingEntry && (
        <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
          <DialogContent className="max-w-xl rounded-2xl">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Edit2 className="h-5 w-5 text-emerald-600" />
                <span>Edit Homework Entry</span>
              </DialogTitle>
              <DialogDescription>
                Modify details for Class {editingEntry.class} ({editingEntry.subject}).
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-4 py-2">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Topic Covered</label>
                  <Input
                    className="h-10 rounded-xl"
                    value={editingEntry.topicCovered}
                    onChange={(e) => setEditingEntry({ ...editingEntry, topicCovered: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Submission Deadline</label>
                  <Input
                    type="date"
                    className="h-10 rounded-xl"
                    value={editingEntry.submissionDeadline || ''}
                    onChange={(e) => setEditingEntry({ ...editingEntry, submissionDeadline: e.target.value })}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Homework Assigned</label>
                <Textarea
                  className="rounded-xl min-h-[90px]"
                  value={editingEntry.homeworkAssigned}
                  onChange={(e) => setEditingEntry({ ...editingEntry, homeworkAssigned: e.target.value })}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Remarks</label>
                <Input
                  className="h-10 rounded-xl"
                  value={editingEntry.remarks || ''}
                  onChange={(e) => setEditingEntry({ ...editingEntry, remarks: e.target.value })}
                />
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" className="rounded-xl" onClick={() => setIsEditOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleUpdateEntry} className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl">
                Save Changes
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Appearance Modal */}
      <AcademicAppearanceStudio
        isOpen={isThemeOpen}
        onClose={() => setIsThemeOpen(false)}
        moduleName="diary"
        currentTheme={activeTheme}
        onApplyTheme={setActiveTheme}
      />
    </div>
  );
}
