'use client';

import { SpeedInsights } from '@vercel/speed-insights/next';

import React, { useState, useEffect } from 'react';
import { useTheme } from 'next-themes';
import Link from 'next/link';
import Image from 'next/image';
import { useUser } from '@/firebase';
import { Logo } from '@/components/icons/logo';
import { SystemDescriptionHub } from '@/components/dashboard/system-description-hub';
import { SchoolsDirectorySection } from '@/components/home/schools-directory-section';
import { CollegesDirectorySection } from '@/components/home/colleges-directory-section';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Sun,
  Moon,
  Send,
  Inbox,
  PieChart,
  Wallet,
  Users,
  Receipt,
  CreditCard,
  Scale,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  Lock,
  Building2,
  FileCheck2,
  QrCode,
  CalendarDays,
  Truck,
  Warehouse,
  GraduationCap,
  ExternalLink,
  ChevronRight,
  ShieldAlert,
  Fingerprint,
  Mail,
  MapPin,
  Phone,
  Laptop,
  Flame,
  Award,
  BookOpen,
  Menu,
  X,
  RefreshCw,
  FolderSync,
  Layers,
  Landmark,
  Activity,
  Check,
  Plus,
  Cpu,
  GitMerge,
  CheckCheck,
  AlertTriangle,
  Database,
  Coins,
  FileSpreadsheet
} from 'lucide-react';

export default function HomePage() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  const { user, loading } = useUser();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeLifecycleStage, setActiveLifecycleStage] = useState<number>(1);

  // Leadership portraits supplied for the homepage.
  const presidentPortrait = 'data:image/webp;base64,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';
  const secretaryEducationPortrait = '/secretary-education.jpg';


  const lifecycleStages = [
    {
      num: 1,
      title: 'Transaction Generated',
      punjabi: 'ਰਕਮ ਦਰਜ ਹੋਈ',
      desc: 'Branch records an expense, bill, or fee collection at source. Event payload captures amount, branch, party, payment mode and supporting proof.',
      icon: Receipt,
      tag: 'SOURCE STAGE'
    },
    {
      num: 2,
      title: 'Engine Receives Event',
      punjabi: 'ਇੰਜਣ ਨੂੰ ਪ੍ਰਾਪਤ',
      desc: 'Central Accounting Engine validates caller authentication, active financial year, branch authorization, and normalizes the payload.',
      icon: Cpu,
      tag: 'NORMALIZATION'
    },
    {
      num: 3,
      title: 'Validation & Approval',
      punjabi: 'ਪੜਤਾਲ ਤੇ ਪ੍ਰਵਾਨਗੀ',
      desc: 'Verifies required workflow thresholds (< ₹5,000 Admin approval vs >= ₹5,000 Secretary Education approval) and verifies the accounting period is open.',
      icon: ShieldCheck,
      tag: 'GOVERNANCE'
    },
    {
      num: 4,
      title: 'Duplicate Detection',
      punjabi: 'ਦੋਹਰੇ ਇੰਦਰਾਜ਼ ਦੀ ਜਾਂਚ',
      desc: 'Searches existing ledger and staging records using source module ID, voucher reference, and idempotency key to prevent accidental double-posting.',
      icon: CheckCheck,
      tag: 'IDEMPOTENCY'
    },
    {
      num: 5,
      title: 'Accounting Treatment',
      punjabi: 'ਲੇਖਾ ਵਰਗੀਕਰਨ',
      desc: 'Determines whether the event is an income, expense, asset, liability, receivable, payable, advance, or settlement as per institutional accounting standards.',
      icon: Scale,
      tag: 'CLASSIFICATION'
    },
    {
      num: 6,
      title: 'Tally Reconciliation',
      punjabi: 'ਟੈਲੀ ਮਿਲਾਨ',
      desc: 'Checks whether an equivalent entry already exists in imported Tally records. Matches identical transactions or flags amount/date discrepancies.',
      icon: GitMerge,
      tag: 'CROSS-VERIFICATION'
    },
    {
      num: 7,
      title: 'Journal Generation',
      punjabi: 'ਜਰਨਲ ਤਿਆਰੀ',
      desc: 'Generates balanced debit and credit ledger lines using approved Chart of Accounts. Mathematically verifies Sum(Debits) === Sum(Credits).',
      icon: FileSpreadsheet,
      tag: 'BALANCED LINES'
    },
    {
      num: 8,
      title: 'Official Ledger Posting',
      punjabi: 'ਵਹੀ-ਖਾਤੇ ਦਰਜ',
      desc: 'Posts the journal atomically to the Central Financial Ledger. Updates branch financial position, general ledger, day book, and trial balance.',
      icon: Database,
      tag: 'ATOMIC POST'
    },
    {
      num: 9,
      title: 'Cryptographic Audit Trail',
      punjabi: 'ਆਡਿਟ ਰਿਕਾਰਡ',
      desc: 'Stores immutable evidence of creator, approvers, timestamp, IP, Tally link, and stamps a public verification QR code on the voucher.',
      icon: QrCode,
      tag: 'FORENSIC AUDIT'
    }
  ];

  return (
    <div className="min-h-screen bg-[#f8fafc] dark:bg-[#00171f] text-slate-900 dark:text-slate-100 flex flex-col selection:bg-amber-500 selection:text-slate-950 font-sans font-bold antialiased overflow-x-hidden">
      
      {/* Background Decorative Gradients & Grid */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-amber-500/10 rounded-full blur-[140px]" />
        <div className="absolute top-1/3 -right-40 w-[30rem] h-[30rem] bg-orange-600/10 rounded-full blur-[160px]" />
        <div className="absolute -bottom-40 left-1/3 w-[32rem] h-[32rem] bg-amber-600/10 rounded-full blur-[180px]" />
        <div 
          className="absolute inset-0 opacity-[0.03] dark:opacity-[0.05]"
          style={{
            backgroundImage: `radial-gradient(rgba(148, 163, 184, 0.25) 1px, transparent 1px)`,
            backgroundSize: '32px 32px'
          }}
        />
      </div>

      {/* Top Banner for Active User Session */}
      {!loading && user && (
        <div className="relative z-50 bg-gradient-to-r from-amber-100 via-amber-50 to-amber-100 border-b border-amber-300 px-4 py-2.5 text-slate-900 dark:text-slate-100 shadow-sm">
          <div className="w-full max-w-[2560px] 3xl:max-w-[3440px] mx-auto px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-24 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
              <span className="font-bold text-amber-950">
                Active Session Detected ({user.email || 'Authorized Officer'}) • Multi-Branch Institutions Live · ਮਲਟੀ-ਬ੍ਰਾਂਚ ਸੰਸਥਾਵਾਂ ਲਾਈਵ
              </span>
            </div>
            <Link href="/dashboard">
              <Button size="sm" className="h-7 text-xs bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold gap-1 rounded-full shadow-md">
                Launch My Dashboard <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      )}

      {/* Global Navigation Bar (Clean, Responsive & High-Contrast) */}
      <header className="sticky top-0 z-40 w-full backdrop-blur-xl bg-white/95 dark:bg-[#00171f]/95 border-b border-slate-200/90 dark:border-white/10 shadow-sm text-slate-900 dark:text-slate-100">
        <div className="w-full max-w-[2560px] 3xl:max-w-[3440px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 h-20 flex items-center justify-between gap-3">
          
          {/* Brand Logo */}
          <Link href="/" className="shrink-0 transition-transform hover:scale-[1.02]">
            <Logo size="md" subtitleText="SINCE 2025" />
          </Link>

          {/* Streamlined Desktop Navigation Links (Fits cleanly without pushing action triggers) */}
          <nav className="hidden xl:flex items-center gap-2.5 2xl:gap-4 text-[11px] 2xl:text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 shrink min-w-0">
            <a href="#overview" className="hover:text-amber-700 dark:hover:text-amber-400 transition-colors whitespace-nowrap px-1.5 py-1">Overview</a>
            
            <a href="#accounting-engine" className="hover:text-amber-800 dark:text-amber-400 dark:hover:text-amber-300 transition-colors flex items-center gap-1 whitespace-nowrap text-amber-800 dark:text-amber-400 font-black px-1.5 py-1">
              <Cpu className="w-3.5 h-3.5 text-amber-500 animate-pulse" />
              <span>Accounting</span>
            </a>

            <a href="#communication-hub" className="hover:text-amber-700 dark:hover:text-amber-400 transition-colors flex items-center gap-1 whitespace-nowrap px-1.5 py-1">
              <Send className="w-3 h-3 text-orange-500" />
              <span>DAK Hub</span>
            </a>
            
            <a href="#budget-norms" className="hover:text-amber-700 dark:hover:text-amber-400 transition-colors flex items-center gap-1 whitespace-nowrap px-1.5 py-1">
              <span>SGPC Norms</span>
            </a>
            
            <a href="#modules" className="hover:text-amber-700 dark:hover:text-amber-400 transition-colors whitespace-nowrap px-1.5 py-1">ERP Suite</a>
            <a href="#academic" className="hover:text-amber-700 dark:hover:text-amber-400 transition-colors whitespace-nowrap px-1.5 py-1">Academic</a>
            
            <a href="#schools-directory" className="hover:text-amber-800 dark:hover:text-amber-300 transition-colors flex items-center gap-1 whitespace-nowrap text-amber-800 dark:text-amber-400 font-black px-1.5 py-1">
              <Building2 className="w-3.5 h-3.5 text-amber-600" />
              <span>Schools (53)</span>
            </a>
            <a href="#colleges-directory" className="hover:text-sky-700 dark:hover:text-sky-300 transition-colors flex items-center gap-1 whitespace-nowrap text-sky-800 dark:text-sky-300 font-black px-1.5 py-1"><GraduationCap className="w-3.5 h-3.5 text-sky-600" /><span>Our Colleges</span></a>

            <a href="#portals" className="hover:text-amber-700 dark:hover:text-amber-400 transition-colors whitespace-nowrap px-1.5 py-1">Portals</a>
          </nav>

          {/* Right Action Trigger (Always visible and priority-rendered) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 z-10">
            {/* Light / Dark Mode Toggle */}
            <button
              onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
              className="h-9 px-2.5 sm:px-3 rounded-xl border border-slate-300 dark:border-white/20 bg-slate-100 dark:bg-slate-800/90 text-slate-900 dark:text-amber-300 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-black flex items-center gap-1.5 transition-all shadow-sm"
              title={mounted && resolvedTheme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
              aria-label="Toggle Theme"
            >
              {mounted && resolvedTheme === 'dark' ? (
                <>
                  <Sun className="w-4 h-4 text-amber-400" />
                  <span className="font-black text-[11px] hidden md:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-slate-700 dark:text-amber-400" />
                  <span className="font-black text-[11px] hidden md:inline">Dark</span>
                </>
              )}
            </button>

            <a href="#schools-directory" className="hidden lg:inline-flex">
              <Button size="sm" className="h-9 rounded-xl border border-sky-600/40 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50 text-xs font-black gap-1.5 px-3">
                <Building2 className="w-3.5 h-3.5" /> Schools
              </Button>
            </a>
            <a href="#colleges-directory" className="hidden 2xl:inline-flex"><Button size="sm" className="h-9 rounded-xl border border-indigo-600/40 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-300 text-xs font-black gap-1.5 px-3"><GraduationCap className="w-3.5 h-3.5" /> Colleges</Button></a>

            <Link href="/pay" className="hidden sm:inline-flex">
              <Button size="sm" className="h-9 rounded-xl border border-amber-600/40 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-xs font-black gap-1.5 px-3">
                <CreditCard className="w-3.5 h-3.5" /> Fees
              </Button>
            </Link>

            <Link href="/school-enquiry" className="hidden sm:inline-flex">
              <Button size="sm" className="h-9 rounded-xl border border-emerald-600/40 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-xs font-black gap-1.5 px-3">
                <GraduationCap className="w-3.5 h-3.5" /> Enquiry
              </Button>
            </Link>

            <Link href="/verify" className="hidden 2xl:inline-flex">
              <Button size="sm" className="h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-amber-300 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-black gap-1.5 px-3">
                <QrCode className="w-3.5 h-3.5" /> Verify
              </Button>
            </Link>

            <Link href={user ? '/dashboard' : '/login'}>
              <Button size="sm" className="h-9 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-slate-950 dark:text-white font-black text-xs gap-1.5 px-3 sm:px-4 shadow-md shadow-amber-500/20">
                {user ? 'Dashboard' : 'Sign In'}
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>

            {/* Mobile/Compact Menu Button */}
            <button 
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="xl:hidden p-2 rounded-xl text-slate-800 dark:text-slate-200 font-black hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-300 dark:border-white/10 ml-1"
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Menu */}
        {mobileMenuOpen && (
          <div className="xl:hidden bg-white dark:bg-[#00171f] border-b border-slate-200 dark:border-amber-500/20 px-6 py-6 space-y-4 animate-in slide-in-from-top-4 duration-300 text-slate-900 dark:text-white">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-white/10">
              <span className="text-xs font-black uppercase text-slate-800 dark:text-slate-200">Theme</span>
              <button
                onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
                className="h-8 px-3 rounded-lg border border-slate-300 dark:border-white/20 bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-amber-300 text-xs font-bold flex items-center gap-1.5"
              >
                {mounted && resolvedTheme === 'dark' ? <><Sun className="w-3.5 h-3.5 text-amber-400" /> Light</> : <><Moon className="w-3.5 h-3.5 text-slate-700" /> Dark</>}
              </button>
            </div>
            <div className="flex flex-col gap-3 text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-300 font-bold">
              <a href="#overview" onClick={() => setMobileMenuOpen(false)} className="hover:text-amber-400 py-1">Overview (ਸੰਖੇਪ)</a>
              <a href="#accounting-engine" onClick={() => setMobileMenuOpen(false)} className="hover:text-amber-400 py-1 text-amber-300 flex items-center justify-between">
                <span>Accounting Engine (ਕੇਂਦਰੀ ਲੇਖਾ)</span>
                <Badge className="bg-amber-500/20 text-amber-300 text-[10px]">Core</Badge>
              </a>
              <a href="#communication-hub" onClick={() => setMobileMenuOpen(false)} className="hover:text-amber-400 py-1">DAK & Communication (ਡਾਕ ਹੱਬ)</a>
              <a href="#budget-norms" onClick={() => setMobileMenuOpen(false)} className="hover:text-amber-400 py-1">SGPC Standard Norms (46 ਬਜਟ ਮਦਾਂ)</a>
              <a href="#modules" onClick={() => setMobileMenuOpen(false)} className="hover:text-amber-400 py-1">ERP Overview (ਮੌਡਿਊਲ)</a>
              <a href="#academic" onClick={() => setMobileMenuOpen(false)} className="hover:text-amber-400 py-1">Academic Suite (ਵਿਦਿਅਕ ਪ੍ਰਬੰਧ)</a>
              <a href="#schools-directory" onClick={() => setMobileMenuOpen(false)} className="hover:text-amber-300 py-1 text-amber-300 flex items-center justify-between">
                <span>Schools Directory (53 ਸਕੂਲ ਡਾਇਰੈਕਟਰੀ)</span>
                <Badge className="bg-amber-500/20 text-amber-300 text-[10px]">53</Badge>
              </a>
              <a href="#colleges-directory" onClick={() => setMobileMenuOpen(false)} className="hover:text-sky-300 py-1 text-sky-300 flex items-center gap-2"><GraduationCap className="w-4 h-4" /> Our Colleges</a>
              <Link href="/pay" onClick={() => setMobileMenuOpen(false)} className="hover:text-sky-300 py-1 text-sky-400 flex items-center gap-1.5">
                <CreditCard className="w-4 h-4 text-sky-400" /> Online Fee Payment Portal (ਫੀਸ ਪੋਰਟਲ)
              </Link>
              <Link href="/school-enquiry" onClick={() => setMobileMenuOpen(false)} className="hover:text-emerald-300 py-1 text-emerald-300 flex items-center gap-1.5">
                <GraduationCap className="w-4 h-4 text-emerald-400" /> School Admission Enquiry (ਸਕੂਲ ਦਾਖਲਾ ਪੁੱਛਗਿੱਛ)
              </Link>
              <a href="#portals" onClick={() => setMobileMenuOpen(false)} className="hover:text-amber-400 py-1">Clearance Portals (ਲਾਗਇਨ ਪੋਰਟਲ)</a>
              <Link href="/verify" onClick={() => setMobileMenuOpen(false)} className="hover:text-amber-400 py-1 text-amber-300 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-amber-400" /> Verify Document (ਵਾਊਚਰ ਪੜਤਾਲ)
              </Link>
            </div>
            <div className="pt-4 border-t border-white/10 flex flex-col gap-2">
              <Link href="/login" onClick={() => setMobileMenuOpen(false)}>
                <Button className="w-full bg-amber-500 hover:bg-amber-600 text-slate-950 font-black">
                  Sign In to ERP Portal
                </Button>
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* Animated Homepage Accountability Tagline with Gurmukhi Punjabi */}
      <div
        className="sgpc-tagline-marquee relative z-20 overflow-hidden border-b border-amber-400/20 bg-gradient-to-r from-amber-100 via-amber-50 to-amber-100 border-b border-amber-300 text-amber-950 font-bold"
        role="region"
        aria-label="SGPC Ledger motto"
      >
        <div className="sgpc-tagline-track py-2">
          <div className="sgpc-tagline-group">
            <span className="sgpc-tagline-text font-bold">
              ੴ ਸ੍ਰੀ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫ਼ਤਹਿ • ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ • ਹਰ ਰੁਪਏ ਦਾ ਹਿਸਾਬ, ਹਰ ਵਿਦਿਆਰਥੀ ਦਾ ਭਵਿੱਖ — Accountable for Every Rupee, Every Student’s Future • ਪਾਰਦਰਸ਼ੀ ਲੇਖਾ • ਸੱਚਾ ਹਿਸਾਬ • ਨਿਰਪੱਖ ਪੜਤਾਲ
            </span>
            <span className="sgpc-tagline-separator text-amber-700 font-bold" aria-hidden="true">✦</span>
          </div>
          <div className="sgpc-tagline-group" aria-hidden="true">
            <span className="sgpc-tagline-text font-bold">
              ੴ ਸ੍ਰੀ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫ਼ਤਹਿ • ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ • ਹਰ ਰੁਪਏ ਦਾ ਹਿਸਾਬ, ਹਰ ਵਿਦਿਆਰਥੀ ਦਾ ਭਵਿੱਖ — Accountable for Every Rupee, Every Student’s Future • ਪਾਰਦਰਸ਼ੀ ਲੇਖਾ • ਸੱਚਾ ਹਿਸਾਬ • ਨਿਰਪੱਖ ਪੜਤਾਲ
            </span>
            <span className="sgpc-tagline-separator text-amber-400">✦</span>
          </div>
        </div>
      </div>

      {/* Hero Section */}
      <section id="overview" className="relative z-10 pt-14 pb-20 lg:pt-20 lg:pb-28 px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-24 w-full max-w-[2560px] 3xl:max-w-[3440px] mx-auto flex flex-col items-center text-center">
        
        {/* Supreme Sikh Institutional Header Badge */}
        <div className="inline-flex flex-wrap items-center justify-center gap-2 px-4 py-2 rounded-full bg-gradient-to-r from-amber-100 via-amber-50 to-amber-100 dark:from-amber-950/70 dark:via-amber-900/50 dark:to-amber-950/70 border border-amber-300 dark:border-amber-700/60 text-amber-950 dark:text-amber-200 shadow-md shadow-xl backdrop-blur-md mb-6 animate-in fade-in slide-in-from-bottom-3 duration-700">
          <Building2 className="w-4 h-4 text-amber-400" />
          <span className="text-xs font-black uppercase tracking-[0.16em]">
            ੴ ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ · ਕੇਂਦਰੀ ਲੇਖਾ ਪ੍ਰਣਾਲੀ (SGPC LEDGER)
          </span>
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
          <span className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
            ਮਲਟੀ-ਬ੍ਰਾਂਚ ਸੰਸਥਾਵਾਂ ਦਾ ਕੇਂਦਰੀ ਵਿੱਤੀ ਦਿਮਾਗ
          </span>
        </div>

        {/* Hero Title */}
        <h1 className="text-3xl sm:text-5xl lg:text-7xl font-black tracking-tight text-slate-950 dark:text-white max-w-5xl leading-[1.08] uppercase">
          Centralized Institutional ERP &{' '}
          <span className="bg-gradient-to-r from-amber-700 via-orange-600 to-amber-800 dark:from-amber-400 dark:via-orange-300 dark:to-amber-300 bg-clip-text text-transparent">
            Accounting Engine
          </span>
        </h1>

        {/* Gurmukhi Institutional Subtitle */}
        <div className="mt-4 inline-block px-4 py-1.5 rounded-2xl bg-amber-100/90 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700/60 text-amber-950 dark:text-amber-200 font-bold text-base sm:text-xl lg:text-2xl">
          ਕੇਂਦਰੀ ਸੰਸਥਾਗਤ ਈ.ਆਰ.ਪੀ. ਅਤੇ ਮੁਕੰਮਲ ਲੇਖਾ ਪ੍ਰਣਾਲੀ
        </div>

        {/* Institutional Accountability Tagline */}
        <p className="mt-5 max-w-4xl text-lg sm:text-2xl lg:text-3xl font-bold tracking-tight leading-snug text-center" aria-label="Accountable for Every Rupee, Every Student’s Future">
          <span className="text-amber-800 dark:text-amber-400">ਹਰ ਰੁਪਏ ਦਾ ਹਿਸਾਬ,</span>{' '}
          <span className="text-slate-950 dark:text-white">ਹਰ ਵਿਦਿਆਰਥੀ ਦਾ ਭਵਿੱਖ।</span>
          <span className="block text-sm sm:text-base lg:text-lg text-slate-700 dark:text-slate-300 font-bold mt-1">
            Accountable for Every Rupee, Every Student’s Future.
          </span>
        </p>

        {/* Core Financial Principle Pill */}
        <div className="mt-6 inline-flex flex-col sm:flex-row items-center gap-2 sm:gap-4 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-white via-amber-50/50 to-white dark:from-slate-900 dark:via-slate-800/80 dark:to-slate-900 border-2 border-amber-400 dark:border-amber-500/60 text-slate-900 dark:text-slate-100 shadow-xl">
          <div className="flex items-center gap-2 font-black text-xs sm:text-sm tracking-wider uppercase text-amber-800 dark:text-amber-400">
            <Cpu className="w-4 h-4 text-amber-500 dark:text-amber-400" />
            <span>UNIVERSAL DIRECTIVE:</span>
          </div>
          <div className="text-xs sm:text-sm font-bold text-slate-950 dark:text-white tracking-wide">
            ਪਾਰਦਰਸ਼ੀ ਲੇਖਾ • ਸੱਚਾ ਹਿਸਾਬ • ਨਿਰਪੱਖ ਪੜਤਾਲ
          </div>
          <span className="hidden sm:inline text-amber-400/60">•</span>
          <div className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300">
            Zero Discrepancy • Real-Time Integrity • Single Source of Truth
          </div>
        </div>

        {/* Development and Authorship Notice */}
        <div className="mt-6 max-w-3xl rounded-2xl border border-sky-300 dark:border-sky-500/30 bg-sky-50 dark:bg-sky-950/40 px-5 py-3 text-xs sm:text-sm leading-relaxed text-sky-950 dark:text-sky-200 shadow-sm text-left sm:text-center">
          <strong className="text-sky-950 dark:text-sky-200 font-black">Development & Authorship:</strong> SGPC Ledger is an independently developed software platform by Prabhjot Singh, an SGPC employee. It operates as the central financial brain controlling every amount across the multi-branch institutional network. Prepared for institutional presentation and evaluation.
        </div>

        {/* Hero Action CTAs */}
        <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
          <a href="#accounting-engine">
            <Button size="lg" className="h-14 px-8 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-400 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-slate-950 dark:text-white font-black text-sm uppercase tracking-wider shadow-[0_0_35px_rgba(245,158,11,0.4)] transition-all transform hover:scale-105 gap-2.5">
              <Cpu className="w-5 h-5 text-slate-950 dark:text-white" /> ਕੇਂਦਰੀ ਲੇਖਾ ਇੰਜਣ (Accounting Engine)
            </Button>
          </a>
          <Link href="/login">
            <Button size="lg" variant="outline" className="h-14 px-8 rounded-2xl border-slate-300 dark:border-white/20 bg-white dark:bg-slate-900/90 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-white font-black text-sm uppercase tracking-wider shadow-sm gap-2.5 backdrop-blur-md transition-all hover:border-amber-400">
              <Building2 className="w-4 h-4 text-amber-500" /> ਲਾਗਇਨ ਪੋਰਟਲ (Launch Portals)
            </Button>
          </Link>
        </div>

        {/* Core Pillars Metrics Strip with Gurmukhi Subtitles */}
        <div className="mt-14 w-full grid grid-cols-2 md:grid-cols-4 gap-4 max-w-5xl">
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 shadow-xl text-left">
            <div className="text-2xl sm:text-3xl font-black text-amber-600 dark:text-amber-400 tracking-tight">46+ ਮਦਾਂ</div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white mt-1">SGPC Standard Norms</div>
            <div className="text-[11px] text-slate-700 dark:text-slate-400 font-bold mt-0.5">ਕਾਲਜ, ਸਕੂਲ ਤੇ ਇਤਿਹਾਸਕ ਅਦਾਰੇ</div>
          </div>
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 shadow-xl text-left">
            <div className="text-2xl sm:text-3xl font-black text-emerald-700 dark:text-emerald-400 tracking-tight">ਮਲਟੀ-ਬ੍ਰਾਂਚ ਸੰਸਥਾਵਾਂ</div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white mt-1">Institutional Network</div>
            <div className="text-[11px] text-slate-700 dark:text-slate-400 font-bold mt-0.5">ਸਾਂਝਾ ਲੇਖਾ ਤੇ ਬਜਟ ਪ੍ਰਬੰਧ</div>
          </div>
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 shadow-xl text-left">
            <div className="text-2xl sm:text-3xl font-black text-orange-700 dark:text-orange-400 tracking-tight">ਡਾਕ ਰਜਿਸਟਰੀ</div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white mt-1">Speed Post & Diary</div>
            <div className="text-[11px] text-slate-700 dark:text-slate-400 font-bold mt-0.5">ਆਮਦ ਤੇ ਨਿਕਾਸੀ ਡਾਕ ਟਰੈਕਿੰਗ</div>
          </div>
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 shadow-xl text-left">
            <div className="text-2xl sm:text-3xl font-black text-sky-700 dark:text-sky-400 tracking-tight">ਬਾਇਓਮੈਟ੍ਰਿਕ 2FA</div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white mt-1">Zero-Trust Security</div>
            <div className="text-[11px] text-slate-700 dark:text-slate-400 font-bold mt-0.5">ਕ੍ਰਿਪਟੋਗ੍ਰਾਫਿਕ QR ਤਸਦੀਕ</div>
          </div>
        </div>

      </section>


      {/* INSTITUTIONAL LEADERSHIP */}
      <section id="institutional-leadership" className="relative z-10 overflow-hidden py-20 sm:py-24 bg-gradient-to-b from-slate-100 via-slate-50 to-slate-100 dark:from-[#00141c] dark:via-[#00171f] dark:to-[#00141c] border-y border-slate-200/90 dark:border-white/10 text-slate-900 dark:text-slate-100">
        <div className="pointer-events-none absolute -top-24 left-1/4 h-72 w-72 rounded-full bg-sky-400/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-1/4 h-72 w-72 rounded-full bg-amber-400/10 blur-3xl" />
        <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-8">
          <div className="mx-auto mb-12 max-w-3xl text-center animate-in fade-in slide-in-from-bottom-4 duration-700">
            <Badge className="border border-amber-300 dark:border-amber-700/60 bg-amber-100 dark:bg-amber-950/60 px-4 py-1 text-[10px] font-bold uppercase tracking-[0.22em] text-amber-900 dark:text-amber-300 shadow-sm">
              Institutional Leadership • ਸੰਸਥਾਗਤ ਅਗਵਾਈ
            </Badge>
            <h2 className="mt-4 text-3xl font-black uppercase tracking-tight text-slate-950 dark:text-white sm:text-5xl">
              Leadership <span className="text-amber-700"> & Governance</span>
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-800 dark:text-slate-300 font-bold font-bold sm:text-base">
              Office bearers of the Shiromani Gurdwara Parbandhak Committee, Sri Amritsar.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-7 md:grid-cols-2 md:gap-8">
            <article className="group relative mx-auto w-full max-w-xl animate-in fade-in slide-in-from-bottom-6 duration-700">
              <div className="absolute -inset-[1px] rounded-[2rem] bg-gradient-to-br from-amber-300/70 via-white/20 to-sky-300/60 opacity-60 blur-sm transition duration-500 group-hover:opacity-100 group-hover:blur-md" />
              <div className="relative flex h-full flex-col items-center rounded-[2rem] border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-6 py-9 text-center shadow-xl transition duration-500 group-hover:-translate-y-2 sm:px-10 sm:py-11">
                <div className="relative mb-7 h-52 w-52 overflow-hidden rounded-2xl bg-slate-100 shadow-xl ring-4 ring-amber-300/70 transition duration-500 group-hover:scale-[1.03] group-hover:ring-amber-400 sm:h-60 sm:w-60">
                  <Image src={presidentPortrait} alt="Adv. Harjinder Singh Dhami, President" fill sizes="(max-width: 640px) 208px, 240px" unoptimized className="object-cover transition-transform duration-700 group-hover:scale-110" />
                </div>
                <p className="text-xl font-black tracking-tight text-slate-950 dark:text-white sm:text-2xl">Adv. Harjinder Singh Dhami</p>
                <div className="mt-3 inline-flex items-center rounded-full bg-[#082f68]/[0.08] dark:bg-sky-950/60 border border-[#082f68]/20 dark:border-sky-500/30 px-5 py-2 text-sm font-black tracking-[0.16em] text-[#082f68] dark:text-sky-300 sm:text-base">
                  PRESIDENT
                </div>
                <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-800 dark:text-slate-300 font-bold font-bold sm:text-base">
                  Shiromani Gurdwara Parbandhak Committee,<br />Sri Amritsar
                </p>
                <div className="mt-6 h-1 w-16 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all duration-500 group-hover:w-28" />
              </div>
            </article>

            <article className="group relative mx-auto w-full max-w-xl animate-in fade-in slide-in-from-bottom-8 duration-1000">
              <div className="absolute -inset-[1px] rounded-[2rem] bg-gradient-to-br from-sky-300/70 via-white/20 to-amber-300/60 opacity-60 blur-sm transition duration-500 group-hover:opacity-100 group-hover:blur-md" />
              <div className="relative flex h-full flex-col items-center rounded-[2rem] border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-6 py-9 text-center shadow-xl transition duration-500 group-hover:-translate-y-2 sm:px-10 sm:py-11">
                <div className="relative mb-7 h-52 w-52 overflow-hidden rounded-2xl bg-slate-100 shadow-xl ring-4 ring-sky-300/70 transition duration-500 group-hover:scale-[1.03] group-hover:ring-sky-400 sm:h-60 sm:w-60">
                  <Image src={secretaryEducationPortrait} alt="Er. Sukhminder Singh, Secretary Education" fill sizes="(max-width: 640px) 208px, 240px" unoptimized className="object-cover transition-transform duration-700 group-hover:scale-110" />
                </div>
                <p className="text-xl font-black tracking-tight text-slate-950 dark:text-white sm:text-2xl">Er. Sukhminder Singh</p>
                <div className="mt-3 inline-flex items-center rounded-full bg-[#082f68]/[0.08] dark:bg-sky-950/60 border border-[#082f68]/20 dark:border-sky-500/30 px-5 py-2 text-sm font-black tracking-[0.16em] text-[#082f68] dark:text-sky-300 sm:text-base">
                  SECRETARY EDUCATION
                </div>
                <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-800 dark:text-slate-300 font-bold font-bold sm:text-base">
                  Shiromani Gurdwara Parbandhak Committee,<br />Sri Amritsar
                </p>
                <div className="mt-6 h-1 w-16 rounded-full bg-gradient-to-r from-sky-400 to-blue-600 transition-all duration-500 group-hover:w-28" />
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* SGPC SCHOOLS DIRECTORY (53 INSTITUTIONS) - POSITIONED DIRECTLY BELOW LEADERSHIP */}
      <SchoolsDirectorySection />
      <CollegesDirectorySection />

      {/* ========================================================================= */}
      {/* FEATURE SHOWCASE: CENTRAL ACCOUNTING ENGINE (ਕੇਂਦਰੀ ਲੇਖਾ ਪ੍ਰਣਾਲੀ) */}
      {/* One Financial Brain Controlling Every Amount Across a Multi-Branch Network */}
      {/* ========================================================================= */}
      <section id="accounting-engine" className="relative z-10 py-24 bg-white dark:bg-[#00171f] border-y border-slate-200/90 dark:border-white/10 text-slate-900 dark:text-slate-100">
        <div className="w-full max-w-[2560px] 3xl:max-w-[3440px] mx-auto px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-24">
          
          {/* Section Header */}
          <div className="text-center space-y-4 max-w-4xl mx-auto mb-16">
            <div className="flex items-center justify-center gap-2 flex-wrap">
              <Badge className="bg-amber-100 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700/60 text-amber-900 dark:text-amber-300 uppercase tracking-widest text-xs py-1 px-3.5 font-bold shadow-sm">
                <Cpu className="w-3.5 h-3.5 mr-1.5 text-amber-400" /> ਕੇਂਦਰੀ ਲੇਖਾ ਕੰਟਰੋਲ ਇੰਜਣ · CENTRAL ACCOUNTING ENGINE
              </Badge>
              <Badge className="bg-emerald-100 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700/60 text-emerald-900 dark:text-emerald-300 uppercase tracking-widest text-xs py-1 px-3 font-bold shadow-sm">
                Multi-Branch Integration
              </Badge>
              <Badge className="bg-sky-100 dark:bg-sky-950/60 border-sky-300 dark:border-sky-700/60 text-sky-900 dark:text-sky-300 uppercase tracking-widest text-xs py-1 px-3 font-bold shadow-sm">
                Zero Tolerance Audit
              </Badge>
            </div>

            <h2 className="text-3xl sm:text-5xl lg:text-6xl font-black uppercase text-slate-950 dark:text-white tracking-tight leading-tight">
              One Financial Brain Across <span className="text-amber-700 dark:text-amber-400 font-black">Every Branch</span>
            </h2>

            <p className="text-amber-800 dark:text-amber-300 text-base sm:text-lg lg:text-xl font-bold">
              ਇਕ ਕੇਂਦਰੀ ਵਿੱਤੀ ਦਿਮਾਗ — ਹਰ ਲੈਣ-ਦੇਣ ਅਤੇ ਹਰ ਜਰਨਲ ਇੰਦਰਾਜ਼ ਉੱਤੇ ਮੁਕੰਮਲ ਸੰਸਥਾਗਤ ਕੰਟਰੋਲ
            </p>

            {/* Core Architectural Principle Box */}
            <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-br from-amber-50/70 via-white to-amber-50/40 border-2 border-amber-300 text-left shadow-xl relative overflow-hidden mt-6 text-slate-950 dark:text-white">
              <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/10 rounded-bl-full pointer-events-none" />
              <div className="flex items-start gap-4">
                <div className="h-12 w-12 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 mt-1">
                  <Scale className="w-6 h-6" />
                </div>
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black uppercase tracking-wider text-amber-400 bg-amber-500/10 px-2.5 py-0.5 rounded-full border border-amber-500/20">
                      Core Institutional Principle • ਮੂਲ ਸਿਧਾਂਤ
                    </span>
                    <span className="text-xs text-slate-700 dark:text-slate-400 font-bold">• Non-Negotiable Financial Rule</span>
                  </div>
                  <blockquote className="text-slate-900 dark:text-slate-100 text-sm sm:text-base lg:text-lg font-bold leading-relaxed border-l-4 border-amber-500 pl-4 py-1 italic">
                    “No financial amount should independently change the official financial position of a branch. Every financial transaction must pass through the Central Accounting Engine, which validates it, identifies its accounting treatment, checks for duplicates, maps it to the Chart of Accounts, and either posts a journal entry or reconciles it against an existing entry.”
                  </blockquote>
                  <p className="text-slate-700 dark:text-slate-300 text-xs sm:text-sm pl-4 leading-relaxed font-bold">
                    ਕੋਈ ਵੀ ਵਿੱਤੀ ਰਕਮ ਸੁਤੰਤਰ ਤੌਰ 'ਤੇ ਕਿਸੇ ਬ੍ਰਾਂਚ ਦੀ ਅਧਿਕਾਰਤ ਵਿੱਤੀ ਸਥਿਤੀ ਨੂੰ ਨਹੀਂ ਬਦਲ ਸਕਦੀ। ਹਰ ਲੈਣ-ਦੇਣ ਕੇਂਦਰੀ ਲੇਖਾ ਇੰਜਣ ਵਿੱਚੋਂ ਲੰਘਣਾ ਲਾਜ਼ਮੀ ਹੈ, ਜੋ ਇਸਦੀ ਪੜਤਾਲ ਕਰਦਾ ਹੈ, ਲੇਖਾ ਵਰਗੀਕਰਨ ਕਰਦਾ ਹੈ, ਦੋਹਰੇ ਇੰਦਰਾਜ਼ ਦੀ ਜਾਂਚ ਕਰਦਾ ਹੈ, ਚਾਰਟ ਆਫ ਅਕਾਊਂਟਸ ਨਾਲ ਮੈਪ ਕਰਦਾ ਹੈ, ਅਤੇ ਅਧਿਕਾਰਤ ਜਰਨਲ ਪੋਸਟ ਕਰਦਾ ਹੈ ਜਾਂ ਟੈਲੀ ਨਾਲ ਮਿਲਾਨ ਕਰਦਾ ਹੈ।
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 4-TIER ARCHITECTURE PIPELINE */}
          <div className="space-y-8 my-16">
            <div className="text-center">
              <span className="text-xs font-black uppercase tracking-widest text-amber-400 bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/30">
                End-to-End Central Control Flow • ਕੇਂਦਰੀ ਨਿਯੰਤਰਣ ਪ੍ਰਵਾਹ
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
              
              {/* Pillar 1: Source Financial Modules */}
              <Card className="rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-slate-900 shadow-xl flex flex-col justify-between hover:border-amber-400 transition-all p-1 text-slate-950 dark:text-white">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between mb-2">
                    <Badge variant="outline" className="border-amber-500/40 text-amber-400 text-[10px]">TIER 1</Badge>
                    <Badge className="bg-amber-500/20 text-amber-300 text-[10px]">Multi-Branch</Badge>
                  </div>
                  <CardTitle className="text-lg font-black text-slate-950 dark:text-white uppercase">All Source Modules</CardTitle>
                  <CardDescription className="text-xs text-slate-700 dark:text-slate-700 dark:text-slate-400 font-bold font-bold">ਹਰ ਮੌਡਿਊਲ ਦਾ ਵਿੱਤੀ ਪ੍ਰਵੇਸ਼</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  {[
                    { name: 'Fee Collection (ਫੀਸ ਵਸੂਲੀ)', sub: 'Online, Cash & Bank' },
                    { name: 'Salary & Payroll (ਤਨਖਾਹ)', sub: 'Biometric Deductions' },
                    { name: 'Bills & Purchases (ਬਿਲ ਖਰੀਦ)', sub: 'Vendor Invoices & PO' },
                    { name: 'Expenses (ਰੋਜ਼ਾਨਾ ਖਰਚੇ)', sub: 'Imprest & Vouchers' },
                    { name: 'Advances (ਪੇਸ਼ਗੀ ਰਕਮ)', sub: 'Dual Signatory Sanctions' },
                    { name: 'Bank & Grants (ਬੈਂਕ ਤੇ ਗਰਾਂਟਾਂ)', sub: 'BRS & Inward Cheques' },
                    { name: 'Tally Import (ਟੈਲੀ ਸਿੰਕ)', sub: 'Staged XML Vouchers' },
                  ].map((m, idx) => (
                    <div key={idx} className="flex items-center justify-between p-2 rounded-xl bg-slate-50 border border-slate-200/80">
                      <span className="font-bold text-slate-800 dark:text-slate-200 text-[11px]">{m.name}</span>
                      <span className="text-[10px] text-amber-800 dark:text-amber-400 font-mono font-bold">{m.sub}</span>
                    </div>
                  ))}
                  <div className="pt-2 text-[11px] text-amber-800 dark:text-amber-300 font-bold text-center">
                    ⬇ Streams directly to Central Engine
                  </div>
                </CardContent>
              </Card>

              {/* Pillar 2: Central Accounting Engine */}
              <Card className="rounded-3xl border-2 border-amber-400 bg-white shadow-2xl flex flex-col justify-between p-1 relative text-slate-950 dark:text-white">
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full bg-amber-500 text-slate-950 font-black text-[10px] uppercase tracking-wider">
                  The Central Financial Brain
                </div>
                <CardHeader className="pb-3 pt-5">
                  <div className="flex items-center justify-between mb-2">
                    <Badge variant="outline" className="border-amber-400 text-amber-300 text-[10px]">TIER 2</Badge>
                    <Badge className="bg-emerald-500/20 text-emerald-300 text-[10px]">Active Sentinel</Badge>
                  </div>
                  <CardTitle className="text-lg font-black text-slate-950 dark:text-white uppercase flex items-center gap-2">
                    <Cpu className="w-5 h-5 text-amber-400" /> Accounting Engine
                  </CardTitle>
                  <CardDescription className="text-xs text-amber-200/80">ਕੇਂਦਰੀ ਲੇਖਾ ਕੰਟਰੋਲ ਇੰਜਣ</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  {[
                    'Transaction Detection & Provenance',
                    'Multi-Tier Approvals (< ₹5k vs >= ₹5k)',
                    'Period Locking & Year-End Bounds',
                    'Zero Duplicate Tolerance (Hash Match)',
                    'Chart of Accounts Automatic Mapping',
                    'Dual-Sided Debit = Credit Guarantee',
                    'Tally 3-Case Matching Sentinel',
                    'One-Time Atomic Journal Posting',
                  ].map((item, idx) => (
                    <div key={idx} className="flex items-center gap-2 p-1.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-slate-950 dark:text-white">
                      <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="font-bold">{item}</span>
                    </div>
                  ))}
                  <div className="pt-2 text-[11px] text-emerald-800 dark:text-emerald-300 font-bold text-center">
                    ⬇ Writes strictly to Central Ledger
                  </div>
                </CardContent>
              </Card>

              {/* Pillar 3: Central Financial Ledger */}
              <Card className="rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-slate-900 shadow-xl flex flex-col justify-between hover:border-emerald-400 transition-all p-1 text-slate-950 dark:text-white">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between mb-2">
                    <Badge variant="outline" className="border-emerald-500/40 text-emerald-400 text-[10px]">TIER 3</Badge>
                    <Badge className="bg-emerald-500/20 text-emerald-300 text-[10px]">Official Record</Badge>
                  </div>
                  <CardTitle className="text-lg font-black text-slate-950 dark:text-white uppercase">Central Ledger</CardTitle>
                  <CardDescription className="text-xs text-slate-700 dark:text-slate-700 dark:text-slate-400 font-bold font-bold">ਕੇਂਦਰੀ ਵਿੱਤੀ ਵਹੀ-ਖਾਤਾ</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  {[
                    { name: 'General Ledger (ਖਾਤਾ ਵਹੀ)', desc: 'Real-time account balances' },
                    { name: 'Journal Entries (ਜਰਨਲ ਇੰਦਰਾਜ਼)', desc: 'Balanced Dr/Cr vouchers' },
                    { name: 'Institutional Day Book (ਰੋਜ਼ਨਾਮਚਾ)', desc: 'Daily chronological register' },
                    { name: 'Trial Balance (ਕੱਚਾ ਚਿੱਠਾ)', desc: 'Verified arithmetic balance' },
                    { name: 'Income & Expenditure (ਆਮਦਨ-ਖਰਚ)', desc: 'Statutory surplus/deficit' },
                    { name: 'Balance Sheet (ਚਿੱਠਾ)', desc: 'Assets & liabilities' },
                    { name: 'Audit Evidence Trail (ਆਡਿਟ ਸਬੂਤ)', desc: 'Original receipts & QR' },
                  ].map((item, idx) => (
                    <div key={idx} className="p-2 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="font-bold text-slate-900 dark:text-white text-[11px]">{item.name}</div>
                      <div className="text-[10px] text-slate-700 dark:text-slate-700 dark:text-slate-400 font-bold font-bold">{item.desc}</div>
                    </div>
                  ))}
                  <div className="pt-2 text-[11px] text-sky-800 dark:text-sky-300 font-bold text-center">
                    ⬇ Real-time institutional reporting
                  </div>
                </CardContent>
              </Card>

              {/* Pillar 4: Governance and oversight layer */}
              <Card className="rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-slate-900 shadow-xl hover:border-sky-400 transition-all p-1 text-slate-950 dark:text-white">
                <CardHeader className="pb-2 pt-5 px-5">
                  <div className="flex items-center justify-between mb-2">
                    <Badge variant="outline" className="border-sky-500/40 text-sky-700 dark:text-sky-300 text-[10px] font-black">TIER 4</Badge>
                    <Badge className="bg-sky-500/20 text-sky-800 dark:text-sky-300 text-[10px] font-black">Multi-Level</Badge>
                  </div>
                  <CardTitle className="text-lg font-black text-slate-950 dark:text-white uppercase tracking-tight">Governance Desks</CardTitle>
                  <CardDescription className="text-xs text-amber-700 dark:text-amber-400 font-bold mt-0.5">ਤਿੰਨ-ਪੱਧਰੀ ਸੰਸਥਾਗਤ ਨਿਗਰਾਨੀ</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5 text-xs px-5 pb-5">
                  <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-400 font-medium">
                    Three distinct oversight desks — each with a separate review scope, reporting chain, and decision authority.
                  </p>

                  <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 space-y-1">
                    <div className="flex items-center gap-1.5 font-black text-amber-800 dark:text-amber-300 text-xs">
                      <Building2 className="w-3.5 h-3.5 shrink-0" />
                      <span>1. Branch Desk <span className="font-normal text-amber-700 dark:text-amber-400">(ਸ਼ਾਖਾ ਬ੍ਰਾਂਚ)</span></span>
                    </div>
                    <p className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold leading-snug pl-5">
                      Instant financial position, real-time unspent budget ceiling, and daily cash closing.
                    </p>
                  </div>

                  <div className="p-3 rounded-2xl bg-sky-500/10 border border-sky-500/20 space-y-1">
                    <div className="flex items-center gap-1.5 font-black text-sky-800 dark:text-sky-300 text-xs">
                      <Landmark className="w-3.5 h-3.5 shrink-0" />
                      <span>2. Head Office <span className="font-normal text-sky-700 dark:text-sky-400">(ਮੁੱਖ ਦਫ਼ਤਰ)</span></span>
                    </div>
                    <p className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold leading-snug pl-5">
                      Consolidated trial balance across the multi-branch network, bank positions, and Secretary approvals.
                    </p>
                  </div>

                  <div className="p-3 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 space-y-1">
                    <div className="flex items-center gap-1.5 font-black text-indigo-800 dark:text-indigo-300 text-xs">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>3. Auditor Portal <span className="font-normal text-indigo-700 dark:text-indigo-400">(ਆਡੀਟਰ)</span></span>
                    </div>
                    <p className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold leading-snug pl-5">
                      Forensic drill-down, Tally reconciliation discrepancy resolver, and formal notice issuance.
                    </p>
                  </div>

                  <div className="pt-1">
                    <Link href="/dashboard">
                      <Button size="sm" className="w-full bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs rounded-xl h-9">
                        Open Finance Control <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>

            </div>
          </div>

          {/* 9-STAGE REAL-TIME TRANSACTION LIFECYCLE */}
          <div className="my-20 space-y-8">
            <div className="text-center max-w-3xl mx-auto space-y-2">
              <Badge className="bg-emerald-100 border-emerald-300 text-emerald-900 uppercase tracking-widest text-xs py-1 px-3.5 font-bold shadow-sm">
                9-Stage Transaction Lifecycle • 9-ਪੜਾਵੀ ਵਿੱਤੀ ਜੀਵਨ ਚੱਕਰ
              </Badge>
              <h3 className="text-2xl sm:text-4xl font-black text-slate-950 dark:text-white uppercase tracking-tight">
                From Raw Source Event to <span className="text-amber-700 dark:text-amber-400 font-black">Official Ledger Posting</span>
              </h3>
              <p className="text-slate-600 text-xs sm:text-sm">
                Every rupee follows the exact same cryptographic, policy-enforced path. Click any stage to inspect its operational safeguards.
              </p>
            </div>

            {/* Lifecycle Stages Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-9 gap-2.5">
              {lifecycleStages.map((st) => {
                const IconComponent = st.icon;
                const isActive = activeLifecycleStage === st.num;
                return (
                  <button
                    key={st.num}
                    onClick={() => setActiveLifecycleStage(st.num)}
                    className={`p-3 rounded-2xl border text-left transition-all flex flex-col justify-between ${
                      isActive
                        ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.4)] scale-105 z-10'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-900 border-slate-300 dark:bg-slate-900/70 dark:text-slate-200 dark:border-white/10 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className={`text-[10px] font-black px-1.5 py-0.5 rounded-full ${
                          isActive ? 'bg-slate-950 text-amber-300 font-bold' : 'bg-slate-200 dark:bg-white/10 text-slate-800 dark:text-slate-300 font-bold font-bold'
                        }`}>
                          STAGE 0{st.num}
                        </span>
                        <IconComponent className={`w-4 h-4 ${isActive ? 'text-slate-950' : 'text-amber-400'}`} />
                      </div>
                      <div className="font-black text-xs uppercase leading-snug">{st.title}</div>
                      <div className={`text-[11px] font-bold mt-0.5 ${isActive ? 'text-slate-900 font-bold' : 'text-amber-800 dark:text-amber-300 font-bold'}`}>
                        {st.punjabi}
                      </div>
                    </div>
                    <div className={`text-[9px] mt-2 font-mono uppercase ${isActive ? 'text-slate-950 font-bold' : 'text-slate-700 dark:text-slate-700 dark:text-slate-400 font-bold'}`}>
                      {st.tag}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Stage Detailed Callout */}
            {(() => {
              const active = lifecycleStages.find(s => s.num === activeLifecycleStage) || lifecycleStages[0];
              const IconActive = active.icon;
              return (
                <div className="p-6 rounded-3xl bg-white border-2 border-amber-300 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 shadow-2xl text-slate-950 dark:text-white">
                  <div className="flex items-start gap-4">
                    <div className="h-14 w-14 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
                      <IconActive className="w-7 h-7" />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Badge className="bg-amber-500 text-slate-950 font-black text-xs">
                          STAGE 0{active.num} OF 09
                        </Badge>
                        <span className="text-xs font-mono text-slate-700 dark:text-slate-400 font-bold tracking-wider uppercase">{active.tag}</span>
                      </div>
                      <h4 className="text-xl sm:text-2xl font-black text-slate-950 dark:text-white">
                        {active.title} <span className="text-amber-800 dark:text-amber-400 font-bold">({active.punjabi})</span>
                      </h4>
                      <p className="text-slate-800 dark:text-slate-300 font-bold text-xs sm:text-sm max-w-3xl leading-relaxed">
                        {active.desc}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setActiveLifecycleStage(p => (p > 1 ? p - 1 : 9))}
                      className="border-slate-300 text-slate-900 hover:bg-slate-100 dark:border-white/20 dark:text-white dark:hover:bg-white/10 font-bold text-xs"
                    >
                      Previous
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => setActiveLifecycleStage(p => (p < 9 ? p + 1 : 1))}
                      className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs"
                    >
                      Next Stage <ChevronRight className="w-3.5 h-3.5 ml-1" />
                    </Button>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* TALLY 3-CASE RECONCILIATION SENTINEL SHOWCASE */}
          <div className="my-20 space-y-8">
            <div className="text-center max-w-3xl mx-auto space-y-2">
              <Badge className="bg-blue-100 dark:bg-blue-950/60 border-blue-300 dark:border-blue-700/60 text-blue-900 dark:text-blue-300 uppercase tracking-widest text-xs py-1 px-3.5 font-bold shadow-sm">
                <GitMerge className="w-3.5 h-3.5 mr-1.5 inline text-blue-600 dark:text-blue-400" /> Tally ERP Reconciliation Engine • ਟੈਲੀ ਮਿਲਾਨ ਇੰਜਣ
              </Badge>
              <h3 className="text-2xl sm:text-4xl font-black text-slate-950 dark:text-white uppercase tracking-tight">
                Intelligent Matching & <span className="text-amber-700 dark:text-amber-400 font-black">Zero Duplicate Guarantee</span>
              </h3>
              <p className="text-slate-800 dark:text-slate-300 font-bold text-xs sm:text-sm leading-relaxed">
                Imported Tally XML vouchers are staged and cross-checked against ERP entries across three explicit deterministic cases. A second journal entry is strictly blocked for already posted transactions.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              
              {/* Case A: ERP Only */}
              <Card className="rounded-3xl border border-emerald-300 bg-white p-2 hover:border-emerald-400 shadow-xl transition-all text-slate-950 dark:text-white">
                <CardHeader>
                  <div className="flex items-center justify-between mb-2">
                    <Badge variant="outline" className="border-emerald-500/40 text-emerald-400 font-mono text-xs">CASE A</Badge>
                    <Badge className="bg-emerald-500/20 text-emerald-300 text-[10px]">ERP_ONLY</Badge>
                  </div>
                  <CardTitle className="text-base sm:text-lg font-black text-slate-950 dark:text-white">Record Exists in ERP Only</CardTitle>
                  <CardDescription className="text-xs text-slate-700 dark:text-slate-700 dark:text-slate-400 font-bold font-bold">ਸਿਰਫ਼ ਈ.ਆਰ.ਪੀ. ਵਿੱਚ ਦਰਜ</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                    <span className="text-slate-700 dark:text-slate-700 dark:text-slate-400 font-bold font-bold text-[11px]">System Treatment:</span>
                    <p className="font-black text-emerald-800 dark:text-emerald-400 text-xs">
                      Primary Institutional Record Recognized
                    </p>
                    <p className="text-slate-800 dark:text-slate-300 font-bold font-bold text-[11px] leading-relaxed">
                      Transaction was initiated and approved inside SGPC Ledger. An official journal entry is posted to the central ledger immediately.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-emerald-400 text-[11px] font-bold">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Posted Once • Zero Duplicate Risk</span>
                  </div>
                </CardContent>
              </Card>

              {/* Case B: Matched */}
              <Card className="rounded-3xl border border-blue-300 bg-white p-2 hover:border-blue-400 shadow-xl transition-all text-slate-950 dark:text-white">
                <CardHeader>
                  <div className="flex items-center justify-between mb-2">
                    <Badge variant="outline" className="border-blue-500/40 text-blue-400 font-mono text-xs">CASE B</Badge>
                    <Badge className="bg-blue-500/20 text-blue-300 text-[10px]">MATCHED</Badge>
                  </div>
                  <CardTitle className="text-base sm:text-lg font-black text-slate-950 dark:text-white">Record Exists in Both</CardTitle>
                  <CardDescription className="text-xs text-slate-700 dark:text-slate-700 dark:text-slate-400 font-bold font-bold">ਦੋਹਾਂ ਪਾਸੇ ਮੁਕੰਮਲ ਮਿਲਾਨ</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                    <span className="text-slate-700 dark:text-slate-700 dark:text-slate-400 font-bold font-bold text-[11px]">System Treatment:</span>
                    <p className="font-black text-blue-800 dark:text-blue-400 text-xs">
                      Cross-Reconciled • Duplicate Entry Blocked
                    </p>
                    <p className="text-slate-800 dark:text-slate-300 font-bold font-bold text-[11px] leading-relaxed">
                      Same date, amount, bank account and reference found in both ERP and imported Tally. Linked automatically; second journal is strictly prevented.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-blue-400 text-[11px] font-bold">
                    <CheckCheck className="w-4 h-4 shrink-0" />
                    <span>Auto-Linked • Single Official Ledger</span>
                  </div>
                </CardContent>
              </Card>

              {/* Case C: Amount Mismatch */}
              <Card className="rounded-3xl border border-rose-300 bg-white p-2 hover:border-rose-400 shadow-xl transition-all text-slate-950 dark:text-white">
                <CardHeader>
                  <div className="flex items-center justify-between mb-2">
                    <Badge variant="outline" className="border-rose-500/40 text-rose-400 font-mono text-xs">CASE C</Badge>
                    <Badge className="bg-rose-500/20 text-rose-300 text-[10px]">AMOUNT_MISMATCH</Badge>
                  </div>
                  <CardTitle className="text-base sm:text-lg font-black text-slate-950 dark:text-white">Discrepancy Detected</CardTitle>
                  <CardDescription className="text-xs text-slate-700 dark:text-slate-700 dark:text-slate-400 font-bold font-bold">ਰਕਮ ਜਾਂ ਮਿਤੀ ਦਾ ਅੰਤਰ</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                    <span className="text-slate-700 dark:text-slate-700 dark:text-slate-400 font-bold font-bold text-[11px]">System Treatment:</span>
                    <p className="font-black text-rose-800 dark:text-rose-400 text-xs">
                      Flagged & Held for Auditor Resolution
                    </p>
                    <p className="text-slate-800 dark:text-slate-300 font-bold font-bold text-[11px] leading-relaxed">
                      Amount differs (e.g., ERP ₹10,000 vs Tally ₹9,500) or date mismatch occurs. Sent immediately to Financial Reconciliation Centre for manual review.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-rose-400 text-[11px] font-bold">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Held in Quarantine • Forensic Audit Action</span>
                  </div>
                </CardContent>
              </Card>

            </div>
          </div>

          {/* STATUS DISTINCTION & AUDIT ENFORCEMENT */}
          <div className="mt-12 p-6 rounded-3xl bg-white border border-slate-200/90 shadow-xl text-slate-950 dark:text-white">
            <div className="flex flex-col lg:flex-row items-center justify-between gap-6">
              <div className="space-y-2 text-left">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-400 uppercase tracking-wider">
                  <ShieldCheck className="w-4 h-4" /> Operational Status Integrity Rule
                </div>
                <h4 className="text-base sm:text-lg font-black text-slate-950 dark:text-white">
                  Created ≠ Approved ≠ Posted ≠ Paid ≠ Reconciled
                </h4>
                <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
                  Statuses are non-interchangeable. A voucher created by a branch remains unposted until approved according to policy limits. Once posted, it alters the official general ledger, and only after bank clearing is it marked paid and reconciled.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Link href="/dashboard/general-ledger">
                  <Button className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-xl h-10 px-5">
                    Open General Ledger <ArrowRight className="w-3.5 h-3.5 ml-1" />
                  </Button>
                </Link>
                <Link href="/dashboard/tally">
                  <Button variant="outline" className="border-white/20 text-white hover:bg-white/10 text-xs rounded-xl h-10 px-5">
                    Reconciliation Centre
                  </Button>
                </Link>
              </div>
            </div>
          </div>

        </div>
      </section>

      {/* FEATURE SPOTLIGHT: COMMUNICATION & DAK HUB */}
      <section id="communication-hub" className="relative z-10 py-20 bg-slate-50 dark:bg-[#00141c] border-y border-slate-200/90 dark:border-white/10 text-slate-900 dark:text-slate-100">
        <div className="w-full max-w-[2560px] 3xl:max-w-[3440px] mx-auto px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-24">
          
          {/* 3-Column Responsive Grid Filling All Available Space */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 xl:gap-10 items-stretch">
            
            {/* Column 1: Narrative, Core Capabilities & Action Buttons */}
            <div className="lg:col-span-5 xl:col-span-4 flex flex-col justify-between space-y-6">
              <div className="space-y-5">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/15 border border-orange-500/30 text-orange-400 text-xs font-bold uppercase tracking-widest">
                  <Send className="w-3.5 h-3.5" /> Institutional Official Records • ਦਫ਼ਤਰੀ ਪੱਤਰ-ਵਿਹਾਰ
                </div>
                <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-slate-950 dark:text-white uppercase leading-tight">
                  Official Communication &amp; <span className="text-amber-700 dark:text-amber-400 font-black">DAK Registry Hub</span>
                </h2>
                <p className="text-slate-800 dark:text-slate-300 font-bold text-sm sm:text-base leading-relaxed font-bold">
                  Dispatch and receipt are not standalone logs. They represent the official institutional nervous system of SGPC. Our unified Communication Hub guarantees complete provenance for all official letters, executive resolutions, Speed Post consignments, and inter-branch DAK.
                </p>

                <div className="space-y-3 pt-1">
                  <div className="flex items-start gap-3">
                    <div className="h-6 w-6 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-black text-slate-950 dark:text-white text-sm">Outgoing Dispatch Registry (ਨਿਕਾਸੀ ਡਾਕ):</span>{' '}
                      <span className="text-xs text-slate-800 dark:text-slate-300 font-bold font-bold">Automated sequential dispatch numbers, Speed Post article barcodes, and recipient acknowledgements.</span>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="h-6 w-6 rounded-lg bg-orange-500/20 text-orange-400 flex items-center justify-center shrink-0 mt-0.5">
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-black text-slate-950 dark:text-white text-sm">Inward Diary Registry (ਆਮਦ ਡਾਕ):</span>{' '}
                      <span className="text-xs text-slate-800 dark:text-slate-300 font-bold font-bold">Instant registration of letters received from government departments, CBSE boards, and Sangat with urgency tagging.</span>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="h-6 w-6 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-black text-slate-950 dark:text-white text-sm">Official Letterhead &amp; Raavi Font Editor:</span>{' '}
                      <span className="text-xs text-slate-800 dark:text-slate-300 font-bold font-bold">Draft certified bilingual institutional letters with golden SGPC emblem and tamper-proof verification QR codes.</span>
                    </div>
                  </div>
                </div>

                {/* Key Metrics Counters */}
                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 shadow-md">
                    <div className="text-xl font-black text-amber-800 dark:text-amber-400 font-mono">14,800+</div>
                    <div className="text-[11px] text-slate-800 dark:text-slate-700 dark:text-slate-400 font-bold uppercase font-black">Tracked Dispatches</div>
                  </div>
                  <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 shadow-md">
                    <div className="text-xl font-black text-emerald-800 dark:text-emerald-400 font-mono">100%</div>
                    <div className="text-[11px] text-slate-800 dark:text-slate-700 dark:text-slate-400 font-bold uppercase font-black">QR Provenance Trail</div>
                  </div>
                </div>
              </div>

              {/* Call-To-Action Triggers (High-Contrast, Explicit Styling) */}
              <div className="pt-2 flex flex-wrap items-center gap-3">
                <Link href="/dashboard/dispatch">
                  <Button className="h-11 px-6 rounded-xl bg-orange-500 hover:bg-orange-600 text-slate-950 font-black text-xs uppercase tracking-wider gap-2 shadow-lg shadow-orange-500/25 border-none">
                    Open Outward Dispatch <Send className="w-4 h-4" />
                  </Button>
                </Link>
                <Link href="/dashboard/dispatch">
                  <Button className="h-11 px-6 rounded-xl bg-sky-700 hover:bg-sky-800 text-white font-black text-xs uppercase tracking-wider gap-2 shadow-lg shadow-sky-700/25 border-none">
                    Inward DAK Registry <Inbox className="w-4 h-4" />
                  </Button>
                </Link>
                <Link href="/dashboard/dispatch?dutyStatus=HO_PENDING">
                  <Button className="h-11 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-400 font-black text-xs uppercase tracking-wider gap-2 shadow-lg border border-amber-500/50">
                    HO Duty Desk <FileCheck2 className="w-4 h-4 text-amber-400" />
                  </Button>
                </Link>
              </div>
            </div>

            {/* Column 2: Core DAK Operational Pillars (Fills Central Space) */}
            <div className="lg:col-span-7 xl:col-span-4 flex flex-col justify-between gap-4">
              
              {/* Feature Card 1: Speed Post & Postal Consignments */}
              <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 shadow-xl hover:border-amber-400/40 transition-all flex items-start gap-4 shadow-lg group">
                <div className="h-12 w-12 rounded-2xl bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <Truck className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-black text-slate-950 dark:text-white uppercase tracking-wide">Postal &amp; Speed Post Barcode</h3>
                    <Badge className="bg-amber-500/15 text-amber-300 border-amber-400/30 text-[9px] py-0 px-2 font-mono">
                      SPEED POST
                    </Badge>
                  </div>
                  <p className="text-xs text-amber-400/90 font-bold">ਡਾਕ ਤੇ ਬਾਰਕੋਡ ਮਿਲਾਨ ਪ੍ਰਣਾਲੀ</p>
                  <p className="text-xs text-slate-800 dark:text-slate-300 font-bold leading-relaxed">
                    Integrated India Post tracking captures tracking numbers, destination pin codes, and delivery confirmation receipts directly into the audit registry.
                  </p>
                </div>
              </div>

              {/* Feature Card 2: Raavi Font Bilingual Institutional Drafting */}
              <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 shadow-xl hover:border-orange-400/40 transition-all flex items-start gap-4 shadow-lg group">
                <div className="h-12 w-12 rounded-2xl bg-orange-500/15 text-orange-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <FileCheck2 className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-black text-slate-950 dark:text-white uppercase tracking-wide">Bilingual Raavi Letterhead</h3>
                    <Badge className="bg-orange-500/15 text-orange-300 border-orange-400/30 text-[9px] py-0 px-2">
                      GURMUKHI
                    </Badge>
                  </div>
                  <p className="text-xs text-orange-400/90 font-bold">ਰਾਵੀ ਗੁਰਮੁਖੀ ਤੇ ਅੰਗਰੇਜ਼ੀ ਲੈਟਰਹੈੱਡ</p>
                  <p className="text-xs text-slate-800 dark:text-slate-300 font-bold leading-relaxed">
                    Institutional template editor with golden SGPC emblem, header hierarchy, and certified bilingual formatting for resolutions, memos, and notifications.
                  </p>
                </div>
              </div>

              {/* Feature Card 3: Inward Diary Priority & Branch Routing */}
              <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 shadow-xl hover:border-sky-400/40 transition-all flex items-start gap-4 shadow-lg group">
                <div className="h-12 w-12 rounded-2xl bg-sky-500/15 text-sky-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <Inbox className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-black text-slate-950 dark:text-white uppercase tracking-wide">Inward Diary &amp; Departmental Routing</h3>
                    <Badge className="bg-sky-500/15 text-sky-300 border-sky-400/30 text-[9px] py-0 px-2">
                      INWARD DAK
                    </Badge>
                  </div>
                  <p className="text-xs text-sky-400/90 font-bold">ਆਮਦ ਡਾਕ ਤੇ ਤਰਜੀਹੀ ਨਿਪਟਾਰਾ</p>
                  <p className="text-xs text-slate-800 dark:text-slate-300 font-bold leading-relaxed">
                    Immediate diary number assignment with urgency tagging (*Confidential, Urgent, Routine*), digital attachments, and officer duty routing.
                  </p>
                </div>
              </div>

              {/* Feature Card 4: Cryptographic Anti-Tamper QR Seal */}
              <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 shadow-xl hover:border-emerald-400/40 transition-all flex items-start gap-4 shadow-lg group">
                <div className="h-12 w-12 rounded-2xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <QrCode className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-black text-slate-950 dark:text-white uppercase tracking-wide">Tamper-Proof QR Stamping</h3>
                    <Badge className="bg-emerald-500/15 text-emerald-300 border-emerald-400/30 text-[9px] py-0 px-2">
                      VERIFIABLE
                    </Badge>
                  </div>
                  <p className="text-xs text-emerald-400/90 font-bold">ਡਿਜੀਟਲ ਤਸਦੀਕੀ ਮੋਹਰ</p>
                  <p className="text-xs text-slate-800 dark:text-slate-300 font-bold leading-relaxed">
                    Stamps every outgoing letter with an authenticated verification QR code allowing recipients to confirm authenticity on the public verification portal.
                  </p>
                </div>
              </div>

            </div>

            {/* Column 3: Live DAK Visual Registry Console */}
            <div className="lg:col-span-12 xl:col-span-4 flex flex-col justify-between">
              <Card className="rounded-3xl border border-slate-200/90 dark:border-amber-500/30 bg-white dark:bg-slate-900/85 backdrop-blur-xl shadow-2xl overflow-hidden h-full flex flex-col justify-between">
                <div>
                  <CardHeader className="bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-amber-500/5 border-b border-slate-200 dark:border-white/10 p-5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="h-3 w-3 rounded-full bg-rose-500" />
                        <span className="h-3 w-3 rounded-full bg-amber-500" />
                        <span className="h-3 w-3 rounded-full bg-emerald-500" />
                        <span className="text-[10px] font-mono text-slate-800 dark:text-slate-300 font-bold font-bold ml-2">SGPC-DAK-CORE-v2.6</span>
                      </div>
                      <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40 text-[10px] font-mono">
                        LIVE REGISTRY
                      </Badge>
                    </div>
                  </CardHeader>
                  
                  <CardContent className="p-5 sm:p-6 space-y-3.5 font-mono text-xs">
                    
                    {/* Live Dossier Item 1 */}
                    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-1.5 hover:border-amber-400/40 transition-colors">
                      <div className="flex items-center justify-between text-slate-700 dark:text-slate-400 font-bold text-[11px]">
                        <span className="text-slate-800 dark:text-slate-300 font-bold font-bold">DISPATCH: SGPC/GEN/2026/0482</span>
                        <span className="text-amber-400 font-bold">SPEED POST: SP9482710IN</span>
                      </div>
                      <div className="font-sans font-bold text-white text-sm leading-snug">
                        Re: Kar Seva Sanction for Heritage Sarovar Parikrama &amp; Filtration Plant
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-700 dark:text-slate-400 font-bold pt-0.5">
                        <Badge variant="outline" className="text-[9px] border-slate-700 text-slate-800 dark:text-slate-300 font-bold">Kar Seva Directorate</Badge>
                        <span>• Recipient: Manager, Sri Darbar Sahib</span>
                        <span className="text-emerald-400 font-bold">• Digitally Sealed</span>
                      </div>
                    </div>

                    {/* Live Dossier Item 2 */}
                    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-1.5 hover:border-orange-400/40 transition-colors">
                      <div className="flex items-center justify-between text-slate-700 dark:text-slate-400 font-bold text-[11px]">
                        <span className="text-slate-800 dark:text-slate-300 font-bold font-bold">INWARD: DAK/IN/2026/1190</span>
                        <span className="text-orange-400 font-bold">CONFIDENTIAL / URGENT</span>
                      </div>
                      <div className="font-sans font-bold text-white text-sm leading-snug">
                        Annual Sikh Educational Institutions Grant Utilization &amp; Audit Statement
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-700 dark:text-slate-400 font-bold pt-0.5">
                        <Badge variant="outline" className="text-[9px] border-slate-700 text-slate-800 dark:text-slate-300 font-bold">Education Trust</Badge>
                        <span>• Received: Today, 09:30 AM</span>
                        <span className="text-sky-400 font-bold">• Scanned PDF Attached</span>
                      </div>
                    </div>

                    {/* Live Dossier Item 3: School Circular */}
                    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-1.5 hover:border-emerald-400/40 transition-colors">
                      <div className="flex items-center justify-between text-slate-700 dark:text-slate-400 font-bold text-[11px]">
                        <span className="text-slate-800 dark:text-slate-300 font-bold font-bold">CIRCULAR: SGPC/EDN/2026/0894</span>
                        <span className="text-emerald-400 font-bold">ALL 53 INSTITUTIONS</span>
                      </div>
                      <div className="font-sans font-bold text-white text-sm leading-snug">
                        Standard Fee Matrix &amp; Biometric Attendance Directives for Academic Session 2026-27
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-700 dark:text-slate-400 font-bold pt-0.5">
                        <Badge variant="outline" className="text-[9px] border-slate-700 text-slate-800 dark:text-slate-300 font-bold">Directorate of Education</Badge>
                        <span>• Dispatched: 53 Branches</span>
                        <span className="text-amber-400 font-bold">• Certified QR</span>
                      </div>
                    </div>

                  </CardContent>
                </div>

                {/* Anti-Counterfeit Verification Footer */}
                <div className="p-4 m-5 mt-0 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between font-sans">
                  <div className="flex items-center gap-2.5">
                    <QrCode className="w-5 h-5 text-amber-400 shrink-0" />
                    <div>
                      <div className="text-xs text-amber-200 font-bold">Anti-Counterfeit QR Stamping Active</div>
                      <div className="text-[10px] text-slate-700 dark:text-slate-400 font-bold">Public forensic verification across all 53 institutions</div>
                    </div>
                  </div>
                  <Link href="/verify" className="shrink-0">
                    <Badge className="bg-amber-500 text-slate-950 font-black text-[10px] uppercase hover:bg-amber-400">
                      Verify
                    </Badge>
                  </Link>
                </div>

              </Card>
            </div>

          </div>
        </div>
      </section>

      {/* FEATURE SPOTLIGHT: SGPC STANDARD BUDGET NORMS (46 HEADS & AUTO-SYNC) */}
      <section id="budget-norms" className="relative z-10 py-20 w-full max-w-[2560px] 3xl:max-w-[3440px] mx-auto px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-24 text-slate-900 dark:text-slate-100 bg-white dark:bg-[#00171f] border-y border-slate-200/90 dark:border-white/10">
        <div className="text-center space-y-4 max-w-3xl mx-auto mb-16">
          <div className="flex items-center justify-center gap-2 flex-wrap">
            <Badge className="bg-amber-100 border-amber-300 text-amber-900 dark:bg-amber-500/15 dark:border-amber-500/30 dark:text-amber-300 font-bold uppercase tracking-widest text-[10px] py-1 px-3">
              Financial Governance & Statutory Control
            </Badge>
            <Badge className="bg-blue-100 border-blue-300 text-blue-900 dark:bg-blue-500/15 dark:border-blue-500/30 dark:text-blue-300 font-bold uppercase tracking-widest text-[10px] py-1 px-3">
              46 Predefined SGPC Heads
            </Badge>
          </div>
          <h2 className="text-3xl sm:text-5xl font-black uppercase text-slate-950 dark:text-white tracking-tight">
            SGPC Standard <span className="text-amber-700 dark:text-amber-400 font-black">Budget Heads & Branch Auto-Sync</span>
          </h2>
          <p className="text-slate-800 dark:text-slate-300 font-bold text-sm sm:text-base font-bold leading-relaxed">
            Eliminate expenditure leakages and unplanned deficits. Fully encoded with all 46 statutory SGPC chart of accounts from official Budget Summary PDF & Report, quarterly phasing distribution (Q1–Q4), automated hard-stop locks, custom head creation, and 1-click branch synchronization.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Card 1: School Teaching Salaries */}
          <Card className="rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-slate-900 hover:border-blue-400 transition-all p-2 shadow-xl text-slate-950 dark:text-white">
            <CardHeader>
              <div className="flex items-center justify-between mb-2">
                <Badge variant="outline" className="border-blue-500/40 text-blue-400 font-mono text-xs">SGPC-SCH-01</Badge>
                <Badge className="bg-blue-500/20 text-blue-300 text-[10px]">Educational Tier</Badge>
              </div>
              <CardTitle className="text-lg font-black text-slate-950 dark:text-white">ਤਨਖਾਹ ਟੀਚਿੰਗ ਸਟਾਫ (ਅਨਕਵਰਡ)</CardTitle>
              <CardDescription className="text-xs text-slate-700 dark:text-slate-700 dark:text-slate-400 font-bold font-bold">Teaching Faculty & Academic Educators Monthly Payroll</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-slate-700 dark:text-slate-400 font-bold">Approved Norm:</span>
                <span className="font-black text-slate-950 dark:text-white font-mono">₹45,50,000</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-slate-700 dark:text-slate-400 font-bold">Quarterly Limits:</span>
                <span className="text-blue-300">25% · 25% · 25% · 25%</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-700 dark:text-slate-400 font-bold">Cap Enforcement:</span>
                <span className="text-emerald-400 font-bold">Biometric Synced Payroll</span>
              </div>
            </CardContent>
          </Card>

          {/* Card 2: Student Bus Fleet & Transport */}
          <Card className="rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-slate-900 hover:border-amber-400 transition-all p-2 shadow-xl text-slate-950 dark:text-white">
            <CardHeader>
              <div className="flex items-center justify-between mb-2">
                <Badge variant="outline" className="border-amber-500/40 text-amber-400 font-mono text-xs">SGPC-SCH-03</Badge>
                <Badge className="bg-rose-500/20 text-rose-300 text-[10px]">Hard Stop Cap (100%)</Badge>
              </div>
              <CardTitle className="text-lg font-black text-slate-950 dark:text-white">ਪ੍ਰਾਇਵੇਟ ਬੱਸਾਂ ਦਾ ਖਰਚਾ / ਠੇਕਾ</CardTitle>
              <CardDescription className="text-xs text-slate-700 dark:text-slate-700 dark:text-slate-400 font-bold font-bold">Dedicated School Bus Route Fleet Subcontracts & Commute</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-slate-700 dark:text-slate-400 font-bold">Approved Norm:</span>
                <span className="font-black text-slate-950 dark:text-white font-mono">₹35,00,000</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-slate-700 dark:text-slate-400 font-bold">Quarterly Limits:</span>
                <span className="text-amber-800 dark:text-amber-300 font-extrabold">20% · 30% · 25% · 25%</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-700 dark:text-slate-400 font-bold">Fuel & Diesel Add-on:</span>
                <span className="text-amber-400 font-bold">₹2,00,000 Logbook Tracked</span>
              </div>
            </CardContent>
          </Card>

          {/* Card 3: Guru Ka Langar Provisions */}
          <Card className="rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-slate-900 hover:border-emerald-400 transition-all p-2 shadow-xl text-slate-950 dark:text-white">
            <CardHeader>
              <div className="flex items-center justify-between mb-2">
                <Badge variant="outline" className="border-emerald-500/40 text-emerald-400 font-mono text-xs">SGPC-BUD-01</Badge>
                <Badge className="bg-emerald-500/20 text-emerald-300 text-[10px]">Gurdwara & Shrine Tier</Badge>
              </div>
              <CardTitle className="text-lg font-black text-slate-950 dark:text-white">ਗੁਰੂ ਕਾ ਲੰਗਰ ਰਸਦ ਅਤੇ ਦੁੱਧ</CardTitle>
              <CardDescription className="text-xs text-slate-700 dark:text-slate-700 dark:text-slate-400 font-bold font-bold">Flour, Rice, Dairy & Uninterrupted Langar Maryada</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-slate-700 dark:text-slate-400 font-bold">Approved Norm:</span>
                <span className="font-black text-slate-950 dark:text-white font-mono">₹25,00,000</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-slate-700 dark:text-slate-400 font-bold">Quarterly Limits:</span>
                <span className="text-emerald-300">25% · 25% · 25% · 25%</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-700 dark:text-slate-400 font-bold">Reserve Corpus:</span>
                <span className="text-emerald-400 font-bold">Uninterrupted Supply Outlay</span>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Feature Highlights Grid */}
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 text-left shadow-md">
            <div className="flex items-center gap-2 text-blue-400 font-bold text-xs uppercase mb-1">
              <Plus className="w-4 h-4" /> Option to Add Custom Heads
            </div>
            <p className="text-xs text-slate-800 dark:text-slate-300 font-bold">
              Easily configure, save, and persist new budget heads with custom Punjabi/English titles, warning limits, and Q1-Q4 percentages.
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 text-left shadow-md">
            <div className="flex items-center gap-2 text-amber-400 font-bold text-xs uppercase mb-1">
              <FolderSync className="w-4 h-4" /> Auto-Sync to Branch Budgets
            </div>
            <p className="text-xs text-slate-800 dark:text-slate-300 font-bold">
              Central finance officers can broadcast all 46 predefined heads directly to registered branches or target schools in 1 click.
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 text-left shadow-md">
            <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs uppercase mb-1">
              <FileCheck2 className="w-4 h-4" /> Real-Time Burn Rate Audit
            </div>
            <p className="text-xs text-slate-800 dark:text-slate-300 font-bold">
              Track actual expense and advance vouchers against sanctioned limits with live variance audit PDF slips.
            </p>
          </div>
        </div>

        <div className="mt-10 text-center flex items-center justify-center gap-4 flex-wrap">
          <Link href="/dashboard/budgets">
            <Button className="h-12 px-8 rounded-2xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs uppercase tracking-wider gap-2 shadow-lg">
              <PieChart className="w-4 h-4" /> Open Full SGPC Budget Directory & Variance Builder
            </Button>
          </Link>
        </div>
      </section>

      {/* CORE ERP SUITE MODULES SHOWCASE */}
      <section id="modules" className="relative z-10 py-20 bg-slate-50 dark:bg-[#00141c] border-y border-slate-200/90 dark:border-white/10 text-slate-900 dark:text-slate-100">
        <div className="w-full max-w-[2560px] 3xl:max-w-[3440px] mx-auto px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-24">
          <div className="text-center space-y-4 max-w-3xl mx-auto mb-16">
            <Badge className="bg-orange-100 border-orange-300 text-orange-900 dark:bg-orange-500/15 dark:border-orange-500/30 dark:text-orange-300 font-bold uppercase tracking-widest text-[10px] py-1 px-3 font-bold">
              Complete Institutional Enterprise Stack • ਮੁਕੰਮਲ ਸੰਸਥਾਗਤ ਈ.ਆਰ.ਪੀ.
            </Badge>
            <h2 className="text-3xl sm:text-5xl font-black uppercase text-slate-950 dark:text-white tracking-tight">
              Connected <span className="text-amber-700 dark:text-amber-400 font-black">ERP Modules</span>
            </h2>
            <p className="text-slate-800 dark:text-slate-300 font-bold text-sm sm:text-base font-bold leading-relaxed">
              One connected ecosystem for finance, school administration, teaching and learning, student services, staff workflows, procurement, institutional governance and verifiable records—with role-based portals and multi-branch oversight.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-4 gap-6">
            
            {/* 1. Accounts & Ledgers */}
            <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 hover:border-amber-400 shadow-md hover:shadow-2xl transition-all group text-slate-950 dark:text-white">
              <div className="h-12 w-12 rounded-2xl bg-amber-500/15 text-amber-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <Scale className="w-6 h-6" />
              </div>
              <h3 className="text-base font-black text-slate-950 dark:text-white uppercase tracking-wide">Double-Entry Ledger</h3>
              <p className="text-xs text-amber-400 font-bold mt-0.5">ਦੋਹਰੀ ਲੇਖਾ ਪ੍ਰਣਾਲੀ ਤੇ ਵਹੀ-ਖਾਤਾ</p>
              <p className="text-xs text-slate-800 dark:text-slate-300 font-bold mt-2 leading-relaxed">
                Institutional Daybook, Journal Vouchers, Multi-Fund General Ledgers, and exportable Tally XML bridge for audit readiness.
              </p>
            </div>

            {/* 2. Biometric Payroll */}
            <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 hover:border-amber-400 shadow-md hover:shadow-2xl transition-all group text-slate-950 dark:text-white">
              <div className="h-12 w-12 rounded-2xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <Fingerprint className="w-6 h-6" />
              </div>
              <h3 className="text-base font-black text-slate-950 dark:text-white uppercase tracking-wide">Biometric Payroll</h3>
              <p className="text-xs text-emerald-400 font-bold mt-0.5">ਬਾਇਓਮੈਟ੍ਰਿਕ ਹਾਜ਼ਰੀ ਤੇ ਤਨਖਾਹ</p>
              <p className="text-xs text-slate-800 dark:text-slate-300 font-bold mt-2 leading-relaxed">
                Direct hardware biometric attendance synchronization, statutory deductions, loan advances, and encrypted salary slips.
              </p>
            </div>

            {/* 3. Fee Terminal */}
            <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 hover:border-amber-400 shadow-md hover:shadow-2xl transition-all group text-slate-950 dark:text-white">
              <div className="h-12 w-12 rounded-2xl bg-orange-500/15 text-orange-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <Receipt className="w-6 h-6" />
              </div>
              <h3 className="text-base font-black text-slate-950 dark:text-white uppercase tracking-wide">Student Fee Terminal</h3>
              <p className="text-xs text-orange-400 font-bold mt-0.5">ਵਿਦਿਆਰਥੀ ਫੀਸ ਕਾਊਂਟਰ</p>
              <p className="text-xs text-slate-800 dark:text-slate-300 font-bold mt-2 leading-relaxed">
                Academic fee registries, multi-term collection schedules, UPI QR payments, and instant WhatsApp/Email digital receipts.
              </p>
            </div>

            {/* 4. Communication Hub */}
            <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 hover:border-amber-400 shadow-md hover:shadow-2xl transition-all group text-slate-950 dark:text-white">
              <div className="h-12 w-12 rounded-2xl bg-sky-500/15 text-sky-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <Send className="w-6 h-6" />
              </div>
              <h3 className="text-base font-black text-slate-950 dark:text-white uppercase tracking-wide">Outward Dispatch & DAK</h3>
              <p className="text-xs text-sky-400 font-bold mt-0.5">ਨਿਕਾਸੀ ਡਾਕ ਤੇ ਦਫ਼ਤਰੀ ਪੱਤਰ</p>
              <p className="text-xs text-slate-800 dark:text-slate-300 font-bold mt-2 leading-relaxed">
                Outward Dispatch registry, document uploads, postal Speed Post tracking, Head Office duty tracking, and Raavi letter editor.
              </p>
            </div>

            {/* 5. BRS & Cheques */}
            <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 hover:border-amber-400 shadow-md hover:shadow-2xl transition-all group text-slate-950 dark:text-white">
              <div className="h-12 w-12 rounded-2xl bg-purple-500/15 text-purple-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <FileCheck2 className="w-6 h-6" />
              </div>
              <h3 className="text-base font-black text-slate-950 dark:text-white uppercase tracking-wide">Bank Reconciliation (BRS)</h3>
              <p className="text-xs text-purple-400 font-bold mt-0.5">ਬੈਂਕ ਮਿਲਾਨ ਤੇ ਚੈੱਕ ਰਜਿਸਟਰ</p>
              <p className="text-xs text-slate-800 dark:text-slate-300 font-bold mt-2 leading-relaxed">
                Automated bank statement reconciliation (BRS), cheque register, unpresented cheques, and cleared balances.
              </p>
            </div>

            {/* 6. Anti-Counterfeit QR */}
            <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 hover:border-amber-400 shadow-md hover:shadow-2xl transition-all group text-slate-950 dark:text-white">
              <div className="h-12 w-12 rounded-2xl bg-rose-500/15 text-rose-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <QrCode className="w-6 h-6" />
              </div>
              <h3 className="text-base font-black text-slate-950 dark:text-white uppercase tracking-wide">QR Anti-Counterfeit</h3>
              <p className="text-xs text-rose-400 font-bold mt-0.5">ਸੁਰੱਖਿਅਤ QR ਕੋਡ ਤਸਦੀਕ</p>
              <p className="text-xs text-slate-800 dark:text-slate-300 font-bold mt-2 leading-relaxed">
                Tamper-proof cryptographic seals embedded on every voucher, certificate, circular, and receipt for public verification.
              </p>
            </div>

            {/* 7. Inventory & Stores */}
            <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 hover:border-amber-400 shadow-md hover:shadow-2xl transition-all group text-slate-950 dark:text-white">
              <div className="h-12 w-12 rounded-2xl bg-teal-500/15 text-teal-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <Warehouse className="w-6 h-6" />
              </div>
              <h3 className="text-base font-black text-slate-950 dark:text-white uppercase tracking-wide">Stores & Procurement</h3>
              <p className="text-xs text-teal-400 font-bold mt-0.5">ਸਟੋਰ ਤੇ ਖਰੀਦ ਪ੍ਰਬੰਧ (PO)</p>
              <p className="text-xs text-slate-800 dark:text-slate-300 font-bold mt-2 leading-relaxed">
                8-digit security key POs, 3-member purchase committee, store receipt GRN, and single serial PDF dossier generation.
              </p>
            </div>

            {/* 8. Fleet & Transport */}
            <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 hover:border-amber-400 shadow-md hover:shadow-2xl transition-all group text-slate-950 dark:text-white">
              <div className="h-12 w-12 rounded-2xl bg-yellow-500/15 text-yellow-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <Truck className="w-6 h-6" />
              </div>
              <h3 className="text-base font-black text-slate-950 dark:text-white uppercase tracking-wide">Fleet & Vehicles</h3>
              <p className="text-xs text-yellow-400 font-bold mt-0.5">ਸਕੂਲ ਬੱਸਾਂ ਤੇ ਗੱਡੀਆਂ</p>
              <p className="text-xs text-slate-800 dark:text-slate-300 font-bold mt-2 leading-relaxed">
                Institutional vehicle logs, fuel consumption audit, scheduled maintenance, and driver journey rosters.
              </p>
            </div>

          </div>
        </div>
      </section>

      {/* DETAILED MODULE DIRECTORY — PUBLIC HOMEPAGE */}
      <section id="module-directory" className="relative z-10 py-20 bg-white border-y border-slate-200/90 text-slate-950 dark:text-white">
        <div className="w-full max-w-[2560px] 3xl:max-w-[3440px] mx-auto px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-24">
          <SystemDescriptionHub />
        </div>
      </section>

      {/* ACADEMIC MANAGEMENT & DIGITAL LEARNING */}
      <section id="academic" className="academic-home-section relative z-10 isolate overflow-hidden py-20 text-slate-100">
        <div aria-hidden="true" className="academic-home-glow academic-home-glow-one" />
        <div aria-hidden="true" className="academic-home-glow academic-home-glow-two" />
        <div className="relative mx-auto w-full max-w-[2560px] px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-24">
          <div className="mb-12 grid gap-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
            <div className="max-w-4xl space-y-5">
              <Badge className="border border-sky-300/30 bg-sky-300/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-sky-200">
                Academic Management &amp; Digital Learning · ਵਿਦਿਅਕ ਪ੍ਰਬੰਧ
              </Badge>
              <h2 className="text-3xl font-black leading-tight tracking-tight text-white sm:text-5xl lg:text-6xl">
                From school office
                <br />
                to <span className="academic-home-title-accent">smart classroom.</span>
              </h2>
              <p className="max-w-3xl text-sm font-medium leading-7 text-slate-300 sm:text-base">
                One connected place for planning, teaching, student support and assessment. Open a workspace to use the tools already available in SGPC Ledger.
              </p>
            </div>
            <div className="academic-home-count-card flex items-center gap-4 self-start rounded-2xl px-5 py-4 lg:self-end">
              <div className="academic-home-pulse-dot" aria-hidden="true" />
              <div>
                <p className="text-2xl font-black text-white">12</p>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-300">Academic workspaces</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {[
              { icon: CalendarDays, title: 'Academic Planner & Timetable', punjabi: 'ਟਾਈਮ ਟੇਬਲ ਤੇ ਕੈਲੰਡਰ', desc: 'Plan syllabus coverage, lesson plans, class timetables and teacher handovers.', href: '/dashboard/academic-planner' },
              { icon: Sparkles, title: 'AI Learning Assistant', punjabi: 'ਏ.ਆਈ. ਸਿੱਖਿਆ ਸਹਾਇਕ', desc: 'Ask for guided explanations, study support and classroom learning ideas.', href: '/dashboard/ai' },
              { icon: BookOpen, title: 'Digital Lessons & Resources', punjabi: 'ਡਿਜੀਟਲ ਪਾਠ ਤੇ ਨੋਟਸ', desc: 'Browse chapter lessons, videos, worksheets, notes and quizzes.', href: '/dashboard/academic-planner?tab=chapters' },
              { icon: Layers, title: 'Bulk Academic Module Creation', punjabi: 'ਜਮਾਤਾਂ ਤੇ ਵਿਸ਼ੇ ਪ੍ਰਬੰਧ', desc: 'Create syllabus chapter records across selected classes and subjects.', href: '/dashboard/batch-modules' },
              { icon: Activity, title: 'Homework & Assignments', punjabi: 'ਹੋਮਵਰਕ ਤੇ ਅਸਾਈਨਮੈਂਟ', desc: 'Publish class diary entries, homework and submission deadlines.', href: '/dashboard/digital-diary' },
              { icon: CheckCircle2, title: 'Examinations & Report Cards', punjabi: 'ਇਮਤਿਹਾਨ ਤੇ ਨਤੀਜਾ ਕਾਰਡ', desc: 'Plan examinations, record marks and manage results and report cards.', href: '/dashboard/examinations' },
              { icon: GraduationCap, title: 'Remedial Learning', punjabi: 'ਵਾਧੂ ਪੜ੍ਹਾਈ ਸਹਾਇਤਾ', desc: 'Organize adaptive practice, learning groups and remedial sessions.', href: '/dashboard/academic-planner?tab=chapters' },
              { icon: Users, title: 'Teacher & Staff Identity', punjabi: 'ਅਧਿਆਪਕ ਪ੍ਰੋਫਾਈਲ', desc: 'Review staff profiles, records and assigned institutional information.', href: '/dashboard/staff-documents' },
              { icon: BookOpen, title: 'Video Lessons & Resources', punjabi: 'ਵੀਡੀਓ ਸਿੱਖਿਆ ਸਰੋਤ', desc: 'Open curated video lessons and connect them with chapter resources.', href: '/dashboard/academic-planner?tab=videos' },
              { icon: CalendarDays, title: 'Live Classroom Integration', punjabi: 'ਆਨਲਾਈਨ ਲਾਈਵ ਕਲਾਸ', desc: 'Schedule and manage remote classes, including supported Zoom sessions.', href: '/dashboard/academic-planner?tab=zoom' },
              { icon: Send, title: 'Student & Family Communication', punjabi: 'ਮਾਪੇ ਤੇ ਵਿਦਿਆਰਥੀ ਸੰਚਾਰ', desc: 'Use school messaging and communication tools for student and family updates.', href: '/dashboard/communication?tab=messages' },
              { icon: ShieldCheck, title: 'Approval Workflows', punjabi: 'ਪ੍ਰਵਾਨਗੀ ਕਾਰਜ-ਪ੍ਰਣਾਲੀ', desc: 'Review and process institutional requests through configured approval workflows.', href: '/dashboard/workflows' },
            ].map(({ icon: Icon, title, punjabi, desc, href }, index) => (
              <Link
                key={title}
                href={href}
                aria-label={`Open ${title} workspace`}
                className="academic-module-card group flex min-h-[220px] flex-col rounded-3xl p-5 sm:p-6"
                style={{ '--academic-card-index': index } as React.CSSProperties}
              >
                <div className="mb-5 flex items-start justify-between gap-3">
                  <div className="academic-module-icon flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="academic-module-link-icon flex h-9 w-9 items-center justify-center rounded-full" aria-hidden="true">
                    <ArrowRight className="h-4 w-4" />
                  </span>
                </div>
                <h3 className="text-sm font-black uppercase leading-snug tracking-wide text-white">{title}</h3>
                <p className="mt-1 text-xs font-bold text-sky-200">{punjabi}</p>
                <p className="mt-3 flex-1 text-xs font-medium leading-relaxed text-slate-300">{desc}</p>
                <span className="mt-5 inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.15em] text-sky-200">
                  Open workspace <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </span>
              </Link>
            ))}
          </div>
          <p className="mt-6 text-center text-xs text-slate-400">
            Available actions are controlled by your assigned role, institution and branch permissions.
          </p>
        </div>
      </section>

            {/* PORTALS & CLEARANCE ACCESS SECTION (BALANCED 6-COLUMN RESPONSIVE GRID) */}
      <section id="portals" className="relative z-10 py-20 w-full max-w-[2560px] 3xl:max-w-[3440px] mx-auto px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-24 bg-white dark:bg-[#00171f] border-y border-slate-200/90 dark:border-white/10 text-slate-900 dark:text-slate-100">
        <div className="text-center space-y-4 max-w-3xl mx-auto mb-16">
          <Badge className="bg-amber-100 border-amber-300 text-amber-900 dark:bg-amber-500/15 dark:border-amber-500/30 dark:text-amber-300 font-bold uppercase tracking-widest text-[10px] py-1 px-3 font-bold">
            Role-Based Clearance Engine • ਵੱਖੋ-ਵੱਖਰੇ ਲਾਗਇਨ ਪੋਰਟਲ
          </Badge>
          <h2 className="text-3xl sm:text-5xl font-black uppercase text-slate-950 dark:text-white tracking-tight">
            Institutional <span className="text-amber-700 dark:text-amber-400 font-black">Login Portals</span>
          </h2>
          <p className="text-slate-800 dark:text-slate-300 font-bold text-sm sm:text-base font-bold leading-relaxed">
            Role-separated authentication gates ensure distinct, audit-segregated access for auditors, branch operators, principals, teachers, students, and executive secretaries.
          </p>
        </div>

        {/* Responsive Grid with Clean Alignment for all 6 Portals */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-6">
          
          {/* 1. Auditor Portal */}
          <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 hover:border-indigo-400 transition-all flex flex-col justify-between shadow-xl hover:shadow-2xl text-slate-950 dark:text-white">
            <div className="space-y-4">
              <div className="h-12 w-12 rounded-2xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <Badge className="bg-indigo-500/20 text-indigo-300 border-indigo-500/40 text-[10px]">
                LEVEL 1 AUDITOR
              </Badge>
              <h3 className="text-xl font-black text-slate-950 dark:text-white">Auditor Portal</h3>
              <p className="text-xs text-indigo-800 dark:text-indigo-300 font-bold">ਆਡੀਟਰ ਪੋਰਟਲ</p>
              <p className="text-xs text-slate-800 dark:text-slate-300 font-bold leading-relaxed">
                Centralized audit dashboard for financial oversight, voucher approvals, salary clearance, budget review, and bank reconciliation.
              </p>
            </div>
            <Link href="/login/admin" className="mt-6">
              <Button className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs uppercase tracking-wider h-11 rounded-xl gap-2 shadow-md">
                Auditor Login <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </div>

          {/* 2. Branch Portal */}
          <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 hover:border-amber-400 transition-all flex flex-col justify-between shadow-xl hover:shadow-2xl text-slate-950 dark:text-white">
            <div className="space-y-4">
              <div className="h-12 w-12 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
                <Building2 className="w-6 h-6" />
              </div>
              <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/40 text-[10px]">
                OPERATIONS DESK
              </Badge>
              <h3 className="text-xl font-black text-slate-950 dark:text-white">Institution Portal</h3>
              <p className="text-xs text-amber-800 dark:text-amber-300 font-bold">ਸੰਸਥਾ / ਬ੍ਰਾਂਚ ਪੋਰਟਲ</p>
              <p className="text-xs text-slate-800 dark:text-slate-300 font-bold leading-relaxed">
                Colleges & schools: Submit salary bills, record fee receipts, request budget advances, and log local DAK.
              </p>
            </div>
            <Link href="/login/branch" className="mt-6">
              <Button className="w-full bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs uppercase tracking-wider h-11 rounded-xl gap-2 shadow-md">
                Branch Login <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </div>

          {/* 3. Principal Portal */}
          <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 hover:border-violet-400 transition-all flex flex-col justify-between shadow-xl hover:shadow-2xl text-slate-950 dark:text-white">
            <div className="space-y-4">
              <div className="h-12 w-12 rounded-2xl bg-violet-500/20 text-violet-400 flex items-center justify-center">
                <GraduationCap className="w-6 h-6" />
              </div>
              <Badge className="bg-violet-500/20 text-violet-300 border-violet-500/40 text-[10px]">
                INSTITUTIONAL REVIEW
              </Badge>
              <h3 className="text-xl font-black text-slate-950 dark:text-white">Principal Portal</h3>
              <p className="text-xs text-violet-800 dark:text-violet-300 font-bold">ਪ੍ਰਿੰਸੀਪਲ ਪੋਰਟਲ</p>
              <p className="text-xs text-slate-800 dark:text-slate-300 font-bold leading-relaxed">
                Review branch submissions, bills, salary, advances, purchase orders, and financial reports before Auditor verification.
              </p>
            </div>
            <Link href="/login/principal" className="mt-6">
              <Button className="w-full bg-violet-600 hover:bg-violet-700 text-white font-bold text-xs uppercase tracking-wider h-11 rounded-xl gap-2 shadow-md">
                Principal Login <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </div>

          {/* 4. Staff Portal */}
          <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 hover:border-emerald-400 transition-all flex flex-col justify-between shadow-xl hover:shadow-2xl text-slate-950 dark:text-white">
            <div className="space-y-4">
              <div className="h-12 w-12 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                <Users className="w-6 h-6" />
              </div>
              <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40 text-[10px]">
                STAFF SELF-SERVICE
              </Badge>
              <h3 className="text-xl font-black text-slate-950 dark:text-white">Staff Portal</h3>
              <p className="text-xs text-emerald-800 dark:text-emerald-300 font-bold">ਅਮਲਾ ਤੇ ਅਧਿਆਪਕ ਪੋਰਟਲ</p>
              <p className="text-xs text-slate-800 dark:text-slate-300 font-bold leading-relaxed">
                Workspace for staff & teachers to submit leaves, review attendance and salary, manage records, and support academic tasks.
              </p>
            </div>
            <Link href="/login/staff" className="mt-6">
              <Button className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs uppercase tracking-wider h-11 rounded-xl gap-2 shadow-md">
                Staff Login <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </div>

          {/* 5. Student Portal */}
          <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 hover:border-blue-400 transition-all flex flex-col justify-between shadow-xl hover:shadow-2xl text-slate-950 dark:text-white">
            <div className="space-y-4">
              <div className="h-12 w-12 rounded-2xl bg-blue-500/20 text-blue-400 flex items-center justify-center">
                <BookOpen className="w-6 h-6" />
              </div>
              <Badge className="bg-blue-500/20 text-blue-300 border-blue-500/40 text-[10px]">
                STUDENT HUB
              </Badge>
              <h3 className="text-xl font-black text-slate-950 dark:text-white">Student Portal</h3>
              <p className="text-xs text-blue-800 dark:text-blue-300 font-bold">ਵਿਦਿਆਰਥੀ ਪੋਰਟਲ</p>
              <p className="text-xs text-slate-800 dark:text-slate-300 font-bold leading-relaxed">
                Access timetables, chapter resources, assignments, exams, progress cards, and review fee dues with parent support.
              </p>
            </div>
            <Link href="/login/student" className="mt-6">
              <Button className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs uppercase tracking-wider h-11 rounded-xl gap-2 shadow-md">
                Student Login <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </div>

          {/* 6. Executive / Secretary Portal */}
          <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 hover:border-teal-400 transition-all flex flex-col justify-between shadow-xl hover:shadow-2xl text-slate-950 dark:text-white">
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <div className="relative w-16 h-16 rounded-2xl overflow-hidden border-2 border-teal-400/50 shadow-lg bg-teal-950/60 shrink-0">
                  <Image
                    src="/secretary-education.jpg"
                    alt="Secretary Education, SGPC"
                    width={64}
                    height={64}
                    className="w-full h-full object-cover object-top hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div>
                  <Badge className="bg-teal-500/20 text-teal-300 border-teal-500/40 text-[10px]">
                    SECRETARIAT CLEARANCE
                  </Badge>
                  <h3 className="text-xl font-black text-slate-950 dark:text-white mt-0.5">Secretary Portal</h3>
                  <p className="text-xs text-teal-800 dark:text-teal-300 font-bold">ਸਕੱਤਰ ਪੋਰਟਲ</p>
                </div>
              </div>
              <p className="text-xs text-slate-800 dark:text-slate-300 font-bold leading-relaxed">
                Executive Secretariat oversight, multi-branch consolidated reporting, and high-level bill sanctions (&ge; ₹5,000 threshold).
              </p>
            </div>
            <Link href="/login/executive" className="mt-6">
              <Button className="w-full bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs uppercase tracking-wider h-11 rounded-xl gap-2 shadow-md">
                Secretary Login <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </div>

        </div>
      </section>

      {/* INSTITUTIONAL FOOTER (CLEAN & THEME-AWARE) */}
      <footer className="relative z-10 border-t border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#001117] pt-16 pb-12 text-slate-800 dark:text-slate-300 font-bold text-xs transition-colors duration-300">
        <div className="w-full max-w-[2560px] 3xl:max-w-[3440px] mx-auto px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-24 space-y-12">
          
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="space-y-4 md:col-span-2">
              <Logo size="md" subtitleText="SINCE 2025" />
              <p className="text-slate-700 dark:text-slate-300 font-bold text-xs leading-relaxed max-w-md mt-4">
                SGPC Ledger brings institutional finance, administration and education together across a multi-branch network of Gurdwaras, schools, colleges and central directorates. Its connected workflows cover double-entry accounting, central control engine, budgets, approvals, payroll, student fees, academic planning, digital learning, assessments, communications and document verification.
              </p>
              <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/50 text-amber-900 dark:text-amber-300 text-xs font-bold shadow-sm">
                <MapPin className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>ੴ ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ · Amritsar, Punjab</span>
              </div>
            </div>

            <div>
              <div className="mb-4">
                <h4 className="text-sm font-black text-slate-950 dark:text-white uppercase tracking-wider">
                  Core Systems • ਮੁੱਖ ਪ੍ਰਣਾਲੀਆਂ
                </h4>
                <div className="mt-1 h-0.5 w-10 bg-amber-500 rounded-full" />
              </div>
              <ul className="space-y-2.5">
                <li>
                  <a href="#accounting-engine" className="text-amber-800 hover:text-amber-900 dark:text-amber-400 dark:hover:text-amber-300 font-black transition-colors flex items-center gap-1.5">
                    <ChevronRight className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span>ਕੇਂਦਰੀ ਲੇਖਾ ਇੰਜਣ (Central Accounting Engine)</span>
                  </a>
                </li>
                <li>
                  <a href="#communication-hub" className="text-slate-700 hover:text-amber-700 dark:text-slate-200 dark:hover:text-amber-300 font-bold transition-colors flex items-center gap-1.5">
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>DAK & Communication Hub (ਡਾਕ ਹੱਬ)</span>
                  </a>
                </li>
                <li>
                  <a href="#budget-norms" className="text-slate-700 hover:text-amber-700 dark:text-slate-200 dark:hover:text-amber-300 font-bold transition-colors flex items-center gap-1.5">
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>SGPC 46-Head Budget Norms (ਬਜਟ ਮਦਾਂ)</span>
                  </a>
                </li>
                <li>
                  <Link href="/dashboard/budgets" className="text-slate-700 hover:text-amber-700 dark:text-slate-200 dark:hover:text-amber-300 font-bold transition-colors flex items-center gap-1.5">
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>Multi-Branch Budget Sync</span>
                  </Link>
                </li>
                <li>
                  <Link href="/dashboard/general-ledger" className="text-slate-700 hover:text-amber-700 dark:text-slate-200 dark:hover:text-amber-300 font-bold transition-colors flex items-center gap-1.5">
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>Double-Entry General Ledger</span>
                  </Link>
                </li>
                <li>
                  <Link href="/dashboard/salary" className="text-slate-700 hover:text-amber-700 dark:text-slate-200 dark:hover:text-amber-300 font-bold transition-colors flex items-center gap-1.5">
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>Biometric Payroll Engine</span>
                  </Link>
                </li>
                <li>
                  <a href="#schools-directory" className="text-amber-800 hover:text-amber-900 dark:text-amber-400 dark:hover:text-amber-300 font-black transition-colors flex items-center gap-1.5">
                    <ChevronRight className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span>ਸਕੂਲ ਡਾਇਰੈਕਟਰੀ (53 Institutions)</span>
                  </a>
                </li>
                <li>
                  <Link href="/pay" className="text-sky-800 hover:text-sky-900 dark:text-sky-400 dark:hover:text-sky-300 font-black transition-colors flex items-center gap-1.5">
                    <ChevronRight className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                    <span>Online Fee Payment Portal (ਫੀਸ ਪੋਰਟਲ)</span>
                  </Link>
                </li>
                <li>
                  <Link href="/school-enquiry" className="text-emerald-800 hover:text-emerald-900 dark:text-emerald-400 dark:hover:text-emerald-300 font-black transition-colors flex items-center gap-1.5">
                    <ChevronRight className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>Admission Enquiry Desk (ਦਾਖਲਾ ਪੁੱਛਗਿੱਛ)</span>
                  </Link>
                </li>
                <li>
                  <Link href="/dashboard/fee-management" className="text-slate-700 hover:text-amber-700 dark:text-slate-200 dark:hover:text-amber-300 font-bold transition-colors flex items-center gap-1.5">
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>Student Fee Terminal</span>
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <div className="mb-4">
                <h4 className="text-sm font-black text-slate-950 dark:text-white uppercase tracking-wider">
                  Verification & Security • ਸੁਰੱਖਿਆ
                </h4>
                <div className="mt-1 h-0.5 w-10 bg-sky-500 rounded-full" />
              </div>
              <ul className="space-y-2.5">
                <li>
                  <Link href="/verify" className="text-amber-800 hover:text-amber-900 dark:text-amber-400 dark:hover:text-amber-300 font-black transition-colors flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>Verify Official Document (ਵਾਊਚਰ ਪੜਤਾਲ)</span>
                  </Link>
                </li>
                <li>
                  <Link href="/login/admin" className="text-slate-700 hover:text-indigo-700 dark:text-slate-200 dark:hover:text-indigo-300 font-bold transition-colors flex items-center gap-1.5">
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>Auditor Clearance Desk</span>
                  </Link>
                </li>
                <li>
                  <Link href="/login/branch" className="text-slate-700 hover:text-amber-700 dark:text-slate-200 dark:hover:text-amber-300 font-bold transition-colors flex items-center gap-1.5">
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>Branch Operations Desk</span>
                  </Link>
                </li>
                <li>
                  <Link href="/login/principal" className="text-slate-700 hover:text-violet-700 dark:text-slate-200 dark:hover:text-violet-300 font-bold transition-colors flex items-center gap-1.5">
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>Principal Review Desk</span>
                  </Link>
                </li>
                <li>
                  <Link href="/login/staff" className="text-slate-700 hover:text-emerald-700 dark:text-slate-200 dark:hover:text-emerald-300 font-bold transition-colors flex items-center gap-1.5">
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>Staff Self-Service Portal</span>
                  </Link>
                </li>
                <li>
                  <Link href="/login/executive" className="text-slate-700 hover:text-teal-700 dark:text-slate-200 dark:hover:text-teal-300 font-bold transition-colors flex items-center gap-1.5">
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>Secretariat Clearance Portal</span>
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          {/* Bottom Copyright & Security Strip */}
          <div className="pt-8 border-t border-slate-200 dark:border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-600 dark:text-slate-400 font-bold">
            <div>
              © {new Date().getFullYear()} SGPC Ledger. Developed independently by Prabhjot Singh.
            </div>
            <div className="flex items-center gap-3 flex-wrap text-[11px]">
              <span className="px-2.5 py-0.5 rounded-full bg-slate-200/80 dark:bg-white/10 text-slate-800 dark:text-slate-300 font-bold">
                Cryptographically Sealed
              </span>
              <span>•</span>
              <span className="text-slate-800 dark:text-slate-200 font-bold">
                ੴ ਹਰ ਰੁਪਏ ਦਾ ਹਿਸਾਬ, ਹਰ ਵਿਦਿਆਰਥੀ ਦਾ ਭਵਿੱਖ
              </span>
              <span>•</span>
              <span className="text-amber-800 dark:text-amber-400 font-black">
                SGPC Ledger ERP v2.6
              </span>
            </div>
          </div>

        </div>
      </footer>
      <SpeedInsights />

    </div>
  );
}
