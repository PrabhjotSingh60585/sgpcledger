'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Users,
  UserCheck,
  UserX,
  UserPlus,
  ShieldCheck,
  ShieldAlert,
  KeyRound,
  Link2,
  Unlink,
  AlertTriangle,
  ArrowRight,
  Activity,
  Sparkles,
  Building2,
  RefreshCw,
  Mail,
  CheckCircle2,
} from 'lucide-react';
import type { DirectoryUserRecord } from './types';

interface OverviewTabProps {
  records: DirectoryUserRecord[];
  allStaffCount: number;
  unonboardedStaffCount: number;
  linkedStaffCount: number;
  unlinkedUserAccountsCount: number;
  onNavigateTab: (tab: string, initialFilters?: any) => void;
  branchName?: string;
  branchCode?: string;
}

export function OverviewTab({
  records,
  allStaffCount,
  unonboardedStaffCount,
  linkedStaffCount,
  unlinkedUserAccountsCount,
  onNavigateTab,
  branchName,
  branchCode,
}: OverviewTabProps) {
  // Compute true login accounts (excluding pure staff records)
  const userAccounts = React.useMemo(() => records.filter(r => !r.isEmployeeRecordOnly), [records]);
  const totalUserAccounts = userAccounts.length;

  const activeAccountsCount = React.useMemo(
    () => userAccounts.filter(u => u.accountStatus === 'active').length,
    [userAccounts]
  );

  const pendingActivationsCount = React.useMemo(
    () => userAccounts.filter(u => u.accountStatus === 'pending_first_login').length,
    [userAccounts]
  );

  const suspendedAccountsCount = React.useMemo(
    () => userAccounts.filter(u => u.accountStatus === 'suspended').length,
    [userAccounts]
  );

  const twoFaEnabledCount = React.useMemo(
    () => userAccounts.filter(u => u.twoFactorEnabled).length,
    [userAccounts]
  );

  const twoFaDisabledCount = Math.max(0, totalUserAccounts - twoFaEnabledCount);
  const twoFaCoveragePct = totalUserAccounts > 0 ? Math.round((twoFaEnabledCount / totalUserAccounts) * 100) : 0;

  return (
    <div className="space-y-6 animate-in fade-in-50 duration-300">
      {/* INSTITUTIONAL BRANCH IDENTITY CARD */}
      <div className="rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 p-6 text-white shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-3 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-primary/30 text-emerald-300 border border-primary/40">
                Institutional Administration
              </span>
              {branchCode && (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-white/10 text-white border border-white/20">
                  Branch Code: {branchCode}
                </span>
              )}
            </div>
            <h2 className="text-2xl font-black text-white tracking-tight flex items-center gap-2.5">
              <Building2 className="h-6 w-6 text-emerald-400 shrink-0" />
              <span>{branchName || 'SGPC Institutional Branch'} — User Management Desk</span>
            </h2>
            <p className="text-xs font-medium text-slate-300 max-w-2xl">
              Centralized administrative dashboard for staff account provisioning, employee dossier linkage, Gmail 2FA OTP policies, and institutional access control.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              type="button"
              onClick={() => onNavigateTab('onboard')}
              className="h-11 rounded-2xl font-black text-xs gap-2 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white shadow-lg active:scale-95 transition-all"
            >
              <UserPlus className="h-4 w-4" />
              <span>Onboard Staff Member</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => onNavigateTab('directory')}
              className="h-11 rounded-2xl font-black text-xs gap-2 border-white/25 text-white bg-white/10 hover:bg-white/20 backdrop-blur-md shadow-xs active:scale-95 transition-all"
            >
              <Users className="h-4 w-4" />
              <span>View User Directory</span>
            </Button>
          </div>
        </div>
      </div>

      {/* CORE SUMMARY CARDS: 6 METRICS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        {/* 1. Total User Accounts */}
        <div 
          onClick={() => onNavigateTab('directory', { accountStatus: 'all' })}
          className="p-4 rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Accounts
            </span>
            <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 group-hover:bg-primary/10 group-hover:text-primary transition-colors">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-2">
            {totalUserAccounts}
          </p>
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
            Registered login identities
          </span>
        </div>

        {/* 2. Active Accounts */}
        <div 
          onClick={() => onNavigateTab('directory', { accountStatus: 'active' })}
          className="p-4 rounded-3xl border border-emerald-200/80 dark:border-emerald-800/40 bg-emerald-50/40 dark:bg-emerald-950/20 shadow-xs hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              Active Accounts
            </span>
            <div className="p-2 rounded-xl bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300">
              <UserCheck className="h-4 w-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-emerald-900 dark:text-emerald-200 mt-2">
            {activeAccountsCount}
          </p>
          <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 mt-0.5">
            Full operational access
          </span>
        </div>

        {/* 3. Pending Activations */}
        <div 
          onClick={() => onNavigateTab('invitations')}
          className="p-4 rounded-3xl border border-amber-200/80 dark:border-amber-800/40 bg-amber-50/40 dark:bg-amber-950/20 shadow-xs hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400">
              Pending First Login
            </span>
            <div className="p-2 rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300">
              <KeyRound className="h-4 w-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-amber-900 dark:text-amber-200 mt-2">
            {pendingActivationsCount}
          </p>
          <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1 mt-0.5">
            Temp password / invite sent
          </span>
        </div>

        {/* 4. Suspended Accounts */}
        <div 
          onClick={() => onNavigateTab('directory', { accountStatus: 'suspended' })}
          className="p-4 rounded-3xl border border-rose-200/80 dark:border-rose-800/40 bg-rose-50/40 dark:bg-rose-950/20 shadow-xs hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-rose-700 dark:text-rose-400">
              Suspended Accounts
            </span>
            <div className="p-2 rounded-xl bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300">
              <UserX className="h-4 w-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-rose-900 dark:text-rose-200 mt-2">
            {suspendedAccountsCount}
          </p>
          <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1 mt-0.5">
            Disabled from signing in
          </span>
        </div>

        {/* 5. Staff Linked to Accounts */}
        <div 
          onClick={() => onNavigateTab('directory', { accountLinkingStatus: 'linked' })}
          className="p-4 rounded-3xl border border-indigo-200/80 dark:border-indigo-800/40 bg-indigo-50/40 dark:bg-indigo-950/20 shadow-xs hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
              Linked Staff Dossiers
            </span>
            <div className="p-2 rounded-xl bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300">
              <Link2 className="h-4 w-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-indigo-900 dark:text-indigo-200 mt-2">
            {linkedStaffCount} <span className="text-xs font-bold text-slate-500">/ {allStaffCount}</span>
          </p>
          <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 flex items-center gap-1 mt-0.5">
            Mapped to HR employee registry
          </span>
        </div>

        {/* 6. Staff Without User Accounts */}
        <div 
          onClick={() => onNavigateTab('onboard')}
          className="p-4 rounded-3xl border border-sky-200/80 dark:border-sky-800/40 bg-sky-50/40 dark:bg-sky-950/20 shadow-xs hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-sky-700 dark:text-sky-400">
              Staff Without Accounts
            </span>
            <div className="p-2 rounded-xl bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300">
              <Unlink className="h-4 w-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-sky-900 dark:text-sky-200 mt-2">
            {unonboardedStaffCount}
          </p>
          <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 flex items-center gap-1 mt-0.5">
            Eligible for onboarding
          </span>
        </div>
      </div>

      {/* SECURITY INDICATORS & ALERT PANELS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* 2FA Coverage Gauge Card */}
        <Card className="rounded-3xl border shadow-xs bg-white dark:bg-slate-900">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <CardTitle className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  Two-Factor Security Policy
                </CardTitle>
                <CardDescription className="text-xs font-medium text-slate-500">
                  Enforces 6-digit Gmail OTP verification on password login.
                </CardDescription>
              </div>
              <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[10px] font-black uppercase">
                {twoFaCoveragePct}% Enforced
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 pt-1">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-black">
                <span className="text-slate-600 dark:text-slate-300">Protected Accounts:</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-bold">{twoFaEnabledCount} of {totalUserAccounts}</span>
              </div>
              <div className="w-full bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
                <div 
                  className="bg-gradient-to-r from-emerald-500 to-teal-500 h-full transition-all duration-500 rounded-full"
                  style={{ width: `${twoFaCoveragePct}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-center pt-1">
              <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/70">
                <div className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">2FA Active</div>
                <div className="text-lg font-black text-emerald-900 dark:text-emerald-200">{twoFaEnabledCount}</div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-400">Standard Password</div>
                <div className="text-lg font-black text-slate-900 dark:text-slate-100">{twoFaDisabledCount}</div>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onNavigateTab('security')}
              className="w-full h-10 rounded-xl font-bold text-xs gap-1.5 border-slate-300 text-slate-800 hover:bg-slate-100"
            >
              <span>Manage 2FA Security Centre</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </CardContent>
        </Card>

        {/* Staff Linking Compliance Card */}
        <Card className="rounded-3xl border shadow-xs bg-white dark:bg-slate-900">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <CardTitle className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Link2 className="h-4 w-4 text-indigo-600" />
                  Staff Dossier Linkage
                </CardTitle>
                <CardDescription className="text-xs font-medium text-slate-500">
                  Maps user accounts directly to HR employee records.
                </CardDescription>
              </div>
              {unlinkedUserAccountsCount > 0 ? (
                <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 text-[10px] font-black uppercase">
                  {unlinkedUserAccountsCount} Unlinked
                </Badge>
              ) : (
                <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[10px] font-black uppercase">
                  100% Linked
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4 pt-1">
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 space-y-2 text-xs">
              <div className="flex justify-between font-bold">
                <span className="text-slate-600 dark:text-slate-300">Total Staff in HR Registry:</span>
                <span className="font-black text-slate-900 dark:text-white">{allStaffCount}</span>
              </div>
              <div className="flex justify-between font-bold">
                <span className="text-emerald-700 dark:text-emerald-400">Staff Linked to User Accounts:</span>
                <span className="font-black text-emerald-700 dark:text-emerald-400">{linkedStaffCount}</span>
              </div>
              <div className="flex justify-between font-bold">
                <span className="text-slate-500">Staff Without User Accounts:</span>
                <span className="font-black text-slate-700 dark:text-slate-300">{unonboardedStaffCount}</span>
              </div>
            </div>

            {unlinkedUserAccountsCount > 0 ? (
              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                <p className="leading-snug">
                  <strong>{unlinkedUserAccountsCount} user accounts</strong> are not linked to an employee dossier. Link them in the User Directory to grant staff-ID data clearance.
                </p>
              </div>
            ) : (
              <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <p className="leading-snug">
                  All active branch user accounts are linked to verified employee dossiers.
                </p>
              </div>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onNavigateTab('directory', { accountLinkingStatus: 'unlinked' })}
              className="w-full h-10 rounded-xl font-bold text-xs gap-1.5 border-slate-300 text-slate-800 hover:bg-slate-100"
            >
              <span>Review Unlinked User Accounts</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </CardContent>
        </Card>

        {/* Quick Operations Guide Card */}
        <Card className="rounded-3xl border shadow-xs bg-white dark:bg-slate-900">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-500" />
              Administrative Workflows
            </CardTitle>
            <CardDescription className="text-xs font-medium text-slate-500">
              Recommended administrative next steps for this branch.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={() => onNavigateTab('onboard')}
              className="w-full flex items-center justify-between p-3 rounded-2xl border border-slate-200/80 hover:border-emerald-300 hover:bg-emerald-50/40 transition-all text-left group cursor-pointer"
            >
              <div className="space-y-0.5 min-w-0 pr-2">
                <h4 className="text-xs font-black text-slate-900 group-hover:text-emerald-700 truncate">
                  1. Onboard Staff from HR Directory
                </h4>
                <p className="text-[11px] text-slate-500 truncate">
                  Select staff without accounts, assign presets, and dispatch credentials.
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-emerald-600 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('invitations')}
              className="w-full flex items-center justify-between p-3 rounded-2xl border border-slate-200/80 hover:border-amber-300 hover:bg-amber-50/40 transition-all text-left group cursor-pointer"
            >
              <div className="space-y-0.5 min-w-0 pr-2">
                <h4 className="text-xs font-black text-slate-900 group-hover:text-amber-700 truncate">
                  2. Dispatch Pending Invitations ({pendingActivationsCount})
                </h4>
                <p className="text-[11px] text-slate-500 truncate">
                  Send live email invitations with temporary passwords via Gmail SMTP.
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-amber-600 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('permissions')}
              className="w-full flex items-center justify-between p-3 rounded-2xl border border-slate-200/80 hover:border-indigo-300 hover:bg-indigo-50/40 transition-all text-left group cursor-pointer"
            >
              <div className="space-y-0.5 min-w-0 pr-2">
                <h4 className="text-xs font-black text-slate-900 group-hover:text-indigo-700 truncate">
                  3. Verify Permissions & Duty Boundaries
                </h4>
                <p className="text-[11px] text-slate-500 truncate">
                  Review module access matrices and branch security ceilings.
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-indigo-600 shrink-0" />
            </button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
