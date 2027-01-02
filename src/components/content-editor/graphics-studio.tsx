'use client';

import * as React from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  FolderPlus,
  Image as ImageIcon,
  Palette,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { saveMediaBlob } from '@/lib/video-editor-idb';

type CanvasPresetKey = 'square' | 'story' | 'thumbnail' | 'a4' | 'portrait';
type ThemeKey = 'navy' | 'saffron' | 'parchment' | 'emerald' | 'indigo';
type TextAlignMode = 'center' | 'left';

interface DesignState {
  id: string;
  title: string;
  preset: CanvasPresetKey;
  theme: ThemeKey;
  align: TextAlignMode;
  badge: string;
  headline: string;
  subheading: string;
  body: string;
  footer: string;
  headlineSize: number;
  overlayOpacity: number;
  showFrame: boolean;
  showWatermark: boolean;
}

const PRESETS: Record<CanvasPresetKey, { label: string; w: number; h: number }> = {
  square: { label: 'Square Post (1080×1080)', w: 1080, h: 1080 },
  portrait: { label: 'Portrait Card (1080×1350)', w: 1080, h: 1350 },
  story: { label: 'Poster / Story (1080×1920)', w: 1080, h: 1920 },
  thumbnail: { label: 'Thumbnail / Banner (1280×720)', w: 1280, h: 720 },
  a4: { label: 'A4 Notice Poster (1240×1754)', w: 1240, h: 1754 },
};

const THEMES: Record<
  ThemeKey,
  { label: string; bg1: string; bg2: string; accent: string; text: string; muted: string; badgeBg: string; badgeText: string }
> = {
  navy: {
    label: 'Royal Heritage Navy',
    bg1: '#07142b',
    bg2: '#0f2b5c',
    accent: '#e6c97f',
    text: '#f8fafc',
    muted: '#cbd5e1',
    badgeBg: 'rgba(230,201,127,0.18)',
    badgeText: '#f6e7bd',
  },
  saffron: {
    label: 'Heritage Saffron',
    bg1: '#431407',
    bg2: '#b45309',
    accent: '#fde68a',
    text: '#fffbeb',
    muted: '#fef3c7',
    badgeBg: 'rgba(254,243,199,0.2)',
    badgeText: '#fef3c7',
  },
  parchment: {
    label: 'Parchment Circular',
    bg1: '#fdf8ee',
    bg2: '#efe3c6',
    accent: '#0f2b5c',
    text: '#0f172a',
    muted: '#334155',
    badgeBg: 'rgba(15,43,92,0.12)',
    badgeText: '#0f2b5c',
  },
  emerald: {
    label: 'Khalsa Emerald',
    bg1: '#052e2b',
    bg2: '#0f5132',
    accent: '#f0d78c',
    text: '#ecfdf5',
    muted: '#d1fae5',
    badgeBg: 'rgba(240,215,140,0.18)',
    badgeText: '#fef3c7',
  },
  indigo: {
    label: 'Midnight Indigo',
    bg1: '#0f172a',
    bg2: '#312e81',
    accent: '#c4b5fd',
    text: '#f8fafc',
    muted: '#cbd5e1',
    badgeBg: 'rgba(196,181,253,0.18)',
    badgeText: '#ede9fe',
  },
};

const TEMPLATES: Array<{ label: string; patch: Partial<DesignState> }> = [
  {
    label: 'Admissions 2027–28',
    patch: {
      title: 'Admissions Open Poster',
      preset: 'portrait',
      theme: 'navy',
      align: 'center',
      badge: 'S.G.P.C., SRI AMRITSAR SAHIB · NABHA',
      headline: 'Admissions Open 2027–28',
      subheading: 'Nursery to Class VIII · English & Punjabi Medium',
      body: 'Grounded in Sikh values, discipline, and thoughtful academic care.',
      footer: 'Visit Campus · baskps.vercel.app',
      headlineSize: 78,
    },
  },
  {
    label: 'Event Announcement',
    patch: {
      title: 'School Event Poster',
      preset: 'square',
      theme: 'saffron',
      align: 'center',
      badge: 'SCHOOL EVENT · BASKPS NABHA',
      headline: 'Annual Function & Gurmat Samagam',
      subheading: 'Join us with family for Kirtan, Awards & Cultural Programme',
      body: 'Date: Update Date  ·  Venue: School Campus Auditorium',
      footer: 'Baba Ajapal Singh Khalsa Public School, Nabha',
      headlineSize: 66,
    },
  },
  {
    label: 'Official Notice (A4)',
    patch: {
      title: 'Official Circular Notice',
      preset: 'a4',
      theme: 'parchment',
      align: 'left',
      badge: 'OFFICIAL CIRCULAR · BASKPS',
      headline: 'Important School Notice',
      subheading: 'For Parents, Guardians & Students',
      body: 'Enter circular details, dates, timings, and instructions here. Verify before publishing.',
      footer: 'Office of the Principal · Baba Ajapal Singh Khalsa Public School, Nabha',
      headlineSize: 72,
    },
  },
  {
    label: 'Video Thumbnail',
    patch: {
      title: 'YouTube Video Thumbnail',
      preset: 'thumbnail',
      theme: 'indigo',
      align: 'left',
      badge: 'BASKPS HIGHLIGHTS',
      headline: 'Campus Life & Student Achievements',
      subheading: 'Watch the full story in HD',
      body: '',
      footer: 'baskps.vercel.app',
      headlineSize: 76,
    },
  },
  {
    label: 'Achievement Card',
    patch: {
      title: 'Student Achievement Card',
      preset: 'square',
      theme: 'emerald',
      align: 'center',
      badge: 'CONGRATULATIONS · CHARDI KALA',
      headline: 'Academic & Sports Excellence',
      subheading: 'Replace with verified achievement title',
      body: 'Add approved student / house details only with parent consent.',
      footer: 'Baba Ajapal Singh Khalsa Public School, Nabha',
      headlineSize: 64,
    },
  },
];

const GRAPHICS_DESIGNS_KEY = 'sgpc_ce_graphics_designs_v1';

function readSavedDesigns(): DesignState[] {
  try {
    const raw = window.localStorage.getItem(GRAPHICS_DESIGNS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as DesignState[]) : [];
  } catch {
    return [];
  }
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const lines: string[] = [];
  const paragraphs = text.split('\n');
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

interface GraphicsStudioProps {
  watermarkText: string;
  watermarkOpacity: number;
  onAssetSaved?: () => void;
  onUseInEditor?: (assetKey: string) => void;
}

export function GraphicsStudio({
  watermarkText,
  watermarkOpacity,
  onAssetSaved,
  onUseInEditor,
}: GraphicsStudioProps) {
  const [design, setDesign] = React.useState<DesignState>({
    id: 'draft-default',
    title: 'Admissions Open Poster',
    preset: 'portrait',
    theme: 'navy',
    align: 'center',
    badge: 'S.G.P.C., SRI AMRITSAR SAHIB · NABHA',
    headline: 'Admissions Open 2027–28',
    subheading: 'Nursery to Class VIII · English & Punjabi Medium',
    body: 'Grounded in Sikh values, discipline, and thoughtful academic care.',
    footer: 'Baba Ajapal Singh Khalsa Public School · baskps.vercel.app',
    headlineSize: 78,
    overlayOpacity: 55,
    showFrame: true,
    showWatermark: true,
  });
  const [savedDesigns, setSavedDesigns] = React.useState<DesignState[]>([]);
  const [bgImage, setBgImage] = React.useState<HTMLImageElement | null>(null);
  const [bgName, setBgName] = React.useState('');
  const [statusMsg, setStatusMsg] = React.useState('');
  const [savingToLib, setSavingToLib] = React.useState(false);
  const [lastSavedAssetKey, setLastSavedAssetKey] = React.useState('');
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const bgUrlRef = React.useRef<string>('');

  React.useEffect(() => {
    setSavedDesigns(readSavedDesigns());
    return () => {
      if (bgUrlRef.current) {
        URL.revokeObjectURL(bgUrlRef.current);
      }
    };
  }, []);

  const update = <K extends keyof DesignState>(key: K, val: DesignState[K]) => {
    setDesign((prev) => ({ ...prev, [key]: val }));
  };

  const renderPoster = React.useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { w, h } = PRESETS[design.preset];
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    const theme = THEMES[design.theme];
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, theme.bg1);
    grad.addColorStop(1, theme.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    if (bgImage && bgImage.complete && bgImage.naturalWidth) {
      const iw = bgImage.naturalWidth;
      const ih = bgImage.naturalHeight;
      const scale = Math.max(w / iw, h / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      ctx.drawImage(bgImage, (w - dw) / 2, (h - dh) / 2, dw, dh);
      ctx.fillStyle = `rgba(7, 20, 43, ${Math.max(0, Math.min(0.92, design.overlayOpacity / 100))})`;
      ctx.fillRect(0, 0, w, h);
    }

    // Subtle decorative corner glow
    const glow = ctx.createRadialGradient(w * 0.82, h * 0.14, 10, w * 0.82, h * 0.14, w * 0.55);
    glow.addColorStop(0, `${theme.accent}22`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    const pad = Math.round(Math.min(w, h) * 0.08);
    if (design.showFrame) {
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = Math.max(3, Math.round(w * 0.004));
      ctx.globalAlpha = 0.58;
      ctx.strokeRect(pad * 0.55, pad * 0.55, w - pad * 1.1, h - pad * 1.1);
      ctx.globalAlpha = 1;
    }

    const contentWidth = w - pad * 2.2;
    const isLeft = design.align === 'left';
    const xAnchor = isLeft ? pad * 1.1 : w / 2;
    ctx.textAlign = isLeft ? 'left' : 'center';
    ctx.textBaseline = 'top';

    let y = Math.round(h * (design.preset === 'thumbnail' ? 0.14 : 0.18));

    // Badge pill
    if (design.badge.trim()) {
      const badgeText = design.badge.trim().toUpperCase();
      const bFont = Math.max(18, Math.round(w * 0.021));
      ctx.font = `700 ${bFont}px system-ui, -apple-system, sans-serif`;
      const bw = Math.min(contentWidth, ctx.measureText(badgeText).width + bFont * 2);
      const bh = bFont * 2.1;
      const bx = isLeft ? xAnchor : (w - bw) / 2;
      ctx.fillStyle = theme.badgeBg;
      ctx.fillRect(bx, y, bw, bh);
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, y, bw, bh);
      ctx.fillStyle = theme.badgeText;
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeText, isLeft ? bx + bFont : w / 2, y + bh / 2, bw - bFont);
      ctx.textBaseline = 'top';
      y += bh + Math.round(h * 0.055);
    }

    // Headline
    if (design.headline.trim()) {
      const hSize = Math.round(design.headlineSize * (w / 1080));
      ctx.font = `800 ${Math.max(32, hSize)}px Georgia, "Times New Roman", serif`;
      ctx.fillStyle = bgImage ? '#ffffff' : theme.text;
      const lines = wrapText(ctx, design.headline.trim(), contentWidth);
      for (const line of lines) {
        ctx.fillText(line, xAnchor, y, contentWidth);
        y += Math.round(hSize * 1.16);
      }
      y += Math.round(h * 0.022);

      // Gold hairline divider
      const barW = Math.round(Math.min(220, contentWidth * 0.35));
      ctx.fillStyle = theme.accent;
      ctx.fillRect(isLeft ? xAnchor : (w - barW) / 2, y, barW, 5);
      y += Math.round(h * 0.036);
    }

    // Subheading
    if (design.subheading.trim()) {
      const sSize = Math.round(34 * (w / 1080));
      ctx.font = `600 ${Math.max(22, sSize)}px system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = bgImage ? '#fde68a' : theme.accent;
      const lines = wrapText(ctx, design.subheading.trim(), contentWidth);
      for (const line of lines) {
        ctx.fillText(line, xAnchor, y, contentWidth);
        y += Math.round(sSize * 1.32);
      }
      y += Math.round(h * 0.032);
    }

    // Body copy
    if (design.body.trim()) {
      const bodySize = Math.round(28 * (w / 1080));
      ctx.font = `400 ${Math.max(18, bodySize)}px system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = bgImage ? '#e2e8f0' : theme.muted;
      const lines = wrapText(ctx, design.body.trim(), contentWidth);
      for (const line of lines) {
        ctx.fillText(line, xAnchor, y, contentWidth);
        y += Math.round(bodySize * 1.44);
      }
    }

    // Footer band
    if (design.footer.trim()) {
      const barH = Math.round(Math.max(68, h * 0.075));
      ctx.fillStyle = design.theme === 'parchment' && !bgImage ? 'rgba(15, 43, 92, 0.92)' : 'rgba(4, 11, 24, 0.72)';
      ctx.fillRect(0, h - barH, w, barH);
      const fSize = Math.round(Math.max(18, w * 0.022));
      ctx.font = `700 ${fSize}px system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = '#f6e7bd';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(design.footer.trim(), w / 2, h - barH / 2, w - pad * 1.6);
    }

    // Active Brand Studio watermark
    if (design.showWatermark && watermarkText.trim()) {
      const wmY = design.footer.trim() ? h - Math.round(Math.max(68, h * 0.075)) - 20 : h - pad * 0.8;
      ctx.save();
      ctx.globalAlpha = Math.max(0.2, Math.min(1, watermarkOpacity / 100));
      const wmFont = Math.round(Math.max(14, w * 0.017));
      ctx.font = `700 ${wmFont}px system-ui, sans-serif`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = bgImage ? '#f6e7bd' : theme.text;
      ctx.fillText(watermarkText.trim(), w - pad * 0.85, wmY);
      ctx.restore();
    }
  }, [bgImage, design, watermarkOpacity, watermarkText]);

  React.useEffect(() => {
    renderPoster();
  }, [renderPoster]);

  const handleUploadBg = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    if (bgUrlRef.current) URL.revokeObjectURL(bgUrlRef.current);
    const url = URL.createObjectURL(file);
    bgUrlRef.current = url;
    const img = new Image();
    img.onload = () => {
      setBgImage(img);
      setBgName(file.name);
      setStatusMsg(`Loaded background photo "${file.name}".`);
    };
    img.onerror = () => setStatusMsg('Could not decode selected background image.');
    img.src = url;
  };

  const clearBg = () => {
    if (bgUrlRef.current) {
      URL.revokeObjectURL(bgUrlRef.current);
      bgUrlRef.current = '';
    }
    setBgImage(null);
    setBgName('');
  };

  const exportImage = (format: 'image/png' | 'image/jpeg') => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setStatusMsg('Export failed: browser could not encode image.');
          return;
        }
        const ext = format === 'image/png' ? 'png' : 'jpg';
        const slug = design.title.replace(/[^a-z0-9-_]+/gi, '_').slice(0, 50) || 'sgpc-poster';
        const dlUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = dlUrl;
        a.download = `${slug}.${ext}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(dlUrl), 3000);
        setStatusMsg(`Downloaded "${slug}.${ext}" (${Math.round(blob.size / 1024)} KB).`);
      },
      format,
      format === 'image/jpeg' ? 0.92 : undefined
    );
  };

  const saveToMediaLibrary = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setSavingToLib(true);
    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('Canvas PNG encoding returned empty output.');
      const slug = design.title.replace(/[^a-z0-9-_]+/gi, '_').slice(0, 50) || 'sgpc-poster';
      const fileName = `${slug}.png`;
      const key = `gfx-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}-${fileName}`;
      await saveMediaBlob(key, blob, fileName);
      setLastSavedAssetKey(key);
      onAssetSaved?.();
      setStatusMsg(`Saved "${fileName}" to Media Library (IndexedDB) — ready for Video Editor or Cloud upload.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? `Save failed: ${err.message}` : 'Failed to save poster to Media Library.');
    } finally {
      setSavingToLib(false);
    }
  };

  const saveDraftDesign = () => {
    try {
      const draftId = design.id === 'draft-default' ? `gfx-${Date.now().toString(36)}` : design.id;
      const entry: DesignState = { ...design, id: draftId };
      const next = [entry, ...savedDesigns.filter((d) => d.id !== draftId)].slice(0, 20);
      localStorage.setItem(GRAPHICS_DESIGNS_KEY, JSON.stringify(next));
      setDesign(entry);
      setSavedDesigns(next);
      setStatusMsg(`Saved design draft "${entry.title}".`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? `Draft save failed: ${err.message}` : 'Unable to save draft.');
    }
  };

  const copyPngToClipboard = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob(async (blob) => {
      try {
        if (!blob) throw new Error('Unable to encode image.');
        if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
          throw new Error('Image clipboard copy is not supported in this browser. Use Export PNG.');
        }
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setStatusMsg('Copied poster PNG to clipboard — paste directly into WhatsApp, Email, or Docs.');
      } catch (err) {
        setStatusMsg(err instanceof Error ? err.message : 'Unable to copy image to clipboard.');
      }
    }, 'image/png');
  };

  const deleteDraftDesign = (id: string) => {
    const next = savedDesigns.filter((d) => d.id !== id);
    localStorage.setItem(GRAPHICS_DESIGNS_KEY, JSON.stringify(next));
    setSavedDesigns(next);
  };

  return (
    <section className="rounded-2xl border bg-card p-5 md:p-6 space-y-5">
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-300">
            <Palette className="h-3 w-3" /> Graphics &amp; Posters Studio
          </div>
          <h2 className="mt-1 text-xl font-bold">School Poster, Banner &amp; Thumbnail Designer</h2>
          <p className="text-sm text-muted-foreground">
            Real HTML5 Canvas designer with EN/Punjabi typography, photo overlays, PNG/JPEG export, and direct IndexedDB Media Library saving.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={saveDraftDesign} className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold hover:bg-muted">
            <Save className="h-3.5 w-3.5" /> Save Draft
          </button>
          <button type="button" onClick={copyPngToClipboard} className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold hover:bg-muted">
            <Copy className="h-3.5 w-3.5" /> Copy PNG
          </button>
          <button type="button" disabled={savingToLib} onClick={() => void saveToMediaLibrary()} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 text-xs font-semibold text-sky-700 hover:bg-sky-500/20 dark:text-sky-300 disabled:opacity-50">
            <FolderPlus className="h-3.5 w-3.5" /> {savingToLib ? 'Saving…' : 'Save to Library'}
          </button>
          <button type="button" onClick={() => exportImage('image/png')} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground">
            <Download className="h-3.5 w-3.5" /> Export PNG
          </button>
          <button type="button" onClick={() => exportImage('image/jpeg')} className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold hover:bg-muted">
            <Download className="h-3.5 w-3.5" /> JPG
          </button>
        </div>
      </div>

      {statusMsg && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-800 dark:text-emerald-200">
          <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 shrink-0" />{statusMsg}</span>
          <div className="flex items-center gap-2">
            {lastSavedAssetKey && onUseInEditor && (
              <button type="button" onClick={() => onUseInEditor(lastSavedAssetKey)} className="rounded bg-primary px-2 py-0.5 font-semibold text-primary-foreground">
                Use in Video Editor →
              </button>
            )}
            <button type="button" onClick={() => setStatusMsg('')} aria-label="Dismiss"><X className="h-3.5 w-3.5" /></button>
          </div>
        </div>
      )}

      {/* Templates strip */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold text-muted-foreground">Templates:</span>
        {TEMPLATES.map((t) => (
          <button
            key={t.label}
            type="button"
            onClick={() => setDesign((prev) => ({ ...prev, ...t.patch, id: `draft-${Date.now().toString(36)}` }))}
            className="rounded-lg border px-2.5 py-1 text-xs font-semibold hover:border-primary hover:bg-muted"
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
        {/* Controls */}
        <div className="space-y-3 rounded-xl border bg-muted/20 p-4 text-xs">
          <label className="block space-y-1">
            <span className="font-semibold">Design Name</span>
            <input value={design.title} onChange={(e) => update('title', e.target.value)} className="h-9 w-full rounded-lg border bg-background px-2.5" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="font-semibold">Canvas Size</span>
              <select value={design.preset} onChange={(e) => update('preset', e.target.value as CanvasPresetKey)} className="h-9 w-full rounded-lg border bg-background px-2">
                {(Object.keys(PRESETS) as CanvasPresetKey[]).map((k) => (
                  <option key={k} value={k}>{PRESETS[k].label}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="font-semibold">Colour Theme</span>
              <select value={design.theme} onChange={(e) => update('theme', e.target.value as ThemeKey)} className="h-9 w-full rounded-lg border bg-background px-2">
                {(Object.keys(THEMES) as ThemeKey[]).map((k) => (
                  <option key={k} value={k}>{THEMES[k].label}</option>
                ))}
              </select>
            </label>
          </div>
          <label className="block space-y-1">
            <span className="font-semibold">Badge / Top Pill</span>
            <input value={design.badge} onChange={(e) => update('badge', e.target.value)} className="h-9 w-full rounded-lg border bg-background px-2.5" />
          </label>
          <label className="block space-y-1">
            <span className="flex justify-between font-semibold"><span>Headline (EN / ਪੰਜਾਬੀ)</span><span className="text-[10px] font-normal text-muted-foreground">{design.headline.length} chars</span></span>
            <textarea rows={2} value={design.headline} onChange={(e) => update('headline', e.target.value)} className="w-full rounded-lg border bg-background px-2.5 py-1.5" />
          </label>
          <label className="block space-y-1">
            <span className="flex justify-between font-semibold"><span>Subheading</span><span className="text-[10px] font-normal text-muted-foreground">{design.subheading.length} chars</span></span>
            <textarea rows={2} value={design.subheading} onChange={(e) => update('subheading', e.target.value)} className="w-full rounded-lg border bg-background px-2.5 py-1.5" />
          </label>
          <label className="block space-y-1">
            <span className="flex justify-between font-semibold"><span>Body Details</span><span className="text-[10px] font-normal text-muted-foreground">{design.body.length} chars</span></span>
            <textarea rows={2} value={design.body} onChange={(e) => update('body', e.target.value)} className="w-full rounded-lg border bg-background px-2.5 py-1.5" />
          </label>
          <label className="block space-y-1">
            <span className="font-semibold">Footer Bar</span>
            <input value={design.footer} onChange={(e) => update('footer', e.target.value)} className="h-9 w-full rounded-lg border bg-background px-2.5" />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="font-semibold">Alignment</span>
              <select value={design.align} onChange={(e) => update('align', e.target.value as TextAlignMode)} className="h-9 w-full rounded-lg border bg-background px-2">
                <option value="center">Center</option>
                <option value="left">Left</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="flex justify-between font-semibold"><span>Headline Size</span><span>{design.headlineSize}</span></span>
              <input type="range" min="40" max="120" value={design.headlineSize} onChange={(e) => update('headlineSize', Number(e.target.value))} className="mt-2 w-full accent-primary" />
            </label>
          </div>

          <div className="rounded-lg border bg-background p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-semibold"><ImageIcon className="h-3.5 w-3.5" /> Background Photo</span>
              {bgImage && <button type="button" onClick={clearBg} className="text-[11px] font-semibold text-rose-600 hover:underline">Remove</button>}
            </div>
            <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed py-2 text-[11px] font-semibold hover:bg-muted">
              <Upload className="h-3.5 w-3.5" /> {bgName || 'Upload photo overlay (optional)'}
              <input type="file" accept="image/*" className="sr-only" onChange={handleUploadBg} />
            </label>
            {bgImage && (
              <label className="block space-y-1">
                <span className="flex justify-between text-[11px] text-muted-foreground"><span>Dark Overlay</span><span>{design.overlayOpacity}%</span></span>
                <input type="range" min="10" max="90" value={design.overlayOpacity} onChange={(e) => update('overlayOpacity', Number(e.target.value))} className="w-full accent-primary" />
              </label>
            )}
          </div>

          <div className="flex flex-wrap gap-4 pt-1">
            <label className="inline-flex items-center gap-1.5 font-semibold">
              <input type="checkbox" checked={design.showFrame} onChange={(e) => update('showFrame', e.target.checked)} className="accent-primary" /> Gold Frame
            </label>
            <label className="inline-flex items-center gap-1.5 font-semibold">
              <input type="checkbox" checked={design.showWatermark} onChange={(e) => update('showWatermark', e.target.checked)} className="accent-primary" /> Brand Watermark
            </label>
          </div>
        </div>

        {/* Live Canvas Preview */}
        <div className="flex flex-col items-center justify-center rounded-2xl border bg-slate-950/90 p-6 min-h-[480px]">
          <canvas
            ref={canvasRef}
            className="max-h-[540px] w-auto max-w-full rounded-lg shadow-2xl border border-white/10"
          />
          <p className="mt-3 text-xs text-slate-400">
            {PRESETS[design.preset].w} × {PRESETS[design.preset].h} px · {THEMES[design.theme].label}
          </p>
        </div>
      </div>

      {/* Saved Draft Designs */}
      {savedDesigns.length > 0 && (
        <div className="space-y-2 border-t pt-4">
          <h3 className="text-sm font-bold">Saved Poster Drafts ({savedDesigns.length})</h3>
          <div className="flex flex-wrap gap-2">
            {savedDesigns.map((d) => (
              <div key={d.id} className="inline-flex items-center gap-1.5 rounded-lg border bg-muted/30 px-2.5 py-1.5 text-xs">
                <button type="button" onClick={() => setDesign(d)} className="font-semibold hover:text-primary">{d.title}</button>
                <span className="text-muted-foreground">({d.preset})</span>
                <button type="button" onClick={() => deleteDraftDesign(d.id)} className="ml-1 text-rose-600 hover:text-rose-700" title="Delete draft">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
