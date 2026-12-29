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
  ArrowDown,
  ArrowUp,
  Copy,
  ExternalLink,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  Video,
} from 'lucide-react';

export type SocialPlatform = 'facebook' | 'instagram' | 'youtube' | 'video' | 'image';

export interface SocialMediaItem {
  id: string;
  platform: SocialPlatform;
  url: string;
  posterUrl: string;
  titleEn: string;
  titlePa: string;
  category: string;
  visible: boolean;
  featured: boolean;
}

export interface HomeSectionMedia {
  type: 'image' | 'video';
  ratio: string;
  desktopUrl: string;
  mobileUrl: string;
  posterUrl: string;
  focalPoint: string;
  fit: 'cover' | 'contain';
  approved: boolean;
}

export interface HomeSectionItem {
  id: string;
  order: number;
  visible: boolean;
  background: 'light' | 'ivory-alt' | 'emerald' | 'obsidian' | 'cinema';
  animation: 'fade-up' | 'reveal-left' | 'reveal-right' | 'zoom-soft' | 'none';
  headingEn?: string;
  headingPa?: string;
  descriptionEn?: string;
  descriptionPa?: string;
  media?: HomeSectionMedia;
}

export const DEFAULT_BASKPS_SECTIONS: HomeSectionItem[] = [
  { id: 'hero', order: 1, visible: true, background: 'cinema', animation: 'fade-up', headingEn: 'Baba Ajapal Singh Khalsa Public School, Nabha', media: { type: 'video', ratio: 'hero', desktopUrl: '', mobileUrl: '', posterUrl: '', focalPoint: 'center center', fit: 'cover', approved: false } },
  { id: 'school-identity', order: 2, visible: true, background: 'light', animation: 'fade-up', headingEn: 'Institutional Identity & Stewardship', media: { type: 'image', ratio: 'card', desktopUrl: '', mobileUrl: '', posterUrl: '', focalPoint: 'center center', fit: 'cover', approved: false } },
  { id: 'welcome-message', order: 3, visible: true, background: 'ivory-alt', animation: 'reveal-left', headingEn: 'Principal’s & Leadership Message', media: { type: 'image', ratio: 'portrait', desktopUrl: '', mobileUrl: '', posterUrl: '', focalPoint: 'center top', fit: 'cover', approved: false } },
  { id: 'sikh-heritage', order: 4, visible: true, background: 'emerald', animation: 'fade-up', headingEn: 'Sikh Heritage & Living Values', media: { type: 'image', ratio: 'cinema', desktopUrl: '', mobileUrl: '', posterUrl: '', focalPoint: 'center center', fit: 'cover', approved: false } },
  { id: 'educational-philosophy', order: 5, visible: true, background: 'light', animation: 'fade-up', headingEn: 'Our Educational Philosophy', media: { type: 'image', ratio: 'card', desktopUrl: '', mobileUrl: '', posterUrl: '', focalPoint: 'center center', fit: 'cover', approved: false } },
  { id: 'pre-primary', order: 6, visible: true, background: 'ivory-alt', animation: 'reveal-right', headingEn: 'Pre-Primary — Nursery, LKG & UKG', media: { type: 'image', ratio: 'card', desktopUrl: '', mobileUrl: '', posterUrl: '', focalPoint: 'center center', fit: 'cover', approved: false } },
  { id: 'primary', order: 7, visible: true, background: 'light', animation: 'reveal-left', headingEn: 'Primary School — Classes I to V', media: { type: 'image', ratio: 'card', desktopUrl: '', mobileUrl: '', posterUrl: '', focalPoint: 'center center', fit: 'cover', approved: false } },
  { id: 'middle-school', order: 8, visible: true, background: 'ivory-alt', animation: 'reveal-right', headingEn: 'Middle School — Classes VI to VIII', media: { type: 'image', ratio: 'card', desktopUrl: '', mobileUrl: '', posterUrl: '', focalPoint: 'center center', fit: 'cover', approved: false } },
  { id: 'music-arts', order: 13, visible: true, background: 'obsidian', animation: 'fade-up', headingEn: 'Gurmat Sangeet, Music & Creative Arts', media: { type: 'image', ratio: 'cinema', desktopUrl: '', mobileUrl: '', posterUrl: '', focalPoint: 'center center', fit: 'cover', approved: false } },
  { id: 'sports', order: 14, visible: true, background: 'light', animation: 'reveal-left', headingEn: 'Sports, Fitness & Teamwork', media: { type: 'image', ratio: 'card', desktopUrl: '', mobileUrl: '', posterUrl: '', focalPoint: 'center center', fit: 'cover', approved: false } },
  { id: 'seva', order: 15, visible: true, background: 'ivory-alt', animation: 'reveal-right', headingEn: 'Seva & Community Engagement', media: { type: 'image', ratio: 'card', desktopUrl: '', mobileUrl: '', posterUrl: '', focalPoint: 'center center', fit: 'cover', approved: false } },
  { id: 'campus-experience', order: 18, visible: true, background: 'emerald', animation: 'zoom-soft', headingEn: 'Interactive Campus Experience', media: { type: 'video', ratio: 'cinema', desktopUrl: '', mobileUrl: '', posterUrl: '', focalPoint: 'center center', fit: 'cover', approved: false } },
  { id: 'events', order: 19, visible: true, background: 'light', animation: 'fade-up', headingEn: 'School Events & Celebrations', media: { type: 'image', ratio: 'card', desktopUrl: '', mobileUrl: '', posterUrl: '', focalPoint: 'center center', fit: 'cover', approved: false } },
  { id: 'admissions', order: 22, visible: true, background: 'emerald', animation: 'fade-up', headingEn: 'Admissions 2027–28 — Nursery to Class VIII', media: { type: 'image', ratio: 'card', desktopUrl: '', mobileUrl: '', posterUrl: '', focalPoint: 'center center', fit: 'cover', approved: false } },
];

function detectPlatform(url: string): SocialPlatform {
  const s = url.trim().toLowerCase();
  if (s.includes('facebook.com') || s.includes('fb.watch') || s.includes('fb.com')) return 'facebook';
  if (s.includes('instagram.com') || s.includes('instagr.am')) return 'instagram';
  if (s.includes('youtube.com') || s.includes('youtu.be')) return 'youtube';
  if (/\.(mp4|webm|mov)(\?|$)/i.test(s)) return 'video';
  return 'image';
}

function moveArr<T>(arr: T[], i: number, delta: number): T[] {
  const target = i + delta;
  if (target < 0 || target >= arr.length) return arr;
  const copy = [...arr];
  const [it] = copy.splice(i, 1);
  copy.splice(target, 0, it);
  return copy;
}

interface Props {
  motionLevel: 'full' | 'reduced' | 'off';
  onMotionLevelChange: (next: 'full' | 'reduced' | 'off') => void;
  socialMedia: SocialMediaItem[];
  onSocialMediaChange: (next: SocialMediaItem[]) => void;
  homeSections: HomeSectionItem[];
  onHomeSectionsChange: (next: HomeSectionItem[]) => void;
}

export function LiveWebsiteControlsPanel({
  motionLevel,
  onMotionLevelChange,
  socialMedia,
  onSocialMediaChange,
  homeSections,
  onHomeSectionsChange,
}: Props) {
  const [newUrl, setNewUrl] = React.useState('');
  const [newPoster, setNewPoster] = React.useState('');
  const [newTitleEn, setNewTitleEn] = React.useState('');
  const [newTitlePa, setNewTitlePa] = React.useState('');
  const [newCat, setNewCat] = React.useState('events');
  const [expandedId, setExpandedId] = React.useState<string | null>('hero');

  const workingSections = homeSections.length > 0 ? homeSections : DEFAULT_BASKPS_SECTIONS;

  function addSocialItem() {
    const cleanUrl = newUrl.trim();
    if (!/^https:\/\//i.test(cleanUrl)) return;
    const item: SocialMediaItem = {
      id: `social-${Date.now()}`,
      platform: detectPlatform(cleanUrl),
      url: cleanUrl,
      posterUrl: /^https:\/\//i.test(newPoster.trim()) ? newPoster.trim() : '',
      titleEn: newTitleEn.trim() || 'School Highlight',
      titlePa: newTitlePa.trim(),
      category: newCat,
      visible: true,
      featured: false,
    };
    onSocialMediaChange([item, ...socialMedia]);
    setNewUrl('');
    setNewPoster('');
    setNewTitleEn('');
    setNewTitlePa('');
  }

  function updateSection(idx: number, patch: Partial<HomeSectionItem>) {
    const copy = workingSections.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    onHomeSectionsChange(copy.map((s, i) => ({ ...s, order: i + 1 })));
  }

  function updateSectionMedia(idx: number, patch: Partial<HomeSectionMedia>) {
    const curr = workingSections[idx];
    const baseMedia: HomeSectionMedia = curr.media || {
      type: 'image',
      ratio: 'card',
      desktopUrl: '',
      mobileUrl: '',
      posterUrl: '',
      focalPoint: 'center center',
      fit: 'cover',
      approved: false,
    };
    updateSection(idx, { media: { ...baseMedia, ...patch } });
  }

  function addCustomSection() {
    const id = `custom-${Date.now().toString(36)}`;
    const next: HomeSectionItem = {
      id,
      order: workingSections.length + 1,
      visible: true,
      background: 'light',
      animation: 'fade-up',
      headingEn: 'New Custom Section',
      headingPa: 'ਨਵਾਂ ਭਾਗ',
      descriptionEn: 'Edit heading, description, background, animation, and optional media URL.',
      descriptionPa: '',
      media: { type: 'image', ratio: 'card', desktopUrl: '', mobileUrl: '', posterUrl: '', focalPoint: 'center center', fit: 'cover', approved: false },
    };
    onHomeSectionsChange([...workingSections, next]);
    setExpandedId(id);
  }

  function duplicateSection(idx: number) {
    const src = workingSections[idx];
    const id = `${src.id}-copy-${Date.now().toString(36).slice(-4)}`;
    const clone: HomeSectionItem = {
      ...src,
      id,
      headingEn: `${src.headingEn || src.id} (Copy)`,
      media: src.media ? { ...src.media } : undefined,
    };
    const next = [...workingSections];
    next.splice(idx + 1, 0, clone);
    onHomeSectionsChange(next.map((s, i) => ({ ...s, order: i + 1 })));
    setExpandedId(id);
  }

  function deleteSection(idx: number) {
    const next = workingSections.filter((_, i) => i !== idx);
    onHomeSectionsChange(next.map((s, i) => ({ ...s, order: i + 1 })));
  }

  return (
    <div className="space-y-5">
      {/* 1. Global Animation / Motion Level */}
      <Card className="rounded-2xl">
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#0056a3]" /> Website Motion &amp; Animation Level
          </CardTitle>
          <CardDescription className="text-xs">
            Applies live to BASKPS Website 2.0 when you click Publish Live.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {(['full', 'reduced', 'off'] as const).map((lvl) => (
            <Button
              key={lvl}
              type="button"
              size="sm"
              variant={motionLevel === lvl ? 'default' : 'outline'}
              className={motionLevel === lvl ? 'bg-[#0056a3] text-white text-xs font-bold' : 'text-xs font-bold'}
              onClick={() => onMotionLevelChange(lvl)}
            >
              {lvl === 'full' ? 'Full Cinematic' : lvl === 'reduced' ? 'Reduced Motion' : 'Static (Off)'}
            </Button>
          ))}
        </CardContent>
      </Card>

      {/* 2. Social Media & Direct Video Gallery Links (Facebook / Instagram / YouTube / Direct MP4 / Image) */}
      <Card className="rounded-2xl border-sky-200 dark:border-sky-900">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Video className="w-4 h-4 text-[#0056a3]" /> Social &amp; Direct Media Gallery Links
          </CardTitle>
          <CardDescription className="text-xs">
            Paste any <strong>Facebook Reel/Video</strong>, <strong>Instagram Reel/Post</strong>, <strong>YouTube Video/Shorts</strong>, direct <strong>.mp4</strong>, or <strong>https:// image</strong> link to display and play directly on the website gallery.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 rounded-xl border bg-slate-50 dark:bg-slate-900/60 p-3">
            <div className="sm:col-span-2 lg:col-span-2 space-y-1">
              <Label className="text-[11px] font-bold">Facebook / Instagram / YouTube / MP4 / Image URL (https://) *</Label>
              <Input
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="https://www.facebook.com/... or https://www.instagram.com/reel/... or https://youtu.be/..."
                className="text-xs bg-white dark:bg-slate-950"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold">Category</Label>
              <select
                value={newCat}
                onChange={(e) => setNewCat(e.target.value)}
                className="w-full h-9 rounded-md border border-input bg-white dark:bg-slate-950 px-2.5 text-xs"
              >
                <option value="campus">Campus</option>
                <option value="events">Events</option>
                <option value="sports">Sports</option>
                <option value="music_arts">Gurmat Sangeet &amp; Arts</option>
                <option value="academics">Academics</option>
              </select>
            </div>
            <Input
              value={newTitleEn}
              onChange={(e) => setNewTitleEn(e.target.value)}
              placeholder="Title (English)"
              className="text-xs bg-white dark:bg-slate-950"
            />
            <Input
              value={newTitlePa}
              onChange={(e) => setNewTitlePa(e.target.value)}
              placeholder="Title (ਪੰਜਾਬੀ)"
              className="text-xs bg-white dark:bg-slate-950"
            />
            <Input
              value={newPoster}
              onChange={(e) => setNewPoster(e.target.value)}
              placeholder="Thumbnail / Poster URL (optional)"
              className="text-xs bg-white dark:bg-slate-950"
            />
            <div className="sm:col-span-2 lg:col-span-3 flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-muted-foreground">
                Detected platform: <strong>{newUrl.trim() ? detectPlatform(newUrl).toUpperCase() : '—'}</strong>
              </span>
              <Button
                type="button"
                size="sm"
                onClick={addSocialItem}
                disabled={!/^https:\/\//i.test(newUrl.trim())}
                className="h-8 gap-1 bg-[#0056a3] text-white text-xs font-bold"
              >
                <Plus className="w-3.5 h-3.5" /> Add Media Link
              </Button>
            </div>
          </div>

          {socialMedia.length === 0 ? (
            <p className="text-xs text-muted-foreground py-3 text-center border border-dashed rounded-xl">
              No social or direct media links added yet. Paste a Facebook, Instagram, YouTube, MP4, or image URL above and click Publish Live.
            </p>
          ) : (
            <div className="space-y-2">
              {socialMedia.map((item, idx) => (
                <div key={item.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline" className="text-[10px] uppercase font-bold">{item.platform}</Badge>
                      <Badge variant="secondary" className="text-[10px]">{item.category}</Badge>
                      <span className="text-xs font-bold truncate">{item.titleEn}</span>
                    </div>
                    <a href={item.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] text-sky-700 dark:text-sky-400 hover:underline truncate max-w-full">
                      {item.url} <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <label className="flex items-center gap-1.5 text-[11px] font-semibold">
                      <Switch
                        checked={item.visible}
                        onCheckedChange={(v) => onSocialMediaChange(socialMedia.map((s, i) => (i === idx ? { ...s, visible: v } : s)))}
                      />
                      Visible
                    </label>
                    <label className="flex items-center gap-1.5 text-[11px] font-semibold">
                      <Switch
                        checked={item.featured}
                        onCheckedChange={(v) => onSocialMediaChange(socialMedia.map((s, i) => (i === idx ? { ...s, featured: v } : s)))}
                      />
                      Featured
                    </label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-rose-600"
                      onClick={() => onSocialMediaChange(socialMedia.filter((_, i) => i !== idx))}
                      aria-label="Remove media link"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 3. Real Homepage Sections & Media Slot Manager */}
      <Card className="rounded-2xl">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#0056a3]" /> Homepage Sections &amp; Media Slots ({workingSections.length})
            </CardTitle>
            <CardDescription className="text-xs">
              Add new custom sections, duplicate, reorder, hide, delete, or attach real approved image/video URLs.
            </CardDescription>
          </div>
          <Button type="button" size="sm" onClick={addCustomSection} className="h-8 gap-1 bg-[#0056a3] text-white text-xs font-bold shrink-0">
            <Plus className="w-3.5 h-3.5" /> Add Custom Section
          </Button>
        </CardHeader>
        <CardContent className="space-y-2">
          {workingSections.map((sec, idx) => {
            const isOpen = expandedId === sec.id;
            const media = sec.media || { type: 'image', ratio: 'card', desktopUrl: '', mobileUrl: '', posterUrl: '', focalPoint: 'center center', fit: 'cover', approved: false };
            return (
              <div key={sec.id} className="rounded-xl border bg-white dark:bg-slate-950 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 bg-slate-50 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : sec.id)}
                    className="flex items-center gap-2 text-left min-w-0"
                  >
                    <Badge variant="outline" className="text-[10px] font-mono">{sec.id}</Badge>
                    <span className="text-xs font-bold truncate">{sec.headingEn || sec.id}</span>
                    {media.approved && media.desktopUrl && (
                      <Badge className="bg-emerald-100 text-emerald-900 text-[10px]">Media Live</Badge>
                    )}
                  </button>
                  <div className="flex items-center gap-1.5">
                    <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => onHomeSectionsChange(moveArr(workingSections, idx, -1).map((s, i) => ({ ...s, order: i + 1 })))} aria-label="Move up">
                      <ArrowUp className="w-3.5 h-3.5" />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => onHomeSectionsChange(moveArr(workingSections, idx, 1).map((s, i) => ({ ...s, order: i + 1 })))} aria-label="Move down">
                      <ArrowDown className="w-3.5 h-3.5" />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => duplicateSection(idx)} aria-label="Duplicate section" title="Duplicate">
                      <Copy className="w-3.5 h-3.5" />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" className="h-7 w-7 text-rose-600" onClick={() => deleteSection(idx)} aria-label="Delete section" title="Delete">
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                    <label className="flex items-center gap-1.5 text-[11px] font-semibold pl-1">
                      <Switch checked={sec.visible} onCheckedChange={(v) => updateSection(idx, { visible: v })} />
                      Show
                    </label>
                  </div>
                </div>

                {isOpen && (
                  <div className="p-3.5 grid gap-3 sm:grid-cols-2 border-t">
                    <div className="space-y-1">
                      <Label className="text-[11px] font-bold">Heading (English)</Label>
                      <Input value={sec.headingEn || ''} onChange={(e) => updateSection(idx, { headingEn: e.target.value })} className="text-xs" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] font-bold">Heading (ਪੰਜਾਬੀ)</Label>
                      <Input value={sec.headingPa || ''} onChange={(e) => updateSection(idx, { headingPa: e.target.value })} className="text-xs" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] font-bold">Description (English)</Label>
                      <Textarea rows={2} value={sec.descriptionEn || ''} onChange={(e) => updateSection(idx, { descriptionEn: e.target.value })} className="text-xs" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] font-bold">Description (ਪੰਜਾਬੀ)</Label>
                      <Textarea rows={2} value={sec.descriptionPa || ''} onChange={(e) => updateSection(idx, { descriptionPa: e.target.value })} className="text-xs" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] font-bold">Background Preset</Label>
                      <select value={sec.background} onChange={(e) => updateSection(idx, { background: e.target.value as HomeSectionItem['background'] })} className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs">
                        <option value="light">Ivory Light</option>
                        <option value="ivory-alt">Warm Parchment</option>
                        <option value="emerald">Royal Heritage Navy</option>
                        <option value="obsidian">Midnight Deep</option>
                        <option value="cinema">Cinema Stage</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] font-bold">Animation</Label>
                      <select value={sec.animation} onChange={(e) => updateSection(idx, { animation: e.target.value as HomeSectionItem['animation'] })} className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs">
                        <option value="fade-up">Fade Up</option>
                        <option value="reveal-left">Reveal Left</option>
                        <option value="reveal-right">Reveal Right</option>
                        <option value="zoom-soft">Soft Zoom</option>
                        <option value="none">None</option>
                      </select>
                    </div>

                    <div className="sm:col-span-2 pt-2 border-t grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label className="text-[11px] font-bold">Desktop Real Image / Video URL (https://)</Label>
                        <Input value={media.desktopUrl} onChange={(e) => updateSectionMedia(idx, { desktopUrl: e.target.value })} placeholder="https://..." className="text-xs" />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px] font-bold">Mobile URL (optional)</Label>
                        <Input value={media.mobileUrl} onChange={(e) => updateSectionMedia(idx, { mobileUrl: e.target.value })} placeholder="https://..." className="text-xs" />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px] font-bold">Media Type</Label>
                        <select value={media.type} onChange={(e) => updateSectionMedia(idx, { type: e.target.value === 'video' ? 'video' : 'image' })} className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs">
                          <option value="image">Image</option>
                          <option value="video">Video (MP4)</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px] font-bold">Video Poster URL (optional)</Label>
                        <Input value={media.posterUrl} onChange={(e) => updateSectionMedia(idx, { posterUrl: e.target.value })} placeholder="https://..." className="text-xs" />
                      </div>
                      <div className="sm:col-span-2 flex items-center justify-between gap-2 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 px-3 py-2">
                        <span className="text-[11px] font-semibold text-amber-950 dark:text-amber-200">
                          Approve this media URL to replace the placeholder on the live BASKPS website
                        </span>
                        <Switch checked={media.approved} onCheckedChange={(v) => updateSectionMedia(idx, { approved: v })} />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
