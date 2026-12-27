'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Loader2, Plus, RefreshCw, Save, Trash2, Users } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import {
  computeClassAvailability,
  type AdmissionAvailabilityStatus,
  type ClassSeatConfig,
} from '@/lib/school-admissions-intelligence';

const DEFAULT_CLASS_TEMPLATES: Array<{ classCode: string; className: string }> = [
  { classCode: 'nursery', className: 'Nursery' },
  { classCode: 'lkg', className: 'LKG' },
  { classCode: 'ukg', className: 'UKG' },
  { classCode: 'class-1', className: 'I' },
  { classCode: 'class-2', className: 'II' },
  { classCode: 'class-3', className: 'III' },
  { classCode: 'class-4', className: 'IV' },
  { classCode: 'class-5', className: 'V' },
  { classCode: 'class-6', className: 'VI' },
  { classCode: 'class-7', className: 'VII' },
  { classCode: 'class-8', className: 'VIII' },
];

const STATUS_BADGE: Record<AdmissionAvailabilityStatus, string> = {
  opening_soon: 'bg-slate-100 text-slate-700',
  open: 'bg-emerald-100 text-emerald-800',
  few_left: 'bg-amber-100 text-amber-800',
  waiting_list: 'bg-indigo-100 text-indigo-800',
  closed: 'bg-rose-100 text-rose-800',
};

interface Props {
  schoolSlug?: string;
  getAuthToken: () => Promise<string | null>;
}

export function AdmissionIntelligencePanel({ schoolSlug = 'baba-ajapal-singh', getAuthToken }: Props) {
  const { toast } = useToast();
  const [session, setSession] = React.useState('2027-28');
  const [classes, setClasses] = React.useState<ClassSeatConfig[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [updatedAt, setUpdatedAt] = React.useState<string | null>(null);

  const loadConfig = React.useCallback(async () => {
    setLoading(true);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch(
        `/api/website-cms/admissions-intelligence?school=${encodeURIComponent(schoolSlug)}&session=${encodeURIComponent(session)}`,
        { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }
      );
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || 'Failed to load seat config');
      setClasses(Array.isArray(data.classes) ? data.classes : []);
      setUpdatedAt(data.updatedAt || null);
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Admission Intelligence Load Failed',
        description: err instanceof Error ? err.message : 'Unable to fetch seat configuration.',
      });
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, schoolSlug, session, toast]);

  React.useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const token = await getAuthToken();
      if (!token) throw new Error('Please sign in again.');
      const res = await fetch('/api/website-cms/admissions-intelligence', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ schoolSlug, session, classes }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || 'Failed to save');
      setUpdatedAt(data.updatedAt || new Date().toISOString());
      toast({ title: 'Seat Configuration Saved', description: `Saved ${data.count} class rows for session ${session}.` });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: err instanceof Error ? err.message : 'Unable to save seat configuration.',
      });
    } finally {
      setSaving(false);
    }
  };

  const loadDefaultClasses = () => {
    setClasses(
      DEFAULT_CLASS_TEMPLATES.map((tpl) => ({
        classCode: tpl.classCode,
        className: tpl.className,
        sanctionedSeats: 0,
        reservedSeats: 0,
        admittedCount: 0,
        waitingListEnabled: false,
        displayMode: 'status_only',
        manualOverrideStatus: null,
        openingDate: null,
        closingDate: null,
      }))
    );
  };

  const updateRow = (idx: number, patch: Partial<ClassSeatConfig>) => {
    setClasses((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };

  const addRow = () => {
    setClasses((prev) => [
      ...prev,
      {
        classCode: `class-${prev.length + 1}`,
        className: `Class ${prev.length + 1}`,
        sanctionedSeats: 0,
        reservedSeats: 0,
        admittedCount: 0,
        waitingListEnabled: false,
        displayMode: 'status_only',
        manualOverrideStatus: null,
      },
    ]);
  };

  const removeRow = (idx: number) => {
    setClasses((prev) => prev.filter((_, i) => i !== idx));
  };

  return (
    <Card className="rounded-2xl border-amber-200/80">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <Users className="w-4 h-4 text-amber-600" />
            Admission Intelligence &amp; Class-Wise Seat Control
          </CardTitle>
          <CardDescription>
            Configure sanctioned capacity, reserved seats, waiting-list mode, and exact-count vs status-label visibility. No fake seats are invented.
          </CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            className="h-9 rounded-lg border bg-background px-3 text-xs font-bold"
            value={session}
            onChange={(e) => setSession(e.target.value)}
            aria-label="Academic session"
          >
            <option value="2027-28">Session 2027–28</option>
            <option value="2026-27">Session 2026–27</option>
          </select>
          <Button variant="outline" size="sm" onClick={loadConfig} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button size="sm" onClick={handleSave} disabled={saving}>
            {saving ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Save className="w-3.5 h-3.5 mr-1" />}
            Save Seats
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            {updatedAt ? `Last saved: ${new Date(updatedAt).toLocaleString('en-IN')}` : 'Not configured yet for this session.'}
          </span>
          <div className="flex gap-2">
            {classes.length === 0 && (
              <Button variant="outline" size="sm" onClick={loadDefaultClasses}>
                Load Nursery–VIII Rows
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={addRow}>
              <Plus className="w-3.5 h-3.5 mr-1" /> Add Class Row
            </Button>
          </div>
        </div>

        {classes.length === 0 ? (
          <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            No class seat configuration saved for <strong>{session}</strong>. Click <strong>Load Nursery–VIII Rows</strong> to begin.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse min-w-[820px]">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2 pr-2">Class</th>
                  <th className="py-2 px-2">Sanctioned</th>
                  <th className="py-2 px-2">Reserved</th>
                  <th className="py-2 px-2">Admitted (ERP)</th>
                  <th className="py-2 px-2">Display Mode</th>
                  <th className="py-2 px-2">Waitlist</th>
                  <th className="py-2 px-2">Manual Override</th>
                  <th className="py-2 px-2">Public Preview</th>
                  <th className="py-2 pl-2"></th>
                </tr>
              </thead>
              <tbody>
                {classes.map((row, idx) => {
                  const preview = computeClassAvailability(row);
                  return (
                    <tr key={`${row.classCode}-${idx}`} className="border-b last:border-0">
                      <td className="py-2 pr-2">
                        <Input
                          className="h-8 w-24 text-xs font-semibold"
                          value={row.className}
                          onChange={(e) => updateRow(idx, { className: e.target.value })}
                          aria-label={`Class name ${idx + 1}`}
                        />
                      </td>
                      <td className="py-2 px-2">
                        <Input
                          type="number"
                          min={0}
                          className="h-8 w-20 text-xs"
                          value={row.sanctionedSeats}
                          onChange={(e) => updateRow(idx, { sanctionedSeats: Number(e.target.value) || 0 })}
                        />
                      </td>
                      <td className="py-2 px-2">
                        <Input
                          type="number"
                          min={0}
                          className="h-8 w-20 text-xs"
                          value={row.reservedSeats}
                          onChange={(e) => updateRow(idx, { reservedSeats: Number(e.target.value) || 0 })}
                        />
                      </td>
                      <td className="py-2 px-2 font-mono font-bold text-slate-700">
                        {row.admittedCount}
                      </td>
                      <td className="py-2 px-2">
                        <select
                          className="h-8 rounded-md border bg-background px-2 text-xs"
                          value={row.displayMode}
                          onChange={(e) => updateRow(idx, { displayMode: e.target.value === 'exact_count' ? 'exact_count' : 'status_only' })}
                        >
                          <option value="status_only">Status Label Only</option>
                          <option value="exact_count">Exact Seats Left</option>
                        </select>
                      </td>
                      <td className="py-2 px-2">
                        <div className="flex items-center gap-1.5">
                          <Switch
                            checked={row.waitingListEnabled}
                            onCheckedChange={(checked) => updateRow(idx, { waitingListEnabled: checked })}
                          />
                          <Label className="text-[11px]">{row.waitingListEnabled ? 'On' : 'Off'}</Label>
                        </div>
                      </td>
                      <td className="py-2 px-2">
                        <select
                          className="h-8 rounded-md border bg-background px-2 text-xs"
                          value={row.manualOverrideStatus || ''}
                          onChange={(e) =>
                            updateRow(idx, {
                              manualOverrideStatus: (e.target.value || null) as AdmissionAvailabilityStatus | null,
                            })
                          }
                        >
                          <option value="">Auto</option>
                          <option value="opening_soon">Opening Soon</option>
                          <option value="open">Open</option>
                          <option value="few_left">Few Left</option>
                          <option value="waiting_list">Waiting List</option>
                          <option value="closed">Closed</option>
                        </select>
                      </td>
                      <td className="py-2 px-2">
                        <Badge className={`text-[10px] font-bold border-none ${STATUS_BADGE[preview.status]}`}>
                          {preview.publicLabel}
                        </Badge>
                      </td>
                      <td className="py-2 pl-2">
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-rose-600" onClick={() => removeRow(idx)}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
