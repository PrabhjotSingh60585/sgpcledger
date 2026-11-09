'use client';

import Link from 'next/link';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useLanguage } from '@/context/language-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, isValid } from 'date-fns';
import { 
  FileText, BookCheck, PlusCircle, Printer, Download, Eye, Trash2, Search, X, Filter, 
  Inbox, Send, LayoutGrid, ClipboardCheck, ClipboardList, ArrowRight, Mail, 
  Loader2, RefreshCw, CheckCircle2, Building2, MailOpen, QrCode, ShieldCheck,
  Upload, Paperclip, Clock, AlertTriangle, RotateCcw, FileCheck2, UserCheck, 
  History, Sparkles, ExternalLink, ShieldAlert, MessageSquare, Landmark
} from 'lucide-react';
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
import { sendGmailEmailAction, syncGmailReceiptsAction } from '@/app/actions';
import type { DispatchLetter } from '@/lib/types';
import jsPDF from 'jspdf';
import { generateSecurePdf } from '@/lib/secure-export';
import { firestore } from '@/firebase/firebase';
import { cn } from '@/lib/utils';
import { hasPermission } from '@/lib/permission-presets';

import { LetterheadManager } from './letterhead-manager';
import { WorkflowQueue } from './workflow-queue';
import { UploadReceiptDialog } from '../receipt/upload-receipt-dialog';
import * as XLSX from 'xlsx';
import { CreateOutwardDispatchDialog } from '@/components/communication/create-outward-dispatch-dialog';
import { HoDutyActionDialog } from '@/components/communication/ho-duty-action-dialog';
import { DispatchPrintSlip } from '@/components/communication/dispatch-print-slip';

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
  const { isPunjabi } = useLanguage();

  const isAdmin = currentUserRole === 'admin' || (currentUserRole as string) === 'super-admin' || currentUserRole === 'superadmin';
  const isBranch = currentUserRole === 'branch';
  const isHeadOffice = currentUserProfile?.role === 'head_office';
  const can = (perm: string) => hasPermission(perm, currentUserRole, currentUserProfile?.assignedDuties);

  const canManageDispatch = can('canManageDispatch');
  const canManageReceipt = can('canManageReceipt');

    const availableTabs = React.useMemo(() => {
    return [
      { id: 'inbox', label: isPunjabi ? 'ਆਮਦ ਡਾਕ (Inward)' : 'Inward Dak', icon: Inbox },
      canManageDispatch && { id: 'register', label: isPunjabi ? 'ਜਾਵਕ ਡਾਕ (Outward)' : 'Outward Dispatch', icon: Send },
      { id: 'diary_register', label: isPunjabi ? 'ਡਾਇਰੀ ਰਜਿਸਟਰ (Diary)' : 'Dak Diary Register', icon: BookCheck },
      canManageDispatch && { id: 'editor', label: isPunjabi ? 'ਪੱਤਰ ਨਿਰਮਾਤਾ (Wizard)' : 'Letter Wizard', icon: PlusCircle },
      { id: 'letterheads', label: isPunjabi ? 'ਲੈਟਰਹੈੱਡ (Letterhead)' : 'Branch Letterhead', icon: Building2 },
      { id: 'resolutions', label: isPunjabi ? 'ਸਰਕੂਲਰ / ਮਤੇ' : 'Circulars & Memos', icon: FileText },
      isAdmin && { id: 'approvals', label: isPunjabi ? 'ਕਾਰਜਕਾਰੀ ਪ੍ਰਵਾਨਗੀਆਂ' : 'Executive Approvals', icon: CheckCircle2 },
    ].filter(Boolean) as { id: string; label: string; icon: any }[];
  }, [canManageDispatch, isAdmin, isPunjabi]);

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

  // Outward Dispatch & Head Office Duty Tracking States
  const [createDispatchOpen, setCreateDispatchOpen] = React.useState(false);
  const [hoDutyDialogOpen, setHoDutyDialogOpen] = React.useState(false);
  const [selectedDutyDispatch, setSelectedDutyDispatch] = React.useState<DispatchLetter | null>(null);
  const [printSlipOpen, setPrintSlipOpen] = React.useState(false);
  const [selectedPrintDispatch, setSelectedPrintDispatch] = React.useState<DispatchLetter | null>(null);
  const [dutyStatusFilter, setDutyStatusFilter] = React.useState<string>('ALL');
  const [diaryTypeFilter, setDiaryTypeFilter] = React.useState<'ALL' | 'INWARD' | 'OUTWARD'>('ALL');
  const [diaryModeFilter, setDiaryModeFilter] = React.useState<string>('ALL');

  // Unified Chronological Dak Diary Register Entries (Inward + Outward)
  const diaryEntries = React.useMemo(() => {
    const inward = (receiptLetters || []).map(r => ({
      id: r.id,
      type: 'INWARD' as const,
      entryNo: r.receiptNo || 'INW-000',
      date: r.date || '',
      party: r.sender || 'Unknown Sender',
      subject: r.subject || 'Official Communication',
      mode: 'Inward Dak / Email',
      trackingNo: '-',
      status: 'Received',
      fileUrl: r.fileUrl || '',
      fileName: r.fileName || '',
      raw: r
    }));

    const outward = (dispatchLetters || []).map(d => ({
      id: d.id,
      type: 'OUTWARD' as const,
      entryNo: d.dispatchNo || 'OUT-000',
      date: d.date || '',
      party: d.recipient || 'Official Recipient',
      subject: d.subject || 'Official Dispatch',
      mode: d.dispatchMethod || 'Post',
      trackingNo: d.trackingNumber || '-',
      status: d.dutyStatus || 'Dispatched',
      fileUrl: d.originalLetterUrl || '',
      fileName: d.originalLetterName || '',
      raw: d
    }));

    let combined = [...inward, ...outward];

    if (diaryTypeFilter !== 'ALL') {
      combined = combined.filter(e => e.type === diaryTypeFilter);
    }

    if (diaryModeFilter !== 'ALL') {
      combined = combined.filter(e => e.mode.toLowerCase().includes(diaryModeFilter.toLowerCase()));
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      combined = combined.filter(e => 
        e.entryNo.toLowerCase().includes(q) ||
        e.party.toLowerCase().includes(q) ||
        e.subject.toLowerCase().includes(q) ||
        e.trackingNo.toLowerCase().includes(q)
      );
    }

    return combined.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [receiptLetters, dispatchLetters, diaryTypeFilter, diaryModeFilter, searchQuery]);

  const exportDiaryToExcel = () => {
    try {
      const rows = diaryEntries.map((e, idx) => ({
        'S.No': idx + 1,
        'Type': e.type === 'INWARD' ? 'ਆਮਦ (Inward)' : 'ਜਾਵਕ (Outward)',
        'Diary / Dispatch No': e.entryNo,
        'Date': e.date,
        'Sender / Recipient': e.party,
        'Subject / Particulars': e.subject,
        'Delivery Mode': e.mode,
        'Tracking / Receipt No': e.trackingNo,
        'Status': e.status
      }));

      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Dak Diary Register');
      XLSX.writeFile(wb, `SGPC_Dak_Diary_Register_${new Date().toISOString().split('T')[0]}.xlsx`);
      toast({ title: 'Excel Export Complete', description: 'Exported official Dak Diary Register.' });
    } catch (err: any) {
      toast({ title: 'Export Failed', description: err.message, variant: 'destructive' });
    }
  };
  const [dispatchMethodFilter, setDispatchMethodFilter] = React.useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = React.useState<string>('ALL');

  // Gmail sync for Inward DAK & Bank Alert Emails
  const [isSyncingGmail, setIsSyncingGmail] = React.useState(false);
  const [isSyncingBankMails, setIsSyncingBankMails] = React.useState(false);
  const [syncDaysBack, setSyncDaysBack] = React.useState('15');

  const handleSyncGmailLetters = async () => {
    setIsSyncingGmail(true);
    try {
      // 1. Fetch connected institutional Gmail accounts
      const branchId = currentUserProfile?.branchId || (currentUserRole === 'admin' ? 'main_branch' : 'branch');
      let accRes = await fetch(`/api/gmail/accounts?branchId=${branchId}`);
      let accData = await accRes.json();
      let activeConn = (accData.accounts || []).find((a: any) => a.status === 'Active' || a.status === 'Connected') || accData.accounts?.[0];

      // Auto-connect default institutional account if none connected
      if (!activeConn) {
        const autoRes = await fetch('/api/gmail/accounts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'auto_connect' }),
        });
        const autoData = await autoRes.json();
        if (autoData.success && autoData.connection) {
          activeConn = autoData.connection;
        }
      }

      if (!activeConn?.id) {
        if (!currentUserProfile?.gmailAuthorized) {
          setGoogleAuthDialogOpen(true);
          return;
        }
      }

      // 2. Fetch real messages from institutional Gmail
      const connId = activeConn?.id || 'conn-inst-default';
      const msgRes = await fetch(`/api/gmail/messages?connectionId=${connId}&maxResults=30&q=newer_than:${syncDaysBack}d`);
      const msgData = await msgRes.json();
      const messages: any[] = msgData.messages || [];

      let count = 0;
      for (const msg of messages) {
        // Skip purely automated bank alerts if they belong to banking, or import all official communications
        const isAlreadyLogged = (receiptLetters || []).some(r => r.notes?.includes(msg.id) || r.subject === msg.subject);
        if (isAlreadyLogged) continue;

        const dateStr = msg.date ? new Date(msg.date).toISOString() : new Date().toISOString();
        const shortId = msg.id.slice(-6).toUpperCase();

        await addReceiptLetter({
          receiptNo: `REC/${new Date().getFullYear()}/GMAIL-${shortId}`,
          date: dateStr,
          sender: msg.from || 'Official Correspondent via Gmail',
          subject: msg.subject || 'Institutional Communication via Gmail',
          notes: `[Gmail Msg ID: ${msg.id}] From: ${msg.from}. Direct import from Branch Gmail (${activeConn?.email || 'Institutional Mail'}). ${msg.snippet || ''}`.slice(0, 500),
          fileUrl: 'https://placehold.co/600x400/png?text=Official+Gmail+Correspondence',
          fileName: `gmail_message_${shortId}.png`,
          fileType: 'image/png',
        });
        count++;
      }

      toast({
        title: count > 0 ? 'Gmail Inward Sync Complete' : 'Inward DAK Synchronized',
        description: count > 0
          ? `Successfully imported ${count} real email(s) into Inward DAK Register from ${activeConn?.email || 'Institutional Account'}.`
          : `All current emails from ${activeConn?.email || 'Institutional Account'} are already recorded in Inward Register.`,
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Gmail Fetch Error', description: err.message || 'Unable to fetch branch emails.' });
    } finally {
      setIsSyncingGmail(false);
    }
  };

  const handleSyncBankAlertEmails = async () => {
    setIsSyncingBankMails(true);
    try {
      const branchId = currentUserProfile?.branchId || 'main_branch';
      const accRes = await fetch(`/api/gmail/accounts?branchId=${branchId}`);
      const accData = await accRes.json();
      const activeConn = (accData.accounts || []).find((a: any) => a.status === 'Active' || a.status === 'Connected') || accData.accounts?.[0];

      const syncRes = await fetch('/api/gmail/bank-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ connectionId: activeConn?.id || 'conn-inst-default', daysBack: parseInt(syncDaysBack, 10) || 15 }),
      });
      const syncData = await syncRes.json();

      if (syncData.success) {
        toast({
          title: '🏦 Real Bank Mails Synchronized',
          description: `Extracted ${syncData.transactionsExtracted || 0} transaction alert(s) from bank emails. Imported into Bank Transaction Inbox.`,
        });
      } else {
        throw new Error(syncData.error || 'Failed to sync bank mails.');
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Bank Mail Sync Failed',
        description: err.message || 'Unable to parse bank emails.',
      });
    } finally {
      setIsSyncingBankMails(false);
    }
  };

  const isHeadOfficeUser = isAdmin || isHeadOffice || (currentUserRole as string) === 'head_office' || currentUserProfile?.role === 'head_office';
  const myEntityId = isHeadOfficeUser ? 'HEAD_OFFICE' : (currentUserProfile?.branchId || currentUserProfile?.branchCode);
  const myBranchName = currentUserProfile?.branchName || '';

  const inboxLetters = React.useMemo(() => {
    let list = (dispatchLetters || []).filter(l => {
      if (isHeadOfficeUser) {
        return l.internalRecipientId === 'HEAD_OFFICE' || l.requiresHeadOfficeAction || l.recipientOffice?.toLowerCase().includes('head office') || l.recipient?.toLowerCase().includes('secretary');
      }
      if (!myEntityId) return false;
      const matchId = l.internalRecipientId === myEntityId || (l as any).recipientBranchId === myEntityId;
      const matchCircular = l.internalRecipientId === 'ALL_BRANCHES' || l.internalRecipientId === 'ALL';
      const matchName = myBranchName && (l.recipient?.toLowerCase().includes(myBranchName.toLowerCase()) || l.recipientOffice?.toLowerCase().includes(myBranchName.toLowerCase()));
      return matchId || matchCircular || Boolean(matchName);
    });
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      list = list.filter(l => 
        (l.dispatchNo || '').toLowerCase().includes(q) || 
        (l.recipient || '').toLowerCase().includes(q) || 
        (l.subject || '').toLowerCase().includes(q) ||
        (l.senderOffice || '').toLowerCase().includes(q)
      );
    }
    return list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [dispatchLetters, searchQuery, myEntityId, isHeadOfficeUser, myBranchName]);

  const todayStart = new Date().setHours(0, 0, 0, 0);
  const totalDispatches = (dispatchLetters || []).length;
  const pendingHoDuties = (dispatchLetters || []).filter(l => l.requiresHeadOfficeAction && (l.dutyStatus === 'Pending' || !l.dutyStatus)).length;
  const inProgressDuties = (dispatchLetters || []).filter(l => l.dutyStatus === 'In Progress').length;
  const overdueDuties = (dispatchLetters || []).filter(l => l.requiresHeadOfficeAction && l.dueDate && new Date(l.dueDate).getTime() < todayStart && l.dutyStatus !== 'Completed').length;
  const completedDuties = (dispatchLetters || []).filter(l => l.dutyStatus === 'Completed').length;
  const myPendingDuties = (dispatchLetters || []).filter(l => (l.assignedOfficerId === currentUser?.uid || l.assignedOfficerEmail === currentUser?.email) && l.dutyStatus !== 'Completed').length;

  const filteredLetters = React.useMemo(() => {
    let list = [...(dispatchLetters || [])];
    if (!isAdmin && !isHeadOffice) {
      list = list.filter(l => l.branchId === currentUserProfile?.branchId || l.createdBy === currentUserProfile?.uid);
    }
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      list = list.filter(l => 
        (l.dispatchNo || '').toLowerCase().includes(q) || 
        (l.letterRefNo || '').toLowerCase().includes(q) ||
        (l.recipient || '').toLowerCase().includes(q) || 
        (l.subject || '').toLowerCase().includes(q) ||
        (l.senderOffice || '').toLowerCase().includes(q) ||
        (l.trackingNumber || '').toLowerCase().includes(q)
      );
    }
    if (dutyStatusFilter !== 'ALL') {
      const nowTs = new Date().setHours(0, 0, 0, 0);
      if (dutyStatusFilter === 'MY_DUTIES') {
        list = list.filter(l => (l.assignedOfficerId === currentUser?.uid || l.assignedOfficerEmail === currentUser?.email) && l.dutyStatus !== 'Completed');
      } else if (dutyStatusFilter === 'HO_PENDING') {
        list = list.filter(l => l.requiresHeadOfficeAction && (l.dutyStatus === 'Pending' || l.dutyStatus === 'In Progress' || !l.dutyStatus));
      } else if (dutyStatusFilter === 'OVERDUE') {
        list = list.filter(l => l.requiresHeadOfficeAction && l.dueDate && new Date(l.dueDate).getTime() < nowTs && l.dutyStatus !== 'Completed');
      } else {
        list = list.filter(l => (l.dutyStatus || (l.requiresHeadOfficeAction ? 'Pending' : 'No Action Required')) === dutyStatusFilter);
      }
    }
    if (dispatchMethodFilter !== 'ALL') {
      list = list.filter(l => l.dispatchMethod === dispatchMethodFilter);
    }
    if (categoryFilter !== 'ALL') {
      list = list.filter(l => l.category === categoryFilter);
    }
    return list.sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
  }, [dispatchLetters, searchQuery, isAdmin, isHeadOffice, currentUserProfile, dutyStatusFilter, dispatchMethodFilter, categoryFilter, currentUser]);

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
      const pureBase64 = fileBase64.includes('base64,') ? fileBase64.split('base64,')[1] : fileBase64;

      // 1. Try sending via Institutional Gmail connection
      const branchId = currentUserProfile?.branchId || 'main_branch';
      const accRes = await fetch(`/api/gmail/accounts?branchId=${branchId}`);
      const accData = await accRes.json();
      const activeConn = (accData.accounts || []).find((a: any) => a.status === 'Active' || a.status === 'Connected') || accData.accounts?.[0];

      let sentViaApi = false;
      if (activeConn?.id) {
        try {
          const sendRes = await fetch('/api/gmail/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              connectionId: activeConn.id,
              payload: {
                to: mailTo,
                subject: mailSubject,
                body: mailBody,
                attachments: [{
                  filename: fileName,
                  mimeType: 'application/pdf',
                  contentBase64: pureBase64,
                }],
              },
            }),
          });
          const sendData = await sendRes.json();
          if (sendData.success) {
            sentViaApi = true;
            toast({
              title: 'Email Dispatched via Gmail API',
              description: `Letter PDF successfully transmitted to ${mailTo} from ${activeConn.email || 'Institutional Account'}.`,
            });
            setMailDialogOpen(false);
            return;
          }
        } catch (apiErr) {
          console.warn('Institutional Gmail send route failed, falling back to transport:', apiErr);
        }
      }

      // 2. Fallback to server action transport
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
    <div className="space-y-8 animate-in fade-in duration-500 max-w-[1600px] mx-auto pb-12">
      {/* Official Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 pb-2 border-b border-border/60">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="border-primary/30 text-primary text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 bg-primary/5">
              <Send className="mr-1.5 h-3 w-3" />
              {isPunjabi ? 'ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ · ਦਫ਼ਤਰੀ ਡਾਕ ਰਜਿਸਟਰੀ' : 'SGPC CENTRAL EDUCATION & AUDIT DIRECTORATE'}
            </Badge>
            <Badge variant="secondary" className="text-[10px] font-bold">
              {isPunjabi ? 'ਅਧਿਕਾਰਤ ਸੰਚਾਲਨ' : 'Official Portal'}
            </Badge>
          </div>
          <h1 className="text-2xl md:text-3xl lg:text-4xl font-black tracking-tight text-foreground">
            {isPunjabi ? 'ਦਫ਼ਤਰੀ ਆਮਦ ਅਤੇ ਜਾਵਕ ਡਾਕ ਰਜਿਸਟਰ' : 'Official Dak & Dispatch Registry'}
          </h1>
          <p className="text-sm text-muted-foreground font-medium max-w-3xl leading-relaxed">
            {isPunjabi
              ? 'ਆਮਦ ਡਾਕ ਰਸੀਦ, ਜਾਵਕ ਡਾਕ ਰਜਿਸਟਰੀ (ਸਪੀਡ ਪੋਸਟ / ਰਜਿਸਟਰੀ ਟਰੈਕਿੰਗ), ਸੰਯੁਕਤ ਕਾਲ-ਕ੍ਰਮਿਕ ਡਾਇਰੀ ਰਜਿਸਟਰ ਅਤੇ ਅਧਿਕਾਰਤ ਲੈਟਰਹੈੱਡ ਸਟੂਡੀਓ।'
              : 'Statutory Inward Mail Intake, Outward Postal/Speed Post Tracking, Combined Chronological Dak Diary Register & Official Letterhead Studio.'}
          </p>
        </div>

        {/* Action Controls & Search Toolbar */}
        <div className="flex flex-wrap items-center gap-2.5 bg-card border border-border p-2 rounded-2xl shadow-xs">
          {isAdmin && (
            <div className="flex items-center gap-1.5 pl-1 pr-2 border-r border-border">
              <Building2 className="h-4 w-4 text-muted-foreground shrink-0" />
              <Select value={selectedUserIdForAdmin || 'all-users'} onValueChange={(val) => setSelectedUserIdForAdmin(val === 'all-users' ? null : val)}>
                <SelectTrigger className="w-[170px] border-none bg-muted/40 font-bold h-9 text-xs">
                  <SelectValue placeholder="All Branches" />
                </SelectTrigger>
                <SelectContent className="rounded-xl shadow-xl">
                  <SelectItem value="all-users" className="font-bold text-primary">Global Consolidated</SelectItem>
                  {safeNonAdminUsers.map(user => (
                    <SelectItem key={user.uid} value={user.uid}>{user.displayName || user.email}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder={isPunjabi ? 'ਨੰਬਰ ਜਾਂ ਪ੍ਰਾਪਤਕਰਤਾ ਖੋਜੋ...' : 'Search Ref No. or Recipient...'}
              className="pl-8 h-9 text-xs font-medium w-48 lg:w-56 bg-background border-border"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="flex items-center gap-1.5 pl-1 border-l border-border">
            <UploadReceiptDialog />
            
            <Button
              variant="outline"
              size="sm"
              className="h-9 px-3 rounded-xl font-bold text-xs gap-1.5"
              onClick={() => {
                const first = (dispatchLetters || [])[0];
                if (first) {
                  setSelectedPrintDispatch(first);
                  setPrintSlipOpen(true);
                } else {
                  toast({ title: 'No dispatches recorded yet' });
                }
              }}
            >
              <Printer className="h-3.5 w-3.5 text-indigo-600" />
              <span className="hidden sm:inline">{isPunjabi ? 'ਰਸੀਦ ਸਲਿੱਪ' : 'Print Slip'}</span>
            </Button>

            <Button
              size="sm"
              className="h-9 px-3.5 rounded-xl font-bold text-xs gap-1.5 bg-primary text-primary-foreground shadow-xs"
              onClick={handleCreateNew}
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>{isPunjabi ? 'ਨਵਾਂ ਪੱਤਰ' : 'New Letter'}</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Real-time Institutional Indicators */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {/* Card 1: Dispatched */}
        <Card className="rounded-2xl border border-indigo-200/60 dark:border-indigo-900/40 bg-gradient-to-br from-indigo-50/70 to-blue-50/40 dark:from-indigo-950/20 dark:to-blue-950/10 shadow-xs hover:shadow-sm transition-all">
          <CardContent className="p-3.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                {isPunjabi ? 'ਜਾਵਕ ਡਾਕ' : 'Dispatched'}
              </span>
              <div className="h-6 w-6 rounded-lg bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-300 flex items-center justify-center">
                <Send className="h-3.5 w-3.5" />
              </div>
            </div>
            <div className="text-2xl font-black text-indigo-950 dark:text-indigo-100">{totalDispatches}</div>
            <p className="text-[10px] text-muted-foreground font-medium">{isPunjabi ? 'ਜਾਵਕ ਰਜਿਸਟਰੀ' : 'Outward Registry'}</p>
          </CardContent>
        </Card>

        {/* Card 2: Pending HO Duties */}
        <Card className="rounded-2xl border border-amber-200/60 dark:border-amber-900/40 bg-gradient-to-br from-amber-50/70 to-yellow-50/40 dark:from-amber-950/20 dark:to-yellow-950/10 shadow-xs hover:shadow-sm transition-all">
          <CardContent className="p-3.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                {isPunjabi ? 'ਮੁੱਖ ਦਫ਼ਤਰ ਡਿਊਟੀਆਂ' : 'Pending Duties'}
              </span>
              <div className="h-6 w-6 rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300 flex items-center justify-center">
                <Clock className="h-3.5 w-3.5" />
              </div>
            </div>
            <div className="text-2xl font-black text-amber-950 dark:text-amber-100">{pendingHoDuties}</div>
            <p className="text-[10px] text-muted-foreground font-medium">{isPunjabi ? 'ਲੋੜੀਂਦੀ ਕਾਰਵਾਈ' : 'Action Required'}</p>
          </CardContent>
        </Card>

        {/* Card 3: In Progress */}
        <Card className="rounded-2xl border border-sky-200/60 dark:border-sky-900/40 bg-gradient-to-br from-sky-50/70 to-cyan-50/40 dark:from-sky-950/20 dark:to-cyan-950/10 shadow-xs hover:shadow-sm transition-all">
          <CardContent className="p-3.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                {isPunjabi ? 'ਪ੍ਰਕਿਰਿਆ ਅਧੀਨ' : 'In Progress'}
              </span>
              <div className="h-6 w-6 rounded-lg bg-sky-100 text-sky-700 dark:bg-sky-900/60 dark:text-sky-300 flex items-center justify-center">
                <RotateCcw className="h-3.5 w-3.5" />
              </div>
            </div>
            <div className="text-2xl font-black text-sky-950 dark:text-sky-100">{inProgressDuties}</div>
            <p className="text-[10px] text-muted-foreground font-medium">{isPunjabi ? 'ਫਾਈਲ ਅਧੀਨ' : 'File In Motion'}</p>
          </CardContent>
        </Card>

        {/* Card 4: Overdue */}
        <Card className={cn(
          "rounded-2xl border shadow-xs hover:shadow-sm transition-all",
          overdueDuties > 0
            ? "border-rose-300 dark:border-rose-800 bg-rose-50/80 dark:bg-rose-950/30"
            : "border-slate-200/80 dark:border-slate-800 bg-card"
        )}>
          <CardContent className="p-3.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                {isPunjabi ? 'ਮਿਆਦ ਪੁੱਗੀ' : 'Overdue'}
              </span>
              <div className="h-6 w-6 rounded-lg bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-300 flex items-center justify-center">
                <AlertTriangle className="h-3.5 w-3.5" />
              </div>
            </div>
            <div className="text-2xl font-black text-rose-700 dark:text-rose-200">{overdueDuties}</div>
            <p className="text-[10px] text-muted-foreground font-medium">{isPunjabi ? 'ਟੀਚਾ ਪੂਰਾ ਨਹੀਂ' : 'Target Passed'}</p>
          </CardContent>
        </Card>

        {/* Card 5: Completed */}
        <Card className="rounded-2xl border border-emerald-200/60 dark:border-emerald-900/40 bg-gradient-to-br from-emerald-50/70 to-teal-50/40 dark:from-emerald-950/20 dark:to-teal-950/10 shadow-xs hover:shadow-sm transition-all">
          <CardContent className="p-3.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                {isPunjabi ? 'ਮੁਕੰਮਲ' : 'Completed'}
              </span>
              <div className="h-6 w-6 rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300 flex items-center justify-center">
                <CheckCircle2 className="h-3.5 w-3.5" />
              </div>
            </div>
            <div className="text-2xl font-black text-emerald-950 dark:text-emerald-100">{completedDuties}</div>
            <p className="text-[10px] text-muted-foreground font-medium">{isPunjabi ? 'ਦਸਤਖਤ ਸ਼ੁਦਾ' : 'Signed Off'}</p>
          </CardContent>
        </Card>

        {/* Card 6: Approvals */}
        <Card className="rounded-2xl border border-purple-200/60 dark:border-purple-900/40 bg-gradient-to-br from-purple-50/70 to-violet-50/40 dark:from-purple-950/20 dark:to-violet-950/10 shadow-xs hover:shadow-sm transition-all">
          <CardContent className="p-3.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                {isPunjabi ? 'ਪ੍ਰਵਾਨਗੀਆਂ' : 'Approvals'}
              </span>
              <div className="h-6 w-6 rounded-lg bg-purple-100 text-purple-700 dark:bg-purple-900/60 dark:text-purple-300 flex items-center justify-center">
                <ShieldCheck className="h-3.5 w-3.5" />
              </div>
            </div>
            <div className="text-2xl font-black text-purple-950 dark:text-purple-100">
              {workflowRequests.filter(r => r.status === 'Pending Approval').length}
            </div>
            <p className="text-[10px] text-muted-foreground font-medium">{isPunjabi ? 'ਕਾਰਜਕਾਰੀ ਕਤਾਰ' : 'Executive Queue'}</p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs Navigation */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-6">
        <div className="bg-card border border-border p-1.5 rounded-2xl shadow-xs overflow-x-auto sticky top-2 z-30">
          <TabsList className="bg-transparent h-auto min-w-full w-max flex justify-start gap-1 p-0">
            {availableTabs.map((tab) => {
              const TabIcon = tab.icon;
              const count =
                tab.id === 'inbox' && inboxLetters.length > 0
                  ? inboxLetters.length
                  : tab.id === 'register' && pendingHoDuties > 0
                  ? pendingHoDuties
                  : null;

              return (
                <TabsTrigger
                  key={tab.id}
                  value={tab.id}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider text-muted-foreground transition-all data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm hover:text-foreground shrink-0"
                >
                  <TabIcon className="h-4 w-4 shrink-0" />
                  <span className="font-extrabold">{tab.label}</span>
                  {count !== null && (
                    <span className="ml-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-slate-950">
                      {count}
                    </span>
                  )}
                </TabsTrigger>
              );
            })}
          </TabsList>
        </div>

        <TabsContent value="inbox" className="m-0 focus-visible:ring-0 space-y-4">
            <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden bg-white dark:bg-slate-900">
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

        <TabsContent value="register" className="m-0 focus-visible:ring-0 space-y-4">
            <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden bg-white dark:bg-slate-900">
                <CardHeader className="bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800 py-6 px-8 flex flex-col xl:flex-row xl:items-center justify-between gap-6">
                    <div>
                        <div className="flex flex-wrap items-center gap-2.5">
                            <CardTitle className="text-2xl font-black text-slate-900 dark:text-white">
                                Outward Dispatch Register &amp; Head Office Duty Tracking
                            </CardTitle>
                            <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px] font-bold">
                                ਬਾਹਰ ਜਾਣ ਵਾਲੀ ਡਾਕ ਤੇ ਡਿਊਟੀ
                            </Badge>
                            {pendingHoDuties > 0 && (
                                <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-300 text-[10px] font-bold gap-1">
                                    <Clock className="w-3 h-3 text-amber-600" /> {pendingHoDuties} HO Actions Pending
                                </Badge>
                            )}
                            {overdueDuties > 0 && (
                                <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-300 text-[10px] font-bold gap-1 animate-pulse">
                                    <AlertTriangle className="w-3 h-3 text-rose-600" /> {overdueDuties} Overdue Duties
                                </Badge>
                            )}
                        </div>
                        <CardDescription className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">
                            Digital record of institutional correspondence, document attachments, postal tracking, and Head Office duty compliance tracking.
                        </CardDescription>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        <Button
                            onClick={() => setCreateDispatchOpen(true)}
                            className="rounded-2xl text-xs font-black h-11 px-6 shadow-xl bg-gradient-to-r from-primary to-indigo-600 hover:from-primary/95 hover:to-indigo-700 text-white gap-2 active:scale-95 transition-all"
                        >
                            <Upload className="w-4 h-4" /> Upload Letter / Create Dispatch
                        </Button>
                        <Button
                            variant="outline"
                            onClick={handleCreateNew}
                            className="rounded-2xl text-xs font-bold h-11 px-4 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 gap-2"
                        >
                            <PlusCircle className="w-4 h-4 text-primary" /> Letter Wizard
                        </Button>
                    </div>
                </CardHeader>

                {/* Filter and Quick Views Navigation Toolbar */}
                <div className="bg-slate-50/40 dark:bg-slate-800/30 px-6 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            type="button"
                            size="sm"
                            variant={dutyStatusFilter === 'ALL' ? 'default' : 'outline'}
                            onClick={() => setDutyStatusFilter('ALL')}
                            className="rounded-xl text-xs font-bold h-8 px-3"
                        >
                            All Dispatches ({totalDispatches})
                        </Button>

                        {myPendingDuties > 0 && (
                            <Button
                                type="button"
                                size="sm"
                                variant={dutyStatusFilter === 'MY_DUTIES' ? 'default' : 'outline'}
                                onClick={() => setDutyStatusFilter('MY_DUTIES')}
                                className="rounded-xl text-xs font-bold h-8 px-3 border-indigo-300 text-indigo-700 bg-indigo-50/60 hover:bg-indigo-100"
                            >
                                <UserCheck className="w-3.5 h-3.5 mr-1 text-indigo-600" /> My Pending Duties ({myPendingDuties})
                            </Button>
                        )}

                        {(isHeadOffice || isAdmin) && (
                            <Button
                                type="button"
                                size="sm"
                                variant={dutyStatusFilter === 'HO_PENDING' ? 'default' : 'outline'}
                                onClick={() => setDutyStatusFilter('HO_PENDING')}
                                className="rounded-xl text-xs font-bold h-8 px-3 border-amber-300 text-amber-800 bg-amber-50/60 hover:bg-amber-100"
                            >
                                <Clock className="w-3.5 h-3.5 mr-1 text-amber-600" /> HO Pending Duties ({pendingHoDuties + inProgressDuties})
                            </Button>
                        )}

                        <Button
                            type="button"
                            size="sm"
                            variant={dutyStatusFilter === 'OVERDUE' ? 'destructive' : 'outline'}
                            onClick={() => setDutyStatusFilter('OVERDUE')}
                            className={`rounded-xl text-xs font-bold h-8 px-3 ${dutyStatusFilter === 'OVERDUE' ? '' : 'border-rose-300 text-rose-700 hover:bg-rose-50'}`}
                        >
                            <AlertTriangle className="w-3.5 h-3.5 mr-1" /> Overdue ({overdueDuties})
                        </Button>

                        <Button
                            type="button"
                            size="sm"
                            variant={dutyStatusFilter === 'COMPLETED' ? 'default' : 'outline'}
                            onClick={() => setDutyStatusFilter('COMPLETED')}
                            className="rounded-xl text-xs font-bold h-8 px-3 border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                        >
                            <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-emerald-600" /> Completed ({completedDuties})
                        </Button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {/* Dispatch Method Filter */}
                        <Select value={dispatchMethodFilter} onValueChange={setDispatchMethodFilter}>
                            <SelectTrigger className="h-8 rounded-xl text-xs font-bold w-36 bg-white dark:bg-slate-900 border-slate-200">
                                <SelectValue placeholder="Method" />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl">
                                <SelectItem value="ALL" className="text-xs">All Methods</SelectItem>
                                <SelectItem value="Speed Post" className="text-xs">Speed Post</SelectItem>
                                <SelectItem value="Registered Post" className="text-xs">Registered Post</SelectItem>
                                <SelectItem value="Courier" className="text-xs">Courier</SelectItem>
                                <SelectItem value="Hand Delivery" className="text-xs">Hand Delivery</SelectItem>
                                <SelectItem value="Email" className="text-xs">Email</SelectItem>
                                <SelectItem value="Other" className="text-xs">Other</SelectItem>
                            </SelectContent>
                        </Select>

                        {/* Category Filter */}
                        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                            <SelectTrigger className="h-8 rounded-xl text-xs font-bold w-40 bg-white dark:bg-slate-900 border-slate-200">
                                <SelectValue placeholder="Category" />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl">
                                <SelectItem value="ALL" className="text-xs">All Categories</SelectItem>
                                <SelectItem value="Administrative Directive" className="text-xs">Administrative Directive</SelectItem>
                                <SelectItem value="Financial / Audit" className="text-xs">Financial / Audit</SelectItem>
                                <SelectItem value="Academic & Faculty" className="text-xs">Academic & Faculty</SelectItem>
                                <SelectItem value="Procurement & Store" className="text-xs">Procurement & Store</SelectItem>
                                <SelectItem value="Legal & Estate" className="text-xs">Legal & Estate</SelectItem>
                                <SelectItem value="Circular / Memo" className="text-xs">Circular / Memo</SelectItem>
                                <SelectItem value="Staff Grievance" className="text-xs">Staff Grievance</SelectItem>
                                <SelectItem value="Routine Office Order" className="text-xs">Routine Office Order</SelectItem>
                            </SelectContent>
                        </Select>

                        {(dutyStatusFilter !== 'ALL' || dispatchMethodFilter !== 'ALL' || categoryFilter !== 'ALL' || searchQuery) && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                    setDutyStatusFilter('ALL');
                                    setDispatchMethodFilter('ALL');
                                    setCategoryFilter('ALL');
                                    setSearchQuery('');
                                }}
                                className="h-8 px-2 text-xs font-bold text-muted-foreground hover:text-foreground"
                            >
                                Reset Filters
                            </Button>
                        )}
                    </div>
                </div>

                <CardContent className="p-0">
                    <Table>
                        <TableHeader className="bg-slate-50 dark:bg-slate-800/80 border-b">
                            <TableRow className="border-none">
                                <TableHead className="pl-6 text-[10px] font-black uppercase tracking-widest">Dispatch Ref &amp; Date</TableHead>
                                <TableHead className="text-[10px] font-black uppercase tracking-widest">Letter Ref &amp; Subject</TableHead>
                                <TableHead className="text-[10px] font-black uppercase tracking-widest">Recipient &amp; Office</TableHead>
                                <TableHead className="text-[10px] font-black uppercase tracking-widest">Branch / Sender</TableHead>
                                <TableHead className="text-[10px] font-black uppercase tracking-widest">Method &amp; Tracking</TableHead>
                                <TableHead className="text-[10px] font-black uppercase tracking-widest">Head Office Duty Status</TableHead>
                                <TableHead className="text-right pr-6 text-[10px] font-black uppercase tracking-widest">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filteredLetters.length > 0 ? (
                                filteredLetters.map(letter => {
                                    const isLetterOverdue = letter.requiresHeadOfficeAction && 
                                        letter.dueDate && 
                                        new Date(letter.dueDate).getTime() < todayStart && 
                                        letter.dutyStatus !== 'Completed';

                                    const dutyStatusLabel = letter.dutyStatus || (letter.requiresHeadOfficeAction ? 'Pending' : 'No Action Required');

                                    return (
                                        <TableRow key={letter.id} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                                            {/* Column 1: Dispatch Ref & Date */}
                                            <TableCell className="pl-6 py-3.5 align-top">
                                                <div className="space-y-1">
                                                    <span className="font-mono text-xs font-black text-primary block">
                                                        {letter.dispatchNo}
                                                    </span>
                                                    <span className="text-[11px] font-bold text-slate-500 block">
                                                        {isValid(new Date(letter.date)) ? format(new Date(letter.date), 'dd/MM/yyyy') : letter.date}
                                                    </span>
                                                    <div className="flex flex-wrap gap-1 pt-0.5">
                                                        {letter.priority && letter.priority !== 'Normal' && (
                                                            <Badge variant="outline" className={`text-[9px] font-black px-1.5 py-0 ${['Urgent', 'Most Urgent'].includes(letter.priority) ? 'text-amber-700 border-amber-300 bg-amber-50' : 'text-slate-600'}`}>
                                                                {letter.priority}
                                                            </Badge>
                                                        )}
                                                        {letter.confidential && (
                                                            <Badge className="bg-rose-500/15 text-rose-700 border-rose-300 text-[9px] font-black px-1.5 py-0">
                                                                Confidential
                                                            </Badge>
                                                        )}
                                                    </div>
                                                </div>
                                            </TableCell>

                                            {/* Column 2: Letter Ref & Subject */}
                                            <TableCell className="py-3.5 align-top max-w-[280px]">
                                                <div className="space-y-1">
                                                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100 line-clamp-2 leading-snug">
                                                        {letter.subject}
                                                    </p>
                                                    {letter.letterRefNo && letter.letterRefNo !== letter.dispatchNo && (
                                                        <span className="text-[10px] text-muted-foreground block font-mono">
                                                            Ref: {letter.letterRefNo}
                                                        </span>
                                                    )}
                                                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                                        {letter.category && (
                                                            <Badge variant="outline" className="text-[9px] font-semibold text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800 px-1.5 py-0 border-slate-200">
                                                                {letter.category}
                                                            </Badge>
                                                        )}
                                                        {letter.originalLetterUrl && (
                                                            <Badge className="bg-primary/10 text-primary border-primary/20 text-[9px] font-bold px-1.5 py-0 gap-0.5">
                                                                <FileText className="w-2.5 h-2.5" /> Letter Attached
                                                            </Badge>
                                                        )}
                                                        {letter.supportingDocuments && letter.supportingDocuments.length > 0 && (
                                                            <Badge className="bg-indigo-50 text-indigo-700 border-indigo-200 text-[9px] font-bold px-1.5 py-0 gap-0.5">
                                                                <Paperclip className="w-2.5 h-2.5" /> {letter.supportingDocuments.length} Enclosures
                                                            </Badge>
                                                        )}
                                                    </div>
                                                </div>
                                            </TableCell>

                                            {/* Column 3: Recipient & Destination */}
                                            <TableCell className="py-3.5 align-top max-w-[200px]">
                                                <div className="space-y-0.5">
                                                    <p className="font-black text-xs text-slate-900 dark:text-slate-100 truncate">
                                                        {letter.recipient}
                                                    </p>
                                                    {letter.recipientOffice && (
                                                        <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                                                            {letter.recipientOffice}
                                                        </p>
                                                    )}
                                                    {letter.recipientAddress && (
                                                        <p className="text-[10px] text-slate-400 truncate">
                                                            {letter.recipientAddress}
                                                        </p>
                                                    )}
                                                </div>
                                            </TableCell>

                                            {/* Column 4: Branch / Sender */}
                                            <TableCell className="py-3.5 align-top">
                                                <div className="space-y-1">
                                                    <Badge variant="outline" className="text-[9px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700">
                                                        {letter.senderOffice || getUserName(letter.branchId) || 'Branch'}
                                                    </Badge>
                                                    {letter.senderDesignation && (
                                                        <p className="text-[10px] text-muted-foreground truncate max-w-[120px]">
                                                            {letter.senderDesignation}
                                                        </p>
                                                    )}
                                                </div>
                                            </TableCell>

                                            {/* Column 5: Method & Tracking */}
                                            <TableCell className="py-3.5 align-top">
                                                <div className="space-y-1">
                                                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                                                        {letter.dispatchMethod || 'Speed Post'}
                                                    </span>
                                                    {letter.trackingNumber ? (
                                                        <a
                                                            href={letter.trackingUrl || `https://www.indiapost.gov.in/_layouts/15/dpt.ptis.ui/tools/TrackConsignment.aspx`}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="inline-flex items-center gap-1 font-mono text-[10px] font-black text-indigo-600 dark:text-indigo-400 hover:underline"
                                                            title="Track with India Post"
                                                        >
                                                            {letter.trackingNumber}
                                                            <ExternalLink className="w-2.5 h-2.5" />
                                                        </a>
                                                    ) : (
                                                        <span className="text-[10px] text-slate-400">No Consignment No</span>
                                                    )}
                                                </div>
                                            </TableCell>

                                            {/* Column 6: Head Office Duty Status */}
                                            <TableCell className="py-3.5 align-top max-w-[210px]">
                                                <div className="space-y-1">
                                                    <div>
                                                        {dutyStatusLabel === 'Completed' ? (
                                                            <Badge className="bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-300 text-[10px] font-black gap-1">
                                                                <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Duty Completed
                                                            </Badge>
                                                        ) : isLetterOverdue ? (
                                                            <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-300 text-[10px] font-black gap-1 animate-pulse">
                                                                <AlertTriangle className="w-3 h-3 text-rose-600" /> Overdue
                                                            </Badge>
                                                        ) : dutyStatusLabel === 'In Progress' ? (
                                                            <Badge className="bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-300 text-[10px] font-black gap-1">
                                                                <RotateCcw className="w-3 h-3 text-blue-600" /> In Progress
                                                            </Badge>
                                                        ) : dutyStatusLabel === 'Returned' ? (
                                                            <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-300 text-[10px] font-black gap-1">
                                                                <RotateCcw className="w-3 h-3 text-amber-600" /> Returned
                                                            </Badge>
                                                        ) : letter.requiresHeadOfficeAction ? (
                                                            <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-300 text-[10px] font-black gap-1">
                                                                <Clock className="w-3 h-3 text-amber-600" /> Pending HO Action
                                                            </Badge>
                                                        ) : (
                                                            <Badge variant="outline" className="text-[10px] text-slate-400 font-semibold border-slate-200">
                                                                No HO Duty
                                                            </Badge>
                                                        )}
                                                    </div>

                                                    {letter.requiresHeadOfficeAction && (
                                                        <div className="text-[10px] text-slate-500 space-y-0.5">
                                                            <p className="truncate font-medium text-slate-700 dark:text-slate-300">
                                                                <b>Dept:</b> {letter.hoDepartment || 'General Admin'}
                                                            </p>
                                                            {letter.assignedOfficerName && (
                                                                <p className="truncate font-medium text-indigo-600 dark:text-indigo-400">
                                                                    <b>Officer:</b> {letter.assignedOfficerName}
                                                                </p>
                                                            )}
                                                            {letter.dueDate && (
                                                                <p className={`font-mono ${isLetterOverdue ? 'text-rose-600 font-bold' : ''}`}>
                                                                    Due: {format(new Date(letter.dueDate), 'dd/MM/yyyy')}
                                                                </p>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            </TableCell>

                                            {/* Column 7: Actions */}
                                            <TableCell className="py-3.5 align-top text-right pr-6">
                                                <div className="flex items-center justify-end gap-1">
                                                    {/* Head Office Duty Management / View Details */}
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        className="h-8 px-2.5 rounded-xl hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 text-xs font-bold gap-1"
                                                        onClick={() => {
                                                            setSelectedDutyDispatch(letter);
                                                            setHoDutyDialogOpen(true);
                                                        }}
                                                        title="View / Manage Head Office Duty"
                                                    >
                                                        <ShieldCheck className="h-4 w-4" />
                                                        <span className="hidden sm:inline">Duty</span>
                                                    </Button>

                                                    {/* Print Official Dispatch Slip */}
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="h-8 w-8 rounded-xl hover:bg-primary/5 text-primary"
                                                        onClick={() => {
                                                            setSelectedPrintDispatch(letter);
                                                            setPrintSlipOpen(true);
                                                        }}
                                                        title="Print Official Dispatch Slip"
                                                    >
                                                        <Printer className="h-4 w-4" />
                                                    </Button>

                                                    {/* View / Edit in Letter Wizard */}
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="h-8 w-8 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600"
                                                        onClick={() => handleEdit(letter)}
                                                        title="View / Edit in Letter Wizard"
                                                    >
                                                        <Eye className="h-4 w-4" />
                                                    </Button>

                                                    {/* Download PDF */}
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="h-8 w-8 rounded-xl hover:bg-emerald-50 text-emerald-600"
                                                        onClick={() => handleDownloadPdf(letter)}
                                                        title="Download Generated PDF"
                                                    >
                                                        <Download className="h-4 w-4" />
                                                    </Button>

                                                    {/* Send via Email */}
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="h-8 w-8 rounded-xl hover:bg-slate-100 text-slate-600"
                                                        onClick={() => handleOpenMailDialog(letter)}
                                                        title="Send via Email"
                                                    >
                                                        <Mail className="h-4 w-4" />
                                                    </Button>

                                                    {/* Delete permanently (Admin only) */}
                                                    {isAdmin && (
                                                        <AlertDialog>
                                                            <AlertDialogTrigger asChild>
                                                                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-xl text-destructive hover:bg-destructive/10">
                                                                    <Trash2 className="h-4 w-4" />
                                                                </Button>
                                                            </AlertDialogTrigger>
                                                            <AlertDialogContent className="rounded-3xl border-none shadow-2xl">
                                                                <AlertDialogHeader>
                                                                    <AlertDialogTitle className="text-xl font-black">Archive Dispatch Record?</AlertDialogTitle>
                                                                    <AlertDialogDescription className="text-sm font-medium">
                                                                        This will permanently remove the dispatch record for <b>{letter.dispatchNo}</b> from the institutional registry.
                                                                    </AlertDialogDescription>
                                                                </AlertDialogHeader>
                                                                <AlertDialogFooter>
                                                                    <AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel>
                                                                    <AlertDialogAction onClick={() => deleteDispatchLetter(letter.id)} className="rounded-2xl font-bold bg-destructive text-white border-none shadow-lg">
                                                                        Delete Permanently
                                                                    </AlertDialogAction>
                                                                </AlertDialogFooter>
                                                            </AlertDialogContent>
                                                        </AlertDialog>
                                                    )}
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={7} className="h-64 text-center text-muted-foreground">
                                        <Send className="w-10 h-10 mx-auto mb-2 opacity-20 text-primary" />
                                        <p className="font-bold text-sm">No dispatch records found matching your filter criteria.</p>
                                        <p className="text-xs text-muted-foreground mt-1">Upload a letter or create an outward dispatch to begin tracking.</p>
                                        <Button
                                            onClick={() => setCreateDispatchOpen(true)}
                                            size="sm"
                                            className="mt-3 rounded-xl text-xs font-bold gap-1.5"
                                        >
                                            <Upload className="w-3.5 h-3.5" /> Upload Letter / Create Dispatch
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



        {/* Executive Approvals Queue */}
        <TabsContent value="approvals" className="m-0 focus-visible:ring-0">
          <WorkflowQueue mode="executive_approvals" onRefreshKpis={fetchWorkflowSummary} />
        </TabsContent>

        {/* Combined Chronological Dak Diary Register */}
        <TabsContent value="diary_register" className="m-0 focus-visible:ring-0 space-y-4">
          <Card className="rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden bg-white dark:bg-slate-900">
            <CardHeader className="p-6 md:p-8 bg-slate-50 dark:bg-slate-800/50 border-b flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <CardTitle className="text-xl font-black tracking-tight flex items-center gap-2">
                  <BookCheck className="h-6 w-6 text-primary" />
                  Official SGPC Dak Diary Register (ਆਮਦ ਅਤੇ ਜਾਵਕ ਡਾਇਰੀ ਰਜਿਸਟਰ)
                </CardTitle>
                <CardDescription className="text-xs font-medium mt-1">
                  Chronological institutional master diary tracking all incoming correspondence and outgoing postal/courier dispatches.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1.5 p-1 bg-white dark:bg-slate-900 rounded-2xl border shadow-inner">
                  <Button 
                    size="sm" 
                    variant={diaryTypeFilter === 'ALL' ? 'default' : 'ghost'} 
                    className="h-8 text-xs font-bold rounded-xl"
                    onClick={() => setDiaryTypeFilter('ALL')}
                  >
                    All ({diaryEntries.length})
                  </Button>
                  <Button 
                    size="sm" 
                    variant={diaryTypeFilter === 'INWARD' ? 'default' : 'ghost'} 
                    className="h-8 text-xs font-bold rounded-xl"
                    onClick={() => setDiaryTypeFilter('INWARD')}
                  >
                    ਆਮਦ (Inward)
                  </Button>
                  <Button 
                    size="sm" 
                    variant={diaryTypeFilter === 'OUTWARD' ? 'default' : 'ghost'} 
                    className="h-8 text-xs font-bold rounded-xl"
                    onClick={() => setDiaryTypeFilter('OUTWARD')}
                  >
                    ਜਾਵਕ (Outward)
                  </Button>
                </div>

                <Select value={diaryModeFilter} onValueChange={setDiaryModeFilter}>
                  <SelectTrigger className="w-[150px] h-9 text-xs font-bold rounded-xl">
                    <SelectValue placeholder="Delivery Mode" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="ALL">All Delivery Modes</SelectItem>
                    <SelectItem value="Speed Post">Speed Post</SelectItem>
                    <SelectItem value="Registered Post">Registered Post</SelectItem>
                    <SelectItem value="Courier">Courier</SelectItem>
                    <SelectItem value="By Hand">By Hand / Peon</SelectItem>
                  </SelectContent>
                </Select>

                <Button 
                  size="sm" 
                  disabled={isSyncingGmail} 
                  className="h-9 gap-1.5 text-xs font-bold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm" 
                  onClick={handleSyncGmailLetters}
                >
                  {isSyncingGmail ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
                  Sync Real Gmail Inward
                </Button>

                <Button 
                  size="sm" 
                  variant="outline" 
                  disabled={isSyncingBankMails} 
                  className="h-9 gap-1.5 text-xs font-bold rounded-xl border-emerald-300 text-emerald-800 hover:bg-emerald-50 shadow-2xs" 
                  onClick={handleSyncBankAlertEmails}
                >
                  {isSyncingBankMails ? <Loader2 className="h-4 w-4 animate-spin" /> : <Landmark className="h-4 w-4 text-emerald-600" />}
                  Sync Bank Alert Mails
                </Button>

                <Button size="sm" variant="outline" className="h-9 gap-1.5 text-xs font-bold rounded-xl" onClick={exportDiaryToExcel}>
                  <Download className="h-4 w-4" />
                  Excel Export
                </Button>
                <Button size="sm" variant="outline" className="h-9 gap-1.5 text-xs font-bold rounded-xl" onClick={() => window.print()}>
                  <Printer className="h-4 w-4" />
                  Print Proforma
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40 text-[10px] uppercase font-black tracking-wider">
                      <TableHead className="w-12 text-center">S.No</TableHead>
                      <TableHead className="w-28 text-center">Type</TableHead>
                      <TableHead className="min-w-[140px]">Diary / Ref No</TableHead>
                      <TableHead className="w-28">Date</TableHead>
                      <TableHead className="min-w-[200px]">Sender / Recipient</TableHead>
                      <TableHead className="min-w-[260px]">Subject / Particulars</TableHead>
                      <TableHead className="w-36">Mode / Tracking</TableHead>
                      <TableHead className="w-28 text-center">Status</TableHead>
                      <TableHead className="w-24 text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {diaryEntries.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={9} className="h-48 text-center">
                          <BookCheck className="h-10 w-10 text-muted-foreground/40 mx-auto mb-2" />
                          <p className="text-sm font-bold text-muted-foreground">No Dak entries recorded in register</p>
                          <p className="text-xs text-muted-foreground">Log incoming letters or create new outward dispatches to populate the register.</p>
                        </TableCell>
                      </TableRow>
                    ) : (
                      diaryEntries.map((e, idx) => (
                        <TableRow key={e.id + '_' + idx} className="hover:bg-muted/30 transition-colors text-xs">
                          <TableCell className="text-center font-mono font-bold text-muted-foreground">
                            {idx + 1}
                          </TableCell>
                          <TableCell className="text-center">
                            {e.type === 'INWARD' ? (
                              <Badge className="bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border-emerald-300 font-bold text-[10px]">
                                ਆਮਦ (Inward)
                              </Badge>
                            ) : (
                              <Badge className="bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 border-blue-300 font-bold text-[10px]">
                                ਜਾਵਕ (Outward)
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="font-mono font-black text-primary">
                            {e.entryNo}
                          </TableCell>
                          <TableCell className="font-mono text-muted-foreground">
                            {e.date}
                          </TableCell>
                          <TableCell className="font-bold text-slate-900 dark:text-slate-100">
                            {e.party}
                          </TableCell>
                          <TableCell className="text-muted-foreground max-w-xs truncate" title={e.subject}>
                            {e.subject}
                          </TableCell>
                          <TableCell>
                            <div className="font-medium">{e.mode}</div>
                            {e.trackingNo !== '-' && (
                              <div className="text-[10px] font-mono text-muted-foreground truncate" title={e.trackingNo}>
                                Trk: {e.trackingNo}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-center">
                            <Badge variant="outline" className="text-[10px] font-semibold">
                              {e.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              {e.fileUrl && (
                                <Button size="sm" variant="ghost" className="h-7 w-7 p-0" asChild>
                                  <a href={e.fileUrl} target="_blank" rel="noopener noreferrer" title="View Scanned Document">
                                    <Eye className="h-3.5 w-3.5 text-primary" />
                                  </a>
                                </Button>
                              )}
                              {e.type === 'OUTWARD' && (
                                <Button 
                                  size="sm" 
                                  variant="ghost" 
                                  className="h-7 w-7 p-0"
                                  title="Print Slip"
                                  onClick={() => {
                                    setSelectedPrintDispatch(e.raw as DispatchLetter);
                                    setPrintSlipOpen(true);
                                  }}
                                >
                                  <Printer className="h-3.5 w-3.5 text-slate-600" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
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

      {/* Outward Dispatch & Head Office Duty Tracking Dialogs */}
      <CreateOutwardDispatchDialog
        open={createDispatchOpen}
        onOpenChange={setCreateDispatchOpen}
      />

      <HoDutyActionDialog
        open={hoDutyDialogOpen}
        onOpenChange={setHoDutyDialogOpen}
        dispatch={selectedDutyDispatch}
        onOpenPrint={(disp) => {
          setSelectedPrintDispatch(disp);
          setPrintSlipOpen(true);
        }}
      />

      <DispatchPrintSlip
        open={printSlipOpen}
        onOpenChange={setPrintSlipOpen}
        dispatch={selectedPrintDispatch}
      />
    </div>
  );
}
