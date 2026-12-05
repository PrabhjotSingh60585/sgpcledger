'use client';

import * as React from 'react';
import { useState, useMemo } from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, SelectGroup, SelectLabel } from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import {
  Sparkles,
  Download,
  Filter,
  CheckCircle2,
  AlertCircle,
  FileCode,
  Building2,
  Layers,
  Search,
  Check,
  RefreshCw,
  Eye,
  SlidersHorizontal,
  X,
  FileSpreadsheet,
} from 'lucide-react';
import {
  generateInstitutionalCoa,
  buildTallyCoaXml,
  GeneratedCoaLedger,
  CoaGenerationOptions,
} from '@/lib/accounting/coa-generator-service';
import {
  getApprovedPunjabiBudgetHeads,
  computeSmartPunjabiMappings,
  SmartMappingFilter,
  PunjabiBudgetHeadMappingItem,
} from '@/lib/accounting/smart-punjabi-mapping';
import { getStoredTallyAccountMappings, saveTallyAccountMappings, TallyAccountMapping } from '@/lib/tally-account-identity-service';

export function CoaGeneratorDesk() {
  const { toast } = useToast();
  const {
    parties = [],
    employees = [],
    bankDetails = [],
    currentUserProfile,
  } = useData();

  const [activeSubTab, setActiveSubTab] = useState<'smart_mapping' | 'coa_generator'>('smart_mapping');

  // Generator Options
  const [genOptions, setGenOptions] = useState<CoaGenerationOptions>({
    includePunjabiBudget: true,
    includeVendors: true,
    includeStaffPayables: true,
    includeStaffAdvances: true,
    includeBeneficiaries: true,
    includeBankAccounts: true,
    includeStatutoryLiabilities: true,
    includeControlAccounts: true,
  });

  // Smart Mapping State
  const [mappingFilter, setMappingFilter] = useState<SmartMappingFilter>('available_coa_matches');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'income' | 'expense' | 'pl_support'>('all');
  const [mappingSearch, setMappingSearch] = useState('');
  const [previewXmlOpen, setPreviewXmlOpen] = useState(false);
  const [xmlExportMode, setXmlExportMode] = useState<'complete' | 'missing_only' | 'punjabi_budget_only'>('complete');

  // Existing Tally Mappings
  const [existingMappings, setExistingMappings] = useState<TallyAccountMapping[]>(() => {
    return getStoredTallyAccountMappings();
  });

  const handleUpdateHeadMapping = (headCode: string, tallyLedgerName: string, group?: string) => {
    const head = approvedPunjabiHeads.find(h => h.headCode === headCode);
    if (!head) return;

    const newMappings = [...existingMappings];
    const existingIdx = newMappings.findIndex(m => m.erpAccountCode === headCode || m.erpBudgetHeadId === head.headId);

    const now = new Date().toISOString();
    const updatedRecord: TallyAccountMapping = {
      id: existingIdx >= 0 ? newMappings[existingIdx].id : `tally-map-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tallyLedgerName,
      tallyGroup: group || 'Direct Expenses',
      erpAccountId: `acc-${head.headCode.toLowerCase()}`,
      erpAccountName: head.punjabiName,
      erpAccountCode: head.headCode,
      erpBudgetHeadId: head.headId,
      erpBudgetHeadName: head.punjabiName,
      confidence: 1.0,
      matchType: 'manual',
      status: 'approved',
      branchId: currentUserProfile?.branchId || 'main',
      financialYear: 'ALL',
      createdAt: existingIdx >= 0 ? newMappings[existingIdx].createdAt : now,
      updatedAt: now,
    };

    if (existingIdx >= 0) {
      newMappings[existingIdx] = updatedRecord;
    } else {
      newMappings.push(updatedRecord);
    }

    saveTallyAccountMappings(newMappings);
    setExistingMappings(newMappings);
    toast({
      title: 'Mapping Saved',
      description: `Mapped ${head.punjabiName} to Tally ledger "${tallyLedgerName}".`,
    });
  };

  const handleConfirmAllAvailable = () => {
    const availableItems = mappingRows.filter(r => r.status === 'Available' && r.tallyLedgerName);
    if (availableItems.length === 0) {
      toast({
        title: 'No Available Matches',
        description: 'All compatible heads are already mapped or have no matches.',
      });
      return;
    }

    const newMappings = [...existingMappings];
    const now = new Date().toISOString();

    availableItems.forEach(head => {
      const existingIdx = newMappings.findIndex(m => m.erpAccountCode === head.headCode || m.erpBudgetHeadId === head.headId);
      const updatedRecord: TallyAccountMapping = {
        id: existingIdx >= 0 ? newMappings[existingIdx].id : `tally-map-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        tallyLedgerName: head.tallyLedgerName!,
        tallyGroup: head.tallyGroup || 'Direct Expenses',
        erpAccountId: `acc-${head.headCode.toLowerCase()}`,
        erpAccountName: head.punjabiName,
        erpAccountCode: head.headCode,
        erpBudgetHeadId: head.headId,
        erpBudgetHeadName: head.punjabiName,
        confidence: head.matchScore || 0.95,
        matchType: 'manual',
        status: 'approved',
        branchId: currentUserProfile?.branchId || 'main',
        financialYear: 'ALL',
        createdAt: existingIdx >= 0 ? newMappings[existingIdx].createdAt : now,
        updatedAt: now,
      };

      if (existingIdx >= 0) {
        newMappings[existingIdx] = updatedRecord;
      } else {
        newMappings.push(updatedRecord);
      }
    });

    saveTallyAccountMappings(newMappings);
    setExistingMappings(newMappings);
    toast({
      title: 'Batch Mapping Complete',
      description: `Successfully mapped ${availableItems.length} Punjabi budget heads to candidate Tally ledgers.`,
    });
  };

  // Generate COA Data
  const { ledgers, summary } = useMemo(() => {
    return generateInstitutionalCoa({
      parties,
      employees,
      bankDetails,
      existingTallyLedgers: existingMappings.map(m => ({ name: m.tallyLedgerName, group: m.tallyGroup })),
      options: genOptions,
    });
  }, [parties, employees, bankDetails, existingMappings, genOptions]);

  // Approved Punjabi Budget Heads
  const approvedPunjabiHeads = useMemo(() => {
    return getApprovedPunjabiBudgetHeads();
  }, []);

  // Compute Smart Mappings
  const { items: mappingRows, stats, unusedTallyLedgers } = useMemo(() => {
    return computeSmartPunjabiMappings({
      punjabiBudgetHeads: approvedPunjabiHeads,
      tallyLedgers: existingMappings.map(m => ({ name: m.tallyLedgerName, group: m.tallyGroup })),
      existingMappings,
      activeFilter: mappingFilter,
      activeCategory: categoryFilter,
      searchQuery: mappingSearch,
    });
  }, [approvedPunjabiHeads, existingMappings, mappingFilter, categoryFilter, mappingSearch]);

  const companyName = currentUserProfile?.branchName || 'SGPC Institutional Unit';

  const generatedXml = useMemo(() => {
    return buildTallyCoaXml({
      ledgers,
      companyName,
      exportMode: xmlExportMode,
    });
  }, [ledgers, companyName, xmlExportMode]);

  const handleDownloadXml = (mode: 'complete' | 'missing_only' | 'punjabi_budget_only' = 'complete') => {
    try {
      const xml = buildTallyCoaXml({
        ledgers,
        companyName,
        exportMode: mode,
      });

      const blob = new Blob([xml], { type: 'application/xml;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `SGPC_Tally_COA_${mode.toUpperCase()}_${new Date().toISOString().slice(0, 10)}.xml`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast({
        title: 'Tally COA XML Exported',
        description: `Exported ${mode === 'missing_only' ? summary.newLedgersCount : ledgers.length} ledgers with Punjabi Unicode preservation.`,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Export Failed',
        description: err.message || 'Could not export Tally XML.',
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* HEADER SECTION */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-3xl border border-slate-200/80 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-black text-slate-900 tracking-tight">Smart Punjabi Account Mapping & COA Generator</h2>
            <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300 font-mono text-[10px]">
              Tally v3.0 Compatible
            </Badge>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Display original Punjabi budget heads, prevent English transliterations, and generate complete institutional accounting masters for Tally.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setPreviewXmlOpen(true)}
            className="h-9 rounded-xl text-xs font-bold gap-1.5"
          >
            <Eye className="h-3.5 w-3.5 text-slate-500" />
            Preview XML
          </Button>

          <Button
            size="sm"
            onClick={() => handleDownloadXml('complete')}
            className="h-9 rounded-xl text-xs font-black bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white gap-1.5 shadow-sm"
          >
            <Download className="h-3.5 w-3.5" />
            Export Tally XML
          </Button>
        </div>
      </div>

      {/* TOP TABS: SMART MAPPING vs COA GENERATOR */}
      <Tabs value={activeSubTab} onValueChange={(v: any) => setActiveSubTab(v)} className="space-y-4">
        <TabsList aria-label="Tally mapping and chart of accounts workspaces" className="bg-slate-100 p-1.5 rounded-2xl border border-slate-200 flex w-full flex-nowrap gap-1 overflow-x-auto whitespace-nowrap [scrollbar-width:thin]">
          <TabsTrigger
            value="smart_mapping"
            className="rounded-xl font-black text-xs uppercase px-5 py-2 data-[state=active]:bg-white data-[state=active]:text-orange-600"
          >
            <Sparkles className="h-3.5 w-3.5 mr-2" />
            Smart Account Mapping (Punjabi Heads)
          </TabsTrigger>
          <TabsTrigger
            value="coa_generator"
            className="rounded-xl font-black text-xs uppercase px-5 py-2 data-[state=active]:bg-white data-[state=active]:text-orange-600"
          >
            <Layers className="h-3.5 w-3.5 mr-2" />
            COA Generator ({summary.totalSelectedRecords} Masters)
          </TabsTrigger>
        </TabsList>

        {/* =========================================================================
            SUB-TAB 1: SMART ACCOUNT MAPPING (PUNJABI BUDGET HEADS ONLY)
           ========================================================================= */}
        <TabsContent value="smart_mapping" className="space-y-4 m-0">
          {/* STATS CARDS */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <Card className="rounded-2xl border-slate-200/80 shadow-none">
              <CardContent className="p-3.5">
                <span className="text-[10px] font-bold text-slate-500 uppercase">Budget Heads</span>
                <div className="text-xl font-black text-slate-900 mt-0.5">{stats.totalBudgetHeads}</div>
                <span className="text-[10px] text-slate-400">Approved ERP Heads</span>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-emerald-200/80 bg-emerald-50/20 shadow-none">
              <CardContent className="p-3.5">
                <span className="text-[10px] font-bold text-emerald-700 uppercase">Mapped</span>
                <div className="text-xl font-black text-emerald-800 mt-0.5">{stats.mappedCount}</div>
                <span className="text-[10px] text-emerald-600">Active in Tally</span>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-amber-200/80 bg-amber-50/20 shadow-none">
              <CardContent className="p-3.5">
                <span className="text-[10px] font-bold text-amber-700 uppercase">Available Matches</span>
                <div className="text-xl font-black text-amber-800 mt-0.5">{stats.availableMatchesCount}</div>
                <span className="text-[10px] text-amber-600">Compatible Candidates</span>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-rose-200/80 bg-rose-50/20 shadow-none">
              <CardContent className="p-3.5">
                <span className="text-[10px] font-bold text-rose-700 uppercase">Missing in Tally</span>
                <div className="text-xl font-black text-rose-800 mt-0.5">{stats.missingInTallyCount}</div>
                <span className="text-[10px] text-rose-600">Requires Generation</span>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-indigo-200/80 bg-indigo-50/20 shadow-none">
              <CardContent className="p-3.5">
                <span className="text-[10px] font-bold text-indigo-700 uppercase">Unused Tally</span>
                <div className="text-xl font-black text-indigo-800 mt-0.5">{stats.unusedTallyCount}</div>
                <span className="text-[10px] text-indigo-600">Unmapped Imported</span>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-slate-200/80 shadow-none">
              <CardContent className="p-3.5">
                <span className="text-[10px] font-bold text-slate-500 uppercase">Conflicts</span>
                <div className="text-xl font-black text-slate-700 mt-0.5">{stats.duplicateMappingCount}</div>
                <span className="text-[10px] text-slate-400">Duplicate Mappings</span>
              </CardContent>
            </Card>
          </div>

          {/* FILTER BAR */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[220px]">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <Input
                  value={mappingSearch}
                  onChange={e => setMappingSearch(e.target.value)}
                  placeholder="ਖੋਜੋ / Search Punjabi head..."
                  className="pl-8 h-9 text-xs rounded-xl"
                />
              </div>

              <Select value={mappingFilter} onValueChange={(v: any) => setMappingFilter(v)}>
                <SelectTrigger className="h-9 rounded-xl text-xs w-[190px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="available_coa_matches" className="text-xs font-bold text-amber-700">
                    ⭐ Available COA Matches
                  </SelectItem>
                  <SelectItem value="all_budget_heads" className="text-xs">All Budget Heads</SelectItem>
                  <SelectItem value="income_heads" className="text-xs">Income Heads</SelectItem>
                  <SelectItem value="expenditure_heads" className="text-xs">Expenditure Heads</SelectItem>
                  <SelectItem value="mapped" className="text-xs">Mapped Only</SelectItem>
                  <SelectItem value="unmapped" className="text-xs">Unmapped Only</SelectItem>
                  <SelectItem value="missing_in_tally" className="text-xs">Missing in Tally</SelectItem>
                  <SelectItem value="has_activity" className="text-xs">With Transaction Activity</SelectItem>
                  <SelectItem value="zero_activity" className="text-xs">Zero Activity</SelectItem>
                </SelectContent>
              </Select>

              <Select value={categoryFilter} onValueChange={(v: any) => setCategoryFilter(v)}>
                <SelectTrigger className="h-9 rounded-xl text-xs w-[140px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" className="text-xs">All Categories</SelectItem>
                  <SelectItem value="income" className="text-xs">Income</SelectItem>
                  <SelectItem value="expense" className="text-xs">Expense</SelectItem>
                  <SelectItem value="pl_support" className="text-xs">P/L Support</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-2">
              {stats.availableMatchesCount > 0 && (
                <Button
                  size="sm"
                  onClick={handleConfirmAllAvailable}
                  className="rounded-xl font-bold text-xs bg-amber-600 hover:bg-amber-700 text-white h-9 px-3 gap-1.5 shadow-sm"
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-200" />
                  Map All Available ({stats.availableMatchesCount})
                </Button>
              )}
              <div className="text-[11px] text-slate-500 font-medium">
                Showing <strong className="text-slate-800">{mappingRows.length}</strong> heads
              </div>
            </div>
          </div>

          {/* TABLE */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table aria-label="Approved Punjabi budget head to Tally ledger mappings" className="w-full min-w-[980px] text-left text-xs">
                <caption className="sr-only">Mapping status and Tally ledger assignments for approved Punjabi ERP budget heads.</caption>
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-[10px] uppercase font-black text-slate-600">
                    <th scope="col" className="py-3 px-4">Code</th>
                    <th scope="col" className="py-3 px-4 font-black text-slate-900">Approved Budget Head (ਪੰਜਾਬੀ ਬਜਟ ਮੱਦ)</th>
                    <th scope="col" className="py-3 px-4">Accounting Category</th>
                    <th scope="col" className="py-3 px-4">Tally Ledger</th>
                    <th scope="col" className="py-3 px-4">Mapping Status</th>
                    <th scope="col" className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {mappingRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400 font-medium text-xs">
                        No budget heads matching the selected filter.
                      </td>
                    </tr>
                  ) : (
                    mappingRows.map((head, idx) => (
                      <tr key={head.headId} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-slate-600">{head.headCode}</td>
                        <td className="py-3 px-4">
                          {/* PURE PUNJABI UNICODE DISPLAY ONLY */}
                          <span className="font-bold text-slate-900 text-sm tracking-wide">
                            {head.punjabiName}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <Badge
                            variant="outline"
                            className={`text-[9px] font-bold ${
                              head.category === 'income'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            {head.category === 'income' ? 'Direct Income' : 'Direct/Indirect Expense'}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-700 min-w-[200px]">
                          {head.status === 'Mapped' ? (
                            <div className="flex items-center gap-1.5 font-bold text-slate-900">
                              <span>{head.tallyLedgerName}</span>
                              <Badge variant="outline" className="text-[9px] text-slate-500 font-mono">
                                {head.tallyGroup || 'Tally'}
                              </Badge>
                            </div>
                          ) : (
                            <Select
                              value={head.tallyLedgerName || ''}
                              onValueChange={(val) => {
                                const cand = head.probableCandidates?.find(c => c.ledgerName === val);
                                handleUpdateHeadMapping(head.headCode, val, cand?.group);
                              }}
                            >
                              <SelectTrigger aria-label={`Choose a Tally ledger for ${head.headCode} ${head.punjabiName}`} className="h-8 w-full max-w-xs text-xs font-semibold rounded-xl border-slate-300 bg-white">
                                <SelectValue placeholder="Select from probable Tally ledgers..." />
                              </SelectTrigger>
                              <SelectContent className="max-h-64">
                                {head.probableCandidates && head.probableCandidates.length > 0 ? (
                                  <SelectGroup>
                                    <SelectLabel className="text-[10px] font-black uppercase text-amber-700 bg-amber-50 py-1 px-2 rounded">
                                      ✨ Top {head.probableCandidates.length} Probable Matches
                                    </SelectLabel>
                                    {head.probableCandidates.map(c => (
                                      <SelectItem key={c.ledgerName} value={c.ledgerName} className="text-xs font-medium">
                                        ⭐ {c.ledgerName} ({Math.round(c.score * 100)}%)
                                      </SelectItem>
                                    ))}
                                  </SelectGroup>
                                ) : null}

                                <SelectGroup>
                                  <SelectLabel className="text-[10px] font-black uppercase text-slate-500 bg-slate-50 py-1 px-2 rounded">
                                    All Imported Tally Ledgers
                                  </SelectLabel>
                                  {existingMappings.map(m => (
                                    <SelectItem key={m.id} value={m.tallyLedgerName} className="text-xs">
                                      {m.tallyLedgerName} {m.tallyGroup ? `(${m.tallyGroup})` : ''}
                                    </SelectItem>
                                  ))}
                                </SelectGroup>
                              </SelectContent>
                            </Select>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {head.status === 'Mapped' && (
                            <Badge className="bg-emerald-100 text-emerald-800 border-none font-bold text-[10px] gap-1">
                              <CheckCircle2 className="h-3 w-3" />
                              Mapped
                            </Badge>
                          )}
                          {head.status === 'Available' && (
                            <Badge className="bg-amber-100 text-amber-800 border-none font-bold text-[10px] gap-1">
                              <Sparkles className="h-3 w-3" />
                              Available Match ({Math.round((head.matchScore || 0) * 100)}%)
                            </Badge>
                          )}
                          {head.status === 'Missing' && (
                            <Badge className="bg-rose-100 text-rose-800 border-none font-bold text-[10px] gap-1">
                              <AlertCircle className="h-3 w-3" />
                              Missing in Tally
                            </Badge>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {head.status === 'Available' && (
                            <Button
                              size="sm"
                              variant="outline"
                              aria-label={`Confirm Tally mapping for ${head.headCode} ${head.punjabiName}`}
                              onClick={() => {
                                if (head.tallyLedgerName) {
                                  handleUpdateHeadMapping(head.headCode, head.tallyLedgerName, head.tallyGroup);
                                }
                              }}
                              className="h-7 px-2.5 rounded-lg text-[10px] font-bold text-amber-700 border-amber-300 hover:bg-amber-50"
                            >
                              Confirm
                            </Button>
                          )}
                          {head.status === 'Missing' && (
                            <Button
                              size="sm"
                              variant="outline"
                              aria-label={`Generate a Tally ledger for missing budget head ${head.headCode} ${head.punjabiName}`}
                              onClick={() => {
                                setActiveSubTab('coa_generator');
                              }}
                              className="h-7 px-2.5 rounded-lg text-[10px] font-bold text-rose-700 border-rose-300 hover:bg-rose-50"
                            >
                              Generate
                            </Button>
                          )}
                          {head.status === 'Mapped' && (
                            <span className="text-[10px] text-emerald-600 font-mono">Active</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>

        {/* =========================================================================
            SUB-TAB 2: COA GENERATOR (INSTITUTIONAL ACCOUNTING MASTERS)
           ========================================================================= */}
        <TabsContent value="coa_generator" className="space-y-4 m-0">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* CONFIGURATION CARDS */}
            <div className="lg:col-span-1 space-y-4">
              <Card className="rounded-3xl border-slate-200">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-black text-slate-800 uppercase tracking-wider">
                    Source Master Selection
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Select ERP directories to include in generated Tally Chart of Accounts.
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-2.5 text-xs">
                  <label className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                    <div>
                      <div className="font-bold text-slate-900">Approved Punjabi Budget Heads</div>
                      <div className="text-[10px] text-slate-500">Original Punjabi Income & Expense Heads</div>
                    </div>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {summary.punjabiBudgetCount}
                    </Badge>
                  </label>

                  <label className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                    <div>
                      <div className="font-bold text-slate-900">Vendor Master</div>
                      <div className="text-[10px] text-slate-500">Sundry Creditors with GSTIN / PAN</div>
                    </div>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {summary.vendorCount}
                    </Badge>
                  </label>

                  <label className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                    <div>
                      <div className="font-bold text-slate-900">Staff Payables & Advances</div>
                      <div className="text-[10px] text-slate-500">Staff liabilities and advance assets</div>
                    </div>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {summary.staffPayableCount + summary.staffAdvanceCount}
                    </Badge>
                  </label>

                  <label className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                    <div>
                      <div className="font-bold text-slate-900">Bank Accounts & FDRs</div>
                      <div className="text-[10px] text-slate-500">Management & institutional accounts</div>
                    </div>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {summary.bankCount}
                    </Badge>
                  </label>

                  <label className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                    <div>
                      <div className="font-bold text-slate-900">Statutory Liabilities</div>
                      <div className="text-[10px] text-slate-500">EPF, ESI, TDS liability ledgers</div>
                    </div>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {summary.statutoryCount}
                    </Badge>
                  </label>

                  <label className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                    <div>
                      <div className="font-bold text-slate-900">System Control Accounts</div>
                      <div className="text-[10px] text-slate-500">Cash custody and clearing accounts</div>
                    </div>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {summary.controlCount}
                    </Badge>
                  </label>

                  <div className="pt-2">
                    <Button
                      onClick={() => handleDownloadXml('complete')}
                      className="w-full h-10 rounded-xl bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white font-black text-xs uppercase tracking-wider gap-2 shadow-sm"
                    >
                      <Download className="h-4 w-4" />
                      Generate & Export Full COA XML
                    </Button>

                    <Button
                      variant="outline"
                      onClick={() => handleDownloadXml('missing_only')}
                      className="w-full h-9 rounded-xl text-xs font-bold mt-2 text-slate-700"
                    >
                      Export Missing Ledgers Only ({summary.newLedgersCount})
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* PREVIEW TABLE */}
            <div className="lg:col-span-2">
              <Card className="rounded-3xl border-slate-200 overflow-hidden">
                <CardHeader className="pb-3 border-b border-slate-100 flex flex-row items-center justify-between">
                  <div>
                    <CardTitle className="text-sm font-black text-slate-800 uppercase tracking-wider">
                      Generated Ledger Preview ({ledgers.length})
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Validated accounting classification and Tally parent group mapping.
                    </CardDescription>
                  </div>

                  <Badge variant="outline" className="bg-slate-100 text-slate-700 font-mono text-[10px]">
                    New: {summary.newLedgersCount} · Existing: {summary.existingLedgersCount}
                  </Badge>
                </CardHeader>

                <div className="max-h-[500px] overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase font-black text-slate-600 sticky top-0">
                        <th className="py-2.5 px-3">Sr.</th>
                        <th className="py-2.5 px-3">Ledger Name</th>
                        <th className="py-2.5 px-3">Parent Group</th>
                        <th className="py-2.5 px-3">Type</th>
                        <th className="py-2.5 px-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {ledgers.map((l, idx) => (
                        <tr key={l.id} className="hover:bg-slate-50/60">
                          <td className="py-2 px-3 text-slate-400 font-mono text-[11px]">{idx + 1}</td>
                          <td className="py-2 px-3 font-bold text-slate-900">
                            {l.ledgerName}
                          </td>
                          <td className="py-2 px-3 text-slate-600 font-mono text-[11px]">{l.parentGroup}</td>
                          <td className="py-2 px-3">
                            <Badge variant="outline" className="text-[9px] font-mono">
                              {l.sourceType}
                            </Badge>
                          </td>
                          <td className="py-2 px-3">
                            {l.generationStatus === 'new' ? (
                              <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-bold">
                                New
                              </Badge>
                            ) : (
                              <Badge className="bg-slate-100 text-slate-600 border-none text-[9px]">
                                In Tally
                              </Badge>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {/* XML PREVIEW DIALOG */}
      <Dialog open={previewXmlOpen} onOpenChange={setPreviewXmlOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-black uppercase text-slate-800 flex items-center gap-2">
              <FileCode className="h-5 w-5 text-orange-600" />
              Tally XML Interchange Preview
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 font-medium">
              Verified Tally XML structure with complete Punjabi Unicode preservation.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-hidden my-2">
            <pre className="p-3 bg-slate-900 text-emerald-400 font-mono text-[11px] rounded-xl overflow-y-auto max-h-[50vh] whitespace-pre-wrap">
              {generatedXml}
            </pre>
          </div>

          <DialogFooter className="flex justify-between items-center gap-2 pt-2">
            <div className="text-[11px] text-slate-500 font-medium">
              Encoding: UTF-8 · Valid Tally ENVELOPE structure
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setPreviewXmlOpen(false)} className="rounded-xl text-xs h-9">
                Close
              </Button>
              <Button
                onClick={() => {
                  handleDownloadXml(xmlExportMode);
                  setPreviewXmlOpen(false);
                }}
                className="rounded-xl text-xs h-9 bg-orange-600 hover:bg-orange-700 text-white font-bold gap-1"
              >
                <Download className="h-3.5 w-3.5" />
                Download XML
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
