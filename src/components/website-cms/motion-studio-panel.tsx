'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Copy, RotateCcw, Sparkles, Wand2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

const GLOBAL_PRESETS = [
  { id: 'cinematic-premium', label: 'Cinematic Premium', desc: 'Dramatic reveals, depth & slow transitions (Default)', speed: 55, intensity: 72 },
  { id: 'apple-minimal', label: 'Apple-inspired Minimal', desc: 'Subtle movement, clean typography (Academic pages)', speed: 75, intensity: 30 },
  { id: 'international-school', label: 'Modern International School', desc: 'Welcoming, elegant & editorial', speed: 65, intensity: 45 },
  { id: 'glass-motion', label: 'Glass & Motion', desc: 'Floating glass surfaces & soft gradients', speed: 60, intensity: 58 },
  { id: 'editorial-magazine', label: 'Editorial Magazine', desc: 'Staggered photography & storytelling', speed: 62, intensity: 48 },
] as const;

const MOTION_EFFECTS = [
  { id: 'depth-scroll', label: 'Multi-layer Parallax' },
  { id: 'magnetic-hover', label: 'Magnetic Hover' },
  { id: 'tilt-3d', label: '3D Tilt' },
  { id: 'zoom-reveal', label: 'Image Zoom Reveal' },
  { id: 'blur-sharp', label: 'Blur-to-Sharp' },
  { id: 'text-split', label: 'Text Split Reveal' },
  { id: 'stagger-enter', label: 'Staggered Entrance' },
  { id: 'circular-reveal', label: 'Circular Reveal' },
  { id: 'liquid-flow', label: 'Liquid Transition' },
  { id: 'floating-motion', label: 'Floating Motion' },
  { id: 'elastic-entry', label: 'Elastic Entrance' },
  { id: 'light-sweep', label: 'Light Sweep' },
  { id: 'gradient-flow', label: 'Gradient Flow' },
  { id: 'morph-shape', label: 'Morphing Shapes' },
  { id: 'perspective-flip', label: 'Perspective Flip' },
] as const;

const TRIGGERS = [
  { id: 'scroll', label: 'On scroll' },
  { id: 'hover', label: 'On hover' },
  { id: 'load', label: 'On page load' },
  { id: 'viewport', label: 'When entering viewport' },
] as const;

export interface MotionStudioConfig {
  preset: string;
  effect: string;
  speed: number;
  intensity: number;
  trigger: string;
  disabled: boolean;
}

const DEFAULT_MOTION: MotionStudioConfig = {
  preset: 'cinematic-premium',
  effect: 'depth-scroll',
  speed: 55,
  intensity: 45,
  trigger: 'scroll',
  disabled: false,
};

const STORAGE_KEY = 'baskps_motion_studio_v1';

export function MotionStudioPanel() {
  const { toast } = useToast();
  const [cfg, setCfg] = React.useState<MotionStudioConfig>(DEFAULT_MOTION);

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setCfg({ ...DEFAULT_MOTION, ...JSON.parse(raw) });
    } catch { /* ignore */ }
  }, []);

  const update = (patch: Partial<MotionStudioConfig>) => {
    setCfg((cur) => {
      const next = { ...cur, ...patch };
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  const copyConfig = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(cfg, null, 2));
      toast({ title: 'Copied Motion Config', description: 'Ready to attach to any CMS section.' });
    } catch {
      toast({ variant: 'destructive', title: 'Clipboard unavailable' });
    }
  };

  const speedMs = Math.round(1100 - cfg.speed * 7);

  return (
    <Card className="rounded-2xl border-slate-200">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Wand2 className="w-4 h-4 text-amber-600" />
              Cinematic Motion Studio
            </CardTitle>
            <CardDescription className="text-xs mt-1">
              Reusable 15-effect library &amp; 5 global design presets — respects <code>prefers-reduced-motion</code> &amp; low-tier mobile automatically.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5 text-xs text-slate-600">
              <Switch checked={!cfg.disabled} onCheckedChange={(on) => update({ disabled: !on })} />
              {cfg.disabled ? 'Motion Off' : 'Motion On'}
            </span>
            <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={() => update(DEFAULT_MOTION)}>
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </Button>
            <Button size="sm" className="h-8 text-xs gap-1 bg-slate-900 text-white hover:bg-slate-800" onClick={copyConfig}>
              <Copy className="w-3.5 h-3.5" /> Copy JSON
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* 5 Global Presets */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
          {GLOBAL_PRESETS.map((p) => {
            const active = cfg.preset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => update({ preset: p.id, speed: p.speed, intensity: p.intensity })}
                className={`text-left rounded-xl border p-2.5 transition ${
                  active ? 'border-amber-500 bg-amber-50/70 ring-1 ring-amber-400' : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="text-xs font-semibold text-slate-900">{p.label}</div>
                <div className="text-[10px] text-slate-500 mt-0.5 leading-tight">{p.desc}</div>
              </button>
            );
          })}
        </div>

        {/* Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs">
          <div className="space-y-1">
            <label className="font-medium text-slate-700">Animation Effect (15)</label>
            <select
              value={cfg.effect}
              onChange={(e) => update({ effect: e.target.value })}
              className="w-full h-8 rounded border border-slate-300 bg-white px-2 text-xs"
            >
              {MOTION_EFFECTS.map((ef) => (
                <option key={ef.id} value={ef.id}>{ef.label}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="font-medium text-slate-700">Speed: {cfg.speed}% ({speedMs}ms)</label>
            <input type="range" min={10} max={100} value={cfg.speed} onChange={(e) => update({ speed: Number(e.target.value) })} className="w-full" />
          </div>
          <div className="space-y-1">
            <label className="font-medium text-slate-700">Intensity: {cfg.intensity}%</label>
            <input type="range" min={0} max={100} value={cfg.intensity} onChange={(e) => update({ intensity: Number(e.target.value) })} className="w-full" />
          </div>
          <div className="space-y-1">
            <label className="font-medium text-slate-700">Trigger</label>
            <select
              value={cfg.trigger}
              onChange={(e) => update({ trigger: e.target.value })}
              className="w-full h-8 rounded border border-slate-300 bg-white px-2 text-xs"
            >
              {TRIGGERS.map((tr) => (
                <option key={tr.id} value={tr.id}>{tr.label}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Summary Badge + Interactive Preview */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-gradient-to-r from-slate-950 via-blue-950 to-slate-900 p-4 text-white">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-xs text-amber-300 font-semibold">
              <Sparkles className="w-3.5 h-3.5" /> Current Configuration
            </div>
            <div className="text-xs text-white/90">
              Preset: <strong>{cfg.preset}</strong> · Effect: <strong>{cfg.effect}</strong> · Speed: <strong>{cfg.speed}%</strong> · Intensity: <strong>{cfg.intensity}%</strong> · Trigger: <strong>{cfg.trigger}</strong>
            </div>
          </div>
          <Badge className={cfg.disabled ? 'bg-slate-600 text-white border-none' : 'bg-emerald-600 text-white border-none'}>
            {cfg.disabled ? 'Disabled (Accessibility)' : 'Active (GPU-Safe)'}
          </Badge>
        </div>
      </CardContent>
    </Card>
  );
}
