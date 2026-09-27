'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Search, Sparkles, CheckCircle2, XCircle, Filter, BookOpen } from 'lucide-react';
import { SGPC_OFFICIAL_ACCOUNT_HEADS } from './budget-master-heads';
import { BudgetMasterHead } from '@/types/budget-builder';

export function BudgetMasterHeadDirectory() {
  const [filterCategory, setFilterCategory] = React.useState<'all' | 'income' | 'pl_support' | 'expense'>('all');
  const [searchQuery, setSearchQuery] = React.useState('');

  const filteredHeads = React.useMemo(() => {
    return SGPC_OFFICIAL_ACCOUNT_HEADS.filter(head => {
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
  }, [filterCategory, searchQuery]);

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

        <div className="pt-2">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search Punjabi, English title, or code..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="pl-8 h-8 text-xs"
            />
          </div>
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
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
