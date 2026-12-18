'use client';

import { useSearchParams } from 'next/navigation';
import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useFinancialYear } from '@/context/financial-year-context';
import { getStoredAccounts } from '@/lib/accounts-store';
import { ERP_TARGET_LABELS, type ErpTargetType, type TallyAccountMapping } from '@/lib/tally-account-identity-service';
import { buildTallyMappingId, decideServerTallyMapping, fetchServerTallyMappings, saveServerTallyMappings } from '@/lib/tally-mapping-registry';
import { fetchServerChartAccounts, mergeChartAccounts } from '@/lib/chart-of-accounts-registry';
import { matchLedgerToCandidates } from '@/lib/tally-matching-engine';
import type { TallyLedgerInput } from '@/lib/tally-master-sync';
import type { AccountHead } from '@/lib/types';
import { TallyMasterSyncPanel } from '@/components/accounting/tally-master-sync-panel';
import { TallyReconciliationPanel } from '@/components/accounting/tally-reconciliation-panel';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  GitMerge,
  Layers,
  Loader2,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Tag,
  Wand2,
} from 'lucide-react';

type MappingRow = {
  key: string;
  targetType: ErpTargetType;
  targetId: string;
  targetName: string;
  targetCode: string;
  detail: string;
  tallyLedger: string;
  status: 'unmapped' | 'draft' | 'pending_review' | 'approved';
  mappingId?: string;
};

const TARGET_ORDER: ErpTargetType[] = ['account', 'budget_head', 'party', 'grant', 'fixed_asset', 'bank'];

const TYPE_BADGE: Record<ErpTargetType, string> = {
  account: 'bg-indigo-100 text-indigo-800',
  budget_head: 'bg-amber-100 text-amber-800',
  party: 'bg-sky-100 text-sky-800',
  grant: 'bg-emerald-100 text-emerald-800',
  fixed_asset: 'bg-violet-100 text-violet-800',
  bank: 'bg-slate-200 text-slate-800',
};

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

export function AccountMappingMatrix() {
  const panel = useSearchParams().get('panel') === 'reconcile' ? 'reconcile' : 'sync';
  const { toast } = useToast();
  const { selectedFinancialYear } = useFinancialYear();
  const {
    accounts: liveAccounts = [],
    parties = [],
    fixedAssets = [],
    bankDetails = [],
    currentUser,
    currentUserProfile,
  } = useData();

  const branchId =
    currentUserProfile?.branchId || (currentUserProfile as any)?.branchCode || currentUser?.uid || '';

  const [rows, setRows] = React.useState<MappingRow[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isSaving, setIsSaving] = React.useState(false);
  const [loadError, setLoadError] = React.useState('');
  const [serverCount, setServerCount] = React.useState(0);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [typeFilter, setTypeFilter] = React.useState<'all' | ErpTargetType>('all');
  const [onlyUnmapped, setOnlyUnmapped] = React.useState(false);
  const [ledgers, setLedgers] = React.useState<TallyLedgerInput[]>([]);
  const [accountsVersion, setAccountsVersion] = React.useState(0);
  const [approvingKey, setApprovingKey] = React.useState('');

  const [serverAccounts, setServerAccounts] = React.useState<AccountHead[]>([]);

  const loadServerAccounts = React.useCallback(async () => {
    try {
      const token = currentUser ? await currentUser.getIdToken() : null;
      const result = await fetchServerChartAccounts({ branchId, token });
      if (result.ok) setServerAccounts(result.data);
    } catch (error) {
      console.error('[Tally mapping] Server chart of accounts did not load', error);
    }
  }, [branchId, currentUser]);

  React.useEffect(() => {
    void loadServerAccounts();
  }, [loadServerAccounts]);

  // Local chart plus the branch chart held on the server, so imported heads show
  // up in every browser instead of only the one that created them.
  const chartAccounts = React.useMemo<AccountHead[]>(() => {
    const stored = getStoredAccounts();
    const local: AccountHead[] = stored.length
      ? (stored as unknown as AccountHead[])
      : ((liveAccounts || []).map((account: any) => ({
          id: account.id,
          code: account.code || '',
          name: account.name,
          category: account.category,
          subCategory: account.subCategory || '',
          currentBalance: account.currentBalance,
          balanceType: account.balanceType,
        })) as AccountHead[]);
    return mergeChartAccounts(local, serverAccounts);
  }, [liveAccounts, accountsVersion, serverAccounts]);

  // ---------------------------------------------------------------
  // 1. ERP master catalogue: every entity a Tally ledger can resolve to
  // ---------------------------------------------------------------
  const erpEntities = React.useMemo(() => {
    const list: Array<Omit<MappingRow, 'tallyLedger' | 'status'>> = [];

    chartAccounts.forEach((account: any) => {
      const code = String(account.code || `ACC-${account.id}`).trim();
      list.push({
        key: `account:${account.id}`,
        targetType: 'account',
        targetId: String(account.id),
        targetName: String(account.name || 'Unnamed account'),
        targetCode: code,
        detail: [account.category, account.subCategory, account.currentBalance !== undefined
          ? `${account.balanceType === 'Cr' ? 'Cr' : 'Dr'} ${currency.format(Math.abs(Number(account.currentBalance) || 0))}`
          : ''].filter(Boolean).join(' · '),
      });
    });

    (parties || []).forEach((party: any) => {
      const type: ErpTargetType =
        party.type === 'Budget Head' ? 'budget_head' : party.type === 'Grant' ? 'grant' : 'party';
      const reference = party.srNo ? `BH-${String(party.srNo).padStart(3, '0')}` : `PTY-${String(party.id).slice(0, 6).toUpperCase()}`;
      list.push({
        key: `${type}:${party.id}`,
        targetType: type,
        targetId: String(party.id),
        targetName: String(party.name || 'Unnamed party'),
        targetCode: String((party as any).code || reference),
        detail: [
          party.type,
          party.nature,
          party.preapprovedAmount !== undefined ? `limit ${currency.format(Number(party.preapprovedAmount) || 0)}` : '',
          party.gstin ? `GSTIN ${party.gstin}` : '',
          party.fiscalYear,
        ].filter(Boolean).join(' · '),
      });
    });

    (fixedAssets || []).forEach((asset: any) => {
      list.push({
        key: `fixed_asset:${asset.id}`,
        targetType: 'fixed_asset',
        targetId: String(asset.id),
        targetName: String(asset.name || 'Unnamed asset'),
        targetCode: String(asset.assetTag || `AST-${String(asset.id).slice(0, 6).toUpperCase()}`),
        detail: [asset.category, asset.location, asset.purchaseCost !== undefined ? currency.format(Number(asset.purchaseCost) || 0) : '']
          .filter(Boolean)
          .join(' · '),
      });
    });

    (bankDetails || []).forEach((bank: any) => {
      const accountNumber = String(bank.accountNumber || '');
      const masked = accountNumber.length > 4 ? `••••${accountNumber.slice(-4)}` : accountNumber;
      list.push({
        key: `bank:${bank.id}`,
        targetType: 'bank',
        targetId: String(bank.id),
        targetName: String(bank.bankName || bank.accountHolderName || 'Bank account'),
        targetCode: String(bank.ifscCode || masked || `BNK-${String(bank.id).slice(0, 6).toUpperCase()}`),
        detail: [masked, bank.accountPurpose, bank.ifscCode].filter(Boolean).join(' · '),
      });
    });

    return list;
  }, [chartAccounts, parties, fixedAssets, bankDetails]);

  // ---------------------------------------------------------------
  // 2. Merge the server registry into the catalogue
  // ---------------------------------------------------------------
  const mergeMappings = React.useCallback(
    (mappings: TallyAccountMapping[]) => {
      const byTarget = new Map<string, TallyAccountMapping>();
      mappings.forEach(mapping => {
        const targetType = (mapping.erpTargetType || 'account') as ErpTargetType;
        const targetId = String(mapping.erpTargetId || mapping.erpAccountId || '');
        if (!targetId) return;
        byTarget.set(`${targetType}:${targetId}`, mapping);
      });

      setRows(prev =>
        erpEntities.map(entity => {
          const mapping = byTarget.get(entity.key);
          const previous = prev.find(row => row.key === entity.key);
          // Drafts edited on screen must survive a reload/merge without being overwritten.
          const keepDraft = previous?.status === 'draft' && !mapping;
          const tallyLedger = keepDraft ? previous!.tallyLedger : mapping?.tallyLedgerName ?? previous?.tallyLedger ?? '';
          const status: MappingRow['status'] = mapping
            ? mapping.status === 'approved' || mapping.status === 'auto_approved'
              ? 'approved'
              : 'pending_review'
            : keepDraft
              ? 'draft'
              : tallyLedger
                ? 'draft'
                : 'unmapped';
          return { ...entity, tallyLedger, status, mappingId: mapping?.id || previous?.mappingId };
        })
      );
    },
    [erpEntities]
  );

  const loadRegistry = React.useCallback(async () => {
    setIsLoading(true);
    setLoadError('');
    try {
      const token = currentUser ? await currentUser.getIdToken() : null;
      const result = await fetchServerTallyMappings({ branchId, financialYear: selectedFinancialYear, token });
      if (!result.ok) {
        setLoadError(result.error);
        mergeMappings([]);
        return;
      }
      setServerCount(result.data.length);
      mergeMappings(result.data);
    } catch (error: unknown) {
      setLoadError((error instanceof Error ? error.message : String(error)) || 'Could not load mappings.');
      mergeMappings([]);
    } finally {
      setIsLoading(false);
    }
  }, [branchId, currentUser, selectedFinancialYear, mergeMappings]);

  React.useEffect(() => {
    void loadRegistry();
  }, [loadRegistry]);

  // ---------------------------------------------------------------
  // 3. Filtering + statistics
  // ---------------------------------------------------------------
  const filteredRows = React.useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return rows.filter(row => {
      if (typeFilter !== 'all' && row.targetType !== typeFilter) return false;
      if (onlyUnmapped && row.status !== 'unmapped' && row.status !== 'draft') return false;
      if (!query) return true;
      return (
        row.targetName.toLowerCase().includes(query) ||
        row.targetCode.toLowerCase().includes(query) ||
        row.detail.toLowerCase().includes(query) ||
        row.tallyLedger.toLowerCase().includes(query)
      );
    });
  }, [rows, searchQuery, typeFilter, onlyUnmapped]);

  const stats = React.useMemo(() => {
    const byType = {} as Record<ErpTargetType, number>;
    TARGET_ORDER.forEach(type => (byType[type] = 0));
    rows.forEach(row => (byType[row.targetType] += 1));
    return {
      total: rows.length,
      byType,
      mapped: rows.filter(row => row.status !== 'unmapped').length,
      approved: rows.filter(row => row.status === 'approved').length,
      dirty: rows.filter(row => row.status === 'draft').length,
    };
  }, [rows]);

  // Phase 3: suggestions from the imported Tally ledgers, one ledger per ERP head.
  const suggestions = React.useMemo(() => {
    if (!ledgers.length) return [] as Array<{ ledger: string; rowKey: string; score: number; reason: string }>;
    const unmapped = rows.filter(row => !row.tallyLedger.trim());
    if (!unmapped.length) return [] as Array<{ ledger: string; rowKey: string; score: number; reason: string }>;
    const taken = new Set<string>();
    const out: Array<{ ledger: string; rowKey: string; score: number; reason: string }> = [];
    ledgers.forEach(ledger => {
      const match = matchLedgerToCandidates(
        ledger.name,
        unmapped.map(row => ({
          key: row.key,
          targetType: row.targetType,
          targetName: row.targetName,
          targetCode: row.targetCode,
        }))
      );
      if (!match) return;
      if (taken.has(match.candidate.key)) return; // two ledgers pointing at one head needs a human
      taken.add(match.candidate.key);
      out.push({ ledger: ledger.name, rowKey: match.candidate.key, score: match.score, reason: match.reason });
    });
    return out;
  }, [ledgers, rows]);

  const applySuggestions = () => {
    if (!suggestions.length) return;
    const byRow = new Map(suggestions.map(suggestion => [suggestion.rowKey, suggestion.ledger]));
    setRows(prev =>
      prev.map(row => {
        const ledgerName = byRow.get(row.key);
        if (!ledgerName) return row;
        return { ...row, tallyLedger: ledgerName, status: 'draft' };
      })
    );
    toast({
      title: `${suggestions.length} match${suggestions.length === 1 ? '' : 'es'} proposed`,
      description: 'Review the prefilled Tally ledgers, then save them to the server registry.',
    });
  };

  const handleApprove = async (row: MappingRow) => {
    if (!row.mappingId) return;
    setApprovingKey(row.key);
    try {
      const token = currentUser ? await currentUser.getIdToken() : null;
      const result = await decideServerTallyMapping({
        id: row.mappingId,
        branchId,
        financialYear: selectedFinancialYear,
        decision: 'approve',
        token,
      });
      if (!result.ok) {
        toast({ variant: 'destructive', title: 'Approval refused', description: result.error });
        return;
      }
      toast({ title: 'Mapping approved', description: `“${row.tallyLedger}” is now the approved ledger for ${row.targetName}.` });
      await loadRegistry();
    } finally {
      setApprovingKey('');
    }
  };

  const setTallyLedger = (key: string, value: string) => {
    setRows(prev =>
      prev.map(row => {
        if (row.key !== key) return row;
        // Any edit re-opens the mapping for review — an approved mapping that is
        // quietly retargeted would otherwise keep its old server record.
        const changed = value !== row.tallyLedger;
        return {
          ...row,
          tallyLedger: value,
          status: !value.trim()
            ? 'unmapped'
            : changed
              ? 'draft'
              : row.status === 'approved'
                ? 'approved'
                : row.status,
        };
      })
    );
  };

  // ---------------------------------------------------------------
  // 4. Save to the server registry
  // ---------------------------------------------------------------
  const handleSave = async () => {
    const payload: TallyAccountMapping[] = rows
      .filter(row => row.tallyLedger.trim() && row.status === 'draft')
      .map(row => {
        const now = new Date().toISOString();
        return {
          id: buildTallyMappingId(row.targetType, row.targetId),
          tallyLedgerName: row.tallyLedger.trim(),
          tallyGroup: '',
          erpAccountId: row.targetId,
          erpAccountName: row.targetName,
          erpAccountCode: row.targetCode,
          erpTargetType: row.targetType,
          erpTargetId: row.targetId,
          erpTargetName: row.targetName,
          erpTargetCode: row.targetCode,
          erpBudgetHeadId: row.targetType === 'budget_head' ? row.targetId : undefined,
          erpBudgetHeadName: row.targetType === 'budget_head' ? row.targetName : undefined,
          confidence: 1,
          matchType: 'manual',
          status: 'pending_review',
          branchId,
          financialYear: selectedFinancialYear || 'ALL',
          createdAt: now,
          updatedAt: now,
        };
      });

    if (!payload.length) {
      toast({ title: 'Nothing to save', description: 'Enter a Tally ledger name against at least one ERP record.' });
      return;
    }
    if (!branchId) {
      toast({ variant: 'destructive', title: 'Branch required', description: 'Select an active branch before saving mappings.' });
      return;
    }

    setIsSaving(true);
    try {
      const token = currentUser ? await currentUser.getIdToken() : null;
      const result = await saveServerTallyMappings(payload, { branchId, financialYear: selectedFinancialYear, token });
      if (!result.ok) {
        toast({ variant: 'destructive', title: 'Save blocked', description: result.error });
        return;
      }
      toast({
        title: 'Mappings saved to server',
        description: `${result.data.length} mapping(s) stored in the branch registry and queued for approval.`,
      });
      await loadRegistry();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card className="rounded-3xl border shadow-sm overflow-hidden">
        <CardHeader className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-6">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-indigo-300 font-black uppercase tracking-[0.18em] text-[10px]">
                <GitMerge className="h-3.5 w-3.5" /> Tally ↔ ERP Identity Registry
              </div>
              <CardTitle className="text-xl sm:text-2xl font-black text-white">Account Mapping Matrix</CardTitle>
              <CardDescription className="text-slate-300 text-xs">
                Every ERP master is listed here — chart of accounts, budget heads, beneficiaries &amp; parties, grants,
                fixed assets and bank accounts — with its code, so a Tally ledger can be pointed at the right record
                instead of being matched by name alone. Mappings are stored on the server per branch and financial year.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                onClick={() => void loadRegistry()}
                disabled={isLoading}
                className="h-10 rounded-xl font-bold text-xs bg-white/10 hover:bg-white/20 text-white border-white/20 gap-2"
              >
                {isLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                Reload
              </Button>
              <Button
                onClick={handleSave}
                disabled={isSaving || isLoading || stats.dirty === 0}
                className="h-10 rounded-xl font-black text-xs uppercase tracking-wider bg-emerald-500 hover:bg-emerald-400 text-slate-950 gap-2"
              >
                {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                Save {stats.dirty > 0 ? `${stats.dirty} mapping${stats.dirty === 1 ? '' : 's'}` : 'mappings'}
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-6 space-y-5">
          {loadError && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-black">Server registry unavailable — showing the ERP catalogue only.</p>
                <p className="mt-0.5">{loadError} Mappings entered here stay as drafts until the server accepts them (accounting two-factor verification is required).</p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
            <div className="rounded-2xl border bg-slate-50 p-3">
              <div className="text-[9px] font-black uppercase text-slate-400">ERP Records</div>
              <div className="text-2xl font-black text-slate-900">{stats.total}</div>
            </div>
            {TARGET_ORDER.map(type => (
              <div key={type} className="rounded-2xl border bg-white p-3">
                <div className="text-[9px] font-black uppercase text-slate-400">{ERP_TARGET_LABELS[type]}</div>
                <div className="text-xl font-black text-slate-800">{stats.byType[type]}</div>
              </div>
            ))}
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3">
              <div className="text-[9px] font-black uppercase text-emerald-700">Mapped</div>
              <div className="text-xl font-black text-emerald-900">
                {stats.mapped}
                <span className="text-[10px] font-bold text-emerald-700"> / {serverCount} on server</span>
              </div>
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={event => setSearchQuery(event.target.value)}
                placeholder="Search by name, code, category or Tally ledger…"
                className="pl-9 h-10 rounded-xl text-xs"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                size="sm"
                variant={typeFilter === 'all' ? 'default' : 'outline'}
                onClick={() => setTypeFilter('all')}
                className="h-8 rounded-lg text-[10px] font-black uppercase"
              >
                All
              </Button>
              {TARGET_ORDER.map(type => (
                <Button
                  key={type}
                  size="sm"
                  variant={typeFilter === type ? 'default' : 'outline'}
                  onClick={() => setTypeFilter(type)}
                  className="h-8 rounded-lg text-[10px] font-black uppercase gap-1"
                >
                  {type === 'account' && <Layers className="h-3 w-3" />}
                  {type === 'budget_head' && <Tag className="h-3 w-3" />}
                  {type === 'party' && <Building2 className="h-3 w-3" />}
                  {type === 'grant' && <ShieldCheck className="h-3 w-3" />}
                  {ERP_TARGET_LABELS[type]}
                </Button>
              ))}
              <Button
                size="sm"
                variant={onlyUnmapped ? 'default' : 'outline'}
                onClick={() => setOnlyUnmapped(value => !value)}
                className="h-8 rounded-lg text-[10px] font-black uppercase"
              >
                Unmapped only
              </Button>
              {suggestions.length > 0 && (
                <Button
                  size="sm"
                  onClick={applySuggestions}
                  className="h-8 rounded-lg text-[10px] font-black uppercase gap-1 bg-indigo-600 hover:bg-indigo-500"
                >
                  <Wand2 className="h-3 w-3" /> Apply {suggestions.length} suggested
                </Button>
              )}
            </div>
          </div>

          <div className="rounded-2xl border overflow-hidden">
            <div className="max-h-[540px] overflow-y-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50 sticky top-0 z-10">
                  <tr className="text-[9px] font-black uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-2.5">ERP Record</th>
                    <th className="px-4 py-2.5">Code</th>
                    <th className="px-4 py-2.5">Master</th>
                    <th className="px-4 py-2.5">Details</th>
                    <th className="px-4 py-2.5 w-[260px]">Tally Ledger</th>
                    <th className="px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {isLoading ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-16 text-center text-xs text-slate-500">
                        <Loader2 className="h-5 w-5 animate-spin mx-auto mb-2 text-indigo-600" />
                        Loading the server mapping registry…
                      </td>
                    </tr>
                  ) : filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-16 text-center text-xs text-slate-500">
                        No ERP records match this filter.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map(row => (
                      <tr key={row.key} className="border-t border-slate-100 align-top hover:bg-slate-50/60">
                        <td className="px-4 py-2.5">
                          <div className="text-xs font-bold text-slate-900">{row.targetName}</div>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600">{row.targetCode || '—'}</td>
                        <td className="px-4 py-2.5">
                          <Badge className={`text-[9px] font-black uppercase border-none ${TYPE_BADGE[row.targetType]}`}>
                            {ERP_TARGET_LABELS[row.targetType]}
                          </Badge>
                        </td>
                        <td className="px-4 py-2.5 text-[10px] text-slate-500 max-w-[260px]">{row.detail || '—'}</td>
                        <td className="px-4 py-2.5">
                          <Input
                            value={row.tallyLedger}
                            onChange={event => setTallyLedger(row.key, event.target.value)}
                            placeholder="Tally ledger name"
                            className="h-8 rounded-lg text-[11px]"
                          />
                        </td>
                        <td className="px-4 py-2.5">
                          {row.status === 'approved' ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-emerald-700">
                              <CheckCircle2 className="h-3 w-3" /> Approved
                            </span>
                          ) : row.status === 'pending_review' ? (
                            <div className="flex flex-col gap-1">
                              <span className="text-[10px] font-black uppercase text-sky-700">Pending review</span>
                              {row.mappingId && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => void handleApprove(row)}
                                  disabled={approvingKey === row.key}
                                  className="h-6 px-2 rounded-md text-[9px] font-black uppercase"
                                >
                                  {approvingKey === row.key ? 'Approving…' : 'Approve'}
                                </Button>
                              )}
                            </div>
                          ) : row.status === 'draft' ? (
                            <span className="text-[10px] font-black uppercase text-amber-700">Draft</span>
                          ) : (
                            <span className="text-[10px] font-black uppercase text-slate-400">Unmapped</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold text-slate-500">
            <span>
              Showing {filteredRows.length} of {rows.length} ERP records · {stats.approved} approved · {stats.dirty} draft change(s)
            </span>
            <span>
              Branch: <b className="text-slate-700">{branchId || 'not selected'}</b> · FY:{' '}
              <b className="text-slate-700">{selectedFinancialYear || 'ALL'}</b>
            </span>
          </div>
        </CardContent>
      </Card>

      <Tabs key={panel} defaultValue={panel} className="space-y-4">
        <TabsList className="h-9 rounded-xl">
          <TabsTrigger value="sync" className="text-[10px] font-black uppercase">
            Tally master sync
          </TabsTrigger>
          <TabsTrigger value="reconcile" className="text-[10px] font-black uppercase">
            Reconciliation
          </TabsTrigger>
        </TabsList>
        <TabsContent value="sync" className="space-y-4">
          <TallyMasterSyncPanel
            ledgers={ledgers}
            onLedgersChange={setLedgers}
            accounts={chartAccounts}
            branchId={branchId}
            onAccountsChanged={() => {
              setAccountsVersion(version => version + 1);
              void loadServerAccounts();
            }}
          />
        </TabsContent>
        <TabsContent value="reconcile" className="space-y-4">
          <TallyReconciliationPanel
            branchId={branchId}
            financialYear={selectedFinancialYear || ''}
            accounts={chartAccounts}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
