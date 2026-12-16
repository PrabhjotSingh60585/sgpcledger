'use client';

import * as React from 'react';
import type { BudgetDocument, BudgetMasterHead } from '@/types/budget-builder';
import { SGPC_OFFICIAL_ACCOUNT_HEADS } from '@/app/dashboard/budgets/budget-master-heads';
import {
  buildConsolidatedBudgetMatrix,
  fromBudgetPaise,
  PROPOSED_BUDGET_GROUPS,
  resolveHeadGroupId,
  type BranchAllocationPolicy,
  type BranchHeadAssignment,
} from '@/lib/budget-master-consolidation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import {
  Building2,
  CheckCircle2,
  FolderTree,
  Layers,
  Plus,
  Send,
  ShieldCheck,
} from 'lucide-react';

const inr = (n: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(n) ? n : 0);

interface AdminBudgetControlPanelProps {
  allBudgets: BudgetDocument[];
  branches: Array<{ branchId: string; branchName: string }>;
  financialYear: string;
  onNavigateTab: (tab: string) => void;
  currentUserId: string;
}

const ALLOCATION_POLICY_STORAGE_KEY = 'sgpc_budget_branch_allocation_policy_v1';
const CUSTOM_HEADS_STORAGE_KEY = 'sgpc_budget_custom_master_heads_v1';

export function AdminBudgetControlPanel({
  allBudgets,
  branches,
  financialYear,
  onNavigateTab,
  currentUserId,
}: AdminBudgetControlPanelProps) {
  const { toast } = useToast();
  const [subView, setSubView] = React.useState<'matrix' | 'master' | 'allocation'>('matrix');
  const [scenario, setScenario] = React.useState<'demandNextYear' | 'proposedAmount' | 'approvedAmount' | 'actual'>('proposedAmount');
  const [selectedBranchForAlloc, setSelectedBranchForAlloc] = React.useState<string>(branches[0]?.branchId || '');

  const [customHeads, setCustomHeads] = React.useState<Array<BudgetMasterHead & { groupId?: string }>>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(CUSTOM_HEADS_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const masterCatalog = React.useMemo(
    () => [...SGPC_OFFICIAL_ACCOUNT_HEADS, ...customHeads],
    [customHeads]
  );

  const [policy, setPolicy] = React.useState<BranchAllocationPolicy>(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem(`${ALLOCATION_POLICY_STORAGE_KEY}_${financialYear}`);
        if (raw) return JSON.parse(raw);
      } catch {
        // fallback below
      }
    }
    const assignments: Record<string, BranchHeadAssignment[]> = {};
    for (const br of branches) {
      assignments[br.branchId] = SGPC_OFFICIAL_ACCOUNT_HEADS.map((h) => ({
        branchId: br.branchId,
        headId: h.headId,
        included: true,
        required: false,
      }));
    }
    return {
      policyId: `POL-${financialYear}`,
      financialYear,
      version: 1,
      published: false,
      assignments,
    };
  });

  // New custom head state
  const [newCode, setNewCode] = React.useState('');
  const [newEnglish, setNewEnglish] = React.useState('');
  const [newPunjabi, setNewPunjabi] = React.useState('');
  const [newGroupId, setNewGroupId] = React.useState(PROPOSED_BUDGET_GROUPS[4]?.groupId || 'GRP-EXP-01');

  const matrix = React.useMemo(
    () =>
      buildConsolidatedBudgetMatrix({
        masterCatalog,
        groups: PROPOSED_BUDGET_GROUPS,
        budgets: allBudgets,
        branches,
        financialYear,
        scenario,
        policy: policy.published ? policy : null,
      }),
    [masterCatalog, allBudgets, branches, financialYear, scenario, policy]
  );

  const handleAddMasterHead = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCode.trim() || !newEnglish.trim()) {
      toast({ variant: 'destructive', title: 'Missing Fields', description: 'Provide a unique head code and English name.' });
      return;
    }
    const codeUpper = newCode.trim().toUpperCase();
    if (masterCatalog.some((h) => h.headCode.toUpperCase() === codeUpper)) {
      toast({ variant: 'destructive', title: 'Duplicate Code', description: `Head code ${codeUpper} already exists in central master.` });
      return;
    }
    const grp = PROPOSED_BUDGET_GROUPS.find((g) => g.groupId === newGroupId) || PROPOSED_BUDGET_GROUPS[4];
    const created: BudgetMasterHead & { groupId?: string } = {
      headId: `hd_custom_${codeUpper.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      headCode: codeUpper,
      punjabiName: newPunjabi.trim() || newEnglish.trim(),
      englishName: newEnglish.trim(),
      category: grp.category,
      subCategory: grp.englishName,
      groupId: grp.groupId,
      active: true,
      sortOrder: masterCatalog.length + 1,
      openingBalanceAllowed: true,
      quarterWiseBudgetAllowed: true,
      actualTransactionsAllowed: true,
      remarks: 'Added by Central Admin',
    };
    const nextCustom = [...customHeads, created];
    setCustomHeads(nextCustom);
    if (typeof window !== 'undefined') {
      localStorage.setItem(CUSTOM_HEADS_STORAGE_KEY, JSON.stringify(nextCustom));
    }
    setNewCode('');
    setNewEnglish('');
    setNewPunjabi('');
    toast({
      title: 'Central Master Head Added',
      description: `${created.headCode} (${created.englishName}) added to ${grp.englishName}. It remains unallocated until published to branches.`,
    });
  };

  const toggleHeadForBranch = (branchId: string, headId: string, included: boolean) => {
    setPolicy((prev) => {
      const current = prev.assignments[branchId] || [];
      const exists = current.find((a) => a.headId === headId);
      const nextList = exists
        ? current.map((a) => (a.headId === headId ? { ...a, included } : a))
        : [...current, { branchId, headId, included, required: false }];
      return {
        ...prev,
        assignments: { ...prev.assignments, [branchId]: nextList },
      };
    });
  };

  const handlePublishAllocation = () => {
    const nextPolicy: BranchAllocationPolicy = {
      ...policy,
      version: policy.published ? policy.version + 1 : policy.version,
      published: true,
      publishedAt: new Date().toISOString(),
      publishedBy: currentUserId,
    };
    setPolicy(nextPolicy);
    if (typeof window !== 'undefined') {
      localStorage.setItem(`${ALLOCATION_POLICY_STORAGE_KEY}_${financialYear}`, JSON.stringify(nextPolicy));
    }
    toast({
      title: `Allocation Policy v${nextPolicy.version} Published`,
      description: `Permitted head list for ${financialYear} published across ${branches.length} branch(es).`,
    });
  };

  const activeBranchAssignments = React.useMemo(() => {
    const map = new Map<string, BranchHeadAssignment>();
    (policy.assignments[selectedBranchForAlloc] || []).forEach((a) => map.set(a.headId, a));
    return map;
  }, [policy, selectedBranchForAlloc]);

  return (
    <Card className="rounded-3xl border shadow-sm">
      <CardHeader className="pb-3 border-b">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-lg font-black flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-indigo-600" />
              Central Budget Control 4.0 — {financialYear}
            </CardTitle>
            <CardDescription>
              16 consolidation groups · {masterCatalog.length} master heads (77 official + {customHeads.length} custom) · Branch allocation & consolidated matrix
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button size="sm" variant="outline" onClick={() => onNavigateTab('preparation')}>4. Demand Review</Button>
            <Button size="sm" variant="outline" onClick={() => onNavigateTab('approved')}>5. Sanction Register</Button>
            <Button size="sm" variant="outline" onClick={() => onNavigateTab('utilisation')}>6. Utilization</Button>
            <Button size="sm" variant="outline" onClick={() => onNavigateTab('preview')}>7. Reports</Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-4 space-y-4">
        <Tabs value={subView} onValueChange={(v) => setSubView(v as 'matrix' | 'master' | 'allocation')}>
          <TabsList className="grid grid-cols-3 w-full max-w-2xl">
            <TabsTrigger value="matrix" className="text-xs font-bold">
              <Layers className="h-3.5 w-3.5 mr-1.5" /> 1. Group × Branch Matrix
            </TabsTrigger>
            <TabsTrigger value="master" className="text-xs font-bold">
              <FolderTree className="h-3.5 w-3.5 mr-1.5" /> 2. Central Master ({masterCatalog.length})
            </TabsTrigger>
            <TabsTrigger value="allocation" className="text-xs font-bold">
              <Building2 className="h-3.5 w-3.5 mr-1.5" /> 3. Branch Allocation (v{policy.version})
            </TabsTrigger>
          </TabsList>

          {/* 1. Consolidated Group × Head × Branch Matrix */}
          <TabsContent value="matrix" className="space-y-4 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-600">Measure:</span>
                <Select value={scenario} onValueChange={(v) => setScenario(v as typeof scenario)}>
                  <SelectTrigger className="w-[210px] h-9 text-xs font-bold">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="demandNextYear">Next-Year Demand</SelectItem>
                    <SelectItem value="proposedAmount">Proposed Budget</SelectItem>
                    <SelectItem value="approvedAmount">Sanctioned / Approved</SelectItem>
                    <SelectItem value="actual">Confirmed Actuals</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Badge variant="outline">Income: {inr(fromBudgetPaise(matrix.categoryTotalsPaise.income))}</Badge>
                <Badge variant="outline">P/L Support: {inr(fromBudgetPaise(matrix.categoryTotalsPaise.pl_support))}</Badge>
                <Badge className="bg-slate-900 text-white">Expense Total: {inr(fromBudgetPaise(matrix.categoryTotalsPaise.expense))}</Badge>
                <Badge variant={matrix.certified ? 'secondary' : 'destructive'}>
                  {matrix.certified ? 'Complete Coverage' : `${matrix.missingBranches.length} Pending/Missing Branch(es)`}
                </Badge>
              </div>
            </div>

            <div className="overflow-x-auto rounded-2xl border">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="font-black text-[11px] uppercase min-w-[260px]">Group / Head</TableHead>
                    {matrix.branches.slice(0, 8).map((br) => (
                      <TableHead key={br.branchId} className="text-right font-black text-[11px] uppercase min-w-[110px]">
                        {br.branchName}
                      </TableHead>
                    ))}
                    <TableHead className="text-right font-black text-[11px] uppercase min-w-[130px]">Consolidated</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {matrix.groups.map((sec) => (
                    <React.Fragment key={sec.group.groupId}>
                      <TableRow className="bg-slate-100/80 font-black">
                        <TableCell>
                          <span className="text-xs text-slate-900">{sec.group.englishName}</span>
                          <span className="ml-2 text-[10px] text-slate-500">({sec.heads.length} heads)</span>
                        </TableCell>
                        {matrix.branches.slice(0, 8).map((br) => (
                          <TableCell key={br.branchId} className="text-right text-xs">
                            {inr(fromBudgetPaise(sec.byBranchTotalPaise[br.branchId] || 0))}
                          </TableCell>
                        ))}
                        <TableCell className="text-right text-xs font-black text-indigo-800">
                          {inr(fromBudgetPaise(sec.groupTotalPaise))}
                        </TableCell>
                      </TableRow>
                      {sec.heads.map((h) => (
                        <TableRow key={h.headId} className="text-xs">
                          <TableCell className="pl-6">
                            <span className="font-mono text-[10px] text-slate-500 mr-1.5">{h.headCode}</span>
                            <span>{h.englishName}</span>
                          </TableCell>
                          {matrix.branches.slice(0, 8).map((br) => {
                            const cell = h.byBranch[br.branchId];
                            return (
                              <TableCell key={br.branchId} className="text-right">
                                {cell?.state === 'NA' ? (
                                  <span className="text-slate-400">N/A</span>
                                ) : cell?.state === 'PENDING' ? (
                                  <span className="text-amber-600 font-semibold">Pending</span>
                                ) : (
                                  inr(fromBudgetPaise(cell?.amountPaise || 0))
                                )}
                              </TableCell>
                            );
                          })}
                          <TableCell className="text-right font-bold">{inr(fromBudgetPaise(h.totalPaise))}</TableCell>
                        </TableRow>
                      ))}
                    </React.Fragment>
                  ))}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          {/* 2. Central Budget Master */}
          <TabsContent value="master" className="space-y-4 pt-3">
            <form onSubmit={handleAddMasterHead} className="grid grid-cols-1 md:grid-cols-5 gap-2 p-3 rounded-2xl border bg-slate-50">
              <Input placeholder="Code (e.g. EXP-62)" value={newCode} onChange={(e) => setNewCode(e.target.value)} className="h-9 text-xs" />
              <Input placeholder="English Head Name" value={newEnglish} onChange={(e) => setNewEnglish(e.target.value)} className="h-9 text-xs" />
              <Input placeholder="Punjabi Name (optional)" value={newPunjabi} onChange={(e) => setNewPunjabi(e.target.value)} className="h-9 text-xs" />
              <Select value={newGroupId} onValueChange={setNewGroupId}>
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PROPOSED_BUDGET_GROUPS.map((g) => (
                    <SelectItem key={g.groupId} value={g.groupId}>{g.englishName}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button type="submit" size="sm" className="h-9 text-xs font-bold">
                <Plus className="h-3.5 w-3.5 mr-1" /> Add Master Head
              </Button>
            </form>

            <div className="max-h-[420px] overflow-y-auto rounded-2xl border">
              <Table>
                <TableHeader className="bg-slate-50 sticky top-0">
                  <TableRow>
                    <TableHead className="text-[11px] font-black uppercase">Code</TableHead>
                    <TableHead className="text-[11px] font-black uppercase">Group</TableHead>
                    <TableHead className="text-[11px] font-black uppercase">English Name</TableHead>
                    <TableHead className="text-[11px] font-black uppercase">Punjabi Name</TableHead>
                    <TableHead className="text-[11px] font-black uppercase">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {masterCatalog.map((h) => {
                    const gId = resolveHeadGroupId(h as BudgetMasterHead & { groupId?: string });
                    const grp = PROPOSED_BUDGET_GROUPS.find((g) => g.groupId === gId);
                    return (
                      <TableRow key={h.headId} className="text-xs">
                        <TableCell className="font-mono font-bold">{h.headCode}</TableCell>
                        <TableCell>{grp?.englishName || gId}</TableCell>
                        <TableCell className="font-semibold">{h.englishName}</TableCell>
                        <TableCell>{h.punjabiName}</TableCell>
                        <TableCell><Badge variant={h.active ? 'secondary' : 'outline'}>{h.active ? 'Active' : 'Retired'}</Badge></TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          {/* 3. Branch Head Allocation Register */}
          <TabsContent value="allocation" className="space-y-4 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-600">Target Branch:</span>
                <Select value={selectedBranchForAlloc} onValueChange={setSelectedBranchForAlloc}>
                  <SelectTrigger className="w-[260px] h-9 text-xs font-bold">
                    <SelectValue placeholder="Select branch" />
                  </SelectTrigger>
                  <SelectContent>
                    {branches.map((br) => (
                      <SelectItem key={br.branchId} value={br.branchId}>{br.branchName}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={policy.published ? 'secondary' : 'outline'}>
                  {policy.published ? (
                    <span className="flex items-center gap-1"><CheckCircle2 className="h-3 w-3 text-emerald-600" /> Published v{policy.version}</span>
                  ) : 'Draft Policy'}
                </Badge>
                <Button size="sm" onClick={handlePublishAllocation} className="h-9 text-xs font-bold">
                  <Send className="h-3.5 w-3.5 mr-1.5" /> Publish Allocation v{policy.published ? policy.version + 1 : policy.version}
                </Button>
              </div>
            </div>

            <div className="max-h-[420px] overflow-y-auto rounded-2xl border">
              <Table>
                <TableHeader className="bg-slate-50 sticky top-0">
                  <TableRow>
                    <TableHead className="w-16 text-center text-[11px] font-black uppercase">Include</TableHead>
                    <TableHead className="text-[11px] font-black uppercase">Code</TableHead>
                    <TableHead className="text-[11px] font-black uppercase">Head Name</TableHead>
                    <TableHead className="text-[11px] font-black uppercase">Group</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {masterCatalog.map((h) => {
                    const assignment = activeBranchAssignments.get(h.headId);
                    const checked = assignment ? assignment.included : false;
                    const gId = resolveHeadGroupId(h as BudgetMasterHead & { groupId?: string });
                    const grp = PROPOSED_BUDGET_GROUPS.find((g) => g.groupId === gId);
                    return (
                      <TableRow key={h.headId} className="text-xs">
                        <TableCell className="text-center">
                          <Checkbox
                            checked={checked}
                            onCheckedChange={(val) => toggleHeadForBranch(selectedBranchForAlloc, h.headId, Boolean(val))}
                          />
                        </TableCell>
                        <TableCell className="font-mono font-bold">{h.headCode}</TableCell>
                        <TableCell className="font-semibold">{h.englishName}</TableCell>
                        <TableCell>{grp?.englishName || gId}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
