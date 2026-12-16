'use client';

import * as React from 'react';
import Link from 'next/link';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { collection, doc, onSnapshot, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useNextgenCapabilities } from '@/hooks/use-nextgen-capabilities';
import { isCapabilityActionAvailable } from '@/lib/nextgen/capability-registry';
import { buildBillReviewDraftFromMilestone } from '@/lib/nextgen/integration-handoff';
import { CapabilityOffCard } from '@/components/nextgen/capability-off-card';
import {
  assessContract,
  contractMilestoneRows,
  contractRenewalWatchlist,
  nextContractVersion,
  summariseContracts,
  validateContract,
  type ContractMilestone,
  type ContractRecord,
} from '@/lib/nextgen/contract-register';
import { CalendarClock, FileSignature, Loader2, Plus, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react';

type MilestoneRow = { id: string; title: string; dueDate: string };

function todayIso(offsetDays = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

function newMilestone(): MilestoneRow {
  return { id: `ms_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, title: '', dueDate: todayIso(30) };
}

function rupee(value: number | null | undefined): string {
  return value === null || value === undefined ? 'Unavailable' : `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

const BUCKET_CLASS: Record<string, string> = {
  Active: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  Expiring: 'border-amber-300 bg-amber-50 text-amber-900',
  Expired: 'border-rose-300 bg-rose-50 text-rose-900',
  Draft: 'border-slate-300 bg-slate-50 text-slate-700',
  Terminated: 'border-slate-300 bg-slate-100 text-slate-600',
};

export function ContractsClient() {
  const { currentBranchId, currentUser, currentUserProfile, parties = [] } = useData();
  const db = useFirestore();
  const { toast } = useToast();
  const { rawFlags, loading: capabilityLoading, error: capabilityError } = useNextgenCapabilities();
  const contractReadAllowed = isCapabilityActionAvailable('contract', 'read', rawFlags);

  const [contracts, setContracts] = React.useState<ContractRecord[]>([]);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [active, setActive] = React.useState<ContractRecord | null>(null);
  const [renewOpen, setRenewOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [errors, setErrors] = React.useState<string[]>([]);

  const [title, setTitle] = React.useState('');
  const [vendorId, setVendorId] = React.useState('');
  const [category, setCategory] = React.useState('AMC');
  const [startDate, setStartDate] = React.useState(todayIso());
  const [endDate, setEndDate] = React.useState(todayIso(365));
  const [value, setValue] = React.useState('');
  const [noticeDays, setNoticeDays] = React.useState('30');
  const [slaDays, setSlaDays] = React.useState('');
  const [milestones, setMilestones] = React.useState<MilestoneRow[]>([]);
  const [notes, setNotes] = React.useState('');

  const [renewEnd, setRenewEnd] = React.useState(todayIso(365));
  const [renewValue, setRenewValue] = React.useState('');

  const vendors = React.useMemo(
    () => (parties || []).filter((party) => party.type === 'Vendor' || party.type === 'Contractor' || party.tabCategory === 'vendors'),
    [parties]
  );

  React.useEffect(() => {
    if (!db || !currentBranchId) {
      setContracts([]);
      return;
    }
    const contractsQuery = query(collection(db, 'contracts'), where('branchId', '==', currentBranchId));
    const unsubscribe = onSnapshot(
      contractsQuery,
      (snapshot) => {
        const list = snapshot.docs.map((entry) => ({ id: entry.id, ...(entry.data() as Omit<ContractRecord, 'id'>) }));
        setContracts(list);
        setLoadError(null);
      },
      (error) => setLoadError(error.message)
    );
    return () => unsubscribe();
  }, [db, currentBranchId]);

  const summary = React.useMemo(() => summariseContracts(contracts), [contracts]);
  const watchlist = React.useMemo(() => contractRenewalWatchlist(contracts, new Date(), 10), [contracts]);
  const activeAssessment = React.useMemo(() => (active ? assessContract(active) : null), [active]);
  const activeMilestones = React.useMemo(() => (active ? contractMilestoneRows(active) : []), [active]);

  const resetForm = () => {
    setTitle('');
    setVendorId('');
    setCategory('AMC');
    setStartDate(todayIso());
    setEndDate(todayIso(365));
    setValue('');
    setNoticeDays('30');
    setSlaDays('');
    setMilestones([]);
    setNotes('');
    setErrors([]);
  };

  const createContract = async () => {
    const vendor = vendors.find((party) => party.id === vendorId);
    const payload: ContractRecord = {
      title: title.trim(),
      counterpartyId: vendor?.id,
      counterpartyName: vendor?.name || '',
      category: category.trim() || 'General',
      startDate,
      endDate: endDate || undefined,
      value: value === '' ? null : Number(value),
      renewalNoticeDays: Number(noticeDays),
      slaDays: slaDays === '' ? null : Number(slaDays),
      status: 'Active',
      milestones: milestones
        .filter((milestone) => milestone.title.trim())
        .map<ContractMilestone>((milestone) => ({ ...milestone, title: milestone.title.trim(), status: 'Pending' })),
      notes: notes.trim() || undefined,
    };
    const check = validateContract(payload);
    if (!check.valid) {
      setErrors(check.errors);
      return;
    }
    if (!db || !currentBranchId) {
      setErrors(['No branch is selected, so the contract cannot be saved.']);
      return;
    }
    const versioned = nextContractVersion(null, payload);
    setSaving(true);
    try {
      const id = doc(collection(db, 'contracts')).id;
      await setDoc(doc(db, 'contracts', id), {
        ...payload,
        id,
        branchId: currentBranchId,
        version: versioned.version,
        versionHash: versioned.versionHash,
        versionHistory: versioned.versionHistory,
        createdAt: new Date().toISOString(),
        createdBy: currentUser?.uid || '',
        createdByName: currentUserProfile?.displayName || '',
      });
      toast({ title: 'Contract saved', description: `${payload.title} is now in the register.` });
      setCreateOpen(false);
      resetForm();
    } catch (error) {
      setErrors([error instanceof Error ? error.message : 'The contract could not be saved.']);
    } finally {
      setSaving(false);
    }
  };

  const saveMilestone = async (milestoneId: string) => {
    if (!active || !db) return;
    const updated = (active.milestones || []).map((milestone) =>
      milestone.id === milestoneId ? { ...milestone, status: 'Met' as const } : milestone
    );
    try {
      await updateDoc(doc(db, 'contracts', active.id as string), {
        milestones: updated,
        updatedAt: new Date().toISOString(),
      });
      setActive({ ...active, milestones: updated });
      toast({ title: 'Milestone marked met', description: 'The contract version does not change for progress alone.' });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Milestone not saved', description: error instanceof Error ? error.message : 'Try again.' });
    }
  };

  const prepareMilestonePaymentDraft = async (milestoneId: string, milestoneTitle: string) => {
    if (!active || !db || !currentBranchId) return;
    const { draftId, handoffKey, payload } = buildBillReviewDraftFromMilestone({
      contractId: active.id as string,
      contractTitle: active.title,
      contractVersion: active.version || 1,
      milestoneId,
      milestoneTitle,
      branchId: currentBranchId,
      vendorId: active.counterpartyId || null,
      vendorName: active.counterpartyName,
      amount: active.value,
      actorUid: currentUser?.uid || '',
    });
    try {
      await setDoc(doc(db, 'purchase_orders', draftId), payload, { merge: true });
      const updated = (active.milestones || []).map((m) =>
        m.id === milestoneId ? { ...m, linkedDraftId: draftId, handoffKey } : m
      );
      await updateDoc(doc(db, 'contracts', active.id as string), {
        milestones: updated,
        updatedAt: new Date().toISOString(),
      });
      setActive({ ...active, milestones: updated });
      toast({
        title: 'Payment-review draft prepared',
        description: `Draft ${draftId} linked to Bill/Purchase review. No money was posted.`,
      });
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Draft could not be prepared',
        description: error instanceof Error ? error.message : 'Try again.',
      });
    }
  };

  const openRenew = () => {
    if (!active) return;
    setRenewEnd(active.endDate || todayIso(365));
    setRenewValue(active.value === null || active.value === undefined ? '' : String(active.value));
    setErrors([]);
    setRenewOpen(true);
  };

  const renewContract = async () => {
    if (!active || !db) return;
    const draft: ContractRecord = { ...active, endDate: renewEnd, value: renewValue === '' ? null : Number(renewValue), status: 'Active' };
    const check = validateContract(draft);
    if (!check.valid) {
      setErrors(check.errors);
      return;
    }
    const versioned = nextContractVersion(active, draft);
    try {
      await updateDoc(doc(db, 'contracts', active.id as string), {
        endDate: draft.endDate,
        value: draft.value,
        status: 'Active',
        version: versioned.version,
        versionHash: versioned.versionHash,
        versionHistory: versioned.versionHistory,
        updatedAt: new Date().toISOString(),
      });
      setActive({ ...active, ...draft, ...versioned, versionHistory: versioned.versionHistory });
      setRenewOpen(false);
      toast({
        title: 'Contract renewed',
        description: versioned.changed
          ? `New end date ${renewEnd}. Version ${versioned.version}; the earlier hash is kept.`
          : `End date unchanged. Version stays ${versioned.version}.`,
      });
    } catch (error) {
      setErrors([error instanceof Error ? error.message : 'The renewal could not be saved.']);
    }
  };

  const terminateContract = async () => {
    if (!active || !db) return;
    if (!window.confirm(`Mark ${active.title} as terminated? This does not delete it.`)) return;
    try {
      await updateDoc(doc(db, 'contracts', active.id as string), {
        status: 'Terminated',
        terminatedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      setActive({ ...active, status: 'Terminated' });
      toast({ title: 'Contract terminated', description: 'The record stays in the register with its version history.' });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Termination not saved', description: error instanceof Error ? error.message : 'Try again.' });
    }
  };

  if (capabilityLoading || !contractReadAllowed) {
    return (
      <CapabilityOffCard
        title="Contract Register"
        capabilityId="contract"
        loading={capabilityLoading}
        error={capabilityError}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-black uppercase tracking-tight text-slate-900 dark:text-white">
            <FileSignature className="h-6 w-6 text-teal-700" /> Contract Register
          </h1>
          <p className="mt-1 text-xs font-medium text-muted-foreground">
            Vendor and service contracts with a content version hash, milestones and renewal reminders. Nothing here posts
            money or replaces purchase approval.
          </p>
        </div>
        <Button size="sm" onClick={() => { resetForm(); setCreateOpen(true); }}>
          <Plus className="mr-1.5 h-4 w-4" /> New contract
        </Button>
      </div>

      {loadError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
          Contracts could not be loaded: {loadError}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-xl border bg-white p-3">
          <div className="text-[10px] font-bold uppercase text-slate-500">Active</div>
          <div className="text-lg font-black text-slate-900">{summary.active}</div>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-amber-800">
            <CalendarClock className="h-3 w-3" /> Renewal due
          </div>
          <div className="text-lg font-black text-amber-900">{summary.renewalDue}</div>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3">
          <div className="text-[10px] font-bold uppercase text-rose-700">Expired</div>
          <div className="text-lg font-black text-rose-800">{summary.expired}</div>
        </div>
        <div className="rounded-xl border bg-white p-3">
          <div className="text-[10px] font-bold uppercase text-slate-500">Value at risk</div>
          <div className="text-lg font-black text-slate-900">{rupee(summary.valueAtRisk)}</div>
          {summary.valueMissing > 0 && (
            <div className="text-[10px] text-amber-800">{summary.valueMissing} renewal(s) have no recorded value</div>
          )}
        </div>
      </div>

      {watchlist.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold">Renewal watchlist</CardTitle>
            <CardDescription className="text-[11px]">Expiring or expired contracts, nearest end date first.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-1">
            {watchlist.map((row) => (
              <button
                key={row.id || `${row.branchId}-${row.title}`}
                type="button"
                className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border bg-white p-2 text-left text-[11px] hover:bg-muted/40"
                onClick={() => {
                  const found = contracts.find((contract) => contract.id === row.id);
                  if (found) setActive(found);
                }}
              >
                <span className="font-semibold text-slate-800">
                  {row.title} <span className="font-normal text-slate-500">· {row.counterpartyName}</span>
                </span>
                <span className={row.bucket === 'Expired' ? 'font-bold text-rose-700' : 'text-amber-800'}>
                  {row.bucket === 'Expired'
                    ? `${Math.abs(row.daysUntilEnd ?? 0)} day(s) ago`
                    : row.daysUntilEnd === 0
                      ? 'Ends today'
                      : `${row.daysUntilEnd} day(s) left`}
                  {' · '}{rupee(row.value)}
                </span>
              </button>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-bold">All contracts</CardTitle>
          <CardDescription className="text-[11px]">{contracts.length} in this branch</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-[10px] uppercase">Contract</TableHead>
                <TableHead className="text-[10px] uppercase">Period</TableHead>
                <TableHead className="text-[10px] uppercase">Value</TableHead>
                <TableHead className="text-[10px] uppercase">Status</TableHead>
                <TableHead className="text-[10px] uppercase">Version</TableHead>
                <TableHead className="text-[10px] uppercase">Milestones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {contracts.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-[11px] text-muted-foreground">
                    No contract in this branch. Add the first one.
                  </TableCell>
                </TableRow>
              ) : (
                contracts.map((contract) => {
                  const assessment = assessContract(contract);
                  return (
                    <TableRow
                      key={contract.id}
                      className="cursor-pointer hover:bg-muted/40"
                      onClick={() => setActive(contract)}
                    >
                      <TableCell className="text-xs font-semibold">
                        {contract.title}
                        <div className="text-[10px] font-normal text-slate-500">{contract.counterpartyName} · {contract.category}</div>
                      </TableCell>
                      <TableCell className="text-[11px]">{contract.startDate} → {contract.endDate || 'Open-ended'}</TableCell>
                      <TableCell className="text-xs">{rupee(contract.value)}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className={`text-[9px] ${BUCKET_CLASS[assessment.bucket] || ''}`}>
                          {assessment.bucket}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">v{contract.version || 1}</TableCell>
                      <TableCell className="text-xs">
                        {assessment.milestoneOverdue > 0 ? (
                          <span className="text-rose-700">{assessment.milestoneOverdue} overdue</span>
                        ) : (
                          `${(contract.milestones || []).filter((milestone) => milestone.status === 'Met').length}/${(contract.milestones || []).length} met`
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold">New contract</DialogTitle>
            <DialogDescription className="text-xs">
              The version hash covers the material terms. A later change raises the version and keeps the earlier hash.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Title</Label>
                <Input value={title} onChange={(event) => setTitle(event.target.value)} className="h-9 text-xs" placeholder="Annual maintenance contract — generator" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Vendor / counterparty</Label>
                <select value={vendorId} onChange={(event) => setVendorId(event.target.value)} className="h-9 w-full rounded-md border bg-white px-2 text-xs">
                  <option value="">Choose vendor</option>
                  {vendors.map((vendor) => (
                    <option key={vendor.id} value={vendor.id}>{vendor.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Category</Label>
                <Input value={category} onChange={(event) => setCategory(event.target.value)} className="h-9 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Start date</Label>
                <Input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} className="h-9 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">End date (blank = open)</Label>
                <Input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} className="h-9 text-xs" />
              </div>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Value (₹)</Label>
                <Input type="number" min={0} value={value} onChange={(event) => setValue(event.target.value)} className="h-9 text-xs" placeholder="blank if unknown" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Notice days</Label>
                <Input type="number" min={0} max={365} value={noticeDays} onChange={(event) => setNoticeDays(event.target.value)} className="h-9 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">SLA days (optional)</Label>
                <Input type="number" min={0} max={365} value={slaDays} onChange={(event) => setSlaDays(event.target.value)} className="h-9 text-xs" />
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-bold">Milestones</Label>
              {milestones.map((milestone, index) => (
                <div key={milestone.id} className="grid grid-cols-[1fr_140px_28px] gap-1.5">
                  <Input
                    value={milestone.title}
                    onChange={(event) => setMilestones((current) => current.map((row, position) => (position === index ? { ...row, title: event.target.value } : row)))}
                    placeholder="Delivery, inspection or service milestone"
                    className="h-8 text-xs"
                  />
                  <Input
                    type="date"
                    value={milestone.dueDate}
                    onChange={(event) => setMilestones((current) => current.map((row, position) => (position === index ? { ...row, dueDate: event.target.value } : row)))}
                    className="h-8 text-xs"
                  />
                  <Button type="button" size="icon" variant="ghost" className="h-8 w-8" onClick={() => setMilestones((current) => current.filter((_, position) => position !== index))}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
              <Button type="button" size="sm" variant="outline" className="h-7 text-[10px]" onClick={() => setMilestones((current) => [...current, newMilestone()])}>
                <Plus className="mr-1 h-3 w-3" /> Add milestone
              </Button>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">Notes (optional)</Label>
              <Textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={2} className="text-xs" />
            </div>

            {errors.length > 0 && (
              <ul className="space-y-1 rounded-lg border border-rose-200 bg-rose-50 p-2 text-[11px] text-rose-800">
                {errors.map((error) => <li key={error}>{error}</li>)}
              </ul>
            )}
            <DialogFooter>
              <Button type="button" size="sm" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="button" size="sm" disabled={saving} onClick={() => void createContract()}>
                {saving && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />} Save contract
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!active} onOpenChange={(open) => !open && setActive(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          {active && activeAssessment && (
            <>
              <DialogHeader>
                <DialogTitle className="text-sm font-bold">{active.title}</DialogTitle>
                <DialogDescription className="text-xs">
                  {active.counterpartyName} · {active.category} · {active.startDate} → {active.endDate || 'Open-ended'}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <Badge variant="outline" className={`text-[9px] ${BUCKET_CLASS[activeAssessment.bucket] || ''}`}>{activeAssessment.bucket}</Badge>
                  <span>Value: <b>{rupee(active.value)}</b></span>
                  <span>Version: <b>v{active.version || 1}</b></span>
                  <span>Notice: {active.renewalNoticeDays ?? 30} day(s)</span>
                  {active.slaDays !== null && active.slaDays !== undefined && <span>SLA: {active.slaDays} day(s)</span>}
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] font-bold text-slate-700">Milestones</div>
                  {activeMilestones.length === 0 ? (
                    <p className="text-[11px] text-muted-foreground">No milestone recorded.</p>
                  ) : (
                    activeMilestones.map((milestone) => (
                      <div key={milestone.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-white p-2 text-[11px]">
                        <span className={milestone.status === 'Met' ? 'text-slate-500 line-through' : 'font-semibold text-slate-800'}>
                          {milestone.title} <span className="font-normal text-slate-500">· {milestone.dueDate}</span>
                        </span>
                        {milestone.status === 'Met' ? (
                          <span className="flex items-center gap-2">
                            <Badge variant="outline" className="text-[9px]">Met (unpaid until posted)</Badge>
                            {(milestone as { linkedDraftId?: string }).linkedDraftId ? (
                              <Link href="/dashboard/bill-management" className="text-[10px] font-semibold text-teal-700 hover:underline">
                                Open review draft
                              </Link>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-6 text-[10px]"
                                onClick={() => void prepareMilestonePaymentDraft(milestone.id, milestone.title)}
                              >
                                Prepare payment-review draft
                              </Button>
                            )}
                          </span>
                        ) : (
                          <span className="flex items-center gap-2">
                            {milestone.overdue && <span className="font-bold text-rose-700">Overdue</span>}
                            <Button size="sm" variant="outline" className="h-6 text-[10px]" onClick={() => void saveMilestone(milestone.id)}>
                              Mark met
                            </Button>
                          </span>
                        )}
                      </div>
                    ))
                  )}
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] font-bold text-slate-700">Version history</div>
                  {active.versionHash && (
                    <div className="font-mono text-[10px] text-slate-600">current {active.versionHash}</div>
                  )}
                  {(active.versionHistory || []).length === 0 ? (
                    <p className="text-[11px] text-muted-foreground">No earlier version. This is the first saved hash.</p>
                  ) : (
                    (active.versionHistory || []).map((entry) => (
                      <div key={`${entry.version}-${entry.hash}`} className="font-mono text-[10px] text-slate-500">
                        v{entry.version} {entry.hash} · {new Date(entry.changedAt).toLocaleDateString('en-IN')}
                      </div>
                    ))
                  )}
                </div>

                {active.notes && <p className="text-[11px] text-slate-600">{active.notes}</p>}

                <div className="flex flex-wrap gap-2 border-t pt-2">
                  <Button size="sm" variant="outline" onClick={openRenew}>
                    <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Renew or amend
                  </Button>
                  {active.status !== 'Terminated' && (
                    <Button size="sm" variant="outline" className="text-rose-700" onClick={() => void terminateContract()}>
                      <ShieldAlert className="mr-1.5 h-3.5 w-3.5" /> Terminate
                    </Button>
                  )}
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={renewOpen} onOpenChange={setRenewOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold">Renew or amend</DialogTitle>
            <DialogDescription className="text-xs">
              A changed end date or value raises the version and keeps the earlier hash.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs font-bold">New end date</Label>
              <Input type="date" value={renewEnd} onChange={(event) => setRenewEnd(event.target.value)} className="h-9 text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Value (₹)</Label>
              <Input type="number" min={0} value={renewValue} onChange={(event) => setRenewValue(event.target.value)} className="h-9 text-xs" />
            </div>
            {errors.length > 0 && (
              <ul className="space-y-1 rounded-lg border border-rose-200 bg-rose-50 p-2 text-[11px] text-rose-800">
                {errors.map((error) => <li key={error}>{error}</li>)}
              </ul>
            )}
            <DialogFooter>
              <Button size="sm" variant="outline" onClick={() => setRenewOpen(false)}>Cancel</Button>
              <Button size="sm" onClick={() => void renewContract()}>Save renewal</Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
