'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  ExternalLink,
  Globe,
  Loader2,
  Plus,
  RefreshCw,
  Send,
  Trash2,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import {
  MODULE_PUBLISH_ADAPTERS,
  type PublishModuleKey,
  type PublishStatus,
} from '@/lib/universal-website-publisher';

interface PublishButtonProps {
  module: PublishModuleKey;
  schoolSlug?: string;
  sourceRecordId?: string | null;
  initialTitleEn?: string;
  initialTitlePa?: string;
  initialSummaryEn?: string;
  initialSummaryPa?: string;
  initialMediaUrl?: string;
  label?: string;
  getAuthToken: () => Promise<string | null>;
  onPublished?: () => void;
}

export function PublishToWebsiteButton({
  module: defaultModule,
  schoolSlug = 'baba-ajapal-singh',
  sourceRecordId = null,
  initialTitleEn = '',
  initialTitlePa = '',
  initialSummaryEn = '',
  initialSummaryPa = '',
  initialMediaUrl = '',
  label = 'Publish to Website',
  getAuthToken,
  onPublished,
}: PublishButtonProps) {
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [mod, setMod] = React.useState<PublishModuleKey>(defaultModule);
  const [titleEn, setTitleEn] = React.useState(initialTitleEn);
  const [titlePa, setTitlePa] = React.useState(initialTitlePa);
  const [summaryEn, setSummaryEn] = React.useState(initialSummaryEn);
  const [summaryPa, setSummaryPa] = React.useState(initialSummaryPa);
  const [mediaUrl, setMediaUrl] = React.useState(initialMediaUrl);
  const [destinationPath, setDestinationPath] = React.useState(
    MODULE_PUBLISH_ADAPTERS[defaultModule]?.defaultDestination || '/'
  );
  const [scheduledFor, setScheduledFor] = React.useState('');
  const [uploadingMedia, setUploadingMedia] = React.useState(false);

  const adapter = MODULE_PUBLISH_ADAPTERS[mod] || MODULE_PUBLISH_ADAPTERS.website;

  React.useEffect(() => {
    setDestinationPath(adapter.defaultDestination);
  }, [adapter.defaultDestination]);

  React.useEffect(() => {
    if (!open) return;
    if (initialTitleEn) setTitleEn(initialTitleEn);
    if (initialTitlePa) setTitlePa(initialTitlePa);
    if (initialSummaryEn) setSummaryEn(initialSummaryEn);
    if (initialSummaryPa) setSummaryPa(initialSummaryPa);
    if (initialMediaUrl) setMediaUrl(initialMediaUrl);
  }, [open, initialTitleEn, initialTitlePa, initialSummaryEn, initialSummaryPa, initialMediaUrl]);

  async function handleUploadMedia(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingMedia(true);
    try {
      const token = await getAuthToken();
      if (!token) {
        toast({ title: 'Sign in required to upload media', variant: 'destructive' });
        return;
      }
      const form = new FormData();
      form.append('file', file);
      form.append('folder', file.type.startsWith('video/') ? 'videos' : 'gallery');
      const res = await fetch('/api/website-cms/media-upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success || !data?.publicUrl) {
        throw new Error(data?.error || `Upload failed (HTTP ${res.status})`);
      }
      setMediaUrl(data.publicUrl);
      toast({ title: 'Uploaded to Supabase Storage — ready to publish' });
    } catch (err: unknown) {
      toast({
        title: err instanceof Error ? err.message : 'Media upload failed',
        variant: 'destructive',
      });
    } finally {
      setUploadingMedia(false);
    }
  }

  async function submit(targetStatus: PublishStatus) {
    if (!titleEn.trim()) return;
    setBusy(true);
    try {
      const token = await getAuthToken();
      if (!token) {
        toast({ title: 'Sign in required', variant: 'destructive' });
        return;
      }
      const res = await fetch('/api/website-cms/universal-publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          schoolSlug,
          module: mod,
          sourceRecordId,
          titleEn: titleEn.trim(),
          titlePa: titlePa.trim(),
          summaryEn: summaryEn.trim(),
          summaryPa: summaryPa.trim(),
          mediaUrl: mediaUrl.trim(),
          destinationPath,
          scheduledFor: scheduledFor || null,
          status: targetStatus,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Publish failed');
      }
      toast({
        title:
          data.publication?.status === 'incomplete'
            ? 'Saved as Incomplete (fill missing fields to publish)'
            : data.publication?.status === 'scheduled'
              ? 'Scheduled for Website Publication'
              : data.publication?.status === 'draft'
                ? 'Saved Private Website Draft'
                : 'Published to Website',
      });
      setOpen(false);
      onPublished?.();
    } catch (err: any) {
      toast({ title: err?.message || 'Could not publish', variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        size="sm"
        onClick={() => setOpen(true)}
        className="h-8 gap-1.5 bg-[#0056a3] hover:bg-[#004482] text-white text-xs font-bold"
      >
        <Globe className="w-3.5 h-3.5" /> {label}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Globe className="w-4 h-4 text-[#0056a3]" />
              {sourceRecordId ? 'Publish Existing / Partial Record' : 'Create & Publish Website Content'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Standalone content is stored safely in the Website CMS — never as fake ERP records, and sensitive fields are automatically excluded.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 sm:grid-cols-2 py-2">
            <div className="space-y-1">
              <Label className="text-[11px] font-bold">Source Module</Label>
              <select
                value={mod}
                onChange={(e) => setMod(e.target.value as PublishModuleKey)}
                className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
              >
                {Object.values(MODULE_PUBLISH_ADAPTERS).map((a) => (
                  <option key={a.key} value={a.key}>{a.label}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold">Website Destination</Label>
              <select
                value={destinationPath}
                onChange={(e) => setDestinationPath(e.target.value)}
                className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
              >
                {adapter.allowedDestinations.map((d) => (
                  <option key={d.path} value={d.path}>{d.label}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold">Title (English) *</Label>
              <Input value={titleEn} onChange={(e) => setTitleEn(e.target.value)} className="text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold">Title (ਪੰਜਾਬੀ)</Label>
              <Input value={titlePa} onChange={(e) => setTitlePa(e.target.value)} className="text-xs" />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label className="text-[11px] font-bold">Summary / Description (English)</Label>
              <Textarea rows={2} value={summaryEn} onChange={(e) => setSummaryEn(e.target.value)} className="text-xs" />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label className="text-[11px] font-bold">Summary / Description (ਪੰਜਾਬੀ)</Label>
              <Textarea rows={2} value={summaryPa} onChange={(e) => setSummaryPa(e.target.value)} className="text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold">Image / Video / PDF URL (https://)</Label>
              <div className="flex gap-1.5">
                <Input value={mediaUrl} onChange={(e) => setMediaUrl(e.target.value)} placeholder="https://..." className="text-xs flex-1" />
                <label className="inline-flex h-9 shrink-0 cursor-pointer items-center justify-center rounded-md border border-input bg-background px-2.5 text-[11px] font-semibold hover:bg-muted">
                  {uploadingMedia ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Upload'}
                  <input
                    type="file"
                    accept="image/*,video/*,application/pdf"
                    className="sr-only"
                    disabled={uploadingMedia}
                    onChange={(e) => void handleUploadMedia(e)}
                  />
                </label>
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold">Schedule (optional)</Label>
              <Input type="datetime-local" value={scheduledFor} onChange={(e) => setScheduledFor(e.target.value)} className="text-xs" />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" size="sm" disabled={busy || !titleEn.trim()} onClick={() => void submit('draft')} className="text-xs font-bold">
              Save Draft
            </Button>
            <Button type="button" size="sm" disabled={busy || !titleEn.trim()} onClick={() => void submit(scheduledFor ? 'scheduled' : 'published')} className="bg-[#0056a3] text-white text-xs font-bold gap-1.5">
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              {scheduledFor ? 'Schedule Publish' : 'Publish Live'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function ModulePublishButton({
  module,
  label = 'Publish to Website',
  initialTitleEn = '',
  initialSummaryEn = '',
  initialMediaUrl = '',
}: {
  module: PublishModuleKey;
  label?: string;
  initialTitleEn?: string;
  initialSummaryEn?: string;
  initialMediaUrl?: string;
}) {
  const getAuthToken = React.useCallback(async () => {
    try {
      const { getAuth } = await import('firebase/auth');
      const liveUser = getAuth().currentUser;
      if (liveUser && typeof liveUser.getIdToken === 'function') {
        return await liveUser.getIdToken();
      }
    } catch {
      // ignore auth lookup errors
    }
    return null;
  }, []);

  return (
    <PublishToWebsiteButton
      module={module}
      label={label}
      initialTitleEn={initialTitleEn}
      initialSummaryEn={initialSummaryEn}
      initialMediaUrl={initialMediaUrl}
      getAuthToken={getAuthToken}
    />
  );
}

export function UniversalPublishingHub({
  schoolSlug = 'baba-ajapal-singh',
  websiteUrl = 'https://baskps.vercel.app',
  getAuthToken,
}: {
  schoolSlug?: string;
  websiteUrl?: string;
  getAuthToken: () => Promise<string | null>;
}) {
  const { toast } = useToast();
  const [items, setItems] = React.useState<any[]>([]);
  const [stats, setStats] = React.useState({ total: 0, published: 0, draft: 0, scheduled: 0, unpublished: 0 });
  const [loading, setLoading] = React.useState(false);
  const [statusFilter, setStatusFilter] = React.useState('all');

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const qs = new URLSearchParams({ school: schoolSlug, status: statusFilter });
      const res = await fetch(`/api/website-cms/universal-publish?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const data = await res.json();
      if (res.ok && data?.success) {
        setItems(Array.isArray(data.publications) ? data.publications : []);
        if (data.stats) setStats(data.stats);
      }
    } catch {
      // non-blocking
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, schoolSlug, statusFilter]);

  React.useEffect(() => {
    void load();
  }, [load]);

  async function patchStatus(id: string, status: PublishStatus) {
    const token = await getAuthToken();
    if (!token) return;
    const res = await fetch('/api/website-cms/universal-publish', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ schoolSlug, id, status }),
    });
    if (res.ok) {
      toast({ title: `Updated status to ${status}` });
      void load();
    }
  }

  async function removeItem(id: string) {
    const token = await getAuthToken();
    if (!token) return;
    const res = await fetch(`/api/website-cms/universal-publish?school=${encodeURIComponent(schoolSlug)}&id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      toast({ title: 'Publication removed' });
      void load();
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <Card className="rounded-xl"><CardHeader className="p-3"><CardDescription className="text-[11px]">Total</CardDescription><CardTitle className="text-lg">{stats.total}</CardTitle></CardHeader></Card>
        <Card className="rounded-xl"><CardHeader className="p-3"><CardDescription className="text-[11px]">Published</CardDescription><CardTitle className="text-lg text-emerald-700">{stats.published}</CardTitle></CardHeader></Card>
        <Card className="rounded-xl"><CardHeader className="p-3"><CardDescription className="text-[11px]">Drafts</CardDescription><CardTitle className="text-lg text-slate-700">{stats.draft}</CardTitle></CardHeader></Card>
        <Card className="rounded-xl"><CardHeader className="p-3"><CardDescription className="text-[11px]">Scheduled</CardDescription><CardTitle className="text-lg text-violet-700">{stats.scheduled}</CardTitle></CardHeader></Card>
        <Card className="rounded-xl"><CardHeader className="p-3"><CardDescription className="text-[11px]">Unpublished</CardDescription><CardTitle className="text-lg text-rose-700">{stats.unpublished}</CardTitle></CardHeader></Card>
      </div>

      <Card className="rounded-2xl">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base">Universal Publishing Hub</CardTitle>
            <CardDescription className="text-xs">
              Publish directly from any SGPC Ledger module (existing data, partial completion, or brand-new standalone content).
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="incomplete">Incomplete</option>
              <option value="scheduled">Scheduled</option>
              <option value="unpublished">Unpublished</option>
            </select>
            <Button type="button" variant="outline" size="sm" onClick={() => void load()} className="h-8 gap-1 text-xs font-bold">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </Button>
            <PublishToWebsiteButton
              module="website"
              schoolSlug={schoolSlug}
              label="Create & Publish"
              getAuthToken={getAuthToken}
              onPublished={() => void load()}
            />
          </div>
        </CardHeader>
        <CardContent>
          {items.length === 0 ? (
            <div className="rounded-xl border border-dashed py-8 text-center text-xs text-muted-foreground space-y-2">
              <p>No universal publications found for this filter.</p>
              <p>Click <strong>Create &amp; Publish</strong> above to publish standalone website content or use <code>&lt;PublishToWebsiteButton /&gt;</code> from any ERP module.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {items.map((it) => (
                <div key={it.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline" className="text-[10px] uppercase">{it.module}</Badge>
                      <Badge variant="secondary" className="text-[10px]">{it.scenario || 'standalone'}</Badge>
                      <Badge className={it.status === 'published' ? 'bg-emerald-100 text-emerald-900 text-[10px]' : it.status === 'scheduled' ? 'bg-violet-100 text-violet-900 text-[10px]' : 'bg-slate-200 text-slate-900 text-[10px]'}>
                        {it.status}
                      </Badge>
                      <span className="text-xs font-bold truncate">{it.titleEn}</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {it.destinationPath} {it.updatedBy ? `· by ${it.updatedBy}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {it.status !== 'published' ? (
                      <Button type="button" variant="outline" size="sm" className="h-7 text-[11px] font-bold" onClick={() => void patchStatus(it.id, 'published')}>
                        Publish
                      </Button>
                    ) : (
                      <Button type="button" variant="outline" size="sm" className="h-7 text-[11px] font-bold" onClick={() => void patchStatus(it.id, 'unpublished')}>
                        Unpublish
                      </Button>
                    )}
                    <Button asChild type="button" variant="ghost" size="icon" className="h-7 w-7" aria-label="View live">
                      <a href={`${websiteUrl.replace(/\/$/, '')}${String(it.destinationPath || '/').startsWith('/') ? it.destinationPath : '/'}`} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </Button>
                    <Button type="button" variant="ghost" size="icon" className="h-7 w-7 text-rose-600" onClick={() => void removeItem(it.id)} aria-label="Delete">
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
