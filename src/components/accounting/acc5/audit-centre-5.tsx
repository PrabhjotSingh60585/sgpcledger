'use client';

import * as React from 'react';
import { getAuth } from 'firebase/auth';
import { AlertCircle, CheckCircle2, FileWarning, Plus, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { AUDIT_SECTIONS_5 } from '@/lib/accounting/accounting-relationship-matrix';
import { useData } from '@/context/data-context';

export function AuditCentre5Panel() {
  const { currentBranchId, currentUserRole } = useData() as any;
  const branchId = currentBranchId || 'main_branch';
  const role = String(currentUserRole || '').toLowerCase();
  const canAuditAct = !['developer', 'superadmin', 'student'].includes(role);

  const [selectedSection, setSelectedSection] = React.useState<string>('transaction');
  const [observations, setObservations] = React.useState<any[]>([]);
  const [auditLogs, setAuditLogs] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [notice, setNotice] = React.useState('');

  const [form, setForm] = React.useState({
    title: '',
    recordRef: '',
    severity: 'Medium',
    detail: '',
  });

  const loadAuditData = React.useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const user = getAuth().currentUser;
      if (!user) return;
      const token = await user.getIdToken();
      const res = await fetch(`/api/accounting/audit?branchId=${encodeURIComponent(branchId)}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Unable to load audit data.');
      setObservations(json.observations || []);
      setAuditLogs(json.auditLogs || []);
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : String(err)) || 'Audit fetch failed.');
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  React.useEffect(() => {
    void loadAuditData();
  }, [loadAuditData]);

  const handleRaiseObjection = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const user = getAuth().currentUser;
      if (!user) throw new Error('Sign in required.');
      const token = await user.getIdToken();
      const res = await fetch('/api/accounting/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          action: 'raise_observation',
          branchId,
          section: selectedSection,
          ...form,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Unable to raise objection.');
      setForm({ title: '', recordRef: '', severity: 'Medium', detail: '' });
      setNotice('Audit objection recorded server-side.');
      await loadAuditData();
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : String(err)) || 'Failed to raise objection.');
    }
  };

  const handleObsAction = async (
    observationId: string,
    action: 'request_evidence' | 'assign_correction' | 'close_verified'
  ) => {
    setError('');
    setNotice('');
    try {
      const user = getAuth().currentUser;
      if (!user) return;
      const token = await user.getIdToken();
      const res = await fetch('/api/accounting/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action, observationId, branchId }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Audit update failed.');
      setNotice(`Observation updated: ${json.status}`);
      await loadAuditData();
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : String(err)) || 'Unable to update observation.');
    }
  };

  return (
    <div className="space-y-5">
      {error && (
        <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-800">
          <AlertCircle className="mr-1.5 inline h-4 w-4" />
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-800">
          <CheckCircle2 className="mr-1.5 inline h-4 w-4" />
          {notice}
        </div>
      )}

      {/* 12 Institutional Audit Sections */}
      <div className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {AUDIT_SECTIONS_5.map((sec) => {
          const count = observations.filter((o) => o.section === sec.id && o.status !== 'closed_verified').length;
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => setSelectedSection(sec.id)}
              className={`rounded-xl border p-3 text-left text-xs transition ${
                selectedSection === sec.id ? 'border-[#102D50] bg-[#102D50] text-white' : 'bg-card hover:bg-muted'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-bold">{sec.title}</span>
                {count > 0 && <Badge variant="destructive">{count}</Badge>}
              </div>
              <p className={`mt-1 line-clamp-2 text-[10px] ${selectedSection === sec.id ? 'text-slate-200' : 'text-muted-foreground'}`}>
                {sec.scope}
              </p>
            </button>
          );
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_1.4fr]">
        <Card className="rounded-2xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileWarning className="h-4 w-4 text-amber-600" /> Raise Audit Objection / Observation
            </CardTitle>
            <CardDescription>
              Server-persisted audit trail. Posted entries require authorized reversals, never direct deletion.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleRaiseObjection} className="space-y-2.5 text-xs">
              <Input
                required
                placeholder="Observation title (e.g. Missing UTR for Bill #402)"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
              <div className="grid grid-cols-2 gap-2">
                <Input
                  placeholder="Voucher / Bill Ref"
                  value={form.recordRef}
                  onChange={(e) => setForm({ ...form, recordRef: e.target.value })}
                />
                <select
                  className="rounded-lg border bg-background p-2 text-xs"
                  value={form.severity}
                  onChange={(e) => setForm({ ...form, severity: e.target.value })}
                >
                  <option>Low</option>
                  <option>Medium</option>
                  <option>High</option>
                  <option>Critical</option>
                </select>
              </div>
              <textarea
                required
                className="min-h-20 w-full rounded-lg border bg-background p-2 text-xs"
                placeholder="Describe audit finding & required corrective action…"
                value={form.detail}
                onChange={(e) => setForm({ ...form, detail: e.target.value })}
              />
              <Button type="submit" disabled={!canAuditAct || loading} className="w-full">
                <Plus className="mr-1.5 h-3.5 w-3.5" /> Raise Objection ({selectedSection})
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="rounded-2xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4 text-[#102D50]" /> Audit Observations &amp; Server Trail ({observations.length})
            </CardTitle>
            <CardDescription>
              Section: <b className="capitalize">{selectedSection}</b> · Recent server audit logs: {auditLogs.length}
            </CardDescription>
          </CardHeader>
          <CardContent className="max-h-[420px] space-y-2.5 overflow-y-auto text-xs">
            {observations
              .filter((o) => o.section === selectedSection)
              .map((obs) => (
                <div key={obs.id} className="rounded-xl border p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-sm">{obs.title}</span>
                    <div className="flex gap-1.5">
                      <Badge variant={obs.severity === 'Critical' || obs.severity === 'High' ? 'destructive' : 'secondary'}>
                        {obs.severity}
                      </Badge>
                      <Badge variant="outline">{obs.status}</Badge>
                    </div>
                  </div>
                  <p className="text-muted-foreground">{obs.detail}</p>
                  {canAuditAct && obs.status !== 'closed_verified' && (
                    <div className="flex flex-wrap gap-1.5">
                      <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => void handleObsAction(obs.id, 'request_evidence')}>
                        Request Evidence
                      </Button>
                      <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => void handleObsAction(obs.id, 'assign_correction')}>
                        Assign Correction
                      </Button>
                      <Button size="sm" className="h-7 text-[11px]" onClick={() => void handleObsAction(obs.id, 'close_verified')}>
                        Close Verified
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            {!observations.some((o) => o.section === selectedSection) && (
              <p className="py-6 text-center text-muted-foreground">No open observations in this audit section.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
