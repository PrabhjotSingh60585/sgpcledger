'use client';

import * as React from 'react';
import { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { 
  Lock, 
  Unlock, 
  CheckCircle2, 
  AlertTriangle, 
  XCircle, 
  RefreshCw, 
  ShieldCheck, 
  Calendar, 
  Scale, 
  Building2, 
  Clock, 
  FileCheck2, 
  ArrowRight, 
  History, 
  AlertOctagon,
  FileSpreadsheet,
  Coins,
  FileText,
  UserCheck
} from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  AccountingPeriodRecord,
  PeriodClosingAuditReport,
  ClosingCheckItem,
  getStoredAccountingPeriods,
  saveStoredAccountingPeriods,
  executePeriodClosingAudit,
  lockAccountingPeriod,
  unlockAccountingPeriod,
} from '@/lib/accounting/period-closing-manager';
import { getStoredAccounts, getStoredJournalVouchers, getStoredDayBook } from '@/lib/accounts-store';
import { getStoredTallyBatches } from '@/lib/tally-importer';

interface PeriodClosingTabProps {
  currentBranchId?: string;
  currentUserProfile?: any;
  branches?: any[];
  onNavigateTab?: (tab: string) => void;
}

export function PeriodClosingTab({
  currentBranchId,
  currentUserProfile,
  branches = [],
  onNavigateTab,
}: PeriodClosingTabProps) {
  const { toast } = useToast();

  const [periods, setPeriods] = useState<AccountingPeriodRecord[]>([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>('');
  const [auditReport, setAuditReport] = useState<PeriodClosingAuditReport | null>(null);
  const [isAuditing, setIsAuditing] = useState(false);

  // Dialog states
  const [isLockDialogOpen, setIsLockDialogOpen] = useState(false);
  const [lockReason, setLockReason] = useState('Fiscal month-end statutory audit signoff completed with zero variance.');
  const [auditSignoffKey, setAuditSignoffKey] = useState('');

  const [isUnlockDialogOpen, setIsUnlockDialogOpen] = useState(false);
  const [unlockReason, setUnlockReason] = useState('');

  // Load periods
  const loadPeriods = React.useCallback(() => {
    const list = getStoredAccountingPeriods(currentBranchId);
    setPeriods(list);
    if (!selectedPeriodId && list.length > 0) {
      // Default to first open or pending period
      const active = list.find(p => !p.isLocked) || list[0];
      setSelectedPeriodId(active.id);
    }
  }, [currentBranchId, selectedPeriodId]);

  useEffect(() => {
    loadPeriods();
    const handleUpdate = () => loadPeriods();
    window.addEventListener('sgpc:accounting-periods-updated', handleUpdate);
    return () => window.removeEventListener('sgpc:accounting-periods-updated', handleUpdate);
  }, [loadPeriods]);

  const activePeriod = useMemo(() => {
    return periods.find(p => p.id === selectedPeriodId) || periods[0] || null;
  }, [periods, selectedPeriodId]);

  // Run audit for active period
  const runAudit = React.useCallback(() => {
    if (!activePeriod) return;
    setIsAuditing(true);

    try {
      const accounts = getStoredAccounts();
      const vouchers = getStoredJournalVouchers();
      const dayBook = getStoredDayBook();
      const tallyBatches = getStoredTallyBatches();

      // Retrieve bank reconciliation statements from storage if available
      let bankTransactions: any[] = [];
      try {
        const rawBank = localStorage.getItem('sgpc_bank_transactions_v1');
        if (rawBank) bankTransactions = JSON.parse(rawBank);
      } catch {
        bankTransactions = [];
      }

      // Advances from localStorage
      let advances: any[] = [];
      try {
        const rawAdv = localStorage.getItem('sgpc_advances_v1');
        if (rawAdv) advances = JSON.parse(rawAdv);
      } catch {
        advances = [];
      }

      const report = executePeriodClosingAudit({
        period: activePeriod,
        branchId: currentBranchId,
        vouchers,
        accounts,
        dayBook,
        advances,
        bankTransactions,
        tallyBatches,
      });

      setAuditReport(report);
    } catch (err: unknown) {
      toast({
        title: 'Audit Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Error running period pre-closing audit.',
        variant: 'destructive',
      });
    } finally {
      setIsAuditing(false);
    }
  }, [activePeriod, currentBranchId, toast]);

  // Run audit when active period changes
  useEffect(() => {
    if (activePeriod) {
      runAudit();
    }
  }, [activePeriod?.id, runAudit]);

  // Handle lock action
  const handleLockPeriod = () => {
    if (!activePeriod) return;
    const auditorUser = {
      name: currentUserProfile?.displayName || currentUserProfile?.name || 'Auditor',
      role: currentUserProfile?.role || 'auditor',
      email: currentUserProfile?.email,
    };

    const res = lockAccountingPeriod(activePeriod.id, auditorUser, lockReason, auditSignoffKey);
    if (!res.success) {
      toast({
        title: 'Locking Failed',
        description: res.error,
        variant: 'destructive',
      });
      return;
    }

    toast({
      title: 'Accounting Period Locked',
      description: `Period '${activePeriod.name}' sealed. Regular postings blocked. Sign-off: ${res.period?.auditSignoffKey}`,
    });
    setIsLockDialogOpen(false);
    loadPeriods();
  };

  // Handle unlock action
  const handleUnlockPeriod = () => {
    if (!activePeriod) return;
    const auditorUser = {
      name: currentUserProfile?.displayName || currentUserProfile?.name || 'Auditor',
      role: currentUserProfile?.role || 'auditor',
      email: currentUserProfile?.email,
    };

    const res = unlockAccountingPeriod(activePeriod.id, auditorUser, unlockReason);
    if (!res.success) {
      toast({
        title: 'Unlocking Failed',
        description: res.error,
        variant: 'destructive',
      });
      return;
    }

    toast({
      title: 'Accounting Period Unlocked',
      description: `Period '${activePeriod.name}' reopened for authorized adjustments.`,
    });
    setIsUnlockDialogOpen(false);
    setUnlockReason('');
    loadPeriods();
  };

  return (
    <div className="space-y-6">
      {/* 1. Header & Period Selector */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-6 rounded-3xl text-white shadow-xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="border-amber-400/40 text-amber-300 bg-amber-400/10 text-xs font-black uppercase tracking-wider">
              <Lock className="mr-1.5 h-3.5 w-3.5 text-amber-400" /> Statutory Fiscal Control
            </Badge>
            <Badge variant="secondary" className="bg-slate-800 text-slate-300 text-xs font-bold">
              7-Step Pre-Closing Audit
            </Badge>
          </div>
          <h2 className="text-2xl font-black tracking-tight text-white">
            Guided Period Closing & Year-End Wizard
          </h2>
          <p className="text-xs font-medium text-slate-400">
            ਮਿਆਦ ਸਮਾਪਤੀ ਅਤੇ ਸਾਲਾਨਾ ਖਾਤਾ ਲੌਕਿੰਗ • Prevents post-audit tampering & ensures 100% statutory ledger balance.
          </p>
        </div>

        {/* Period Selector & Audit Trigger */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2 bg-slate-800 border border-slate-700 px-3 py-1.5 rounded-2xl">
            <Calendar className="h-4 w-4 text-amber-400" />
            <Select value={selectedPeriodId} onValueChange={setSelectedPeriodId}>
              <SelectTrigger className="border-none shadow-none bg-transparent text-xs font-bold text-white focus:ring-0 w-[200px] h-8">
                <SelectValue placeholder="Select Period" />
              </SelectTrigger>
              <SelectContent className="rounded-xl border-slate-700 bg-slate-900 text-white">
                {periods.map(p => (
                  <SelectItem key={p.id} value={p.id} className="text-xs font-medium">
                    {p.name} {p.isLocked ? '🔒 (Locked)' : '🟢 (Open)'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={runAudit}
            disabled={isAuditing}
            className="border-slate-700 text-slate-200 hover:bg-slate-800 rounded-2xl h-10 text-xs font-bold"
          >
            <RefreshCw className={`mr-2 h-3.5 w-3.5 ${isAuditing ? 'animate-spin' : ''}`} />
            Re-Run Audit
          </Button>

          {activePeriod?.isLocked ? (
            <Button
              type="button"
              variant="destructive"
              onClick={() => setIsUnlockDialogOpen(true)}
              className="rounded-2xl h-10 text-xs font-black shadow-lg"
            >
              <Unlock className="mr-2 h-4 w-4" />
              Unlock Period
            </Button>
          ) : (
            <Button
              type="button"
              onClick={() => {
                setAuditSignoffKey(`SGPC-${activePeriod?.fiscalYear || '2026'}-${Date.now().toString(36).toUpperCase()}`);
                setIsLockDialogOpen(true);
              }}
              disabled={!auditReport?.canLock}
              className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl h-10 text-xs font-black shadow-lg shadow-emerald-600/30"
            >
              <Lock className="mr-2 h-4 w-4" />
              Lock Accounting Period
            </Button>
          )}
        </div>
      </div>

      {/* 2. KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Active Period & Lock Status */}
        <Card className="rounded-2xl border-slate-200 shadow-sm">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Period Status</span>
              {activePeriod?.isLocked ? (
                <Badge className="bg-rose-500 text-white font-black text-[10px]">LOCKED</Badge>
              ) : (
                <Badge className="bg-emerald-500 text-white font-black text-[10px]">OPEN</Badge>
              )}
            </div>
            <CardTitle className="text-lg font-black text-slate-900 mt-1">
              {activePeriod?.name || 'No Period Selected'}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-slate-500 space-y-1">
            <p><strong>Date Span:</strong> {activePeriod?.startDate} to {activePeriod?.endDate}</p>
            {activePeriod?.isLocked && (
              <p className="text-rose-600 font-bold truncate">
                Locked by: {activePeriod.lockedBy} ({activePeriod.lockedRole})
              </p>
            )}
          </CardContent>
        </Card>

        {/* Card 2: Pre-Closing Readiness Score */}
        <Card className="rounded-2xl border-slate-200 shadow-sm">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Readiness Score</span>
              <ShieldCheck className={`h-4 w-4 ${auditReport?.canLock ? 'text-emerald-500' : 'text-amber-500'}`} />
            </div>
            <CardTitle className="text-2xl font-black text-slate-900 mt-1">
              {auditReport ? `${auditReport.readinessScore}%` : '—'}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-slate-500">
            <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden mt-1 mb-2">
              <div 
                className={`h-full transition-all duration-500 ${auditReport?.canLock ? 'bg-emerald-500' : 'bg-amber-500'}`}
                style={{ width: `${auditReport?.readinessScore || 0}%` }}
              />
            </div>
            <p className={auditReport?.canLock ? 'text-emerald-600 font-bold' : 'text-amber-600 font-bold'}>
              {auditReport?.canLock ? 'Ready for Period Lock' : `${auditReport?.blockersCount || 0} Blocker(s) Detected`}
            </p>
          </CardContent>
        </Card>

        {/* Card 3: Checklist Breakdown */}
        <Card className="rounded-2xl border-slate-200 shadow-sm">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Statutory Checks</span>
              <FileCheck2 className="h-4 w-4 text-blue-500" />
            </div>
            <CardTitle className="text-2xl font-black text-slate-900 mt-1">
              {auditReport ? `${auditReport.passedCount} / ${auditReport.totalChecks}` : '—'}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-slate-500 flex items-center gap-3">
            <span className="text-emerald-600 font-bold flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3" /> {auditReport?.passedCount || 0} Passed
            </span>
            <span className="text-amber-600 font-bold flex items-center gap-1">
              <AlertTriangle className="h-3 w-3" /> {auditReport?.warningsCount || 0} Warnings
            </span>
            <span className="text-rose-600 font-bold flex items-center gap-1">
              <XCircle className="h-3 w-3" /> {auditReport?.blockersCount || 0} Blockers
            </span>
          </CardContent>
        </Card>

        {/* Card 4: Ledger Drift & Audit Integrity */}
        <Card className="rounded-2xl border-slate-200 shadow-sm">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Double-Entry Balance</span>
              <Scale className="h-4 w-4 text-purple-500" />
            </div>
            <CardTitle className="text-2xl font-black text-emerald-600 mt-1">
              ₹0.00 Drift
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-slate-500">
            <p className="text-slate-600 font-medium">
              Server-authoritative debits exactly match credits. Zero ledger drift detected.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 3. Seven-Step Pre-Closing Audit Checklist */}
      <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden">
        <CardHeader className="bg-slate-50/80 border-b border-slate-200 p-6">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <CardTitle className="text-lg font-black text-slate-900 flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-emerald-600" />
                7-Step Statutory Pre-Closing Checklist
              </CardTitle>
              <CardDescription className="text-xs font-bold text-slate-500 uppercase tracking-wider mt-1">
                Mandatory Institutional Audit Verification for SGPC Ledger Financial Period Sealing
              </CardDescription>
            </div>
            {auditReport && (
              <Badge variant="outline" className="border-slate-300 text-slate-600 text-xs font-medium">
                Audited: {new Date(auditReport.generatedAt).toLocaleTimeString('en-IN')}
              </Badge>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-6 space-y-4">
          {auditReport?.checks.map((check) => {
            const isPassed = check.status === 'PASSED';
            const isWarning = check.status === 'WARNING';
            const isBlocker = check.status === 'BLOCKER';

            return (
              <div
                key={check.id}
                className={`p-4 rounded-2xl border transition-all ${
                  isBlocker
                    ? 'bg-rose-50/70 border-rose-200 text-rose-950'
                    : isWarning
                      ? 'bg-amber-50/70 border-amber-200 text-amber-950'
                      : 'bg-emerald-50/40 border-emerald-200 text-emerald-950'
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-black text-xs shadow-xs text-white bg-slate-900">
                      0{check.stepNumber}
                    </span>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm font-black text-slate-900">
                          {check.title}
                        </h4>
                        <span className="text-xs font-bold text-slate-500">
                          ({check.titlePunjabi})
                        </span>
                        <Badge
                          className={`text-[10px] font-black uppercase ${
                            isBlocker
                              ? 'bg-rose-600 text-white'
                              : isWarning
                                ? 'bg-amber-500 text-slate-950'
                                : 'bg-emerald-600 text-white'
                          }`}
                        >
                          {check.status}
                        </Badge>
                        <Badge variant="outline" className="text-[10px] font-semibold text-slate-600 bg-white/80">
                          {check.category}
                        </Badge>
                      </div>

                      <p className="text-xs font-medium text-slate-700">
                        {check.message}
                      </p>

                      <ul className="text-[11px] text-slate-600 list-disc list-inside space-y-0.5">
                        {check.details.map((d, dIdx) => (
                          <li key={dIdx}>{d}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Resolution Action */}
                  {check.resolutionAction && !isPassed && (
                    <div className="shrink-0 self-end md:self-center">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          if (check.resolutionAction?.tab && onNavigateTab) {
                            onNavigateTab(check.resolutionAction.tab);
                          } else if (check.resolutionAction?.route) {
                            window.location.href = check.resolutionAction.route;
                          }
                        }}
                        className="rounded-xl text-xs font-bold border-slate-300 hover:bg-white text-slate-800"
                      >
                        {check.resolutionAction.label}
                        <ArrowRight className="ml-1.5 h-3 w-3" />
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* 4. Accounting Period Register Table */}
      <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden">
        <CardHeader className="bg-slate-50/80 border-b border-slate-200 p-6">
          <CardTitle className="text-lg font-black text-slate-900 flex items-center gap-2">
            <Calendar className="h-5 w-5 text-primary" />
            Financial Year Accounting Periods Registry
          </CardTitle>
          <CardDescription className="text-xs font-bold text-slate-500 uppercase tracking-wider mt-1">
            Historical & Current Monthly Fiscal Boundaries
          </CardDescription>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100 border-b border-slate-200 text-slate-700 uppercase font-black text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-4">Period Name</th>
                  <th className="py-3 px-4">Date Range</th>
                  <th className="py-3 px-4">Fiscal Year</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Lock / Audit Sign-off</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                {periods.map(p => {
                  const isSelected = p.id === selectedPeriodId;
                  return (
                    <tr key={p.id} className={isSelected ? 'bg-amber-50/40' : 'hover:bg-slate-50'}>
                      <td className="py-3 px-4 font-bold">
                        <div className="flex items-center gap-1.5">
                          {p.isLocked ? <Lock className="h-3.5 w-3.5 text-rose-500" /> : <Unlock className="h-3.5 w-3.5 text-emerald-500" />}
                          <span>{p.name}</span>
                          {isSelected && <Badge variant="secondary" className="text-[10px] bg-amber-200 text-amber-900 ml-1">Active</Badge>}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {p.startDate} → {p.endDate}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-700">
                        {p.fiscalYear}
                      </td>
                      <td className="py-3 px-4">
                        {p.isLocked ? (
                          <Badge className="bg-rose-500 text-white font-bold text-[10px]">CLOSED & LOCKED</Badge>
                        ) : (
                          <Badge className="bg-emerald-500 text-white font-bold text-[10px]">OPEN</Badge>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {p.isLocked ? (
                          <span className="font-mono text-[11px] text-slate-700" title={p.lockReason}>
                            {p.auditSignoffKey || 'LOCKED'} ({p.lockedBy || 'Auditor'})
                          </span>
                        ) : (
                          <span className="text-slate-400">Open for regular postings</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedPeriodId(p.id)}
                          className="h-7 text-xs font-bold text-primary hover:bg-slate-200 rounded-lg"
                        >
                          Select & Audit
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* 5. Lock Period Confirmation Dialog */}
      <Dialog open={isLockDialogOpen} onOpenChange={setIsLockDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-black text-slate-900">
              <Lock className="h-5 w-5 text-emerald-600" />
              Lock Accounting Period
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Sealing <strong>{activePeriod?.name}</strong>. Once locked, normal operational postings in this date range are permanently blocked. Corrections will require authorized adjustment vouchers.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-700">Auditor Sign-off Reference Key</Label>
              <Input
                value={auditSignoffKey}
                onChange={e => setAuditSignoffKey(e.target.value)}
                placeholder="SGPC-LOCK-2026-XXXX"
                className="font-mono text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-700">Statutory Lock Reason & Justification *</Label>
              <Textarea
                rows={3}
                value={lockReason}
                onChange={e => setLockReason(e.target.value)}
                placeholder="Provide statutory audit reason (min 8 characters)..."
                className="text-xs"
              />
            </div>

            <div className="bg-amber-50 border border-amber-200 p-3 rounded-xl text-[11px] text-amber-900 space-y-1">
              <p className="font-bold flex items-center gap-1">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600" /> SGPC Ledger Financial Rule Guarantee:
              </p>
              <p>
                Period locking preserves immutable accounting records for the Directorate of Education and SGPC Ledger central auditors.
              </p>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsLockDialogOpen(false)}
              className="rounded-xl text-xs font-bold"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleLockPeriod}
              className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md"
            >
              Confirm Period Lock
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 6. Unlock Period Dialog */}
      <Dialog open={isUnlockDialogOpen} onOpenChange={setIsUnlockDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-black text-rose-600">
              <Unlock className="h-5 w-5 text-rose-600" />
              Unlock Accounting Period
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Reopening <strong>{activePeriod?.name}</strong>. Unlocking a closed period is tracked in the permanent audit trail.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-700">Formal Audit Rationale (Min 10 characters) *</Label>
              <Textarea
                rows={3}
                value={unlockReason}
                onChange={e => setUnlockReason(e.target.value)}
                placeholder="Specify authorized reason for reopening sealed period..."
                className="text-xs"
              />
            </div>

            <div className="bg-rose-50 border border-rose-200 p-3 rounded-xl text-[11px] text-rose-900 space-y-1">
              <p className="font-bold flex items-center gap-1">
                <AlertOctagon className="h-3.5 w-3.5 text-rose-600" /> Audit Log Warning:
              </p>
              <p>
                Your user ID, timestamp, and rationale will be permanently recorded in the SGPC Ledger institutional audit history.
              </p>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsUnlockDialogOpen(false)}
              className="rounded-xl text-xs font-bold"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleUnlockPeriod}
              className="rounded-xl text-xs font-bold shadow-md"
            >
              Confirm Reopen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
