'use client';

import * as React from 'react';
import {
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { useData } from '@/context/data-context';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { CheckSquare, Loader2, Pin, Plus, StickyNote, X } from 'lucide-react';

type StickyTask = {
  id: string;
  title: string;
  description?: string;
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  status?: 'pending' | 'in_progress' | 'completed';
  dueDate?: string | null;
  createdAt?: any;
};

type StickyNoteDoc = {
  id: string;
  title: string;
  content: string;
  category?: string;
  googleKeepSaved?: boolean;
  createdAt?: any;
};

type FeedItem =
  | { kind: 'task'; id: string; title: string; detail: string; meta: string; createdAt: number }
  | { kind: 'note'; id: string; title: string; detail: string; meta: string; createdAt: number };

const toMillis = (value: any): number => {
  if (!value) return 0;
  if (typeof value?.toMillis === 'function') return value.toMillis();
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
};

const formatDue = (dueDate?: string | null) => {
  if (!dueDate) return '';
  const parsed = new Date(dueDate);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleDateString(undefined, { day: '2-digit', month: 'short' });
};

export function StickyNotesPopover() {
  const db = useFirestore();
  const { currentUser, currentUserProfile, currentBranchId, selectedUserIdForAdmin } = useData();
  const branchId = selectedUserIdForAdmin || currentBranchId || currentUserProfile?.branchId || '';

  const [open, setOpen] = React.useState(false);
  const [pinned, setPinned] = React.useState(false);
  const [tasks, setTasks] = React.useState<StickyTask[]>([]);
  const [notes, setNotes] = React.useState<StickyNoteDoc[]>([]);
  const [draft, setDraft] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');

  const openTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  // Tracks whether the note was pinned onto the desk by an explicit icon click.
  const clickPinnedRef = React.useRef(false);

  const clearOpenTimer = () => {
    if (openTimer.current) {
      clearTimeout(openTimer.current);
      openTimer.current = null;
    }
  };

  const clearCloseTimer = () => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  // Hover to open, with a short grace window so the pointer can travel into the note.
  const scheduleOpen = () => {
    clearCloseTimer();
    if (open) return;
    clearOpenTimer();
    openTimer.current = setTimeout(() => setOpen(true), 130);
  };

  const scheduleClose = () => {
    clearOpenTimer();
    if (pinned) return;
    clearCloseTimer();
    closeTimer.current = setTimeout(() => setOpen(false), 260);
  };

  React.useEffect(() => () => {
    if (openTimer.current) clearTimeout(openTimer.current);
    if (closeTimer.current) clearTimeout(closeTimer.current);
  }, []);

  React.useEffect(() => {
    if (!db || !currentUser?.uid) return;
    const tasksQuery = query(collection(db, 'institutional_tasks'), orderBy('createdAt', 'desc'), limit(15));
    const notesQuery = query(collection(db, 'institutional_quick_notes'), orderBy('createdAt', 'desc'), limit(15));

    const unsubscribeTasks = onSnapshot(
      tasksQuery,
      snapshot => setTasks(snapshot.docs.map(item => ({ id: item.id, ...item.data() } as StickyTask))),
      () => {}
    );
    const unsubscribeNotes = onSnapshot(
      notesQuery,
      snapshot => setNotes(snapshot.docs.map(item => ({ id: item.id, ...item.data() } as StickyNoteDoc))),
      () => {}
    );

    return () => {
      unsubscribeTasks();
      unsubscribeNotes();
    };
  }, [db, currentUser?.uid]);

  const feed = React.useMemo<FeedItem[]>(() => {
    const taskItems: FeedItem[] = tasks
      .filter(task => task.status !== 'completed')
      .map(task => ({
        kind: 'task',
        id: `task-${task.id}`,
        title: task.title,
        detail: task.description?.trim() || '',
        meta: [task.priority && task.priority !== 'low' ? task.priority.toUpperCase() : '', formatDue(task.dueDate)]
          .filter(Boolean)
          .join(' · '),
        createdAt: toMillis(task.createdAt),
      }));
    const noteItems: FeedItem[] = notes.map(note => ({
      kind: 'note',
      id: `note-${note.id}`,
      title: note.title,
      detail: note.content?.trim() || '',
      meta: note.category && note.category !== 'general' ? note.category.toUpperCase() : 'MEMO',
      createdAt: toMillis(note.createdAt),
    }));
    return [...taskItems, ...noteItems].sort((a, b) => b.createdAt - a.createdAt);
  }, [tasks, notes]);

  const openTaskCount = tasks.filter(task => task.status !== 'completed').length;
  const badgeCount = openTaskCount + notes.length;

  const completeTask = async (itemId: string) => {
    if (!db) return;
    const taskId = itemId.replace('task-', '');
    try {
      await updateDoc(doc(db, 'institutional_tasks', taskId), {
        status: 'completed',
        completedAt: serverTimestamp(),
      });
    } catch (err: any) {
      setError(err?.message || 'Could not complete this task.');
    }
  };

  const capture = async (kind: 'note' | 'task') => {
    const text = draft.trim();
    if (!text || !db || !currentUser?.uid) return;
    setBusy(true);
    setError('');
    const authorName = currentUserProfile?.displayName || currentUser.displayName || currentUser.email || 'Staff';
    try {
      if (kind === 'task') {
        await addDoc(collection(db, 'institutional_tasks'), {
          title: text,
          description: '',
          priority: 'medium',
          status: 'pending',
          dueDate: null,
          createdBy: currentUser.uid,
          createdByName: authorName,
          branchId,
          createdAt: serverTimestamp(),
        });
      } else {
        await addDoc(collection(db, 'institutional_quick_notes'), {
          title: text.length > 70 ? `${text.slice(0, 70)}…` : text,
          content: text,
          category: 'general',
          pinned: true,
          createdBy: currentUser.uid,
          createdByName: authorName,
          branchId,
          googleKeepSaved: false,
          googleKeepUrl: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setDraft('');
    } catch (err: any) {
      setError(err?.message || 'Could not save. Check access permissions.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Popover
      open={open}
      onOpenChange={next => {
        setOpen(next);
        if (!next) {
          setPinned(false);
          clickPinnedRef.current = false;
        }
        clearOpenTimer();
        clearCloseTimer();
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          onMouseEnter={scheduleOpen}
          onMouseLeave={scheduleClose}
          onFocus={scheduleOpen}
          onClick={event => {
            // Keep the hover-open note on the desk when it is clicked.
            event.preventDefault();
            clearOpenTimer();
            clearCloseTimer();
            if (open && clickPinnedRef.current) {
              clickPinnedRef.current = false;
              setPinned(false);
              setOpen(false);
              return;
            }
            clickPinnedRef.current = true;
            setPinned(true);
            setOpen(true);
          }}
          className="group relative h-10 w-10 rounded-2xl border border-amber-400/40 bg-amber-100/70 text-amber-700 shadow-sm transition-all hover:-rotate-6 hover:border-amber-500/60 hover:bg-amber-200/80 dark:bg-amber-300/15 dark:text-amber-300"
          title="Sticky Desk — tasks & notes (hover or click)"
          aria-label="Open sticky note with tasks and notes"
        >
          <StickyNote className="h-4 w-4 transition-transform group-hover:scale-110" />
          {badgeCount > 0 && (
            <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 text-[9px] font-black text-amber-950 shadow ring-2 ring-background">
              {badgeCount > 9 ? '9+' : badgeCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={16}
        onMouseEnter={clearCloseTimer}
        onMouseLeave={scheduleClose}
        className="w-[330px] border-none bg-transparent p-0 shadow-none sm:w-[370px]"
      >
        <div className="animate-in fade-in-0 zoom-in-90 slide-in-from-top-3 origin-top-right duration-300 ease-out">
          {/* Sticky note sheet */}
          <div className="relative overflow-hidden rounded-[6px] border border-amber-300/90 bg-[linear-gradient(165deg,#FEF3C7_0%,#FDE68A_78%,#FCD34D_100%)] text-amber-950 shadow-[0_24px_48px_-18px_rgba(120,53,15,0.6)]">
            {/* Tape strip */}
            <div className="absolute -top-1 left-1/2 z-20 h-5 w-24 -translate-x-1/2 -rotate-2 rounded-[2px] bg-white/55 shadow-sm ring-1 ring-white/70" />
            {/* Folded corner */}
            <div className="pointer-events-none absolute bottom-0 right-0 h-8 w-8 bg-gradient-to-tl from-amber-500/40 to-transparent" />

            <div className="relative z-10 flex items-center justify-between gap-2 border-b border-amber-900/10 px-4 pb-2 pt-4">
              <div className="flex items-center gap-2">
                <StickyNote className="h-4 w-4 text-amber-700" />
                <div className="leading-none">
                  <p className="text-[11px] font-black uppercase tracking-[0.14em] text-amber-900">Sticky Desk</p>
                  <p className="mt-1 text-[9px] font-bold uppercase tracking-widest text-amber-800/70">
                    {openTaskCount} task{openTaskCount === 1 ? '' : 's'} · {notes.length} note{notes.length === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {pinned && <Pin className="h-3 w-3 rotate-12 text-amber-700" />}
                <button
                  type="button"
                  onClick={() => {
                    clickPinnedRef.current = false;
                    setPinned(false);
                    setOpen(false);
                  }}
                  className="rounded-full p-1 text-amber-800/70 transition-colors hover:bg-amber-900/10 hover:text-amber-900"
                  aria-label="Close sticky note"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="max-h-[248px] overflow-y-auto px-4 py-2">
              {feed.length === 0 ? (
                <p className="py-6 text-center text-[11px] font-bold uppercase tracking-widest text-amber-800/60">
                  Nothing on the desk yet
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {feed.map(item => (
                    <li
                      key={item.id}
                      className="group/item animate-in fade-in-0 slide-in-from-right-1 flex items-start gap-2 border-b border-amber-900/10 py-1.5 last:border-0 duration-200"
                    >
                      {item.kind === 'task' ? (
                        <button
                          type="button"
                          onClick={() => completeTask(item.id)}
                          className="mt-0.5 shrink-0 text-amber-800/70 transition-colors hover:text-emerald-700"
                          title="Mark task complete"
                          aria-label="Mark task complete"
                        >
                          <CheckSquare className="h-3.5 w-3.5" />
                        </button>
                      ) : (
                        <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-600/70" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12px] font-bold leading-snug">{item.title}</p>
                        {item.detail && (
                          <p className="line-clamp-2 text-[10px] leading-snug text-amber-900/70">{item.detail}</p>
                        )}
                      </div>
                      {item.meta && (
                        <span className="mt-0.5 shrink-0 rounded-full bg-amber-900/10 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wider text-amber-900/80">
                          {item.meta}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="border-t border-amber-900/10 px-4 pb-4 pt-2.5">
              <div className="flex items-center gap-1.5">
                <input
                  value={draft}
                  onChange={event => setDraft(event.target.value)}
                  onKeyDown={event => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault();
                      capture('note');
                    }
                  }}
                  placeholder="Jot a note or task…"
                  className="min-w-0 flex-1 rounded-lg border border-amber-900/15 bg-white/50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-950 placeholder:text-amber-800/50 focus:border-amber-600/50 focus:bg-white/80 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => capture('note')}
                  disabled={busy || !draft.trim()}
                  className="rounded-lg border border-amber-900/15 bg-white/50 px-2 py-1.5 text-[9px] font-black uppercase tracking-wider text-amber-900 transition-colors hover:bg-white/85 disabled:opacity-40"
                  title="Save as sticky note"
                >
                  Note
                </button>
                <button
                  type="button"
                  onClick={() => capture('task')}
                  disabled={busy || !draft.trim()}
                  className="flex items-center gap-1 rounded-lg bg-amber-900 px-2 py-1.5 text-[9px] font-black uppercase tracking-wider text-amber-50 transition-colors hover:bg-amber-950 disabled:opacity-40"
                  title="Save as task"
                >
                  {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />}
                  Task
                </button>
              </div>
              {error && <p className="mt-1.5 text-[10px] font-bold text-red-700">{error}</p>}
              <div className="mt-2 flex items-center justify-between">
                <span className="text-[8px] font-black uppercase tracking-widest text-amber-800/60">
                  Merged desk · tasks + notes
                </span>
                <a
                  href="/dashboard/tasks-notes"
                  className={cn(
                    'text-[8px] font-black uppercase tracking-widest text-amber-900/80 underline decoration-amber-900/30 underline-offset-2',
                    'hover:text-amber-950'
                  )}
                >
                  Full hub →
                </a>
              </div>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
