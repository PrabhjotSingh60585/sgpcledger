'use client';

import * as React from 'react';
import { useFirestore } from '@/firebase/provider';
import { useData } from '@/context/data-context';
import { useLanguage } from '@/context/language-context';
import {
  collection,
  onSnapshot,
  query,
  orderBy,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import {
  FileText,
  CheckSquare,
  StickyNote,
  Plus,
  Loader2,
  Calendar,
  AlertCircle,
  Clock,
  Sparkles,
  ExternalLink,
  Trash2,
  CheckCircle2,
  Send,
} from 'lucide-react';
import { OfficeNotesPanel } from './office-notes-panel';
import { createGoogleTaskAction, saveGoogleNoteAction } from '@/app/actions';

interface InstitutionalTask {
  id: string;
  title: string;
  description?: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'pending' | 'in_progress' | 'completed';
  assignedTo?: string;
  dueDate?: string;
  createdBy: string;
  createdByName?: string;
  branchId?: string;
  googleTaskId?: string;
  createdAt?: any;
  completedAt?: any;
}

interface QuickNote {
  id: string;
  title: string;
  content: string;
  category: 'general' | 'confidential' | 'resolution' | 'followup';
  pinned?: boolean;
  createdBy: string;
  createdByName?: string;
  branchId?: string;
  googleKeepSaved?: boolean;
  googleKeepUrl?: string;
  createdAt?: any;
  updatedAt?: any;
}

export function TasksNotesHub() {
  const { isPunjabi } = useLanguage();
  const db = useFirestore();
  const { currentUser, currentUserProfile, currentUserRole, currentBranchId, selectedUserIdForAdmin } = useData();

  const effectiveBranchId = selectedUserIdForAdmin || currentBranchId || currentUserProfile?.branchId || '';

  // Tab State
  const [activeTab, setActiveTab] = React.useState('notes');

  // Tasks State
  const [tasks, setTasks] = React.useState<InstitutionalTask[]>([]);
  const [tasksLoading, setTasksLoading] = React.useState(true);
  const [taskTitle, setTaskTitle] = React.useState('');
  const [taskDesc, setTaskDesc] = React.useState('');
  const [taskPriority, setTaskPriority] = React.useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
  const [taskDueDate, setTaskDueDate] = React.useState('');
  const [syncToGoogleTasks, setSyncToGoogleTasks] = React.useState(true);
  const [busyCreateTask, setBusyCreateTask] = React.useState(false);
  const [taskFilter, setTaskFilter] = React.useState<'all' | 'pending' | 'completed'>('all');

  // Quick Notes State
  const [quickNotes, setQuickNotes] = React.useState<QuickNote[]>([]);
  const [notesLoading, setNotesLoading] = React.useState(true);
  const [noteTitle, setNoteTitle] = React.useState('');
  const [noteContent, setNoteContent] = React.useState('');
  const [noteCategory, setNoteCategory] = React.useState<'general' | 'confidential' | 'resolution' | 'followup'>('general');
  const [syncToGoogleKeep, setSyncToGoogleKeep] = React.useState(true);
  const [busyCreateNote, setBusyCreateNote] = React.useState(false);

  // Status/Alert Message
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);

  // Subscribe to Tasks
  React.useEffect(() => {
    if (!db || !currentUser?.uid) return;
    setTasksLoading(true);

    const q = query(
      collection(db, 'institutional_tasks'),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const loaded = snapshot.docs.map(
          (d) => ({ id: d.id, ...d.data() } as InstitutionalTask)
        );
        setTasks(loaded);
        setTasksLoading(false);
      },
      (error) => {
        console.error('Error fetching tasks:', error);
        setTasksLoading(false);
      }
    );

    return () => unsubscribe();
  }, [db, currentUser?.uid]);

  // Subscribe to Quick Notes
  React.useEffect(() => {
    if (!db || !currentUser?.uid) return;
    setNotesLoading(true);

    const q = query(
      collection(db, 'institutional_quick_notes'),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const loaded = snapshot.docs.map(
          (d) => ({ id: d.id, ...d.data() } as QuickNote)
        );
        setQuickNotes(loaded);
        setNotesLoading(false);
      },
      (error) => {
        console.error('Error fetching quick notes:', error);
        setNotesLoading(false);
      }
    );

    return () => unsubscribe();
  }, [db, currentUser?.uid]);

  // Handle Task Creation
  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim() || !db || !currentUser) return;

    setBusyCreateTask(true);
    setStatusMessage(null);
    try {
      let gTaskId = '';
      if (syncToGoogleTasks) {
        try {
          const gRes = await createGoogleTaskAction({
            title: taskTitle.trim(),
            notes: taskDesc.trim(),
            dueDate: taskDueDate || undefined,
            branchId: effectiveBranchId,
          });
          if (gRes.success && gRes.taskId) {
            gTaskId = gRes.taskId;
          }
        } catch (gErr) {
          console.warn('Google Tasks sync notice:', gErr);
        }
      }

      await addDoc(collection(db, 'institutional_tasks'), {
        title: taskTitle.trim(),
        description: taskDesc.trim(),
        priority: taskPriority,
        status: 'pending',
        dueDate: taskDueDate || null,
        createdBy: currentUser.uid,
        createdByName: currentUserProfile?.displayName || currentUser.displayName || currentUser.email || 'Admin',
        branchId: effectiveBranchId,
        googleTaskId: gTaskId,
        createdAt: serverTimestamp(),
      });

      setTaskTitle('');
      setTaskDesc('');
      setTaskDueDate('');
      setTaskPriority('medium');
      setStatusMessage(isPunjabi ? 'ਕਾਰਜ ਸਫ਼ਲਤਾਪੂਰਵਕ ਸ਼ਾਮਲ ਕੀਤਾ ਗਿਆ!' : 'Institutional task created successfully!');
    } catch (err: any) {
      console.error(err);
      setStatusMessage(err?.message || 'Error creating task');
    } finally {
      setBusyCreateTask(false);
    }
  };

  // Toggle Task Completion
  const toggleTaskStatus = async (task: InstitutionalTask) => {
    if (!db) return;
    const nextStatus = task.status === 'completed' ? 'pending' : 'completed';
    try {
      await updateDoc(doc(db, 'institutional_tasks', task.id), {
        status: nextStatus,
        completedAt: nextStatus === 'completed' ? serverTimestamp() : null,
      });
    } catch (err) {
      console.error('Error updating task:', err);
    }
  };

  // Delete Task
  const deleteTask = async (taskId: string) => {
    if (!db || !window.confirm(isPunjabi ? 'ਕੀ ਤੁਸੀਂ ਇਹ ਕਾਰਜ ਮਿਟਾਉਣਾ ਚਾਹੁੰਦੇ ਹੋ?' : 'Are you sure you want to delete this task?')) return;
    try {
      await deleteDoc(doc(db, 'institutional_tasks', taskId));
    } catch (err) {
      console.error('Error deleting task:', err);
    }
  };

  // Handle Quick Note Creation
  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() || !noteContent.trim() || !db || !currentUser) return;

    setBusyCreateNote(true);
    setStatusMessage(null);
    try {
      let keepSaved = false;
      let keepUrl = '';

      if (syncToGoogleKeep) {
        try {
          const gRes = await saveGoogleNoteAction({
            title: noteTitle.trim(),
            noteContent: noteContent.trim(),
            branchId: effectiveBranchId,
          });
          if (gRes.success) {
            keepSaved = true;
            keepUrl = gRes.noteUrl || 'https://keep.google.com';
          }
        } catch (kErr) {
          console.warn('Google Keep sync notice:', kErr);
        }
      }

      await addDoc(collection(db, 'institutional_quick_notes'), {
        title: noteTitle.trim(),
        content: noteContent.trim(),
        category: noteCategory,
        pinned: false,
        createdBy: currentUser.uid,
        createdByName: currentUserProfile?.displayName || currentUser.displayName || currentUser.email || 'Admin',
        branchId: effectiveBranchId,
        googleKeepSaved: keepSaved,
        googleKeepUrl: keepUrl,
        createdAt: serverTimestamp(),
      });

      setNoteTitle('');
      setNoteContent('');
      setNoteCategory('general');
      setStatusMessage(isPunjabi ? 'ਨੋਟ ਸੰਭਾਲਿਆ ਗਿਆ!' : 'Quick note preserved successfully!');
    } catch (err: any) {
      console.error(err);
      setStatusMessage(err?.message || 'Error saving note');
    } finally {
      setBusyCreateNote(false);
    }
  };

  // Delete Note
  const deleteNote = async (noteId: string) => {
    if (!db || !window.confirm(isPunjabi ? 'ਕੀ ਤੁਸੀਂ ਇਹ ਨੋਟ ਮਿਟਾਉਣਾ ਚਾਹੁੰਦੇ ਹੋ?' : 'Are you sure you want to delete this note?')) return;
    try {
      await deleteDoc(doc(db, 'institutional_quick_notes', noteId));
    } catch (err) {
      console.error('Error deleting note:', err);
    }
  };

  const filteredTasks = tasks.filter((t) => {
    if (taskFilter === 'pending') return t.status !== 'completed';
    if (taskFilter === 'completed') return t.status === 'completed';
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-indigo-900 via-indigo-800 to-purple-900 p-6 md:p-8 text-white shadow-xl">
        <div className="absolute right-0 top-0 -mt-6 -mr-6 h-64 w-64 rounded-full bg-white/5 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold backdrop-blur-md">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              <span>{isPunjabi ? 'ਦਫ਼ਤਰੀ ਪ੍ਰਬੰਧਨ ਹੱਬ' : 'Institutional Work Hub'}</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
              {isPunjabi ? 'ਕਾਰਜ ਅਤੇ ਦਫ਼ਤਰੀ ਨੋਟ (Task Notes & Office Slide)' : 'Tasks, Notes & Office Proposals'}
            </h1>
            <p className="text-sm md:text-base text-indigo-100 max-w-2xl">
              {isPunjabi
                ? 'ਅਧਿਕਾਰਤ ਦਫ਼ਤਰੀ ਨੋਟ, ਸਕੱਤਰ ਸਿੱਖਿਆ ਪ੍ਰਵਾਨਗੀਆਂ, ਸੰਸਥਾਗਤ ਕਾਰਜ (Google Tasks) ਅਤੇ ਤਤਕਾਲ ਮੈਮੋ (Google Keep).'
                : 'Manage official office proposals, Secretary Education approvals, operational action items (Google Tasks sync), and quick memos (Google Keep sync).'}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Badge className="bg-amber-400 text-slate-900 font-bold px-3 py-1 text-xs rounded-xl shadow-md">
              {tasks.filter((t) => t.status !== 'completed').length} {isPunjabi ? 'ਕਾਰਜ ਬਕਾਇਆ' : 'Pending Tasks'}
            </Badge>
          </div>
        </div>
      </div>

      {statusMessage && (
        <div className="rounded-xl border border-indigo-500/20 bg-indigo-50/50 dark:bg-indigo-950/20 p-4 text-sm font-medium text-indigo-900 dark:text-indigo-200 flex items-center justify-between">
          <span>{statusMessage}</span>
          <Button variant="ghost" size="sm" onClick={() => setStatusMessage(null)} className="h-7 px-2">
            ✕
          </Button>
        </div>
      )}

      {/* Main Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="bg-muted/80 p-1 rounded-2xl h-auto flex flex-wrap gap-1">
          <TabsTrigger
            value="notes"
            className="rounded-xl px-5 py-2.5 font-bold data-[state=active]:bg-white data-[state=active]:shadow-md flex items-center gap-2"
          >
            <FileText className="h-4 w-4 text-indigo-600" />
            <span>{isPunjabi ? 'ਦਫ਼ਤਰੀ ਨੋਟ ਤੇ ਪ੍ਰਵਾਨਗੀਆਂ' : 'Office Notes & Approvals'}</span>
          </TabsTrigger>
          <TabsTrigger
            value="tasks"
            className="rounded-xl px-5 py-2.5 font-bold data-[state=active]:bg-white data-[state=active]:shadow-md flex items-center gap-2"
          >
            <CheckSquare className="h-4 w-4 text-emerald-600" />
            <span>{isPunjabi ? 'ਸੰਸਥਾਗਤ ਕਾਰਜ (Google Tasks)' : 'Tasks & To-Dos'}</span>
            {tasks.filter((t) => t.status !== 'completed').length > 0 && (
              <span className="ml-1 rounded-full bg-emerald-500 text-white text-[10px] px-1.5 py-0.5">
                {tasks.filter((t) => t.status !== 'completed').length}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger
            value="quick_notes"
            className="rounded-xl px-5 py-2.5 font-bold data-[state=active]:bg-white data-[state=active]:shadow-md flex items-center gap-2"
          >
            <StickyNote className="h-4 w-4 text-amber-500" />
            <span>{isPunjabi ? 'ਤੁਰੰਤ ਮੈਮੋ ਤੇ ਕੀਪ ਨੋਟਸ' : 'Quick Notes & Keep'}</span>
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Official Office Notes Panel */}
        <TabsContent value="notes" className="space-y-6 m-0">
          <OfficeNotesPanel />
        </TabsContent>

        {/* Tab 2: Institutional Tasks & Action Items */}
        <TabsContent value="tasks" className="space-y-6 m-0">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Create Task Form */}
            <Card className="rounded-2xl border-indigo-500/20 shadow-sm h-fit">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Plus className="h-5 w-5 text-indigo-600" />
                  {isPunjabi ? 'ਨਵਾਂ ਕਾਰਜ ਸ਼ਾਮਲ ਕਰੋ' : 'Create New Task'}
                </CardTitle>
                <CardDescription>
                  {isPunjabi
                    ? 'ਡਿਊਟੀ ਜਾਂ ਜ਼ਿੰਮੇਵਾਰੀ ਦਰਜ ਕਰੋ ਅਤੇ ਗੂਗਲ ਟਾਸਕਸ ਨਾਲ ਸਿੰਕ ਕਰੋ।'
                    : 'Assign operational duty and seamlessly sync to Google Tasks.'}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreateTask} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="task-title" className="font-semibold text-xs">
                      {isPunjabi ? 'ਕਾਰਜ ਦਾ ਸਿਰਲੇਖ *' : 'Task Title *'}
                    </Label>
                    <Input
                      id="task-title"
                      value={taskTitle}
                      onChange={(e) => setTaskTitle(e.target.value)}
                      placeholder={isPunjabi ? 'ਜਿਵੇਂ ਕਿ: ਵਿੱਤੀ ਸਾਲ ਆਡਿਟ ਫਾਈਲ ਤਿਆਰ ਕਰੋ' : 'e.g., Audit compilation report'}
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="task-desc" className="font-semibold text-xs">
                      {isPunjabi ? 'ਵੇਰਵਾ (Optional)' : 'Description / Action Details'}
                    </Label>
                    <Textarea
                      id="task-desc"
                      value={taskDesc}
                      onChange={(e) => setTaskDesc(e.target.value)}
                      placeholder={isPunjabi ? 'ਮੁੱਖ ਕਦਮ ਅਤੇ ਨਿਰਦੇਸ਼...' : 'Key action items, instructions, or notes...'}
                      rows={3}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="font-semibold text-xs">{isPunjabi ? 'ਤਰਜੀਹ' : 'Priority'}</Label>
                      <Select value={taskPriority} onValueChange={(val: any) => setTaskPriority(val)}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="low">{isPunjabi ? 'ਆਮ (Low)' : 'Low'}</SelectItem>
                          <SelectItem value="medium">{isPunjabi ? 'ਦਰਮਿਆਨਾ (Medium)' : 'Medium'}</SelectItem>
                          <SelectItem value="high">{isPunjabi ? 'ਜ਼ਰੂਰੀ (High)' : 'High'}</SelectItem>
                          <SelectItem value="urgent">{isPunjabi ? 'ਅਤਿ ਜ਼ਰੂਰੀ (Urgent)' : 'Urgent'}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="task-due" className="font-semibold text-xs">
                        {isPunjabi ? 'ਆਖ਼ਰੀ ਮਿਤੀ' : 'Due Date'}
                      </Label>
                      <Input
                        id="task-due"
                        type="date"
                        value={taskDueDate}
                        onChange={(e) => setTaskDueDate(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="checkbox"
                      id="syncGoogleTasks"
                      checked={syncToGoogleTasks}
                      onChange={(e) => setSyncToGoogleTasks(e.target.checked)}
                      className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <label htmlFor="syncGoogleTasks" className="text-xs text-muted-foreground select-none cursor-pointer">
                      {isPunjabi ? 'ਗੂਗਲ ਟਾਸਕਸ ਨਾਲ ਆਟੋ ਸਿੰਕ ਕਰੋ' : 'Sync to Google Tasks workspace'}
                    </label>
                  </div>

                  <Button type="submit" className="w-full font-bold bg-indigo-600 hover:bg-indigo-700" disabled={busyCreateTask}>
                    {busyCreateTask ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
                    {isPunjabi ? 'ਕਾਰਜ ਸ਼ਾਮਲ ਕਰੋ' : 'Save Task'}
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Task List */}
            <div className="lg:col-span-2 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant={taskFilter === 'all' ? 'default' : 'outline'}
                    onClick={() => setTaskFilter('all')}
                    className="rounded-xl text-xs h-8"
                  >
                    {isPunjabi ? 'ਸਾਰੇ' : 'All'} ({tasks.length})
                  </Button>
                  <Button
                    size="sm"
                    variant={taskFilter === 'pending' ? 'default' : 'outline'}
                    onClick={() => setTaskFilter('pending')}
                    className="rounded-xl text-xs h-8"
                  >
                    {isPunjabi ? 'ਬਕਾਇਆ' : 'Pending'} ({tasks.filter((t) => t.status !== 'completed').length})
                  </Button>
                  <Button
                    size="sm"
                    variant={taskFilter === 'completed' ? 'default' : 'outline'}
                    onClick={() => setTaskFilter('completed')}
                    className="rounded-xl text-xs h-8"
                  >
                    {isPunjabi ? 'ਸੰਪੂਰਨ' : 'Completed'} ({tasks.filter((t) => t.status === 'completed').length})
                  </Button>
                </div>
              </div>

              {tasksLoading ? (
                <div className="flex items-center justify-center p-12">
                  <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
                </div>
              ) : filteredTasks.length === 0 ? (
                <Card className="rounded-2xl border-dashed p-8 text-center text-muted-foreground">
                  <CheckSquare className="mx-auto h-10 w-10 text-muted-foreground/40 mb-2" />
                  <p className="text-sm font-semibold">
                    {isPunjabi ? 'ਕੋਈ ਕਾਰਜ ਨਹੀਂ ਮਿਲਿਆ।' : 'No tasks recorded for this view.'}
                  </p>
                </Card>
              ) : (
                <div className="space-y-3">
                  {filteredTasks.map((t) => {
                    const isDone = t.status === 'completed';
                    return (
                      <div
                        key={t.id}
                        className={`rounded-2xl border p-4 transition-all duration-200 flex items-start justify-between gap-3 ${
                          isDone
                            ? 'bg-muted/40 border-muted opacity-75'
                            : 'bg-white dark:bg-slate-900 border-border hover:shadow-md'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            onClick={() => toggleTaskStatus(t)}
                            className={`mt-1 h-5 w-5 rounded-md border flex items-center justify-center transition-colors ${
                              isDone
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'border-gray-300 hover:border-emerald-500'
                            }`}
                          >
                            {isDone && <CheckCircle2 className="h-4 w-4" />}
                          </button>
                          <div className="space-y-1">
                            <h4
                              className={`text-sm font-bold ${
                                isDone ? 'line-through text-muted-foreground' : 'text-foreground'
                              }`}
                            >
                              {t.title}
                            </h4>
                            {t.description && (
                              <p className="text-xs text-muted-foreground whitespace-pre-wrap">{t.description}</p>
                            )}
                            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-muted-foreground">
                              {t.dueDate && (
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="h-3 w-3 text-amber-500" />
                                  {isPunjabi ? 'ਮਿਤੀ:' : 'Due:'} {t.dueDate}
                                </span>
                              )}
                              <span>• {t.createdByName}</span>
                              {t.googleTaskId && (
                                <Badge variant="outline" className="text-[10px] py-0 border-blue-400 text-blue-600">
                                  Google Tasks
                                </Badge>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <Badge
                            variant={
                              t.priority === 'urgent'
                                ? 'destructive'
                                : t.priority === 'high'
                                ? 'default'
                                : 'secondary'
                            }
                            className="text-[10px] uppercase font-bold"
                          >
                            {t.priority}
                          </Badge>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => deleteTask(t.id)}
                            className="h-7 w-7 text-muted-foreground hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </TabsContent>

        {/* Tab 3: Quick Memos & Google Keep Notes */}
        <TabsContent value="quick_notes" className="space-y-6 m-0">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Create Quick Note */}
            <Card className="rounded-2xl border-amber-500/20 shadow-sm h-fit">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <StickyNote className="h-5 w-5 text-amber-500" />
                  {isPunjabi ? 'ਨਵਾਂ ਮੈਮੋ / ਨੋਟ ਲਿਖੋ' : 'Create Quick Note'}
                </CardTitle>
                <CardDescription>
                  {isPunjabi
                    ? 'ਤੁਰੰਤ ਦਫ਼ਤਰੀ ਨੋਟਸ, ਮੀਟਿੰਗ ਨੁਕਤੇ ਤੇ ਗੂਗਲ ਕੀਪ ਨਾਲ ਸਿੰਕ।'
                    : 'Draft quick institutional reminders and backup to Google Keep.'}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreateNote} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="note-title" className="font-semibold text-xs">
                      {isPunjabi ? 'ਸਿਰਲੇਖ *' : 'Note Title *'}
                    </Label>
                    <Input
                      id="note-title"
                      value={noteTitle}
                      onChange={(e) => setNoteTitle(e.target.value)}
                      placeholder={isPunjabi ? 'ਜਿਵੇਂ ਕਿ: ਕਮੇਟੀ ਮੀਟਿੰਗ ਏਜੰਡਾ' : 'e.g., Committee Agenda points'}
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="note-content" className="font-semibold text-xs">
                      {isPunjabi ? 'ਨੋਟ ਸਮੱਗਰੀ *' : 'Note Details *'}
                    </Label>
                    <Textarea
                      id="note-content"
                      value={noteContent}
                      onChange={(e) => setNoteContent(e.target.value)}
                      placeholder={isPunjabi ? 'ਮੁੱਖ ਵੇਰਵੇ ਦਰਜ ਕਰੋ...' : 'Enter note contents, minutes or observations...'}
                      rows={5}
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="font-semibold text-xs">{isPunjabi ? 'ਸ਼੍ਰੇਣੀ' : 'Category'}</Label>
                    <Select value={noteCategory} onValueChange={(val: any) => setNoteCategory(val)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="general">{isPunjabi ? 'ਆਮ (General)' : 'General'}</SelectItem>
                        <SelectItem value="confidential">{isPunjabi ? 'ਗੁਪਤ (Confidential)' : 'Confidential'}</SelectItem>
                        <SelectItem value="resolution">{isPunjabi ? 'ਮਤਾ / ਫੈਸਲਾ (Resolution)' : 'Resolution'}</SelectItem>
                        <SelectItem value="followup">{isPunjabi ? 'ਫਾਲੋ-ਅੱਪ (Follow-up)' : 'Follow-up'}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="checkbox"
                      id="syncGoogleKeep"
                      checked={syncToGoogleKeep}
                      onChange={(e) => setSyncToGoogleKeep(e.target.checked)}
                      className="rounded border-gray-300 text-amber-500 focus:ring-amber-500"
                    />
                    <label htmlFor="syncGoogleKeep" className="text-xs text-muted-foreground select-none cursor-pointer">
                      {isPunjabi ? 'ਗੂਗਲ ਕੀਪ (Google Keep) ਨਾਲ ਸੁਰੱਖਿਅਤ ਕਰੋ' : 'Save to Google Keep archive'}
                    </label>
                  </div>

                  <Button type="submit" className="w-full font-bold bg-amber-600 hover:bg-amber-700" disabled={busyCreateNote}>
                    {busyCreateNote ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
                    {isPunjabi ? 'ਨੋਟ ਸੰਭਾਲੋ' : 'Save Note'}
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Notes Grid */}
            <div className="lg:col-span-2">
              {notesLoading ? (
                <div className="flex items-center justify-center p-12">
                  <Loader2 className="h-8 w-8 animate-spin text-amber-500" />
                </div>
              ) : quickNotes.length === 0 ? (
                <Card className="rounded-2xl border-dashed p-8 text-center text-muted-foreground">
                  <StickyNote className="mx-auto h-10 w-10 text-muted-foreground/40 mb-2" />
                  <p className="text-sm font-semibold">
                    {isPunjabi ? 'ਕੋਈ ਨੋਟ ਨਹੀਂ ਹੈ। ਨਵਾਂ ਨੋਟ ਬਣਾਓ।' : 'No quick notes yet. Create one to begin.'}
                  </p>
                </Card>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {quickNotes.map((note) => (
                    <Card key={note.id} className="rounded-2xl border hover:shadow-md transition-shadow relative group">
                      <CardHeader className="pb-2">
                        <div className="flex items-start justify-between gap-2">
                          <CardTitle className="text-base font-bold line-clamp-1">{note.title}</CardTitle>
                          <Badge variant="outline" className="text-[10px] uppercase font-semibold shrink-0">
                            {note.category}
                          </Badge>
                        </div>
                        <CardDescription className="text-[11px]">
                          {note.createdByName || 'Staff'}
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <p className="text-xs text-foreground/80 whitespace-pre-wrap leading-relaxed line-clamp-6">
                          {note.content}
                        </p>
                        <div className="flex items-center justify-between pt-2 border-t text-[11px] text-muted-foreground">
                          {note.googleKeepSaved && (
                            <a
                              href={note.googleKeepUrl || 'https://keep.google.com'}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-amber-600 hover:underline"
                            >
                              <ExternalLink className="h-3 w-3" />
                              <span>Google Keep</span>
                            </a>
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => deleteNote(note.id)}
                            className="h-6 w-6 ml-auto text-muted-foreground hover:text-red-600 opacity-80 group-hover:opacity-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
