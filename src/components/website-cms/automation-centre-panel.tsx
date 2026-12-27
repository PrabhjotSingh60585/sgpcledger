'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Zap, Plus, RefreshCw, Trash2, Play } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface AutomationRule {
  id: string;
  name: string;
  trigger: string;
  action: string;
  enabled: boolean;
  lastRunAt: string | null;
  lastStatus: string;
}

interface Props {
  schoolSlug?: string;
  getAuthToken: () => Promise<string | null>;
}

const TRIGGERS = [
  'New academic session',
  'Admission opening date',
  'Seats become unavailable',
  'Admission closing date',
  'Notice expiry',
  'Fee structure revised',
  'Broken link detected',
];

export function AutomationCentrePanel({ schoolSlug = 'baba-ajapal-singh', getAuthToken }: Props) {
  const { toast } = useToast();
  const [rules, setRules] = React.useState<AutomationRule[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const [name, setName] = React.useState('');
  const [trigger, setTrigger] = React.useState(TRIGGERS[0]);
  const [action, setAction] = React.useState('');

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch(
        `/api/website-cms/automations?school=${encodeURIComponent(schoolSlug)}`,
        { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }
      );
      const data = await res.json();
      if (res.ok && data?.success) setRules(Array.isArray(data.automations) ? data.automations : []);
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
    if (!name.trim() || !action.trim()) {
      toast({ variant: 'destructive', title: 'Missing fields', description: 'Rule name and action are required.' });
      return;
    }
    setSaving(true);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch('/api/website-cms/automations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ schoolSlug, name: name.trim(), trigger, action: action.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || `HTTP ${res.status}`);
      toast({ title: 'Automation rule saved' });
      setName('');
      setAction('');
      await load();
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Save failed',
        description: err instanceof Error ? err.message : 'Unable to save rule.',
      });
    } finally {
      setSaving(false);
    }
  };

  const patchRule = async (id: string, body: Record<string, unknown>) => {
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch('/api/website-cms/automations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ schoolSlug, id, ...body }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || `HTTP ${res.status}`);
      await load();
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Unable to update rule.',
      });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch(
        `/api/website-cms/automations?school=${encodeURIComponent(schoolSlug)}&id=${encodeURIComponent(id)}`,
        { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.ok) {
        toast({ title: 'Rule deleted' });
        await load();
      }
    } catch {
      // ignore
    }
  };

  return (
    <Card className="rounded-2xl">
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-600" />
            Website Automation Centre
          </CardTitle>
          <CardDescription className="text-xs">
            Configure trigger-to-action rules with enable/disable controls and manual override logging.
          </CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="space-y-1">
            <Label className="text-xs font-bold">Rule Name *</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Auto-close expired notice" className="text-xs" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-bold">Trigger</Label>
            <select
              value={trigger}
              onChange={(e) => setTrigger(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm"
            >
              {TRIGGERS.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label className="text-xs font-bold">Automated Action *</Label>
            <div className="flex gap-2">
              <Input value={action} onChange={(e) => setAction(e.target.value)} placeholder="Hide notice from active display & notify admin" className="text-xs" />
              <Button size="sm" disabled={saving} onClick={() => void handleAdd()} className="gap-1 text-xs shrink-0 bg-[#0056a3] hover:bg-[#004482] text-white">
                <Plus className="w-3.5 h-3.5" /> Add
              </Button>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          {rules.length === 0 ? (
            <p className="text-xs text-muted-foreground">No automation rules configured yet.</p>
          ) : (
            rules.map((r) => (
              <div key={r.id} className="rounded-xl border p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold">{r.name}</span>
                    <Badge variant="outline" className="text-[10px]">{r.trigger}</Badge>
                    <Badge variant="secondary" className="text-[10px]">{r.lastStatus}</Badge>
                  </div>
                  <div className="text-[11px] text-muted-foreground">Action: {r.action}</div>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" className="h-7 text-[11px] gap-1" onClick={() => void patchRule(r.id, { manualRun: true })}>
                    <Play className="w-3 h-3" /> Log Run
                  </Button>
                  <Switch checked={r.enabled} onCheckedChange={(checked) => void patchRule(r.id, { enabled: checked })} />
                  <Button size="icon" variant="ghost" className="h-7 w-7 text-rose-600" onClick={() => void handleDelete(r.id)}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </CardContent>
    </Card>
  );
}
