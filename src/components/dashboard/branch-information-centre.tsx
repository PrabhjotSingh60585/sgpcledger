'use client';

import * as React from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowUpRight, CheckCircle2, Clock, Database, ShieldAlert } from 'lucide-react';
import { useData } from '@/context/data-context';
import { useLanguage } from '@/context/language-context';
import { buildInstitutionalInformationSnapshot } from './branch-dashboard-registry';

function fmtINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);
}

export function BranchInformationCentre() {
  const data = useData();
  const { language } = useLanguage();
  const isPa = language === 'pa';
  const snap = React.useMemo(() => buildInstitutionalInformationSnapshot(data), [data]);

  return (
    <section aria-label={isPa ? 'ਸੰਸਥਾਗਤ ਜਾਣਕਾਰੀ ਕੇਂਦਰ' : 'Institutional Information Centre'} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
        <div>
          <h2 className="text-sm font-black uppercase tracking-wider text-foreground">
            {isPa ? 'ਸੰਸਥਾਗਤ ਜਾਣਕਾਰੀ ਕੇਂਦਰ' : 'Institutional Information Centre'}
          </h2>
          <p className="text-xs text-muted-foreground">
            {isPa
              ? `ਕਾਰਜ ਮਿਤੀ ${snap.businessDate} · ਅਸਲ ਰਿਕਾਰਡਾਂ ਤੇ ਅਧਾਰਤ ਸੰਖੇਪ`
              : `Business Date ${snap.businessDate} · Live authoritative figures & action deadlines`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {snap.providerHealth.map((p) => (
            <Badge
              key={p.key}
              variant={p.state === 'ready' ? 'secondary' : p.state === 'loading' ? 'outline' : 'destructive'}
              className="text-[10px] font-semibold"
            >
              <Database className="mr-1 h-2.5 w-2.5" />
              {p.label}: {p.state === 'unavailable' ? 'Prototype / Pending' : p.state}
            </Badge>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        <Card className="shadow-xs">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {isPa ? 'ਅੱਜ ਸੰਸਥਾ ਵਿੱਚ' : 'Today at Institution'}
            </CardTitle>
            <CardDescription className="text-xs">{snap.businessDate}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span>Fee Receipts ({snap.todayStats.feeReceiptsCount})</span>
              <Link href="/dashboard/fee-management" className="font-bold hover:underline inline-flex items-center gap-0.5">
                {fmtINR(snap.todayStats.feeCollectedAmount)} <ArrowUpRight className="h-3 w-3" />
              </Link>
            </div>
            <div className="flex justify-between">
              <span>Direct Expenses ({snap.todayStats.expensesCount})</span>
              <Link href="/dashboard/expenses" className="font-bold hover:underline inline-flex items-center gap-0.5">
                {fmtINR(snap.todayStats.expensesAmount)} <ArrowUpRight className="h-3 w-3" />
              </Link>
            </div>
            <div className="flex justify-between">
              <span>Staff on Leave Today</span>
              <Link href="/dashboard/leaves" className="font-bold hover:underline">
                {snap.todayStats.staffOnApprovedLeaveToday} / {snap.todayStats.staffActiveCount}
              </Link>
            </div>
            <div className="flex justify-between">
              <span>Active Students</span>
              <Link href="/dashboard/academics?tab=students" className="font-bold hover:underline">
                {snap.todayStats.activeStudentsCount}
              </Link>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-xs">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {isPa ? 'ਵਿੱਤੀ ਸਥਿਤੀ ਅਤੇ ਨਕਦੀ' : 'Financial Position & Closing'}
            </CardTitle>
            <CardDescription className="text-xs">
              {snap.financialPosition.latestClosingDate
                ? `Last Close: ${snap.financialPosition.latestClosingDate} (${snap.financialPosition.latestClosingStatus})`
                : 'No closing snapshot recorded yet'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span>Counted Physical Cash</span>
              <span className="font-bold">
                {snap.financialPosition.latestPhysicalCash !== null
                  ? fmtINR(snap.financialPosition.latestPhysicalCash)
                  : 'Not Recorded'}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Signed Cash Variance</span>
              <span
                className={`font-bold ${
                  (snap.financialPosition.latestCashVariance || 0) !== 0 ? 'text-amber-600' : 'text-emerald-700'
                }`}
              >
                {snap.financialPosition.latestCashVariance !== null
                  ? fmtINR(snap.financialPosition.latestCashVariance)
                  : 'N/A'}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Open Advances ({snap.financialPosition.outstandingAdvancesCount})</span>
              <Link href="/dashboard/advances" className="font-bold hover:underline">
                {fmtINR(snap.financialPosition.outstandingAdvancesAmount)}
              </Link>
            </div>
            <div className="flex justify-between">
              <span>Draft / Pending Salaries</span>
              <Link href="/dashboard/salary" className="font-bold hover:underline">
                {snap.financialPosition.pendingSalariesCount}
              </Link>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-xs">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {isPa ? 'ਕਾਰਜਸ਼ੀਲ ਸਿਹਤ' : 'Operational Health & Reports'}
            </CardTitle>
            <CardDescription className="text-xs">Inventory, Procurement & Catalog</CardDescription>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span>Low-Stock Alerts</span>
              <Link href="/dashboard/stock" className="font-bold hover:underline">
                {snap.operationsHealth.lowStockItemsCount}
              </Link>
            </div>
            <div className="flex justify-between">
              <span>Pending Purchase Orders</span>
              <Link href="/dashboard/purchases" className="font-bold hover:underline">
                {snap.operationsHealth.pendingPurchaseOrdersCount}
              </Link>
            </div>
            <div className="flex justify-between">
              <span>Authorized Reports</span>
              <Link href="/dashboard/reports" className="font-bold hover:underline">
                {snap.operationsHealth.reportCatalogCount}
              </Link>
            </div>
            <div className="flex justify-between">
              <span>Prototype Modules</span>
              <span className="text-muted-foreground font-medium">
                {snap.operationsHealth.prototypeSlidesCount} (Infrastructure)
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-xs">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {isPa ? 'ਕਾਰਵਾਈ ਕਤਾਰ' : 'Action & Deadline Queue'}
            </CardTitle>
            <CardDescription className="text-xs">Authoritative open exceptions</CardDescription>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs">
            {snap.actionQueue.length === 0 ? (
              <div className="flex items-center gap-1.5 text-emerald-700 font-medium py-2">
                <CheckCircle2 className="h-3.5 w-3.5" /> No pending exceptions in branch scope.
              </div>
            ) : (
              snap.actionQueue.slice(0, 4).map((item) => (
                <Link
                  key={item.id}
                  href={item.route}
                  className="flex items-center justify-between rounded-md border px-2 py-1 hover:bg-muted/40 transition-colors"
                >
                  <span className="flex items-center gap-1.5 truncate pr-2">
                    {item.severity === 'high' ? (
                      <ShieldAlert className="h-3 w-3 text-rose-600 shrink-0" />
                    ) : (
                      <Clock className="h-3 w-3 text-amber-600 shrink-0" />
                    )}
                    <span className="truncate">{item.title}</span>
                  </span>
                  <Badge variant="outline" className="text-[10px] shrink-0">
                    {item.count}
                  </Badge>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
