'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Loader2, FileSpreadsheet, ArrowLeft, Landmark } from 'lucide-react';
import { Suspense } from 'react';
import Link from 'next/link';
import { fetchAllBudgets } from '@/lib/budget-storage';
import type { BudgetDocument } from '@/types/budget-builder';
import { BudgetReportView } from '@/app/dashboard/budgets/budget-report-view';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useLanguage } from '@/context/language-context';
import { useFinancialYear } from '@/context/financial-year-context';
import { resolveBranchKeys } from '@/lib/branch-alias-resolver';
import { getReportInstitutionIds, resolveReportInstitutionScope } from '@/lib/reporting/report-permission-engine';

import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { InstitutionalBudgetControlCentre } from '@/components/budgets/institutional-budget-control-centre';

export const dynamic = 'force-dynamic';

function BudgetSummaryReportContent() {
  const { isPunjabi } = useLanguage();
  const context = useData();
  const { selectedFinancialYear } = useFinancialYear();
  const selectedScope = context.selectedUserIdForAdmin
    ? resolveReportInstitutionScope(context, context.selectedUserIdForAdmin)
    : undefined;
  const institutionIds = selectedScope?.institutionIds || getReportInstitutionIds(context);
  const aliases = [...new Set(institutionIds.flatMap((id) => [...resolveBranchKeys(id, context)]))];
  const scopeKey = JSON.stringify(aliases.sort());
  const requestKey = `${selectedFinancialYear}:${scopeKey}`;
  const [result, setResult] = React.useState<{ key: string; budgets: BudgetDocument[]; error?: boolean }>();
  const [selectedBudgetId, setSelectedBudgetId] = React.useState('');
  const [activeReportTab, setActiveReportTab] = React.useState('tally_control');

  React.useEffect(() => {
    let cancelled = false;
    const allowed = new Set<string>(JSON.parse(scopeKey));
    if (!allowed.size) return;
    void fetchAllBudgets().then((list) => {
      if (cancelled) return;
      const scopedBudgets = list.filter((budget) => {
        const owner = String(budget.branchId || budget.institutionId || '').trim().toLowerCase();
        return allowed.has(owner) && budget.status !== 'VOIDED' &&
          (selectedFinancialYear === 'ALL' || budget.financialYear === selectedFinancialYear);
      });
      setResult({ key: requestKey, budgets: scopedBudgets });
    }).catch(() => {
      if (!cancelled) setResult({ key: requestKey, budgets: [], error: true });
    });
    return () => { cancelled = true; };
  }, [requestKey, scopeKey, selectedFinancialYear]);

  const budgets = result?.key === requestKey ? result.budgets : [];
  const activeBudget = budgets.find((budget) => budget.id === selectedBudgetId) || budgets[0];

  if (aliases.length && result?.key !== requestKey) {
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
              : 'Recorded institutional budgets and reports for the selected financial year.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Tabs value={activeReportTab} onValueChange={setActiveReportTab}>
            <TabsList className="bg-slate-100 dark:bg-slate-800">
              <TabsTrigger value="tally_control" className="text-xs gap-1.5 font-bold">
                <Landmark className="w-3.5 h-3.5 text-emerald-600" />
                {isPunjabi ? 'ਟੈਲੀ ਬਜਟ ਕੰਟਰੋਲ ਕੇਂਦਰ' : 'Tally Budget Control'}
              </TabsTrigger>
              <TabsTrigger value="dynamic_summary" className="text-xs gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600" />
                {isPunjabi ? 'ਗਤੀਸ਼ੀਲ ਸਾਰਣੀ (੬੧ ਮੱਦਾਂ)' : 'Dynamic Summary (61 Heads)'}
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {activeBudget && (
            <Select value={activeBudget.id} onValueChange={setSelectedBudgetId}>
              <SelectTrigger className="w-[240px] h-9 text-xs">
                <SelectValue placeholder="Select budget..." />
              </SelectTrigger>
              <SelectContent>
                {budgets.map(b => (
                  <SelectItem key={b.id} value={b.id} className="text-xs">
                    {b.budgetName} ({b.financialYear})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      {!activeBudget ? (
        <p role="status" className="rounded-lg border bg-card p-6 text-sm text-muted-foreground">
          {result?.key === requestKey && result.error ? 'Budget records could not be loaded.' : 'No recorded budgets are available for the selected institution and financial year.'}
        </p>
      ) : activeReportTab === 'tally_control' ? (
        <InstitutionalBudgetControlCentre key={activeBudget.id} budget={activeBudget} branchId={activeBudget.branchId || activeBudget.institutionId} />
      ) : (
        <BudgetReportView key={activeBudget.id} budget={activeBudget} />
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
