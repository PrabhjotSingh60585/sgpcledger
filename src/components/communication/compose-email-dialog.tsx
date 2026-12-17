'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Send,
  Paperclip,
  Building2,
  FileText,
  Clock,
  AlertTriangle,
  Eye,
  Save,
  Loader2,
  CheckCircle2,
  X,
  Mail,
  ShieldCheck,
} from 'lucide-react';

const INSTITUTIONAL_DEPARTMENTS = [
  'General Administration',
  'Education Directorate',
  'Accounts & Audit Department',
  'Legal & Land Cell',
  'Dharam Parchar Committee',
  'Engineering & Estate',
  'Personnel & HR Branch',
  'Secretary Secretariat',
  'Inspection & Vigilance',
];

const INSTITUTIONAL_TEMPLATES = [
  {
    id: 'circular',
    name: 'Official Circular',
    subject: 'SGPC Institutional Circular: Academic & Administrative Notice',
    body: `Dear Colleagues and Heads of Departments,

Please take note of the attached institutional notification issued under the guidance of the SGPC Central Secretariat.

Key directives:
1. All concerned branches must adhere to the prescribed operational timelines.
2. Ensure submission of verification reports to the Directorate by the end of this week.

Issued with approval from the Competent Authority.

Regards,
Central Administration Office
Shiromani Gurdwara Parbandhak Committee`,
  },
  {
    id: 'fee_reminder',
    name: 'Fee Schedule Reminder',
    subject: 'SGPC Educational Institution: Academic Fee Schedule Reminder',
    body: `Respected Parents / Guardians and Students,

This is a gentle reminder regarding the institutional fee submission schedule for the current academic session.

Please verify that pending dues are cleared via the official SGPC payment desk or authorized banking counter to ensure continuous enrollment.

For any fee-concession or adjustment queries, please contact the Accounts Office.

Warm regards,
Accounts & Finance Branch
SGPC Educational Institutions`,
  },
  {
    id: 'duty_allotment',
    name: 'Duty Allotment Memorandum',
    subject: 'Administrative Memorandum: Official Duty Allotment',
    body: `OFFICE MEMORANDUM

The undersigned is directed to communicate that following staff members are hereby assigned official institutional duty for the forthcoming administrative and academic session.

All designated personnel are requested to report to the respective Head of Section immediately upon receipt of this directive.

Compliance report must be forwarded to the Office in-charge without delay.

By Order,
Executive Administration
SGPC`,
  },
  {
    id: 'dak_acknowledgement',
    name: 'DAK Acknowledgement',
    subject: 'Acknowledgement of Official Correspondence / DAK',
    body: `Respected Sir / Madam,

This is to acknowledge receipt of your official communication. The matter has been registered in the institutional DAK Register and assigned to the relevant department for necessary action and verification.

You will be updated once the competent office completes the review.

Regards,
Central DAK & Dispatch Section
Shiromani Gurdwara Parbandhak Committee`,
  },
];

type ComposeAttachment = {
  filename: string;
  mimeType: string;
  base64Content: string;
  size: number;
};

interface ComposeEmailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultTo?: string;
  defaultSubject?: string;
  defaultBody?: string;
  onSent?: () => void;
}

export function ComposeEmailDialog({
  open,
  onOpenChange,
  defaultTo = '',
  defaultSubject = '',
  defaultBody = '',
  onSent,
}: ComposeEmailDialogProps) {
  const { currentUser, currentUserProfile, currentBranchId } = useData();
  const { toast } = useToast();

  const [to, setTo] = React.useState(defaultTo);
  const [cc, setCc] = React.useState('');
  const [bcc, setBcc] = React.useState('');
  const [subject, setSubject] = React.useState(defaultSubject);
  const [department, setDepartment] = React.useState('General Administration');
  const [priority, setPriority] = React.useState<'Normal' | 'Important' | 'Urgent'>('Normal');
  const [scheduleDate, setScheduleDate] = React.useState('');
  const [body, setBody] = React.useState(defaultBody);
  const [attachments, setAttachments] = React.useState<ComposeAttachment[]>([]);
  const [isSending, setIsSending] = React.useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      if (defaultTo) setTo(defaultTo);
      if (defaultSubject) setSubject(defaultSubject);
      if (defaultBody) setBody(defaultBody);
    }
  }, [open, defaultTo, defaultSubject, defaultBody]);

  const handleApplyTemplate = (templateId: string) => {
    const tpl = INSTITUTIONAL_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    setSubject(tpl.subject);
    setBody(tpl.body);
    toast({
      title: 'Template Applied',
      description: `Loaded "${tpl.name}" into your compose editor.`,
    });
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const accepted: ComposeAttachment[] = [];
    const maxSizeBytes = 15 * 1024 * 1024; // 15MB

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (file.size > maxSizeBytes) {
        toast({
          title: 'File too large',
          description: `${file.name} exceeds 15 MB.`,
          variant: 'destructive',
        });
        continue;
      }

      try {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const result = String(reader.result || '');
            const base64Content = result.includes(',') ? result.split(',')[1] : result;
            resolve(base64Content);
          };
          reader.onerror = () => reject(new Error('Failed to read attachment'));
          reader.readAsDataURL(file);
        });

        accepted.push({
          filename: file.name,
          mimeType: file.type || 'application/octet-stream',
          base64Content: base64,
          size: file.size,
        });
      } catch {
        toast({
          title: 'Read error',
          description: `Could not read ${file.name}`,
          variant: 'destructive',
        });
      }
    }

    if (accepted.length > 0) {
      setAttachments((current) => [...current, ...accepted].slice(0, 8));
    }
  };

  const removeAttachment = (index: number) => {
    setAttachments((current) => current.filter((_, i) => i !== index));
  };

  const parseEmailList = (input: string) => {
    return input
      .split(/[,;\s]+/)
      .map((s) => s.trim())
      .filter((s) => Boolean(s) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s));
  };

  const handleSaveDraft = () => {
    try {
      const draft = {
        to,
        cc,
        bcc,
        subject,
        department,
        priority,
        body,
        savedAt: new Date().toISOString(),
      };
      if (typeof window !== 'undefined') {
        localStorage.setItem('sgpc_last_email_draft', JSON.stringify(draft));
      }
      toast({
        title: 'Draft Saved Locally',
        description: 'Your email draft has been securely stored on this browser.',
      });
    } catch {
      toast({
        title: 'Save Draft Failed',
        description: 'Unable to cache draft locally.',
        variant: 'destructive',
      });
    }
  };

  const handleSendEmail = async () => {
    const recipients = parseEmailList(to);
    if (recipients.length === 0) {
      toast({
        title: 'Recipient Required',
        description: 'Please enter at least one valid recipient email in the To field.',
        variant: 'destructive',
      });
      return;
    }

    if (!subject.trim()) {
      toast({
        title: 'Subject Required',
        description: 'Please provide a subject line for institutional correspondence.',
        variant: 'destructive',
      });
      return;
    }

    if (!body.trim()) {
      toast({
        title: 'Message Body Required',
        description: 'Please write the message text before sending.',
        variant: 'destructive',
      });
      return;
    }

    setIsSending(true);
    try {
      const token = currentUser ? await currentUser.getIdToken() : '';
      const targetBranch = currentBranchId || currentUserProfile?.branchId || 'central';

      // Pre-fetch active Gmail connection if available
      let resolvedConnectionId: string | undefined = undefined;
      try {
        const accRes = await fetch(`/api/gmail/accounts?branchId=${encodeURIComponent(targetBranch)}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (accRes.ok) {
          const accData = await accRes.json();
          const activeConn = (accData.accounts || []).find((a: any) => a.status === 'Active' || a.status === 'Connected') || accData.accounts?.[0];
          if (activeConn?.id) {
            resolvedConnectionId = activeConn.id;
          }
        }
      } catch {
        // Server will auto-resolve or fallback to institutional SMTP
      }

      const response = await fetch('/api/gmail/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          connectionId: resolvedConnectionId,
          branchId: targetBranch,
          to: recipients,
          cc: parseEmailList(cc),
          bcc: parseEmailList(bcc),
          subject: priority !== 'Normal' ? `[${priority.toUpperCase()}] ${subject}` : subject,
          body: body.replace(/\n/g, '<br/>'),
          attachments: attachments.map((att) => ({
            filename: att.filename,
            mimeType: att.mimeType,
            base64Content: att.base64Content,
          })),
        }),
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Failed to dispatch email via Gmail API.');
      }

      toast({
        title: 'Email Sent Successfully',
        description: `Dispatched to ${recipients.join(', ')} via official institutional Gmail.`,
      });

      // Clear draft & close
      if (typeof window !== 'undefined') {
        localStorage.removeItem('sgpc_last_email_draft');
      }
      setTo('');
      setCc('');
      setBcc('');
      setSubject('');
      setBody('');
      setAttachments([]);
      onOpenChange(false);
      onSent?.();
    } catch (err: unknown) {
      toast({
        title: 'Email Delivery Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not send email. Please check your Gmail connection.',
        variant: 'destructive',
      });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto rounded-3xl p-6 sm:p-7">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <DialogTitle className="flex items-center gap-2.5 text-xl font-black text-slate-900 dark:text-slate-100">
              <div className="p-2 bg-sky-50 dark:bg-sky-950/50 rounded-xl text-sky-600 dark:text-sky-400">
                <Mail className="h-5 w-5" />
              </div>
              <span>Compose Official Institutional Email</span>
            </DialogTitle>
            <Badge
              variant="outline"
              className="text-[10px] font-black uppercase tracking-wider border-sky-300 text-sky-700 bg-sky-50"
            >
              Gmail API Connected
            </Badge>
          </div>
          <DialogDescription className="text-xs text-slate-500 pt-1">
            Dispatch official letters, directives, and notifications with verified SGPC institutional email delivery.
          </DialogDescription>
        </DialogHeader>

        {/* Templates Quick Bar */}
        <div className="mt-2 rounded-2xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-900/50">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <FileText className="h-3 w-3" /> Quick Template:
            </span>
            {INSTITUTIONAL_TEMPLATES.map((tpl) => (
              <Button
                key={tpl.id}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleApplyTemplate(tpl.id)}
                className="h-7 text-[11px] font-bold rounded-xl bg-white hover:bg-slate-100 dark:bg-slate-800"
              >
                {tpl.name}
              </Button>
            ))}
          </div>
        </div>

        {/* Form Body */}
        <div className="space-y-4 pt-2">
          {/* To Field */}
          <div className="space-y-1">
            <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              To (Recipients, comma separated) <span className="text-destructive">*</span>
            </Label>
            <Input
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="principal@sgpc.edu, accounts@sgpc.edu, secretary@sgpc.org"
              className="h-10 rounded-xl text-xs font-medium"
            />
            <p className="text-[10px] text-muted-foreground">Separate multiple recipients with commas.</p>
          </div>

          {/* CC & BCC */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Copy (CC) — optional</Label>
              <Input
                value={cc}
                onChange={(e) => setCc(e.target.value)}
                placeholder="secretary@sgpc.org"
                className="h-10 rounded-xl text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Blind Copy (BCC) — optional</Label>
              <Input
                value={bcc}
                onChange={(e) => setBcc(e.target.value)}
                placeholder="records@sgpc.org"
                className="h-10 rounded-xl text-xs"
              />
            </div>
          </div>

          {/* Department, Priority & Schedule */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label className="flex items-center gap-1 text-xs font-bold text-slate-700 dark:text-slate-300">
                <Building2 className="h-3.5 w-3.5 text-slate-500" /> Sending Department
              </Label>
              <Select value={department} onValueChange={setDepartment}>
                <SelectTrigger className="h-10 rounded-xl text-xs font-medium">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INSTITUTIONAL_DEPARTMENTS.map((dept) => (
                    <SelectItem key={dept} value={dept} className="text-xs">
                      {dept}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Priority Level</Label>
              <Select value={priority} onValueChange={(val: any) => setPriority(val)}>
                <SelectTrigger className="h-10 rounded-xl text-xs font-medium">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Normal" className="text-xs">
                    Normal
                  </SelectItem>
                  <SelectItem value="Important" className="text-xs text-amber-600 font-bold">
                    Important
                  </SelectItem>
                  <SelectItem value="Urgent" className="text-xs text-rose-600 font-black">
                    Urgent
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="flex items-center gap-1 text-xs font-bold text-slate-700 dark:text-slate-300">
                <Clock className="h-3.5 w-3.5 text-slate-500" /> Schedule (Optional)
              </Label>
              <Input
                type="date"
                value={scheduleDate}
                onChange={(e) => setScheduleDate(e.target.value)}
                className="h-10 rounded-xl text-xs"
              />
            </div>
          </div>

          {/* Subject */}
          <div className="space-y-1">
            <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Subject Line <span className="text-destructive">*</span>
            </Label>
            <Input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Official Institutional Circular / Administrative Notice Title"
              className="h-10 rounded-xl text-xs font-semibold"
            />
          </div>

          {/* Message Body */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Email Message Body <span className="text-destructive">*</span>
              </Label>
              <span className="text-[10px] text-muted-foreground font-medium">HTML formatting supported</span>
            </div>
            <Textarea
              rows={8}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write official email body here..."
              className="rounded-2xl text-xs font-sans leading-relaxed p-3.5 resize-y border-slate-200 dark:border-slate-800"
            />
          </div>

          {/* Attachments Section */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900/30">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                <Paperclip className="h-4 w-4 text-sky-600" />
                <span>Supporting Attachments ({attachments.length}/8)</span>
              </div>
              <span className="text-[10px] text-muted-foreground">PDF, Office, Images up to 15 MB each</span>
            </div>

            {attachments.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                {attachments.map((file, idx) => (
                  <div
                    key={`${file.filename}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-2.5 text-xs shadow-xs dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span className="truncate font-medium">{file.filename}</span>
                      <span className="text-[10px] text-slate-400 shrink-0">
                        ({Math.max(1, Math.round(file.size / 1024))} KB)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeAttachment(idx)}
                      className="text-rose-500 hover:text-rose-700 p-1 shrink-0"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <Input
              type="file"
              multiple
              accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.csv,.txt"
              onChange={(e) => {
                void handleFiles(e.target.files);
                e.target.value = '';
              }}
              className="text-xs rounded-xl bg-white dark:bg-slate-900"
            />
          </div>

          {/* Institutional Compliance Notice */}
          <div className="flex items-start gap-2.5 rounded-2xl border border-sky-200 bg-sky-50/60 p-3 text-[11px] text-sky-900 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-200">
            <ShieldCheck className="h-4 w-4 text-sky-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">Official Communication Protocol:</span> Sent correspondence is archived in the
              institutional Outward Dispatch log with permanent Gmail message ID tracking.
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <DialogFooter className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleSaveDraft}
              className="rounded-xl text-xs font-bold h-9 gap-1.5 w-full sm:w-auto"
            >
              <Save className="h-3.5 w-3.5 text-slate-500" />
              Save Draft
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsPreviewOpen(!isPreviewOpen)}
              className="rounded-xl text-xs font-bold h-9 gap-1.5 w-full sm:w-auto"
            >
              <Eye className="h-3.5 w-3.5 text-slate-500" />
              {isPreviewOpen ? 'Hide Preview' : 'Preview'}
            </Button>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={isSending}
              className="rounded-xl text-xs font-bold h-9"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleSendEmail}
              disabled={isSending}
              className="rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs h-9 px-5 gap-2 shadow-md w-full sm:w-auto"
            >
              {isSending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Sending via Gmail...
                </>
              ) : (
                <>
                  <Send className="h-3.5 w-3.5" />
                  Send Email
                </>
              )}
            </Button>
          </div>
        </DialogFooter>

        {/* Live Preview Overlay */}
        {isPreviewOpen && (
          <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-inner dark:border-slate-800 dark:bg-slate-900 space-y-3">
            <div className="flex items-center justify-between border-b pb-2">
              <span className="text-xs font-black uppercase text-slate-400">Email Preview</span>
              <Badge className="bg-sky-600 text-[10px]">Priority: {priority}</Badge>
            </div>
            <div className="text-xs space-y-1">
              <div><strong className="text-slate-500">To:</strong> {to || '—'}</div>
              {cc && <div><strong className="text-slate-500">Cc:</strong> {cc}</div>}
              <div><strong className="text-slate-500">Department:</strong> {department}</div>
              <div><strong className="text-slate-500">Subject:</strong> {subject || '—'}</div>
            </div>
            <div className="border-t pt-3 text-xs leading-relaxed whitespace-pre-line text-slate-800 dark:text-slate-200">
              {body || '(No message content)'}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
