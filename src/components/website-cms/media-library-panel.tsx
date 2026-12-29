'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Archive,
  CheckCircle2,
  FolderOpen,
  History,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

type MediaStatus = 'draft' | 'approved' | 'published' | 'archived';

interface MediaAsset {
  id: string;
  url: string;
  mobileUrl?: string;
  posterUrl?: string;
  titleEn: string;
  titlePa: string;
  altText: string;
  category: string;
  mediaType: 'image' | 'video' | 'document';
  focalPoint?: string;
  fitMode?: 'cover' | 'contain';
  overlayOpacity?: number;
  aspectRatio?: string;
  assignedSlot?: string;
  status?: MediaStatus;
  consentVerified: boolean;
  usedIn: string[];
  isDuplicate: boolean;
  historyCount?: number;
  lastAction?: string;
  canRollback?: boolean;
}

const CATEGORIES = ['all', 'campus', 'classroom', 'academics', 'sports', 'music_arts', 'events', 'notices', 'documents', 'branding'];
const STATUS_FILTERS: Array<'all' | MediaStatus> = ['all', 'draft', 'approved', 'published', 'archived'];
const FOCAL_POINTS = ['center', 'center top', 'center bottom', 'left center', 'right center'];
const ASSIGN_SLOTS = ['', 'hero', 'school-identity', 'welcome-message', 'sikh-heritage', 'pre-primary', 'primary', 'middle-school', 'music-arts', 'sports', 'seva', 'campus-experience', 'events', 'gallery'];

interface Props {
  schoolSlug?: string;
  getAuthToken: () => Promise<string | null>;
}

function statusBadgeClass(st: MediaStatus) {
  if (st === 'published') return 'bg-emerald-700 text-white border-none';
  if (st === 'approved') return 'bg-amber-100 text-amber-900 border-amber-300';
  if (st === 'archived') return 'bg-slate-200 text-slate-700 border-none';
  return 'bg-slate-100 text-slate-800 border-slate-300';
}

export function MediaLibraryPanel({ schoolSlug = 'baba-ajapal-singh', getAuthToken }: Props) {
  const { toast } = useToast();
  const [assets, setAssets] = React.useState<MediaAsset[]>([]);
  const [filterCat, setFilterCat] = React.useState('all');
  const [filterType, setFilterType] = React.useState<'all' | 'image' | 'video' | 'document'>('all');
  const [filterStatus, setFilterStatus] = React.useState<'all' | MediaStatus>('all');
  const [query, setQuery] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [adding, setAdding] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const [newUrl, setNewUrl] = React.useState('');
  const [newMobileUrl, setNewMobileUrl] = React.useState('');
  const [newPosterUrl, setNewPosterUrl] = React.useState('');
  const [newTitleEn, setNewTitleEn] = React.useState('');
  const [newTitlePa, setNewTitlePa] = React.useState('');
  const [newAlt, setNewAlt] = React.useState('');
  const [newCat, setNewCat] = React.useState('campus');
  const [newType, setNewType] = React.useState<'image' | 'video' | 'document'>('image');
  const [newFocal, setNewFocal] = React.useState('center');
  const [newFit, setNewFit] = React.useState<'cover' | 'contain'>('cover');
  const [newRatio, setNewRatio] = React.useState('4:3');
  const [newSlot, setNewSlot] = React.useState('');
  const [newConsent, setNewConsent] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch(
        `/api/website-cms/media-library?school=${encodeURIComponent(schoolSlug)}`,
        { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }
      );
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || 'Load failed');
      setAssets(Array.isArray(data.assets) ? data.assets : []);
    } catch (err) {
      toast({ variant: 'destructive', title: 'Media Library Load Failed', description: err instanceof Error ? err.message : 'Unable to load.' });
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, schoolSlug, toast]);

  React.useEffect(() => { load(); }, [load]);

  const handleAdd = async () => {
    setAdding(true);
    try {
      const token = await getAuthToken();
      if (!token) throw new Error('Please sign in again.');
      const res = await fetch('/api/website-cms/media-library', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          schoolSlug,
          url: newUrl,
          mobileUrl: newMobileUrl,
          posterUrl: newPosterUrl,
          titleEn: newTitleEn,
          titlePa: newTitlePa,
          altText: newAlt,
          category: newCat,
          mediaType: newType,
          focalPoint: newFocal,
          fitMode: newFit,
          aspectRatio: newRatio,
          assignedSlot: newSlot,
          consentVerified: newConsent,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || 'Failed to register asset.');
      setNewUrl('');
      setNewMobileUrl('');
      setNewPosterUrl('');
      setNewTitleEn('');
      setNewTitlePa('');
      setNewAlt('');
      setNewSlot('');
      setNewConsent(false);
      await load();
      toast({ title: 'Saved as Draft', description: 'Asset registered in Draft state. Approve explicitly before publishing.' });
    } catch (err) {
      toast({ variant: 'destructive', title: 'Add Failed', description: err instanceof Error ? err.message : 'Unable to add asset.' });
    } finally {
      setAdding(false);
    }
  };

  const handleWorkflow = async (id: string, action: string, extra?: Record<string, unknown>) => {
    setBusyId(id);
    try {
      const token = await getAuthToken();
      if (!token) throw new Error('Please sign in again.');
      const res = await fetch('/api/website-cms/media-library', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ schoolSlug, id, action, ...(extra || {}) }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || 'Action failed.');
      await load();
      toast({ title: 'Media Updated', description: `Action: ${String(data.action || action)}` });
    } catch (err) {
      toast({ variant: 'destructive', title: 'Workflow Action Blocked', description: err instanceof Error ? err.message : 'Unable to update asset.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (asset: MediaAsset) => {
    if (!window.confirm(`Delete "${asset.titleEn || 'this asset'}" permanently from the media registry?`)) return;
    setBusyId(asset.id);
    try {
      const token = await getAuthToken();
      if (!token) throw new Error('Please sign in again.');
      const res = await fetch(
        `/api/website-cms/media-library?school=${encodeURIComponent(schoolSlug)}&id=${encodeURIComponent(asset.id)}`,
        { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || 'Delete blocked.');
      await load();
      toast({ title: 'Asset Removed' });
    } catch (err) {
      toast({ variant: 'destructive', title: 'Delete Failed', description: err instanceof Error ? err.message : 'Unable to delete.' });
    } finally {
      setBusyId(null);
    }
  };

  const filtered = assets.filter((a) => {
    if (filterCat !== 'all' && a.category !== filterCat) return false;
    if (filterType !== 'all' && a.mediaType !== filterType) return false;
    const st: MediaStatus = a.status || 'draft';
    if (filterStatus !== 'all' && st !== filterStatus) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      a.titleEn.toLowerCase().includes(q) ||
      a.titlePa.toLowerCase().includes(q) ||
      a.altText.toLowerCase().includes(q) ||
      a.url.toLowerCase().includes(q) ||
      (a.assignedSlot || '').toLowerCase().includes(q)
    );
  });

  return (
    <Card className="rounded-2xl">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-amber-600" />
            Manual Media Studio &amp; Approval Registry
          </CardTitle>
          <CardDescription className="text-xs">
            100% owner-controlled uploads: every asset starts in <strong>Draft</strong>, tracks desktop/mobile variants, focal point, consent &amp; audit history, and requires explicit approval before publishing. No stock or AI images are ever auto-selected.
          </CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-950 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-700" />
          <span>Workflow: <strong>Register (Draft) → Preview &amp; Adjust Focal Point → Approve (Consent + Alt Text) → Publish</strong>. Published or in-use files cannot be deleted directly.</span>
        </div>

        {/* Manual Asset Registration Form */}
        <div className="grid gap-2 sm:grid-cols-6 rounded-xl border bg-muted/20 p-3">
          <Input className="sm:col-span-2 h-8 text-xs" placeholder="https://... desktop asset URL" value={newUrl} onChange={(e) => setNewUrl(e.target.value)} />
          <Input className="sm:col-span-2 h-8 text-xs" placeholder="https://... mobile variant URL (optional)" value={newMobileUrl} onChange={(e) => setNewMobileUrl(e.target.value)} />
          <Input className="sm:col-span-2 h-8 text-xs" placeholder="https://... poster image URL (for videos)" value={newPosterUrl} onChange={(e) => setNewPosterUrl(e.target.value)} />

          <Input className="sm:col-span-2 h-8 text-xs" placeholder="Title (EN)" value={newTitleEn} onChange={(e) => setNewTitleEn(e.target.value)} />
          <Input className="sm:col-span-2 h-8 text-xs" placeholder="Title (PA / Gurmukhi)" value={newTitlePa} onChange={(e) => setNewTitlePa(e.target.value)} />
          <Input className="sm:col-span-2 h-8 text-xs" placeholder="Alt text (required before approve)" value={newAlt} onChange={(e) => setNewAlt(e.target.value)} />

          <select className="h-8 rounded-md border bg-background px-2 text-xs" value={newType} onChange={(e) => setNewType(e.target.value as 'image' | 'video' | 'document')}>
            <option value="image">Image</option>
            <option value="video">Video</option>
            <option value="document">Document</option>
          </select>
          <select className="h-8 rounded-md border bg-background px-2 text-xs" value={newCat} onChange={(e) => setNewCat(e.target.value)}>
            {CATEGORIES.filter((c) => c !== 'all').map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select className="h-8 rounded-md border bg-background px-2 text-xs" value={newFocal} onChange={(e) => setNewFocal(e.target.value)}>
            {FOCAL_POINTS.map((fp) => <option key={fp} value={fp}>Focal: {fp}</option>)}
          </select>
          <select className="h-8 rounded-md border bg-background px-2 text-xs" value={newFit} onChange={(e) => setNewFit(e.target.value as 'cover' | 'contain')}>
            <option value="cover">Fit: cover</option>
            <option value="contain">Fit: contain</option>
          </select>
          <select className="h-8 rounded-md border bg-background px-2 text-xs" value={newRatio} onChange={(e) => setNewRatio(e.target.value)}>
            <option value="16:9">16:9 Hero</option>
            <option value="21:9">21:9 Cinema</option>
            <option value="4:3">4:3 Card</option>
            <option value="4:5">4:5 Portrait</option>
            <option value="1:1">1:1 Square</option>
          </select>
          <select className="h-8 rounded-md border bg-background px-2 text-xs" value={newSlot} onChange={(e) => setNewSlot(e.target.value)}>
            {ASSIGN_SLOTS.map((s) => <option key={s || 'none'} value={s}>{s ? `Slot: ${s}` : 'Unassigned slot'}</option>)}
          </select>

          <div className="sm:col-span-4 flex items-center gap-2">
            <Switch checked={newConsent} onCheckedChange={setNewConsent} />
            <Label className="text-xs">Publication &amp; photo consent verified by school authority</Label>
          </div>
          <Button size="sm" className="sm:col-span-2 h-8" onClick={handleAdd} disabled={adding || !newUrl}>
            {adding ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Plus className="w-3.5 h-3.5 mr-1" />} Save as Draft
          </Button>
        </div>

        {/* Filters */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Input className="h-8 w-56 text-xs" placeholder="Search title, alt, slot, URL…" value={query} onChange={(e) => setQuery(e.target.value)} />
            {(['all', 'image', 'video', 'document'] as const).map((t) => (
              <Button key={t} size="sm" variant={filterType === t ? 'default' : 'outline'} className="h-7 text-[11px] capitalize" onClick={() => setFilterType(t)}>
                {t}
              </Button>
            ))}
            <span className="text-muted-foreground text-xs">|</span>
            {STATUS_FILTERS.map((s) => (
              <Button key={s} size="sm" variant={filterStatus === s ? 'default' : 'outline'} className="h-7 text-[11px] capitalize" onClick={() => setFilterStatus(s)}>
                {s}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => (
              <Button key={c} size="sm" variant={filterCat === c ? 'secondary' : 'ghost'} className="h-6 text-[10px]" onClick={() => setFilterCat(c)}>
                {c}
              </Button>
            ))}
          </div>
        </div>

        {/* Asset Grid */}
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            {loading ? 'Loading manual media registry…' : 'No registered assets match these filters. Upload or register approved media above.'}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((asset) => {
              const st: MediaStatus = asset.status || 'draft';
              const busy = busyId === asset.id;
              return (
                <div key={asset.id} className="rounded-xl border bg-background overflow-hidden flex flex-col">
                  <div className="relative h-36 bg-slate-900 overflow-hidden">
                    {asset.mediaType === 'video' ? (
                      <img
                        src={asset.posterUrl || asset.url}
                        alt={asset.altText || asset.titleEn || 'Video poster'}
                        className="w-full h-full opacity-90"
                        style={{ objectFit: asset.fitMode || 'cover', objectPosition: asset.focalPoint || 'center' }}
                        loading="lazy"
                      />
                    ) : (
                      <img
                        src={asset.url}
                        alt={asset.altText || asset.titleEn}
                        className="w-full h-full"
                        style={{ objectFit: asset.fitMode || 'cover', objectPosition: asset.focalPoint || 'center' }}
                        loading="lazy"
                      />
                    )}
                    <div className="absolute inset-0 pointer-events-none" style={{ background: `rgba(5,22,17,${asset.overlayOpacity ?? 0.25})` }} />
                    <Badge className={`absolute top-2 left-2 text-[10px] capitalize ${statusBadgeClass(st)}`}>{st}</Badge>
                    <Badge variant="secondary" className="absolute top-2 right-2 text-[10px] uppercase">{asset.mediaType}</Badge>
                  </div>

                  <div className="p-3 flex-1 flex flex-col gap-1.5 text-xs">
                    <div className="font-bold truncate">{asset.titleEn || 'Untitled asset'}</div>
                    <div className="flex flex-wrap gap-1">
                      <Badge variant="outline" className="text-[10px]">{asset.category}</Badge>
                      {asset.aspectRatio && <Badge variant="outline" className="text-[10px]">{asset.aspectRatio}</Badge>}
                      {asset.assignedSlot && <Badge variant="outline" className="text-[10px] border-amber-400">#{asset.assignedSlot}</Badge>}
                      {asset.consentVerified && <Badge className="bg-emerald-100 text-emerald-800 border-none text-[10px]">Consent OK</Badge>}
                      {asset.isDuplicate && <Badge variant="destructive" className="text-[10px]">Duplicate</Badge>}
                    </div>
                    <div className="text-[10px] text-muted-foreground flex items-center gap-2">
                      <History className="w-3 h-3" />
                      <span>{asset.historyCount || 1} rev · {asset.lastAction || 'registered'}</span>
                      <span>· {asset.usedIn.length > 0 ? `Used: ${asset.usedIn.length}` : 'Unused'}</span>
                    </div>

                    <div className="mt-auto pt-2 flex flex-wrap gap-1 border-t">
                      {st === 'draft' && (
                        <Button size="sm" variant="outline" className="h-7 text-[10px]" disabled={busy} onClick={() => handleWorkflow(asset.id, 'approve')}>
                          <CheckCircle2 className="w-3 h-3 mr-1 text-emerald-700" /> Approve
                        </Button>
                      )}
                      {st === 'approved' && (
                        <Button size="sm" className="h-7 text-[10px] bg-emerald-800 hover:bg-emerald-700" disabled={busy || !asset.consentVerified} onClick={() => handleWorkflow(asset.id, 'publish')}>
                          <Send className="w-3 h-3 mr-1" /> Publish
                        </Button>
                      )}
                      {st === 'published' && (
                        <Button size="sm" variant="outline" className="h-7 text-[10px]" disabled={busy} onClick={() => handleWorkflow(asset.id, 'unpublish')}>
                          Return to Draft
                        </Button>
                      )}
                      {asset.canRollback && (
                        <Button size="sm" variant="ghost" className="h-7 text-[10px]" disabled={busy} onClick={() => handleWorkflow(asset.id, 'rollback')}>
                          <RotateCcw className="w-3 h-3 mr-1" /> Rollback
                        </Button>
                      )}
                      {st !== 'archived' && asset.usedIn.length === 0 && (
                        <Button size="sm" variant="ghost" className="h-7 text-[10px]" disabled={busy} onClick={() => handleWorkflow(asset.id, 'archive')}>
                          <Archive className="w-3 h-3 mr-1" /> Archive
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 ml-auto text-rose-600"
                        onClick={() => handleDelete(asset)}
                        disabled={busy || asset.usedIn.length > 0 || st === 'published'}
                        title={st === 'published' ? 'Unpublish before deleting' : asset.usedIn.length > 0 ? 'Unlink in-use asset first' : 'Delete asset'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
