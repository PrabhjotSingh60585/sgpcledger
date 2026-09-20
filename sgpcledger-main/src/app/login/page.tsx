import Link from 'next/link';
import { 
  Building2, 
  ShieldCheck, 
  Users, 
  ShieldAlert, 
  GraduationCap, 
  HeartPulse, 
  FolderLock, 
  Code2, 
  Mail, 
  Lock, 
  WifiOff, 
  ChevronRight, 
  Layers, 
  UserCheck, 
  CalendarCheck, 
  Clock, 
  Package, 
  Sparkles 
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ROLE_PORTAL_DETAILS, INSTITUTION_CATEGORIES, EXTENDED_FEATURES, type RolePortalType } from '@/components/auth/login-constants';

export default function LoginLandingPage() {
  const visibleRoles: RolePortalType[] = ['branch', 'admin', 'staff']; // Super Admin is hidden from main page

  return (
    <main className="min-h-screen bg-[#020813] selection:bg-amber-500/30 selection:text-amber-200 overflow-x-hidden flex flex-col relative">
      {/* Dynamic Background */}
      <div className="fixed inset-0 z-0 flex items-center justify-center pointer-events-none overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,#1e293b_0%,#020813_70%)] opacity-40" />
        <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] bg-amber-600/10 blur-[120px] rounded-full mix-blend-screen" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-indigo-600/10 blur-[120px] rounded-full mix-blend-screen" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff08_1px,transparent_1px),linear-gradient(to_bottom,#ffffff08_1px,transparent_1px)] bg-[size:32px_32px] pointer-events-none opacity-60" />
      </div>

      <section id="hero" className="relative pt-24 pb-20 lg:pt-32 lg:pb-32 flex flex-col justify-center min-h-[90vh]">
        <div className="w-full max-w-[1920px] mx-auto px-4 sm:px-8 lg:px-12 2xl:px-20 relative z-10 space-y-12">
          {/* Main Hero Header */}
          <div className="max-w-4xl xl:max-w-5xl space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 backdrop-blur-md text-[11px] font-black uppercase tracking-wider text-amber-300 shadow-sm">
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              <span>Shiromani Gurdwara Parbandhak Committee, Sri Amritsar Sahib</span>
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-6xl xl:text-7xl font-black tracking-tight text-white leading-[1.08] uppercase">
              Digital accounting solution for our institutions with <span className="text-amber-400">high-end verification and security to more unique.</span>
            </h1>

            <p className="text-sm sm:text-base lg:text-lg xl:text-xl text-slate-200 font-medium leading-relaxed max-w-3xl">
              SGPC LedgerLink ERP provides an audit-compliant double-entry accounting platform for institutional ledgers, instant donation receipts, and cryptographic multi-factor security across all SGPC branches.
            </p>

            {/* High-End Verification & Security Highlights Bar */}
            <div className="flex flex-wrap items-center gap-2.5 pt-3 text-[11px] sm:text-xs font-bold text-slate-300">
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 backdrop-blur-sm">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                <span>Institutional 2-Step Verification (Gmail OTP)</span>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 backdrop-blur-sm">
                <Mail className="h-3.5 w-3.5 text-amber-400" />
                <span>Gmail OTP & Instant Devotee Receipts</span>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 backdrop-blur-sm">
                <Lock className="h-3.5 w-3.5 text-sky-400" />
                <span>15-Min Brute-Force Lockout Defense (5 Attempts)</span>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 backdrop-blur-sm">
                <WifiOff className="h-3.5 w-3.5 text-indigo-400" />
                <span>Encrypted Offline Cache Resilience</span>
              </div>
            </div>
          </div>

          {/* 3. PROMINENT FLOATING PORTAL CARDS */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 pt-4">
            {visibleRoles.map((roleKey) => {
              const portal = ROLE_PORTAL_DETAILS[roleKey];
              const Icon = portal.icon;
              return (
                <Link key={roleKey} href={`/login/${roleKey}`}>
                  <div className="h-full p-7 rounded-[2.5rem] bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl border border-white/20 hover:border-amber-500/50 hover:shadow-amber-500/10 transition-all duration-300 cursor-pointer flex flex-col justify-between group hover:-translate-y-1.5">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div className={cn("h-14 w-14 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform", portal.bgAccent)}>
                          <Icon className="h-7 w-7" />
                        </div>
                        <Badge className={cn("font-black text-[10px] uppercase px-3 py-1 rounded-full border-none", portal.badgeColor)}>
                          {portal.badge}
                        </Badge>
                      </div>
                      <div>
                        <h3 className="text-xl font-black uppercase text-slate-900 dark:text-white tracking-tight">
                          {portal.portalName}
                        </h3>
                        <p className="text-xs sm:text-sm text-muted-foreground font-medium leading-relaxed mt-1.5">
                          {portal.description}
                        </p>
                      </div>
                    </div>

                    <div className="pt-6 flex items-center justify-between border-t border-slate-100 dark:border-slate-800 mt-4">
                      <span className="text-[11px] font-bold text-slate-500">{portal.scope}</span>
                      <Button
                        size="sm"
                        className={cn("h-10 px-4 rounded-xl font-black text-[10px] uppercase tracking-wider group-hover:gap-2 transition-all shadow-md", portal.badgeColor)}
                      >
                        <span>Login</span>
                        <ChevronRight className="h-4 w-4 ml-1" />
                      </Button>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. INSTITUTIONAL VERTICALS MARQUEE / GRID */}
      <section className="relative py-24 bg-slate-950/50 border-y border-white/10 z-10 backdrop-blur-xl">
        <div className="w-full max-w-[1920px] mx-auto px-4 sm:px-8 lg:px-12 2xl:px-20">
          <div className="text-center max-w-3xl mx-auto space-y-4 mb-16">
            <h2 className="text-3xl sm:text-4xl font-black text-white uppercase tracking-tight">
              Unified Digital Governance across <span className="text-amber-500">all Institutional Verticals</span>
            </h2>
            <p className="text-slate-400 font-medium">One centralized LedgerLink core securing multiple operational domains.</p>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {INSTITUTION_CATEGORIES.map((cat, idx) => {
              const Icon = cat.icon;
              return (
                <div key={idx} className="group relative p-6 rounded-3xl bg-white/5 border border-white/10 hover:bg-white/10 transition-colors">
                  <div className="flex items-start gap-4">
                    <div className={cn("h-14 w-14 rounded-2xl border flex items-center justify-center group-hover:scale-110 transition-transform shadow-inner", cat.color)}>
                      <Icon className="h-6 w-6" />
                    </div>
                    <div>
                      <h4 className="text-lg font-black text-white uppercase">{cat.title}</h4>
                      <p className="text-xs text-slate-400 font-medium mt-1">{cat.desc}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </main>
  );
}