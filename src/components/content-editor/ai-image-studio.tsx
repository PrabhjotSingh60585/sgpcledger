'use client';

import * as React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  FolderPlus,
  ImagePlus,
  RefreshCw,
  Sparkles,
  Upload,
  WandSparkles,
  X,
} from 'lucide-react';
import { useData } from '@/context/data-context';
import { saveMediaBlob } from '@/lib/video-editor-idb';

type ImageModelOption = { id: string; label: string };

const PROMPT_PRESETS = [
  {
    label: 'School Campus',
    prompt:
      'Architectural wide shot of a serene Sikh heritage public school campus in Punjab at golden hour, warm sandstone arches, manicured green courtyard, soft sunlight, editorial photography, no text.',
  },
  {
    label: 'Reading Hall',
    prompt:
      'Warm sunlit school library and reading hall with wooden bookshelves, oak study tables, neat books, calm scholarly atmosphere, royal navy and gold accents, photorealistic editorial style, no text.',
  },
  {
    label: 'Science Lab',
    prompt:
      'Modern bright school science laboratory with clean microscopes, glass beakers, tidy benches, natural daylight through tall windows, institutional brochure photography, no text.',
  },
  {
    label: 'Heritage Banner',
    prompt:
      'Minimalist royal navy blue and antique gold silk texture background with subtle geometric Sikh architectural arch shadows, luxurious clean banner canvas, high resolution, no text.',
  },
];

const LOOK_PRESETS = [
  { id: 'natural', label: 'Natural', filter: 'none' },
  { id: 'golden', label: 'Golden Heritage', filter: 'brightness(104%) contrast(108%) sepia(24%) saturate(112%)' },
  { id: 'navy', label: 'Editorial Crisp', filter: 'brightness(106%) contrast(116%) saturate(110%)' },
  { id: 'warm', label: 'Warm Soft', filter: 'brightness(103%) contrast(102%) sepia(14%) saturate(118%)' },
  { id: 'bw', label: 'Classic B&W', filter: 'grayscale(100%) contrast(118%) brightness(104%)' },
] as const;

interface AiImageStudioProps {
  watermarkText: string;
  watermarkOpacity: number;
  onAssetSaved?: () => void;
  onUseInEditor?: (assetKey: string) => void;
}

export function AiImageStudio({
  watermarkText,
  watermarkOpacity,
  onAssetSaved,
  onUseInEditor,
}: AiImageStudioProps) {
  const { currentUser } = useData();
  const [gatewayState, setGatewayState] = React.useState<'checking' | 'ready' | 'missing'>('checking');
  const [models, setModels] = React.useState<ImageModelOption[]>([
    { id: 'openai/gpt-image-1', label: 'OpenAI GPT Image 1' },
    { id: 'black-forest-labs/flux-schnell', label: 'FLUX Schnell (Fast)' },
  ]);
  const [model, setModel] = React.useState('openai/gpt-image-1');
  const [size, setSize] = React.useState('1024x1024');
  const [prompt, setPrompt] = React.useState(PROMPT_PRESETS[0].prompt);
  const [avoidText, setAvoidText] = React.useState('text overlay, watermark, blurry, low quality, distorted faces');
  const [styleHint, setStyleHint] = React.useState('Photorealistic Editorial');
  const [lookId, setLookId] = React.useState<(typeof LOOK_PRESETS)[number]['id']>('natural');
  const [applyWatermark, setApplyWatermark] = React.useState(false);
  const [enhancing, setEnhancing] = React.useState(false);
  const [generating, setGenerating] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [sourceImgUrl, setSourceImgUrl] = React.useState('');
  const [statusMsg, setStatusMsg] = React.useState('');
  const [errorMsg, setErrorMsg] = React.useState('');
  const [lastSavedKey, setLastSavedKey] = React.useState('');
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const loadedImgRef = React.useRef<HTMLImageElement | null>(null);
  const localObjectUrlRef = React.useRef<string>('');

  const getToken = React.useCallback(async () => {
    if (!currentUser) throw new Error('Sign in required to use AI Studio.');
    return currentUser.getIdToken();
  }, [currentUser]);

  const checkGateway = React.useCallback(async () => {
    if (!currentUser) {
      setGatewayState('missing');
      return;
    }
    setGatewayState('checking');
    try {
      const token = await getToken();
      const res = await fetch('/api/content-editor/ai-media', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) {
        if (Array.isArray(data.imageModels) && data.imageModels.length > 0) {
          setModels(data.imageModels);
          setModel(data.imageModels[0].id);
        }
        setGatewayState(data.gatewayConfigured ? 'ready' : 'missing');
      } else {
        setGatewayState('missing');
      }
    } catch {
      setGatewayState('missing');
    }
  }, [currentUser, getToken]);

  React.useEffect(() => {
    void checkGateway();
    return () => {
      if (localObjectUrlRef.current) URL.revokeObjectURL(localObjectUrlRef.current);
    };
  }, [checkGateway]);

  const paintPreview = React.useCallback(() => {
    const canvas = canvasRef.current;
    const img = loadedImgRef.current;
    if (!canvas || !img || !img.complete || !img.naturalWidth) return;
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const look = LOOK_PRESETS.find((l) => l.id === lookId) || LOOK_PRESETS[0];
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.filter = look.filter;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    ctx.filter = 'none';

    if (applyWatermark && watermarkText.trim()) {
      ctx.save();
      ctx.globalAlpha = Math.max(0.2, Math.min(1, watermarkOpacity / 100));
      const fSize = Math.max(16, Math.round(canvas.width * 0.02));
      ctx.font = `700 ${fSize}px system-ui, sans-serif`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      const pad = Math.round(fSize * 1.1);
      const txt = watermarkText.trim();
      const mw = ctx.measureText(txt).width + fSize;
      ctx.fillStyle = 'rgba(4,11,24,0.58)';
      ctx.fillRect(canvas.width - pad - mw, canvas.height - pad - fSize * 1.8, mw, fSize * 1.8);
      ctx.fillStyle = '#f6e7bd';
      ctx.fillText(txt, canvas.width - pad - fSize * 0.5, canvas.height - pad - fSize * 0.45);
      ctx.restore();
    }
  }, [applyWatermark, lookId, watermarkOpacity, watermarkText]);

  React.useEffect(() => {
    paintPreview();
  }, [paintPreview]);

  const loadImageUrl = (url: string) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      loadedImgRef.current = img;
      setSourceImgUrl(url);
      paintPreview();
    };
    img.onerror = () => {
      setErrorMsg('Could not render image preview (CORS or invalid image).');
    };
    img.src = url;
  };

  const handleUploadLocal = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    if (localObjectUrlRef.current) URL.revokeObjectURL(localObjectUrlRef.current);
    const url = URL.createObjectURL(file);
    localObjectUrlRef.current = url;
    setErrorMsg('');
    setStatusMsg(`Loaded "${file.name}" for AI art-direction grading & watermark.`);
    loadImageUrl(url);
  };

  const handleEnhancePrompt = async () => {
    setEnhancing(true);
    setErrorMsg('');
    try {
      const token = await getToken();
      const res = await fetch('/api/content-editor/ai-media', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: 'enhance_prompt', prompt: `${prompt} (${styleHint})` }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok || !data?.enhancedPrompt) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      setPrompt(data.enhancedPrompt);
      setStatusMsg('Prompt enhanced via Vercel AI Gateway.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Prompt enhancement failed.');
    } finally {
      setEnhancing(false);
    }
  };

  const handleGenerate = async () => {
    setGenerating(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const token = await getToken();
      const res = await fetch('/api/content-editor/ai-media', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          action: 'generate_image',
          prompt: `${prompt}. Style: ${styleHint}.${avoidText.trim() ? ` Avoid: ${avoidText.trim()}.` : ''} Respectful, child-safe school media.`,
          model,
          size,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      const nextUrl = data.imageDataUrl || data.imageUrl;
      if (!nextUrl) throw new Error('AI Gateway returned no image.');
      loadImageUrl(nextUrl);
      setStatusMsg(`Generated image with ${data.model} (${data.size}).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'AI image generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const exportCanvas = (saveToLibrary: boolean) => {
    const canvas = canvasRef.current;
    if (!canvas || !sourceImgUrl) return;
    setSaving(saveToLibrary);
    canvas.toBlob(async (blob) => {
      try {
        if (!blob) throw new Error('Canvas export returned empty image.');
        const fileName = `ai_visual_${Date.now().toString(36)}.png`;
        if (saveToLibrary) {
          const key = `aiimg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}-${fileName}`;
          await saveMediaBlob(key, blob, fileName);
          setLastSavedKey(key);
          onAssetSaved?.();
          setStatusMsg(`Saved "${fileName}" to Media Library (IndexedDB).`);
        } else {
          const dlUrl = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = dlUrl;
          a.download = fileName;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(dlUrl), 3000);
          setStatusMsg(`Downloaded "${fileName}".`);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Image export failed.');
      } finally {
        setSaving(false);
      }
    }, 'image/png');
  };

  return (
    <section className="rounded-2xl border bg-card p-5 md:p-6 space-y-5">
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-fuchsia-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-fuchsia-700 dark:text-fuchsia-300">
              <ImagePlus className="h-3 w-3" /> AI Image Studio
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
                  ? 'Vercel AI Gateway Ready'
                  : 'Gateway Key Not Configured (Grade/Edit Ready)'}
            </span>
          </div>
          <h2 className="mt-1 text-xl font-bold">AI Image Generator &amp; Grading Studio</h2>
          <p className="text-sm text-muted-foreground">
            Generates visuals through SGPC Ledger&rsquo;s central Vercel AI Gateway when configured, and provides real local colour-grading &amp; watermark export for any photo.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => void checkGateway()} className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold hover:bg-muted">
            <RefreshCw className="h-3.5 w-3.5" /> Check Gateway
          </button>
          <button type="button" disabled={!sourceImgUrl || saving} onClick={() => exportCanvas(true)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 text-xs font-semibold text-sky-700 dark:text-sky-300 disabled:opacity-40">
            <FolderPlus className="h-3.5 w-3.5" /> {saving ? 'Saving…' : 'Save to Library'}
          </button>
          <button type="button" disabled={!sourceImgUrl} onClick={() => exportCanvas(false)} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-40">
            <Download className="h-3.5 w-3.5" /> Export PNG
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
                Use in Video Editor →
              </button>
            )}
            <button type="button" onClick={() => setStatusMsg('')} aria-label="Dismiss"><X className="h-3.5 w-3.5" /></button>
          </div>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[400px_minmax(0,1fr)]">
        <div className="space-y-3 rounded-xl border bg-muted/20 p-4 text-xs">
          <div className="flex flex-wrap gap-1.5">
            {PROMPT_PRESETS.map((p) => (
              <button key={p.label} type="button" onClick={() => setPrompt(p.prompt)} className="rounded-lg border bg-background px-2.5 py-1 text-[11px] font-semibold hover:border-primary">
                {p.label}
              </button>
            ))}
          </div>

          <label className="block space-y-1">
            <span className="flex items-center justify-between font-semibold">
              <span>Prompt</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(prompt).then(() => setStatusMsg('Copied prompt to clipboard.')).catch(() => {});
                }}
                className="inline-flex items-center gap-1 text-[10px] text-primary hover:underline"
              >
                <Copy className="h-3 w-3" /> Copy
              </button>
            </span>
            <textarea rows={4} value={prompt} onChange={(e) => setPrompt(e.target.value)} className="w-full rounded-lg border bg-background p-2.5 leading-5" />
          </label>

          <label className="block space-y-1">
            <span className="font-semibold">Avoid / Negative Constraints</span>
            <input value={avoidText} onChange={(e) => setAvoidText(e.target.value)} placeholder="e.g. text, watermark, blurry" className="h-9 w-full rounded-lg border bg-background px-2.5" />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="font-semibold">Gateway Model</span>
              <select value={model} onChange={(e) => setModel(e.target.value)} className="h-9 w-full rounded-lg border bg-background px-2">
                {models.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="font-semibold">Dimensions</span>
              <select value={size} onChange={(e) => setSize(e.target.value)} className="h-9 w-full rounded-lg border bg-background px-2">
                <option value="1024x1024">Square (1024×1024)</option>
                <option value="1792x1024">Landscape (1792×1024)</option>
                <option value="1024x1792">Portrait (1024×1792)</option>
              </select>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="font-semibold">Style Direction</span>
            <select value={styleHint} onChange={(e) => setStyleHint(e.target.value)} className="h-9 w-full rounded-lg border bg-background px-2">
              <option>Photorealistic Editorial</option>
              <option>Warm Architectural Illustration</option>
              <option>Minimalist Navy &amp; Gold Banner</option>
              <option>Bright School Brochure</option>
            </select>
          </label>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button type="button" disabled={enhancing || gatewayState !== 'ready'} onClick={() => void handleEnhancePrompt()} className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border bg-background font-semibold hover:bg-muted disabled:opacity-45">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" /> {enhancing ? 'Enhancing…' : 'Enhance Prompt'}
            </button>
            <button type="button" disabled={generating || gatewayState !== 'ready'} onClick={() => void handleGenerate()} className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-fuchsia-600 font-bold text-white hover:bg-fuchsia-500 disabled:opacity-45">
              <WandSparkles className="h-3.5 w-3.5" /> {generating ? 'Generating…' : 'Generate Image'}
            </button>
          </div>

          <div className="space-y-2 border-t pt-3">
            <p className="font-bold text-[10px] uppercase tracking-wider text-muted-foreground">Local Image Grading &amp; Watermark</p>
            <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed bg-background py-2 font-semibold hover:bg-muted">
              <Upload className="h-3.5 w-3.5" /> Load local image to enhance/grade
              <input type="file" accept="image/*" className="sr-only" onChange={handleUploadLocal} />
            </label>
            <div className="flex flex-wrap gap-1.5">
              {LOOK_PRESETS.map((l) => (
                <button key={l.id} type="button" onClick={() => setLookId(l.id)} className={`rounded-lg border px-2 py-1 text-[11px] font-semibold ${lookId === l.id ? 'border-primary bg-primary text-primary-foreground' : 'bg-background hover:bg-muted'}`}>
                  {l.label}
                </button>
              ))}
            </div>
            <label className="inline-flex items-center gap-2 font-semibold">
              <input type="checkbox" checked={applyWatermark} onChange={(e) => setApplyWatermark(e.target.checked)} className="accent-primary" />
              Stamp active Brand Studio watermark
            </label>
          </div>
        </div>

        <div className="flex flex-col items-center justify-center rounded-2xl border bg-slate-950/95 p-6 min-h-[460px]">
          {sourceImgUrl ? (
            <canvas ref={canvasRef} className="max-h-[520px] w-auto max-w-full rounded-xl border border-white/10 shadow-2xl" />
          ) : (
            <div className="max-w-sm text-center text-slate-400 space-y-2">
              <ImagePlus className="mx-auto h-10 w-10 text-fuchsia-400/70" />
              <p className="font-semibold text-slate-200">No image loaded yet</p>
              <p className="text-xs leading-5">
                {gatewayState === 'ready'
                  ? 'Generate a visual through Vercel AI Gateway or load a local photo to apply grading & watermarks.'
                  : 'Set AI_GATEWAY_API_KEY on the server to enable AI generation, or load any local photo now to grade, watermark, and save to the Media Library.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
