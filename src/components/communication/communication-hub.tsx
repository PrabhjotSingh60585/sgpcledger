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
  Send,
  MessageSquare,
  ClipboardList,
  ClipboardCheck,
  Inbox,
  Bell,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Building2,
  Users,
  Search,
  Filter,
  RefreshCw,
  PlusCircle,
  FileText,
  Printer,
  ShieldCheck,
  ShieldAlert,
  ArrowRight,
  ExternalLink,
  Sparkles,
  Paperclip,
  Check,
  Sliders,
  Calendar,
  Layers,
  BarChart3,
  Mail,
  UserCheck,
  AlertCircle,
  TrendingUp,
  FolderArchive,
  Archive,
  Tag,
  HardDrive,
  CloudUpload,
} from 'lucide-react';
import { format, isValid } from 'date-fns';
import { cn } from '@/lib/utils';
import type { DispatchLetter, OutwardDispatchDocument } from '@/lib/types';
import { AuthorizeGmailDialog } from '@/app/dashboard/receipt/authorize-gmail-dialog';

// Child Modules
import { FeedbackGrievanceClient } from '@/app/dashboard/feedback/feedback-grievance-client';
import { SurveysClient } from '@/app/dashboard/surveys/surveys-client';
import { DispatchClient } from '@/app/dashboard/dispatch/dispatch-client';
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
  | 'overview'
  | 'messages'
  | 'feedback'
  | 'surveys'
  | 'permissions_duties'
  | 'email_attachments'
  | 'email_integration'
  | 'inward_dak'
  | 'outward_dak'
  | 'reports'
  | 'archived_emails'
  | 'dispatch'
  | 'gmail_inbox'
  | 'gmail_settings';

const COMMUNICATION_TABS: CommunicationTab[] = [
  'overview', 'messages', 'feedback', 'surveys', 'permissions_duties', 'email_attachments', 'email_integration', 'inward_dak', 'outward_dak', 'reports', 'archived_emails',
];

function normalizeCommunicationTab(tab: CommunicationTab | null | undefined): CommunicationTab | null {
  if (tab === 'gmail_inbox' || tab === 'gmail_settings' || tab === 'dispatch') return 'email_attachments';
  return tab && COMMUNICATION_TABS.includes(tab) ? tab : null;
}

interface CommunicationHubProps {
  defaultInitialTab?: CommunicationTab;
}

export function CommunicationHub({ defaultInitialTab = 'overview' }: CommunicationHubProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { isPunjabi } = useLanguage();
  const {
    currentUserProfile,
    currentUserRole,
    currentBranchId,
    dispatchLetters,
    receiptLetters,
    notifications,
  } = useData();

  const tabParam = searchParams?.get('tab') as CommunicationTab | null;
  const initialActive = normalizeCommunicationTab(tabParam) || normalizeCommunicationTab(defaultInitialTab) || 'overview';

  const [activeTab, setActiveTab] = React.useState<CommunicationTab>(initialActive);
  const [authorizeGmailOpen, setAuthorizeGmailOpen] = React.useState(false);

  // Sync state if URL search param changes
  React.useEffect(() => {
    const normalizedTab = normalizeCommunicationTab(tabParam);
    if (normalizedTab) setActiveTab(normalizedTab);
  }, [tabParam]);

  const handleTabChange = (tab: CommunicationTab) => {
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', tab);
      window.history.replaceState(null, '', url.toString());
    }
  };

  // Live Executive Workflow Requests State (leaves, permissions, concessions)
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
      // Ignore network fail in sandboxed offline
    } finally {
      setIsFetchingWorkflow(false);
    }
  }, []);

  React.useEffect(() => {
    fetchWorkflowSummary();
  }, [fetchWorkflowSummary]);

  // Dialog states
  const [createDispatchOpen, setCreateDispatchOpen] = React.useState(false);
  const [composeEmailModalOpen, setComposeEmailModalOpen] = React.useState(false);
  const [timelineSearch, setTimelineSearch] = React.useState('');
  const [timelineFilterType, setTimelineFilterType] = React.useState('ALL');
  const [emailInitialSection, setEmailInitialSection] = React.useState<'connections' | 'inbox' | 'banking' | 'dak'>('connections');
  const [openComposeOnMount, setOpenComposeOnMount] = React.useState(false);
  const clearComposeRequest = React.useCallback(() => setOpenComposeOnMount(false), []);
  const [hoDutyDialogOpen, setHoDutyDialogOpen] = React.useState(false);
  const [selectedDutyDispatch, setSelectedDutyDispatch] = React.useState<DispatchLetter | null>(null);
  const [printSlipOpen, setPrintSlipOpen] = React.useState(false);
  const [selectedPrintDispatch, setSelectedPrintDispatch] = React.useState<DispatchLetter | null>(null);

  // Duty & Permission Filters
  const [dutySearch, setDutySearch] = React.useState('');
  const [dutyStatusFilter, setDutyStatusFilter] = React.useState<string>('ALL');
  const [dutyCategoryFilter, setDutyCategoryFilter] = React.useState<string>('ALL');
  const [dutyScopeFilter, setDutyScopeFilter] = React.useState<'ALL' | 'MY_DUTIES' | 'PENDING' | 'ORDERS'>('ALL');

  // Compute metrics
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

  // Filtered duties
  const filteredDuties = React.useMemo(() => {
    const q = dutySearch.toLowerCase().trim();
    const myName = (currentUserProfile?.name || currentUserProfile?.email || '').toLowerCase();
    const myUid = currentUserProfile?.uid || '';

    return activeDuties.filter(item => {
      // Search
      if (q) {
        const matchDispatch = item.dispatchNo?.toLowerCase().includes(q);
        const matchSubject = item.subject?.toLowerCase().includes(q);
        const matchRecipient = item.recipient?.toLowerCase().includes(q);
        const staffList: string[] = item.dutyAssignedStaff || (item.assignedOfficerName ? [item.assignedOfficerName] : []);
        const matchStaff = staffList.some((s: string) => s.toLowerCase().includes(q));
        if (!matchDispatch && !matchSubject && !matchRecipient && !matchStaff) return false;
      }

      // Status Filter
      if (dutyStatusFilter !== 'ALL' && item.dutyStatus !== dutyStatusFilter) {
        return false;
      }

      // Category Filter
      if (dutyCategoryFilter !== 'ALL' && item.category !== dutyCategoryFilter) {
        return false;
      }

      // Scope Filter
      if (dutyScopeFilter === 'MY_DUTIES') {
        const staffList: string[] = item.dutyAssignedStaff || (item.assignedOfficerName ? [item.assignedOfficerName] : []);
        const isAssigned = staffList.some(
          (s: string) => s.toLowerCase().includes(myName) || s.includes(myUid)
        );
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

  // Unified Timeline aggregation
  const unifiedTimelineItems = React.useMemo<UnifiedTimelineItem[]>(() => {
    const list: UnifiedTimelineItem[] = [];

    // 1. Received DAK
    (receiptLetters || []).forEach((r) => {
      const anyR = r as any;
      list.push({
        id: r.id,
        type: 'dak',
        referenceNo: r.receiptNo || 'DAK-IN',
        title: r.subject || 'Incoming Correspondence',
        senderOrRecipient: r.sender || 'External Party',
        department: anyR.assignedDepartment || anyR.department || 'General Administration',
        date: r.date || '',
        status: anyR.status || 'Pending',
        priority: 'Normal',
        raw: r,
      });
    });

    // 2. Outward Dispatch
    (dispatchLetters || []).forEach((d) => {
      list.push({
        id: d.id,
        type: 'dispatch',
        referenceNo: d.dispatchNo || 'DISP-OUT',
        title: d.subject || 'Outward Dispatch Letter',
        senderOrRecipient: d.recipient || 'Recipient / Office',
        department: d.category || 'Administration',
        date: d.date || '',
        status: d.status === 'Cancelled' ? 'Failed' : 'Sent',
        priority: (d.priority as any) || 'Normal',
        raw: d,
      });

      // 3. Duties
      if (d.dutyStatus && d.dutyStatus !== 'No Action Required') {
        list.push({
          id: `duty-${d.id}`,
          type: 'duty',
          referenceNo: d.dispatchNo || 'DUTY-ORD',
          title: `Duty: ${d.subject}`,
          senderOrRecipient: d.assignedOfficerName || (d.dutyAssignedStaff || []).join(', ') || 'Assigned Officer',
          department: d.dutyDepartment || d.category || 'Administration',
          date: d.date || '',
          status: (d.dutyStatus as any) || 'Pending',
          priority: (d.priority as any) || 'Normal',
          raw: d,
        });
      }
    });

    // 4. Workflow requests
    (workflowRequests || []).forEach((w) => {
      list.push({
        id: `wf-${w.id}`,
        type: 'grievance',
        referenceNo: w.id ? `REQ-${w.id.slice(0, 6)}` : 'REQ-OFFICIAL',
        title: `${w.type || 'Request'}: ${w.employeeName || 'Staff Member'}`,
        senderOrRecipient: w.employeeName || 'Staff Member',
        department: w.department || 'Administration',
        date: w.createdAt ? format(new Date(w.createdAt), 'yyyy-MM-dd') : '',
        status: (w.status as any) || 'Pending',
        priority: 'Important',
        raw: w,
      });
    });

    // Sort descending by date
    list.sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    // Filter by search & type
    return list.filter((item) => {
      if (timelineFilterType !== 'ALL' && item.type !== timelineFilterType) return false;
      if (timelineSearch.trim()) {
        const q = timelineSearch.toLowerCase().trim();
        const matchTitle = item.title.toLowerCase().includes(q);
        const matchRef = item.referenceNo.toLowerCase().includes(q);
        const matchParty = item.senderOrRecipient.toLowerCase().includes(q);
        const matchDept = item.department.toLowerCase().includes(q);
        return matchTitle || matchRef || matchParty || matchDept;
      }
      return true;
    });
  }, [receiptLetters, dispatchLetters, workflowRequests, timelineSearch, timelineFilterType]);

  return (
    <div className="space-y-6 pb-12">
      {/* ─── 1. EXECUTIVE COMMAND BANNER ────────────────────────────────────────── */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-6 sm:p-8 text-white shadow-xl border border-indigo-900/40">
        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/30 text-xs font-bold px-2.5 py-0.5 uppercase tracking-wider">
                <Building2 className="w-3.5 h-3.5 mr-1" />
                {isPunjabi ? 'ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ' : 'SGPC Institutional Directorate'}
              </Badge>
              <Badge className="bg-indigo-500/20 text-indigo-200 border-indigo-500/30 text-xs">
                {currentBranchId || 'Main Institutional Branch'}
              </Badge>
              <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 text-xs flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Active Communication Hub
              </Badge>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white flex items-center gap-3">
              <Mail className="h-7 w-7 text-amber-400" />
              {isPunjabi
                ? 'ਸੰਚਾਰ, ਆਦੇਸ਼ ਅਤੇ ਡਿਊਟੀ ਪ੍ਰਬੰਧਨ ਕੇਂਦਰ'
                : 'Central Communication & Operations Hub'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {isPunjabi
                ? 'ਸਟਾਫ ਫੀਡਬੈਕ ਤੇ ਸ਼ਿਕਾਇਤਾਂ, ਸਰਵੇਖਣ, ਅਧਿਕਾਰਤ ਪਰਮਿਸ਼ਨ ਆਦੇਸ਼ ਅਤੇ ਡਿਊਟੀ ਰੋਸਟਰਾਂ ਦਾ ਕੇਂਦਰੀ ਪ੍ਰਬੰਧ।'
                : 'Unified operational nexus governing employee feedback & grievances, institutional surveys, official permission orders, staff duty rosters, and DAK dispatch tracking.'}
            </p>
          </div>

          {/* Quick Command Action Strip */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              onClick={() => setComposeEmailModalOpen(true)}
              size="sm"
              className="bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs h-9 px-4 rounded-xl shadow-md gap-2"
            >
              <Mail className="w-3.5 h-3.5" />
              {isPunjabi ? 'ਈਮੇਲ ਲਿਖੋ' : 'Compose Email'}
            </Button>
            <Button
              onClick={() => handleTabChange('email_attachments')}
              variant="outline"
              size="sm"
              className="border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200 text-xs h-9 px-3.5 rounded-xl gap-2"
            >
              <Paperclip className="w-3.5 h-3.5 text-sky-400" />
              {isPunjabi ? 'ਈਮੇਲ ਤੇ ਫਾਈਲਾਂ' : 'Email Attachments Desk'}
            </Button>
            <Button
              onClick={() => handleTabChange('archived_emails')}
              variant="outline"
              size="sm"
              className="border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200 text-xs h-9 px-3.5 rounded-xl gap-2"
            >
              <FolderArchive className="w-3.5 h-3.5 text-amber-400" />
              {isPunjabi ? 'ਸ਼੍ਰੇਣੀਬੱਧ ਆਰਕਾਈਵ' : 'Archived Folders'}
            </Button>
            <Button
              onClick={() => handleTabChange('messages')}
              variant="outline"
              size="sm"
              className="border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200 text-xs h-9 px-3.5 rounded-xl gap-2"
            >
              <Send className="w-3.5 h-3.5 text-emerald-400" />
              {isPunjabi ? 'ਸੁਨੇਹੇ / WhatsApp' : 'SMS / WhatsApp'}
            </Button>
            <Button
              onClick={() => handleTabChange('reports')}
              variant="outline"
              size="sm"
              className="border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200 text-xs h-9 px-3.5 rounded-xl gap-2"
            >
              <BarChart3 className="w-3.5 h-3.5 text-purple-400" />
              {isPunjabi ? 'ਰਿਪੋਰਟਾਂ' : 'Reports'}
            </Button>
          </div>
        </div>

        {/* ─── LIVE NOTIFICATION ALERT STRIP FOR PERMISSION ORDERS & DUTIES ─── */}
        {totalActionableOrders > 0 && (
          <div className="relative z-10 mt-6 pt-5 border-t border-indigo-900/50 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-amber-500/20 rounded-xl text-amber-400 shrink-0">
                <Bell className="w-5 h-5 animate-bounce" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-amber-200 flex items-center gap-2">
                  <span>{isPunjabi ? 'ਜ਼ਰੂਰੀ ਨੋਟੀਫਿਕੇਸ਼ਨ:' : 'Action Required:'}</span>
                  <Badge className="bg-amber-500 text-slate-950 font-black text-[11px] px-2">
                    {totalActionableOrders} {isPunjabi ? 'ਆਦੇਸ਼ / ਡਿਊਟੀਆਂ' : 'Pending Directives'}
                  </Badge>
                </h4>
                <p className="text-xs text-amber-300/80 mt-0.5">
                  {pendingDutyCount > 0 && (
                    <span>
                      {pendingDutyCount} {isPunjabi ? 'ਸਟਾਫ਼ ਡਿਊਟੀ ਆਦੇਸ਼ ਕਾਰਵਾਈ ਅਧੀਨ ਹਨ' : 'Staff duty orders requiring action'}
                    </span>
                  )}
                  {pendingDutyCount > 0 && pendingWorkflowCount > 0 && <span> • </span>}
                  {pendingWorkflowCount > 0 && (
                    <span>
                      {pendingWorkflowCount} {isPunjabi ? 'ਅਧਿਕਾਰਤ ਪਰਮਿਸ਼ਨ ਬੇਨਤੀਆਂ ਮਨਜ਼ੂਰੀ ਲਈ ਬਕਾਇਆ ਹਨ' : 'Official permission requests pending clearance'}
                    </span>
                  )}
                </p>
              </div>
            </div>
            <Button
              onClick={() => handleTabChange('permissions_duties')}
              size="sm"
              className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs h-8 px-3.5 rounded-lg shrink-0 gap-1.5 shadow-sm"
            >
              <span>{isPunjabi ? 'ਆਦੇਸ਼ ਅਤੇ ਡਿਊਟੀਆਂ ਵੇਖੋ' : 'Review Orders & Duties'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        )}
      </div>

      {/* ─── 2. TOP METRIC KPI CARDS STRIP ──────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">

        {/* Card 2: Permissions */}
        <Card
          onClick={() => handleTabChange('permissions_duties')}
          className="cursor-pointer border-slate-200 dark:border-slate-800 hover:border-emerald-400 hover:shadow-md transition-all group"
        >
          <CardContent className="p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                {isPunjabi ? 'ਪਰਮਿਸ਼ਨ ਆਦੇਸ਼' : 'Permissions'}
              </span>
              <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400 group-hover:scale-110 transition-transform">
                <ShieldCheck className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl font-black text-emerald-700 dark:text-emerald-300">
                {workflowRequests.length}
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {pendingWorkflowCount} {isPunjabi ? 'ਬਕਾਇਆ ਮਨਜ਼ੂਰੀ' : 'Pending Clearances'}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Card 3: Duties */}
        <Card
          onClick={() => handleTabChange('permissions_duties')}
          className="cursor-pointer border-slate-200 dark:border-slate-800 hover:border-amber-400 hover:shadow-md transition-all group"
        >
          <CardContent className="p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                {isPunjabi ? 'ਸਟਾਫ਼ ਡਿਊਟੀਆਂ' : 'Duties'}
              </span>
              <div className="p-1.5 rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400 group-hover:scale-110 transition-transform">
                <ClipboardCheck className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl font-black text-amber-700 dark:text-amber-300">
                {activeDuties.length}
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {pendingDutyCount} {isPunjabi ? 'ਕਾਰਵਾਈ ਅਧੀਨ' : 'Active Duty Orders'}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Card 4: Feedback */}
        <Card
          onClick={() => handleTabChange('feedback')}
          className="cursor-pointer border-slate-200 dark:border-slate-800 hover:border-sky-400 hover:shadow-md transition-all group"
        >
          <CardContent className="p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                {isPunjabi ? 'ਫੀਡਬੈਕ / ਸ਼ਿਕਾਇਤਾਂ' : 'Feedback'}
              </span>
              <div className="p-1.5 rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-400 group-hover:scale-110 transition-transform">
                <MessageSquare className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl font-black text-slate-900 dark:text-slate-100">
                Redressal
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {isPunjabi ? 'ਗੁਪਤ ਸਟਾਫ਼ ਸੁਝਾਅ' : 'Confidential Staff Tickets'}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Card 5: Surveys */}
        <Card
          onClick={() => handleTabChange('surveys')}
          className="cursor-pointer border-slate-200 dark:border-slate-800 hover:border-purple-400 hover:shadow-md transition-all group col-span-2 md:col-span-1"
        >
          <CardContent className="p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                {isPunjabi ? 'ਸਰਵੇਖਣ / ਫਾਰਮ' : 'Surveys'}
              </span>
              <div className="p-1.5 rounded-lg bg-purple-50 text-purple-600 dark:bg-purple-950/50 dark:text-purple-400 group-hover:scale-110 transition-transform">
                <ClipboardList className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl font-black text-slate-900 dark:text-slate-100">
                Compliance
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {isPunjabi ? 'ਬੁਨਿਆਦੀ ਢਾਂਚਾ ਰਿਪੋਰਟਾਂ' : 'Institutional Audits'}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ─── 3. TAB NAVIGATION (ORGANIZED COHESIVE PILLARS) ──────────────────────── */}
      <div className="space-y-2.5 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100/90 dark:bg-slate-800/90 rounded-2xl">
            {/* Pillar 1: Overview */}
            <button
              onClick={() => handleTabChange('overview')}
              className={cn(
                'flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all',
                activeTab === 'overview'
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 dark:text-slate-400 dark:hover:text-slate-100'
              )}
            >
              <BarChart3 className="w-4 h-4" />
              <span>{isPunjabi ? 'ਸੰਖੇਪ ਜਾਇਜ਼ਾ' : 'Overview'}</span>
            </button>

            {/* Pillar 2: Broadcast Messaging */}
            <button
              onClick={() => handleTabChange('messages')}
              className={cn(
                'flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all',
                activeTab === 'messages'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 dark:text-slate-400 dark:hover:text-slate-100'
              )}
            >
              <Send className="w-4 h-4" />
              <span>{isPunjabi ? 'ਸੁਨੇਹੇ ਅਤੇ ਪ੍ਰਸਾਰਣ' : 'SMS & WhatsApp'}</span>
            </button>

            {/* Pillar 3: Email & Cloud Storage */}
            <button
              onClick={() => handleTabChange('email_attachments')}
              className={cn(
                'flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all',
                ['email_attachments', 'email_integration'].includes(activeTab)
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 dark:text-slate-400 dark:hover:text-slate-100'
              )}
            >
              <HardDrive className="w-4 h-4 text-sky-300" />
              <span>{isPunjabi ? 'ਈਮੇਲ ਤੇ ਡਰਾਈਵ ਸਟੋਰੇਜ' : 'Email & Drive Storage'}</span>
            </button>

            {/* Pillar 4: Operations & Grievance Desk */}
            <button
              onClick={() => handleTabChange('permissions_duties')}
              className={cn(
                'flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all relative',
                ['permissions_duties', 'feedback', 'surveys'].includes(activeTab)
                  ? 'bg-amber-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 dark:text-slate-400 dark:hover:text-slate-100'
              )}
            >
              <ClipboardCheck className="w-4 h-4" />
              <span>{isPunjabi ? 'ਆਦੇਸ਼, ਡਿਊਟੀਆਂ ਤੇ ਫੀਡਬੈਕ' : 'Duties & Operations'}</span>
              {totalActionableOrders > 0 && (
                <Badge className="bg-rose-500 text-white text-[10px] px-1.5 py-0 h-4 min-w-[16px] rounded-full font-black animate-pulse">
                  {totalActionableOrders}
                </Badge>
              )}
            </button>

            {/* Pillar 5: Registers & Archives */}
            <button
              onClick={() => handleTabChange('inward_dak')}
              className={cn(
                'flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all',
                ['reports', 'archived_emails', 'inward_dak', 'outward_dak'].includes(activeTab)
                  ? 'bg-purple-700 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 dark:text-slate-400 dark:hover:text-slate-100'
              )}
            >
              <FolderArchive className="w-4 h-4 text-purple-300" />
              <span>{isPunjabi ? 'ਰਜਿਸਟਰ ਤੇ ਆਰਕਾਈਵ' : 'Registers & Archives'}</span>
            </button>
          </div>

          <Button
            onClick={fetchWorkflowSummary}
            variant="ghost"
            size="sm"
            className="h-8 px-2.5 text-xs text-muted-foreground hover:text-slate-900 dark:hover:text-slate-100 shrink-0 gap-1.5"
            disabled={isFetchingWorkflow}
          >
            <RefreshCw className={cn('w-3.5 h-3.5', isFetchingWorkflow && 'animate-spin')} />
            <span className="hidden sm:inline">{isPunjabi ? 'ਤਾਜ਼ਾ ਕਰੋ' : 'Refresh'}</span>
          </Button>
        </div>

        {/* Secondary Contextual Sub-Pills for Multi-Feature Hubs */}
        {['email_attachments', 'email_integration'].includes(activeTab) && (
          <div className="flex flex-wrap items-center gap-2 pt-1 pl-1">
            <button
              onClick={() => handleTabChange('email_attachments')}
              className={cn(
                'px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5',
                activeTab === 'email_attachments'
                  ? 'bg-indigo-100 text-indigo-900 dark:bg-indigo-900/50 dark:text-indigo-200'
                  : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
              )}
            >
              <Paperclip className="w-3.5 h-3.5" />
              <span>Email &amp; Attachments Desk</span>
            </button>
            <button
              onClick={() => handleTabChange('email_integration')}
              className={cn(
                'px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5',
                activeTab === 'email_integration'
                  ? 'bg-indigo-100 text-indigo-900 dark:bg-indigo-900/50 dark:text-indigo-200'
                  : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
              )}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Gmail &amp; System Integration</span>
            </button>
            <button
              onClick={() => router.push('/dashboard/google-drive')}
              className="px-3 py-1 rounded-lg text-xs font-bold text-indigo-700 bg-indigo-50/80 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:text-indigo-300 transition-all flex items-center gap-1.5"
            >
              <HardDrive className="w-3.5 h-3.5 text-amber-500" />
              <span>Zero-Cost Google Drive Storage</span>
              <ExternalLink className="w-3 h-3 opacity-60" />
            </button>
          </div>
        )}

        {['permissions_duties', 'feedback', 'surveys'].includes(activeTab) && (
          <div className="flex flex-wrap items-center gap-2 pt-1 pl-1">
            <button
              onClick={() => handleTabChange('permissions_duties')}
              className={cn(
                'px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5',
                activeTab === 'permissions_duties'
                  ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200'
                  : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
              )}
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Permissions &amp; Duty Orders</span>
            </button>
            <button
              onClick={() => handleTabChange('feedback')}
              className={cn(
                'px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5',
                activeTab === 'feedback'
                  ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200'
                  : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
              )}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Staff Feedback &amp; Grievances</span>
            </button>
            <button
              onClick={() => handleTabChange('surveys')}
              className={cn(
                'px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5',
                activeTab === 'surveys'
                  ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200'
                  : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
              )}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>Surveys &amp; Forms</span>
            </button>
          </div>
        )}

        {/* Pillar 5: Registers & Archives + Inward/Outward DAK */}
        {['reports', 'archived_emails', 'inward_dak', 'outward_dak'].includes(activeTab) && (
          <div className="flex flex-wrap items-center gap-2 pt-1 pl-1">
            <button
              onClick={() => handleTabChange('inward_dak')}
              className={cn(
                'px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5',
                activeTab === 'inward_dak'
                  ? 'bg-purple-100 text-purple-900 border border-purple-300 dark:bg-purple-900/50 dark:text-purple-200 shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
              )}
            >
              <Inbox className="w-3.5 h-3.5 text-purple-600" />
              <span>Inward DAK (All Mails &amp; Mark)</span>
            </button>
            <button
              onClick={() => handleTabChange('outward_dak')}
              className={cn(
                'px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5',
                activeTab === 'outward_dak'
                  ? 'bg-purple-100 text-purple-900 border border-purple-300 dark:bg-purple-900/50 dark:text-purple-200 shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
              )}
            >
              <Send className="w-3.5 h-3.5 text-purple-600" />
              <span>Outward DAK (All Mails &amp; Mark)</span>
            </button>
            <button
              onClick={() => handleTabChange('reports')}
              className={cn(
                'px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5',
                activeTab === 'reports'
                  ? 'bg-purple-100 text-purple-900 border border-purple-300 dark:bg-purple-900/50 dark:text-purple-200 shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
              )}
            >
              <BarChart3 className="w-3.5 h-3.5 text-purple-600" />
              <span>Official DAK &amp; Dispatch Registers</span>
            </button>
            <button
              onClick={() => handleTabChange('archived_emails')}
              className={cn(
                'px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5',
                activeTab === 'archived_emails'
                  ? 'bg-purple-100 text-purple-900 border border-purple-300 dark:bg-purple-900/50 dark:text-purple-200 shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
              )}
            >
              <FolderArchive className="w-3.5 h-3.5 text-purple-600" />
              <span>Categorized Archived Mail</span>
            </button>
          </div>
        )}
      </div>

      {/* ─── 4. TAB CONTENTS ────────────────────────────────────────────────────── */}

      {/* TAB 1: OVERVIEW & LIVE STREAM */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Notification Quick Deck */}
          <Card className="border-slate-200 dark:border-slate-800 shadow-sm">
            <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base font-bold flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-amber-500" />
                    {isPunjabi ? 'ਆਦੇਸ਼ ਅਤੇ ਡਿਊਟੀ ਨੋਟੀਫਿਕੇਸ਼ਨ ਕੇਂਦਰ' : 'Orders & Duty Notification Command Desk'}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {isPunjabi
                      ? 'ਹਾਲ ਹੀ ਵਿੱਚ ਜਾਰੀ ਕੀਤੇ ਗਏ ਆਦੇਸ਼, ਪਰਮਿਸ਼ਨ ਮਨਜ਼ੂਰੀਆਂ ਅਤੇ ਸਟਾਫ ਡਿਊਟੀ ਅਲਾਟਮੈਂਟ।'
                      : 'Live feed of administrative directives, permission clearances, and staff duty orders awaiting execution.'}
                  </CardDescription>
                </div>
                <Button
                  onClick={() => handleTabChange('permissions_duties')}
                  variant="outline"
                  size="sm"
                  className="text-xs rounded-xl h-8 gap-1.5"
                >
                  <span>{isPunjabi ? 'ਸਾਰੀਆਂ ਡਿਊਟੀਆਂ ਵੇਖੋ' : 'View Duty Matrix'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 space-y-4">
              {activeDuties.length === 0 && workflowRequests.length === 0 ? (
                <div className="text-center py-10 space-y-3">
                  <div className="p-3 bg-slate-100 dark:bg-slate-800 rounded-full w-12 h-12 mx-auto flex items-center justify-center text-slate-400">
                    <CheckCircle2 className="w-6 h-6 text-emerald-500" />
                  </div>
                  <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                    {isPunjabi ? 'ਸਾਰੇ ਆਦੇਸ਼ ਅਤੇ ਡਿਊਟੀਆਂ ਮੁਕੰਮਲ ਹਨ' : 'All Directives & Duty Orders Up to Date'}
                  </h4>
                  <p className="text-xs text-muted-foreground max-w-md mx-auto">
                    {isPunjabi
                      ? 'ਕੋਈ ਬਕਾਇਆ ਡਿਊਟੀ ਜਾਂ ਅਧਿਕਾਰਤ ਪਰਮਿਸ਼ਨ ਆਦੇਸ਼ ਨਹੀਂ ਹੈ।'
                      : 'Zero pending duty rosters or overdue institutional permission orders at this branch.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {/* Top 6 Active Duties */}
                  {activeDuties.slice(0, 6).map((item) => (
                    <Card
                      key={item.id}
                      className="border border-slate-200 dark:border-slate-800 hover:border-amber-400/60 shadow-sm transition-all"
                    >
                      <CardHeader className="p-4 pb-2">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="outline" className="font-mono text-[10px] font-bold">
                            {item.dispatchNo}
                          </Badge>
                          <Badge
                            className={cn(
                              'text-[10px] font-black',
                              item.dutyStatus === 'Completed'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : item.dutyStatus === 'In Progress'
                                ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                                : item.dutyStatus === 'Returned'
                                ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            )}
                          >
                            {item.dutyStatus || 'Pending'}
                          </Badge>
                        </div>
                        <CardTitle className="text-xs font-bold line-clamp-1 pt-1.5 text-slate-900 dark:text-slate-100">
                          {item.subject}
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="p-4 pt-0 space-y-2 text-[11px] text-muted-foreground">
                        <div className="flex items-center justify-between">
                          <span>{isPunjabi ? 'ਵਿਭਾਗ:' : 'Dept:'} {item.dutyDepartment || item.hoDepartment || 'General'}</span>
                          <span>{item.category}</span>
                        </div>
                        {(item.dutyAssignedStaff || item.assignedOfficerName) && (
                          <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                            <UserCheck className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                            <span className="truncate">{(item.dutyAssignedStaff || [item.assignedOfficerName]).join(', ')}</span>
                          </div>
                        )}
                        {(item.dutyDueDate || item.dueDate) && (
                          <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-semibold">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            <span>Due: {item.dutyDueDate || item.dueDate}</span>
                          </div>
                        )}
                      </CardContent>
                      <CardFooter className="p-3 pt-0 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                        <Button
                          onClick={() => {
                            setSelectedDutyDispatch(item);
                            setHoDutyDialogOpen(true);
                          }}
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs font-bold text-amber-700 hover:text-amber-800 dark:text-amber-400 px-2"
                        >
                          {isPunjabi ? 'ਕਾਰਵਾਈ ਕਰੋ' : 'Action Duty'}
                        </Button>
                        <Button
                          onClick={() => {
                            setSelectedPrintDispatch(item);
                            setPrintSlipOpen(true);
                          }}
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 px-2 gap-1"
                        >
                          <Printer className="w-3 h-3" />
                          <span>Slip</span>
                        </Button>
                      </CardFooter>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Institutional Unified Communication Timeline */}
          <UnifiedCommunicationTimeline
            items={unifiedTimelineItems}
            searchQuery={timelineSearch}
            onSearchChange={setTimelineSearch}
            filterType={timelineFilterType}
            onFilterTypeChange={setTimelineFilterType}
            onComposeClick={() => setComposeEmailModalOpen(true)}
            onDispatchClick={() => setCreateDispatchOpen(true)}
            onOpenItem={(item) => {
              if (item.type === 'duty') {
                setSelectedDutyDispatch(item.raw);
                setHoDutyDialogOpen(true);
              } else if (item.type === 'dispatch' || item.type === 'dak') {
                handleTabChange('email_attachments');
              } else if (item.type === 'email') {
                handleTabChange('email_attachments');
              } else if (item.type === 'grievance') {
                handleTabChange('feedback');
              }
            }}
          />

          {/* Core Channels Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

            {/* Quick Action Channel: Feedback & Grievances */}
            <Card className="border-slate-200 dark:border-slate-800 shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-sky-600" />
                  {isPunjabi ? 'ਫੀਡਬੈਕ ਅਤੇ ਸ਼ਿਕਾਇਤ ਨਿਵਾਰਨ' : 'Feedback & Grievances'}
                </CardTitle>
                <CardDescription className="text-xs">
                  Confidential staff & parent ticketing with resolution logs.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="p-3 bg-sky-50/50 dark:bg-sky-950/20 rounded-xl border border-sky-100 dark:border-sky-900/40 text-xs text-sky-900 dark:text-sky-300">
                  Secure anonymous submission channel with full executive tracking.
                </div>
                <Button
                  onClick={() => handleTabChange('feedback')}
                  className="w-full bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs h-9 rounded-xl"
                >
                  Open Grievance Desk
                </Button>
              </CardContent>
            </Card>

            {/* Quick Action Channel: Surveys */}
            <Card className="border-slate-200 dark:border-slate-800 shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-purple-600" />
                  {isPunjabi ? 'ਸਰਵੇਖਣ ਅਤੇ ਰਿਪੋਰਟਿੰਗ' : 'Institutional Surveys'}
                </CardTitle>
                <CardDescription className="text-xs">
                  Annual infrastructure census, inspection forms & questionnaires.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="p-3 bg-purple-50/50 dark:bg-purple-950/20 rounded-xl border border-purple-100 dark:border-purple-900/40 text-xs text-purple-900 dark:text-purple-300">
                  Collect structured data across classrooms, labs, and staff welfare.
                </div>
                <Button
                  onClick={() => handleTabChange('surveys')}
                  className="w-full bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs h-9 rounded-xl"
                >
                  Manage Surveys & Forms
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 3: FEEDBACK & GRIEVANCES */}
      {activeTab === 'feedback' && (
        <Card className="border-slate-200 dark:border-slate-800 shadow-sm">
          <CardContent className="p-4 sm:p-6">
            <FeedbackGrievanceClient />
          </CardContent>
        </Card>
      )}

      {/* TAB 4: SURVEYS & FORMS */}
      {activeTab === 'surveys' && (
        <Card className="border-slate-200 dark:border-slate-800 shadow-sm">
          <CardContent className="p-4 sm:p-6">
            <SurveysClient />
          </CardContent>
        </Card>
      )}

      {/* TAB 5: PERMISSIONS & DUTY ORDERS MATRIX (USER'S EXPLICIT FOCUS) */}
      {activeTab === 'permissions_duties' && (
        <div className="space-y-6">
          {/* Permission & Duty Command Card */}
          <Card className="border-slate-200 dark:border-slate-800 shadow-sm">
            <CardHeader className="pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <CardTitle className="text-base font-bold flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-amber-500" />
                    {isPunjabi ? 'ਅਧਿਕਾਰਤ ਪਰਮਿਸ਼ਨ ਆਦੇਸ਼ ਅਤੇ ਸਟਾਫ਼ ਡਿਊਟੀਆਂ' : 'Official Permission Orders & Staff Duties'}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {isPunjabi
                      ? 'ਨਵੇਂ ਪਰਮਿਸ਼ਨ ਆਦੇਸ਼, ਦਫ਼ਤਰੀ ਹੁਕਮ, ਪ੍ਰੀਖਿਆ ਨਿਗਰਾਨੀ, ਕੈਂਪਸ ਸੁਰੱਖਿਆ ਅਤੇ ਵਿਸ਼ੇਸ਼ ਸੇਵਾ ਡਿਊਟੀਆਂ ਦਾ ਮੁਕੰਮਲ ਰਜਿਸਟਰ।'
                      : 'Comprehensive register for statutory permission orders, examination invigilation, campus security duty, event seva, and administrative directives with proof submission.'}
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    onClick={() => setCreateDispatchOpen(true)}
                    size="sm"
                    className="bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs h-9 px-3.5 rounded-xl gap-2 shadow-sm"
                  >
                    <PlusCircle className="w-4 h-4" />
                    {isPunjabi ? 'ਨਵਾਂ ਆਦੇਸ਼ ਜਾਰੀ ਕਰੋ' : 'Issue New Duty Order'}
                  </Button>
                </div>
              </div>

              {/* Filter Controls Bar */}
              <div className="pt-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <Input
                      value={dutySearch}
                      onChange={(e) => setDutySearch(e.target.value)}
                      placeholder={isPunjabi ? 'ਆਦੇਸ਼ ਨੰਬਰ, ਵਿਸ਼ਾ ਜਾਂ ਸਟਾਫ਼...' : 'Search order #, subject, staff...'}
                      className="pl-8 text-xs h-9 rounded-xl border-slate-200 dark:border-slate-700"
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

                  <Select value={dutyCategoryFilter} onValueChange={setDutyCategoryFilter}>
                    <SelectTrigger className="w-[160px] text-xs h-9 rounded-xl">
                      <SelectValue placeholder="Category" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All Categories</SelectItem>
                      <SelectItem value="Administrative Directive">Administrative</SelectItem>
                      <SelectItem value="Academic & Faculty">Academic & Exams</SelectItem>
                      <SelectItem value="Routine Office Order">Routine Office Order</SelectItem>
                      <SelectItem value="Financial / Audit">Financial / Audit</SelectItem>
                      <SelectItem value="Circular / Memo">Circular / Memo</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Scope Filter Pills */}
                <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                  <button
                    onClick={() => setDutyScopeFilter('ALL')}
                    className={cn(
                      'px-2.5 py-1 text-xs font-bold rounded-lg transition-all',
                      dutyScopeFilter === 'ALL'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-500 hover:text-slate-900'
                    )}
                  >
                    {isPunjabi ? 'ਸਾਰੇ ਆਦੇਸ਼' : 'All Directives'}
                  </button>
                  <button
                    onClick={() => setDutyScopeFilter('MY_DUTIES')}
                    className={cn(
                      'px-2.5 py-1 text-xs font-bold rounded-lg transition-all',
                      dutyScopeFilter === 'MY_DUTIES'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-500 hover:text-slate-900'
                    )}
                  >
                    {isPunjabi ? 'ਮੇਰੀਆਂ ਡਿਊਟੀਆਂ' : 'My Duties'}
                  </button>
                  <button
                    onClick={() => setDutyScopeFilter('PENDING')}
                    className={cn(
                      'px-2.5 py-1 text-xs font-bold rounded-lg transition-all',
                      dutyScopeFilter === 'PENDING'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-500 hover:text-slate-900'
                    )}
                  >
                    {isPunjabi ? 'ਬਕਾਇਆ' : 'Pending Only'}
                  </button>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              {filteredDuties.length === 0 ? (
                <div className="text-center py-12 space-y-3">
                  <div className="p-3 bg-slate-100 dark:bg-slate-800 rounded-full w-12 h-12 mx-auto flex items-center justify-center text-slate-400">
                    <ClipboardCheck className="w-6 h-6" />
                  </div>
                  <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                    {isPunjabi ? 'ਕੋਈ ਆਦੇਸ਼ ਜਾਂ ਡਿਊਟੀ ਨਹੀਂ ਮਿਲੀ' : 'No Duty Orders Found'}
                  </h4>
                  <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                    {isPunjabi
                      ? 'ਤੁਹਾਡੇ ਚੁਣੇ ਹੋਏ ਫਿਲਟਰ ਅਨੁਸਾਰ ਕੋਈ ਰਿਕਾਰਡ ਨਹੀਂ ਹੈ।'
                      : 'No permission orders or staff duties match your active filter criteria.'}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table className="w-full text-xs">
                    <TableHeader className="bg-slate-50 dark:bg-slate-900/50">
                      <TableRow>
                        <TableHead className="w-32">{isPunjabi ? 'ਆਦੇਸ਼ / ਡਿਸਪੈਚ ਨੰ.' : 'Order / Dispatch #'}</TableHead>
                        <TableHead>{isPunjabi ? 'ਵਿਸ਼ਾ ਅਤੇ ਵੇਰਵਾ' : 'Subject & Directives'}</TableHead>
                        <TableHead className="w-40">{isPunjabi ? 'ਸ਼੍ਰੇਣੀ / ਵਿਭਾਗ' : 'Category / Dept'}</TableHead>
                        <TableHead className="w-48">{isPunjabi ? 'ਅਲਾਟ ਸਟਾਫ਼' : 'Assigned Staff'}</TableHead>
                        <TableHead className="w-28 text-center">{isPunjabi ? 'ਮਿਆਦ / ਮਿਤੀ' : 'Due Date'}</TableHead>
                        <TableHead className="w-28 text-center">{isPunjabi ? 'ਸਥਿਤੀ' : 'Status'}</TableHead>
                        <TableHead className="w-32 text-right">{isPunjabi ? 'ਕਾਰਵਾਈ' : 'Actions'}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredDuties.map((item) => (
                        <TableRow key={item.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-900/30 transition-colors">
                          <TableCell className="font-mono font-bold text-slate-900 dark:text-slate-100">
                            {item.dispatchNo}
                          </TableCell>
                          <TableCell className="space-y-1">
                            <p className="font-bold text-slate-900 dark:text-slate-100">
                              {item.subject}
                            </p>
                            <p className="text-[11px] text-muted-foreground line-clamp-1">
                              To: {item.recipient}
                            </p>
                          </TableCell>
                          <TableCell className="space-y-0.5">
                            <Badge variant="outline" className="text-[10px] font-semibold">
                              {item.category}
                            </Badge>
                            <p className="text-[10px] text-muted-foreground">
                              {item.dutyDepartment || item.hoDepartment || 'General'}
                            </p>
                          </TableCell>
                          <TableCell>
                            {(item.dutyAssignedStaff || item.assignedOfficerName) ? (
                              <div className="space-y-0.5">
                                {(item.dutyAssignedStaff || [item.assignedOfficerName as string]).map((staff: string, idx: number) => (
                                  <div key={idx} className="flex items-center gap-1 text-[11px] text-slate-700 dark:text-slate-300">
                                    <UserCheck className="w-3 h-3 text-indigo-500 shrink-0" />
                                    <span className="truncate">{staff}</span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <span className="text-slate-400 italic">Unassigned</span>
                            )}
                          </TableCell>
                          <TableCell className="text-center font-mono">
                            {(item.dutyDueDate || item.dueDate) ? (
                              <span className="font-semibold text-slate-700 dark:text-slate-300">
                                {item.dutyDueDate || item.dueDate}
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </TableCell>
                          <TableCell className="text-center">
                            <Badge
                              className={cn(
                                'text-[10px] font-bold px-2 py-0.5',
                                item.dutyStatus === 'Completed'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : item.dutyStatus === 'In Progress'
                                  ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                                  : item.dutyStatus === 'Returned'
                                  ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                              )}
                            >
                              {item.dutyStatus || 'Pending'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right space-x-1">
                            <Button
                              onClick={() => {
                                setSelectedDutyDispatch(item);
                                setHoDutyDialogOpen(true);
                              }}
                              variant="outline"
                              size="sm"
                              className="h-7 text-xs font-bold text-amber-700 hover:text-amber-800 dark:text-amber-400 px-2 rounded-lg"
                            >
                              Action
                            </Button>
                            <Button
                              onClick={() => {
                                setSelectedPrintDispatch(item);
                                setPrintSlipOpen(true);
                              }}
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 rounded-lg"
                              title="Print Official Slip"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB: BROADCAST MESSAGING */}
      {activeTab === 'messages' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4">
            <div>
              <h2 className="text-sm font-black">SMS, Email & WhatsApp Broadcasts</h2>
              <p className="text-xs text-muted-foreground">Compose institutional messages, manage templates and monitor the delivery queue.</p>
            </div>
            <Badge variant="outline">Branch communication</Badge>
          </div>
          <MessagingHub />
        </div>
      )}

      {/* TAB 3: IN-APP EMAIL ATTACHMENT MANAGER & DIRECT DRIVE ARCHIVAL */}
      {activeTab === 'email_attachments' && (
        <div className="space-y-4">
          {/* ZERO-COST GOOGLE DRIVE STORAGE PROTOCOL CARD */}
          <Card className="rounded-3xl border-indigo-200 dark:border-indigo-900 bg-gradient-to-r from-sky-50 via-indigo-50/40 to-white dark:from-slate-900 dark:to-slate-800 p-5 shadow-sm space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-indigo-600 text-white rounded-2xl shadow-md shrink-0">
                  <HardDrive className="h-6 w-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-black uppercase text-slate-900 dark:text-white tracking-tight">
                      Zero-Cost Google Drive Storage Setup
                    </h3>
                    <Badge className="bg-emerald-600 text-white text-[9px] font-black uppercase">
                      Saves Server Database Costs
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl mt-0.5 leading-relaxed">
                    Branches, staff members, and students can use their own Google Drive / Gmail accounts. Heavy file attachments, circulars, fee proofs, and academic documents save directly to your own Google Drive — saving rupees in cloud database server storage while keeping files permanently accessible.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  onClick={() => router.push('/dashboard/google-drive')}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs h-9 px-4 rounded-xl shadow-sm gap-1.5"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open Drive Storage
                </Button>
                <Button
                  onClick={() => setAuthorizeGmailOpen(true)}
                  variant="outline"
                  className="border-indigo-300 text-indigo-700 hover:bg-indigo-50 dark:border-indigo-700 dark:text-indigo-300 font-bold text-xs h-9 px-3.5 rounded-xl gap-1.5"
                >
                  <CloudUpload className="h-3.5 w-3.5" />
                  Connect Google ID
                </Button>
              </div>
            </div>
          </Card>

          <EmailAttachmentDesk
            onComposeClick={() => setComposeEmailModalOpen(true)}
          />
        </div>
      )}

      {/* Gmail settings, mail, banking and Dak share one slide. */}
      {activeTab === 'email_integration' && (
        <EmailIntegrationSlide initialSection={tabParam === 'gmail_inbox' ? 'inbox' : emailInitialSection} openComposeOnMount={openComposeOnMount} onComposeRequestHandled={clearComposeRequest} />
      )}

      {/* TAB: INWARD DAK WITH ATTACHMENTS & REGISTER */}
      {activeTab === 'inward_dak' && (
        <div className="space-y-4">
          <GmailDakIntelligenceDesk initialDirection="INWARD" lockDirection={false} />
        </div>
      )}

      {/* TAB: OUTWARD DAK WITH ATTACHMENTS & REGISTER */}
      {activeTab === 'outward_dak' && (
        <div className="space-y-4">
          <GmailDakIntelligenceDesk initialDirection="OUTWARD" lockDirection={false} />
        </div>
      )}

      {/* TAB 8: COMMUNICATION & DISPATCH REPORTS */}
      {activeTab === 'reports' && (
        <CommunicationReportsHub
          dispatchLetters={dispatchLetters || []}
          receiptLetters={receiptLetters || []}
          duties={activeDuties}
        />
      )}

      {/* TAB 9: CATEGORIZED ARCHIVED EMAILS */}
      {activeTab === 'archived_emails' && (
        <ArchivedEmailsHub
          onComposeClick={() => setComposeEmailModalOpen(true)}
        />
      )}

      {/* 5. MODALS & DIALOGS */}
      {/* 1. Outward Dispatch Dialog */}
      <CreateOutwardDispatchDialog
        open={createDispatchOpen}
        onOpenChange={setCreateDispatchOpen}
      />

      {/* 2. Standardized Institutional Compose Email Dialog */}
      <ComposeEmailDialog
        open={composeEmailModalOpen}
        onOpenChange={setComposeEmailModalOpen}
      />

      {/* 2. Head Office Duty Action Dialog */}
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

      {/* 3. Printable Slip Dialog */}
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

      {/* 4. Google Drive & Gmail Authorization Dialog */}
      <AuthorizeGmailDialog
        open={authorizeGmailOpen}
        onOpenChange={setAuthorizeGmailOpen}
      />
    </div>
  );
}
