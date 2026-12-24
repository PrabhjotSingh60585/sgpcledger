'use client';

import * as React from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useData } from '@/context/data-context';
import { useLanguage } from '@/context/language-context';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  LayoutDashboard,
  Mail,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowRight,
  BookOpenCheck,
  ClipboardList,
  ClipboardCheck,
  MessageSquareWarning,
  MessageSquareText,
  FileCheck2,
  Search,
  Plus,
  Send,
  Paperclip,
  CheckCircle2,
  Clock,
  Download,
  BellRing,
  X,
  RefreshCw,
  HardDriveUpload,
  FolderCheck,
  Radio,
  Zap,
  HardDrive,
  ExternalLink,
  ShieldCheck,
  UserCheck,
  Printer,
  CloudUpload,
  FolderArchive,
  BarChart3,
  Bell,
  Check,
  PlusCircle,
} from 'lucide-react';
import { format, isValid } from 'date-fns';
import { cn } from '@/lib/utils';
import type { DispatchLetter, ReceiptLetter } from '@/lib/types';
import { AuthorizeGmailDialog } from '@/app/dashboard/receipt/authorize-gmail-dialog';

// Child Modules
import { FeedbackGrievanceClient } from '@/app/dashboard/feedback/feedback-grievance-client';
import { SurveysClient } from '@/app/dashboard/surveys/surveys-client';
import { CreateOutwardDispatchDialog } from '@/components/communication/create-outward-dispatch-dialog';
import { HoDutyActionDialog } from '@/components/communication/ho-duty-action-dialog';
import { DispatchPrintSlip } from '@/components/communication/dispatch-print-slip';
import { EmailIntegrationSlide } from '@/components/gmail/email-integration-slide';
import { MessagingHub } from '@/components/messaging/messaging-hub';
import { ComposeEmailDialog } from '@/components/communication/compose-email-dialog';
import { UnifiedCommunicationTimeline, UnifiedTimelineItem } from '@/components/communication/unified-communication-timeline';
import { CommunicationReportsHub } from '@/components/communication/communication-reports-hub';
import { ArchivedEmailsHub } from '@/components/communication/archived-emails-hub';
import { EmailAttachmentDesk } from '@/components/communication/email-attachment-desk';
import { GmailDakIntelligenceDesk } from '@/components/communication/gmail-dak-intelligence-desk';

export type CommunicationTab =
  | 'dashboard'
  | 'inward_mail'
  | 'inward_register'
  | 'outward_mail'
  | 'outward_register'
  | 'permissions_duties'
  | 'surveys'
  | 'feedback'
  | 'sms_broadcast'
  | 'email_attachments'
  | 'email_integration'
  | 'reports'
  | 'archived_emails';

// Backwards-compatibility tab aliases
function normalizeCommunicationTab(tab: string | null | undefined): CommunicationTab {
  if (!tab) return 'dashboard';
  if (tab === 'overview') return 'dashboard';
  if (tab === 'inward_dak') return 'inward_mail';
  if (tab === 'outward_dak') return 'outward_mail';
  if (tab === 'dispatch') return 'outward_register';
  if (tab === 'messages') return 'sms_broadcast';
  if (tab === 'gmail_inbox' || tab === 'gmail_settings') return 'email_attachments';
  const validTabs: CommunicationTab[] = [
    'dashboard',
    'inward_mail',
    'inward_register',
    'outward_mail',
    'outward_register',
    'permissions_duties',
    'surveys',
    'feedback',
    'sms_broadcast',
    'email_attachments',
    'email_integration',
    'reports',
    'archived_emails',
  ];
  return validTabs.includes(tab as CommunicationTab) ? (tab as CommunicationTab) : 'dashboard';
}

const DRIVE_FOLDERS = [
  '/SGPC_Ledger/Inward_DAK_2026',
  '/SGPC_Ledger/Outward_Dispatches_2026',
  '/SGPC_Ledger/Accounts_Audit',
  '/SGPC_Ledger/Executive_Permissions',
];

interface CommunicationHubProps {
  defaultInitialTab?: string;
}

export function CommunicationHub({ defaultInitialTab = 'dashboard' }: CommunicationHubProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { isPunjabi } = useLanguage();
  const {
    currentUser,
    currentUserProfile,
    currentUserRole,
    currentBranchId,
    dispatchLetters = [],
    receiptLetters = [],
    notifications = [],
  } = useData();

  const tabParam = searchParams?.get('tab');
  const initialActive = normalizeCommunicationTab(tabParam || defaultInitialTab);
  const [activeTab, setActiveTab] = React.useState<CommunicationTab>(initialActive);

  // Sync state if URL search param changes
  React.useEffect(() => {
    if (tabParam) {
      setActiveTab(normalizeCommunicationTab(tabParam));
    }
  }, [tabParam]);

  const handleTabChange = (tab: CommunicationTab) => {
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', tab);
      window.history.replaceState(null, '', url.toString());
    }
  };

  // Toast banner state from test UI
  const [toastMessage, setToastMessage] = React.useState<string | null>(null);
  const notify = React.useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3200);
  }, []);

  // Google Drive folder selection
  const [driveTargetFolder, setDriveTargetFolder] = React.useState<string>(DRIVE_FOLDERS[0]);

  // Modals & Dialogs
  const [composeEmailModalOpen, setComposeEmailModalOpen] = React.useState(false);
  const [createDispatchOpen, setCreateDispatchOpen] = React.useState(false);
  const [authorizeGmailOpen, setAuthorizeGmailOpen] = React.useState(false);
  const [hoDutyDialogOpen, setHoDutyDialogOpen] = React.useState(false);
  const [selectedDutyDispatch, setSelectedDutyDispatch] = React.useState<DispatchLetter | null>(null);
  const [printSlipOpen, setPrintSlipOpen] = React.useState(false);
  const [selectedPrintDispatch, setSelectedPrintDispatch] = React.useState<DispatchLetter | null>(null);

  // Live Executive Workflow Requests State
  const [workflowRequests, setWorkflowRequests] = React.useState<any[]>([]);
  const [isFetchingWorkflow, setIsFetchingWorkflow] = React.useState(false);

  const fetchWorkflowSummary = React.useCallback(async () => {
    if (!currentUser) {
      setWorkflowRequests([]);
      return;
    }
    setIsFetchingWorkflow(true);
    try {
      const token = await currentUser.getIdToken();
      const res = await fetch('/api/communication/workflow?mode=executive_approvals', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (!res.ok) return;
      const json = await res.json();
      if (json.success && Array.isArray(json.requests)) {
        setWorkflowRequests(json.requests);
      }
    } catch {
      // Ignore network fail in offline/mock mode
    } finally {
      setIsFetchingWorkflow(false);
    }
  }, [currentUser]);

  React.useEffect(() => {
    fetchWorkflowSummary();
  }, [fetchWorkflowSummary]);

  // Real Counts & Filter Data
  const inwardMailCount = React.useMemo(() => (receiptLetters || []).length, [receiptLetters]);
  const outwardMailCount = React.useMemo(() => (dispatchLetters || []).length, [dispatchLetters]);

  const driveSyncedCount = React.useMemo(() => {
    const inwardSynced = (receiptLetters || []).filter((r: any) => Boolean(r.attachmentUrl || r.driveUrl || r.fileUrl)).length;
    const outwardSynced = (dispatchLetters || []).filter((d: any) => Boolean(d.attachmentUrl || d.driveUrl || d.fileUrl)).length;
    return inwardSynced + outwardSynced;
  }, [receiptLetters, dispatchLetters]);

  const activeDuties = React.useMemo(() => {
    return (dispatchLetters || []).filter(d => Boolean(d.dutyStatus && d.dutyStatus !== 'No Action Required'));
  }, [dispatchLetters]);

  const pendingDutyCount = React.useMemo(() => {
    return activeDuties.filter(d => d.dutyStatus === 'Pending' || d.dutyStatus === 'In Progress').length;
  }, [activeDuties]);

  const pendingWorkflowCount = React.useMemo(() => {
    return (workflowRequests || []).filter(w => w.status === 'Pending').length;
  }, [workflowRequests]);

  const totalActionableOrders = pendingDutyCount + pendingWorkflowCount;

  // Duty & Permission Filters
  const [dutySearch, setDutySearch] = React.useState('');
  const [dutyStatusFilter, setDutyStatusFilter] = React.useState<string>('ALL');
  const [dutyCategoryFilter, setDutyCategoryFilter] = React.useState<string>('ALL');
  const [dutyScopeFilter, setDutyScopeFilter] = React.useState<'ALL' | 'MY_DUTIES' | 'PENDING' | 'ORDERS'>('ALL');
  const [pdKindFilter, setPdKindFilter] = React.useState<'All' | 'Permission' | 'Duty'>('All');

  // Register Search & Filter states (for Inward / Outward register tabs)
  const [regSearch, setRegSearch] = React.useState('');
  const [regChannel, setRegChannel] = React.useState<'All' | 'Gmail' | 'Physical DAK' | 'WhatsApp'>('All');
  const [regDept, setRegDept] = React.useState('All');
  const [regStatus, setRegStatus] = React.useState<'All' | 'Pending' | 'Actioned' | 'Dispatched'>('All');
  const [regFrom, setRegFrom] = React.useState('');
  const [regTo, setRegTo] = React.useState('');

  const registerDepartments = React.useMemo(() => {
    const depts = new Set<string>();
    (receiptLetters || []).forEach((r: any) => {
      const d = r.department || r.assignedDepartment;
      if (d) depts.add(d);
    });
    (dispatchLetters || []).forEach((d: any) => {
      const dep = d.dutyDepartment || d.hoDepartment || d.department;
      if (dep) depts.add(dep);
    });
    return ['All', ...Array.from(depts)];
  }, [receiptLetters, dispatchLetters]);

  // Combined Inward rows
  const filteredInwardRegister = React.useMemo(() => {
    return (receiptLetters || []).filter((r: any) => {
      const q = regSearch.toLowerCase().trim();
      const refNo = (r.receiptNo || r.letterNumber || r.id || '').toLowerCase();
      const party = (r.sender || r.source || '').toLowerCase();
      const subject = (r.subject || '').toLowerCase();
      const dept = r.department || r.assignedDepartment || 'General';
      const channel = r.channel || 'Official DAK';
      const status = r.status || 'Pending';
      const date = r.date || r.letterDate || '';

      if (q && !refNo.includes(q) && !party.includes(q) && !subject.includes(q)) return false;
      if (regChannel !== 'All' && channel !== regChannel) return false;
      if (regDept !== 'All' && dept !== regDept) return false;
      if (regStatus !== 'All' && status !== regStatus) return false;
      if (regFrom && date && date < regFrom) return false;
      if (regTo && date && date > regTo) return false;
      return true;
    });
  }, [receiptLetters, regSearch, regChannel, regDept, regStatus, regFrom, regTo]);

  // Combined Outward rows
  const filteredOutwardRegister = React.useMemo(() => {
    return (dispatchLetters || []).filter((d: any) => {
      const q = regSearch.toLowerCase().trim();
      const refNo = (d.dispatchNo || d.id || '').toLowerCase();
      const party = (d.recipient || '').toLowerCase();
      const subject = (d.subject || '').toLowerCase();
      const dept = d.dutyDepartment || d.hoDepartment || d.department || 'General';
      const channel = d.channel || 'Official DAK';
      const status = d.status || d.dutyStatus || 'Dispatched';
      const date = d.date || d.dispatchDate || '';

      if (q && !refNo.includes(q) && !party.includes(q) && !subject.includes(q)) return false;
      if (regChannel !== 'All' && channel !== regChannel) return false;
      if (regDept !== 'All' && dept !== regDept) return false;
      if (regStatus !== 'All' && status !== regStatus) return false;
      if (regFrom && date && date < regFrom) return false;
      if (regTo && date && date > regTo) return false;
      return true;
    });
  }, [dispatchLetters, regSearch, regChannel, regDept, regStatus, regFrom, regTo]);

  // Filtered duties
  const filteredDuties = React.useMemo(() => {
    const q = dutySearch.toLowerCase().trim();
    const myName = (currentUserProfile?.name || currentUserProfile?.email || '').toLowerCase();
    const myUid = currentUserProfile?.uid || '';

    return activeDuties.filter((item) => {
      if (q) {
        const matchDispatch = item.dispatchNo?.toLowerCase().includes(q);
        const matchSubject = item.subject?.toLowerCase().includes(q);
        const matchRecipient = item.recipient?.toLowerCase().includes(q);
        const staffList: string[] = item.dutyAssignedStaff || (item.assignedOfficerName ? [item.assignedOfficerName] : []);
        const matchStaff = staffList.some((s: string) => s.toLowerCase().includes(q));
        if (!matchDispatch && !matchSubject && !matchRecipient && !matchStaff) return false;
      }
      if (dutyStatusFilter !== 'ALL' && item.dutyStatus !== dutyStatusFilter) return false;
      if (dutyCategoryFilter !== 'ALL' && item.category !== dutyCategoryFilter) return false;
      if (dutyScopeFilter === 'MY_DUTIES') {
        const staffList: string[] = item.dutyAssignedStaff || (item.assignedOfficerName ? [item.assignedOfficerName] : []);
        const isAssigned = staffList.some((s: string) => s.toLowerCase().includes(myName) || s.includes(myUid));
        const isRecipient = item.recipient?.toLowerCase().includes(myName);
        if (!isAssigned && !isRecipient) return false;
      } else if (dutyScopeFilter === 'PENDING') {
        if (item.dutyStatus !== 'Pending' && item.dutyStatus !== 'In Progress') return false;
      } else if (dutyScopeFilter === 'ORDERS') {
        if (!item.category?.includes('Directive') && !item.category?.includes('Order') && !item.category?.includes('Circular')) {
          return false;
        }
      }
      return true;
    });
  }, [activeDuties, dutySearch, dutyStatusFilter, dutyCategoryFilter, dutyScopeFilter, currentUserProfile]);

  // Institutional Title
  const institutionName =
    currentUserProfile?.subheader ||
    (currentUserProfile?.branchName ? currentUserProfile.branchName.toUpperCase() : 'BABA AJAPAL SINGH KHALSA PUBLIC SCHOOL, NABHA');

  // Render Register Table View (for Inward / Outward Register tabs)
  const renderRegisterSection = (dir: 'Inward' | 'Outward') => {
    const isInward = dir === 'Inward';
    const rows = isInward ? filteredInwardRegister : filteredOutwardRegister;

    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            {isInward ? (
              <ArrowDownLeft className="h-5 w-5 text-emerald-600" />
            ) : (
              <ArrowUpRight className="h-5 w-5 text-blue-600" />
            )}
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                {dir} Register ({rows.length})
              </h2>
              <p className="text-xs text-slate-500">
                Filterable live {dir.toLowerCase()} ledger across Gmail, Physical DAK, and official communications.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => handleTabChange('reports')}
              variant="outline"
              size="sm"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-4 w-4" />
              Full Register Reports
            </Button>
            <Button
              onClick={() => {
                if (isInward) {
                  router.push('/dashboard/receipt');
                } else {
                  setCreateDispatchOpen(true);
                }
              }}
              size="sm"
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 shadow-sm"
            >
              <Plus className="h-4 w-4" />
              {isInward ? 'Receive New DAK' : 'Issue Outward Entry'}
            </Button>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={regSearch}
              onChange={(e) => setRegSearch(e.target.value)}
              placeholder="Search Register No, Party, Subject..."
              className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          <select
            value={regChannel}
            onChange={(e) => setRegChannel(e.target.value as any)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="All">Channel: All</option>
            <option value="Gmail">Gmail</option>
            <option value="Physical DAK">Physical DAK</option>
            <option value="WhatsApp">WhatsApp</option>
          </select>
          <select
            value={regDept}
            onChange={(e) => setRegDept(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            {registerDepartments.map((d) => (
              <option key={d} value={d}>
                {d === 'All' ? 'Dept: All' : d}
              </option>
            ))}
          </select>
          <select
            value={regStatus}
            onChange={(e) => setRegStatus(e.target.value as any)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="All">Status: All</option>
            <option value="Pending">Pending</option>
            <option value="Actioned">Actioned</option>
            <option value="Dispatched">Dispatched</option>
          </select>
          <div className="flex items-center gap-1">
            <input
              type="date"
              value={regFrom}
              onChange={(e) => setRegFrom(e.target.value)}
              className="w-1/2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px]"
              title="From date"
            />
            <input
              type="date"
              value={regTo}
              onChange={(e) => setRegTo(e.target.value)}
              className="w-1/2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px]"
              title="To date"
            />
          </div>
        </div>

        {/* Live Records Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                <th className="py-2.5 pr-4">Reg No</th>
                <th className="py-2.5 pr-4">Channel</th>
                <th className="py-2.5 pr-4">Date</th>
                <th className="py-2.5 pr-4">Party</th>
                <th className="py-2.5 pr-4">Subject</th>
                <th className="py-2.5 pr-4">Department</th>
                <th className="py-2.5 pr-4">Drive</th>
                <th className="py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-xs text-slate-500">
                    No {dir.toLowerCase()} register entries found matching filters.
                  </td>
                </tr>
              ) : (
                rows.map((row: any) => {
                  const regNo = isInward
                    ? row.receiptNo || row.letterNumber || `INW-${row.id?.slice(0, 8)}`
                    : row.dispatchNo || `OUT-${row.id?.slice(0, 8)}`;
                  const dateStr = row.date || row.letterDate || row.dispatchDate || '—';
                  const partyStr = isInward ? row.sender || row.source || 'Head Office' : row.recipient || 'Official';
                  const deptStr = row.department || row.assignedDepartment || row.dutyDepartment || row.hoDepartment || 'General';
                  const isDriveSynced = Boolean(row.attachmentUrl || row.driveUrl || row.fileUrl);
                  const statusStr = row.status || row.dutyStatus || (isInward ? 'Pending' : 'Dispatched');

                  return (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-4 font-mono text-xs font-semibold text-indigo-700">
                        {regNo}
                      </td>
                      <td className="py-2.5 pr-4">
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                          {row.channel || 'Official DAK'}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-slate-500">{dateStr}</td>
                      <td className="py-2.5 pr-4 font-medium text-slate-900">{partyStr}</td>
                      <td className="py-2.5 pr-4 max-w-xs truncate text-slate-700" title={row.subject}>
                        {row.subject || 'Institutional Letter'}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-slate-500">{deptStr}</td>
                      <td className="py-2.5 pr-4">
                        {isDriveSynced ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600">
                            <FolderCheck className="h-3 w-3" />
                            Synced
                          </span>
                        ) : (
                          <button
                            onClick={() => {
                              router.push('/dashboard/google-drive');
                              notify(`Opening Google Drive for ${regNo}`);
                            }}
                            className="text-xs font-semibold text-blue-600 hover:underline"
                          >
                            Save to Drive
                          </button>
                        )}
                      </td>
                      <td className="py-2.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            statusStr === 'Pending'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {statusStr}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    );
  };

  return (
    <div className="min-h-screen bg-[#f4f6fb] text-slate-900 -m-4 sm:-m-6 p-4 sm:p-6 space-y-5">
      {/* Toast Alert Banner */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* ================================================================
          1. MAIN HEADER: DARK GRADIENT INSTITUTIONAL BANNER
         ================================================================ */}
      <header className="rounded-2xl bg-gradient-to-r from-[#090e24] via-[#111c44] to-[#0f172a] p-5 text-white shadow-md">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="rounded-md border border-amber-400/40 bg-amber-400/15 px-2.5 py-0.5 font-semibold tracking-wide text-amber-300">
                SGPC Ledger INSTITUTIONAL DIRECTORATE
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-medium text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                SMS Gateway • Gmail • Google Drive Live
              </span>
              <span className="text-slate-300 font-medium">
                {institutionName}
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Communication Hub</h1>
            <p className="text-xs text-slate-300 sm:text-sm">
              Institutional Communications &amp; SMS Gateway • Multi-Channel Automation • SMS, Email &amp; Broadcast Management
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={() => setComposeEmailModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 shadow-sm"
            >
              <Mail className="h-4 w-4" />
              Compose Gmail
            </Button>
            <Button
              onClick={() => handleTabChange('sms_broadcast')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 shadow-sm"
            >
              <Radio className="h-4 w-4" />
              New Broadcast
            </Button>
            <Button
              onClick={() => setCreateDispatchOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/15 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-400/25 shadow-sm"
            >
              <Plus className="h-4 w-4" />
              Log Register
            </Button>
          </div>
        </div>

        {/* Live Directive Alert Strip if pending duties exist */}
        {totalActionableOrders > 0 && (
          <div className="mt-4 pt-4 border-t border-indigo-900/50 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3">
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 bg-amber-500/20 rounded-lg text-amber-400 shrink-0">
                <Bell className="w-4 h-4 animate-bounce" />
              </div>
              <div>
                <p className="text-xs font-bold text-amber-200 flex items-center gap-2">
                  <span>Action Required:</span>
                  <Badge className="bg-amber-500 text-slate-950 font-black text-[10px] px-1.5 py-0">
                    {totalActionableOrders} Pending Directives
                  </Badge>
                </p>
                <p className="text-[11px] text-amber-300/80">
                  {pendingDutyCount > 0 && `${pendingDutyCount} Staff duty orders active`}
                  {pendingDutyCount > 0 && pendingWorkflowCount > 0 && ' • '}
                  {pendingWorkflowCount > 0 && `${pendingWorkflowCount} Official permission requests pending clearance`}
                </p>
              </div>
            </div>
            <Button
              onClick={() => handleTabChange('permissions_duties')}
              size="sm"
              className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs h-7 px-3 rounded-lg shrink-0 gap-1"
            >
              <span>Review Orders &amp; Duties</span>
              <ArrowRight className="w-3 h-3" />
            </Button>
          </div>
        )}
      </header>

      {/* ================================================================
          2. CATEGORIZED BROAD TABS & SUB-TABS NAVIGATION
         ================================================================ */}
      {(() => {
        interface PrimaryGroup {
          id: string;
          label: string;
          icon: any;
          badge?: number;
          subTabs: Array<{
            key: CommunicationTab;
            label: string;
            icon: any;
            count?: number;
          }>;
        }

        const PRIMARY_GROUPS: PrimaryGroup[] = [
          {
            id: 'overview',
            label: 'Overview & Analytics',
            icon: LayoutDashboard,
            subTabs: [
              { key: 'dashboard', label: 'Command Dashboard', icon: LayoutDashboard },
              { key: 'reports', label: 'Reports & Audit Hub', icon: BarChart3 },
            ],
          },
          {
            id: 'inward',
            label: 'Inward DAK & Mail',
            icon: Mail,
            badge: inwardMailCount > 0 ? inwardMailCount : undefined,
            subTabs: [
              { key: 'inward_mail', label: 'Inward (Official Mail)', icon: Mail, count: inwardMailCount },
              { key: 'inward_register', label: 'Inward Postal Register', icon: BookOpenCheck, count: filteredInwardRegister.length },
            ],
          },
          {
            id: 'outward',
            label: 'Outward DAK & Dispatch',
            icon: Send,
            badge: outwardMailCount > 0 ? outwardMailCount : undefined,
            subTabs: [
              { key: 'outward_mail', label: 'Outward (Sent Mail)', icon: Send, count: outwardMailCount },
              { key: 'outward_register', label: 'Outward Dispatch Register', icon: BookOpenCheck, count: filteredOutwardRegister.length },
            ],
          },
          {
            id: 'governance',
            label: 'Orders & Directives',
            icon: FileCheck2,
            badge: totalActionableOrders > 0 ? totalActionableOrders : undefined,
            subTabs: [
              { key: 'permissions_duties', label: 'Permissions & Duties', icon: FileCheck2, count: totalActionableOrders },
            ],
          },
          {
            id: 'channels',
            label: 'Broadcasts & Cloud Storage',
            icon: MessageSquareText,
            subTabs: [
              { key: 'sms_broadcast', label: 'SMS & WhatsApp Broadcasts', icon: MessageSquareText },
              { key: 'email_attachments', label: 'Drive Storage Desk', icon: HardDrive },
            ],
          },
          {
            id: 'forms_feedback',
            label: 'Forms & Grievances',
            icon: ClipboardList,
            subTabs: [
              { key: 'surveys', label: 'Google Forms & Surveys', icon: ClipboardList },
              { key: 'feedback', label: 'Feedback & Grievances', icon: MessageSquareWarning },
            ],
          },
        ];

        const currentGroup = PRIMARY_GROUPS.find((g) =>
          g.subTabs.some((st) => st.key === activeTab)
        ) || PRIMARY_GROUPS[0];

        return (
          <div className="space-y-2">
            {/* Main Broad Tab Buttons */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 bg-slate-100/90 dark:bg-slate-800/90 p-1.5 rounded-2xl border border-slate-200/80 shadow-xs">
              {PRIMARY_GROUPS.map((g) => {
                const GroupIcon = g.icon;
                const isGroupActive = g.id === currentGroup.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      if (!isGroupActive) {
                        handleTabChange(g.subTabs[0].key);
                      }
                    }}
                    className={`flex items-center justify-center gap-2 rounded-xl py-3 px-3 text-xs font-black uppercase tracking-wider transition-all duration-200 ${
                      isGroupActive
                        ? 'bg-slate-900 text-white shadow-md scale-[1.02]'
                        : 'bg-white dark:bg-slate-900/60 text-slate-700 dark:text-slate-200 hover:bg-slate-50 hover:text-slate-900 border border-slate-200/60'
                    }`}
                  >
                    <GroupIcon className={`h-4 w-4 shrink-0 ${isGroupActive ? 'text-amber-400' : 'text-slate-500'}`} />
                    <span className="truncate">{g.label}</span>
                    {g.badge !== undefined && g.badge > 0 && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-black shrink-0 ${
                          isGroupActive ? 'bg-amber-400 text-slate-950' : 'bg-slate-200 text-slate-800'
                        }`}
                      >
                        {g.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Sub-tabs Row under Active Broad Tab */}
            <nav className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-xs">
              <span className="text-[10px] font-black uppercase text-slate-400 tracking-widest px-2.5">
                {currentGroup.label}:
              </span>
              {currentGroup.subTabs.map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => handleTabChange(t.key)}
                    className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                      active
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{t.label}</span>
                    {'count' in t && t.count !== undefined && t.count > 0 && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                          active ? 'bg-white text-indigo-950' : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {t.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        );
      })()}

      {/* ================================================================
          3. TAB CONTENTS
         ================================================================ */}

      {/* TAB 0: DASHBOARD / OVERVIEW */}
      {activeTab === 'dashboard' && (
        <div className="space-y-5">
          {/* Top 5 Summary KPI Cards */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
            <button
              onClick={() => handleTabChange('inward_mail')}
              className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-blue-400 hover:shadow-sm transition"
            >
              <span className="text-[11px] font-bold uppercase text-blue-700">
                Gmail &amp; Drive Sync
              </span>
              <p className="mt-1.5 text-2xl font-bold text-slate-900">
                {inwardMailCount + outwardMailCount} Mails
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {driveSyncedCount} archived to Google Drive
              </p>
            </button>

            <button
              onClick={() => handleTabChange('inward_register')}
              className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-indigo-400 hover:shadow-sm transition"
            >
              <span className="text-[11px] font-bold uppercase text-indigo-700">
                Inward / Outward
              </span>
              <p className="mt-1.5 text-2xl font-bold text-slate-900">
                {inwardMailCount} In • {outwardMailCount} Out
              </p>
              <p className="mt-0.5 text-xs text-slate-500">Official mail &amp; register flow</p>
            </button>

            <button
              onClick={() => handleTabChange('permissions_duties')}
              className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-amber-400 hover:shadow-sm transition"
            >
              <span className="text-[11px] font-bold uppercase text-amber-700">
                Permissions &amp; Duties
              </span>
              <p className="mt-1.5 text-2xl font-bold text-slate-900">{totalActionableOrders} Pending</p>
              <p className="mt-0.5 text-xs text-slate-500">Sanctions &amp; staff directives</p>
            </button>

            <button
              onClick={() => handleTabChange('surveys')}
              className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-emerald-400 hover:shadow-sm transition"
            >
              <span className="text-[11px] font-bold uppercase text-emerald-700">
                Surveys &amp; Feedback
              </span>
              <p className="mt-1.5 text-2xl font-bold text-slate-900">Live Desk</p>
              <p className="mt-0.5 text-xs text-slate-500">
                Audit forms &amp; grievance tickets
              </p>
            </button>

            <button
              onClick={() => handleTabChange('sms_broadcast')}
              className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-purple-400 hover:shadow-sm transition"
            >
              <span className="text-[11px] font-bold uppercase text-purple-700">
                SMS &amp; Broadcasts
              </span>
              <p className="mt-1.5 text-2xl font-bold text-slate-900">Active</p>
              <p className="mt-0.5 text-xs text-slate-500">DLT SMS, WhatsApp &amp; Email</p>
            </button>
          </div>

          {/* Action Queue & Live Timeline Section */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Left 7 Columns: Action Queue (Live Duties & Orders) */}
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Zap className="h-4 w-4 text-amber-600" />
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Active Orders &amp; Duty Action Queue
                    </h2>
                    <p className="text-xs text-slate-500">
                      Administrative directives and staff duty orders requiring fulfillment
                    </p>
                  </div>
                </div>
                <Button
                  onClick={() => handleTabChange('permissions_duties')}
                  variant="ghost"
                  size="sm"
                  className="text-xs font-semibold text-blue-600 hover:underline p-0 h-auto"
                >
                  View All Orders →
                </Button>
              </div>

              {activeDuties.length === 0 && workflowRequests.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500 space-y-1">
                  <CheckCircle2 className="h-6 w-6 text-emerald-500 mx-auto" />
                  <p className="font-semibold text-slate-800">All Directives &amp; Duty Orders Up to Date</p>
                  <p>Zero pending staff duties or overdue sanctions at this branch.</p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {activeDuties.slice(0, 4).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 p-3 hover:bg-slate-100/80 transition"
                    >
                      <div className="min-w-0 pr-3">
                        <div className="flex items-center gap-2 text-[10px]">
                          <span className="font-mono font-bold text-indigo-700">{item.dispatchNo}</span>
                          <span className="text-slate-400">• {item.dutyDepartment || 'General'}</span>
                        </div>
                        <p className="text-xs font-semibold text-slate-900 truncate mt-0.5">{item.subject}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          Staff: {(item.dutyAssignedStaff || [item.assignedOfficerName || 'Assigned Officer']).join(', ')}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            item.dutyStatus === 'Completed'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {item.dutyStatus || 'Pending'}
                        </span>
                        <Button
                          onClick={() => {
                            setSelectedDutyDispatch(item);
                            setHoDutyDialogOpen(true);
                          }}
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs px-2.5 rounded-lg border-amber-300 text-amber-800 hover:bg-amber-100"
                        >
                          Action
                        </Button>
                      </div>
                    </div>
                  ))}

                  {workflowRequests.slice(0, 2).map((req: any) => (
                    <div
                      key={req.id}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                    >
                      <div>
                        <div className="flex items-center gap-2 text-[10px]">
                          <span className="font-bold text-purple-700">PERMISSION REQ</span>
                          <span className="text-slate-400">• {req.type || 'Sanction'}</span>
                        </div>
                        <p className="text-xs font-semibold text-slate-900">{req.title || req.reason || 'Staff Request'}</p>
                      </div>
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                        {req.status || 'Pending'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Right 5 Columns: Gateway & Drive Storage Status */}
            <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  Google Drive &amp; Gateway Desk
                </h2>
                <Button
                  onClick={() => router.push('/dashboard/google-drive')}
                  variant="ghost"
                  size="sm"
                  className="text-xs font-semibold text-indigo-600 hover:underline p-0 h-auto"
                >
                  Drive Portal →
                </Button>
              </div>

              <div className="space-y-3">
                <div className="rounded-xl border border-slate-200 p-3.5 space-y-2 bg-gradient-to-r from-sky-50 to-indigo-50/40">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">Zero-Cost Google Drive Storage</span>
                    <Badge className="bg-emerald-600 text-white text-[9px] font-bold">ACTIVE</Badge>
                  </div>
                  <p className="text-xs text-slate-600">
                    Saves expensive database server storage by routing mail attachments directly into Google Drive folders.
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <Button
                      onClick={() => setAuthorizeGmailOpen(true)}
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs rounded-lg"
                    >
                      Connect Google Account
                    </Button>
                    <Button
                      onClick={() => handleTabChange('email_attachments')}
                      size="sm"
                      className="h-7 text-xs rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white"
                    >
                      Open Attachments Desk
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-center">
                  <button
                    onClick={() => handleTabChange('feedback')}
                    className="p-3 rounded-xl border border-slate-100 hover:border-sky-300 hover:bg-sky-50/40 transition text-left"
                  >
                    <span className="text-[10px] font-bold uppercase text-sky-700">Staff Feedback</span>
                    <p className="text-lg font-bold text-slate-900">Grievance</p>
                    <p className="text-[11px] text-slate-500">Confidential Desk</p>
                  </button>
                  <button
                    onClick={() => handleTabChange('surveys')}
                    className="p-3 rounded-xl border border-slate-100 hover:border-purple-300 hover:bg-purple-50/40 transition text-left"
                  >
                    <span className="text-[10px] font-bold uppercase text-purple-700">Surveys</span>
                    <p className="text-lg font-bold text-slate-900">Compliance</p>
                    <p className="text-[11px] text-slate-500">Campus Audits</p>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: INWARD (MAIL) */}
      {activeTab === 'inward_mail' && (
        <div className="space-y-4">
          <GmailDakIntelligenceDesk initialDirection="INWARD" lockDirection={false} />
        </div>
      )}

      {/* TAB 2: INWARD REGISTER */}
      {activeTab === 'inward_register' && renderRegisterSection('Inward')}

      {/* TAB 3: OUTWARD (SENT) */}
      {activeTab === 'outward_mail' && (
        <div className="space-y-4">
          <GmailDakIntelligenceDesk initialDirection="OUTWARD" lockDirection={false} />
        </div>
      )}

      {/* TAB 4: OUTWARD REGISTER */}
      {activeTab === 'outward_register' && renderRegisterSection('Outward')}

      {/* TAB 5: PERMISSIONS & DUTIES */}
      {activeTab === 'permissions_duties' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Official Permissions &amp; Staff Duty Orders
              </h2>
              <p className="text-xs text-slate-500">
                Approve pending executive sanctions and fulfill statutory staff duty directives.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex gap-1.5 p-1 bg-slate-100 rounded-xl">
                {(['All', 'Permission', 'Duty'] as const).map((k) => (
                  <button
                    key={k}
                    onClick={() => setPdKindFilter(k)}
                    className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                      pdKindFilter === k
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>
              <Button
                onClick={() => setCreateDispatchOpen(true)}
                size="sm"
                className="bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs h-9 px-3.5 rounded-xl gap-2 shadow-sm"
              >
                <Plus className="w-4 h-4" />
                Issue New Duty Order
              </Button>
            </div>
          </div>

          {/* Search & Filter Strip */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={dutySearch}
                onChange={(e) => setDutySearch(e.target.value)}
                placeholder="Search order #, subject, staff..."
                className="pl-8 text-xs h-9 rounded-xl border-slate-200"
              />
            </div>
            <Select value={dutyStatusFilter} onValueChange={setDutyStatusFilter}>
              <SelectTrigger className="w-[130px] text-xs h-9 rounded-xl">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Statuses</SelectItem>
                <SelectItem value="Pending">Pending</SelectItem>
                <SelectItem value="In Progress">In Progress</SelectItem>
                <SelectItem value="Completed">Completed</SelectItem>
                <SelectItem value="Returned">Returned</SelectItem>
              </SelectContent>
            </Select>
            <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
              <button
                onClick={() => setDutyScopeFilter('ALL')}
                className={`px-2.5 py-1 text-xs font-bold rounded-lg transition ${
                  dutyScopeFilter === 'ALL' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                }`}
              >
                All Orders
              </button>
              <button
                onClick={() => setDutyScopeFilter('MY_DUTIES')}
                className={`px-2.5 py-1 text-xs font-bold rounded-lg transition ${
                  dutyScopeFilter === 'MY_DUTIES' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                }`}
              >
                My Duties
              </button>
              <button
                onClick={() => setDutyScopeFilter('PENDING')}
                className={`px-2.5 py-1 text-xs font-bold rounded-lg transition ${
                  dutyScopeFilter === 'PENDING' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                }`}
              >
                Pending
              </button>
            </div>
          </div>

          {/* Grid of Real Duties */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {filteredDuties.length === 0 ? (
              <div className="col-span-2 py-8 text-center text-xs text-slate-500">
                No active duty orders match the selected filters.
              </div>
            ) : (
              filteredDuties.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-4 hover:border-amber-400 transition"
                >
                  <div className="min-w-0 pr-3">
                    <div className="flex items-center gap-2 text-[11px]">
                      <span className="rounded px-2 py-0.5 font-semibold bg-amber-100 text-amber-800">
                        Duty
                      </span>
                      <span className="font-mono text-slate-500">{item.dispatchNo}</span>
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-slate-900 truncate">{item.subject}</p>
                    <p className="mt-0.5 text-xs text-slate-500 truncate">
                      {item.dutyDepartment || item.hoDepartment || 'General'} • Assigned:{' '}
                      {(item.dutyAssignedStaff || [item.assignedOfficerName || 'Officer']).join(', ')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      onClick={() => {
                        setSelectedDutyDispatch(item);
                        setHoDutyDialogOpen(true);
                      }}
                      size="sm"
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                        item.dutyStatus === 'Completed'
                          ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                          : 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                      }`}
                    >
                      {item.dutyStatus || 'Action'}
                    </Button>
                    <Button
                      onClick={() => {
                        setSelectedPrintDispatch(item);
                        setPrintSlipOpen(true);
                      }}
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs text-slate-500 hover:text-slate-800 px-2"
                    >
                      <Printer className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* TAB 6: SURVEYS */}
      {activeTab === 'surveys' && (
        <Card className="border-slate-200 bg-white shadow-sm rounded-2xl">
          <CardContent className="p-4 sm:p-6">
            <SurveysClient />
          </CardContent>
        </Card>
      )}

      {/* TAB 7: FEEDBACK */}
      {activeTab === 'feedback' && (
        <Card className="border-slate-200 bg-white shadow-sm rounded-2xl">
          <CardContent className="p-4 sm:p-6">
            <FeedbackGrievanceClient />
          </CardContent>
        </Card>
      )}

      {/* TAB 8: SMS & BROADCASTS */}
      {activeTab === 'sms_broadcast' && (
        <div className="space-y-4">
          <MessagingHub />
        </div>
      )}

      {/* TAB 9: EMAIL ATTACHMENTS & DRIVE STORAGE */}
      {activeTab === 'email_attachments' && (
        <div className="space-y-4">
          <EmailAttachmentDesk onComposeClick={() => setComposeEmailModalOpen(true)} />
        </div>
      )}

      {/* TAB 10: EMAIL INTEGRATION SLIDE */}
      {activeTab === 'email_integration' && (
        <EmailIntegrationSlide />
      )}

      {/* TAB 11: REPORTS HUB */}
      {activeTab === 'reports' && (
        <CommunicationReportsHub
          dispatchLetters={dispatchLetters}
          receiptLetters={receiptLetters}
          duties={activeDuties}
        />
      )}

      {/* TAB 12: ARCHIVED EMAILS */}
      {activeTab === 'archived_emails' && (
        <ArchivedEmailsHub onComposeClick={() => setComposeEmailModalOpen(true)} />
      )}

      {/* ================================================================
          4. MODALS & DIALOGS
         ================================================================ */}
      <CreateOutwardDispatchDialog
        open={createDispatchOpen}
        onOpenChange={setCreateDispatchOpen}
      />

      <ComposeEmailDialog
        open={composeEmailModalOpen}
        onOpenChange={setComposeEmailModalOpen}
      />

      {selectedDutyDispatch && (
        <HoDutyActionDialog
          open={hoDutyDialogOpen}
          onOpenChange={(open) => {
            setHoDutyDialogOpen(open);
            if (!open) setSelectedDutyDispatch(null);
          }}
          dispatch={selectedDutyDispatch}
        />
      )}

      {selectedPrintDispatch && (
        <DispatchPrintSlip
          open={printSlipOpen}
          onOpenChange={(open) => {
            setPrintSlipOpen(open);
            if (!open) setSelectedPrintDispatch(null);
          }}
          dispatch={selectedPrintDispatch}
        />
      )}

      <AuthorizeGmailDialog
        open={authorizeGmailOpen}
        onOpenChange={setAuthorizeGmailOpen}
      />
    </div>
  );
}
