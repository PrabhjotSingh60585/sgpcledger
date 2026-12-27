'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { FolderOpen, Loader2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface MediaAsset {
  id: string;
  url: string;
  titleEn: string;
  titlePa: string;
  altText: string;
  category: string;
  mediaType: 'image' | 'video' | 'document';
  consentVerified: boolean;
  usedIn: string[];
  isDuplicate: boolean;
}

const CATEGORIES = ['all', 'campus', 'classroom', 'academics', 'sports', 'music_arts', 'events', 'notices', 'documents', 'branding'];

interface Props {
  schoolSlug?: string;
  getAuthToken: () => Promise<string | null>;
}

export function MediaLibraryPanel({ schoolSlug = 'baba-ajapal-singh', getAuthToken }: Props) {
  const { toast } = useToast();
  const [assets, setAssets] = React.useState<MediaAsset[]>([]);
  const [filterCat, setFilterCat] = React.useState('all');
  const [query, setQuery] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [adding, setAdding] = React.useState(false);

  const [newUrl, setNewUrl] = React.useState('');
  const [newTitleEn, setNewTitleEn] = React.useState('');
  const [newAlt, setNewAlt] = React.useState('');
  const [newCat, setNewCat] = React.useState('campus');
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
          titleEn: newTitleEn,
          altText: newAlt,
          category: newCat,
          mediaType: 'image',
          consentVerified: newConsent,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || 'Failed to register asset.');
      setNewUrl('');
      setNewTitleEn('');
      setNewAlt('');
      setNewConsent(false);
      await load();
      toast({ title: 'Asset Registered', description: 'Added to central media library.' });
    } catch (err) {
      toast({ variant: 'destructive', title: 'Add Failed', description: err instanceof Error ? err.message : 'Unable to add asset.' });
    } finally {
      setAdding(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const token = await getAuthToken();
      if (!token) throw new Error('Please sign in again.');
      const res = await fetch(
        `/api/website-cms/media-library?school=${encodeURIComponent(schoolSlug)}&id=${encodeURIComponent(id)}`,
        { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || 'Delete blocked.');
      await load();
      toast({ title: 'Asset Removed' });
    } catch (err) {
      toast({ variant: 'destructive', title: 'Delete Failed', description: err instanceof Error ? err.message : 'Unable to delete.' });
    }
  };

  const filtered = assets.filter((a) => {
    if (filterCat !== 'all' && a.category !== filterCat) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return a.titleEn.toLowerCase().includes(q) || a.altText.toLowerCase().includes(q) || a.url.toLowerCase().includes(q);
  });

  return (
    <Card className="rounded-2xl">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-amber-600" />
            Central Media &amp; Digital Asset Registry (DAM)
          </CardTitle>
          <CardDescription className="text-xs">
            Unique branch-scoped registry preventing duplicate URLs, tracking alt text &amp; photo consent, and blocking deletion of in-use assets.
          </CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-2 sm:grid-cols-5 rounded-xl border bg-muted/20 p-3">
          <Input className="sm:col-span-2 h-8 text-xs" placeholder="https://... asset URL" value={newUrl} onChange={(e) => setNewUrl(e.target.value)} />
          <Input className="h-8 text-xs" placeholder="Title (EN)" value={newTitleEn} onChange={(e) => setNewTitleEn(e.target.value)} />
          <Input className="h-8 text-xs" placeholder="Alt text (required)" value={newAlt} onChange={(e) => setNewAlt(e.target.value)} />
          <select className="h-8 rounded-md border bg-background px-2 text-xs" value={newCat} onChange={(e) => setNewCat(e.target.value)}>
            {CATEGORIES.filter((c) => c !== 'all').map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <div className="sm:col-span-4 flex items-center gap-2">
            <Switch checked={newConsent} onCheckedChange={setNewConsent} />
            <Label className="text-xs">Publication &amp; photo consent verified</Label>
          </div>
          <Button size="sm" className="h-8" onClick={handleAdd} disabled={adding || !newUrl}>
            {adding ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Plus className="w-3.5 h-3.5 mr-1" />} Register
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Input className="h-8 w-56 text-xs" placeholder="Search assets…" value={query} onChange={(e) => setQuery(e.target.value)} />
          {CATEGORIES.map((c) => (
            <Button key={c} size="sm" variant={filterCat === c ? 'default' : 'outline'} className="h-7 text-[11px]" onClick={() => setFilterCat(c)}>
              {c}
            </Button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            {loading ? 'Loading media registry…' : 'No registered assets match this filter.'}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {filtered.map((asset) => (
              <div key={asset.id} className="rounded-xl border bg-background overflow-hidden flex flex-col">
                <div className="h-28 bg-muted overflow-hidden">
                  <img src={asset.url} alt={asset.altText || asset.titleEn} className="w-full h-full object-cover" loading="lazy" />
                </div>
                <div className="p-2.5 flex-1 flex flex-col gap-1 text-xs">
                  <div className="font-bold truncate">{asset.titleEn || 'Untitled asset'}</div>
                  <div className="flex flex-wrap gap-1">
                    <Badge variant="outline" className="text-[10px]">{asset.category}</Badge>
                    {asset.consentVerified && <Badge className="bg-emerald-100 text-emerald-800 border-none text-[10px]">Consent OK</Badge>}
                    {asset.isDuplicate && <Badge variant="destructive" className="text-[10px]">Duplicate</Badge>}
                  </div>
                  <div className="mt-auto pt-2 flex items-center justify-between text-[10px] text-muted-foreground">
                    <span>{asset.usedIn.length > 0 ? `Used: ${asset.usedIn.length}` : 'Unused'}</span>
                    <Button variant="ghost" size="icon" className="h-6 w-6 text-rose-600" onClick={() => handleDelete(asset.id)} disabled={asset.usedIn.length > 0}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
