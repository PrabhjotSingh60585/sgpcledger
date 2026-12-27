'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Bus, Copy, IndianRupee, Plus, RefreshCw, Send, Trash2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface ClassFeeRow {
  className: string;
  admissionFee: number;
  tuitionMonthly: number;
  annualCharges: number;
  otherCharges: number;
  note?: string;
}

interface TransportRow {
  routeName: string;
  area: string;
  stops: string;
  monthlyFare: number;
  oneWayFare: number;
}

interface Props {
  schoolSlug?: string;
  getAuthToken: (forceRefresh?: boolean) => Promise<string | null>;
}

const DEFAULT_CLASSES = ['Nursery', 'LKG', 'UKG', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

export function NextSessionRatesPanel({ schoolSlug = 'baba-ajapal-singh', getAuthToken }: Props) {
  const { toast } = useToast();
  const [session, setSession] = React.useState('2027-28');
  const [loading, setLoading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [published, setPublished] = React.useState(false);
  const [classFees, setClassFees] = React.useState<ClassFeeRow[]>([]);
  const [transportRoutes, setTransportRoutes] = React.useState<TransportRow[]>([]);
  const [currentFees, setCurrentFees] = React.useState<ClassFeeRow[]>([]);
  const [currentRoutes, setCurrentRoutes] = React.useState<TransportRow[]>([]);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      let token = await getAuthToken(false);
      if (!token) token = await getAuthToken(true);
      if (!token) return;
      const url = `/api/website-cms/next-session-rates?school=${encodeURIComponent(schoolSlug)}&session=${encodeURIComponent(session)}`;
      let res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
      if (res.status === 401) {
        const refreshed = await getAuthToken(true);
        if (refreshed) {
          res = await fetch(url, { headers: { Authorization: `Bearer ${refreshed}` }, cache: 'no-store' });
        }
      }
      const data = await res.json();
      if (res.ok && data?.success) {
        setPublished(data.published === true);
        setClassFees(Array.isArray(data.classFees) ? data.classFees : []);
        setTransportRoutes(Array.isArray(data.transportRoutes) ? data.transportRoutes : []);
        setCurrentFees(Array.isArray(data.currentFeeStructures) ? data.currentFeeStructures : []);
        setCurrentRoutes(Array.isArray(data.currentTransportRoutes) ? data.currentTransportRoutes : []);
      }
    } catch {
      // non-blocking
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, schoolSlug, session]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (publishNow: boolean) => {
    setSaving(true);
    try {
      const token = (await getAuthToken(false)) || (await getAuthToken(true));
      if (!token) throw new Error('Please sign in again.');
      const res = await fetch('/api/website-cms/next-session-rates', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          schoolSlug,
          session,
          published: publishNow,
          classFees,
          transportRoutes,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || `HTTP ${res.status}`);
      setPublished(publishNow);
      toast({
        title: publishNow ? `Published ${session} Rates Live` : `Saved ${session} Draft`,
        description: `${classFees.length} class fee row(s), ${transportRoutes.length} transport route(s).`,
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: err instanceof Error ? err.message : 'Unable to save next-session rates.',
      });
    } finally {
      setSaving(false);
    }
  };

  const copyFromCurrent = () => {
    if (currentFees.length > 0) {
      setClassFees(currentFees.map((f) => ({ ...f })));
    } else if (classFees.length === 0) {
      setClassFees(DEFAULT_CLASSES.map((c) => ({ className: c, admissionFee: 0, tuitionMonthly: 0, annualCharges: 0, otherCharges: 0 })));
    }
    if (currentRoutes.length > 0) {
      setTransportRoutes(currentRoutes.map((r) => ({ ...r })));
    }
    toast({ title: 'Loaded into editor', description: 'Review & edit amounts for the next session before publishing.' });
  };

  return (
    <Card className="rounded-2xl border-sky-200 dark:border-sky-900">
      <CardHeader className="space-y-2 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <IndianRupee className="w-4 h-4 text-[#0056a3]" />
              Next-Session Fee Structure &amp; Transport Rates
              <Badge className={published ? 'bg-emerald-100 text-emerald-900 border border-emerald-300 text-[10px]' : 'bg-slate-200 text-slate-900 text-[10px]'}>
                {published ? `Published (${session})` : 'Draft'}
              </Badge>
            </CardTitle>
            <CardDescription className="text-xs">
              Current session rates are fetched read-only from ERP structure. Add or edit upcoming session fees &amp; transport routes here for website publication.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Label className="text-xs font-bold">Session:</Label>
            <Input value={session} onChange={(e) => setSession(e.target.value)} className="h-8 w-24 text-xs font-mono" />
            <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading} className="h-8 text-xs gap-1">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </Button>
            <Button variant="outline" size="sm" onClick={copyFromCurrent} className="h-8 text-xs gap-1">
              <Copy className="w-3.5 h-3.5" /> Copy Current
            </Button>
            <Button size="sm" variant="outline" disabled={saving} onClick={() => void handleSave(false)} className="h-8 text-xs">
              Save Draft
            </Button>
            <Button size="sm" disabled={saving} onClick={() => void handleSave(true)} className="h-8 text-xs gap-1 bg-[#0056a3] hover:bg-[#004482] text-white font-bold">
              <Send className="w-3.5 h-3.5" /> {saving ? 'Publishing…' : 'Submit & Publish'}
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Current ERP Structure Snapshot (Read-Only) */}
        <div className="rounded-xl border bg-muted/30 p-3 text-xs space-y-1">
          <div className="font-bold">Current Session (Read-Only from ERP Structure)</div>
          <div className="text-muted-foreground">
            {currentFees.length} fee structure record(s) · {currentRoutes.length} transport route(s) found in SGPC Ledger.
          </div>
        </div>

        {/* Next-Session Class Fees */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold">Class-wise Fee Details for {session}</div>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-[11px] gap-1"
              onClick={() => setClassFees((p) => [...p, { className: '', admissionFee: 0, tuitionMonthly: 0, annualCharges: 0, otherCharges: 0, note: '' }])}
            >
              <Plus className="w-3 h-3" /> Add Class
            </Button>
          </div>
          {classFees.length === 0 ? (
            <p className="text-xs text-muted-foreground">No {session} class fee rows added yet. Click <strong>Add Class</strong> or <strong>Copy Current</strong>.</p>
          ) : (
            <div className="space-y-2">
              {classFees.map((row, idx) => (
                <div key={idx} className="grid grid-cols-2 sm:grid-cols-6 gap-2 rounded-xl border p-2.5 text-xs items-end">
                  <div className="space-y-1">
                    <Label className="text-[10px]">Class</Label>
                    <Input value={row.className} onChange={(e) => setClassFees((p) => p.map((r, i) => (i === idx ? { ...r, className: e.target.value } : r)))} placeholder="Nursery / VIII" className="h-8 text-xs" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px]">Admission (₹)</Label>
                    <Input type="number" value={row.admissionFee} onChange={(e) => setClassFees((p) => p.map((r, i) => (i === idx ? { ...r, admissionFee: Number(e.target.value) || 0 } : r)))} className="h-8 text-xs" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px]">Tuition / Mo (₹)</Label>
                    <Input type="number" value={row.tuitionMonthly} onChange={(e) => setClassFees((p) => p.map((r, i) => (i === idx ? { ...r, tuitionMonthly: Number(e.target.value) || 0 } : r)))} className="h-8 text-xs" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px]">Annual (₹)</Label>
                    <Input type="number" value={row.annualCharges} onChange={(e) => setClassFees((p) => p.map((r, i) => (i === idx ? { ...r, annualCharges: Number(e.target.value) || 0 } : r)))} className="h-8 text-xs" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px]">Other (₹)</Label>
                    <Input type="number" value={row.otherCharges} onChange={(e) => setClassFees((p) => p.map((r, i) => (i === idx ? { ...r, otherCharges: Number(e.target.value) || 0 } : r)))} className="h-8 text-xs" />
                  </div>
                  <Button size="icon" variant="ghost" className="h-8 w-8 text-rose-600 justify-self-end" onClick={() => setClassFees((p) => p.filter((_, i) => i !== idx))}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Next-Session Transport Routes */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold flex items-center gap-1.5"><Bus className="w-3.5 h-3.5" /> Transport Routes &amp; Fares for {session}</div>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-[11px] gap-1"
              onClick={() => setTransportRoutes((p) => [...p, { routeName: '', area: '', stops: '', monthlyFare: 0, oneWayFare: 0 }])}
            >
              <Plus className="w-3 h-3" /> Add Route
            </Button>
          </div>
          {transportRoutes.length === 0 ? (
            <p className="text-xs text-muted-foreground">No {session} transport routes added yet.</p>
          ) : (
            <div className="space-y-2">
              {transportRoutes.map((row, idx) => (
                <div key={idx} className="grid grid-cols-2 sm:grid-cols-6 gap-2 rounded-xl border p-2.5 text-xs items-end">
                  <div className="space-y-1">
                    <Label className="text-[10px]">Route Name</Label>
                    <Input value={row.routeName} onChange={(e) => setTransportRoutes((p) => p.map((r, i) => (i === idx ? { ...r, routeName: e.target.value } : r)))} placeholder="Nabha City" className="h-8 text-xs" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px]">Area</Label>
                    <Input value={row.area} onChange={(e) => setTransportRoutes((p) => p.map((r, i) => (i === idx ? { ...r, area: e.target.value } : r)))} placeholder="Main Market" className="h-8 text-xs" />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-[10px]">Stops (comma-separated)</Label>
                    <Input value={row.stops} onChange={(e) => setTransportRoutes((p) => p.map((r, i) => (i === idx ? { ...r, stops: e.target.value } : r)))} placeholder="Stop A, Stop B" className="h-8 text-xs" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px]">Monthly (₹)</Label>
                    <Input type="number" value={row.monthlyFare} onChange={(e) => setTransportRoutes((p) => p.map((r, i) => (i === idx ? { ...r, monthlyFare: Number(e.target.value) || 0 } : r)))} className="h-8 text-xs" />
                  </div>
                  <Button size="icon" variant="ghost" className="h-8 w-8 text-rose-600 justify-self-end" onClick={() => setTransportRoutes((p) => p.filter((_, i) => i !== idx))}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
