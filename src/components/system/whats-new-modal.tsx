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
  features: { title: string; desc: string }[];
  actionLabel?: string;
  actionHref?: string;
}

const SLIDES: WhatsNewSlide[] = [
  {
    id: 'financial-engine',
    badge: 'SGPC Ledger 2.0 Core',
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
    actionHref: '/dashboard/general-ledger'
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
    actionHref: '/dashboard/bank-reconciliation'
  },
  {
    id: 'salary-desk',
    badge: 'Salary Desk 2.0',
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
    actionHref: '/dashboard/salary?tab=attendance'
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
    actionHref: '/dashboard/school-programs/academic-enrichment'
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

  const slide = SLIDES[currentSlideIndex];
  const Icon = slide.icon;

  const handleNext = () => {
    setCurrentSlideIndex((prev) => (prev < SLIDES.length - 1 ? prev + 1 : 0));
  };

  const handlePrev = () => {
    setCurrentSlideIndex((prev) => (prev > 0 ? prev - 1 : SLIDES.length - 1));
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
      <DialogContent className="max-w-3xl p-0 overflow-hidden border-amber-500/30 bg-slate-950 text-white shadow-2xl">
        {/* Header Ribbon */}
        <div className="relative px-6 py-4 border-b border-slate-800 bg-gradient-to-r from-slate-900 via-amber-950/40 to-slate-900 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400">
              <Sparkles className="h-5 w-5 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold tracking-wide text-white text-base">SGPC LEDGER 2.0</span>
                <Badge className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs uppercase px-2 py-0.5">
                  Latest Version
                </Badge>
              </div>
              <p className="text-xs text-amber-300/80 font-medium">
                Recent major upgrades and enhancements · ਪਿਛਲੇ ਮਹੀਨੇ ਦੀਆਂ ਨਵੀਆਂ ਵਿਸ਼ੇਸ਼ਤਾਵਾਂ
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <span>Slide</span>
            <span className="font-bold text-amber-400">{currentSlideIndex + 1}</span>
            <span>of {SLIDES.length}</span>
          </div>
        </div>

        {/* Slide Content */}
        <div className="p-6 space-y-6">
          {/* Card Hero */}
          <div className={`p-5 rounded-2xl border bg-gradient-to-br ${slide.accentBg}`}>
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                  <Icon className="h-6 w-6" />
                </div>
                <div>
                  <Badge variant="outline" className="text-xs uppercase font-semibold border-current/40 mb-1">
                    {slide.badge}
                  </Badge>
                  <h3 className="text-lg font-bold text-white tracking-tight">{slide.title}</h3>
                  <p className="text-xs text-amber-300 font-medium mt-0.5">{slide.punjabiTitle}</p>
                </div>
              </div>
            </div>
            <p className="mt-3 text-sm text-slate-300 leading-relaxed font-normal">
              {slide.summary}
            </p>
          </div>

          {/* Features Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {slide.features.map((feat, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800/80 hover:border-slate-700 transition flex items-start gap-3"
              >
                <div className="mt-0.5 text-amber-400 shrink-0">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-200">{feat.title}</h4>
                  <p className="text-xs text-slate-400 mt-0.5 leading-snug">{feat.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer Navigation */}
        <div className="px-6 py-4 border-t border-slate-800 bg-slate-900/80 flex items-center justify-between">
          {/* Dots Indicator */}
          <div className="flex items-center gap-1.5">
            {SLIDES.map((_, idx) => (
              <button
                key={idx}
                onClick={() => setCurrentSlideIndex(idx)}
                className={`h-2 rounded-full transition-all ${
                  idx === currentSlideIndex
                    ? 'w-6 bg-amber-400'
                    : 'w-2 bg-slate-700 hover:bg-slate-500'
                }`}
                title={`Jump to slide ${idx + 1}`}
              />
            ))}
          </div>

          {/* Actions & Navigation Buttons */}
          <div className="flex items-center gap-2">
            {slide.actionHref && (
              <Link href={slide.actionHref} onClick={() => onOpenChange(false)}>
                <Button
                  size="sm"
                  variant="outline"
                  className="border-amber-500/40 text-amber-300 hover:bg-amber-500/10 text-xs gap-1.5"
                >
                  <span>{slide.actionLabel || 'Explore'}</span>
                  <ExternalLink className="h-3 w-3" />
                </Button>
              </Link>
            )}

            <Button
              size="sm"
              variant="ghost"
              onClick={handlePrev}
              className="text-slate-300 hover:text-white hover:bg-slate-800 h-8 w-8 p-0"
              title="Previous slide (Left Arrow)"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>

            <Button
              size="sm"
              onClick={handleNext}
              className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs h-8 px-3 gap-1"
              title="Next slide (Right Arrow)"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
