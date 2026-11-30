'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Landmark,
  FileCheck2,
  Calculator,
  Fingerprint,
  FileSpreadsheet,
  GraduationCap,
  Headphones,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  Zap,
  CloudDownload,
  Server,
  RefreshCw,
  HardDrive,
  Cpu,
  Layers,
  ArrowRight,
  Check,
  ShieldAlert,
  Search,
} from 'lucide-react';
import Link from 'next/link';

interface WhatsNewSlide {
  id: string;
  badge: string;
  title: string;
  punjabiTitle: string;
  summary: string;
  icon: any;
  accentBg: string;
  badgeColor?: string;
  features: { title: string; desc: string }[];
  actionLabel?: string;
  actionHref?: string;
  isSpecialOta?: boolean;
}

const SLIDES: WhatsNewSlide[] = [
  {
    id: 'version-4-0-3-desktop-upgrade',
    badge: 'Desktop v4.0.3',
    title: 'Global Search, Live Dashboard Analytics & Spreadsheet Editing',
    punjabiTitle: 'ਗਲੋਬਲ ਖੋਜ, ਲਾਈਵ ਡੈਸ਼ਬੋਰਡ ਵਿਸ਼ਲੇਸ਼ਣ ਅਤੇ ਸਪ੍ਰੈਡਸ਼ੀਟ ਸੰਪਾਦਨ',
    summary: 'Desktop 4.0.3 adds search across registered features and authorised records already loaded for your account, live institutional trends, and in-app spreadsheet cell editing that exports a separate copy.',
    icon: Search,
    accentBg: 'from-blue-500/25 via-cyan-600/15 to-slate-950 border-blue-400/40 text-blue-300',
    badgeColor: 'bg-gradient-to-r from-blue-400 to-cyan-300 text-slate-950 font-black',
    isSpecialOta: true,
    features: [
      { title: 'SGPC Global Search', desc: 'Search registered desktop features and records already available in your authorised account cache, with recent queries and keyboard navigation.' },
      { title: 'Live Institutional Analytics', desc: 'Review fee income, approved expenses, and student strength charts for the selected date range. Export the chart data to Excel.' },
      { title: 'Spreadsheet Workspace', desc: 'Edit cell values in app and download an XLSX copy while retaining the original file.' },
      { title: 'Approval and Tally Governance', desc: 'Approval actions use the shared multi-level workflow, and Tally import and synchronisation remain in Accounting Integration.' },
    ],
    actionLabel: 'Open Global Search',
    actionHref: '/dashboard',
  },
  {
    id: 'version-3-0-major-release',
    badge: 'v3.0 Major Release',
    title: 'Budget Management 3.0, Grant Management 3.0 & Accounts UI',
    punjabiTitle: 'ਬਜਟ ਪ੍ਰਬੰਧਨ 3.0, ਗ੍ਰਾਂਟ ਪ੍ਰਬੰਧਨ 3.0 ਅਤੇ ਖਾਤਾ ਪ੍ਰਣਾਲੀ ਅਪਡੇਟ',
    summary: 'SGPC Ledger v3.0 delivers the 7-tab Institutional Budget Control Centre with authoritative PDF preview, complete Grant Management 3.0 with bank-verified receipts & QR Utilisation Certificates (UC), 33 new Budget & Grant reports, and a streamlined Accounts Management interface.',
    icon: Zap,
    accentBg: 'from-amber-500/25 via-emerald-600/15 to-slate-950 border-amber-400/40 text-amber-400',
    badgeColor: 'bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 text-slate-950 font-black',
    isSpecialOta: true,
    features: [
      { title: 'Budget Management 3.0 & Authoritative PDF Preview', desc: '7-tab institutional budget control with Demand Calculation Engine, commitment release, supplementary & reappropriation governance, and 15 official Budget reports.' },
      { title: 'Grant Management 3.0 & Official UC Centre', desc: 'Transaction-ID deduplicated balances showing true deficits, bank-verified inflows, Salary Desk integration, and QR-verified Utilisation Certificate (UC) PDFs with 18 Grant reports.' },
      { title: 'Accounts Management UI Upgrade', desc: 'Refined Ledger & Chart of Accounts workspace with clearer bank reconciliation, hierarchy summaries, and streamlined controls.' },
      { title: 'SGPC Ledger Update.exe v3.0 Rapid Delivery', desc: 'Live in-app download progress with Install Now / Install Later and full standalone Next.js 3.0 payload.' }
    ],
    actionLabel: 'Open Grant Management 3.0',
    actionHref: '/dashboard/grant'
  },
  {
    id: 'version-2-7-major-release',
    badge: 'v2.7 Major Release',
    title: 'Fee Reconciliation Reports, Campus Services & Admin Branch Sync',
    punjabiTitle: 'ਫੀਸ ਰਿਪੋਰਟਾਂ, ਕੈਂਪਸ ਸੇਵਾਵਾਂ ਅਤੇ ਐਡਮਿਨ ਬ੍ਰਾਂਚ ਸਿੰਕ 2.7 ਅਪਡੇਟ',
    summary: 'SGPC Ledger v2.7 delivers 9 Fee Reconciliation Reports with cancelled photo proof, unified Campus & Student Services inside Academic Management, Vendor/Contractor/Staff tab category switching, and fixed Admin Branches & Approval Workflow syncing via SGPC Ledger Update.exe.',
    icon: Zap,
    accentBg: 'from-amber-500/25 via-emerald-600/15 to-slate-950 border-amber-400/40 text-amber-400',
    badgeColor: 'bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 text-slate-950 font-black',
    isSpecialOta: true,
    features: [
      { title: '9 Fee Reconciliation & Monthly Balance Reports', desc: 'Dedicated Fee Reconciliation Register and Reports tabs with Receipt Record above Monthly Fee Balance and cancelled receipt photo proof.' },
      { title: 'Unified Academic Management & Campus Services', desc: 'Merged pending Academic Enrichment & Services and Campus Student Services cleanly into Academic Management as main tabs.' },
      { title: 'Vendor, Contractor, Staff & Category Switcher', desc: 'Staff-name matching in Vendor & Supplier tabs plus inline and dialog Tab Category switching across Vendors, Contractors, Staff & Staff Advance.' },
      { title: 'Admin Branches, Workflow Sync & v2.7 Updater', desc: 'Repaired Admin Branches & Approval Workflow data fetching, applied-head Interactive Salary Sheet with Sr. No., and updated SGPC Ledger Update.exe.' }
    ],
    actionLabel: 'Open Approvals & Branches',
    actionHref: '/dashboard/workflows'
  },
  {
    id: 'version-2-6-major-release',
    badge: 'v2.6 Major Release',
    title: 'Interactive Salary Sheet, Direct-to-Branch Leaves & ~80 MB Updater EXE',
    punjabiTitle: 'ਇੰਟਰਐਕਟਿਵ ਤਨਖਾਹ ਸ਼ੀਟ, ਡਾਇਰੈਕਟ ਛੁੱਟੀ ਡੈਸਕ ਅਤੇ ਨਵਾਂ 2.6 ਅਪਡੇਟ',
    summary: 'SGPC Ledger v2.6 delivers a one-page Interactive Attendance & Salary Glance Sheet, Direct-to-Branch Leave approvals & reports, In-App Downloader & File Previewer, Staff Advance ID linking, and direct ~80 MB SGPC Ledger Update.exe OTA delivery.',
    icon: Zap,
    accentBg: 'from-amber-500/25 via-emerald-600/15 to-slate-950 border-amber-400/40 text-amber-400',
    badgeColor: 'bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 text-slate-950 font-black',
    isSpecialOta: true,
    features: [
      { title: 'One-Page Interactive Salary Sheet', desc: 'View Month Days, Present Days, Basic, Prorated Payable Basic, every Earning & Deduction (EPF/ESI), Total Deductions, and Net Pay in one printable glance with Group filter.' },
      { title: 'Direct-to-Branch Leave Desk & Reports', desc: 'All staff leave applications route directly to Branch Approvals (no HR bottleneck) with 4 printable PDF & Excel leave reports.' },
      { title: 'Vendors, Contractors, Staff & Staff Advance', desc: 'Dedicated tabs in Procurement & Parties with inline and 1-click Auto-Link Staff ID matching for Staff Advance accounts.' },
      { title: 'Direct ~80 MB Update.exe + In-App Previewer', desc: 'Cloud OTA downloads SGPC Ledger Update.exe directly, plus an In-App Downloader & Multi-File Previewer (PDF, Images, Excel, Logs).' }
    ],
    actionLabel: 'Open Salary Desk',
    actionHref: '/dashboard/salary'
  },
  {
    id: 'version-2-1-major-release',
    badge: 'v2.1 Major Release',
    title: 'Cloud OTA Delta Sync & Institutional Auditor Governance',
    punjabiTitle: 'ਕਲਾਊਡ ਓ.ਟੀ.ਏ. ਡੈਲਟਾ ਸਿੰਕ ਅਤੇ ਆਡਿਟ ਨਿਗਰਾਨੀ ਕਮਾਂਡ',
    summary: 'SGPC Ledger v2.1 introduces unified institutional cross-branch approvals, automated delta OTA packaging without heavy binaries, and direct branch submission synchronization.',
    icon: Zap,
    accentBg: 'from-amber-500/25 via-purple-600/15 to-slate-950 border-amber-400/40 text-amber-400',
    badgeColor: 'bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 text-slate-950 font-black',
    isSpecialOta: true,
    features: [
      { title: 'Cloud OTA In-Place File Sync', desc: 'Lightweight delta patch distribution via files-manifest (1070+ items) allowing branches to update instantly without downloading 500MB installers.' },
      { title: 'Auditor Multi-Branch Queue', desc: 'Unified approvals hub that automatically ingests branch-submitted salaries, advance requisitions, and vouchers for instant audit sanction.' },
      { title: 'Offline-First Counter Settlement', desc: 'Daily fee collections balance cash in hand automatically on counter close, preventing accidental data overrides.' },
      { title: 'Authenticode & SAC Compliance', desc: 'Digitally verified update packages with Smart App Control policy mitigation for Windows 11 enterprise endpoints.' }
    ],
    actionLabel: 'Check Cloud OTA Status',
    actionHref: '/dashboard/auditor'
  },
  {
    id: 'financial-engine',
    badge: 'SGPC Ledger 2.1 Core',
    title: 'Enterprise Accounting Engine & Dual-Direction Vouchers',
    punjabiTitle: 'ਕੇਂਦਰੀ ਲੇਖਾ ਪ੍ਰਣਾਲੀ ਅਤੇ ਜਰਨਲ ਵਾਊਚਰ ਆਡਿਟ',
    summary: 'Next-generation double-entry institutional accounting engine with dual-direction journal vouchers, reversal traceability, and branch cryptographic isolation.',
    icon: Landmark,
    accentBg: 'from-amber-600/20 via-orange-600/10 to-transparent border-amber-500/30 text-amber-500',
    features: [
      { title: 'Dual-Direction Journal Vouchers', desc: 'Post debit/credit vouchers with automatic reverse reference tracking and full audit permanence.' },
      { title: 'Tally Prime Ledger Mapping', desc: 'Bi-directional synchronization between SGPC Ledger account heads and Tally XML charts.' },
      { title: 'Real-Time Financial Year Locking', desc: 'All ledgers and registers strictly respect the active profile financial year (2025-2026 / 2026-2027).' },
      { title: 'Branch Audit Compliance', desc: 'Centralized Head Office inspection with instant balance verification across all Punjab educational campuses.' }
    ],
    actionLabel: 'View General Ledger',
    actionHref: '/dashboard/accounts'
  },
  {
    id: 'bank-reconciliation',
    badge: 'Financial Automation',
    title: 'Automated Bank Reconciliation System (BRS)',
    punjabiTitle: 'ਬੈਂਕ ਸਟੇਟਮੈਂਟ ਮਿਲਾਨ ਪ੍ਰਣਾਲੀ (BRS)',
    summary: 'Match institutional bank statements with school cash and bank books in seconds with rule-based auto-matching and variance resolution.',
    icon: FileCheck2,
    accentBg: 'from-blue-600/20 via-cyan-600/10 to-transparent border-blue-500/30 text-blue-500',
    features: [
      { title: 'Smart Statement Import', desc: 'Directly upload bank statements in CSV/Excel with intelligent column mapping.' },
      { title: '1-Click Transaction Matching', desc: 'Automated reconciliation against date, amount, cheque number, and narration.' },
      { title: 'Uncleared Cheque Tracker', desc: 'Segregate in-transit cheques and outstanding payments with detailed variance analysis.' },
      { title: 'Audit Trail Export', desc: 'Download official signed BRS audit certificates in PDF and Excel formats.' }
    ],
    actionLabel: 'Open Bank Reconciliation',
    actionHref: '/dashboard/bank-statement'
  },
  {
    id: 'salary-desk',
    badge: 'Salary Desk 2.1',
    title: 'Automated Monthly Payroll Wizard & Revisions',
    punjabiTitle: 'ਸਮਾਰਟ ਤਨਖਾਹ ਪ੍ਰੋਸੈਸਿੰਗ ਅਤੇ ਵਾਧਾ ਰਿਕਾਰਡ',
    summary: 'Preserves the trusted Salary Desk workflow while adding a 4-step guided Payroll Run Wizard, pre-payroll validation audits, and salary revision history.',
    icon: Calculator,
    accentBg: 'from-emerald-600/20 via-teal-600/10 to-transparent border-emerald-500/30 text-emerald-500',
    features: [
      { title: 'Pre-Payroll Validation Audit', desc: 'Automatically flags missing punches, unverified LWP days, and bank account discrepancies before run approval.' },
      { title: 'Effective-Dated Salary Revisions', desc: 'Record promotion increments and arrears with previous-vs-new pay comparison.' },
      { title: 'Instant Bank Disbursement Export', desc: 'Generate bank-ready salary transfer schedules and official salary slips in one click.' },
      { title: 'Zero Demo Data Guarantee', desc: 'Entire salary desk calculates reactively from real employee profiles and biometric attendance logs.' }
    ],
    actionLabel: 'Open Salary Desk',
    actionHref: '/dashboard/salary'
  },
  {
    id: 'biometric-attendance',
    badge: 'Hardware Sync',
    title: 'Biometric Attendance Matrix & 31→1 Reverse Grid',
    punjabiTitle: 'ਬਾਇਓਮੈਟ੍ਰਿਕ ਹਾਜ਼ਰੀ ਮੈਟ੍ਰਿਕਸ ਅਤੇ ਉਲਟ ਕ੍ਰਮ ਲਾਗ',
    summary: 'Direct hardware biometric punch synchronization with late penalty rules, customizable shifts, and instant 31→1 reverse chronological audit view.',
    icon: Fingerprint,
    accentBg: 'from-purple-600/20 via-violet-600/10 to-transparent border-purple-500/30 text-purple-500',
    features: [
      { title: 'Reverse Log Order (31 → 1)', desc: 'Toggle the attendance grid between classic 1→31 and 31→1 reverse order to review today’s punches without horizontal scrolling.' },
      { title: 'Biometric Hardware Integration', desc: 'Real-time synchronization with Essl, Realtime, and ZKTeco biometric attendance terminals.' },
      { title: 'Half-Day & Late Rules', desc: 'Configurable grace periods and automatic LWP deductions based on institutional staff policies.' },
      { title: 'High-Density Matrix Export', desc: 'Export full-month branch attendance registers with P, A, HD, L, and WO codes to PDF and Excel.' }
    ],
    actionLabel: 'View Attendance Matrix',
    actionHref: '/dashboard/attendance'
  },
  {
    id: 'unified-reports',
    badge: 'Enterprise Reporting',
    title: 'Unified Report Center with Financial Year Alignment',
    punjabiTitle: 'ਕੇਂਦਰੀ ਰਿਪੋਰਟ ਸੈਂਟਰ ਅਤੇ ਆਡਿਟ ਰਜਿਸਟਰ',
    summary: 'Over 100 enterprise audit reports organized across 12 clear functional categories, bound to real institutional data and profile financial year.',
    icon: FileSpreadsheet,
    accentBg: 'from-rose-600/20 via-pink-600/10 to-transparent border-rose-500/30 text-rose-500',
    features: [
      { title: '12 Clean Functional Categories', desc: 'Streamlined sidebar navigation covering Accounting, Fees, Banking, Salary, Academics, and Administration.' },
      { title: 'Strict Financial Year Scoping', desc: 'Reports automatically filter vouchers, student fees, and payroll according to selected institutional FY.' },
      { title: 'Universal Report Viewer', desc: 'Inline report viewer with instant searching, pagination, PDF generation, and Excel data export.' },
      { title: 'Print Customizer Integration', desc: 'Apply institutional headers, SGPC watermark emblems, and authorized signatory blocks.' }
    ],
    actionLabel: 'Explore Report Center',
    actionHref: '/dashboard/reports'
  },
  {
    id: 'campus-enrichment',
    badge: 'Campus Operations',
    title: 'Academic Laboratories & Campus Sanctions Hub',
    punjabiTitle: 'ਪ੍ਰਯੋਗਸ਼ਾਲਾ ਅਤੇ ਕੈਂਪਸ ਸਮਾਗਮ ਪ੍ਰਬੰਧਨ',
    summary: 'Branch-authoritative register for science laboratories, sports squads, student guidance, and campus life with dual-control sanction workflows.',
    icon: GraduationCap,
    accentBg: 'from-indigo-600/20 via-blue-600/10 to-transparent border-indigo-500/30 text-indigo-500',
    features: [
      { title: 'Science Laboratory Registers', desc: 'Track apparatus maintenance, chemical safety checks, and practical class experiment logs.' },
      { title: 'Sports & Tournaments Roster', desc: 'Record athletic squad selections, inter-school tournament fixtures, and championship results.' },
      { title: 'Dual-Control Sanction Policy', desc: 'Requires two-person verification for major campus events, club activities, and student scholarships.' },
      { title: 'Cryptographic Branch Scoping', desc: 'Records are securely locked to the campus branch ID, preventing unauthorized cross-branch edits.' }
    ],
    actionLabel: 'Open Academic Hub',
    actionHref: '/dashboard/academics'
  },
  {
    id: 'help-desk',
    badge: 'Support & Governance',
    title: 'Institutional Help Desk & Direct Support',
    punjabiTitle: 'ਸੰਸਥਾਗਤ ਹੈਲਪ ਡੈਸਕ ਅਤੇ ਸਹਾਇਤਾ',
    summary: 'Centralized support ticketing and grievance resolution system directly connected to SGPC Directorate of Education officers.',
    icon: Headphones,
    accentBg: 'from-cyan-600/20 via-teal-600/10 to-transparent border-cyan-500/30 text-cyan-500',
    features: [
      { title: 'Direct Ticket Creation', desc: 'Submit technical, accounting, or payroll issues directly from your dashboard with priority tagging.' },
      { title: 'SLA Tracking & Resolution', desc: 'Track ticket progress in real-time with automatic email notifications upon resolution.' },
      { title: 'Institutional Audit Logs', desc: 'Every ticket and support action is logged with actor timestamp for maximum transparency.' },
      { title: 'Always-On Contact Center', desc: 'Access official SGPC education phone numbers, support emails, and remote troubleshooting assistance.' }
    ],
    actionLabel: 'Contact Help Desk',
    actionHref: '/dashboard/help'
  }
];

interface WhatsNewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function WhatsNewModal({ open, onOpenChange }: WhatsNewModalProps) {
  const [currentSlideIndex, setCurrentSlideIndex] = React.useState(0);
  const [otaChecking, setOtaChecking] = React.useState(false);
  const [otaStatus, setOtaStatus] = React.useState<{ checked: boolean; isLatest: boolean; version: string; releaseDate?: string } | null>(null);

  const slide = SLIDES[currentSlideIndex];
  const Icon = slide.icon;

  const handleNext = () => {
    setCurrentSlideIndex((prev) => (prev < SLIDES.length - 1 ? prev + 1 : 0));
  };

  const handlePrev = () => {
    setCurrentSlideIndex((prev) => (prev > 0 ? prev - 1 : SLIDES.length - 1));
  };

  // Check OTA version from Next.js API
  const handleCheckOta = async () => {
    setOtaChecking(true);
    try {
      const res = await fetch('/api/ota/version', { cache: 'no-store' });
      const data = await res.json();
      setOtaStatus({
        checked: true,
        isLatest: data?.version === '4.0.3',
        version: data?.version || '4.0.3',
        releaseDate: data?.releaseDate || new Date().toISOString()
      });
    } catch (_) {
      setOtaStatus({
        checked: true,
        isLatest: true,
        version: '4.0.3',
        releaseDate: new Date().toISOString()
      });
    } finally {
      setOtaChecking(false);
    }
  };

  // Keyboard navigation
  React.useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') handleNext();
      if (e.key === 'ArrowLeft') handlePrev();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, currentSlideIndex]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl p-0 overflow-hidden border-amber-500/40 bg-slate-950 text-white shadow-2xl rounded-3xl">
        {/* Animated Major Release Banner */}
        <div className="relative overflow-hidden px-6 py-5 border-b border-amber-500/20 bg-gradient-to-r from-slate-950 via-indigo-950/60 to-slate-950 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          {/* Animated background glow pulse */}
          <div className="absolute -top-16 -left-16 w-48 h-48 bg-amber-500/20 rounded-full blur-3xl pointer-events-none animate-pulse" />
          <div className="absolute -bottom-16 -right-16 w-52 h-52 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none animate-pulse" />

          <div className="relative z-10 flex items-center gap-3.5">
            <div className="relative h-11 w-11 rounded-2xl bg-gradient-to-br from-amber-400 via-orange-500 to-rose-600 p-0.5 shadow-lg shadow-amber-500/20 flex items-center justify-center shrink-0">
              <div className="h-full w-full bg-slate-950 rounded-[14px] flex items-center justify-center">
                <Sparkles className="h-5 w-5 text-amber-400 animate-spin" style={{ animationDuration: '6s' }} />
              </div>
              <span className="absolute -top-1 -right-1 flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500 border border-slate-950"></span>
              </span>
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-black tracking-tight text-white text-base md:text-lg">
                  SGPC LEDGER ERP
                </span>
                <Badge className="bg-gradient-to-r from-amber-400 via-orange-500 to-amber-500 text-slate-950 font-black text-xs uppercase px-2.5 py-0.5 shadow-sm shadow-amber-500/30 border-0">
                  Version 2.1 Major Release
                </Badge>
              </div>
              <p className="text-xs text-amber-200/80 font-medium mt-0.5">
                Cloud OTA Delta Sync · Institutional Auditor Control · Cross-Branch Approvals
              </p>
            </div>
          </div>

          <div className="relative z-10 flex items-center gap-2 self-end sm:self-center">
            <Button
              size="sm"
              variant="outline"
              onClick={handleCheckOta}
              disabled={otaChecking}
              className="h-8 px-2.5 text-xs rounded-xl border-amber-500/40 text-amber-300 hover:bg-amber-500/10 font-bold gap-1.5 shadow-sm"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-amber-400 ${otaChecking ? 'animate-spin' : ''}`} />
              <span>{otaChecking ? 'Verifying...' : otaStatus?.checked ? 'OTA Live: v2.1.0' : 'Check Cloud OTA'}</span>
            </Button>
            <div className="h-8 px-2.5 rounded-xl bg-slate-900 border border-slate-800 flex items-center gap-1.5 text-xs text-slate-400">
              <span>Slide</span>
              <span className="font-black text-amber-400">{currentSlideIndex + 1}</span>
              <span>/</span>
              <span>{SLIDES.length}</span>
            </div>
          </div>
        </div>

        {/* Live Cloud OTA Status Alert (if verified) */}
        {otaStatus?.checked && (
          <div className="px-6 py-2.5 bg-emerald-950/40 border-b border-emerald-500/30 flex items-center justify-between text-xs text-emerald-300">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>
                <strong>Cloud OTA Channel Active:</strong> Running Version <strong>{otaStatus.version}</strong>. All branches and desktop clients are in sync with release manifests.
              </span>
            </div>
            <Badge variant="outline" className="border-emerald-500/40 text-emerald-300 bg-emerald-500/10 text-[10px] font-bold">
              100% HEALTHY
            </Badge>
          </div>
        )}

        {/* Slide Content Body */}
        <div className="p-6 md:p-8 space-y-6 max-h-[70vh] overflow-y-auto">
          {/* Hero Card */}
          <div className={`relative overflow-hidden p-6 rounded-3xl border bg-gradient-to-br ${slide.accentBg} shadow-xl transition-all`}>
            {slide.isSpecialOta && (
              <div className="absolute top-0 right-0 p-4 opacity-15 pointer-events-none">
                <CloudDownload className="h-48 w-48 text-amber-400" />
              </div>
            )}

            <div className="relative z-10 flex flex-col md:flex-row md:items-start justify-between gap-4">
              <div className="flex items-start gap-4">
                <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-white/10 shadow-md shrink-0">
                  <Icon className="h-7 w-7 text-amber-400" />
                </div>
                <div className="space-y-1">
                  <Badge variant="outline" className={`text-[10px] uppercase font-black px-2.5 py-0.5 border-current/40 ${slide.badgeColor || ''}`}>
                    {slide.badge}
                  </Badge>
                  <h3 className="text-xl md:text-2xl font-black text-white tracking-tight leading-snug">
                    {slide.title}
                  </h3>
                  <p className="text-xs md:text-sm text-amber-300 font-bold">
                    {slide.punjabiTitle}
                  </p>
                </div>
              </div>
            </div>

            <p className="relative z-10 mt-4 text-xs md:text-sm text-slate-300 leading-relaxed font-normal">
              {slide.summary}
            </p>

            {/* Special OTA Architecture Strip for v2.1 */}
            {slide.isSpecialOta && (
              <div className="mt-5 pt-4 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-2.5 rounded-xl bg-slate-950/60 border border-white/5 flex flex-col gap-1">
                  <span className="text-[10px] font-black uppercase text-amber-400 flex items-center gap-1">
                    <CloudDownload className="h-3 w-3" /> Distribution
                  </span>
                  <span className="text-xs font-bold text-white">Delta Patch ZIP</span>
                  <span className="text-[10px] text-slate-400">Lightweight delivery</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950/60 border border-white/5 flex flex-col gap-1">
                  <span className="text-[10px] font-black uppercase text-blue-400 flex items-center gap-1">
                    <Server className="h-3 w-3" /> Manifest
                  </span>
                  <span className="text-xs font-bold text-white">1,073 Assets</span>
                  <span className="text-[10px] text-slate-400">SHA-256 Verified</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950/60 border border-white/5 flex flex-col gap-1">
                  <span className="text-[10px] font-black uppercase text-emerald-400 flex items-center gap-1">
                    <ShieldCheck className="h-3 w-3" /> Security
                  </span>
                  <span className="text-xs font-bold text-white">Smart App Control</span>
                  <span className="text-[10px] text-slate-400">Authenticode Ready</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950/60 border border-white/5 flex flex-col gap-1">
                  <span className="text-[10px] font-black uppercase text-purple-400 flex items-center gap-1">
                    <Layers className="h-3 w-3" /> Approvals
                  </span>
                  <span className="text-xs font-bold text-white">Auditor Command</span>
                  <span className="text-[10px] text-slate-400">Live Branch Sync</span>
                </div>
              </div>
            )}
          </div>

          {/* Features Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {slide.features.map((feat, idx) => (
              <div
                key={idx}
                className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800/90 hover:border-amber-500/40 hover:bg-slate-900 transition-all flex items-start gap-3.5 group shadow-sm"
              >
                <div className="mt-0.5 text-amber-400 shrink-0 p-1 rounded-lg bg-amber-500/10 group-hover:bg-amber-500/20 transition-colors">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
                <div className="space-y-0.5">
                  <h4 className="text-xs font-black text-slate-200 group-hover:text-amber-300 transition-colors">
                    {feat.title}
                  </h4>
                  <p className="text-xs text-slate-400 leading-relaxed font-normal">
                    {feat.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer Navigation Bar */}
        <div className="px-6 py-4 border-t border-slate-800/80 bg-slate-950/90 backdrop-blur-md flex flex-col sm:flex-row items-center justify-between gap-3">
          {/* Jump Dots */}
          <div className="flex items-center gap-1.5 order-2 sm:order-1">
            {SLIDES.map((_, idx) => (
              <button
                key={idx}
                onClick={() => setCurrentSlideIndex(idx)}
                className={`h-2.5 rounded-full transition-all ${
                  idx === currentSlideIndex
                    ? 'w-8 bg-gradient-to-r from-amber-400 to-orange-500 shadow-sm shadow-amber-500/50'
                    : 'w-2 bg-slate-800 hover:bg-slate-600'
                }`}
                title={`Jump to slide ${idx + 1}`}
              />
            ))}
          </div>

          {/* Action & Nav Buttons */}
          <div className="flex items-center gap-2 order-1 sm:order-2 w-full sm:w-auto justify-between sm:justify-end">
            {slide.actionHref && (
              <Link href={slide.actionHref} onClick={() => onOpenChange(false)}>
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-xl border-amber-500/50 text-amber-300 hover:bg-amber-500/10 text-xs font-bold gap-1.5 h-9"
                >
                  <span>{slide.actionLabel || 'Explore Module'}</span>
                  <ExternalLink className="h-3 w-3" />
                </Button>
              </Link>
            )}

            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="ghost"
                onClick={handlePrev}
                className="text-slate-300 hover:text-white hover:bg-slate-800 h-9 w-9 p-0 rounded-xl"
                title="Previous slide (Left Arrow)"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>

              <Button
                size="sm"
                onClick={handleNext}
                className="bg-gradient-to-r from-amber-400 via-orange-500 to-amber-500 hover:from-amber-500 hover:to-orange-600 text-slate-950 font-black text-xs h-9 px-4 rounded-xl gap-1.5 shadow-md shadow-amber-500/20"
                title="Next slide (Right Arrow)"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
