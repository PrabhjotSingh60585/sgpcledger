'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Globe,
  Save,
  Plus,
  Trash2,
  Copy,
  CheckCircle2,
  ExternalLink,
  Megaphone,
  CalendarDays,
  Search,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';

interface NoticeItem {
  id: string;
  title: string;
  summary: string;
  category: string;
  published: boolean;
  publishedAt?: string;
  expiresAt?: string | null;
}

interface CalendarEventItem {
  id: string;
  title: string;
  date: string;
  category: string;
  description: string;
  published: boolean;
}

interface WebsiteConfig {
  schoolName: string;
  punjabiName: string;
  city: string;
  address: string;
  phone: string;
  email: string;
  affiliation: string;
  currentSession: string;
  admissionsOpen: boolean;
  admissionSession: string;
  transportPublished: boolean;
  transportMinMonthly: number;
  transportMaxMonthly: number;
  seo: {
    metaTitle: string;
    metaDescription: string;
    ogImageUrl: string;
  };
  notices: NoticeItem[];
  calendarEvents: CalendarEventItem[];
  updatedAt: string | null;
  updatedBy: string | null;
}

const DEFAULT_CONFIG: WebsiteConfig = {
  schoolName: 'Baba Ajapal Singh Khalsa Public School, Nabha',
  punjabiName: 'ਬਾਬਾ ਅਜਾਪਾਲ ਸਿੰਘ ਖ਼ਾਲਸਾ ਪਬਲਿਕ ਸਕੂਲ, ਨਾਭਾ',
  city: 'Nabha',
  address: '',
  phone: '',
  email: '',
  affiliation: '',
  currentSession: '2027-28',
  admissionsOpen: false,
  admissionSession: '2027-28',
  transportPublished: false,
  transportMinMonthly: 0,
  transportMaxMonthly: 0,
  seo: { metaTitle: '', metaDescription: '', ogImageUrl: '' },
  notices: [],
  calendarEvents: [],
  updatedAt: null,
  updatedBy: null,
};

const PUBLIC_ENDPOINTS = [
  { method: 'GET', label: 'School Profile, Calendar & SEO', path: '/api/public/schools/baba-ajapal-singh' },
  { method: 'GET', label: 'Active Classes', path: '/api/public/schools/baba-ajapal-singh/classes?session=2027-28' },
  { method: 'GET', label: 'Fee Estimator (Class VIII)', path: '/api/public/schools/baba-ajapal-singh/fee-estimate?session=2027-28&class=VIII' },
  { method: 'GET', label: 'Published Notices', path: '/api/public/schools/baba-ajapal-singh/notices' },
  { method: 'POST', label: 'Admission Enquiries', path: '/api/public/schools/baba-ajapal-singh/admission-enquiries' },
];

export default function WebsiteCmsPage() {
  const { currentUser } = useData();
  const { toast } = useToast();

  const [config, setConfig] = React.useState<WebsiteConfig>(DEFAULT_CONFIG);
  const [stats, setStats] = React.useState({ totalEnquiries: 0, newEnquiries: 0, publishedNotices: 0, publishedEvents: 0 });
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState('');

  const [newNoticeTitle, setNewNoticeTitle] = React.useState('');
  const [newNoticeSummary, setNewNoticeSummary] = React.useState('');
  const [newNoticeCategory, setNewNoticeCategory] = React.useState('General');
  const [newNoticeExpiry, setNewNoticeExpiry] = React.useState('');

  const [newEventTitle, setNewEventTitle] = React.useState('');
  const [newEventDate, setNewEventDate] = React.useState('');
  const [newEventCategory, setNewEventCategory] = React.useState('Academic');
  const [newEventDesc, setNewEventDesc] = React.useState('');

  const [testResult, setTestResult] = React.useState<string>('');

  const loadConfig = React.useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    setError('');
    try {
      const token = await currentUser.getIdToken();
      const res = await fetch('/api/website-cms/baba-ajapal-singh', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || `HTTP ${res.status}`);
      setConfig({ ...DEFAULT_CONFIG, ...(data.config || {}) });
      if (data.stats) setStats(data.stats);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load website configuration.');
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  React.useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const handleSave = async () => {
    if (!currentUser) return;
    setSaving(true);
    try {
      const token = await currentUser.getIdToken();
      const res = await fetch('/api/website-cms/baba-ajapal-singh', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(config),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || `HTTP ${res.status}`);
      setConfig({ ...DEFAULT_CONFIG, ...(data.config || {}) });
      toast({
        title: 'Published to Live API',
        description: 'BASKPS website endpoints now serve your updated approved information.',
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Publish Failed',
        description: err instanceof Error ? err.message : 'Could not save website config.',
      });
    } finally {
      setSaving(false);
    }
  };

  const addNotice = () => {
    if (!newNoticeTitle.trim()) return;
    setConfig((prev) => ({
      ...prev,
      notices: [
        {
          id: `notice-${Date.now()}`,
          title: newNoticeTitle.trim(),
          summary: newNoticeSummary.trim(),
          category: newNoticeCategory.trim() || 'General',
          published: true,
          publishedAt: new Date().toISOString(),
          expiresAt: newNoticeExpiry || null,
        },
        ...prev.notices,
      ],
    }));
    setNewNoticeTitle('');
    setNewNoticeSummary('');
    setNewNoticeExpiry('');
  };

  const addEvent = () => {
    if (!newEventTitle.trim() || !newEventDate) return;
    setConfig((prev) => ({
      ...prev,
      calendarEvents: [
        ...prev.calendarEvents,
        {
          id: `event-${Date.now()}`,
          title: newEventTitle.trim(),
          date: newEventDate,
          category: newEventCategory.trim() || 'Academic',
          description: newEventDesc.trim(),
          published: true,
        },
      ],
    }));
    setNewEventTitle('');
    setNewEventDate('');
    setNewEventDesc('');
  };

  const copyUrl = (path: string) => {
    const url = typeof window !== 'undefined' ? `${window.location.origin}${path}` : path;
    void navigator.clipboard.writeText(url);
    toast({ title: 'Copied', description: url });
  };

  const testEndpoint = async (path: string) => {
    try {
      const res = await fetch(path, { cache: 'no-store' });
      const json = await res.json();
      setTestResult(`HTTP ${res.status} — ${path}\n${JSON.stringify(json, null, 2)}`);
    } catch (err) {
      setTestResult(`Error testing ${path}: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  if (loading) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-sky-600" />
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border bg-white dark:bg-slate-900 p-5 shadow-sm">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Globe className="w-5 h-5 text-[#0056a3]" />
            <h1 className="text-xl font-black tracking-tight">Website Management &amp; Publication Centre</h1>
            <Badge className="bg-[#0056a3] text-white text-[10px]">BASKPS Live API</Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Publish approved school profile, admissions status, transport range, notices, calendar events, and SEO directly to the BASKPS website.
            {config.updatedAt && ` Last published: ${new Date(config.updatedAt).toLocaleString()}${config.updatedBy ? ` by ${config.updatedBy}` : ''}.`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void loadConfig()} className="h-9 gap-1.5 text-xs font-bold">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </Button>
          <Button size="sm" onClick={() => void handleSave()} disabled={saving || Boolean(error)} className="h-9 gap-1.5 bg-[#0056a3] hover:bg-[#004482] text-white text-xs font-bold">
            <Save className="w-3.5 h-3.5" /> {saving ? 'Publishing…' : 'Save & Publish'}
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-900">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="rounded-xl"><CardHeader className="pb-1"><CardDescription className="text-xs">Website Enquiries</CardDescription><CardTitle className="text-2xl">{stats.totalEnquiries}</CardTitle></CardHeader></Card>
        <Card className="rounded-xl"><CardHeader className="pb-1"><CardDescription className="text-xs">New Pending</CardDescription><CardTitle className="text-2xl text-amber-600">{stats.newEnquiries}</CardTitle></CardHeader></Card>
        <Card className="rounded-xl"><CardHeader className="pb-1"><CardDescription className="text-xs">Published Notices</CardDescription><CardTitle className="text-2xl text-emerald-700">{config.notices.filter((n) => n.published).length}</CardTitle></CardHeader></Card>
        <Card className="rounded-xl"><CardHeader className="pb-1"><CardDescription className="text-xs">Calendar Events</CardDescription><CardTitle className="text-2xl text-sky-700">{config.calendarEvents.filter((e) => e.published).length}</CardTitle></CardHeader></Card>
      </div>

      <Tabs defaultValue="profile" className="space-y-4">
        <TabsList className="flex flex-wrap h-auto gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
          <TabsTrigger value="profile" className="text-xs font-bold">Profile &amp; Admissions</TabsTrigger>
          <TabsTrigger value="notices" className="text-xs font-bold gap-1"><Megaphone className="w-3.5 h-3.5" /> Notices ({config.notices.length})</TabsTrigger>
          <TabsTrigger value="calendar" className="text-xs font-bold gap-1"><CalendarDays className="w-3.5 h-3.5" /> School Calendar ({config.calendarEvents.length})</TabsTrigger>
          <TabsTrigger value="seo" className="text-xs font-bold gap-1"><Search className="w-3.5 h-3.5" /> SEO</TabsTrigger>
          <TabsTrigger value="api" className="text-xs font-bold gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Live API Endpoints</TabsTrigger>
        </TabsList>

        <TabsContent value="profile">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">Approved School Profile &amp; Admission Settings</CardTitle>
              <CardDescription className="text-xs">Only approved details entered here are exposed to the public BASKPS website.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1"><Label className="text-xs font-bold">School Name (English)</Label><Input value={config.schoolName} onChange={(e) => setConfig({ ...config, schoolName: e.target.value })} /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">School Name (Punjabi)</Label><Input value={config.punjabiName} onChange={(e) => setConfig({ ...config, punjabiName: e.target.value })} /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">City</Label><Input value={config.city} onChange={(e) => setConfig({ ...config, city: e.target.value })} /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Affiliation</Label><Input value={config.affiliation} onChange={(e) => setConfig({ ...config, affiliation: e.target.value })} placeholder="e.g. CBSE / PSEB" /></div>
              <div className="space-y-1 sm:col-span-2"><Label className="text-xs font-bold">Full Address</Label><Input value={config.address} onChange={(e) => setConfig({ ...config, address: e.target.value })} /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Public Phone</Label><Input value={config.phone} onChange={(e) => setConfig({ ...config, phone: e.target.value })} /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Public Email</Label><Input value={config.email} onChange={(e) => setConfig({ ...config, email: e.target.value })} /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Current Academic Session</Label><Input value={config.currentSession} onChange={(e) => setConfig({ ...config, currentSession: e.target.value })} placeholder="2027-28" /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Admission Session</Label><Input value={config.admissionSession} onChange={(e) => setConfig({ ...config, admissionSession: e.target.value })} placeholder="2027-28" /></div>

              <div className="flex items-center justify-between rounded-xl border p-3 sm:col-span-2">
                <div>
                  <p className="text-xs font-bold">Admissions Open on Website</p>
                  <p className="text-[11px] text-muted-foreground">Controls whether the BASKPS website shows admissions as open.</p>
                </div>
                <Switch checked={config.admissionsOpen} onCheckedChange={(checked) => setConfig({ ...config, admissionsOpen: checked })} />
              </div>

              <div className="flex items-center justify-between rounded-xl border p-3 sm:col-span-2">
                <div>
                  <p className="text-xs font-bold">Publish Transport Monthly Fee Range</p>
                  <p className="text-[11px] text-muted-foreground">Shown alongside class fee estimates without exposing private route lists.</p>
                </div>
                <Switch checked={config.transportPublished} onCheckedChange={(checked) => setConfig({ ...config, transportPublished: checked })} />
              </div>

              {config.transportPublished && (
                <>
                  <div className="space-y-1"><Label className="text-xs font-bold">Min Monthly Transport (₹)</Label><Input type="number" value={config.transportMinMonthly} onChange={(e) => setConfig({ ...config, transportMinMonthly: Number(e.target.value) || 0 })} /></div>
                  <div className="space-y-1"><Label className="text-xs font-bold">Max Monthly Transport (₹)</Label><Input type="number" value={config.transportMaxMonthly} onChange={(e) => setConfig({ ...config, transportMaxMonthly: Number(e.target.value) || 0 })} /></div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notices" className="space-y-4">
          <Card className="rounded-2xl">
            <CardHeader><CardTitle className="text-base">Add New Public Notice</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <Input placeholder="Notice title *" value={newNoticeTitle} onChange={(e) => setNewNoticeTitle(e.target.value)} className="sm:col-span-2 text-xs" />
                <Input placeholder="Category (e.g. Admissions)" value={newNoticeCategory} onChange={(e) => setNewNoticeCategory(e.target.value)} className="text-xs" />
              </div>
              <Textarea placeholder="Notice summary / circular text..." value={newNoticeSummary} onChange={(e) => setNewNoticeSummary(e.target.value)} className="text-xs" rows={2} />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2"><Label className="text-xs">Expiry (optional)</Label><Input type="date" value={newNoticeExpiry} onChange={(e) => setNewNoticeExpiry(e.target.value)} className="h-8 w-40 text-xs" /></div>
                <Button size="sm" onClick={addNotice} className="gap-1.5 text-xs"><Plus className="w-3.5 h-3.5" /> Add Notice</Button>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardContent className="p-4 space-y-2">
              {config.notices.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-6">No notices created yet.</p>
              ) : (
                config.notices.map((n) => (
                  <div key={n.id} className="flex items-start justify-between gap-3 rounded-xl border p-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold">{n.title}</span>
                        <Badge variant="outline" className="text-[10px]">{n.category}</Badge>
                        <Badge variant={n.published ? 'default' : 'secondary'} className="text-[10px]">{n.published ? 'Published' : 'Draft'}</Badge>
                      </div>
                      {n.summary && <p className="text-[11px] text-muted-foreground">{n.summary}</p>}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Switch
                        checked={n.published}
                        onCheckedChange={(checked) =>
                          setConfig((prev) => ({
                            ...prev,
                            notices: prev.notices.map((item) => (item.id === n.id ? { ...item, published: checked } : item)),
                          }))
                        }
                      />
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-rose-600" onClick={() => setConfig((prev) => ({ ...prev, notices: prev.notices.filter((i) => i.id !== n.id) }))}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="calendar" className="space-y-4">
          <Card className="rounded-2xl">
            <CardHeader><CardTitle className="text-base">Add School Calendar Event</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <Input placeholder="Event title *" value={newEventTitle} onChange={(e) => setNewEventTitle(e.target.value)} className="text-xs" />
                <Input type="date" value={newEventDate} onChange={(e) => setNewEventDate(e.target.value)} className="text-xs" />
                <Input placeholder="Category (Academic / Holiday)" value={newEventCategory} onChange={(e) => setNewEventCategory(e.target.value)} className="text-xs" />
              </div>
              <div className="flex flex-wrap gap-2">
                <Input placeholder="Short description..." value={newEventDesc} onChange={(e) => setNewEventDesc(e.target.value)} className="flex-1 text-xs" />
                <Button size="sm" onClick={addEvent} className="gap-1.5 text-xs"><Plus className="w-3.5 h-3.5" /> Add Event</Button>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardContent className="p-4 space-y-2">
              {config.calendarEvents.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-6">No calendar events created yet.</p>
              ) : (
                config.calendarEvents.map((ev) => (
                  <div key={ev.id} className="flex items-start justify-between gap-3 rounded-xl border p-3">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold">{ev.title}</span>
                        <Badge variant="outline" className="text-[10px] font-mono">{ev.date}</Badge>
                        <Badge variant="secondary" className="text-[10px]">{ev.category}</Badge>
                      </div>
                      {ev.description && <p className="text-[11px] text-muted-foreground">{ev.description}</p>}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Switch
                        checked={ev.published}
                        onCheckedChange={(checked) =>
                          setConfig((prev) => ({
                            ...prev,
                            calendarEvents: prev.calendarEvents.map((item) => (item.id === ev.id ? { ...item, published: checked } : item)),
                          }))
                        }
                      />
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-rose-600" onClick={() => setConfig((prev) => ({ ...prev, calendarEvents: prev.calendarEvents.filter((i) => i.id !== ev.id) }))}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="seo">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">SEO &amp; Social Metadata</CardTitle>
              <CardDescription className="text-xs">Served in the profile API so the BASKPS website updates titles &amp; descriptions automatically.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1"><Label className="text-xs font-bold">Meta Title</Label><Input value={config.seo.metaTitle} onChange={(e) => setConfig({ ...config, seo: { ...config.seo, metaTitle: e.target.value } })} placeholder="Baba Ajapal Singh Khalsa Public School, Nabha" /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">Meta Description</Label><Textarea value={config.seo.metaDescription} onChange={(e) => setConfig({ ...config, seo: { ...config.seo, metaDescription: e.target.value } })} rows={3} /></div>
              <div className="space-y-1"><Label className="text-xs font-bold">OG Image URL</Label><Input value={config.seo.ogImageUrl} onChange={(e) => setConfig({ ...config, seo: { ...config.seo, ogImageUrl: e.target.value } })} placeholder="https://..." /></div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="api" className="space-y-4">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">Connected Public School API Endpoints</CardTitle>
              <CardDescription className="text-xs">Configure the BASKPS website frontend to call these HTTPS routes.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {PUBLIC_ENDPOINTS.map((ep) => (
                <div key={ep.path} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge variant={ep.method === 'POST' ? 'default' : 'outline'} className="font-mono text-[10px]">{ep.method}</Badge>
                      <span className="font-bold">{ep.label}</span>
                    </div>
                    <code className="block truncate font-mono text-[11px] text-muted-foreground">{ep.path}</code>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button size="sm" variant="outline" className="h-7 text-[11px] gap-1" onClick={() => copyUrl(ep.path)}>
                      <Copy className="w-3 h-3" /> Copy
                    </Button>
                    {ep.method === 'GET' && (
                      <Button size="sm" variant="secondary" className="h-7 text-[11px] gap-1" onClick={() => void testEndpoint(ep.path)}>
                        <ExternalLink className="w-3 h-3" /> Test
                      </Button>
                    )}
                  </div>
                </div>
              ))}
              {testResult && (
                <pre className="mt-3 max-h-80 overflow-auto rounded-xl bg-slate-950 p-3 text-[11px] text-emerald-300 font-mono">
                  {testResult}
                </pre>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
