'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { 
    Wallet, 
    HandCoins, 
    ShoppingCart, 
    TrendingUp, 
    Target,
    AlertCircle,
    AlertTriangle,
    IndianRupee,
    GraduationCap,
    Clock,
    FileText,
    ClipboardList,
    CalendarClock
} from 'lucide-react';
import { useData } from '@/context/data-context';
import { cn } from '@/lib/utils';
import { isWithinInterval, startOfDay, endOfDay, parseISO, startOfMonth, endOfMonth, isValid } from 'date-fns';
import { Badge } from '@/components/ui/badge';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const StatCard = React.memo(({ title, value, subtext, icon: Icon, color, trend, footerLabel, footerValue }: { title: string, value: string, subtext: string, icon: React.ElementType, color: string, trend?: string, footerLabel?: string, footerValue?: string }) => (
    <Card className="border-none shadow-xl hover:shadow-2xl transition-all duration-500 group rounded-[2rem] md:rounded-[2.5rem] overflow-hidden bg-white dark:bg-slate-900 border-2 border-transparent hover:border-primary/10">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 p-6 md:p-8 pb-3 md:pb-4">
            <CardTitle className="text-[9px] md:text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground group-hover:text-primary transition-colors">{title}</CardTitle>
            <div className={cn("p-2.5 md:p-3 rounded-xl transition-all duration-500 group-hover:rotate-6 shadow-sm", color)}>
                <Icon className="h-4 w-4 md:h-5 md:w-5" />
            </div>
        </CardHeader>
        <CardContent className="p-6 md:p-8 pt-0 md:pt-0">
            <div className="flex items-baseline gap-2">
                <div className="text-2xl md:text-3xl font-black tracking-tighter text-slate-900 dark:text-slate-50 mb-1 font-mono tabular-nums">
                    {value}
                </div>
                {trend && <Badge variant="outline" className="text-[8px] md:text-[9px] font-black text-green-500 border-green-500/20 bg-green-500/5 uppercase mb-2">{trend}</Badge>}
            </div>
            <p className="text-[8px] md:text-[9px] font-black text-muted-foreground/60 uppercase tracking-widest truncate mb-4 md:mb-6">{subtext}</p>
            
            {footerLabel && (
                <div className="mt-3 md:mt-4 pt-3 md:pt-4 border-t border-dashed flex items-center justify-between">
                    <span className="text-[8px] md:text-[9px] font-black uppercase text-muted-foreground tracking-tighter">{footerLabel}</span>
                    <span className="text-[10px] md:text-[11px] font-black text-primary font-mono tabular-nums">{footerValue}</span>
                </div>
            )}
        </CardContent>
    </Card>
));
StatCard.displayName = 'StatCard';

export function OverviewCards({ startDate, endDate }: { startDate: string, endDate: string }) {
  const { advances, expenses, parties, salaries, purchaseOrders, studentReceipts } = useData();

  const interval = React.useMemo(() => {
    const s = parseISO(startDate);
    const e = parseISO(endDate);
    return {
        start: isValid(s) ? startOfDay(s) : startOfDay(new Date()),
        end: isValid(e) ? endOfDay(e) : endOfDay(new Date())
    };
  }, [startDate, endDate]);

  const stats = React.useMemo(() => {
    // 1. Fiscal Corpus
    const corpus = (parties || []).filter(p => p.type === 'Budget Head' || p.type === 'Grant').reduce((sum, p) => sum + (p.preapprovedAmount || 0), 0);

    // 2. Net Vault & Fees Realization
    const appAdvances = (advances || []).filter(a => a.status === 'Approved' && a.date && !isNaN(new Date(a.date).getTime()) && isWithinInterval(new Date(a.date), interval));
    const appExpenses = (expenses || []).filter(e => e.status === 'Approved' && e.date && !isNaN(new Date(e.date).getTime()) && isWithinInterval(new Date(e.date), interval));
    const totalCredits = appAdvances.reduce((sum, a) => sum + (Number(a.approvedAmount || a.amount) || 0), 0);
    const totalOutflow = appExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    // Fee Inflow
    const periodReceipts = (studentReceipts || []).filter(r => {
      const d = new Date(r.transactionDate);
      return !isNaN(d.getTime()) && isWithinInterval(d, interval);
    });
    const feeInflow = periodReceipts.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    const totalFeeCount = periodReceipts.length;

    // 3. Procurement Pipeline
    const poValue = (purchaseOrders || [])
        .filter(po => !['Paid', 'Closed', 'Rejected by Branch', 'Rejected by Admin'].includes(po.status))
        .reduce((sum, po) => sum + (po.purchaseDetails?.items?.reduce((s, i) => s + ((Number(i.quantity) || 0) * (Number(i.rate) || 0)), 0) || (po.items || []).reduce((s, i) => s + (Number(i.estimatedAmount) || 0), 0)), 0);

    // 4. Payroll Bill
    const appSalaries = (salaries || []).filter(s => {
        const d = new Date(s.year || 2026, (s.month || 1) - 1);
        return s.status === 'approved' && !isNaN(d.getTime()) && d >= startOfMonth(interval.start) && d <= endOfMonth(interval.end);
    });
    const payrollNet = appSalaries.reduce((sum, s) => sum + (Number(s.netSalary || s.netPayable) || 0), 0);

    // 5. Outstanding Liabilities (Cash with Staff)
    const totalOutstanding = (advances || [])
        .filter(a => a.status === 'Approved' && ((Number(a.approvedAmount || a.amount) || 0) - (Number(a.adjustedAmount) || 0) > 0))
        .reduce((sum, a) => sum + ((Number(a.approvedAmount || a.amount) || 0) - (Number(a.adjustedAmount) || 0)), 0);

    // Operational queues shown as counts; approval/settlement states remain distinct.
    const pendingAdvances = (advances || []).filter(a => /pending|submitted|under review/i.test(String(a.status || ''))).length;
    const pendingExpenses = (expenses || []).filter(e => /pending|submitted|under review/i.test(String(e.status || ''))).length;
    const openPurchases = (purchaseOrders || []).filter(po => !['Paid', 'Closed', 'Rejected by Branch', 'Rejected by Admin', 'Rejected'].includes(String(po.status || ''))).length;
    const pendingPayroll = (salaries || []).filter(s => /pending|submitted|under review/i.test(String(s.status || ''))).length;

    return {
        corpus,
        vaultBalance: totalCredits - totalOutflow,
        feeInflow,
        totalFeeCount,
        outflow: totalOutflow,
        poValue,
        payrollNet,
        totalOutstanding,
        pendingAdvances,
        pendingExpenses,
        openPurchases,
        pendingPayroll,
    };
  }, [advances, expenses, parties, salaries, interval, purchaseOrders, studentReceipts]);

  return (
    <div className="grid gap-4 md:gap-8 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      <StatCard 
        title="Fiscal Corpus" 
        value={`₹${currencyFormatter.format(stats.corpus)}`} 
        subtext="Total Allotted Target" 
        icon={Target} 
        color="bg-primary text-white" 
        footerLabel="Heads"
        footerValue="MASTER"
      />
      <StatCard 
        title="Fee Collections Ingress" 
        value={`₹${currencyFormatter.format(stats.feeInflow)}`} 
        subtext="Fee Hub Realized Inflow" 
        icon={IndianRupee} 
        color="bg-orange-500 text-white" 
        trend={`${stats.totalFeeCount} Receipts`}
        footerLabel="Gateway & Counter"
        footerValue="REALIZED"
      />
      <StatCard 
        title="Net Vault" 
        value={`₹${currencyFormatter.format(stats.vaultBalance)}`} 
        subtext="Total Period Liquidity" 
        icon={Wallet} 
        color="bg-indigo-600 text-white" 
        footerLabel="Status"
        footerValue="STABLE"
      />
      <StatCard 
        title="Procurement Cap" 
        value={`₹${currencyFormatter.format(stats.poValue)}`} 
        subtext="Open Order Valuation" 
        icon={ShoppingCart} 
        color="bg-amber-500 text-white" 
        footerLabel="Cycle"
        footerValue="ACTIVE"
      />
      <StatCard 
        title="Realized Outflow" 
        value={`₹${currencyFormatter.format(stats.outflow)}`} 
        subtext="Verified Expense Sum" 
        icon={HandCoins} 
        color="bg-red-500 text-white" 
        footerLabel="Audit"
        footerValue="VERIFIED"
      />
      <StatCard 
        title="Payroll Matrix" 
        value={`₹${currencyFormatter.format(stats.payrollNet)}`} 
        subtext="Authorized Period Net" 
        icon={Wallet} 
        color="bg-green-600 text-white" 
        footerLabel="State"
        footerValue="COMMITTED"
      />
      <StatCard
        title="Pending Advances"
        value={String(stats.pendingAdvances)}
        subtext="Awaiting Review"
        icon={Clock}
        color="bg-violet-600 text-white"
        footerLabel="Queue"
        footerValue="REVIEW"
      />
      <StatCard
        title="Pending Bills"
        value={String(stats.pendingExpenses)}
        subtext="Awaiting Action"
        icon={FileText}
        color="bg-rose-600 text-white"
        footerLabel="Queue"
        footerValue="OPEN"
      />
      <StatCard
        title="Open Purchases"
        value={String(stats.openPurchases)}
        subtext="Not Paid or Closed"
        icon={ClipboardList}
        color="bg-cyan-700 text-white"
        footerLabel="Procurement"
        footerValue="ACTIVE"
      />
      <StatCard
        title="Pending Salary"
        value={String(stats.pendingPayroll)}
        subtext="Awaiting Approval"
        icon={CalendarClock}
        color="bg-blue-700 text-white"
        footerLabel="Payroll"
        footerValue="REVIEW"
      />
      <StatCard 
        title="Staff Outstandings" 
        value={`₹${currencyFormatter.format(stats.totalOutstanding)}`} 
        subtext="Unadjusted Advance Vol." 
        icon={AlertTriangle} 
        color="bg-slate-700 text-white" 
        footerLabel="Risk"
        footerValue="PENDING"
      />
    </div>
  );
}
