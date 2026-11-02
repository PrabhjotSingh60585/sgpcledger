'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useUser } from '@/firebase';
import { Logo } from '@/components/icons/logo';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Send,
  Inbox,
  PieChart,
  Wallet,
  Users,
  Receipt,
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
  Plus
} from 'lucide-react';

export default function HomePage() {
  const { user, loading } = useUser();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeModuleTab, setActiveModuleTab] = useState<'communication' | 'budget' | 'payroll' | 'fee' | 'ledger' | 'verify'>('communication');

  return (
    <div className="min-h-screen bg-[#00171f] text-slate-100 flex flex-col selection:bg-amber-500 selection:text-slate-950 font-sans antialiased overflow-x-hidden">
      
      {/* Background Decorative Gradients & Grid */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-amber-500/10 rounded-full blur-[140px]" />
        <div className="absolute top-1/3 -right-40 w-[30rem] h-[30rem] bg-orange-600/10 rounded-full blur-[160px]" />
        <div className="absolute -bottom-40 left-1/3 w-[32rem] h-[32rem] bg-amber-600/10 rounded-full blur-[180px]" />
        <div 
          className="absolute inset-0 opacity-[0.03] dark:opacity-[0.05]"
          style={{
            backgroundImage: `radial-gradient(rgba(245, 158, 11, 0.4) 1px, transparent 1px)`,
            backgroundSize: '32px 32px'
          }}
        />
      </div>

      {/* Top Banner for Active User Session */}
      {!loading && user && (
        <div className="relative z-50 bg-gradient-to-r from-amber-500/20 via-orange-500/20 to-amber-500/20 border-b border-amber-500/30 px-4 py-2.5 backdrop-blur-md">
          <div className="w-full max-w-[2560px] 3xl:max-w-[3440px] mx-auto px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-24 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
              <span className="font-semibold text-amber-200">
                Active Session Detected ({user.email || 'Authorized Officer'})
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

      {/* Global Navigation Bar */}
      <header className="sticky top-0 z-40 w-full backdrop-blur-xl bg-[#00171f]/85 border-b border-amber-500/15">
        <div className="w-full max-w-[2560px] 3xl:max-w-[3440px] mx-auto px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-24 h-20 flex items-center justify-between gap-4">
          
          {/* Brand Logo with Protected Size and Glow */}
          <Link href="/" className="shrink-0 transition-transform hover:scale-[1.02]">
            <Logo size="md" subtitleText="SINCE 2025" />
          </Link>

          {/* Desktop Navigation Links */}
          <nav className="hidden xl:flex items-center gap-4 2xl:gap-6 text-[11px] 2xl:text-xs font-bold uppercase tracking-wider text-slate-300 shrink">
            <a href="#overview" className="hover:text-amber-400 transition-colors whitespace-nowrap">Overview</a>
            <a href="#communication-hub" className="hover:text-amber-400 transition-colors flex items-center gap-1.5 whitespace-nowrap">
              <span>DAK & Communication</span>
              <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-amber-400/40 text-amber-300 bg-amber-500/10">Hub</Badge>
            </a>
            <a href="#budget-norms" className="hover:text-amber-400 transition-colors flex items-center gap-1.5 whitespace-nowrap">
              <span>SGPC Norms</span>
              <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-blue-400/40 text-blue-300 bg-blue-500/10">46 Heads</Badge>
            </a>
            <a href="#modules" className="hover:text-amber-400 transition-colors whitespace-nowrap">ERP Modules</a>\n            <a href="#academic" className="hover:text-amber-400 transition-colors whitespace-nowrap">Academic Suite</a>
            <a href="#portals" className="hover:text-amber-400 transition-colors whitespace-nowrap">Clearance Portals</a>
            <Link href="/verify" className="hover:text-amber-400 transition-colors flex items-center gap-1 text-amber-300 whitespace-nowrap">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
              <span>Verify Voucher</span>
            </Link>
          </nav>

          {/* Right Action Trigger */}
          <div className="hidden sm:flex items-center gap-2.5 shrink-0">
            <Link href="/verify">
              <Button variant="outline" size="sm" className="h-9 rounded-xl border-amber-500/30 text-amber-300 hover:bg-amber-500/10 text-xs font-semibold gap-1.5">
                <QrCode className="w-3.5 h-3.5" /> Verify QR
              </Button>
            </Link>
            <Link href={user ? '/dashboard' : '/login'}>
              <Button size="sm" className="h-9 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-slate-950 font-black text-xs gap-1.5 shadow-[0_0_20px_rgba(245,158,11,0.35)]">
                {user ? 'Open Dashboard' : 'Sign In to Portal'}
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </div>

          {/* Mobile/Compact Menu Button */}
          <button 
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="xl:hidden p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/5 border border-white/10"
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Dropdown Menu */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-[#00171f] border-b border-amber-500/20 px-6 py-6 space-y-4 animate-in slide-in-from-top-4 duration-300">
            <div className="flex flex-col gap-3 text-sm font-semibold uppercase tracking-wider text-slate-300">
              <a href="#overview" onClick={() => setMobileMenuOpen(false)} className="hover:text-amber-400 py-1">Overview</a>
              <a href="#communication-hub" onClick={() => setMobileMenuOpen(false)} className="hover:text-amber-400 py-1">DAK & Communication Hub</a>
              <a href="#budget-norms" onClick={() => setMobileMenuOpen(false)} className="hover:text-amber-400 py-1">School Budget Controls (46 Heads)</a>
              <a href="#modules" onClick={() => setMobileMenuOpen(false)} className="hover:text-amber-400 py-1">ERP Modules</a>\n              <a href="#academic" onClick={() => setMobileMenuOpen(false)} className="hover:text-amber-400 py-1">Academic Suite</a>
              <a href="#portals" onClick={() => setMobileMenuOpen(false)} className="hover:text-amber-400 py-1">Clearance Portals</a>
              <Link href="/verify" onClick={() => setMobileMenuOpen(false)} className="hover:text-amber-400 py-1 text-amber-300 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-amber-400" /> Verify Document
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

      {/* Animated homepage accountability tagline */}
      <div
        className="sgpc-tagline-marquee relative z-20 overflow-hidden border-b border-amber-400/20 bg-gradient-to-r from-[#082a32] via-[#12343a] to-[#082a32] text-amber-100"
        role="region"
        aria-label="SGPC Ledger motto"
      >
        <div className="sgpc-tagline-track">
          <div className="sgpc-tagline-group">
            <span className="sgpc-tagline-text">SGPC Ledger — Accountable for Every Rupee, Every Student’s Future.</span>
            <span className="sgpc-tagline-separator" aria-hidden="true">✦</span>
          </div>
          <div className="sgpc-tagline-group" aria-hidden="true">
            <span className="sgpc-tagline-text">SGPC Ledger — Accountable for Every Rupee, Every Student’s Future.</span>
            <span className="sgpc-tagline-separator">✦</span>
          </div>
        </div>
      </div>

      {/* Hero Section */}
      <section id="overview" className="relative z-10 pt-16 pb-20 lg:pt-24 lg:pb-32 px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-24 w-full max-w-[2560px] 3xl:max-w-[3440px] mx-auto flex flex-col items-center text-center">
        
        {/* Supreme Institutional Header Badge */}
        <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-amber-500/15 border border-amber-500/30 text-amber-300 shadow-xl backdrop-blur-md mb-8 animate-in fade-in slide-in-from-bottom-3 duration-700">
          <Building2 className="w-4 h-4 text-amber-400" />
          <span className="text-xs font-black uppercase tracking-[0.2em]">
            INDEPENDENTLY DEVELOPED SCHOOL ERP · FOR POTENTIAL SGPC EVALUATION
          </span>
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
        </div>

        {/* Hero Title */}
        <h1 className="text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight text-white max-w-5xl leading-[1.08] uppercase">
          Complete School ERP &{' '}
          <span className="bg-gradient-to-r from-amber-200 via-amber-400 to-orange-500 bg-clip-text text-transparent">
            School Management Platform
          </span>
        </h1>

        {/* Institutional accountability tagline */}
        <p className="mt-6 max-w-4xl text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight leading-snug text-center" aria-label="Accountable for Every Rupee, Every Student’s Future">
          <span className="text-amber-300">Accountable for Every Rupee,</span>{' '}
          <span className="text-white">Every Student’s Future.</span>
        </p>

        <div className="mt-5 max-w-3xl rounded-2xl border border-sky-400/25 bg-sky-500/10 px-5 py-3 text-sm leading-relaxed text-sky-100">
          <strong className="text-white">Development and authorship:</strong> SGPC Ledger is an independently developed software project by Prabhjot Singh, an SGPC employee. It is being prepared for institutional presentation and evaluation. Formal SGPC approval, adoption or deployment will be stated only after written institutional confirmation.
        </div>

        {/* Hero Subtitle */}
        <p className="mt-6 text-base sm:text-xl text-slate-300 max-w-3xl font-medium leading-relaxed">
          A connected school management platform bringing finance, administration, teachers, students and parents into one secure workflow. Manage double-entry accounts, Tally-ready reports, bank reconciliation, fee collection and UPI payments, payroll and biometric attendance, school budgets, procurement, inventory, academic planning, homework, examinations, report cards, timetables, digital learning and parent communication—with role-based access and multi-school oversight.
        </p>

        {/* Hero Action CTAs */}
        <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
          <Link href="/login">
            <Button size="lg" className="h-14 px-8 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-400 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-slate-950 font-black text-sm uppercase tracking-wider shadow-[0_0_35px_rgba(245,158,11,0.4)] transition-all transform hover:scale-105 gap-2">
              <Building2 className="w-5 h-5" /> Launch ERP Portals
            </Button>
          </Link>
          <Link href="/dashboard/dispatch">
            <Button size="lg" variant="outline" className="h-14 px-7 rounded-2xl border-amber-500/40 bg-slate-900/60 hover:bg-amber-500/10 text-white font-bold text-sm tracking-wide gap-2.5 backdrop-blur-md">
              <Send className="w-4 h-4 text-amber-400" /> Communication & DAK Hub
            </Button>
          </Link>
          <Link href="/dashboard/budgets">
            <Button size="lg" variant="outline" className="h-14 px-6 rounded-2xl border-blue-500/40 bg-blue-950/30 hover:bg-blue-900/40 text-blue-200 font-bold text-sm tracking-wide gap-2 backdrop-blur-md">
              <FolderSync className="w-4 h-4 text-blue-400" /> Budget Auto-Sync (46 Heads)
            </Button>
          </Link>
          <Link href="/verify">
            <Button size="lg" variant="ghost" className="h-14 px-6 rounded-2xl text-slate-300 hover:text-white hover:bg-white/5 font-bold text-sm tracking-wide gap-2 border border-white/10">
              <ShieldCheck className="w-4 h-4 text-emerald-400" /> Verify Document
            </Button>
          </Link>
        </div>

        {/* Core Pillars Metrics Strip */}
        <div className="mt-16 w-full grid grid-cols-2 md:grid-cols-4 gap-4 max-w-5xl">
          <div className="p-4 rounded-2xl bg-slate-900/50 border border-amber-500/20 backdrop-blur-md text-left">
            <div className="text-2xl sm:text-3xl font-black text-amber-400 tracking-tight">46+ Budget Heads</div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-200 mt-1">SGPC Standard Norms</div>
            <div className="text-[11px] text-slate-400 mt-0.5">School-wise budget allocation</div>
          </div>
          <div className="p-4 rounded-2xl bg-slate-900/50 border border-emerald-500/20 backdrop-blur-md text-left">
            <div className="text-2xl sm:text-3xl font-black text-emerald-400 tracking-tight">Multi-Branch</div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-200 mt-1">Multi-School Architecture</div>
            <div className="text-[11px] text-slate-400 mt-0.5">Role-based operations</div>
          </div>
          <div className="p-4 rounded-2xl bg-slate-900/50 border border-orange-500/20 backdrop-blur-md text-left">
            <div className="text-2xl sm:text-3xl font-black text-orange-400 tracking-tight">DAK Hub</div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-200 mt-1">Dispatch & Receipt</div>
            <div className="text-[11px] text-slate-400 mt-0.5">Speed Post & Diary Tracking</div>
          </div>
          <div className="p-4 rounded-2xl bg-slate-900/50 border border-sky-500/20 backdrop-blur-md text-left">
            <div className="text-2xl sm:text-3xl font-black text-sky-400 tracking-tight">Zero-Trust</div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-200 mt-1">Biometric 2FA Engine</div>
            <div className="text-[11px] text-slate-400 mt-0.5">Cryptographic QR Verification</div>
          </div>
        </div>

      </section>

      {/* FEATURE SPOTLIGHT: COMMUNICATION & DAK HUB */}
      <section id="communication-hub" className="relative z-10 py-20 bg-gradient-to-b from-[#00171f] via-[#00222e] to-[#00171f] border-y border-amber-500/20">
        <div className="w-full max-w-[2560px] 3xl:max-w-[3440px] mx-auto px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-24">
          <div className="flex flex-col lg:flex-row items-center justify-between gap-12">
            
            <div className="space-y-6 lg:max-w-xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/15 border border-orange-500/30 text-orange-400 text-xs font-bold uppercase tracking-widest">
                <Send className="w-3.5 h-3.5" /> School Administration Records
              </div>
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white uppercase leading-tight">
                Official Communication & <span className="text-amber-400">DAK Registry Hub</span>
              </h2>
              <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
                Manage school circulars, official letters, inward and outward correspondence, approval notes and inter-school communication through one traceable communication workspace.
              </p>

              <div className="space-y-3 pt-2">
                <div className="flex items-start gap-3">
                  <div className="h-6 w-6 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-bold text-white text-sm">Outgoing Dispatch Registry (ਨਿਕਾਸੀ ਡਾਕ):</span>{' '}
                    <span className="text-xs text-slate-300">Automated sequential dispatch numbers, Speed Post article barcodes, and recipient acknowledgements.</span>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="h-6 w-6 rounded-lg bg-orange-500/20 text-orange-400 flex items-center justify-center shrink-0 mt-0.5">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-bold text-white text-sm">Inward Diary Registry (ਆਮਦ ਡਾਕ):</span>{' '}
                    <span className="text-xs text-slate-300">Register correspondence from education departments, CISCE/CBSE boards, district offices, parents and other school stakeholders with priority and due-date tracking.</span>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="h-6 w-6 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-bold text-white text-sm">School Circular & Letter Editor:</span>{' '}
                    <span className="text-xs text-slate-300">Prepare school notices, circulars, bilingual letters and digitally verifiable documents using approved school templates.</span>
                  </div>
                </div>
              </div>

              <div className="pt-4 flex items-center gap-3">
                <Link href="/dashboard/dispatch">
                  <Button className="h-11 px-6 rounded-xl bg-orange-500 hover:bg-orange-600 text-slate-950 font-bold text-xs uppercase tracking-wider gap-2">
                    Open Outward Dispatch <Send className="w-4 h-4" />
                  </Button>
                </Link>
                <Link href="/dashboard/dispatch?dutyStatus=HO_PENDING">
                  <Button variant="outline" className="h-11 px-6 rounded-xl border-white/20 text-white hover:bg-white/5 text-xs font-bold gap-2">
                    Education Office Desk <FileCheck2 className="w-4 h-4" />
                  </Button>
                </Link>
              </div>
            </div>

            {/* DAK Visual Live Card */}
            <div className="w-full lg:max-w-md">
              <Card className="rounded-3xl border-amber-500/30 bg-slate-900/80 backdrop-blur-xl shadow-2xl overflow-hidden">
                <CardHeader className="bg-gradient-to-r from-amber-500/10 to-orange-500/10 border-b border-white/10 p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="h-3 w-3 rounded-full bg-rose-500" />
                      <span className="h-3 w-3 rounded-full bg-amber-500" />
                      <span className="h-3 w-3 rounded-full bg-emerald-500" />
                      <span className="text-[10px] font-mono text-slate-400 ml-2">SGPC-DAK-CORE-v2.6</span>
                    </div>
                    <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40 text-[10px]">
                      LIVE REGISTRY
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="p-6 space-y-4 font-mono text-xs">
                  <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-1.5">
                    <div className="flex items-center justify-between text-slate-400 text-[11px]">
                      <span>DISPATCH REF: SGPC/GEN/2026/0482</span>
                      <span className="text-amber-400 font-bold">SPEED POST: SP9482710IN</span>
                    </div>
                    <div className="font-sans font-bold text-white text-sm">
                      Re: Kar Seva Sanction for Heritage Sarovar Parikrama & Filtration Plant
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-slate-400">
                      <Badge variant="outline" className="text-[9px] border-slate-700 text-slate-300">Kar Seva Directorate</Badge>
                      <span>• Recipient: Manager, Sri Darbar Sahib</span>
                      <span className="text-emerald-400">• Digitally Sealed</span>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-1.5">
                    <div className="flex items-center justify-between text-slate-400 text-[11px]">
                      <span>INWARD DIARY: DAK/IN/2026/1190</span>
                      <span className="text-orange-400 font-bold">CONFIDENTIAL / URGENT</span>
                    </div>
                    <div className="font-sans font-bold text-white text-sm">
                      Annual Sikh Educational Institutions Grant Utilization & Audit Statement
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-slate-400">
                      <Badge variant="outline" className="text-[9px] border-slate-700 text-slate-300">Education Trust</Badge>
                      <span>• Received: Today, 09:30 AM</span>
                      <span className="text-sky-400">• Scanned PDF Attached</span>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between font-sans">
                    <div className="flex items-center gap-2">
                      <QrCode className="w-5 h-5 text-amber-400" />
                      <span className="text-xs text-amber-200 font-semibold">Anti-Counterfeit QR Stamping Active</span>
                    </div>
                    <span className="text-[10px] text-amber-400 font-bold uppercase tracking-wider">Verifiable Online</span>
                  </div>
                </CardContent>
              </Card>
            </div>

          </div>
        </div>
      </section>

      {/* FEATURE SPOTLIGHT: SGPC STANDARD BUDGET NORMS (46 HEADS & AUTO-SYNC) */}
      <section id="budget-norms" className="relative z-10 py-20 w-full max-w-[2560px] 3xl:max-w-[3440px] mx-auto px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-24">
        <div className="text-center space-y-4 max-w-3xl mx-auto mb-16">
          <div className="flex items-center justify-center gap-2 flex-wrap">
            <Badge className="bg-amber-500/15 border-amber-500/30 text-amber-300 uppercase tracking-widest text-[10px] py-1 px-3">
              Financial Governance & Statutory Control
            </Badge>
            <Badge className="bg-blue-500/15 border-blue-500/30 text-blue-300 uppercase tracking-widest text-[10px] py-1 px-3">
              46 Budget Heads
            </Badge>
          </div>
          <h2 className="text-3xl sm:text-5xl font-black uppercase text-white tracking-tight">
            School <span className="text-amber-400">Budget Heads & Multi-School Allocation</span>
          </h2>
          <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
            Plan school budgets across approved heads, allocate limits by term or quarter, create controlled custom heads, and compare approved budgets with actual expenditure. Multi-school synchronization and approval controls support consistent financial oversight.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Card 1: School Teaching Salaries */}
          <Card className="rounded-3xl border-blue-500/30 bg-slate-900/60 backdrop-blur-md hover:border-blue-400/60 transition-all p-2">
            <CardHeader>
              <div className="flex items-center justify-between mb-2">
                <Badge variant="outline" className="border-blue-500/40 text-blue-400 font-mono text-xs">SCHOOL-BUD-01</Badge>
                <Badge className="bg-blue-500/20 text-blue-300 text-[10px]">Educational Tier</Badge>
              </div>
              <CardTitle className="text-lg font-bold text-white">ਤਨਖਾਹ ਟੀਚਿੰਗ ਸਟਾਫ (ਅਨਕਵਰਡ)</CardTitle>
              <CardDescription className="text-xs text-slate-400">Teaching Faculty & Academic Educators Monthly Payroll</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-slate-400">Approved School Allocation:</span>
                <span className="font-bold text-white font-mono">School-approved allocation</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-slate-400">Quarterly Allocation:</span>
                <span className="text-blue-300">25% · 25% · 25% · 25%</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-400">Cap Enforcement:</span>
                <span className="text-emerald-400 font-bold">Attendance-Linked Payroll</span>
              </div>
            </CardContent>
          </Card>

          {/* Card 2: Student Bus Fleet & Transport */}
          <Card className="rounded-3xl border-amber-500/30 bg-slate-900/60 backdrop-blur-md hover:border-amber-400/60 transition-all p-2">
            <CardHeader>
              <div className="flex items-center justify-between mb-2">
                <Badge variant="outline" className="border-amber-500/40 text-amber-400 font-mono text-xs">SCHOOL-BUD-03</Badge>
                <Badge className="bg-rose-500/20 text-rose-300 text-[10px]">Hard Stop Cap (100%)</Badge>
              </div>
              <CardTitle className="text-lg font-bold text-white">ਪ੍ਰਾਇਵੇਟ ਬੱਸਾਂ ਦਾ ਖਰਚਾ / ਠੇਕਾ</CardTitle>
              <CardDescription className="text-xs text-slate-400">Dedicated School Bus Route Fleet Subcontracts & Commute</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-slate-400">Approved Norm:</span>
                <span className="font-bold text-white font-mono">₹35,00,000</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-slate-400">Quarterly Limits:</span>
                <span className="text-amber-300">20% · 30% · 25% · 25%</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-400">Fuel & Diesel Add-on:</span>
                <span className="text-amber-400 font-bold">₹2,00,000 Logbook Tracked</span>
              </div>
            </CardContent>
          </Card>

          {/* Card 3: School Operations & Learning Resources */}
          <Card className="rounded-3xl border-emerald-500/30 bg-slate-900/60 backdrop-blur-md hover:border-emerald-400/60 transition-all p-2">
            <CardHeader>
              <div className="flex items-center justify-between mb-2">
                <Badge variant="outline" className="border-emerald-500/40 text-emerald-400 font-mono text-xs">SCHOOL-BUD-02</Badge>
                <Badge className="bg-emerald-500/20 text-emerald-300 text-[10px]">School Operations</Badge>
              </div>
              <CardTitle className="text-lg font-bold text-white">ਸਕੂਲ ਸਰੋਤ ਅਤੇ ਵਿਦਿਆਰਥੀ ਸਹਾਇਤਾ</CardTitle>
              <CardDescription className="text-xs text-slate-400">Learning materials, student support and school operations</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-slate-400">Approved Norm:</span>
                <span className="font-bold text-white font-mono">School-approved allocation</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-slate-400">Quarterly Limits:</span>
                <span className="text-emerald-300">25% · 25% · 25% · 25%</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-400">Budget Control:</span>
                <span className="text-emerald-400 font-bold">Approved allocation tracking</span>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Feature Highlights Grid */}
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-2xl bg-white/5 border border-white/10 text-left">
            <div className="flex items-center gap-2 text-blue-400 font-bold text-xs uppercase mb-1">
              <Plus className="w-4 h-4" /> Option to Add Custom Heads
            </div>
            <p className="text-xs text-slate-300">
              Easily configure, save, and persist new budget heads with custom Punjabi/English titles, warning limits, and Q1-Q4 percentages.
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-white/5 border border-white/10 text-left">
            <div className="flex items-center gap-2 text-amber-400 font-bold text-xs uppercase mb-1">
              <FolderSync className="w-4 h-4" /> Auto-Sync to Branch Budgets
            </div>
            <p className="text-xs text-slate-300">
              Central finance officers can broadcast all 46 predefined heads directly to registered branches or target schools in 1 click.
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-white/5 border border-white/10 text-left">
            <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs uppercase mb-1">
              <FileCheck2 className="w-4 h-4" /> Real-Time Burn Rate Audit
            </div>
            <p className="text-xs text-slate-300">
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
      <section id="modules" className="relative z-10 py-20 bg-slate-950/60 border-t border-white/10">
        <div className="w-full max-w-[2560px] 3xl:max-w-[3440px] mx-auto px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-24">
          <div className="text-center space-y-4 max-w-3xl mx-auto mb-16">
            <Badge className="bg-orange-500/15 border-orange-500/30 text-orange-300 uppercase tracking-widest text-[10px] py-1 px-3">
              Complete School Management Ecosystem
            </Badge>
            <h2 className="text-3xl sm:text-5xl font-black uppercase text-white tracking-tight">
              Integrated <span className="text-amber-400">ERP Modules</span>
            </h2>
            <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
              One connected school ecosystem for finance, administration, academics, teachers, students, parents, transport, procurement and audit—with role-based portals and multi-school oversight.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-4 3xl:grid-cols-8 gap-6">
            
            {/* 1. Accounts & Ledgers */}
            <div className="p-6 rounded-3xl bg-slate-900/70 border border-white/10 hover:border-amber-400/50 transition-all group">
              <div className="h-12 w-12 rounded-2xl bg-amber-500/15 text-amber-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <Scale className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-white uppercase tracking-wide">Double-Entry Ledger</h3>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                School daybook, journal vouchers, general ledger, trial balance and Tally-compatible exports for finance review.
              </p>
            </div>

            {/* 2. Biometric Payroll */}
            <div className="p-6 rounded-3xl bg-slate-900/70 border border-white/10 hover:border-amber-400/50 transition-all group">
              <div className="h-12 w-12 rounded-2xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <Fingerprint className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-white uppercase tracking-wide">Biometric Payroll</h3>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                Direct hardware biometric attendance synchronization, statutory deductions, loan advances, and encrypted salary slips.
              </p>
            </div>

            {/* 3. Fee Terminal */}
            <div className="p-6 rounded-3xl bg-slate-900/70 border border-white/10 hover:border-amber-400/50 transition-all group">
              <div className="h-12 w-12 rounded-2xl bg-orange-500/15 text-orange-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <Receipt className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-white uppercase tracking-wide">Student Fee Terminal</h3>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                Academic fee registries, multi-term collection schedules, UPI QR payments, and instant WhatsApp/Email digital receipts.
              </p>
            </div>

            {/* 4. Communication Hub */}
            <div className="p-6 rounded-3xl bg-slate-900/70 border border-white/10 hover:border-amber-400/50 transition-all group">
              <div className="h-12 w-12 rounded-2xl bg-sky-500/15 text-sky-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <Send className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-white uppercase tracking-wide">Outward Dispatch &amp; Duty Hub</h3>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                Outward Dispatch registry, document uploads, postal Speed Post tracking, Head Office duty tracking, and Raavi letter editor.
              </p>
            </div>

            {/* 5. BRS & Cheques */}
            <div className="p-6 rounded-3xl bg-slate-900/70 border border-white/10 hover:border-amber-400/50 transition-all group">
              <div className="h-12 w-12 rounded-2xl bg-purple-500/15 text-purple-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <FileCheck2 className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-white uppercase tracking-wide">Bank Reconciliation</h3>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                Automated bank statement reconciliation (BRS), cheque register, unpresented cheques, and cleared balances.
              </p>
            </div>

            {/* 6. Anti-Counterfeit QR */}
            <div className="p-6 rounded-3xl bg-slate-900/70 border border-white/10 hover:border-amber-400/50 transition-all group">
              <div className="h-12 w-12 rounded-2xl bg-rose-500/15 text-rose-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <QrCode className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-white uppercase tracking-wide">QR Anti-Counterfeit</h3>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                Tamper-proof cryptographic seals embedded on every voucher, certificate, circular, and receipt for public verification.
              </p>
            </div>

            {/* 7. Inventory & Stores */}
            <div className="p-6 rounded-3xl bg-slate-900/70 border border-white/10 hover:border-amber-400/50 transition-all group">
              <div className="h-12 w-12 rounded-2xl bg-teal-500/15 text-teal-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <Warehouse className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-white uppercase tracking-wide">Stores & Procurement</h3>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                School supply indents, vendor quotations, purchase orders, stock registers, issue records and classroom/laboratory inventory.
              </p>
            </div>

            {/* 8. Fleet & Transport */}
            <div className="p-6 rounded-3xl bg-slate-900/70 border border-white/10 hover:border-amber-400/50 transition-all group">
              <div className="h-12 w-12 rounded-2xl bg-yellow-500/15 text-yellow-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <Truck className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-white uppercase tracking-wide">Fleet & Vehicles</h3>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                School bus routes, student transport assignments, vehicle documents, fuel logs, driver records and maintenance schedules.
              </p>
            </div>

          </div>
        </div>
      </section>

      {/* ACADEMIC MANAGEMENT & AI LEARNING */}
      <section id="academic" className="relative z-10 py-20 bg-gradient-to-b from-[#00171f] via-[#08212d] to-[#00171f] border-y border-sky-500/20">
        <div className="w-full max-w-[2560px] 3xl:max-w-[3440px] mx-auto px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-24">
          <div className="text-center space-y-4 max-w-4xl mx-auto mb-14">
            <Badge className="bg-sky-500/15 border-sky-400/30 text-sky-300 uppercase tracking-widest text-[10px] py-1 px-3">
              Academic Management & Digital Learning
            </Badge>
            <h2 className="text-3xl sm:text-5xl font-black uppercase text-white tracking-tight">
              From School Office to <span className="text-sky-300">Smart Classroom</span>
            </h2>
            <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
              Extend the school ERP beyond accounting with connected academic planning, teacher workflows, student learning, assessment and family communication. AI-powered tools support educators while approval controls keep school content and activities governed.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {[
              { icon: CalendarDays, title: 'Academic Planner & Timetable', desc: 'Plan academic sessions, subject schedules, classroom timetables and teaching activities.' },
              { icon: Sparkles, title: 'AI Learning Assistant', desc: 'Support teachers and learners with guided explanations, study help and learning activities.' },
              { icon: BookOpen, title: 'Digital Lessons & Resources', desc: 'Organize subject-wise, chapter-wise learning material, notes and reusable lesson resources.' },
              { icon: Layers, title: 'Bulk Academic Module Creation', desc: 'Structure classes, subjects, chapters and learning modules consistently across the school.' },
              { icon: Activity, title: 'Homework & Assignments', desc: 'Distribute work, collect student submissions and track completion and teacher feedback.' },
              { icon: CheckCircle2, title: 'Examinations & Report Cards', desc: 'Manage assessments, marks, academic progress and student report-card workflows.' },
              { icon: GraduationCap, title: 'Remedial Learning', desc: 'Identify learning gaps and organize follow-up activities and additional practice.' },
              { icon: Users, title: 'Teacher & Staff Identity', desc: 'Connect subject expertise, staff profiles and assigned academic responsibilities.' },
              { icon: Sparkles, title: 'AI Video & Lesson Support', desc: 'Support lesson-content preparation and educational video workflows with AI-assisted tools.' },
              { icon: CalendarDays, title: 'Live Classroom Integration', desc: 'Connect scheduled online classes and remote-learning workflows, including Zoom integration.' },
              { icon: Receipt, title: 'Student & Parent Services', desc: 'Bring student profiles, fee status, school updates and parent communication into a connected experience.' },
              { icon: ShieldCheck, title: 'Academic Content Approval', desc: 'Route academic materials through review and approval before publishing to learners.' },
            ].map(({ icon: Icon, title, desc }) => (
              <div key={title} className="group p-6 rounded-3xl bg-slate-900/70 border border-sky-500/15 hover:border-sky-400/50 transition-all">
                <div className="h-12 w-12 rounded-2xl bg-sky-500/15 text-sky-300 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                  <Icon className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-black text-white uppercase tracking-wide">{title}</h3>
                <p className="text-xs text-slate-400 mt-2 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 rounded-2xl border border-amber-500/20 bg-amber-500/5 px-5 py-4 text-xs sm:text-sm text-slate-300 leading-relaxed text-center">
            Academic features are presented through the SGPC Ledger platform vision; availability may depend on the module rollout and each institution’s configuration.
          </div>
        </div>
      </section>

      {/* SCHOOL OPERATIONS & STUDENT JOURNEY */}
      <section id="school-operations" className="relative z-10 py-20 bg-[#061c27] border-y border-emerald-500/15">
        <div className="w-full max-w-[2560px] mx-auto px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-24">
          <div className="max-w-4xl mx-auto text-center space-y-4 mb-14">
            <Badge className="bg-emerald-500/15 border-emerald-400/30 text-emerald-300 uppercase tracking-widest text-[10px] py-1 px-3">
              Connected School Operations
            </Badge>
            <h2 className="text-3xl sm:text-5xl font-black uppercase tracking-tight text-white">
              One Student Journey. <span className="text-emerald-300">One School Record.</span>
            </h2>
            <p className="text-sm sm:text-base leading-relaxed text-slate-300">
              Connect the complete student lifecycle with school office, teaching, assessment and family-facing services. Reduce duplicate data entry and give each authorized role a consistent, traceable view of the student's school journey.
            </p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
            {[
              { step: '01', title: 'Admissions', desc: 'Enquiry, applications, admission numbers and student onboarding.' },
              { step: '02', title: 'Student Records', desc: 'Profiles, documents, class, section, guardian and contact details.' },
              { step: '03', title: 'Attendance', desc: 'Student and staff attendance with biometric and daily registers.' },
              { step: '04', title: 'Teaching', desc: 'Timetables, lesson plans, homework and learning resources.' },
              { step: '05', title: 'Assessment', desc: 'Exams, marks, grading, report cards and progress reviews.' },
              { step: '06', title: 'Fee Services', desc: 'Fee plans, concessions, receipts, dues and payment history.' },
              { step: '07', title: 'Progression', desc: 'Promotion, transfer records and year-end student history.' },
            ].map((item) => (
              <div key={item.step} className="rounded-2xl border border-white/10 bg-slate-900/70 p-4 min-h-[170px]">
                <div className="text-xs font-black tracking-widest text-emerald-300">{item.step}</div>
                <h3 className="mt-3 text-sm font-black uppercase text-white">{item.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-400">{item.desc}</p>
              </div>
            ))}
          </div>

          <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-sky-400/20 bg-sky-500/5 p-5">
              <div className="flex items-center gap-2 text-sky-300 font-black text-xs uppercase tracking-wider"><Users className="h-4 w-4" /> Parent & Student Connect</div>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">Share attendance, homework, circulars, fee statements, examination results and school updates through controlled student and parent access.</p>
            </div>
            <div className="rounded-2xl border border-amber-400/20 bg-amber-500/5 p-5">
              <div className="flex items-center gap-2 text-amber-300 font-black text-xs uppercase tracking-wider"><ShieldCheck className="h-4 w-4" /> Approval & Accountability</div>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">Route school requests through staff, principal and authorized audit or education leadership roles, with recorded decisions and change history.</p>
            </div>
            <div className="rounded-2xl border border-violet-400/20 bg-violet-500/5 p-5">
              <div className="flex items-center gap-2 text-violet-300 font-black text-xs uppercase tracking-wider"><Activity className="h-4 w-4" /> School Performance View</div>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">Bring enrolment, attendance, fee collection, budget utilization, staff strength and academic progress into role-appropriate dashboards.</p>
            </div>
          </div>
          <p className="mt-6 text-center text-xs text-slate-500">Feature availability and integrations depend on configuration, permissions and rollout status. This public page describes the independently developed school ERP project, not an institutional adoption announcement.</p>
        </div>
      </section>

      {/* PORTALS & CLEARANCE ACCESS SECTION */}
      <section id="portals" className="relative z-10 py-20 w-full max-w-[2560px] 3xl:max-w-[3440px] mx-auto px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-24">
        <div className="text-center space-y-4 max-w-3xl mx-auto mb-16">
          <Badge className="bg-amber-500/15 border-amber-500/30 text-amber-300 uppercase tracking-widest text-[10px] py-1 px-3">
            Role-Based Clearance Engine
          </Badge>
          <h2 className="text-3xl sm:text-5xl font-black uppercase text-white tracking-tight">
            School <span className="text-amber-400">Access Portals</span>
          </h2>
          <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
            Separate access for education leadership, auditors, school principals, school office teams, teachers, staff and students—each limited to their assigned responsibilities.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          
          {/* Auditor Portal Card (formerly Admin) */}
          <div className="p-8 rounded-3xl bg-gradient-to-b from-indigo-950/40 to-slate-900 border border-indigo-500/30 hover:border-indigo-400 transition-all flex flex-col justify-between shadow-xl">
            <div className="space-y-4">
              <div className="h-12 w-12 rounded-2xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <Badge className="bg-indigo-500/20 text-indigo-300 border-indigo-500/40 text-[10px]">
                CLEARANCE LEVEL 1
              </Badge>
              <h3 className="text-2xl font-black text-white">Auditor Portal</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Centralized audit dashboard with the same permissions and modules previously available to Admin, including financial oversight, voucher approvals, salary clearance, budget review, and bank reconciliation.
              </p>
            </div>
            <Link href="/login/admin" className="mt-8">
              <Button className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs uppercase tracking-wider h-11 rounded-xl gap-2 shadow-md">
                Access Auditor Portal <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </div>

          {/* Branch Portal Card */}
          <div className="p-8 rounded-3xl bg-gradient-to-b from-amber-950/40 to-slate-900 border border-amber-500/30 hover:border-amber-400 transition-all flex flex-col justify-between shadow-xl">
            <div className="space-y-4">
              <div className="h-12 w-12 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
                <Building2 className="w-6 h-6" />
              </div>
              <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/40 text-[10px]">
                SCHOOL OPERATIONS
              </Badge>
              <h3 className="text-2xl font-black text-white">School Portal</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                School office teams: manage fee receipts, staff records, purchase requests, attendance, student services and school correspondence.
              </p>
            </div>
            <Link href="/login/branch" className="mt-8">
              <Button className="w-full bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs uppercase tracking-wider h-11 rounded-xl gap-2 shadow-md">
                Access School Portal <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </div>

          {/* Principal Portal Card */}
          <div className="p-8 rounded-3xl bg-gradient-to-b from-violet-950/40 to-slate-900 border border-violet-500/30 hover:border-violet-400 transition-all flex flex-col justify-between shadow-xl">
            <div className="space-y-4">
              <div className="h-12 w-12 rounded-2xl bg-violet-500/20 text-violet-400 flex items-center justify-center">
                <GraduationCap className="w-6 h-6" />
              </div>
              <Badge className="bg-violet-500/20 text-violet-300 border-violet-500/40 text-[10px]">
                SCHOOL REVIEW
              </Badge>
              <h3 className="text-2xl font-black text-white">Principal Portal</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Review branch submissions, bills, salary, advances, purchase orders, and financial reports before Auditor/Admin verification.
              </p>
            </div>
            <Link href="/login/principal" className="mt-8">
              <Button className="w-full bg-violet-600 hover:bg-violet-700 text-white font-bold text-xs uppercase tracking-wider h-11 rounded-xl gap-2 shadow-md">
                Open Principal Portal <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </div>

          {/* Staff Portal Card */}
          <div className="p-8 rounded-3xl bg-gradient-to-b from-emerald-950/40 to-slate-900 border border-emerald-500/30 hover:border-emerald-400 transition-all flex flex-col justify-between shadow-xl">
            <div className="space-y-4">
              <div className="h-12 w-12 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                <Users className="w-6 h-6" />
              </div>
              <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40 text-[10px]">
                STAFF & TEACHER SELF-SERVICE
              </Badge>
              <h3 className="text-2xl font-black text-white">Staff Portal</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                A dedicated workspace for staff and teachers to access assigned duties and authorized modules, submit leave requests, review attendance and salary details, manage staff documents, and support academic activities according to branch permissions.
              </p>
            </div>
            <Link href="/login/staff" className="mt-8">
              <Button className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs uppercase tracking-wider h-11 rounded-xl gap-2 shadow-md">
                Access Staff Portal <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </div>

          {/* Student Portal Card */}
          <div className="p-8 rounded-3xl bg-gradient-to-b from-blue-950/40 to-slate-900 border border-blue-500/30 hover:border-blue-400 transition-all flex flex-col justify-between shadow-xl">
            <div className="space-y-4">
              <div className="h-12 w-12 rounded-2xl bg-blue-500/20 text-blue-400 flex items-center justify-center">
                <GraduationCap className="w-6 h-6" />
              </div>
              <Badge className="bg-blue-500/20 text-blue-300 border-blue-500/40 text-[10px]">
                STUDENT LEARNING & SERVICES
              </Badge>
              <h3 className="text-2xl font-black text-white">Student Login</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                A student learning hub to view timetables and school diaries, access chapter-wise learning resources and assignments, complete assessments, follow academic progress, and review fee details or payment status using the registered login.
              </p>
            </div>
            <Link href="/login/student" className="mt-8">
              <Button className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs uppercase tracking-wider h-11 rounded-xl gap-2 shadow-md">
                Access Student Portal <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </div>

          {/* Executive / Secretary Portal Card */}
          <div className="p-8 rounded-3xl bg-gradient-to-b from-emerald-950/40 to-slate-900 border border-emerald-500/30 hover:border-emerald-400 transition-all flex flex-col justify-between shadow-xl">
            <div className="space-y-4">
              <div className="h-12 w-12 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                <Landmark className="w-6 h-6" />
              </div>
              <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40 text-[10px]">
                SECRETARIAT CLEARANCE
              </Badge>
              <h3 className="text-2xl font-black text-white">Secretary Portal</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Education leadership oversight, consolidated school performance and finance reports, policy monitoring and high-level administrative approvals.
              </p>
            </div>
            <Link href="/login/executive" className="mt-8">
              <Button className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs uppercase tracking-wider h-11 rounded-xl gap-2 shadow-md">
                Access Secretary Portal <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </div>

        </div>
      </section>

      {/* INSTITUTIONAL FOOTER */}
      <footer className="relative z-10 border-t border-amber-500/20 bg-[#001117] pt-16 pb-12 text-slate-400 text-xs">
        <div className="w-full max-w-[2560px] 3xl:max-w-[3440px] mx-auto px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-24 space-y-12">
          
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="space-y-4 md:col-span-2">
              <Logo size="md" subtitleText="SINCE 2025" />
              <p className="text-slate-400 text-xs leading-relaxed max-w-md mt-4">
                SGPC Ledger is a school-focused ERP connecting finance, administration, payroll, student fees, academic planning, digital learning, examinations, parent communication, procurement and school-level reporting in one role-based platform.
              </p>
              <div className="flex items-center gap-3 pt-2 text-[11px] text-amber-300/80">
                <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Independent software project · India</span>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-bold text-white uppercase tracking-wider mb-4">Core Systems</h4>
              <ul className="space-y-2.5">
                <li><a href="#communication-hub" className="hover:text-amber-400 transition-colors">DAK & Communication Hub</a></li>
                <li><a href="#budget-norms" className="hover:text-amber-400 transition-colors">SGPC 46-Head Budget Norms</a></li>
                <li><Link href="/dashboard/budgets" className="hover:text-amber-400 transition-colors">Multi-Branch Budget Sync</Link></li>
                <li><a href="#modules" className="hover:text-amber-400 transition-colors">Double-Entry Accounting</a></li>
                <li><Link href="/dashboard/salary" className="hover:text-amber-400 transition-colors">Biometric Payroll Engine</Link></li>
                <li><Link href="/dashboard/fee-management" className="hover:text-amber-400 transition-colors">Student Fee Terminal</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="text-sm font-bold text-white uppercase tracking-wider mb-4">Verification & Security</h4>
              <ul className="space-y-2.5">
                <li><Link href="/verify" className="hover:text-amber-400 transition-colors flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5 text-amber-400" /> Verify Official Document</Link></li>
                <li><Link href="/login/admin" className="hover:text-amber-400 transition-colors">Admin Clearance Desk</Link></li>
                <li><Link href="/login/branch" className="hover:text-amber-400 transition-colors">Branch Operations Desk</Link></li>
                <li><Link href="/login/staff" className="hover:text-amber-400 transition-colors">Staff Self-Service</Link></li>
                <li><Link href="/login/super-admin" className="hover:text-red-400 transition-colors">Command Centre Root</Link></li>
              </ul>
            </div>
          </div>

          <div className="pt-8 border-t border-white/5 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-slate-500">
            <div>
              © {new Date().getFullYear()} SGPC Ledger. Developed independently by Prabhjot Singh.
            </div>
            <div className="flex items-center gap-4">
              <span>Cryptographically Sealed</span>
              <span>•</span>
              <span>Institutional evaluation status: subject to confirmation</span>
              <span>•</span>
              <span className="text-amber-400/80">SGPC Ledger ERP v2.6</span>
            </div>
          </div>

        </div>
      </footer>

    </div>
  );
}
