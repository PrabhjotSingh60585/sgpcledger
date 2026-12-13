'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { firestore } from '@/firebase';
import { logAuditEvent } from '@/lib/audit-log';
import { updateInfrastructureRecord, type InfrastructureRecord } from '@/lib/infrastructure-store';
import { useNextgenCapabilities } from '@/hooks/use-nextgen-capabilities';
import { CapabilityOffCard } from '@/components/nextgen/capability-off-card';
import {
  assignMaintenanceTicket,
  closeMaintenanceTicket,
  deriveMaintenanceTicket,
  summariseMaintenanceTickets,
  type MaintenancePriority,
  type MaintenanceTicket,
} from '@/lib/nextgen/maintenance-desk';
import { AlertTriangle, CheckCircle2, Clock, Plus, UserCheck, Wrench } from 'lucide-react';

const SLA_OPTIONS = [
  { hours: 24, label: '24 hours' },
  { hours: 48, label: '48 hours' },
  { hours: 72, label: '3 days' },
  { hours: 168, label: '7 days' },
];

function priorityClass(priority: MaintenancePriority): string {
  if (priority === 'Critical') return 'border-rose-300 bg-rose-50 text-rose-800';
  if (priority === 'High') return 'border-amber-300 bg-amber-50 text-amber-900';
  if (priority === 'Low') return 'border-slate-300 bg-slate-50 text-slate-700';
  return 'border-sky-300 bg-sky-50 text-sky-800';
}

function formatShortDate(value: string | null): string {
  if (!value) return 'Not set';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not set';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function MaintenanceDesk({
  records,
  canEdit,
  onChanged,
  onReportIssue,
}: {
  records: InfrastructureRecord[];
  canEdit: boolean;
  onChanged: () => Promise<void> | void;
  onReportIssue: () => void;
}) {
  const { currentUser, currentUserProfile } = useData();
  const { toast } = useToast();
  const { flags, loading: capabilityLoading, error: capabilityError } = useNextgenCapabilities();

  const [assignTarget, setAssignTarget] = React.useState<InfrastructureRecord | null>(null);
  const [assignee, setAssignee] = React.useState('');
  const [slaHours, setSlaHours] = React.useState('48');
  const [closeTarget, setCloseTarget] = React.useState<InfrastructureRecord | null>(null);
  const [closeNotes, setCloseNotes] = React.useState('');
  const [closeEvidence, setCloseEvidence] = React.useState('');
  const [closeErrors, setCloseErrors] = React.useState<string[]>([]);
  const [saving, setSaving] = React.useState(false);

  const tickets = React.useMemo(() => {
    const maintenance = (records || []).filter((record) => record.category === 'Maintenance');
    return maintenance
      .map((record) => ({ record, ticket: deriveMaintenanceTicket(record) }))
      .sort((left, right) => {
        const leftClosed = left.ticket.state === 'Closed' ? 1 : 0;
        const rightClosed = right.ticket.state === 'Closed' ? 1 : 0;
        if (leftClosed !== rightClosed) return leftClosed - rightClosed;
        if (left.ticket.overdue !== right.ticket.overdue) return left.ticket.overdue ? -1 : 1;
        return left.ticket.title.localeCompare(right.ticket.title);
      });
  }, [records]);

  const summary = React.useMemo(() => summariseMaintenanceTickets(tickets.map((row) => row.ticket)), [tickets]);

  const openAssign = (record: InfrastructureRecord, ticket: MaintenanceTicket) => {
    setAssignTarget(record);
    setAssignee(ticket.assignedToName || '');
    setSlaHours('48');
  };

  const saveAssignment = async () => {
    if (!assignTarget) return;
    if (!assignee.trim()) {
      toast({ variant: 'destructive', title: 'Assignee required', description: 'Enter the person or team that will do the work.' });
      return;
    }
    setSaving(true);
    try {
      const patch = assignMaintenanceTicket(assignTarget, {
        assignedToName: assignee.trim(),
        assignedTo: currentUser?.uid || '',
        slaHours: Number(slaHours),
      });
      await updateInfrastructureRecord(assignTarget.id, {
        metadata: { ...(assignTarget.metadata || {}), ...patch.metadata },
        status: patch.status,
      });
      logAuditEvent(firestore, {
        userId: currentUser?.uid || '',
        userName: currentUserProfile?.displayName || currentUser?.displayName || '',
        userEmail: currentUser?.email || '',
        userRole: String(currentUserProfile?.role || ''),
        branchId: assignTarget.branchId,
        action: 'maintenance_ticket_assigned',
        resource: 'infrastructure_records',
        resourceId: assignTarget.id,
        success: true,
        details: { title: assignTarget.title, assignedToName: assignee.trim(), slaHours: Number(slaHours) },
      });
      toast({ title: 'Ticket assigned', description: `${assignee.trim()} has ${slaHours} hours to close this ticket.` });
      setAssignTarget(null);
      await onChanged();
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Assignment failed',
        description: error instanceof Error ? error.message : 'Could not assign the ticket.',
      });
    } finally {
      setSaving(false);
    }
  };

  const openClose = (record: InfrastructureRecord) => {
    setCloseTarget(record);
    setCloseNotes('');
    setCloseEvidence('');
    setCloseErrors([]);
  };

  const saveClosure = async () => {
    if (!closeTarget) return;
    const result = closeMaintenanceTicket({
      notes: closeNotes,
      evidence: closeEvidence,
      closedBy: currentUser?.uid || '',
      closedByName: currentUserProfile?.displayName || currentUser?.displayName || '',
    });
    if (!result.valid) {
      setCloseErrors(result.errors);
      return;
    }
    setSaving(true);
    try {
      await updateInfrastructureRecord(closeTarget.id, {
        metadata: { ...(closeTarget.metadata || {}), ...result.metadata },
        status: 'Closed',
      });
      logAuditEvent(firestore, {
        userId: currentUser?.uid || '',
        userName: currentUserProfile?.displayName || currentUser?.displayName || '',
        userEmail: currentUser?.email || '',
        userRole: String(currentUserProfile?.role || ''),
        branchId: closeTarget.branchId,
        action: 'maintenance_ticket_closed',
        resource: 'infrastructure_records',
        resourceId: closeTarget.id,
        success: true,
        details: { title: closeTarget.title, evidence: closeEvidence.trim() },
      });
      toast({ title: 'Ticket closed', description: 'The closure note and evidence were saved on the register record.' });
      setCloseTarget(null);
      await onChanged();
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Closure failed',
        description: error instanceof Error ? error.message : 'Could not close the ticket.',
      });
    } finally {
      setSaving(false);
    }
  };

  if (capabilityLoading || flags.maint !== true) {
    return (
      <CapabilityOffCard
        title="Digital Maintenance Desk"
        capabilityId="maint"
        loading={capabilityLoading}
        error={capabilityError}
      />
    );
  }

  return (
    <div className="space-y-4">
      <Card className="border border-slate-200 shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base font-bold">
                <Wrench className="h-4 w-4 text-teal-700" /> Digital Maintenance Desk
              </CardTitle>
              <CardDescription className="text-xs">
                Tickets come from the existing Maintenance register. Assign an owner and close only with evidence.
              </CardDescription>
            </div>
            {canEdit && (
              <Button type="button" size="sm" variant="outline" className="h-8 text-[11px]" onClick={onReportIssue}>
                <Plus className="mr-1 h-3.5 w-3.5" /> New ticket
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-2 sm:grid-cols-4">
            {[
              { label: 'Open tickets', value: summary.open, tone: 'text-slate-900' },
              { label: 'Unassigned', value: summary.unassigned, tone: summary.unassigned ? 'text-amber-700' : 'text-slate-900' },
              { label: 'Overdue', value: summary.overdue, tone: summary.overdue ? 'text-rose-700' : 'text-slate-900' },
              { label: 'Closed', value: summary.closed, tone: 'text-emerald-700' },
            ].map((metric) => (
              <div key={metric.label} className="rounded-xl border bg-slate-50 p-3">
                <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{metric.label}</div>
                <div className={`text-lg font-black ${metric.tone}`}>{metric.value}</div>
              </div>
            ))}
          </div>

          {tickets.length === 0 ? (
            <p className="rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground">
              No maintenance ticket yet. Record an issue in the Maintenance register to start one.
            </p>
          ) : (
            <div className="space-y-2">
              {tickets.map(({ record, ticket }) => (
                <div key={record.id} className="rounded-xl border bg-white p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-900">{ticket.title}</span>
                        <Badge variant="outline" className={`text-[9px] ${priorityClass(ticket.priority)}`}>
                          {ticket.priority}
                        </Badge>
                        {ticket.state === 'Closed' ? (
                          <Badge className="bg-emerald-100 text-[9px] text-emerald-800">Closed</Badge>
                        ) : ticket.overdue ? (
                          <Badge className="bg-rose-100 text-[9px] text-rose-800">Overdue</Badge>
                        ) : (
                          <Badge variant="outline" className="text-[9px]">{ticket.state}</Badge>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        {ticket.location || 'Location not recorded'} · SLA {formatShortDate(ticket.slaDueAt)}
                        {ticket.overdueDays ? ` · ${ticket.overdueDays} day(s) late` : ''}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                        <span className="flex items-center gap-1">
                          <UserCheck className="h-3 w-3" /> {ticket.assignedToName || 'Not assigned'}
                        </span>
                        {ticket.closedAt && (
                          <span className="flex items-center gap-1">
                            <CheckCircle2 className="h-3 w-3" /> Closed {formatShortDate(ticket.closedAt)}
                          </span>
                        )}
                      </div>
                      {ticket.state === 'Closed' && (
                        <div className="mt-1 rounded-lg bg-slate-50 p-2 text-[11px] text-slate-600">
                          <div>
                            <span className="font-semibold">Closure note:</span> {ticket.closureNotes || 'Not recorded'}
                          </div>
                          <div>
                            <span className="font-semibold">Evidence:</span> {ticket.closureEvidence || 'Not recorded'}
                          </div>
                          {!ticket.hasClosureEvidence && (
                            <div className="mt-1 flex items-center gap-1 text-amber-800">
                              <AlertTriangle className="h-3 w-3" /> This closed ticket has no complete evidence.
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                    {canEdit && ticket.state !== 'Closed' && (
                      <div className="flex gap-1.5">
                        <Button type="button" size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => openAssign(record, ticket)}>
                          <Clock className="mr-1 h-3 w-3" /> Assign
                        </Button>
                        <Button type="button" size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => openClose(record)}>
                          <CheckCircle2 className="mr-1 h-3 w-3" /> Close
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={Boolean(assignTarget)} onOpenChange={(open) => !open && setAssignTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold">Assign ticket</DialogTitle>
            <DialogDescription className="text-xs">
              {assignTarget?.title}. The SLA clock starts now.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs font-bold">Assignee (person or team)</Label>
              <Input value={assignee} onChange={(event) => setAssignee(event.target.value)} className="h-9 text-xs" placeholder="For example: Electrician - Bhai Gurdeep Singh" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Close within</Label>
              <Select value={slaHours} onValueChange={setSlaHours}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SLA_OPTIONS.map((option) => (
                    <SelectItem key={option.hours} value={String(option.hours)} className="text-xs">
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setAssignTarget(null)}>Cancel</Button>
              <Button type="button" size="sm" disabled={saving} onClick={() => void saveAssignment()}>
                Save assignment
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(closeTarget)} onOpenChange={(open) => !open && setCloseTarget(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold">Close ticket with evidence</DialogTitle>
            <DialogDescription className="text-xs">
              {closeTarget?.title}. A closure needs a note and a proof reference.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs font-bold">Work done</Label>
              <Textarea
                value={closeNotes}
                onChange={(event) => setCloseNotes(event.target.value)}
                rows={3}
                className="text-xs"
                placeholder="What was repaired, replaced or checked"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Evidence reference</Label>
              <Input
                value={closeEvidence}
                onChange={(event) => setCloseEvidence(event.target.value)}
                className="h-9 text-xs"
                placeholder="Photo name, bill number, work order or vendor receipt"
              />
            </div>
            {closeErrors.length > 0 && (
              <ul className="space-y-1 rounded-lg border border-rose-200 bg-rose-50 p-2 text-[11px] text-rose-800">
                {closeErrors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setCloseTarget(null)}>Cancel</Button>
              <Button type="button" size="sm" disabled={saving} onClick={() => void saveClosure()}>
                Close ticket
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
