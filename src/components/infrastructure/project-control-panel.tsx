'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { doc, onSnapshot, collection, query, setDoc, where } from 'firebase/firestore';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { useNextgenCapabilities } from '@/hooks/use-nextgen-capabilities';
import { CapabilityOffCard } from '@/components/nextgen/capability-off-card';
import {
  projectControlAlerts,
  summariseProjectControl,
  validateProjectControl,
  type ProjectCertification,
  type ProjectControl,
  type ProjectMilestone,
  type ProjectVariation,
} from '@/lib/nextgen/project-control';
import type { InfrastructureRecord } from '@/lib/infrastructure-store';
import { AlertTriangle, HardHat, Loader2, Save } from 'lucide-react';

type MilestoneRow = { id: string; title: string; dueDate: string; status: 'Planned' | 'Met' };
type VariationRow = { id: string; title: string; amount: string; approved: boolean };
type CertificationRow = { id: string; date: string; amount: string; reference: string };

function todayIso(offsetDays = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

function rupee(value: number | null | undefined): string {
  return value === null || value === undefined ? 'Unavailable' : `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function ProjectControlPanel({
  records,
  canEdit,
  onChanged,
}: {
  records: InfrastructureRecord[];
  canEdit: boolean;
  onChanged: () => Promise<void> | void;
}) {
  const { currentBranchId, currentUser, currentUserProfile } = useData();
  const db = useFirestore();
  const { toast } = useToast();
  const { flags, loading: capabilityLoading, error } = useNextgenCapabilities();

  const [controls, setControls] = React.useState<Record<string, ProjectControl>>({});
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [active, setActive] = React.useState<InfrastructureRecord | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [errors, setErrors] = React.useState<string[]>([]);

  const [baselineCost, setBaselineCost] = React.useState('');
  const [baselineStart, setBaselineStart] = React.useState('');
  const [baselineEnd, setBaselineEnd] = React.useState('');
  const [capPercent, setCapPercent] = React.useState('10');
  const [ledgerActual, setLedgerActual] = React.useState('');
  const [milestones, setMilestones] = React.useState<MilestoneRow[]>([]);
  const [variations, setVariations] = React.useState<VariationRow[]>([]);
  const [certifications, setCertifications] = React.useState<CertificationRow[]>([]);

  React.useEffect(() => {
    if (!db || !currentBranchId) {
      setControls({});
      return;
    }
    const controlsQuery = query(collection(db, 'project_controls'), where('branchId', '==', currentBranchId));
    const unsubscribe = onSnapshot(
      controlsQuery,
      (snapshot) => {
        const map: Record<string, ProjectControl> = {};
        snapshot.docs.forEach((entry) => {
          const data = entry.data() as ProjectControl;
          map[data.projectRecordId || entry.id] = data;
        });
        setControls(map);
        setLoadError(null);
      },
      (error) => setLoadError(error.message)
    );
    return () => unsubscribe();
  }, [db, currentBranchId]);

  const activeControl = active ? controls[active.id] : null;
  const activeSummary = React.useMemo(() => summariseProjectControl(activeControl), [activeControl]);
  const activeAlerts = React.useMemo(() => projectControlAlerts(activeControl), [activeControl]);

  const openControl = (record: InfrastructureRecord) => {
    const control = controls[record.id];
    setActive(record);
    setBaselineCost(control?.baselineCost === null || control?.baselineCost === undefined ? '' : String(control.baselineCost));
    setBaselineStart(control?.baselineStart || '');
    setBaselineEnd(control?.baselineEnd || '');
    setCapPercent(String(control?.variationCapPercent ?? 10));
    setLedgerActual(control?.ledgerActual === null || control?.ledgerActual === undefined ? '' : String(control.ledgerActual));
    setMilestones((control?.milestones || []).map((milestone) => ({ ...milestone })));
    setVariations((control?.variations || []).map((variation) => ({ ...variation, amount: String(variation.amount) })));
    setCertifications((control?.certifications || []).map((certification) => ({ ...certification, amount: String(certification.amount), reference: certification.reference || '' })));
    setErrors([]);
  };

  const saveControl = async () => {
    if (!active || !db || !currentBranchId) return;
    const payload: ProjectControl = {
      projectRecordId: active.id,
      branchId: currentBranchId,
      baselineCost: baselineCost === '' ? null : Number(baselineCost),
      baselineStart: baselineStart || undefined,
      baselineEnd: baselineEnd || undefined,
      variationCapPercent: Number(capPercent),
      ledgerActual: ledgerActual === '' ? null : Number(ledgerActual),
      milestones: milestones
        .filter((milestone) => milestone.title.trim())
        .map<ProjectMilestone>((milestone) => ({ ...milestone, title: milestone.title.trim() })),
      variations: variations
        .filter((variation) => variation.title.trim())
        .map<ProjectVariation>((variation) => ({
          id: variation.id,
          title: variation.title.trim(),
          amount: Number(variation.amount || 0),
          approved: variation.approved,
        })),
      certifications: certifications
        .filter((certification) => certification.date)
        .map<ProjectCertification>((certification) => ({
          id: certification.id,
          date: certification.date,
          amount: Number(certification.amount || 0),
          reference: certification.reference.trim() || undefined,
        })),
    };
    const check = validateProjectControl(payload);
    if (!check.valid) {
      setErrors(check.errors);
      return;
    }
    setSaving(true);
    try {
      await setDoc(doc(db, 'project_controls', active.id), {
        ...payload,
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser?.uid || '',
        updatedByName: currentUserProfile?.displayName || '',
      });
      toast({ title: 'Project control saved', description: `${active.title}: baseline, variations and certifications updated.` });
      setActive(null);
      await onChanged();
    } catch (error) {
      setErrors([error instanceof Error ? error.message : 'The project control could not be saved.']);
    } finally {
      setSaving(false);
    }
  };

  if (capabilityLoading || flags.project !== true) {
    return (
      <CapabilityOffCard
        title="Project Control"
        capabilityId="project"
        loading={capabilityLoading}
        error={error}
      />
    );
  }

  return (
    <>
      <Card>
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base font-bold">
                <HardHat className="h-4 w-4 text-teal-700" /> Project control
              </CardTitle>
              <CardDescription className="text-xs">
                Construction projects from the register with baseline, approved variations, certified work and the Tally
                actual. The desk never posts money.
              </CardDescription>
            </div>
            <Badge variant="outline" className="border-amber-300 bg-amber-50 text-[10px] font-bold text-amber-900">
              Phase 5 · project off by default
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          {loadError && (
            <p className="mb-2 rounded-lg border border-rose-200 bg-rose-50 p-2 text-[11px] text-rose-800">
              Project control could not be loaded: {loadError}
            </p>
          )}
          {records.length === 0 ? (
            <p className="py-6 text-center text-[11px] text-muted-foreground">
              No construction record in this register. Add one in the Construction tab first.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-[10px] uppercase">Project</TableHead>
                    <TableHead className="text-[10px] uppercase">Baseline</TableHead>
                    <TableHead className="text-[10px] uppercase">Revised</TableHead>
                    <TableHead className="text-[10px] uppercase">Certified</TableHead>
                    <TableHead className="text-[10px] uppercase">Variations</TableHead>
                    <TableHead className="text-[10px] uppercase">Alerts</TableHead>
                    <TableHead className="text-right text-[10px] uppercase">Control</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {records.map((record) => {
                    const summary = summariseProjectControl(controls[record.id]);
                    const alerts = projectControlAlerts(controls[record.id]);
                    return (
                      <TableRow key={record.id}>
                        <TableCell className="text-xs font-semibold">
                          {record.title}
                          <div className="text-[10px] font-normal text-slate-500">{record.location || 'Location not recorded'} · {record.status || 'Active'}</div>
                        </TableCell>
                        <TableCell className="text-xs">{rupee(summary.baselineCost)}</TableCell>
                        <TableCell className="text-xs">{rupee(summary.revisedBudget)}</TableCell>
                        <TableCell className="text-xs">{rupee(summary.certifiedTotal)}</TableCell>
                        <TableCell className="text-[10px]">
                          {summary.variationPercent === null ? (
                            <span className="text-muted-foreground">No baseline</span>
                          ) : (
                            <span className={summary.capBreached ? 'font-bold text-rose-700' : 'text-slate-600'}>
                              {summary.variationPercent}% of {summary.capPercent}% cap
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-[10px]">
                          {alerts.length === 0 ? <span className="text-emerald-700">None</span> : (
                            <span className="flex items-center gap-1 text-amber-800">
                              <AlertTriangle className="h-3 w-3" /> {alerts.length}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button size="sm" variant="outline" className="h-7 text-[10px]" disabled={!canEdit} onClick={() => openControl(record)}>
                            {controls[record.id] ? 'Edit control' : 'Set baseline'}
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!active} onOpenChange={(open) => !open && setActive(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          {active && (
            <>
              <DialogHeader>
                <DialogTitle className="text-sm font-bold">Project control — {active.title}</DialogTitle>
                <DialogDescription className="text-xs">
                  Certified work is compared with the Tally actual you enter. Nothing is posted from this desk.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="grid gap-2 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label className="text-xs font-bold">Baseline cost (₹)</Label>
                    <Input type="number" min={0} value={baselineCost} onChange={(event) => setBaselineCost(event.target.value)} className="h-9 text-xs" placeholder="blank if not set" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-bold">Baseline start</Label>
                    <Input type="date" value={baselineStart} onChange={(event) => setBaselineStart(event.target.value)} className="h-9 text-xs" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-bold">Baseline end</Label>
                    <Input type="date" value={baselineEnd} onChange={(event) => setBaselineEnd(event.target.value)} className="h-9 text-xs" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-bold">Variation cap (%)</Label>
                    <Input type="number" min={0} max={100} value={capPercent} onChange={(event) => setCapPercent(event.target.value)} className="h-9 text-xs" />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs font-bold">Tally actual spent (₹)</Label>
                    <Input type="number" min={0} value={ledgerActual} onChange={(event) => setLedgerActual(event.target.value)} className="h-9 text-xs" placeholder="blank until reconciled" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
                  <div className="rounded-lg border bg-slate-50 p-2">
                    <div className="text-[9px] font-bold uppercase text-slate-500">Revised budget</div>
                    <div className="font-bold">{rupee(activeSummary.revisedBudget)}</div>
                  </div>
                  <div className="rounded-lg border bg-slate-50 p-2">
                    <div className="text-[9px] font-bold uppercase text-slate-500">Certified</div>
                    <div className="font-bold">{rupee(activeSummary.certifiedTotal)}</div>
                  </div>
                  <div className="rounded-lg border bg-slate-50 p-2">
                    <div className="text-[9px] font-bold uppercase text-slate-500">Utilisation</div>
                    <div className="font-bold">{activeSummary.utilisation === null ? 'Unavailable' : `${activeSummary.utilisation}%`}</div>
                  </div>
                  <div className="rounded-lg border bg-slate-50 p-2">
                    <div className="text-[9px] font-bold uppercase text-slate-500">Ledger variance</div>
                    <div className="font-bold">{rupee(activeSummary.ledgerVariance)}</div>
                  </div>
                </div>

                {activeAlerts.length > 0 && (
                  <ul className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900">
                    {activeAlerts.map((alert) => <li key={alert}>{alert}</li>)}
                  </ul>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-bold">Milestones</Label>
                    <Button type="button" size="sm" variant="outline" className="h-7 text-[10px]" onClick={() => setMilestones((current) => [...current, { id: newId('ms'), title: '', dueDate: todayIso(30), status: 'Planned' }])}>
                      Add milestone
                    </Button>
                  </div>
                  {milestones.length === 0 && <p className="text-[11px] text-muted-foreground">No milestone set.</p>}
                  {milestones.map((milestone, index) => (
                    <div key={milestone.id} className="grid grid-cols-[1fr_130px_110px_28px] gap-1.5">
                      <Input value={milestone.title} onChange={(event) => setMilestones((current) => current.map((row, position) => (position === index ? { ...row, title: event.target.value } : row)))} placeholder="Milestone" className="h-8 text-xs" />
                      <Input type="date" value={milestone.dueDate} onChange={(event) => setMilestones((current) => current.map((row, position) => (position === index ? { ...row, dueDate: event.target.value } : row)))} className="h-8 text-xs" />
                      <select value={milestone.status} onChange={(event) => setMilestones((current) => current.map((row, position) => (position === index ? { ...row, status: event.target.value as 'Planned' | 'Met' } : row)))} className="h-8 rounded-md border bg-white px-1 text-xs">
                        <option value="Planned">Planned</option>
                        <option value="Met">Met</option>
                      </select>
                      <Button type="button" size="icon" variant="ghost" className="h-8 w-8" onClick={() => setMilestones((current) => current.filter((_, position) => position !== index))}>×</Button>
                    </div>
                  ))}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-bold">Variations</Label>
                    <Button type="button" size="sm" variant="outline" className="h-7 text-[10px]" onClick={() => setVariations((current) => [...current, { id: newId('var'), title: '', amount: '', approved: false }])}>
                      Add variation
                    </Button>
                  </div>
                  {variations.length === 0 && <p className="text-[11px] text-muted-foreground">No variation recorded.</p>}
                  {variations.map((variation, index) => (
                    <div key={variation.id} className="grid grid-cols-[1fr_120px_90px_28px] items-center gap-1.5">
                      <Input value={variation.title} onChange={(event) => setVariations((current) => current.map((row, position) => (position === index ? { ...row, title: event.target.value } : row)))} placeholder="Variation reason" className="h-8 text-xs" />
                      <Input type="number" min={0} value={variation.amount} onChange={(event) => setVariations((current) => current.map((row, position) => (position === index ? { ...row, amount: event.target.value } : row)))} placeholder="₹" className="h-8 text-xs" />
                      <label className="flex items-center gap-1 text-[10px]">
                        <input type="checkbox" checked={variation.approved} onChange={(event) => setVariations((current) => current.map((row, position) => (position === index ? { ...row, approved: event.target.checked } : row)))} />
                        Approved
                      </label>
                      <Button type="button" size="icon" variant="ghost" className="h-8 w-8" onClick={() => setVariations((current) => current.filter((_, position) => position !== index))}>×</Button>
                    </div>
                  ))}
                  <p className="text-[10px] text-muted-foreground">Only approved variations enter the revised budget.</p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-bold">Certifications</Label>
                    <Button type="button" size="sm" variant="outline" className="h-7 text-[10px]" onClick={() => setCertifications((current) => [...current, { id: newId('cert'), date: todayIso(), amount: '', reference: '' }])}>
                      Add certification
                    </Button>
                  </div>
                  {certifications.length === 0 && <p className="text-[11px] text-muted-foreground">No certified work yet.</p>}
                  {certifications.map((certification, index) => (
                    <div key={certification.id} className="grid grid-cols-[130px_120px_1fr_28px] gap-1.5">
                      <Input type="date" value={certification.date} onChange={(event) => setCertifications((current) => current.map((row, position) => (position === index ? { ...row, date: event.target.value } : row)))} className="h-8 text-xs" />
                      <Input type="number" min={0} value={certification.amount} onChange={(event) => setCertifications((current) => current.map((row, position) => (position === index ? { ...row, amount: event.target.value } : row)))} placeholder="₹" className="h-8 text-xs" />
                      <Input value={certification.reference} onChange={(event) => setCertifications((current) => current.map((row, position) => (position === index ? { ...row, reference: event.target.value } : row)))} placeholder="Certificate / running bill ref" className="h-8 text-xs" />
                      <Button type="button" size="icon" variant="ghost" className="h-8 w-8" onClick={() => setCertifications((current) => current.filter((_, position) => position !== index))}>×</Button>
                    </div>
                  ))}
                </div>

                {errors.length > 0 && (
                  <ul className="space-y-1 rounded-lg border border-rose-200 bg-rose-50 p-2 text-[11px] text-rose-800">
                    {errors.map((error) => <li key={error}>{error}</li>)}
                  </ul>
                )}

                <DialogFooter>
                  <Button size="sm" variant="outline" onClick={() => setActive(null)}>Cancel</Button>
                  <Button size="sm" disabled={saving} onClick={() => void saveControl()}>
                    {saving ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}
                    Save control
                  </Button>
                </DialogFooter>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
