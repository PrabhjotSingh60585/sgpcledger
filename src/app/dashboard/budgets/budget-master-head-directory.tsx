'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Search, Sparkles, CheckCircle2, XCircle, Filter, BookOpen, Sliders, Layers, Link2 } from 'lucide-react';
import { SGPC_OFFICIAL_ACCOUNT_HEADS } from './budget-master-heads';
import { BudgetMasterHead, BudgetCategory } from '@/types/budget-builder';
import { Plus, X, Edit, Trash2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { DEFAULT_ACCOUNTS } from '@/lib/accounts-store';

const CUSTOM_HEADS_KEY = 'sgpc_custom_budget_master_heads';
const HEAD_MAPPINGS_KEY = 'sgpc_budget_head_coa_mappings';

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

  const [headMappings, setHeadMappings] = React.useState<Record<string, string>>(() => {
    if (typeof window === 'undefined') return {};
    try {
      const stored = localStorage.getItem(HEAD_MAPPINGS_KEY);
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  });

  const [isAddOpen, setIsAddOpen] = React.useState(false);
  const [newCode, setNewCode] = React.useState('');
  const [newPunjabi, setNewPunjabi] = React.useState('');
  const [newEnglish, setNewEnglish] = React.useState('');
  const [newCategory, setNewCategory] = React.useState<BudgetCategory>('expense');
  const [newSubCategory, setNewSubCategory] = React.useState('Institutional Operational');
  const [newMappedAccountId, setNewMappedAccountId] = React.useState('');
  const [newRemarks, setNewRemarks] = React.useState('');

  const [editingHead, setEditingHead] = React.useState<BudgetMasterHead | null>(null);
  const [editPunjabi, setEditPunjabi] = React.useState('');
  const [editEnglish, setEditEnglish] = React.useState('');
  const [editCategory, setEditCategory] = React.useState<BudgetCategory>('expense');
  const [editSubCategory, setEditSubCategory] = React.useState('');
  const [editMappedAccountId, setEditMappedAccountId] = React.useState('');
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
    setEditCategory(head.category);
    setEditSubCategory(head.subCategory || '');
    setEditMappedAccountId(headMappings[head.headId] || headMappings[head.headCode] || '');
    setEditRemarks(head.remarks || '');
  };

  const handleSaveEdit = () => {
    if (!editingHead) return;
    const isCustom = customHeads.some(h => h.headId === editingHead.headId);

    // Save mapping
    const newMappings = {
      ...headMappings,
      [editingHead.headId]: editMappedAccountId,
      [editingHead.headCode]: editMappedAccountId,
    };
    setHeadMappings(newMappings);
    try {
      localStorage.setItem(HEAD_MAPPINGS_KEY, JSON.stringify(newMappings));
    } catch (e) {}

    if (isCustom) {
      const updated = customHeads.map(h => {
        if (h.headId === editingHead.headId) {
          return {
            ...h,
            punjabiName: editPunjabi.trim() || h.punjabiName,
            englishName: editEnglish.trim() || h.englishName,
            category: editCategory,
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
          category: editCategory,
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
      title: 'Budget Head Updated 🟢',
      description: `Changes & account mappings for ${editEnglish || editingHead.englishName} saved.`,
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

    if (newMappedAccountId) {
      const newMappings = {
        ...headMappings,
        [head.headId]: newMappedAccountId,
        [head.headCode]: newMappedAccountId,
      };
      setHeadMappings(newMappings);
      try {
        localStorage.setItem(HEAD_MAPPINGS_KEY, JSON.stringify(newMappings));
      } catch (e) {}
    }

    toast({ title: 'Master Head Created', description: `Successfully added ${head.englishName} (${head.headCode}) with account mapping.` });
    setNewCode('');
    setNewPunjabi('');
    setNewEnglish('');
    setNewMappedAccountId('');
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
    <Card className="border border-slate-200 dark:border-slate-800 shadow-sm rounded-3xl overflow-hidden">
      <CardHeader className="py-4 px-6 border-b border-slate-200 bg-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <CardTitle className="text-base font-black flex items-center gap-2 text-slate-900">
              <Sliders className="w-5 h-5 text-brand-600" />
              Budget Customisation &amp; Account Mapping
            </CardTitle>
            <Badge className="bg-brand-600 text-white text-[10px] font-black uppercase">Slide 03</Badge>
          </div>
          <CardDescription className="text-xs text-slate-600 mt-1">
            Manage institutional budget categories, configure custom budget heads, edit descriptions, parent categories, and establish authoritative Chart of Accounts (COA) / Tally ledger mappings.
          </CardDescription>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            size="sm"
            onClick={() => setIsAddOpen(true)}
            className="text-xs h-8 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold gap-1.5 shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create New Budget Head</span>
          </Button>
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-6 space-y-4">
        {/* Filters and Search Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Button
              size="sm"
              variant={filterCategory === 'all' ? 'default' : 'outline'}
              className="text-xs h-8 rounded-xl font-bold"
              onClick={() => setFilterCategory('all')}
            >
              All Heads ({allHeads.length})
            </Button>
            <Button
              size="sm"
              variant={filterCategory === 'income' ? 'default' : 'outline'}
              className="text-xs h-8 rounded-xl font-bold"
              onClick={() => setFilterCategory('income')}
            >
              Income (12)
            </Button>
            <Button
              size="sm"
              variant={filterCategory === 'pl_support' ? 'default' : 'outline'}
              className="text-xs h-8 rounded-xl font-bold"
              onClick={() => setFilterCategory('pl_support')}
            >
              P/L Support (4)
            </Button>
            <Button
              size="sm"
              variant={filterCategory === 'expense' ? 'default' : 'outline'}
              className="text-xs h-8 rounded-xl font-bold"
              onClick={() => setFilterCategory('expense')}
            >
              Expense ({allHeads.filter(h => h.category === 'expense').length})
            </Button>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <Input
              placeholder="Search code, name, category..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="pl-8 h-8 text-xs rounded-xl"
            />
          </div>
        </div>

        {/* Heads Directory Table */}
        <div className="rounded-2xl border border-slate-200 overflow-x-auto min-w-0">
          <Table className="min-w-[850px] text-xs">
            <TableHeader className="bg-slate-100/80">
              <TableRow>
                <TableHead className="w-16 font-black">Code</TableHead>
                <TableHead className="w-56 font-black">Budget Head Name</TableHead>
                <TableHead className="w-32 font-black">Category</TableHead>
                <TableHead className="w-48 font-black">Parent Category / Group</TableHead>
                <TableHead className="w-64 font-black">COA / Tally Account Mapping</TableHead>
                <TableHead className="w-24 text-right font-black">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredHeads.map(head => {
                const isCustom = customHeads.some(h => h.headId === head.headId);
                const mappedAccId = headMappings[head.headId] || headMappings[head.headCode];
                const mappedAccount = DEFAULT_ACCOUNTS.find(a => a.id === mappedAccId || a.code === mappedAccId);

                return (
                  <TableRow key={head.headId} className="hover:bg-slate-50/70">
                    <TableCell className="font-mono font-bold text-slate-700">{head.headCode}</TableCell>
                    <TableCell>
                      <div className="font-bold text-slate-900">{head.englishName}</div>
                      {head.punjabiName && <div className="text-[10px] text-slate-500">{head.punjabiName}</div>}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={`text-[9px] uppercase font-bold ${
                          head.category === 'income'
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                            : head.category === 'pl_support'
                            ? 'border-blue-300 bg-blue-50 text-blue-800'
                            : 'border-rose-300 bg-rose-50 text-rose-800'
                        }`}
                      >
                        {head.category}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-slate-600 font-medium">
                      {head.subCategory || 'Institutional Operational'}
                    </TableCell>
                    <TableCell>
                      {mappedAccount ? (
                        <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                          <Link2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          <span className="truncate">Mapped: {mappedAccount.code} • {mappedAccount.name}</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-400 bg-slate-50 px-2 py-0.5 rounded-lg border border-slate-200">
                          <span>Unmapped</span>
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleOpenEdit(head)}
                          className="h-7 w-7 p-0 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-lg"
                          title="Edit head & mappings"
                        >
                          <Edit className="h-3.5 w-3.5" />
                        </Button>
                        {isCustom && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleDeleteCustomHead(head.headId)}
                            className="h-7 w-7 p-0 text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded-lg"
                            title="Remove custom head"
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

      {/* CREATE NEW HEAD DIALOG */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Plus className="h-5 w-5 text-amber-600" />
              Create Custom Budget Head
            </DialogTitle>
            <DialogDescription className="text-xs">
              Add a new operational budget head with parent category and Chart of Accounts linkage.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Head Code</Label>
                <Input
                  placeholder="e.g. EXP-62"
                  value={newCode}
                  onChange={e => setNewCode(e.target.value)}
                  className="h-8 text-xs font-mono"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Category</Label>
                <Select value={newCategory} onValueChange={(val: any) => setNewCategory(val)}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="expense">Expense</SelectItem>
                    <SelectItem value="income">Income</SelectItem>
                    <SelectItem value="pl_support">P/L Support</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">English Name *</Label>
              <Input
                placeholder="e.g. Solar Energy Maintenance"
                value={newEnglish}
                onChange={e => setNewEnglish(e.target.value)}
                className="h-8 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Punjabi Name (ਗੁਰਮੁਖੀ)</Label>
              <Input
                placeholder="e.g. ਸੋਲਰ ਪਲਾਂਟ ਸਾਂਭ-ਸੰਭਾਲ"
                value={newPunjabi}
                onChange={e => setNewPunjabi(e.target.value)}
                className="h-8 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Parent Category / Subcategory</Label>
              <Input
                placeholder="e.g. Campus Facilities &amp; Energy"
                value={newSubCategory}
                onChange={e => setNewSubCategory(e.target.value)}
                className="h-8 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">COA / Tally Ledger Mapping</Label>
              <Select value={newMappedAccountId} onValueChange={setNewMappedAccountId}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="Select Chart of Accounts head..." />
                </SelectTrigger>
                <SelectContent className="max-h-56">
                  {DEFAULT_ACCOUNTS.map(a => (
                    <SelectItem key={a.id} value={a.id} className="text-xs">
                      {a.code} • {a.name} ({a.category})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Description / Remarks</Label>
              <Textarea
                placeholder="Operational purpose of this budget head..."
                value={newRemarks}
                onChange={e => setNewRemarks(e.target.value)}
                className="text-xs min-h-[60px]"
              />
            </div>
          </div>

          <DialogFooter>
            <Button size="sm" variant="outline" onClick={() => setIsAddOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleAddHead} className="bg-amber-600 hover:bg-amber-700 text-white font-bold">
              Add Budget Head
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* EDIT HEAD DIALOG */}
      <Dialog open={Boolean(editingHead)} onOpenChange={open => !open && setEditingHead(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Edit className="h-5 w-5 text-blue-600" />
              Edit Budget Head &amp; Mappings
            </DialogTitle>
            <DialogDescription className="text-xs">
              Configure head details and Chart of Accounts linkage for {editingHead?.headCode}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <Label className="text-xs font-semibold">English Name</Label>
              <Input
                value={editEnglish}
                onChange={e => setEditEnglish(e.target.value)}
                className="h-8 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Punjabi Name</Label>
              <Input
                value={editPunjabi}
                onChange={e => setEditPunjabi(e.target.value)}
                className="h-8 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Parent Category / Subcategory</Label>
              <Input
                value={editSubCategory}
                onChange={e => setEditSubCategory(e.target.value)}
                className="h-8 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">COA / Tally Ledger Mapping</Label>
              <Select value={editMappedAccountId} onValueChange={setEditMappedAccountId}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="Map to Chart of Accounts head..." />
                </SelectTrigger>
                <SelectContent className="max-h-56">
                  {DEFAULT_ACCOUNTS.map(a => (
                    <SelectItem key={a.id} value={a.id} className="text-xs">
                      {a.code} • {a.name} ({a.category})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Description / Remarks</Label>
              <Textarea
                value={editRemarks}
                onChange={e => setEditRemarks(e.target.value)}
                className="text-xs min-h-[60px]"
              />
            </div>
          </div>

          <DialogFooter>
            <Button size="sm" variant="outline" onClick={() => setEditingHead(null)}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleSaveEdit} className="bg-brand-600 hover:bg-brand-700 text-white font-bold">
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
