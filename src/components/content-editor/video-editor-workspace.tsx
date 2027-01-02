'use client';

import * as React from 'react';
import {
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  Layers,
  Mic,
  MicOff,
  Music,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Scissors,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Upload,
  Volume2,
  X,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Grid3X3,
  Camera,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  VolumeX,
  Repeat,
  FlipHorizontal,
  FlipVertical,
  Magnet,
} from 'lucide-react';
import { ModulePublishButton } from '@/components/website-cms/publish-to-website-button';
import {
  getLocalMediaUsageBytes,
  getMediaBlob,
  getProjectStorageKey,
  listMediaBlobs,
  saveMediaBlob,
  type StoredMediaSummary,
} from '@/lib/video-editor-idb';

export type TrackKind = 'video' | 'text' | 'audio';
export type AspectPreset = '16:9' | '9:16' | '1:1' | '4:5';

export interface ClipKeyframe {
  id: string;
  time: number;     // offset in seconds from clip.start (0 .. clip.duration)
  scale: number;    // 0.5 .. 2.0
  opacity: number;  // 0.1 .. 1.0
  offsetX: number;  // px offset relative to 1280px width
  offsetY: number;  // px offset relative to 720px height
}

export interface TimelineClip {
  id: string;
  track: TrackKind;
  name: string;
  mediaType: 'video' | 'image' | 'audio' | 'text';
  src?: string;
  mediaKey?: string; // IndexedDB blob key for persistent offline reload recovery
  start: number;     // seconds on timeline
  duration: number;  // seconds on timeline
  trimIn: number;    // source start offset (seconds)
  speed: number;     // 0.5 .. 2.0
  volume: number;    // 0 .. 1
  opacity: number;   // 0.1 .. 1
  scale: number;     // 0.5 .. 2.0
  exposure: number;  // 50 .. 150 (%)
  contrast: number;  // 50 .. 150 (%)
  saturation: number;// 0 .. 200 (%)
  warmth: number;    // 0 .. 100 (sepia %)
  transition: 'none' | 'fade';
  chromaKey?: boolean;
  chromaTolerance?: number; // 20 .. 120
  vignette?: number; // 0 .. 100
  blur?: number; // 0 .. 12 px
  rotation?: number; // -180 .. 180 deg
  hueRotate?: number; // -180 .. 180 deg
  flipH?: boolean;
  flipV?: boolean;
  objectFit?: 'cover' | 'contain';
  keyframes?: ClipKeyframe[];
  text?: string;
  textSize?: number;
  textPos?: 'top' | 'center' | 'bottom';
  textColor?: string;
  textStyle?: 'box' | 'pill' | 'outline' | 'shadow' | 'highlight';
  textFont?: 'serif' | 'sans' | 'display' | 'mono';
}

export interface EditorProjectState {
  id: string;
  name: string;
  aspect: AspectPreset;
  clips: TimelineClip[];
  updatedAt: string;
}

export interface ExportRecord {
  id: string;
  projectName: string;
  aspect: AspectPreset;
  durationSec: number;
  sizeBytes: number;
  at: string;
  format: string;
  hasAudio?: boolean;
}

const ASPECT_DIMS: Record<AspectPreset, { w: number; h: number; label: string }> = {
  '16:9': { w: 1280, h: 720, label: 'YouTube / Website (16:9)' },
  '9:16': { w: 720, h: 1280, label: 'Reels / Shorts (9:16)' },
  '1:1': { w: 1080, h: 1080, label: 'Square Post (1:1)' },
  '4:5': { w: 864, h: 1080, label: 'Portrait Post (4:5)' },
};

const PRO_LUTS: Array<{
  label: string;
  exposure: number;
  contrast: number;
  saturation: number;
  warmth: number;
  hueRotate: number;
  vignette: number;
}> = [
  { label: 'Original', exposure: 100, contrast: 100, saturation: 100, warmth: 0, hueRotate: 0, vignette: 0 },
  { label: 'Golden Hour', exposure: 106, contrast: 108, saturation: 118, warmth: 26, hueRotate: -6, vignette: 20 },
  { label: 'Royal Heritage', exposure: 103, contrast: 114, saturation: 96, warmth: 22, hueRotate: 0, vignette: 32 },
  { label: 'Film Noir', exposure: 104, contrast: 132, saturation: 0, warmth: 0, hueRotate: 0, vignette: 45 },
  { label: 'Teal & Gold', exposure: 102, contrast: 118, saturation: 120, warmth: 12, hueRotate: -16, vignette: 25 },
  { label: 'Vintage Warm', exposure: 98, contrast: 106, saturation: 85, warmth: 38, hueRotate: 4, vignette: 36 },
  { label: 'Crisp Editorial', exposure: 110, contrast: 116, saturation: 112, warmth: 0, hueRotate: 0, vignette: 0 },
  { label: 'Moody Cinema', exposure: 90, contrast: 122, saturation: 88, warmth: 10, hueRotate: -10, vignette: 52 },
  { label: 'Soft Pastel', exposure: 112, contrast: 92, saturation: 88, warmth: 8, hueRotate: 6, vignette: 10 },
  { label: 'High Contrast B&W', exposure: 108, contrast: 145, saturation: 0, warmth: 0, hueRotate: 0, vignette: 28 },
  { label: 'Sunburst', exposure: 114, contrast: 110, saturation: 132, warmth: 18, hueRotate: -4, vignette: 14 },
  { label: 'Dreamy Glow', exposure: 110, contrast: 96, saturation: 108, warmth: 16, hueRotate: 8, vignette: 24 },
];

const FONT_CSS_MAP: Record<'serif' | 'sans' | 'display' | 'mono', string> = {
  serif: 'Georgia, "Times New Roman", serif',
  sans: 'system-ui, -apple-system, sans-serif',
  display: 'Impact, "Arial Black", system-ui, sans-serif',
  mono: 'ui-monospace, SFMono-Regular, monospace',
};

function wrapCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (!words.length) { out.push(''); continue; }
    let line = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${line} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) line = candidate;
      else { out.push(line); line = words[i]; }
    }
    out.push(line);
  }
  return out;
}

const EXPORTS_KEY = 'sgpc_video_editor_exports_v1';

function uid(prefix = 'clip') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function makeMediaKey(projectId: string, fileName: string): string {
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  return `${projectId}::${uid('asset')}::${safeName}`;
}

function interpolateClipMotion(
  clip: TimelineClip,
  localTime: number
): { scale: number; opacity: number; offsetX: number; offsetY: number } {
  const kfs = clip.keyframes;
  if (!kfs || kfs.length === 0) {
    return { scale: clip.scale, opacity: clip.opacity, offsetX: 0, offsetY: 0 };
  }
  const sorted = [...kfs].sort((a, b) => a.time - b.time);
  const clamped = Math.max(0, localTime);
  if (sorted.length === 1 || clamped <= sorted[0].time) {
    const k = sorted[0];
    return { scale: k.scale, opacity: k.opacity, offsetX: k.offsetX, offsetY: k.offsetY };
  }
  const last = sorted[sorted.length - 1];
  if (clamped >= last.time) {
    return { scale: last.scale, opacity: last.opacity, offsetX: last.offsetX, offsetY: last.offsetY };
  }
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (clamped >= a.time && clamped <= b.time) {
      const span = Math.max(0.0001, b.time - a.time);
      const p = (clamped - a.time) / span;
      return {
        scale: a.scale + (b.scale - a.scale) * p,
        opacity: a.opacity + (b.opacity - a.opacity) * p,
        offsetX: a.offsetX + (b.offsetX - a.offsetX) * p,
        offsetY: a.offsetY + (b.offsetY - a.offsetY) * p,
      };
    }
  }
  return { scale: clip.scale, opacity: clip.opacity, offsetX: 0, offsetY: 0 };
}

function detectExportCapability(): { label: string; hasAudioCodec: boolean; mime: string } {
  if (typeof MediaRecorder === 'undefined') {
    return { label: 'Unsupported in this browser', hasAudioCodec: false, mime: '' };
  }
  const candidates: Array<{ mime: string; label: string; hasAudioCodec: boolean }> = [
    { mime: 'video/webm;codecs=vp9,opus', label: 'WebM VP9 + Opus Audio', hasAudioCodec: true },
    { mime: 'video/webm;codecs=vp8,opus', label: 'WebM VP8 + Opus Audio', hasAudioCodec: true },
    { mime: 'video/webm;codecs=vp9', label: 'WebM VP9 (Video Only)', hasAudioCodec: false },
    { mime: 'video/webm', label: 'WebM Default', hasAudioCodec: false },
  ];
  const hit = candidates.find((c) => MediaRecorder.isTypeSupported(c.mime));
  return hit || { label: 'WebM Fallback', hasAudioCodec: false, mime: 'video/webm' };
}

function waitForVideoSeek(el: HTMLVideoElement, targetTime: number, timeoutMs = 120): Promise<void> {
  if (Math.abs(el.currentTime - targetTime) <= 0.08 && el.readyState >= 2) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      el.removeEventListener('seeked', finish);
      resolve();
    };
    const timer = window.setTimeout(finish, timeoutMs);
    el.addEventListener('seeked', finish, { once: true });
    try {
      el.currentTime = targetTime;
    } catch {
      finish();
    }
  });
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  const ds = Math.floor((s - Math.floor(s)) * 10);
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}.${ds}`;
}

function readExports(): ExportRecord[] {
  try {
    const raw = localStorage.getItem(EXPORTS_KEY);
    return raw ? (JSON.parse(raw) as ExportRecord[]) : [];
  } catch {
    return [];
  }
}

interface Props {
  projectId: string;
  projectName: string;
  watermarkText: string;
  watermarkOpacity: number;
  pendingLibraryAssetKey?: string | null;
  onPendingAssetConsumed?: () => void;
  onProjectSaved?: (summary: { id: string; updatedAt: string }) => void;
}

export function VideoEditorWorkspace({
  projectId,
  projectName,
  watermarkText,
  watermarkOpacity,
  pendingLibraryAssetKey = null,
  onPendingAssetConsumed,
  onProjectSaved,
}: Props) {
  const storageKey = getProjectStorageKey(projectId);
  const [name, setName] = React.useState(projectName);
  const [aspect, setAspect] = React.useState<AspectPreset>('16:9');
  const [clips, setClips] = React.useState<TimelineClip[]>([]);
  const [history, setHistory] = React.useState<TimelineClip[][]>([]);
  const [future, setFuture] = React.useState<TimelineClip[][]>([]);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [playhead, setPlayhead] = React.useState(0);
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [loopPlayback, setLoopPlayback] = React.useState(false);
  const [playbackRate, setPlaybackRate] = React.useState(1);
  const [showSafeGrid, setShowSafeGrid] = React.useState(false);
  const [snapSec, setSnapSec] = React.useState<0 | 0.1 | 0.5>(0.1);
  const [exportQuality, setExportQuality] = React.useState<'draft' | 'standard' | 'hd'>('standard');
  const [exportFps, setExportFps] = React.useState<30 | 60>(30);
  const [bulkCaptions, setBulkCaptions] = React.useState('');
  const [trackState, setTrackState] = React.useState<
    Record<TrackKind, { muted: boolean; hidden: boolean; locked: boolean }>
  >({
    video: { muted: false, hidden: false, locked: false },
    text: { muted: false, hidden: false, locked: false },
    audio: { muted: false, hidden: false, locked: false },
  });
  const [zoom, setZoom] = React.useState(48); // px per second
  const [leftTab, setLeftTab] = React.useState<'media' | 'titles' | 'fx' | 'templates' | 'brand'>('media');
  const [recording, setRecording] = React.useState(false);
  const micRecorderRef = React.useRef<MediaRecorder | null>(null);
  const chromaCanvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const [showWatermark, setShowWatermark] = React.useState(true);
  const [statusMsg, setStatusMsg] = React.useState('');
  const [exportsLog, setExportsLog] = React.useState<ExportRecord[]>([]);
  const [exporting, setExporting] = React.useState(false);
  const [exportProgress, setExportProgress] = React.useState(0);
  const [localUsageBytes, setLocalUsageBytes] = React.useState(0);
  const [libraryAssets, setLibraryAssets] = React.useState<StoredMediaSummary[]>([]);
  const [lastExportUrl, setLastExportUrl] = React.useState('');
  const [uploadingExport, setUploadingExport] = React.useState(false);
  const lastExportBlobRef = React.useRef<Blob | null>(null);

  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const mediaElsRef = React.useRef<Map<string, HTMLVideoElement | HTMLImageElement | HTMLAudioElement>>(new Map());
  const objectUrlsRef = React.useRef<Set<string>>(new Set());
  const rafRef = React.useRef<number | null>(null);
  const lastFrameRef = React.useRef<number>(0);
  const recorderRef = React.useRef<MediaRecorder | null>(null);
  const exportCancelledRef = React.useRef(false);
  const rulerTrackRef = React.useRef<HTMLDivElement | null>(null);
  const dragStateRef = React.useRef<{
    mode: 'scrub' | 'move' | 'trim';
    clipId?: string;
    startClientX: number;
    origStart: number;
    origDuration: number;
    snapshot: TimelineClip[];
    changed: boolean;
  } | null>(null);
  const [exportCapability, setExportCapability] = React.useState<{
    label: string;
    hasAudioCodec: boolean;
    mime: string;
  }>({ label: 'Checking codecs…', hasAudioCodec: false, mime: '' });

  const registerObjectUrl = React.useCallback((url: string) => {
    if (url.startsWith('blob:')) objectUrlsRef.current.add(url);
    return url;
  }, []);

  const releaseAllMedia = React.useCallback(() => {
    mediaElsRef.current.forEach((el) => {
      if (el instanceof HTMLAudioElement || el instanceof HTMLVideoElement) {
        try {
          el.pause();
          el.src = '';
        } catch {
          // Ignore teardown errors
        }
      }
    });
    mediaElsRef.current.clear();
    objectUrlsRef.current.forEach((url) => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Already revoked
      }
    });
    objectUrlsRef.current.clear();
  }, []);

  React.useEffect(() => {
    setExportCapability(detectExportCapability());
  }, []);

  // Load saved project timeline + rehydrate real media blobs from IndexedDB
  React.useEffect(() => {
    let cancelled = false;
    releaseAllMedia();
    setIsPlaying(false);
    setPlayhead(0);
    setSelectedId(null);
    setHistory([]);
    setFuture([]);
    setLastExportUrl('');
    lastExportBlobRef.current = null;
    setName(projectName);
    setExportsLog(readExports());
    void getLocalMediaUsageBytes().then((bytes) => {
      if (!cancelled) setLocalUsageBytes(bytes);
    });
    void listMediaBlobs()
      .then((list) => {
        if (!cancelled) setLibraryAssets(list);
      })
      .catch(() => {
        if (!cancelled) setLibraryAssets([]);
      });
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as EditorProjectState;
        const loadedClips = Array.isArray(parsed.clips) ? parsed.clips : [];
        setClips(loadedClips);
        if (parsed.aspect && parsed.aspect in ASPECT_DIMS) setAspect(parsed.aspect);
        if (parsed.name) setName(parsed.name);
        // Rehydrate real local media blobs from IndexedDB so clips stay playable after refresh!
        setMissingMediaNames([]);
        loadedClips.forEach((c) => {
          if (!c.mediaKey || c.mediaType === 'text') return;
          void getMediaBlob(c.mediaKey)
            .then((entry) => {
              if (cancelled) return;
              if (!entry || !entry.blob) {
                setMissingMediaNames((prev) =>
                  prev.includes(c.name) ? prev : [...prev, c.name]
                );
                return;
              }
              const freshUrl = registerObjectUrl(URL.createObjectURL(entry.blob));
              if (c.mediaType === 'video') {
                const el = document.createElement('video');
                el.src = freshUrl;
                el.muted = true;
                el.playsInline = true;
                el.preload = 'metadata';
                mediaElsRef.current.set(c.id, el);
              } else if (c.mediaType === 'image') {
                const img = new Image();
                img.src = freshUrl;
                mediaElsRef.current.set(c.id, img);
              } else if (c.mediaType === 'audio') {
                const aud = document.createElement('audio');
                aud.src = freshUrl;
                aud.preload = 'metadata';
                mediaElsRef.current.set(c.id, aud);
              }
              setClips((curr) => curr.map((item) => (item.id === c.id ? { ...item, src: freshUrl } : item)));
            })
            .catch(() => {
              if (cancelled) return;
              setMissingMediaNames((prev) =>
                prev.includes(c.name) ? prev : [...prev, c.name]
              );
            });
        });
      } else {
        // Seed one clean editable intro title clip so users immediately see the timeline working
        setClips([
          {
            id: uid('title'),
            track: 'text',
            name: 'School Title Card',
            mediaType: 'text',
            start: 0,
            duration: 5,
            trimIn: 0,
            speed: 1,
            volume: 1,
            opacity: 1,
            scale: 1,
            exposure: 100,
            contrast: 100,
            saturation: 100,
            warmth: 0,
            transition: 'fade',
            text: projectName || 'Baba Ajapal Singh Khalsa Public School',
            textSize: 48,
            textPos: 'center',
            textColor: '#f6e7bd',
          },
        ]);
      }
    } catch {
      setClips([]);
    }
    return () => {
      cancelled = true;
      releaseAllMedia();
    };
  }, [storageKey, projectName, registerObjectUrl, releaseAllMedia]);

  const [missingMediaNames, setMissingMediaNames] = React.useState<string[]>([]);
  const [mediaPersistState, setMediaPersistState] = React.useState<{
    pendingCount: number;
    failedItems: Array<{ name: string; error: string }>;
  }>({ pendingCount: 0, failedItems: [] });
  const [saveState, setSaveState] = React.useState<'idle' | 'saved' | 'error'>('idle');
  const [lastSavedAt, setLastSavedAt] = React.useState<string>('');

  const persistProjectState = React.useCallback(
    (manual = false) => {
      try {
        const updatedAt = new Date().toISOString();
        // Strip ephemeral blob: URLs before writing so projects rely on durable IndexedDB mediaKey refs.
        const durableClips = clips.map((c) =>
          c.src && c.src.startsWith('blob:') ? { ...c, src: undefined } : c
        );
        const serializable: EditorProjectState = {
          id: projectId,
          name,
          aspect,
          clips: durableClips,
          updatedAt,
        };
        localStorage.setItem(storageKey, JSON.stringify(serializable));
        setSaveState('saved');
        setLastSavedAt(updatedAt);
        onProjectSaved?.({ id: projectId, updatedAt });
        if (manual) {
          const mediaWarning =
            mediaPersistState.pendingCount > 0
              ? ` (waiting for ${mediaPersistState.pendingCount} local media file(s) to finish saving)`
              : mediaPersistState.failedItems.length > 0
                ? ` (${mediaPersistState.failedItems.length} local media file(s) failed offline save)`
                : '';
          setStatusMsg(
            `Saved "${name}" (${durableClips.length} clip${durableClips.length === 1 ? '' : 's'}) at ${new Date(updatedAt).toLocaleTimeString()}${mediaWarning}.`
          );
        }
        return true;
      } catch (err) {
        setSaveState('error');
        const msg =
          err instanceof Error && err.name === 'QuotaExceededError'
            ? 'Save failed: Browser storage quota exceeded. Free space in Media Library.'
            : `Save failed: ${err instanceof Error ? err.message : 'Unable to write project state.'}`;
        setStatusMsg(msg);
        return false;
      }
    },
    [projectId, name, aspect, clips, storageKey, onProjectSaved, mediaPersistState]
  );

  // Autosave timeline (debounced)
  React.useEffect(() => {
    const id = window.setTimeout(() => {
      persistProjectState(false);
    }, 350);
    return () => window.clearTimeout(id);
  }, [persistProjectState]);

  const totalDuration = React.useMemo(() => {
    const maxEnd = clips.reduce((acc, c) => Math.max(acc, c.start + c.duration), 0);
    return Math.max(5, Number(maxEnd.toFixed(2)));
  }, [clips]);

  const selectedClip = React.useMemo(
    () => clips.find((c) => c.id === selectedId) || null,
    [clips, selectedId]
  );

  function commitClips(next: TimelineClip[]) {
    setHistory((h) => [...h.slice(-24), clips]);
    setFuture([]);
    setClips(next);
  }

  function undo() {
    if (!history.length) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setFuture((f) => [clips, ...f.slice(0, 24)]);
    setClips(prev);
  }

  function redo() {
    if (!future.length) return;
    const nxt = future[0];
    setFuture((f) => f.slice(1));
    setHistory((h) => [...h.slice(-24), clips]);
    setClips(nxt);
  }

  function updateSelected(patch: Partial<TimelineClip>) {
    if (!selectedId) return;
    setClips((curr) => curr.map((c) => (c.id === selectedId ? { ...c, ...patch } : c)));
  }

  const trackMediaSave = React.useCallback(
    async (mediaKey: string, blob: File | Blob, fileName: string) => {
      setMediaPersistState((curr) => ({ ...curr, pendingCount: curr.pendingCount + 1 }));
      try {
        await saveMediaBlob(mediaKey, blob, fileName);
        const usage = await getLocalMediaUsageBytes();
        setLocalUsageBytes(usage);
        return true;
      } catch (err: unknown) {
        const error = err instanceof Error ? err.message : 'Storage unavailable';
        setMediaPersistState((curr) => ({
          ...curr,
          failedItems: [...curr.failedItems.filter((item) => item.name !== fileName), { name: fileName, error }],
        }));
        setStatusMsg(
          `Imported "${fileName}" for this session, but offline save failed: ${error}`
        );
        return false;
      } finally {
        setMediaPersistState((curr) => ({
          ...curr,
          pendingCount: Math.max(0, curr.pendingCount - 1),
        }));
      }
    },
    []
  );

  async function handleImportFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    const additions: TimelineClip[] = [];
    const saveTasks: Array<Promise<boolean>> = [];
    let videoEnd = clips.filter((c) => c.track === 'video').reduce((a, c) => Math.max(a, c.start + c.duration), 0);
    let audioEnd = clips.filter((c) => c.track === 'audio').reduce((a, c) => Math.max(a, c.start + c.duration), 0);

    for (const file of files) {
      const url = registerObjectUrl(URL.createObjectURL(file));
      const mediaKey = makeMediaKey(projectId, file.name);
      saveTasks.push(trackMediaSave(mediaKey, file, file.name));
      if (file.type.startsWith('video/')) {
        const el = document.createElement('video');
        el.src = url;
        el.muted = true;
        el.playsInline = true;
        el.preload = 'metadata';
        const cid = uid('vid');
        mediaElsRef.current.set(cid, el);
        const clip: TimelineClip = {
          id: cid,
          track: 'video',
          name: file.name,
          mediaType: 'video',
          src: url,
          mediaKey,
          start: videoEnd,
          duration: 6,
          trimIn: 0,
          speed: 1,
          volume: 1,
          opacity: 1,
          scale: 1,
          exposure: 100,
          contrast: 100,
          saturation: 100,
          warmth: 0,
          transition: 'fade',
        };
        el.onloadedmetadata = () => {
          if (Number.isFinite(el.duration) && el.duration > 0.5) {
            setClips((curr) => curr.map((c) => (c.id === cid ? { ...c, duration: Number(el.duration.toFixed(2)) } : c)));
          }
        };
        additions.push(clip);
        videoEnd += 6;
      } else if (file.type.startsWith('image/')) {
        const img = new Image();
        img.src = url;
        const cid = uid('img');
        mediaElsRef.current.set(cid, img);
        additions.push({
          id: cid,
          track: 'video',
          name: file.name,
          mediaType: 'image',
          src: url,
          mediaKey,
          start: videoEnd,
          duration: 4,
          trimIn: 0,
          speed: 1,
          volume: 0,
          opacity: 1,
          scale: 1,
          exposure: 100,
          contrast: 100,
          saturation: 100,
          warmth: 0,
          transition: 'fade',
        });
        videoEnd += 4;
      } else if (file.type.startsWith('audio/')) {
        const aud = document.createElement('audio');
        aud.src = url;
        aud.preload = 'metadata';
        const cid = uid('aud');
        mediaElsRef.current.set(cid, aud);
        const clip: TimelineClip = {
          id: cid,
          track: 'audio',
          name: file.name,
          mediaType: 'audio',
          src: url,
          mediaKey,
          start: audioEnd,
          duration: 8,
          trimIn: 0,
          speed: 1,
          volume: 0.8,
          opacity: 1,
          scale: 1,
          exposure: 100,
          contrast: 100,
          saturation: 100,
          warmth: 0,
          transition: 'none',
        };
        aud.onloadedmetadata = () => {
          if (Number.isFinite(aud.duration) && aud.duration > 0.5) {
            setClips((curr) => curr.map((c) => (c.id === cid ? { ...c, duration: Number(aud.duration.toFixed(2)) } : c)));
          }
        };
        additions.push(clip);
        audioEnd += 8;
      }
    }

    if (additions.length) {
      commitClips([...clips, ...additions]);
      setSelectedId(additions[0].id);
      setStatusMsg(`Imported ${additions.length} local file(s) onto the timeline — saving offline to IndexedDB…`);
      const results = await Promise.all(saveTasks);
      const failedCount = results.filter((ok) => !ok).length;
      if (failedCount === 0) {
        setStatusMsg(`All ${additions.length} imported file(s) verified and saved offline in IndexedDB.`);
      } else {
        setStatusMsg(
          `Warning: ${failedCount} of ${additions.length} file(s) failed to save offline. Timeline changes may not survive refresh.`
        );
      }
    }
  }

  const addClipFromLibrary = React.useCallback(
    async (assetKey: string) => {
      try {
        const entry = await getMediaBlob(assetKey);
        if (!entry?.blob) {
          setStatusMsg('Selected Media Library item is missing from IndexedDB.');
          return;
        }
        const url = registerObjectUrl(URL.createObjectURL(entry.blob));
        const videoEnd = clips
          .filter((c) => c.track === 'video')
          .reduce((a, c) => Math.max(a, c.start + c.duration), 0);
        const audioEnd = clips
          .filter((c) => c.track === 'audio')
          .reduce((a, c) => Math.max(a, c.start + c.duration), 0);

        if (entry.type.startsWith('video/')) {
          const el = document.createElement('video');
          el.src = url;
          el.muted = true;
          el.playsInline = true;
          el.preload = 'metadata';
          const cid = uid('vid');
          mediaElsRef.current.set(cid, el);
          const clip: TimelineClip = {
            id: cid,
            track: 'video',
            name: entry.name,
            mediaType: 'video',
            src: url,
            mediaKey: entry.key,
            start: videoEnd,
            duration: 6,
            trimIn: 0,
            speed: 1,
            volume: 1,
            opacity: 1,
            scale: 1,
            exposure: 100,
            contrast: 100,
            saturation: 100,
            warmth: 0,
            transition: 'fade',
          };
          el.onloadedmetadata = () => {
            if (Number.isFinite(el.duration) && el.duration > 0.5) {
              setClips((curr) =>
                curr.map((c) => (c.id === cid ? { ...c, duration: Number(el.duration.toFixed(2)) } : c))
              );
            }
          };
          commitClips([...clips, clip]);
          setSelectedId(cid);
          setStatusMsg(`Added "${entry.name}" from Media Library onto Video track.`);
        } else if (entry.type.startsWith('image/')) {
          const img = new Image();
          img.src = url;
          const cid = uid('img');
          mediaElsRef.current.set(cid, img);
          const clip: TimelineClip = {
            id: cid,
            track: 'video',
            name: entry.name,
            mediaType: 'image',
            src: url,
            mediaKey: entry.key,
            start: videoEnd,
            duration: 4,
            trimIn: 0,
            speed: 1,
            volume: 0,
            opacity: 1,
            scale: 1,
            exposure: 100,
            contrast: 100,
            saturation: 100,
            warmth: 0,
            transition: 'fade',
          };
          commitClips([...clips, clip]);
          setSelectedId(cid);
          setStatusMsg(`Added "${entry.name}" from Media Library onto Video track.`);
        } else if (entry.type.startsWith('audio/')) {
          const aud = document.createElement('audio');
          aud.src = url;
          aud.preload = 'metadata';
          const cid = uid('aud');
          mediaElsRef.current.set(cid, aud);
          const clip: TimelineClip = {
            id: cid,
            track: 'audio',
            name: entry.name,
            mediaType: 'audio',
            src: url,
            mediaKey: entry.key,
            start: audioEnd,
            duration: 8,
            trimIn: 0,
            speed: 1,
            volume: 0.8,
            opacity: 1,
            scale: 1,
            exposure: 100,
            contrast: 100,
            saturation: 100,
            warmth: 0,
            transition: 'none',
          };
          aud.onloadedmetadata = () => {
            if (Number.isFinite(aud.duration) && aud.duration > 0.5) {
              setClips((curr) =>
                curr.map((c) => (c.id === cid ? { ...c, duration: Number(aud.duration.toFixed(2)) } : c))
              );
            }
          };
          commitClips([...clips, clip]);
          setSelectedId(cid);
          setStatusMsg(`Added "${entry.name}" from Media Library onto Audio track.`);
        } else {
          setStatusMsg(`Unsupported media type: ${entry.type}`);
        }
      } catch (err: unknown) {
        setStatusMsg(
          `Failed to load Media Library item: ${err instanceof Error ? err.message : 'Storage error'}`
        );
      }
    },
    [clips]
  );

  React.useEffect(() => {
    if (!pendingLibraryAssetKey) return;
    void addClipFromLibrary(pendingLibraryAssetKey).finally(() => {
      onPendingAssetConsumed?.();
    });
  }, [pendingLibraryAssetKey, addClipFromLibrary, onPendingAssetConsumed]);

  function addTitlePreset(label: string, text: string, pos: 'top' | 'center' | 'bottom', size = 44) {
    const start = Number(playhead.toFixed(2));
    const clip: TimelineClip = {
      id: uid('txt'),
      track: 'text',
      name: label,
      mediaType: 'text',
      start,
      duration: 4,
      trimIn: 0,
      speed: 1,
      volume: 0,
      opacity: 1,
      scale: 1,
      exposure: 100,
      contrast: 100,
      saturation: 100,
      warmth: 0,
      transition: 'fade',
      text,
      textSize: size,
      textPos: pos,
      textColor: '#f6e7bd',
    };
    commitClips([...clips, clip]);
    setSelectedId(clip.id);
    setStatusMsg(`Added "${label}" at ${fmtTime(start)}.`);
  }

  function splitAtPlayhead() {
    if (!selectedClip) return;
    if (trackState[selectedClip.track].locked) {
      setStatusMsg(`Track "${selectedClip.track}" is locked. Unlock it to split clips.`);
      return;
    }
    if (playhead <= selectedClip.start + 0.25 || playhead >= selectedClip.start + selectedClip.duration - 0.25) {
      setStatusMsg('Move the playhead inside the selected clip to split it.');
      return;
    }
    const leftDur = Number((playhead - selectedClip.start).toFixed(2));
    const rightDur = Number((selectedClip.duration - leftDur).toFixed(2));
    const rightId = uid(selectedClip.mediaType);
    const origEl = mediaElsRef.current.get(selectedClip.id);
    if (origEl && selectedClip.src) {
      if (selectedClip.mediaType === 'video') {
        const clone = document.createElement('video');
        clone.src = selectedClip.src;
        clone.muted = true;
        clone.playsInline = true;
        mediaElsRef.current.set(rightId, clone);
      } else if (selectedClip.mediaType === 'image') {
        const clone = new Image();
        clone.src = selectedClip.src;
        mediaElsRef.current.set(rightId, clone);
      } else if (selectedClip.mediaType === 'audio') {
        const clone = document.createElement('audio');
        clone.src = selectedClip.src;
        mediaElsRef.current.set(rightId, clone);
      }
    }
    const leftClip: TimelineClip = { ...selectedClip, duration: leftDur };
    const rightClip: TimelineClip = {
      ...selectedClip,
      id: rightId,
      name: `${selectedClip.name} (pt 2)`,
      start: playhead,
      duration: rightDur,
      trimIn: Number((selectedClip.trimIn + leftDur * selectedClip.speed).toFixed(2)),
    };
    commitClips(clips.flatMap((c) => (c.id === selectedClip.id ? [leftClip, rightClip] : [c])));
    setSelectedId(rightId);
    setStatusMsg(`Split clip at ${fmtTime(playhead)}.`);
  }

  function duplicateSelected() {
    if (!selectedClip) return;
    if (trackState[selectedClip.track].locked) {
      setStatusMsg(`Track "${selectedClip.track}" is locked. Unlock it to duplicate clips.`);
      return;
    }
    const copyId = uid(selectedClip.mediaType);
    const origEl = mediaElsRef.current.get(selectedClip.id);
    if (origEl && selectedClip.src) {
      if (selectedClip.mediaType === 'video') {
        const c = document.createElement('video'); c.src = selectedClip.src; c.muted = true; c.playsInline = true;
        mediaElsRef.current.set(copyId, c);
      } else if (selectedClip.mediaType === 'image') {
        const c = new Image(); c.src = selectedClip.src;
        mediaElsRef.current.set(copyId, c);
      } else if (selectedClip.mediaType === 'audio') {
        const c = document.createElement('audio'); c.src = selectedClip.src;
        mediaElsRef.current.set(copyId, c);
      }
    }
    const clone: TimelineClip = {
      ...selectedClip,
      id: copyId,
      name: `${selectedClip.name} (copy)`,
      start: Number((selectedClip.start + selectedClip.duration).toFixed(2)),
    };
    commitClips([...clips, clone]);
    setSelectedId(copyId);
  }

  function deleteSelected() {
    if (!selectedId) return;
    const victim = clips.find((c) => c.id === selectedId);
    if (victim && trackState[victim.track].locked) {
      setStatusMsg(`Track "${victim.track}" is locked. Unlock it to delete clips.`);
      return;
    }
    const victimEl = mediaElsRef.current.get(selectedId);
    if (victimEl instanceof HTMLAudioElement || victimEl instanceof HTMLVideoElement) {
      try {
        victimEl.pause();
      } catch {
        // Ignore pause error
      }
    }
    // Keep the underlying IndexedDB blob intact so Undo (Ctrl+Z) and Media Library stay safe.
    // Orphaned blobs are safely cleaned up via Media Library or Project Manager deletion.
    const remaining = clips.filter((c) => c.id !== selectedId);
    commitClips(remaining);
    setSelectedId(null);
  }

  async function handleRelinkMissingFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    let relinked = 0;
    const saveTasks: Array<Promise<boolean>> = [];
    const matchedNames = new Set<string>();
    const updates = new Map<string, { src: string; mediaKey: string }>();

    for (const file of files) {
      const targets = clips.filter(
        (c) =>
          c.mediaType !== 'text' &&
          missingMediaNames.includes(c.name) &&
          (c.name.toLowerCase() === file.name.toLowerCase() || missingMediaNames.length === 1)
      );
      if (!targets.length) continue;
      const url = registerObjectUrl(URL.createObjectURL(file));
      const mediaKey = makeMediaKey(projectId, file.name);
      saveTasks.push(trackMediaSave(mediaKey, file, file.name));
      for (const t of targets) {
        if (t.mediaType === 'video') {
          const el = document.createElement('video');
          el.src = url;
          el.muted = true;
          el.playsInline = true;
          el.preload = 'metadata';
          mediaElsRef.current.set(t.id, el);
        } else if (t.mediaType === 'image') {
          const img = new Image();
          img.src = url;
          mediaElsRef.current.set(t.id, img);
        } else if (t.mediaType === 'audio') {
          const aud = document.createElement('audio');
          aud.src = url;
          aud.preload = 'metadata';
          mediaElsRef.current.set(t.id, aud);
        }
        updates.set(t.id, { src: url, mediaKey });
        matchedNames.add(t.name);
        relinked += 1;
      }
    }

    if (!relinked) {
      setStatusMsg('No selected file matched the missing clip name(s). Select the original file(s) to re-link.');
      return;
    }

    setClips((curr) =>
      curr.map((c) => {
        const u = updates.get(c.id);
        return u ? { ...c, src: u.src, mediaKey: u.mediaKey } : c;
      })
    );
    setMissingMediaNames((prev) => prev.filter((n) => !matchedNames.has(n)));
    setStatusMsg(`Re-linked ${relinked} clip(s) — saving offline to IndexedDB…`);
    const results = await Promise.all(saveTasks);
    if (results.every(Boolean)) {
      setStatusMsg(`Re-linked and verified ${relinked} clip(s) offline in IndexedDB.`);
    }
  }

  function nudgeSelected(deltaSec: number) {
    if (!selectedClip) return;
    if (trackState[selectedClip.track].locked) {
      setStatusMsg(`Track "${selectedClip.track}" is locked. Unlock it to move clips.`);
      return;
    }
    commitClips(
      clips.map((c) =>
        c.id === selectedClip.id ? { ...c, start: Math.max(0, Number((c.start + deltaSec).toFixed(2))) } : c
      )
    );
  }

  // Real browser microphone Voice-Over recorder -> saves to IndexedDB & drops on Audio track
  async function toggleVoiceOver() {
    if (recording && micRecorderRef.current) {
      micRecorderRef.current.stop();
      setRecording(false);
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      setStatusMsg('Microphone recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      micRecorderRef.current = rec;
      const chunks: BlobPart[] = [];
      const startedAt = Number(playhead.toFixed(2));
      rec.ondataavailable = (ev) => { if (ev.data.size > 0) chunks.push(ev.data); };
      rec.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunks, { type: 'audio/webm' });
        const url = registerObjectUrl(URL.createObjectURL(blob));
        const fname = `VoiceOver_${new Date().toISOString().slice(11, 19).replace(/:/g, '-')}.webm`;
        const mediaKey = makeMediaKey(projectId, fname);
        const cid = uid('vo');
        const aud = document.createElement('audio');
        aud.src = url;
        aud.preload = 'metadata';
        mediaElsRef.current.set(cid, aud);
        const clip: TimelineClip = {
          id: cid,
          track: 'audio',
          name: fname,
          mediaType: 'audio',
          src: url,
          mediaKey,
          start: startedAt,
          duration: 5,
          trimIn: 0,
          speed: 1,
          volume: 1,
          opacity: 1,
          scale: 1,
          exposure: 100,
          contrast: 100,
          saturation: 100,
          warmth: 0,
          transition: 'fade',
        };
        aud.onloadedmetadata = () => {
          if (Number.isFinite(aud.duration) && aud.duration > 0.3) {
            setClips((curr) => curr.map((c) => (c.id === cid ? { ...c, duration: Number(aud.duration.toFixed(2)) } : c)));
          }
        };
        commitClips([...clips, clip]);
        setSelectedId(cid);
        setStatusMsg(`Recorded voice-over "${fname}" — saving offline to IndexedDB…`);
        void trackMediaSave(mediaKey, blob, fname).then((ok) => {
          if (ok) {
            setStatusMsg(`Recorded voice-over "${fname}" and verified offline in IndexedDB.`);
          }
        });
      };
      rec.start();
      setRecording(true);
      setStatusMsg('Recording voice-over… Click "Stop Recording" when finished.');
    } catch (err: any) {
      setStatusMsg(`Microphone access denied: ${err?.message || 'Permission required'}`);
    }
  }

  function applyTemplate(preset: 'promo' | 'admissions' | 'event') {
    const mkText = (label: string, text: string, start: number, duration: number, pos: 'top' | 'center' | 'bottom', size: number): TimelineClip => ({
      id: uid('tpl'),
      track: 'text',
      name: label,
      mediaType: 'text',
      start,
      duration,
      trimIn: 0,
      speed: 1,
      volume: 0,
      opacity: 1,
      scale: 1,
      exposure: 100,
      contrast: 100,
      saturation: 100,
      warmth: 0,
      transition: 'fade',
      text,
      textSize: size,
      textPos: pos,
      textColor: '#f6e7bd',
    });

    if (preset === 'admissions') {
      setAspect('9:16');
      commitClips([
        mkText('Opening Hook', 'Admissions Open 2027–28', 0, 4, 'center', 54),
        mkText('Wing Highlights', 'Nursery to Class VIII · English & Punjabi', 4, 4, 'center', 38),
        mkText('Call To Action', 'Enquire Today · baskps.vercel.app', 8, 4, 'bottom', 36),
      ]);
      setStatusMsg('Loaded Admissions Campaign Reel (9:16) template.');
    } else if (preset === 'event') {
      setAspect('16:9');
      commitClips([
        mkText('Event Intro', 'School Event Highlights', 0, 4, 'center', 54),
        mkText('Subtitle', 'Celebrating Talent, Discipline & Chardi Kala', 4, 4, 'bottom', 34),
        mkText('Outro', 'Baba Ajapal Singh Khalsa Public School, Nabha', 8, 4, 'center', 42),
      ]);
      setStatusMsg('Loaded Event Highlight (16:9) template.');
    } else {
      setAspect('16:9');
      commitClips([
        mkText('Heritage Intro', 'Baba Ajapal Singh Khalsa Public School', 0, 4, 'center', 50),
        mkText('Gurmukhi Motto', 'ਅਖਰੀ ਲਿਖਣੁ ਬੋਲਣੁ ਬਾਣਿ', 4, 4, 'center', 48),
        mkText('Location Lower Third', 'S.G.P.C., Sri Amritsar Sahib · Nabha', 8, 4, 'bottom', 36),
      ]);
      setStatusMsg('Loaded School Promo Film (16:9) template.');
    }
    setPlayhead(0);
  }

  function addAutoCaptionsFromScript() {
    const lines = bulkCaptions
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) {
      setStatusMsg('Paste one caption line per row to auto-generate timed subtitle clips.');
      return;
    }
    const perLine = 2.8;
    let cursor = Math.max(0, playhead);
    const additions: TimelineClip[] = lines.map((line, idx) => {
      const clip: TimelineClip = {
        id: uid('cap'),
        track: 'text',
        name: `Caption ${idx + 1}`,
        mediaType: 'text',
        start: Number(cursor.toFixed(2)),
        duration: perLine,
        trimIn: 0,
        speed: 1,
        volume: 0,
        opacity: 1,
        scale: 1,
        exposure: 100,
        contrast: 100,
        saturation: 100,
        warmth: 0,
        transition: 'fade',
        text: line,
        textSize: 34,
        textPos: 'bottom',
        textColor: '#ffffff',
        textStyle: 'pill',
        textFont: 'sans',
      };
      cursor += perLine;
      return clip;
    });
    commitClips([...clips, ...additions]);
    setSelectedId(additions[0].id);
    setBulkCaptions('');
    setStatusMsg(`Generated ${additions.length} timed caption clip(s) starting at ${fmtTime(playhead)}.`);
  }

  function closeTrackGaps() {
    const next: TimelineClip[] = [];
    for (const kind of ['video', 'text', 'audio'] as TrackKind[]) {
      if (trackState[kind].locked) {
        next.push(...clips.filter((c) => c.track === kind));
        continue;
      }
      const sorted = clips.filter((c) => c.track === kind).sort((a, b) => a.start - b.start);
      let cursor = 0;
      for (const c of sorted) {
        next.push({ ...c, start: Number(cursor.toFixed(2)) });
        cursor += c.duration;
      }
    }
    commitClips(next);
    setStatusMsg('Closed all timeline gaps magnetically on unlocked tracks.');
  }

  // Render single composited frame to HTML5 Canvas
  const renderFrame = React.useCallback((t: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { w, h } = ASPECT_DIMS[aspect];
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    // Royal Heritage navy backdrop
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#07142b');
    grad.addColorStop(0.55, '#0e2650');
    grad.addColorStop(1, '#040b18');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle antique gold frame hairline
    ctx.strokeStyle = 'rgba(230, 201, 127, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, w - 36, h - 36);

    // Draw active video/image clips
    const activeVisuals = trackState.video.hidden
      ? []
      : clips.filter((c) => c.track === 'video' && t >= c.start && t <= c.start + c.duration);
    for (const c of activeVisuals) {
      const el = mediaElsRef.current.get(c.id);
      if (!el) continue;
      const local = Math.max(0, t - c.start);
      const motion = interpolateClipMotion(c, local);
      const ox = motion.offsetX * (w / 1280);
      const oy = motion.offsetY * (h / 720);
      let fadeAlpha = 1;
      if (c.transition === 'fade') {
        if (local < 0.45) fadeAlpha = Math.max(0, local / 0.45);
        else if (local > c.duration - 0.45) fadeAlpha = Math.max(0, (c.duration - local) / 0.45);
      }

      const filterParts = [
        `brightness(${c.exposure}%)`,
        `contrast(${c.contrast}%)`,
        `saturate(${c.saturation}%)`,
        `sepia(${c.warmth}%)`,
        c.hueRotate ? `hue-rotate(${c.hueRotate}deg)` : '',
        c.blur ? `blur(${c.blur}px)` : '',
      ].filter(Boolean).join(' ');

      const drawTransform = (iw: number, ih: number, drawFn: (dw: number, dh: number) => void) => {
        const baseFit = c.objectFit === 'contain' ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih);
        const fit = baseFit * motion.scale;
        const dw = iw * fit;
        const dh = ih * fit;
        ctx.save();
        ctx.globalAlpha = motion.opacity * fadeAlpha;
        ctx.filter = filterParts;
        ctx.translate(w / 2 + ox, h / 2 + oy);
        if (c.rotation) ctx.rotate((c.rotation * Math.PI) / 180);
        if (c.flipH || c.flipV) ctx.scale(c.flipH ? -1 : 1, c.flipV ? -1 : 1);
        drawFn(dw, dh);
        ctx.restore();
        if (c.vignette && c.vignette > 0) {
          ctx.save();
          const vGrad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.72);
          vGrad.addColorStop(0, 'rgba(0,0,0,0)');
          vGrad.addColorStop(1, `rgba(0,0,0,${Math.min(0.88, c.vignette / 100)})`);
          ctx.fillStyle = vGrad;
          ctx.fillRect(0, 0, w, h);
          ctx.restore();
        }
      };

      if (c.mediaType === 'video' && el instanceof HTMLVideoElement) {
        const want = Math.max(0, c.trimIn + (t - c.start) * c.speed);
        if (Math.abs(el.currentTime - want) > 0.14) {
          try { el.currentTime = want; } catch { /* ignore */ }
        }
        if (el.readyState >= 2) {
          const iw = el.videoWidth || w;
          const ih = el.videoHeight || h;
          drawTransform(iw, ih, (dw, dh) => {
            if (c.chromaKey) {
              if (!chromaCanvasRef.current) chromaCanvasRef.current = document.createElement('canvas');
              const oc = chromaCanvasRef.current;
              const sw = Math.max(1, Math.round(dw));
              const sh = Math.max(1, Math.round(dh));
              oc.width = sw;
              oc.height = sh;
              const octx = oc.getContext('2d', { willReadFrequently: true });
              if (octx) {
                octx.drawImage(el, 0, 0, sw, sh);
                const imgData = octx.getImageData(0, 0, sw, sh);
                const d = imgData.data;
                const tol = c.chromaTolerance ?? 55;
                for (let i = 0; i < d.length; i += 4) {
                  const r = d[i], g = d[i + 1], b = d[i + 2];
                  if (g > 85 && g - Math.max(r, b) > tol) d[i + 3] = 0;
                }
                octx.putImageData(imgData, 0, 0);
                ctx.drawImage(oc, -dw / 2, -dh / 2);
              }
            } else {
              ctx.drawImage(el, -dw / 2, -dh / 2, dw, dh);
            }
          });
        }
      } else if (c.mediaType === 'image' && el instanceof HTMLImageElement && el.complete && el.naturalWidth) {
        drawTransform(el.naturalWidth, el.naturalHeight, (dw, dh) => {
          ctx.drawImage(el, -dw / 2, -dh / 2, dw, dh);
        });
      }
    }

    // Draw active text & kinetic multi-line caption clips
    const activeTexts = trackState.text.hidden
      ? []
      : clips.filter((c) => c.track === 'text' && t >= c.start && t <= c.start + c.duration);
    for (const c of activeTexts) {
      const local = Math.max(0, t - c.start);
      const motion = interpolateClipMotion(c, local);
      const ox = motion.offsetX * (w / 1280);
      const oy = motion.offsetY * (h / 720);
      let fadeAlpha = 1;
      if (c.transition === 'fade') {
        if (local < 0.35) fadeAlpha = Math.max(0, local / 0.35);
        else if (local > c.duration - 0.35) fadeAlpha = Math.max(0, (c.duration - local) / 0.35);
      }
      const label = (c.text || '').trim();
      if (!label) continue;
      ctx.save();
      ctx.globalAlpha = motion.opacity * fadeAlpha;
      const fontSize = Math.max(18, Math.round((c.textSize || 44) * (w / 1280) * motion.scale));
      const fontFamily = FONT_CSS_MAP[c.textFont || 'serif'];
      ctx.font = `700 ${fontSize}px ${fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const maxTextW = w * 0.82;
      const lines = wrapCanvasText(ctx, label, maxTextW);
      const lineH = fontSize * 1.24;
      const totalH = lines.length * lineH;
      const longestW = Math.min(w * 0.9, Math.max(...lines.map((l) => ctx.measureText(l).width)));
      const centerY = (c.textPos === 'top' ? h * 0.16 : c.textPos === 'bottom' ? h * 0.82 : h * 0.5) + oy;
      const cx = w / 2 + ox;
      const style = c.textStyle || 'box';

      if (style === 'box' || style === 'pill' || style === 'highlight') {
        const padX = fontSize * 0.7;
        const padY = fontSize * 0.42;
        const rw = longestW + padX * 2;
        const rh = totalH + padY * 2;
        ctx.fillStyle = style === 'highlight' ? '#f6c445' : style === 'pill' ? 'rgba(9,16,32,0.82)' : 'rgba(4,11,24,0.62)';
        if (style === 'pill' && typeof ctx.roundRect === 'function') {
          ctx.beginPath();
          ctx.roundRect(cx - rw / 2, centerY - rh / 2, rw, rh, fontSize * 0.65);
          ctx.fill();
        } else {
          ctx.fillRect(cx - rw / 2, centerY - rh / 2, rw, rh);
        }
        if (style === 'box') {
          ctx.strokeStyle = 'rgba(230, 201, 127, 0.55)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(cx - rw / 2, centerY - rh / 2, rw, rh);
        }
      }

      const startY = centerY - totalH / 2 + lineH / 2;
      lines.forEach((line, idx) => {
        const ly = startY + idx * lineH;
        if (style === 'outline') {
          ctx.lineWidth = Math.max(3, Math.round(fontSize * 0.14));
          ctx.strokeStyle = 'rgba(0,0,0,0.88)';
          ctx.strokeText(line, cx, ly, maxTextW);
        } else if (style === 'shadow') {
          ctx.shadowColor = 'rgba(0,0,0,0.85)';
          ctx.shadowBlur = 12;
          ctx.shadowOffsetY = 4;
        }
        ctx.fillStyle = style === 'highlight' ? '#0f172a' : (c.textColor || '#f6e7bd');
        ctx.fillText(line, cx, ly, maxTextW);
      });
      ctx.restore();
    }

    // Sync audio playback with speed & drift correction
    if (isPlaying || exporting) {
      for (const c of clips) {
        if (c.track !== 'audio') continue;
        const el = mediaElsRef.current.get(c.id);
        if (!(el instanceof HTMLAudioElement)) continue;
        if (trackState.audio.muted) {
          el.muted = true;
          if (!el.paused) el.pause();
          continue;
        }
        el.muted = false;
        el.volume = Math.max(0, Math.min(1, c.volume));
        el.playbackRate = Math.max(0.25, Math.min(4, c.speed || 1));
        if (t >= c.start && t <= c.start + c.duration) {
          const wantAudio = Math.max(0, c.trimIn + (t - c.start) * (c.speed || 1));
          if (Math.abs(el.currentTime - wantAudio) > 0.18) {
            try { el.currentTime = wantAudio; } catch { /* ignore */ }
          }
          if (el.paused) el.play().catch(() => {});
        } else if (!el.paused) {
          el.pause();
        }
      }
    }

    // Protected SGPC Ledger Watermark Overlay
    if (showWatermark && watermarkText.trim()) {
      ctx.save();
      ctx.globalAlpha = Math.max(0.15, Math.min(1, watermarkOpacity / 100));
      ctx.font = `700 ${Math.round(w * 0.017)}px system-ui, sans-serif`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      const pad = 28;
      const txt = watermarkText.trim();
      const mw = ctx.measureText(txt).width + 24;
      ctx.fillStyle = 'rgba(4, 11, 24, 0.55)';
      ctx.fillRect(w - pad - mw, h - pad - 34, mw, 32);
      ctx.fillStyle = '#f6e7bd';
      ctx.fillText(txt, w - pad - 12, h - pad - 10);
      ctx.restore();
    }
  }, [aspect, clips, exporting, isPlaying, showWatermark, trackState, watermarkOpacity, watermarkText]);

  function grabCoverFramePng() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderFrame(playhead);
    canvas.toBlob((blob) => {
      if (!blob) {
        setStatusMsg('Unable to grab current frame.');
        return;
      }
      const dlUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = `${name.replace(/[^a-z0-9-_]+/gi, '_') || 'sgpc-video'}_cover_${playhead.toFixed(1)}s.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(dlUrl), 3000);
      setStatusMsg(`Saved cover frame PNG at ${fmtTime(playhead)}.`);
    }, 'image/png');
  }

  // Keyboard shortcuts: Space (play/pause), S (split), Delete (remove), Ctrl/Cmd+Z (undo/redo)
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') { e.preventDefault(); setIsPlaying((v) => !v); }
      else if (e.key.toLowerCase() === 's' && !e.ctrlKey && !e.metaKey) { splitAtPlayhead(); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) { deleteSelected(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && e.shiftKey) { e.preventDefault(); redo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Redraw whenever playhead / clips / watermark change
  React.useEffect(() => {
    renderFrame(playhead);
  }, [playhead, renderFrame]);

  // Playback loop
  React.useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      mediaElsRef.current.forEach((el) => {
        if (el instanceof HTMLAudioElement) el.pause();
      });
      return;
    }
    lastFrameRef.current = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastFrameRef.current) / 1000) * playbackRate;
      lastFrameRef.current = now;
      setPlayhead((p) => {
        const next = p + dt;
        if (next >= totalDuration) {
          if (loopPlayback) return 0;
          setIsPlaying(false);
          return totalDuration;
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, loopPlayback, playbackRate, totalDuration]);

  // Timeline pointer drag: scrub playhead, move clips, and trim right edge
  React.useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const ds = dragStateRef.current;
      if (!ds) return;
      if (ds.mode === 'scrub') {
        const ruler = rulerTrackRef.current;
        if (!ruler) return;
        const rect = ruler.getBoundingClientRect();
        const x = e.clientX - rect.left;
        setPlayhead(Math.max(0, Math.min(totalDuration, Number((x / zoom).toFixed(2)))));
        return;
      }
      const deltaSec = (e.clientX - ds.startClientX) / zoom;
      const snappedDelta = snapSec > 0 ? Math.round(deltaSec / snapSec) * snapSec : deltaSec;
      if (Math.abs(snappedDelta) > 0) ds.changed = true;
      if (ds.mode === 'move' && ds.clipId) {
        const nextStart = Math.max(0, Number((ds.origStart + snappedDelta).toFixed(1)));
        setClips((curr) =>
          curr.map((c) => (c.id === ds.clipId ? { ...c, start: nextStart } : c))
        );
      } else if (ds.mode === 'trim' && ds.clipId) {
        const nextDur = Math.max(0.5, Number((ds.origDuration + snappedDelta).toFixed(1)));
        setClips((curr) =>
          curr.map((c) => (c.id === ds.clipId ? { ...c, duration: nextDur } : c))
        );
      }
    };
    const onUp = () => {
      const ds = dragStateRef.current;
      dragStateRef.current = null;
      if (ds && (ds.mode === 'move' || ds.mode === 'trim') && ds.changed) {
        setHistory((h) => [...h.slice(-24), ds.snapshot]);
        setFuture([]);
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [snapSec, totalDuration, zoom]);

  // Real browser-side WebM export via canvas.captureStream() + Web Audio mixing + MediaRecorder
  async function handleExportWebM() {
    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === 'undefined') {
      setStatusMsg('Your browser does not support MediaRecorder WebM export.');
      return;
    }
    exportCancelledRef.current = false;
    setIsPlaying(false);
    setExporting(true);
    setExportProgress(0);
    setStatusMsg('Preparing video & audio tracks for WebM export…');

    let audioCtx: AudioContext | null = null;
    const scheduledSources: AudioBufferSourceNode[] = [];
    const audioWarnings: string[] = [];
    let mixedAudioCount = 0;

    try {
      const targetBitrate =
        exportQuality === 'hd' ? 8_000_000 : exportQuality === 'draft' ? 2_000_000 : 4_000_000;
      const targetFps = exportFps;
      const canvasStream = canvas.captureStream(targetFps);
      const outputTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

      // Decode & mix timeline audio clips (and unmuted video clips) via Web Audio API
      // so MediaRecorder embeds a real Opus audio track synchronized with timeline timing.
      const AudioCtxCtor =
        typeof window !== 'undefined'
          ? window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
          : undefined;

      const audioCandidates = clips.filter(
        (c) =>
          (c.mediaType === 'audio' || c.mediaType === 'video') &&
          !trackState[c.track].muted &&
          (c.volume ?? 0) > 0 &&
          (c.mediaKey || c.src)
      );

      if (AudioCtxCtor && audioCandidates.length > 0) {
        audioCtx = new AudioCtxCtor();
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume();
        }
        const dest = audioCtx.createMediaStreamDestination();
        const decodedEntries: Array<{ clip: TimelineClip; buffer: AudioBuffer }> = [];

        for (const c of audioCandidates) {
          try {
            let arrayBuf: ArrayBuffer | null = null;
            if (c.mediaKey) {
              const stored = await getMediaBlob(c.mediaKey);
              if (stored?.blob) {
                arrayBuf = await stored.blob.arrayBuffer();
              }
            }
            if (!arrayBuf && c.src) {
              const resp = await fetch(c.src);
              if (resp.ok) {
                arrayBuf = await resp.arrayBuffer();
              }
            }
            if (!arrayBuf) {
              audioWarnings.push(c.name);
              continue;
            }
            const buffer = await audioCtx.decodeAudioData(arrayBuf.slice(0));
            decodedEntries.push({ clip: c, buffer });
          } catch {
            // Video files without an audio stream fail decodeAudioData; only warn for explicit audio clips.
            if (c.mediaType === 'audio') {
              audioWarnings.push(c.name);
            }
          }
        }

        if (decodedEntries.length > 0) {
          const baseTime = audioCtx.currentTime + 0.08;
          for (const { clip: c, buffer } of decodedEntries) {
            const source = audioCtx.createBufferSource();
            source.buffer = buffer;
            const speed = Math.max(0.25, Math.min(4, c.speed || 1));
            source.playbackRate.value = speed;

            const gain = audioCtx.createGain();
            const targetVol = Math.max(0, Math.min(1, c.volume ?? 1));
            const startAt = baseTime + Math.max(0, c.start);
            const offset = Math.max(0, Math.min(buffer.duration - 0.01, c.trimIn || 0));
            const maxSourceDur = Math.max(0.05, (buffer.duration - offset) / speed);
            const playDur = Math.min(Math.max(0.05, c.duration), maxSourceDur);

            if (c.transition === 'fade' && playDur > 0.2) {
              const fadeSec = Math.min(0.45, playDur / 3);
              gain.gain.setValueAtTime(0.0001, startAt);
              gain.gain.linearRampToValueAtTime(targetVol, startAt + fadeSec);
              gain.gain.setValueAtTime(targetVol, Math.max(startAt + fadeSec, startAt + playDur - fadeSec));
              gain.gain.linearRampToValueAtTime(0.0001, startAt + playDur);
            } else {
              gain.gain.setValueAtTime(targetVol, startAt);
            }

            source.connect(gain);
            gain.connect(dest);
            source.start(startAt, offset, playDur);
            scheduledSources.push(source);
            mixedAudioCount += 1;
          }
          outputTracks.push(...dest.stream.getAudioTracks());
        }
      }

      const combinedStream = new MediaStream(outputTracks);
      const preferredMimes =
        mixedAudioCount > 0
          ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
          : ['video/webm;codecs=vp9', 'video/webm'];
      const mime = preferredMimes.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';

      const recorder = new MediaRecorder(combinedStream, {
        mimeType: mime,
        videoBitsPerSecond: targetBitrate,
        ...(mixedAudioCount > 0 ? { audioBitsPerSecond: 128_000 } : {}),
      });
      recorderRef.current = recorder;
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const done = new Promise<Blob>((resolve, reject) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
        recorder.onerror = (ev) => {
          const recErr = (ev as unknown as { error?: Error }).error;
          reject(recErr || new Error('MediaRecorder encountered an encoding error.'));
        };
      });

      setStatusMsg(
        mixedAudioCount > 0
          ? `Rendering video + ${mixedAudioCount} mixed audio track(s)…`
          : 'Rendering video with Canvas + MediaRecorder…'
      );

      recorder.start(100);
      const fps = targetFps;
      const frameIntervalMs = 1000 / fps;
      const exportStartMs = performance.now();
      const totalDurationMs = totalDuration * 1000;

      while (!exportCancelledRef.current) {
        const elapsedMs = performance.now() - exportStartMs;
        const t = Math.min(totalDuration, elapsedMs / 1000);
        // Ensure active video elements have actually seeked before capturing the frame
        const seekWaiters: Array<Promise<void>> = [];
        for (const c of clips) {
          if (c.track === 'video' && c.mediaType === 'video' && t >= c.start && t <= c.start + c.duration) {
            const el = mediaElsRef.current.get(c.id);
            if (el instanceof HTMLVideoElement) {
              const want = Math.max(0, c.trimIn + (t - c.start) * (c.speed || 1));
              seekWaiters.push(waitForVideoSeek(el, want, 120));
            }
          }
        }
        if (seekWaiters.length) {
          await Promise.all(seekWaiters);
        }
        renderFrame(t);
        setExportProgress(Math.min(100, Math.round((elapsedMs / Math.max(1, totalDurationMs)) * 100)));
        if (elapsedMs >= totalDurationMs) break;
        const nextFrameAt = exportStartMs + (Math.floor(elapsedMs / frameIntervalMs) + 1) * frameIntervalMs;
        const waitMs = Math.max(4, Math.min(frameIntervalMs, nextFrameAt - performance.now()));
        await new Promise((r) => setTimeout(r, waitMs));
      }

      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
      const blob = await done;

      if (exportCancelledRef.current) {
        setStatusMsg('Export cancelled.');
      } else if (blob.size === 0) {
        setStatusMsg('Export failed: Browser produced an empty WebM file.');
      } else {
        lastExportBlobRef.current = blob;
        const dlUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = dlUrl;
        a.download = `${name.replace(/[^a-z0-9-_]+/gi, '_') || 'sgpc-video'}.webm`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(dlUrl), 3000);

        const rec: ExportRecord = {
          id: uid('exp'),
          projectName: name,
          aspect,
          durationSec: totalDuration,
          sizeBytes: blob.size,
          at: new Date().toISOString(),
          format:
            mixedAudioCount > 0
              ? `WebM (${targetFps} FPS · ${exportQuality.toUpperCase()} · VP9/Opus Audio)`
              : `WebM (${targetFps} FPS · ${exportQuality.toUpperCase()} · Video Only)`,
          hasAudio: mixedAudioCount > 0,
        };
        const updated = [rec, ...exportsLog].slice(0, 20);
        setExportsLog(updated);
        try {
          localStorage.setItem(EXPORTS_KEY, JSON.stringify(updated));
        } catch (storageErr) {
          audioWarnings.push(
            `export log not saved (${storageErr instanceof Error ? storageErr.message : 'storage full'})`
          );
        }
        const warnSuffix = audioWarnings.length
          ? ` (Audio skipped/warning: ${audioWarnings.join(', ')})`
          : '';
        setStatusMsg(
          `Exported ${(blob.size / 1048576).toFixed(2)} MB WebM${mixedAudioCount > 0 ? ` with ${mixedAudioCount} mixed audio track(s)` : ' (video only)'}${warnSuffix}.`
        );
      }
    } catch (err: unknown) {
      setStatusMsg(`Export failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      for (const s of scheduledSources) {
        try {
          s.stop();
        } catch {
          // Source already ended
        }
      }
      if (audioCtx && audioCtx.state !== 'closed') {
        try {
          await audioCtx.close();
        } catch {
          // Ignore close errors during teardown
        }
      }
      setExporting(false);
      recorderRef.current = null;
    }
  }

  async function handleUploadLastExport() {
    const blob = lastExportBlobRef.current;
    if (!blob) {
      setStatusMsg('Export a WebM video first before uploading to Supabase Storage.');
      return;
    }
    setUploadingExport(true);
    setStatusMsg('Uploading exported WebM to Supabase Storage (website-media)…');
    try {
      const { getAuth } = await import('firebase/auth');
      const liveUser = getAuth().currentUser;
      if (!liveUser || typeof liveUser.getIdToken !== 'function') {
        throw new Error('Sign in required to upload to Website CMS.');
      }
      const filename = `${name.replace(/[^a-z0-9-_]+/gi, '_') || 'sgpc-video'}.webm`;
      const makeForm = () => {
        const f = new FormData();
        f.append('file', new File([blob], filename, { type: 'video/webm' }));
        f.append('folder', 'videos');
        return f;
      };
      const token = await liveUser.getIdToken();
      let res = await fetch('/api/website-cms/media-upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: makeForm(),
      });
      if (res.status === 401) {
        const freshToken = await liveUser.getIdToken(true);
        res = await fetch('/api/website-cms/media-upload', {
          method: 'POST',
          headers: { Authorization: `Bearer ${freshToken}` },
          body: makeForm(),
        });
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success || !data?.publicUrl) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      setLastExportUrl(data.publicUrl);
      setStatusMsg('Export uploaded to Supabase Storage — click "Direct Publish" to publish it live.');
    } catch (err: unknown) {
      setStatusMsg(`Upload failed: ${err instanceof Error ? err.message : 'Unable to upload export.'}`);
    } finally {
      setUploadingExport(false);
    }
  }

  const timelineWidth = Math.max(760, Math.ceil((totalDuration + 2) * zoom));
  const tracks: Array<{ key: TrackKind; label: string; color: string }> = [
    { key: 'video', label: 'Video / Image', color: 'bg-sky-600/85 border-sky-300/60' },
    { key: 'text', label: 'Titles / Subtitles', color: 'bg-amber-600/85 border-amber-300/60' },
    { key: 'audio', label: 'Audio / Music', color: 'bg-emerald-600/85 border-emerald-300/60' },
  ];

  return (
    <div className="rounded-2xl border border-slate-800 bg-[#0b1220] text-slate-100 shadow-2xl overflow-hidden flex flex-col">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0f172a] px-4 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <Film className="w-4 h-4 text-amber-400 shrink-0" />
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-label="Project name"
            className="bg-transparent text-sm font-bold text-white outline-none border border-transparent focus:border-slate-700 rounded px-1.5 py-0.5 truncate max-w-[240px]"
          />
          <select
            value={aspect}
            onChange={(e) => setAspect(e.target.value as AspectPreset)}
            className="h-8 rounded-lg border border-slate-700 bg-slate-900 px-2 text-xs font-semibold text-slate-200"
          >
            {(Object.keys(ASPECT_DIMS) as AspectPreset[]).map((k) => (
              <option key={k} value={k}>{ASPECT_DIMS[k].label}</option>
            ))}
          </select>
          <select
            aria-label="Export quality"
            value={exportQuality}
            onChange={(e) => setExportQuality(e.target.value as 'draft' | 'standard' | 'hd')}
            className="h-8 rounded-lg border border-slate-700 bg-slate-900 px-2 text-xs font-semibold text-slate-200"
          >
            <option value="draft">Draft (2M)</option>
            <option value="standard">Standard (4M)</option>
            <option value="hd">HD (8M)</option>
          </select>
          <select
            aria-label="Export frame rate"
            value={exportFps}
            onChange={(e) => setExportFps(Number(e.target.value) as 30 | 60)}
            className="h-8 rounded-lg border border-slate-700 bg-slate-900 px-2 text-xs font-semibold text-slate-200"
          >
            <option value={30}>30 FPS</option>
            <option value={60}>60 FPS</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={undo} disabled={!history.length} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 hover:bg-slate-800 disabled:opacity-40" title="Undo"><Undo2 className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={redo} disabled={!future.length} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 hover:bg-slate-800 disabled:opacity-40" title="Redo"><Redo2 className="w-3.5 h-3.5" /></button>
          <button
            type="button"
            onClick={() => persistProjectState(true)}
            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
              saveState === 'error' || mediaPersistState.failedItems.length > 0
                ? 'border-rose-500 text-rose-300 hover:bg-rose-950/50'
                : 'border-slate-700 hover:bg-slate-800'
            }`}
            title={
              mediaPersistState.pendingCount > 0
                ? `Saving ${mediaPersistState.pendingCount} local media file(s)…`
                : lastSavedAt
                  ? `Last saved ${new Date(lastSavedAt).toLocaleTimeString()}`
                  : 'Save project now'
            }
          >
            <Save className="w-3.5 h-3.5" /> {saveState === 'error' ? 'Retry Save' : 'Save'}
          </button>
          {mediaPersistState.pendingCount > 0 && (
            <span className="inline-flex h-8 items-center rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 text-[10px] font-bold text-amber-200">
              Saving media ({mediaPersistState.pendingCount})…
            </span>
          )}
          {exporting ? (
            <button
              type="button"
              onClick={() => {
                exportCancelledRef.current = true;
                try {
                  if (recorderRef.current && recorderRef.current.state !== 'inactive') {
                    recorderRef.current.stop();
                  }
                } catch {
                  // Recorder already stopped
                }
              }}
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-rose-600 px-3 text-xs font-bold text-white"
            >
              <X className="w-3.5 h-3.5" /> Cancel ({exportProgress}%)
            </button>
          ) : (
            <button type="button" onClick={() => void handleExportWebM()} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-xs font-bold text-slate-950 hover:bg-amber-400">
              <Download className="w-3.5 h-3.5" /> Export WebM
            </button>
          )}
          {lastExportBlobRef.current && !exporting && (
            <button
              type="button"
              disabled={uploadingExport}
              onClick={() => void handleUploadLastExport()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-sky-500/60 bg-sky-950/60 px-2.5 text-xs font-bold text-sky-200 hover:bg-sky-900/70 disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" /> {uploadingExport ? 'Uploading…' : lastExportUrl ? 'Re-upload Export' : 'Upload Export'}
            </button>
          )}
          <ModulePublishButton
            module="gallery"
            label="Direct Publish"
            initialTitleEn={name}
            initialSummaryEn="Edited and exported directly from SGPC Ledger Video Editor Studio."
            initialMediaUrl={lastExportUrl}
          />
        </div>
      </div>

      {mediaPersistState.failedItems.length > 0 && (
        <div role="alert" className="flex items-center justify-between gap-2 bg-rose-950/90 border-b border-rose-700 px-4 py-1.5 text-[11px] text-rose-200">
          <span>
            Offline media save failed ({mediaPersistState.failedItems.length}):{' '}
            {mediaPersistState.failedItems.map((f) => `${f.name} (${f.error})`).join(', ')}. Project is not fully protected offline until re-imported.
          </span>
          <button
            type="button"
            onClick={() => setMediaPersistState((curr) => ({ ...curr, failedItems: [] }))}
            className="text-rose-300 hover:text-white"
            aria-label="Dismiss media save error"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {missingMediaNames.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-rose-950/80 border-b border-rose-800 px-4 py-1.5 text-[11px] text-rose-200">
          <span>
            Missing local media ({missingMediaNames.length}): {missingMediaNames.join(', ')}. Re-link original file(s) to restore playback without losing edits.
          </span>
          <div className="flex items-center gap-2">
            <label className="cursor-pointer rounded border border-rose-500/60 bg-rose-900/70 px-2 py-0.5 font-semibold text-white hover:bg-rose-800">
              Re-link file
              <input type="file" multiple accept="video/*,image/*,audio/*" className="sr-only" onChange={(e) => void handleRelinkMissingFiles(e)} />
            </label>
            <button type="button" onClick={() => setMissingMediaNames([])} className="text-rose-300 hover:text-white" aria-label="Dismiss missing media warning">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {statusMsg && (
        <div className="flex items-center justify-between gap-2 bg-slate-900/90 border-b border-slate-800 px-4 py-1.5 text-[11px] text-amber-200">
          <span>{statusMsg}</span>
          <button type="button" onClick={() => setStatusMsg('')} aria-label="Dismiss"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {/* Middle 3-Column Studio Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)_270px] border-b border-slate-800 min-h-[420px]">
        {/* Left Panel: Media, Titles, FX, Brand */}
        <aside className="border-b lg:border-b-0 lg:border-r border-slate-800 bg-[#0d1526] p-3 flex flex-col gap-3">
          <div className="grid grid-cols-5 gap-1 rounded-lg bg-slate-900 p-1 text-[9px] font-bold">
            {[
              { id: 'media', label: 'Media', icon: Upload },
              { id: 'titles', label: 'Titles', icon: Type },
              { id: 'fx', label: 'FX', icon: Sparkles },
              { id: 'templates', label: 'Tmpl', icon: Layers },
              { id: 'brand', label: 'Brand', icon: BadgeCheck },
            ].map((t) => (
              <button key={t.id} type="button" onClick={() => setLeftTab(t.id as typeof leftTab)} className={`flex flex-col items-center gap-0.5 rounded py-1.5 ${leftTab === t.id ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'}`}>
                <t.icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            ))}
          </div>

          {leftTab === 'media' && (
            <div className="space-y-2.5">
              <label className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-700 bg-slate-900/50 p-4 text-center cursor-pointer hover:border-amber-400/70">
                <Upload className="w-5 h-5 text-amber-400" />
                <span className="text-xs font-bold">Import Video / Photo / Audio</span>
                <span className="text-[10px] text-slate-400">Saved persistently in IndexedDB (offline)</span>
                <input type="file" multiple accept="video/*,image/*,audio/*" className="sr-only" onChange={(e) => void handleImportFiles(e)} />
              </label>
              <button
                type="button"
                onClick={() => void toggleVoiceOver()}
                className={`w-full inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border text-xs font-bold transition-colors ${recording ? 'border-rose-500 bg-rose-600 text-white animate-pulse' : 'border-emerald-700/70 bg-emerald-950/60 text-emerald-200 hover:bg-emerald-900/70'}`}
              >
                {recording ? <><MicOff className="w-3.5 h-3.5" /> Stop Recording</> : <><Mic className="w-3.5 h-3.5" /> Record Voice-Over</>}
              </button>
              <div className="text-[10px] text-slate-400 flex items-center justify-between px-1">
                <span>Local storage used:</span>
                <span className="font-mono text-amber-300">{(localUsageBytes / 1048576).toFixed(1)} MB</span>
              </div>
              <div className="space-y-1.5 max-h-[160px] overflow-y-auto">
                {clips.filter((c) => c.mediaType !== 'text').map((c) => (
                  <button key={c.id} type="button" onClick={() => setSelectedId(c.id)} className={`w-full flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs ${selectedId === c.id ? 'border-amber-400 bg-slate-800' : 'border-slate-800 bg-slate-900/60 hover:bg-slate-800/70'}`}>
                    {c.mediaType === 'video' ? <Film className="w-3.5 h-3.5 text-sky-400 shrink-0" /> : c.mediaType === 'audio' ? <Music className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> : <ImageIcon className="w-3.5 h-3.5 text-indigo-400 shrink-0" />}
                    <span className="truncate flex-1">{c.name}</span>
                    <span className="text-[10px] text-slate-400">{c.duration.toFixed(1)}s</span>
                  </button>
                ))}
              </div>
              {libraryAssets.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-slate-800">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">From Media Library</span>
                    <button
                      type="button"
                      onClick={() => void listMediaBlobs().then(setLibraryAssets).catch(() => {})}
                      className="text-[10px] text-sky-400 hover:underline"
                    >
                      Refresh
                    </button>
                  </div>
                  <div className="space-y-1 max-h-[130px] overflow-y-auto">
                    {libraryAssets.map((a) => (
                      <button
                        key={a.key}
                        type="button"
                        onClick={() => void addClipFromLibrary(a.key)}
                        className="w-full flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/40 px-2 py-1.5 text-left text-[11px] hover:border-sky-500/60"
                        title={`Add "${a.name}" to timeline`}
                      >
                        <Plus className="w-3 h-3 text-sky-400 shrink-0" />
                        <span className="truncate flex-1">{a.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {leftTab === 'titles' && (
            <div className="space-y-2">
              <button type="button" onClick={() => addTitlePreset('Main Title', 'Baba Ajapal Singh Khalsa Public School', 'center', 50)} className="w-full rounded-xl border border-slate-700 bg-slate-900 p-3 text-left text-xs font-bold hover:border-amber-400"><Plus className="inline w-3.5 h-3.5 mr-1 text-amber-400" /> Center Title Card</button>
              <button type="button" onClick={() => addTitlePreset('Lower Third', 'S.G.P.C., Sri Amritsar Sahib · Nabha', 'bottom', 34)} className="w-full rounded-xl border border-slate-700 bg-slate-900 p-3 text-left text-xs font-bold hover:border-amber-400"><Plus className="inline w-3.5 h-3.5 mr-1 text-amber-400" /> Lower Third Banner</button>
              <button type="button" onClick={() => addTitlePreset('Gurmukhi Title', 'ਬਾਬਾ ਅਜਾਪਾਲ ਸਿੰਘ ਖ਼ਾਲਸਾ ਪਬਲਿਕ ਸਕੂਲ', 'center', 44)} className="w-full rounded-xl border border-slate-700 bg-slate-900 p-3 text-left text-xs font-bold hover:border-amber-400"><Plus className="inline w-3.5 h-3.5 mr-1 text-amber-400" /> Punjabi (Gurmukhi) Title</button>
              <button type="button" onClick={() => addTitlePreset('Subtitle', 'Enter caption text here…', 'bottom', 28)} className="w-full rounded-xl border border-slate-700 bg-slate-900 p-3 text-left text-xs font-bold hover:border-amber-400"><Plus className="inline w-3.5 h-3.5 mr-1 text-amber-400" /> Subtitle / Caption</button>
              <div className="pt-2 border-t border-slate-800 space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">Auto-Captions from Script</span>
                <textarea
                  rows={4}
                  value={bulkCaptions}
                  onChange={(e) => setBulkCaptions(e.target.value)}
                  placeholder={'One line per caption clip…\nWelcome to BASKPS\nAdmissions Open 2027–28'}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-[11px] text-slate-100 placeholder:text-slate-500"
                />
                <button
                  type="button"
                  onClick={addAutoCaptionsFromScript}
                  className="w-full h-8 rounded-lg bg-amber-500/90 text-[11px] font-bold text-slate-950 hover:bg-amber-400"
                >
                  Generate Timed Captions
                </button>
              </div>
            </div>
          )}

          {leftTab === 'fx' && (
            <div className="space-y-1.5 text-xs">
              <p className="text-[11px] text-slate-400">Apply a cinematic LUT preset to the selected clip:</p>
              <div className="grid grid-cols-2 gap-1.5 max-h-[300px] overflow-y-auto pr-0.5">
                {PRO_LUTS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    disabled={!selectedClip || selectedClip.track !== 'video'}
                    onClick={() =>
                      updateSelected({
                        exposure: p.exposure,
                        contrast: p.contrast,
                        saturation: p.saturation,
                        warmth: p.warmth,
                        hueRotate: p.hueRotate,
                        vignette: p.vignette,
                      })
                    }
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-2 text-left text-[10px] font-semibold hover:border-amber-400 disabled:opacity-40"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {leftTab === 'templates' && (
            <div className="space-y-2 text-xs">
              <p className="text-[11px] text-slate-400">Load a ready-made school template onto the timeline:</p>
              <button type="button" onClick={() => applyTemplate('promo')} className="w-full rounded-xl border border-slate-700 bg-slate-900 p-3 text-left hover:border-amber-400">
                <div className="font-bold text-amber-300">School Promo Film (16:9)</div>
                <div className="text-[10px] text-slate-400">Heritage intro + Gurmukhi motto + SGPC lower third</div>
              </button>
              <button type="button" onClick={() => applyTemplate('admissions')} className="w-full rounded-xl border border-slate-700 bg-slate-900 p-3 text-left hover:border-amber-400">
                <div className="font-bold text-amber-300">Admissions Reel (9:16)</div>
                <div className="text-[10px] text-slate-400">Vertical Instagram/Shorts campaign with CTA</div>
              </button>
              <button type="button" onClick={() => applyTemplate('event')} className="w-full rounded-xl border border-slate-700 bg-slate-900 p-3 text-left hover:border-amber-400">
                <div className="font-bold text-amber-300">Event Highlight (16:9)</div>
                <div className="text-[10px] text-slate-400">Intro + subtitle + closing school card</div>
              </button>
            </div>
          )}

          {leftTab === 'brand' && (
            <div className="space-y-3 text-xs">
              <label className="flex items-center justify-between gap-2 rounded-lg border border-slate-700 bg-slate-900 p-2.5">
                <span className="font-semibold">Show SGPC Ledger Watermark</span>
                <input type="checkbox" checked={showWatermark} onChange={(e) => setShowWatermark(e.target.checked)} className="accent-amber-400" />
              </label>
              <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5 text-[11px] text-slate-300 space-y-1">
                <p className="font-bold text-amber-300">Active Watermark Preset</p>
                <p>{watermarkText || 'Powered by SGPC Ledger'}</p>
                <p className="text-slate-400">Opacity: {watermarkOpacity}% (configure in Brand Studio)</p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5 text-[11px] text-slate-300 space-y-1">
                <p className="font-bold text-sky-300">Export Codec Readiness</p>
                <p>{exportCapability.label}</p>
                <p className="text-[10px] text-slate-400">
                  {exportCapability.hasAudioCodec
                    ? 'Audio + video mixing supported in this browser.'
                    : 'Browser may export silent video only.'}
                </p>
              </div>
              {exportsLog.length > 0 && (
                <div className="space-y-1 pt-2 border-t border-slate-800">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Recent Exports</p>
                  {exportsLog.slice(0, 4).map((ex) => (
                    <div key={ex.id} className="rounded border border-slate-800 bg-slate-900/50 px-2 py-1.5 text-[10px]">
                      <div className="font-bold truncate">{ex.projectName}</div>
                      <div className="text-slate-400">{ex.aspect} · {(ex.sizeBytes / 1048576).toFixed(2)} MB</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </aside>

        {/* Center Monitor Preview */}
        <div className="flex flex-col items-center justify-center bg-[#060a14] p-4 gap-2.5">
          <div className="flex items-center gap-1 rounded-full border border-slate-800 bg-[#0f172a] p-1">
            {(['16:9', '9:16', '1:1', '4:5'] as AspectPreset[]).map((ar) => (
              <button
                key={ar}
                type="button"
                onClick={() => setAspect(ar)}
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold transition-colors ${
                  aspect === ar ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {ar}
              </button>
            ))}
          </div>
          <div className="relative w-full max-w-[680px] flex items-center justify-center rounded-xl border border-slate-800 bg-black overflow-hidden shadow-inner">
            <canvas
              ref={canvasRef}
              className="max-h-[340px] w-auto max-w-full object-contain block"
            />
            {showSafeGrid && (
              <div className="pointer-events-none absolute inset-0" aria-hidden="true">
                <div className="absolute inset-y-0 left-1/3 w-px bg-amber-300/40" />
                <div className="absolute inset-y-0 left-2/3 w-px bg-amber-300/40" />
                <div className="absolute inset-x-0 top-1/3 h-px bg-amber-300/40" />
                <div className="absolute inset-x-0 top-2/3 h-px bg-amber-300/40" />
                <div className="absolute inset-[8%] border border-dashed border-sky-300/45" />
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 rounded-full border border-slate-800 bg-[#0f172a] px-4 py-1.5">
            <button type="button" onClick={() => { setIsPlaying(false); setPlayhead(0); }} className="p-1 hover:text-amber-400" aria-label="Restart"><RotateCcw className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => setPlayhead((p) => Math.max(0, p - 1))} className="p-1 hover:text-amber-400" aria-label="Back 1 second"><SkipBack className="w-4 h-4" /></button>
            <button type="button" onClick={() => setIsPlaying((v) => !v)} className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-amber-500 text-slate-950 hover:bg-amber-400" aria-label={isPlaying ? 'Pause' : 'Play'}>
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
            </button>
            <button type="button" onClick={() => setPlayhead((p) => Math.min(totalDuration, p + 1))} className="p-1 hover:text-amber-400" aria-label="Forward 1 second"><SkipForward className="w-4 h-4" /></button>
            <span className="ml-1 font-mono text-xs text-amber-300">{fmtTime(playhead)} / {fmtTime(totalDuration)}</span>
            <span className="h-4 w-px bg-slate-700" />
            <select
              aria-label="Preview playback speed"
              value={playbackRate}
              onChange={(e) => setPlaybackRate(Number(e.target.value))}
              className="h-6 rounded border border-slate-700 bg-slate-900 px-1.5 text-[10px] font-bold text-slate-200"
            >
              <option value={0.5}>0.5x</option>
              <option value={1}>1x</option>
              <option value={1.25}>1.25x</option>
              <option value={1.5}>1.5x</option>
              <option value={2}>2x</option>
            </select>
            <button
              type="button"
              onClick={() => setLoopPlayback((v) => !v)}
              className={`inline-flex h-6 items-center gap-1 rounded border px-1.5 text-[10px] font-bold ${
                loopPlayback ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200' : 'border-slate-700 text-slate-300 hover:bg-slate-800'
              }`}
              title="Toggle Loop Playback"
              aria-pressed={loopPlayback}
            >
              <Repeat className="w-3 h-3" /> Loop
            </button>
            <button
              type="button"
              onClick={() => setShowSafeGrid((v) => !v)}
              className={`inline-flex h-6 items-center gap-1 rounded border px-1.5 text-[10px] font-bold ${
                showSafeGrid ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-slate-700 text-slate-300 hover:bg-slate-800'
              }`}
              title="Toggle Rule-of-Thirds & Title Safe Guide (preview only)"
            >
              <Grid3X3 className="w-3 h-3" /> Grid
            </button>
            <button
              type="button"
              onClick={grabCoverFramePng}
              className="inline-flex h-6 items-center gap-1 rounded border border-slate-700 px-1.5 text-[10px] font-bold text-slate-200 hover:border-amber-400 hover:text-amber-200"
              title="Save current frame as PNG cover thumbnail"
            >
              <Camera className="w-3 h-3" /> Cover PNG
            </button>
          </div>
        </div>

        {/* Right Panel: Properties Inspector */}
        <aside className="border-t lg:border-t-0 lg:border-l border-slate-800 bg-[#0d1526] p-3 space-y-3 max-h-[420px] overflow-y-auto text-xs">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Inspector</p>
          {!selectedClip ? (
            <p className="text-slate-500 py-8 text-center">Select any clip on the timeline to edit timing, colour grading, audio, or text.</p>
          ) : (
            <div className="space-y-3">
              <div className="font-bold text-amber-300 truncate">{selectedClip.name}</div>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1"><span className="text-[10px] text-slate-400">Start (s)</span><input type="number" step="0.1" min="0" value={selectedClip.start} onChange={(e) => updateSelected({ start: Math.max(0, Number(e.target.value) || 0) })} className="w-full h-8 rounded border border-slate-700 bg-slate-900 px-2" /></label>
                <label className="space-y-1"><span className="text-[10px] text-slate-400">Duration (s)</span><input type="number" step="0.1" min="0.5" value={selectedClip.duration} onChange={(e) => updateSelected({ duration: Math.max(0.5, Number(e.target.value) || 1) })} className="w-full h-8 rounded border border-slate-700 bg-slate-900 px-2" /></label>
              </div>
              {selectedClip.track === 'text' && (
                <>
                  <label className="block space-y-1"><span className="text-[10px] text-slate-400">Text (EN / ਪੰਜਾਬੀ)</span><textarea rows={2} value={selectedClip.text || ''} onChange={(e) => updateSelected({ text: e.target.value })} className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5" /></label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1"><span className="text-[10px] text-slate-400">Position</span><select value={selectedClip.textPos || 'center'} onChange={(e) => updateSelected({ textPos: e.target.value as 'top' | 'center' | 'bottom' })} className="w-full h-8 rounded border border-slate-700 bg-slate-900 px-2"><option value="top">Top</option><option value="center">Center</option><option value="bottom">Bottom</option></select></label>
                    <label className="space-y-1"><span className="text-[10px] text-slate-400">Size (px)</span><input type="number" min="18" max="96" value={selectedClip.textSize || 44} onChange={(e) => updateSelected({ textSize: Number(e.target.value) || 44 })} className="w-full h-8 rounded border border-slate-700 bg-slate-900 px-2" /></label>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-[10px] text-slate-400">Caption Style</span>
                      <select value={selectedClip.textStyle || 'box'} onChange={(e) => updateSelected({ textStyle: e.target.value as TimelineClip['textStyle'] })} className="w-full h-8 rounded border border-slate-700 bg-slate-900 px-2">
                        <option value="box">Gold Box</option>
                        <option value="pill">Dark Pill</option>
                        <option value="outline">Outline</option>
                        <option value="shadow">Drop Shadow</option>
                        <option value="highlight">Yellow Highlight</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] text-slate-400">Font</span>
                      <select value={selectedClip.textFont || 'serif'} onChange={(e) => updateSelected({ textFont: e.target.value as TimelineClip['textFont'] })} className="w-full h-8 rounded border border-slate-700 bg-slate-900 px-2">
                        <option value="serif">Serif</option>
                        <option value="sans">Sans</option>
                        <option value="display">Display</option>
                        <option value="mono">Mono</option>
                      </select>
                    </label>
                  </div>
                  <label className="flex items-center justify-between gap-2 rounded border border-slate-800 bg-slate-900 px-2 py-1.5">
                    <span className="text-[10px] text-slate-400">Text Colour</span>
                    <input type="color" value={selectedClip.textColor || '#f6e7bd'} onChange={(e) => updateSelected({ textColor: e.target.value })} className="h-6 w-10 cursor-pointer rounded border border-slate-700 bg-transparent" />
                  </label>
                </>
              )}
              {selectedClip.track === 'video' && (
                <>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateSelected({ objectFit: selectedClip.objectFit === 'contain' ? 'cover' : 'contain' })}
                      className="rounded border border-slate-700 bg-slate-900 px-1.5 py-1.5 text-[10px] font-bold hover:border-amber-400"
                      title="Toggle Fit / Fill framing"
                    >
                      {selectedClip.objectFit === 'contain' ? 'Fit' : 'Fill'}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSelected({ flipH: !selectedClip.flipH })}
                      className={`inline-flex items-center justify-center gap-1 rounded border px-1.5 py-1.5 text-[10px] font-bold ${selectedClip.flipH ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-slate-700 bg-slate-900 hover:border-amber-400'}`}
                      title="Flip horizontally"
                    >
                      <FlipHorizontal className="w-3 h-3" /> Flip H
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSelected({ flipV: !selectedClip.flipV })}
                      className={`inline-flex items-center justify-center gap-1 rounded border px-1.5 py-1.5 text-[10px] font-bold ${selectedClip.flipV ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-slate-700 bg-slate-900 hover:border-amber-400'}`}
                      title="Flip vertically"
                    >
                      <FlipVertical className="w-3 h-3" /> Flip V
                    </button>
                  </div>
                  <label className="block space-y-1"><span className="flex justify-between text-[10px] text-slate-400"><span>Scale</span><span>{Math.round(selectedClip.scale * 100)}%</span></span><input type="range" min="0.5" max="2" step="0.05" value={selectedClip.scale} onChange={(e) => updateSelected({ scale: Number(e.target.value) })} className="w-full accent-amber-400" /></label>
                  <label className="block space-y-1"><span className="flex justify-between text-[10px] text-slate-400"><span>Rotation</span><span>{selectedClip.rotation ?? 0}°</span></span><input type="range" min="-180" max="180" step="1" value={selectedClip.rotation ?? 0} onChange={(e) => updateSelected({ rotation: Number(e.target.value) })} className="w-full accent-amber-400" /></label>
                  <label className="block space-y-1"><span className="flex justify-between text-[10px] text-slate-400"><span>Exposure</span><span>{selectedClip.exposure}%</span></span><input type="range" min="50" max="150" value={selectedClip.exposure} onChange={(e) => updateSelected({ exposure: Number(e.target.value) })} className="w-full accent-amber-400" /></label>
                  <label className="block space-y-1"><span className="flex justify-between text-[10px] text-slate-400"><span>Contrast</span><span>{selectedClip.contrast}%</span></span><input type="range" min="50" max="150" value={selectedClip.contrast} onChange={(e) => updateSelected({ contrast: Number(e.target.value) })} className="w-full accent-amber-400" /></label>
                  <label className="block space-y-1"><span className="flex justify-between text-[10px] text-slate-400"><span>Saturation</span><span>{selectedClip.saturation}%</span></span><input type="range" min="0" max="200" value={selectedClip.saturation} onChange={(e) => updateSelected({ saturation: Number(e.target.value) })} className="w-full accent-amber-400" /></label>
                  <label className="block space-y-1"><span className="flex justify-between text-[10px] text-slate-400"><span>Warmth</span><span>{selectedClip.warmth}%</span></span><input type="range" min="0" max="100" value={selectedClip.warmth} onChange={(e) => updateSelected({ warmth: Number(e.target.value) })} className="w-full accent-amber-400" /></label>
                  <label className="block space-y-1"><span className="flex justify-between text-[10px] text-slate-400"><span>Hue Shift</span><span>{selectedClip.hueRotate ?? 0}°</span></span><input type="range" min="-180" max="180" value={selectedClip.hueRotate ?? 0} onChange={(e) => updateSelected({ hueRotate: Number(e.target.value) })} className="w-full accent-amber-400" /></label>
                  <label className="block space-y-1"><span className="flex justify-between text-[10px] text-slate-400"><span>Blur</span><span>{selectedClip.blur ?? 0}px</span></span><input type="range" min="0" max="12" step="0.5" value={selectedClip.blur ?? 0} onChange={(e) => updateSelected({ blur: Number(e.target.value) })} className="w-full accent-amber-400" /></label>
                  <label className="block space-y-1"><span className="flex justify-between text-[10px] text-slate-400"><span>Vignette</span><span>{selectedClip.vignette ?? 0}%</span></span><input type="range" min="0" max="100" value={selectedClip.vignette ?? 0} onChange={(e) => updateSelected({ vignette: Number(e.target.value) })} className="w-full accent-amber-400" /></label>
                  {selectedClip.mediaType === 'video' && (
                    <>
                      <label className="block space-y-1"><span className="flex justify-between text-[10px] text-slate-400"><span>Speed</span><span>{selectedClip.speed}x</span></span><input type="range" min="0.5" max="2" step="0.25" value={selectedClip.speed} onChange={(e) => updateSelected({ speed: Number(e.target.value) })} className="w-full accent-amber-400" /></label>
                      <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2 space-y-1.5">
                        <label className="flex items-center justify-between text-[10px] font-bold text-emerald-300">
                          <span>Chroma Key (Green Screen)</span>
                          <input type="checkbox" checked={Boolean(selectedClip.chromaKey)} onChange={(e) => updateSelected({ chromaKey: e.target.checked })} className="accent-emerald-400" />
                        </label>
                        {selectedClip.chromaKey && (
                          <label className="block space-y-0.5"><span className="flex justify-between text-[10px] text-slate-400"><span>Tolerance</span><span>{selectedClip.chromaTolerance ?? 55}</span></span><input type="range" min="20" max="120" value={selectedClip.chromaTolerance ?? 55} onChange={(e) => updateSelected({ chromaTolerance: Number(e.target.value) })} className="w-full accent-emerald-400" /></label>
                        )}
                      </div>
                    </>
                  )}
                </>
              )}
              {selectedClip.track === 'audio' && (
                <label className="block space-y-1"><span className="flex justify-between text-[10px] text-slate-400"><span className="inline-flex items-center gap-1"><Volume2 className="w-3 h-3" /> Volume</span><span>{Math.round(selectedClip.volume * 100)}%</span></span><input type="range" min="0" max="1" step="0.05" value={selectedClip.volume} onChange={(e) => updateSelected({ volume: Number(e.target.value) })} className="w-full accent-emerald-400" /></label>
              )}
              <label className="block space-y-1"><span className="text-[10px] text-slate-400">Transition</span><select value={selectedClip.transition} onChange={(e) => updateSelected({ transition: e.target.value as 'none' | 'fade' })} className="w-full h-8 rounded border border-slate-700 bg-slate-900 px-2"><option value="fade">Fade In / Out</option><option value="none">None (Cut)</option></select></label>
              <label className="block space-y-1"><span className="flex justify-between text-[10px] text-slate-400"><span>Opacity</span><span>{Math.round(selectedClip.opacity * 100)}%</span></span><input type="range" min="0.1" max="1" step="0.05" value={selectedClip.opacity} onChange={(e) => updateSelected({ opacity: Number(e.target.value) })} className="w-full accent-amber-400" /></label>

              {selectedClip.track !== 'audio' && (
                <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300">Keyframe Motion</span>
                    {(selectedClip.keyframes?.length || 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => updateSelected({ keyframes: [] })}
                        className="text-[10px] text-rose-300 hover:underline"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        updateSelected({
                          keyframes: [
                            { id: uid('kf'), time: 0, scale: 1, opacity: 1, offsetX: 0, offsetY: 0 },
                            { id: uid('kf'), time: selectedClip.duration, scale: 1.18, opacity: 1, offsetX: 0, offsetY: 0 },
                          ],
                        })
                      }
                      className="rounded border border-slate-700 bg-slate-950 px-1.5 py-1 text-[10px] hover:border-sky-400"
                    >
                      Zoom In
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSelected({
                          keyframes: [
                            { id: uid('kf'), time: 0, scale: 1.18, opacity: 1, offsetX: 0, offsetY: 0 },
                            { id: uid('kf'), time: selectedClip.duration, scale: 1, opacity: 1, offsetX: 0, offsetY: 0 },
                          ],
                        })
                      }
                      className="rounded border border-slate-700 bg-slate-950 px-1.5 py-1 text-[10px] hover:border-sky-400"
                    >
                      Zoom Out
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSelected({
                          keyframes: [
                            { id: uid('kf'), time: 0, scale: 1, opacity: 0.15, offsetX: 0, offsetY: 70 },
                            { id: uid('kf'), time: Math.min(0.8, selectedClip.duration), scale: 1, opacity: 1, offsetX: 0, offsetY: 0 },
                          ],
                        })
                      }
                      className="rounded border border-slate-700 bg-slate-950 px-1.5 py-1 text-[10px] hover:border-sky-400"
                    >
                      Slide Up
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSelected({
                          keyframes: [
                            { id: uid('kf'), time: 0, scale: 1.12, opacity: 1, offsetX: -65, offsetY: 0 },
                            { id: uid('kf'), time: selectedClip.duration, scale: 1.12, opacity: 1, offsetX: 65, offsetY: 0 },
                          ],
                        })
                      }
                      className="rounded border border-slate-700 bg-slate-950 px-1.5 py-1 text-[10px] hover:border-sky-400"
                    >
                      Pan L→R
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const localT = Math.max(0, Math.min(selectedClip.duration, Number((playhead - selectedClip.start).toFixed(2))));
                      const nextKf: ClipKeyframe = {
                        id: uid('kf'),
                        time: localT,
                        scale: selectedClip.scale,
                        opacity: selectedClip.opacity,
                        offsetX: 0,
                        offsetY: 0,
                      };
                      const currKfs = (selectedClip.keyframes || []).filter((k) => Math.abs(k.time - localT) > 0.05);
                      updateSelected({ keyframes: [...currKfs, nextKf].sort((a, b) => a.time - b.time) });
                    }}
                    className="w-full rounded border border-sky-500/40 bg-sky-950/60 py-1 text-[10px] font-bold text-sky-200 hover:bg-sky-900/70"
                  >
                    + Keyframe at Playhead
                  </button>
                  {(selectedClip.keyframes || []).length > 0 && (
                    <div className="space-y-1 max-h-24 overflow-y-auto">
                      {(selectedClip.keyframes || []).map((k) => (
                        <div key={k.id} className="flex items-center justify-between gap-1 rounded bg-slate-950 px-1.5 py-1 text-[10px]">
                          <button
                            type="button"
                            onClick={() => setPlayhead(Number((selectedClip.start + k.time).toFixed(2)))}
                            className="font-mono text-sky-300 hover:underline"
                          >
                            {k.time.toFixed(1)}s · {Math.round(k.scale * 100)}%
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateSelected({ keyframes: (selectedClip.keyframes || []).filter((item) => item.id !== k.id) })
                            }
                            className="text-rose-400 hover:text-rose-300"
                            title="Delete keyframe"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </aside>
      </div>

      {/* Bottom Multi-Track Timeline */}
      <div className="bg-[#080d18] p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" disabled={!selectedClip} onClick={splitAtPlayhead} className="inline-flex h-7 items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2.5 font-semibold hover:border-amber-400 disabled:opacity-40"><Scissors className="w-3 h-3" /> Split</button>
            <button type="button" disabled={!selectedClip} onClick={() => nudgeSelected(-0.5)} className="inline-flex h-7 items-center rounded border border-slate-700 bg-slate-900 px-2 hover:border-amber-400 disabled:opacity-40" title="Nudge left"><ArrowLeft className="w-3 h-3" /></button>
            <button type="button" disabled={!selectedClip} onClick={() => nudgeSelected(0.5)} className="inline-flex h-7 items-center rounded border border-slate-700 bg-slate-900 px-2 hover:border-amber-400 disabled:opacity-40" title="Nudge right"><ArrowRight className="w-3 h-3" /></button>
            <button type="button" disabled={!selectedClip} onClick={duplicateSelected} className="inline-flex h-7 items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2.5 font-semibold hover:border-amber-400 disabled:opacity-40"><Copy className="w-3 h-3" /> Duplicate</button>
            <button type="button" disabled={!clips.length} onClick={closeTrackGaps} className="inline-flex h-7 items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2.5 font-semibold hover:border-amber-400 disabled:opacity-40" title="Magnetically close gaps on unlocked tracks"><Magnet className="w-3 h-3" /> Close Gaps</button>
            <button type="button" disabled={!selectedClip} onClick={deleteSelected} className="inline-flex h-7 items-center gap-1 rounded border border-rose-800 bg-rose-950/60 px-2.5 font-semibold text-rose-300 hover:bg-rose-900/70 disabled:opacity-40"><Trash2 className="w-3 h-3" /> Delete</button>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
            <label className="flex items-center gap-1.5">
              Snap
              <select
                aria-label="Timeline snap interval"
                value={snapSec}
                onChange={(e) => setSnapSec(Number(e.target.value) as 0 | 0.1 | 0.5)}
                className="h-6 rounded border border-slate-700 bg-slate-900 px-1.5 text-[10px] font-bold text-slate-200"
              >
                <option value={0.1}>0.1s</option>
                <option value={0.5}>0.5s</option>
                <option value={0}>Free</option>
              </select>
            </label>
            <label className="flex items-center gap-2">
              Zoom
              <input type="range" min="24" max="120" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-24 accent-amber-400" />
            </label>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#050811]">
          <div className="relative" style={{ width: `${timelineWidth + 188}px` }}>
            {/* Time Ruler */}
            <div className="flex items-center border-b border-slate-800 h-7 select-none">
              <div className="w-[188px] shrink-0 border-r border-slate-800 px-2 text-[10px] font-bold uppercase text-slate-500">Timecode</div>
              <div
                ref={rulerTrackRef}
                className="relative flex-1 h-full cursor-ew-resize"
                onPointerDown={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const x = e.clientX - rect.left;
                  setPlayhead(Math.max(0, Math.min(totalDuration, Number((x / zoom).toFixed(2)))));
                  dragStateRef.current = {
                    mode: 'scrub',
                    startClientX: e.clientX,
                    origStart: 0,
                    origDuration: 0,
                    snapshot: clips,
                    changed: false,
                  };
                }}
              >
                {Array.from({ length: Math.ceil(totalDuration) + 2 }).map((_, sec) => (
                  <div key={sec} className="pointer-events-none absolute top-0 bottom-0 border-l border-slate-800/80 pl-1 text-[9px] text-slate-500 flex items-center" style={{ left: `${sec * zoom}px` }}>
                    {sec}s
                  </div>
                ))}
              </div>
            </div>

            {/* Playhead Indicator Line */}
            <div
              className="pointer-events-none absolute top-0 bottom-0 z-20 w-[2px] bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.75)]"
              style={{ left: `${188 + playhead * zoom}px` }}
            />

            {/* Tracks */}
            {tracks.map((tr) => {
              const tState = trackState[tr.key];
              const toggleTrack = (field: 'muted' | 'hidden' | 'locked') =>
                setTrackState((curr) => ({
                  ...curr,
                  [tr.key]: { ...curr[tr.key], [field]: !curr[tr.key][field] },
                }));
              return (
              <div key={tr.key} className="flex border-b last:border-b-0 border-slate-800/80 h-12">
                <div className="w-[188px] shrink-0 border-r border-slate-800 px-2 flex items-center justify-between gap-1 text-[10px] font-semibold text-slate-300 bg-[#0b1220]">
                  <span className="truncate">{tr.label}</span>
                  <div className="flex items-center gap-0.5 shrink-0">
                    {tr.key !== 'text' && (
                      <button
                        type="button"
                        onClick={() => toggleTrack('muted')}
                        className={`p-1 rounded ${tState.muted ? 'bg-rose-600/30 text-rose-300' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
                        title={tState.muted ? 'Unmute track' : 'Mute track'}
                        aria-label={`${tState.muted ? 'Unmute' : 'Mute'} ${tr.label}`}
                      >
                        {tState.muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                      </button>
                    )}
                    {tr.key !== 'audio' && (
                      <button
                        type="button"
                        onClick={() => toggleTrack('hidden')}
                        className={`p-1 rounded ${tState.hidden ? 'bg-amber-500/25 text-amber-300' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
                        title={tState.hidden ? 'Show track' : 'Hide track'}
                        aria-label={`${tState.hidden ? 'Show' : 'Hide'} ${tr.label}`}
                      >
                        {tState.hidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleTrack('locked')}
                      className={`p-1 rounded ${tState.locked ? 'bg-sky-500/25 text-sky-300' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
                      title={tState.locked ? 'Unlock track' : 'Lock track'}
                      aria-label={`${tState.locked ? 'Unlock' : 'Lock'} ${tr.label}`}
                    >
                      {tState.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                    </button>
                  </div>
                </div>
                <div className="relative flex-1 h-full">
                  {clips.filter((c) => c.track === tr.key).map((c) => (
                    <div
                      key={c.id}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedId(c.id); } }}
                      onPointerDown={(e) => {
                        setSelectedId(c.id);
                        if (trackState[c.track].locked) return;
                        dragStateRef.current = {
                          mode: 'move',
                          clipId: c.id,
                          startClientX: e.clientX,
                          origStart: c.start,
                          origDuration: c.duration,
                          snapshot: clips,
                          changed: false,
                        };
                      }}
                      className={`group absolute top-1.5 bottom-1.5 flex items-center rounded-lg border px-2 pr-3 text-left text-[10px] font-bold text-white truncate select-none transition-shadow ${tr.color} ${tState.locked ? 'cursor-not-allowed opacity-65' : 'cursor-grab active:cursor-grabbing opacity-90 hover:opacity-100'} ${selectedId === c.id ? 'ring-2 ring-amber-400 z-10' : ''}`}
                      style={{ left: `${c.start * zoom}px`, width: `${Math.max(44, c.duration * zoom)}px` }}
                      title={`${c.name} (${c.start}s – ${(c.start + c.duration).toFixed(1)}s)${tState.locked ? ' · Track locked' : ' · Drag to move or pull right edge to trim'}`}
                    >
                      <span className="truncate">{c.name}</span>
                      {(c.keyframes || []).map((kf) => (
                        <span
                          key={kf.id}
                          className="pointer-events-none absolute top-0.5 h-2 w-2 -translate-x-1/2 rotate-45 border border-slate-950 bg-amber-300 shadow"
                          style={{ left: `${Math.min(98, Math.max(2, (kf.time / Math.max(0.1, c.duration)) * 100))}%` }}
                          title={`Keyframe @ ${kf.time.toFixed(1)}s`}
                        />
                      ))}
                      <span
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelectedId(c.id);
                          if (trackState[c.track].locked) return;
                          dragStateRef.current = {
                            mode: 'trim',
                            clipId: c.id,
                            startClientX: e.clientX,
                            origStart: c.start,
                            origDuration: c.duration,
                            snapshot: clips,
                            changed: false,
                          };
                        }}
                        className="absolute right-0 top-0 bottom-0 w-2 cursor-col-resize rounded-r-lg bg-white/0 group-hover:bg-white/30"
                        title="Drag to trim clip duration"
                      />
                    </div>
                  ))}
                </div>
              </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
