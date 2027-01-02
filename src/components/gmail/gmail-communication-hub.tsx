'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import {
  Mail,
  Send,
  Inbox,
  FileText,
  Search,
  Paperclip,
  RefreshCw,
  Clock,
  Sparkles,
  User,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Tag,
  Building,
} from 'lucide-react';
import type { GmailMessageItem, GmailConnectionRecord } from '@/lib/gmail/gmail-types';
import { sanitizeHtmlForDisplay } from '@/lib/safe-html';

export function GmailCommunicationHub({ autoCompose = false, onAutoComposeHandled }: { autoCompose?: boolean; onAutoComposeHandled?: () => void }) {
  const { currentBranchId, currentUserProfile, currentUser } = useData();
  const { toast } = useToast();

  const [connections, setConnections] = React.useState<Omit<GmailConnectionRecord, 'encryptedRefreshToken'>[]>([]);
  const [activeConnectionId, setActiveConnectionId] = React.useState<string>('');
  const [messages, setMessages] = React.useState<GmailMessageItem[]>([]);
  const [selectedMessage, setSelectedMessage] = React.useState<GmailMessageItem | null>(null);
  const [selectedMessageHtml, setSelectedMessageHtml] = React.useState<string>('');
  const [isLoadingMessages, setIsLoadingMessages] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');
  const currentYear = new Date().getFullYear();
  const fyStart = new Date().getMonth() >= 3 ? currentYear : currentYear - 1;
  const [startDate, setStartDate] = React.useState(fyStart + '-04-01');
  const [endDate, setEndDate] = React.useState((fyStart + 1) + '-03-31');
  const [activeFolder, setActiveFolder] = React.useState<'inbox' | 'sent' | 'drafts' | 'circulars'>('inbox');

  // Compose state
  const [isComposeOpen, setIsComposeOpen] = React.useState(false);
  React.useEffect(() => { if (autoCompose) { setIsComposeOpen(true); onAutoComposeHandled?.(); } }, [autoCompose, onAutoComposeHandled]);
  const [composeTo, setComposeTo] = React.useState('');
  const [composeCc, setComposeCc] = React.useState('');
  const [composeBcc, setComposeBcc] = React.useState('');
  const [composeSubject, setComposeSubject] = React.useState('');
  const [composeBody, setComposeBody] = React.useState('');
  const [composeAttachments, setComposeAttachments] = React.useState<Array<{ filename: string; mimeType: string; base64Content: string; size: number }>>([]);
  const [isSending, setIsSending] = React.useState(false);

  const branchId = currentBranchId || currentUserProfile?.branchId || 'central';
  const getAuthHeaders = React.useCallback(async () => {
    if (!currentUser) throw new Error('Sign in is required.');
    return { Authorization: 'Bearer ' + await currentUser.getIdToken(), 'Content-Type': 'application/json' };
  }, [currentUser]);

  // Load branch connections
  React.useEffect(() => {
    if (!currentUser) return;
    async function loadAccounts() {
      try {
        const res = await fetch(`/api/gmail/accounts?branchId=${encodeURIComponent(branchId)}`, { headers: await getAuthHeaders() });
        const data = await res.json();
        if (data.success && data.accounts?.length > 0) {
          setConnections(data.accounts);
          setActiveConnectionId(data.accounts[0].id);
        }
      } catch (err) {
        console.error('Failed to load accounts for mail hub:', err);
      }
    }
    loadAccounts();
  }, [branchId, currentUser, getAuthHeaders]);

  // Load messages whenever connection or folder or search changes
  const fetchMessages = React.useCallback(async () => {
    if (!activeConnectionId) return;
    try {
      setIsLoadingMessages(true);
      let q = searchQuery;
      if (activeFolder === 'sent') q = `label:SENT ${searchQuery}`.trim();
      else if (activeFolder === 'drafts') q = `label:DRAFT ${searchQuery}`.trim();
      else if (activeFolder === 'circulars') q = `(circular OR announcement OR notification) ${searchQuery}`.trim();
      const from = new Date(startDate + 'T00:00:00Z'); from.setUTCDate(from.getUTCDate() - 1);
      const to = new Date(endDate + 'T00:00:00Z'); to.setUTCDate(to.getUTCDate() + 1);
      const gmailDate = (date: Date) => date.toISOString().slice(0, 10).replace(/-/g, '/');
      q = [q, 'after:' + gmailDate(from), 'before:' + gmailDate(to)].filter(Boolean).join(' ');

      const params = new URLSearchParams({ connectionId: activeConnectionId, q, startDate, endDate });
      const res = await fetch('/api/gmail/messages?' + params.toString(), { headers: await getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setMessages(data.messages || []);
      } else {
        toast({ variant: 'destructive', title: 'Mail Sync', description: data.error || 'Failed to fetch emails.' });
      }
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (err instanceof Error ? err.message : String(err)) });
    } finally {
      setIsLoadingMessages(false);
    }
  }, [activeConnectionId, activeFolder, searchQuery, startDate, endDate, toast, getAuthHeaders]);

  React.useEffect(() => {
    fetchMessages();
  }, [fetchMessages]);

  // Load message body when clicked
  const handleSelectMessage = async (msg: GmailMessageItem) => {
    setSelectedMessage(msg);
    setSelectedMessageHtml('');
    try {
      const res = await fetch('/api/gmail/messages', {
        method: 'POST',
        headers: await getAuthHeaders(),
        body: JSON.stringify({ connectionId: activeConnectionId, messageId: msg.id }),
      });
      const data = await res.json();
      if (data.success && data.bodyHtml) {
        setSelectedMessageHtml(data.bodyHtml);
      }
    } catch (err) {
      console.error('Failed to load email details:', err);
    }
  };

  // Read compose attachments using the same guarded limits as official Dak forwarding.
  const handleComposeFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const accepted: Array<{ filename: string; mimeType: string; base64Content: string; size: number }> = [];
    for (const file of Array.from(files).slice(0, 5)) {
      if (file.size > 15 * 1024 * 1024) {
        toast({ variant: 'destructive', title: 'Attachment too large', description: `${file.name} exceeds the 15 MB mailing limit.` });
        continue;
      }
      const base64Content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => { const value = String(reader.result || ''); resolve(value.slice(value.indexOf(',') + 1)); };
        reader.onerror = () => reject(new Error(`Unable to read ${file.name}.`));
        reader.readAsDataURL(file);
      }).catch((error: Error) => {
        toast({ variant: 'destructive', title: 'Attachment not read', description: error.message });
        return '';
      });
      if (base64Content) accepted.push({ filename: file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120), mimeType: file.type || 'application/octet-stream', base64Content, size: file.size });
    }
    if (accepted.length) setComposeAttachments(current => [...current, ...accepted].slice(0, 5));
  };

  // Send email
  const handleSendEmail = async () => {
    if (!composeTo || !composeSubject || !composeBody) {
      toast({ variant: 'destructive', title: 'Missing Fields', description: 'Recipient, subject, and message are required.' });
      return;
    }

    try {
      setIsSending(true);
      const res = await fetch('/api/gmail/send', {
        method: 'POST',
        headers: await getAuthHeaders(),
        body: JSON.stringify({
          connectionId: activeConnectionId,
          to: composeTo.split(/[,;\s]+/).map(s => s.trim()).filter(Boolean),
          cc: composeCc.split(/[,;\s]+/).map(s => s.trim()).filter(Boolean),
          bcc: composeBcc.split(/[,;\s]+/).map(s => s.trim()).filter(Boolean),
          subject: composeSubject,
          body: composeBody,
          attachments: composeAttachments.map(({ filename, mimeType, base64Content }) => ({ filename, mimeType, base64Content })),
        }),
      });
      const data = await res.json();
      if (data.success) {
        toast({ title: 'Email Sent 🚀', description: 'Institutional email dispatched via Gmail API.' });
        setIsComposeOpen(false);
        setComposeTo('');
        setComposeCc('');
        setComposeBcc('');
        setComposeSubject('');
        setComposeBody('');
        setComposeAttachments([]);
        fetchMessages();
      } else {
        toast({ variant: 'destructive', title: 'Failed to Send', description: data.error || 'Could not send email.' });
      }
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (err instanceof Error ? err.message : String(err)) });
    } finally {
      setIsSending(false);
    }
  };

  const applyTemplate = (type: 'circular' | 'fee' | 'memo') => {
    if (type === 'circular') {
      setComposeSubject('SGPC Ledger Institutional Circular: Academic & Administrative Notice');
      setComposeBody(
        `<p>Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh.</p>
        <p>This is an official administrative circular from SGPC Directorate for all faculty and branch staff members.</p>
        <p><strong>Subject:</strong> Institutional Calendar Compliance & Period Schedule</p>
        <p>Kindly ensure all department records and attendance logs are updated in SGPC Ledger.</p>
        <br/><p>With Gurmat Regards,<br/><strong>SGPC Ledger Institutional Directorate</strong></p>`
      );
    } else if (type === 'fee') {
      setComposeSubject('SGPC Ledger Educational Institution: Student Fee Schedule Reminder');
      setComposeBody(
        `<p>Dear Parent,</p>
        <p>This is a gentle reminder regarding the upcoming term fee installment for Session 2026-27.</p>
        <p>You can review detailed fee breakdown and download official stamped receipts via the <strong>SGPC Ledger Parent & Student Portal</strong>.</p>
        <br/><p>Regards,<br/><strong>Accounts & Fee Department</strong></p>`
      );
    } else {
      setComposeSubject('Internal Administrative Memorandum: Duty Allotment');
      setComposeBody(
        `<p>Respected Principal & Branch Heads,</p>
        <p>Please note the duty allocation and inspection schedule as approved by Central Education Committee.</p>
        <br/><p>Yours sincerely,<br/><strong>Central Oversight Office</strong></p>`
      );
    }
  };

  if (connections.length === 0) {
    return (
      <Card className="rounded-3xl border-dashed p-10 text-center max-w-2xl mx-auto bg-slate-50 dark:bg-slate-900/50">
        <Mail className="h-16 w-16 text-primary mx-auto mb-4 opacity-50" />
        <h3 className="text-lg font-black text-slate-900 dark:text-slate-100">No Connected Gmail Account</h3>
        <p className="text-xs text-muted-foreground mt-2 max-w-md mx-auto">
          To read and send institutional emails through Google Workspace or Gmail, connect a branch Gmail account in the <b>Gmail Connection Centre</b> tab.
        </p>
      </Card>
    );
  }

  return (
    <div className="w-full max-w-7xl mx-auto space-y-4">
      {/* ── Control Bar ──────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border shadow-sm">
        <div className="flex items-center gap-3">
          <Label className="text-xs font-bold text-muted-foreground">Account:</Label>
          <Select value={activeConnectionId} onValueChange={setActiveConnectionId}>
            <SelectTrigger className="w-64 h-9 font-bold text-xs rounded-xl">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              {connections.map(c => (
                <SelectItem key={c.id} value={c.id} className="font-bold text-xs">
                  {c.email} ({c.institutionName || 'Branch'})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={() => setIsComposeOpen(true)}
            className="rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-white font-black text-xs h-9 px-4 gap-1.5 shadow-sm"
          >
            <Send className="h-3.5 w-3.5" />
            Compose Email
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={fetchMessages}
            disabled={isLoadingMessages}
            className="rounded-xl h-9 px-3 gap-1.5 text-xs font-bold"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoadingMessages ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* ── Email Interface Layout: Left Folders + List, Right Reading Pane ───── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start min-h-[600px]">
        {/* Navigation Sidebar & Mail List (5 cols on lg) */}
        <div className="lg:col-span-5 space-y-3">
          {/* Folders Tab Strip */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            {[
              { id: 'inbox', label: 'Inbox', icon: Inbox },
              { id: 'sent', label: 'Sent', icon: Send },
              { id: 'drafts', label: 'Drafts', icon: FileText },
              { id: 'circulars', label: 'Circulars', icon: Tag },
            ].map(f => {
              const Icon = f.icon;
              return (
                <button
                  key={f.id}
                  onClick={() => { setActiveFolder(f.id as any); setSelectedMessage(null); }}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-bold rounded-lg transition-all ${
                    activeFolder === f.id
                      ? 'bg-white dark:bg-slate-900 text-primary shadow-xs'
                      : 'text-muted-foreground hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  <span>{f.label}</span>
                </button>
              );
            })}
          </div>

          {/* Search and mandatory date range */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_180px_180px]">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Search sender, subject or keyword…" className="pl-9 h-9 text-xs rounded-xl font-medium" />
            </div>
            <div className="space-y-1"><Label className="text-[10px]">From date</Label><Input type="date" value={startDate} max={endDate} onChange={e => setStartDate(e.target.value)} className="h-9 text-xs"/></div>
            <div className="space-y-1"><Label className="text-[10px]">To date</Label><Input type="date" value={endDate} min={startDate} onChange={e => setEndDate(e.target.value)} className="h-9 text-xs"/></div>
          </div>

          {/* Messages List Card */}
          <Card className="rounded-2xl border shadow-sm max-h-[550px] overflow-y-auto custom-scrollbar bg-white dark:bg-slate-900">
            {messages.length === 0 && !isLoadingMessages && (
              <div className="p-8 text-center text-xs text-muted-foreground font-medium">
                No messages found in this folder.
              </div>
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {messages.map(msg => {
                const isSelected = selectedMessage?.id === msg.id;
                return (
                  <div
                    key={msg.id}
                    onClick={() => handleSelectMessage(msg)}
                    className={`p-3 cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                      isSelected ? 'bg-primary/5 border-l-4 border-l-primary' : ''
                    } ${!msg.isRead ? 'font-black' : ''}`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground mb-1">
                      <span className="font-bold text-slate-800 dark:text-slate-200 truncate max-w-[200px]" title={msg.from}>
                        {msg.from.replace(/<.*>/, '').trim()}
                      </span>
                      <span className="shrink-0 text-[10px]">
                        {new Date(msg.date).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate mb-1">
                      {msg.subject}
                    </p>
                    <p className="text-[11px] text-muted-foreground line-clamp-1 font-normal">
                      {msg.snippet}
                    </p>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>

        {/* Reading Pane (7 cols on lg) */}
        <div className="lg:col-span-7">
          {selectedMessage ? (
            <Card className="rounded-2xl border shadow-sm p-6 bg-white dark:bg-slate-900 space-y-4 min-h-[550px]">
              <div className="border-b pb-4 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-lg font-black text-slate-900 dark:text-slate-100 leading-snug">
                    {selectedMessage.subject}
                  </h2>
                  <Badge variant="outline" className="text-[10px] font-bold shrink-0">
                    {new Date(selectedMessage.date).toLocaleString('en-IN')}
                  </Badge>
                </div>
                <div className="text-xs text-muted-foreground space-y-0.5 font-medium">
                  <p><b>From:</b> {selectedMessage.from}</p>
                  <p><b>To:</b> {Array.isArray(selectedMessage.to) ? selectedMessage.to.join(', ') : selectedMessage.to}</p>
                </div>
              </div>

              {/* Decoded Body */}
              <div className="prose dark:prose-invert max-w-none text-xs text-slate-800 dark:text-slate-200 leading-relaxed overflow-x-auto">
                {selectedMessageHtml ? (
                  <div dangerouslySetInnerHTML={{ __html: sanitizeHtmlForDisplay(selectedMessageHtml) }} />
                ) : (
                  <p className="whitespace-pre-wrap">{selectedMessage.snippet}</p>
                )}
              </div>
            </Card>
          ) : (
            <Card className="rounded-2xl border-dashed p-12 text-center h-[550px] flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-900/50">
              <Mail className="h-12 w-12 text-slate-300 dark:text-slate-600 mb-3" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-300">Select an email to read</p>
              <p className="text-xs text-muted-foreground mt-1">Choose any message from the list on the left to preview.</p>
            </Card>
          )}
        </div>
      </div>

      {/* ── Compose Modal with Templates ──────────────────────────────────────── */}
      <Dialog open={isComposeOpen} onOpenChange={setIsComposeOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-black flex items-center gap-2">
              <Send className="h-4 w-4 text-primary" /> Compose Institutional Mail
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Template Buttons */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Apply Template:</span>
              <Button type="button" variant="outline" size="sm" onClick={() => applyTemplate('circular')} className="h-7 text-[11px] rounded-lg">
                Official Circular
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => applyTemplate('fee')} className="h-7 text-[11px] rounded-lg">
                Fee Reminder
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => applyTemplate('memo')} className="h-7 text-[11px] rounded-lg">
                Admin Memo
              </Button>
            </div>

            <div>
              <Label className="text-xs font-bold">To (Recipients, comma separated):</Label>
              <Input
                value={composeTo}
                onChange={e => setComposeTo(e.target.value)}
                placeholder="principal@sgpc.edu, accounts@sgpc.edu"
                className="mt-1 h-9 rounded-xl text-xs font-medium"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-bold">Copy (CC) — optional:</Label>
                <Input value={composeCc} onChange={e => setComposeCc(e.target.value)} placeholder="secretary@sgpc.org" className="mt-1 h-10 rounded-full text-xs" />
              </div>
              <div>
                <Label className="text-xs font-bold">Blind Copy (BCC) — optional:</Label>
                <Input value={composeBcc} onChange={e => setComposeBcc(e.target.value)} placeholder="records@sgpc.org" className="mt-1 h-10 rounded-full text-xs" />
              </div>
            </div>

            <div>
              <Label className="text-xs font-bold">Subject:</Label>
              <Input
                value={composeSubject}
                onChange={e => setComposeSubject(e.target.value)}
                placeholder="Institutional Circular / Notice Title"
                className="mt-1 h-9 rounded-xl text-xs font-medium"
              />
            </div>

            <div>
              <Label className="text-xs font-bold">Email Content (HTML / Plain Text):</Label>
              <Textarea
                rows={8}
                value={composeBody}
                onChange={e => setComposeBody(e.target.value)}
                placeholder="Write message content here…"
                className="mt-1 rounded-xl text-xs font-medium font-sans"
              />
            </div>

            <div className="rounded-2xl border p-3 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold"><Paperclip className="h-4 w-4 text-primary" /> Attachments to send</div>
              <p className="text-[10px] text-muted-foreground">Attach up to 5 files, maximum 15 MB each.</p>
              {composeAttachments.map((file, index) => (
                <div key={`${file.filename}-${index}`} className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2 text-xs">
                  <span className="truncate">{file.filename} · {Math.max(1, Math.round(file.size / 1024))} KB</span>
                  <button type="button" className="text-destructive font-semibold" onClick={() => setComposeAttachments(current => current.filter((_, i) => i !== index))}>Remove</button>
                </div>
              ))}
              <Input type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.csv,.txt" onChange={event => { void handleComposeFiles(event.target.files); event.target.value = ''; }} className="text-xs rounded-full" />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="ghost" onClick={() => setIsComposeOpen(false)} className="rounded-xl text-xs font-bold">
              Cancel
            </Button>
            <Button
              onClick={handleSendEmail}
              disabled={isSending}
              className="rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-white font-black text-xs px-5 gap-1.5"
            >
              {isSending ? 'Sending…' : <><Send className="h-3.5 w-3.5" /> Dispatch Email</>}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

