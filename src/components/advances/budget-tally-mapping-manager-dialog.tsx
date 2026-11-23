'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Link2,
  Edit3,
  Plus,
  Search,
  Database,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import {
  getBudgetHeadMappings,
  saveBudgetHeadMapping,
  BudgetHeadMapping,
} from '@/lib/tally-budget-control-service';

interface BudgetTallyMappingManagerDialogProps {
  budgetHeads: { id: string; name: string }[];
  branchId?: string;
  onMappingsChanged?: () => void;
  trigger?: React.ReactNode;
}

export function BudgetTallyMappingManagerDialog({
  budgetHeads,
  branchId,
  onMappingsChanged,
  trigger,
}: BudgetTallyMappingManagerDialogProps) {
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [mappings, setMappings] = React.useState<BudgetHeadMapping[]>([]);
  const [search, setSearch] = React.useState('');
  const [editingHeadId, setEditingHeadId] = React.useState<string | null>(null);
  const [newLedgerInput, setNewLedgerInput] = React.useState('');

  const loadMappings = React.useCallback(() => {
    setMappings(getBudgetHeadMappings(branchId));
  }, [branchId]);

  React.useEffect(() => {
    if (open) {
      loadMappings();
    }
  }, [open, loadMappings]);

  const handleAddLedgerName = (mapping: BudgetHeadMapping, ledgerName: string) => {
    const clean = ledgerName.trim();
    if (clean.toLowerCase() !== mapping.coaName.trim().toLowerCase()) {
      toast({
        title: 'Canonical Name Required',
        description: `Use the approved name exactly: "${mapping.coaName}".`,
        variant: 'destructive',
      });
      return;
    }
    saveBudgetHeadMapping(
      mapping.budgetHeadId,
      [mapping.coaName],
      mapping.coaName,
      mapping.category,
      mapping.headCode,
      mapping.punjabiName,
      branchId
    );
    loadMappings();
    setNewLedgerInput('');
    toast({
      title: '1:1 Mapping & Party Synced',
      description: `"${clean}" mapped. 1:1 Vendor/Staff party created and synced across Bill Management, Advances, and Budget Utilization.`,
    });
    onMappingsChanged?.();
  };

  const filteredHeads = React.useMemo(() => {
    return budgetHeads.filter(head => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      const m = mappings.find(map => map.budgetHeadId === head.id || map.headCode === head.id || map.coaName === head.name);
      return (
        head.name.toLowerCase().includes(q) ||
        (m && m.tallyLedgerNames.some(t => t.toLowerCase().includes(q)))
      );
    });
  }, [budgetHeads, mappings, search]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="outline" size="sm" className="rounded-xl font-bold gap-2 text-xs border-indigo-200 text-indigo-700 hover:bg-indigo-50">
            <Link2 className="h-4 w-4 text-indigo-600" />
            <span>Map Budget Names</span>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col rounded-[2.5rem] p-8 border-none shadow-2xl bg-white text-slate-900">
        <DialogHeader className="pb-4 border-b">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-indigo-100 flex items-center justify-center text-indigo-600 font-black">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-xl font-black text-slate-900">
                Budget Head & Tally Ledger Mapping Center
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500 font-medium">
                TallyPrime ledgers must use the exact approved budget-head name. Aliases and partial-name matches are not accepted.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="py-4 space-y-4 flex-1 overflow-hidden flex flex-col">
          <div className="flex items-center gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search budget heads or mapped Tally ledgers..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="pl-9 h-10 rounded-xl text-xs bg-slate-50 border-slate-200"
              />
            </div>
            <Badge variant="outline" className="px-3 py-1 font-bold text-xs bg-indigo-50 text-indigo-700 border-indigo-200">
              {filteredHeads.length} Heads Listed
            </Badge>
          </div>

          <div className="flex-1 overflow-y-auto border rounded-2xl custom-scrollbar">
            <Table>
              <TableHeader className="bg-slate-50 sticky top-0 z-10">
                <TableRow>
                  <TableHead className="font-black text-xs text-slate-900 w-[40%]">Advance / Budget Head</TableHead>
                  <TableHead className="font-black text-xs text-slate-900 w-[45%]">Required Tally Ledger Name</TableHead>
                  <TableHead className="font-black text-xs text-slate-900 text-right w-[15%]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredHeads.map(head => {
                  const storedMapping = mappings.find(
                    m => m.budgetHeadId === head.id || m.headCode === head.id || m.coaName.toLowerCase() === head.name.toLowerCase()
                  );
                  const mapping: BudgetHeadMapping = {
                    budgetHeadId: head.id,
                    headCode: storedMapping?.headCode || head.id,
                    coaName: head.name,
                    tallyLedgerNames: [head.name],
                    category: storedMapping?.category || 'expense',
                    lastUpdated: storedMapping?.lastUpdated || '',
                  };

                  const isEditing = editingHeadId === head.id;

                  return (
                    <TableRow key={head.id} className="hover:bg-slate-50/80 transition-colors">
                      <TableCell className="align-top py-3 font-bold text-xs text-slate-800">
                        <div className="flex flex-col gap-0.5">
                          <span>{head.name}</span>
                          <span className="text-[10px] font-mono text-slate-400">{head.id}</span>
                        </div>
                      </TableCell>
                      <TableCell className="align-top py-3">
                        <div className="flex flex-wrap gap-1.5 items-center">
                          {mapping.tallyLedgerNames.map(ledger => (
                            <Badge
                              key={ledger}
                              variant="secondary"
                              className="bg-indigo-50 text-indigo-900 border border-indigo-200/60 font-medium text-[11px] gap-1 px-2 py-0.5"
                            >
                              <span>{ledger}</span>
                            </Badge>
                          ))}

                          {isEditing && (
                            <div className="flex items-center gap-1.5 mt-1.5 w-full">
                              <Input
                                placeholder="Enter the approved name exactly..."
                                value={newLedgerInput}
                                onChange={e => setNewLedgerInput(e.target.value)}
                                className="h-8 text-xs rounded-lg flex-1 bg-white"
                                onKeyDown={e => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleAddLedgerName(mapping!, newLedgerInput);
                                  }
                                }}
                              />
                              <Button
                                size="sm"
                                className="h-8 px-3 rounded-lg text-xs font-bold bg-indigo-600 text-white"
                                onClick={() => handleAddLedgerName(mapping!, newLedgerInput)}
                              >
                                Add
                              </Button>
                            </div>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="align-top py-3 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 px-2.5 rounded-lg text-xs font-bold text-indigo-700 hover:bg-indigo-50"
                          onClick={() => {
                            setEditingHeadId(isEditing ? null : head.id);
                            setNewLedgerInput('');
                          }}
                        >
                          <Edit3 className="h-3.5 w-3.5 mr-1" />
                          {isEditing ? 'Done' : 'Edit Names'}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>

        <DialogFooter className="pt-3 border-t flex flex-row items-center justify-between">
          <p className="text-[11px] text-slate-500 font-medium">
            Rename mismatched accounts in TallyPrime and reimport them before reconciliation.
          </p>
          <Button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-xl px-6 font-bold bg-slate-900 text-white"
          >
            Close & Apply
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
