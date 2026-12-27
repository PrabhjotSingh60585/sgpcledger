'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Copy, Loader2, Megaphone, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface Campaign {
  id: string;
  name: string;
  slug: string;
  utmSource: string;
  utmMedium: string;
  trackedUrl: string;
  startDate: string | null;
  endDate: string | null;
  status: 'scheduled' | 'active' | 'ended';
}

interface Props {
  schoolSlug?: string;
  getAuthToken: () => Promise<string | null>;
}

export function CampaignCentrePanel({ schoolSlug = 'baba-ajapal-singh', getAuthToken }: Props) {
  const { toast } = useToast();
  const [campaigns, setCampaigns] = React.useState<Campaign[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const [name, setName] = React.useState('');
  const [utmSource, setUtmSource] = React.useState('whatsapp');
  const [utmMedium, setUtmMedium] = React.useState('social');
  const [startDate, setStartDate] = React.useState('');
  const [endDate, setEndDate] = React.useState('');

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch(
        `/api/website-cms/campaigns?school=${encodeURIComponent(schoolSlug)}`,
        { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }
      );
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || 'Load failed');
      setCampaigns(Array.isArray(data.campaigns) ? data.campaigns : []);
    } catch (err) {
      toast({ variant: 'destructive', title: 'Campaign Load Failed', description: err instanceof Error ? err.message : 'Unable to load.' });
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, schoolSlug, toast]);

  React.useEffect(() => { load(); }, [load]);

  const handleCreate = async () => {
    setSaving(true);
    try {
      const token = await getAuthToken();
      if (!token) throw new Error('Please sign in again.');
      const res = await fetch('/api/website-cms/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ schoolSlug, name, utmSource, utmMedium, startDate, endDate }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || 'Failed to create campaign');
      setName('');
      setStartDate('');
      setEndDate('');
      await load();
      toast({ title: 'Campaign Created', description: 'Tracked UTM link is ready to share.' });
    } catch (err) {
      toast({ variant: 'destructive', title: 'Create Failed', description: err instanceof Error ? err.message : 'Unable to create.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const token = await getAuthToken();
      if (!token) throw new Error('Please sign in again.');
      const res = await fetch(
        `/api/website-cms/campaigns?school=${encodeURIComponent(schoolSlug)}&id=${encodeURIComponent(id)}`,
        { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.ok) {
        await load();
        toast({ title: 'Campaign Deleted' });
      }
    } catch {
      toast({ variant: 'destructive', title: 'Delete Failed' });
    }
  };

  const copyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: 'Tracked Link Copied' });
    } catch {
      toast({ variant: 'destructive', title: 'Copy Failed' });
    }
  };

  const badgeCls = (s: Campaign['status']) =>
    s === 'active' ? 'bg-emerald-100 text-emerald-800' : s === 'scheduled' ? 'bg-indigo-100 text-indigo-800' : 'bg-slate-200 text-slate-700';

  return (
    <Card className="rounded-2xl">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-rose-600" />
            Marketing &amp; UTM Campaign Centre
          </CardTitle>
          <CardDescription className="text-xs">
            Create admission, open-house, or prospectus campaigns with automatic UTM-tracked links that attribute enquiries in the CRM.
          </CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-2 sm:grid-cols-6 rounded-xl border bg-muted/20 p-3">
          <Input className="sm:col-span-2 h-8 text-xs" placeholder="Campaign name (e.g. Admissions 2027-28)" value={name} onChange={(e) => setName(e.target.value)} />
          <select className="h-8 rounded-md border bg-background px-2 text-xs" value={utmSource} onChange={(e) => setUtmSource(e.target.value)}>
            <option value="whatsapp">WhatsApp</option>
            <option value="facebook">Facebook</option>
            <option value="instagram">Instagram</option>
            <option value="google">Google</option>
            <option value="qr">QR Code</option>
            <option value="website">Direct Website</option>
          </select>
          <Input className="h-8 text-xs" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} aria-label="Start date" />
          <Input className="h-8 text-xs" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} aria-label="End date" />
          <Button size="sm" className="h-8" onClick={handleCreate} disabled={saving || !name.trim()}>
            {saving ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Plus className="w-3.5 h-3.5 mr-1" />} Create
          </Button>
        </div>

        {campaigns.length === 0 ? (
          <div className="rounded-xl border border-dashed p-5 text-center text-sm text-muted-foreground">
            No campaigns created yet. Create one to generate a shareable UTM link.
          </div>
        ) : (
          <div className="space-y-2">
            {campaigns.map((c) => (
              <div key={c.id} className="rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-bold">
                    <span>{c.name}</span>
                    <Badge className={`text-[10px] border-none ${badgeCls(c.status)}`}>{c.status}</Badge>
                    <Badge variant="outline" className="text-[10px]">{c.utmSource}</Badge>
                  </div>
                  <div className="text-[11px] font-mono text-muted-foreground truncate mt-0.5">{c.trackedUrl}</div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button variant="outline" size="sm" className="h-7 text-[11px]" onClick={() => copyLink(c.trackedUrl)}>
                    <Copy className="w-3 h-3 mr-1" /> Copy Link
                  </Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-rose-600" onClick={() => handleDelete(c.id)}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
