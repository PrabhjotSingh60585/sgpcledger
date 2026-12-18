'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import {
  ShieldCheck,
  ShieldAlert,
  Search,
  KeyRound,
  RefreshCw,
  Activity,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Unlock,
} from 'lucide-react';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import type { DirectoryUserRecord } from './types';
import { cn } from '@/lib/utils';

interface Security2FATabProps {
  records: DirectoryUserRecord[];
  onToggle2FA?: (memberId: string, enabled: boolean) => Promise<void> | void;
  onBulkUpdate2FA?: (enabled: boolean) => Promise<void>;
  isBulkUpdating?: boolean;
}

export function Security2FATab({
  records,
  onToggle2FA,
  onBulkUpdate2FA,
  isBulkUpdating = false,
}: Security2FATabProps) {
  // Only actual login accounts
  const userAccounts = React.useMemo(() => records.filter(r => !r.isEmployeeRecordOnly), [records]);
  const totalAccounts = userAccounts.length;

  const active2FACount = React.useMemo(
    () => userAccounts.filter(u => u.twoFactorEnabled).length,
    [userAccounts]
  );
  const disabled2FACount = Math.max(0, totalAccounts - active2FACount);
  const coveragePct = totalAccounts > 0 ? Math.round((active2FACount / totalAccounts) * 100) : 0;

  const suspendedCount = React.useMemo(
    () => userAccounts.filter(u => u.accountStatus === 'suspended').length,
    [userAccounts]
  );

  const pendingActivationCount = React.useMemo(
    () => userAccounts.filter(u => u.accountStatus === 'pending_first_login').length,
    [userAccounts]
  );

  // Filter & search state
  const [filterMode, setFilterMode] = React.useState<'all' | 'enabled' | 'disabled'>('all');
  const [search, setSearch] = React.useState('');
  const [togglingId, setTogglingId] = React.useState<string | null>(null);

  const filteredAccounts = React.useMemo(() => {
    let list = userAccounts;
    if (filterMode === 'enabled') {
      list = list.filter(u => u.twoFactorEnabled);
    } else if (filterMode === 'disabled') {
      list = list.filter(u => !u.twoFactorEnabled);
    }
    if (search.trim()) {
      const q = search.toLowerCase().trim();
      list = list.filter(
        u =>
          String(u.name || '').toLowerCase().includes(q) ||
          String(u.email || '').toLowerCase().includes(q) ||
          String(u.role || '').toLowerCase().includes(q) ||
          String(u.employeeId || '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [userAccounts, filterMode, search]);

  return (
    <div className="space-y-6 animate-in fade-in-50 duration-300">
      {/* 2FA METRIC CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Coverage Card */}
        <div className="p-4 rounded-3xl border border-primary/20 bg-primary/5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-primary">
              2FA Security Coverage
            </span>
            <Activity className="h-4 w-4 text-primary" />
          </div>
          <p className="text-3xl font-black text-primary mt-2">
            {coveragePct}%
          </p>
          <div className="w-full bg-primary/20 h-2 rounded-full mt-2 overflow-hidden">
            <div 
              className="bg-primary h-full transition-all duration-500 rounded-full"
              style={{ width: `${coveragePct}%` }}
            />
          </div>
          <span className="text-[11px] font-bold text-slate-500 mt-1 block">
            {active2FACount} of {totalAccounts} protected
          </span>
        </div>

        {/* 2FA Protected */}
        <div className="p-4 rounded-3xl border border-emerald-200 bg-emerald-50/50 dark:bg-emerald-950/20 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              Protected Accounts
            </span>
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="text-3xl font-black text-emerald-900 dark:text-emerald-200 mt-2">
            {active2FACount}
          </p>
          <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 mt-1 block">
            Enforcing Gmail OTP on Sign-in
          </span>
        </div>

        {/* 2FA Disabled */}
        <div className="p-4 rounded-3xl border border-amber-200 bg-amber-50/50 dark:bg-amber-950/20 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400">
              Single-Factor Mode
            </span>
            <KeyRound className="h-4 w-4 text-amber-600" />
          </div>
          <p className="text-3xl font-black text-amber-900 dark:text-amber-200 mt-2">
            {disabled2FACount}
          </p>
          <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 mt-1 block">
            Password Only (2FA Off)
          </span>
        </div>

        {/* Suspended Accounts */}
        <div className="p-4 rounded-3xl border border-rose-200 bg-rose-50/50 dark:bg-rose-950/20 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-rose-700 dark:text-rose-400">
              Suspended Accounts
            </span>
            <ShieldAlert className="h-4 w-4 text-rose-600" />
          </div>
          <p className="text-3xl font-black text-rose-900 dark:text-rose-200 mt-2">
            {suspendedCount}
          </p>
          <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 mt-1 block">
            Locked from Institutional Access
          </span>
        </div>
      </div>

      {/* POLICY CONTROLS & TABLE CARD */}
      <Card className="rounded-3xl border shadow-xs bg-white dark:bg-slate-900">
        <CardHeader className="p-6 border-b flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Badge className="bg-primary/15 text-primary border border-primary/30 text-[10px] font-black uppercase">
                2FA OTP Central
              </Badge>
              <span className="text-xs font-bold text-slate-500">
                Institutional Two-Factor Authentication Management
              </span>
            </div>
            <CardTitle className="text-xl font-black text-slate-900 dark:text-white">
              Two-Factor Authentication Policy & User Controls
            </CardTitle>
            <CardDescription className="text-xs text-slate-500 font-medium">
              Toggle 2FA for any user individually with real-time synchronization, or execute authorized bulk enforcement across the branch.
            </CardDescription>
          </div>

          {onBulkUpdate2FA && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                disabled={isBulkUpdating}
                onClick={() => onBulkUpdate2FA(true)}
                className="h-10 rounded-2xl font-black text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Bulk Enable 2FA for All</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={isBulkUpdating}
                onClick={() => onBulkUpdate2FA(false)}
                className="h-10 rounded-2xl font-black text-xs gap-1.5 border-rose-300 text-rose-700 hover:bg-rose-50"
              >
                <ShieldAlert className="h-4 w-4" />
                <span>Bulk Disable 2FA for All</span>
              </Button>
            </div>
          )}
        </CardHeader>

        <CardContent className="p-4 space-y-4">
          {/* FILTER AND SEARCH BAR */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center p-1 rounded-2xl bg-slate-100 dark:bg-slate-800 border">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={cn(
                  "px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all",
                  filterMode === 'all'
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-500 hover:text-slate-900"
                )}
              >
                All ({userAccounts.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('enabled')}
                className={cn(
                  "px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all",
                  filterMode === 'enabled'
                    ? "bg-emerald-500 text-white shadow-xs"
                    : "text-slate-500 hover:text-emerald-700"
                )}
              >
                2FA Enabled ({active2FACount})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('disabled')}
                className={cn(
                  "px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all",
                  filterMode === 'disabled'
                    ? "bg-amber-500 text-slate-950 shadow-xs"
                    : "text-slate-500 hover:text-amber-700"
                )}
              >
                2FA Disabled ({disabled2FACount})
              </button>
            </div>

            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                placeholder="Search staff name or email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 pl-9 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs font-medium"
              />
            </div>
          </div>

          {/* ACCOUNTS LIST WITH REAL-TIME TOGGLES */}
          <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border overflow-hidden">
            {filteredAccounts.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <ShieldCheck className="h-8 w-8 text-slate-300 mx-auto" />
                <p className="font-bold text-sm text-slate-800 dark:text-slate-200">
                  No accounts match the selected filter.
                </p>
                <p className="text-xs text-slate-500">
                  Try clearing your search query or switching to &apos;All&apos;.
                </p>
              </div>
            ) : (
              filteredAccounts.map((u) => {
                const isToggling = togglingId === u.id;
                const is2FA = Boolean(u.twoFactorEnabled);

                return (
                  <div
                    key={u.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className={cn(
                        "h-10 w-10 rounded-xl flex items-center justify-center font-black text-xs shrink-0 border",
                        is2FA
                          ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-400"
                          : "bg-slate-100 dark:bg-slate-800 border-slate-200 text-slate-600"
                      )}>
                        {u.name ? u.name.charAt(0).toUpperCase() : '?'}
                      </div>
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-black text-xs text-slate-900 dark:text-white uppercase truncate">
                            {u.name}
                          </span>
                          <Badge variant="outline" className="text-[8px] font-bold uppercase px-1.5 py-0">
                            {u.designation || u.role}
                          </Badge>
                          <Badge variant="secondary" className="text-[8px] font-black uppercase px-1.5 py-0">
                            {u.systemRole}
                          </Badge>
                        </div>
                        <p className="text-[11px] font-mono text-slate-500 truncate">{u.email}</p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-6 shrink-0 pl-14 sm:pl-0">
                      <div className="flex items-center gap-2">
                        {is2FA ? (
                          <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[9px] font-black uppercase gap-1 shadow-none">
                            <ShieldCheck className="h-3 w-3 text-emerald-600" />
                            2FA OTP Enforced
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-slate-500 border-slate-300 text-[9px] font-black uppercase gap-1 shadow-none">
                            <ShieldAlert className="h-3 w-3 text-slate-400" />
                            2FA Disabled
                          </Badge>
                        )}
                        <span className="text-[10px] text-slate-500 hidden md:inline">via Gmail OTP</span>
                      </div>

                      <div className="flex items-center gap-2.5">
                        {isToggling ? (
                          <RefreshCw className="h-4 w-4 animate-spin text-primary" />
                        ) : (
                          <Switch
                            checked={is2FA}
                            onCheckedChange={async (checked) => {
                              if (!onToggle2FA) return;
                              setTogglingId(u.id);
                              await onToggle2FA(u.id, checked);
                              setTogglingId(null);
                            }}
                            className="data-[state=checked]:bg-emerald-500"
                          />
                        )}
                        <span className="text-[10px] font-black uppercase text-slate-500 w-10 text-right">
                          {is2FA ? 'ON' : 'OFF'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
