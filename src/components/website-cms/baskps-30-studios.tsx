'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import {
  Palette,
  RotateCcw,
  Film,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Sparkles,
  GraduationCap,
  ShieldAlert,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  ALLOWED_DISCOUNT_PERCENTS,
  DESIGN_PRESETS,
  type BaskpsClassCardConfig,
  type BaskpsCurtainConfig,
  type BaskpsDesignConfig,
  type BaskpsDesignPresetId,
  type BaskpsFeeDisplayConfig,
  type BaskpsStoryConfig,
} from '@/lib/baskps-cms-schema';

function move<T>(arr: T[], idx: number, delta: number): T[] {
  const next = idx + delta;
  if (next < 0 || next >= arr.length) return arr;
  const copy = [...arr];
  const [item] = copy.splice(idx, 1);
  copy.splice(next, 0, item);
  return copy;
}

export function VisualDesignStudioPanel({
  design,
  onChange,
}: {
  design: BaskpsDesignConfig;
  onChange: (next: BaskpsDesignConfig) => void;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="text-base flex items-center justify-between gap-2">
            <span className="flex items-center gap-2"><Palette className="w-4 h-4 text-[#0056a3]" /> Visual Design Studio</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onChange(DESIGN_PRESETS.royal_glass.config)}
              className="h-7 text-[11px] gap-1"
            >
              <RotateCcw className="w-3 h-3" /> Reset Default
            </Button>
          </CardTitle>
          <CardDescription className="text-xs">
            Controlled design tokens for BASKPS 3.0 glassmorphism — no arbitrary CSS/JS injection.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-bold">Design Presets</Label>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(DESIGN_PRESETS) as BaskpsDesignPresetId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChange(DESIGN_PRESETS[id].config)}
                  className={cn(
                    'px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors',
                    design.preset === id
                      ? 'bg-[#0056a3] text-white border-[#0056a3]'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                  )}
                >
                  {DESIGN_PRESETS[id].label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-xs font-bold">Glass Opacity ({Math.round(design.glassOpacity * 100)}%)</Label>
              <input
                type="range"
                min={0.05}
                max={0.95}
                step={0.01}
                value={design.glassOpacity}
                onChange={(e) => onChange({ ...design, glassOpacity: Number(e.target.value) })}
                className="w-full"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Backdrop Blur ({design.blurPx}px)</Label>
              <input
                type="range"
                min={0}
                max={32}
                step={1}
                value={design.blurPx}
                onChange={(e) => onChange({ ...design, blurPx: Number(e.target.value) })}
                className="w-full"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Card Radius ({design.cardRadiusPx}px)</Label>
              <input
                type="range"
                min={8}
                max={32}
                step={1}
                value={design.cardRadiusPx}
                onChange={(e) => onChange({ ...design, cardRadiusPx: Number(e.target.value) })}
                className="w-full"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Accent Colour</Label>
              <div className="flex gap-2">
                <Input
                  type="color"
                  value={/^#[0-9a-f]{6}$/i.test(design.accentColor) ? design.accentColor : '#D4A843'}
                  onChange={(e) => onChange({ ...design, accentColor: e.target.value })}
                  className="h-9 w-12 p-1"
                />
                <Input
                  value={design.accentColor}
                  onChange={(e) => onChange({ ...design, accentColor: e.target.value })}
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3">
            <span className="text-xs font-bold">Respect Visitor Reduced-Motion Preference</span>
            <Switch
              checked={design.respectReducedMotion}
              onCheckedChange={(v) => onChange({ ...design, respectReducedMotion: v })}
            />
          </div>
        </CardContent>
      </Card>

      {/* Live Glass Token Preview */}
      <Card className="rounded-2xl overflow-hidden">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Live Glass Preview</CardTitle>
          <CardDescription className="text-xs">Reflects your opacity, blur, radius &amp; accent tokens live.</CardDescription>
        </CardHeader>
        <CardContent>
          <div
            className="p-6 rounded-xl relative overflow-hidden"
            style={{
              background:
                design.themeMode === 'light'
                  ? 'linear-gradient(135deg, #e0f2fe 0%, #fef3c7 100%)'
                  : 'linear-gradient(135deg, #0b192c 0%, #1e293b 55%, #3a1c1c 100%)',
            }}
          >
            <div
              className="p-5 space-y-2 border"
              style={{
                backgroundColor:
                  design.themeMode === 'light'
                    ? `rgba(255,255,255,${design.glassOpacity})`
                    : `rgba(255,255,255,${design.glassOpacity})`,
                backdropFilter: `blur(${design.blurPx}px)`,
                WebkitBackdropFilter: `blur(${design.blurPx}px)`,
                borderRadius: `${design.cardRadiusPx}px`,
                borderColor: design.borderColor,
                color: design.themeMode === 'light' ? '#0f172a' : '#f8fafc',
              }}
            >
              <span
                className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider"
                style={{ backgroundColor: design.accentColor, color: '#0f172a' }}
              >
                {DESIGN_PRESETS[design.preset].label}
              </span>
              <h4 className="text-lg font-black">Baba Ajapal Singh Khalsa Public School</h4>
              <p className="text-xs opacity-85">ਬਾਬਾ ਅਜਾਪਾਲ ਸਿੰਘ ਖ਼ਾਲਸਾ ਪਬਲਿਕ ਸਕੂਲ, ਨਾਭਾ</p>
              <div className="pt-2 flex gap-2">
                <span
                  className="px-3 py-1.5 rounded-lg text-[11px] font-bold"
                  style={{ backgroundColor: design.accentColor, color: '#0f172a' }}
                >
                  Apply Now
                </span>
                <span className="px-3 py-1.5 rounded-lg text-[11px] font-bold border border-current/25">
                  Estimate Fee
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export function RoyalCurtainPanel({
  curtain,
  onChange,
}: {
  curtain: BaskpsCurtainConfig;
  onChange: (next: BaskpsCurtainConfig) => void;
}) {
  return (
    <Card className="rounded-2xl">
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-500" /> Royal Curtain Introduction Reveal
        </CardTitle>
        <CardDescription className="text-xs">
          Controls the opening animation displayed on BASKPS 3.0 without redeploying the website.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2">
        <div className="flex items-center justify-between rounded-xl border p-3">
          <span className="text-xs font-bold">Enable Curtain Reveal</span>
          <Switch checked={curtain.enabled} onCheckedChange={(v) => onChange({ ...curtain, enabled: v })} />
        </div>
        <div className="flex items-center justify-between rounded-xl border p-3">
          <span className="text-xs font-bold">Show Once Per Browser Session</span>
          <Switch checked={curtain.oncePerSession} onCheckedChange={(v) => onChange({ ...curtain, oncePerSession: v })} />
        </div>
        <div className="flex items-center justify-between rounded-xl border p-3">
          <span className="text-xs font-bold">Allow Visitor to Skip</span>
          <Switch checked={curtain.allowSkip} onCheckedChange={(v) => onChange({ ...curtain, allowSkip: v })} />
        </div>
        <div className="space-y-1">
          <Label className="text-xs font-bold">Duration ({curtain.durationMs} ms)</Label>
          <input
            type="range"
            min={600}
            max={5000}
            step={100}
            value={curtain.durationMs}
            onChange={(e) => onChange({ ...curtain, durationMs: Number(e.target.value) })}
            className="w-full"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs font-bold">Welcome Text (English)</Label>
          <Input value={curtain.welcomeTextEn} onChange={(e) => onChange({ ...curtain, welcomeTextEn: e.target.value })} className="text-xs" />
        </div>
        <div className="space-y-1">
          <Label className="text-xs font-bold">Welcome Text (ਪੰਜਾਬੀ)</Label>
          <Input value={curtain.welcomeTextPa} onChange={(e) => onChange({ ...curtain, welcomeTextPa: e.target.value })} className="text-xs" />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label className="text-xs font-bold">Logo URL (Optional https://...)</Label>
          <Input value={curtain.logoUrl} onChange={(e) => onChange({ ...curtain, logoUrl: e.target.value })} placeholder="https://..." className="text-xs font-mono" />
        </div>
      </CardContent>
    </Card>
  );
}

export function CinematicStoryStudioPanel({
  story,
  onChange,
}: {
  story: BaskpsStoryConfig;
  onChange: (next: BaskpsStoryConfig) => void;
}) {
  return (
    <div className="space-y-4">
      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="text-base flex items-center justify-between flex-wrap gap-2">
            <span className="flex items-center gap-2"><Film className="w-4 h-4 text-violet-600" /> Colour-Morphing Cinematic Scroll Story</span>
            <Switch checked={story.enabled} onCheckedChange={(v) => onChange({ ...story, enabled: v })} />
          </CardTitle>
          <CardDescription className="text-xs">
            Manage scroll-synced background video, fallback poster, scroll duration, and chapter scenes.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1"><Label className="text-xs font-bold">Story Title (EN)</Label><Input value={story.titleEn} onChange={(e) => onChange({ ...story, titleEn: e.target.value })} className="text-xs" /></div>
          <div className="space-y-1"><Label className="text-xs font-bold">Story Title (ਪੰਜਾਬੀ)</Label><Input value={story.titlePa} onChange={(e) => onChange({ ...story, titlePa: e.target.value })} className="text-xs" /></div>
          <div className="space-y-1"><Label className="text-xs font-bold">Scroll Duration ({story.scrollDurationVh}vh)</Label><Input type="number" min={200} max={800} value={story.scrollDurationVh} onChange={(e) => onChange({ ...story, scrollDurationVh: Number(e.target.value) || 450 })} className="text-xs" /></div>
          <div className="space-y-1 sm:col-span-2"><Label className="text-xs font-bold">Story Video URL (https://...)</Label><Input value={story.videoUrl} onChange={(e) => onChange({ ...story, videoUrl: e.target.value })} placeholder="https://.../campus-story.mp4" className="text-xs font-mono" /></div>
          <div className="space-y-1"><Label className="text-xs font-bold">Fallback Poster URL</Label><Input value={story.posterUrl} onChange={(e) => onChange({ ...story, posterUrl: e.target.value })} placeholder="https://..." className="text-xs font-mono" /></div>
          <div className="flex items-center justify-between rounded-xl border p-2.5"><span className="text-xs font-bold">Scroll-Sync Video</span><Switch checked={story.scrollSyncVideo} onCheckedChange={(v) => onChange({ ...story, scrollSyncVideo: v })} /></div>
          <div className="flex items-center justify-between rounded-xl border p-2.5"><span className="text-xs font-bold">Muted Autoplay</span><Switch checked={story.mutedAutoplay} onCheckedChange={(v) => onChange({ ...story, mutedAutoplay: v })} /></div>
          <div className="flex items-center justify-between rounded-xl border p-2.5"><span className="text-xs font-bold">Loop Video</span><Switch checked={story.loopVideo} onCheckedChange={(v) => onChange({ ...story, loopVideo: v })} /></div>
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="text-base flex items-center justify-between">
            <span>Story Scenes ({story.scenes.length})</span>
            <Button
              type="button"
              size="sm"
              className="h-8 text-xs gap-1"
              onClick={() => {
                const num = String(story.scenes.length + 1).padStart(2, '0');
                onChange({
                  ...story,
                  scenes: [
                    ...story.scenes,
                    {
                      id: `scene-${Date.now()}`,
                      ghostNumeral: num,
                      titleEn: `Chapter ${num}`,
                      titlePa: '',
                      descriptionEn: '',
                      descriptionPa: '',
                      bgColor: '#1b263b',
                      imageUrl: '',
                      mobileImageUrl: '',
                      videoUrl: '',
                      textPosition: 'left',
                      active: true,
                    },
                  ],
                });
              }}
            >
              <Plus className="w-3.5 h-3.5" /> Add Scene
            </Button>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {story.scenes.map((scene, idx) => (
            <div key={scene.id} className="rounded-xl border p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge className="font-mono text-xs" style={{ backgroundColor: scene.bgColor, color: '#fff' }}>
                    {scene.ghostNumeral}
                  </Badge>
                  <span className="text-xs font-bold">{scene.titleEn || 'Untitled Scene'}</span>
                </div>
                <div className="flex items-center gap-1">
                  <Button type="button" size="icon" variant="ghost" className="h-7 w-7" onClick={() => onChange({ ...story, scenes: move(story.scenes, idx, -1) })}><ArrowUp className="w-3 h-3" /></Button>
                  <Button type="button" size="icon" variant="ghost" className="h-7 w-7" onClick={() => onChange({ ...story, scenes: move(story.scenes, idx, 1) })}><ArrowDown className="w-3 h-3" /></Button>
                  <Switch checked={scene.active} onCheckedChange={(v) => onChange({ ...story, scenes: story.scenes.map((s) => (s.id === scene.id ? { ...s, active: v } : s)) })} />
                  <Button type="button" size="icon" variant="ghost" className="h-7 w-7 text-rose-600" onClick={() => onChange({ ...story, scenes: story.scenes.filter((s) => s.id !== scene.id) })}><Trash2 className="w-3.5 h-3.5" /></Button>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <Input placeholder="Title (EN)" value={scene.titleEn} onChange={(e) => onChange({ ...story, scenes: story.scenes.map((s) => (s.id === scene.id ? { ...s, titleEn: e.target.value } : s)) })} className="h-8 text-xs" />
                <Input placeholder="Title (ਪੰਜਾਬੀ)" value={scene.titlePa} onChange={(e) => onChange({ ...story, scenes: story.scenes.map((s) => (s.id === scene.id ? { ...s, titlePa: e.target.value } : s)) })} className="h-8 text-xs" />
                <div className="flex gap-1">
                  <Input type="color" value={/^#[0-9a-f]{6}$/i.test(scene.bgColor) ? scene.bgColor : '#0b192c'} onChange={(e) => onChange({ ...story, scenes: story.scenes.map((s) => (s.id === scene.id ? { ...s, bgColor: e.target.value } : s)) })} className="h-8 w-10 p-0.5" />
                  <Input value={scene.bgColor} onChange={(e) => onChange({ ...story, scenes: story.scenes.map((s) => (s.id === scene.id ? { ...s, bgColor: e.target.value } : s)) })} className="h-8 text-xs font-mono" />
                </div>
                <Input placeholder="Image URL (https://...)" value={scene.imageUrl} onChange={(e) => onChange({ ...story, scenes: story.scenes.map((s) => (s.id === scene.id ? { ...s, imageUrl: e.target.value } : s)) })} className="h-8 text-xs font-mono" />
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <Textarea rows={1} placeholder="Caption (EN)" value={scene.descriptionEn} onChange={(e) => onChange({ ...story, scenes: story.scenes.map((s) => (s.id === scene.id ? { ...s, descriptionEn: e.target.value } : s)) })} className="text-xs" />
                <Textarea rows={1} placeholder="Caption (ਪੰਜਾਬੀ)" value={scene.descriptionPa} onChange={(e) => onChange({ ...story, scenes: story.scenes.map((s) => (s.id === scene.id ? { ...s, descriptionPa: e.target.value } : s)) })} className="text-xs" />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

export function ClassRailAndFeeDisplayPanel({
  classCards,
  feeDisplay,
  onChangeClasses,
  onChangeFeeDisplay,
}: {
  classCards: BaskpsClassCardConfig[];
  feeDisplay: BaskpsFeeDisplayConfig;
  onChangeClasses: (next: BaskpsClassCardConfig[]) => void;
  onChangeFeeDisplay: (next: BaskpsFeeDisplayConfig) => void;
}) {
  const toggleDiscount = (pct: number) => {
    const has = feeDisplay.enabledDiscountPercents.includes(pct);
    const next = has
      ? feeDisplay.enabledDiscountPercents.filter((p) => p !== pct)
      : [...feeDisplay.enabledDiscountPercents, pct].sort((a, b) => a - b);
    onChangeFeeDisplay({ ...feeDisplay, enabledDiscountPercents: next });
  };

  return (
    <div className="space-y-4">
      <Card className="rounded-2xl border-amber-200 dark:border-amber-900">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-600" /> Admission Fee-Plan &amp; Discount Preview Settings
          </CardTitle>
          <CardDescription className="text-xs">
            Preview-only display options for the website calculator. Actual fee amounts and concessions always remain governed by SGPC Ledger ERP.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-xl border p-3">
              <span className="text-xs font-bold">Show Public Fee Estimator</span>
              <Switch checked={feeDisplay.showFeeEstimator} onCheckedChange={(v) => onChangeFeeDisplay({ ...feeDisplay, showFeeEstimator: v })} />
            </div>
            <div className="flex items-center justify-between rounded-xl border p-3">
              <span className="text-xs font-bold">Show Transport Range in Estimator</span>
              <Switch checked={feeDisplay.showTransportRange} onCheckedChange={(v) => onChangeFeeDisplay({ ...feeDisplay, showTransportRange: v })} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-bold">Visible Tuition Discount Preview Pills</Label>
            <div className="flex flex-wrap gap-2">
              {ALLOWED_DISCOUNT_PERCENTS.map((pct) => {
                const active = feeDisplay.enabledDiscountPercents.includes(pct);
                return (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => toggleDiscount(pct)}
                    className={cn(
                      'px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors',
                      active ? 'bg-[#0056a3] text-white border-[#0056a3]' : 'bg-slate-50 dark:bg-slate-800 border-slate-300'
                    )}
                  >
                    {pct}% Concession
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label className="text-xs font-bold">Discount Explanation (EN)</Label><Textarea rows={2} value={feeDisplay.discountNoteEn} onChange={(e) => onChangeFeeDisplay({ ...feeDisplay, discountNoteEn: e.target.value })} className="text-xs" /></div>
            <div className="space-y-1"><Label className="text-xs font-bold">Discount Explanation (ਪੰਜਾਬੀ)</Label><Textarea rows={2} value={feeDisplay.discountNotePa} onChange={(e) => onChangeFeeDisplay({ ...feeDisplay, discountNotePa: e.target.value })} className="text-xs" /></div>
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="text-base flex items-center justify-between">
            <span className="flex items-center gap-2"><GraduationCap className="w-4 h-4 text-sky-600" /> Interactive 3D Class Rail Cards ({classCards.length})</span>
            <Button
              type="button"
              size="sm"
              className="h-8 text-xs gap-1"
              onClick={() =>
                onChangeClasses([
                  ...classCards,
                  {
                    id: `class-card-${Date.now()}`,
                    classCode: 'VIII',
                    stage: 'Middle',
                    titleEn: 'Class VIII',
                    titlePa: 'ਜਮਾਤ ਅੱਠਵੀਂ',
                    descriptionEn: '',
                    descriptionPa: '',
                    imageUrl: '',
                    linkToFeeEstimator: true,
                    visible: true,
                  },
                ])
              }
            >
              <Plus className="w-3.5 h-3.5" /> Add Class Card
            </Button>
          </CardTitle>
          <CardDescription className="text-xs">
            Controls card presentation &amp; order only. Actual class availability always comes from SGPC Ledger.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {classCards.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-6">
              No custom class presentation cards yet. Add one to customize the 3D rail on BASKPS 3.0.
            </p>
          ) : (
            classCards.map((c, idx) => (
              <div key={c.id} className="rounded-xl border p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="font-mono text-[10px]">{c.classCode}</Badge>
                    <span className="text-xs font-bold">{c.titleEn}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button type="button" size="icon" variant="ghost" className="h-7 w-7" onClick={() => onChangeClasses(move(classCards, idx, -1))}><ArrowUp className="w-3 h-3" /></Button>
                    <Button type="button" size="icon" variant="ghost" className="h-7 w-7" onClick={() => onChangeClasses(move(classCards, idx, 1))}><ArrowDown className="w-3 h-3" /></Button>
                    <Switch checked={c.visible} onCheckedChange={(v) => onChangeClasses(classCards.map((x) => (x.id === c.id ? { ...x, visible: v } : x)))} />
                    <Button type="button" size="icon" variant="ghost" className="h-7 w-7 text-rose-600" onClick={() => onChangeClasses(classCards.filter((x) => x.id !== c.id))}><Trash2 className="w-3.5 h-3.5" /></Button>
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-4">
                  <Input placeholder="Code (e.g. VIII)" value={c.classCode} onChange={(e) => onChangeClasses(classCards.map((x) => (x.id === c.id ? { ...x, classCode: e.target.value } : x)))} className="h-8 text-xs" />
                  <Input placeholder="Stage" value={c.stage} onChange={(e) => onChangeClasses(classCards.map((x) => (x.id === c.id ? { ...x, stage: e.target.value } : x)))} className="h-8 text-xs" />
                  <Input placeholder="Title (EN)" value={c.titleEn} onChange={(e) => onChangeClasses(classCards.map((x) => (x.id === c.id ? { ...x, titleEn: e.target.value } : x)))} className="h-8 text-xs" />
                  <Input placeholder="Title (ਪੰਜਾਬੀ)" value={c.titlePa} onChange={(e) => onChangeClasses(classCards.map((x) => (x.id === c.id ? { ...x, titlePa: e.target.value } : x)))} className="h-8 text-xs" />
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
