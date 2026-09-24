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
  Banknote,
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
  X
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
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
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
      <header className="sticky top-0 z-40 w-full backdrop-blur-xl bg-[#00171f]/80 border-b border-amber-500/15">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-4">
          
          {/* Brand Logo with Protected Size and Glow */}
          <Link href="/" className="transition-transform hover:scale-[1.02]">
            <Logo size="md" subtitleText="ESTD. 1920 · SRI AMRITSAR SAHIB" />
          </Link>

          {/* Desktop Navigation Links */}
          <nav className="hidden lg:flex items-center gap-8 text-xs font-bold uppercase tracking-wider text-slate-300">
            <a href="#overview" className="hover:text-amber-400 transition-colors">Overview</a>
            <a href="#communication-hub" className="hover:text-amber-400 transition-colors flex items-center gap-1.5">
              <span>DAK & Communication</span>
              <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-amber-400/40 text-amber-300 bg-amber-500/10">Hub</Badge>
            </a>
            <a href="#budget-norms" className="hover:text-amber-400 transition-colors">SGPC Norms</a>
            <a href="#modules" className="hover:text-amber-400 transition-colors">ERP Modules</a>
            <a href="#portals" className="hover:text-amber-400 transition-colors">Clearance Portals</a>
            <Link href="/verify" className="hover:text-amber-400 transition-colors flex items-center gap-1 text-amber-300">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
              <span>Verify Voucher</span>
            </Link>
          </nav>

          {/* Right Action Trigger */}
          <div className="hidden sm:flex items-center gap-3">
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

          {/* Mobile Menu Button */}
          <button 
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/5 border border-white/10"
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
              <a href="#budget-norms" onClick={() => setMobileMenuOpen(false)} className="hover:text-amber-400 py-1">SGPC Standard Norms</a>
              <a href="#modules" onClick={() => setMobileMenuOpen(false)} className="hover:text-amber-400 py-1">ERP Modules</a>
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

      {/* Hero Section */}
      <section id="overview" className="relative z-10 pt-16 pb-20 lg:pt-24 lg:pb-32 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto flex flex-col items-center text-center">
        
        {/* Supreme Institutional Header Badge */}
        <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-amber-500/15 border border-amber-500/30 text-amber-300 shadow-xl backdrop-blur-md mb-8 animate-in fade-in slide-in-from-bottom-3 duration-700">
          <Building2 className="w-4 h-4 text-amber-400" />
          <span className="text-xs font-black uppercase tracking-[0.2em]">
            ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ · ਸ੍ਰੀ ਅੰਮ੍ਰਿਤਸਰ ਸਾਹਿਬ
          </span>
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
        </div>

        {/* Hero Title */}
        <h1 className="text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight text-white max-w-5xl leading-[1.08] uppercase">
          Centralized Institutional ERP &{' '}
          <span className="bg-gradient-to-r from-amber-200 via-amber-400 to-orange-500 bg-clip-text text-transparent">
            Communication Hub
          </span>
        </h1>

        {/* Hero Subtitle */}
        <p className="mt-6 text-base sm:text-xl text-slate-300 max-w-3xl font-medium leading-relaxed">
          The sovereign digital governance platform for SGPC Central Treasury, historic Gurdwaras, colleges, hospitals, and administrative directorates. Unifying double-entry ledgerLink accounting, biometric payroll, student fee terminals, standard SGPC 14-head budget compliance, and verifiable DAK correspondence.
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
          <Link href="/verify">
            <Button size="lg" variant="ghost" className="h-14 px-6 rounded-2xl text-slate-300 hover:text-white hover:bg-white/5 font-bold text-sm tracking-wide gap-2 border border-white/10">
              <ShieldCheck className="w-4 h-4 text-emerald-400" /> Verify Official Document
            </Button>
          </Link>
        </div>

        {/* Core Pillars Metrics Strip */}
        <div className="mt-16 w-full grid grid-cols-2 md:grid-cols-4 gap-4 max-w-5xl">
          <div className="p-4 rounded-2xl bg-slate-900/50 border border-amber-500/20 backdrop-blur-md text-left">
            <div className="text-2xl sm:text-3xl font-black text-amber-400 tracking-tight">14 Heads</div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-200 mt-1">SGPC Standard Norms</div>
            <div className="text-[11px] text-slate-400 mt-0.5">Automated Hard-Stop Cap</div>
          </div>
          <div className="p-4 rounded-2xl bg-slate-900/50 border border-amber-500/20 backdrop-blur-md text-left">
            <div className="text-2xl sm:text-3xl font-black text-emerald-400 tracking-tight">100% Audit</div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-200 mt-1">Double-Entry Ledger</div>
            <div className="text-[11px] text-slate-400 mt-0.5">Bank Reconciliation & Daybook</div>
          </div>
          <div className="p-4 rounded-2xl bg-slate-900/50 border border-amber-500/20 backdrop-blur-md text-left">
            <div className="text-2xl sm:text-3xl font-black text-orange-400 tracking-tight">DAK Hub</div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-200 mt-1">Dispatch & Receipt</div>
            <div className="text-[11px] text-slate-400 mt-0.5">Speed Post & Circular Tracking</div>
          </div>
          <div className="p-4 rounded-2xl bg-slate-900/50 border border-amber-500/20 backdrop-blur-md text-left">
            <div className="text-2xl sm:text-3xl font-black text-sky-400 tracking-tight">Zero-Trust</div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-200 mt-1">Biometric 2FA Engine</div>
            <div className="text-[11px] text-slate-400 mt-0.5">Cryptographic QR Verification</div>
          </div>
        </div>

      </section>

      {/* FEATURE SPOTLIGHT: COMMUNICATION & DAK HUB */}
      <section id="communication-hub" className="relative z-10 py-20 bg-gradient-to-b from-[#00171f] via-[#00222e] to-[#00171f] border-y border-amber-500/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col lg:flex-row items-center justify-between gap-12">
            
            <div className="space-y-6 lg:max-w-xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/15 border border-orange-500/30 text-orange-400 text-xs font-bold uppercase tracking-widest">
                <Send className="w-3.5 h-3.5" /> Institutional Official Records
              </div>
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white uppercase leading-tight">
                Official Communication & <span className="text-amber-400">DAK Registry Hub</span>
              </h2>
              <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
                Dispatch and receipt are not standalone logs. They represent the official institutional nervous system of SGPC. Our unified Communication Hub guarantees complete provenance for all official letters, executive resolutions, Speed Post consignments, and inter-branch DAK.
              </p>

              <div className="space-y-3 pt-2">
                <div className="flex items-start gap-3">
                  <div className="h-6 w-6 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white">Central Outgoing Dispatch (ਨਿਕਾਸੀ ਡਾਕ ਰਜਿਸਟਰ)</h3>
                    <p className="text-xs text-slate-400 mt-0.5">Auto-generated institutional reference sequences, postal consignment barcode logging, and printable dispatch acknowledgment slips.</p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="h-6 w-6 rounded-lg bg-orange-500/20 text-orange-400 flex items-center justify-center shrink-0 mt-0.5">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white">Incoming DAK & Diary Register (ਆਮਦ ਡਾਕ ਰਜਿਸਟਰ)</h3>
                    <p className="text-xs text-slate-400 mt-0.5">Real-time inward diary numbers, sender ministry categorization, urgency marking (Urgent/Confidential), and cloud document archives.</p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="h-6 w-6 rounded-lg bg-sky-500/20 text-sky-400 flex items-center justify-center shrink-0 mt-0.5">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white">Bilingual Letterhead & Raavi Typography Editor</h3>
                    <p className="text-xs text-slate-400 mt-0.5">Formal SGPC letter drafting with authentic Punjabi font support, standard executive committee margins, digital signature stamps, and instant email dispatch.</p>
                  </div>
                </div>
              </div>

              <div className="pt-4 flex items-center gap-4">
                <Link href="/dashboard/dispatch">
                  <Button className="h-11 px-6 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs gap-2 uppercase tracking-wider">
                    <Send className="w-4 h-4" /> Open Communication Desk
                  </Button>
                </Link>
                <Link href="/dashboard/receipt">
                  <Button variant="outline" className="h-11 px-6 rounded-xl border-amber-500/30 text-amber-300 hover:bg-amber-500/10 text-xs font-semibold">
                    <Inbox className="w-4 h-4 mr-1.5" /> Inward DAK Register
                  </Button>
                </Link>
              </div>
            </div>

            {/* Interactive DAK Visual Terminal Card */}
            <div className="w-full lg:max-w-xl">
              <Card className="rounded-3xl border-amber-500/30 bg-slate-950/80 shadow-[0_20px_50px_rgba(0,0,0,0.6)] backdrop-blur-xl overflow-hidden border">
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

      {/* FEATURE SPOTLIGHT: SGPC STANDARD BUDGET NORMS */}
      <section id="budget-norms" className="relative z-10 py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center space-y-4 max-w-3xl mx-auto mb-16">
          <Badge className="bg-amber-500/15 border-amber-500/30 text-amber-300 uppercase tracking-widest text-[10px] py-1 px-3">
            Financial Governance & Statutory Control
          </Badge>
          <h2 className="text-3xl sm:text-5xl font-black uppercase text-white tracking-tight">
            SGPC Standard <span className="text-amber-400">Budget Heads & Hard-Stop Cap</span>
          </h2>
          <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
            Eliminate expenditure leakages and unplanned deficits. Fully encoded with all 14 statutory SGPC chart of accounts, quarterly phasing distribution (Q1–Q4), and automated hard-stop locks on unauthorized spend vouchers.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <Card className="rounded-3xl border-white/10 bg-slate-900/60 backdrop-blur-md hover:border-amber-400/40 transition-all p-2">
            <CardHeader>
              <div className="flex items-center justify-between mb-2">
                <Badge variant="outline" className="border-amber-500/40 text-amber-400 font-mono text-xs">SGPC-BUD-01</Badge>
                <Badge className="bg-emerald-500/20 text-emerald-300 text-[10px]">Soft Cap (Alert Only)</Badge>
              </div>
              <CardTitle className="text-lg font-bold text-white">ਗੁਰੂ ਕਾ ਲੰਗਰ ਰਸਦ ਅਤੇ ਦੁੱਧ</CardTitle>
              <CardDescription className="text-xs text-slate-400">Guru Ka Langar Provisions, Flour, Pulses & Dairy</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-slate-400">Standard Outlay:</span>
                <span className="font-bold text-white">₹25,00,000</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-slate-400">Quarterly Limits:</span>
                <span className="text-amber-300">25% · 25% · 25% · 25%</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-400">Warning Threshold:</span>
                <span className="text-emerald-400 font-bold">85% Capacity</span>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-3xl border-white/10 bg-slate-900/60 backdrop-blur-md hover:border-amber-400/40 transition-all p-2">
            <CardHeader>
              <div className="flex items-center justify-between mb-2">
                <Badge variant="outline" className="border-amber-500/40 text-amber-400 font-mono text-xs">SGPC-BUD-02</Badge>
                <Badge className="bg-rose-500/20 text-rose-300 text-[10px]">Hard Stop Cap (100%)</Badge>
              </div>
              <CardTitle className="text-lg font-bold text-white">ਕਾਰ ਸੇਵਾ ਤੇ ਇਮਾਰਤੀ ਨਿਰਮਾਣ</CardTitle>
              <CardDescription className="text-xs text-slate-400">Kar Seva, Civil Infrastructure & Marble Projects</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-slate-400">Standard Outlay:</span>
                <span className="font-bold text-white">₹50,00,000</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-slate-400">Quarterly Limits:</span>
                <span className="text-amber-300">15% · 40% · 30% · 15%</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-400">Post-Monsoon Weight:</span>
                <span className="text-amber-400 font-bold">Q2 Peak Civil Phase</span>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-3xl border-white/10 bg-slate-900/60 backdrop-blur-md hover:border-amber-400/40 transition-all p-2">
            <CardHeader>
              <div className="flex items-center justify-between mb-2">
                <Badge variant="outline" className="border-amber-500/40 text-amber-400 font-mono text-xs">SGPC-BUD-04</Badge>
                <Badge className="bg-emerald-500/20 text-emerald-300 text-[10px]">Statutory Payroll</Badge>
              </div>
              <CardTitle className="text-lg font-bold text-white">ਮੁਲਾਜ਼ਮ ਤਨਖ਼ਾਹ ਤੇ ਸੇਵਾ ਭੱਤੇ</CardTitle>
              <CardDescription className="text-xs text-slate-400">Staff Salaries, Gratuity, Allowances & Provident</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-slate-400">Standard Outlay:</span>
                <span className="font-bold text-white">₹60,00,000</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-slate-400">Biometric Sync:</span>
                <span className="text-emerald-400 font-bold">Integrated with Biometric 2FA</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-400">Disbursement Cycle:</span>
                <span className="text-slate-300">Monthly via Central Treasury</span>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="mt-10 text-center">
          <Link href="/dashboard/budgets">
            <Button className="h-12 px-8 rounded-2xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs uppercase tracking-wider gap-2">
              <PieChart className="w-4 h-4" /> Open Full SGPC Budget Directory & Variance Builder
            </Button>
          </Link>
        </div>
      </section>

      {/* CORE ERP SUITE MODULES SHOWCASE */}
      <section id="modules" className="relative z-10 py-20 bg-slate-950/60 border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center space-y-4 max-w-3xl mx-auto mb-16">
            <Badge className="bg-orange-500/15 border-orange-500/30 text-orange-300 uppercase tracking-widest text-[10px] py-1 px-3">
              Complete Institutional Enterprise Stack
            </Badge>
            <h2 className="text-3xl sm:text-5xl font-black uppercase text-white tracking-tight">
              Integrated <span className="text-amber-400">ERP Modules</span>
            </h2>
            <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
              Every critical dimension of Gurdwara administration, educational operations, treasury accounting, and official archives built into a cohesive, high-performance ecosystem.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            
            {/* 1. Accounts & Ledgers */}
            <div className="p-6 rounded-3xl bg-slate-900/70 border border-white/10 hover:border-amber-400/50 transition-all group">
              <div className="h-12 w-12 rounded-2xl bg-amber-500/15 text-amber-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <Scale className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-white uppercase tracking-wide">Double-Entry Ledger</h3>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                Institutional Daybook, Journal Vouchers, Multi-Fund General Ledgers, and exportable Tally XML bridge for audit readiness.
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
              <h3 className="text-base font-bold text-white uppercase tracking-wide">DAK & Letters Hub</h3>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                Outgoing Dispatch registry, Inward DAK diary, postal Speed Post tracking, executive circulars, and Raavi letter editor.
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
                Stock indenting, vendor quotation scrutiny, Purchase Order generation, and Langar inventory tracking.
              </p>
            </div>

            {/* 8. Fleet & Transport */}
            <div className="p-6 rounded-3xl bg-slate-900/70 border border-white/10 hover:border-amber-400/50 transition-all group">
              <div className="h-12 w-12 rounded-2xl bg-yellow-500/15 text-yellow-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <Truck className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-white uppercase tracking-wide">Fleet & Vehicles</h3>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                Institutional vehicle logs, fuel consumption audit, scheduled maintenance, and driver journey rosters.
              </p>
            </div>

          </div>
        </div>
      </section>

      {/* PORTALS & CLEARANCE ACCESS SECTION */}
      <section id="portals" className="relative z-10 py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center space-y-4 max-w-3xl mx-auto mb-16">
          <Badge className="bg-amber-500/15 border-amber-500/30 text-amber-300 uppercase tracking-widest text-[10px] py-1 px-3">
            Role-Based Clearance Engine
          </Badge>
          <h2 className="text-3xl sm:text-5xl font-black uppercase text-white tracking-tight">
            Institutional <span className="text-amber-400">Login Portals</span>
          </h2>
          <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
            Role-separated authentication gates ensure distinct, audit-segregated access for auditors, branch operators, and operational staff.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          
          {/* Admin Portal Card */}
          <div className="p-8 rounded-3xl bg-gradient-to-b from-indigo-950/40 to-slate-900 border border-indigo-500/30 hover:border-indigo-400 transition-all flex flex-col justify-between">
            <div className="space-y-4">
              <div className="h-12 w-12 rounded-2xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <Badge className="bg-indigo-500/20 text-indigo-300 border-indigo-500/40 text-[10px]">
                CLEARANCE LEVEL 1
              </Badge>
              <h3 className="text-2xl font-black text-white">Central Admin Portal</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Centralized financial audit, voucher approvals, salary clearance, institutional budget sanctioning, and bank reconciliation.
              </p>
            </div>
            <Link href="/login/admin" className="mt-8">
              <Button className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs uppercase tracking-wider h-11 rounded-xl gap-2">
                Access Admin Portal <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </div>

          {/* Branch Portal Card */}
          <div className="p-8 rounded-3xl bg-gradient-to-b from-amber-950/40 to-slate-900 border border-amber-500/30 hover:border-amber-400 transition-all flex flex-col justify-between">
            <div className="space-y-4">
              <div className="h-12 w-12 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
                <Building2 className="w-6 h-6" />
              </div>
              <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/40 text-[10px]">
                INSTITUTIONAL OPERATIONS
              </Badge>
              <h3 className="text-2xl font-black text-white">Branch Login Portal</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Sub-offices, Gurdwaras, colleges: Submit salary bills, record fee receipts, request budget advances, and log local DAK.
              </p>
            </div>
            <Link href="/login/branch" className="mt-8">
              <Button className="w-full bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs uppercase tracking-wider h-11 rounded-xl gap-2">
                Access Branch Portal <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </div>

          {/* Staff Portal Card */}
          <div className="p-8 rounded-3xl bg-gradient-to-b from-emerald-950/40 to-slate-900 border border-emerald-500/30 hover:border-emerald-400 transition-all flex flex-col justify-between">
            <div className="space-y-4">
              <div className="h-12 w-12 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                <Users className="w-6 h-6" />
              </div>
              <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40 text-[10px]">
                EMPLOYEE SELF-SERVICE
              </Badge>
              <h3 className="text-2xl font-black text-white">Staff Operations</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Front-desk counter collections, donation receipt generation, biometric attendance logs, leave requests, and salary slips.
              </p>
            </div>
            <Link href="/login/staff" className="mt-8">
              <Button className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs uppercase tracking-wider h-11 rounded-xl gap-2">
                Access Staff Portal <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </div>

        </div>
      </section>

      {/* INSTITUTIONAL FOOTER */}
      <footer className="relative z-10 border-t border-amber-500/20 bg-[#001117] pt-16 pb-12 text-slate-400 text-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="space-y-4 md:col-span-2">
              <Logo size="md" subtitleText="ESTD. 1920 · SRI AMRITSAR SAHIB" />
              <p className="text-slate-400 text-xs leading-relaxed max-w-md mt-4">
                Shiromani Gurdwara Parbandhak Committee (SGPC) LedgerLink ERP is the official statutory financial and administrative system deployed across Gurdwaras, colleges, hospitals, and charitable trusts.
              </p>
              <div className="flex items-center gap-3 pt-2 text-[11px] text-amber-300/80">
                <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Teja Singh Samundri Hall, Sri Amritsar Sahib, Punjab, India - 143001</span>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-bold text-white uppercase tracking-wider mb-4">Core Systems</h4>
              <ul className="space-y-2.5">
                <li><a href="#communication-hub" className="hover:text-amber-400 transition-colors">DAK & Communication Hub</a></li>
                <li><a href="#budget-norms" className="hover:text-amber-400 transition-colors">SGPC 14-Head Budget Norms</a></li>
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
              © {new Date().getFullYear()} Shiromani Gurdwara Parbandhak Committee (SGPC). All Rights Reserved.
            </div>
            <div className="flex items-center gap-4">
              <span>Cryptographically Sealed</span>
              <span>•</span>
              <span>SGPC Act 1925 Compliance</span>
              <span>•</span>
              <span className="text-amber-400/80">LedgerLink ERP v2.6</span>
            </div>
          </div>

        </div>
      </footer>

    </div>
  );
}
