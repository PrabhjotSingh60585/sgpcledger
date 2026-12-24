'use client';

import * as React from 'react';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  BookOpen,
  Search,
  ArrowUpRight,
  ShieldCheck,
  Wallet,
  CalendarDays,
  GraduationCap,
  ClipboardList,
  Fingerprint,
  Send,
  Building2,
  HandCoins,
  Receipt,
  PieChart,
  Warehouse,
  ClipboardCheck,
  CheckCircle2,
  Sparkles,
  Layers,
  ArrowRight,
  Clock,
  FileSpreadsheet,
  Workflow,
  HelpCircle,
  Cpu,
  Mail,
  ChevronDown,
  Maximize2,
  Minimize2,
  ChevronsUpDown
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface ModuleDescription {
  id: string;
  title: string;
  titlePunjabi?: string;
  category: 'HR & Payroll' | 'Finance & Banking' | 'Governance & DAK' | 'Procurement & Assets';
  tagline: string;
  taglinePunjabi?: string;
  description: string;
  keyFeatures: string[];
  workflow: string;
  primaryHref: string;
  primaryLabel: string;
  reportHref?: string;
  icon: React.ElementType;
  color: string;
  badge?: string;
}

const MODULE_DESCRIPTIONS: ModuleDescription[] = [
  // Governance & DAK
  {
    id: 'surveys',
    title: 'Surveys & Forms System',
    titlePunjabi: 'ਸਰਵੇਖਣ ਤੇ ਫਾਰਮ ਪ੍ਰਣਾਲੀ',
    category: 'Governance & DAK',
    tagline: 'Institutional data collection and branch infrastructure questionnaires',
    taglinePunjabi: 'ਸੰਸਥਾਗਤ ਜਾਣਕਾਰੀ ਤੇ ਇਮਾਰਤੀ ਵੇਰਵੇ ਇਕੱਤਰ ਕਰਨਾ',
    description: 'Enables administrators to publish Google Forms-style surveys, mandatory annual infrastructure reports, and inspection audits directly to branches with full deadline tracking, supporting document attachments, and consolidated response analytics.',
    keyFeatures: [
      'Multi-format questions: Text, Number, Date, Yes/No, Multiple Choice, Dropdown, Checkbox, and File/Photo uploads',
      'Targeted branch assignment with mandatory completion enforcement and deadline alerts',
      'Branch draft saving and verified submission receipt generation',
      'Consolidated response matrix with branch comparison, completion status, and Excel/PDF export'
    ],
    workflow: 'Admin Creates Form & Sets Deadlines → Branch Receives & Fills Questionnaire → Admin Audits Returns & Exports Matrix',
    primaryHref: '/dashboard/surveys',
    primaryLabel: 'Open Surveys Hub',
    reportHref: '/dashboard/surveys',
    icon: ClipboardList,
    color: 'from-indigo-500 via-purple-600 to-pink-700',
    badge: 'New Module'
  },
  {
    id: 'communication',
    title: 'Communication & Outward Dispatch',
    titlePunjabi: 'ਸੰਚਾਰ ਤੇ ਨਿਕਾਸੀ ਡਾਕ (DAK)',
    category: 'Governance & DAK',
    tagline: 'Institutional correspondence, Speed Post tracking, and bi-directional communications',
    taglinePunjabi: 'ਦਫ਼ਤਰੀ ਪੱਤਰ, ਸਪੀਡ ਪੋਸਟ ਟਰੈਕਿੰਗ ਤੇ ਕੇਂਦਰੀ ਡਾਕ',
    description: 'Centralized registry for all outward letters, circulars, notifications, and orders issued by the Central Directorate. Features built-in document scanning, postal barcode tracking, recipient acknowledgment, and secure Raavi Unicode Gurmukhi text drafting.',
    keyFeatures: [
      'Official dispatch letter generation with auto-incrementing institutional dispatch numbers',
      'Postal tracking barcode logging, dispatch mode (Hand/Post/Email/WhatsApp), and delivery confirmation',
      'Built-in Raavi font Gurmukhi rich text editor with standardized Sikh institutional letterheads',
      'Multi-file attachment support with automatic watermark and anti-tamper QR code stamp'
    ],
    workflow: 'Draft Letter in Gurmukhi / English → Directorate Sign-off & Number Generation → Dispatch & Tracking → Inward Branch Receipt',
    primaryHref: '/dashboard/communication',
    primaryLabel: 'Dispatch Hub',
    reportHref: '/dashboard/dispatch',
    icon: Send,
    color: 'from-sky-500 via-blue-600 to-indigo-700'
  },
  {
    id: 'user_management',
    title: 'User Management & 2FA Security',
    titlePunjabi: 'ਯੂਜ਼ਰ ਪ੍ਰਬੰਧਨ ਤੇ 2FA ਸੁਰੱਖਿਆ',
    category: 'Governance & DAK',
    tagline: 'Role-based access control, branch segregation, and cryptographic protection',
    taglinePunjabi: 'ਭੂਮਿਕਾ ਆਧਾਰਿਤ ਪਹੁੰਚ, ਸ਼ਾਖਾ ਅਲੱਗਤਾ ਤੇ ਸੁਰੱਖਿਆ',
    description: 'Enterprise identity governance managing multi-tier clearance across Super Admin, Auditor, Executive Secretary, Principal, and Branch Staff. Features dual-channel Two-Factor Authentication (Email OTP / Authenticator TOTP) and detailed security audit trails.',
    keyFeatures: [
      '6 distinct institutional clearance tiers with strict operational duty segregation',
      'Mandatory Two-Factor Authentication (2FA) via Gmail Secure Delivery or Google Authenticator',
      'Session-level action auditing capturing IP address, timestamp, device footprint, and voucher touches',
      'Real-time branch delegation controls allowing temporary acting-in-charge assignments'
    ],
    workflow: 'Identity Provisioning → Role & Branch Scope Binding → 2FA Verification → Live Action Logging',
    primaryHref: '/dashboard/user-management',
    primaryLabel: 'Security Center',
    icon: ShieldCheck,
    color: 'from-emerald-500 via-teal-600 to-cyan-700'
  },

  // HR & Payroll
  {
    id: 'salary',
    title: 'Salary Management & Audit Desk',
    titlePunjabi: 'ਤਨਖਾਹ ਪ੍ਰਬੰਧਨ ਤੇ ਆਡਿਟ ਡੈਸਕ',
    category: 'HR & Payroll',
    tagline: 'Automated payroll calculation, statutory compliance, and multi-tier approval',
    taglinePunjabi: 'ਆਟੋਮੈਟਿਕ ਤਨਖਾਹ ਗਣਨਾ, ਕਟੌਤੀਆਂ ਤੇ ਬਹੁ-ਪੱਧਰੀ ਮਨਜ਼ੂਰੀ',
    description: 'Complete payroll engine supporting SGPC Ledger standard pay bands, allowances (DA, HRA, Medical, Conveyance), statutory deductions (EPF, ESI, TDS, Professional Tax), salary advances, and direct bank disbursement format generation.',
    keyFeatures: [
      'Automated payroll generation driven directly by biometric attendance records and leave ledger',
      'Configurable deduction engines for EPF (12%), ESI, Staff Welfare Fund, and Advance recovery',
      'Multi-tier clearance workflow: Branch Accountant Draft → Principal Review → Central Auditor Clearance',
      'Encrypted digital salary slips with verification QR code and bank batch disbursement export'
    ],
    workflow: 'Attendance Lock → Monthly Salary Draft Run → Branch Principal Review → Central Auditor Final Clearance → Bank Export',
    primaryHref: '/dashboard/salary',
    primaryLabel: 'Payroll Terminal',
    reportHref: '/dashboard/reports?tab=salary',
    icon: Wallet,
    color: 'from-amber-500 via-orange-600 to-red-700'
  },
  {
    id: 'leaves',
    title: 'Leave Management Hub',
    titlePunjabi: 'ਛੁੱਟੀ ਪ੍ਰਬੰਧਨ ਹੱਬ',
    category: 'HR & Payroll',
    tagline: 'Institutional leave policies, balance tracking, and substitute teacher duty allocation',
    taglinePunjabi: 'ਸੰਸਥਾਗਤ ਛੁੱਟੀ ਨਿਯਮ, ਬੈਲੇਂਸ ਟਰੈਕਿੰਗ ਤੇ ਡਿਊਟੀ ਪ੍ਰਬੰਧ',
    description: 'Governs institutional leave entitlements including Casual Leave (CL), Earned Leave (EL), Medical Leave (ML), Duty Leave (DL), and Special Sikh Religious Leaves with automated balance deduction and timetable substitution assignment.',
    keyFeatures: [
      'Dynamic leave balance calculation based on length of service and institutional category',
      'Paperless leave application with document upload for medical and official duty leaves',
      'Academic substitution workflow: reassigns classroom teaching periods to available teachers upon leave approval',
      'Synchronous integration with biometric attendance payroll calculations to prevent unapproved leave deduction errors'
    ],
    workflow: 'Staff Submits Application → Substitution Arrangement → Principal Sanction → Automated Attendance Adjustment',
    primaryHref: '/dashboard/leaves',
    primaryLabel: 'Leave Desk',
    icon: CalendarDays,
    color: 'from-violet-500 via-purple-600 to-indigo-700'
  },
  {
    id: 'attendance',
    title: 'Biometric Attendance & Live Machine Ingestion',
    titlePunjabi: 'ਬਾਇਓਮੈਟ੍ਰਿਕ ਹਾਜ਼ਰੀ ਤੇ ਮਸ਼ੀਨ ਸਿੰਕ',
    category: 'HR & Payroll',
    tagline: 'Hardware log synchronization, webhook ingestion, and live punch processing across all institutions',
    taglinePunjabi: 'ਸਾਰੇ ਸਕੂਲਾਂ-ਕਾਲਜਾਂ ਤੋਂ ਸਿੱਧਾ ਹਾਜ਼ਰੀ ਮਸ਼ੀਨ ਡਾਟਾ',
    description: 'Connects institutional biometric time-clocks through ADMS/API push, local sync daemons, reachable MySQL databases, and direct TCP/IP on the device network; attendance is processed into shifts, late marks, and overtime.',
    keyFeatures: [
      'Native ADMS machine handshake generator and secure ATTLOG transaction parser',
      'Cryptographic SHA-256 punch deduplication preventing duplicate records on network retries',
      'Dedicated Unmapped Biometric Punch resolver to link unassigned machine IDs to staff roster',
      'Multi-shift support, monthly attendance closing, and live payroll synchronization with daily punch and overtime details'
    ],
    workflow: 'Biometric Terminal Punch → Real-Time Gateway Ingestion → Shift & Late Rule Processing → Monthly Attendance Closure',
    primaryHref: '/dashboard/attendance',
    primaryLabel: 'Attendance Console',
    reportHref: '/dashboard/reports?tab=attendance',
    icon: Fingerprint,
    color: 'from-pink-500 via-rose-600 to-red-700'
  },
  {
    id: 'staff_dossiers',
    title: 'Staff Dossier & Credential Archives',
    titlePunjabi: 'ਸਟਾਫ ਪ੍ਰੋਫਾਈਲ ਤੇ ਦਸਤਾਵੇਜ਼ ਰਜਿਸਟਰ',
    category: 'HR & Payroll',
    tagline: 'Digitized service books, qualification records, increments, and service verification',
    taglinePunjabi: 'ਡਿਜੀਟਲ ਸਰਵਿਸ ਬੁੱਕ, ਤਰੱਕੀ ਵੇਰਵੇ ਤੇ ਦਸਤਾਵੇਜ਼ ਪੜਤਾਲ',
    description: 'Comprehensive digital personnel files storing educational qualifications, appointment letters, SGPC Ledger service history, annual increments, transfer logs, awards, and mandatory Sikh identity verification credentials.',
    keyFeatures: [
      'Complete digital service record eliminating physical paper file loss and tampering',
      'Annual increment tracking with grade pay revisions and automated arrear calculations',
      'Document repository for degrees, B.Ed certificates, police verifications, and character certificates',
      'Service longevity recognition and retirement gratuity projection calculator'
    ],
    workflow: 'Staff Onboarding → Document Verification → Service Book Initialization → Lifecycle Increment Logging',
    primaryHref: '/dashboard/profile',
    primaryLabel: 'Staff Archive',
    icon: GraduationCap,
    color: 'from-blue-500 via-indigo-600 to-purple-700'
  },

  // Finance & Banking
  {
    id: 'advances',
    title: 'Advances & Expense Management',
    titlePunjabi: 'ਪੇਸ਼ਗੀ ਰਕਮਾਂ ਤੇ ਖਰਚ ਪ੍ਰਬੰਧ',
    category: 'Finance & Banking',
    tagline: 'Institutional advance disbursement, expense vouchers, and settlement reconciliation',
    taglinePunjabi: 'ਪੇਸ਼ਗੀ ਅਦਾਇਗੀ, ਵਾਊਚਰ ਤੇ ਬਕਾਇਆ ਮਿਲਾਨ',
    description: 'Tracks temporary funds disbursed to staff and branch heads for institutional events, sports meets, purchases, or building maintenance. Enforces mandatory bills and GST voucher submission before settling balances.',
    keyFeatures: [
      'Advance requisition workflow with purpose justification and budget head reservation',
      'Multi-currency / INR disbursement via cheque, bank transfer, or verified cash register',
      'Line-item expense settlement requiring tax invoice uploads, GST verification, and excess balance return',
      'Aging analysis of un-settled advances with automated monthly reminder notifications to custodians'
    ],
    workflow: 'Advance Requisition → Approval & Payment → Expense Incurred & Vouchers Uploaded → Final Settlement & Ledger Posting',
    primaryHref: '/dashboard/advances',
    primaryLabel: 'Advance Register',
    reportHref: '/dashboard/expenses',
    icon: HandCoins,
    color: 'from-emerald-600 via-teal-700 to-slate-800'
  },
  {
    id: 'accounts',
    title: 'Accounts & Day Book Ledger',
    titlePunjabi: 'ਰੋਜ਼ਨਾਮਚਾ ਤੇ ਖਾਤਾ-ਵਹੀ (Day Book)',
    category: 'Finance & Banking',
    tagline: 'Double-entry institutional accounting, Day Book, Cash Book, and General Ledger',
    taglinePunjabi: 'ਦੋਹਰੀ ਲੇਖਾ ਪ੍ਰਣਾਲੀ, ਕੈਸ਼ ਬੁੱਕ ਤੇ ਜਨਰਲ ਲੇਜਰ',
    description: 'Core accounting backbone ensuring absolute debit-credit equilibrium across all 49 institutions. Automatically transforms module transactions into audit-standard journal entries compliant with Sikh Gurdwara Act financial guidelines.',
    keyFeatures: [
      'Real-time automated Day Book aggregating fee income, salaries, bills, advances, and bank transactions',
      'Standardized SGPC Ledger Chart of Accounts with hierarchical head codes for Income, Expense, Assets, and Liabilities',
      'Periodic accounting closing controls preventing backdated unauthorized modifications to finalized ledgers',
      'Seamless two-way XML sync and export compatibility with Tally ERP 9 / Tally Prime'
    ],
    workflow: 'Transaction Event → Central Accounting Engine Validation → Journal Generation → Real-Time Ledger Posting',
    primaryHref: '/dashboard/accounts',
    primaryLabel: 'Account Management',
    reportHref: '/dashboard/reports?tab=ledger',
    icon: Receipt,
    color: 'from-amber-600 via-orange-700 to-stone-900'
  },
  {
    id: 'fees',
    title: 'Fee Management & Collections',
    titlePunjabi: 'ਵਿਦਿਆਰਥੀ ਫੀਸ ਪ੍ਰਬੰਧ ਤੇ ਆਮਦ',
    category: 'Finance & Banking',
    tagline: 'Academic fee structures, installment scheduling, digital payments, and reconciliation',
    taglinePunjabi: 'ਕਲਾਸ-ਵਾਰ ਫੀਸ ਢਾਂਚਾ, ਕਿਸ਼ਤਾਂ ਤੇ ਡਿਜੀਟਲ ਭੁਗਤਾਨ',
    description: 'Manages class-wise tuition fees, transport fees, hostel dues, annual charges, and special concession waivers (concessions for Amritdhari students, martyr children, and merit scholars) with direct bank reconciliation.',
    keyFeatures: [
      'Multi-tier fee structure matrix by class, stream, quota, and concession category',
      'Dynamic UPI dynamic QR code generation for instant counter payments and mobile receipts',
      'Automated late fee rule engine with configurable grace periods and principal waiver authority',
      'Student ledger showing historical dues, installments, receipts, and outstanding balance statement'
    ],
    workflow: 'Fee Structure Definition → Term Billing Generation → Counter / Online Collection → Receipt & Bank Auto-Post',
    primaryHref: '/dashboard/fee-management',
    primaryLabel: 'Fee Terminal',
    reportHref: '/pay',
    icon: Wallet,
    color: 'from-sky-600 via-cyan-700 to-blue-900'
  },
  {
    id: 'budgets',
    title: 'Budget Builder & Variance Forecasting',
    titlePunjabi: 'ਸਾਲਾਨਾ ਬਜਟ ਤੇ ਵਿੱਤੀ ਯੋਜਨਾਬੰਦੀ',
    category: 'Finance & Banking',
    tagline: 'Annual budget allocation, utilization tracking against 46 SGPC Ledger standardized heads',
    taglinePunjabi: 'ਸਾਲਾਨਾ ਬਜਟ ਵੰਡ ਤੇ 46 ਮੁੱਖ ਮਦਾਂ ਅਧੀਨ ਖਰਚ ਨਿਗਰਾਨੀ',
    description: 'Empowers institutional principals and central leadership to draft, evaluate, and sanction annual budgets across all 46 mandatory budget heads. Prevents overspending through real-time allocation checks and variance analysis.',
    keyFeatures: [
      'Standardized 46-head SGPC Ledger budget catalog spanning academic, infrastructure, religious, and staff heads',
      'Multi-year historical comparison tracking expenditure trends across past 3 fiscal sessions',
      'Live budget utilization thermometers alerting branches when head spending approaches 80% and 100% capacity',
      'Supplementary budget sanction and inter-head virement approval workflows'
    ],
    workflow: 'Branch Submits Proposed Budget → Central Directorate Scrutiny → General House Sanction → Real-Time Utilization Lock',
    primaryHref: '/dashboard/budgets',
    primaryLabel: 'Budget Matrix',
    reportHref: '/dashboard/budgets/reports',
    icon: PieChart,
    color: 'from-purple-600 via-violet-700 to-indigo-950'
  },

  // Procurement & Assets
  {
    id: 'procurement',
    title: 'Procurement & Bill Workflow',
    titlePunjabi: 'ਖਰੀਦ ਪ੍ਰਬੰਧ, ਬਿੱਲ ਤੇ ਕਮੇਟੀ ਮਨਜ਼ੂਰੀ',
    category: 'Procurement & Assets',
    tagline: 'Sanctions, 8-digit security keys, 3-member purchase committee, and PDF dossiers',
    taglinePunjabi: '8-ਅੰਕੀ ਸੁਰੱਖਿਆ ਕੋਡ, 3-ਮੈਂਬਰੀ ਕਮੇਟੀ ਤੇ ਮੁਕੰਮਲ ਬਿੱਲ ਫਾਈਲ',
    description: 'Re-engineered institutional purchase lifecycle enforcing statutory transparency. Every procurement requires a cryptographic 8-digit security key written on all physical invoices, 3-member committee validation, and branch tax assessment.',
    keyFeatures: [
      'Cryptographic 8-digit security key verification generated at PO sanction and required on physical bills',
      '3-member purchase committee appointment and multi-member bill verification sign-off',
      'Branch Adat statutory entry calculating GST (CGST, SGST, IGST), TDS Section 194C/194J, and net payable amount',
      'Single consolidated serial PDF compilation containing Sanction Order, Quotations, PO, Bills, and GRN'
    ],
    workflow: 'PO Created & 8-Digit Key Assigned → Branch Sanction → 3-Member Committee Verification → Store GRN → Consolidated PDF Dossier',
    primaryHref: '/dashboard/bill-management',
    primaryLabel: 'Procurement Desk',
    reportHref: '/dashboard/approvals',
    icon: Building2,
    color: 'from-amber-600 via-rose-700 to-slate-900',
    badge: 'Redesigned'
  },
  {
    id: 'inventory',
    title: 'Inventory & Store Ledger',
    titlePunjabi: 'ਸਟਾਕ, ਗੋਦਾਮ ਤੇ ਫਿਕਸਡ ਐਸੇਟਸ ਰਜਿਸਟਰ',
    category: 'Procurement & Assets',
    tagline: 'Goods Receipt Notes (GRN), storehouse issuance, reorder alarms, and asset depreciation',
    taglinePunjabi: 'GRN ਆਮਦ, ਵਸਤੂ ਨਿਕਾਸ, ਮੁੜ-ਆਰਡਰ ਚਿਤਾਵਨੀ ਤੇ ਘਸਾਈ ਖਾਤਾ',
    description: 'Unified warehouse control managing central provisions, stationery kits, uniform items, building hardware, and fixed assets with QR tagging, depreciation schedules, and automatic low-stock procurement triggers.',
    keyFeatures: [
      'Dedicated Pending Operations Desk tracking awaiting GRN store entries, critical reorders, and workshop repairs',
      'Physical storekeeper inward intake with condition inspection and 8-digit security key verification',
      'Outward issuance vouchers with department custodian acknowledgment and real-time ledger reduction',
      'Fixed asset registry tracking purchase cost, depreciation methods (SLM / WDV), and asset tags'
    ],
    workflow: 'GRN Physical Store Inward → Rack Storage & Tagging → Department Requisition & Issue → Maintenance & Audit',
    primaryHref: '/dashboard/inventory',
    primaryLabel: 'Store Terminal',
    reportHref: '/dashboard/stock',
    icon: Warehouse,
    color: 'from-teal-600 via-emerald-700 to-slate-900',
    badge: 'Updated'
  }
];

const CATEGORIES = ['All Modules', 'Finance & Banking', 'HR & Payroll', 'Governance & DAK', 'Procurement & Assets'] as const;

export function SystemDescriptionHub() {
  const [selectedCategory, setSelectedCategory] = React.useState<typeof CATEGORIES[number]>('All Modules');
  const [searchQuery, setSearchQuery] = React.useState('');
  
  // Track open state for each module card (default: all collapsed for compact clean layout)
  const [expandedCards, setExpandedCards] = React.useState<Record<string, boolean>>({});
  
  // Hover timers to enable smooth proximity hover expansion and closing
  const hoverTimersRef = React.useRef<Record<string, NodeJS.Timeout>>({});

  const toggleCard = (id: string) => {
    setExpandedCards(prev => {
      const wasOpen = !!prev[id];
      // close all, then toggle the clicked one
      const next: Record<string, boolean> = {};
      if (!wasOpen) next[id] = true;
      return next;
    });
  };

  const expandAll = () => {
    const all: Record<string, boolean> = {};
    MODULE_DESCRIPTIONS.forEach(m => { all[m.id] = true; });
    setExpandedCards(all);
  };

  const collapseAll = () => {
    setExpandedCards({});
  };

  // Mouse near/hover interaction: smooth slide toggle
  const handleMouseEnter = (id: string) => {
    if (hoverTimersRef.current[id]) {
      clearTimeout(hoverTimersRef.current[id]);
      delete hoverTimersRef.current[id];
    }
    // Cancel any pending close for all cards
    Object.keys(hoverTimersRef.current).forEach(k => {
      if (k !== id) {
        clearTimeout(hoverTimersRef.current[k]);
        delete hoverTimersRef.current[k];
      }
    });
    setExpandedCards(prev => {
      const next: Record<string, boolean> = {};
      next[id] = true;
      return next;
    });
  };

  const handleMouseLeave = (id: string) => {
    // Delay slightly to prevent jarring jitter when mouse moves between edges
    hoverTimersRef.current[id] = setTimeout(() => {
      setExpandedCards(prev => ({ ...prev, [id]: false }));
      delete hoverTimersRef.current[id];
    }, 250);
  };

  const filteredModules = React.useMemo(() => {
    return MODULE_DESCRIPTIONS.filter(mod => {
      const matchesCategory = selectedCategory === 'All Modules' || mod.category === selectedCategory;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch = !q || (
        mod.title.toLowerCase().includes(q) ||
        (mod.titlePunjabi && mod.titlePunjabi.toLowerCase().includes(q)) ||
        mod.tagline.toLowerCase().includes(q) ||
        (mod.taglinePunjabi && mod.taglinePunjabi.toLowerCase().includes(q)) ||
        mod.description.toLowerCase().includes(q) ||
        mod.keyFeatures.some(f => f.toLowerCase().includes(q))
      );
      return matchesCategory && matchesSearch;
    });
  }, [selectedCategory, searchQuery]);

  const allExpanded = filteredModules.length > 0 && filteredModules.every(m => expandedCards[m.id]);

  return (
    <div className="space-y-8 animate-in fade-in duration-500 text-slate-900 dark:text-slate-100">
      {/* Executive Header Banner */}
      <div className="relative overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-6 md:p-10 border border-slate-800 shadow-2xl">
        <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
          <Layers className="h-64 w-64" />
        </div>
        
        <div className="relative z-10 max-w-4xl space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-primary/20 text-primary-foreground border-primary/30 font-black text-[10px] uppercase tracking-widest px-3 py-1">
              <BookOpen className="h-3 w-3 mr-1.5" />
              Institutional Architecture Manual • ਸੰਸਥਾਗਤ ਮਾਡਿਊਲ ਡਾਇਰੈਕਟਰੀ
            </Badge>
            <Badge variant="outline" className="text-white/80 border-white/20 font-black text-[10px] uppercase tracking-widest px-3 py-1">
              Fiscal Year 2026-27
            </Badge>
          </div>

          <h2 className="text-2xl md:text-4xl font-black tracking-tight text-white leading-tight uppercase">
            SGPC Ledger System &amp; Module Directory
          </h2>
          <p className="text-slate-300 text-xs md:text-sm font-medium leading-relaxed max-w-3xl">
            Interactive, compact reference directory for all 13 core enterprise modules. Cards stay compact and expand smoothly on hover or click to reveal full operational workflows and capabilities.
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-bold text-slate-300">
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              <span>13 Modules</span>
            </div>
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-sky-400" />
              <span>Audit Clearance</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Fingerprint className="h-3.5 w-3.5 text-amber-400" />
              <span>Biometric Sync</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 text-purple-400" />
              <span>DAK &amp; Dispatch</span>
            </div>
          </div>
        </div>
      </div>

      {/* Filter, Search, and Global Compact / Expand Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white/90 dark:bg-slate-900/90 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 backdrop-blur-md shadow-sm">
        {/* Category Pills */}
        <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {CATEGORIES.map(cat => {
            const isActive = selectedCategory === cat;
            return (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`h-8 px-3 rounded-xl font-black text-[11px] transition-all whitespace-nowrap ${
                  isActive
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'bg-slate-100/80 dark:bg-slate-800/80 text-muted-foreground hover:text-foreground hover:bg-slate-200/60 dark:hover:bg-slate-700/60'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Search Input & Expand/Collapse Toggle */}
        <div className="flex items-center gap-2.5">
          <div className="relative w-full md:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Search module, feature..."
              className="pl-8 h-8 rounded-xl bg-slate-100/80 dark:bg-slate-800/80 border-none font-bold text-xs"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </div>

          <Button
            size="sm"
            variant="outline"
            onClick={allExpanded ? collapseAll : expandAll}
            className="h-8 rounded-xl font-bold text-[11px] px-3 border-slate-200 dark:border-slate-700 shrink-0 gap-1.5 hover:bg-muted"
          >
            {allExpanded ? (
              <>
                <Minimize2 className="h-3 w-3 text-muted-foreground" />
                <span>Collapse All</span>
              </>
            ) : (
              <>
                <Maximize2 className="h-3 w-3 text-muted-foreground" />
                <span>Expand All</span>
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Module Cards Grid: Compact by default, animated slide toggle on hover/click */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredModules.map((mod) => {
          const Icon = mod.icon;
          const isExpanded = !!expandedCards[mod.id];

          return (
            <Card
              key={mod.id}
              onMouseEnter={() => handleMouseEnter(mod.id)}
              onMouseLeave={() => handleMouseLeave(mod.id)}
              className={cn(
                "group rounded-3xl border transition-all duration-300 overflow-hidden flex flex-col justify-between shadow-sm hover:shadow-xl",
                isExpanded 
                  ? "border-amber-400/80 bg-white dark:bg-slate-900 shadow-md ring-1 ring-amber-400/20" 
                  : "border-slate-200/80 dark:border-slate-800/80 bg-white/70 dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-700"
              )}
            >
              {/* Card Header (Always visible & interactive) */}
              <div 
                onClick={() => toggleCard(mod.id)}
                className="p-5 cursor-pointer select-none space-y-2.5 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className={`h-10 w-10 rounded-2xl bg-gradient-to-br ${mod.color} text-white flex items-center justify-center shadow-md shrink-0 group-hover:scale-105 transition-transform duration-300`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                          {mod.category}
                        </span>
                        {mod.badge && (
                          <span className="px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-300 dark:border-amber-800">
                            {mod.badge}
                          </span>
                        )}
                      </div>
                      <CardTitle className="text-base font-black tracking-tight text-foreground group-hover:text-primary transition-colors flex items-center gap-1.5">
                        <span>{mod.title}</span>
                      </CardTitle>
                      {mod.titlePunjabi && (
                        <div className="text-[11px] font-bold text-amber-700 dark:text-amber-400">
                          {mod.titlePunjabi}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Slide Toggle Icon Button */}
                  <div className="flex items-center gap-1 text-muted-foreground pt-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider hidden sm:inline text-muted-foreground/80">
                      {isExpanded ? 'Hide Details' : 'View Details'}
                    </span>
                    <div className={cn(
                      "p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 group-hover:bg-primary group-hover:text-primary-foreground transition-all duration-300",
                      isExpanded && "rotate-180 bg-primary text-primary-foreground"
                    )}>
                      <ChevronDown className="h-3.5 w-3.5" />
                    </div>
                  </div>
                </div>

                <p className="text-xs font-bold text-primary line-clamp-1">
                  {mod.tagline} {mod.taglinePunjabi && `• ${mod.taglinePunjabi}`}
                </p>

                {/* Short preview when collapsed */}
                {!isExpanded && (
                  <p className="text-[11px] text-muted-foreground line-clamp-2 leading-relaxed font-medium">
                    {mod.description}
                  </p>
                )}
              </div>

              {/* Animated Collapsible Body (Slides open smoothly on hover or click) */}
              <div 
                className={cn(
                  "grid transition-all duration-300 ease-in-out px-5",
                  isExpanded ? "grid-rows-[1fr] opacity-100 pb-5" : "grid-rows-[0fr] opacity-0 pb-0 pointer-events-none"
                )}
              >
                <div className="overflow-hidden space-y-4 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300 leading-relaxed pt-2">
                    {mod.description}
                  </p>

                  {/* Workflow process indicator */}
                  <div className="p-3 rounded-2xl bg-slate-100/70 dark:bg-slate-800/60 border border-slate-200/50 dark:border-slate-700/50 space-y-1">
                    <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                      <Workflow className="h-3 w-3 text-primary" />
                      <span>Operational Flow • ਕਾਰਜ ਪ੍ਰਣਾਲੀ</span>
                    </div>
                    <p className="text-[11px] font-bold text-slate-800 dark:text-slate-200 leading-snug">
                      {mod.workflow}
                    </p>
                  </div>

                  {/* Key Features Bullet List */}
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                      Key Capabilities • ਮੁੱਖ ਵਿਸ਼ੇਸ਼ਤਾਵਾਂ
                    </div>
                    <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                      {mod.keyFeatures.map((feat, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 mt-0.5 shrink-0" />
                          <span className="font-medium text-[11px] leading-tight">{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Action Buttons */}
                  <div className="pt-2 flex flex-wrap items-center gap-2.5 border-t border-slate-100 dark:border-slate-800">
                    <Button
                      size="sm"
                      className="flex-1 h-9 rounded-xl font-black text-xs uppercase tracking-wider bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5 shadow-sm"
                      asChild
                    >
                      <Link href={mod.primaryHref}>
                        <span>{mod.primaryLabel}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    </Button>

                    {mod.reportHref && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-9 rounded-xl font-bold text-xs border-slate-200 dark:border-slate-700 hover:bg-muted gap-1.5"
                        asChild
                      >
                        <Link href={mod.reportHref}>
                          <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                          <span>Audit Report</span>
                        </Link>
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
