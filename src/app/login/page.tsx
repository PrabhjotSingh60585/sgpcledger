'use client';

import Link from 'next/link';
import { 
  Building2, 
  ShieldCheck, 
  Users, 
  ShieldAlert, 
  GraduationCap, 
  FolderLock, 
  Code2, 
  Mail, 
  Lock, 
  ChevronRight, 
  Layers, 
  Sparkles,
  ArrowRight,
  PhoneCall,
  Landmark,
  MapPin,
  CheckCircle2
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/icons/logo';
import { cn } from '@/lib/utils';
import { CURRENT_APP_VERSION } from '@/lib/desktop-release-manifest';
import { ROLE_PORTAL_DETAILS, type RolePortalType } from '@/components/auth/login-constants';

export default function LoginLandingPage() {
  // Keep the public portal selector in the approved institutional hierarchy.
  const visibleRoles: RolePortalType[] = [
    'branch',
    'admin',
    'principal',
    'head-office',
    'executive',
    'assistant-director',
    'staff',
    'student'
  ];

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-[#00141c] text-slate-900 dark:text-slate-100 selection:bg-amber-500/30 selection:text-amber-800 dark:selection:text-amber-200 overflow-x-hidden flex flex-col justify-between relative transition-colors duration-300">
      
      {/* Background Decorative Radial Gradient matching homepage */}
      <div className="fixed inset-0 z-0 flex items-center justify-center pointer-events-none overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-amber-500/10 via-transparent to-transparent opacity-70" />
        <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-amber-500/10 blur-[100px] rounded-full mix-blend-screen" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-indigo-500/10 blur-[100px] rounded-full mix-blend-screen" />
        
        {/* Subtle grid pattern */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#00000005_1px,transparent_1px),linear-gradient(to_bottom,#00000005_1px,transparent_1px)] dark:bg-[linear-gradient(to_right,#ffffff05_1px,transparent_1px),linear-gradient(to_bottom,#ffffff05_1px,transparent_1px)] bg-[size:48px_48px] pointer-events-none" />
      </div>

      {/* Top Institutional Header Navbar (Consistent with Homepage) */}
      <header className="sticky top-0 z-40 w-full bg-white/85 dark:bg-[#00171f]/85 backdrop-blur-xl border-b border-slate-200/90 dark:border-white/10 shadow-sm">
        <div className="w-full max-w-[2560px] 3xl:max-w-[3440px] mx-auto px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-24 h-20 flex items-center justify-between gap-4">
          <Link href="/" className="shrink-0 transition-transform hover:scale-[1.02]">
            <Logo size="md" subtitleText="SINCE 2025" />
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/">
              <Button variant="ghost" size="sm" className="h-9 px-4 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 hover:text-foreground hover:bg-slate-100 dark:hover:bg-white/5">
                Public Portal
              </Button>
            </Link>
            <Link href="/login/super-admin">
              <Button variant="outline" size="sm" className="h-9 px-3.5 rounded-xl border-red-200 dark:border-red-950/60 bg-red-50 dark:bg-red-950/20 hover:bg-red-100 dark:hover:bg-red-950/40 text-red-700 dark:text-red-400 text-xs font-black uppercase tracking-wider">
                <ShieldAlert className="h-3.5 w-3.5 mr-1.5" />
                Developer Portal
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="hero" className="relative pt-12 pb-16 lg:pt-16 lg:pb-20 flex-1 flex flex-col justify-center">
        <div className="w-full max-w-[2560px] 3xl:max-w-[3440px] mx-auto px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-24 relative z-10 space-y-12">
          
          {/* Main Hero Header */}
          <div className="max-w-4xl xl:max-w-5xl 2xl:max-w-6xl space-y-6">
            <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-amber-100 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/30 text-amber-900 dark:text-amber-300 shadow-sm">
              <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
              <span className="text-[11px] font-black uppercase tracking-[0.2em]">
                Official Institutional Clearance Portal · SGPC Sri Amritsar Sahib
              </span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl xl:text-7xl 2xl:text-8xl font-black tracking-tight text-slate-950 dark:text-white leading-[1.08] uppercase">
              Role-Based <span className="text-amber-700 dark:text-amber-400">Institutional Portals</span>
            </h1>

            <p className="text-sm sm:text-base lg:text-lg xl:text-xl text-slate-800 dark:text-slate-300 font-bold leading-relaxed max-w-4xl">
              Audit-segregated clearance gateways ensuring distinct, role-authorized access for auditors, branch operators, principals, educators, students, and executive secretariats across all SGPC institutions.
            </p>

            {/* Verification & Security Highlights */}
            <div className="flex flex-wrap items-center gap-2.5 pt-2 text-xs font-bold">
              <div className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 shadow-sm text-slate-800 dark:text-slate-200">
                <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Multi-Tier Security &amp; 2FA</span>
              </div>
              <div className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 shadow-sm text-slate-800 dark:text-slate-200">
                <FolderLock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <span>Central Financial Control Engine</span>
              </div>
              <div className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 shadow-sm text-slate-800 dark:text-slate-200">
                <GraduationCap className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <span>Student &amp; Academic Management</span>
              </div>
            </div>
          </div>

          {/* Clean Portal Cards Grid (Clean, Theme-Aligned, Consistent with Homepage) */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 pt-4">
            {visibleRoles.map((roleKey) => {
              const portal = ROLE_PORTAL_DETAILS[roleKey];
              const Icon = portal.icon;
              return (
                <Link key={roleKey} href={`/login/${roleKey}`} className="group">
                  <div className="h-full p-7 rounded-3xl bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-xl hover:shadow-2xl border border-slate-200/90 dark:border-white/10 hover:border-amber-400 dark:hover:border-amber-400/60 transition-all duration-300 flex flex-col justify-between group-hover:-translate-y-1 relative overflow-hidden">
                    <div className="space-y-4 relative z-10">
                      <div className="flex items-center justify-between">
                        <div className={cn("h-14 w-14 rounded-2xl flex items-center justify-center group-hover:scale-105 transition-transform duration-300 shadow-md", portal.bgAccent)}>
                          <Icon className="h-7 w-7 text-white" />
                        </div>
                        <Badge className={cn("font-black text-[10px] uppercase px-3 py-1 rounded-full border-none shadow-xs", portal.badgeColor)}>
                          {portal.badge}
                        </Badge>
                      </div>
                      <div>
                        <h3 className="text-xl font-black uppercase text-slate-950 dark:text-white tracking-tight group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                          {portal.portalName}
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 font-bold leading-relaxed mt-1.5">
                          {portal.description}
                        </p>
                      </div>
                    </div>

                    <div className="pt-6 flex items-center justify-between border-t border-slate-100 dark:border-white/10 mt-6 relative z-10">
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{portal.scope}</span>
                      <Button
                        size="sm"
                        className={cn("h-10 px-4 rounded-xl font-black text-[10px] uppercase tracking-wider group-hover:gap-2 transition-all shadow-md text-white", portal.badgeColor)}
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

      {/* Clean Theme-Aware Footer (Consistent with Homepage Theme) */}
      <footer className="relative z-10 border-t border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#001117] py-8 text-slate-800 dark:text-slate-300 font-bold text-xs transition-colors duration-300">
        <div className="w-full max-w-[2560px] 3xl:max-w-[3440px] mx-auto px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-24 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="h-10 w-10 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-700 dark:text-amber-400">
              <Code2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-widest">Designed &amp; Developed By</p>
              <p className="text-sm text-slate-950 dark:text-white font-black tracking-tight">Prabhjot Singh</p>
            </div>
          </div>
          
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/50 text-amber-900 dark:text-amber-300 text-xs font-bold shadow-sm">
            <MapPin className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>ੴ ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ · Sri Amritsar Sahib</span>
          </div>

          <div className="flex items-center gap-3">
            <a href="mailto:prabhjotsinghmusic@gmail.com" className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-white/10 transition-colors text-xs font-bold text-slate-800 dark:text-slate-200 shadow-sm">
              <Mail className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              Technical Support
            </a>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-bold">
              SGPC Ledger Desktop {CURRENT_APP_VERSION}
            </div>
          </div>
        </div>
      </footer>
    </main>
  );
}
