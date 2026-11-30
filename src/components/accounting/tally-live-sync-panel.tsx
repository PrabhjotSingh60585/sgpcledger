'use client';

import * as React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  RefreshCw,
  Server,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Download,
  Upload,
  Lock,
  History,
  GitCompare,
  Play,
  Square,
} from 'lucide-react';
import {
  appendTallyHistory,
  detectTallyCompanyMismatch,
  findBranchCompanyMatch,
  getLoadedTallyCompanies,
  loadTallyConflicts,
  loadTallyHistory,
  loadTallyLiveConfig,
  loadTallyQueue,
  pingLocalTally,
  pushVoucherWithReadback,
  saveTallyConflicts,
  saveTallyLiveConfig,
  saveTallyQueue,
  validateVoucherForTallyPush,
  type TallyConflictRecord,
  type TallyLiveConfig,
  type TallySyncHistoryEntry,
  type TallySyncQueueItem,
} from '@/lib/accounting/tally-live-sync-4';
import { useData } from '@/context/data-context';
import { useFinancialYear } from '@/context/financial-year-context';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/context/language-context';
import { useDesktopCommandHandlers } from '@/lib/desktop-command-engine';

interface TallyLiveSyncPanelProps {
  mastersCount: number;
  approvedMappingsCount: number;
  onSyncMastersXml?: (xmlText: string) => void;
  onSyncVouchersXml?: (xmlText: string) => void;
}

export function TallyLiveSyncPanel({
  mastersCount,
  approvedMappingsCount,
  onSyncMastersXml,
  onSyncVouchersXml,
}: TallyLiveSyncPanelProps) {
  const { toast } = useToast();
  const { isPunjabi } = useLanguage();
  const bilingual = (english: string, punjabi: string) => isPunjabi ? punjabi : english;
  const { currentBranchId, currentUserProfile, expenses = [], bankDetails = [] } = useData();
  const { selectedFinancialYear } = useFinancialYear();

  const branchId = currentBranchId || 'DEFAULT';
  const branchName = String(
    (currentUserProfile as any)?.branchName
      || (currentUserProfile as any)?.schoolName
      || (currentUserProfile as any)?.displayName
      || branchId
  ).trim();
  const financialYear = selectedFinancialYear || '2026-2027';

  const [config, setConfig] = useState<TallyLiveConfig>(() => loadTallyLiveConfig(branchId, financialYear));
  const [queue, setQueue] = useState<TallySyncQueueItem[]>(() => loadTallyQueue(branchId));
  const [conflicts, setConflicts] = useState<TallyConflictRecord[]>(() => loadTallyConflicts(branchId));
  const [history, setHistory] = useState<TallySyncHistoryEntry[]>(() => loadTallyHistory(branchId));

  const [tallyOnline, setTallyOnline] = useState<boolean>(false);
  const [loadedCompanies, setLoadedCompanies] = useState<string[]>([]);
  const [isTesting, setIsTesting] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [actualBankBalanceInput, setActualBankBalanceInput] = useState<number>(0);

  useDesktopCommandHandlers(
    {
      refresh: () => void handleTestAndDiscover(),
      op6: () => void handlePullVouchers(),
      new: () => void handlePullMasters(),
    },
    [branchId, config.host, config.port, config.boundCompanyName, mastersCount]
  );

  useEffect(() => {
    setConfig(loadTallyLiveConfig(branchId, financialYear));
    setQueue(loadTallyQueue(branchId));
    setConflicts(loadTallyConflicts(branchId));
    setHistory(loadTallyHistory(branchId));
  }, [branchId, financialYear]);

  const companyCheck = useMemo(
    () => detectTallyCompanyMismatch(config.boundCompanyName, loadedCompanies),
    [config.boundCompanyName, loadedCompanies]
  );

  const tallyBankBookEstimated = useMemo(() => {
    return (bankDetails || []).reduce((s: number, b: any) => s + Number(b.openingBalance || b.balance || 0), 0);
  }, [bankDetails]);

  const saveConfig = (next: TallyLiveConfig) => {
    setConfig(next);
    saveTallyLiveConfig(next);
  };

  // Pull actions should be self-starting: the first click discovers the company
  // and binds it to this branch. A blank binding must not produce a confusing
  // verification toast before the local Tally company list has been queried.
  const ensureCompanyBinding = async (): Promise<string | null> => {
    let companies = loadedCompanies;
    if (companies.length === 0) {
      const result = await getLoadedTallyCompanies(config.host, config.port);
      companies = result.companies || [];
      setLoadedCompanies(companies);
      if (companies.length === 0) {
        toast({
          variant: 'destructive',
          title: bilingual('Tally Company Not Found', '\u0a1f\u0a48\u0a32\u0a40 \u0a15\u0a70\u0a2a\u0a28\u0a40 \u0a28\u0a39\u0a40\u0a02 \u0a2e\u0a3f\u0a32\u0a40'),
          description: result.error || bilingual('Open TallyPrime and load the authorized company, then try again.', '\u0a1f\u0a48\u0a32\u0a40\u0a2a\u0a4d\u0a30\u0a3e\u0a07\u0a2e \u0a16\u0a4b\u0a32\u0a4d\u0a39\u0a4b \u0a05\u0a24\u0a47 \u0a05\u0a27\u0a3f\u0a15\u0a3e\u0a30\u0a24 \u0a15\u0a70\u0a2a\u0a28\u0a40 \u0a32\u0a4b\u0a21 \u0a15\u0a30\u0a4b'),
        });
        return null;
      }
    }

    const branchMatch = findBranchCompanyMatch(branchName, companies);
    const boundName = config.boundCompanyName.trim();
    const selectedCompany = branchMatch?.companyName;
    if (!selectedCompany) {
      toast({
        variant: 'destructive',
        title: bilingual('Branch Company Match Required', '\u0a38\u0a3e\u0a16\u0a3e \u0a15\u0a70\u0a2a\u0a28\u0a40 \u0a26\u0a3e \u0a2e\u0a48\u0a1a \u0a32\u0a3c\u0a3e\u0a2e\u0a3f\u0a32 \u0a39\u0a4b\u0a23\u0a3e \u0a1a\u0a3e\u0a39\u0a40\u0a26\u0a3e \u0a39\u0a48'),
        description: `Only a Tally company matching branch "${branchName}" by at least 70% can be added. Loaded companies: ${companies.join(', ') || 'none'}.`,
      });
      return null;
    }
    if (selectedCompany !== boundName) {
      saveConfig({ ...config, boundCompanyName: selectedCompany });
    }
    const effectiveBoundName = selectedCompany;
    const check = detectTallyCompanyMismatch(effectiveBoundName, companies);
    if (check.mismatch) {
      toast({ variant: 'destructive', title: bilingual('Company Verification Required', '\u0a15\u0a70\u0a2a\u0a28\u0a40 \u0a26\u0a40 \u0a2a\u0a41\u0a38\u0a3c\u0a1f\u0a40 \u0a32\u0a4b\u0a5c\u0a40\u0a02\u0a26\u0a40 \u0a39\u0a48'), description: check.reason });
      return null;
    }
    return effectiveBoundName;
  };

  const handleTestAndDiscover = async () => {
    setIsTesting(true);
    try {
      const pingRes = await pingLocalTally(config.host, config.port);
      setTallyOnline(Boolean(pingRes?.connected));
      if (!pingRes?.connected) {
        toast({
          variant: 'destructive',
          title: 'Tally Not Reachable',
          description: pingRes?.error || `Open TallyPrime and enable XML/HTTP Server on ${config.host}:${config.port}.`,
        });
        return;
      }

      const compRes = await getLoadedTallyCompanies(config.host, config.port);
      const companies = compRes.companies || [];
      setLoadedCompanies(companies);

      if (!config.boundCompanyName && companies[0]) {
        saveConfig({ ...config, boundCompanyName: companies[0] });
      }

      toast({
        title: bilingual('TallyPrime Connected', '\u0a1f\u0a48\u0a32\u0a40\u0a2a\u0a4d\u0a30\u0a3e\u0a07\u0a2e \u0a28\u0a3e\u0a32 \u0a1c\u0a41\u0a5c\u0a3f\u0a06'),
        description: companies.length
          ? `Detected ${companies.length} loaded company: ${companies.join(', ')}`
          : `Connected on ${config.host}:${config.port}`,
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handlePullMasters = async () => {
    const api = (window as any).electronAPI;
    if (!api?.tallyFetchMasters) {
      toast({ variant: 'destructive', title: 'Desktop Required', description: 'Direct local HTTP/XML Tally pull runs in SGPC Ledger Desktop.' });
      return;
    }
    const boundCompanyName = await ensureCompanyBinding();
    if (!boundCompanyName) return;

    setIsSyncing(true);
    try {
      const res = await api.tallyFetchMasters({
        host: config.host,
        port: config.port,
        companyName: boundCompanyName,
      });
      if (!res?.success) {
        const nextHist = appendTallyHistory(branchId, {
          id: `SYN-${Date.now()}`,
          timestamp: new Date().toISOString(),
          direction: 'pull_masters',
          companyName: config.boundCompanyName,
          recordsProcessed: 0,
          duplicatesSkipped: 0,
          status: 'error',
          message: res?.error || 'Failed to pull masters',
        });
        setHistory(nextHist);
        toast({ variant: 'destructive', title: 'Master Pull Failed', description: res?.error });
        return;
      }
      onSyncMastersXml?.(res.xml || '');
      const nextHist = appendTallyHistory(branchId, {
        id: `SYN-${Date.now()}`,
        timestamp: new Date().toISOString(),
        direction: 'pull_masters',
        companyName: config.boundCompanyName,
        recordsProcessed: mastersCount || 1,
        duplicatesSkipped: 0,
        status: 'success',
        message: `Imported masters XML (${Math.round((res.xml || '').length / 1024)} KB) before transactions.`,
      });
      setHistory(nextHist);
      toast({ title: 'Tally Masters Synchronized', description: 'Masters pulled cleanly without creating unauthorized ERP ledgers.' });
    } finally {
      setIsSyncing(false);
    }
  };

  const handlePullVouchers = async () => {
    if (mastersCount === 0) {
      toast({
        variant: 'destructive',
        title: 'Import Masters First',
        description: 'Tally Live Sync enforces Master-First order: pull and verify masters before pulling vouchers.',
      });
      return;
    }
    const api = (window as any).electronAPI;
    if (!api?.tallyFetchVouchers) return;
    const boundCompanyName = await ensureCompanyBinding();
    if (!boundCompanyName) return;
    setIsSyncing(true);
    try {
      const res = await api.tallyFetchVouchers({
        host: config.host,
        port: config.port,
        companyName: boundCompanyName,
      });
      if (!res?.success) {
        toast({ variant: 'destructive', title: 'Voucher Pull Failed', description: res?.error });
        return;
      }
      onSyncVouchersXml?.(res.xml || '');
      const nextHist = appendTallyHistory(branchId, {
        id: `SYN-${Date.now()}`,
        timestamp: new Date().toISOString(),
        direction: 'pull_vouchers',
        companyName: config.boundCompanyName,
        recordsProcessed: 1,
        duplicatesSkipped: 0,
        status: 'success',
        message: `Incremental Day Book XML pulled (${Math.round((res.xml || '').length / 1024)} KB).`,
      });
      setHistory(nextHist);
      toast({ title: 'Vouchers Synchronized', description: 'Vouchers pulled for reconciliation review.' });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleStageEligibleExpenseForPush = () => {
    const approvedExpenses = (expenses || []).filter((ex: any) =>
      ['approved', 'finalized', 'posted', 'paid'].includes(String(ex.status || '').toLowerCase())
    );
    if (approvedExpenses.length === 0) {
      toast({ title: 'No Approved Expenses Ready', description: 'Only verified/approved transactions may be queued for Tally push.' });
      return;
    }
    const sample = approvedExpenses[0] as any;
    const existingHashes = new Set(queue.filter((q) => q.status === 'synced').map((q) => q.contentHash));
    const check = validateVoucherForTallyPush({
      config: { ...config, readOnlyMode: false }, // validation checks structure/balance/period/dedup
      voucherType: 'Payment',
      voucherNumber: String(sample.voucherNumber || sample.id).slice(0, 24),
      date: String(sample.date || new Date().toISOString()).slice(0, 10),
      isApproved: true,
      lines: [
        { tallyLedgerName: sample.category || 'Institutional Expense', amount: Number(sample.amount || 0), direction: 'Dr' },
        { tallyLedgerName: sample.paymentMode === 'Bank' ? 'Bank Account' : 'Cash', amount: Number(sample.amount || 0), direction: 'Cr' },
      ],
      existingSyncedHashes: existingHashes,
    });
    if (!check.allowed || !check.contentHash) {
      toast({ variant: 'destructive', title: 'Push Validation Blocked', description: check.reason });
      return;
    }
    const newItem: TallySyncQueueItem = {
      id: `TQ-${Date.now()}`,
      branchId,
      financialYear,
      voucherType: 'Payment',
      voucherNumber: String(sample.voucherNumber || sample.id).slice(0, 24),
      date: String(sample.date || new Date().toISOString()).slice(0, 10),
      narration: sample.description || sample.title || 'Approved ERP Payment',
      contentHash: check.contentHash,
      status: 'queued',
      retryCount: 0,
      createdAt: new Date().toISOString(),
      lines: [
        { tallyLedgerName: sample.category || 'Institutional Expense', amount: Number(sample.amount || 0), direction: 'Dr' },
        { tallyLedgerName: sample.paymentMode === 'Bank' ? 'Bank Account' : 'Cash', amount: Number(sample.amount || 0), direction: 'Cr' },
      ],
    };
    const nextQueue = [newItem, ...queue];
    setQueue(nextQueue);
    saveTallyQueue(branchId, nextQueue);
    toast({ title: 'Voucher Queued', description: `${newItem.voucherNumber} (${newItem.contentHash}) queued.` });
  };

  const handleFlushQueueToTally = async () => {
    if (config.readOnlyMode) {
      toast({
        variant: 'destructive',
        title: 'Read-Only Mode Active',
        description: 'Tally Live Sync starts in Read-Only Test Mode. Complete reconciliation and record authorized sign-off first.',
      });
      return;
    }
    const boundCompanyName = await ensureCompanyBinding();
    if (!boundCompanyName) return;

    setIsSyncing(true);
    try {
      const updated = [...queue];
      for (let i = 0; i < updated.length; i++) {
        if (updated[i].status !== 'queued' && updated[i].status !== 'failed') continue;
        const result = await pushVoucherWithReadback({ config: { ...config, boundCompanyName }, item: updated[i] });
        updated[i] = {
          ...updated[i],
          status: result.status,
          syncedAt: result.status === 'synced' ? new Date().toISOString() : undefined,
          lastError: result.status === 'failed' || result.status === 'queued' ? result.message : undefined,
          retryCount: updated[i].retryCount + 1,
        };
      }
      setQueue(updated);
      saveTallyQueue(branchId, updated);
      toast({ title: 'Queue Processed', description: 'Processed queued vouchers with idempotent read-back checks.' });
    } finally {
      setIsSyncing(false);
    }
  };

  // Optional background sync timer
  useEffect(() => {
    if (!config.autoSyncEnabled) return;
    const ms = Math.max(30, Number(config.syncIntervalSeconds) || 60) * 1000;
    const id = setInterval(() => {
      if (tallyOnline && !companyCheck.mismatch && !isSyncing) {
        handlePullVouchers();
      }
    }, ms);
    return () => clearInterval(id);
  });

  return (
    <div className="space-y-4 text-xs">
      {/* Connection & Safety Banner */}
      <Card className="border-2 border-[#102D50]/20">
        <CardHeader className="pb-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-black flex items-center gap-2 text-[#102D50]">
                <Server className="h-4 w-4 text-[#D4A843]" />
                Native Tally Live Sync 4.0 (Local HTTP/XML · 127.0.0.1:9000)
              </CardTitle>
              <CardDescription className="text-xs">
                Direct local connection to TallyPrime without paid APIs or third-party connectors. Masters import strictly precedes transactions.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Badge className={tallyOnline ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-slate-950'}>
                {tallyOnline ? 'Tally Connected' : 'Tally Standby'}
              </Badge>
              <Badge variant="outline" className="font-mono text-[10px]">
                Lease: {config.leaseDeviceId}
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <Label className="text-[11px] font-bold">Tally Host</Label>
              <Input
                value={config.host}
                onChange={(e) => saveConfig({ ...config, host: e.target.value })}
                className="h-8 text-xs font-mono mt-1"
              />
            </div>
            <div>
              <Label className="text-[11px] font-bold">Port (Default 9000)</Label>
              <Input
                type="number"
                value={config.port}
                onChange={(e) => saveConfig({ ...config, port: Number(e.target.value) || 9000 })}
                className="h-8 text-xs font-mono mt-1"
              />
            </div>
            <div className="sm:col-span-2">
              <Label className="text-[11px] font-bold">{bilingual('Bound Tally Company Name', '\u0a1f\u0a48\u0a32\u0a40 \u0a15\u0a70\u0a2a\u0a28\u0a40 \u0a26\u0a3e \u0a28\u0a3e\u0a2e')}</Label>
              <Input
                value={config.boundCompanyName}
                onChange={(e) => saveConfig({ ...config, boundCompanyName: e.target.value })}
                placeholder="Click Detect & Verify to fetch loaded company..."
                className="h-8 text-xs mt-1"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-slate-50 p-3">
            <div className="flex items-center gap-4 flex-wrap">
              <div className="flex items-center gap-2">
                <Switch
                  checked={config.readOnlyMode}
                  onCheckedChange={(v) => {
                    if (!v && approvedMappingsCount === 0) {
                      toast({
                        variant: 'destructive',
                        title: 'Sign-off Blocked',
                        description: 'Verify historical account mappings before disabling Read-Only Test Mode.',
                      });
                      return;
                    }
                    saveConfig({
                      ...config,
                      readOnlyMode: v,
                      productionPushSignOffBy: v ? undefined : currentUserProfile?.displayName || 'Authorized Officer',
                      productionPushSignedOffAt: v ? undefined : new Date().toISOString(),
                    });
                  }}
                />
                <span className="font-bold">
                  {config.readOnlyMode ? 'Read-Only Safe Mode (Recommended Initially)' : 'Production Push Enabled'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <Switch
                  checked={config.autoSyncEnabled}
                  onCheckedChange={(v) => saveConfig({ ...config, autoSyncEnabled: v })}
                />
                <span className="font-semibold flex items-center gap-1">
                  {config.autoSyncEnabled ? <Play className="h-3 w-3 text-emerald-600" /> : <Square className="h-3 w-3 text-slate-400" />}
                  Background Pull ({config.syncIntervalSeconds}s)
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" onClick={handleTestAndDiscover} disabled={isTesting} className="h-8 text-xs gap-1.5">
                <RefreshCw className={`h-3.5 w-3.5 ${isTesting ? 'animate-spin' : ''}`} />
                {bilingual('Detect & Verify Company', '\u0a15\u0a70\u0a2a\u0a28\u0a40 \u0a32\u0a2d\u0a4b \u0a05\u0a24\u0a47 \u0a2a\u0a41\u0a38\u0a3c\u0a1f\u0a40 \u0a15\u0a30\u0a4b')}
              </Button>
              <Button type="button" size="sm" onClick={handlePullMasters} disabled={isSyncing} className="h-8 text-xs bg-[#102D50] text-white gap-1.5">
                <Download className="h-3.5 w-3.5" />
                {bilingual('1. Pull Masters', '੧. ਮਾਸਟਰ ਲਿਆਓ')}
              </Button>
              <Button type="button" size="sm" onClick={handlePullVouchers} disabled={isSyncing} className="h-8 text-xs bg-indigo-700 text-white gap-1.5">
                <Download className="h-3.5 w-3.5" />
                {bilingual('2. Pull Vouchers', '੨. ਵਾਊਚਰ ਲਿਆਓ')}
              </Button>
            </div>
          </div>

          {loadedCompanies.length > 0 && companyCheck.mismatch && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-rose-800 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{companyCheck.reason}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Tally Book Balance vs Actual Bank Balance Distinction */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-black flex items-center gap-2">
            <GitCompare className="h-4 w-4 text-[#102D50]" />
            Tally Bank Book vs Actual Bank-Reported Balance
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div className="rounded-lg border p-3 bg-slate-50">
            <div className="text-[10px] uppercase text-slate-500 font-bold">Tally / Ledger Book Balance</div>
            <div className="text-lg font-black font-mono text-[#102D50]">
              ₹{tallyBankBookEstimated.toLocaleString('en-IN')}
            </div>
          </div>
          <div>
            <Label className="text-[11px] font-bold">Actual Bank-Reported Statement Balance (₹)</Label>
            <Input
              type="number"
              value={actualBankBalanceInput}
              onChange={(e) => setActualBankBalanceInput(Number(e.target.value) || 0)}
              className="h-9 font-mono mt-1"
            />
          </div>
          <div className="rounded-lg border p-3 bg-amber-50 border-amber-200">
            <div className="text-[10px] uppercase text-amber-800 font-bold">Unreconciled Bank Difference</div>
            <div className="text-lg font-black font-mono text-amber-900">
              ₹{(tallyBankBookEstimated - actualBankBalanceInput).toLocaleString('en-IN')}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Persistent Voucher Push Queue & Conflict Centre */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm font-black flex items-center gap-1.5">
                <Upload className="h-4 w-4 text-[#102D50]" /> Persistent Voucher Push Queue ({queue.length})
              </CardTitle>
              <CardDescription className="text-[11px]">
                Idempotent posting with timeout read-back verification.
              </CardDescription>
            </div>
            <div className="flex gap-1.5">
              <Button type="button" size="sm" variant="outline" onClick={handleStageEligibleExpenseForPush} className="h-7 text-[11px]">
                Queue Approved
              </Button>
              <Button type="button" size="sm" onClick={handleFlushQueueToTally} disabled={isSyncing} className="h-7 text-[11px] bg-emerald-600 text-white">
                Push Verified
              </Button>
            </div>
          </CardHeader>
          <CardContent className="max-h-56 overflow-y-auto">
            {queue.length === 0 ? (
              <p className="text-slate-500 py-4 text-center">No pending vouchers queued for Tally push.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Voucher</TableHead>
                    <TableHead>Hash</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {queue.map((q) => (
                    <TableRow key={q.id}>
                      <TableCell className="font-semibold">
                        {q.voucherType} #{q.voucherNumber}
                      </TableCell>
                      <TableCell className="font-mono text-[10px]">{q.contentHash}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[10px] uppercase">{q.status}</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-black flex items-center gap-1.5">
              <History className="h-4 w-4 text-[#102D50]" /> Synchronization History &amp; Conflicts ({conflicts.length})
            </CardTitle>
            <CardDescription className="text-[11px]">
              Conflicting vouchers are flagged for manual review and never overwritten automatically.
            </CardDescription>
          </CardHeader>
          <CardContent className="max-h-56 overflow-y-auto space-y-2">
            {history.length === 0 ? (
              <p className="text-slate-500 py-4 text-center">No Live Sync runs recorded yet.</p>
            ) : (
              history.slice(0, 8).map((h) => (
                <div key={h.id} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2">
                  <div className="min-w-0">
                    <div className="font-bold flex items-center gap-1.5">
                      {h.status === 'success' ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Lock className="h-3.5 w-3.5 text-rose-600" />
                      )}
                      <span>{h.direction} · {h.companyName || 'Unbound'}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">{h.message}</div>
                  </div>
                  <span className="font-mono text-[10px] text-slate-400 shrink-0">
                    {h.timestamp.slice(11, 19)}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
