'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  BookmarkCheck,
  Copy,
  LayoutGrid,
  Monitor,
  Redo2,
  RotateCcw,
  Search,
  Smartphone,
  Sparkles,
  Star,
  Tablet,
  Undo2,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

export type LayoutCategory =
  | 'All'
  | 'Hero & Banners'
  | 'Editorial & Magazine'
  | 'Gallery & Collections'
  | 'Video & Cinematic'
  | 'Institutional & Academic'
  | 'Interactive & Motion';

export interface LayoutTemplateDef {
  id: string;
  label: string;
  category: Exclude<LayoutCategory, 'All'>;
  desc: string;
}

export const LAYOUT_TEMPLATES: LayoutTemplateDef[] = [
  // Hero & Banners (6)
  { id: 'cinematic-hero', label: 'Cinematic Hero', category: 'Hero & Banners', desc: 'Full-width visual storytelling hero' },
  { id: 'split-hero', label: 'Split Hero', category: 'Hero & Banners', desc: 'Headline left, photography right' },
  { id: 'full-bleed', label: 'Full Bleed', category: 'Hero & Banners', desc: 'Edge-to-edge wide photography' },
  { id: 'cinematic-video-hero', label: 'Cinematic Video Hero', category: 'Hero & Banners', desc: 'Full-bleed looping hero film' },
  { id: 'admissions-showcase', label: 'Admissions Showcase', category: 'Hero & Banners', desc: 'Enquiry CTA paired with campus photo' },
  { id: 'overlapping-hero', label: 'Overlapping Hero', category: 'Hero & Banners', desc: 'Floating card overlapping hero media' },

  // Editorial & Magazine (6)
  { id: 'editorial-split', label: 'Editorial Split', category: 'Editorial & Magazine', desc: 'Balanced text and media split' },
  { id: 'asymmetric-editorial', label: 'Asymmetric Editorial', category: 'Editorial & Magazine', desc: 'Unequal blocks with visual balance' },
  { id: 'overlapping-media', label: 'Overlapping Media', category: 'Editorial & Magazine', desc: 'Layered imagery with depth shadow' },
  { id: 'staggered-collage', label: 'Staggered Collage', category: 'Editorial & Magazine', desc: 'Offset 3-column photo collage' },
  { id: 'news-magazine', label: 'News Magazine', category: 'Editorial & Magazine', desc: 'Lead story + stacked news column' },
  { id: 'sticky-story', label: 'Sticky Story', category: 'Editorial & Magazine', desc: 'Sticky image alongside scrolling text' },

  // Gallery & Collections (8)
  { id: 'masonry', label: 'Pinterest Masonry', category: 'Gallery & Collections', desc: 'Mixed ratios, zero vertical gaps' },
  { id: 'bento-grid', label: 'Bento Grid', category: 'Gallery & Collections', desc: 'Dense feature bento boxes' },
  { id: 'justified-gallery', label: 'Justified Gallery', category: 'Gallery & Collections', desc: 'Fluid flex-wrapped photo rows' },
  { id: 'horizontal-gallery', label: 'Horizontal Gallery', category: 'Gallery & Collections', desc: 'Side-scrolling photo showcase' },
  { id: 'mosaic-grid', label: 'Mosaic Grid', category: 'Gallery & Collections', desc: 'Tight architectural 3-col mosaic' },
  { id: 'asymmetric-gallery', label: 'Asymmetric Gallery', category: 'Gallery & Collections', desc: '4:2 alternating editorial grid' },
  { id: 'carousel', label: 'Media Carousel', category: 'Gallery & Collections', desc: 'Touch scroll-snap swipe gallery' },
  { id: 'grid', label: 'Smart Grid', category: 'Gallery & Collections', desc: 'Clean uniform responsive grid' },

  // Video & Cinematic (6)
  { id: 'split-video', label: 'Split Video', category: 'Video & Cinematic', desc: 'Wide player + side commentary' },
  { id: 'video-mosaic', label: 'Video Mosaic', category: 'Video & Cinematic', desc: 'Compact multi-video grid' },
  { id: 'video-storytelling', label: 'Video Storytelling', category: 'Video & Cinematic', desc: 'Stacked cinematic film chapters' },
  { id: 'reels-row', label: 'Reels & Shorts Row', category: 'Video & Cinematic', desc: 'Vertical 9:16 portrait video row' },
  { id: 'videos-row', label: 'HD Videos Row', category: 'Video & Cinematic', desc: 'Landscape 16:9 widescreen row' },
  { id: 'floating-media', label: 'Floating Media', category: 'Video & Cinematic', desc: 'Deep-shadow elevated frames' },

  // Institutional & Academic (6)
  { id: 'principal-message', label: "Principal's Message", category: 'Institutional & Academic', desc: 'Portrait paired with formal letter' },
  { id: 'school-achievements', label: 'School Achievements', category: 'Institutional & Academic', desc: 'Image-led award cards' },
  { id: 'campus-showcase', label: 'Campus Showcase', category: 'Institutional & Academic', desc: 'Main campus + supporting frames' },
  { id: 'academic-highlights', label: 'Academic Highlights', category: 'Institutional & Academic', desc: '4-column structured pillar cards' },
  { id: 'events-timeline', label: 'Events Timeline', category: 'Institutional & Academic', desc: 'Chronological gold-ruled timeline' },
  { id: 'faculty-profiles', label: 'Faculty Profiles', category: 'Institutional & Academic', desc: 'Consistent 4:5 portrait cards' },

  // Interactive & Motion (4)
  { id: 'hover-reveal', label: 'Hover Reveal', category: 'Interactive & Motion', desc: 'Clean caption reveal on hover' },
  { id: 'image-zoom-cards', label: 'Image Zoom Cards', category: 'Interactive & Motion', desc: 'Smooth GPU scale-zoom on hover' },
  { id: 'comparison-grid', label: 'Comparison Grid', category: 'Interactive & Motion', desc: 'Side-by-side 2-column compare' },
  { id: 'scroll-reveal-media', label: 'Scroll Reveal Media', category: 'Interactive & Motion', desc: 'Lens-focus staggered reveal' },
];

export interface MediaLayoutConfig {
  layout: string;
  focalPoint: string;
  radius: number;
  gap: number;
  overlayOpacity: number;
  animIntensity: 'none' | 'subtle' | 'cinematic';
}

const DEFAULT_CFG: MediaLayoutConfig = {
  layout: 'masonry',
  focalPoint: 'center center',
  radius: 16,
  gap: 18,
  overlayOpacity: 0.4,
  animIntensity: 'cinematic',
};

const CATEGORIES: LayoutCategory[] = [
  'All',
  'Hero & Banners',
  'Editorial & Magazine',
  'Gallery & Collections',
  'Video & Cinematic',
  'Institutional & Academic',
  'Interactive & Motion',
];

const FOCAL_ANCHORS = [
  'left top', 'center top', 'right top',
  'left center', 'center center', 'right center',
  'left bottom', 'center bottom', 'right bottom',
];

const TEMPLATES_KEY = 'baskps_media_layout_templates_v2';
const FAVS_KEY = 'baskps_media_layout_favs_v1';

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
  const [category, setCategory] = React.useState<LayoutCategory>('All');
  const [search, setSearch] = React.useState('');
  const [onlyFavs, setOnlyFavs] = React.useState(false);
  const [favs, setFavs] = React.useState<string[]>([]);
  const [savedTemplates, setSavedTemplates] = React.useState<Array<{ name: string; cfg: MediaLayoutConfig }>>([]);

  React.useEffect(() => {
    try {
      const t = localStorage.getItem(TEMPLATES_KEY);
      if (t) setSavedTemplates(JSON.parse(t));
      const f = localStorage.getItem(FAVS_KEY);
      if (f) setFavs(JSON.parse(f));
    } catch { /* ignore */ }
  }, []);

  const updateCfg = (patch: Partial<MediaLayoutConfig>) => {
    setPast((p) => [...p.slice(-19), cfg]);
    setFuture([]);
    setCfg((cur) => ({ ...cur, ...patch }));
  };

  const toggleFav = (id: string) => {
    const next = favs.includes(id) ? favs.filter((x) => x !== id) : [...favs, id];
    setFavs(next);
    try { localStorage.setItem(FAVS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  };

  const undo = () => {
    if (!past.length) return;
    setFuture((f) => [cfg, ...f]);
    setCfg(past[past.length - 1]);
    setPast((p) => p.slice(0, -1));
  };

  const redo = () => {
    if (!future.length) return;
    setPast((p) => [...p, cfg]);
    setCfg(future[0]);
    setFuture((f) => f.slice(1));
  };

  const autoOptimize = () => {
    let rec = 'grid';
    if (sampleCount === 1) rec = hasVideo ? 'cinematic-video-hero' : 'editorial-split';
    else if (sampleCount === 2) rec = 'comparison-grid';
    else if (hasPortrait && sampleCount >= 4) rec = 'masonry';
    else if (sampleCount >= 3 && hasVideo) rec = 'news-magazine';
    else if (sampleCount > 6) rec = 'carousel';
    updateCfg({ layout: rec });
    toast({ title: 'Auto-Optimized Layout', description: `Selected "${rec}" from 36 templates.` });
  };

  const saveTemplate = (customName?: string) => {
    const name = customName || `${cfg.layout} · ${cfg.radius}px`;
    const next = [{ name, cfg }, ...savedTemplates.filter((t) => t.name !== name)].slice(0, 12);
    setSavedTemplates(next);
    try { localStorage.setItem(TEMPLATES_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    onApply?.(cfg);
    toast({ title: 'Template Saved', description: `Saved "${name}".` });
  };

  const filtered = LAYOUT_TEMPLATES.filter((t) => {
    if (onlyFavs && !favs.includes(t.id)) return false;
    if (category !== 'All' && t.category !== category) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return t.label.toLowerCase().includes(q) || t.desc.toLowerCase().includes(q) || t.category.toLowerCase().includes(q);
    }
    return true;
  });

  const previewWidth = viewport === 'mobile' ? 'max-w-[340px]' : viewport === 'tablet' ? 'max-w-[660px]' : 'w-full';

  return (
    <Card className="rounded-2xl border-slate-200">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <LayoutGrid className="w-4 h-4 text-amber-600" />
              Visual Layout Engine — 36 Responsive Templates
            </CardTitle>
            <CardDescription className="text-xs mt-1">
              Every template maps 1:1 to live CSS (<code>.bml-box[data-bml-layout]</code>) across desktop, tablet, and mobile.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button size="sm" variant="outline" className="h-8 px-2" onClick={undo} disabled={!past.length} title="Undo"><Undo2 className="w-3.5 h-3.5" /></Button>
            <Button size="sm" variant="outline" className="h-8 px-2" onClick={redo} disabled={!future.length} title="Redo"><Redo2 className="w-3.5 h-3.5" /></Button>
            <Button size="sm" variant="outline" className="h-8 px-2 text-xs gap-1" onClick={() => updateCfg(DEFAULT_CFG)} title="Reset"><RotateCcw className="w-3.5 h-3.5" /> Reset</Button>
            <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={() => saveTemplate(`${cfg.layout}-copy-${Date.now().toString().slice(-3)}`)}><Copy className="w-3.5 h-3.5" /> Duplicate</Button>
            <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={autoOptimize}><Sparkles className="w-3.5 h-3.5 text-amber-600" /> Auto-Optimize</Button>
            <Button size="sm" className="h-8 text-xs gap-1 bg-slate-900 text-white hover:bg-slate-800" onClick={() => saveTemplate()}><BookmarkCheck className="w-3.5 h-3.5" /> Save Custom</Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Search & Category Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
            <Input
              placeholder="Search 36 layouts..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 pl-8 text-xs"
            />
          </div>
          <Button
            size="sm"
            variant={onlyFavs ? 'default' : 'outline'}
            className="h-8 text-xs gap-1"
            onClick={() => setOnlyFavs((v) => !v)}
          >
            <Star className={`w-3.5 h-3.5 ${onlyFavs ? 'fill-current' : ''}`} /> Favourites ({favs.length})
          </Button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <Button
              key={cat}
              size="sm"
              variant={category === cat ? 'default' : 'outline'}
              className="h-7 text-[11px] px-2.5"
              onClick={() => setCategory(cat)}
            >
              {cat}
            </Button>
          ))}
        </div>

        {/* 36 Template Selector Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 max-h-64 overflow-y-auto pr-1">
          {filtered.map((t) => {
            const active = cfg.layout === t.id;
            const isFav = favs.includes(t.id);
            return (
              <div
                key={t.id}
                onClick={() => updateCfg({ layout: t.id })}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && updateCfg({ layout: t.id })}
                className={`relative text-left rounded-xl border p-2.5 cursor-pointer transition ${
                  active ? 'border-amber-500 bg-amber-50/70 ring-1 ring-amber-400' : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <button
                  type="button"
                  aria-label="Toggle favourite"
                  onClick={(e) => { e.stopPropagation(); toggleFav(t.id); }}
                  className="absolute top-1.5 right-1.5 p-0.5 text-amber-500 hover:scale-110"
                >
                  <Star className={`w-3 h-3 ${isFav ? 'fill-amber-500' : 'text-slate-300'}`} />
                </button>
                <div className="text-[11px] font-semibold text-slate-900 pr-4 leading-snug">{t.label}</div>
                <div className="text-[9px] text-amber-700/80 font-medium mt-0.5">{t.category}</div>
                <div className="text-[10px] text-slate-500 leading-tight mt-0.5">{t.desc}</div>
              </div>
            );
          })}
        </div>

        {/* Tuning Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs">
          <div className="space-y-1">
            <label className="font-medium text-slate-700">Radius: {cfg.radius}px</label>
            <input type="range" min={0} max={32} value={cfg.radius} onChange={(e) => updateCfg({ radius: Number(e.target.value) })} className="w-full" />
          </div>
          <div className="space-y-1">
            <label className="font-medium text-slate-700">Gap: {cfg.gap}px</label>
            <input type="range" min={6} max={36} value={cfg.gap} onChange={(e) => updateCfg({ gap: Number(e.target.value) })} className="w-full" />
          </div>
          <div className="space-y-1">
            <label className="font-medium text-slate-700">Overlay: {Math.round(cfg.overlayOpacity * 100)}%</label>
            <input type="range" min={0} max={85} value={Math.round(cfg.overlayOpacity * 100)} onChange={(e) => updateCfg({ overlayOpacity: Number(e.target.value) / 100 })} className="w-full" />
          </div>
          <div className="space-y-1">
            <label className="font-medium text-slate-700">Animation</label>
            <select
              value={cfg.animIntensity}
              onChange={(e) => updateCfg({ animIntensity: e.target.value as MediaLayoutConfig['animIntensity'] })}
              className="w-full h-7 rounded border border-slate-300 bg-white px-2 text-xs"
            >
              <option value="none">None (Instant)</option>
              <option value="subtle">Subtle</option>
              <option value="cinematic">Cinematic</option>
            </select>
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
                  className={`h-5 rounded border ${cfg.focalPoint === fp ? 'bg-amber-600 border-amber-700' : 'bg-white border-slate-300 hover:bg-slate-100'}`}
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
            <Badge variant="outline" className="text-[10px]">
              Active: {cfg.layout} · {filtered.length}/36 shown
            </Badge>
          </div>
          <div className={`mx-auto rounded-xl border border-slate-200 bg-white p-3 transition-all ${previewWidth}`}>
            <div className="text-[11px] text-slate-500 mb-2">
              Live geometry preview (<code>data-bml-layout=&quot;{cfg.layout}&quot;</code> · <code>data-bml-anim=&quot;{cfg.animIntensity}&quot;</code>)
            </div>
            <div
              style={{
                display: ['carousel', 'horizontal-gallery', 'justified-gallery'].includes(cfg.layout)
                  ? 'flex'
                  : ['masonry', 'events-timeline', 'video-storytelling'].includes(cfg.layout)
                  ? 'block'
                  : 'grid',
                flexWrap: cfg.layout === 'justified-gallery' ? 'wrap' : undefined,
                overflowX: ['carousel', 'horizontal-gallery'].includes(cfg.layout) ? 'auto' : undefined,
                columnCount: cfg.layout === 'masonry' ? (viewport === 'mobile' ? 1 : viewport === 'tablet' ? 2 : 3) : undefined,
                gridTemplateColumns:
                  viewport === 'mobile'
                    ? '1fr'
                    : ['bento-grid', 'academic-highlights'].includes(cfg.layout)
                    ? 'repeat(4, minmax(0, 1fr))'
                    : ['comparison-grid', 'editorial-split', 'split-hero', 'split-video', 'news-magazine', 'campus-showcase', 'principal-message'].includes(cfg.layout)
                    ? '1.2fr 0.8fr'
                    : ['cinematic-hero', 'cinematic-video-hero', 'full-bleed'].includes(cfg.layout)
                    ? '1fr'
                    : 'repeat(3, minmax(0, 1fr))',
                gap: `${cfg.gap}px`,
              }}
            >
              {[
                { label: 'Hero (16:9)', h: cfg.layout.includes('hero') ? 160 : 90, bg: 'from-slate-900 to-blue-950' },
                { label: 'Reel (9:16)', h: cfg.layout === 'masonry' ? 140 : 90, bg: 'from-amber-900 to-slate-900' },
                { label: 'Campus (4:3)', h: 90, bg: 'from-emerald-900 to-slate-900' },
                { label: 'Award (1:1)', h: cfg.layout === 'masonry' ? 115 : 90, bg: 'from-indigo-900 to-slate-900' },
              ].map((b) => (
                <div
                  key={b.label}
                  className={`bg-gradient-to-br ${b.bg} text-white/90 text-[10px] font-medium flex items-end p-2`}
                  style={{
                    height: `${b.h}px`,
                    borderRadius: `${cfg.radius}px`,
                    marginBottom: ['masonry', 'events-timeline', 'video-storytelling'].includes(cfg.layout) ? `${cfg.gap}px` : undefined,
                    minWidth: ['carousel', 'horizontal-gallery'].includes(cfg.layout) ? '200px' : undefined,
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
            <span className="text-slate-500">Custom saved:</span>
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
