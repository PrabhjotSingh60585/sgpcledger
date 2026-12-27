'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Loader2, Save, ShieldAlert } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface EmergencyControlsState {
  maintenanceMode: boolean;
  enquiriesPaused: boolean;
  maintenanceMessageEn: string;
  maintenanceMessagePa: string;
  updatedAt: string | null;
  updatedByEmail: string | null;
}

interface Props {
  schoolSlug?: string;
  getAuthToken: () => Promise<string | null>;
}

export function EmergencyControlsPanel({ schoolSlug = 'baba-ajapal-singh', getAuthToken }: Props) {
  const { toast } = useToast();
  const [canEdit, setCanEdit] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [state, setState] = React.useState<EmergencyControlsState>({
    maintenanceMode: false,
    enquiriesPaused: false,
    maintenanceMessageEn: '',
    maintenanceMessagePa: '',
    updatedAt: null,
    updatedByEmail: null,
  });

  React.useEffect(() => {
    let active = true;
    (async () => {
      try {
        const token = await getAuthToken();
        if (!token || !active) return;
        const res = await fetch(
          `/api/website-cms/emergency-controls?school=${encodeURIComponent(schoolSlug)}`,
          { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }
        );
        const data = await res.json();
        if (!active || !res.ok || !data?.success) return;
        setCanEdit(Boolean(data.canEdit));
        if (data.controls) setState(data.controls);
      } catch {
        // non-blocking load
      }
    })();
    return () => { active = false; };
  }, [getAuthToken, schoolSlug]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const token = await getAuthToken();
      if (!token) throw new Error('Please sign in again.');
      const res = await fetch('/api/website-cms/emergency-controls', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ schoolSlug, ...state }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || 'Failed to save');
      setState(data.controls);
      toast({ title: 'Emergency Controls Updated', description: 'Logged to website_audit_logs.' });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Update Failed',
        description: err instanceof Error ? err.message : 'Unable to save emergency controls.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className={`rounded-2xl ${state.maintenanceMode || state.enquiriesPaused ? 'border-rose-400 bg-rose-50/40' : 'border-amber-200/80'}`}>
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-600" />
            Emergency Website Controls
            {state.maintenanceMode && <Badge variant="destructive" className="text-[10px]">Maintenance ON</Badge>}
            {state.enquiriesPaused && <Badge className="bg-amber-100 text-amber-900 border-none text-[10px]">Enquiries Paused</Badge>}
          </CardTitle>
          <CardDescription className="text-xs">
            Central admin kill-switches logged to <code>website_audit_logs</code>. Pausing enquiries immediately returns HTTP 503 on the public form.
          </CardDescription>
        </div>
        {canEdit && (
          <Button size="sm" variant={state.maintenanceMode ? 'destructive' : 'default'} onClick={handleSave} disabled={saving}>
            {saving ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Save className="w-3.5 h-3.5 mr-1" />}
            Save Controls
          </Button>
        )}
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2">
        <div className="flex items-center justify-between rounded-xl border bg-background p-3">
          <div>
            <Label className="text-xs font-bold">Maintenance Mode</Label>
            <p className="text-[11px] text-muted-foreground">Signal public website maintenance banner.</p>
          </div>
          <Switch
            checked={state.maintenanceMode}
            disabled={!canEdit}
            onCheckedChange={(checked) => setState((prev) => ({ ...prev, maintenanceMode: checked }))}
          />
        </div>
        <div className="flex items-center justify-between rounded-xl border bg-background p-3">
          <div>
            <Label className="text-xs font-bold">Pause Public Enquiries</Label>
            <p className="text-[11px] text-muted-foreground">Temporarily block online admission submissions.</p>
          </div>
          <Switch
            checked={state.enquiriesPaused}
            disabled={!canEdit}
            onCheckedChange={(checked) => setState((prev) => ({ ...prev, enquiriesPaused: checked }))}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs font-bold">Notice Message (English)</Label>
          <Input
            placeholder="e.g. Admissions are temporarily paused for scheduled maintenance."
            value={state.maintenanceMessageEn}
            disabled={!canEdit}
            onChange={(e) => setState((prev) => ({ ...prev, maintenanceMessageEn: e.target.value }))}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs font-bold">Notice Message (ਪੰਜਾਬੀ)</Label>
          <Input
            placeholder="ਉਦਾਹਰਨ: ਤਕਨੀਕੀ ਰੱਖ-ਰਖਾਅ ਲਈ ਦਾਖਲਾ ਪੁੱਛਗਿੱਛ ਆਰਜ਼ੀ ਤੌਰ ਤੇ ਬੰਦ ਹੈ।"
            value={state.maintenanceMessagePa}
            disabled={!canEdit}
            onChange={(e) => setState((prev) => ({ ...prev, maintenanceMessagePa: e.target.value }))}
          />
        </div>
        {state.updatedAt && (
          <p className="sm:col-span-2 text-[11px] text-muted-foreground">
            Last updated: {new Date(state.updatedAt).toLocaleString('en-IN')} {state.updatedByEmail ? `by ${state.updatedByEmail}` : ''}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
