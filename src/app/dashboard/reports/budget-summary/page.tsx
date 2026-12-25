'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Download, Loader2, Printer, FileSpreadsheet, ArrowLeft, Landmark, Layers } from 'lucide-react';
import { format } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { Suspense } from 'react';
import Link from 'next/link';
import { fetchAllBudgets, saveBudgetDocument } from '@/lib/budget-storage';
import { BudgetDocument } from '@/types/budget-builder';
import { SEED_SGPC_BUDGET } from '@/app/dashboard/budgets/seed-sgpc-budget';
import { SgpcOfficialBudgetGrid } from '@/components/budgets/sgpc-official-budget-grid';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useLanguage } from '@/context/language-context';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { SgpcOfficialBudgetSchedule2026 } from '@/app/dashboard/budgets/sgpc-official-budget-schedule-2026';
import { InstitutionalBudgetControlCentre } from '@/components/budgets/institutional-budget-control-centre';

export const dynamic = 'force-dynamic';

function BudgetSummaryReportContent() {
  const { isPunjabi, t } = useLanguage();
  const [budgets, setBudgets] = React.useState<BudgetDocument[]>([SEED_SGPC_BUDGET]);
  const [selectedBudgetId, setSelectedBudgetId] = React.useState<string>(SEED_SGPC_BUDGET.budgetId);
  const [loading, setLoading] = React.useState(true);
  const [activeReportTab, setActiveReportTab] = React.useState<'tally_control' | 'official_schedules' | 'dynamic_summary'>('tally_control');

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

  const handleUpdateBudget = React.useCallback((updated: BudgetDocument) => {
    setBudgets(prev => prev.map(b => (b.id === updated.id ? updated : b)));
  }, []);

  const handleSaveBudget = React.useCallback(async (override?: BudgetDocument) => {
    await saveBudgetDocument(override || activeBudget);
  }, [activeBudget]);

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
            {isPunjabi ? 'ਸੰਸਥਾਗਤ ਬਜਟ ਕੰਟਰੋਲ ਕੇਂਦਰ ਅਤੇ ਅਧਿਕਾਰਤ ਸ਼ਡਿਊਲ' : 'Institutional Budget Control Centre & Reports'}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {isPunjabi
              ? 'ਟੈਲੀ ਪ੍ਰਾਈਮ ਰੀਅਲ-ਟਾਈਮ ਫਾਈਨੈਂਸ਼ਲ ਕੰਟਰੋਲ, ਬੈਂਕ ਮੂਵਮੈਂਟ, ਐਡਵਾਂਸ ਡਿਊਲ-ਦਸਤਖ਼ਤੀ, ਅਤੇ ਅਧਿਕਾਰਤ ਬਜਟ ਸ਼ਡਿਊਲ।'
              : 'Real-time TallyPrime budget control, bank movements, dual-signatory advance funding, and official SGPC Ledger budget schedules.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Tabs value={activeReportTab} onValueChange={(val: any) => setActiveReportTab(val)}>
            <TabsList className="bg-slate-100 dark:bg-slate-800">
              <TabsTrigger value="tally_control" className="text-xs gap-1.5 font-bold">
                <Landmark className="w-3.5 h-3.5 text-emerald-600" />
                {isPunjabi ? 'ਟੈਲੀ ਬਜਟ ਕੰਟਰੋਲ ਕੇਂਦਰ' : 'Tally Budget Control'}
              </TabsTrigger>
              <TabsTrigger value="official_schedules" className="text-xs gap-1.5">
                <Layers className="w-3.5 h-3.5 text-brand-600" />
                {isPunjabi ? 'ਅਧਿਕਾਰਤ ਸ਼ਡਿਊਲ ੨੦੨੬-੨੭' : 'Official Schedules 2026-27'}
              </TabsTrigger>
              <TabsTrigger value="dynamic_summary" className="text-xs gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600" />
                {isPunjabi ? 'ਅਧਿਕਾਰਤ SGPC ਰਿਪੋਰਟਾਂ' : 'Official SGPC Reports'}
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

      {activeReportTab === 'tally_control' ? (
        <InstitutionalBudgetControlCentre budget={activeBudget} />
      ) : activeReportTab === 'official_schedules' ? (
        <SgpcOfficialBudgetSchedule2026 />
      ) : (
        <SgpcOfficialBudgetGrid
          budget={activeBudget}
          onUpdateBudget={handleUpdateBudget}
          onSaveBudget={handleSaveBudget}
          initialView="print_summary"
          isPreviewTab
        />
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
