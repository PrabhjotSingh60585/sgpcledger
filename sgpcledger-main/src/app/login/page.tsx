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
  Sparkles,
  ArrowRight,
  PhoneCall,
  Landmark
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ROLE_PORTAL_DETAILS, INSTITUTION_CATEGORIES, EXTENDED_FEATURES, type RolePortalType } from '@/components/auth/login-constants';

export default function LoginLandingPage() {
  const visibleRoles: RolePortalType[] = ['branch', 'admin', 'staff']; // Super Admin is hidden from main page

  return (
    <main className="min-h-screen bg-[#020813] selection:bg-amber-500/30 selection:text-amber-200 overflow-x-hidden flex flex-col relative">
      {/* Dynamic Professional Live Background */}
      <div className="fixed inset-0 z-0 flex items-center justify-center pointer-events-none overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,#0f172a_0%,#020813_80%)] opacity-80" />
        <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-blue-600/15 blur-[120px] rounded-full mix-blend-screen animate-pulse" style={{ animationDuration: '8s' }} />
        <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-emerald-600/15 blur-[120px] rounded-full mix-blend-screen animate-pulse" style={{ animationDuration: '10s' }} />
        <div className="absolute top-[40%] right-[20%] w-[40%] h-[40%] bg-indigo-600/10 blur-[120px] rounded-full mix-blend-screen animate-pulse" style={{ animationDuration: '12s' }} />
        
        {/* Animated Grid lines */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff03_1px,transparent_1px),linear-gradient(to_bottom,#ffffff03_1px,transparent_1px)] bg-[size:64px_64px] pointer-events-none opacity-50" />

        {/* Floating Abstract Icons for "Live Background" Feel */}
        <Landmark className="absolute top-[15%] right-[15%] w-32 h-32 text-blue-500/5 -rotate-12 animate-[bounce_10s_ease-in-out_infinite]" />
        <Layers className="absolute bottom-[20%] left-[10%] w-40 h-40 text-emerald-500/5 rotate-12 animate-[bounce_12s_ease-in-out_infinite]" />
        <ShieldCheck className="absolute top-[40%] left-[5%] w-24 h-24 text-indigo-500/5 -rotate-6 animate-[bounce_8s_ease-in-out_infinite]" />
      </div>

      <section id="hero" className="relative pt-24 pb-20 lg:pt-32 lg:pb-32 flex flex-col justify-center min-h-[85vh]">
        <div className="w-full max-w-[1920px] mx-auto px-4 sm:px-8 lg:px-12 2xl:px-20 relative z-10 space-y-12">
          {/* Main Hero Header */}
          <div className="max-w-4xl xl:max-w-5xl space-y-6">
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-2xl bg-slate-900/50 border border-slate-700/50 backdrop-blur-xl shadow-2xl">
                <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-amber-400 to-orange-600 flex items-center justify-center shadow-inner">
                  <Landmark className="h-4 w-4 text-white" />
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 leading-none">Traditional Values</span>
                  <span className="text-sm font-black uppercase tracking-wider text-slate-100 leading-tight">SGPC Ledger</span>
                </div>
              </div>
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gradient-to-r from-sky-500/10 to-indigo-500/10 border border-sky-500/20 backdrop-blur-md text-[11px] font-black uppercase tracking-wider text-sky-400">
                <span>Mobile & Desktop App Coming Soon</span>
              </div>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl xl:text-7xl font-black tracking-tight text-white leading-[1.08] uppercase">
              The Ultimate <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-400 to-indigo-400">School Management</span> & Accounting ERP
            </h1>

            <p className="text-sm sm:text-base lg:text-lg xl:text-xl text-slate-200 font-medium leading-relaxed max-w-3xl">
              Since 2025 SGPC Ledger empowers schools with audit-ready double-entry accounting, automated staff payroll, student fee tracking, biometric sync, and high-end security—all tailored for educational excellence.
            </p>

            {/* Verification & Security Highlights */}
            <div className="flex flex-wrap items-center gap-2.5 pt-3 text-[11px] sm:text-xs font-bold text-slate-300">
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 backdrop-blur-sm">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                <span>Multi-Tier Security & OTP</span>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 backdrop-blur-sm">
                <FolderLock className="h-3.5 w-3.5 text-amber-400" />
                <span>Automated BRS & Ledgers</span>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 backdrop-blur-sm">
                <GraduationCap className="h-3.5 w-3.5 text-sky-400" />
                <span>Student & Staff Management</span>
              </div>
            </div>
          </div>

          {/* PROMINENT FLOATING PORTAL CARDS */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 pt-4">
            {visibleRoles.map((roleKey) => {
              const portal = ROLE_PORTAL_DETAILS[roleKey];
              const Icon = portal.icon;
              return (
                <Link key={roleKey} href={`/login/${roleKey}`}>
                  <div className="h-full p-7 rounded-[2.5rem] bg-white/5 backdrop-blur-md text-white shadow-2xl border border-white/10 hover:bg-white/10 hover:border-sky-500/50 hover:shadow-sky-500/10 transition-all duration-300 cursor-pointer flex flex-col justify-between group hover:-translate-y-1.5 relative overflow-hidden">
                    <div className="absolute inset-0 bg-gradient-to-br opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none -z-10" style={{ backgroundImage: `linear-gradient(to bottom right, var(--tw-gradient-stops))` }} />
                    <div className="space-y-4 relative z-10">
                      <div className="flex items-center justify-between">
                        <div className={cn("h-14 w-14 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform", portal.bgAccent)}>
                          <Icon className="h-7 w-7 text-white" />
                        </div>
                        <Badge className={cn("font-black text-[10px] uppercase px-3 py-1 rounded-full border-none", portal.badgeColor)}>
                          {portal.badge}
                        </Badge>
                      </div>
                      <div>
                        <h3 className="text-xl font-black uppercase text-white tracking-tight">
                          {portal.portalName}
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-300 font-medium leading-relaxed mt-1.5">
                          {portal.description}
                        </p>
                      </div>
                    </div>

                    <div className="pt-6 flex items-center justify-between border-t border-white/10 mt-4 relative z-10">
                      <span className="text-[11px] font-bold text-slate-400">{portal.scope}</span>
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

      {/* Basic & Advanced Features Showcase */}
      <section className="relative py-24 bg-slate-900/80 border-y border-white/10 z-10 backdrop-blur-2xl">
        <div className="w-full max-w-[1920px] mx-auto px-4 sm:px-8 lg:px-12 2xl:px-20">
          <div className="flex flex-col md:flex-row items-center justify-between mb-16 gap-6">
            <div className="max-w-3xl space-y-4">
              <h2 className="text-3xl sm:text-4xl font-black text-white uppercase tracking-tight">
                Designed for <span className="text-sky-400">Educational Excellence</span>
              </h2>
              <p className="text-slate-400 font-medium text-lg">Everything a school needs to operate transparently, securely, and efficiently.</p>
            </div>
            <Link href="/features">
              <Button size="lg" className="rounded-full bg-sky-500 hover:bg-sky-400 text-slate-950 font-black h-12 px-8 uppercase tracking-widest gap-2 shadow-xl shadow-sky-500/20">
                View All Features <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {EXTENDED_FEATURES.map((feat, idx) => {
              const Icon = feat.icon;
              return (
                <div key={idx} className="group relative p-6 rounded-3xl bg-slate-800/50 border border-white/5 hover:bg-slate-800 transition-colors flex flex-col h-full">
                  <div className="flex items-center justify-between mb-4">
                    <div className="h-12 w-12 rounded-xl bg-slate-950 border border-white/10 flex items-center justify-center group-hover:scale-110 transition-transform shadow-inner">
                      <Icon className="h-5 w-5 text-sky-400" />
                    </div>
                    {feat.isAdvanced ? (
                      <Badge variant="outline" className="border-indigo-500/30 text-indigo-400 bg-indigo-500/10 text-[9px] font-black uppercase">Advanced</Badge>
                    ) : (
                      <Badge variant="outline" className="border-emerald-500/30 text-emerald-400 bg-emerald-500/10 text-[9px] font-black uppercase">Basic Core</Badge>
                    )}
                  </div>
                  <div className="flex-1">
                    <h4 className="text-sm font-black text-white uppercase tracking-tight leading-snug mb-2">{feat.title}</h4>
                    <p className="text-xs text-slate-400 font-medium leading-relaxed">{feat.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Developer Contact Footer */}
      <footer className="relative bg-[#020813] border-t border-white/5 z-10 py-12">
         <div className="w-full max-w-[1920px] mx-auto px-4 sm:px-8 lg:px-12 2xl:px-20 flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="h-12 w-12 rounded-full bg-slate-900 border border-slate-800 flex items-center justify-center">
                <Code2 className="h-5 w-5 text-slate-400" />
              </div>
              <div>
                <p className="text-xs text-slate-500 font-bold uppercase tracking-widest mb-0.5">Designed & Developed By</p>
                <p className="text-sm text-slate-200 font-black tracking-tight">Prabhjot Singh</p>
              </div>
            </div>
            
            <div className="flex items-center gap-4">
               <a href="mailto:prabhjotsinghmusic@gmail.com" className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/5 transition-colors text-xs font-bold text-slate-300">
                  <Mail className="h-3.5 w-3.5" />
                  prabhjotsinghmusic@gmail.com
               </a>
               <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/5 transition-colors text-xs font-bold text-slate-300 cursor-default">
                  <PhoneCall className="h-3.5 w-3.5" />
                  Technical Support
               </div>
            </div>
         </div>
      </footer>
    </main>
  );
}