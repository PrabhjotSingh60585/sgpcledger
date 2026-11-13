'use client';

import * as React from 'react';
import Link from 'next/link';
import { useData } from '@/context/data-context';
import { getStoredDayBook } from '@/lib/accounts-store';
import { buildIntegratedFinancialLedger } from '@/lib/financial-integration';
import { useTallyErpMappings } from '@/hooks/use-tally-erp-mappings';
import { useTallyLedgerMappings, TALLY_LEDGER_MAPPINGS_UPDATED_EVENT } from '@/hooks/use-tally-ledger-mappings';
import { TallyErpReconciliationBridge } from '@/components/accounts/tally-erp-reconciliation-bridge';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowLeft, RefreshCw, Save, Search, ShieldCheck, GitMerge, AlertTriangle, CheckCircle2, Link2, WandSparkles } from 'lucide-react';

type MappingKind = 'budget_head' | 'vendor' | 'bank';
type Ledger = { id: string; name: string; occurrences: number };
type Mapping = {
  id: string; branchId: string; kind: MappingKind; sourceId: string; sourceName: string;
  aliases?: string[]; tallyLedgerId: string; tallyLedgerName: string; status: 'active' | 'inactive'; version: number;
};
type AutoMapSuggestion = { kind: MappingKind; sourceId: string; sourceName: string; tallyLedgerId: string; tallyLedgerName: string; score: number; secondScore: number; };
type StagedVoucher = {
  id: string; branchId: string; voucherType: string; voucherNumber: string; date: string;
  amount: number; narration: string; partyLedger: string;
  ledgerEntries: Array<{ ledgerName: string; amount: number; side: 'debit' | 'credit' }>;
  status: string; postingStatus: string;
};

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
const exact = (a: unknown, b: unknown) => String(a || '').trim() === String(b || '').trim();
const normalizeLedgerName = (value: unknown) => String(value || '').toLocaleLowerCase()
  .normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ')
  .replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
const LEDGER_SYNONYMS: Record<string, string> = {
  electricity: 'electricity', power: 'electricity', bijli: 'electricity',
  water: 'water', paani: 'water',
  salary: 'salary', salaries: 'salary', wage: 'salary', wages: 'salary',
  telephone: 'communication', phone: 'communication', mobile: 'communication',
  internet: 'communication', broadband: 'communication', wifi: 'communication',
  stationery: 'stationery', printing: 'stationery',
  audit: 'audit', auditor: 'audit',
  repair: 'maintenance', repairs: 'maintenance', maintenance: 'maintenance',
  epf: 'provident', pf: 'provident', provident: 'provident',
  esi: 'esi', esic: 'esi',
  supplier: 'vendor', suppliers: 'vendor', vendor: 'vendor', vendors: 'vendor',
};
const LEDGER_STOP_WORDS = new Set(['the', 'and', 'of', 'for', 'to', 'in', 'a', 'an', 'account', 'ledger', 'dr', 'cr']);
const ledgerTokens = (value: string) => normalizeLedgerName(value).split(' ')
  .filter(token => token && !LEDGER_STOP_WORDS.has(token))
  .map(token => LEDGER_SYNONYMS[token] || token);
const ledgerMatchScore = (source: string, target: string) => {
  const a = normalizeLedgerName(source), b = normalizeLedgerName(target);
  if (!a || !b) return 0;
  if (a === b) return 1;
  const strip = (value: string) => value.replace(/\b(a c|ac|account|ledger|dr|cr)\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (strip(a) && strip(a) === strip(b)) return 0.97;
  const at = new Set(ledgerTokens(source)), bt = new Set(ledgerTokens(target));
  if (!at.size || !bt.size) return 0;
  const overlap = [...at].filter(token => bt.has(token)).length;
  const jaccard = overlap / new Set([...at, ...bt]).size;
  const coverage = overlap / Math.max(at.size, bt.size);
  const containment = overlap / Math.min(at.size, bt.size);
  const prefix = a.startsWith(b) || b.startsWith(a) ? 0.06 : 0;
  return Math.min(0.94, jaccard * 0.55 + coverage * 0.25 + containment * 0.20 + prefix);
};

export default function TallyLedgerMappingPage() {
  const {
    currentUser, currentUserProfile, currentBranchId,
    studentReceipts, donations, golakCounts, purchaseOrders, expenses, bills,
    advances, salaries, employees, fiscalBudgets, parties,
  } = useData();
  const { toast } = useToast();
  const branchId = String(currentBranchId || currentUserProfile?.branchId || currentUserProfile?.branchCode || '').trim();
  const [kind, setKind] = React.useState<MappingKind>('budget_head');
  const [sourceName, setSourceName] = React.useState('');
  const [sourceId, setSourceId] = React.useState('');
  const [sourceNature, setSourceNature] = React.useState<'Income' | 'Expense'>('Expense');
  const [targetLedgerId, setTargetLedgerId] = React.useState('');
  const [ledgerFilterId, setLedgerFilterId] = React.useState('');
  const [aliases, setAliases] = React.useState('');
  const [ledgerCatalog, setLedgerCatalog] = React.useState<Ledger[]>([]);
  const [mappings, setMappings] = React.useState<Mapping[]>([]);
  const [vouchers, setVouchers] = React.useState<StagedVoucher[]>([]);
  const [search, setSearch] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [autoSuggestions, setAutoSuggestions] = React.useState<AutoMapSuggestion[]>([]);
  const [suggesting, setSuggesting] = React.useState(false);
  const [savingSuggestion, setSavingSuggestion] = React.useState<string>('');
  const [tallyDayBookEntries, setTallyDayBookEntries] = React.useState<ReturnType<typeof getStoredDayBook>>([]);
  const tallyErpMappings = useTallyErpMappings();
  const tallyLedgerMappings = useTallyLedgerMappings();

  React.useEffect(() => {
    const refreshDayBook = () => setTallyDayBookEntries(getStoredDayBook());
    refreshDayBook();
    window.addEventListener('sgpc:daybook-updated', refreshDayBook);
    window.addEventListener('storage', refreshDayBook);
    return () => {
      window.removeEventListener('sgpc:daybook-updated', refreshDayBook);
      window.removeEventListener('storage', refreshDayBook);
    };
  }, []);

  const integratedTransactions = React.useMemo(() => buildIntegratedFinancialLedger({
    studentReceipts, donations, golakCounts, purchaseOrders, expenses, bills, advances,
    salaries, employees, fiscalBudgets, parties, dayBookEntries: tallyDayBookEntries,
    tallyErpMappings, tallyLedgerMappings, includeReconciledPairs: true, branchId,
  }).allTransactions, [
    studentReceipts, donations, golakCounts, purchaseOrders, expenses, bills, advances,
    salaries, employees, fiscalBudgets, parties, tallyDayBookEntries, tallyErpMappings, tallyLedgerMappings, branchId,
  ]);

  const load = React.useCallback(async () => {
    if (!currentUser || !branchId) return;
    setLoading(true);
    try {
      const token = await currentUser.getIdToken();
      const headers = { Authorization: `Bearer ${token}` };
      const mappingResponse = await fetch(`/api/accounting/tally-ledger-mappings?branchId=${encodeURIComponent(branchId)}`, { headers, cache: 'no-store' });
      const mappingData = await mappingResponse.json();
      if (!mappingResponse.ok || !mappingData.success) throw new Error(mappingData.error || 'Could not load mapping records.');
      const catalog = Array.isArray(mappingData.ledgerCatalog) ? mappingData.ledgerCatalog : [];
      const filteredLedger = catalog.find((item: Ledger) => item.id === ledgerFilterId);
      const stagingUrl = new URL('/api/accounting/tally-staging', window.location.origin);
      stagingUrl.searchParams.set('branchId', branchId);
      stagingUrl.searchParams.set('limit', '1000');
      if (filteredLedger) stagingUrl.searchParams.set('ledgerName', filteredLedger.name);
      const stagingResponse = await fetch(stagingUrl.toString(), { headers, cache: 'no-store' });
      const stagingData = await stagingResponse.json();
      if (!stagingResponse.ok || !stagingData.success) throw new Error(stagingData.error || 'Could not load staged Tally vouchers.');
      setMappings(Array.isArray(mappingData.mappings) ? mappingData.mappings : []);
      setLedgerCatalog(catalog);
      setVouchers(Array.isArray(stagingData.vouchers) ? stagingData.vouchers : []);
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Could not load ledger mapping', description: e.message || 'Please retry.' });
    } finally {
      setLoading(false);
    }
  }, [currentUser, branchId, ledgerFilterId, toast]);

  React.useEffect(() => { void load(); }, [load]);

  const activeMappings = React.useMemo(() => mappings.filter(m => m.status === 'active'), [mappings]);
  const selectedLedger = ledgerCatalog.find(item => item.id === targetLedgerId);
  const sourceOptions = React.useMemo(() => {
    if (kind === 'vendor') {
      return parties.filter((party: any) => party.type === 'Vendor' && party.isActive !== false)
        .map((party: any) => ({ id: String(party.id), name: String(party.name) }));
    }
    if (kind === 'budget_head') {
      const fromBudgets = fiscalBudgets.map((budget: any) => ({
        id: String(budget.budgetHeadId || budget.id),
        name: String(budget.budgetHeadName || ''),
      })).filter((item: any) => item.id && item.name);
      const fromParties = parties.filter((party: any) => party.type === 'Budget Head' && party.isActive !== false)
        .map((party: any) => ({ id: String(party.id), name: String(party.name) }));
      return Array.from(new Map([...fromBudgets, ...fromParties].map((item: any) => [item.id, item])).values())
        .sort((a: any, b: any) => a.name.localeCompare(b.name));
    }
    return [];
  }, [kind, parties, fiscalBudgets]);
  const mappedLedgerOptions = React.useMemo(() => {
    const unique = new Map<string, { id: string; name: string }>();
    activeMappings.forEach(mapping => {
      if (mapping.tallyLedgerId && mapping.tallyLedgerName) {
        unique.set(mapping.tallyLedgerId, { id: mapping.tallyLedgerId, name: mapping.tallyLedgerName });
      }
    });
    return Array.from(unique.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [activeMappings]);
  const filteredMappings = mappings.filter(m =>
    [m.sourceName, m.tallyLedgerName, ...(m.aliases || [])].some(value => String(value || '').toLowerCase().includes(search.toLowerCase()))
  );

  const reconciliation = React.useMemo(() => {
    let mappedLines = 0;
    let unmappedLines = 0;
    const rows = vouchers.map(voucher => {
      const lines = Array.isArray(voucher.ledgerEntries) ? voucher.ledgerEntries : [];
      const lineResults = lines.map(line => {
        // Party ledgers are resolved only through vendor mappings. Other lines
        // use budget-head/bank mappings; a same-name party can never hijack an expense line.
        const isPartyLine = Boolean(voucher.partyLedger && exact(voucher.partyLedger, line.ledgerName));
        const allowedKinds: MappingKind[] = isPartyLine ? ['vendor'] : ['budget_head', 'bank'];
        const matched = activeMappings.filter(mapping =>
          allowedKinds.includes(mapping.kind) && exact(mapping.tallyLedgerName, line.ledgerName)
        );
        return { ...line, mapping: matched.length === 1 ? matched[0] : null, ambiguous: matched.length > 1 };
      });
      mappedLines += lineResults.filter(line => line.mapping).length;
      unmappedLines += lineResults.filter(line => !line.mapping).length;
      const partyMapping = voucher.partyLedger
        ? activeMappings.find(mapping => mapping.kind === 'vendor' && exact(mapping.tallyLedgerName, voucher.partyLedger))
        : undefined;
      return {
        ...voucher,
        lineResults,
        mappedCount: lineResults.filter(line => line.mapping).length,
        unmappedCount: lineResults.filter(line => !line.mapping).length,
        partyMapped: !voucher.partyLedger || Boolean(partyMapping),
      };
    });
    return { rows, mappedLines, unmappedLines };
  }, [vouchers, activeMappings]);

  const runAutoMap = () => {
    if (!sourceOptions.length || !ledgerCatalog.length) {
      toast({ variant: 'destructive', title: 'Masters required', description: 'Sync the Tally Chart of Accounts and ensure ERP budget heads or vendors are available.' });
      return;
    }
    setSuggesting(true);
    try {
      const existing = new Set(activeMappings.filter(item => item.kind === kind).map(item => item.sourceId));
      const suggestions = sourceOptions.filter((source: any) => !existing.has(source.id)).map((source: any) => {
        const ranked = ledgerCatalog.map(ledger => ({
          ledger, score: ledgerMatchScore(source.name, ledger.name),
        })).sort((a, b) => b.score - a.score);
        const best = ranked[0], second = ranked[1];
        return best ? {
          kind, sourceId: source.id, sourceName: source.name,
          tallyLedgerId: best.ledger.id, tallyLedgerName: best.ledger.name,
          score: best.score, secondScore: second?.score || 0,
        } : null;
      }).filter((item): item is AutoMapSuggestion => Boolean(item && item.score >= 0.30))
        .sort((a, b) => b.score - a.score);
      setAutoSuggestions(suggestions);
      toast({ title: 'Auto Map suggestions ready', description: `${suggestions.length} possible matches found. Review and approve each mapping.` });
    } finally {
      setSuggesting(false);
    }
  };

  const saveAutoSuggestion = async (suggestion: AutoMapSuggestion) => {
    if (!currentUser || !branchId) return;
    const key = suggestion.sourceId;
    setSavingSuggestion(key);
    try {
      const token = await currentUser.getIdToken();
      const response = await fetch('/api/accounting/tally-ledger-mappings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          action: 'save', branchId, kind: suggestion.kind, sourceId: suggestion.sourceId,
          sourceName: suggestion.sourceName, tallyLedgerId: suggestion.tallyLedgerId,
          tallyLedgerName: suggestion.tallyLedgerName, aliases: [],
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Suggested mapping could not be saved.');
      window.dispatchEvent(new Event(TALLY_LEDGER_MAPPINGS_UPDATED_EVENT));
      setAutoSuggestions(current => current.filter(item => item.sourceId !== key));
      toast({ title: 'Mapping approved', description: `${suggestion.sourceName} is now mapped exactly to ${suggestion.tallyLedgerName}.` });
      await load();
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Could not approve suggestion', description: e.message || 'Please retry.' });
    } finally {
      setSavingSuggestion('');
    }
  };

  const saveMapping = async () => {
    if (!currentUser || !branchId) {
      toast({ variant: 'destructive', title: 'Branch context required', description: 'Select an authorised branch before saving mappings.' });
      return;
    }
    if (!sourceName.trim() || !selectedLedger) {
      toast({ variant: 'destructive', title: 'Mapping incomplete', description: 'Enter the SGPC budget head/vendor/bank name and choose its exact Tally ledger.' });
      return;
    }
    const stableSourceId = sourceId.trim() || sourceName.trim().toLocaleLowerCase().replace(/[\\/]+/g, '-').replace(/\s+/g, '-');
    if (!stableSourceId) {
      toast({ variant: 'destructive', title: 'Source identifier required', description: 'Provide a stable source ID for this mapping.' });
      return;
    }
    setSaving(true);
    try {
      const token = await currentUser.getIdToken();
      const response = await fetch('/api/accounting/tally-ledger-mappings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          action: 'save', branchId, kind, sourceId: stableSourceId, sourceName: sourceName.trim(),
          tallyLedgerId: selectedLedger.id, tallyLedgerName: selectedLedger.name,
          aliases: aliases.split(',').map(value => value.trim()).filter(Boolean),
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Mapping could not be saved.');
      window.dispatchEvent(new Event(TALLY_LEDGER_MAPPINGS_UPDATED_EVENT));
      toast({ title: 'Ledger mapping saved', description: `${sourceName.trim()} now routes only to ${selectedLedger.name}.` });
      setSourceName(''); setSourceId(''); setAliases(''); setTargetLedgerId('');
      await load();
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Mapping not saved', description: e.message || 'Please retry.' });
    } finally {
      setSaving(false);
    }
  };

  const createMissingMasterAndMap = async () => {
    if (!currentUser || !branchId || !sourceName.trim() || !selectedLedger || kind === 'bank') return;
    setSaving(true);
    try {
      const token = await currentUser.getIdToken();
      const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
      const masterResponse = await fetch('/api/accounting/tally-ledger-masters', {
        method: 'POST',
        headers,
        body: JSON.stringify({ branchId, kind, name: sourceName.trim(), nature: sourceNature }),
      });
      const masterResult = await masterResponse.json();
      if (!masterResponse.ok || !masterResult.success || !masterResult.party?.id) {
        throw new Error(masterResult.error || 'ERP master could not be created.');
      }
      const mappingResponse = await fetch('/api/accounting/tally-ledger-mappings', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'save', branchId, kind, sourceId: masterResult.party.id,
          sourceName: masterResult.party.name, tallyLedgerId: selectedLedger.id,
          tallyLedgerName: selectedLedger.name, aliases: aliases.split(',').map(value => value.trim()).filter(Boolean),
        }),
      });
      const mappingResult = await mappingResponse.json();
      if (!mappingResponse.ok || !mappingResult.success) {
        throw new Error(`ERP master was created, but mapping approval failed: ${mappingResult.error || 'Retry mapping from the existing ERP master.'}`);
      }
      window.dispatchEvent(new Event(TALLY_LEDGER_MAPPINGS_UPDATED_EVENT));
      toast({ title: 'ERP master created and mapped', description: `${masterResult.party.name} is now the approved institutional identity for ${selectedLedger.name}.` });
      setSourceName(''); setSourceId(masterResult.party.id); setAliases(''); setTargetLedgerId('');
      await load();
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Could not create and map ERP master', description: e.message || 'Please retry.' });
    } finally {
      setSaving(false);
    }
  };

  const deactivate = async (mapping: Mapping) => {
    if (!currentUser) return;
    try {
      const token = await currentUser.getIdToken();
      const response = await fetch('/api/accounting/tally-ledger-mappings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          action: 'deactivate', branchId: mapping.branchId, kind: mapping.kind,
          sourceId: mapping.sourceId, sourceName: mapping.sourceName,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Could not deactivate mapping.');
      window.dispatchEvent(new Event(TALLY_LEDGER_MAPPINGS_UPDATED_EVENT));
      toast({ title: 'Mapping deactivated', description: 'Existing records and mapping history have been preserved.' });
      await load();
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Action failed', description: e.message || 'Please retry.' });
    }
  };

  if (!branchId) {
    return <div className="p-6"><Card><CardContent className="p-6 text-sm">A branch must be selected before loading branch-scoped Tally mappings.</CardContent></Card></div>;
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link href="/dashboard/accounts/tally-integration" className="mb-3 inline-flex items-center gap-2 text-xs font-bold text-muted-foreground hover:text-foreground"><ArrowLeft className="h-3.5 w-3.5" /> Back to Tally Integration</Link>
          <h1 className="text-2xl font-black tracking-tight text-slate-900">Intelligent Ledger Mapping & Reconciliation</h1>
          <p className="mt-1 text-sm text-muted-foreground">Branch: {branchId} · Exact Tally ledger routing · No fuzzy auto-posting</p>
        </div>
        <Button variant="outline" onClick={() => void load()} disabled={loading} className="gap-2 rounded-xl"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh data</Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card><CardContent className="p-4"><p className="text-xs font-semibold text-muted-foreground">Active mappings</p><p className="mt-1 text-2xl font-black">{activeMappings.length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs font-semibold text-muted-foreground">Tally ledgers discovered</p><p className="mt-1 text-2xl font-black">{ledgerCatalog.length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs font-semibold text-muted-foreground">Staged vouchers</p><p className="mt-1 text-2xl font-black">{vouchers.length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs font-semibold text-muted-foreground">Unmapped ledger lines</p><p className="mt-1 text-2xl font-black text-amber-600">{reconciliation.unmappedLines}</p></CardContent></Card>
      </div>

      <Card className="border-sky-200">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base"><GitMerge className="h-5 w-5 text-sky-700" /> Create or update an exact mapping</CardTitle>
          <CardDescription>Map an existing ERP budget head/vendor or create a missing ERP budget-head/vendor master, then link it to one exact Tally ledger. Similar names are never auto-approved.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1.5"><Label>Mapping type</Label><Select value={kind} onValueChange={value => { setKind(value as MappingKind); setAutoSuggestions([]); }}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="budget_head">Budget head</SelectItem><SelectItem value="vendor">Vendor / party</SelectItem><SelectItem value="bank">Bank account</SelectItem></SelectContent></Select></div>
          <div className="space-y-1.5">
            <Label>Pick existing ERP master (optional)</Label>
            <Select value={sourceId || undefined} onValueChange={value => {
              const selected = sourceOptions.find((item: any) => item.id === value);
              setSourceId(value);
              if (selected) setSourceName(selected.name);
            }}>
              <SelectTrigger><SelectValue placeholder={kind === 'vendor' ? 'Choose ERP vendor' : kind === 'budget_head' ? 'Choose approved budget head' : 'Enter bank name manually'} /></SelectTrigger>
              <SelectContent>{sourceOptions.map((item: any) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5"><Label>SGPC source name</Label><Input value={sourceName} onChange={e => setSourceName(e.target.value)} placeholder="e.g. Electrical Expenses" /></div>
          <div className="space-y-1.5"><Label>Stable source ID (optional)</Label><Input value={sourceId} onChange={e => setSourceId(e.target.value)} placeholder="Auto-generated from source name" /></div>
          {kind === 'budget_head' && <div className="space-y-1.5"><Label>New budget head nature</Label><Select value={sourceNature} onValueChange={value => setSourceNature(value as 'Income' | 'Expense')}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="Expense">Expense</SelectItem><SelectItem value="Income">Income</SelectItem></SelectContent></Select></div>}
          <div className="space-y-1.5"><Label>Exact Tally ledger</Label><Select value={targetLedgerId} onValueChange={setTargetLedgerId}><SelectTrigger><SelectValue placeholder="Select imported Tally ledger" /></SelectTrigger><SelectContent>{ledgerCatalog.map(ledger => <SelectItem key={ledger.id} value={ledger.id}>{ledger.name} ({ledger.occurrences})</SelectItem>)}</SelectContent></Select>{ledgerCatalog.length === 0 && <p className="text-xs text-amber-700">No staged ledger names found. Import/stage Tally vouchers first; full Chart of Accounts sync will expand this list.</p>}</div>
          <div className="space-y-1.5 lg:col-span-2"><Label>Approved source aliases (comma-separated)</Label><Input value={aliases} onChange={e => setAliases(e.target.value)} placeholder="Alternative ERP/vendor spellings, only when verified" /></div>
          <div className="flex items-end"><Button onClick={saveMapping} disabled={saving || !sourceName.trim() || !selectedLedger} className="w-full gap-2 rounded-xl"><Save className="h-4 w-4" /> {saving ? 'Saving…' : 'Save approved mapping'}</Button></div>
          {kind !== 'bank' && !sourceOptions.some(item => item.id === sourceId) && <div className="flex items-end"><Button variant="outline" onClick={createMissingMasterAndMap} disabled={saving || !sourceName.trim() || !selectedLedger} className="w-full gap-2 rounded-xl"><CheckCircle2 className="h-4 w-4" /> Create ERP master & map</Button></div>}
        </CardContent>
      </Card>

      <Card className="border-violet-200">
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base"><WandSparkles className="h-5 w-5 text-violet-700" /> Auto Map ERP masters to Tally</CardTitle>
              <CardDescription>Compares the selected ERP master type with the imported Tally Chart of Accounts. Suggestions are not saved until an authorised user approves them.</CardDescription>
            </div>
            <Button onClick={runAutoMap} disabled={suggesting || loading || !sourceOptions.length || !ledgerCatalog.length} className="gap-2 rounded-xl"><WandSparkles className="h-4 w-4" /> {suggesting ? 'Finding matches…' : 'Auto Map & Suggest'}</Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground">Current type: <strong>{kind === 'vendor' ? 'ERP vendors' : kind === 'budget_head' ? 'ERP budget heads' : 'Bank accounts'}</strong>. Exact and close name matches rank higher. Similarity is a suggestion only; no fuzzy match is ever auto-approved.</p>
          {autoSuggestions.length > 0 ? <div className="space-y-2">
            {autoSuggestions.map(item => {
              const strong = item.score >= 0.82 && item.score - item.secondScore >= 0.12;
              const review = item.score >= 0.55;
              return <div key={item.sourceId} className="flex flex-col gap-3 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{item.sourceName}</div>
                  <div className="my-1 flex items-center gap-2 text-xs text-muted-foreground"><span>Suggested Tally ledger:</span><span className="font-semibold text-foreground">{item.tallyLedgerName}</span></div>
                  <div className="flex flex-wrap items-center gap-2"><Badge variant={strong ? 'default' : 'secondary'}>{Math.round(item.score * 100)}% name similarity</Badge><Badge variant="outline">{strong ? 'Strong suggestion' : review ? 'Review before approval' : 'Weak match'}</Badge>{item.secondScore > 0 && item.score - item.secondScore < 0.12 && <Badge variant="destructive">Multiple close matches</Badge>}</div>
                </div>
                <Button size="sm" disabled={!review || Boolean(savingSuggestion)} onClick={() => void saveAutoSuggestion(item)} className="shrink-0 gap-2">{savingSuggestion === item.sourceId ? 'Saving…' : <><CheckCircle2 className="h-4 w-4" /> Approve mapping</>}</Button>
              </div>;
            })}
          </div> : <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">Choose Budget head or Vendor above, then select Auto Map & Suggest. Existing active mappings are skipped.</p>}
          {autoSuggestions.length > 0 && <div className="flex justify-end"><Button variant="ghost" size="sm" onClick={() => setAutoSuggestions([])}>Clear suggestions</Button></div>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div><CardTitle className="text-base">Approved mapping register</CardTitle><CardDescription>Mappings are persisted centrally per branch, versioned and audited.</CardDescription></div>
            <div className="relative w-full sm:max-w-xs"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="pl-9" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search source, alias or ledger" /></div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="p-2">Type</th><th className="p-2">SGPC source / aliases</th><th className="p-2">Exact Tally ledger</th><th className="p-2">Version</th><th className="p-2">Status</th><th className="p-2">Action</th></tr></thead>
              <tbody>{filteredMappings.map(mapping => <tr key={mapping.id} className="border-b last:border-0"><td className="p-2 capitalize">{mapping.kind.replace('_', ' ')}</td><td className="p-2"><div className="font-semibold">{mapping.sourceName}</div><div className="text-xs text-muted-foreground">{(mapping.aliases || []).join(', ') || mapping.sourceId}</div></td><td className="p-2 font-medium">{mapping.tallyLedgerName}</td><td className="p-2 tabular-nums">{mapping.version}</td><td className="p-2"><Badge variant={mapping.status === 'active' ? 'default' : 'secondary'}>{mapping.status}</Badge></td><td className="p-2">{mapping.status === 'active' && <Button size="sm" variant="outline" onClick={() => void deactivate(mapping)}>Deactivate</Button>}</td></tr>)}</tbody>
            </table>
          </div>
          {filteredMappings.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">No mappings found for this branch and search.</p>}
        </CardContent>
      </Card>

      <Card className="border-emerald-200">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base"><ShieldCheck className="h-5 w-5 text-emerald-700" /> Exact-ledger reconciliation preview</CardTitle>
          <CardDescription>Every staged Tally line is checked against approved target ledger names. Only exact matches are classified; all other lines remain unmatched and cannot be routed elsewhere.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <div className="space-y-1.5">
              <Label>Fetch only mapped Tally ledgers</Label>
              <Select value={ledgerFilterId || 'ALL'} onValueChange={value => setLedgerFilterId(value === 'ALL' ? '' : value)}>
                <SelectTrigger><SelectValue placeholder="All ledgers (review only)" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All ledgers (review only)</SelectItem>
                  {mappedLedgerOptions.map(ledger => <SelectItem key={ledger.id} value={ledger.id}>{ledger.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <Button variant="outline" onClick={() => void load()} disabled={loading} className="gap-2"><RefreshCw className="h-4 w-4" /> Fetch exact selection</Button>
          </div>
          <div className="flex flex-wrap gap-2"><Badge className="bg-emerald-600">{reconciliation.mappedLines} mapped lines</Badge><Badge variant="destructive">{reconciliation.unmappedLines} unmapped lines</Badge><Badge variant="outline">{vouchers.length} staged vouchers</Badge></div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] text-sm">
              <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="p-2">Date / Voucher</th><th className="p-2">Narration / Party</th><th className="p-2 text-right">Amount</th><th className="p-2">Ledger lines</th><th className="p-2">Routing result</th></tr></thead>
              <tbody>{reconciliation.rows.map(voucher => <tr key={voucher.id} className="border-b last:border-0 align-top"><td className="p-2 whitespace-nowrap">{voucher.date}<div className="font-mono text-xs text-muted-foreground">{voucher.voucherType} · {voucher.voucherNumber}</div></td><td className="p-2"><div className="max-w-[260px] truncate">{voucher.narration || '—'}</div><div className="text-xs text-muted-foreground">{voucher.partyLedger || 'No party ledger'}</div></td><td className="p-2 text-right tabular-nums">{money.format(voucher.amount || 0)}</td><td className="p-2"><div className="space-y-1">{voucher.lineResults.map((line, index) => <div key={index} className="text-xs">{line.ledgerName}: {line.mapping ? <span className="font-semibold text-emerald-700">{line.mapping.sourceName}</span> : <span className="text-amber-700">Unmapped</span>}</div>)}</div></td><td className="p-2">{voucher.unmappedCount === 0 && voucher.partyMapped ? <Badge className="bg-emerald-600"><CheckCircle2 className="mr-1 h-3 w-3" /> All lines mapped</Badge> : <Badge variant="destructive"><AlertTriangle className="mr-1 h-3 w-3" /> Review required</Badge>}</td></tr>)}</tbody>
            </table>
          </div>
          {vouchers.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No staged vouchers are available for this branch yet.</p>}
          <div className="rounded-xl border bg-muted/30 p-3 text-xs text-muted-foreground">This preview performs exact ledger classification, not journal posting. It does not change balances or create Receipt, Payment or Contra vouchers. ERP transaction-level links remain in the existing one-to-one Tally–ERP reconciliation workflow.</div>
          <div className="rounded-xl border bg-muted/30 p-3 text-xs text-muted-foreground">The existing ERP–Tally bridge below compares the unified financial transaction stream, applies exact reference/date/amount matches, and stores confirmed manual links one-to-one on the server. Ambiguous suggestions still require an accountant's confirmation.</div>
          <TallyErpReconciliationBridge transactions={integratedTransactions} />
          <Link href="/dashboard/accounts" className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"><Link2 className="h-4 w-4" /> Open Account Management</Link>
        </CardContent>
      </Card>
    </div>
  );
}
