'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import {
  CheckCircle2,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

type DiscoveryStatus = 'pending_review' | 'approved' | 'rejected' | 'published' | 'failed';

interface DiscoveryItem {
  id: string;
  sourceId: string;
  sourcePostId?: string;
  permalinkUrl?: string;
  mediaUrl: string;
  posterUrl?: string | null;
  mediaType: 'image' | 'video';
  caption?: string;
  titleEn: string;
  summaryEn?: string;
  aiCategory: string;
  placementSlot: string;
  aiConfidence?: number;
  aiReasons?: string[];
  privacyReviewRequired?: boolean;
  consentVerified?: boolean;
  status: DiscoveryStatus;
  postedAt?: string;
  discoveredAt?: string;
  width?: number | null;
  height?: number | null;
}

interface SyncRun {
  id: string;
  startedAt: string;
  finishedAt?: string;
  status: string;
  scannedCandidates?: number;
  discoveredCount?: number;
  skippedDuplicates?: number;
  error?: string;
}

interface ExtractedFrame {
  id: string;
  timeSec: number;
  dataUrl: string;
  sharpness: number;
  brightness: number;
  score: number;
  rejected: boolean;
}

const CATEGORIES = [
  'Homepage Hero',
  'Campus & Infrastructure',
  'Academic Activities',
  'Student Activities',
  'Events & Celebrations',
  'Sports & Fitness',
  'Faculty & Staff',
  'Achievements & Awards',
  'Cultural Activities',
  'School Video Gallery',
  'Promotional Videos',
  'Cinematic Media',
];

const PLACEMENTS = ['hero', 'campus', 'academics', 'gallery', 'events', 'sports', 'cultural', 'achievements', 'faculty', 'notices'];

interface Props {
  schoolSlug?: string;
  getAuthToken: () => Promise<string | null>;
}

function statusBadge(st: DiscoveryStatus) {
  if (st === 'published') return 'bg-emerald-700 text-white border-none';
  if (st === 'approved') return 'bg-amber-100 text-amber-900 border-amber-300';
  if (st === 'rejected' || st === 'failed') return 'bg-rose-100 text-rose-800 border-rose-300';
  return 'bg-slate-100 text-slate-800 border-slate-300';
}

function computeFrameQuality(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const sampleW = Math.min(160, w);
  const sampleH = Math.max(1, Math.round((h / w) * sampleW));
  const data = ctx.getImageData(0, 0, sampleW, sampleH).data;
  const gray = new Float32Array(sampleW * sampleH);
  let sumB = 0;
  for (let i = 0; i < sampleW * sampleH; i++) {
    const o = i * 4;
    const g = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
    gray[i] = g;
    sumB += g;
  }
  const brightness = sumB / (sampleW * sampleH);

  // Laplacian variance for sharpness
  let sumLap = 0;
  let sumLapSq = 0;
  let count = 0;
  for (let y = 1; y < sampleH - 1; y++) {
    for (let x = 1; x < sampleW - 1; x++) {
      const idx = y * sampleW + x;
      const lap = -4 * gray[idx] + gray[idx - 1] + gray[idx + 1] + gray[idx - sampleW] + gray[idx + sampleW];
      sumLap += lap;
      sumLapSq += lap * lap;
      count++;
    }
  }
  const meanLap = sumLap / Math.max(1, count);
  const sharpness = Math.max(0, sumLapSq / Math.max(1, count) - meanLap * meanLap);
  const brightPenalty = brightness < 35 || brightness > 230 ? 0.45 : 1;
  const score = Math.round(Math.min(100, (sharpness / 18) * 100) * brightPenalty);
  const rejected = sharpness < 80 || brightness < 25 || brightness > 240;
  return { sharpness: Math.round(sharpness), brightness: Math.round(brightness), score, rejected };
}

export function FacebookDiscoveryStudio({ schoolSlug = 'baba-ajapal-singh', getAuthToken }: Props) {
  const { toast } = useToast();
  const [configured, setConfigured] = React.useState<boolean | null>(null);
  const [pageIdHint, setPageIdHint] = React.useState<string | null>(null);
  const [items, setItems] = React.useState<DiscoveryItem[]>([]);
  const [syncHistory, setSyncHistory] = React.useState<SyncRun[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [scanning, setScanning] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [filterStatus, setFilterStatus] = React.useState<'all' | DiscoveryStatus>('all');
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());

  // Browser-side Video Frame Extractor (zero scraping, zero CORS hacks)
  const [extracting, setExtracting] = React.useState(false);
  const [extractedFrames, setExtractedFrames] = React.useState<ExtractedFrame[]>([]);
  const [videoName, setVideoName] = React.useState<string | null>(null);
  const fileRef = React.useRef<HTMLInputElement | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch(
        `/api/website-cms/facebook-discovery?school=${encodeURIComponent(schoolSlug)}`,
        { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }
      );
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setConfigured(Boolean(data.configured));
        setPageIdHint(data.pageIdHint || null);
        setItems(Array.isArray(data.items) ? data.items : []);
        setSyncHistory(Array.isArray(data.syncHistory) ? data.syncHistory : []);
      }
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, schoolSlug]);

  React.useEffect(() => {
    load();
  }, [load]);

  const handleScanNow = async () => {
    setScanning(true);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch('/api/website-cms/facebook-discovery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ school: schoolSlug, limit: 25 }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({
          variant: 'destructive',
          title: res.status === 503 ? 'Meta Graph API Setup Required' : 'Scan Failed',
          description: data.error || 'Could not scan Facebook Page.',
        });
      } else {
        toast({
          title: 'Facebook Scan Complete',
          description: `Discovered ${data.discoveredCount || 0} new item(s), skipped ${data.skippedDuplicates || 0} duplicate(s).`,
        });
      }
      await load();
    } finally {
      setScanning(false);
    }
  };

  const runAction = async (
    action: 'approve' | 'reject' | 'publish' | 'retry' | 'bulk_approve' | 'bulk_publish' | 'update_meta',
    payload: Record<string, unknown>,
    busyKey?: string
  ) => {
    if (busyKey) setBusyId(busyKey);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch('/api/website-cms/facebook-discovery', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ school: schoolSlug, action, ...payload }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ variant: 'destructive', title: 'Action Failed', description: data.error || 'Could not update item.' });
        return;
      }
      toast({ title: 'Updated', description: `${data.updated || 1} item(s) updated (${action}).` });
      if (action.startsWith('bulk_')) setSelectedIds(new Set());
      await load();
    } finally {
      if (busyKey) setBusyId(null);
    }
  };

  const handleExtractVideoFrames = async (file: File) => {
    setExtracting(true);
    setExtractedFrames([]);
    setVideoName(file.name);
    const objectUrl = URL.createObjectURL(file);
    try {
      const video = document.createElement('video');
      video.src = objectUrl;
      video.muted = true;
      video.playsInline = true;
      await new Promise<void>((resolve, reject) => {
        video.onloadedmetadata = () => resolve();
        video.onerror = () => reject(new Error('Could not decode video file.'));
      });
      const duration = Math.max(0.5, video.duration || 1);
      const count = Math.min(8, Math.max(3, Math.floor(duration / 3)));
      const canvas = document.createElement('canvas');
      const w = Math.min(960, video.videoWidth || 640);
      const h = Math.max(1, Math.round(((video.videoHeight || 360) / (video.videoWidth || 640)) * w));
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable.');

      const out: ExtractedFrame[] = [];
      for (let i = 0; i < count; i++) {
        const t = Math.min(duration - 0.1, ((i + 0.5) / count) * duration);
        video.currentTime = t;
        await new Promise<void>((resolve) => {
          video.onseeked = () => resolve();
        });
        ctx.drawImage(video, 0, 0, w, h);
        const q = computeFrameQuality(ctx, w, h);
        out.push({
          id: `frame-${i}`,
          timeSec: Math.round(t * 10) / 10,
          dataUrl: canvas.toDataURL('image/jpeg', 0.85),
          sharpness: q.sharpness,
          brightness: q.brightness,
          score: q.score,
          rejected: q.rejected,
        });
      }
      out.sort((a, b) => b.score - a.score);
      setExtractedFrames(out);
      toast({
        title: 'AI Frame Extraction Complete',
        description: `Analysed ${out.length} frames · ${out.filter((f) => !f.rejected).length} recommended.`,
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Extraction Error', description: err?.message || 'Failed to analyse video.' });
    } finally {
      URL.revokeObjectURL(objectUrl);
      setExtracting(false);
    }
  };

  const visibleItems = items.filter((it) => filterStatus === 'all' || it.status === filterStatus);

  return (
    <Card className="rounded-2xl border-amber-300/60 bg-gradient-to-br from-amber-50/40 via-white to-slate-50/50 dark:from-slate-900 dark:to-slate-950">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="w-4 h-4 text-amber-600" />
              AI Facebook Media Discovery Studio
            </CardTitle>
            <CardDescription className="text-xs mt-1">
              Official Meta Graph API discovery (no scraping), duplicate detection, 12-category AI classification, video frame sharpness scoring &amp; approval-gated publishing into your Media Library.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {configured === true && (
              <Badge className="bg-emerald-700 text-white border-none text-[11px]">
                Meta Graph Connected {pageIdHint ? `(${pageIdHint})` : ''}
              </Badge>
            )}
            {configured === false && (
              <Badge variant="outline" className="border-amber-400 text-amber-800 text-[11px]">
                Setup Required: FB_PAGE_ID + FB_PAGE_ACCESS_TOKEN
              </Badge>
            )}
            <Button size="sm" variant="outline" onClick={load} disabled={loading} className="h-8 text-xs gap-1">
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              Refresh
            </Button>
            <Button size="sm" onClick={handleScanNow} disabled={scanning} className="h-8 text-xs gap-1 bg-slate-900 text-white hover:bg-slate-800">
              {scanning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Scan Facebook Now
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {configured === false && (
          <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-3 text-xs text-amber-950 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <div>
              <strong>Official Meta Graph API required (never browser scraping):</strong> Set server-only environment variables{' '}
              <code className="px-1 py-0.5 rounded bg-white/80 border border-amber-200">FB_PAGE_ID</code> and{' '}
              <code className="px-1 py-0.5 rounded bg-white/80 border border-amber-200">FB_PAGE_ACCESS_TOKEN</code>{' '}
              in Vercel/hosting settings. Tokens stay strictly server-side and are never exposed to visitors.
            </div>
          </div>
        )}

        {/* AI Video Frame Extractor (works immediately on any local MP4/WebM!) */}
        <div className="rounded-xl border border-slate-200 bg-white/80 p-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs">
              <strong className="flex items-center gap-1.5 text-slate-900">
                <Film className="w-3.5 h-3.5 text-amber-600" />
                AI Video Frame Intelligence (Sharpness, Lighting &amp; Thumbnail Selector)
              </strong>
              <p className="text-slate-600 mt-0.5">
                Pick any school MP4/WebM to extract frames, score Laplacian sharpness &amp; brightness, and auto-reject blurry frames.
              </p>
            </div>
            <div>
              <input
                ref={fileRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleExtractVideoFrames(f);
                }}
              />
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs gap-1"
                disabled={extracting}
                onClick={() => fileRef.current?.click()}
              >
                {extracting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                {extracting ? 'Analysing Frames...' : 'Analyse Video File'}
              </Button>
            </div>
          </div>

          {extractedFrames.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] text-slate-600">
                Showing {extractedFrames.length} extracted frames from <strong>{videoName}</strong> (sorted best first):
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {extractedFrames.map((fr, idx) => (
                  <div
                    key={fr.id}
                    className={`rounded-lg overflow-hidden border p-1.5 space-y-1 ${
                      fr.rejected ? 'border-rose-300 bg-rose-50/40 opacity-70' : idx === 0 ? 'border-emerald-500 bg-emerald-50/40' : 'border-slate-200'
                    }`}
                  >
                    <img src={fr.dataUrl} alt={`Frame at ${fr.timeSec}s`} className="w-full aspect-video object-cover rounded" />
                    <div className="flex items-center justify-between text-[10px]">
                      <span>{fr.timeSec}s · Score <strong>{fr.score}</strong></span>
                      <Badge variant="outline" className="text-[9px] px-1 py-0">
                        {fr.rejected ? 'Blurry/Dark' : idx === 0 ? 'Best Pick' : 'Good'}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Filter & Bulk Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1">
            {(['all', 'pending_review', 'approved', 'published', 'rejected', 'failed'] as const).map((st) => (
              <Button
                key={st}
                size="sm"
                variant={filterStatus === st ? 'default' : 'outline'}
                className="h-7 text-[11px] px-2.5 capitalize"
                onClick={() => setFilterStatus(st)}
              >
                {st.replace('_', ' ')}
              </Button>
            ))}
          </div>
          {selectedIds.size > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-600">{selectedIds.size} selected</span>
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-[11px] gap-1"
                onClick={() => runAction('bulk_approve', { ids: Array.from(selectedIds) })}
              >
                <CheckCircle2 className="w-3 h-3" /> Bulk Approve
              </Button>
              <Button
                size="sm"
                className="h-7 text-[11px] gap-1 bg-emerald-700 hover:bg-emerald-800 text-white"
                onClick={() => runAction('bulk_publish', { ids: Array.from(selectedIds), consentVerified: true })}
              >
                <Send className="w-3 h-3" /> Bulk Publish
              </Button>
            </div>
          )}
        </div>

        {/* Discovered Media Grid */}
        {visibleItems.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
            <ImageIcon className="w-6 h-6 mx-auto mb-2 text-slate-400" />
            No discovered media yet for this filter. Configure Meta Graph API credentials and click <strong>Scan Facebook Now</strong>.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {visibleItems.map((it) => {
              const checked = selectedIds.has(it.id);
              const busy = busyId === it.id;
              return (
                <div key={it.id} className="rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col">
                  <div className="relative bg-slate-950 aspect-video overflow-hidden">
                    {it.mediaType === 'video' ? (
                      <video src={it.mediaUrl} poster={it.posterUrl || undefined} controls className="w-full h-full object-contain" preload="metadata" />
                    ) : (
                      <img src={it.mediaUrl} alt={it.titleEn} className="w-full h-full object-cover" loading="lazy" />
                    )}
                    <label className="absolute top-2 left-2 flex items-center gap-1 bg-black/60 text-white text-[10px] px-1.5 py-0.5 rounded cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const next = new Set(selectedIds);
                          if (e.target.checked) next.add(it.id);
                          else next.delete(it.id);
                          setSelectedIds(next);
                        }}
                      />
                      Select
                    </label>
                    <Badge className={`absolute top-2 right-2 text-[10px] capitalize ${statusBadge(it.status)}`}>
                      {it.status.replace('_', ' ')}
                    </Badge>
                  </div>

                  <div className="p-3 space-y-2 flex-1 flex flex-col text-xs">
                    <Input
                      value={it.titleEn}
                      className="h-7 text-xs font-medium"
                      onChange={(e) => {
                        const v = e.target.value;
                        setItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, titleEn: v } : x)));
                      }}
                      onBlur={(e) => runAction('update_meta', { id: it.id, titleEn: e.target.value }, it.id)}
                    />
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        className="h-7 rounded-md border border-slate-200 bg-white px-1.5 text-[11px]"
                        value={it.aiCategory}
                        onChange={(e) => runAction('update_meta', { id: it.id, aiCategory: e.target.value }, it.id)}
                      >
                        {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                      <select
                        className="h-7 rounded-md border border-slate-200 bg-white px-1.5 text-[11px]"
                        value={it.placementSlot}
                        onChange={(e) => runAction('update_meta', { id: it.id, placementSlot: e.target.value }, it.id)}
                      >
                        {PLACEMENTS.map((p) => <option key={p} value={p}>Place: {p}</option>)}
                      </select>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-600">
                      <span className="flex items-center gap-1.5">
                        <Switch
                          checked={Boolean(it.consentVerified)}
                          onCheckedChange={(v) => runAction('update_meta', { id: it.id, consentVerified: v }, it.id)}
                        />
                        Consent verified
                      </span>
                      {it.permalinkUrl && (
                        <a href={it.permalinkUrl} target="_blank" rel="noopener noreferrer" className="text-blue-700 hover:underline flex items-center gap-0.5">
                          FB Post <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1 mt-auto">
                      {it.status !== 'approved' && it.status !== 'published' && (
                        <Button size="sm" variant="outline" disabled={busy} className="h-7 text-[11px] gap-1" onClick={() => runAction('approve', { id: it.id, consentVerified: it.consentVerified }, it.id)}>
                          <CheckCircle2 className="w-3 h-3" /> Approve
                        </Button>
                      )}
                      {it.status !== 'published' && (
                        <Button size="sm" disabled={busy || !it.consentVerified} className="h-7 text-[11px] gap-1 bg-emerald-700 hover:bg-emerald-800 text-white" onClick={() => runAction('publish', { id: it.id, consentVerified: true, titleEn: it.titleEn, placementSlot: it.placementSlot }, it.id)}>
                          <Send className="w-3 h-3" /> Publish
                        </Button>
                      )}
                      {it.status !== 'rejected' && it.status !== 'published' && (
                        <Button size="sm" variant="ghost" disabled={busy} className="h-7 text-[11px] gap-1 text-rose-700" onClick={() => runAction('reject', { id: it.id }, it.id)}>
                          <Trash2 className="w-3 h-3" /> Reject
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Sync History */}
        {syncHistory.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-white/80 p-3 space-y-1.5">
            <div className="text-xs font-semibold text-slate-800">Recent Synchronisation History</div>
            <div className="space-y-1 max-h-36 overflow-y-auto text-[11px]">
              {syncHistory.slice(0, 6).map((run) => (
                <div key={run.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-1 last:border-0">
                  <span className="text-slate-600">{new Date(run.startedAt).toLocaleString()}</span>
                  <span className={run.status === 'completed' ? 'text-emerald-700 font-medium' : 'text-rose-700 font-medium'}>
                    {run.status === 'completed'
                      ? `+${run.discoveredCount || 0} new · ${run.skippedDuplicates || 0} dup skipped`
                      : `Failed: ${run.error || 'Error'}`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
