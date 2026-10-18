'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Search, Sparkles, CheckCircle2, XCircle, Filter, BookOpen } from 'lucide-react';
import { SGPC_OFFICIAL_ACCOUNT_HEADS } from './budget-master-heads';
import { BudgetMasterHead, BudgetCategory } from '@/types/budget-builder';
import { Plus, X, Edit, Trash2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';

const CUSTOM_HEADS_KEY = 'sgpc_custom_budget_master_heads';

export function BudgetMasterHeadDirectory() {
  const { toast } = useToast();
  const [filterCategory, setFilterCategory] = React.useState<'all' | 'income' | 'pl_support' | 'expense'>('all');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [customHeads, setCustomHeads] = React.useState<BudgetMasterHead[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const stored = localStorage.getItem(CUSTOM_HEADS_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const [isAddOpen, setIsAddOpen] = React.useState(false);
  const [newCode, setNewCode] = React.useState('');
  const [newPunjabi, setNewPunjabi] = React.useState('');
  const [newEnglish, setNewEnglish] = React.useState('');
  const [newCategory, setNewCategory] = React.useState<BudgetCategory>('expense');
  const [newSubCategory, setNewSubCategory] = React.useState('Institutional Operational');
  const [newRemarks, setNewRemarks] = React.useState('');

  const [editingHead, setEditingHead] = React.useState<BudgetMasterHead | null>(null);
  const [editPunjabi, setEditPunjabi] = React.useState('');
  const [editEnglish, setEditEnglish] = React.useState('');
  const [editSubCategory, setEditSubCategory] = React.useState('');
  const [editRemarks, setEditRemarks] = React.useState('');

  const [overrides, setOverrides] = React.useState<Record<string, Partial<BudgetMasterHead>>>(() => {
    if (typeof window === 'undefined') return {};
    try {
      const stored = localStorage.getItem('sgpc_budget_master_head_overrides');
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  });

  const allHeads = React.useMemo(() => {
    const merged = [...SGPC_OFFICIAL_ACCOUNT_HEADS, ...customHeads].map(h => {
      if (overrides[h.headId]) {
        return { ...h, ...overrides[h.headId] };
      }
      return h;
    });
    return merged;
  }, [customHeads, overrides]);

  const handleOpenEdit = (head: BudgetMasterHead) => {
    setEditingHead(head);
    setEditPunjabi(head.punjabiName || '');
    setEditEnglish(head.englishName || '');
    setEditSubCategory(head.subCategory || '');
    setEditRemarks(head.remarks || '');
  };

  const handleSaveEdit = () => {
    if (!editingHead) return;
    const isCustom = customHeads.some(h => h.headId === editingHead.headId);
    if (isCustom) {
      const updated = customHeads.map(h => {
        if (h.headId === editingHead.headId) {
          return {
            ...h,
            punjabiName: editPunjabi.trim() || h.punjabiName,
            englishName: editEnglish.trim() || h.englishName,
            subCategory: editSubCategory.trim() || h.subCategory,
            remarks: editRemarks.trim() || h.remarks,
          };
        }
        return h;
      });
      setCustomHeads(updated);
      try {
        localStorage.setItem(CUSTOM_HEADS_KEY, JSON.stringify(updated));
      } catch (e) {}
    } else {
      const newOverrides = {
        ...overrides,
        [editingHead.headId]: {
          punjabiName: editPunjabi.trim() || editingHead.punjabiName,
          englishName: editEnglish.trim() || editingHead.englishName,
          subCategory: editSubCategory.trim() || editingHead.subCategory,
          remarks: editRemarks.trim() || editingHead.remarks,
        }
      };
      setOverrides(newOverrides);
      try {
        localStorage.setItem('sgpc_budget_master_head_overrides', JSON.stringify(newOverrides));
      } catch (e) {}
    }

    toast({
      title: 'Master Head Updated 🟢',
      description: `Changes for ${editPunjabi || editingHead.punjabiName} saved successfully.`,
    });
    setEditingHead(null);
  };

  const handleDeleteCustomHead = (headId: string) => {
    const updated = customHeads.filter(h => h.headId !== headId);
    setCustomHeads(updated);
    try {
      localStorage.setItem(CUSTOM_HEADS_KEY, JSON.stringify(updated));
    } catch (e) {}
    toast({
      title: 'Head Removed',
      description: 'Custom account head has been removed from directory.',
    });
  };

  const handleAddHead = () => {
    if (!newPunjabi.trim() && !newEnglish.trim()) {
      toast({ variant: 'destructive', title: 'Missing Info', description: 'Please provide at least a Punjabi or English head name.' });
      return;
    }
    const sort = allHeads.length + 1;
    const code = newCode.trim() || `${newCategory === 'income' ? 'INC' : newCategory === 'pl_support' ? 'PL' : 'EXP'}-${String(sort).padStart(2, '0')}`;
    const head: BudgetMasterHead = {
      headId: `custom_hd_${Date.now()}`,
      headCode: code,
      punjabiName: newPunjabi.trim() || newEnglish.trim(),
      englishName: newEnglish.trim() || newPunjabi.trim(),
      category: newCategory,
      subCategory: newSubCategory.trim() || 'General Head',
      active: true,
      sortOrder: sort,
      openingBalanceAllowed: true,
      quarterWiseBudgetAllowed: true,
      actualTransactionsAllowed: true,
      remarks: newRemarks.trim() || 'Custom Added Institutional Master Head'
    };

    const updated = [...customHeads, head];
    setCustomHeads(updated);
    try {
      localStorage.setItem(CUSTOM_HEADS_KEY, JSON.stringify(updated));
    } catch (e) {
      console.error(e);
    }
    toast({ title: 'Master Head Created', description: `Successfully added ${head.punjabiName} (${head.headCode}) to master directory.` });
    setNewCode('');
    setNewPunjabi('');
    setNewEnglish('');
    setNewRemarks('');
    setIsAddOpen(false);
  };

  const filteredHeads = React.useMemo(() => {
    return allHeads.filter(head => {
      if (filterCategory !== 'all' && head.category !== filterCategory) return false;
      if (!searchQuery.trim()) return true;

      const q = searchQuery.toLowerCase();
      return (
        head.headCode.toLowerCase().includes(q) ||
        head.punjabiName.toLowerCase().includes(q) ||
        head.englishName.toLowerCase().includes(q) ||
        (head.subCategory && head.subCategory.toLowerCase().includes(q))
      );
    });
  }, [allHeads, filterCategory, searchQuery]);

  return (
    <Card className="border border-slate-200 dark:border-slate-800 shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-brand-600" />
              Official SGPC Account Head Master
            </CardTitle>
            <CardDescription className="text-xs">
              Unified institutional chart of accounts (12 Income, 4 P/L Support, 61 Expense Heads) shared across Budgeting, Accounting, Vouchers, and Ledger.
            </CardDescription>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Button
              size="sm"
              variant={filterCategory === 'all' ? 'default' : 'outline'}
              className="text-xs h-7"
              onClick={() => setFilterCategory('all')}
            >
              All (77)
            </Button>
            <Button
              size="sm"
              variant={filterCategory === 'income' ? 'default' : 'outline'}
              className="text-xs h-7"
              onClick={() => setFilterCategory('income')}
            >
              Income (12)
            </Button>
            <Button
              size="sm"
              variant={filterCategory === 'pl_support' ? 'default' : 'outline'}
              className="text-xs h-7"
              onClick={() => setFilterCategory('pl_support')}
            >
              P/L Support (4)
            </Button>
            <Button
              size="sm"
              variant={filterCategory === 'expense' ? 'default' : 'outline'}
              className="text-xs h-7"
              onClick={() => setFilterCategory('expense')}
            >
              Expense (61)
            </Button>
          </div>
        </div>

        <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search Punjabi, English title, or code..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="pl-8 h-8 text-xs"
            />
          </div>

          <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="h-8 gap-1.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-lg shadow-sm">
                <Plus className="w-3.5 h-3.5" />
                Add Master Head
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[480px] rounded-2xl">
              <DialogHeader>
                <DialogTitle className="text-base font-bold">Add Budget Master Head</DialogTitle>
                <DialogDescription className="text-xs">
                  Create a new institutional budget and ledger account head.
                </DialogDescription>
              </DialogHeader>

              <div className="grid gap-3 py-2 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-[10px] uppercase font-bold text-slate-500">Head Code (Optional)</Label>
                    <Input
                      placeholder="e.g. EXP-62"
                      value={newCode}
                      onChange={e => setNewCode(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px] uppercase font-bold text-slate-500">Category *</Label>
                    <Select value={newCategory} onValueChange={(val: any) => setNewCategory(val)}>
                      <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="income">Income / ਆਮਦਨ</SelectItem>
                        <SelectItem value="pl_support">P/L Support / ਸਹਾਇਤਾ</SelectItem>
                        <SelectItem value="expense">Expense / ਖਰਚਾ</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] uppercase font-bold text-slate-500">Punjabi Name (ਨਾਮ ਖਾਤਾ ਗੁਰਮੁਖੀ) *</Label>
                  <Input
                    placeholder="ਜਿਵੇਂ: ਵਿਸ਼ੇਸ਼ ਪ੍ਰੋਜੈਕਟ ਗ੍ਰਾਂਟ ਖ਼ਰਚ"
                    value={newPunjabi}
                    onChange={e => setNewPunjabi(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] uppercase font-bold text-slate-500">English Name *</Label>
                  <Input
                    placeholder="e.g. Special Project Grant Expense"
                    value={newEnglish}
                    onChange={e => setNewEnglish(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] uppercase font-bold text-slate-500">Sub-Category</Label>
                  <Input
                    placeholder="e.g. Institutional Operational"
                    value={newSubCategory}
                    onChange={e => setNewSubCategory(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] uppercase font-bold text-slate-500">Remarks / Purpose</Label>
                  <Input
                    placeholder="e.g. Approved under Institutional Master Directives"
                    value={newRemarks}
                    onChange={e => setNewRemarks(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <DialogFooter className="gap-2 sm:gap-0">
                <Button variant="ghost" size="sm" onClick={() => setIsAddOpen(false)} className="text-xs h-8">
                  Cancel
                </Button>
                <Button size="sm" onClick={handleAddHead} className="text-xs h-8 bg-brand-600 hover:bg-brand-700 text-white font-bold">
                  Save Master Head
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <Table className="text-xs">
            <TableHeader className="bg-slate-50 dark:bg-slate-900">
              <TableRow>
                <TableHead className="w-16 text-center font-bold">Sort</TableHead>
                <TableHead className="w-24 font-bold">Head Code</TableHead>
                <TableHead className="min-w-[200px] font-bold">Head Name (Gurmukhi / English)</TableHead>
                <TableHead className="w-32 font-bold">Category</TableHead>
                <TableHead className="w-40 font-bold">Sub-Category</TableHead>
                <TableHead className="w-24 text-center font-bold">Opening Bal.</TableHead>
                <TableHead className="w-24 text-center font-bold">Quarters</TableHead>
                <TableHead className="w-24 text-center font-bold">Actual Tx</TableHead>
                <TableHead className="w-20 text-center font-bold">Status</TableHead>
                <TableHead className="min-w-[180px] font-bold">Remarks</TableHead>
                <TableHead className="w-20 text-right pr-4 font-bold">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredHeads.map(head => {
                const categoryBadge =
                  head.category === 'income'
                    ? 'bg-indigo-100 text-indigo-800'
                    : head.category === 'pl_support'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-rose-100 text-rose-800';

                const isCustom = customHeads.some(h => h.headId === head.headId);

                return (
                  <TableRow key={head.headId} className="hover:bg-slate-50 dark:hover:bg-slate-900/60">
                    <TableCell className="text-center font-mono text-muted-foreground">{head.sortOrder}</TableCell>
                    <TableCell className="font-mono font-bold text-brand-900 dark:text-brand-300">{head.headCode}</TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">{head.punjabiName}</span>
                        <span className="text-[11px] text-muted-foreground">{head.englishName}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge className={`text-[10px] ${categoryBadge}`}>
                        {head.category === 'income' ? 'INCOME' : head.category === 'pl_support' ? 'P/L SUPPORT' : 'EXPENSE'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-slate-700 dark:text-slate-300 font-medium">
                      {head.subCategory}
                    </TableCell>
                    <TableCell className="text-center">
                      {head.openingBalanceAllowed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 mx-auto" />
                      ) : (
                        <XCircle className="w-4 h-4 text-slate-300 mx-auto" />
                      )}
                    </TableCell>
                    <TableCell className="text-center">
                      {head.quarterWiseBudgetAllowed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 mx-auto" />
                      ) : (
                        <XCircle className="w-4 h-4 text-slate-300 mx-auto" />
                      )}
                    </TableCell>
                    <TableCell className="text-center">
                      {head.actualTransactionsAllowed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 mx-auto" />
                      ) : (
                        <XCircle className="w-4 h-4 text-slate-300 mx-auto" />
                      )}
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant="outline" className="text-[10px] text-emerald-700 border-emerald-300">
                        Active
                      </Badge>
                    </TableCell>
                    <TableCell className="text-[11px] text-muted-foreground">
                      {head.remarks}
                    </TableCell>
                    <TableCell className="text-right pr-4">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleOpenEdit(head)}
                          className="h-7 w-7 rounded-lg text-slate-600 hover:text-brand-600"
                          title="Edit Account Head"
                        >
                          <Edit className="h-3.5 w-3.5" />
                        </Button>
                        {isCustom && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDeleteCustomHead(head.headId)}
                            className="h-7 w-7 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50"
                            title="Delete Custom Head"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </CardContent>

      {/* EDIT MASTER HEAD DIALOG */}
      <Dialog open={!!editingHead} onOpenChange={(open) => !open && setEditingHead(null)}>
        <DialogContent className="sm:max-w-[480px] rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Edit className="h-4 w-4 text-brand-600" />
              Edit Account Head ({editingHead?.headCode})
            </DialogTitle>
            <DialogDescription className="text-xs">
              Update Gurmukhi Punjabi title, English description, sub-category, or remarks for this official head.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 py-2 text-xs">
            <div className="space-y-1">
              <Label className="text-[10px] uppercase font-bold text-slate-500">Punjabi Name (ਨਾਮ ਖਾਤਾ ਗੁਰਮੁਖੀ)</Label>
              <Input
                value={editPunjabi}
                onChange={e => setEditPunjabi(e.target.value)}
                className="h-8 text-xs font-semibold"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[10px] uppercase font-bold text-slate-500">English Name</Label>
              <Input
                value={editEnglish}
                onChange={e => setEditEnglish(e.target.value)}
                className="h-8 text-xs font-semibold"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[10px] uppercase font-bold text-slate-500">Sub-Category</Label>
              <Input
                value={editSubCategory}
                onChange={e => setEditSubCategory(e.target.value)}
                className="h-8 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[10px] uppercase font-bold text-slate-500">Remarks / Directives</Label>
              <Input
                value={editRemarks}
                onChange={e => setEditRemarks(e.target.value)}
                className="h-8 text-xs"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="ghost" size="sm" onClick={() => setEditingHead(null)} className="text-xs h-8">
              Cancel
            </Button>
            <Button size="sm" onClick={handleSaveEdit} className="text-xs h-8 bg-brand-600 hover:bg-brand-700 text-white font-bold">
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
