'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Edit2,
  FileCheck2,
  GitBranch,
  Layers,
  Link2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import { buildTallyMappingId, fetchServerTallyMappings, saveServerTallyMappings } from '@/lib/tally-mapping-registry';
import type { TallyAccountMapping } from '@/lib/tally-account-identity-service';
import {
  BudgetHeadMapping,
  UnmatchedTransaction,
  getUnmatchedTallyTransactions,
  EVENT_MAPPINGS_UPDATED,
} from '@/lib/tally-budget-control-service';
import { BudgetDocument } from '@/types/budget-builder';
import { inrPaiseFormatter as money } from '@/lib/indian-number-formatters';


interface TallyMappingExceptionsPanelProps {
  budget: BudgetDocument;
  branchId?: string;
  onMappingsChanged?: () => void;
}

export function TallyMappingExceptionsPanel({
  budget,
  branchId,
  onMappingsChanged,
}: TallyMappingExceptionsPanelProps) {
  const { toast } = useToast();
  const { currentUser } = useData();
  const requestedBranch = branchId || budget.branchId || '';
  const [serverLoading, setServerLoading] = React.useState(false);
  const [serverError, setServerError] = React.useState('');

  const [mappings, setMappings] = React.useState<BudgetHeadMapping[]>([]);
  const [unmatched, setUnmatched] = React.useState<UnmatchedTransaction[]>([]);
  const [searchQuery, setSearchQuery] = React.useState('');

  // Edit / Add Mapping Dialog State
  const [editingMapping, setEditingMapping] = React.useState<BudgetHeadMapping | null>(null);
  const [editHeadId, setEditHeadId] = React.useState('');
  const [editTallyLedgerInput, setEditTallyLedgerInput] = React.useState('');
  const [mappingDialogOpen, setMappingDialogOpen] = React.useState(false);
  const budgetIsApproved = ['APPROVED', 'REGISTERED', 'ACTIVE'].includes(budget.status);

  const loadData = React.useCallback(async () => {
    const canonical: BudgetHeadMapping[] = budget.heads.map(head => ({
      budgetHeadId: head.headId, headCode: head.headCode,
      coaName: head.englishName, punjabiName: head.punjabiName,
      tallyLedgerNames: [head.englishName], category: head.category, lastUpdated: '',
    }));
    if (!requestedBranch || !currentUser || !budgetIsApproved) {
      setMappings(canonical);
      setUnmatched(getUnmatchedTallyTransactions(requestedBranch, canonical));
      return;
    }
    setServerLoading(true);
    try {
      const token = await currentUser.getIdToken();
      const result = await fetchServerTallyMappings({ branchId: requestedBranch, token });
      if (!result.ok) throw new Error(result.error);
      const approvedMappings = result.data.filter(row =>
        row.status === 'approved' && row.branchId === requestedBranch &&
        (!row.financialYear || row.financialYear === 'ALL' ||
          String(row.financialYear).slice(0, 4) === budget.financialYear.slice(0, 4))
      );
      const mapped = canonical.map(head => {
        const linked = approvedMappings.filter(row =>
          row.erpBudgetHeadId === head.budgetHeadId ||
          ((row.erpTargetType || 'account') === 'budget_head' &&
            row.erpTargetId === head.budgetHeadId)
        );
        return {
          ...head,
          tallyLedgerNames: Array.from(new Set([
            head.coaName,
            ...linked.flatMap(row => [row.tallyLedgerName, ...(row.tallyAliases || [])]),
          ].filter(Boolean))),
          lastUpdated: linked[0]?.approvedAt || '',
        };
      });
      setMappings(mapped);
      setUnmatched(getUnmatchedTallyTransactions(requestedBranch, mapped));
      setServerError('');
    } catch (error: unknown) {
      // Fail closed: pending/local aliases must never be treated as approved.
      setMappings(canonical);
      setUnmatched(getUnmatchedTallyTransactions(requestedBranch, canonical));
      setServerError((error instanceof Error ? error.message : String(error)) || 'Could not check approved mappings.');
    } finally {
      setServerLoading(false);
    }
  }, [budget.heads, budget.financialYear, budgetIsApproved, requestedBranch, currentUser]);

  React.useEffect(() => {
    void loadData();

    const handleUpdate = () => { void loadData(); };
    window.addEventListener(EVENT_MAPPINGS_UPDATED, handleUpdate);
    return () => {
      window.removeEventListener(EVENT_MAPPINGS_UPDATED, handleUpdate);
    };
  }, [loadData]);

  const handleOpenEdit = (m: BudgetHeadMapping) => {
    setEditingMapping(m);
    setEditHeadId(m.budgetHeadId);
    setEditTallyLedgerInput(m.tallyLedgerNames.join(', '));
    setMappingDialogOpen(true);
  };

  const handleOpenNew = () => {
    setEditingMapping(null);
    setEditHeadId(budget.heads[0]?.headId || '');
    setEditTallyLedgerInput(budget.heads[0]?.englishName || '');
    setMappingDialogOpen(true);
  };

  const handleHeadSelect = (headId: string) => {
    setEditHeadId(headId);
    const found = budget.heads.find(h => h.headId === headId);
    if (found) {
      setEditTallyLedgerInput(found.englishName);
    }
  };

  const submitForApproval = async (headId: string, originals: string[]) => {
    const foundHead = budget.heads.find(h => h.headId === headId);
    if (!budgetIsApproved || !foundHead || !requestedBranch || !currentUser || !originals.length) {
      toast({ variant: 'destructive', title: 'Approved Budget and branch required',
        description: 'Select an approved Budget, its branch, and an original Tally ledger.' });
      return false;
    }
    const now = new Date().toISOString();
    const unique = Array.from(new Set(originals.map(name => name.trim()).filter(Boolean)));
    const mappedRow: TallyAccountMapping = {
      id: buildTallyMappingId('budget_head', headId),
      branchId: requestedBranch,
      financialYear: budget.financialYear,
      tallyLedgerName: unique[0],
      tallyAliases: unique.slice(1),
      erpTargetType: 'budget_head',
      erpTargetId: headId,
      erpTargetName: foundHead.englishName,
      erpTargetCode: foundHead.headCode,
      erpAccountId: headId,
      erpAccountName: foundHead.englishName,
      erpAccountCode: foundHead.headCode,
      erpBudgetHeadId: headId,
      erpBudgetHeadName: foundHead.englishName,
      confidence: 1,
      matchType: 'manual',
      status: 'pending_review',
      createdAt: now,
      updatedAt: now,
    };
    setServerLoading(true);
    try {
      const token = await currentUser.getIdToken();
      const result = await saveServerTallyMappings([mappedRow], {
        branchId: requestedBranch, financialYear: budget.financialYear, token,
      });
      if (!result.ok) throw new Error(result.error);
      toast({ title: 'Mapping submitted for Auditor approval',
        description: `"${unique.join(', ')}" → "${foundHead.englishName}" is pending. Original vouchers and Budget actuals remain unchanged until approval.` });
      setMappingDialogOpen(false);
      void loadData();
      onMappingsChanged?.();
      return true;
    } catch (error: unknown) {
      toast({ variant: 'destructive', title: 'Mapping submission failed',
        description: (error instanceof Error ? error.message : String(error)) || 'Could not reach the central mapping registry.' });
      return false;
    } finally {
      setServerLoading(false);
    }
  };

  const handleSaveMapping = (e: React.FormEvent) => {
    e.preventDefault();
    void submitForApproval(editHeadId, editTallyLedgerInput.split(','));
  };

  const handleQuickMapException = (txn: UnmatchedTransaction, headId: string) => {
    const existing = mappings.find(row => row.budgetHeadId === headId);
    void submitForApproval(headId, [
      ...(existing?.tallyLedgerNames || []), txn.tallyLedgerName,
    ]);
  };

  const filteredMappings = React.useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const canonicalMappings = budget.heads.map(head => ({
      budgetHeadId: head.headId,
      headCode: head.headCode,
      coaName: head.englishName,
      punjabiName: head.punjabiName,
      tallyLedgerNames: mappings.find(m => m.budgetHeadId === head.headId || m.headCode === head.headCode)?.tallyLedgerNames || [head.englishName],
      category: head.category,
      lastUpdated: mappings.find(m => m.budgetHeadId === head.headId || m.headCode === head.headCode)?.lastUpdated || '',
    }));
    if (!q) return canonicalMappings;
    return canonicalMappings.filter(m =>
      m.coaName.toLowerCase().includes(q) ||
      m.headCode.toLowerCase().includes(q) ||
      m.tallyLedgerNames.some(t => t.toLowerCase().includes(q))
    );
  }, [budget.heads, mappings, searchQuery]);

  return (
    <div className="space-y-6">
      {/* 1. MAPPING HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-black uppercase tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <GitBranch className="h-5 w-5 text-indigo-600" />
            SGPC Ledger Chart of Accounts & Tally Ledger Mapping
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Original Tally names are submitted to the central Auditor review queue. Only approved links change official Budget actuals; no source voucher is rewritten.
          </p>
        </div>

        <Button
          onClick={handleOpenNew}
          disabled={!budgetIsApproved}
          className="h-10 px-4 rounded-xl font-black text-xs uppercase tracking-wider bg-primary hover:bg-primary/90 text-white shadow-md flex items-center gap-2"
        >
          <Plus className="h-4 w-4" />
          <span>New Ledger Mapping</span>
        </Button>
      </div>

      {serverError && <div role="alert" className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs font-semibold text-amber-900">
        {serverError} Pending and local mappings are excluded from verified utilisation.
      </div>}
      {serverLoading && <p className="text-xs text-indigo-700 font-semibold">Synchronizing the central mapping registry…</p>}
      {/* 2. UNMATCHED TRANSACTIONS / EXCEPTIONS CARD */}
      {unmatched.length > 0 && (
        <Card className="rounded-2xl border border-amber-200 bg-amber-50/60 dark:bg-amber-950/30">
          <CardHeader className="p-4 pb-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                <CardTitle className="text-sm font-black text-amber-900 dark:text-amber-200 uppercase tracking-tight">
                  Unmatched Tally Transactions ({unmatched.length})
                </CardTitle>
              </div>
              <Badge variant="outline" className="text-[10px] font-bold border-amber-300 text-amber-800">
                Action Required
              </Badge>
            </div>
            <CardDescription className="text-xs text-amber-800 dark:text-amber-300">
              Select the approved head that owns each original Tally ledger. The link remains pending until the Auditor approves it.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 pt-2">
            <div className="max-h-56 overflow-y-auto rounded-xl border border-amber-200 bg-white dark:bg-slate-900">
              <Table>
                <TableHeader className="bg-amber-50/80 text-[11px] font-bold">
                  <TableRow>
                    <TableHead>Date / Ref</TableHead>
                    <TableHead>Unmatched Tally Ledger</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Map to Approved Budget Head</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="text-xs">
                  {unmatched.slice(0, 10).map(u => (
                    <TableRow key={u.id}>
                      <TableCell className="font-mono whitespace-nowrap">
                        <span className="font-bold">{u.date}</span>
                        <div className="text-[10px] text-muted-foreground">{u.voucherNumber}</div>
                      </TableCell>
                      <TableCell className="font-bold text-slate-900 dark:text-slate-100">
                        {u.tallyLedgerName}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-amber-700">
                        {money.format(u.amount)}
                      </TableCell>
                      <TableCell>
                        <Select disabled={!budgetIsApproved} onValueChange={(headId) => handleQuickMapException(u, headId)}>
                          <SelectTrigger className="h-8 rounded-lg text-xs font-bold w-[260px] bg-amber-50/50">
                            <SelectValue placeholder="Choose approved name..." />
                          </SelectTrigger>
                          <SelectContent className="max-h-56">
                            {budget.heads.map(h => (
                              <SelectItem key={h.headId} value={h.headId} className="text-xs">
                                {h.englishName} ({h.headCode})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 3. MAPPINGS TABLE */}
      <Card className="rounded-3xl border shadow-sm">
        <CardHeader className="p-4 border-b">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search by SGPC Ledger Chart of Accounts name, head code, or Tally ledger name..."
              className="pl-9 h-10 rounded-xl text-xs"
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50 dark:bg-slate-800 text-xs font-bold">
                <TableRow>
                  <TableHead>Head Code</TableHead>
                  <TableHead>Approved Institutional Budget Head (Chart of Accounts)</TableHead>
                  <TableHead>Original Tally Ledger Name(s)</TableHead>
                  <TableHead className="text-center">Match Rule</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredMappings.map(m => (
                  <TableRow key={m.budgetHeadId} className="hover:bg-slate-50/70 text-xs">
                    <TableCell className="font-mono font-bold text-blue-700">
                      {m.headCode || m.budgetHeadId}
                    </TableCell>
                    <TableCell>
                      <div className="font-bold text-slate-900 dark:text-slate-100">{m.coaName}</div>
                      {m.punjabiName && (
                        <div className="text-[11px] text-muted-foreground">{m.punjabiName}</div>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1.5 max-w-lg">
                        {m.tallyLedgerNames.map((tName, idx) => (
                          <Badge key={idx} variant="secondary" className="text-[11px] font-mono font-medium px-2 py-0.5">
                            {tName}
                          </Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="text-center font-bold">
                      <Badge variant="outline" className="text-[10px]">
                        Approved only
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleOpenEdit(m)}
                        className="h-8 px-2.5 rounded-lg text-xs font-bold gap-1 text-slate-600 hover:text-blue-600"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* 4. EDIT / ADD MAPPING MODAL */}
      <Dialog open={mappingDialogOpen} onOpenChange={setMappingDialogOpen}>
        <DialogContent className="sm:max-w-lg rounded-3xl p-6">
          <DialogHeader className="pb-3 border-b">
            <DialogTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
              <Link2 className="h-5 w-5 text-blue-600" />
              {editingMapping ? 'Edit Tally Ledger Mapping' : 'Map Approved Budget Head to Tally'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Tally keeps its original ledger spelling. Enter one or more comma-separated Tally ledger names to report under the selected approved Budget head.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveMapping} className="space-y-4 pt-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase tracking-wider text-slate-700">
                1. Select Approved Budget Head
              </Label>
              <Select value={editHeadId} onValueChange={handleHeadSelect}>
                <SelectTrigger className="h-10 rounded-xl text-xs font-bold bg-slate-50">
                  <SelectValue placeholder="Choose budget head..." />
                </SelectTrigger>
                <SelectContent className="max-h-60">
                  {budget.heads.map(h => (
                    <SelectItem key={h.headId} value={h.headId} className="text-xs">
                      {h.englishName} ({h.headCode})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase tracking-wider text-slate-700">
                2. Original Tally Ledger Name(s)
              </Label>
              <Input
                value={editTallyLedgerInput}
                onChange={e => setEditTallyLedgerInput(e.target.value)}
                className="h-10 rounded-xl font-medium text-xs font-mono bg-white"
                required
              />
              <p className="text-[10px] text-muted-foreground pl-1">
                Separate original ledger names with commas. The request is saved centrally as pending; it will not change approved reports until Auditor approval.
              </p>
            </div>

            <DialogFooter className="pt-2 border-t">
              <Button type="button" variant="outline" onClick={() => setMappingDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={!budgetIsApproved || serverLoading}
                className="rounded-xl font-black text-xs uppercase tracking-wider bg-primary hover:bg-primary/90 text-white shadow-md"
              >
                Save Mapping
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
