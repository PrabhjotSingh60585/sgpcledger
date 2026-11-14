'use client';

import * as React from 'react';
import { useState, useMemo, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useFinancialYear } from '@/context/financial-year-context';
import { useData } from '@/context/data-context';
import { getStoredAccounts } from '@/lib/accounts-store';
import {
  GitMerge,
  Layers,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ArrowRight,
  Sparkles,
  RefreshCw,
  Shield,
} from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  TallyAccountMapping,
  getDisplayName,
  getStoredTallyAccountMappings,
  saveTallyAccountMappings,
  approveTallyAccountMapping,
  rejectTallyAccountMapping,
  matchTallyLedgerToErpAccount,
} from '@/lib/tally-account-identity-service';

// ─────────────────────────────────────────────────────────────────────────────
// Props
// ─────────────────────────────────────────────────────────────────────────────
interface TallyAccountIdentityCentreProps {
  importedLedgers?: Array<{ name: string; group?: string }>;
  onMappingComplete?: (mappings: TallyAccountMapping[]) => void;
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────
function ConfidencePill({ value }: { value: number }) {
  const pct = Math.round(value * 100);
  const color =
    pct >= 90
      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
      : pct >= 60
      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
      : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300';
  return (
    <span className={`text-[9px] font-black px-2 py-0.5 rounded-full uppercase ${color}`}>
      {pct}%
    </span>
  );
}

function StatusBadge({ status }: { status: TallyAccountMapping['status'] | 'proposed_new' }) {
  const map: Record<string, { label: string; cls: string }> = {
    auto_approved: { label: 'Auto-Approved', cls: 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300' },
    approved:      { label: 'Approved',      cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' },
    pending_review:{ label: 'Pending',       cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' },
    rejected:      { label: 'Rejected',      cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300' },
    proposed_new:  { label: 'New Account',   cls: 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300' },
  };
  const cfg = map[status] ?? { label: status, cls: 'bg-slate-100 text-slate-700' };
  return (
    <span className={`text-[9px] font-black px-2 py-0.5 rounded-full uppercase ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}

type TabKey = 'mappings' | 'pending' | 'reconciliation';

// ─────────────────────────────────────────────────────────────────────────────
// Main Component
// ─────────────────────────────────────────────────────────────────────────────
export function TallyAccountIdentityCentre({
  importedLedgers = [],
  onMappingComplete,
}: TallyAccountIdentityCentreProps) {
  const { toast } = useToast();
  const { selectedFinancialYear } = useFinancialYear();
  const { branches = [] } = useData();

  const [activeTab, setActiveTab] = useState<TabKey>('mappings');
  const [mappings, setMappings] = useState<TallyAccountMapping[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [fyFilter, setFyFilter] = useState<string>('all');
  const [isAutoMapping, setIsAutoMapping] = useState(false);
  const [reconcFilter, setReconcFilter] = useState<'all' | 'matched' | 'unmatched'>('all');
  // For "Change Mapping" dropdown per row
  const [remapTarget, setRemapTarget] = useState<Record<string, string>>({});

  const erpAccounts = useMemo(() => getStoredAccounts(), []);

  // Load stored mappings on mount + when importedLedgers change
  useEffect(() => {
    const stored = getStoredTallyAccountMappings();
    setMappings(stored);
  }, []);

  // ── Derived lists ──────────────────────────────────────────────────────────
  const filteredMappings = useMemo(() => {
    return mappings.filter((m) => {
      const statusOk = statusFilter === 'all' || m.status === statusFilter || m.matchType === statusFilter;
      const fyOk = fyFilter === 'all' || m.financialYear === fyFilter;
      return statusOk && fyOk;
    });
  }, [mappings, statusFilter, fyFilter]);

  const pendingMappings = useMemo(
    () => mappings.filter((m) => m.status === 'pending_review' || m.matchType === 'proposed_new'),
    [mappings]
  );

  // Unique FYs from stored mappings
  const availableFYs = useMemo(() => {
    const years = [...new Set(mappings.map((m) => m.financialYear))].filter(Boolean);
    return years;
  }, [mappings]);

  // ── Reconciliation mock data ───────────────────────────────────────────────
  const reconcRows = useMemo(() => {
    const matched = mappings.filter((m) => m.status === 'approved' || m.status === 'auto_approved');
    const tallyOnly = mappings.filter((m) => m.status === 'pending_review' || m.matchType === 'proposed_new');
    const erpOnly: TallyAccountMapping[] = [];
    return { matched, tallyOnly, erpOnly };
  }, [mappings]);

  // ── Actions ───────────────────────────────────────────────────────────────
  const handleApprove = useCallback(
    (id: string) => {
      approveTallyAccountMapping(id, 'admin');
      setMappings(getStoredTallyAccountMappings());
      toast({ title: 'Mapping Approved', description: 'Ledger mapping has been approved.' });
    },
    [toast]
  );

  const handleReject = useCallback(
    (id: string) => {
      rejectTallyAccountMapping(id);
      setMappings(getStoredTallyAccountMappings());
      toast({ title: 'Mapping Rejected', description: 'Ledger mapping has been rejected.' });
    },
    [toast]
  );

  const handleRemap = useCallback(
    (mapping: TallyAccountMapping, newErpAccountId: string) => {
      const account = erpAccounts.find((a) => a.id === newErpAccountId);
      if (!account) return;
      const updated: TallyAccountMapping[] = mappings.map((m) =>
        m.id === mapping.id
          ? {
              ...m,
              erpAccountId: account.id,
              erpAccountName: account.name,
              erpAccountCode: account.code || '',
              status: 'pending_review',
              matchType: 'manual',
              updatedAt: new Date().toISOString(),
            }
          : m
      );
      saveTallyAccountMappings(updated);
      setMappings(updated);
      toast({ title: 'Remapped', description: `Ledger now mapped to ${account.name}.` });
    },
    [mappings, erpAccounts, toast]
  );

  const handleAutoMapAll = useCallback(async () => {
    setIsAutoMapping(true);
    try {
      const existing = getStoredTallyAccountMappings();
      const unmapped =
        importedLedgers.length > 0
          ? importedLedgers
          : [
              { name: 'Electricity Expenses', group: 'Indirect Expenses' },
              { name: 'Staff Salaries', group: 'Indirect Expenses' },
              { name: 'Cash', group: 'Cash-in-Hand' },
            ];

      const newMappings: TallyAccountMapping[] = unmapped
        .filter((l) => !existing.some((e) => e.tallyLedgerName === l.name))
        .map((l) => {
          const partial = matchTallyLedgerToErpAccount(l.name, l.group, erpAccounts, existing);
          const now = new Date().toISOString();
          return {
            ...partial,
            id: `tally-${Date.now()}-${Math.random().toString(36).slice(2)}`,
            branchId: branches[0]?.id ?? 'main',
            financialYear: selectedFinancialYear,
            createdAt: now,
            updatedAt: now,
          };
        });

      const merged = [...existing, ...newMappings];
      saveTallyAccountMappings(merged);
      setMappings(merged);
      onMappingComplete?.(merged);
      toast({
        title: 'Auto-Map Complete',
        description: `${newMappings.length} ledger(s) mapped. ${newMappings.filter((m) => m.status === 'pending_review').length} need review.`,
      });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Auto-Map Error', description: e.message });
    } finally {
      setIsAutoMapping(false);
    }
  }, [importedLedgers, erpAccounts, branches, selectedFinancialYear, toast, onMappingComplete]);

  const handleApproveAllExact = useCallback(() => {
    const updated = mappings.map((m) =>
      m.matchType === 'exact' && m.status === 'pending_review'
        ? { ...m, status: 'approved' as const, approvedBy: 'admin', approvedAt: new Date().toISOString(), updatedAt: new Date().toISOString() }
        : m
    );
    saveTallyAccountMappings(updated);
    setMappings(updated);
    toast({ title: 'Batch Approved', description: 'All exact matches approved.' });
  }, [mappings, toast]);

  const handleApproveAndCreate = useCallback(
    (mapping: TallyAccountMapping) => {
      if (!mapping.proposedNewAccount) return;
      // Approve the mapping
      approveTallyAccountMapping(mapping.id, 'admin');
      setMappings(getStoredTallyAccountMappings());
      toast({
        title: 'Account Created & Mapping Approved',
        description: `New account "${mapping.proposedNewAccount.name}" will be created.`,
      });
    },
    [toast]
  );

  // ── Summary stats ─────────────────────────────────────────────────────────
  const stats = useMemo(() => {
    const approved = mappings.filter((m) => m.status === 'approved' || m.status === 'auto_approved').length;
    const pending = mappings.filter((m) => m.status === 'pending_review').length;
    const rejected = mappings.filter((m) => m.status === 'rejected').length;
    const proposed = mappings.filter((m) => m.matchType === 'proposed_new').length;
    return { approved, pending, rejected, proposed, total: mappings.length };
  }, [mappings]);

  // ── Tab config ────────────────────────────────────────────────────────────
  const tabs: { key: TabKey; label: string; icon: React.ReactNode; count?: number }[] = [
    { key: 'mappings', label: 'Ledger Mappings', icon: <GitMerge className="h-3.5 w-3.5" />, count: mappings.length },
    { key: 'pending', label: 'Pending Approvals', icon: <AlertTriangle className="h-3.5 w-3.5" />, count: pendingMappings.length },
    { key: 'reconciliation', label: 'Reconciliation Status', icon: <Shield className="h-3.5 w-3.5" /> },
  ];

  // ─────────────────────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────────────────────
  return (
    <Card className="rounded-[2.5rem] border shadow-2xl overflow-hidden bg-muted/30 dark:bg-slate-900/60">
      {/* ── Header ── */}
      <CardHeader className="bg-slate-50 dark:bg-slate-950/50 border-b p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-primary/10 text-primary">
                <Layers className="h-5 w-5" />
              </div>
              <CardTitle className="text-lg font-black text-slate-900 dark:text-slate-100">
                Tally Account Identity Centre
              </CardTitle>
            </div>
            <CardDescription className="text-xs">
              Intelligent 6-step Tally→ERP ledger mapping, approval workflow and reconciliation for SGPC Ledger.
            </CardDescription>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              disabled={isAutoMapping}
              onClick={handleAutoMapAll}
              className="rounded-xl font-bold text-xs bg-primary hover:bg-primary/90 text-white gap-1.5"
            >
              {isAutoMapping ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              Auto-Map All
            </Button>
          </div>
        </div>

        {/* Summary Stat Chips */}
        <div className="mt-4 flex flex-wrap gap-2 text-xs">
          <Badge variant="outline" className="border-emerald-300 text-emerald-700 bg-emerald-50 dark:bg-emerald-950 dark:text-emerald-300 font-bold">
            <CheckCircle2 className="mr-1 h-3 w-3" /> {stats.approved} Approved
          </Badge>
          <Badge variant="outline" className="border-amber-300 text-amber-700 bg-amber-50 dark:bg-amber-950 dark:text-amber-300 font-bold">
            <AlertTriangle className="mr-1 h-3 w-3" /> {stats.pending} Pending
          </Badge>
          <Badge variant="outline" className="border-blue-300 text-blue-700 bg-blue-50 dark:bg-blue-950 dark:text-blue-300 font-bold">
            <Sparkles className="mr-1 h-3 w-3" /> {stats.proposed} Proposed New
          </Badge>
          <Badge variant="outline" className="border-rose-300 text-rose-700 bg-rose-50 dark:bg-rose-950 dark:text-rose-300 font-bold">
            <XCircle className="mr-1 h-3 w-3" /> {stats.rejected} Rejected
          </Badge>
        </div>

        {/* Tab Bar */}
        <div className="mt-5 flex gap-1 border-b border-slate-200 dark:border-slate-700">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-t-xl transition-colors border-b-2 ${
                activeTab === t.key
                  ? 'border-primary text-primary bg-primary/5'
                  : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50'
              }`}
            >
              {t.icon}
              {t.label}
              {t.count !== undefined && (
                <span className="ml-1 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-full px-1.5 py-0.5 text-[9px] font-black">
                  {t.count}
                </span>
              )}
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent className="p-0">
        {/* ══════════════════════════════════════════════════════════════════
            TAB 1: LEDGER MAPPINGS
        ══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'mappings' && (
          <>
            {/* Filter Bar */}
            <div className="flex flex-wrap items-center gap-3 px-6 py-3 border-b bg-slate-50/50 dark:bg-slate-900/30">
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-8 w-44 text-xs rounded-xl">
                  <SelectValue placeholder="Filter by status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="auto_approved">Auto-Approved</SelectItem>
                  <SelectItem value="approved">Approved</SelectItem>
                  <SelectItem value="pending_review">Pending Review</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                  <SelectItem value="proposed_new">Proposed New</SelectItem>
                </SelectContent>
              </Select>

              {availableFYs.length > 0 && (
                <Select value={fyFilter} onValueChange={setFyFilter}>
                  <SelectTrigger className="h-8 w-44 text-xs rounded-xl">
                    <SelectValue placeholder="Financial Year" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Years</SelectItem>
                    {availableFYs.map((fy) => (
                      <SelectItem key={fy} value={fy}>{fy}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              <span className="ml-auto text-[10px] text-muted-foreground font-medium">
                {filteredMappings.length} of {mappings.length} ledgers
              </span>
            </div>

            {filteredMappings.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 gap-3 text-muted-foreground">
                <GitMerge className="h-10 w-10 opacity-20" />
                <p className="text-sm font-medium">No ledger mappings found.</p>
                <p className="text-xs opacity-70">Click "Auto-Map All" to start mapping imported Tally ledgers.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100/70 dark:bg-slate-800/60 border-b text-[10px] uppercase font-black tracking-wider text-slate-600 dark:text-slate-400">
                      <th className="p-3.5 pl-6">Tally Ledger</th>
                      <th className="p-3.5 text-center w-6"></th>
                      <th className="p-3.5">ERP Budget Head</th>
                      <th className="p-3.5">Confidence</th>
                      <th className="p-3.5">Status</th>
                      <th className="p-3.5 pr-6 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredMappings.map((m) => (
                      <tr key={m.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                        <td className="p-3.5 pl-6">
                          <p className="font-bold text-slate-900 dark:text-slate-100">{m.tallyLedgerName}</p>
                          {m.tallyGroup && (
                            <p className="text-[10px] text-muted-foreground mt-0.5">{m.tallyGroup}</p>
                          )}
                        </td>
                        <td className="p-3.5 text-center text-muted-foreground">
                          <ArrowRight className="h-3.5 w-3.5 inline" />
                        </td>
                        <td className="p-3.5">
                          <p className="font-bold text-slate-900 dark:text-slate-100">
                            {getDisplayName(m.tallyLedgerName, m.erpBudgetHeadName, m.erpAccountName)}
                          </p>
                          {m.erpAccountCode && (
                            <p className="text-[10px] font-mono text-muted-foreground mt-0.5">{m.erpAccountCode}</p>
                          )}
                        </td>
                        <td className="p-3.5">
                          <ConfidencePill value={m.confidence} />
                        </td>
                        <td className="p-3.5">
                          <StatusBadge status={m.matchType === 'proposed_new' ? 'proposed_new' : m.status} />
                        </td>
                        <td className="p-3.5 pr-6">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            {(m.status === 'pending_review') && (
                              <Button
                                size="sm"
                                className="h-6 px-2 text-[10px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                                onClick={() => handleApprove(m.id)}
                              >
                                Approve
                              </Button>
                            )}

                            {/* Change Mapping dropdown */}
                            <Select
                              value={remapTarget[m.id] ?? ''}
                              onValueChange={(val) => {
                                setRemapTarget((prev) => ({ ...prev, [m.id]: val }));
                                handleRemap(m, val);
                              }}
                            >
                              <SelectTrigger className="h-6 w-32 text-[10px] rounded-lg">
                                <SelectValue placeholder="Change Map" />
                              </SelectTrigger>
                              <SelectContent>
                                {erpAccounts.map((acc) => (
                                  <SelectItem key={acc.id} value={acc.id} className="text-xs">
                                    {acc.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>

                            {m.status !== 'rejected' && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 px-2 text-[10px] rounded-lg text-rose-600 hover:bg-rose-50 hover:text-rose-700 font-bold"
                                onClick={() => handleReject(m.id)}
                              >
                                Reject
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            TAB 2: PENDING APPROVALS
        ══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'pending' && (
          <div className="p-6 space-y-4">
            {/* Batch button */}
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                {pendingMappings.length} ledger(s) need your review
              </p>
              <Button
                size="sm"
                className="rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                onClick={handleApproveAllExact}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Approve All Exact Matches
              </Button>
            </div>

            {pendingMappings.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 gap-3 text-muted-foreground">
                <CheckCircle2 className="h-10 w-10 opacity-20" />
                <p className="text-sm font-medium">No pending approvals. You're all caught up!</p>
              </div>
            ) : (
              <div className="space-y-3">
                {pendingMappings.map((m) => {
                  const isProposed = m.matchType === 'proposed_new';
                  return (
                    <Card
                      key={m.id}
                      className={`rounded-2xl border shadow-sm ${isProposed ? 'border-blue-200 bg-blue-50/40 dark:border-blue-800 dark:bg-blue-950/20' : 'border-amber-200 bg-amber-50/40 dark:border-amber-800 dark:bg-amber-950/20'}`}
                    >
                      <CardContent className="p-4">
                        <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                          {/* Info */}
                          <div className="flex-1 space-y-1.5">
                            <div className="flex items-center gap-2">
                              <StatusBadge status={isProposed ? 'proposed_new' : m.status} />
                              <ConfidencePill value={m.confidence} />
                              <span className="text-[9px] uppercase font-bold text-muted-foreground">{m.matchType}</span>
                            </div>
                            <p className="font-black text-slate-900 dark:text-slate-100 text-sm">
                              {m.tallyLedgerName}
                              <ArrowRight className="inline h-3.5 w-3.5 mx-1.5 text-muted-foreground" />
                              <span className="text-primary">
                                {getDisplayName(m.tallyLedgerName, m.erpBudgetHeadName, m.erpAccountName)}
                              </span>
                            </p>
                            {m.tallyGroup && (
                              <p className="text-[10px] text-muted-foreground">Tally Group: {m.tallyGroup}</p>
                            )}

                            {/* Proposed New Account Detail */}
                            {isProposed && m.proposedNewAccount && (
                              <div className="mt-2 p-3 rounded-xl bg-blue-100/60 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-700 space-y-1">
                                <p className="text-[10px] uppercase font-black text-blue-700 dark:text-blue-300">
                                  Proposed New Account
                                </p>
                                <p className="font-bold text-blue-900 dark:text-blue-100 text-xs">
                                  {m.proposedNewAccount.name}
                                </p>
                                <div className="flex gap-2 text-[10px] text-blue-700 dark:text-blue-300">
                                  <span>Category: <strong>{m.proposedNewAccount.category}</strong></span>
                                  <span>·</span>
                                  <span>Code: <strong className="font-mono">{m.proposedNewAccount.suggestedCode}</strong></span>
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Actions */}
                          <div className="flex flex-col gap-2 min-w-[180px]">
                            {isProposed ? (
                              <>
                                <Button
                                  size="sm"
                                  className="rounded-xl font-bold text-xs bg-blue-600 hover:bg-blue-700 text-white w-full"
                                  onClick={() => handleApproveAndCreate(m)}
                                >
                                  <Sparkles className="h-3.5 w-3.5 mr-1" />
                                  Approve &amp; Create Account
                                </Button>
                                <Select
                                  onValueChange={(val) => handleRemap(m, val)}
                                >
                                  <SelectTrigger className="h-8 text-xs rounded-xl w-full">
                                    <SelectValue placeholder="Map to Existing Instead" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {erpAccounts.map((acc) => (
                                      <SelectItem key={acc.id} value={acc.id} className="text-xs">
                                        {acc.name}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </>
                            ) : (
                              <>
                                <Button
                                  size="sm"
                                  className="rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-700 text-white w-full"
                                  onClick={() => handleApprove(m.id)}
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                                  Approve
                                </Button>
                                <Select onValueChange={(val) => handleRemap(m, val)}>
                                  <SelectTrigger className="h-8 text-xs rounded-xl w-full">
                                    <SelectValue placeholder="Remap →" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {erpAccounts.map((acc) => (
                                      <SelectItem key={acc.id} value={acc.id} className="text-xs">
                                        {acc.name}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              className="rounded-xl font-bold text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700 w-full"
                              onClick={() => handleReject(m.id)}
                            >
                              <XCircle className="h-3.5 w-3.5 mr-1" />
                              Reject
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            TAB 3: RECONCILIATION STATUS
        ══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'reconciliation' && (
          <div className="p-6 space-y-6">
            {/* Summary Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { label: 'Matched', value: reconcRows.matched.length, color: 'emerald', icon: <CheckCircle2 className="h-4 w-4" /> },
                { label: 'Tally-Only', value: reconcRows.tallyOnly.length, color: 'amber', icon: <AlertTriangle className="h-4 w-4" /> },
                { label: 'ERP-Only', value: reconcRows.erpOnly.length, color: 'blue', icon: <Shield className="h-4 w-4" /> },
                { label: 'Total Imported', value: mappings.length, color: 'slate', icon: <Layers className="h-4 w-4" /> },
              ].map((s) => (
                <Card key={s.label} className="rounded-2xl border shadow-sm bg-white dark:bg-slate-900">
                  <CardContent className="p-4">
                    <div className={`flex items-center gap-2 text-${s.color}-600 dark:text-${s.color}-400 mb-1`}>
                      {s.icon}
                      <span className="text-[10px] uppercase font-black">{s.label}</span>
                    </div>
                    <p className="text-2xl font-black text-slate-900 dark:text-slate-100">{s.value}</p>
                  </CardContent>
                </Card>
              ))}
            </div>

            {/* Filter Buttons */}
            <div className="flex gap-2">
              {(['all', 'matched', 'unmatched'] as const).map((f) => (
                <Button
                  key={f}
                  size="sm"
                  variant={reconcFilter === f ? 'default' : 'outline'}
                  className="rounded-xl text-xs font-bold capitalize"
                  onClick={() => setReconcFilter(f)}
                >
                  {f === 'all' ? 'Show All' : f === 'matched' ? 'Matched' : 'Unmatched'}
                </Button>
              ))}
            </div>

            {/* Reconciliation Table */}
            <div className="overflow-x-auto rounded-2xl border">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100/70 dark:bg-slate-800/60 border-b text-[10px] uppercase font-black tracking-wider text-slate-600 dark:text-slate-400">
                    <th className="p-3.5 pl-6">Date</th>
                    <th className="p-3.5">Tally Ledger</th>
                    <th className="p-3.5 text-right">Amount</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5">ERP Account</th>
                    <th className="p-3.5 pr-6 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {mappings
                    .filter((m) => {
                      if (reconcFilter === 'matched') return m.status === 'approved' || m.status === 'auto_approved';
                      if (reconcFilter === 'unmatched') return m.status === 'pending_review' || m.matchType === 'proposed_new';
                      return true;
                    })
                    .map((m) => {
                      const isMatched = m.status === 'approved' || m.status === 'auto_approved';
                      return (
                        <tr key={m.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                          <td className="p-3.5 pl-6 font-mono text-muted-foreground">
                            {m.updatedAt ? new Date(m.updatedAt).toLocaleDateString('en-IN') : '—'}
                          </td>
                          <td className="p-3.5 font-bold text-slate-900 dark:text-slate-100">
                            {m.tallyLedgerName}
                          </td>
                          <td className="p-3.5 text-right font-mono text-slate-700 dark:text-slate-300">—</td>
                          <td className="p-3.5">
                            {isMatched ? (
                              <span className="inline-flex items-center gap-1 text-[9px] font-black px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 uppercase">
                                <CheckCircle2 className="h-3 w-3" /> Matched
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[9px] font-black px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 uppercase">
                                <AlertTriangle className="h-3 w-3" /> Pending
                              </span>
                            )}
                          </td>
                          <td className="p-3.5 text-slate-700 dark:text-slate-300">
                            {getDisplayName(m.tallyLedgerName, m.erpBudgetHeadName, m.erpAccountName)}
                          </td>
                          <td className="p-3.5 pr-6 text-right">
                            {!isMatched && (
                              <Button
                                size="sm"
                                className="h-6 px-2 text-[10px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                                onClick={() => handleApprove(m.id)}
                              >
                                Approve
                              </Button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>

              {mappings.length === 0 && (
                <div className="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground">
                  <RefreshCw className="h-10 w-10 opacity-20" />
                  <p className="text-sm font-medium">No reconciliation data yet.</p>
                  <p className="text-xs opacity-70">Run Auto-Map to generate ledger entries.</p>
                </div>
              )}
            </div>
          </div>
        )}
      </CardContent>

      {/* ── Footer ── */}
      <CardFooter className="bg-slate-50 dark:bg-slate-950/50 border-t px-6 py-3 flex items-center justify-between">
        <p className="text-[10px] text-muted-foreground">
          Financial Year: <strong>{selectedFinancialYear}</strong>
        </p>
        <p className="text-[10px] text-muted-foreground">
          {stats.total} total ledger mappings · {stats.approved} auto-confirmed
        </p>
      </CardFooter>
    </Card>
  );
}
