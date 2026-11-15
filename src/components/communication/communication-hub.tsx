'use client';

import React, { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Mail,
  ArrowDownLeft,
  ArrowUpRight,
  BookOpenCheck,
  ClipboardList,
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
  Globe,
  HardDrive,
  Calendar,
  Cloud,
} from 'lucide-react';
import { GmailConnectionCentre } from '@/components/gmail/gmail-connection-centre';

// ============================================================================
// Types
// ============================================================================

type TabKey =
  | 'dashboard'
  | 'google_integrations'
  | 'inward_mail'
  | 'inward_register'
  | 'outward_mail'
  | 'outward_register'
  | 'permissions_duties'
  | 'surveys'
  | 'feedback'
  | 'sms_broadcast';

type ChannelType = 'All' | 'Gmail' | 'Physical DAK' | 'WhatsApp';
type StatusFilter = 'All' | 'Pending' | 'Actioned' | 'Dispatched';
type TicketStatus = 'New' | 'In Review' | 'Resolved';

interface MailItem {
  id: string;
  direction: 'Inward' | 'Outward';
  subject: string;
  partyName: string;
  partyEmail: string;
  snippet: string;
  timestamp: string;
  unread?: boolean;
  hasAttachment: boolean;
  attachmentName?: string;
  registerRef?: string;
  driveFolder?: string;
}

interface RegisterEntry {
  id: string;
  regNo: string;
  direction: 'Inward' | 'Outward';
  channel: 'Gmail' | 'Physical DAK' | 'WhatsApp';
  date: string;
  party: string;
  subject: string;
  department: string;
  status: 'Pending' | 'Actioned' | 'Dispatched';
  driveSynced?: boolean;
}

interface PermissionOrDuty {
  id: string;
  kind: 'Permission' | 'Duty';
  refNo: string;
  title: string;
  department: string;
  dueDate: string;
  status: 'Pending' | 'Approved' | 'Completed';
}

interface SurveyItem {
  id: string;
  title: string;
  audience: string;
  responded: number;
  totalTarget: number;
  dueDate: string;
  status: 'Active' | 'Closing Soon' | 'Completed';
}

interface FeedbackTicket {
  id: string;
  refNo: string;
  title: string;
  category: 'Infrastructure' | 'Payroll' | 'Transport' | 'Academic' | 'Confidential';
  submittedBy: string;
  status: TicketStatus;
  slaDue: string;
}

interface AutomationRule {
  id: string;
  name: string;
  channels: string;
  trigger: string;
  enabled: boolean;
}

interface BroadcastLog {
  id: string;
  campaign: string;
  channel: 'SMS' | 'WhatsApp' | 'Email';
  recipients: number;
  delivered: number;
  failed: number;
  sentAt: string;
}

// ============================================================================
// Seed Data
// ============================================================================

const DRIVE_FOLDERS = [
  '/SGPC_Ledger/Nabha/Inward_2026',
  '/SGPC_Ledger/Nabha/Outward_2026',
  '/SGPC_Ledger/Nabha/Audit_Circulars',
  '/SGPC_Ledger/Nabha/Accounts_Bills',
];

const INITIAL_MAILS: MailItem[] = [
  {
    id: 'm-in-1',
    direction: 'Inward',
    subject: 'Circular: Q3 Parwanit Budget Head Reconciliation & Audit',
    partyName: 'Directorate of Education, SGPC',
    partyEmail: 'education@sgpc.net',
    snippet: 'Submit Q3 budget head utilization statements and BRS summaries before Nov 20...',
    timestamp: '10:42 AM',
    unread: true,
    hasAttachment: true,
    attachmentName: 'SGPC_Q3_Circular_79127.pdf',
    registerRef: 'SGPC/BAS/INW/2026/10275',
  },
  {
    id: 'm-in-2',
    direction: 'Inward',
    subject: 'Re: Science Lab Equipment Quotation Approval — Nabha',
    partyName: 'IA Sardar Beant Singh Ji',
    partyEmail: 'beant.singh.ia@sgpc.net',
    snippet: 'Reviewed the three vendor quotations. Proceed with the lowest compliant vendor...',
    timestamp: 'Yesterday',
    unread: true,
    hasAttachment: false,
  },
  {
    id: 'm-out-1',
    direction: 'Outward',
    subject: 'Monthly Staff Duty Roster & Attendance Pack (Nov 2026)',
    partyName: 'Secretary Education / Head Office, SGPC',
    partyEmail: 'education@sgpc.net',
    snippet: 'Attached the verified staff duty roster and biometric attendance summary...',
    timestamp: 'Nov 14',
    hasAttachment: true,
    attachmentName: 'Nabha_Duty_Roster_Nov2026.pdf',
    registerRef: 'SGPC/BAS/OUT/2026/54523',
    driveFolder: '/SGPC_Ledger/Nabha/Outward_2026',
  },
  {
    id: 'm-out-2',
    direction: 'Outward',
    subject: 'October 2026 EPF/ESI Challan & BRS Reconciliation',
    partyName: 'IA Sardar Beant Singh Ji',
    partyEmail: 'beant.singh.ia@sgpc.net',
    snippet: 'Sharing October 2026 EPF/ESI challans and Axis Bank BRS statement...',
    timestamp: 'Nov 12',
    hasAttachment: true,
    attachmentName: 'EPF_BRS_Oct2026.pdf',
  },
];

const INITIAL_REGISTER: RegisterEntry[] = [
  {
    id: 'reg-1',
    regNo: 'SGPC/BAS/INW/2026/10275',
    direction: 'Inward',
    channel: 'Gmail',
    date: '2026-11-15',
    party: 'Directorate of Education, SGPC',
    subject: 'Letter No. 79127 — Q3 Audit & Budget Head Compliance',
    department: 'Accounts & Audit',
    status: 'Pending',
    driveSynced: false,
  },
  {
    id: 'reg-2',
    regNo: 'SGPC/BAS/INW/2026/10271',
    direction: 'Inward',
    channel: 'Physical DAK',
    date: '2026-11-13',
    party: 'District Education Office, Patiala',
    subject: 'UDISE+ Student Master Verification Notice',
    department: 'Academic & Records',
    status: 'Actioned',
    driveSynced: true,
  },
  {
    id: 'reg-3',
    regNo: 'SGPC/BAS/OUT/2026/54523',
    direction: 'Outward',
    channel: 'Gmail',
    date: '2026-11-14',
    party: 'Secretary Education / Head Office, SGPC',
    subject: 'Monthly Staff Duty Roster & Attendance Pack',
    department: 'General Administration',
    status: 'Dispatched',
    driveSynced: true,
  },
  {
    id: 'reg-4',
    regNo: 'SGPC/BAS/OUT/2026/54519',
    direction: 'Outward',
    channel: 'Physical DAK',
    date: '2026-11-12',
    party: 'Directorate of Education, Bahadurgarh',
    subject: 'Transport Compliance & Bus Fitness Certificates',
    department: 'Transport',
    status: 'Dispatched',
    driveSynced: false,
  },
];

const INITIAL_PERMISSIONS_DUTIES: PermissionOrDuty[] = [
  {
    id: 'pd-1',
    kind: 'Duty',
    refNo: 'SGPC/BAS/DUTY/2026/10275',
    title: 'Q3 Accounts & Audit Verification Pack',
    department: 'Accounts & Audit',
    dueDate: '2026-11-15',
    status: 'Pending',
  },
  {
    id: 'pd-2',
    kind: 'Duty',
    refNo: 'SGPC/BAS/DUTY/2026/53321',
    title: 'Letter No. 79127 — Directorate Compliance Reply',
    department: 'General Administration',
    dueDate: '2026-11-15',
    status: 'Pending',
  },
  {
    id: 'pd-3',
    kind: 'Permission',
    refNo: 'SGPC/BAS/PERM/2026/0089',
    title: 'Science Lab Equipment Purchase Sanction',
    department: 'Purchase & Stores',
    dueDate: '2026-11-18',
    status: 'Pending',
  },
];

const INITIAL_SURVEYS: SurveyItem[] = [
  {
    id: 'sv-1',
    title: 'Term-1 Parent Satisfaction & Transport Survey',
    audience: 'All Parents (Nabha)',
    responded: 312,
    totalTarget: 400,
    dueDate: '2026-11-20',
    status: 'Active',
  },
  {
    id: 'sv-2',
    title: 'Staff ERP & OCR Workflow Feedback',
    audience: 'Teaching & Office Staff',
    responded: 38,
    totalTarget: 42,
    dueDate: '2026-11-17',
    status: 'Closing Soon',
  },
  {
    id: 'sv-3',
    title: 'Annual Lab & Library Compliance Audit',
    audience: 'Department Heads',
    responded: 12,
    totalTarget: 12,
    dueDate: '2026-11-10',
    status: 'Completed',
  },
];

const INITIAL_FEEDBACK: FeedbackTicket[] = [
  {
    id: 'fb-1',
    refNo: 'FB-2026-041',
    title: 'Biometric attendance sync delay on morning shift',
    category: 'Payroll',
    submittedBy: 'Staff (Confidential)',
    status: 'New',
    slaDue: '2026-11-16',
  },
  {
    id: 'fb-2',
    refNo: 'FB-2026-039',
    title: 'Winter uniform & bus timing suggestion for primary wing',
    category: 'Transport',
    submittedBy: 'Parent Representative',
    status: 'In Review',
    slaDue: '2026-11-18',
  },
  {
    id: 'fb-3',
    refNo: 'FB-2026-035',
    title: 'Smart classroom projector lamp replacement (Room 12)',
    category: 'Infrastructure',
    submittedBy: 'Ms. Sharanjeet Kaur',
    status: 'Resolved',
    slaDue: '2026-11-14',
  },
];

const INITIAL_AUTOMATIONS: AutomationRule[] = [
  {
    id: 'au-1',
    name: 'Fee Due & Receipt Confirmation',
    channels: 'SMS + WhatsApp + Email',
    trigger: 'On Fee Hub Payment / Due -3 Days',
    enabled: true,
  },
  {
    id: 'au-2',
    name: 'Morning Biometric Absentee Alert',
    channels: 'SMS + WhatsApp',
    trigger: 'Daily 09:30 AM IST',
    enabled: true,
  },
  {
    id: 'au-3',
    name: 'Survey & PTM Reminder Dispatch',
    channels: 'WhatsApp + Gmail',
    trigger: '48h before Survey Deadline',
    enabled: true,
  },
  {
    id: 'au-4',
    name: 'SGPC Head Office Circular Sync',
    channels: 'Gmail → Google Drive',
    trigger: 'Auto-archive matching @sgpc.net',
    enabled: true,
  },
];

const INITIAL_BROADCASTS: BroadcastLog[] = [
  {
    id: 'bc-1',
    campaign: 'Term-1 Parent Survey Link & Reminder',
    channel: 'WhatsApp',
    recipients: 400,
    delivered: 389,
    failed: 11,
    sentAt: '2026-11-15 09:30 AM',
  },
  {
    id: 'bc-2',
    campaign: 'November Fee Due Date Alert (DLT Verified)',
    channel: 'SMS',
    recipients: 620,
    delivered: 612,
    failed: 8,
    sentAt: '2026-11-14 04:15 PM',
  },
  {
    id: 'bc-3',
    campaign: 'Q3 Budget Head Circular Dispatch',
    channel: 'Email',
    recipients: 48,
    delivered: 48,
    failed: 0,
    sentAt: '2026-11-13 11:00 AM',
  },
];

// ============================================================================
// Component
// ============================================================================

interface CommunicationHubProps {
  defaultInitialTab?: TabKey | string;
}

export function CommunicationHub({ defaultInitialTab = 'dashboard' }: CommunicationHubProps = {}) {
  const [activeTab, setActiveTab] = useState<TabKey>(() => {
    const validTabs: TabKey[] = [
      'dashboard',
      'google_integrations',
      'inward_mail',
      'inward_register',
      'outward_mail',
      'outward_register',
      'permissions_duties',
      'surveys',
      'feedback',
      'sms_broadcast',
    ];
    return validTabs.includes(defaultInitialTab as TabKey)
      ? (defaultInitialTab as TabKey)
      : 'dashboard';
  });

  // Mail + Drive
  const [mails, setMails] = useState<MailItem[]>(INITIAL_MAILS);
  const [mailSearch, setMailSearch] = useState('');
  const [driveTargetFolder, setDriveTargetFolder] = useState<string>(DRIVE_FOLDERS[0]);

  // Register + Filters
  const [register, setRegister] = useState<RegisterEntry[]>(INITIAL_REGISTER);
  const [regSearch, setRegSearch] = useState('');
  const [regChannel, setRegChannel] = useState<ChannelType>('All');
  const [regDept, setRegDept] = useState('All');
  const [regStatus, setRegStatus] = useState<StatusFilter>('All');
  const [regFrom, setRegFrom] = useState('');
  const [regTo, setRegTo] = useState('');

  // Modules
  const [permDuties, setPermDuties] = useState<PermissionOrDuty[]>(INITIAL_PERMISSIONS_DUTIES);
  const [pdFilter, setPdFilter] = useState<'All' | 'Permission' | 'Duty'>('All');
  const [surveys] = useState<SurveyItem[]>(INITIAL_SURVEYS);
  const [tickets, setTickets] = useState<FeedbackTicket[]>(INITIAL_FEEDBACK);
  const [feedbackFilter, setFeedbackFilter] = useState<'All' | TicketStatus>('All');
  const [automations, setAutomations] = useState<AutomationRule[]>(INITIAL_AUTOMATIONS);
  const [broadcasts, setBroadcasts] = useState<BroadcastLog[]>(INITIAL_BROADCASTS);

  // Modals & Toast
  const [composeOpen, setComposeOpen] = useState(false);
  const [newRegOpen, setNewRegOpen] = useState(false);
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  // Metrics
  const inwardMailCount = useMemo(
    () => mails.filter((m) => m.direction === 'Inward').length,
    [mails]
  );
  const outwardMailCount = useMemo(
    () => mails.filter((m) => m.direction === 'Outward').length,
    [mails]
  );
  const driveSyncedCount = useMemo(
    () => mails.filter((m) => Boolean(m.driveFolder)).length,
    [mails]
  );
  const inwardRegCount = useMemo(
    () => register.filter((r) => r.direction === 'Inward').length,
    [register]
  );
  const outwardRegCount = useMemo(
    () => register.filter((r) => r.direction === 'Outward').length,
    [register]
  );
  const pendingPDCount = useMemo(
    () => permDuties.filter((x) => x.status === 'Pending').length,
    [permDuties]
  );
  const activeSurveysCount = useMemo(
    () => surveys.filter((s) => s.status !== 'Completed').length,
    [surveys]
  );
  const avgSurveyPct = useMemo(() => {
    const responded = surveys.reduce((a, b) => a + b.responded, 0);
    const total = surveys.reduce((a, b) => a + b.totalTarget, 0);
    return total > 0 ? Math.round((responded / total) * 100) : 0;
  }, [surveys]);
  const openFeedbackCount = useMemo(
    () => tickets.filter((t) => t.status !== 'Resolved').length,
    [tickets]
  );
  const totalDelivered = useMemo(
    () => broadcasts.reduce((a, b) => a + b.delivered, 0),
    [broadcasts]
  );

  const departments = useMemo(
    () => ['All', ...Array.from(new Set(register.map((r) => r.department)))],
    [register]
  );

  // Actions
  const handleMoveMailToDrive = (mail: MailItem) => {
    const target =
      driveTargetFolder || (mail.direction === 'Inward' ? DRIVE_FOLDERS[0] : DRIVE_FOLDERS[1]);
    setMails((prev) =>
      prev.map((m) => (m.id === mail.id ? { ...m, driveFolder: target } : m))
    );
    notify(`Moved "${mail.subject.slice(0, 28)}..." to Google Drive (${target})`);
  };

  const handleMoveAllTabMailsToDrive = (dir: 'Inward' | 'Outward') => {
    const target =
      driveTargetFolder || (dir === 'Inward' ? DRIVE_FOLDERS[0] : DRIVE_FOLDERS[1]);
    setMails((prev) =>
      prev.map((m) => (m.direction === dir ? { ...m, driveFolder: target } : m))
    );
    notify(`Moved all ${dir} Gmail threads to Google Drive (${target})`);
  };

  const handleLogMailToRegister = (mail: MailItem) => {
    if (mail.registerRef) return;
    const prefix = mail.direction === 'Inward' ? 'INW' : 'OUT';
    const regNo = `SGPC/BAS/${prefix}/2026/${Math.floor(10300 + Math.random() * 89000)}`;
    setRegister((prev) => [
      {
        id: `reg-${Date.now()}`,
        regNo,
        direction: mail.direction,
        channel: 'Gmail',
        date: '2026-11-15',
        party: mail.partyName,
        subject: mail.subject,
        department: 'General Administration',
        status: mail.direction === 'Inward' ? 'Pending' : 'Dispatched',
        driveSynced: Boolean(mail.driveFolder),
      },
      ...prev,
    ]);
    setMails((prev) => prev.map((m) => (m.id === mail.id ? { ...m, registerRef: regNo } : m)));
    notify(`Logged to ${mail.direction} Register (${regNo})`);
  };

  const renderGmailTab = (dir: 'Inward' | 'Outward') => {
    const isInward = dir === 'Inward';
    const filteredMails = mails.filter((m) => {
      if (m.direction !== dir) return false;
      if (!mailSearch.trim()) return true;
      const q = mailSearch.toLowerCase();
      return (
        m.subject.toLowerCase().includes(q) ||
        m.partyName.toLowerCase().includes(q) ||
        m.snippet.toLowerCase().includes(q)
      );
    });

    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {isInward ? 'Inward — Received Gmail (Inbox)' : 'Outward — Sent Gmail (Dispatched)'}
            </h2>
            <p className="text-xs text-slate-500">
              Move emails &amp; attachments to Google Drive storage or log directly to the {dir}{' '}
              Register.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={driveTargetFolder}
              onChange={(e) => setDriveTargetFolder(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700"
            >
              {DRIVE_FOLDERS.map((f) => (
                <option key={f} value={f}>
                  Drive: {f}
                </option>
              ))}
            </select>
            <button
              onClick={() => handleMoveAllTabMailsToDrive(dir)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              <HardDriveUpload className="h-4 w-4" />
              Move All to Google Drive
            </button>
            <button
              onClick={() => notify(`Synced ${dir} Gmail`)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Sync
            </button>
          </div>
        </div>

        <div className="relative max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={mailSearch}
            onChange={(e) => setMailSearch(e.target.value)}
            placeholder={`Search ${dir.toLowerCase()} Gmail threads...`}
            className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div className="divide-y divide-slate-100">
          {filteredMails.map((mail) => (
            <div
              key={mail.id}
              className="flex flex-col justify-between gap-3 py-3.5 lg:flex-row lg:items-center"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {mail.unread && <span className="h-2 w-2 rounded-full bg-blue-600" />}
                  <span className="font-semibold text-slate-900">{mail.partyName}</span>
                  <span className="text-slate-400">&lt;{mail.partyEmail}&gt;</span>
                  <span className="text-[11px] text-slate-400">• {mail.timestamp}</span>
                </div>
                <p className="text-sm font-medium text-slate-800">{mail.subject}</p>
                <p className="line-clamp-1 text-xs text-slate-500">{mail.snippet}</p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {mail.hasAttachment && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                      <Paperclip className="h-3 w-3" />
                      {mail.attachmentName}
                    </span>
                  )}
                  {mail.driveFolder && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                      <FolderCheck className="h-3 w-3" />
                      Drive: {mail.driveFolder}
                    </span>
                  )}
                  {mail.registerRef && (
                    <span className="rounded-md bg-indigo-100 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                      Reg: {mail.registerRef}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  onClick={() => handleMoveMailToDrive(mail)}
                  disabled={Boolean(mail.driveFolder)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    mail.driveFolder
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'border border-emerald-200 bg-emerald-50/60 text-emerald-800 hover:bg-emerald-100'
                  }`}
                >
                  <HardDriveUpload className="h-3.5 w-3.5" />
                  {mail.driveFolder ? 'In Google Drive' : 'Move to Drive'}
                </button>
                <button
                  onClick={() => handleLogMailToRegister(mail)}
                  disabled={Boolean(mail.registerRef)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    mail.registerRef
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  {mail.registerRef ? 'Registered ✓' : `Log to ${dir} Register`}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  };

  const renderRegisterTab = (dir: 'Inward' | 'Outward') => {
    const isInward = dir === 'Inward';
    const rows = register.filter((r) => {
      if (r.direction !== dir) return false;
      if (regChannel !== 'All' && r.channel !== regChannel) return false;
      if (regDept !== 'All' && r.department !== regDept) return false;
      if (regStatus !== 'All' && r.status !== regStatus) return false;
      if (regFrom && r.date < regFrom) return false;
      if (regTo && r.date > regTo) return false;
      if (regSearch.trim()) {
        const q = regSearch.toLowerCase();
        return (
          r.regNo.toLowerCase().includes(q) ||
          r.party.toLowerCase().includes(q) ||
          r.subject.toLowerCase().includes(q)
        );
      }
      return true;
    });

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
                Filterable {dir.toLowerCase()} ledger across Gmail, Physical DAK, and WhatsApp.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => notify(`Exported ${dir} Register`)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-4 w-4" />
              Export
            </button>
            <button
              onClick={() => setNewRegOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              <Plus className="h-4 w-4" />
              Add {dir} Entry
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={regSearch}
              onChange={(e) => setRegSearch(e.target.value)}
              placeholder="Search Register No, Party, Subject..."
              className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs"
            />
          </div>
          <select
            value={regChannel}
            onChange={(e) => setRegChannel(e.target.value as ChannelType)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium"
          >
            <option value="All">Channel: All</option>
            <option value="Gmail">Gmail</option>
            <option value="Physical DAK">Physical DAK</option>
            <option value="WhatsApp">WhatsApp</option>
          </select>
          <select
            value={regDept}
            onChange={(e) => setRegDept(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium"
          >
            {departments.map((d) => (
              <option key={d} value={d}>
                {d === 'All' ? 'Dept: All' : d}
              </option>
            ))}
          </select>
          <select
            value={regStatus}
            onChange={(e) => setRegStatus(e.target.value as StatusFilter)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium"
          >
            <option value="All">Status: All</option>
            <option value="Pending">Pending</option>
            <option value="Actioned">Actioned</option>
            <option value="Dispatched">Dispatched</option>
          </select>
          <div className="flex items-center gap-1.5">
            <input
              type="date"
              value={regFrom}
              onChange={(e) => setRegFrom(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px]"
            />
            <input
              type="date"
              value={regTo}
              onChange={(e) => setRegTo(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px]"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                <th className="py-2.5 pr-4">Register No.</th>
                <th className="py-2.5 pr-4">Date</th>
                <th className="py-2.5 pr-4">Party</th>
                <th className="py-2.5 pr-4">Subject</th>
                <th className="py-2.5 pr-4">Channel</th>
                <th className="py-2.5 pr-4">Google Drive</th>
                <th className="py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50">
                  <td className="py-2.5 pr-4 font-mono text-xs text-slate-600">{row.regNo}</td>
                  <td className="py-2.5 pr-4 text-xs text-slate-500">{row.date}</td>
                  <td className="py-2.5 pr-4 font-medium text-slate-800">{row.party}</td>
                  <td className="py-2.5 pr-4 text-slate-700">{row.subject}</td>
                  <td className="py-2.5 pr-4 text-xs text-slate-500">{row.channel}</td>
                  <td className="py-2.5 pr-4">
                    {row.driveSynced ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                        <FolderCheck className="h-3 w-3" />
                        Synced
                      </span>
                    ) : (
                      <button
                        onClick={() => {
                          setRegister((prev) =>
                            prev.map((x) => (x.id === row.id ? { ...x, driveSynced: true } : x))
                          );
                          notify(`Moved ${row.regNo} to Google Drive`);
                        }}
                        className="text-xs font-semibold text-blue-600 hover:underline"
                      >
                        Move to Drive
                      </button>
                    )}
                  </td>
                  <td className="py-2.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        row.status === 'Pending'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      {row.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  };

  return (
    <div className="min-h-screen bg-[#f4f6fb] text-slate-900">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      <div className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6">
        {/* ================================================================
            Main Heading: Communication Hub + Institutional Gateway Subtitle
           ================================================================ */}
        <header className="rounded-2xl bg-gradient-to-r from-[#090e24] via-[#111c44] to-[#0f172a] p-5 text-white shadow-md">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="rounded-md border border-amber-400/40 bg-amber-400/15 px-2.5 py-0.5 font-semibold tracking-wide text-amber-300">
                  SGPC INSTITUTIONAL DIRECTORATE
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-medium text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  SMS Gateway • Gmail • Google Drive Live
                </span>
                <span className="text-slate-300">
                  BABA AJAPAL SINGH KHALSA PUBLIC SCHOOL, NABHA
                </span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Communication Hub</h1>
              <p className="text-xs text-slate-300 sm:text-sm">
                Institutional Communications &amp; SMS Gateway • Multi-Channel Automation • SMS,
                Email &amp; Broadcast Management
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setComposeOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
              >
                <Mail className="h-4 w-4" />
                Compose Gmail
              </button>
              <button
                onClick={() => setBroadcastOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                <Radio className="h-4 w-4" />
                New Broadcast
              </button>
              <button
                onClick={() => setNewRegOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/15 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-400/25"
              >
                <Plus className="h-4 w-4" />
                Log Register
              </button>
            </div>
          </div>
        </header>

        {/* ================================================================
            Navigation Tabs (Dashboard + 4 Inward/Outward Tabs + Permissions,
            Surveys, Feedback, SMS & Broadcasts)
           ================================================================ */}
        <nav className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
          {(
            [
              { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
              { key: 'google_integrations', label: 'Google Integrations & Drive', icon: Globe },
              { key: 'inward_mail', label: 'Inward (Mail)', icon: Mail, count: inwardMailCount },
              {
                key: 'inward_register',
                label: 'Inward Register',
                icon: BookOpenCheck,
                count: inwardRegCount,
              },
              { key: 'outward_mail', label: 'Outward (Sent)', icon: Send, count: outwardMailCount },
              {
                key: 'outward_register',
                label: 'Outward Register',
                icon: BookOpenCheck,
                count: outwardRegCount,
              },
              {
                key: 'permissions_duties',
                label: 'Permissions & Duties',
                icon: FileCheck2,
                count: pendingPDCount,
              },
              { key: 'surveys', label: 'Surveys', icon: ClipboardList, count: activeSurveysCount },
              {
                key: 'feedback',
                label: 'Feedback',
                icon: MessageSquareWarning,
                count: openFeedbackCount,
              },
              { key: 'sms_broadcast', label: 'SMS, Email & Broadcasts', icon: MessageSquareText },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                onClick={() => setActiveTab(t.key)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#0f172a] text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
                {'count' in t && t.count !== undefined && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      active ? 'bg-amber-400 text-slate-950' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* ================================================================
            TAB 0: COMMUNICATION HUB DASHBOARD (All Details Overview)
           ================================================================ */}
        {activeTab === 'dashboard' && (
          <div className="space-y-5">
            {/* Top 5 Summary Cards */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
              <button
                onClick={() => setActiveTab('inward_mail')}
                className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-blue-400"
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
                onClick={() => setActiveTab('inward_register')}
                className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-indigo-400"
              >
                <span className="text-[11px] font-bold uppercase text-indigo-700">
                  Inward / Outward
                </span>
                <p className="mt-1.5 text-2xl font-bold text-slate-900">
                  {inwardRegCount} In • {outwardRegCount} Out
                </p>
                <p className="mt-0.5 text-xs text-slate-500">4-tab mail &amp; register flow</p>
              </button>

              <button
                onClick={() => setActiveTab('permissions_duties')}
                className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-amber-400"
              >
                <span className="text-[11px] font-bold uppercase text-amber-700">
                  Permissions &amp; Duties
                </span>
                <p className="mt-1.5 text-2xl font-bold text-slate-900">{pendingPDCount} Pending</p>
                <p className="mt-0.5 text-xs text-slate-500">Sanctions &amp; staff directives</p>
              </button>

              <button
                onClick={() => setActiveTab('surveys')}
                className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-emerald-400"
              >
                <span className="text-[11px] font-bold uppercase text-emerald-700">
                  Surveys &amp; Feedback
                </span>
                <p className="mt-1.5 text-2xl font-bold text-slate-900">{avgSurveyPct}% Polled</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {activeSurveysCount} surveys • {openFeedbackCount} open tickets
                </p>
              </button>

              <button
                onClick={() => setActiveTab('sms_broadcast')}
                className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-purple-400"
              >
                <span className="text-[11px] font-bold uppercase text-purple-700">
                  SMS &amp; Broadcasts
                </span>
                <p className="mt-1.5 text-2xl font-bold text-slate-900">
                  {totalDelivered} Sent
                </p>
                <p className="mt-0.5 text-xs text-slate-500">DLT SMS, WhatsApp &amp; Email</p>
              </button>
            </div>

            {/* Detailed Dashboard Grid */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Left: Institutional Communications & Multi-Channel Automation */}
              <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <Zap className="h-4 w-4 text-amber-600" />
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">
                        Institutional Communications &amp; SMS Gateway
                      </h2>
                      <p className="text-xs text-slate-500">
                        Multi-Channel Automation across SMS, Email &amp; WhatsApp Broadcasts
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setActiveTab('sms_broadcast')}
                    className="text-xs font-semibold text-blue-600 hover:underline"
                  >
                    Manage Gateway →
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {automations.map((rule) => (
                    <div
                      key={rule.id}
                      className="flex items-start justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                    >
                      <div>
                        <p className="text-xs font-semibold text-slate-900">{rule.name}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500">{rule.channels}</p>
                        <p className="mt-0.5 text-[10px] text-slate-400">{rule.trigger}</p>
                      </div>
                      <button
                        onClick={() => {
                          setAutomations((prev) =>
                            prev.map((a) =>
                              a.id === rule.id ? { ...a, enabled: !a.enabled } : a
                            )
                          );
                          notify(`Toggled ${rule.name}`);
                        }}
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          rule.enabled
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {rule.enabled ? 'ACTIVE' : 'PAUSED'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right: Live Snapshot of Permissions, Surveys & Feedback */}
              <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Action Queue (Duties, Surveys &amp; Feedback)
                  </h2>
                </div>

                <div className="space-y-2.5">
                  {permDuties.slice(0, 2).map((pd) => (
                    <div
                      key={pd.id}
                      className="flex items-center justify-between rounded-xl border border-slate-100 p-3"
                    >
                      <div>
                        <span className="text-[10px] font-semibold uppercase text-indigo-700">
                          {pd.kind} • {pd.refNo}
                        </span>
                        <p className="text-xs font-semibold text-slate-800">{pd.title}</p>
                      </div>
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                        {pd.status}
                      </span>
                    </div>
                  ))}

                  {surveys.slice(0, 1).map((sv) => {
                    const pct = Math.round((sv.responded / sv.totalTarget) * 100);
                    return (
                      <div key={sv.id} className="rounded-xl border border-slate-100 p-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-800">{sv.title}</span>
                          <span className="font-bold text-emerald-700">{pct}%</span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-emerald-600"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}

                  {tickets.slice(0, 1).map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between rounded-xl border border-slate-100 p-3"
                    >
                      <div>
                        <span className="text-[10px] font-semibold uppercase text-rose-700">
                          Feedback • {t.refNo}
                        </span>
                        <p className="text-xs font-semibold text-slate-800">{t.title}</p>
                      </div>
                      <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                        {t.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Google Integrations Slide (Gmail, Google Drive, Calendar, Docs & Sheets) */}
        {activeTab === 'google_integrations' && (
          <section className="space-y-6">
            {/* Google Integrations Header Banner */}
            <div className="rounded-2xl border border-blue-200/80 bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 p-6 text-white shadow-md">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-blue-200 backdrop-blur-sm">
                    <Globe className="h-3.5 w-3.5 text-blue-300" />
                    Google Cloud &amp; Workspace Services
                  </div>
                  <h2 className="mt-2 text-xl font-bold tracking-tight text-white">
                    Google Integrations Suite (ਗੂਗਲ ਸੇਵਾਵਾਂ ਏਕੀਕਰਣ)
                  </h2>
                  <p className="mt-1 text-xs text-blue-100 max-w-2xl">
                    Unified configuration for Gmail API, Google Drive archive folders, Google Calendar institutional sync, and Google Docs/Sheets automated export pipelines.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setActiveTab('inward_mail')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-blue-950 shadow-sm hover:bg-blue-50 transition"
                  >
                    <Mail className="h-4 w-4 text-blue-600" />
                    Open Inward Gmail
                  </button>
                  <button
                    onClick={() => setActiveTab('sms_broadcast')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20 transition"
                  >
                    <Radio className="h-4 w-4" />
                    Broadcast Suite
                  </button>
                </div>
              </div>

              {/* Service Cards Overview */}
              <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-white/10 bg-white/5 p-3.5 backdrop-blur-sm">
                  <div className="flex items-center gap-2 text-amber-300">
                    <Mail className="h-4 w-4" />
                    <span className="text-xs font-bold">Gmail API Integration</span>
                  </div>
                  <p className="mt-1 text-[11px] text-blue-100">
                    Auto-fetches branch circulars, vendor bills &amp; 2FA bank transaction statements.
                  </p>
                  <span className="mt-2 inline-block rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 border border-emerald-400/30">
                    OAuth Active
                  </span>
                </div>

                <div className="rounded-xl border border-white/10 bg-white/5 p-3.5 backdrop-blur-sm">
                  <div className="flex items-center gap-2 text-emerald-300">
                    <HardDrive className="h-4 w-4" />
                    <span className="text-xs font-bold">Google Drive Storage</span>
                  </div>
                  <p className="mt-1 text-[11px] text-blue-100">
                    Target folder archiving for inward DAK, outward vouchers, and audit circulars.
                  </p>
                  <span className="mt-2 inline-block rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 border border-emerald-400/30">
                    {driveSyncedCount} Files Archived
                  </span>
                </div>

                <div className="rounded-xl border border-white/10 bg-white/5 p-3.5 backdrop-blur-sm">
                  <div className="flex items-center gap-2 text-purple-300">
                    <Calendar className="h-4 w-4" />
                    <span className="text-xs font-bold">Google Calendar</span>
                  </div>
                  <p className="mt-1 text-[11px] text-blue-100">
                    Automatic institutional holidays, PTM dates, examination rosters &amp; duty sync.
                  </p>
                  <span className="mt-2 inline-block rounded bg-blue-500/20 px-2 py-0.5 text-[10px] font-semibold text-blue-300 border border-blue-400/30">
                    Calendar Scopes Active
                  </span>
                </div>

                <div className="rounded-xl border border-white/10 bg-white/5 p-3.5 backdrop-blur-sm">
                  <div className="flex items-center gap-2 text-cyan-300">
                    <Cloud className="h-4 w-4" />
                    <span className="text-xs font-bold">Google Docs &amp; Sheets</span>
                  </div>
                  <p className="mt-1 text-[11px] text-blue-100">
                    Auto-export sanctioned proformas, financial summaries &amp; student rosters to Drive.
                  </p>
                  <span className="mt-2 inline-block rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300 border border-amber-400/30">
                    Cloud Storage Ready
                  </span>
                </div>
              </div>
            </div>

            {/* Google Drive Storage Folder Manager */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="rounded-xl bg-emerald-100 p-2 text-emerald-700">
                    <HardDriveUpload className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Google Drive Cloud Storage Folders (ਗੂਗਲ ਡਰਾਈਵ ਸਟੋਰੇਜ)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Configure cloud directories where incoming circulars, PDF attachments, and outward registers get archived.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={driveTargetFolder}
                    onChange={(e) => setDriveTargetFolder(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700"
                  >
                    {DRIVE_FOLDERS.map((f) => (
                      <option key={f} value={f}>
                        Active: {f}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() => notify(`Created Google Drive folder: ${driveTargetFolder}`)}
                    className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition shadow-sm"
                  >
                    Add Folder
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {DRIVE_FOLDERS.map((folder, idx) => (
                  <div
                    key={folder}
                    className={`rounded-xl border p-3.5 transition ${
                      driveTargetFolder === folder
                        ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/20'
                        : 'border-slate-200 bg-slate-50/50 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <FolderCheck className={`h-4 w-4 ${driveTargetFolder === folder ? 'text-emerald-600' : 'text-slate-500'}`} />
                      {driveTargetFolder === folder && (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800">
                          Active Target
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-xs font-bold text-slate-900 font-mono truncate">{folder}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {idx === 0
                        ? 'Inbound DAK & circular attachments'
                        : idx === 1
                        ? 'Official dispatched correspondence'
                        : idx === 2
                        ? 'Auditor verification packs'
                        : 'Vouchers & reconciliations'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setDriveTargetFolder(folder);
                        notify(`Selected ${folder} as active Google Drive folder`);
                      }}
                      className="mt-3 text-[11px] font-semibold text-blue-600 hover:underline"
                    >
                      {driveTargetFolder === folder ? 'Selected for Sync' : 'Set as Default →'}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Live Gmail Connection Centre Component */}
            <div className="space-y-3">
              <div className="flex items-center gap-2 px-1">
                <Mail className="h-4 w-4 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Google Workspace Accounts &amp; Gmail Connection Centre
                </h3>
              </div>
              <GmailConnectionCentre />
            </div>
          </section>
        )}

        {/* 4 Core Tabs */}
        {activeTab === 'inward_mail' && renderGmailTab('Inward')}
        {activeTab === 'inward_register' && renderRegisterTab('Inward')}
        {activeTab === 'outward_mail' && renderGmailTab('Outward')}
        {activeTab === 'outward_register' && renderRegisterTab('Outward')}

        {/* Permissions & Duties */}
        {activeTab === 'permissions_duties' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Pending Permissions &amp; Duty Orders
                </h2>
                <p className="text-xs text-slate-500">
                  Approve pending sanctions and complete staff duty directives.
                </p>
              </div>
              <div className="flex gap-1.5">
                {(['All', 'Permission', 'Duty'] as const).map((k) => (
                  <button
                    key={k}
                    onClick={() => setPdFilter(k)}
                    className={`rounded-full px-3 py-1 text-xs font-medium ${
                      pdFilter === k
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {permDuties
                .filter((item) => pdFilter === 'All' || item.kind === pdFilter)
                .map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 p-4"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-[11px]">
                        <span
                          className={`rounded px-2 py-0.5 font-semibold ${
                            item.kind === 'Permission'
                              ? 'bg-purple-100 text-purple-700'
                              : 'bg-blue-100 text-blue-700'
                          }`}
                        >
                          {item.kind}
                        </span>
                        <span className="font-mono text-slate-400">{item.refNo}</span>
                      </div>
                      <p className="mt-1.5 text-sm font-semibold text-slate-900">{item.title}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {item.department} • Due {item.dueDate}
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        setPermDuties((prev) =>
                          prev.map((x) =>
                            x.id === item.id
                              ? {
                                  ...x,
                                  status:
                                    x.status === 'Pending'
                                      ? x.kind === 'Permission'
                                        ? 'Approved'
                                        : 'Completed'
                                      : 'Pending',
                                }
                              : x
                          )
                        );
                        notify(`Updated ${item.refNo}`);
                      }}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                        item.status === 'Pending'
                          ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                          : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      {item.status}
                    </button>
                  </div>
                ))}
            </div>
          </section>
        )}

        {/* Surveys */}
        {activeTab === 'surveys' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Institutional Surveys</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Parent, staff, and compliance surveys with live response tracking.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
              {surveys.map((sv) => {
                const pct = Math.round((sv.responded / sv.totalTarget) * 100);
                return (
                  <div key={sv.id} className="rounded-2xl border border-slate-200 p-4">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700">
                        {sv.audience}
                      </span>
                      <span className="font-semibold text-emerald-700">{sv.status}</span>
                    </div>
                    <h3 className="mt-2.5 text-sm font-semibold text-slate-900">{sv.title}</h3>
                    <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-emerald-600"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                      <span>
                        {sv.responded}/{sv.totalTarget} ({pct}%)
                      </span>
                      <button
                        onClick={() => notify(`Reminder sent for "${sv.title}"`)}
                        className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline"
                      >
                        <BellRing className="h-3.5 w-3.5" />
                        Remind
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Feedback */}
        {activeTab === 'feedback' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Feedback &amp; Confidential Redressal
                </h2>
                <p className="text-xs text-slate-500">
                  Track staff and parent feedback tickets with SLA deadlines.
                </p>
              </div>
              <div className="flex gap-1.5">
                {(['All', 'New', 'In Review', 'Resolved'] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => setFeedbackFilter(st)}
                    className={`rounded-full px-3 py-1 text-xs font-medium ${
                      feedbackFilter === st
                        ? 'bg-amber-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2.5">
              {tickets
                .filter((t) => feedbackFilter === 'All' || t.status === feedbackFilter)
                .map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono text-slate-400">{t.refNo}</span>
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                          {t.category}
                        </span>
                        <span className="text-slate-500">• {t.submittedBy}</span>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-slate-900">{t.title}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="flex items-center gap-1 text-xs text-slate-500">
                        <Clock className="h-3.5 w-3.5" />
                        SLA {t.slaDue}
                      </span>
                      <button
                        onClick={() => {
                          const order: TicketStatus[] = ['New', 'In Review', 'Resolved'];
                          setTickets((prev) =>
                            prev.map((x) =>
                              x.id === t.id
                                ? {
                                    ...x,
                                    status: order[(order.indexOf(x.status) + 1) % order.length],
                                  }
                                : x
                            )
                          );
                          notify('Feedback status updated');
                        }}
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          t.status === 'New'
                            ? 'bg-rose-100 text-rose-700'
                            : t.status === 'In Review'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {t.status}
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </section>
        )}

        {/* SMS, Email & Broadcast Management + Gateway Reports */}
        {activeTab === 'sms_broadcast' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-5">
            <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Institutional Communications &amp; SMS Gateway
                </h2>
                <p className="text-xs text-slate-500">
                  Multi-Channel Automation • SMS, Email &amp; Broadcast Management &amp; Reports
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setBroadcastOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                >
                  <Radio className="h-4 w-4" />
                  Launch Broadcast
                </button>
                <button
                  onClick={() => notify('Downloaded SMS, Email & Broadcast Report')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Download className="h-4 w-4" />
                  Export Report
                </button>
              </div>
            </div>

            {/* Multi-Channel Automation Rules */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {automations.map((rule) => (
                <div
                  key={rule.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3.5"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{rule.name}</p>
                    <p className="text-xs text-slate-500">
                      {rule.channels} • {rule.trigger}
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setAutomations((prev) =>
                        prev.map((a) => (a.id === rule.id ? { ...a, enabled: !a.enabled } : a))
                      );
                      notify(`Updated ${rule.name}`);
                    }}
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      rule.enabled
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {rule.enabled ? 'Enabled' : 'Paused'}
                  </button>
                </div>
              ))}
            </div>

            {/* Broadcast Delivery Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                    <th className="py-2.5 pr-4">Campaign</th>
                    <th className="py-2.5 pr-4">Channel</th>
                    <th className="py-2.5 pr-4">Sent At</th>
                    <th className="py-2.5 pr-4">Recipients</th>
                    <th className="py-2.5 pr-4">Delivered</th>
                    <th className="py-2.5">Failed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {broadcasts.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="py-3 pr-4 font-medium text-slate-900">{log.campaign}</td>
                      <td className="py-3 pr-4">
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                          {log.channel}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-500">{log.sentAt}</td>
                      <td className="py-3 pr-4 text-slate-700">{log.recipients}</td>
                      <td className="py-3 pr-4 font-semibold text-emerald-700">{log.delivered}</td>
                      <td className="py-3 font-semibold text-rose-600">{log.failed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>

      {/* Compose Gmail Modal */}
      {composeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              const to = String(fd.get('to') || '');
              const subject = String(fd.get('subject') || '');
              const body = String(fd.get('body') || '');
              setMails((prev) => [
                {
                  id: `m-out-${Date.now()}`,
                  direction: 'Outward',
                  subject,
                  partyName: to,
                  partyEmail: to,
                  snippet: body,
                  timestamp: 'Just now',
                  hasAttachment: false,
                },
                ...prev,
              ]);
              setComposeOpen(false);
              setActiveTab('outward_mail');
              notify('Sent via Gmail & added to Outward');
            }}
            className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl space-y-3"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">Compose Gmail</h3>
              <button type="button" onClick={() => setComposeOpen(false)}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
            <input
              name="to"
              type="email"
              required
              placeholder="To (e.g. education@sgpc.net)"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              name="subject"
              type="text"
              required
              placeholder="Subject"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <textarea
              name="body"
              rows={4}
              placeholder="Message..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setComposeOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
              >
                <Send className="h-3.5 w-3.5" />
                Send Email
              </button>
            </div>
          </form>
        </div>
      )}

      {/* New Broadcast Modal */}
      {broadcastOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              const campaign = String(fd.get('campaign') || '').trim();
              const channel = fd.get('channel') as 'SMS' | 'WhatsApp' | 'Email';
              const recipients = Number(fd.get('recipients') || 100);
              if (!campaign) return;
              setBroadcasts((prev) => [
                {
                  id: `bc-${Date.now()}`,
                  campaign,
                  channel,
                  recipients,
                  delivered: recipients,
                  failed: 0,
                  sentAt: 'Just now',
                },
                ...prev,
              ]);
              setBroadcastOpen(false);
              setActiveTab('sms_broadcast');
              notify(`Dispatched ${channel} broadcast to ${recipients} recipients`);
            }}
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-3"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                New Multi-Channel Broadcast
              </h3>
              <button type="button" onClick={() => setBroadcastOpen(false)}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
            <input
              name="campaign"
              required
              placeholder="Broadcast Title (e.g. PTM Notice)"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                name="channel"
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium"
              >
                <option value="SMS">SMS Gateway</option>
                <option value="WhatsApp">WhatsApp</option>
                <option value="Email">Bulk Email</option>
              </select>
              <input
                name="recipients"
                type="number"
                min={1}
                defaultValue={400}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBroadcastOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                Send Broadcast
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Log Register Entry Modal */}
      {newRegOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              const direction = fd.get('direction') as 'Inward' | 'Outward';
              const channel = fd.get('channel') as 'Gmail' | 'Physical DAK' | 'WhatsApp';
              const party = String(fd.get('party') || '').trim();
              const subject = String(fd.get('subject') || '').trim();
              if (!party || !subject) return;
              const prefix = direction === 'Inward' ? 'INW' : 'OUT';
              const regNo = `SGPC/BAS/${prefix}/2026/${Math.floor(10300 + Math.random() * 89000)}`;
              setRegister((prev) => [
                {
                  id: `reg-${Date.now()}`,
                  regNo,
                  direction,
                  channel,
                  date: '2026-11-15',
                  party,
                  subject,
                  department: 'General Administration',
                  status: direction === 'Inward' ? 'Pending' : 'Dispatched',
                  driveSynced: false,
                },
                ...prev,
              ]);
              setNewRegOpen(false);
              setActiveTab(direction === 'Inward' ? 'inward_register' : 'outward_register');
              notify(`Added ${direction} entry (${regNo})`);
            }}
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-3"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                Log Inward / Outward Entry
              </h3>
              <button type="button" onClick={() => setNewRegOpen(false)}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                name="direction"
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium"
              >
                <option value="Inward">Inward (Received)</option>
                <option value="Outward">Outward (Sent)</option>
              </select>
              <select
                name="channel"
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium"
              >
                <option value="Gmail">Gmail</option>
                <option value="Physical DAK">Physical DAK</option>
                <option value="WhatsApp">WhatsApp</option>
              </select>
            </div>
            <input
              name="party"
              required
              placeholder="Party / Department / Sender"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              name="subject"
              required
              placeholder="Letter / Email Subject"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNewRegOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                Save to Register
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
export default CommunicationHub;
