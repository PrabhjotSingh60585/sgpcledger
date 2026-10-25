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
  Mail
} from 'lucide-react';

interface ModuleDescription {
  id: string;
  title: string;
  category: 'HR & Payroll' | 'Finance & Banking' | 'Governance & DAK' | 'Procurement & Assets';
  tagline: string;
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
    category: 'Governance & DAK',
    tagline: 'Institutional data collection and branch infrastructure questionnaires',
    description: 'Enables administrators to publish Google Forms-style surveys, mandatory annual infrastructure reports, and inspection audits directly to branches with full deadline tracking, supporting document attachments, and consolidated response analytics.',
    keyFeatures: [
      'Multi-format questions: Text, Number, Date, Yes/No, Multiple Choice, Dropdown, Checkbox, and File/Photo uploads',
      'Targeted branch assignment with mandatory completion enforcement and deadline alerts',
      'Branch draft saving and verified submission receipt generation',
      'Consolidated response matrix with branch comparison, completion status, and Excel/PDF export'
    ],
    workflow: 'Admin Creates Form & Sets Deadlines ➔ Branch Receives & Fills Questionnaire ➔ Admin Audits Returns & Exports Matrix',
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
    category: 'Governance & Communication',
    tagline: 'Outward Dispatch workflow with document uploads and Head Office duty tracking',
    description: 'Consolidated institutional communication terminal managing official outward dispatches, document uploads, postal consignment tracking, Head Office duty assignment, and compliance tracking.',
    keyFeatures: [
      'Outward dispatch register with unique reference generation, speed post tracking, and delivery receipts',
      'Upload original signed letters and supporting evidence documents',
      'Head Office duty tracking ensuring required actions remain Pending until explicitly completed',
      'Immutable audit trail and printable official dispatch compliance slips'
    ],
    workflow: 'Letter Uploaded ➔ Outward Dispatch Registered ➔ Head Office Duty Tracked (Pending until Action Recorded) ➔ Formal Completion with Evidence',
    primaryHref: '/dashboard/dispatch',
    primaryLabel: 'Open Communication Desk',
    reportHref: '/dashboard/reports',
    icon: Send,
    color: 'from-sky-400 via-indigo-500 to-purple-700',
    badge: 'Outward Dispatch'
  },
  {
    id: 'user_management',
    title: 'User Management & 2FA Security',
    category: 'Governance & DAK',
    tagline: 'RBAC clearance matrix, Two-Factor Authentication, and staff onboarding',
    description: 'Centralized security governance managing staff user credentials, duty clearance allocations, live Gmail SMTP OTP verification, orphaned auth backend cleanup, and institutional role hierarchies.',
    keyFeatures: [
      'Role-Based Access Control (Super Admin, Admin, Branch Authority, Staff User)',
      'Dual Two-Factor Authentication (Email OTP & TOTP) security enforcement across branches',
      'Single-click bulk user onboarding and designation assignment',
      'Automated backend orphan cleanup reconciling Firebase Auth with Firestore directory'
    ],
    workflow: 'Staff Onboarding ➔ Clearance Matrix Allocation ➔ 2FA Security Enforcement ➔ Active Audit Logging',
    primaryHref: '/dashboard/user-management',
    primaryLabel: 'User Management',
    reportHref: '/dashboard/reports',
    icon: ShieldCheck,
    color: 'from-blue-600 via-indigo-600 to-slate-900'
  },

  // HR & Payroll
  {
    id: 'salary',
    title: 'Salary Management & Audit Desk',
    category: 'HR & Payroll',
    tagline: 'Automated contract calculations, payroll verification, and bank transfers',
    description: 'Complete institutional payroll engine supporting base rates, contract allowances, extra benefits, PF deductions, TDS, net salary computations, and month-over-month audit comparison against base employment contracts.',
    keyFeatures: [
      'Automated calculation of basic salary, allowances, overtime, and statutory deductions',
      'Group-wise disbursement summaries and historical increment audit journals',
      'Electronic Bank Submission Sheets formatted for direct banking portal uploads',
      'Month-to-month variance audit highlighting pay increases and unverified changes'
    ],
    workflow: 'Attendance Finalized ➔ Payroll Generated & Reconciled ➔ HR/Branch Verification ➔ Bank File Disbursed',
    primaryHref: '/dashboard/salary',
    primaryLabel: 'Open Salary Hub',
    reportHref: '/dashboard/reports/salary-bill',
    icon: Wallet,
    color: 'from-emerald-400 via-emerald-600 to-teal-800'
  },
  {
    id: 'leaves',
    title: 'Leave Management Hub',
    category: 'HR & Payroll',
    tagline: 'Multi-tier authorization: Staff Requisition ➔ HR Review ➔ Branch Approval',
    description: 'Comprehensive leave administration tracking Casual Leave (CL), Medical Leave (ML), Leave Without Pay (LWP), and On-Duty (OD) allocations, automatic quota decrements, and direct payroll synchronization.',
    keyFeatures: [
      'Two-tier approval workflow: Stage 1 HR Review followed by Stage 2 Branch Final Authorization',
      'Staff leave balance ledger with real-time balance calculations and rollover rules',
      'Absence calendar providing bird’s-eye view of departmental staffing across dates',
      'Single-click synchronization transferring approved leave days directly into payroll sheets'
    ],
    workflow: 'Staff Application ➔ Stage 1 HR Verification ➔ Stage 2 Branch Approval ➔ Synchronized with Payroll',
    primaryHref: '/dashboard/leaves',
    primaryLabel: 'Open Leave Hub',
    reportHref: '/dashboard/reports/leave-data',
    icon: CalendarDays,
    color: 'from-sky-400 via-blue-500 to-indigo-700'
  },
  {
    id: 'attendance',
    title: 'Biometric Attendance & Live Machine Ingestion',
    category: 'HR & Payroll',
    tagline: 'Hardware log synchronization, Webhook ingestion, and monthly punch matrix',
    description: 'Connects institutional biometric time-clocks directly to SGPC Ledger via local SQL databases, direct device APIs, and push webhooks, providing real-time in/out punch tracking, unmapped employee matching, and monthly attendance sheets.',
    keyFeatures: [
      'Multi-brand biometric hardware compatibility (ZKTeco, Realtime, eSSL, local SQLite/SQL Server)',
      'Dedicated Unmapped Biometric Punch resolver to link unassigned machine IDs to staff roster',
      'Monthly employee punch matrix detailing daily check-in, check-out, duration, and overtime',
      'Live synchronization directly populating payroll attendance calculations without manual entry'
    ],
    workflow: 'Biometric Punch Logged on Device ➔ Pushed via Webhook/SQL ➔ Roster Mapped ➔ Payroll Sheet Auto-Updated',
    primaryHref: '/dashboard/attendance',
    primaryLabel: 'Attendance Desk',
    reportHref: '/dashboard/reports/attendance-sheet',
    icon: Fingerprint,
    color: 'from-cyan-400 via-teal-500 to-emerald-700',
    badge: 'Hardware Sync'
  },
  {
    id: 'staff_dossiers',
    title: 'Staff Dossier & Credential Archives',
    category: 'HR & Payroll',
    tagline: 'Permanent service record archive, DMC transcripts, and appointment verification',
    description: 'Institutional staff credential repository for uploading, auditing, and sealing official academic DMCs, joining reports, appointment orders, degree certificates, experience letters, and identity proofs.',
    keyFeatures: [
      'Categorized digital service books for each employee on the institutional roster',
      'Formal Verification Desk where designated auditors review and officially seal submitted credentials',
      'Data correction requisition workflow allowing staff to request profile updates with administrative sign-off',
      'Master credential search across all branches by roll number, issue date, or document category'
    ],
    workflow: 'Staff Submits Credential Document ➔ Verification Queue ➔ Auditor Seals Record ➔ Permanent Dossier Log',
    primaryHref: '/dashboard/staff-documents',
    primaryLabel: 'Staff Dossier Hub',
    reportHref: '/dashboard/reports/employee-list',
    icon: GraduationCap,
    color: 'from-indigo-400 via-purple-600 to-violet-800'
  },

  // Finance & Banking
  {
    id: 'advances',
    title: 'Advances & Expense Management',
    category: 'Finance & Banking',
    tagline: 'Institutional petty cash requisitions, bill adjustments, and liability tracking',
    description: 'End-to-end advance requisition and expense adjustment engine enforcing strict audit controls on organizational cash disbursements, receipts submission, and monthly financial reconciliations.',
    keyFeatures: [
      'Beneficiary-specific advance disbursement with purpose and repayment schedule tracking',
      'Expense bill adjustment workflow with image/document upload verification',
      'Definitive monthly summary statements balancing initial cash, advances, expenses, and closing cash',
      'Automated liability alerts flagging outstanding advances exceeding institutional grace periods'
    ],
    workflow: 'Advance Requisition ➔ Fund Disbursement ➔ Expense Bills Submitted ➔ Monthly Ledger Adjustment',
    primaryHref: '/dashboard/advances',
    primaryLabel: 'Open Advances Hub',
    reportHref: '/dashboard/reports/outstanding-advances',
    icon: HandCoins,
    color: 'from-teal-400 via-emerald-500 to-green-700'
  },
  {
    id: 'accounts',
    title: 'Accounts & Day Book Ledger',
    category: 'Finance & Banking',
    tagline: 'Double-entry cash book, voucher numbering, and running liquidity',
    description: 'Comprehensive financial accounting module providing double-entry voucher logging, day book journal registers, debit/credit voucher flows, and institutional balance sheet ledgers.',
    keyFeatures: [
      'Chronological Day Book recording all cash and banking inflows and outflows',
      'Voucher sequence generator maintaining sequential audit trails across financial years',
      'Account head categorization for transparent institutional audit inspections',
      'Income vs Expenditure statements with real-time liquidity and bank balance summaries'
    ],
    workflow: 'Transaction Occurs ➔ Double-Entry Voucher Generated ➔ Day Book Updated ➔ Monthly Statement Reconciled',
    primaryHref: '/dashboard/accounts',
    primaryLabel: 'Open Accounts Desk',
    reportHref: '/dashboard/reports/monthly-summary',
    icon: Building2,
    color: 'from-blue-500 via-indigo-700 to-slate-900'
  },
  {
    id: 'fees',
    title: 'Fee Management & Collections',
    category: 'Finance & Banking',
    tagline: 'Student fee receipts, head-wise collection, and concession records',
    description: 'Manages student fee collections, automated official receipt numbering, installment scheduling, head-wise ledger allocation, and outstanding dues tracking for schools and colleges.',
    keyFeatures: [
      'Instant fee receipt generation with multi-payment mode support (Cash, UPI, Cheque, Bank Transfer)',
      'Custom fee structures with configurable heads (Tuition, Transport, Building Fund, Library)',
      'Concession and scholarship tracking with administrative verification',
      'Class-wise and term-wise collection summary reports with outstanding balances'
    ],
    workflow: 'Fee Structure Configured ➔ Student Payment Received ➔ Verified Receipt Issued ➔ Head Allocation Updated',
    primaryHref: '/dashboard/fee-management',
    primaryLabel: 'Fee Management',
    reportHref: '/dashboard/reports/class-fee-summary',
    icon: Receipt,
    color: 'from-rose-400 via-pink-500 to-rose-700'
  },
  {
    id: 'budgets',
    title: 'Budget Builder & Variance Forecasting',
    category: 'Finance & Banking',
    tagline: 'Quarterly fiscal allotments, utilization tracking, and predictive forecasting',
    description: 'Fiscal planning workbench allowing central administrators and branch heads to prepare, evaluate, and track departmental budget allocations against actual expenditures.',
    keyFeatures: [
      'Head-wise budget formulation with quarterly and annual allocation targets',
      'Real-time utilization monitoring comparing current expenditures against sanctioned limits',
      'AI predictive variance modeling alerting leadership of potential budget overruns',
      'Formal variance reports for SGPC financial oversight committees'
    ],
    workflow: 'Budget Proposal Created ➔ Central Approval ➔ Allotment Activated ➔ Real-Time Variance Monitored',
    primaryHref: '/dashboard/budgets',
    primaryLabel: 'Open Budgets Hub',
    reportHref: '/dashboard/reports/advance-summary',
    icon: PieChart,
    color: 'from-violet-400 via-purple-600 to-indigo-800'
  },

  // Procurement & Assets
  {
    id: 'procurement',
    title: 'Procurement & Bill Workflow',
    category: 'Procurement & Assets',
    tagline: 'Quotation audits, purchase orders, bill approvals, and vendor ledgers',
    description: 'Manages institutional purchasing protocols, purchase requisitions, quotation comparative tables, formal purchase orders, delivery inspections, and vendor payment clearances.',
    keyFeatures: [
      'Multi-quotation comparison matrices ensuring transparent pricing compliance',
      'Tiered purchase approval workflow based on transaction monetary thresholds',
      'Vendor management register with GSTIN, PAN, and banking verification',
      'Digital bill evidence archive storing scanned tax invoices and delivery challans'
    ],
    workflow: 'Requisition Filed ➔ Quotations Compared ➔ Purchase Order Issued ➔ Invoice Audited & Cleared',
    primaryHref: '/dashboard/bill-management',
    primaryLabel: 'Open Purchases',
    reportHref: '/dashboard/reports/bills',
    icon: ClipboardCheck,
    color: 'from-amber-400 via-orange-500 to-amber-700'
  },
  {
    id: 'inventory',
    title: 'Inventory & Store Ledger',
    category: 'Procurement & Assets',
    tagline: 'Stock inward/outward records, deadstock classification, and departmental consumption',
    description: 'Controls institutional physical assets, consumable supplies, and branch store allocations with serial tracking, stock inward registers, departmental issue slips, and stock valuation.',
    keyFeatures: [
      'Inward material inspection logging against purchase orders and vendor challans',
      'Departmental requisition slips and store issue authorizations',
      'Deadstock and unserviceable asset registry for periodic board write-offs',
      'Low-stock threshold alerts preventing supply shortages across branches'
    ],
    workflow: 'Goods Received at Store ➔ Inspection & Inward Entry ➔ Departmental Issue Slip ➔ Stock Balance Updated',
    primaryHref: '/dashboard/inventory',
    primaryLabel: 'Open Inventory',
    reportHref: '/dashboard/store',
    icon: Warehouse,
    color: 'from-orange-400 via-amber-600 to-orange-800'
  }
];

const CATEGORIES = [
  'All Modules',
  'Governance & DAK',
  'HR & Payroll',
  'Finance & Banking',
  'Procurement & Assets'
] as const;

export function SystemDescriptionHub() {
  const [selectedCategory, setSelectedCategory] = React.useState<string>('All Modules');
  const [searchQuery, setSearchQuery] = React.useState<string>('');

  const filteredModules = React.useMemo(() => {
    return MODULE_DESCRIPTIONS.filter(mod => {
      const matchesCategory = selectedCategory === 'All Modules' || mod.category === selectedCategory;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch = !q || (
        mod.title.toLowerCase().includes(q) ||
        mod.tagline.toLowerCase().includes(q) ||
        mod.description.toLowerCase().includes(q) ||
        mod.keyFeatures.some(f => f.toLowerCase().includes(q))
      );
      return matchesCategory && matchesSearch;
    });
  }, [selectedCategory, searchQuery]);

  return (
    <div className="space-y-8 animate-in fade-in duration-500 text-slate-900 dark:text-slate-100">
      {/* Executive Header Banner */}
      <div className="relative overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-8 md:p-12 border border-slate-800 shadow-2xl">
        <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
          <Layers className="h-64 w-64" />
        </div>
        
        <div className="relative z-10 max-w-4xl space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-primary/20 text-primary-foreground border-primary/30 font-black text-[10px] uppercase tracking-widest px-3 py-1">
              <BookOpen className="h-3 w-3 mr-1.5" />
              Institutional Architecture Manual
            </Badge>
            <Badge variant="outline" className="text-white/80 border-white/20 font-black text-[10px] uppercase tracking-widest px-3 py-1">
              Fiscal Year 2026-27
            </Badge>
          </div>

          <h1 className="text-3xl md:text-5xl font-black tracking-tight text-white leading-tight">
            SGPC Ledger System &amp; Module Directory
          </h1>
          <p className="text-slate-300 text-sm md:text-base font-medium leading-relaxed max-w-3xl">
            A comprehensive reference guide for all core modules, workflows, compliance standards, and administrative operations deployed across the SGPC institutional ecosystem.
          </p>

          <div className="flex flex-wrap items-center gap-6 pt-2 text-xs font-bold text-slate-300">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>12 Integrated Core Modules</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-sky-400" />
              <span>Multi-Tier Audit Verification</span>
            </div>
            <div className="flex items-center gap-2">
              <Fingerprint className="h-4 w-4 text-amber-400" />
              <span>Live Biometric Hardware Ingestion</span>
            </div>
            <div className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-purple-400" />
              <span>Automated Communication &amp; DAK</span>
            </div>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white/80 dark:bg-slate-900/80 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 backdrop-blur-md shadow-sm">
        {/* Category Pills */}
        <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {CATEGORIES.map(cat => {
            const isActive = selectedCategory === cat;
            return (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`h-9 px-3.5 rounded-xl font-black text-xs transition-all whitespace-nowrap ${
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

        {/* Search Input */}
        <div className="relative w-full md:w-80">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Search module, feature, or workflow..."
            className="pl-9 h-9 rounded-xl bg-slate-100/80 dark:bg-slate-800/80 border-none font-bold text-xs"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {/* Module Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {filteredModules.map((mod) => {
          const Icon = mod.icon;
          return (
            <Card
              key={mod.id}
              className="group rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 hover:shadow-xl transition-all duration-300 overflow-hidden flex flex-col justify-between"
            >
              <CardHeader className="p-6 pb-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className={`h-11 w-11 rounded-2xl bg-gradient-to-br ${mod.color} text-white flex items-center justify-center shadow-md`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                        {mod.category}
                      </div>
                      <CardTitle className="text-xl font-black tracking-tight text-foreground group-hover:text-primary transition-colors">
                        {mod.title}
                      </CardTitle>
                    </div>
                  </div>

                  {mod.badge && (
                    <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px] font-black uppercase px-2.5 py-0.5">
                      {mod.badge}
                    </Badge>
                  )}
                </div>

                <p className="text-xs font-bold text-primary">
                  {mod.tagline}
                </p>

                <CardDescription className="text-xs font-medium text-slate-600 dark:text-slate-300 leading-relaxed">
                  {mod.description}
                </CardDescription>
              </CardHeader>

              <CardContent className="p-6 pt-0 space-y-4">
                {/* Workflow process indicator */}
                <div className="p-3 rounded-2xl bg-slate-100/70 dark:bg-slate-800/60 border border-slate-200/50 dark:border-slate-700/50 space-y-1">
                  <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    <Workflow className="h-3 w-3 text-primary" />
                    <span>Operational Flow</span>
                  </div>
                  <p className="text-[11px] font-bold text-slate-800 dark:text-slate-200 leading-snug">
                    {mod.workflow}
                  </p>
                </div>

                {/* Key Features Bullet List */}
                <div className="space-y-1.5">
                  <div className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    Key Capabilities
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
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
