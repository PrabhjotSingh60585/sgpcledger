'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { Building2, Loader2, Paperclip, Send, ShieldCheck, UserCheck } from 'lucide-react';

const OFFICE_DEPARTMENTS = [
  'Education Directorate',
  'Accounts & Audit Department',
  'General Administration',
  'Legal & Land Cell',
  'Dharam Parchar Committee',
  'Engineering & Estate',
  'Personnel & HR Branch',
  'Secretary Secretariat',
  'Inspection & Vigilance',
];

const PRIORITIES = ['Routine', 'Normal', 'High', 'Urgent'];

type ForwardAttachment = {
  filename: string;
  mimeType: string;
  size: number;
  storagePath?: string | null;
  storageStatus?: string;
  ocrStatus?: string;
};

export type ForwardableDakRecord = {
  id: string;
  subject: string;
  sender: string;
  direction?: string;
  category?: string;
  attachments?: ForwardAttachment[];
};

type ExtraAttachment = { filename: string; mimeType: string; base64Content: string; size: number };

interface ForwardDakToOfficeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  record: ForwardableDakRecord | null;
  branchId: string;
  onForwarded?: () => void;
}

export function ForwardDakToOfficeDialog({
  open,
  onOpenChange,
  record,
  branchId,
  onForwarded,
}: ForwardDakToOfficeDialogProps) {
  const { currentUser, safeNonAdminUsers } = useData();
  const { toast } = useToast();

  const [toEmails, setToEmails] = React.useState('');
  const [ccEmails, setCcEmails] = React.useState('');
  const [department, setDepartment] = React.useState('General Administration');
  const [officerId, setOfficerId] = React.useState('');
  const [priority, setPriority] = React.useState('Normal');
  const [dueDate, setDueDate] = React.useState('');
  const [remarks, setRemarks] = React.useState('');
  const [selectedPaths, setSelectedPaths] = React.useState<string[]>([]);
  const [extras, setExtras] = React.useState<ExtraAttachment[]>([]);
  const [sending, setSending] = React.useState(false);

  const storedAttachments = React.useMemo(
    () => (record?.attachments || []).filter((attachment) => Boolean(attachment.storagePath)),
    [record],
  );

  React.useEffect(() => {
    if (!open) return;
    setToEmails('');
    setCcEmails('');
    setDepartment('General Administration');
    setOfficerId('');
    setPriority('Normal');
    setDueDate('');
    setRemarks('');
    setExtras([]);
    setSelectedPaths((record?.attachments || []).map((attachment) => attachment.storagePath).filter(Boolean) as string[]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, record?.id]);

  const parseEmails = (value: string) =>
    value.split(/[,;\s]+/).map((item) => item.trim().toLowerCase()).filter(Boolean);

  const togglePath = (path: string, checked: boolean) => {
    setSelectedPaths((current) =>
      checked ? Array.from(new Set([...current, path])) : current.filter((item) => item !== path),
    );
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const accepted: ExtraAttachment[] = [];
    for (const file of Array.from(files).slice(0, 5)) {
      if (file.size > 15 * 1024 * 1024) {
        toast({ title: 'File too large', description: `${file.name} exceeds the 15 MB mailing limit.`, variant: 'destructive' });
        continue;
      }
      const base64Content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          resolve(result.slice(result.indexOf(',') + 1));
        };
        reader.onerror = () => reject(new Error(`Unable to read ${file.name}.`));
        reader.readAsDataURL(file);
      }).catch((error: Error) => {
        toast({ title: 'Attachment not read', description: error.message, variant: 'destructive' });
        return '';
      });
      if (!base64Content) continue;
      accepted.push({
        filename: file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120),
        mimeType: file.type || 'application/octet-stream',
        base64Content,
        size: file.size,
      });
    }
    if (accepted.length) setExtras((current) => [...current, ...accepted].slice(0, 5));
  };

  const handleSubmit = async () => {
    if (!record) return;
    if (!currentUser) {
      toast({ title: 'Please sign in again', description: 'Your session has expired.', variant: 'destructive' });
      return;
    }
    const recipients = parseEmails(toEmails);
    if (!recipients.length || !recipients.every((email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      toast({ title: 'Receiving office required', description: 'Enter at least one valid office email address.', variant: 'destructive' });
      return;
    }

    setSending(true);
    try {
      const token = await currentUser.getIdToken();
      const response = await fetch('/api/gmail/dak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({
          action: 'forward',
          branchId,
          recordId: record.id,
          toEmails: recipients,
          cc: parseEmails(ccEmails),
          department,
          assignedOfficerId: officerId || undefined,
          priority,
          dueDate: dueDate || undefined,
          remarks: remarks.trim(),
          attachmentPaths: selectedPaths,
          extraAttachments: extras,
        }),
      });
      const json = await response.json();
      if (!response.ok || !json.success) throw new Error(json.error || 'Unable to forward this Dak.');

      toast({
        title: 'Forwarded and duty raised',
        description: json.emailSent
          ? `${json.dispatchNo} registered and emailed to ${recipients.join(', ')} with ${json.attachmentCount} attachment(s). The duty is Pending until the office reports completion.`
          : `${json.dispatchNo} registered with ${json.attachmentCount} attachment(s), but email delivery is pending: ${json.emailError || 'no authorised sender is available.'} Re-send it from Outward Dispatch.`,
      });
      onOpenChange(false);
      onForwarded?.();
    } catch (error: unknown) {
      toast({ title: 'Forwarding failed', description: (error instanceof Error ? error.message : String(error)), variant: 'destructive' });
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-black">
            <Send className="h-5 w-5 text-primary" /> Forward Received Dak to Office &amp; Assign Duty
          </DialogTitle>
          <DialogDescription className="text-xs">
            Sends the received correspondence and its attachments to the responsible office, and raises a Pending duty
            order in Communication → Permissions &amp; Duty Orders.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {record && (
            <div className="rounded-xl border bg-muted/30 p-3 text-xs space-y-1">
              <div className="font-bold text-foreground line-clamp-2">{record.subject}</div>
              <div className="text-muted-foreground">Received from: {record.sender || '—'}</div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                <Badge variant="outline" className="text-[10px]">{record.category || 'Unclassified'}</Badge>
                <Badge variant="secondary" className="text-[10px]">{record.attachments?.length || 0} attachment(s)</Badge>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2 space-y-1">
              <Label htmlFor="dak-forward-to">Receiving office email(s)</Label>
              <Input
                id="dak-forward-to"
                value={toEmails}
                onChange={(event) => setToEmails(event.target.value)}
                placeholder="head.office@sgpc.org, accounts@sgpc.org"
              />
              <p className="text-[10px] text-muted-foreground">Separate multiple addresses with commas.</p>
            </div>

            <div className="sm:col-span-2 space-y-1">
              <Label htmlFor="dak-forward-cc">Copy (CC) — optional</Label>
              <Input
                id="dak-forward-cc"
                value={ccEmails}
                onChange={(event) => setCcEmails(event.target.value)}
                placeholder="secretary@sgpc.org"
              />
            </div>

            <div className="space-y-1">
              <Label className="flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5" />Responsible department</Label>
              <Select value={department} onValueChange={setDepartment}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {OFFICE_DEPARTMENTS.map((name) => <SelectItem key={name} value={name}>{name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="flex items-center gap-1.5"><UserCheck className="h-3.5 w-3.5" />Assign duty to</Label>
              <Select value={officerId || 'UNASSIGNED'} onValueChange={(value) => setOfficerId(value === 'UNASSIGNED' ? '' : value)}>
                <SelectTrigger><SelectValue placeholder="Office in-charge" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="UNASSIGNED">Office in-charge (unassigned)</SelectItem>
                  {(safeNonAdminUsers || []).slice(0, 100).map((staff) => (
                    <SelectItem key={staff.id} value={staff.id as string}>
                      {staff.displayName || staff.email || staff.id}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label>Priority</Label>
              <Select value={priority} onValueChange={setPriority}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PRIORITIES.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="dak-forward-due">Action due date</Label>
              <Input id="dak-forward-due" type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
            </div>

            <div className="sm:col-span-2 space-y-1">
              <Label htmlFor="dak-forward-remarks">Instructions to the receiving office</Label>
              <Textarea
                id="dak-forward-remarks"
                value={remarks}
                onChange={(event) => setRemarks(event.target.value)}
                rows={3}
                placeholder="e.g. Verify the enclosed bills and submit the action-taken report with proof."
              />
            </div>
          </div>

          <div className="rounded-xl border p-3 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold">
              <Paperclip className="h-4 w-4 text-primary" /> Attachments to send
            </div>
            {storedAttachments.length === 0 && extras.length === 0 && (
              <p className="text-[11px] text-muted-foreground">
                This mail has no stored original attachment. Add a file below if the office needs one.
              </p>
            )}
            {storedAttachments.map((attachment) => (
              <label key={attachment.storagePath} className="flex items-center gap-2 text-xs">
                <Checkbox
                  checked={selectedPaths.includes(attachment.storagePath as string)}
                  onCheckedChange={(checked) => togglePath(attachment.storagePath as string, checked === true)}
                />
                <span className="truncate">{attachment.filename}</span>
                <span className="text-[10px] text-muted-foreground">{Math.max(1, Math.round(attachment.size / 1024))} KB</span>
              </label>
            ))}
            {extras.map((extra) => (
              <div key={extra.filename + extra.size} className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate">{extra.filename}</span>
                <button
                  type="button"
                  className="text-destructive text-[11px] font-semibold"
                  onClick={() => setExtras((current) => current.filter((item) => item !== extra))}
                >
                  Remove
                </button>
              </div>
            ))}
            <Input
              type="file"
              multiple
              accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.csv,.txt"
              onChange={(event) => {
                void handleFiles(event.target.files);
                event.target.value = '';
              }}
              className="text-xs"
            />
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>
              Dispatch permission is required. Institution manager roles can forward Dak; other roles can read and
              register it but not send official correspondence.
            </span>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={sending}>
            Cancel
          </Button>
          <Button type="button" onClick={handleSubmit} disabled={sending || !record}>
            {sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
            Send &amp; raise duty
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
