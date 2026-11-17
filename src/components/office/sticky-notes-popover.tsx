'use client';

import * as React from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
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
import { Check, CheckSquare, EyeOff, Loader2, Pencil, Pin, Plus, Trash2, X } from 'lucide-react';
import { useStickyDeskHidden } from '@/lib/sticky-desk';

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

/**
 * A paper note that floats on the dashboard, replacing the removed
 * Tasks & Office Notes slide. Hover (or click) the sheet to unfold it.
 */
export function StickyNotesPopover() {
  const db = useFirestore();
  const { currentUser, currentUserProfile, currentBranchId, selectedUserIdForAdmin } = useData();
  const branchId = selectedUserIdForAdmin || currentBranchId || currentUserProfile?.branchId || '';

  const [open, setOpen] = React.useState(false);
  const [pinned, setPinned] = React.useState(false);
  const [hiddenOnDesk, setHiddenOnDesk] = useStickyDeskHidden();
  const [tasks, setTasks] = React.useState<StickyTask[]>([]);
  const [notes, setNotes] = React.useState<StickyNoteDoc[]>([]);
  const [draft, setDraft] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editText, setEditText] = React.useState('');
  const [pendingDeleteId, setPendingDeleteId] = React.useState<string | null>(null);

  const openTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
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

  const startEdit = (item: FeedItem) => {
    setPendingDeleteId(null);
    setEditingId(item.id);
    setEditText(item.kind === 'task' ? item.title : item.detail || item.title);
    setError('');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditText('');
  };

  const saveEdit = async (item: FeedItem) => {
    const text = editText.trim();
    if (!text || !db) return;
    setBusy(true);
    setError('');
    const targetId = item.id.replace(/^(task|note)-/, '');
    try {
      if (item.kind === 'task') {
        await updateDoc(doc(db, 'institutional_tasks', targetId), {
          title: text,
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'institutional_quick_notes', targetId), {
          title: text.length > 70 ? `${text.slice(0, 70)}…` : text,
          content: text,
          updatedAt: serverTimestamp(),
        });
      }
      cancelEdit();
    } catch (err: any) {
      setError(err?.message || 'Could not update this entry.');
    } finally {
      setBusy(false);
    }
  };

  const removeItem = async (item: FeedItem) => {
    if (!db) return;
    // First click arms the delete, the second click removes the entry for good.
    if (pendingDeleteId !== item.id) {
      setPendingDeleteId(item.id);
      setEditingId(null);
      return;
    }
    setBusy(true);
    setError('');
    const collectionName = item.kind === 'task' ? 'institutional_tasks' : 'institutional_quick_notes';
    try {
      await deleteDoc(doc(db, collectionName, item.id.replace(/^(task|note)-/, '')));
      setPendingDeleteId(null);
    } catch (err: any) {
      setError(err?.message || 'Could not delete this entry.');
    } finally {
      setBusy(false);
    }
  };

  const hidePaper = () => {
    clearOpenTimer();
    clearCloseTimer();
    clickPinnedRef.current = false;
    setPinned(false);
    setOpen(false);
    setHiddenOnDesk(true);
  };

  // Hidden papers collapse to the sticky-desk button in the dashboard header.
  if (hiddenOnDesk) return null;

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
        {/* Floating paper note stuck on the dashboard */}
        <Button
          variant="ghost"
          onMouseEnter={scheduleOpen}
          onMouseLeave={scheduleClose}
          onFocus={scheduleOpen}
          onClick={event => {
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
          className="group fixed bottom-24 left-3 z-40 h-[70px] w-[62px] -rotate-6 rounded-[3px] border border-amber-300/80 bg-[linear-gradient(160deg,#FFFBEB_0%,#FEF3C7_55%,#FDE68A_100%)] p-0 text-amber-900 shadow-[0_16px_28px_-12px_rgba(60,40,10,0.55)] transition-all duration-300 hover:rotate-0 hover:scale-105 hover:shadow-[0_20px_34px_-10px_rgba(60,40,10,0.6)] md:bottom-8 md:left-6"
          title="Tasks & quick notes"
          aria-label="Open the task and note paper"
        >
          {/* tape strip holding the paper */}
          <span className="pointer-events-none absolute -top-2 left-1/2 h-4 w-12 -translate-x-1/2 -rotate-2 rounded-[1px] bg-white/60 shadow-sm ring-1 ring-white/70" />
          {/* ruled paper lines */}
          <span
            className="pointer-events-none absolute inset-0 opacity-70"
            style={{
              backgroundImage:
                'repeating-linear-gradient(to bottom, transparent 0px, transparent 13px, rgba(180,140,60,0.35) 14px)',
            }}
          />
          {/* handwritten-looking note lines */}
          <span className="relative z-10 flex h-full w-full flex-col items-center justify-center gap-2">
            <span className="flex flex-col items-center gap-1">
              <span className="h-[2px] w-7 rounded-full bg-amber-800/50" />
              <span className="h-[2px] w-6 rounded-full bg-amber-800/40" />
              <span className="h-[2px] w-7 rounded-full bg-amber-800/40" />
              <span className="h-[2px] w-4 rounded-full bg-amber-800/30" />
            </span>
            <CheckSquare className="h-3.5 w-3.5 text-amber-700/80 transition-transform group-hover:scale-110" />
          </span>
          {/* hide affordance — collapses the paper to the header */}
          <span
            role="button"
            tabIndex={-1}
            onClick={event => {
              event.preventDefault();
              event.stopPropagation();
              hidePaper();
            }}
            className="absolute -bottom-2 -right-2 z-30 hidden h-5 w-5 items-center justify-center rounded-full bg-amber-900 text-amber-50 shadow ring-2 ring-background group-hover:flex"
            title="Hide (moves to the header)"
            aria-label="Hide the sticky desk"
          >
            <X className="h-3 w-3" />
          </span>
          {badgeCount > 0 && (
            <span className="absolute -right-2 -top-2 z-20 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-amber-600 px-1 text-[9px] font-black text-amber-50 shadow ring-2 ring-background">
              {badgeCount > 9 ? '9+' : badgeCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent
        side="top"
        align="start"
        sideOffset={14}
        onMouseEnter={clearCloseTimer}
        onMouseLeave={scheduleClose}
        className="w-[330px] border-none bg-transparent p-0 shadow-none sm:w-[370px]"
      >
        <div className="animate-in fade-in-0 zoom-in-90 slide-in-from-bottom-3 origin-bottom-left duration-300 ease-out">
          {/* Sheet of paper */}
          <div className="relative overflow-hidden rounded-[3px] border border-amber-300/90 bg-[linear-gradient(168deg,#FFFDF2_0%,#FEF3C7_62%,#FCE9A8_100%)] text-amber-950 shadow-[0_28px_54px_-20px_rgba(80,52,10,0.62)]">
            {/* paper fibres */}
            <div
              className="pointer-events-none absolute inset-0 opacity-[0.35] mix-blend-multiply"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 20% 10%, rgba(255,255,255,0.7) 0, transparent 45%), radial-gradient(circle at 85% 80%, rgba(180,140,60,0.18) 0, transparent 50%)',
              }}
            />
            {/* ruled lines */}
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 top-12 opacity-45"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(to bottom, transparent 0px, transparent 26px, rgba(170,130,50,0.22) 27px)',
              }}
            />
            {/* tape strip */}
            <div className="absolute -top-2 left-1/2 z-20 h-6 w-24 -translate-x-1/2 -rotate-2 rounded-[2px] bg-white/60 shadow-sm ring-1 ring-white/70" />
            {/* folded corner */}
            <div className="pointer-events-none absolute bottom-0 right-0 h-9 w-9 bg-gradient-to-tl from-amber-500/45 via-amber-300/20 to-transparent" />
            {/* binding margin */}
            <div className="pointer-events-none absolute inset-y-0 left-7 w-px bg-red-400/25" />

            <div className="relative z-10 flex items-center justify-between gap-2 border-b border-amber-900/10 px-4 pb-2 pl-9 pt-5">
              <div className="leading-none">
                <p className="text-[11px] font-black uppercase tracking-[0.16em] text-amber-900">Sticky Desk</p>
                <p className="mt-1 text-[9px] font-bold uppercase tracking-widest text-amber-800/70">
                  {openTaskCount} task{openTaskCount === 1 ? '' : 's'} · {notes.length} note{notes.length === 1 ? '' : 's'}
                </p>
              </div>
              <div className="flex items-center gap-1">
                {pinned && <Pin className="h-3 w-3 rotate-12 text-amber-700" />}
                <button
                  type="button"
                  onClick={hidePaper}
                  className="rounded-full p-1 text-amber-800/70 transition-colors hover:bg-amber-900/10 hover:text-amber-900"
                  title="Hide (moves to the header)"
                  aria-label="Hide the sticky desk"
                >
                  <EyeOff className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clickPinnedRef.current = false;
                    setPinned(false);
                    setOpen(false);
                  }}
                  className="rounded-full p-1 text-amber-800/70 transition-colors hover:bg-amber-900/10 hover:text-amber-900"
                  aria-label="Close the paper"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="relative z-10 max-h-[248px] overflow-y-auto py-2 pl-9 pr-4">
              {feed.length === 0 ? (
                <p className="py-6 text-center text-[11px] font-bold uppercase tracking-widest text-amber-800/60">
                  Nothing on the desk yet
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {feed.map(item => (
                    <li
                      key={item.id}
                      className="group/item animate-in fade-in-0 slide-in-from-right-1 flex items-start gap-2 border-b border-dashed border-amber-900/15 py-1.5 last:border-0 duration-200"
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
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-700/60" />
                      )}
                      <div className="min-w-0 flex-1">
                        {editingId === item.id ? (
                          <div className="flex items-center gap-1">
                            <input
                              autoFocus
                              value={editText}
                              onChange={event => setEditText(event.target.value)}
                              onKeyDown={event => {
                                if (event.key === 'Enter') {
                                  event.preventDefault();
                                  saveEdit(item);
                                }
                                if (event.key === 'Escape') cancelEdit();
                              }}
                              className="min-w-0 flex-1 rounded-[2px] border border-amber-900/20 bg-white/80 px-1.5 py-1 text-[12px] font-bold text-amber-950 focus:border-amber-600 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => saveEdit(item)}
                              disabled={busy || !editText.trim()}
                              className="rounded p-0.5 text-emerald-700 transition-colors hover:bg-emerald-900/10 disabled:opacity-40"
                              title="Save changes"
                              aria-label="Save changes"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={cancelEdit}
                              className="rounded p-0.5 text-amber-800/70 transition-colors hover:bg-amber-900/10"
                              title="Cancel edit"
                              aria-label="Cancel edit"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <p className="truncate text-[12px] font-bold leading-snug">{item.title}</p>
                            {item.detail && (
                              <p className="line-clamp-2 text-[10px] leading-snug text-amber-900/70">{item.detail}</p>
                            )}
                          </>
                        )}
                      </div>
                      {item.meta && editingId !== item.id && (
                        <span className="mt-0.5 shrink-0 rounded-[2px] bg-amber-900/10 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wider text-amber-900/80">
                          {item.meta}
                        </span>
                      )}
                      {editingId !== item.id && (
                        <span className="mt-0.5 flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover/item:opacity-100">
                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            className="rounded p-0.5 text-amber-800/60 transition-colors hover:bg-amber-900/10 hover:text-amber-900"
                            title="Edit this entry"
                            aria-label="Edit this entry"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeItem(item)}
                            className={
                              pendingDeleteId === item.id
                                ? "rounded-[2px] bg-red-700 px-1 py-0.5 text-[8px] font-black uppercase tracking-wider text-white"
                                : "rounded p-0.5 text-amber-800/60 transition-colors hover:bg-red-700/10 hover:text-red-700"
                            }
                            title={pendingDeleteId === item.id ? 'Click again to delete permanently' : 'Delete this entry'}
                            aria-label={pendingDeleteId === item.id ? 'Confirm delete' : 'Delete this entry'}
                          >
                            {pendingDeleteId === item.id ? 'Sure?' : <Trash2 className="h-3 w-3" />}
                          </button>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="relative z-10 border-t border-amber-900/10 pb-4 pl-9 pr-4 pt-2.5">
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
                  className="min-w-0 flex-1 rounded-[2px] border border-amber-900/15 bg-white/45 px-2.5 py-1.5 text-[11px] font-semibold text-amber-950 placeholder:text-amber-800/50 focus:border-amber-600/50 focus:bg-white/80 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => capture('note')}
                  disabled={busy || !draft.trim()}
                  className="rounded-[2px] border border-amber-900/15 bg-white/45 px-2 py-1.5 text-[9px] font-black uppercase tracking-wider text-amber-900 transition-colors hover:bg-white/85 disabled:opacity-40"
                  title="Save as paper note"
                >
                  Note
                </button>
                <button
                  type="button"
                  onClick={() => capture('task')}
                  disabled={busy || !draft.trim()}
                  className="flex items-center gap-1 rounded-[2px] bg-amber-900 px-2 py-1.5 text-[9px] font-black uppercase tracking-wider text-amber-50 transition-colors hover:bg-amber-950 disabled:opacity-40"
                  title="Save as task"
                >
                  {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />}
                  Task
                </button>
              </div>
              {error && <p className="mt-1.5 text-[10px] font-bold text-red-700">{error}</p>}
              <p className="mt-2 text-[8px] font-black uppercase tracking-widest text-amber-800/60">
                Hover an entry to edit or delete
              </p>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
