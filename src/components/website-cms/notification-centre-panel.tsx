'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Bell, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

type Channel = 'email' | 'whatsapp' | 'sms' | 'web_notice';

interface TemplateItem {
  id: string;
  name: string;
  channel: Channel;
  category: string;
  subjectEn: string;
  bodyEn: string;
  bodyPa: string;
  requiresConsent: boolean;
  active: boolean;
}

interface DeliveryLog {
  id: string;
  templateName: string;
  channel: Channel;
  recipientCount: number;
  status: string;
  sentAt: string;
}

interface Props {
  schoolSlug?: string;
  getAuthToken: () => Promise<string | null>;
}

export function NotificationCentrePanel({ schoolSlug = 'baba-ajapal-singh', getAuthToken }: Props) {
  const { toast } = useToast();
  const [templates, setTemplates] = React.useState<TemplateItem[]>([]);
  const [logs, setLogs] = React.useState<DeliveryLog[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const [name, setName] = React.useState('');
  const [channel, setChannel] = React.useState<Channel>('email');
  const [category, setCategory] = React.useState<'transactional' | 'promotional'>('transactional');
  const [subjectEn, setSubjectEn] = React.useState('');
  const [bodyEn, setBodyEn] = React.useState('');
  const [bodyPa, setBodyPa] = React.useState('');

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch(
        `/api/website-cms/notifications?school=${encodeURIComponent(schoolSlug)}`,
        { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }
      );
      const data = await res.json();
      if (res.ok && data?.success) {
        setTemplates(Array.isArray(data.templates) ? data.templates : []);
        setLogs(Array.isArray(data.logs) ? data.logs : []);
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

  const handleSave = async () => {
    if (!name.trim() || !bodyEn.trim()) {
      toast({ variant: 'destructive', title: 'Missing fields', description: 'Template name and English message body are required.' });
      return;
    }
    setSaving(true);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch('/api/website-cms/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          schoolSlug,
          name: name.trim(),
          channel,
          category,
          subjectEn: subjectEn.trim(),
          bodyEn: bodyEn.trim(),
          bodyPa: bodyPa.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || `HTTP ${res.status}`);
      toast({ title: 'Template saved', description: name.trim() });
      setName('');
      setSubjectEn('');
      setBodyEn('');
      setBodyPa('');
      await load();
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Save failed',
        description: err instanceof Error ? err.message : 'Unable to save template.',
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
        `/api/website-cms/notifications?school=${encodeURIComponent(schoolSlug)}&id=${encodeURIComponent(id)}`,
        { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || `HTTP ${res.status}`);
      toast({ title: 'Template deleted' });
      await load();
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Unable to delete template.',
      });
    }
  };

  return (
    <div className="space-y-4">
      <Card className="rounded-2xl">
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#0056a3]" />
              Parent Communication &amp; Notification Templates (EN / ਪੰਜਾਬੀ)
            </CardTitle>
            <CardDescription className="text-xs">
              Reusable templates for email, authorised WhatsApp, SMS, and web notices. Promotional templates strictly enforce consent flags.
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label className="text-xs font-bold">Template Name *</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Admission Enquiry Ack" className="text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Channel</Label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as Channel)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm"
              >
                <option value="email">Email</option>
                <option value="whatsapp">WhatsApp (Authorised)</option>
                <option value="sms">SMS Gateway</option>
                <option value="web_notice">Web Notice</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Category</Label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as 'transactional' | 'promotional')}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm"
              >
                <option value="transactional">Transactional (Enquiry/Status)</option>
                <option value="promotional">Promotional (Consent Required)</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs font-bold">Subject (Email / Web Notice)</Label>
            <Input value={subjectEn} onChange={(e) => setSubjectEn(e.target.value)} placeholder="Thank you for your enquiry" className="text-xs" />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-xs font-bold">Message Body (English) *</Label>
              <Textarea rows={3} value={bodyEn} onChange={(e) => setBodyEn(e.target.value)} placeholder="We have received your enquiry..." className="text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Message Body (ਪੰਜਾਬੀ)</Label>
              <Textarea rows={3} value={bodyPa} onChange={(e) => setBodyPa(e.target.value)} placeholder="ਸਾਨੂੰ ਤੁਹਾਡੀ ਪੁੱਛਗਿੱਛ ਪ੍ਰਾਪਤ ਹੋ ਗਈ ਹੈ..." className="text-xs" />
            </div>
          </div>

          <Button size="sm" disabled={saving} onClick={() => void handleSave()} className="gap-1.5 text-xs bg-[#0056a3] hover:bg-[#004482] text-white">
            <Plus className="w-3.5 h-3.5" /> {saving ? 'Saving…' : 'Save Template'}
          </Button>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="rounded-2xl">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Saved Templates ({templates.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 max-h-64 overflow-y-auto">
            {templates.length === 0 ? (
              <p className="text-xs text-muted-foreground">No notification templates saved yet.</p>
            ) : (
              templates.map((t) => (
                <div key={t.id} className="rounded-xl border p-2.5 text-xs flex items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold">{t.name}</span>
                      <Badge variant="outline" className="text-[10px] uppercase">{t.channel}</Badge>
                      {t.requiresConsent && (
                        <Badge className="text-[10px] bg-amber-100 text-amber-900 border border-amber-300">Consent Req</Badge>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground line-clamp-2">{t.bodyEn}</p>
                  </div>
                  <Button size="icon" variant="ghost" className="h-7 w-7 text-rose-600 shrink-0" onClick={() => void handleDelete(t.id)}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Recent Delivery Records ({logs.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 max-h-64 overflow-y-auto">
            {logs.length === 0 ? (
              <p className="text-xs text-muted-foreground">No external deliveries logged yet (connect Email/WhatsApp/SMS gateways to enable sending).</p>
            ) : (
              logs.map((l) => (
                <div key={l.id} className="rounded-xl border p-2.5 text-xs flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold">{l.templateName}</div>
                    <div className="text-[10px] text-muted-foreground uppercase">{l.channel} · {l.recipientCount} recipient(s)</div>
                  </div>
                  <Badge variant="outline" className="text-[10px]">{l.status}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
