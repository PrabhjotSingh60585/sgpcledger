'use client';

import * as React from 'react';
import Link from 'next/link';
import { useData } from '@/context/data-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { firestore } from '@/firebase';
import { logAuditEvent } from '@/lib/audit-log';
import { AlertTriangle, Box, Building2, ClipboardCheck, Download, HardHat, Layers, Plus, RefreshCw, Search, ShieldCheck, Wrench } from 'lucide-react';
import { Campus3dMapView } from '@/components/infrastructure/campus-3d-map-view';
import { Workstreams49Panel } from '@/components/infrastructure/workstreams-49-panel';
import { MaintenanceDesk } from '@/components/infrastructure/maintenance-desk';
import { ProjectControlPanel } from '@/components/infrastructure/project-control-panel';
import { INFRASTRUCTURE_49_WORKSTREAMS, type InfrastructureWorkstreamDef } from '@/lib/infrastructure-workstreams';
import {
  createInfrastructureRecord,
  deleteInfrastructureRecord,
  INFRASTRUCTURE_CATEGORIES,
  InfrastructureCategory,
  InfrastructureRecord,
  listInfrastructureRecords,
  updateInfrastructureRecord,
} from '@/lib/infrastructure-store';

const CONDITIONS = ['Good', 'Satisfactory', 'Needs maintenance', 'Unsafe', 'Not applicable'] as const;
const STATUSES = ['Active', 'Open', 'Under inspection', 'In progress', 'Completed', 'Closed'] as const;

export function InfrastructureClient() {
  const { currentBranchId, currentUser, currentUserProfile, currentUserRole, isExecutive, isHeadOffice, isSuperAdmin } = useData();
  const { toast } = useToast();
  const centralRead = Boolean(['admin', 'executive', 'head_office', 'superadmin'].includes(String(currentUserRole).toLowerCase()) || isExecutive || isHeadOffice || isSuperAdmin);
  const canEdit = Boolean(['admin', 'branch', 'branch_manager', 'branch_head', 'branch_admin', 'principal'].includes(String(currentUserProfile?.role || '').toLowerCase()));
  const canReportMaintenance = ['staff', 'user'].includes(String(currentUserProfile?.role || '').toLowerCase());
  const [records, setRecords] = React.useState<InfrastructureRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadFailed, setLoadFailed] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [activeCategory, setActiveCategory] = React.useState<string>('Overview');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedRecordId, setSelectedRecordId] = React.useState('');
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<InfrastructureRecord | null>(null);
  const [selected, setSelected] = React.useState<InfrastructureCategory>(INFRASTRUCTURE_CATEGORIES[0]);
  const [workstreamId, setWorkstreamId] = React.useState<string>('');
  const [title, setTitle] = React.useState('');
  const [location, setLocation] = React.useState('');
  const [condition, setCondition] = React.useState<(typeof CONDITIONS)[number]>('Good');
  const [status, setStatus] = React.useState<(typeof STATUSES)[number]>('Active');
  const [capacity, setCapacity] = React.useState('');
  const [dueDate, setDueDate] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const branchId = currentBranchId || currentUserProfile?.branchId || '';

  const reload = React.useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      setRecords(await listInfrastructureRecords(branchId, centralRead));
    } catch (error) {
      setLoadFailed(true);
      toast({ title: 'Could not load infrastructure records', description: error instanceof Error ? error.message : 'Check your access and connection.', variant: 'destructive' });
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, [branchId, centralRead, toast]);

  React.useEffect(() => { void reload(); }, [reload]);

  const resetForm = () => {
    setEditing(null); setWorkstreamId(''); setTitle(''); setLocation(''); setCondition('Good'); setStatus('Active'); setCapacity(''); setDueDate(''); setNotes('');
  };

  const openNew = (category?: InfrastructureCategory, wsId?: string) => {
    resetForm();
    const reportCategory = category || (canReportMaintenance && !canEdit ? 'Maintenance' : undefined);
    if (reportCategory) setSelected(reportCategory);
    if (wsId) setWorkstreamId(wsId);
    if (canReportMaintenance && !canEdit) setStatus('Open');
    setDialogOpen(true);
  };

  const openEdit = (record: InfrastructureRecord) => {
    setEditing(record); setSelected(record.category); setWorkstreamId(record.workstreamId || ''); setTitle(record.title); setLocation(record.location || '');
    setCondition((record.condition as (typeof CONDITIONS)[number]) || 'Good'); setStatus((record.status as (typeof STATUSES)[number]) || 'Active');
    setCapacity(record.capacity == null ? '' : String(record.capacity)); setDueDate(record.dueDate || ''); setNotes(record.notes || ''); setDialogOpen(true);
  };

  const save = async () => {
    if (!branchId) {
      toast({ title: 'Institution not selected', description: 'Choose an institution before adding infrastructure records.', variant: 'destructive' });
      return;
    }
    setSaving(true);
    try {
      const patch = {
        category: selected,
        ...(workstreamId ? { workstreamId } : {}),
        title, location, condition, status,
        capacity: capacity.trim() ? Number(capacity) : null,
        dueDate, notes,
      };
      const recordId = editing
        ? (await updateInfrastructureRecord(editing.id, patch), editing.id)
        : await createInfrastructureRecord({ ...patch, branchId, createdBy: currentUser?.uid || '' });
      logAuditEvent(firestore, {
        userId: currentUser?.uid || '', userName: currentUserProfile?.displayName || currentUser?.displayName || '',
        userEmail: currentUser?.email || '', userRole: String(currentUserProfile?.role || currentUserRole),
        branchId, action: editing ? 'infrastructure_record_updated' : 'infrastructure_record_created',
        resource: 'infrastructure_records', resourceId: recordId, success: true,
        details: { category: selected, title: title.trim() },
      });
      toast({ title: editing ? 'Infrastructure record updated' : 'Infrastructure record created' });
      setDialogOpen(false); resetForm(); await reload();
    } catch (error) {
      toast({ title: 'Save failed', description: error instanceof Error ? error.message : 'Could not save the record.', variant: 'destructive' });
    } finally { setSaving(false); }
  };

  const remove = async (record: InfrastructureRecord) => {
    if (!window.confirm(`Delete “${record.title}” from the infrastructure register?`)) return;
    try {
      await deleteInfrastructureRecord(record.id);
      logAuditEvent(firestore, { userId: currentUser?.uid || '', userName: currentUserProfile?.displayName || currentUser?.displayName || '', userEmail: currentUser?.email || '', userRole: String(currentUserProfile?.role || currentUserRole), branchId: record.branchId, action: 'infrastructure_record_deleted', resource: 'infrastructure_records', resourceId: record.id, success: true, details: { category: record.category, title: record.title } });
      await reload(); toast({ title: 'Record deleted' });
    }
    catch (error) { toast({ title: 'Delete failed', description: error instanceof Error ? error.message : 'Could not delete the record.', variant: 'destructive' }); }
  };

  const repairs = records.filter((r) => r.category === 'Maintenance' && !['Completed', 'Closed'].includes(r.status || ''));
  const unsafe = records.filter((r) => r.condition === 'Unsafe');
  const expiring = records.filter((r) => r.category === 'Compliance' && r.dueDate && new Date(`${r.dueDate}T23:59:59`).getTime() < Date.now() + 45 * 86400000);
  const projects = records.filter((r) => r.category === 'Construction' && !['Completed', 'Closed'].includes(r.status || ''));
  const visible = (activeCategory === 'Overview' ? records : records.filter((r) => r.category === activeCategory))
    .filter((r) => `${r.title} ${r.category} ${r.location || ''} ${r.notes || ''} ${r.status || ''}`.toLowerCase().includes(searchQuery.trim().toLowerCase()));
  const selectedRecord = visible.find((r) => r.id === selectedRecordId) || visible[0] || null;
  const conditionScore = records.length ? Math.round((records.filter((r) => ['Good', 'Satisfactory'].includes(r.condition || '')).length / records.length) * 100) : null;

  const exportRegister = () => {
    const fields = ['title', 'category', 'location', 'condition', 'status', 'capacity', 'dueDate', 'notes'] as const;
    const csvCell = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`;
    const csv = [fields.join(','), ...visible.map((record) => fields.map((field) => csvCell(record[field])).join(','))].join('\r\n');
    const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `infrastructure-${activeCategory.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="mx-auto w-full max-w-[1800px] space-y-5 p-4 pb-12 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/dashboard" className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-700 hover:underline">SGPC Ledger · Back to dashboard</Link>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">Infrastructure Management</h1>
          <p className="mt-1 text-sm text-muted-foreground">Institutional property, facilities, safety, compliance and maintenance.</p>
        </div>
      </header>

      <section className="flex flex-wrap items-center gap-1 rounded-xl border bg-slate-50/80 p-1.5 shadow-sm" aria-label="Infrastructure commands">
        {canEdit ? <Button size="sm" onClick={() => openNew()}><Plus className="mr-1.5 h-4 w-4"/>New</Button> : canReportMaintenance ? <Button size="sm" onClick={() => openNew('Maintenance')}><Plus className="mr-1.5 h-4 w-4"/>Report issue</Button> : null}
        <Button size="sm" variant="ghost" disabled={!canEdit || !selectedRecord} title={!canEdit ? 'Editing is limited to institution managers and principals.' : !selectedRecord ? 'Select a record to edit.' : undefined} onClick={() => selectedRecord && openEdit(selectedRecord)}>Edit</Button>
        <div className="relative ml-1 min-w-[220px] flex-1 sm:max-w-sm"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground"/><Input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search this register…" aria-label="Search infrastructure register" className="h-9 bg-white pl-9"/></div>
        <Button size="sm" variant="ghost" onClick={() => void reload()} disabled={loading}><RefreshCw className="mr-1.5 h-4 w-4"/>Refresh</Button>
        <Button size="sm" variant={activeCategory === '3D Map' ? 'default' : 'outline'} onClick={() => setActiveCategory(activeCategory === '3D Map' ? 'Overview' : '3D Map')}><Box className="mr-1.5 h-4 w-4"/>3D Map View</Button>
        <Button size="sm" variant={activeCategory === 'Workstreams' ? 'default' : 'outline'} onClick={() => setActiveCategory(activeCategory === 'Workstreams' ? 'Overview' : 'Workstreams')}><Layers className="mr-1.5 h-4 w-4"/>49 Workstreams</Button>
        <Button size="sm" variant="ghost" onClick={exportRegister} disabled={!visible.length} title={!visible.length ? 'No matching records to export.' : 'Export the currently filtered register.'}><Download className="mr-1.5 h-4 w-4"/>Export CSV</Button>
      </section>

      {!branchId && !centralRead && <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">This account is not linked to an institution. Ask an administrator to assign an institution before entering infrastructure records.</div>}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Metric icon={Building2} label="Register records" value={loading || loadFailed ? null : records.length} detail="Across infrastructure categories" />
        <Metric icon={Wrench} label="Open maintenance" value={loading || loadFailed ? null : repairs.length} detail="Reported repairs not closed" tone={repairs.length ? 'amber' : 'default'} />
        <Metric icon={AlertTriangle} label="Unsafe condition" value={loading || loadFailed ? null : unsafe.length} detail="Needs immediate review" tone={unsafe.length ? 'red' : 'default'} />
        <Metric icon={ClipboardCheck} label="Certificates due" value={loading || loadFailed ? null : expiring.length} detail="Expired or due within 45 days" tone={expiring.length ? 'amber' : 'default'} />
        <Metric icon={HardHat} label="Active projects" value={loading || loadFailed ? null : projects.length} detail="Construction records in progress" />
      </section>

      {unsafe.length > 0 && <div className="flex items-start gap-3 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" /><div><strong>Safety attention required.</strong> {unsafe.length} record{unsafe.length === 1 ? '' : 's'} marked unsafe. Arrange an inspection and track corrective action.</div></div>}

      <Tabs value={activeCategory} onValueChange={setActiveCategory}>
        <div className="overflow-x-auto pb-1"><TabsList className="h-auto min-w-max justify-start gap-1">
          <TabsTrigger value="Overview">Overview</TabsTrigger>
          <TabsTrigger value="3D Map" className="gap-1.5"><Box className="h-3.5 w-3.5" />3D Map View</TabsTrigger>
          <TabsTrigger value="Workstreams" className="gap-1.5"><Layers className="h-3.5 w-3.5" />49 Workstreams</TabsTrigger>
          {INFRASTRUCTURE_CATEGORIES.map((category) => <TabsTrigger key={category} value={category}>{category}</TabsTrigger>)}
        </TabsList></div>
        <TabsContent value={activeCategory} className="mt-4 space-y-4">
          {activeCategory === '3D Map' ? (
            <Campus3dMapView
              records={records}
              selectedRecordId={selectedRecordId}
              onSelectRecord={setSelectedRecordId}
              onEditRecord={openEdit}
              canEdit={canEdit}
            />
          ) : activeCategory === 'Workstreams' ? (
            <Workstreams49Panel
              records={records}
              canEdit={canEdit}
              onOpenCreateForWorkstream={(ws: InfrastructureWorkstreamDef) => openNew(ws.category as InfrastructureCategory, ws.id)}
              onJumpToCategory={(cat) => setActiveCategory(cat)}
            />
          ) : (
          <>
          {activeCategory === 'Maintenance' && (
            <MaintenanceDesk
              records={records}
              canEdit={canEdit}
              onChanged={reload}
              onReportIssue={() => openNew('Maintenance')}
            />
          )}
          {activeCategory === 'Construction' && (
            <ProjectControlPanel
              records={records.filter((record) => record.category === 'Construction')}
              canEdit={canEdit}
              onChanged={reload}
            />
          )}
          {activeCategory === 'Overview' && <Card><CardHeader><CardTitle className="text-base">Institution infrastructure condition</CardTitle></CardHeader><CardContent><div className="flex items-center justify-between text-sm"><span>Good or satisfactory records</span><strong>{loading || loadFailed || conditionScore === null ? '—' : `${conditionScore}%`}</strong></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-teal-600 transition-all" style={{ width: `${conditionScore || 0}%` }} /></div><p className="mt-2 text-xs text-muted-foreground">{loadFailed ? 'Condition data could not be loaded.' : records.length ? `Based on ${records.length} recorded items. This is an internal planning indicator, not a statutory rating.` : 'No condition rating until infrastructure records are available. This is an internal planning indicator, not a statutory rating.'}</p></CardContent></Card>}
          <Card>
            <CardHeader><div><CardTitle className="text-base">{activeCategory === 'Overview' ? 'Infrastructure register' : activeCategory}</CardTitle><p className="mt-1 text-xs text-muted-foreground">{centralRead ? 'Central review across accessible institutions' : 'Records for the selected institution'}</p></div></CardHeader>
            <CardContent>
              {loading ? <p className="py-10 text-center text-sm text-muted-foreground">Loading infrastructure registers…</p> : loadFailed ? <div className="py-12 text-center"><AlertTriangle className="mx-auto h-8 w-8 text-amber-600"/><p className="mt-3 font-medium">Register data is unavailable</p><p className="mt-1 text-sm text-muted-foreground">No totals are shown until the institution-scoped records load successfully.</p><Button className="mt-4" variant="outline" onClick={() => void reload()}><RefreshCw className="mr-2 h-4 w-4"/>Retry</Button></div> : visible.length === 0 ? <div className="py-12 text-center"><Building2 className="mx-auto h-8 w-8 text-slate-300"/><p className="mt-3 font-medium">{searchQuery ? 'No matching records' : 'No records in this register yet'}</p><p className="mt-1 text-sm text-muted-foreground">{searchQuery ? 'Change the search terms or category filter.' : 'Add property, facility, certificate, inspection, maintenance or development details.'}</p>{canEdit && !searchQuery && <Button className="mt-4" variant="outline" onClick={() => openNew(activeCategory === 'Overview' ? undefined : activeCategory as InfrastructureCategory)}><Plus className="mr-2 h-4 w-4"/>Create first record</Button>}</div> : <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
                <div className="max-h-[65vh] overflow-auto rounded-lg border"><table className="w-full min-w-[650px] text-left text-sm"><thead className="sticky top-0 z-10 bg-slate-50"><tr className="border-b text-xs uppercase tracking-wide text-muted-foreground"><th className="px-3 py-3">Record</th><th className="px-3 py-3">Category / location</th><th className="px-3 py-3">Condition</th><th className="px-3 py-3">Status</th><th className="px-3 py-3">Review date</th></tr></thead><tbody>{visible.map((record) => <tr key={record.id} tabIndex={0} aria-selected={selectedRecord?.id === record.id} onClick={() => setSelectedRecordId(record.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedRecordId(record.id); } }} className={`cursor-pointer border-b outline-none last:border-0 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600 ${selectedRecord?.id === record.id ? 'bg-teal-50/70' : ''}`}><td className="px-3 py-3 font-semibold">{record.title}<div className="mt-0.5 max-w-[360px] truncate text-xs font-normal text-muted-foreground">{record.notes || 'No notes'}</div></td><td className="px-3 py-3"><div>{record.category}</div><div className="text-xs text-muted-foreground">{record.location || 'Location not specified'}{record.capacity != null ? ` · Capacity ${record.capacity}` : ''}</div></td><td className="px-3 py-3"><ConditionBadge condition={record.condition}/></td><td className="px-3 py-3">{record.status || 'Active'}</td><td className="px-3 py-3">{record.dueDate || '—'}</td></tr>)}</tbody></table></div>
                {selectedRecord && <aside className="rounded-lg border bg-slate-50/60 p-4" aria-label="Selected infrastructure record"><div className="flex items-start justify-between gap-2"><div><p className="text-[10px] font-semibold uppercase tracking-widest text-teal-700">Record inspector</p><h3 className="mt-1 font-semibold">{selectedRecord.title}</h3><p className="mt-1 text-xs text-muted-foreground">{selectedRecord.category}</p></div><ConditionBadge condition={selectedRecord.condition}/></div><dl className="mt-5 space-y-3 text-sm"><InspectorField label="Location" value={selectedRecord.location || 'Not specified'}/><InspectorField label="Status" value={selectedRecord.status || 'Active'}/><InspectorField label="Capacity / quantity" value={selectedRecord.capacity == null ? 'Not recorded' : String(selectedRecord.capacity)}/><InspectorField label="Next review" value={selectedRecord.dueDate || 'Not scheduled'}/><InspectorField label="Verification" value="Not recorded"/><div><dt className="text-xs text-muted-foreground">Notes / required action</dt><dd className="mt-1 whitespace-pre-wrap break-words">{selectedRecord.notes || 'No notes recorded.'}</dd></div></dl>{canEdit && <div className="mt-5 flex gap-2"><Button size="sm" variant="outline" className="flex-1" onClick={() => openEdit(selectedRecord)}>Edit</Button><Button size="sm" variant="outline" className="text-red-700" onClick={() => void remove(selectedRecord)}>Delete</Button></div>}</aside>}
              </div>}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-[11px] text-muted-foreground"><span>{loading || loadFailed ? '— records' : `${visible.length} record${visible.length === 1 ? '' : 's'}`} · {activeCategory === 'Overview' ? 'All registers' : activeCategory}</span><span>Scope: {centralRead ? 'accessible institutions' : branchId || 'institution not assigned'} · Totals reflect loaded records</span></div>
            </CardContent>
          </Card>
          </>
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={dialogOpen} onOpenChange={(open) => { setDialogOpen(open); if (!open) resetForm(); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl"><DialogHeader><DialogTitle>{editing ? 'Edit infrastructure record' : 'Add infrastructure record'}</DialogTitle><DialogDescription>Keep each record linked to its institution and physical location. Do not record unverified statutory requirements as mandatory.</DialogDescription></DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            {canEdit && <div className="space-y-2 sm:col-span-2"><Label>Register</Label><Select value={selected} onValueChange={(v) => setSelected(v as InfrastructureCategory)}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent>{INFRASTRUCTURE_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></div>}
            {canEdit && <div className="space-y-2 sm:col-span-2"><Label>Workstream (WS-01..WS-49)</Label><Select value={workstreamId || 'none'} onValueChange={(v) => setWorkstreamId(v === 'none' ? '' : v)}><SelectTrigger><SelectValue placeholder="Optional workstream"/></SelectTrigger><SelectContent><SelectItem value="none">General / Unassigned</SelectItem>{INFRASTRUCTURE_49_WORKSTREAMS.map((w) => <SelectItem key={w.id} value={w.id}>{w.id} · {w.title}</SelectItem>)}</SelectContent></Select></div>}
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="infra-title">Record name</Label><Input id="infra-title" maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Main Block, Girls' Washroom, Fire Certificate" /></div>
            <div className="space-y-2"><Label htmlFor="infra-location">Campus / building / floor</Label><Input id="infra-location" maxLength={240} value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Main campus · Block A · Ground floor" /></div>
            <div className="space-y-2"><Label>Condition</Label><Select value={condition} onValueChange={(v) => setCondition(v as (typeof CONDITIONS)[number])}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent>{CONDITIONS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></div>
            {canEdit && <div className="space-y-2"><Label>Status</Label><Select value={status} onValueChange={(v) => setStatus(v as (typeof STATUSES)[number])}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent>{STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></div>}
            <div className="space-y-2"><Label htmlFor="infra-capacity">Capacity / quantity</Label><Input id="infra-capacity" type="number" min="0" value={capacity} onChange={(e) => setCapacity(e.target.value)} placeholder="Optional" /></div>
            <div className="space-y-2"><Label htmlFor="infra-date">Next inspection / expiry / target date</Label><Input id="infra-date" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></div>
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="infra-notes">Notes / required action</Label><Textarea id="infra-notes" maxLength={4000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Condition details, inspection finding, or action required" /></div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button><Button onClick={() => void save()} disabled={saving || !title.trim()}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Save record'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

function Metric({ icon: Icon, label, value, detail, tone = 'default' }: { icon: React.ElementType; label: string; value: number | null; detail: string; tone?: 'default' | 'amber' | 'red' }) {
  return <Card><CardContent className="flex items-start gap-3 p-4"><div className={`rounded-lg p-2 ${tone === 'red' ? 'bg-red-100 text-red-700' : tone === 'amber' ? 'bg-amber-100 text-amber-700' : 'bg-teal-50 text-teal-700'}`}><Icon className="h-4 w-4"/></div><div className="min-w-0"><p className="text-xs text-muted-foreground">{label}</p><p className="text-2xl font-bold tabular-nums">{value === null ? '—' : value}</p><p className="truncate text-[11px] text-muted-foreground">{detail}</p></div></CardContent></Card>;
}

function ConditionBadge({ condition }: { condition?: string }) {
  const unsafe = condition === 'Unsafe';
  const needsWork = condition === 'Needs maintenance';
  return <Badge variant="outline" className={unsafe ? 'border-red-300 bg-red-50 text-red-800' : needsWork ? 'border-amber-300 bg-amber-50 text-amber-800' : ''}>{condition || 'Not assessed'}</Badge>;
}

function InspectorField({ label, value }: { label: string; value: string }) {
  return <div><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-0.5 font-medium">{value}</dd></div>;
}
