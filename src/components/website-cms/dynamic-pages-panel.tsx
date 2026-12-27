'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { FileText, Plus, RefreshCw, Trash2, Save } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

type PageStatus = 'draft' | 'published' | 'archived';

interface DynamicPageItem {
  id: string;
  pageSlug: string;
  titleEn: string;
  titlePa: string;
  status: PageStatus;
  redirectTo: string | null;
  visibleInNav: boolean;
  seo: {
    metaTitle: string;
    metaDescription: string;
    allowIndexing: boolean;
  };
  updatedAt: string;
  updatedBy: string;
}

interface Props {
  schoolSlug?: string;
  getAuthToken: () => Promise<string | null>;
}

const STATUS_CLASS: Record<PageStatus, string> = {
  draft: 'bg-slate-200 text-slate-900',
  published: 'bg-emerald-100 text-emerald-900 border border-emerald-300',
  archived: 'bg-amber-100 text-amber-900 border border-amber-300',
};

export function DynamicPagesPanel({ schoolSlug = 'baba-ajapal-singh', getAuthToken }: Props) {
  const { toast } = useToast();
  const [pages, setPages] = React.useState<DynamicPageItem[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const [pageSlug, setPageSlug] = React.useState('');
  const [titleEn, setTitleEn] = React.useState('');
  const [titlePa, setTitlePa] = React.useState('');
  const [status, setStatus] = React.useState<PageStatus>('draft');
  const [redirectTo, setRedirectTo] = React.useState('');
  const [visibleInNav, setVisibleInNav] = React.useState(false);
  const [metaTitle, setMetaTitle] = React.useState('');
  const [metaDescription, setMetaDescription] = React.useState('');
  const [allowIndexing, setAllowIndexing] = React.useState(true);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch(
        `/api/website-cms/pages?school=${encodeURIComponent(schoolSlug)}`,
        { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }
      );
      const data = await res.json();
      if (res.ok && data?.success) setPages(Array.isArray(data.pages) ? data.pages : []);
    } catch {
      // non-blocking
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, schoolSlug]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const resetForm = () => {
    setPageSlug('');
    setTitleEn('');
    setTitlePa('');
    setStatus('draft');
    setRedirectTo('');
    setVisibleInNav(false);
    setMetaTitle('');
    setMetaDescription('');
    setAllowIndexing(true);
  };

  const handleSave = async () => {
    if (!titleEn.trim() || !pageSlug.trim()) {
      toast({ variant: 'destructive', title: 'Missing fields', description: 'URL slug and English title are required.' });
      return;
    }
    setSaving(true);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch('/api/website-cms/pages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          schoolSlug,
          pageSlug: pageSlug.trim(),
          titleEn: titleEn.trim(),
          titlePa: titlePa.trim(),
          status,
          redirectTo: redirectTo.trim() || null,
          visibleInNav,
          seo: {
            metaTitle: metaTitle.trim(),
            metaDescription: metaDescription.trim(),
            allowIndexing,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || `HTTP ${res.status}`);
      toast({ title: 'Page saved', description: `/${data.page?.pageSlug || pageSlug}` });
      resetForm();
      await load();
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Save failed',
        description: err instanceof Error ? err.message : 'Unable to save dynamic page.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch(
        `/api/website-cms/pages?school=${encodeURIComponent(schoolSlug)}&id=${encodeURIComponent(id)}`,
        { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || `HTTP ${res.status}`);
      toast({ title: 'Page removed' });
      await load();
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Unable to delete page.',
      });
    }
  };

  const loadIntoForm = (p: DynamicPageItem) => {
    setPageSlug(p.pageSlug);
    setTitleEn(p.titleEn);
    setTitlePa(p.titlePa);
    setStatus(p.status);
    setRedirectTo(p.redirectTo || '');
    setVisibleInNav(p.visibleInNav);
    setMetaTitle(p.seo?.metaTitle || '');
    setMetaDescription(p.seo?.metaDescription || '');
    setAllowIndexing(p.seo?.allowIndexing !== false);
  };

  return (
    <div className="space-y-4">
      <Card className="rounded-2xl">
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#0056a3]" />
              Dynamic Pages &amp; Landing Pages
            </CardTitle>
            <CardDescription className="text-xs">
              Create or update custom school pages (EN / ਪੰਜਾਬੀ), per-page SEO metadata, redirects, and visibility.
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label className="text-xs font-bold">Page URL Slug *</Label>
              <Input value={pageSlug} onChange={(e) => setPageSlug(e.target.value)} placeholder="admissions-2027-28" className="text-xs font-mono" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Title (English) *</Label>
              <Input value={titleEn} onChange={(e) => setTitleEn(e.target.value)} placeholder="Admissions 2027–28" className="text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Title (ਪੰਜਾਬੀ)</Label>
              <Input value={titlePa} onChange={(e) => setTitlePa(e.target.value)} placeholder="ਦਾਖ਼ਲੇ 2027–28" className="text-xs" />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label className="text-xs font-bold">Status</Label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as PageStatus)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm"
              >
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="archived">Archived</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Redirect URL (Optional)</Label>
              <Input value={redirectTo} onChange={(e) => setRedirectTo(e.target.value)} placeholder="/admissions or https://..." className="text-xs font-mono" />
            </div>
            <div className="flex items-center justify-between rounded-xl border px-3 py-2 mt-4">
              <span className="text-xs font-bold">Show in Navigation</span>
              <Switch checked={visibleInNav} onCheckedChange={setVisibleInNav} />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-xs font-bold">SEO Meta Title</Label>
              <Input value={metaTitle} onChange={(e) => setMetaTitle(e.target.value)} placeholder="Admissions | BASKPS Nabha" className="text-xs" />
            </div>
            <div className="flex items-center justify-between rounded-xl border px-3 py-2 mt-4">
              <span className="text-xs font-bold">Allow Search Indexing</span>
              <Switch checked={allowIndexing} onCheckedChange={setAllowIndexing} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label className="text-xs font-bold">SEO Meta Description</Label>
              <Textarea rows={2} value={metaDescription} onChange={(e) => setMetaDescription(e.target.value)} placeholder="Short search snippet description..." className="text-xs" />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <Button size="sm" disabled={saving} onClick={() => void handleSave()} className="gap-1.5 text-xs bg-[#0056a3] hover:bg-[#004482] text-white">
              {pageSlug ? <Save className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              {saving ? 'Saving…' : 'Save Page'}
            </Button>
            <Button size="sm" variant="outline" onClick={resetForm} className="text-xs">Clear</Button>
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardContent className="p-4 space-y-2">
          {pages.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-6">No dynamic pages created for this school yet.</p>
          ) : (
            pages.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold">{p.titleEn}</span>
                    {p.titlePa && <span className="text-muted-foreground">· {p.titlePa}</span>}
                    <Badge className={`text-[10px] capitalize ${STATUS_CLASS[p.status]}`}>{p.status}</Badge>
                    {p.visibleInNav && <Badge variant="outline" className="text-[10px]">In Nav</Badge>}
                    {p.redirectTo && <Badge variant="outline" className="text-[10px] font-mono">→ {p.redirectTo}</Badge>}
                  </div>
                  <div className="font-mono text-[11px] text-muted-foreground">/{p.pageSlug}</div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => loadIntoForm(p)}>Edit</Button>
                  <Button size="icon" variant="ghost" className="h-7 w-7 text-rose-600" onClick={() => void handleDelete(p.id)}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
