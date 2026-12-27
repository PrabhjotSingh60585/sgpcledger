'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Award, HelpCircle, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

type Kind = 'faqs' | 'timeline' | 'achievements';

interface Props {
  schoolSlug?: string;
  getAuthToken: () => Promise<string | null>;
}

export function SchoolContentPanel({ schoolSlug = 'baba-ajapal-singh', getAuthToken }: Props) {
  const { toast } = useToast();
  const [kind, setKind] = React.useState<Kind>('faqs');
  const [faqs, setFaqs] = React.useState<any[]>([]);
  const [timeline, setTimeline] = React.useState<any[]>([]);
  const [achievements, setAchievements] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const [category, setCategory] = React.useState('');
  const [year, setYear] = React.useState('');
  const [primaryEn, setPrimaryEn] = React.useState('');
  const [primaryPa, setPrimaryPa] = React.useState('');
  const [secondaryEn, setSecondaryEn] = React.useState('');
  const [secondaryPa, setSecondaryPa] = React.useState('');

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch(
        `/api/website-cms/school-content?school=${encodeURIComponent(schoolSlug)}`,
        { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }
      );
      const data = await res.json();
      if (res.ok && data?.success) {
        setFaqs(Array.isArray(data.faqs) ? data.faqs : []);
        setTimeline(Array.isArray(data.timeline) ? data.timeline : []);
        setAchievements(Array.isArray(data.achievements) ? data.achievements : []);
      }
    } catch {
      // non-blocking
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, schoolSlug]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const handleAdd = async () => {
    setSaving(true);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const payload =
        kind === 'faqs'
          ? {
              schoolSlug,
              kind,
              category: category.trim() || 'General',
              questionEn: primaryEn.trim(),
              questionPa: primaryPa.trim(),
              answerEn: secondaryEn.trim(),
              answerPa: secondaryPa.trim(),
              published: true,
            }
          : {
              schoolSlug,
              kind,
              year: year.trim(),
              category: category.trim() || (kind === 'achievements' ? 'Academic' : 'Milestone'),
              titleEn: primaryEn.trim(),
              titlePa: primaryPa.trim(),
              descriptionEn: secondaryEn.trim(),
              descriptionPa: secondaryPa.trim(),
              published: true,
            };
      const res = await fetch('/api/website-cms/school-content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || `HTTP ${res.status}`);
      toast({ title: 'Published to website', description: primaryEn.trim() });
      setCategory('');
      setYear('');
      setPrimaryEn('');
      setPrimaryPa('');
      setSecondaryEn('');
      setSecondaryPa('');
      await load();
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Save failed',
        description: err instanceof Error ? err.message : 'Unable to save item.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (targetKind: Kind, id: string) => {
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch(
        `/api/website-cms/school-content?school=${encodeURIComponent(schoolSlug)}&kind=${targetKind}&id=${encodeURIComponent(id)}`,
        { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.ok) {
        toast({ title: 'Item removed' });
        await load();
      }
    } catch {
      // ignore
    }
  };

  const list = kind === 'faqs' ? faqs : kind === 'timeline' ? timeline : achievements;

  return (
    <Card className="rounded-2xl">
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            {kind === 'faqs' ? <HelpCircle className="w-4 h-4 text-[#0056a3]" /> : <Award className="w-4 h-4 text-amber-600" />}
            FAQ, School Timeline &amp; Achievements (EN / ਪੰਜਾਬੀ)
          </CardTitle>
          <CardDescription className="text-xs">
            Direct Submit-to-Publish items served live to the school website at <code>/api/public/schools/baba-ajapal-singh/highlights</code>.
          </CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {(['faqs', 'timeline', 'achievements'] as Kind[]).map((k) => (
            <Button key={k} size="sm" variant={kind === k ? 'default' : 'outline'} onClick={() => setKind(k)} className="text-xs capitalize">
              {k === 'faqs' ? `FAQs (${faqs.length})` : k === 'timeline' ? `Timeline (${timeline.length})` : `Achievements (${achievements.length})`}
            </Button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {kind !== 'faqs' && (
            <div className="space-y-1">
              <Label className="text-xs font-bold">Year *</Label>
              <Input value={year} onChange={(e) => setYear(e.target.value)} placeholder="e.g. 2026" className="text-xs" />
            </div>
          )}
          <div className="space-y-1">
            <Label className="text-xs font-bold">Category</Label>
            <Input value={category} onChange={(e) => setCategory(e.target.value)} placeholder={kind === 'faqs' ? 'Admissions / Fees / General' : 'Academic / Sports'} className="text-xs" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-bold">{kind === 'faqs' ? 'Question (English) *' : 'Title (English) *'}</Label>
            <Input value={primaryEn} onChange={(e) => setPrimaryEn(e.target.value)} className="text-xs" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-bold">{kind === 'faqs' ? 'Question (ਪੰਜਾਬੀ)' : 'Title (ਪੰਜਾਬੀ)'}</Label>
            <Input value={primaryPa} onChange={(e) => setPrimaryPa(e.target.value)} className="text-xs" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-bold">{kind === 'faqs' ? 'Answer (English) *' : 'Description (English)'}</Label>
            <Textarea rows={2} value={secondaryEn} onChange={(e) => setSecondaryEn(e.target.value)} className="text-xs" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-bold">{kind === 'faqs' ? 'Answer (ਪੰਜਾਬੀ)' : 'Description (ਪੰਜਾਬੀ)'}</Label>
            <Textarea rows={2} value={secondaryPa} onChange={(e) => setSecondaryPa(e.target.value)} className="text-xs" />
          </div>
        </div>

        <Button size="sm" disabled={saving} onClick={() => void handleAdd()} className="gap-1.5 text-xs bg-[#0056a3] hover:bg-[#004482] text-white">
          <Plus className="w-3.5 h-3.5" /> {saving ? 'Publishing…' : 'Submit & Publish'}
        </Button>

        <div className="space-y-2 max-h-64 overflow-y-auto">
          {list.length === 0 ? (
            <p className="text-xs text-muted-foreground">No items published yet.</p>
          ) : (
            list.map((item) => (
              <div key={item.id} className="rounded-xl border p-2.5 text-xs flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.year && <Badge variant="outline" className="text-[10px] font-mono">{item.year}</Badge>}
                    {item.category && <Badge variant="secondary" className="text-[10px]">{item.category}</Badge>}
                    <span className="font-bold">{item.questionEn || item.titleEn}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground line-clamp-2">{item.answerEn || item.descriptionEn}</p>
                </div>
                <Button size="icon" variant="ghost" className="h-7 w-7 text-rose-600 shrink-0" onClick={() => void handleDelete(kind, item.id)}>
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            ))
          )}
        </div>
      </CardContent>
    </Card>
  );
}
