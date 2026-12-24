'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Landmark,
  FileText,
  Search,
  CheckCircle2,
  Clock,
  History,
  GitBranch,
  ArrowRight,
  Eye,
  FileDown,
  Layers,
  Sparkles,
  ShieldCheck,
  RefreshCw,
  ExternalLink
} from 'lucide-react';
import { BudgetRegistryEntry, InstructionRegistryEntry, BudgetDocument } from '@/types/budget-builder';
import { useToast } from '@/hooks/use-toast';

interface BudgetRegistryTableProps {
  registryEntries: BudgetRegistryEntry[];
  instructionEntries: InstructionRegistryEntry[];
  budgets: BudgetDocument[];
  onSelectBudget: (budgetId: string) => void;
  onOpenReport: (budgetId: string) => void;
  onCreateRevision: (budgetId: string, remarks: string) => Promise<void>;
  onCloseBudget: (budgetId: string) => Promise<void>;
}

export function BudgetRegistryTable({
  registryEntries,
  instructionEntries,
  budgets,
  onSelectBudget,
  onOpenReport,
  onCreateRevision,
  onCloseBudget
}: BudgetRegistryTableProps) {
  const { toast } = useToast();
  const [subTab, setSubTab] = React.useState<'budgets' | 'instructions'>('budgets');
  const [searchQuery, setSearchQuery] = React.useState('');

  // Dialog state for revision
  const [revisionTarget, setRevisionTarget] = React.useState<BudgetRegistryEntry | null>(null);
  const [revisionRemarks, setRevisionRemarks] = React.useState('');
  const [isRevising, setIsRevising] = React.useState(false);

  const filteredRegistry = React.useMemo(() => {
    return registryEntries.filter(entry => {
      const q = searchQuery.toLowerCase();
      return (
        entry.budgetId.toLowerCase().includes(q) ||
        entry.institutionName.toLowerCase().includes(q) ||
        entry.budgetName.toLowerCase().includes(q) ||
        entry.budgetHead.toLowerCase().includes(q) ||
        entry.financialYear.toLowerCase().includes(q) ||
        (entry.instructionId && entry.instructionId.toLowerCase().includes(q))
      );
    });
  }, [registryEntries, searchQuery]);

  const filteredInstructions = React.useMemo(() => {
    return instructionEntries.filter(inst => {
      const q = searchQuery.toLowerCase();
      return (
        inst.instructionId.toLowerCase().includes(q) ||
        inst.instructionNumber.toLowerCase().includes(q) ||
        inst.budgetId.toLowerCase().includes(q) ||
        inst.institutionName.toLowerCase().includes(q) ||
        inst.subject.toLowerCase().includes(q)
      );
    });
  }, [instructionEntries, searchQuery]);

  const handleExecuteRevision = async () => {
    if (!revisionTarget) return;
    try {
      setIsRevising(true);
      await onCreateRevision(revisionTarget.budgetId, revisionRemarks);
      toast({
        title: 'Budget Revision Initialized',
        description: `Version ${(revisionTarget.version || 1) + 1} draft created. Previous Version ${revisionTarget.version} preserved in audit trail.`
      });
      setRevisionTarget(null);
      setRevisionRemarks('');
    } catch (err: unknown) {
      toast({ title: 'Revision Failed', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    } finally {
      setIsRevising(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Controls & Sub-tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant={subTab === 'budgets' ? 'default' : 'outline'}
            className="gap-2 text-xs"
            onClick={() => setSubTab('budgets')}
          >
            <Landmark className="w-4 h-4" />
            Budget Registry ({registryEntries.length})
          </Button>
          <Button
            size="sm"
            variant={subTab === 'instructions' ? 'default' : 'outline'}
            className="gap-2 text-xs"
            onClick={() => setSubTab('instructions')}
          >
            <FileText className="w-4 h-4" />
            Instruction Registry ({instructionEntries.length})
          </Button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by ID, institution, FY, instruction..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="pl-8 h-8 text-xs"
          />
        </div>
      </div>

      {/* Subtab 1: Budget Registry */}
      {subTab === 'budgets' && (
        <Card className="border border-slate-200 dark:border-slate-800 shadow-sm">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-600" />
                  SGPC Ledger Approved Budget Registry
                </CardTitle>
                <CardDescription className="text-xs">
                  Central authority ledger of all approved, active, and superseded institutional fiscal budgets.
                </CardDescription>
              </div>
              <Badge variant="outline" className="text-xs font-mono">
                {registryEntries.filter(r => r.status === 'ACTIVE').length} Active Budgets
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table className="text-xs">
                <TableHeader className="bg-slate-50 dark:bg-slate-900">
                  <TableRow>
                    <TableHead className="w-32 font-bold">Budget ID</TableHead>
                    <TableHead className="min-w-[200px] font-bold">Institution / Branch</TableHead>
                    <TableHead className="font-bold">Budget Title & Head</TableHead>
                    <TableHead className="w-24 text-center font-bold">FY</TableHead>
                    <TableHead className="w-20 text-center font-bold">Version</TableHead>
                    <TableHead className="w-24 text-center font-bold">Status</TableHead>
                    <TableHead className="w-32 text-right font-bold">Approved Cap</TableHead>
                    <TableHead className="w-28 text-center font-bold">Approved Date</TableHead>
                    <TableHead className="w-32 text-center font-bold">Instruction Link</TableHead>
                    <TableHead className="w-40 text-center font-bold">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRegistry.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={10} className="h-32 text-center text-muted-foreground">
                        No budget registry entries found matching search query.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredRegistry.map(entry => {
                      const isActive = entry.status === 'ACTIVE';
                      const isSuperseded = entry.status === 'SUPERSEDED';

                      return (
                        <TableRow
                          key={entry.registryId}
                          className={`hover:bg-slate-50 dark:hover:bg-slate-900/60 ${
                            isSuperseded ? 'opacity-60 bg-slate-50/40 dark:bg-slate-950/40' : ''
                          }`}
                        >
                          <TableCell className="font-mono font-bold text-brand-900 dark:text-brand-300">
                            {entry.budgetId}
                          </TableCell>

                          <TableCell className="font-medium text-slate-900 dark:text-slate-100">
                            <div className="flex flex-col">
                              <span className="font-semibold">{entry.institutionName}</span>
                              <span className="text-[10px] text-muted-foreground font-mono">{entry.institutionId}</span>
                            </div>
                          </TableCell>

                          <TableCell>
                            <div className="flex flex-col">
                              <span className="font-medium text-slate-800 dark:text-slate-200">{entry.budgetName}</span>
                              <span className="text-[10px] text-muted-foreground">{entry.budgetHead}</span>
                            </div>
                          </TableCell>

                          <TableCell className="text-center font-mono font-medium">
                            {entry.financialYear}
                          </TableCell>

                          <TableCell className="text-center">
                            <Badge variant="outline" className="font-mono text-[10px]">
                              v{entry.version}
                            </Badge>
                          </TableCell>

                          <TableCell className="text-center">
                            <Badge
                              className={`text-[10px] ${
                                isActive
                                  ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                  : isSuperseded
                                  ? 'bg-slate-100 text-slate-700 border-slate-300'
                                  : 'bg-rose-100 text-rose-800 border-rose-300'
                              }`}
                            >
                              {entry.status}
                            </Badge>
                          </TableCell>

                          <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                            ₹{entry.approvedAmount.toLocaleString('en-IN')}
                          </TableCell>

                          <TableCell className="text-center font-mono text-muted-foreground">
                            {entry.approvedDate || '-'}
                          </TableCell>

                          <TableCell className="text-center">
                            {entry.instructionId ? (
                              <Badge
                                variant="secondary"
                                className="font-mono text-[10px] cursor-pointer hover:bg-slate-200"
                                onClick={() => {
                                  setSearchQuery(entry.instructionId || '');
                                  setSubTab('instructions');
                                }}
                              >
                                {entry.instructionId}
                              </Badge>
                            ) : (
                              <span className="text-muted-foreground">-</span>
                            )}
                          </TableCell>

                          <TableCell className="text-center">
                            <div className="flex items-center justify-center gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-[11px] text-brand-700 hover:text-brand-900"
                                onClick={() => onOpenReport(entry.budgetId)}
                                title="View Official Report"
                              >
                                <Eye className="w-3.5 h-3.5 mr-1" />
                                Report
                              </Button>

                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-[11px] text-blue-700 hover:text-blue-900"
                                onClick={() => onSelectBudget(entry.budgetId)}
                                title="Open in Budget Builder"
                              >
                                <ExternalLink className="w-3.5 h-3.5 mr-1" />
                                Grid
                              </Button>

                              {isActive && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 px-2 text-[11px] text-purple-700 hover:text-purple-900"
                                  onClick={() => setRevisionTarget(entry)}
                                  title="Create Budget Revision (New Version)"
                                >
                                  <GitBranch className="w-3.5 h-3.5 mr-1" />
                                  Revise
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Subtab 2: Instruction Registry */}
      {subTab === 'instructions' && (
        <Card className="border border-slate-200 dark:border-slate-800 shadow-sm">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <FileText className="w-5 h-5 text-blue-600" />
                  SGPC Ledger Instruction & Sanction Registry
                </CardTitle>
                <CardDescription className="text-xs">
                  Official sanction directives, resolution orders, and circulars referencing approved institutional budgets.
                </CardDescription>
              </div>
              <Badge variant="outline" className="text-xs font-mono">
                {instructionEntries.length} Sanction Directives
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table className="text-xs">
                <TableHeader className="bg-slate-50 dark:bg-slate-900">
                  <TableRow>
                    <TableHead className="w-32 font-bold">Instruction ID</TableHead>
                    <TableHead className="w-40 font-bold">Order / Sanction No.</TableHead>
                    <TableHead className="w-32 font-bold">Linked Budget ID</TableHead>
                    <TableHead className="min-w-[180px] font-bold">Institution</TableHead>
                    <TableHead className="w-24 text-center font-bold">Effective Date</TableHead>
                    <TableHead className="min-w-[220px] font-bold">Subject & Directive Details</TableHead>
                    <TableHead className="w-40 font-bold">Issuing Authority</TableHead>
                    <TableHead className="w-28 text-center font-bold">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredInstructions.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="h-32 text-center text-muted-foreground">
                        No instruction registry directives found matching filter.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredInstructions.map(inst => (
                      <TableRow key={inst.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/60">
                        <TableCell className="font-mono font-bold text-blue-900 dark:text-blue-300">
                          {inst.instructionId}
                        </TableCell>
                        <TableCell className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                          {inst.instructionNumber}
                        </TableCell>
                        <TableCell className="font-mono font-bold text-brand-800 dark:text-brand-300">
                          {inst.budgetId}
                        </TableCell>
                        <TableCell className="font-medium text-slate-900 dark:text-slate-100">
                          {inst.institutionName}
                        </TableCell>
                        <TableCell className="text-center font-mono text-muted-foreground">
                          {inst.effectiveDate || '-'}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="font-semibold text-slate-800 dark:text-slate-200">{inst.subject}</span>
                            {inst.notes && <span className="text-[10px] text-muted-foreground mt-0.5">{inst.notes}</span>}
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {inst.issuer}
                        </TableCell>
                        <TableCell className="text-center">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-[11px] gap-1 text-brand-700"
                            onClick={() => {
                              onSelectBudget(inst.budgetId);
                            }}
                          >
                            <ExternalLink className="w-3 h-3" />
                            View Budget
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Revision Dialog */}
      {revisionTarget && (
        <Dialog open={!!revisionTarget} onOpenChange={() => setRevisionTarget(null)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base">
                <GitBranch className="w-5 h-5 text-purple-600" />
                Initialize Budget Revision
              </DialogTitle>
              <DialogDescription className="text-xs">
                Creates a new <strong>Version {(revisionTarget.version || 1) + 1}</strong> draft for{' '}
                <strong>{revisionTarget.budgetName}</strong>.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2 text-xs">
              <div className="p-3 bg-purple-50 dark:bg-purple-950/30 rounded-lg border border-purple-200 dark:border-purple-900/50 space-y-1 text-purple-900 dark:text-purple-300">
                <div className="font-semibold">Audit Trail Protection Rule</div>
                <p className="text-[11px] leading-relaxed">
                  Version {revisionTarget.version} will remain read-only as the historical approved baseline. The new version will copy all current allocations into an editable draft.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="revisionRemarks" className="text-xs">Revision Reason / Authority Notes *</Label>
                <Textarea
                  id="revisionRemarks"
                  placeholder="e.g. Revised due to mid-year student enrollment increase and infrastructure expansion resolution..."
                  value={revisionRemarks}
                  onChange={e => setRevisionRemarks(e.target.value)}
                  className="text-xs min-h-[90px]"
                />
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" size="sm" onClick={() => setRevisionTarget(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleExecuteRevision}
                disabled={isRevising || !revisionRemarks.trim()}
                className="bg-purple-600 hover:bg-purple-700 text-white gap-1.5"
              >
                {isRevising ? 'Cloning & Initializing...' : 'Create Version Draft'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
