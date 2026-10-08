'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Download, Loader2, Printer, FileSpreadsheet, ArrowLeft } from 'lucide-react';
import { format } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { Suspense } from 'react';
import Link from 'next/link';
import { fetchAllBudgets } from '@/lib/budget-storage';
import { BudgetDocument } from '@/types/budget-builder';
import { SEED_SGPC_BUDGET } from '@/app/dashboard/budgets/seed-sgpc-budget';
import { BudgetReportView } from '@/app/dashboard/budgets/budget-report-view';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useLanguage } from '@/context/language-context';

export const dynamic = 'force-dynamic';

function BudgetSummaryReportContent() {
  const { isPunjabi, t } = useLanguage();
  const [budgets, setBudgets] = React.useState<BudgetDocument[]>([SEED_SGPC_BUDGET]);
  const [selectedBudgetId, setSelectedBudgetId] = React.useState<string>(SEED_SGPC_BUDGET.budgetId);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    fetchAllBudgets()
      .then(list => {
        if (list && list.length > 0) {
          setBudgets(list);
          if (!list.some(b => b.budgetId === selectedBudgetId)) {
            setSelectedBudgetId(list[0].budgetId);
          }
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const activeBudget = React.useMemo(() => {
    return budgets.find(b => b.budgetId === selectedBudgetId || b.id === selectedBudgetId) || budgets[0] || SEED_SGPC_BUDGET;
  }, [budgets, selectedBudgetId]);

  if (loading) {
    return (
      <div className="flex h-[50vh] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-brand-600 opacity-60" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link href="/dashboard/budgets" className="text-xs text-brand-600 hover:underline flex items-center gap-1 font-semibold">
              <ArrowLeft className="w-3 h-3" />
              {isPunjabi ? 'ਬਜਟ ਬਿਲਡਰ ਤੇ ਵਾਪਸ ਜਾਓ' : 'Back to Budget Builder'}
            </Link>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {isPunjabi ? 'ਸੰਸਥਾਗਤ ਬਜਟ ਰਿਪੋਰਟ' : 'Institutional Budget Summary Report'}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {isPunjabi
              ? 'ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ ਅਧੀਨ ਆਮਦਨ, ਵਿੱਤੀ ਸਹਾਇਤਾ ਅਤੇ ੬੧ ਖ਼ਰਚਾ ਮੱਦਾਂ ਦਾ ਅਧਿਕਾਰਤ ਵਿੱਤੀ ਵੇਰਵਾ।'
              : 'Official SGPC dynamic summary statement formatted with Income, P/L Support, and 61 Operating Expense Heads.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Select value={selectedBudgetId} onValueChange={setSelectedBudgetId}>
            <SelectTrigger className="w-[280px] h-9 text-xs">
              <SelectValue placeholder="Select budget..." />
            </SelectTrigger>
            <SelectContent>
              {budgets.map(b => (
                <SelectItem key={b.budgetId} value={b.budgetId} className="text-xs">
                  {b.budgetName} ({b.financialYear})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <BudgetReportView budget={activeBudget} />
    </div>
  );
}

export default function BudgetSummaryReportPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-[60svh] w-full items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-brand-600 opacity-40" />
        </div>
      }
    >
      <BudgetSummaryReportContent />
    </Suspense>
  );
}
