'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Landmark,
  RefreshCw,
  TrendingDown,
  Building2,
  Users,
  GraduationCap,
  FileCheck2,
  Receipt,
  ShieldCheck,
  AlertCircle,
  Sparkles,
  ArrowDownToLine
} from 'lucide-react';
import type { FinanceDataSnapshot } from '@/lib/budget-finance-integration';

interface FinanceDataIntegrationBannerProps {
  snapshot: FinanceDataSnapshot;
  onRefresh: () => void;
  onApplyActualsToBudget: () => void;
  isRefreshing?: boolean;
}

export function FinanceDataIntegrationBanner({
  snapshot,
  onRefresh,
  onApplyActualsToBudget,
  isRefreshing = false,
}: FinanceDataIntegrationBannerProps) {
  const inr = (val: number) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(val);

  return (
    <Card className="rounded-3xl border-brand-200 bg-gradient-to-r from-brand-50/70 via-white to-amber-50/40 shadow-sm overflow-hidden mb-6">
      <CardHeader className="py-4 px-6 border-b border-brand-100 bg-brand-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-2xl bg-brand-700 text-white flex items-center justify-center font-black shadow-md">
            <Landmark className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <CardTitle className="text-base font-black text-slate-900">
                Finance Data Integration
              </CardTitle>
              <Badge className="bg-brand-600 text-white text-[10px] font-black uppercase">
                Verified Actuals Reference
              </Badge>
              <Badge variant="outline" className="border-brand-300 text-brand-900 font-bold text-[10px]">
                FY {snapshot.sourceFinancialYear} Reference
              </Badge>
            </div>
            <CardDescription className="text-xs text-slate-600 mt-0.5 flex items-center gap-2 flex-wrap">
              <span>Fetched: {new Date(snapshot.fetchDate).toLocaleString('en-IN')}</span>
              <span>•</span>
              <span>Source: Tally Day Book, Chart of Accounts, Bank Heads &amp; Payroll</span>
            </CardDescription>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            size="sm"
            variant="outline"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="h-8 px-3 rounded-xl text-xs font-bold border-brand-300 hover:bg-brand-50 text-brand-900 gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin text-brand-600' : ''}`} />
            <span>Re-fetch Finance Data</span>
          </Button>

          <Button
            size="sm"
            onClick={onApplyActualsToBudget}
            className="h-8 px-3 rounded-xl text-xs font-bold bg-brand-600 hover:bg-brand-700 text-white shadow-sm gap-1.5"
            title="Auto-fill verified previous year actuals into budget heads"
          >
            <ArrowDownToLine className="h-3.5 w-3.5" />
            <span>Auto-fill Previous Year Actuals</span>
          </Button>
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-6 space-y-4">
        {/* 7 Core Finance Streams Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
          {/* 1. Actual Expenses */}
          <div className="rounded-2xl border border-rose-200 bg-white p-3 shadow-xs">
            <div className="flex items-center justify-between text-rose-600 mb-1">
              <span className="text-[10px] font-black uppercase tracking-wider">Actual Expenses</span>
              <TrendingDown className="h-3.5 w-3.5" />
            </div>
            <div className="text-sm font-black text-slate-900">{inr(snapshot.actualExpensesTotal)}</div>
            <p className="text-[9px] text-slate-500 mt-0.5 leading-tight">Previous expenditure reference</p>
          </div>

          {/* 2. Tally Ledger Balances */}
          <div className="rounded-2xl border border-indigo-200 bg-white p-3 shadow-xs">
            <div className="flex items-center justify-between text-indigo-600 mb-1">
              <span className="text-[10px] font-black uppercase tracking-wider">Tally Ledgers</span>
              <FileCheck2 className="h-3.5 w-3.5" />
            </div>
            <div className="text-sm font-black text-slate-900">{inr(snapshot.tallyPosition.totalDebit)}</div>
            <p className="text-[9px] text-slate-500 mt-0.5 leading-tight">{snapshot.tallyPosition.activeLedgersCount} double-entry accounts</p>
          </div>

          {/* 3. Bank Balances */}
          <div className="rounded-2xl border border-emerald-200 bg-white p-3 shadow-xs">
            <div className="flex items-center justify-between text-emerald-600 mb-1">
              <span className="text-[10px] font-black uppercase tracking-wider">Bank Funds</span>
              <Building2 className="h-3.5 w-3.5" />
            </div>
            <div className="text-sm font-black text-slate-900">{inr(snapshot.bankBalances.totalAvailable)}</div>
            <p className="text-[9px] text-slate-500 mt-0.5 leading-tight">{snapshot.bankBalances.bankCount} operational banks</p>
          </div>

          {/* 4. Salary Expenditure */}
          <div className="rounded-2xl border border-blue-200 bg-white p-3 shadow-xs">
            <div className="flex items-center justify-between text-blue-600 mb-1">
              <span className="text-[10px] font-black uppercase tracking-wider">Salary Payroll</span>
              <Users className="h-3.5 w-3.5" />
            </div>
            <div className="text-sm font-black text-slate-900">{inr(snapshot.salaryExpenditure.totalSalarySpent)}</div>
            <p className="text-[9px] text-slate-500 mt-0.5 leading-tight">{snapshot.salaryExpenditure.activeStaffCount} staff estimates</p>
          </div>

          {/* 5. Fee Collections */}
          <div className="rounded-2xl border border-amber-200 bg-white p-3 shadow-xs">
            <div className="flex items-center justify-between text-amber-600 mb-1">
              <span className="text-[10px] font-black uppercase tracking-wider">Fee Collections</span>
              <GraduationCap className="h-3.5 w-3.5" />
            </div>
            <div className="text-sm font-black text-slate-900">{inr(snapshot.feeCollections.totalFeesCollected)}</div>
            <p className="text-[9px] text-slate-500 mt-0.5 leading-tight">Institutional income reference</p>
          </div>

          {/* 6. Advances and Settlements */}
          <div className="rounded-2xl border border-purple-200 bg-white p-3 shadow-xs">
            <div className="flex items-center justify-between text-purple-600 mb-1">
              <span className="text-[10px] font-black uppercase tracking-wider">Advances</span>
              <Receipt className="h-3.5 w-3.5" />
            </div>
            <div className="text-sm font-black text-slate-900">{inr(snapshot.advancesPosition.outstandingAdvance)}</div>
            <p className="text-[9px] text-slate-500 mt-0.5 leading-tight">Separate asset position</p>
          </div>

          {/* 7. Purchase and Bills */}
          <div className="rounded-2xl border border-cyan-200 bg-white p-3 shadow-xs">
            <div className="flex items-center justify-between text-cyan-600 mb-1">
              <span className="text-[10px] font-black uppercase tracking-wider">Procurement</span>
              <Receipt className="h-3.5 w-3.5" />
            </div>
            <div className="text-sm font-black text-slate-900">{inr(snapshot.purchaseAndBills.totalProcurement)}</div>
            <p className="text-[9px] text-slate-500 mt-0.5 leading-tight">{snapshot.purchaseAndBills.billCount} verified bills</p>
          </div>
        </div>

        {/* Safeguard Invariant Notice */}
        <div className="flex items-start gap-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 p-2.5 text-xs text-amber-900 dark:text-amber-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
          <div className="leading-relaxed">
            <span className="font-bold">Accounting Rule &amp; Safeguard: </span>
            <span>Advances (Outstanding: {inr(snapshot.advancesPosition.outstandingAdvance)}) are tracked strictly as separate asset receivables and are </span>
            <span className="font-black text-amber-950 dark:text-amber-100 underline decoration-amber-600">NOT counted as expenditure</span>
            <span> until properly settled or classified. Finance actuals provide historical verification and will never overwrite your proposed budget allocations.</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

