'use client';

import * as React from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  Film,
  FolderPlus,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  WandSparkles,
  X,
} from 'lucide-react';
import { useData } from '@/context/data-context';
import type { StoryboardScene } from '@/components/content-editor/storyboard-studio';
import {
  getMediaBlob,
  listMediaBlobs,
  saveMediaBlob,
  type StoredMediaSummary,
} from '@/lib/video-editor-idb';

type MontageAspect = '16:9' | '9:16' | '1:1';
type MotionPreset = 'zoom-in' | 'zoom-out' | 'pan-lr' | 'pan-rl';

interface MontageSlide {
  id: string;
  assetKey: string;
  name: string;
  caption: string;
  durationSec: number;
  motion: MotionPreset;
}

const ASPECT_MAP: Record<MontageAspect, { label: string; w: number; h: number }> = {
  '16:9': { label: 'YouTube / Website (16:9)', w: 1280, h: 720 },
  '9:16': { label: 'Reels / Shorts (9:16)', w: 720, h: 1280 },
  '1:1': { label: 'Square Post (1:1)', w: 1080, h: 1080 },
};

interface AiVideoStudioProps {
  watermarkText: string;
  watermarkOpacity: number;
  onAssetSaved?: () => void;
  onSendScenesToStoryboard?: (scenes: StoryboardScene[]) => void;
  onUseInEditor?: (assetKey: string) => void;
}

export function AiVideoStudio({
  watermarkText,
  watermarkOpacity,
  onAssetSaved,
  onSendScenesToStoryboard,
  onUseInEditor,
}: AiVideoStudioProps) {
  const { currentUser } = useData();
  const [gatewayState, setGatewayState] = React.useState<'checking' | 'ready' | 'missing'>('checking');
  const [topic, setTopic] = React.useState('Admissions Open 2027–28 at Baba Ajapal Singh Khalsa Public School, Nabha');
  const [language, setLanguage] = React.useState<'en' | 'pa'>('en');
  const [planning, setPlanning] = React.useState(false);
  const [plannedScenes, setPlannedScenes] = React.useState<StoryboardScene[]>([]);

  const [libraryImages, setLibraryImages] = React.useState<StoredMediaSummary[]>([]);
  const [slides, setSlides] = React.useState<MontageSlide[]>([]);
  const [aspect, setAspect] = React.useState<MontageAspect>('16:9');
  const [fadeSec, setFadeSec] = React.useState(0.4);
  const [rendering, setRendering] = React.useState(false);
  const [progress, setProgress] = React.useState(0);
  const [statusMsg, setStatusMsg] = React.useState('');
  const [errorMsg, setErrorMsg] = React.useState('');
  const [lastSavedKey, setLastSavedKey] = React.useState('');
  const previewCanvasRef = React.useRef<HTMLCanvasElement | null>(null);

  const loadLibrary = React.useCallback(async () => {
    try {
      const all = await listMediaBlobs();
      setLibraryImages(all.filter((a) => a.type.startsWith('image/')));
    } catch {
      setLibraryImages([]);
    }
  }, []);

  const checkGateway = React.useCallback(async () => {
    if (!currentUser) {
      setGatewayState('missing');
      return;
    }
    setGatewayState('checking');
    try {
      const token = await currentUser.getIdToken();
      const res = await fetch('/api/content-editor/ai-media', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      setGatewayState(res.ok && data?.gatewayConfigured ? 'ready' : 'missing');
    } catch {
      setGatewayState('missing');
    }
  }, [currentUser]);

  React.useEffect(() => {
    void loadLibrary();
    void checkGateway();
  }, [checkGateway, loadLibrary]);

  const handlePlanVideo = async () => {
    if (!currentUser) {
      setErrorMsg('Sign in required to run AI Video Script Planner.');
      return;
    }
    setPlanning(true);
    setErrorMsg('');
    try {
      const token = await currentUser.getIdToken();
      const res = await fetch('/api/content-editor/ai-media', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: 'plan_video', prompt: topic, language }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok || !Array.isArray(data?.scenes)) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      const mapped: StoryboardScene[] = data.scenes.map((s: Record<string, unknown>, i: number) => ({
        id: `aiv-${Date.now().toString(36)}-${i}`,
        title: String(s.title || `Scene ${i + 1}`),
        shotType: (['Wide', 'Medium', 'Close-Up', 'B-Roll', 'Title Card', 'Interview', 'Voice-Over'].includes(String(s.shotType))
          ? String(s.shotType)
          : 'Title Card') as StoryboardScene['shotType'],
        durationSec: Math.max(2, Math.min(30, Number(s.durationSec) || 5)),
        visualNotes: String(s.visualNotes || ''),
        scriptText: String(s.scriptText || ''),
        overlayTitle: String(s.overlayTitle || ''),
        status: 'Planned',
      }));
      setPlannedScenes(mapped);
      setStatusMsg(`Generated ${mapped.length} scene(s) via Vercel AI Gateway.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'AI scene planning failed.');
    } finally {
      setPlanning(false);
    }
  };

  const addSlide = (asset: StoredMediaSummary) => {
    const motions: MotionPreset[] = ['zoom-in', 'pan-lr', 'zoom-out', 'pan-rl'];
    setSlides((curr) => [
      ...curr,
      {
        id: `sl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        assetKey: asset.key,
        name: asset.name,
        caption: asset.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
        durationSec: 4,
        motion: motions[curr.length % motions.length],
      },
    ]);
  };

  const moveSlide = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= slides.length) return;
    setSlides((curr) => {
      const next = [...curr];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const renderMontage = async (saveToLibrary: boolean) => {
    if (!slides.length) {
      setErrorMsg('Add at least one image from your Media Library to render a montage video.');
      return;
    }
    const canvas = previewCanvasRef.current;
    if (!canvas || typeof MediaRecorder === 'undefined') {
      setErrorMsg('MediaRecorder WebM export is unavailable in this browser.');
      return;
    }

    setRendering(true);
    setProgress(0);
    setErrorMsg('');
    const { w, h } = ASPECT_MAP[aspect];
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setRendering(false);
      setErrorMsg('Canvas 2D context unavailable.');
      return;
    }

    const loadedImages: Array<{ slide: MontageSlide; img: HTMLImageElement }> = [];
    const createdUrls: string[] = [];

    try {
      for (const slide of slides) {
        const entry = await getMediaBlob(slide.assetKey);
        if (!entry?.blob) throw new Error(`Missing local image "${slide.name}".`);
        const url = URL.createObjectURL(entry.blob);
        createdUrls.push(url);
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error(`Unable to decode "${slide.name}".`));
          el.src = url;
        });
        loadedImages.push({ slide, img });
      }

      const stream = canvas.captureStream(30);
      const preferred = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
      const mime = preferred.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => { if (ev.data.size > 0) chunks.push(ev.data); };
      const done = new Promise<Blob>((resolve, reject) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
        recorder.onerror = () => reject(new Error('MediaRecorder encoding failed.'));
      });

      const totalSec = loadedImages.reduce((acc, item) => acc + Math.max(1, item.slide.durationSec), 0);
      const totalMs = totalSec * 1000;
      const startMs = performance.now();
      recorder.start(100);

      while (true) {
        const elapsedSec = Math.min(totalSec, (performance.now() - startMs) / 1000);
        let cursor = 0;
        let current = loadedImages[loadedImages.length - 1];
        let localSec = current.slide.durationSec;

        for (const item of loadedImages) {
          const dur = Math.max(1, item.slide.durationSec);
          if (elapsedSec <= cursor + dur) {
            current = item;
            localSec = Math.max(0, elapsedSec - cursor);
            break;
          }
          cursor += dur;
        }

        const dur = Math.max(1, current.slide.durationSec);
        const p = Math.min(1, localSec / dur);
        let scale = 1;
        let ox = 0;
        if (current.slide.motion === 'zoom-in') scale = 1 + 0.14 * p;
        else if (current.slide.motion === 'zoom-out') scale = 1.14 - 0.14 * p;
        else if (current.slide.motion === 'pan-lr') { scale = 1.12; ox = (-0.04 + 0.08 * p) * w; }
        else if (current.slide.motion === 'pan-rl') { scale = 1.12; ox = (0.04 - 0.08 * p) * w; }

        ctx.fillStyle = '#07142b';
        ctx.fillRect(0, 0, w, h);

        const iw = current.img.naturalWidth;
        const ih = current.img.naturalHeight;
        const fit = Math.max(w / iw, h / ih) * scale;
        const dw = iw * fit;
        const dh = ih * fit;
        let fade = 1;
        if (localSec < fadeSec) fade = localSec / Math.max(0.05, fadeSec);
        else if (localSec > dur - fadeSec) fade = (dur - localSec) / Math.max(0.05, fadeSec);

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, fade));
        ctx.drawImage(current.img, (w - dw) / 2 + ox, (h - dh) / 2, dw, dh);
        ctx.restore();

        if (current.slide.caption.trim()) {
          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(1, fade));
          const fSize = Math.round(Math.max(22, w * 0.032));
          ctx.font = `700 ${fSize}px Georgia, serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const tw = Math.min(w * 0.88, ctx.measureText(current.slide.caption).width + 44);
          const cy = h * 0.84;
          ctx.fillStyle = 'rgba(4,11,24,0.68)';
          ctx.fillRect((w - tw) / 2, cy - fSize * 0.8, tw, fSize * 1.6);
          ctx.strokeStyle = 'rgba(230,201,127,0.55)';
          ctx.lineWidth = 2;
          ctx.strokeRect((w - tw) / 2, cy - fSize * 0.8, tw, fSize * 1.6);
          ctx.fillStyle = '#f6e7bd';
          ctx.fillText(current.slide.caption.trim(), w / 2, cy, w * 0.84);
          ctx.restore();
        }

        if (watermarkText.trim()) {
          ctx.save();
          ctx.globalAlpha = Math.max(0.2, Math.min(1, watermarkOpacity / 100));
          ctx.font = `700 ${Math.round(w * 0.017)}px system-ui, sans-serif`;
          ctx.textAlign = 'right';
          ctx.textBaseline = 'bottom';
          ctx.fillStyle = '#f6e7bd';
          ctx.fillText(watermarkText.trim(), w - 28, h - 24);
          ctx.restore();
        }

        const elapsedMs = performance.now() - startMs;
        setProgress(Math.min(100, Math.round((elapsedMs / Math.max(1, totalMs)) * 100)));
        if (elapsedMs >= totalMs) break;
        await new Promise((r) => setTimeout(r, 33));
      }

      if (recorder.state !== 'inactive') recorder.stop();
      const blob = await done;
      if (blob.size === 0) throw new Error('Browser produced an empty WebM montage.');
      const fileName = `ai_montage_${Date.now().toString(36)}.webm`;
      if (saveToLibrary) {
        const key = `aivid-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}-${fileName}`;
        await saveMediaBlob(key, blob, fileName);
        setLastSavedKey(key);
        onAssetSaved?.();
        setStatusMsg(`Saved "${fileName}" (${(blob.size / 1048576).toFixed(2)} MB) to Media Library.`);
      } else {
        const dlUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = dlUrl;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(dlUrl), 3000);
        setStatusMsg(`Downloaded "${fileName}" (${(blob.size / 1048576).toFixed(2)} MB).`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Montage render failed.');
    } finally {
      createdUrls.forEach((u) => URL.revokeObjectURL(u));
      setRendering(false);
    }
  };

  const totalMontageSec = slides.reduce((acc, s) => acc + Math.max(1, s.durationSec), 0);

  return (
    <section className="rounded-2xl border bg-card p-5 md:p-6 space-y-6">
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
              <WandSparkles className="h-3 w-3" /> AI Video Studio
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                gatewayState === 'ready'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
              }`}
            >
              {gatewayState === 'checking'
                ? 'Checking Gateway…'
                : gatewayState === 'ready'
                  ? 'AI Scene Planner Ready'
                  : 'Smart Montage Active (Gateway Key Optional)'}
            </span>
          </div>
          <h2 className="mt-1 text-xl font-bold">AI Script Planner &amp; Smart Ken Burns Montage</h2>
          <p className="text-sm text-muted-foreground">
            Plan bilingual scenes via Vercel AI Gateway, and render real animated WebM videos directly from your Media Library photos offline.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => { void checkGateway(); void loadLibrary(); }} className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold hover:bg-muted">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
          <button type="button" disabled={rendering || !slides.length} onClick={() => void renderMontage(true)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 text-xs font-semibold text-sky-700 dark:text-sky-300 disabled:opacity-40">
            <FolderPlus className="h-3.5 w-3.5" /> {rendering ? `Rendering (${progress}%)…` : 'Save WebM to Library'}
          </button>
          <button type="button" disabled={rendering || !slides.length} onClick={() => void renderMontage(false)} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-40">
            <Download className="h-3.5 w-3.5" /> Render WebM
          </button>
        </div>
      </div>

      {errorMsg && (
        <div role="alert" className="flex items-start justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300">
          <span className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 shrink-0" />{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} aria-label="Dismiss"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}

      {statusMsg && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-800 dark:text-emerald-200">
          <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 shrink-0" />{statusMsg}</span>
          <div className="flex items-center gap-2">
            {lastSavedKey && onUseInEditor && (
              <button type="button" onClick={() => onUseInEditor(lastSavedKey)} className="rounded bg-primary px-2 py-0.5 font-semibold text-primary-foreground">
                Open in Video Editor →
              </button>
            )}
            <button type="button" onClick={() => setStatusMsg('')} aria-label="Dismiss"><X className="h-3.5 w-3.5" /></button>
          </div>
        </div>
      )}

      {/* Part 1: AI Script & Scene Planner */}
      <div className="rounded-xl border bg-muted/15 p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-bold uppercase tracking-wider text-muted-foreground text-[10px]">
            <Sparkles className="inline h-3.5 w-3.5 mr-1 text-amber-500" /> AI Video Scene Planner (Vercel AI Gateway)
          </p>
          <select value={language} onChange={(e) => setLanguage(e.target.value as 'en' | 'pa')} className="h-8 rounded-lg border bg-background px-2 font-semibold">
            <option value="en">English</option>
            <option value="pa">Punjabi (Gurmukhi)</option>
          </select>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Describe the school video topic…" className="h-10 flex-1 rounded-xl border bg-background px-3 text-sm" />
          <button type="button" disabled={planning || gatewayState !== 'ready'} onClick={() => void handlePlanVideo()} className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-45">
            <WandSparkles className="h-3.5 w-3.5" /> {planning ? 'Planning…' : 'Generate Scene Plan'}
          </button>
        </div>
        {plannedScenes.length > 0 && (
          <div className="space-y-2 pt-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold">{plannedScenes.length} AI scenes ready</span>
              {onSendScenesToStoryboard && (
                <button type="button" onClick={() => onSendScenesToStoryboard(plannedScenes)} className="rounded-lg bg-primary px-3 py-1.5 font-semibold text-primary-foreground">
                  Send to Storyboard →
                </button>
              )}
            </div>
            <div className="grid gap-2 md:grid-cols-2">
              {plannedScenes.map((s) => (
                <div key={s.id} className="rounded-lg border bg-background p-2.5 space-y-1">
                  <div className="font-bold">{s.title} <span className="font-normal text-muted-foreground">({s.shotType} · {s.durationSec}s)</span></div>
                  <p className="text-muted-foreground">{s.overlayTitle || s.visualNotes}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Part 2: Real Offline Smart Photo-to-Video Montage Builder */}
      <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold"><Film className="inline h-4 w-4 mr-1 text-primary" />Smart Image-to-Video Montage ({slides.length} slide{slides.length === 1 ? '' : 's'} · {totalMontageSec}s · {totalMontageSec * 30} frames)</h3>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                Fade {fadeSec.toFixed(1)}s
                <input type="range" min="0.2" max="1.2" step="0.1" value={fadeSec} onChange={(e) => setFadeSec(Number(e.target.value))} className="w-20 accent-primary" />
              </label>
              <select value={aspect} onChange={(e) => setAspect(e.target.value as MontageAspect)} className="h-8 rounded-lg border bg-background px-2 font-semibold">
                {(Object.keys(ASPECT_MAP) as MontageAspect[]).map((k) => <option key={k} value={k}>{ASPECT_MAP[k].label}</option>)}
              </select>
            </div>
          </div>

          <div className="rounded-xl border bg-muted/20 p-3 space-y-2">
            <p className="text-[11px] font-semibold text-muted-foreground">Click any Media Library image to add a slide:</p>
            {libraryImages.length ? (
              <div className="flex flex-wrap gap-1.5">
                {libraryImages.map((img) => (
                  <button key={img.key} type="button" onClick={() => addSlide(img)} className="inline-flex items-center gap-1 rounded-lg border bg-background px-2.5 py-1 font-semibold hover:border-primary">
                    <Plus className="h-3 w-3 text-primary" /> {img.name}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground">No images in Media Library yet. Add photos in Media Library or create posters in Graphics Studio / AI Image Studio.</p>
            )}
          </div>

          {slides.length > 0 && (
            <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
              {slides.map((s, idx) => (
                <div key={s.id} className="flex flex-wrap items-center gap-2 rounded-xl border bg-background p-2.5">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-[11px] font-bold text-white dark:bg-white dark:text-slate-900">{idx + 1}</span>
                  <input value={s.caption} onChange={(e) => setSlides((curr) => curr.map((item) => item.id === s.id ? { ...item, caption: e.target.value } : item))} placeholder="Caption" className="h-8 flex-1 min-w-[140px] rounded border bg-background px-2" />
                  <select value={s.motion} onChange={(e) => setSlides((curr) => curr.map((item) => item.id === s.id ? { ...item, motion: e.target.value as MotionPreset } : item))} className="h-8 rounded border bg-background px-1.5">
                    <option value="zoom-in">Zoom In</option>
                    <option value="zoom-out">Zoom Out</option>
                    <option value="pan-lr">Pan L→R</option>
                    <option value="pan-rl">Pan R→L</option>
                  </select>
                  <input type="number" min="2" max="15" value={s.durationSec} onChange={(e) => setSlides((curr) => curr.map((item) => item.id === s.id ? { ...item, durationSec: Math.max(2, Number(e.target.value) || 4) } : item))} className="h-8 w-14 rounded border bg-background px-2" title="Duration (s)" />
                  <button type="button" disabled={idx === 0} onClick={() => moveSlide(idx, -1)} className="h-8 w-8 inline-flex items-center justify-center rounded border hover:bg-muted disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5" /></button>
                  <button type="button" disabled={idx === slides.length - 1} onClick={() => moveSlide(idx, 1)} className="h-8 w-8 inline-flex items-center justify-center rounded border hover:bg-muted disabled:opacity-30"><ArrowDown className="h-3.5 w-3.5" /></button>
                  <button type="button" onClick={() => setSlides((curr) => curr.filter((item) => item.id !== s.id))} className="h-8 w-8 inline-flex items-center justify-center rounded border text-rose-600 hover:bg-rose-50"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col items-center justify-center rounded-2xl border bg-slate-950/95 p-5 min-h-[300px]">
          <canvas ref={previewCanvasRef} className="max-h-[320px] w-auto max-w-full rounded-lg border border-white/10 bg-[#07142b] shadow-2xl" />
          <p className="mt-2.5 text-[11px] text-slate-400">
            {rendering ? `Rendering WebM montage… ${progress}%` : 'Live montage render canvas (30 FPS · VP9/VP8 WebM)'}
          </p>
        </div>
      </div>
    </section>
  );
}
