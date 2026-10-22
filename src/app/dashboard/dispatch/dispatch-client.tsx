'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, isValid } from 'date-fns';
import { FileText, PlusCircle, Printer, Download, Eye, Trash2, Search, X, Filter, Inbox, Send, LayoutGrid, ClipboardCheck, ClipboardList, ArrowRight, Mail, AlertTriangle, Loader2, Cloud, Calendar, AlertCircle, RefreshCw, Upload, CheckCircle2, Building2, MailOpen, QrCode, ExternalLink, Sparkles, ShieldCheck } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { LetterEditor } from './letter-editor';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AuthorizeGmailDialog } from '../receipt/authorize-gmail-dialog';
import { sendGmailEmailAction, listGoogleDriveFilesAction, uploadApprovedSalaryToDriveAction, createGoogleCalendarEventAction, syncGmailReceiptsAction } from '@/app/actions';
import type { DispatchLetter } from '@/lib/types';
import jsPDF from 'jspdf';
import { generateSecurePdf } from '@/lib/secure-export';
import { firestore } from '@/firebase/firebase';
import { cn } from '@/lib/utils';
import { hasPermission } from '@/lib/permission-presets';

import { LetterheadManager } from './letterhead-manager';
import { WorkflowQueue } from './workflow-queue';
import { SurveysClient } from '../surveys/surveys-client';

interface DispatchClientProps {
  defaultInitialTab?: string;
}

export function DispatchClient({ defaultInitialTab }: DispatchClientProps = {}) {
  const { 
    currentUserProfile, 
    dispatchLetters, 
    receiptLetters,
    addDispatchLetter, 
    deleteDispatchLetter, 
    addReceiptLetter,
    disconnectGmail,
    isLoading, 
    getUserName, 
    currentUserRole, 
    safeNonAdminUsers, 
    selectedUserIdForAdmin,
    setSelectedUserIdForAdmin,
    currentUser,
  } = useData();

  const isAdmin = currentUserRole === 'admin' || (currentUserRole as string) === 'super-admin' || currentUserRole === 'superadmin';
  const isBranch = currentUserRole === 'branch';
  const isHeadOffice = currentUserProfile?.role === 'head_office';
  const can = (perm: string) => isHeadOffice || isAdmin || isBranch || hasPermission(perm, currentUserRole, currentUserProfile?.assignedDuties);

  const canManageDispatch = can('canManageDispatch');
  const canManageReceipt = can('canManageReceipt');
  const canSyncGmail = can('canSyncGmail');

  const availableTabs = React.useMemo(() => {
    return [
      { id: 'inbox', label: 'Internal Inbox', icon: Inbox },
      canManageDispatch && { id: 'register', label: 'Outgoing Dispatch', icon: Send },
      canManageReceipt && { id: 'incoming-dak', label: 'Inward DAK', icon: MailOpen },
      isAdmin && { id: 'approvals', label: 'Executive Approvals', icon: CheckCircle2 },
      { id: 'my-requests', label: 'Permissions & Duties', icon: ClipboardCheck },
      { id: 'surveys', label: 'Surveys & Forms', icon: ClipboardList },
      { id: 'letterheads', label: 'Branch Letterhead', icon: Building2 },
      { id: 'resolutions', label: 'Circulars / ਮਤੇ', icon: FileText },
      canManageDispatch && { id: 'editor', label: 'Letter Wizard', icon: PlusCircle },
      canSyncGmail && { id: 'google-hub', label: 'Google Hub', icon: Cloud },
    ].filter(Boolean) as { id: string; label: string; icon: any }[];
  }, [canManageDispatch, canManageReceipt, canSyncGmail, isAdmin]);

  const searchParams = useSearchParams();
  const tabParam = searchParams?.get('tab') || defaultInitialTab;
  const defaultTab = availableTabs.some(t => t.id === tabParam) ? (tabParam as string) : (availableTabs[0]?.id || 'inbox');
  const [activeTab, setActiveTab] = React.useState(defaultTab);

  React.useEffect(() => {
    if (tabParam && availableTabs.some(t => t.id === tabParam)) {
      setActiveTab(tabParam);
    }
  }, [tabParam, availableTabs]);

  React.useEffect(() => {
    if (availableTabs.length > 0 && !availableTabs.some(t => t.id === activeTab)) {
      setActiveTab(availableTabs[0].id);
    }
  }, [availableTabs, activeTab]);

  // Live Workflow Requests State for Institutional Approval Matrix
  const [workflowRequests, setWorkflowRequests] = React.useState<any[]>([]);
  const [isFetchingWorkflow, setIsFetchingWorkflow] = React.useState(false);

  const fetchWorkflowSummary = React.useCallback(async () => {
    setIsFetchingWorkflow(true);
    try {
      const res = await fetch('/api/communication/workflow?mode=executive_approvals');
      const json = await res.json();
      if (json.success && Array.isArray(json.requests)) {
        setWorkflowRequests(json.requests);
      }
    } catch {
      // ignore
    } finally {
      setIsFetchingWorkflow(false);
    }
  }, []);

  React.useEffect(() => {
    fetchWorkflowSummary();
  }, [fetchWorkflowSummary]);

  const [selectedLetter, setSelectedLetter] = React.useState<DispatchLetter | null>(null);
  const [searchQuery, setSearchQuery] = React.useState('');
  const { toast } = useToast();

  const [mailDialogOpen, setMailDialogOpen] = React.useState(false);
  const [mailLetter, setMailLetter] = React.useState<DispatchLetter | null>(null);
  const [mailTo, setMailTo] = React.useState('');
  const [mailSubject, setMailSubject] = React.useState('');
  const [mailBody, setMailBody] = React.useState('');
  const [isSendingMail, setIsSendingMail] = React.useState(false);
  const [googleAuthDialogOpen, setGoogleAuthDialogOpen] = React.useState(false);

  const [driveFiles, setDriveFiles] = React.useState<any[]>([]);
  const [isFetchingDrive, setIsFetchingDrive] = React.useState(false);
  const [driveSearch, setDriveSearch] = React.useState('');
  
  const [globalReminderTitle, setGlobalReminderTitle] = React.useState('');
  const [globalReminderDesc, setGlobalReminderDesc] = React.useState('');
  const [globalReminderDate, setGlobalReminderDate] = React.useState(new Date().toISOString().split('T')[0]);
  const [globalReminderTime, setGlobalReminderTime] = React.useState('12:00');
  const [isSchedulingGlobal, setIsSchedulingGlobal] = React.useState(false);

  const [uploadFileBase64, setUploadFileBase64] = React.useState<string | null>(null);
  const [uploadFileName, setUploadFileName] = React.useState('');
  const [isUploadingGlobal, setIsUploadingGlobal] = React.useState(false);

  // Gmail Inward Letter Sync
  const [isSyncingGmail, setIsSyncingGmail] = React.useState(false);
  const [syncDaysBack, setSyncDaysBack] = React.useState('15');

  const handleSyncGmailLetters = async () => {
    if (!currentUserProfile?.gmailAuthorized) {
      setGoogleAuthDialogOpen(true);
      return;
    }
    const token = currentUserProfile?.gmailAccessToken;
    if (!token) {
      setGoogleAuthDialogOpen(true);
      return;
    }
    setIsSyncingGmail(true);
    try {
      const days = parseInt(syncDaysBack, 10) || 15;
      const start = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      const end = new Date();
      const startDate = format(start, 'yyyy-MM-dd');
      const endDate = format(end, 'yyyy-MM-dd');

      const { data, error } = await syncGmailReceiptsAction({
        accessToken: token,
        startDate,
        endDate,
        ignoreNoReply: true
      });

      if (error) {
        if (error.includes('GMAIL_TOKEN_EXPIRED') || error.includes('401')) {
          disconnectGmail?.();
          toast({
            variant: 'destructive',
            title: 'Gmail Token Expired',
            description: 'Please reconnect your Google/Gmail account.'
          });
          setGoogleAuthDialogOpen(true);
          return;
        }
        throw new Error(error);
      }

      if (Array.isArray(data) && data.length > 0) {
        let count = 0;
        for (const item of data) {
          if (item && item.isReceipt) {
            await addReceiptLetter({
              receiptNo: item.receiptNo || `REC/${new Date().getFullYear()}/GMAIL-${Math.floor(1000 + Math.random() * 9000)}`,
              date: new Date(item.date).toISOString(),
              sender: item.sender || 'Gmail External Correspondent',
              subject: item.subject || 'Official Communication via Branch Gmail',
              notes: `Directly fetched from Branch Gmail (${currentUserProfile?.branchName || 'Office'}). Date range: ${startDate} to ${endDate}.`,
              fileUrl: 'https://placehold.co/600x400/png?text=Official+Gmail+Letter',
              fileName: 'branch_gmail_letter.png',
              fileType: 'image/png'
            });
            count++;
          }
        }
        toast({
          title: 'Gmail Sync Complete',
          description: count > 0 ? `Successfully fetched and logged ${count} letter(s) into Inward DAK.` : 'No new unlogged letters found in this date window.'
        });
      } else {
        toast({
          title: 'No Correspondence Found',
          description: 'No new letters identified in branch Gmail for the selected period.'
        });
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Gmail Fetch Error',
        description: err.message || 'Unable to fetch branch emails.'
      });
    } finally {
      setIsSyncingGmail(false);
    }
  };

  const fetchDriveFiles = React.useCallback(async () => {
    if (!currentUserProfile?.gmailAuthorized) return;
    setIsFetchingDrive(true);
    try {
      const { data, error } = await listGoogleDriveFilesAction({
        accessToken: currentUserProfile.gmailAccessToken || ''
      });
      if (error) throw new Error(error);
      if (data) setDriveFiles(data);
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Drive Error', description: e.message || 'Failed to list files.' });
    } finally {
      setIsFetchingDrive(false);
    }
  }, [currentUserProfile, toast]);

  React.useEffect(() => {
    if (activeTab === 'google-hub') {
      fetchDriveFiles();
    }
  }, [activeTab, fetchDriveFiles]);

  const handleGlobalFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setUploadFileName(file.name);
      const reader = new FileReader();
      reader.onload = (event) => {
        const result = event.target?.result as string;
        setUploadFileBase64(result.split(',')[1]);
      };
      reader.readAsDataURL(file);
    }
  };

  const submitGlobalUpload = async () => {
    if (!uploadFileBase64) return;
    setIsUploadingGlobal(true);
    try {
      const { success, fileId, error } = await uploadApprovedSalaryToDriveAction({
        accessToken: currentUserProfile?.gmailAccessToken || '',
        fileName: uploadFileName,
        fileBase64: uploadFileBase64
      });
      if (success) {
        toast({ title: 'Success', description: `${uploadFileName} uploaded to Drive.` });
        setUploadFileBase64(null);
        setUploadFileName('');
        fetchDriveFiles();
      } else {
        throw new Error(error || 'Upload failed');
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Upload Failed', description: err.message });
    } finally {
      setIsUploadingGlobal(false);
    }
  };

  const handleCreateGlobalReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!globalReminderTitle.trim()) return;
    setIsSchedulingGlobal(true);
    try {
      const { success, error } = await createGoogleCalendarEventAction({
        accessToken: currentUserProfile?.gmailAccessToken || '',
        title: globalReminderTitle,
        description: globalReminderDesc,
        dateStr: globalReminderDate,
        timeStr: globalReminderTime
      });
      if (success) {
        toast({ title: 'Scheduled', description: 'Reminder added to Google Calendar.' });
        setGlobalReminderTitle('');
        setGlobalReminderDesc('');
      } else {
        throw new Error(error || 'Failed');
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Failed to Schedule', description: err.message });
    } finally {
      setIsSchedulingGlobal(false);
    }
  };

  const myEntityId = isAdmin ? 'HEAD_OFFICE' : currentUserProfile?.branchId;

  const inboxLetters = React.useMemo(() => {
    if (!myEntityId) return [];
    let list = (dispatchLetters || []).filter(l => l.internalRecipientId === myEntityId);
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      list = list.filter(l => 
        l.dispatchNo.toLowerCase().includes(q) || 
        (l.recipient || '').toLowerCase().includes(q) || 
        (l.subject || '').toLowerCase().includes(q)
      );
    }
    return list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [dispatchLetters, searchQuery, myEntityId]);

  const filteredLetters = React.useMemo(() => {
    let list = [...(dispatchLetters || [])];
    if (!isAdmin) {
      list = list.filter(l => l.branchId === currentUserProfile?.branchId || l.createdBy === currentUserProfile?.uid);
    }
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      list = list.filter(l => 
        l.dispatchNo.toLowerCase().includes(q) || 
        (l.recipient || '').toLowerCase().includes(q) || 
        (l.subject || '').toLowerCase().includes(q)
      );
    }
    return list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [dispatchLetters, searchQuery, isAdmin, currentUserProfile]);

  const handleCreateNew = () => {
    setSelectedLetter(null);
    setActiveTab('editor');
  };

  const handleEdit = (letter: DispatchLetter) => {
    setSelectedLetter(letter);
    setActiveTab('editor');
  };

  const handleSaveLetter = async (data: any) => {
    try {
      addDispatchLetter(data);

      // Check if this letter represents a formal institutional request requiring approval
      const purpose = data.communicationPurpose;
      if (purpose && [
        'Permission Request',
        'Purchase Approval',
        'Duty Assignment / Duty Permission',
        'Action Required',
        'Survey / Form Assignment',
        'Official Reply / Compliance Report'
      ].includes(purpose)) {
        try {
          const purposeKeyMap: Record<string, string> = {
            'Permission Request': 'permission_request',
            'Purchase Approval': 'purchase_approval',
            'Duty Assignment / Duty Permission': 'duty_assignment',
            'Action Required': 'action_required',
            'Survey / Form Assignment': 'survey_assignment',
            'Official Reply / Compliance Report': 'official_reply',
          };

          await fetch('/api/communication/workflow', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'submit_request',
              referenceNumber: data.dispatchNo,
              dispatchLetterId: data.id,
              branchId: currentUserProfile?.branchId || currentUser?.uid || 'main-branch',
              branchName: currentUserProfile?.branchName || 'SGPC Institutional Branch',
              requesterId: currentUser?.uid || 'user',
              requesterName: currentUserProfile?.name || currentUser?.displayName || 'Branch Officer',
              department: currentUserProfile?.department || 'Administration',
              purpose: purposeKeyMap[purpose] || 'general_correspondence',
              subcategory: data.requestSubcategory,
              subject: data.subject,
              description: data.content?.replace(/<[^>]*>/g, ' ').slice(0, 300) || data.subject,
              priority: data.priority || 'Normal',
              requiredAction: data.requiredAction,
              dueDate: data.dueDate,
              purchaseDetails: data.purchaseDetails,
              dutyDetails: data.dutyDetails,
            }),
          });
          fetchWorkflowSummary();
          toast({
            title: 'Submitted to Approval Queue',
            description: `Official request logged: "${purpose}". Status is Pending Approval — Official Response Awaited.`,
          });
        } catch (we: any) {
          console.warn('Failed to register workflow record:', we);
        }
      } else {
        toast({ title: 'Success', description: 'Letter record has been processed.' });
      }

      setActiveTab('register');
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    }
  };

  const handlePrint = (letter: DispatchLetter) => {
    const displayDate = isValid(new Date(letter.date)) ? format(new Date(letter.date), 'dd/MM/yyyy') : letter.date;
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(`
        <html>
          <head>
            <title>Print Letter - ${letter.dispatchNo}</title>
            <style>
              @font-face {
                font-family: 'Raavi';
                src: local('Raavi'), local('Gurmukhi MN');
              }
              body { font-family: ${letter.fontFamily}; margin: 0; padding: 0; }
              .page { width: 210mm; height: 297mm; padding: ${letter.topMargin || '25'}mm ${letter.sideMargin || '25'}mm 25mm ${letter.sideMargin || '25'}mm; box-sizing: border-box; position: relative; }
              .header { display: flex; justify-content: space-between; margin-bottom: ${letter.headerSpacing || '20'}mm; font-size: 10pt; line-height: 1.2; font-weight: bold; }
              .recipient { margin-bottom: ${letter.recipientSpacing || '20'}mm; text-align: left; }
              .subject { font-weight: bold; text-decoration: underline; margin-bottom: ${letter.subjectSpacing || '15'}mm; text-align: left; }
              .content { text-align: justify; line-height: ${letter.lineHeight || '1.5'}; font-size: ${letter.fontSize || '12pt'}; margin-top: ${letter.bodySpacing || '0'}mm; }
              @media print { .no-print { display: none; } }
            </style>
          </head>
          <body>
            <div class="page">
              <div class="header">
                <p>${letter.dispatchLabel || 'Ref. No.:'} ${letter.dispatchNo}</p>
                <p>${letter.dateLabel || 'Date:'} ${displayDate}</p>
              </div>
              <div class="recipient">
                ${letter.toLabel || 'To,'}<br/>
                ${letter.recipient.split('\n').join('<br/>')}
              </div>
              <div class="subject">
                ${letter.subjectLabel || 'Subject:'} ${letter.subject}
              </div>
              <div class="content">
                ${letter.content}
              </div>
            </div>
            <script>window.onload = () => { window.print(); window.close(); }</script>
          </body>
        </html>
      `);
      printWindow.document.close();
    }
  };

  const handleDownloadPdf = async (letter: DispatchLetter) => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const topMargin = parseInt(letter.topMargin || '25');
    const sideMargin = parseInt(letter.sideMargin || '25');
    const headerGap = parseInt(letter.headerSpacing || '20');
    const recipientGap = parseInt(letter.recipientSpacing || '20');
    const subjectGap = parseInt(letter.subjectSpacing || '15');
    const bodyGap = parseInt(letter.bodySpacing || '0');

    doc.setFontSize(10);
    doc.text(`${letter.dispatchLabel || 'Ref. No.:'} ${letter.dispatchNo}`, sideMargin, topMargin, { align: 'left' });
    doc.text(`${letter.dateLabel || 'Date:'} ${format(new Date(letter.date), 'dd/MM/yyyy')}`, 210 - sideMargin, topMargin, { align: 'right' });

    let currentY = topMargin + headerGap;
    doc.text(letter.toLabel || 'To,', sideMargin, currentY);
    const recipientLines = doc.splitTextToSize(letter.recipient, 210 - (2 * sideMargin));
    doc.text(recipientLines, sideMargin, currentY + 5);

    currentY += 5 + (recipientLines.length * 5) + recipientGap;
    doc.setFont('helvetica', 'bold');
    doc.text(`${letter.subjectLabel || 'Subject:'} ${letter.subject}`, sideMargin, currentY);
    doc.setLineWidth(0.5);
    doc.line(sideMargin, currentY + 1, sideMargin + doc.getTextWidth(`${letter.subjectLabel || 'Subject:'} ${letter.subject}`), currentY + 1);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(parseInt(letter.fontSize || '12') || 12);
    currentY += subjectGap + bodyGap;
    
    const cleanText = letter.content.replace(/<[^>]*>/g, '\n').replace(/\n\s*\n/g, '\n');
    const bodyLines = doc.splitTextToSize(cleanText, 210 - (2 * sideMargin));
    const actorId = currentUser?.uid || 'Unknown';
    const actorBranchId = currentUserProfile?.branchId || 'Unknown';
    await generateSecurePdf(firestore, doc, 'Document Export', actorId, actorBranchId, { approvalStatus: 'Draft' });
    doc.save(`Letter_${letter.dispatchNo.replace(/\//g, '_')}.pdf`);
  };

  const generatePdfBase64 = async (letter: DispatchLetter): Promise<string> => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const topMargin = parseInt(letter.topMargin || '25');
    const sideMargin = parseInt(letter.sideMargin || '25');
    const headerGap = parseInt(letter.headerSpacing || '20');
    const recipientGap = parseInt(letter.recipientSpacing || '20');
    const subjectGap = parseInt(letter.subjectSpacing || '15');
    const bodyGap = parseInt(letter.bodySpacing || '0');

    doc.setFontSize(10);
    doc.text(`${letter.dispatchLabel || 'Ref. No.:'} ${letter.dispatchNo}`, sideMargin, topMargin, { align: 'left' });
    doc.text(`${letter.dateLabel || 'Date:'} ${format(new Date(letter.date), 'dd/MM/yyyy')}`, 210 - sideMargin, topMargin, { align: 'right' });

    let currentY = topMargin + headerGap;
    doc.text(letter.toLabel || 'To,', sideMargin, currentY);
    const recipientLines = doc.splitTextToSize(letter.recipient, 210 - (2 * sideMargin));
    doc.text(recipientLines, sideMargin, currentY + 5);

    currentY += 5 + (recipientLines.length * 5) + recipientGap;
    doc.setFont('helvetica', 'bold');
    doc.text(`${letter.subjectLabel || 'Subject:'} ${letter.subject}`, sideMargin, currentY);
    doc.setLineWidth(0.5);
    doc.line(sideMargin, currentY + 1, sideMargin + doc.getTextWidth(`${letter.subjectLabel || 'Subject:'} ${letter.subject}`), currentY + 1);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(parseInt(letter.fontSize || '12') || 12);
    currentY += subjectGap + bodyGap;
    
    const cleanText = letter.content.replace(/<[^>]*>/g, '\n').replace(/\n\s*\n/g, '\n');
    const bodyLines = doc.splitTextToSize(cleanText, 210 - (2 * sideMargin));
    doc.text(bodyLines, sideMargin, currentY, { lineHeightFactor: parseFloat(letter.lineHeight || '1.5') || 1.5, align: 'justify' });

    const actorId = currentUser?.uid || 'Unknown';
    const actorBranchId = currentUserProfile?.branchId || 'Unknown';
    const dataUri = await generateSecurePdf(firestore, doc, 'Document Export', actorId, actorBranchId, { approvalStatus: 'Draft' });
    doc.output('datauristring');
    return dataUri.split(',')[1];
  };

  const handleOpenMailDialog = (letter: DispatchLetter) => {
    setMailLetter(letter);
    setMailSubject(`Official Correspondence: ${letter.subject}`);
    setMailBody(`Dear Sir/Madam,\n\nPlease find attached the official correspondence Ref. No. ${letter.dispatchNo} dated ${format(new Date(letter.date), 'dd/MM/yyyy')} regarding "${letter.subject}".\n\nRegards,\nSGPC Ledger Admin`);
    setMailTo('');
    setMailDialogOpen(true);
  };

  const handleSendMail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mailLetter) return;
    
    setIsSendingMail(true);
    try {
      const fileBase64 = await generatePdfBase64(mailLetter);
      const fileName = `Letter_${mailLetter.dispatchNo.replace(/\//g, '_')}.pdf`;
      
      const { success, error, transport } = await sendGmailEmailAction({
        accessToken: currentUserProfile?.gmailAccessToken,
        to: mailTo,
        subject: mailSubject,
        body: mailBody,
        fileName,
        fileBase64
      });
      
      if (success) {
        toast({
          title: 'Success',
          description: `Email sent successfully with PDF attachment${transport ? ` (${transport})` : ''}!`,
        });
        setMailDialogOpen(false);
      } else {
        throw new Error(error || 'Failed to send email.');
      }
    } catch (err: any) {
      console.error(err);
      toast({
        variant: 'destructive',
        title: 'Send Failed',
        description: err.message || 'An error occurred while sending the email.',
      });
    } finally {
      setIsSendingMail(false);
    }
  };

  return (
    <div className="space-y-10 animate-in fade-in duration-500 max-w-[1600px] mx-auto">
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-8">
        <div className="space-y-1">
            <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[10px]">
                <Send className="h-3 w-3" />
                SGPC Institutional Communication & Official DAK Registry
            </div>
            <h1 className="text-4xl font-black tracking-tighter md:text-5xl lg:text-6xl text-slate-900 dark:text-slate-50">
                Communication Hub
            </h1>
            <p className="text-muted-foreground font-medium text-lg">
                Official Correspondence, Outgoing Dispatch (DAK Out), Inward DAK Register, Executive Circulars & Speed Post Records.
            </p>
        </div>
        
        <div className="flex flex-wrap items-center gap-4 bg-white dark:bg-slate-900 p-4 rounded-[2.5rem] border shadow-xl">
            {isAdmin && (
                <div className="grid gap-1.5 px-2">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-1">Branch Context</Label>
                    <Select value={selectedUserIdForAdmin || 'all-users'} onValueChange={(val) => setSelectedUserIdForAdmin(val === 'all-users' ? null : val)}>
                        <SelectTrigger className="w-[200px] border-none bg-muted/50 rounded-2xl font-bold h-10"><SelectValue placeholder="All Branches" /></SelectTrigger>
                        <SelectContent className="rounded-2xl shadow-2xl">
                            <SelectItem value="all-users" className="font-bold text-primary">Global Consolidated</SelectItem>
                            {safeNonAdminUsers.map(user => <SelectItem key={user.uid} value={user.uid}>{user.displayName || user.email}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </div>
            )}
            <div className="grid gap-1.5 px-2 border-l">
                <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-1">Search Matrix</Label>
                <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input placeholder="Ref No. or Recipient..." className="pl-10 border-none bg-muted/50 rounded-xl h-10 text-xs font-bold w-64 shadow-inner" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
                </div>
            </div>
            <div className="pl-2 border-l flex items-center gap-2.5">
                <Button
                    variant="outline"
                    size="lg"
                    className="h-14 px-6 rounded-3xl font-black text-xs gap-2 border-indigo-200 text-indigo-700 bg-indigo-50/50 hover:bg-indigo-100 shadow-md active:scale-95 transition-all"
                    onClick={() => setActiveTab('surveys')}
                >
                    <ClipboardList className="h-4 w-4 text-indigo-600" />
                    Surveys &amp; Forms
                </Button>
                <Button size="lg" className="h-14 px-8 rounded-3xl font-black text-base shadow-xl active:scale-95 transition-all" onClick={handleCreateNew}>
                    <PlusCircle className="mr-2 h-5 w-5" /> New Letter
                </Button>
            </div>
        </div>
      </div>

      {/* Real-time Institutional Indicators */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <Card className="rounded-3xl border-none shadow-lg bg-primary text-white overflow-hidden relative">
            <CardHeader className="pb-1 pt-4 px-4"><CardTitle className="text-[10px] font-black uppercase tracking-widest text-white/70">Dispatched</CardTitle></CardHeader>
            <CardContent className="px-4 pb-4">
              <div className="text-2xl font-black">{filteredLetters.length}</div>
              <p className="text-[9px] font-bold text-white/50 uppercase">DAK Out Registry</p>
            </CardContent>
        </Card>
        <Card className="rounded-3xl border shadow-md bg-white dark:bg-slate-900 overflow-hidden">
            <CardHeader className="pb-1 pt-4 px-4"><CardTitle className="text-[10px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-1"><MailOpen className="h-3 w-3 text-emerald-600" /> Inward DAK</CardTitle></CardHeader>
            <CardContent className="px-4 pb-4">
              <div className="text-2xl font-black text-slate-900 dark:text-slate-100">{receiptLetters?.length || 0}</div>
              <p className="text-[9px] font-bold text-muted-foreground uppercase">Incoming Registered</p>
            </CardContent>
        </Card>
        <Card className="rounded-3xl border shadow-md bg-white dark:bg-slate-900 overflow-hidden">
            <CardHeader className="pb-1 pt-4 px-4"><CardTitle className="text-[10px] font-black uppercase tracking-widest text-amber-600 flex items-center gap-1"><ShieldCheck className="h-3 w-3 text-amber-600" /> Approvals</CardTitle></CardHeader>
            <CardContent className="px-4 pb-4">
              <div className="text-2xl font-black text-amber-600">
                {workflowRequests.filter(r => r.status === 'Pending Approval').length}
              </div>
              <p className="text-[9px] font-bold text-muted-foreground uppercase">Official Response Awaited</p>
            </CardContent>
        </Card>
        <Card className="rounded-3xl border shadow-md bg-white dark:bg-slate-900 overflow-hidden">
            <CardHeader className="pb-1 pt-4 px-4"><CardTitle className="text-[10px] font-black uppercase tracking-widest text-blue-600 flex items-center gap-1"><Building2 className="h-3 w-3 text-blue-600" /> Purchases</CardTitle></CardHeader>
            <CardContent className="px-4 pb-4">
              <div className="text-2xl font-black text-blue-600">
                {workflowRequests.filter(r => r.purpose === 'purchase_approval' && r.status === 'Pending Approval').length}
              </div>
              <p className="text-[9px] font-bold text-muted-foreground uppercase">Purchase Pending</p>
            </CardContent>
        </Card>
        <Card className="rounded-3xl border shadow-md bg-white dark:bg-slate-900 overflow-hidden">
            <CardHeader className="pb-1 pt-4 px-4"><CardTitle className="text-[10px] font-black uppercase tracking-widest text-indigo-600 flex items-center gap-1"><ClipboardCheck className="h-3 w-3 text-indigo-600" /> Duties</CardTitle></CardHeader>
            <CardContent className="px-4 pb-4">
              <div className="text-2xl font-black text-indigo-600">
                {workflowRequests.filter(r => r.purpose === 'duty_assignment' && r.status === 'Pending Approval').length}
              </div>
              <p className="text-[9px] font-bold text-muted-foreground uppercase">Duty Pending</p>
            </CardContent>
        </Card>
        <Card className="rounded-3xl border shadow-md bg-white dark:bg-slate-900 overflow-hidden">
            <CardHeader className="pb-1 pt-4 px-4"><CardTitle className="text-[10px] font-black uppercase tracking-widest text-emerald-600 flex items-center gap-1"><CheckCircle2 className="h-3 w-3 text-emerald-600" /> Execution</CardTitle></CardHeader>
            <CardContent className="px-4 pb-4">
              <div className="text-2xl font-black text-emerald-600">
                {workflowRequests.filter(r => ['Execution Pending', 'Work in Progress', 'Completion Submitted'].includes(r.status)).length}
              </div>
              <p className="text-[9px] font-bold text-muted-foreground uppercase">Work in Progress</p>
            </CardContent>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-10">
        <div className="relative">
            <div className="absolute top-1/2 left-0 w-full h-px bg-muted -translate-y-1/2 -z-10" />
            <TabsList className="bg-transparent h-auto w-full flex flex-wrap justify-center gap-6 p-0">
                {availableTabs.map(tab => {
                    const TabIcon = tab.icon;
                    return (
                        <TabsTrigger 
                            key={tab.id}
                            value={tab.id} 
                            className="flex-1 min-w-[140px] max-w-[200px] flex flex-col items-center gap-2 bg-white dark:bg-slate-900 border-2 p-4 rounded-2xl transition-all duration-300 shadow-sm data-[state=active]:border-primary data-[state=active]:bg-primary/5 data-[state=active]:shadow-md data-[state=active]:-translate-y-1"
                        >
                            <div className={cn("h-10 w-10 rounded-xl flex items-center justify-center transition-colors", activeTab === tab.id ? "bg-primary text-white" : "bg-muted text-muted-foreground")}>
                                <div className="relative">
                                    <TabIcon className="h-5 w-5" />
                                    {tab.id === 'inbox' && inboxLetters.length > 0 && <span className="absolute -top-2 -right-2 h-4 w-4 bg-destructive rounded-full flex items-center justify-center text-[8px] font-bold text-white">{inboxLetters.length}</span>}
                                    {tab.id === 'incoming-dak' && receiptLetters && receiptLetters.length > 0 && <span className="absolute -top-2 -right-2 h-4 w-4 bg-emerald-600 rounded-full flex items-center justify-center text-[8px] font-bold text-white">{receiptLetters.length}</span>}
                                </div>
                            </div>
                            <span className="text-[10px] font-black uppercase tracking-widest">{tab.label}</span>
                        </TabsTrigger>
                    );
                })}
            </TabsList>
        </div>

        <TabsContent value="inbox" className="m-0 focus-visible:ring-0 space-y-4">
            <Card className="rounded-[2.5rem] border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden bg-white dark:bg-slate-900">
                <CardHeader className="bg-slate-50/70 dark:bg-slate-800/50 border-b border-slate-100 dark:border-slate-800 py-5 px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                            <Mail className="h-5 w-5" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <CardTitle className="text-lg font-black text-slate-900 dark:text-white">Internal Mail & Dispatch Inbox</CardTitle>
                                <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px] font-bold">
                                    {inboxLetters.length} Messages
                                </Badge>
                            </div>
                            <CardDescription className="text-xs font-medium text-slate-500">Official correspondence, memos and letters addressed to this office from SGPC institutions.</CardDescription>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-[10px] font-mono text-slate-500 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1">
                            Internal Secure Mailroom
                        </Badge>
                    </div>
                </CardHeader>
                <CardContent className="p-0 divide-y divide-slate-100 dark:divide-slate-800">
                    {inboxLetters.length > 0 ? (
                        inboxLetters.map(letter => {
                            const senderName = getUserName(letter.branchId) || 'SGPC Authority';
                            const initials = senderName.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase() || 'SG';
                            return (
                                <div 
                                    key={letter.id} 
                                    className="p-4 sm:px-6 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-all flex flex-col md:flex-row md:items-center justify-between gap-4 group"
                                >
                                    <div className="flex items-start gap-4 min-w-0 flex-1">
                                        <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-indigo-500 to-primary text-white font-black text-xs flex items-center justify-center shrink-0 shadow-sm shadow-primary/20">
                                            {initials}
                                        </div>
                                        <div className="min-w-0 flex-1 space-y-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-black text-xs text-slate-900 dark:text-slate-100 tracking-tight">
                                                    {senderName}
                                                </span>
                                                <Badge variant="outline" className="font-mono text-[9px] font-bold text-primary border-primary/30 bg-primary/5 px-2 py-0">
                                                    Ref: {letter.dispatchNo}
                                                </Badge>
                                                {letter.confidential && (
                                                    <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-300 text-[9px] font-bold">
                                                        Confidential
                                                    </Badge>
                                                )}
                                                {letter.urgent && (
                                                    <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-300 text-[9px] font-bold">
                                                        Urgent
                                                    </Badge>
                                                )}
                                            </div>
                                            <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                                                {letter.subject}
                                            </p>
                                            <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 leading-relaxed">
                                                {letter.content?.replace(/<[^>]*>?/gm, '') || 'Official institutional communication...'}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between md:justify-end gap-3 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-slate-100 dark:border-slate-800">
                                        <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 shrink-0">
                                            {isValid(new Date(letter.date)) ? format(new Date(letter.date), 'dd MMM yyyy') : letter.date}
                                        </span>
                                        <div className="flex items-center gap-1.5 opacity-90 group-hover:opacity-100 transition-opacity">
                                            <Button 
                                                variant="outline" 
                                                size="sm" 
                                                className="h-8 px-3 rounded-xl text-xs font-bold gap-1.5 border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800" 
                                                onClick={() => handlePrint(letter)} 
                                                title="View / Print Letter"
                                            >
                                                <Printer className="h-3.5 w-3.5 text-primary" />
                                                <span>Print</span>
                                            </Button>
                                            <Button 
                                                variant="outline" 
                                                size="sm" 
                                                className="h-8 px-3 rounded-xl text-xs font-bold gap-1.5 border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800" 
                                                onClick={() => handleDownloadPdf(letter)} 
                                                title="Download PDF"
                                            >
                                                <Download className="h-3.5 w-3.5 text-emerald-600" />
                                                <span>PDF</span>
                                            </Button>
                                        </div>
                                    </div>
                                </div>
                            );
                        })
                    ) : (
                        <div className="text-center py-16 px-4">
                            <MailOpen className="h-12 w-12 mx-auto mb-3 opacity-20 text-primary" />
                            <p className="font-extrabold text-sm text-slate-700 dark:text-slate-300">Internal Inbox is Empty</p>
                            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                                No letters have been dispatched specifically to this branch context yet. All official correspondence sent by Head Office or sister institutions will appear here.
                            </p>
                        </div>
                    )}
                </CardContent>
            </Card>
        </TabsContent>

        <TabsContent value="register" className="m-0 focus-visible:ring-0">
            <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden">
                <CardHeader className="bg-muted/30 border-b py-6 flex-row items-center justify-between">
                    <div>
                        <CardTitle className="text-xl font-black">Dispatch Ledger</CardTitle>
                        <CardDescription className="text-sm font-medium">Digital archive of all outgoing institutional communications.</CardDescription>
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    <Table>
                        <TableHeader className="bg-muted/50 border-none">
                            <TableRow className="border-none">
                                <TableHead className="pl-8 text-[10px] font-black uppercase tracking-widest">Ref. No.</TableHead>
                                <TableHead className="text-[10px] font-black uppercase tracking-widest text-center">Date</TableHead>
                                <TableHead className="text-[10px] font-black uppercase tracking-widest">Recipient</TableHead>
                                <TableHead className="text-[10px] font-black uppercase tracking-widest">Subject</TableHead>
                                {isAdmin && <TableHead className="text-[10px] font-black uppercase tracking-widest">Branch</TableHead>}
                                <TableHead className="text-right pr-8 text-[10px] font-black uppercase tracking-widest">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filteredLetters.length > 0 ? (
                                filteredLetters.map(letter => (
                                    <TableRow key={letter.id} className="border-muted/50 hover:bg-muted/20 transition-all">
                                        <TableCell className="pl-8 font-mono text-[10px] font-black text-primary uppercase">{letter.dispatchNo}</TableCell>
                                        <TableCell className="text-center font-bold text-xs">{format(new Date(letter.date), 'dd/MM/yyyy')}</TableCell>
                                        <TableCell className="max-w-[200px] truncate font-black text-xs uppercase tracking-tight">{letter.recipient}</TableCell>
                                        <TableCell className="max-w-[300px] truncate text-muted-foreground text-[11px] font-medium">{letter.subject}</TableCell>
                                        {isAdmin && <TableCell><Badge variant="outline" className="text-[9px] uppercase font-black px-2 border-primary/20 text-primary">{getUserName(letter.branchId)}</Badge></TableCell>}
                                        <TableCell className="text-right pr-8">
                                            <div className="flex items-center justify-end gap-2">
                                                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-xl hover:bg-primary/5 text-primary" onClick={() => handleEdit(letter)} title="View/Edit"><Eye className="h-4 w-4" /></Button>
                                                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-xl hover:bg-primary/5 text-primary" onClick={() => handlePrint(letter)} title="Print"><Printer className="h-4 w-4" /></Button>
                                                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-xl hover:bg-primary/5 text-primary" onClick={() => handleDownloadPdf(letter)} title="Download PDF"><Download className="h-4 w-4" /></Button>
                                                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-xl hover:bg-primary/5 text-primary" onClick={() => handleOpenMailDialog(letter)} title="Send via Email"><Mail className="h-4 w-4" /></Button>
                                                <AlertDialog>
                                                    <AlertDialogTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 rounded-xl text-destructive hover:bg-destructive/5"><Trash2 className="h-4 w-4" /></Button></AlertDialogTrigger>
                                                    <AlertDialogContent className="rounded-3xl border-none shadow-2xl">
                                                        <AlertDialogHeader><AlertDialogTitle className="text-xl font-black">Archive Record?</AlertDialogTitle><AlertDialogDescription className="text-sm font-medium">This will permanently remove the dispatch record for <b>{letter.dispatchNo}</b> from the branch registry.</AlertDialogDescription></AlertDialogHeader>
                                                        <AlertDialogFooter><AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel><AlertDialogAction onClick={() => deleteDispatchLetter(letter.id)} className="rounded-2xl font-bold bg-destructive text-white border-none shadow-lg">Delete Permanently</AlertDialogAction></AlertDialogFooter>
                                                    </AlertDialogContent>
                                                </AlertDialog>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow><TableCell colSpan={isAdmin ? 6 : 5} className="h-64 text-center text-muted-foreground italic">No dispatch records identified in this scope.</TableCell></TableRow>
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </TabsContent>

        <TabsContent value="incoming-dak" className="m-0 focus-visible:ring-0">
            <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden">
                <CardHeader className="bg-muted/30 border-b py-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2">
                          <CardTitle className="text-xl font-black">Inward DAK Registry</CardTitle>
                          <Badge className="bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/40 text-[10px]">ਆਮਦ ਡਾਕ ਰਜਿਸਟਰ</Badge>
                          {currentUserProfile?.gmailAuthorized ? (
                            <Badge className="bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-400/30 text-[10px] gap-1">
                              <CheckCircle2 className="w-3 h-3 text-blue-600" /> Branch Gmail Linked
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-amber-700 border-amber-300 bg-amber-50 dark:bg-amber-950/40 text-[10px]">
                              Gmail Unlinked
                            </Badge>
                          )}
                        </div>
                        <CardDescription className="text-sm font-medium mt-1">Official incoming correspondence, letters from branch Gmail ID, and diary records received by this office.</CardDescription>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                        <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border rounded-2xl px-2.5 py-1 text-xs">
                          <span className="text-[10px] font-bold text-slate-500 uppercase">Fetch:</span>
                          <Select value={syncDaysBack} onValueChange={setSyncDaysBack}>
                            <SelectTrigger className="h-7 border-none text-xs font-black p-0 w-20 shadow-none">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl">
                              <SelectItem value="7">Last 7 days</SelectItem>
                              <SelectItem value="15">Last 15 days</SelectItem>
                              <SelectItem value="30">Last 30 days</SelectItem>
                              <SelectItem value="60">Last 60 days</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <Button 
                          onClick={handleSyncGmailLetters} 
                          disabled={isSyncingGmail}
                          variant="outline" 
                          className="gap-2 border-blue-300 text-blue-700 hover:bg-blue-50 dark:border-blue-800 dark:text-blue-300 rounded-2xl text-xs font-bold shrink-0 shadow-sm"
                        >
                          {isSyncingGmail ? <Loader2 className="w-4 h-4 animate-spin text-blue-600" /> : <RefreshCw className="w-4 h-4 text-blue-600" />}
                          {isSyncingGmail ? 'Syncing...' : 'Fetch Letters from Branch Gmail'}
                        </Button>

                        <Button onClick={() => window.location.href = '/dashboard/receipt'} className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-bold shrink-0 shadow-sm">
                            <Inbox className="w-4 h-4" /> Open Inward Desk & Scanner
                        </Button>
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    <Table>
                        <TableHeader className="bg-muted/50 border-none">
                            <TableRow className="border-none">
                                <TableHead className="pl-8 text-[10px] font-black uppercase tracking-widest">Inward Diary No.</TableHead>
                                <TableHead className="text-[10px] font-black uppercase tracking-widest text-center">Received Date</TableHead>
                                <TableHead className="text-[10px] font-black uppercase tracking-widest">Sender Ministry / Organization</TableHead>
                                <TableHead className="text-[10px] font-black uppercase tracking-widest">Subject Matter</TableHead>
                                <TableHead className="text-right pr-8 text-[10px] font-black uppercase tracking-widest">Status</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {(receiptLetters && receiptLetters.length > 0) ? (
                                receiptLetters.map(rec => (
                                    <TableRow key={rec.id} className="border-muted/50 hover:bg-muted/20 transition-all">
                                        <TableCell className="pl-8 font-mono text-[10px] font-black text-emerald-600 uppercase">{rec.receiptNo}</TableCell>
                                        <TableCell className="text-center font-bold text-xs">{format(new Date(rec.date), 'dd/MM/yyyy')}</TableCell>
                                        <TableCell className="max-w-[200px] truncate font-black text-xs uppercase tracking-tight">{rec.sender}</TableCell>
                                        <TableCell className="max-w-[320px] truncate text-muted-foreground text-[11px] font-medium">{rec.subject}</TableCell>
                                        <TableCell className="text-right pr-8">
                                            <Badge variant="outline" className="text-[9px] border-emerald-300 text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40">Logged in Diary</Badge>
                                        </TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={5} className="h-64 text-center text-muted-foreground">
                                        <MailOpen className="w-10 h-10 mx-auto mb-2 opacity-30 text-emerald-600" />
                                        <p className="font-semibold text-sm">No incoming DAK logged yet.</p>
                                        <Button variant="link" onClick={() => window.location.href = '/dashboard/receipt'} className="text-xs text-emerald-600 mt-1">
                                          Log your first Inward DAK Record →
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </TabsContent>

        <TabsContent value="resolutions" className="m-0 focus-visible:ring-0">
            <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden">
                <CardHeader className="bg-muted/30 border-b py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2">
                          <CardTitle className="text-xl font-black">Official Resolutions & Circulars</CardTitle>
                          <Badge className="bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-500/40 text-[10px]">ਦਫ਼ਤਰੀ ਹੁਕਮ ਤੇ ਮਤੇ</Badge>
                        </div>
                        <CardDescription className="text-sm font-medium mt-1">Institutional resolutions passed by the SGPC Executive Committee, General House, and Chief Secretary Directives.</CardDescription>
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    <Table>
                        <TableHeader className="bg-muted/50 border-none">
                            <TableRow className="border-none">
                                <TableHead className="pl-8 text-[10px] font-black uppercase tracking-widest">Resolution No.</TableHead>
                                <TableHead className="text-[10px] font-black uppercase tracking-widest text-center">Enactment Date</TableHead>
                                <TableHead className="text-[10px] font-black uppercase tracking-widest">Category & Authority</TableHead>
                                <TableHead className="text-[10px] font-black uppercase tracking-widest">Official Subject & Directive</TableHead>
                                <TableHead className="text-right pr-8 text-[10px] font-black uppercase tracking-widest">Legal Status</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            <TableRow className="border-muted/50 hover:bg-muted/20 transition-all">
                                <TableCell className="pl-8 font-mono text-[10px] font-black text-amber-600 uppercase">SGPC/RES/2026/014</TableCell>
                                <TableCell className="text-center font-bold text-xs">15/03/2026</TableCell>
                                <TableCell className="font-bold text-xs">
                                  <Badge variant="outline" className="text-[9px] border-amber-400 text-amber-800">Executive Committee</Badge>
                                </TableCell>
                                <TableCell className="max-w-[340px] text-xs font-medium">
                                  <div className="font-bold text-slate-900 dark:text-slate-100">ਸਾਲਾਨਾ ਬਜਟ ਅਲਾਟਮੈਂਟ ਅਤੇ ਹਾਰਡ-ਸਟਾਪ ਲਿਮਿਟ ਸੰਬੰਧੀ ਕਾਰਜਕਾਰਨੀ ਮਤਾ</div>
                                  <div className="text-[11px] text-muted-foreground mt-0.5">Approval of Institutional Annual Budget Outlay & Hard-Stop Ceiling for FY 2026-2027 across all 14 heads.</div>
                                </TableCell>
                                <TableCell className="text-right pr-8">
                                    <Badge className="bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[9px]">ENACTED</Badge>
                                </TableCell>
                            </TableRow>

                            <TableRow className="border-muted/50 hover:bg-muted/20 transition-all">
                                <TableCell className="pl-8 font-mono text-[10px] font-black text-amber-600 uppercase">SGPC/CIR/2026/089</TableCell>
                                <TableCell className="text-center font-bold text-xs">28/02/2026</TableCell>
                                <TableCell className="font-bold text-xs">
                                  <Badge variant="outline" className="text-[9px] border-blue-400 text-blue-800">Education Directorate</Badge>
                                </TableCell>
                                <TableCell className="max-w-[340px] text-xs font-medium">
                                  <div className="font-bold text-slate-900 dark:text-slate-100">ਬਾਇਓਮੈਟ੍ਰਿਕ ਹਾਜ਼ਰੀ ਅਤੇ ਡਿਜੀਟਲ ਪੇਅਰੋਲ ਲਾਗੂ ਕਰਨ ਸੰਬੰਧੀ ਸਰਕੂਲਰ</div>
                                  <div className="text-[11px] text-muted-foreground mt-0.5">Mandatory Implementation of Hardware Biometric Attendance & Multi-Factor Payroll Verification across all SGPC Colleges & Schools.</div>
                                </TableCell>
                                <TableCell className="text-right pr-8">
                                    <Badge className="bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[9px]">ACTIVE</Badge>
                                </TableCell>
                            </TableRow>

                            <TableRow className="border-muted/50 hover:bg-muted/20 transition-all">
                                <TableCell className="pl-8 font-mono text-[10px] font-black text-amber-600 uppercase">SGPC/CIR/2026/055</TableCell>
                                <TableCell className="text-center font-bold text-xs">20/01/2026</TableCell>
                                <TableCell className="font-bold text-xs">
                                  <Badge variant="outline" className="text-[9px] border-purple-400 text-purple-800">Treasury Controller</Badge>
                                </TableCell>
                                <TableCell className="max-w-[340px] text-xs font-medium">
                                  <div className="font-bold text-slate-900 dark:text-slate-100">ਦਫ਼ਤਰੀ ਪੱਤਰ-ਵਿਹਾਰ, ਡਾਕ ਰਜਿਸਟਰ ਅਤੇ ਕਿਊ.ਆਰ. ਤਸਦੀਕੀ ਸਟੈਂਪ ਹਦਾਇਤਾਂ</div>
                                  <div className="text-[11px] text-muted-foreground mt-0.5">Standardization of Centralized DAK Inward/Outward Reference Numbering & Cryptographic QR Anti-Counterfeit Verification.</div>
                                </TableCell>
                                <TableCell className="text-right pr-8">
                                    <Badge className="bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[9px]">ENFORCED</Badge>
                                </TableCell>
                            </TableRow>
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </TabsContent>

        <TabsContent value="editor" className="m-0 focus-visible:ring-0">
            <LetterEditor initialLetter={selectedLetter} onSave={handleSaveLetter} onCancel={() => setActiveTab('register')} />
        </TabsContent>

        <TabsContent value="google-hub" className="m-0 focus-visible:ring-0">
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
                {/* Left Side: Drive File Hub */}
                <div className="lg:col-span-3 space-y-6">
                    <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden">
                        <CardHeader className="bg-muted/30 border-b py-6 flex-row items-center justify-between">
                            <div>
                                <CardTitle className="text-xl font-black flex items-center gap-2">
                                    <Cloud className="h-5 w-5 text-primary" />
                                    Google Drive Repository
                                </CardTitle>
                                <CardDescription className="text-sm font-medium">Manage and upload documents to Google Drive.</CardDescription>
                            </div>
                            <Button 
                                variant="ghost" 
                                size="icon" 
                                onClick={fetchDriveFiles} 
                                disabled={isFetchingDrive || !currentUserProfile?.gmailAuthorized}
                                className="h-10 w-10 rounded-xl bg-primary/5 text-primary"
                            >
                                <RefreshCw className={cn("h-4 w-4", isFetchingDrive && "animate-spin")} />
                            </Button>
                        </CardHeader>
                        <CardContent className="p-6 space-y-6">
                            {!currentUserProfile?.gmailAuthorized ? (
                                <div className="py-12 flex flex-col items-center justify-center text-center space-y-4">
                                    <AlertCircle className="h-12 w-12 text-amber-500" />
                                    <div className="space-y-1.5 max-w-sm">
                                        <p className="font-bold text-base text-slate-800 dark:text-slate-100">Google Services Disconnected</p>
                                        <p className="text-xs text-muted-foreground">You must link your Google account to list and upload files directly to your Drive.</p>
                                    </div>
                                    <Button onClick={() => setGoogleAuthDialogOpen(true)} className="h-11 px-8 rounded-2xl font-black text-sm">
                                        Connect Google Account
                                    </Button>
                                </div>
                            ) : (
                                <div className="space-y-6">
                                    {/* Upload Area */}
                                    <div className="p-6 border-2 border-dashed rounded-3xl bg-muted/20 flex flex-col items-center justify-center text-center gap-3">
                                        <Upload className="h-8 w-8 text-primary/40" />
                                        <div>
                                            <p className="text-xs font-black uppercase text-slate-800 dark:text-slate-100">
                                                {uploadFileName ? uploadFileName : 'Select file to upload'}
                                            </p>
                                            <p className="text-[10px] text-muted-foreground font-medium mt-1">Upload any correspondence or statement file</p>
                                        </div>
                                        <div className="flex gap-3 mt-2">
                                            <Button variant="outline" size="sm" onClick={() => {
                                                const inp = document.createElement('input');
                                                inp.type = 'file';
                                                inp.onchange = (e: any) => handleGlobalFileUpload(e);
                                                inp.click();
                                            }} className="rounded-xl font-bold h-9">
                                                Choose File
                                            </Button>
                                            {uploadFileBase64 && (
                                                <Button onClick={submitGlobalUpload} disabled={isUploadingGlobal} className="rounded-xl font-bold h-9 bg-primary text-white">
                                                    {isUploadingGlobal ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Upload to Drive'}
                                                </Button>
                                            )}
                                        </div>
                                    </div>

                                    {/* Files List */}
                                    <div className="space-y-2">
                                        <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Stored Drive Files</Label>
                                        {isFetchingDrive ? (
                                            <div className="p-20 text-center animate-pulse text-muted-foreground italic">Fetching Drive Index...</div>
                                        ) : driveFiles.length > 0 ? (
                                            <div className="border rounded-2xl overflow-hidden">
                                                <Table>
                                                    <TableHeader className="bg-muted/30">
                                                        <TableRow>
                                                            <TableHead className="text-[10px] font-black uppercase tracking-wider">File Name</TableHead>
                                                            <TableHead className="text-[10px] font-black uppercase tracking-wider">Type</TableHead>
                                                            <TableHead className="text-right pr-6 text-[10px] font-black uppercase tracking-wider">MIME</TableHead>
                                                        </TableRow>
                                                    </TableHeader>
                                                    <TableBody>
                                                        {driveFiles.map(file => (
                                                            <TableRow key={file.id} className="hover:bg-muted/10">
                                                                <TableCell className="font-bold text-xs max-w-[200px] truncate">{file.name}</TableCell>
                                                                <TableCell className="text-[10px] font-mono uppercase font-black text-slate-500">{file.mimeType.split('/').pop()}</TableCell>
                                                                <TableCell className="text-right pr-6 text-[10px] text-muted-foreground truncate">{file.mimeType}</TableCell>
                                                            </TableRow>
                                                        ))}
                                                    </TableBody>
                                                </Table>
                                            </div>
                                        ) : (
                                            <div className="p-12 text-center border rounded-2xl text-muted-foreground italic">No files identified in your Drive scope.</div>
                                        )}
                                    </div>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>

                {/* Right Side: Calendar Event Scheduling */}
                <div className="lg:col-span-2 space-y-6">
                    <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-white/50 dark:bg-slate-900/50 backdrop-blur-sm">
                        <CardHeader className="py-6 border-b bg-muted/10">
                            <CardTitle className="text-lg font-black flex items-center gap-2">
                                <Calendar className="h-5 w-5 text-primary" />
                                Add Schedule Reminder
                            </CardTitle>
                            <CardDescription className="text-xs font-semibold uppercase tracking-wider">Create reminders on primary Google Calendar</CardDescription>
                        </CardHeader>
                        <CardContent className="p-6">
                            {!currentUserProfile?.gmailAuthorized ? (
                                <div className="p-6 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-center space-y-2">
                                    <AlertCircle className="h-5 w-5 text-amber-600 mx-auto" />
                                    <p className="text-[10px] font-black uppercase text-amber-800">Google Calendar Locked</p>
                                    <p className="text-[9px] text-muted-foreground font-semibold">Please authenticate Google services on the files sync deck to manage calendar notifications.</p>
                                </div>
                            ) : (
                                <form onSubmit={handleCreateGlobalReminder} className="space-y-4">
                                    <div className="grid gap-2">
                                        <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Reminder Title</Label>
                                        <Input 
                                            placeholder="Enter reminder summary..." 
                                            required 
                                            value={globalReminderTitle} 
                                            onChange={e => setGlobalReminderTitle(e.target.value)} 
                                            className="h-11 rounded-2xl bg-white dark:bg-slate-800 border-none font-bold shadow-inner" 
                                        />
                                    </div>

                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="grid gap-2">
                                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Event Date</Label>
                                            <Input 
                                                type="date" 
                                                required 
                                                value={globalReminderDate} 
                                                onChange={e => setGlobalReminderDate(e.target.value)} 
                                                className="h-11 rounded-2xl bg-white dark:bg-slate-800 border-none font-bold shadow-inner" 
                                            />
                                        </div>
                                        <div className="grid gap-2">
                                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Event Time</Label>
                                            <Input 
                                                type="time" 
                                                required 
                                                value={globalReminderTime} 
                                                onChange={e => setGlobalReminderTime(e.target.value)} 
                                                className="h-11 rounded-2xl bg-white dark:bg-slate-800 border-none font-bold shadow-inner" 
                                            />
                                        </div>
                                    </div>

                                    <div className="grid gap-2">
                                        <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Event Description</Label>
                                        <textarea 
                                            placeholder="Details or action notes..." 
                                            rows={4} 
                                            value={globalReminderDesc} 
                                            onChange={(e: any) => setGlobalReminderDesc(e.target.value)} 
                                            className="resize-none rounded-3xl bg-white dark:bg-slate-800 border-none font-bold p-4 shadow-inner text-slate-800 dark:text-slate-100 text-xs" 
                                        />
                                    </div>

                                    <Button 
                                        type="submit" 
                                        disabled={isSchedulingGlobal} 
                                        className="w-full h-12 rounded-3xl bg-slate-900 hover:bg-slate-800 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2"
                                    >
                                        {isSchedulingGlobal ? (
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                        ) : (
                                            <>
                                                <Calendar className="h-4 w-4" /> Add Event
                                            </>
                                        )}
                                    </Button>
                                </form>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>
        </TabsContent>

        {/* Executive Approvals Queue */}
        <TabsContent value="approvals" className="m-0 focus-visible:ring-0">
          <WorkflowQueue mode="executive_approvals" onRefreshKpis={fetchWorkflowSummary} />
        </TabsContent>

        {/* My Requests & Tracking */}
        <TabsContent value="my-requests" className="m-0 focus-visible:ring-0">
          <WorkflowQueue mode="my_requests" onRefreshKpis={fetchWorkflowSummary} />
        </TabsContent>

        {/* Surveys & Forms System Unified Embedded */}
        <TabsContent value="surveys" className="m-0 focus-visible:ring-0">
          <SurveysClient />
        </TabsContent>

        {/* Branch Letterhead Management */}
        <TabsContent value="letterheads" className="m-0 focus-visible:ring-0">
          <LetterheadManager />
        </TabsContent>
        </Tabs>

      {/* Send Email Dialog */}
      <Dialog open={mailDialogOpen} onOpenChange={setMailDialogOpen}>
        <DialogContent className="rounded-3xl border-none shadow-2xl sm:max-w-md bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-black uppercase tracking-tight">
              <Mail className="h-5 w-5 text-primary" /> Send Letter via Email
            </DialogTitle>
            <DialogDescription className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Send PDF copy of {mailLetter?.dispatchNo} via Universal SGPC SMTP or Connected Gmail
            </DialogDescription>
          </DialogHeader>
          
          {!currentUserProfile?.gmailAuthorized && (
            <div className="p-3 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 rounded-xl flex items-center justify-between gap-3 text-xs text-blue-900 dark:text-blue-200">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
                <span className="font-medium">Using Universal Institutional SGPC SMTP gateway</span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => { setMailDialogOpen(false); setGoogleAuthDialogOpen(true); }}
                className="h-7 text-[10px] font-bold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50"
              >
                Connect Personal Gmail
              </Button>
            </div>
          )}

          <form onSubmit={handleSendMail} className="space-y-4 pt-2">
              <div className="space-y-1">
                <Label htmlFor="mailTo" className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Recipient Email (To)</Label>
                <Input
                  id="mailTo"
                  type="email"
                  placeholder="recipient@example.com"
                  required
                  value={mailTo}
                  onChange={(e) => setMailTo(e.target.value)}
                  className="h-10 rounded-xl bg-muted/40 border-none text-slate-900 dark:text-white"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="mailSubject" className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Subject</Label>
                <Input
                  id="mailSubject"
                  type="text"
                  required
                  value={mailSubject}
                  onChange={(e) => setMailSubject(e.target.value)}
                  className="h-10 rounded-xl bg-muted/40 border-none font-bold text-slate-900 dark:text-white"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="mailBody" className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Email Message Body</Label>
                <textarea
                  id="mailBody"
                  required
                  value={mailBody}
                  onChange={(e) => setMailBody(e.target.value)}
                  className="w-full h-32 p-3 text-xs font-semibold rounded-xl bg-muted/40 border-none resize-none focus:ring-1 focus:ring-primary text-slate-800 dark:text-slate-100"
                />
              </div>
              
              <div className="p-3 bg-muted/30 rounded-2xl flex items-center gap-3 border border-dashed border-muted">
                <div className="h-8 w-8 rounded-lg bg-red-500/10 flex items-center justify-center text-red-600 font-black text-xs shrink-0">PDF</div>
                <div className="flex-1 min-w-0">
                  <p className="text-[11px] font-bold truncate">Letter_{mailLetter?.dispatchNo.replace(/\//g, '_')}.pdf</p>
                  <p className="text-[9px] text-muted-foreground uppercase font-black">Generated Attachment</p>
                </div>
              </div>
              
              <DialogFooter className="pt-2">
                <Button type="button" variant="outline" onClick={() => setMailDialogOpen(false)} className="rounded-xl h-10 font-bold uppercase tracking-wider text-[10px]">Cancel</Button>
                <Button type="submit" disabled={isSendingMail} className="rounded-xl h-10 font-black uppercase tracking-wider text-[10px] bg-primary text-white hover:bg-primary/95 flex items-center gap-2">
                  {isSendingMail ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Sending...
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" /> Send Email
                    </>
                  )}
                </Button>
              </DialogFooter>
            </form>
        </DialogContent>
      </Dialog>
      
      {/* Re-usable Google Auth Dialog */}
      <AuthorizeGmailDialog open={googleAuthDialogOpen} onOpenChange={setGoogleAuthDialogOpen} />
    </div>
  );
}
