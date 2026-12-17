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
import { Button } from '@/components/ui/button';
import {
  Check,
  CheckSquare,
  EyeOff,
  GripHorizontal,
  Loader2,
  Minus,
  Move,
  Pencil,
  Pin,
  Plus,
  RotateCcw,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { useStickyDeskHidden } from '@/lib/sticky-desk';
import { cn } from '@/lib/utils';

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

const STORAGE_POS_KEY = 'sgpc_sticky_desk_pos_v2';
const STORAGE_SIZE_KEY = 'sgpc_sticky_desk_size_v2';
const STORAGE_OPEN_KEY = 'sgpc_sticky_desk_open_v2';

const DEFAULT_SIZE = { width: 380, height: 490 };
const MIN_WIDTH = 280;
const MIN_HEIGHT = 240;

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
 * A draggable, resizable floating paper sticky desk that floats over the entire app.
 * Can be freely dragged across the screen, resized via corner handles, minimized to a
 * floating paper thumbnail, or hidden completely into the header chip.
 */
export function StickyNotesPopover() {
  const db = useFirestore();
  const { currentUser, currentUserProfile, currentBranchId, selectedUserIdForAdmin } = useData();
  const branchId = selectedUserIdForAdmin || currentBranchId || currentUserProfile?.branchId || '';

  const [isOpen, setIsOpen] = React.useState(false);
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

  // Position & Size state for floating + resizing
  const [position, setPosition] = React.useState<{ x: number; y: number }>({ x: 24, y: 160 });
  const [size, setSize] = React.useState<{ width: number; height: number }>(DEFAULT_SIZE);
  const [isDragging, setIsDragging] = React.useState(false);
  const [isResizing, setIsResizing] = React.useState(false);

  const dragRef = React.useRef<{
    startX: number;
    startY: number;
    posX: number;
    posY: number;
    hasMoved: boolean;
  }>({ startX: 0, startY: 0, posX: 0, posY: 0, hasMoved: false });

  const resizeRef = React.useRef<{
    startX: number;
    startY: number;
    startW: number;
    startH: number;
  }>({ startX: 0, startY: 0, startW: 0, startH: 0 });

  // Load saved position, size, and open state on mount
  React.useEffect(() => {
    if (typeof window === 'undefined') return;

    // Load Size
    try {
      const savedSize = window.localStorage.getItem(STORAGE_SIZE_KEY);
      if (savedSize) {
        const parsed = JSON.parse(savedSize);
        if (parsed.width && parsed.height) {
          const clampedW = Math.max(MIN_WIDTH, Math.min(window.innerWidth - 32, parsed.width));
          const clampedH = Math.max(MIN_HEIGHT, Math.min(window.innerHeight - 50, parsed.height));
          setSize({ width: clampedW, height: clampedH });
        }
      }
    } catch (_) {}

    // Load Position
    try {
      const savedPos = window.localStorage.getItem(STORAGE_POS_KEY);
      if (savedPos) {
        const parsed = JSON.parse(savedPos);
        if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
          const clampedX = Math.max(8, Math.min(window.innerWidth - 80, parsed.x));
          const clampedY = Math.max(8, Math.min(window.innerHeight - 80, parsed.y));
          setPosition({ x: clampedX, y: clampedY });
        }
      } else {
        // Default position: bottom-left
        const defaultY = Math.max(70, window.innerHeight - 530);
        setPosition({ x: 24, y: defaultY });
      }
    } catch (_) {}

    // Load Open State
    try {
      const savedOpen = window.localStorage.getItem(STORAGE_OPEN_KEY);
      if (savedOpen === '1') setIsOpen(true);
    } catch (_) {}
  }, []);

  // Save open state change
  const handleSetOpen = React.useCallback((open: boolean) => {
    setIsOpen(open);
    try {
      window.localStorage.setItem(STORAGE_OPEN_KEY, open ? '1' : '0');
    } catch (_) {}
  }, []);

  // Global listeners for open/toggle events and Alt+N shortcut
  React.useEffect(() => {
    const handleOpenDesk = () => {
      setHiddenOnDesk(false);
      handleSetOpen(true);
    };

    const handleToggleDesk = () => {
      setHiddenOnDesk(false);
      handleSetOpen(!isOpen);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      // Alt+N toggles the floating sticky desk
      if (e.altKey && (e.key === 'n' || e.key === 'N')) {
        e.preventDefault();
        setHiddenOnDesk(false);
        handleSetOpen(!isOpen);
      }
      // Escape closes open desk if not editing
      if (e.key === 'Escape' && isOpen && !editingId) {
        if (!pinned) handleSetOpen(false);
      }
    };

    const handleWindowResize = () => {
      setPosition(prev => ({
        x: Math.max(8, Math.min(window.innerWidth - 100, prev.x)),
        y: Math.max(8, Math.min(window.innerHeight - 100, prev.y)),
      }));
      setSize(prev => ({
        width: Math.max(MIN_WIDTH, Math.min(window.innerWidth - 32, prev.width)),
        height: Math.max(MIN_HEIGHT, Math.min(window.innerHeight - 40, prev.height)),
      }));
    };

    window.addEventListener('open-sticky-desk', handleOpenDesk);
    window.addEventListener('toggle-sticky-desk', handleToggleDesk);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleWindowResize);

    return () => {
      window.removeEventListener('open-sticky-desk', handleOpenDesk);
      window.removeEventListener('toggle-sticky-desk', handleToggleDesk);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleWindowResize);
    };
  }, [isOpen, editingId, pinned, setHiddenOnDesk, handleSetOpen]);

  // Firestore sync for tasks and notes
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
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : String(err)) || 'Could not complete this task.');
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
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : String(err)) || 'Could not save. Check access permissions.');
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
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : String(err)) || 'Could not update this entry.');
    } finally {
      setBusy(false);
    }
  };

  const removeItem = async (item: FeedItem) => {
    if (!db) return;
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
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : String(err)) || 'Could not delete this entry.');
    } finally {
      setBusy(false);
    }
  };

  const hidePaper = () => {
    handleSetOpen(false);
    setHiddenOnDesk(true);
  };

  // Reset to default size
  const resetSize = () => {
    setSize(DEFAULT_SIZE);
    try {
      window.localStorage.setItem(STORAGE_SIZE_KEY, JSON.stringify(DEFAULT_SIZE));
    } catch (_) {}
  };

  // ----------------------------------------------------
  // Drag handling (Works for both open panel and paper thumbnail)
  // ----------------------------------------------------
  const handleStartDrag = (clientX: number, clientY: number) => {
    setIsDragging(true);
    dragRef.current = {
      startX: clientX,
      startY: clientY,
      posX: position.x,
      posY: position.y,
      hasMoved: false,
    };
  };

  const handlePointerDownDrag = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement)?.closest('button, input, textarea, a, [role="button"]')) {
      return;
    }
    e.preventDefault();
    handleStartDrag(e.clientX, e.clientY);

    const onPointerMove = (ev: PointerEvent) => {
      const dx = ev.clientX - dragRef.current.startX;
      const dy = ev.clientY - dragRef.current.startY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        dragRef.current.hasMoved = true;
      }
      const maxX = Math.max(8, window.innerWidth - (isOpen ? size.width : 70) - 8);
      const maxY = Math.max(8, window.innerHeight - (isOpen ? size.height : 70) - 8);
      const newX = Math.max(8, Math.min(maxX, dragRef.current.posX + dx));
      const newY = Math.max(8, Math.min(maxY, dragRef.current.posY + dy));

      setPosition({ x: newX, y: newY });
    };

    const onPointerUp = () => {
      setIsDragging(false);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      try {
        window.localStorage.setItem(
          STORAGE_POS_KEY,
          JSON.stringify({ x: position.x, y: position.y })
        );
      } catch (_) {}
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  // ----------------------------------------------------
  // Interactive Corner Resize Handling
  // ----------------------------------------------------
  const handlePointerDownResize = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsResizing(true);
    resizeRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startW: size.width,
      startH: size.height,
    };

    const onPointerMove = (ev: PointerEvent) => {
      const dw = ev.clientX - resizeRef.current.startX;
      const dh = ev.clientY - resizeRef.current.startY;
      const maxW = Math.max(MIN_WIDTH, window.innerWidth - position.x - 12);
      const maxH = Math.max(MIN_HEIGHT, window.innerHeight - position.y - 16);

      const nextW = Math.max(MIN_WIDTH, Math.min(maxW, resizeRef.current.startW + dw));
      const nextH = Math.max(MIN_HEIGHT, Math.min(maxH, resizeRef.current.startH + dh));

      setSize({ width: nextW, height: nextH });
    };

    const onPointerUp = () => {
      setIsResizing(false);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      try {
        window.localStorage.setItem(
          STORAGE_SIZE_KEY,
          JSON.stringify({ width: size.width, height: size.height })
        );
      } catch (_) {}
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  // Hidden papers collapse completely into the sticky-desk button in the dashboard header
  if (hiddenOnDesk) return null;

  return (
    <>
      {/* 1. COLLAPSED FLOATING PAPER THUMBNAIL (when !isOpen) */}
      {!isOpen && (
        <div
          style={{
            position: 'fixed',
            left: `${position.x}px`,
            top: `${position.y}px`,
            zIndex: 60,
          }}
          className={cn(
            'no-print select-none touch-none',
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          )}
          onPointerDown={handlePointerDownDrag}
        >
          <div
            onClick={() => {
              if (!dragRef.current.hasMoved) {
                handleSetOpen(true);
              }
            }}
            className="group relative flex h-[74px] w-[66px] -rotate-3 cursor-pointer items-center justify-center rounded-[3px] border border-amber-300/80 bg-[linear-gradient(160deg,#FFFBEB_0%,#FEF3C7_55%,#FDE68A_100%)] p-0 text-amber-900 shadow-[0_16px_32px_-10px_rgba(60,40,10,0.5)] transition-transform duration-200 hover:rotate-0 hover:scale-105 active:scale-95 dark:border-amber-600/60 dark:bg-[linear-gradient(160deg,#2b2110_0%,#3d2e13_55%,#4d3a14_100%)] dark:text-amber-100"
            title="Sticky Desk Notes & Tasks (Click to open, drag to move · Alt+N)"
            aria-label="Open Sticky Desk"
          >
            {/* Tape strip on top */}
            <span className="pointer-events-none absolute -top-2 left-1/2 h-4 w-12 -translate-x-1/2 -rotate-2 rounded-[1px] bg-white/70 shadow-xs ring-1 ring-white/80 dark:bg-white/20 dark:ring-white/30" />

            {/* Ruled lines background */}
            <span
              className="pointer-events-none absolute inset-0 opacity-60 dark:opacity-20"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(to bottom, transparent 0px, transparent 13px, rgba(180,140,60,0.35) 14px)',
              }}
            />

            {/* Handwritten note lines indicator */}
            <span className="relative z-10 flex h-full w-full flex-col items-center justify-center gap-1.5 pt-2">
              <span className="flex flex-col items-center gap-1">
                <span className="h-[2px] w-7 rounded-full bg-amber-800/60 dark:bg-amber-400/60" />
                <span className="h-[2px] w-6 rounded-full bg-amber-800/50 dark:bg-amber-400/50" />
                <span className="h-[2px] w-7 rounded-full bg-amber-800/50 dark:bg-amber-400/50" />
                <span className="h-[2px] w-4 rounded-full bg-amber-800/40 dark:bg-amber-400/40" />
              </span>
              <CheckSquare className="h-3.5 w-3.5 text-amber-800/80 transition-transform group-hover:scale-110 dark:text-amber-300" />
            </span>

            {/* Hide affordance — collapses paper to header */}
            <span
              role="button"
              tabIndex={-1}
              onClick={e => {
                e.preventDefault();
                e.stopPropagation();
                hidePaper();
              }}
              className="absolute -bottom-2 -right-2 z-30 hidden h-5 w-5 items-center justify-center rounded-full bg-amber-900 text-amber-50 shadow-md ring-2 ring-background hover:bg-amber-950 group-hover:flex dark:bg-amber-700"
              title="Hide to header chip"
              aria-label="Hide to header"
            >
              <X className="h-3 w-3" />
            </span>

            {/* Item count badge */}
            {badgeCount > 0 && (
              <span className="absolute -right-2 -top-2 z-20 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-amber-600 px-1 text-[9px] font-black text-amber-50 shadow-sm ring-2 ring-background">
                {badgeCount > 9 ? '9+' : badgeCount}
              </span>
            )}
          </div>
        </div>
      )}

      {/* 2. FULL FLOATING RESIZABLE STICKY NOTE (when isOpen) */}
      {isOpen && (
        <div
          style={{
            position: 'fixed',
            left: `${position.x}px`,
            top: `${position.y}px`,
            width: `${size.width}px`,
            height: `${size.height}px`,
            zIndex: 65,
          }}
          className={cn(
            'no-print flex flex-col font-mono select-none animate-in fade-in-0 zoom-in-95 duration-200',
            isDragging && 'opacity-90',
            isResizing && 'select-none pointer-events-auto'
          )}
        >
          {/* Authentic Paper Container */}
          <div className="relative flex flex-col h-full w-full overflow-hidden rounded-[4px] border border-amber-300/90 bg-[linear-gradient(168deg,#FFFDF2_0%,#FEF3C7_62%,#FCE9A8_100%)] text-amber-950 shadow-[0_28px_56px_-16px_rgba(80,52,10,0.65)] ring-1 ring-amber-400/40 dark:border-amber-700/70 dark:bg-[linear-gradient(168deg,#241c0e_0%,#35260f_62%,#453211_100%)] dark:text-amber-100 dark:shadow-[0_28px_56px_-16px_rgba(0,0,0,0.85)]">
            
            {/* Paper fibres texture */}
            <div
              className="pointer-events-none absolute inset-0 opacity-[0.35] mix-blend-multiply dark:opacity-10"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 20% 10%, rgba(255,255,255,0.7) 0, transparent 45%), radial-gradient(circle at 85% 80%, rgba(180,140,60,0.18) 0, transparent 50%)',
              }}
            />

            {/* Ruled lines */}
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 top-12 opacity-45 dark:opacity-15"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(to bottom, transparent 0px, transparent 26px, rgba(170,130,50,0.22) 27px)',
              }}
            />

            {/* Top Tape strip (Draggable Handle) */}
            <div
              onPointerDown={handlePointerDownDrag}
              className={cn(
                'absolute -top-2 left-1/2 z-30 h-6 w-28 -translate-x-1/2 -rotate-1 rounded-[2px] bg-white/70 shadow-sm ring-1 ring-white/80 transition-opacity hover:bg-white/90 active:bg-white/95 dark:bg-white/20 dark:ring-white/30',
                isDragging ? 'cursor-grabbing' : 'cursor-grab'
              )}
              title="Drag here to move sticky desk across the app"
            >
              <div className="flex h-full w-full items-center justify-center gap-1 opacity-40">
                <span className="h-1 w-1 rounded-full bg-amber-950 dark:bg-amber-100" />
                <span className="h-1 w-1 rounded-full bg-amber-950 dark:bg-amber-100" />
                <span className="h-1 w-1 rounded-full bg-amber-950 dark:bg-amber-100" />
              </div>
            </div>

            {/* Folded corner ornament */}
            <div className="pointer-events-none absolute bottom-0 right-0 h-9 w-9 bg-gradient-to-tl from-amber-500/45 via-amber-300/20 to-transparent dark:from-amber-600/30" />

            {/* Red margin line */}
            <div className="pointer-events-none absolute inset-y-0 left-7 w-px bg-red-400/30 dark:bg-red-400/20" />

            {/* ----------------- HEADER BAR (Draggable) ----------------- */}
            <div
              onPointerDown={handlePointerDownDrag}
              className={cn(
                'relative z-20 flex shrink-0 items-center justify-between gap-2 border-b border-amber-900/15 px-4 pb-2.5 pl-9 pt-5 dark:border-amber-700/30',
                isDragging ? 'cursor-grabbing' : 'cursor-grab'
              )}
            >
              <div className="flex items-center gap-2 leading-none">
                <Move className="h-3 w-3 text-amber-800/50 dark:text-amber-400/50" />
                <div>
                  <div className="flex items-center gap-1.5">
                    <p className="text-[11px] font-black uppercase tracking-[0.16em] text-amber-900 dark:text-amber-200">
                      Sticky Desk
                    </p>
                    <span className="rounded bg-amber-900/10 px-1 py-0.2 text-[8px] font-bold text-amber-900/80 dark:bg-amber-400/10 dark:text-amber-300">
                      Alt+N
                    </span>
                  </div>
                  <p className="mt-1 text-[9px] font-bold uppercase tracking-widest text-amber-800/70 dark:text-amber-400/70">
                    {openTaskCount} task{openTaskCount === 1 ? '' : 's'} · {notes.length} note{notes.length === 1 ? '' : 's'}
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-1">
                {/* Pin button */}
                <button
                  type="button"
                  onClick={() => setPinned(!pinned)}
                  className={cn(
                    'rounded-full p-1 transition-colors hover:bg-amber-900/10 dark:hover:bg-amber-400/10',
                    pinned ? 'text-amber-900 dark:text-amber-200 bg-amber-900/10' : 'text-amber-800/70 dark:text-amber-400/70'
                  )}
                  title={pinned ? 'Pinned (stays open)' : 'Pin sticky note open'}
                  aria-label="Pin sticky note"
                >
                  <Pin className={cn('h-3.5 w-3.5', pinned && 'rotate-45 fill-current text-amber-800 dark:text-amber-300')} />
                </button>

                {/* Reset size button */}
                <button
                  type="button"
                  onClick={resetSize}
                  className="rounded-full p-1 text-amber-800/70 transition-colors hover:bg-amber-900/10 hover:text-amber-900 dark:text-amber-400/70 dark:hover:bg-amber-400/10 dark:hover:text-amber-200"
                  title="Reset size to default (380x490)"
                  aria-label="Reset size"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>

                {/* Minimize to thumbnail button */}
                <button
                  type="button"
                  onClick={() => handleSetOpen(false)}
                  className="rounded-full p-1 text-amber-800/70 transition-colors hover:bg-amber-900/10 hover:text-amber-900 dark:text-amber-400/70 dark:hover:bg-amber-400/10 dark:hover:text-amber-200"
                  title="Minimize to floating paper"
                  aria-label="Minimize sticky note"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>

                {/* Hide to header button */}
                <button
                  type="button"
                  onClick={hidePaper}
                  className="rounded-full p-1 text-amber-800/70 transition-colors hover:bg-amber-900/10 hover:text-amber-900 dark:text-amber-400/70 dark:hover:bg-amber-400/10 dark:hover:text-amber-200"
                  title="Hide into header button"
                  aria-label="Hide sticky note"
                >
                  <EyeOff className="h-3.5 w-3.5" />
                </button>

                {/* Close button */}
                <button
                  type="button"
                  onClick={() => {
                    setPinned(false);
                    handleSetOpen(false);
                  }}
                  className="rounded-full p-1 text-amber-800/70 transition-colors hover:bg-amber-900/10 hover:text-amber-900 dark:text-amber-400/70 dark:hover:bg-amber-400/10 dark:hover:text-amber-200"
                  aria-label="Close sticky note"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* ----------------- FEED LIST (Flex-1 scrollable) ----------------- */}
            <div className="relative z-10 flex-1 min-h-0 overflow-y-auto px-4 pl-9 py-2 custom-scrollbar">
              {feed.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-8 text-center text-amber-800/60 dark:text-amber-400/60">
                  <StickyNote className="h-8 w-8 opacity-40 mb-2" />
                  <p className="text-[11px] font-bold uppercase tracking-widest">
                    Nothing on the desk yet
                  </p>
                  <p className="mt-1 text-[9px] opacity-75">
                    Type below and click Note or Task to pin items
                  </p>
                </div>
              ) : (
                <ul className="space-y-1.5 pb-2">
                  {feed.map(item => (
                    <li
                      key={item.id}
                      className="group/item animate-in fade-in-0 slide-in-from-right-1 flex items-start gap-2 border-b border-dashed border-amber-900/15 py-1.5 last:border-0 duration-200 dark:border-amber-700/25"
                    >
                      {item.kind === 'task' ? (
                        <button
                          type="button"
                          onClick={() => completeTask(item.id)}
                          className="mt-0.5 shrink-0 text-amber-800/70 transition-colors hover:text-emerald-700 dark:text-amber-400/70 dark:hover:text-emerald-400"
                          title="Mark task complete"
                          aria-label="Mark task complete"
                        >
                          <CheckSquare className="h-3.5 w-3.5" />
                        </button>
                      ) : (
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-700/60 dark:bg-amber-400/60" />
                      )}
                      
                      <div className="min-w-0 flex-1 select-text">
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
                              className="min-w-0 flex-1 rounded-[2px] border border-amber-900/20 bg-white/80 px-1.5 py-1 text-[12px] font-bold text-amber-950 focus:border-amber-600 focus:outline-none dark:bg-slate-900/80 dark:text-amber-100 dark:border-amber-600/40"
                            />
                            <button
                              type="button"
                              onClick={() => saveEdit(item)}
                              disabled={busy || !editText.trim()}
                              className="rounded p-0.5 text-emerald-700 transition-colors hover:bg-emerald-900/10 disabled:opacity-40 dark:text-emerald-400"
                              title="Save changes"
                              aria-label="Save changes"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={cancelEdit}
                              className="rounded p-0.5 text-amber-800/70 transition-colors hover:bg-amber-900/10 dark:text-amber-400"
                              title="Cancel edit"
                              aria-label="Cancel edit"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <p className="break-words text-[12px] font-bold leading-snug">
                              {item.title}
                            </p>
                            {item.detail && (
                              <p className="mt-0.5 break-words text-[10px] leading-snug text-amber-900/75 dark:text-amber-300/75">
                                {item.detail}
                              </p>
                            )}
                          </>
                        )}
                      </div>

                      {item.meta && editingId !== item.id && (
                        <span className="mt-0.5 shrink-0 rounded-[2px] bg-amber-900/10 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wider text-amber-900/80 dark:bg-amber-400/15 dark:text-amber-300">
                          {item.meta}
                        </span>
                      )}

                      {editingId !== item.id && (
                        <span className="mt-0.5 flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover/item:opacity-100">
                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            className="rounded p-0.5 text-amber-800/60 transition-colors hover:bg-amber-900/10 hover:text-amber-900 dark:text-amber-400/60 dark:hover:text-amber-200"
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
                                ? 'rounded-[2px] bg-red-700 px-1 py-0.5 text-[8px] font-black uppercase tracking-wider text-white'
                                : 'rounded p-0.5 text-amber-800/60 transition-colors hover:bg-red-700/10 hover:text-red-700 dark:text-amber-400/60'
                            }
                            title={
                              pendingDeleteId === item.id
                                ? 'Click again to delete permanently'
                                : 'Delete this entry'
                            }
                            aria-label={
                              pendingDeleteId === item.id ? 'Confirm delete' : 'Delete this entry'
                            }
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

            {/* ----------------- BOTTOM INPUT BAR ----------------- */}
            <div className="relative z-10 shrink-0 border-t border-amber-900/15 pb-4 pl-9 pr-6 pt-2.5 dark:border-amber-700/30">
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
                  className="min-w-0 flex-1 rounded-[2px] border border-amber-900/15 bg-white/50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-950 placeholder:text-amber-800/50 focus:border-amber-600/50 focus:bg-white/85 focus:outline-none dark:border-amber-700/30 dark:bg-slate-900/50 dark:text-amber-100 dark:placeholder:text-amber-400/40"
                />
                <button
                  type="button"
                  onClick={() => capture('note')}
                  disabled={busy || !draft.trim()}
                  className="rounded-[2px] border border-amber-900/15 bg-white/50 px-2.5 py-1.5 text-[9px] font-black uppercase tracking-wider text-amber-900 transition-colors hover:bg-white/85 disabled:opacity-40 dark:border-amber-700/30 dark:bg-slate-900/50 dark:text-amber-200 dark:hover:bg-slate-900/80"
                  title="Save as paper note"
                >
                  Note
                </button>
                <button
                  type="button"
                  onClick={() => capture('task')}
                  disabled={busy || !draft.trim()}
                  className="flex items-center gap-1 rounded-[2px] bg-amber-900 px-2.5 py-1.5 text-[9px] font-black uppercase tracking-wider text-amber-50 transition-colors hover:bg-amber-950 disabled:opacity-40 dark:bg-amber-700 dark:hover:bg-amber-600"
                  title="Save as task"
                >
                  {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />}
                  Task
                </button>
              </div>

              {error && <p className="mt-1.5 text-[10px] font-bold text-red-700 dark:text-red-400">{error}</p>}
              
              <div className="mt-2 flex items-center justify-between text-[8px] font-black uppercase tracking-widest text-amber-800/60 dark:text-amber-400/60">
                <span>Drag tape to move · Drag corner to resize</span>
                <span>{size.width} × {size.height}</span>
              </div>
            </div>

            {/* ----------------- INTERACTIVE RESIZE HANDLE (Corner) ----------------- */}
            <div
              onPointerDown={handlePointerDownResize}
              onDoubleClick={resetSize}
              className="absolute bottom-0 right-0 z-40 flex h-6 w-6 cursor-nwse-resize items-end justify-end p-1 text-amber-900/60 hover:text-amber-900 active:text-amber-950 dark:text-amber-400/60 dark:hover:text-amber-200"
              title="Drag to resize width and height (Double-click to reset size)"
              aria-label="Resize Sticky Desk"
            >
              <svg width="10" height="10" viewBox="0 0 10 10" className="fill-current">
                <circle cx="8.5" cy="8.5" r="1" />
                <circle cx="8.5" cy="5" r="1" />
                <circle cx="8.5" cy="1.5" r="1" />
                <circle cx="5" cy="8.5" r="1" />
                <circle cx="5" cy="5" r="1" />
                <circle cx="1.5" cy="8.5" r="1" />
              </svg>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
