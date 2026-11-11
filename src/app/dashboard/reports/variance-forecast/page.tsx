'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ChevronLeft, TrendingUp, Coins, Landmark } from 'lucide-react';
import { useData } from '@/context/data-context';
import { useRouter } from 'next/navigation';

const money = (value: number) => '?' + value.toLocaleString('en-IN', { maximumFractionDigits: 0 });

export default function VarianceForecastReportPage() {
  const router = useRouter();
  const { salaries, parties, expenses } = useData();
  const budgets = React.useMemo(() => (parties || []).filter(p => p.type === 'Budget Head'), [parties]);
  const totalBudget = React.useMemo(() => budgets.reduce((sum, item: any) => sum + Number(item.preapprovedAmount || 0), 0), [budgets]);
  const totalExpenses = React.useMemo(() => (expenses || []).reduce((sum, item: any) => sum + Number(item.amount || 0), 0), [expenses]);
  const monthlyPayroll = React.useMemo(() => (salaries || []).reduce((sum, item: any) => sum + Number(item.netSalary || 0), 0), [salaries]);
  const variance = totalBudget - totalExpenses;

  return <div className="space-y-8 animate-in fade-in duration-500 text-slate-900">
    <div className="flex items-center gap-4">
      <Button variant="ghost" size="icon" onClick={() => router.back()} className="rounded-full h-10 w-10 border shadow-sm"><ChevronLeft className="h-6 w-6" /></Button>
      <div><h1 className="text-3xl font-black tracking-tight uppercase">Budget Variance &amp; Payroll Outlook</h1><p className="text-xs text-muted-foreground mt-1">Calculated from the budget, expense, and salary records currently available.</p></div>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      <Card className="rounded-3xl border-none shadow-md bg-white p-6"><CardHeader className="p-0 pb-4 flex flex-row items-center justify-between"><span className="text-[10px] font-black uppercase text-muted-foreground">Budget allotment</span><Coins className="h-5 w-5 text-primary" /></CardHeader><CardContent className="p-0"><h2 className="text-3xl font-black">{money(totalBudget)}</h2><p className="text-xs text-muted-foreground mt-1">{budgets.length} registered budget heads</p></CardContent></Card>
      <Card className="rounded-3xl border-none shadow-md bg-white p-6"><CardHeader className="p-0 pb-4 flex flex-row items-center justify-between"><span className="text-[10px] font-black uppercase text-muted-foreground">Recorded expenses</span><TrendingUp className="h-5 w-5 text-red-500" /></CardHeader><CardContent className="p-0"><h2 className="text-3xl font-black">{money(totalExpenses)}</h2><p className="text-xs text-muted-foreground mt-1">{expenses?.length || 0} expense records available</p></CardContent></Card>
      <Card className="rounded-3xl border-none shadow-md bg-white p-6"><CardHeader className="p-0 pb-4 flex flex-row items-center justify-between"><span className="text-[10px] font-black uppercase text-muted-foreground">Payroll snapshot</span><Landmark className="h-5 w-5 text-green-600" /></CardHeader><CardContent className="p-0"><h2 className="text-3xl font-black">{money(monthlyPayroll)}</h2><p className="text-xs text-muted-foreground mt-1">Total net salary across loaded records</p></CardContent></Card>
    </div>
    <Card className="rounded-3xl border-none shadow-xl bg-white overflow-hidden"><CardHeader className="bg-primary/5 p-6 border-b"><CardTitle className="text-xl font-black uppercase">Variance &amp; planning summary</CardTitle><CardDescription>Totals below are direct calculations; payroll outlook repeats the current loaded salary total as a planning baseline, not a forecast of actual payments.</CardDescription></CardHeader><CardContent className="p-6 grid gap-5 md:grid-cols-2">
      <div className="rounded-2xl border p-5"><p className="text-xs font-bold uppercase text-muted-foreground">Budget position</p><p className={'mt-2 text-2xl font-black ' + (variance >= 0 ? 'text-emerald-700' : 'text-red-700')}>{money(Math.abs(variance))} {variance >= 0 ? 'remaining' : 'above allotment'}</p><p className="mt-2 text-sm text-slate-600">Calculated as total budget allotment minus all loaded expense records. This is an aggregate comparison, not a period-matched accounting variance.</p></div>
      <div className="rounded-2xl border p-5"><p className="text-xs font-bold uppercase text-muted-foreground">Payroll planning baseline</p><div className="mt-3 grid grid-cols-3 gap-2 text-sm">{[1,2,3].map(month => <div key={month} className="rounded-xl bg-slate-50 p-3"><p className="text-[10px] font-bold text-muted-foreground">Month {month}</p><p className="mt-1 font-black">{money(monthlyPayroll)}</p></div>)}</div><p className="mt-2 text-sm text-slate-600">Each month uses the loaded salary total as a fixed baseline. It does not include hiring, increments, arrears, or pending approvals.</p></div>
    </CardContent></Card>
  </div>;
}
