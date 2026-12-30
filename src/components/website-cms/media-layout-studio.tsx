'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  LayoutGrid,
  Columns,
  GalleryHorizontalEnd,
  Sparkles,
  Undo2,
  Redo2,
  Monitor,
  Tablet,
  Smartphone,
  BookmarkCheck,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

export type MediaLayoutPreset =
  | 'cinematic-hero'
  | 'editorial-split'
  | 'masonry'
  | 'carousel'
  | 'grid'
  | 'magazine';

export interface MediaLayoutConfig {
  layout: MediaLayoutPreset;
  focalPoint: string;
  radius: number;
  gap: number;
  overlayOpacity: number;
  flip: boolean;
}

const DEFAULT_CFG: MediaLayoutConfig = {
  layout: 'masonry',
  focalPoint: 'center center',
  radius: 16,
  gap: 18,
  overlayOpacity: 0.4,
  flip: false,
};

const PRESETS: Array<{ id: MediaLayoutPreset; label: string; desc: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'cinematic-hero', label: 'Cinematic Hero', desc: 'Full-width visual storytelling banner', icon: Monitor },
  { id: 'editorial-split', label: 'Editorial Split', desc: 'Balanced text & photography', icon: Columns },
  { id: 'masonry', label: 'Masonry Gallery', desc: 'Mixed portrait & landscape, zero gaps', icon: LayoutGrid },
  { id: 'carousel', label: 'Media Carousel', desc: 'Horizontal swipe storytelling', icon: GalleryHorizontalEnd },
  { id: 'magazine', label: 'Magazine Feature', desc: '1 large feature + stacked items', icon: Sparkles },
  { id: 'grid', label: 'Smart Grid', desc: 'Uniform clean responsive grid', icon: LayoutGrid },
];

const FOCAL_ANCHORS = [
  'left top', 'center top', 'right top',
  'left center', 'center center', 'right center',
  'left bottom', 'center bottom', 'right bottom',
];

const STORAGE_KEY = 'baskps_media_layout_templates_v1';

interface Props {
  sampleCount?: number;
  hasPortrait?: boolean;
  hasVideo?: boolean;
  onApply?: (cfg: MediaLayoutConfig) => void;
}

export function MediaLayoutStudio({ sampleCount = 5, hasPortrait = true, hasVideo = true, onApply }: Props) {
  const { toast } = useToast();
  const [cfg, setCfg] = React.useState<MediaLayoutConfig>(DEFAULT_CFG);
  const [past, setPast] = React.useState<MediaLayoutConfig[]>([]);
  const [future, setFuture] = React.useState<MediaLayoutConfig[]>([]);
  const [viewport, setViewport] = React.useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [savedTemplates, setSavedTemplates] = React.useState<Array<{ name: string; cfg: MediaLayoutConfig }>>([]);

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setSavedTemplates(JSON.parse(raw));
    } catch { /* ignore */ }
  }, []);

  const updateCfg = (patch: Partial<MediaLayoutConfig>) => {
    setPast((p) => [...p.slice(-19), cfg]);
    setFuture([]);
    setCfg((cur) => ({ ...cur, ...patch }));
  };

  const undo = () => {
    if (!past.length) return;
    const prev = past[past.length - 1];
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [cfg, ...f]);
    setCfg(prev);
  };

  const redo = () => {
    if (!future.length) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setPast((p) => [...p, cfg]);
    setCfg(next);
  };

  const autoOptimize = () => {
    let rec: MediaLayoutPreset = 'grid';
    if (sampleCount === 1) rec = hasVideo ? 'cinematic-hero' : 'editorial-split';
    else if (sampleCount === 2) rec = 'editorial-split';
    else if (hasPortrait && sampleCount >= 4) rec = 'masonry';
    else if (sampleCount >= 3 && hasVideo) rec = 'magazine';
    else if (sampleCount > 6) rec = 'carousel';

    updateCfg({ layout: rec, gap: rec === 'masonry' ? 16 : 20, radius: rec === 'cinematic-hero' ? 20 : 14 });
    toast({ title: 'Auto-Optimized Layout', description: `Selected "${rec}" based on media mix & aspect ratios.` });
  };

  const saveTemplate = () => {
    const name = `${cfg.layout} · ${cfg.radius}px`;
    const next = [{ name, cfg }, ...savedTemplates.filter((t) => t.name !== name)].slice(0, 8);
    setSavedTemplates(next);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    onApply?.(cfg);
    toast({ title: 'Template Saved', description: `Saved reusable layout "${name}".` });
  };

  const previewWidth = viewport === 'mobile' ? 'max-w-[340px]' : viewport === 'tablet' ? 'max-w-[640px]' : 'w-full';

  return (
    <Card className="rounded-2xl border-slate-200">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <LayoutGrid className="w-4 h-4 text-amber-600" />
              Media Layout Studio (Universal Content Box)
            </CardTitle>
            <CardDescription className="text-xs mt-1">
              Professional auto-fit layout presets synced directly with the live BASKPS website CSS (<code>.bml-box</code>).
            </CardDescription>
          </div>
          <div className="flex items-center gap-1.5">
            <Button size="sm" variant="outline" className="h-8 px-2 text-xs" onClick={undo} disabled={!past.length} title="Undo"><Undo2 className="w-3.5 h-3.5" /></Button>
            <Button size="sm" variant="outline" className="h-8 px-2 text-xs" onClick={redo} disabled={!future.length} title="Redo"><Redo2 className="w-3.5 h-3.5" /></Button>
            <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={autoOptimize}>
              <Sparkles className="w-3.5 h-3.5 text-amber-600" /> Auto-Optimize
            </Button>
            <Button size="sm" className="h-8 text-xs gap-1 bg-slate-900 text-white hover:bg-slate-800" onClick={saveTemplate}>
              <BookmarkCheck className="w-3.5 h-3.5" /> Save Template
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Preset Selector */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {PRESETS.map((p) => {
            const Icon = p.icon;
            const active = cfg.layout === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => updateCfg({ layout: p.id })}
                className={`text-left rounded-xl border p-2.5 transition ${
                  active ? 'border-amber-500 bg-amber-50/70 ring-1 ring-amber-400' : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <Icon className={`w-4 h-4 mb-1 ${active ? 'text-amber-700' : 'text-slate-500'}`} />
                <div className="text-xs font-semibold text-slate-900">{p.label}</div>
                <div className="text-[10px] text-slate-500 leading-tight mt-0.5">{p.desc}</div>
              </button>
            );
          })}
        </div>

        {/* Controls Row */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs">
          <div className="space-y-1">
            <label className="font-medium text-slate-700">Border Radius: {cfg.radius}px</label>
            <input type="range" min={0} max={32} value={cfg.radius} onChange={(e) => updateCfg({ radius: Number(e.target.value) })} className="w-full" />
          </div>
          <div className="space-y-1">
            <label className="font-medium text-slate-700">Spacing / Gap: {cfg.gap}px</label>
            <input type="range" min={8} max={36} value={cfg.gap} onChange={(e) => updateCfg({ gap: Number(e.target.value) })} className="w-full" />
          </div>
          <div className="space-y-1">
            <label className="font-medium text-slate-700">Overlay Scrim: {Math.round(cfg.overlayOpacity * 100)}%</label>
            <input type="range" min={0} max={85} value={Math.round(cfg.overlayOpacity * 100)} onChange={(e) => updateCfg({ overlayOpacity: Number(e.target.value) / 100 })} className="w-full" />
          </div>
          <div className="space-y-1">
            <label className="font-medium text-slate-700">Focal Point</label>
            <div className="grid grid-cols-3 gap-1 w-24">
              {FOCAL_ANCHORS.map((fp) => (
                <button
                  key={fp}
                  type="button"
                  title={fp}
                  onClick={() => updateCfg({ focalPoint: fp })}
                  className={`h-5 rounded border transition ${cfg.focalPoint === fp ? 'bg-amber-600 border-amber-700' : 'bg-white border-slate-300 hover:bg-slate-100'}`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Live Responsive Preview */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1">
              <Button size="sm" variant={viewport === 'desktop' ? 'default' : 'outline'} className="h-7 px-2 text-xs gap-1" onClick={() => setViewport('desktop')}><Monitor className="w-3 h-3" /> Desktop</Button>
              <Button size="sm" variant={viewport === 'tablet' ? 'default' : 'outline'} className="h-7 px-2 text-xs gap-1" onClick={() => setViewport('tablet')}><Tablet className="w-3 h-3" /> Tablet</Button>
              <Button size="sm" variant={viewport === 'mobile' ? 'default' : 'outline'} className="h-7 px-2 text-xs gap-1" onClick={() => setViewport('mobile')}><Smartphone className="w-3 h-3" /> Mobile</Button>
            </div>
            <Badge variant="outline" className="text-[10px]">Preset: {cfg.layout}</Badge>
          </div>

          <div className={`mx-auto rounded-xl border border-slate-200 bg-white p-3 transition-all ${previewWidth}`}>
            <div
              style={{
                display: cfg.layout === 'carousel' ? 'flex' : cfg.layout === 'masonry' ? 'block' : 'grid',
                gridTemplateColumns:
                  cfg.layout === 'cinematic-hero'
                    ? '1fr'
                    : cfg.layout === 'editorial-split'
                    ? viewport === 'mobile' ? '1fr' : '1.1fr 0.9fr'
                    : cfg.layout === 'magazine'
                    ? viewport === 'mobile' ? '1fr' : '1.45fr 1fr'
                    : viewport === 'mobile' ? '1fr' : 'repeat(3, minmax(0, 1fr))',
                columnCount: cfg.layout === 'masonry' ? (viewport === 'mobile' ? 1 : viewport === 'tablet' ? 2 : 3) : undefined,
                gap: `${cfg.gap}px`,
                overflowX: cfg.layout === 'carousel' ? 'auto' : undefined,
              }}
            >
              {[
                { label: 'Hero Photo (16:9)', h: cfg.layout === 'cinematic-hero' ? 180 : cfg.layout === 'magazine' ? 160 : 95, bg: 'from-slate-900 to-blue-950' },
                { label: 'Reel (9:16)', h: cfg.layout === 'masonry' ? 150 : 95, bg: 'from-amber-900 to-slate-900' },
                { label: 'Campus (4:3)', h: 95, bg: 'from-emerald-900 to-slate-900' },
                { label: 'Achievement (1:1)', h: cfg.layout === 'masonry' ? 120 : 95, bg: 'from-indigo-900 to-slate-900' },
              ].map((b, i) => (
                <div
                  key={b.label}
                  className={`bg-gradient-to-br ${b.bg} text-white/90 text-[11px] font-medium flex items-end p-2.5`}
                  style={{
                    height: `${b.h}px`,
                    borderRadius: `${cfg.radius}px`,
                    marginBottom: cfg.layout === 'masonry' ? `${cfg.gap}px` : undefined,
                    minWidth: cfg.layout === 'carousel' ? '220px' : undefined,
                    gridRow: cfg.layout === 'magazine' && i === 0 && viewport !== 'mobile' ? 'span 2' : undefined,
                  }}
                >
                  {b.label}
                </div>
              ))}
            </div>
          </div>
        </div>

        {savedTemplates.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-slate-500">Saved templates:</span>
            {savedTemplates.map((t) => (
              <button
                key={t.name}
                type="button"
                onClick={() => updateCfg(t.cfg)}
                className="px-2 py-0.5 rounded-full border border-slate-300 bg-white hover:border-amber-500 text-slate-700"
              >
                {t.name}
              </button>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
