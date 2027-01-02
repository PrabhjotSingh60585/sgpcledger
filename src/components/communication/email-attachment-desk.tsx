'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import {
  Mail,
  Paperclip,
  HardDrive,
  Download,
  ExternalLink,
  Search,
  RefreshCw,
  FolderArchive,
  Tag,
  ShieldCheck,
  CheckCircle2,
  Calendar,
  Eye,
  Loader2,
  FileText,
  Inbox,
  Filter,
} from 'lucide-react';
import type { GmailMessageItem } from '@/lib/gmail/gmail-types';
import { sanitizeHtmlForDisplay } from '@/lib/safe-html';

interface EmailAttachmentDeskProps {
  onComposeClick?: () => void;
}

export function EmailAttachmentDesk({ onComposeClick }: EmailAttachmentDeskProps) {
  const { currentUser, currentBranchId } = useData();
  const { toast } = useToast();

  const [messages, setMessages] = React.useState<GmailMessageItem[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [connectionId, setConnectionId] = React.useState<string>('');
  const [searchQuery, setSearchQuery] = React.useState<string>('');
  const [selectedCategory, setSelectedCategory] = React.useState<string>('ALL');

  // Selected message for attachment inspection
  const [activeMessage, setActiveMessage] = React.useState<GmailMessageItem | null>(null);
  const [activeBodyHtml, setActiveBodyHtml] = React.useState<string>('');
  const [isDetailLoading, setIsDetailLoading] = React.useState(false);

  // Drive Save Modal State
  const [saveDriveModalOpen, setSaveDriveModalOpen] = React.useState(false);
  const [selectedAttachment, setSelectedAttachment] = React.useState<any>(null);
  const [driveCategory, setDriveCategory] = React.useState('General Administration');
  const [driveCustomCategory, setDriveCustomCategory] = React.useState('');
  const [driveNotes, setDriveNotes] = React.useState('');
  const [isSavingToDrive, setIsSavingToDrive] = React.useState(false);

  // 1. Fetch available Gmail connections and their messages
  const fetchInbox = React.useCallback(async () => {
    setIsLoading(true);
    try {
      // Fetch branch connection id
      const token = currentUser ? await currentUser.getIdToken() : '';
      const accRes = await fetch('/api/gmail/accounts', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const accData = await accRes.json();
      const conns = accData?.accounts || [];
      const primaryConn = conns.find((c: any) => c.status === 'Connected') || conns[0];

      if (primaryConn) {
        setConnectionId(primaryConn.id);
        const queryParams = new URLSearchParams({
          connectionId: primaryConn.id,
          maxResults: '30',
        });
        const msgRes = await fetch(`/api/gmail/messages?${queryParams.toString()}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const msgData = await msgRes.json();
        if (msgData.success && Array.isArray(msgData.messages)) {
          setMessages(msgData.messages);
        }
      }
    } catch (err: unknown) {
      console.warn('Could not load email list in sandbox:', err);
    } finally {
      setIsLoading(false);
    }
  }, [currentUser]);

  React.useEffect(() => {
    fetchInbox();
  }, [fetchInbox]);

  // Load message detail & attachments without opening Gmail
  const handleOpenMessage = async (msg: GmailMessageItem) => {
    setActiveMessage(msg);
    setIsDetailLoading(true);
    try {
      const token = currentUser ? await currentUser.getIdToken() : '';
      const res = await fetch('/api/gmail/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          connectionId: connectionId || 'default',
          messageId: msg.id,
        }),
      });
      const data = await res.json();
      if (data.success) {
        if (data.message) setActiveMessage(data.message);
        if (data.bodyHtml) setActiveBodyHtml(data.bodyHtml);
      }
    } catch (err: unknown) {
      toast({ title: 'Detail load failed', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    } finally {
      setIsDetailLoading(false);
    }
  };

  // Save selected attachment directly into Google Drive
  const handleSaveAttachmentToDrive = async () => {
    if (!activeMessage || !selectedAttachment) return;
    const finalCategory = driveCustomCategory.trim() || driveCategory;
    setIsSavingToDrive(true);
    try {
      const token = currentUser ? await currentUser.getIdToken() : '';
      const res = await fetch('/api/gmail/attachment/save-drive', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          connectionId: connectionId || 'central',
          messageId: activeMessage.id,
          attachmentId: selectedAttachment.attachmentId,
          filename: selectedAttachment.filename,
          mimeType: selectedAttachment.mimeType,
          category: finalCategory,
          notes: driveNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save to Google Drive.');
      }

      toast({
        title: 'Saved to Google Drive',
        description: `Attachment "${selectedAttachment.filename}" filed under "${finalCategory}" in SGPC Ledger Drive.`,
      });
      setSaveDriveModalOpen(false);
      setDriveNotes('');
      setDriveCustomCategory('');
    } catch (err: unknown) {
      toast({
        title: 'Save to Drive Failed',
        description: (err instanceof Error ? err.message : String(err)),
        variant: 'destructive',
      });
    } finally {
      setIsSavingToDrive(false);
    }
  };

  // Filter messages
  const filteredMessages = React.useMemo(() => {
    return messages.filter((m) => {
      if (selectedCategory === 'WITH_ATTACHMENTS' && !m.hasAttachments) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchSubj = m.subject.toLowerCase().includes(q);
        const matchFrom = m.from.toLowerCase().includes(q);
        const matchSnippet = (m.snippet || '').toLowerCase().includes(q);
        return matchSubj || matchFrom || matchSnippet;
      }
      return true;
    });
  }, [messages, selectedCategory, searchQuery]);

  return (
    <div className="space-y-6">
      {/* Search and Quick Filters */}
      <Card className="border-slate-200 dark:border-slate-800 shadow-sm">
        <CardHeader className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-black flex items-center gap-2">
                <Mail className="w-4 h-4 text-sky-600" />
                Institutional Email &amp; Attachment Manager
              </CardTitle>
              <CardDescription className="text-xs">
                Inspect institutional incoming emails, preview attachments directly, and store required files straight into your connected Google Drive.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={fetchInbox}
                disabled={isLoading}
                className="rounded-xl text-xs font-bold h-9 gap-1.5 shadow-xs"
              >
                <RefreshCw className={isLoading ? 'w-3.5 h-3.5 animate-spin' : 'w-3.5 h-3.5'} />
                Refresh Mail
              </Button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-2 pt-3">
            <div className="relative w-full sm:w-96">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search subject, sender email, correspondence content..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-9 text-xs rounded-xl"
              />
            </div>
            <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto">
              <Button
                size="sm"
                variant={selectedCategory === 'ALL' ? 'default' : 'outline'}
                onClick={() => setSelectedCategory('ALL')}
                className="rounded-xl text-xs font-bold h-8"
              >
                All Emails ({messages.length})
              </Button>
              <Button
                size="sm"
                variant={selectedCategory === 'WITH_ATTACHMENTS' ? 'default' : 'outline'}
                onClick={() => setSelectedCategory('WITH_ATTACHMENTS')}
                className="rounded-xl text-xs font-bold h-8 gap-1.5"
              >
                <Paperclip className="w-3 h-3 text-sky-500" />
                With Attachments ({messages.filter((m) => m.hasAttachments).length})
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {isLoading ? (
            <div className="py-16 text-center space-y-3">
              <Loader2 className="w-7 h-7 animate-spin mx-auto text-sky-600" />
              <p className="text-xs font-semibold text-slate-500">Checking institutional mail desk...</p>
            </div>
          ) : filteredMessages.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <div className="p-3 bg-slate-100 dark:bg-slate-800 rounded-full w-12 h-12 mx-auto flex items-center justify-center text-slate-400">
                <Inbox className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                No matching correspondence found
              </h4>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                Official institutional incoming emails with attachments will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredMessages.map((msg) => (
                <div
                  key={msg.id}
                  onClick={() => handleOpenMessage(msg)}
                  className="p-4 sm:p-5 hover:bg-slate-50/80 dark:hover:bg-slate-900/50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer group"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="p-2.5 bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-900/50 rounded-xl text-sky-700 dark:text-sky-400 shrink-0 mt-0.5">
                      <Mail className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        {msg.hasAttachments && (
                          <Badge className="bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950 dark:text-sky-300 text-[10px] font-black gap-1">
                            <Paperclip className="w-2.5 h-2.5" />
                            Attachment Attached
                          </Badge>
                        )}
                        <span className="text-[10px] text-slate-400 flex items-center gap-1 font-mono">
                          <Calendar className="w-3 h-3" />
                          {msg.date ? msg.date.slice(0, 10) : ''}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate group-hover:text-primary transition-colors">
                        {msg.subject}
                      </h4>
                      <p className="text-xs text-slate-500 line-clamp-1">
                        <strong>From:</strong> {msg.from}
                      </p>
                      <p className="text-xs text-slate-400 line-clamp-1">
                        {msg.snippet}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    <Button
                      variant="outline"
                      size="sm"
                      className="rounded-xl text-xs font-bold h-8 gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5 text-slate-500" />
                      View Attachments
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* In-App Email & Attachment Viewer Dialog (No Gmail popup) */}
      {activeMessage && (
        <Dialog open={Boolean(activeMessage)} onOpenChange={() => setActiveMessage(null)}>
          <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto rounded-3xl p-6 sm:p-7">
            <DialogHeader>
              <div className="flex items-center justify-between border-b pb-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Institutional Email &amp; Document Inspector
                </span>
                {activeMessage.hasAttachments && (
                  <Badge className="bg-sky-600 text-white text-[10px] font-black gap-1">
                    <Paperclip className="w-3 h-3" /> Attachments Available
                  </Badge>
                )}
              </div>
              <DialogTitle className="text-base sm:text-lg font-black pt-2 text-slate-900 dark:text-slate-100">
                {activeMessage.subject}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                From: <strong>{activeMessage.from}</strong> · {activeMessage.date ? activeMessage.date.slice(0, 16) : ''}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 pt-2">
              {/* Attachments Section with Save to Google Drive button */}
              {activeMessage.attachments && activeMessage.attachments.length > 0 && (
                <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-4 space-y-3 dark:border-sky-900 dark:bg-sky-950/40">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-black text-sky-900 dark:text-sky-300">
                      <Paperclip className="h-4 w-4" />
                      <span>Email Attachments ({activeMessage.attachments.length})</span>
                    </div>
                    <span className="text-[10px] text-sky-700 dark:text-sky-400 font-semibold">
                      Save directly to Google Drive
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {activeMessage.attachments.map((att, idx) => (
                      <div
                        key={`${att.filename}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-xs dark:border-slate-800 dark:bg-slate-900"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-slate-800 dark:text-slate-200 truncate">
                            {att.filename}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            {att.size ? `${Math.max(1, Math.round(att.size / 1024))} KB` : 'Document file'}
                          </p>
                        </div>

                        <Button
                          size="sm"
                          onClick={() => {
                            setSelectedAttachment(att);
                            setSaveDriveModalOpen(true);
                          }}
                          className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] h-8 px-3 rounded-lg gap-1.5 shrink-0 shadow-xs"
                        >
                          <HardDrive className="w-3.5 h-3.5" />
                          Save to Drive
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Message Body Content */}
              <div className="rounded-2xl border p-4 bg-white dark:bg-slate-900 space-y-2">
                <span className="text-[10px] font-black uppercase text-slate-400">Message Body</span>
                {isDetailLoading ? (
                  <div className="py-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" /> Loading email text...
                  </div>
                ) : activeBodyHtml ? (
                  <div
                    className="text-xs leading-relaxed overflow-x-auto max-h-80 text-slate-800 dark:text-slate-200"
                    dangerouslySetInnerHTML={{ __html: sanitizeHtmlForDisplay(activeBodyHtml) }}
                  />
                ) : (
                  <p className="text-xs text-slate-600 whitespace-pre-line leading-relaxed">
                    {activeMessage.snippet}
                  </p>
                )}
              </div>
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button variant="outline" onClick={() => setActiveMessage(null)} className="rounded-xl text-xs font-bold">
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Save Attachment to Google Drive with Requirements Dialog */}
      {selectedAttachment && (
        <Dialog open={saveDriveModalOpen} onOpenChange={setSaveDriveModalOpen}>
          <DialogContent className="max-w-lg rounded-3xl p-6 sm:p-7">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base font-black">
                <HardDrive className="h-5 w-5 text-emerald-600" />
                Save Attachment to Google Drive
              </DialogTitle>
              <DialogDescription className="text-xs">
                File this attachment into your institution&apos;s Google Drive under a designated category with complete classification info.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2 text-xs">
              <div className="rounded-xl border bg-muted/30 p-3 space-y-1">
                <div><strong>File:</strong> {selectedAttachment.filename}</div>
                <div><strong>Source Email:</strong> {activeMessage?.subject}</div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-bold">Designated Storage Category / Folder</Label>
                <Select value={driveCategory} onValueChange={setDriveCategory}>
                  <SelectTrigger className="h-10 rounded-xl text-xs font-medium">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="General Administration" className="text-xs">General Administration</SelectItem>
                    <SelectItem value="Audit & Accounts" className="text-xs">Audit &amp; Accounts Inquiry</SelectItem>
                    <SelectItem value="Purchasing & Bills" className="text-xs">Purchasing &amp; Store Bills</SelectItem>
                    <SelectItem value="Legal & Land Matters" className="text-xs">Legal &amp; Land Matters</SelectItem>
                    <SelectItem value="Staff & HR Circulars" className="text-xs">Staff &amp; HR Records</SelectItem>
                    <SelectItem value="Head Office Directives" className="text-xs">Head Office Directives</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-bold">Or Custom Project / Purpose Name</Label>
                <Input
                  value={driveCustomCategory}
                  onChange={(e) => setDriveCustomCategory(e.target.value)}
                  placeholder="e.g. Gurdwara Sahib Renovation / Annual Audit 2026"
                  className="h-10 rounded-xl text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-bold">Requirement Notes &amp; Audit Reference</Label>
                <Input
                  value={driveNotes}
                  onChange={(e) => setDriveNotes(e.target.value)}
                  placeholder="e.g. Supporting document for Ledger Entry #402"
                  className="h-10 rounded-xl text-xs"
                />
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button
                variant="outline"
                onClick={() => setSaveDriveModalOpen(false)}
                disabled={isSavingToDrive}
                className="rounded-xl text-xs font-bold"
              >
                Cancel
              </Button>
              <Button
                onClick={handleSaveAttachmentToDrive}
                disabled={isSavingToDrive}
                className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs h-9 px-5 gap-1.5 shadow-md"
              >
                <HardDrive className="w-3.5 h-3.5" />
                {isSavingToDrive ? 'Saving into Drive...' : 'Save into Google Drive'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
