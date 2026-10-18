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

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { SgpcOfficialBudgetSchedule2026 } from '@/app/dashboard/budgets/sgpc-official-budget-schedule-2026';
import { Landmark } from 'lucide-react';

export const dynamic = 'force-dynamic';

function BudgetSummaryReportContent() {
  const { isPunjabi, t } = useLanguage();
  const [budgets, setBudgets] = React.useState<BudgetDocument[]>([SEED_SGPC_BUDGET]);
  const [selectedBudgetId, setSelectedBudgetId] = React.useState<string>(SEED_SGPC_BUDGET.budgetId);
  const [loading, setLoading] = React.useState(true);
  const [activeReportTab, setActiveReportTab] = React.useState<'official_schedules' | 'dynamic_summary'>('official_schedules');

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
            {isPunjabi ? 'ਸੰਸਥਾਗਤ ਬਜਟ ਰਿਪੋਰਟ ਅਤੇ ਅਧਿਕਾਰਤ ਨਮੂਨਾ ੨੦੨੬-੨੭' : 'Institutional Budget Summary & Official 2026-27 Schedules'}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {isPunjabi
              ? 'ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ ਬਜਟ ਫਾਈਲਾਂ ੨੦੨੬-੨੭ (ਭਾਗ ਅ, ਭਾਗ ੳ, ਬੱਸ ਵੇਰਵਾ, ਬੈਂਕ ਬੈਲੰਸ, ਪ੍ਰਸਤਾਵਿਤ ਉਸਾਰੀ) ਅਤੇ ਗਤੀਸ਼ੀਲ ੬੧ ਮੱਦਾਂ ਦਾ ਵੇਰਵਾ।'
              : 'Official SGPC Budget 2026-27 Schedules (Part B Income/Expenditure, Part A Staff Strength, Bus Transport Annexure 02, Bank Balances, Capital Estimates) and Dynamic 61 Heads.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Tabs value={activeReportTab} onValueChange={(val: any) => setActiveReportTab(val)}>
            <TabsList className="bg-slate-100 dark:bg-slate-800">
              <TabsTrigger value="official_schedules" className="text-xs gap-1.5">
                <Landmark className="w-3.5 h-3.5 text-brand-600" />
                {isPunjabi ? 'ਅਧਿਕਾਰਤ ਸ਼ਡਿਊਲ ੨੦੨੬-੨੭' : 'Official Schedules 2026-27'}
              </TabsTrigger>
              <TabsTrigger value="dynamic_summary" className="text-xs gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600" />
                {isPunjabi ? 'ਗਤੀਸ਼ੀਲ ਸਾਰਣੀ (੬੧ ਮੱਦਾਂ)' : 'Dynamic Summary (61 Heads)'}
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {activeReportTab === 'dynamic_summary' && (
            <Select value={selectedBudgetId} onValueChange={setSelectedBudgetId}>
              <SelectTrigger className="w-[240px] h-9 text-xs">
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
          )}
        </div>
      </div>

      {activeReportTab === 'official_schedules' ? (
        <SgpcOfficialBudgetSchedule2026 />
      ) : (
        <BudgetReportView budget={activeBudget} />
      )}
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
