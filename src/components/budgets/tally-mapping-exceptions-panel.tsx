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
import {
  BudgetHeadMapping,
  UnmatchedTransaction,
  getBudgetHeadMappings,
  saveBudgetHeadMapping,
  getUnmatchedTallyTransactions,
  EVENT_MAPPINGS_UPDATED,
} from '@/lib/tally-budget-control-service';
import { BudgetDocument } from '@/types/budget-builder';

const money = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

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

  const [mappings, setMappings] = React.useState<BudgetHeadMapping[]>([]);
  const [unmatched, setUnmatched] = React.useState<UnmatchedTransaction[]>([]);
  const [searchQuery, setSearchQuery] = React.useState('');

  // Edit / Add Mapping Dialog State
  const [editingMapping, setEditingMapping] = React.useState<BudgetHeadMapping | null>(null);
  const [editHeadId, setEditHeadId] = React.useState('');
  const [editCoaName, setEditCoaName] = React.useState('');
  const [editTallyLedgerInput, setEditTallyLedgerInput] = React.useState('');
  const [mappingDialogOpen, setMappingDialogOpen] = React.useState(false);

  const loadData = React.useCallback(() => {
    const m = getBudgetHeadMappings(branchId);
    setMappings(m);
    const un = getUnmatchedTallyTransactions(branchId, m);
    setUnmatched(un);
  }, [branchId]);

  React.useEffect(() => {
    loadData();

    const handleUpdate = () => loadData();
    window.addEventListener(EVENT_MAPPINGS_UPDATED, handleUpdate);
    return () => {
      window.removeEventListener(EVENT_MAPPINGS_UPDATED, handleUpdate);
    };
  }, [loadData]);

  const handleOpenEdit = (m: BudgetHeadMapping) => {
    setEditingMapping(m);
    setEditHeadId(m.budgetHeadId);
    setEditCoaName(m.coaName);
    setEditTallyLedgerInput(m.tallyLedgerNames.join(', '));
    setMappingDialogOpen(true);
  };

  const handleOpenNew = () => {
    setEditingMapping(null);
    setEditHeadId(budget.heads[0]?.headId || '');
    setEditCoaName(budget.heads[0]?.englishName || '');
    setEditTallyLedgerInput('');
    setMappingDialogOpen(true);
  };

  const handleHeadSelect = (headId: string) => {
    setEditHeadId(headId);
    const found = budget.heads.find(h => h.headId === headId);
    if (found) {
      setEditCoaName(found.englishName);
    }
  };

  const handleSaveMapping = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editHeadId || !editTallyLedgerInput.trim()) {
      toast({
        variant: 'destructive',
        title: 'Validation Failed',
        description: 'Please select an approved budget head and enter at least one Tally ledger name.',
      });
      return;
    }

    const ledgers = editTallyLedgerInput
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);

    const foundHead = budget.heads.find(h => h.headId === editHeadId);

    saveBudgetHeadMapping(
      editHeadId,
      ledgers,
      editCoaName || foundHead?.englishName,
      foundHead?.category || 'expense',
      foundHead?.headCode,
      foundHead?.punjabiName
    );

    toast({
      title: 'Mapping Saved 🟢',
      description: `Mapped ${ledgers.length} Tally ledger(s) to "${editCoaName}".`,
    });

    setMappingDialogOpen(false);
    loadData();
    onMappingsChanged?.();
  };

  const handleQuickMapException = (txn: UnmatchedTransaction, headId: string) => {
    const foundHead = budget.heads.find(h => h.headId === headId);
    if (!foundHead) return;

    const existingMapping = mappings.find(m => m.budgetHeadId === headId);
    const existingLedgers = existingMapping ? existingMapping.tallyLedgerNames : [];

    if (!existingLedgers.includes(txn.tallyLedgerName)) {
      const updated = [...existingLedgers, txn.tallyLedgerName];
      saveBudgetHeadMapping(
        headId,
        updated,
        foundHead.englishName,
        foundHead.category,
        foundHead.headCode,
        foundHead.punjabiName
      );

      toast({
        title: 'Exception Resolved 🟢',
        description: `Tally ledger "${txn.tallyLedgerName}" mapped to approved head "${foundHead.englishName}".`,
      });

      loadData();
      onMappingsChanged?.();
    }
  };

  const filteredMappings = React.useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return mappings;
    return mappings.filter(m =>
      m.coaName.toLowerCase().includes(q) ||
      m.headCode.toLowerCase().includes(q) ||
      m.tallyLedgerNames.some(t => t.toLowerCase().includes(q))
    );
  }, [mappings, searchQuery]);

  return (
    <div className="space-y-6">
      {/* 1. MAPPING HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-black uppercase tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <GitBranch className="h-5 w-5 text-indigo-600" />
            SGPC Chart of Accounts & Tally Ledger Mapping
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Connects approved budget heads to real TallyPrime ledgers. Multiple Tally ledgers can map to one approved budget head without creating duplicate heads.
          </p>
        </div>

        <Button
          onClick={handleOpenNew}
          className="h-10 px-4 rounded-xl font-black text-xs uppercase tracking-wider bg-primary hover:bg-primary/90 text-white shadow-md flex items-center gap-2"
        >
          <Plus className="h-4 w-4" />
          <span>New Ledger Mapping</span>
        </Button>
      </div>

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
              These imported Tally transactions do not match any approved budget head. Assign them below to reconcile actual utilisation.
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
                    <TableHead>Assign to Approved Budget Head</TableHead>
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
                        <Select onValueChange={(headId) => handleQuickMapException(u, headId)}>
                          <SelectTrigger className="h-8 rounded-lg text-xs font-bold w-[260px] bg-amber-50/50">
                            <SelectValue placeholder="Map to budget head..." />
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
              placeholder="Search by SGPC Chart of Accounts name, head code, or Tally ledger name..."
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
                  <TableHead>Approved SGPC Budget Head (Chart of Accounts)</TableHead>
                  <TableHead>Mapped TallyPrime Ledgers (Authoritative Source)</TableHead>
                  <TableHead className="text-center">Tally Count</TableHead>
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
                          <Badge
                            key={idx}
                            variant="secondary"
                            className="text-[11px] font-mono font-medium px-2 py-0.5"
                          >
                            {tName}
                          </Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="text-center font-bold">
                      <Badge variant="outline" className="text-[10px]">
                        {m.tallyLedgerNames.length} mapped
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
              Link one or multiple TallyPrime ledger names to the approved budget head.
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
                2. Mapped Tally Ledger Names (Comma Separated)
              </Label>
              <Input
                value={editTallyLedgerInput}
                onChange={e => setEditTallyLedgerInput(e.target.value)}
                placeholder="e.g. Langar Provisions, Langar Dairy & Milk, Rasad & Kiryana"
                className="h-10 rounded-xl font-medium text-xs font-mono"
                required
              />
              <p className="text-[10px] text-muted-foreground pl-1">
                Enter multiple Tally ledger names separated by commas. Vouchers with any of these names will calculate into this approved budget head.
              </p>
            </div>

            <DialogFooter className="pt-2 border-t">
              <Button type="button" variant="outline" onClick={() => setMappingDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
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

