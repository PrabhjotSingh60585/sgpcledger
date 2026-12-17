'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { RefreshCw, FileText, CheckCircle2, Send, Loader2, ExternalLink, Copy, HardDrive } from 'lucide-react';
import { ForwardDakToOfficeDialog } from '@/components/communication/forward-dak-to-office-dialog';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

type DakRecord = {
  id: string; branchId: string; direction: 'INWARD' | 'OUTWARD'; sender: string; recipient: string; gmailMessageId?: string; connectionId?: string;
  subject: string; emailReceivedAt: string; threadId?: string; extractedText?: string; letterDate?: string | null; letterNumber?: string | null;
  category: string; suggestedPurpose: string; urgency: string; status: string; attachments: Array<{filename:string;mimeType:string;size:number;attachmentId?:string;storagePath?:string | null;storageStatus?:string;ocrStatus:string}>;
};

export function GmailDakIntelligenceDesk({ initialDirection = 'INWARD', lockDirection = false }: { initialDirection?: 'INWARD' | 'OUTWARD'; lockDirection?: boolean }) {
  const { currentBranchId, currentUser, currentUserProfile, currentUserRole, addReceiptLetter, addDispatchLetter, dispatchLetters = [], receiptLetters = [] } = useData();
  const { toast } = useToast();
  const branchId = currentBranchId || currentUserProfile?.branchId || ((currentUserRole === 'admin' || currentUserRole === 'superadmin') ? 'central' : '');
  const thisYear = new Date().getFullYear();
  const fyStart = new Date().getMonth() >= 3 ? thisYear : thisYear - 1;
  const [startDate, setStartDate] = React.useState(fyStart + '-04-01');
  const [endDate, setEndDate] = React.useState((fyStart + 1) + '-03-31');
  const [direction, setDirection] = React.useState<'INWARD'|'OUTWARD'>(initialDirection);
  const [records, setRecords] = React.useState<DakRecord[]>([]);
  const [connectionId, setConnectionId] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [syncing, setSyncing] = React.useState(false);
  const [registering, setRegistering] = React.useState<string | null>(null);
  const [forwardRecord, setForwardRecord] = React.useState<DakRecord | null>(null);
  const [filter, setFilter] = React.useState('ALL');
  // Inward/outward Dak is correspondence first: default to parsing every mail
  // from the approved senders and let the user narrow to attachment mail.
  const [attachmentsOnly, setAttachmentsOnly] = React.useState(false);
  const [selectedMailIds, setSelectedMailIds] = React.useState<string[]>([]);
  const [senderConfigs, setSenderConfigs] = React.useState<any[]>([]);
  const [senderValue, setSenderValue] = React.useState('');
  const [senderLabel, setSenderLabel] = React.useState('');
  const [preview, setPreview] = React.useState<{ record: DakRecord; attachment: DakRecord['attachments'][number] } | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState('');
  const [previewAttachmentId, setPreviewAttachmentId] = React.useState('');
  const [previewLoading, setPreviewLoading] = React.useState(false);
  const [savingPreviewToDrive, setSavingPreviewToDrive] = React.useState(false);

  // Dispatching official correspondence is limited to the manager roles the Dak
  // API accepts; every other role may read and register Dak only.
  const canForward = React.useMemo(() => {
    const role = String(currentUserRole || '').toLowerCase().replace(/[\s-]+/g, '_');
    return ['admin', 'superadmin', 'super_admin', 'head_office', 'secretary', 'secretary_education', 'executive', 'assistant_director', 'branch', 'branch_manager', 'principal'].includes(role);
  }, [currentUserRole]);

  const headers = React.useCallback(async () => {
    if (!currentUser) throw new Error('Please sign in again.');
    return { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await currentUser.getIdToken() };
  }, [currentUser]);

  const load = React.useCallback(async () => {
    if (!branchId || !startDate || !endDate || startDate > endDate) return;
    setLoading(true);
    try {
      const authHeaders = await headers();
      const params = new URLSearchParams({ branchId, startDate, endDate, direction });
      const response = await fetch('/api/gmail/dak?' + params.toString(), { headers: authHeaders });
      const json = await response.json();
      if (!response.ok || !json.success) throw new Error(json.error || 'Unable to load Dak records.');
      setRecords(json.records || []);
      setSenderConfigs(json.senderConfigs || []);
    } catch (error: unknown) {
      toast({ title: 'Dak records unavailable', description: (error instanceof Error ? error.message : String(error)), variant: 'destructive' });
    } finally { setLoading(false); }
  }, [branchId, startDate, endDate, direction, headers, toast]);

  React.useEffect(() => { load(); }, [load]);

  const addSender = async () => {
    if (!senderValue.trim()) return;
    try {
      const authHeaders = await headers();
      const response = await fetch('/api/gmail/dak', { method: 'POST', headers: authHeaders, body: JSON.stringify({ action: 'add-sender', branchId, emailOrDomain: senderValue, label: senderLabel }) });
      const json = await response.json();
      if (!response.ok || !json.success) throw new Error(json.error || 'Unable to save sender.');
      setSenderValue(''); setSenderLabel('');
      await load();
      toast({ title: 'Approved Dak sender added', description: 'Only mail from configured senders will be imported into Inward Dak.' });
    } catch (error: unknown) { toast({ title: 'Sender not saved', description: (error instanceof Error ? error.message : String(error)), variant: 'destructive' }); }
  };

  const removeSender = async (senderId: string) => {
    try {
      const authHeaders = await headers();
      const response = await fetch('/api/gmail/dak', { method: 'POST', headers: authHeaders, body: JSON.stringify({ action: 'remove-sender', branchId, senderId }) });
      const json = await response.json();
      if (!response.ok || !json.success) throw new Error(json.error || 'Unable to remove sender.');
      await load();
    } catch (error: unknown) { toast({ title: 'Sender not removed', description: (error instanceof Error ? error.message : String(error)), variant: 'destructive' }); }
  };

  const sync = async () => {
    if (!branchId) { toast({ title: 'Institution not selected', description: 'Select an institution before syncing.', variant: 'destructive' }); return; }
    setSyncing(true);
    try {
      const authHeaders = await headers();
      if (!connectionId) {
        const accountResponse = await fetch('/api/gmail/accounts?branchId=' + encodeURIComponent(branchId), { headers: authHeaders });
        const accountData = await accountResponse.json();
        const account = (accountData.accounts || []).find((item: any) => item.status === 'Connected' && (item.purpose === 'both' || item.purpose === 'banking'));
        if (!account) throw new Error('Connect a Gmail account for Banking or Banking + Communication. Reading Dak requires Gmail read access; a Communication-only connection cannot read mail.');
        setConnectionId(account.id);
        // The attachment checkbox is a list filter, not an import rule. Keep
        // all approved correspondence as Dak records, including email-only letters.
        const response = await fetch('/api/gmail/dak', { method: 'POST', headers: authHeaders, body: JSON.stringify({ action: 'sync', branchId, connectionId: account.id, direction, startDate, endDate, attachmentsOnly: false }) });
        const json = await response.json();
        if (!response.ok || !json.success) throw new Error(json.error || json.message || 'Dak sync failed.');
        toast({ title: 'Gmail Dak sync completed', description: json.message + ' Imported: ' + json.imported + ', duplicates: ' + json.duplicates + ', skipped: ' + json.skipped + '.' });
      } else {
        const response = await fetch('/api/gmail/dak', { method: 'POST', headers: authHeaders, body: JSON.stringify({ action: 'sync', branchId, connectionId, direction, startDate, endDate, attachmentsOnly: false }) });
        const json = await response.json();
        if (!response.ok || !json.success) throw new Error(json.error || json.message || 'Dak sync failed.');
        toast({ title: 'Gmail Dak sync completed', description: json.message + ' Imported: ' + json.imported + ', duplicates: ' + json.duplicates + ', skipped: ' + json.skipped + '.' });
      }
      await load();
    } catch (error: unknown) {
      toast({ title: 'Gmail Dak sync failed', description: (error instanceof Error ? error.message : String(error)), variant: 'destructive' });
    } finally { setSyncing(false); }
  };

  const showAttachment = async (record: DakRecord, attachment: DakRecord['attachments'][number]) => {
    setPreview({ record, attachment });
    setPreviewUrl('');
    setPreviewAttachmentId(attachment.attachmentId || '');
    setPreviewLoading(true);
    try {
      const authHeaders = await headers();
      const response = await fetch('/api/gmail/dak', { method: 'POST', headers: authHeaders, body: JSON.stringify({ action: 'attachment-content', branchId, recordId: record.id, attachmentId: attachment.attachmentId, filename: attachment.filename }) });
      const json = await response.json();
      if (!response.ok || !json.success) throw new Error(json.error || 'Unable to preview this attachment.');
      setPreviewUrl(json.dataUrl);
      setPreviewAttachmentId(json.attachmentId || attachment.attachmentId || '');
    } catch (error: unknown) {
      toast({ title: 'Attachment unavailable', description: (error instanceof Error ? error.message : String(error)), variant: 'destructive' });
    } finally { setPreviewLoading(false); }
  };

  const copyLetterReference = async () => {
    if (!preview) return;
    const text = `Letter No.: ${preview.record.letterNumber || '—'} | Letter Date: ${preview.record.letterDate || '—'}`;
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: 'Letter reference copied', description: text });
    } catch { toast({ title: 'Copy failed', description: 'Clipboard access is unavailable.', variant: 'destructive' }); }
  };

  const savePreviewToDrive = async () => {
    if (!preview || !previewAttachmentId || !preview.record.gmailMessageId || !preview.record.connectionId) return;
    setSavingPreviewToDrive(true);
    try {
      const authHeaders = await headers();
      const response = await fetch('/api/gmail/attachment/save-drive', { method: 'POST', headers: authHeaders, body: JSON.stringify({
        connectionId: preview.record.connectionId, messageId: preview.record.gmailMessageId, attachmentId: previewAttachmentId,
        filename: preview.attachment.filename, mimeType: preview.attachment.mimeType, category: preview.record.category,
        notes: `Letter No.: ${preview.record.letterNumber || '—'} | Letter Date: ${preview.record.letterDate || '—'}`,
      }) });
      const json = await response.json();
      if (!response.ok || !json.success) throw new Error(json.error || 'Unable to save this letter to Drive.');
      toast({ title: 'Saved to Google Drive', description: preview.attachment.filename });
    } catch (error: unknown) { toast({ title: 'Save to Drive failed', description: (error instanceof Error ? error.message : String(error)), variant: 'destructive' }); }
    finally { setSavingPreviewToDrive(false); }
  };

  const register = async (record: DakRecord) => {
    setRegistering(record.id);
    try {
      const authHeaders = await headers();
      let registerReference = '';
      let registerType = '';
      const signedAttachments: Array<{ filename: string; mimeType: string; size: number; url: string }> = [];
      for (const attachment of record.attachments || []) {
        if (!attachment.storagePath) continue;
        const response = await fetch('/api/gmail/dak', { method: 'POST', headers: authHeaders, body: JSON.stringify({ action: 'attachment-url', branchId, storagePath: attachment.storagePath }) });
        const json = await response.json();
        if (!response.ok || !json.success) throw new Error(json.error || 'Unable to retrieve source attachment.');
        signedAttachments.push({ filename: attachment.filename, mimeType: attachment.mimeType, size: attachment.size, url: json.url });
      }
      const first = signedAttachments[0];
      if (record.direction === 'INWARD') {
        const receiptNo = 'REC/' + new Date(record.emailReceivedAt).getFullYear() + '/GMAIL-' + record.id.slice(0, 8).toUpperCase();
        registerReference = receiptNo; registerType = 'INWARD_RECEIPT';
        if (!receiptLetters.some((letter: any) => letter.receiptNo === receiptNo)) await addReceiptLetter({
          receiptNo,
          date: new Date(record.emailReceivedAt).toISOString(),
          sender: record.sender || 'Gmail correspondent',
          subject: record.subject,
          notes: 'Gmail message: ' + record.id + ' | Letter No: ' + (record.letterNumber || 'Not detected') + ' | Letter date: ' + (record.letterDate || 'Not detected') + ' | Category: ' + record.category + ' | Purpose: ' + record.suggestedPurpose + ' | Storage record: ' + record.id + ' | Attachments: ' + record.attachments.map(item => item.filename).join(', '),
          fileUrl: first?.url || '',
          fileName: first?.filename || '',
          fileType: first?.mimeType || '',
        });
      } else {
        const dispatchNo = 'OUT/GMAIL/' + new Date(record.emailReceivedAt).getFullYear() + '/' + record.id.slice(0, 8).toUpperCase();
        registerReference = dispatchNo; registerType = 'OUTWARD_DISPATCH';
        const existing = dispatchLetters.some((letter: any) => letter.dispatchNo === dispatchNo);
        if (!existing) {
          const categoryMap: Record<string, string> = {
            Auction: 'Procurement & Store', Purchase: 'Procurement & Store', 'Financial Sanction': 'Financial / Audit',
            Audit: 'Financial / Audit', Approval: 'Administrative Directive', Staff: 'Staff Grievance', Student: 'Academic & Faculty',
          };
          await addDispatchLetter({
            dispatchNo, date: new Date(record.emailReceivedAt).toISOString(), recipient: record.recipient || 'Email recipient',
            subject: record.subject, content: record.extractedText || 'Official correspondence sent through institutional Gmail.',
            language: 'English', fontFamily: 'Arial', fontSize: '12', createdBy: currentUser?.uid || '', branchId,
            dispatchTime: record.emailReceivedAt, letterRefNo: record.letterNumber || record.id,
            letterDate: record.letterDate || record.emailReceivedAt.slice(0, 10),
            category: categoryMap[record.category] || 'Other', priority: record.urgency === 'URGENT' ? 'Urgent' : 'Routine',
            dispatchMethod: 'Email', originalLetterUrl: first?.url || '', originalLetterName: first?.filename || '',
            supportingDocuments: signedAttachments.map((attachment, index) => ({ id: record.id + '-' + index, name: attachment.filename, url: attachment.url, size: attachment.size, type: attachment.mimeType, uploadedAt: new Date().toISOString(), uploadedBy: currentUser?.uid || '' })),
            remarks: 'Captured from Gmail Sent folder. Original thread: ' + record.threadId,
            urgent: record.urgency === 'URGENT',
          });
        }
      }
      const response = await fetch('/api/gmail/dak', { method: 'POST', headers: authHeaders, body: JSON.stringify({ action: 'review', branchId, recordId: record.id, category: record.category, purpose: record.suggestedPurpose, urgency: record.urgency, register: true, registerReference, registerType }) });
      const json = await response.json();
      if (!response.ok || !json.success) throw new Error(json.error || 'Unable to register Dak.');
      toast({ title: record.direction === 'INWARD' ? 'Inward Dak registered' : 'Outward correspondence reviewed', description: 'The original Gmail record and attachment metadata remain available for audit.' });
      await load();
      setSelectedMailIds(current => current.filter(id => id !== record.id));
      return true;
    } catch (error: unknown) { toast({ title: 'Registration failed', description: (error instanceof Error ? error.message : String(error)), variant: 'destructive' }); }
    finally { setRegistering(null); }
    return false;
  };

  const visible = records.filter(record => (!attachmentsOnly || (record.attachments || []).length > 0) && (filter === 'ALL' || record.category === filter || record.status === filter));
  const selectableRecords = visible.filter(record => record.status !== 'REGISTERED');
  const registerSelected = async () => {
    const selected = selectableRecords.filter(record => selectedMailIds.includes(record.id));
    if (!selected.length) return;
    let registered = 0;
    for (const record of selected) if (await register(record)) registered++;
    toast({ title: 'Selected mail processed', description: `${registered} of ${selected.length} selected email(s) registered.` });
  };
  const categories = Array.from(new Set(records.map(record => record.category)));
  return (
    <Card className="border-border/70">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2"><FileText className="h-5 w-5"/> Gmail Inward &amp; Outward Dak Intelligence</CardTitle>
            <CardDescription>Fetch original email attachments, classify official correspondence and register only after review.</CardDescription>
          </div>
          <Badge variant="outline">{records.length} records</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {direction === 'INWARD' && (
          <div className="rounded-lg border bg-muted/20 p-3 space-y-3">
            <div className="font-semibold text-sm">Approved Head Office / Auction Senders</div>
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
              <Input placeholder="head.office@sgpc.org or sgpc.org" value={senderValue} onChange={event => setSenderValue(event.target.value)} />
              <Input placeholder="Label (e.g. Head Office / Auction)" value={senderLabel} onChange={event => setSenderLabel(event.target.value)} />
              <Button type="button" variant="outline" onClick={addSender} disabled={!senderValue.trim()}>Add sender</Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {senderConfigs.map(sender => <Badge key={sender.id} variant="secondary" className="gap-2">{sender.label || sender.emailOrDomain}<button type="button" onClick={() => removeSender(sender.id)} aria-label="Remove sender" className="ml-1 text-destructive">×</button></Badge>)}
              {senderConfigs.length === 0 && <span className="text-xs text-muted-foreground">No approved senders configured. Add Head Office and auction sender addresses before inward sync.</span>}
            </div>
          </div>
        )}
        <div className={`grid grid-cols-1 gap-3 ${lockDirection ? 'sm:grid-cols-3' : 'sm:grid-cols-4'}`}>
          {!lockDirection && <div className="space-y-1"><Label>Direction</Label><Select value={direction} onValueChange={(value: any) => setDirection(value)}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="INWARD">Inward – Head Office / senders</SelectItem><SelectItem value="OUTWARD">Outward – Sent mail</SelectItem></SelectContent></Select></div>}
          <div className="space-y-1"><Label>From date</Label><Input type="date" value={startDate} max={endDate} onChange={event => setStartDate(event.target.value)}/></div>
          <div className="space-y-1"><Label>To date</Label><Input type="date" value={endDate} min={startDate} onChange={event => setEndDate(event.target.value)}/></div>
          <div className="flex items-end"><Button className="w-full" onClick={sync} disabled={syncing || loading || !branchId || !startDate || !endDate || startDate > endDate}>{syncing ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <RefreshCw className="mr-2 h-4 w-4"/>} Sync Gmail</Button></div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Label>Filter</Label>
          <Select value={filter} onValueChange={setFilter}><SelectTrigger className="w-56"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="ALL">All categories and status</SelectItem><SelectItem value="NEEDS_REVIEW">Needs review</SelectItem>{categories.map(category => <SelectItem key={category} value={category}>{category}</SelectItem>)}</SelectContent></Select>
          <label className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
            <Checkbox checked={attachmentsOnly} onCheckedChange={checked => setAttachmentsOnly(checked === true)} />
            Only mail with attachments
          </label>
          <Button variant="outline" size="sm" onClick={() => setSelectedMailIds(current => current.length === selectableRecords.length ? [] : selectableRecords.map(record => record.id))} disabled={selectableRecords.length === 0}>
            {selectableRecords.length > 0 && selectableRecords.every(record => selectedMailIds.includes(record.id)) ? 'Clear selection' : 'Select all visible'}
          </Button>
          <Button size="sm" onClick={registerSelected} disabled={registering !== null || !selectedMailIds.some(id => selectableRecords.some(record => record.id === id))}>
            <CheckCircle2 className="mr-2 h-4 w-4"/>Register selected ({selectedMailIds.filter(id => selectableRecords.some(record => record.id === id)).length})
          </Button>
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>{loading ? <Loader2 className="h-4 w-4 animate-spin"/> : 'Refresh list'}</Button>
        </div>
        {visible.length === 0 ? <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">{loading ? 'Loading correspondence…' : records.length > 0 && attachmentsOnly ? 'Records exist, but none have attachments. Turn off “Only mail with attachments” to view email-only correspondence.' : records.length > 0 && filter !== 'ALL' ? 'No records match this category or status. Choose “All categories and status” to view the full Dak list.' : 'No Gmail Dak records in this date range. Sync an authorised mailbox to begin.'}</div> : (
          <div className="space-y-3">
            {visible.map(record => (
              <div key={record.id} className="rounded-lg border p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-3">
                    <Checkbox
                      checked={selectedMailIds.includes(record.id)}
                      disabled={record.status === 'REGISTERED'}
                      aria-label={`Select email ${record.gmailMessageId || record.id}`}
                      onCheckedChange={checked => setSelectedMailIds(current => checked === true ? [...new Set([...current, record.id])] : current.filter(id => id !== record.id))}
                    />
                    <div className="min-w-0">
                      <div className="font-semibold">{record.subject}</div>
                      <div className="text-xs text-muted-foreground">{record.direction === 'INWARD' ? 'From: ' + record.sender : 'To: ' + record.recipient} · {new Date(record.emailReceivedAt).toLocaleString()}</div>
                      {record.gmailMessageId && <div className="mt-1 break-all font-mono text-[10px] text-muted-foreground">Mail ID: {record.gmailMessageId}</div>}
                    </div>
                  </div>
                  <div className="flex gap-2"><Badge variant={record.urgency === 'URGENT' ? 'destructive' : 'secondary'}>{record.urgency}</Badge><Badge variant="outline">{record.status}</Badge></div>
                </div>
                <div className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
                  <div><span className="text-muted-foreground">Category:</span> {record.category}</div>
                  <div><span className="text-muted-foreground">Purpose:</span> {record.suggestedPurpose}</div>
                  <div><span className="text-muted-foreground">Letter ref/date:</span> {record.letterNumber || '—'} / {record.letterDate || '—'}</div>
                </div>
                {record.extractedText && <details className="rounded-md bg-muted/40 px-3 py-2">
                  <summary className="cursor-pointer text-xs font-semibold">Original email text</summary>
                  <p className="mt-2 whitespace-pre-wrap break-words text-xs text-muted-foreground">{record.extractedText}</p>
                </details>}
                <div className="flex flex-wrap gap-2">
                  {record.attachments.map((attachment, index) => (
                    <Button key={attachment.storagePath || `${record.id}-attachment-${index}`} size="sm" variant="outline" onClick={() => showAttachment(record, attachment)}>
                      <FileText className="mr-1 h-3.5 w-3.5"/>{attachment.filename}{!attachment.storagePath && <span className="ml-1 text-amber-700">· open from Gmail</span>}
                    </Button>
                  ))}
                  {record.gmailMessageId && <Button asChild size="sm" variant="outline"><a href={`https://mail.google.com/mail/u/0/#all/${encodeURIComponent(record.gmailMessageId)}`} target="_blank" rel="noreferrer"><ExternalLink className="mr-1 h-3.5 w-3.5"/>Open in Gmail</a></Button>}
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setForwardRecord(record)}
                    disabled={!canForward}
                    title={canForward ? 'Forward this received mail to an office with attachments and raise a pending duty order' : 'Your role can read Dak but cannot dispatch official correspondence.'}
                  >
                    <Send className="mr-2 h-4 w-4" />Forward to office
                  </Button>
                  <Button size="sm" onClick={() => register(record)} disabled={registering === record.id || record.status === 'REGISTERED'}>{registering === record.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <CheckCircle2 className="mr-2 h-4 w-4"/>}{record.status === 'REGISTERED' ? 'Registered' : record.direction === 'INWARD' ? 'Review & register inward' : 'Mark outward reviewed'}</Button>
                </div>
              </div>
            ))}
          </div>
        )}
        <ForwardDakToOfficeDialog
          open={forwardRecord !== null}
          onOpenChange={(nextOpen) => { if (!nextOpen) setForwardRecord(null); }}
          record={forwardRecord}
          branchId={branchId}
          onForwarded={load}
        />
        <Dialog open={preview !== null} onOpenChange={(open) => { if (!open) { setPreview(null); setPreviewUrl(''); } }}>
          <DialogContent className="max-h-[92vh] max-w-5xl overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{preview?.attachment.filename || 'Letter preview'}</DialogTitle>
              <DialogDescription>
                Letter No.: {preview?.record.letterNumber || 'Not detected'} · Letter Date: {preview?.record.letterDate || 'Not detected'}
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" onClick={copyLetterReference} disabled={!preview}><Copy className="mr-2 h-4 w-4"/>Copy letter reference</Button>
              <Button type="button" size="sm" onClick={savePreviewToDrive} disabled={!previewAttachmentId || savingPreviewToDrive || !preview?.record.connectionId}>
                {savingPreviewToDrive ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <HardDrive className="mr-2 h-4 w-4"/>}Save to Drive
              </Button>
              {preview?.record.gmailMessageId && <Button asChild size="sm" variant="outline"><a href={`https://mail.google.com/mail/u/0/#all/${encodeURIComponent(preview.record.gmailMessageId)}`} target="_blank" rel="noreferrer"><ExternalLink className="mr-2 h-4 w-4"/>Open in Gmail</a></Button>}
            </div>
            <div className="flex min-h-[45vh] items-center justify-center rounded-lg border bg-muted/20 p-3">
              {previewLoading ? <Loader2 className="h-8 w-8 animate-spin text-muted-foreground"/> : previewUrl ? (
                preview?.attachment.mimeType.startsWith('image/') ? <img src={previewUrl} alt={preview.attachment.filename} className="max-h-[68vh] max-w-full object-contain"/> :
                preview?.attachment.mimeType === 'application/pdf' ? <iframe src={previewUrl} title={preview.attachment.filename} className="h-[68vh] w-full rounded-md"/> :
                <a className="text-sm font-semibold underline" href={previewUrl} download={preview?.attachment.filename}>Download {preview?.attachment.filename}</a>
              ) : <p className="text-sm text-muted-foreground">Could not load the original attachment from Gmail.</p>}
            </div>
          </DialogContent>
        </Dialog>
        <p className="text-xs text-muted-foreground">OCR is attempted for image attachments when GOOGLE_CLOUD_VISION_API_KEY is configured. PDFs are retained as originals and marked for PDF OCR; no extracted or inferred values are treated as approved facts.</p>
      </CardContent>
    </Card>
  );
}
