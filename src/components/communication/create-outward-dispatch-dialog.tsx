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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { scanLetterImage } from '@/lib/ai/document-scan';
import {
  Send,
  Upload,
  FileText,
  Paperclip,
  X,
  AlertCircle,
  Building2,
  Calendar,
  Clock,
  CheckCircle2,
  ExternalLink,
  ShieldAlert,
  Loader2,
  Sparkles,
} from 'lucide-react';
import type {
  DispatchLetter,
  OutwardDispatchCategory,
  OutwardDispatchPriority,
  OutwardDispatchMethod,
  OutwardDispatchDocument,
} from '@/lib/types';
import { format } from 'date-fns';

const HO_DEPARTMENTS = [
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

const DISPATCH_METHODS: OutwardDispatchMethod[] = [
  'Speed Post',
  'Registered Post',
  'Courier',
  'Hand Delivery',
  'Email',
  'Other',
];

const CATEGORIES: OutwardDispatchCategory[] = [
  'Administrative Directive',
  'Financial / Audit',
  'Academic & Faculty',
  'Procurement & Store',
  'Legal & Estate',
  'Circular / Memo',
  'Staff Grievance',
  'Routine Office Order',
  'Other',
];

const PRIORITIES: OutwardDispatchPriority[] = [
  'Routine',
  'Normal',
  'High',
  'Urgent',
  'Most Urgent',
  'Confidential',
];

interface CreateOutwardDispatchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
  initialDispatch?: DispatchLetter | null;
}

export function CreateOutwardDispatchDialog({
  open,
  onOpenChange,
  onSuccess,
  initialDispatch,
}: CreateOutwardDispatchDialogProps) {
  const { currentUser, currentUserProfile, currentUserRole, branches, safeNonAdminUsers } = useData();
  const { toast } = useToast();

  const isHeadOffice = currentUserProfile?.role === 'head_office';
  const isAdmin = currentUserRole === 'admin' || (currentUserRole as string) === 'super-admin';
  const myBranch = branches?.find((b) => b.id === currentUserProfile?.branchId);
  const branchPrefix = myBranch?.code || currentUserProfile?.branchCode || 'SGPC';
  const currentYear = new Date().getFullYear();

  // Helper to generate a unique dispatch number
  const generateNewDispatchNo = React.useCallback(() => {
    const randomSeq = Math.floor(10000 + Math.random() * 90000);
    return `SGPC Ledger/${branchPrefix}/DISP/${currentYear}/${randomSeq}`;
  }, [branchPrefix, currentYear]);

  // Form State
  const [dispatchNo, setDispatchNo] = React.useState('');
  const [dispatchDate, setDispatchDate] = React.useState(format(new Date(), 'yyyy-MM-dd'));
  const [dispatchTime, setDispatchTime] = React.useState(format(new Date(), 'HH:mm'));
  const [letterRefNo, setLetterRefNo] = React.useState('');
  const [letterDate, setLetterDate] = React.useState(format(new Date(), 'yyyy-MM-dd'));
  const [subject, setSubject] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [category, setCategory] = React.useState<OutwardDispatchCategory>('Administrative Directive');
  const [priority, setPriority] = React.useState<OutwardDispatchPriority>('Normal');
  const [senderOffice, setSenderOffice] = React.useState('');
  const [senderDesignation, setSenderDesignation] = React.useState('');
  const [recipient, setRecipient] = React.useState('');
  const [recipientDesignation, setRecipientDesignation] = React.useState('');
  const [recipientOffice, setRecipientOffice] = React.useState('');
  const [recipientAddress, setRecipientAddress] = React.useState('');
  const [dispatchMethod, setDispatchMethod] = React.useState<OutwardDispatchMethod>('Speed Post');
  const [trackingNumber, setTrackingNumber] = React.useState('');
  const [instructions, setInstructions] = React.useState('');
  const [confidential, setConfidential] = React.useState(false);
  const [targetBranchId, setTargetBranchId] = React.useState<string>(isHeadOffice || isAdmin ? 'ALL_BRANCHES' : 'HEAD_OFFICE');

  // Head Office Duty Management Fields
  const [requiresHOAction, setRequiresHOAction] = React.useState(true);
  const [hoDepartment, setHoDepartment] = React.useState('Education Directorate');
  const [assignedOfficerId, setAssignedOfficerId] = React.useState('');
  const [dueDate, setDueDate] = React.useState('');

  // Attachments State
  const [originalLetterName, setOriginalLetterName] = React.useState('');
  const [originalLetterUrl, setOriginalLetterUrl] = React.useState('');
  const [supportingDocs, setSupportingDocs] = React.useState<OutwardDispatchDocument[]>([]);
  const [recipientEmail, setRecipientEmail] = React.useState('');
  const [sendViaGmail, setSendViaGmail] = React.useState(true);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  // Initialize or reset when dialog opens
  React.useEffect(() => {
    if (open) {
      if (initialDispatch) {
        setDispatchNo(initialDispatch.dispatchNo || generateNewDispatchNo());
        setDispatchDate(initialDispatch.date || format(new Date(), 'yyyy-MM-dd'));
        setDispatchTime(initialDispatch.dispatchTime || '10:00');
        setLetterRefNo(initialDispatch.letterRefNo || '');
        setLetterDate(initialDispatch.letterDate || initialDispatch.date || format(new Date(), 'yyyy-MM-dd'));
        setSubject(initialDispatch.subject || '');
        setDescription(initialDispatch.content || '');
        setCategory((initialDispatch.category as OutwardDispatchCategory) || 'Administrative Directive');
        setPriority((initialDispatch.priority as OutwardDispatchPriority) || 'Normal');
        setSenderOffice(initialDispatch.senderOffice || '');
        setSenderDesignation(initialDispatch.senderDesignation || '');
        setRecipient(initialDispatch.recipient || '');
        setRecipientDesignation(initialDispatch.recipientDesignation || '');
        setRecipientOffice(initialDispatch.recipientOffice || '');
        setRecipientAddress(initialDispatch.recipientAddress || '');
        setDispatchMethod((initialDispatch.dispatchMethod as OutwardDispatchMethod) || 'Speed Post');
        setTrackingNumber(initialDispatch.trackingNumber || '');
        setInstructions(initialDispatch.instructions || '');
        setConfidential(Boolean(initialDispatch.confidential));
        setRequiresHOAction(Boolean(initialDispatch.requiresHeadOfficeAction));
        setHoDepartment(initialDispatch.hoDepartment || 'Education Directorate');
        setAssignedOfficerId(initialDispatch.assignedOfficerId || '');
        setDueDate(initialDispatch.dueDate || '');
        setOriginalLetterName(initialDispatch.originalLetterName || '');
        setOriginalLetterUrl(initialDispatch.originalLetterUrl || '');
        setSupportingDocs(initialDispatch.supportingDocuments || []);
      } else {
        setDispatchNo(generateNewDispatchNo());
        setDispatchDate(format(new Date(), 'yyyy-MM-dd'));
        setDispatchTime(format(new Date(), 'HH:mm'));
        setLetterRefNo('');
        setLetterDate(format(new Date(), 'yyyy-MM-dd'));
        setSubject('');
        setDescription('');
        setCategory('Administrative Directive');
        setPriority('Normal');
        const defaultSender = isHeadOffice
          ? 'Central Office, Amritsar'
          : myBranch?.name || currentUserProfile?.branchName || 'SGPC Ledger Institutional Branch';
        setSenderOffice(defaultSender);
        setSenderDesignation(currentUserProfile?.displayName || 'Authorized Signatory');
        setRecipient('');
        setRecipientDesignation('');
        setRecipientOffice('Head Office / Secretary Education, SGPC Ledger Amritsar');
        setRecipientAddress('Teja Singh Samundri Hall, Sri Amritsar - 143001');
        setDispatchMethod('Speed Post');
        setTrackingNumber('');
        setInstructions('');
        setConfidential(false);
        setRequiresHOAction(true);
        setHoDepartment('Education Directorate');
        setAssignedOfficerId('');
        // Default due date: 15 days from now
        const defaultDue = new Date();
        defaultDue.setDate(defaultDue.getDate() + 15);
        setDueDate(format(defaultDue, 'yyyy-MM-dd'));
        setOriginalLetterName('');
        setOriginalLetterUrl('');
        setSupportingDocs([]);
      }
    }
  }, [open, initialDispatch, generateNewDispatchNo, isHeadOffice, myBranch, currentUserProfile]);

  // Handle Original Letter File Upload (Convert to base64 data URL)
  // AI pass: read the attached letter and pre-fill reference, date and subject.
  const applyAiLetterPrefill = async (image: File) => {
    try {
      const { letter, providerUsed } = await scanLetterImage(image);

      if (letter.referenceNumber) setLetterRefNo(letter.referenceNumber);
      if (letter.letterDate) setLetterDate(letter.letterDate);
      if (letter.subject) setSubject(letter.subject);

      toast({
        title: '🤖 AI letter pre-fill',
        description: `${providerUsed} · ${letter.confidence}% confidence. Confirm the reference number, date and subject before dispatch.`,
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'AI pre-fill skipped',
        description: err instanceof Error ? err.message : 'Could not read this letter.',
      });
    }
  };

  const handleOriginalFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 15 * 1024 * 1024) {
      toast({
        variant: 'destructive',
        title: 'File Too Large',
        description: 'Letter file size must not exceed 15 MB.',
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      setOriginalLetterUrl(dataUrl);
      setOriginalLetterName(file.name);
      if (!letterRefNo) {
        setLetterRefNo(file.name.replace(/\.[^/.]+$/, ''));
      }
      toast({
        title: 'Original Letter Attached',
        description: `${file.name} ready for secure dispatch record.`,
      });
      if (file.type.startsWith('image/')) {
        void applyAiLetterPrefill(file);
      }
    };
    reader.readAsDataURL(file);
  };

  // Handle Supporting Document Upload
  const handleSupportingFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach((file) => {
      if (file.size > 10 * 1024 * 1024) {
        toast({
          variant: 'destructive',
          title: 'File Too Large',
          description: `${file.name} exceeds 10 MB limit.`,
        });
        return;
      }

      const reader = new FileReader();
      reader.onload = (event) => {
        const dataUrl = event.target?.result as string;
        const newDoc: OutwardDispatchDocument = {
          id: `doc_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
          name: file.name,
          url: dataUrl,
          size: file.size,
          type: file.type,
          uploadedAt: new Date().toISOString(),
          uploadedBy: currentUser?.uid,
          uploadedByName: currentUserProfile?.displayName || 'Staff',
        };
        setSupportingDocs((prev) => [...prev, newDoc]);
      };
      reader.readAsDataURL(file);
    });
  };

  const removeSupportingDoc = (id: string) => {
    setSupportingDocs((prev) => prev.filter((d) => d.id !== id));
  };

  const handleSubmit = async (isDraft = false) => {
    if (!dispatchNo.trim()) {
      toast({ variant: 'destructive', title: 'Dispatch Number Required', description: 'Please provide or generate a unique dispatch number.' });
      return;
    }
    if (!subject.trim()) {
      toast({ variant: 'destructive', title: 'Subject Required', description: 'Please provide the subject matter of the letter.' });
      return;
    }
    if (!recipient.trim()) {
      toast({ variant: 'destructive', title: 'Recipient Required', description: 'Please specify the recipient name or designated office.' });
      return;
    }
    if (requiresHOAction && !hoDepartment) {
      toast({ variant: 'destructive', title: 'Department Required', description: 'Select the responsible Head Office Department for duty assignment.' });
      return;
    }

    setIsSubmitting(true);
    try {
      const assignedOfficer = safeNonAdminUsers?.find((u) => u.id === assignedOfficerId);

      const payload = {
        action: 'create',
        data: {
          id: initialDispatch?.id || undefined,
          dispatchNo: dispatchNo.trim(),
          date: dispatchDate,
          dispatchTime,
          letterRefNo: letterRefNo.trim() || dispatchNo.trim(),
          letterDate,
          subject: subject.trim(),
          description: description.trim(),
          category,
          priority,
          senderOffice: senderOffice.trim(),
          senderDesignation: senderDesignation.trim(),
          senderName: currentUserProfile?.displayName || 'Authorized Signatory',
          recipient: recipient.trim(),
          recipientDesignation: recipientDesignation.trim(),
          recipientOffice: recipientOffice.trim(),
          recipientAddress: recipientAddress.trim(),
          isInternal: targetBranchId !== 'EXTERNAL',
          internalRecipientId: targetBranchId,
          recipientBranchId: (targetBranchId !== 'HEAD_OFFICE' && targetBranchId !== 'ALL_BRANCHES' && targetBranchId !== 'EXTERNAL') ? targetBranchId : undefined,
          dispatchMethod,
          trackingNumber: trackingNumber.trim(),
          trackingUrl: trackingNumber.trim() ? `https://www.indiapost.gov.in/_layouts/15/dpt.ptis.ui/tools/TrackConsignment.aspx` : '',
          originalLetterUrl,
          originalLetterName,
          supportingDocuments: supportingDocs,
          instructions: instructions.trim(),
          confidential,
          requiresHeadOfficeAction: requiresHOAction,
          hoDepartment: requiresHOAction ? hoDepartment : undefined,
          assignedOfficerId: requiresHOAction ? assignedOfficerId || undefined : undefined,
          assignedOfficerName: requiresHOAction ? assignedOfficer?.displayName || undefined : undefined,
          assignedOfficerEmail: requiresHOAction ? assignedOfficer?.email || undefined : undefined,
          dueDate: requiresHOAction ? dueDate : undefined,
          status: isDraft ? 'Draft' : 'Dispatched',
        },
      };

      const token = await currentUser?.getIdToken();
      const res = await fetch('/api/communication/dispatch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to register outward dispatch.');
      }

      // If email dispatch method was chosen and sendViaGmail is true, send via Gmail API
      if (dispatchMethod === 'Email' && sendViaGmail && recipientEmail) {
        try {
          const branchId = currentUserProfile?.branchId || 'main_branch';
          const authHeaders: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
          const accRes = await fetch(`/api/gmail/accounts?branchId=${encodeURIComponent(branchId)}`, { headers: authHeaders });
          const accData = await accRes.json();
          const activeConn = (accData.accounts || []).find((a: any) => a.status === 'Active' || a.status === 'Connected') || accData.accounts?.[0];

          if (activeConn?.id) {
            await fetch('/api/gmail/send', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...authHeaders },
              body: JSON.stringify({
                connectionId: activeConn.id,
                payload: {
                  to: recipientEmail,
                  subject: `[SGPC Ledger Dispatch: ${dispatchNo}] ${subject}`,
                  body: `${description || subject}\n\nOfficial Dispatch Number: ${dispatchNo}\nDate: ${dispatchDate}\nIssuing Office: ${senderOffice}\n\nSGPC Central Ledger & Institutional Registry`,
                },
              }),
            });
          }
        } catch (gErr) {
          console.warn('Gmail API dispatch attempt encountered notice:', gErr);
        }
      }

      toast({
        title: isDraft ? 'Draft Saved' : 'Outward Dispatch Registered',
        description: `Dispatch ${dispatchNo} successfully recorded. ${dispatchMethod === 'Email' && sendViaGmail && recipientEmail ? `Transmitted via Gmail to ${recipientEmail}.` : ''} ${requiresHOAction ? 'Head Office duty tracking initiated.' : ''}`,
      });

      onOpenChange(false);
      if (onSuccess) onSuccess();
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Dispatch Registration Failed',
        description: (err instanceof Error ? err.message : String(err)),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto rounded-3xl p-0 gap-0 border-none shadow-2xl">
        <DialogHeader className="bg-gradient-to-r from-slate-900 via-indigo-950 to-primary text-white p-6 rounded-t-3xl sticky top-0 z-10">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-2xl bg-white/10 flex items-center justify-center backdrop-blur-md">
                <Send className="h-5 w-5 text-white" />
              </div>
              <div>
                <DialogTitle className="text-xl font-black tracking-tight text-white flex items-center gap-2">
                  Upload Letter / Create Outward Dispatch
                  <Badge className="bg-white/20 text-white border-none text-[10px] font-bold">
                    Official Registry
                  </Badge>
                </DialogTitle>
                <DialogDescription className="text-xs text-white/70">
                  Institutional Outgoing Correspondence, Postal Consignment &amp; Head Office Duty Assignment
                </DialogDescription>
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setDispatchNo(generateNewDispatchNo())}
              className="text-white/80 hover:text-white hover:bg-white/10 rounded-xl text-xs gap-1.5"
              title="Regenerate unique dispatch number"
            >
              <Sparkles className="h-3.5 w-3.5" /> Auto Ref
            </Button>
          </div>
        </DialogHeader>

        <div className="p-6 space-y-6">
          {/* Section 1: Dispatch Identifiers */}
          <div className="bg-slate-50 dark:bg-slate-900/50 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Building2 className="h-4 w-4 text-primary" />
              1. Dispatch Reference &amp; Schedule
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label className="text-xs font-bold">
                  Dispatch Number <span className="text-destructive">*</span>
                </Label>
                <div className="relative mt-1">
                  <Input
                    value={dispatchNo}
                    onChange={(e) => setDispatchNo(e.target.value)}
                    placeholder="e.g. SGPC Ledger/DISP/2026/00142"
                    className="font-mono text-xs font-bold uppercase rounded-xl pr-10"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setDispatchNo(generateNewDispatchNo())}
                    className="absolute right-1 top-1 h-7 w-7 text-muted-foreground hover:text-primary"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              <div>
                <Label className="text-xs font-bold">Dispatch Date</Label>
                <div className="relative mt-1">
                  <Calendar className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    type="date"
                    value={dispatchDate}
                    onChange={(e) => setDispatchDate(e.target.value)}
                    className="pl-9 text-xs rounded-xl"
                  />
                </div>
              </div>

              <div>
                <Label className="text-xs font-bold">Dispatch Time</Label>
                <div className="relative mt-1">
                  <Clock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    type="time"
                    value={dispatchTime}
                    onChange={(e) => setDispatchTime(e.target.value)}
                    className="pl-9 text-xs rounded-xl"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              <div>
                <Label className="text-xs font-bold">Original Letter Reference No. (if any)</Label>
                <Input
                  value={letterRefNo}
                  onChange={(e) => setLetterRefNo(e.target.value)}
                  placeholder="e.g. REF/SGPC Ledger/EST/2026/89"
                  className="mt-1 text-xs rounded-xl"
                />
              </div>
              <div>
                <Label className="text-xs font-bold">Letter Date</Label>
                <Input
                  type="date"
                  value={letterDate}
                  onChange={(e) => setLetterDate(e.target.value)}
                  className="mt-1 text-xs rounded-xl"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Subject, Category & Priority */}
          <div className="space-y-4">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <FileText className="h-4 w-4 text-primary" />
              2. Classification &amp; Subject Matter
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label className="text-xs font-bold">Letter Category</Label>
                <Select value={category} onValueChange={(v: OutwardDispatchCategory) => setCategory(v)}>
                  <SelectTrigger className="mt-1 text-xs rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    {CATEGORIES.map((c) => (
                      <SelectItem key={c} value={c} className="text-xs">
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs font-bold">Priority Level</Label>
                <Select value={priority} onValueChange={(v: OutwardDispatchPriority) => setPriority(v)}>
                  <SelectTrigger className="mt-1 text-xs rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    {PRIORITIES.map((p) => (
                      <SelectItem key={p} value={p} className="text-xs font-bold">
                        {p}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label className="text-xs font-bold">
                Subject Matter <span className="text-destructive">*</span>
              </Label>
              <Input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Enter formal subject of the correspondence..."
                className="mt-1 text-xs font-bold rounded-xl"
              />
            </div>

            <div>
              <Label className="text-xs font-bold">Detailed Description / Abstract</Label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Summarize the core request, directive, financial implication, or background..."
                rows={3}
                className="mt-1 text-xs rounded-xl"
              />
            </div>
          </div>

          {/* Section 3: Sender & Recipient Information */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-slate-50 dark:bg-slate-900/50 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
            {/* Sender */}
            <div className="space-y-3">
              <h5 className="text-[11px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-400">
                Originating / Sending Office
              </h5>
              <div>
                <Label className="text-[11px] font-bold">Sender Branch / Office</Label>
                <Input
                  value={senderOffice}
                  onChange={(e) => setSenderOffice(e.target.value)}
                  placeholder="e.g. Guru Nanak Khalsa College, Branch"
                  className="mt-1 text-xs rounded-xl"
                />
              </div>
              <div>
                <Label className="text-[11px] font-bold">Sender Officer / Designation</Label>
                <Input
                  value={senderDesignation}
                  onChange={(e) => setSenderDesignation(e.target.value)}
                  placeholder="e.g. Principal / Branch Manager"
                  className="mt-1 text-xs rounded-xl"
                />
              </div>
            </div>

            {/* Recipient */}
            <div className="space-y-3">
              <h5 className="text-[11px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-400">
                Recipient / Destination Office
              </h5>
              <div>
                <Label className="text-[11px] font-bold">Quick Target / Institutional Routing</Label>
                <Select
                  value={targetBranchId}
                  onValueChange={(val) => {
                    setTargetBranchId(val);
                    if (val === 'ALL_BRANCHES') {
                      setRecipient('All Affiliated Network Institutions & Schools');
                      setRecipientDesignation('Principals / Branch Heads');
                      setRecipientOffice('All SGPC Ledger Institutional Branches');
                      setRecipientAddress('Pan-Punjab & Regional Network Institutions');
                    } else if (val === 'HEAD_OFFICE') {
                      setRecipient('Secretary Education / Head Office, SGPC Ledger');
                      setRecipientDesignation('Secretary Education');
                      setRecipientOffice('Education Directorate, SGPC Ledger Amritsar');
                      setRecipientAddress('Teja Singh Samundri Hall, Sri Amritsar - 143001');
                    } else if (val === 'EXTERNAL') {
                      setRecipient('');
                      setRecipientOffice('');
                      setRecipientAddress('');
                    } else {
                      const branch = branches?.find(b => b.id === val);
                      if (branch) {
                        setRecipient(branch.name || '');
                        setRecipientDesignation('Principal / Head of Institution');
                        setRecipientOffice(branch.name || '');
                        setRecipientAddress((branch as any).address || branch.city || 'Punjab');
                      }
                    }
                  }}
                >
                  <SelectTrigger className="mt-1 text-xs rounded-xl bg-white dark:bg-slate-800">
                    <SelectValue placeholder="Select destination..." />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl max-h-60">
                    <SelectItem value="HEAD_OFFICE" className="text-xs font-bold text-indigo-700">
                      🏛️ Head Office / Secretary Education (Amritsar)
                    </SelectItem>
                    <SelectItem value="ALL_BRANCHES" className="text-xs font-bold text-emerald-700">
                      🌐 All Branches / General Circular (Direct Delivery)
                    </SelectItem>
                    <SelectItem value="EXTERNAL" className="text-xs text-muted-foreground">
                      ✉️ External Party / Vendor / Govt Department
                    </SelectItem>
                    {branches?.map((b) => (
                      <SelectItem key={b.id} value={b.id} className="text-xs">
                        🏫 {b.name} ({b.code || b.id})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-[11px] font-bold">
                  Recipient Name / Authority <span className="text-destructive">*</span>
                </Label>
                <Input
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  placeholder="e.g. Secretary Education, SGPC Ledger"
                  className="mt-1 text-xs font-bold rounded-xl"
                />
              </div>
              <div>
                <Label className="text-[11px] font-bold">Recipient Office / Department</Label>
                <Input
                  value={recipientOffice}
                  onChange={(e) => setRecipientOffice(e.target.value)}
                  placeholder="e.g. Central Office, Sri Amritsar"
                  className="mt-1 text-xs rounded-xl"
                />
              </div>
              <div>
                <Label className="text-[11px] font-bold">Recipient Address</Label>
                <Input
                  value={recipientAddress}
                  onChange={(e) => setRecipientAddress(e.target.value)}
                  placeholder="Full postal address or building room"
                  className="mt-1 text-xs rounded-xl"
                />
              </div>
            </div>
          </div>

          {/* Section 4: Dispatch Method & Postal Tracking */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs font-bold">Dispatch Method</Label>
              <Select value={dispatchMethod} onValueChange={(v: OutwardDispatchMethod) => setDispatchMethod(v)}>
                <SelectTrigger className="mt-1 text-xs rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {DISPATCH_METHODS.map((m) => (
                    <SelectItem key={m} value={m} className="text-xs">
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-xs font-bold">Postal / Courier Tracking Consignment No.</Label>
              <Input
                value={trackingNumber}
                onChange={(e) => setTrackingNumber(e.target.value)}
                placeholder="e.g. ED123456789IN"
                className="mt-1 text-xs font-mono uppercase rounded-xl"
              />
            </div>
          </div>

          {dispatchMethod === 'Email' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-indigo-50/60 dark:bg-indigo-950/20 rounded-2xl border border-indigo-200 dark:border-indigo-800">
              <div>
                <Label className="text-xs font-bold">Recipient Email Address <span className="text-destructive">*</span></Label>
                <Input
                  type="email"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="e.g. principal@institution.sgpc.gov.in"
                  className="mt-1 text-xs rounded-xl bg-white dark:bg-slate-800"
                />
              </div>
              <div className="flex items-center justify-between pt-3">
                <div>
                  <Label className="text-xs font-bold block">Transmit via Official Gmail API</Label>
                  <span className="text-[10px] text-muted-foreground">Deliver directly using connected institutional account</span>
                </div>
                <Switch checked={sendViaGmail} onCheckedChange={setSendViaGmail} />
              </div>
            </div>
          )}

          {/* Section 5: Document Uploads */}
          <div className="space-y-4">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Upload className="h-4 w-4 text-primary" />
              3. Document &amp; Evidence Upload
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Original Letter Upload */}
              <div className="border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl p-4 text-center hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-colors">
                <FileText className="h-8 w-8 mx-auto text-primary mb-2 opacity-80" />
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">Original Signed Letter (PDF/Image)</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">Maximum size: 15 MB</p>

                {originalLetterUrl ? (
                  <div className="mt-3 bg-white dark:bg-slate-900 border rounded-xl p-2.5 flex items-center justify-between text-left">
                    <div className="flex items-center gap-2 truncate">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span className="text-xs font-bold truncate">{originalLetterName || 'Original Letter Attached'}</span>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        setOriginalLetterUrl('');
                        setOriginalLetterName('');
                      }}
                      className="h-6 w-6 text-destructive"
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ) : (
                  <label className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 bg-primary/10 hover:bg-primary/20 text-primary text-xs font-bold rounded-xl cursor-pointer transition-colors">
                    <Upload className="h-3.5 w-3.5" /> Choose Letter
                    <input type="file" accept=".pdf,image/*" onChange={handleOriginalFileUpload} className="hidden" />
                  </label>
                )}
              </div>

              {/* Supporting Documents Upload */}
              <div className="border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl p-4 text-center hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-colors">
                <Paperclip className="h-8 w-8 mx-auto text-indigo-600 mb-2 opacity-80" />
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">Supporting Evidence &amp; Enclosures</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">Bills, quotes, resolution copies, IDs</p>

                <label className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold rounded-xl cursor-pointer transition-colors">
                  <Upload className="h-3.5 w-3.5" /> Add Attachments
                  <input type="file" multiple accept=".pdf,image/*,.docx,.xlsx" onChange={handleSupportingFileUpload} className="hidden" />
                </label>
              </div>
            </div>

            {/* List of uploaded supporting docs */}
            {supportingDocs.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold text-muted-foreground">Attached Enclosures ({supportingDocs.length})</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {supportingDocs.map((doc) => (
                    <div
                      key={doc.id}
                      className="bg-white dark:bg-slate-900 border rounded-xl px-3 py-2 flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <Paperclip className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                        <span className="truncate font-medium">{doc.name}</span>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removeSupportingDoc(doc.id)}
                        className="h-6 w-6 text-destructive shrink-0"
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Section 6: CRITICAL HEAD OFFICE DUTY MANAGEMENT */}
          <div className="rounded-2xl border-2 border-indigo-200 dark:border-indigo-900 bg-indigo-50/40 dark:bg-indigo-950/20 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-indigo-950 dark:text-indigo-200">
                    4. Head Office Duty Tracking &amp; Action Required
                  </h4>
                  <p className="text-[11px] text-indigo-700 dark:text-indigo-300">
                    When active, duty remains <b>Pending</b> until explicitly completed by Head Office with completion report.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Switch checked={requiresHOAction} onCheckedChange={setRequiresHOAction} />
                <span className="text-xs font-bold text-indigo-900 dark:text-indigo-200">
                  {requiresHOAction ? 'Action Required' : 'No Action'}
                </span>
              </div>
            </div>

            {requiresHOAction && (
              <div className="pt-2 space-y-4 border-t border-indigo-200 dark:border-indigo-900">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <Label className="text-xs font-bold text-indigo-950 dark:text-indigo-200">
                      Responsible HO Department <span className="text-destructive">*</span>
                    </Label>
                    <Select value={hoDepartment} onValueChange={setHoDepartment}>
                      <SelectTrigger className="mt-1 text-xs rounded-xl bg-white dark:bg-slate-900 border-indigo-200">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        {HO_DEPARTMENTS.map((dept) => (
                          <SelectItem key={dept} value={dept} className="text-xs">
                            {dept}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label className="text-xs font-bold text-indigo-950 dark:text-indigo-200">
                      Assigned Officer (Optional)
                    </Label>
                    <Select value={assignedOfficerId} onValueChange={setAssignedOfficerId}>
                      <SelectTrigger className="mt-1 text-xs rounded-xl bg-white dark:bg-slate-900 border-indigo-200">
                        <SelectValue placeholder="All Dept Officers" />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        <SelectItem value="UNASSIGNED" className="text-xs">
                          Unassigned (Dept Pool)
                        </SelectItem>
                        {safeNonAdminUsers?.map((user) => (
                          <SelectItem key={user.id || user.uid} value={user.id || user.uid} className="text-xs">
                            {user.displayName || user.email}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label className="text-xs font-bold text-indigo-950 dark:text-indigo-200">
                      Duty Completion Due Date
                    </Label>
                    <Input
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="mt-1 text-xs rounded-xl bg-white dark:bg-slate-900 border-indigo-200"
                    />
                  </div>
                </div>

                <div>
                  <Label className="text-xs font-bold text-indigo-950 dark:text-indigo-200">
                    Specific Handling Instructions for Head Office
                  </Label>
                  <Input
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    placeholder="e.g. Verify fee structure revision and issue sanction order before semester opening"
                    className="mt-1 text-xs rounded-xl bg-white dark:bg-slate-900 border-indigo-200"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Section 7: Confidentiality */}
          <div className="flex items-center justify-between p-3.5 bg-slate-50 dark:bg-slate-900/50 rounded-2xl border">
            <div>
              <p className="text-xs font-bold">Confidential / Internal Office Classification</p>
              <p className="text-[10px] text-muted-foreground">Restrict document visibility to authorized executives only</p>
            </div>
            <Switch checked={confidential} onCheckedChange={setConfidential} />
          </div>
        </div>

        <DialogFooter className="bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 p-4 rounded-b-3xl gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
            className="rounded-2xl text-xs font-bold"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => handleSubmit(true)}
            disabled={isSubmitting}
            className="rounded-2xl text-xs font-bold border-indigo-200 text-indigo-700 hover:bg-indigo-50"
          >
            Save Draft
          </Button>
          <Button
            type="button"
            onClick={() => handleSubmit(false)}
            disabled={isSubmitting}
            className="rounded-2xl text-xs font-black shadow-lg bg-primary hover:bg-primary/90 text-white min-w-[160px]"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Recording...
              </>
            ) : (
              <>
                <Send className="mr-2 h-4 w-4" /> Register &amp; Dispatch
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
