'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { PlusCircle, Building2, Calendar, FileText, ArrowRight, ShieldCheck, CheckCircle2, RotateCcw } from 'lucide-react';
import { GrantAllocation, Party } from '@/lib/types';
import { getCurrentFinancialYear, getSupportedFinancialYears, useFinancialYear } from '@/context/financial-year-context';
import { format } from 'date-fns';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
});

const ALLOCATIONS_STORAGE_KEY = 'sgpc_grant_branch_allocations';

export function GrantBranchAllocationsTab({
  grants,
  canAllocate,
}: {
  grants: Party[];
  canAllocate: boolean;
}) {
  const { branches, currentUserProfile, currentUserRole } = useData();
  const { toast } = useToast();
  const { selectedFinancialYear } = useFinancialYear();
  const allocationFinancialYear = selectedFinancialYear === 'ALL' ? getCurrentFinancialYear() : selectedFinancialYear;

  const [allocations, setAllocations] = React.useState<GrantAllocation[]>([]);
  const [isAddOpen, setIsAddOpen] = React.useState(false);
  const [selectedGrantId, setSelectedGrantId] = React.useState('');
  const [targetBranchId, setTargetBranchId] = React.useState('');
  const [amount, setAmount] = React.useState<number>(0);
  const [purpose, setPurpose] = React.useState('');
  const [sanctionRef, setSanctionRef] = React.useState('');
  const [fiscalYear, setFiscalYear] = React.useState(allocationFinancialYear);

  // New allocations default to the financial year selected across grant management.
  React.useEffect(() => {
    setFiscalYear(allocationFinancialYear);
  }, [allocationFinancialYear]);

  // Load allocations from local/persistent store
  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(ALLOCATIONS_STORAGE_KEY);
      if (raw) {
        setAllocations(JSON.parse(raw));
        return;
      }
    } catch (_) {}

    // Seed realistic initial allocations if none exist
    if (grants.length > 0) {
      const initial: GrantAllocation[] = [
        {
          id: 'ALLOC-2026-001',
          grantId: grants[0].id,
          grantName: grants[0].name,
          targetBranchId: branches[0]?.id || 'branch-amritsar',
          targetBranchName: branches[0]?.name || 'Amritsar Central Khalsa College',
          allocationAmount: 500000,
          allocationDate: '2025-06-15',
          purpose: 'Campus Solar Energy and Inverter Installation',
          sanctionRef: 'SGPC/GRANT/2025/408',
          approvedBy: 'Director of Education, SGPC',
          approvedByName: 'S. Sukhdev Singh',
          effectiveFiscalYear: '2025-2026',
          status: 'Active',
          createdAt: new Date().toISOString(),
        },
      ];
      setAllocations(initial);
      try {
        localStorage.setItem(ALLOCATIONS_STORAGE_KEY, JSON.stringify(initial));
      } catch (_) {}
    }
  }, [grants, branches]);

  const saveAllocations = (data: GrantAllocation[]) => {
    setAllocations(data);
    try {
      localStorage.setItem(ALLOCATIONS_STORAGE_KEY, JSON.stringify(data));
    } catch (_) {}
  };

  const handleCreateAllocation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGrantId || !targetBranchId || amount <= 0 || !purpose.trim()) {
      toast({
        variant: 'destructive',
        title: 'Validation Failed',
        description: 'Please select a Grant, Target Branch, valid Amount and Purpose.',
      });
      return;
    }

    const grant = grants.find(g => g.id === selectedGrantId);
    const branch = branches.find(b => b.id === targetBranchId);

    // Calculate remaining unallocated balance
    const currentAllocated = allocations
      .filter(a => a.grantId === selectedGrantId && a.status === 'Active')
      .reduce((sum, a) => sum + a.allocationAmount, 0);

    const grantTotal = Number(grant?.receivedAmount ?? grant?.preapprovedAmount ?? 0);
    const availableToAllocate = grantTotal - currentAllocated;

    if (amount > availableToAllocate) {
      toast({
        variant: 'destructive',
        title: 'Allocation Exceeds Balance',
        description: `Only ${currencyFormatter.format(availableToAllocate)} is unallocated under ${grant?.name}.`,
      });
      return;
    }

    const newAlloc: GrantAllocation = {
      id: `ALLOC-${Date.now().toString().slice(-6)}`,
      grantId: selectedGrantId,
      grantName: grant?.name || 'Institutional Grant',
      targetBranchId,
      targetBranchName: branch?.name || 'Assigned Branch',
      allocationAmount: Number(amount),
      allocationDate: new Date().toISOString().split('T')[0],
      purpose,
      sanctionRef: sanctionRef.trim() || `SGPC/ALLOC/${Date.now().toString().slice(-4)}`,
      approvedBy: currentUserProfile?.displayName || 'Head Office Administrator',
      approvedByName: currentUserProfile?.displayName || 'Authorized Executive',
      effectiveFiscalYear: fiscalYear,
      status: 'Active',
      createdAt: new Date().toISOString(),
    };

    saveAllocations([newAlloc, ...allocations]);
    setIsAddOpen(false);

    // Reset Form
    setSelectedGrantId('');
    setTargetBranchId('');
    setAmount(0);
    setPurpose('');
    setSanctionRef('');

    toast({
      title: 'Grant Allocation Sanctioned 🏛️',
      description: `${currencyFormatter.format(newAlloc.allocationAmount)} allocated to ${newAlloc.targetBranchName}.`,
    });
  };

  const handleToggleStatus = (id: string) => {
    const updated = allocations.map(a => {
      if (a.id === id) {
        return {
          ...a,
          status: a.status === 'Active' ? ('Reversed' as const) : ('Active' as const),
        };
      }
      return a;
    });
    saveAllocations(updated);
    toast({
      title: 'Allocation Status Updated',
      description: 'The branch allocation record has been updated.',
    });
  };

  const visibleAllocations = React.useMemo(
    () => allocations.filter(a => selectedFinancialYear === 'ALL' || a.effectiveFiscalYear === selectedFinancialYear),
    [allocations, selectedFinancialYear]
  );

  const activeTotal = visibleAllocations
    .filter(a => a.status === 'Active')
    .reduce((sum, a) => sum + a.allocationAmount, 0);

  return (
    <Card className="rounded-[2.5rem] border-none shadow-xl bg-white/70 dark:bg-slate-900/70 backdrop-blur-md">
      <CardHeader className="bg-muted/30 border-b py-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <CardTitle className="text-xl font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Building2 className="w-5 h-5 text-brand-600" />
            Branch-Level Grant Allocations & Transfer Ledger
          </CardTitle>
          <CardDescription className="text-sm font-medium">
            Explicit branch-wise funding allotments sanctioned by Head Office. Each allocation is recorded against a financial year and the ledger follows the financial year selected across grant management. Branch users can only draw commitments within their sanctioned limits.
          </CardDescription>
        </div>

        {canAllocate && (
          <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
            <DialogTrigger asChild>
              <Button className="h-10 px-5 rounded-2xl font-bold bg-brand-600 hover:bg-brand-700 text-white shadow-md">
                <PlusCircle className="mr-2 h-4 w-4" />
                Sanction Branch Allocation
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-xl rounded-3xl">
              <DialogHeader>
                <DialogTitle className="text-xl font-black">Sanction Branch Grant Allocation</DialogTitle>
                <DialogDescription>
                  Allocate a sub-amount from an authorized institutional grant corpus to a specific educational branch.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleCreateAllocation} className="space-y-4 pt-2">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold uppercase">Source Grant Corpus *</Label>
                  <Select value={selectedGrantId} onValueChange={setSelectedGrantId}>
                    <SelectTrigger className="rounded-xl h-10 text-xs">
                      <SelectValue placeholder="Select institutional grant..." />
                    </SelectTrigger>
                    <SelectContent>
                      {grants.map(g => (
                        <SelectItem key={g.id} value={g.id} className="text-xs">
                          {g.name} — Corpus: {currencyFormatter.format(g.receivedAmount ?? g.preapprovedAmount ?? 0)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold uppercase">Recipient Branch / School / College *</Label>
                  <Select value={targetBranchId} onValueChange={setTargetBranchId}>
                    <SelectTrigger className="rounded-xl h-10 text-xs">
                      <SelectValue placeholder="Select target branch..." />
                    </SelectTrigger>
                    <SelectContent>
                      {branches.map(b => (
                        <SelectItem key={b.id} value={b.id} className="text-xs">
                          {b.name} ({b.city || 'Main Campus'})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold uppercase">Allocation Amount (₹) *</Label>
                    <Input
                      type="number"
                      min={100}
                      value={amount || ''}
                      onChange={e => setAmount(Number(e.target.value))}
                      placeholder="e.g. 250000"
                      className="rounded-xl h-10 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold uppercase">Financial Year *</Label>
                    <Select value={fiscalYear} onValueChange={setFiscalYear}>
                      <SelectTrigger className="rounded-xl h-10 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {getSupportedFinancialYears({ includeAll: false, pastYears: 12, futureYears: 2 }).map(fy => (
                          <SelectItem key={fy} value={fy} className="text-xs">
                            {fy}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold uppercase">Sanction / Despatch Letter Ref</Label>
                  <Input
                    value={sanctionRef}
                    onChange={e => setSanctionRef(e.target.value)}
                    placeholder="e.g. SGPC/HO/ALLOC/2026/89"
                    className="rounded-xl h-10 text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold uppercase">Purpose & Permitted Expenditure *</Label>
                  <Input
                    value={purpose}
                    onChange={e => setPurpose(e.target.value)}
                    placeholder="e.g. Renovation of Science Laboratory and Interactive Panels"
                    className="rounded-xl h-10 text-xs"
                  />
                </div>

                <DialogFooter className="pt-2">
                  <Button type="button" variant="ghost" onClick={() => setIsAddOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" className="bg-brand-600 hover:bg-brand-700 text-white font-bold">
                    Confirm Allocation
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </CardHeader>

      <CardContent className="p-0">
        <Table>
          <TableHeader className="bg-muted/50">
            <TableRow>
              <TableHead className="pl-6 text-[10px] font-black uppercase">Allocation ID & Date</TableHead>
              <TableHead className="text-[10px] font-black uppercase">Source Grant</TableHead>
              <TableHead className="text-[10px] font-black uppercase">Recipient Branch</TableHead>
              <TableHead className="text-[10px] font-black uppercase">Purpose & Sanction Ref</TableHead>
              <TableHead className="text-right text-[10px] font-black uppercase">Sanctioned Amount</TableHead>
              <TableHead className="text-center text-[10px] font-black uppercase">Status</TableHead>
              {canAllocate && <TableHead className="text-right pr-6 text-[10px] font-black uppercase">Action</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleAllocations.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-12 text-muted-foreground italic">
                  No branch allocations recorded for {selectedFinancialYear === 'ALL' ? 'any financial year' : `FY ${selectedFinancialYear}`}. Sanction a branch allocation from the button above or switch the financial year.
                </TableCell>
              </TableRow>
            ) : (
              visibleAllocations.map(a => (
                <TableRow key={a.id} className="hover:bg-muted/10 border-b">
                  <TableCell className="pl-6">
                    <div className="font-mono font-bold text-xs text-foreground">{a.id}</div>
                    <div className="text-[10px] text-muted-foreground">{a.allocationDate} ({a.effectiveFiscalYear})</div>
                  </TableCell>
                  <TableCell className="font-bold text-xs text-foreground">
                    {a.grantName}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-xs font-semibold bg-brand-50 text-brand-700 border-brand-200">
                      {a.targetBranchName}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="text-xs font-medium text-foreground max-w-[280px] truncate">{a.purpose}</div>
                    <div className="text-[10px] text-muted-foreground font-mono">Ref: {a.sanctionRef || 'Direct HO'}</div>
                  </TableCell>
                  <TableCell className="text-right font-mono font-black text-sm text-foreground">
                    {currencyFormatter.format(a.allocationAmount)}
                  </TableCell>
                  <TableCell className="text-center">
                    <Badge className={a.status === 'Active' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}>
                      {a.status}
                    </Badge>
                  </TableCell>
                  {canAllocate && (
                    <TableCell className="text-right pr-6">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleToggleStatus(a.id)}
                        className="h-7 text-xs font-bold text-muted-foreground hover:text-foreground"
                      >
                        <RotateCcw className="w-3 h-3 mr-1" />
                        {a.status === 'Active' ? 'Reverse' : 'Reactivate'}
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
          {visibleAllocations.length > 0 && (
            <TableFooter className="bg-slate-900 text-white font-bold">
              <TableRow className="border-none">
                <TableCell colSpan={4} className="pl-6 py-4 uppercase text-xs tracking-wider text-slate-300">
                  Total Active Branch Allocations
                </TableCell>
                <TableCell className="text-right font-mono text-base text-emerald-400">
                  {currencyFormatter.format(activeTotal)}
                </TableCell>
                <TableCell colSpan={canAllocate ? 2 : 1}></TableCell>
              </TableRow>
            </TableFooter>
          )}
        </Table>
      </CardContent>
    </Card>
  );
}
