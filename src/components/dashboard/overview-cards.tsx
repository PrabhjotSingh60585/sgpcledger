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
    CalendarClock,
    Users,
    BookOpen,
    ArrowDownRight,
    ArrowUpRight
} from 'lucide-react';
import { useData } from '@/context/data-context';
import { cn } from '@/lib/utils';
import { isWithinInterval, startOfDay, endOfDay, parseISO, startOfMonth, endOfMonth, isValid, isToday } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

interface StatCardProps {
  title: string;
  punjabiTitle: string;
  value: string;
  subtext: string;
  punjabiSubtext?: string;
  icon: React.ElementType;
  color: string;
  trend?: string;
  footerLabel?: string;
  footerValue?: string;
}

const StatCard = React.memo(({ 
  title, 
  punjabiTitle, 
  value, 
  subtext, 
  punjabiSubtext, 
  icon: Icon, 
  color, 
  trend, 
  footerLabel, 
  footerValue 
}: StatCardProps) => (
    <Card className="border-none shadow-xl hover:shadow-2xl transition-all duration-500 group rounded-[2rem] md:rounded-[2.5rem] overflow-hidden bg-white dark:bg-slate-900 border-2 border-transparent hover:border-primary/10 flex flex-col justify-between">
        <div>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 p-5 md:p-6 pb-2 md:pb-3">
              <div>
                <CardTitle className="text-[11px] md:text-xs font-black uppercase tracking-wider text-slate-900 dark:text-slate-100 group-hover:text-primary transition-colors flex items-center gap-1.5">
                  {title}
                </CardTitle>
                <p className="text-[10px] md:text-[11px] font-bold text-primary dark:text-primary/90 mt-0.5 font-sans">
                  {punjabiTitle}
                </p>
              </div>
              <div className={cn("p-2.5 md:p-3 rounded-2xl transition-all duration-500 group-hover:scale-110 shadow-sm shrink-0", color)}>
                  <Icon className="h-4 w-4 md:h-5 md:w-5" />
              </div>
          </CardHeader>
          <CardContent className="p-5 md:p-6 pt-1 md:pt-1">
              <div className="flex items-baseline gap-2 flex-wrap">
                  <div className="text-2xl md:text-3xl font-black tracking-tight text-slate-900 dark:text-slate-50 mb-1 font-mono tabular-nums">
                      {value}
                  </div>
                  {trend && <Badge variant="outline" className="text-[9px] md:text-[10px] font-black text-emerald-600 border-emerald-500/20 bg-emerald-500/10 uppercase mb-1">{trend}</Badge>}
              </div>
              <p className="text-[9px] md:text-[10px] font-semibold text-muted-foreground truncate mb-2">
                {subtext} {punjabiSubtext ? `• ${punjabiSubtext}` : ''}
              </p>
          </CardContent>
        </div>
        
        {footerLabel && (
            <div className="px-5 md:px-6 pb-4 pt-3 border-t border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-between text-muted-foreground">
                <span className="text-[9px] md:text-[10px] font-bold uppercase tracking-wider">{footerLabel}</span>
                <span className="text-[11px] md:text-xs font-black text-primary font-mono tabular-nums">{footerValue}</span>
            </div>
        )}
    </Card>
));
StatCard.displayName = 'StatCard';

export function OverviewCards({ startDate, endDate }: { startDate: string, endDate: string }) {
  const { advances, expenses, parties, salaries, purchaseOrders, studentReceipts, employees, students, cashBookEntries } = useData();

  const interval = React.useMemo(() => {
    const s = parseISO(startDate);
    const e = parseISO(endDate);
    return {
        start: isValid(s) ? startOfDay(s) : startOfDay(new Date()),
        end: isValid(e) ? endOfDay(e) : endOfDay(new Date())
    };
  }, [startDate, endDate]);

  // Trend composition: where institutional money flows in the selected period.
  const pieData = React.useMemo(() => {
    const feeInflow = (studentReceipts || []).filter((r: any) => {
      const d = new Date(r.transactionDate);
      return !isNaN(d.getTime()) && isWithinInterval(d, interval);
    }).reduce((sum: number, r: any) => sum + (Number(r.amount) || 0), 0);
    const totalOutflow = (expenses || []).filter((e: any) =>
      e.status === 'Approved' && e.date && !isNaN(new Date(e.date).getTime()) && isWithinInterval(new Date(e.date), interval)
    ).reduce((sum: number, e: any) => sum + (Number(e.amount) || 0), 0);
    const payrollNet = (salaries || []).filter((s: any) => {
      const d = new Date(s.year || 2026, (s.month || 1) - 1);
      return s.status === 'approved' && !isNaN(d.getTime()) && d >= startOfMonth(interval.start) && d <= endOfMonth(interval.end);
    }).reduce((sum: number, s: any) => sum + (Number(s.netSalary || s.netPayable) || 0), 0);
    const total = feeInflow + totalOutflow + payrollNet;
    return total > 0
      ? [
          { name: 'Fee Inflow', value: feeInflow },
          { name: 'Expenses', value: totalOutflow },
          { name: 'Salary', value: payrollNet },
        ]
      : [
          { name: 'Fee Inflow', value: 0 },
          { name: 'Expenses', value: 0 },
          { name: 'Salary', value: 0 },
        ];
  }, [interval, studentReceipts, expenses, salaries]);

  const stats = React.useMemo(() => {
    // 1. Fiscal Corpus / Total Approved Budget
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

    // Today's Fee Receipts
    const todayFeeReceipts = (studentReceipts || []).filter(r => {
      const d = new Date(r.transactionDate);
      return !isNaN(d.getTime()) && isToday(d);
    });
    const todayFeeAmount = todayFeeReceipts.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    const todayFeeCount = todayFeeReceipts.length;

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

    // Operational queues shown as counts
    const pendingAdvances = (advances || []).filter(a => /pending|submitted|under review/i.test(String(a.status || ''))).length;
    const pendingExpenses = (expenses || []).filter(e => /pending|submitted|under review/i.test(String(e.status || ''))).length;
    const openPurchases = (purchaseOrders || []).filter(po => !['Paid', 'Closed', 'Rejected by Branch', 'Rejected by Admin', 'Rejected'].includes(String(po.status || ''))).length;
    const pendingPayroll = (salaries || []).filter(s => /pending|submitted|under review/i.test(String(s.status || ''))).length;

    // Additional live data stats
    const activeStaffCount = (employees || []).filter(emp => emp.status !== 'Inactive' && emp.status !== 'Terminated').length;
    const totalEnrolledStudents = (students || []).filter(st => st.status === 'Active').length;

    // Today's Day Book Transactions
    const todayCashTransactions = (cashBookEntries || []).filter(entry => {
      const d = new Date(entry.entryDate || entry.createdAt);
      return !isNaN(d.getTime()) && isToday(d);
    });
    const todayCashCount = todayCashTransactions.length;
    const todayCashNet = todayCashTransactions.reduce((acc, cur) => {
      const amt = Number(cur.amount || 0);
      return acc + (cur.entryType === 'Receipt' ? amt : -amt);
    }, 0);

    return {
        corpus,
        vaultBalance: totalCredits - totalOutflow,
        feeInflow,
        totalFeeCount,
        todayFeeAmount,
        todayFeeCount,
        outflow: totalOutflow,
        poValue,
        payrollNet,
        totalOutstanding,
        pendingAdvances,
        pendingExpenses,
        openPurchases,
        pendingPayroll,
        activeStaffCount,
        totalEnrolledStudents,
        todayCashCount,
        todayCashNet
    };
  }, [advances, expenses, parties, salaries, interval, purchaseOrders, studentReceipts, employees, students, cashBookEntries]);

  return (
    <div className="grid gap-4 md:gap-6 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {/* 1. Total Approved Budget */}
      <StatCard 
        title="Total Approved Budget"
        punjabiTitle="ਕੁੱਲ ਮਨਜ਼ੂਰ ਬਜਟ" 
        value={`₹${currencyFormatter.format(stats.corpus)}`} 
        subtext="Total Institutional Target"
        punjabiSubtext="ਸਾਲਾਨਾ ਟੀਚਾ" 
        icon={Target} 
        color="bg-primary text-white" 
        footerLabel="Budget Heads"
        footerValue="MASTER HEADS"
      />

      {/* 2. Fee Collection Inflow */}
      <StatCard 
        title="Fee Collection Inflow" 
        punjabiTitle="ਕੁੱਲ ਫੀਸ ਵਸੂਲੀ"
        value={`₹${currencyFormatter.format(stats.feeInflow)}`} 
        subtext="Total Realized Fee Receipts"
        punjabiSubtext="ਵਸੂਲ ਹੋਈ ਫੀਸ" 
        icon={IndianRupee} 
        color="bg-orange-500 text-white" 
        trend={`${stats.totalFeeCount} Receipts`}
        footerLabel="Gateway & Counter"
        footerValue="REALIZED"
      />

      {/* 3. Today's Fee Receipts */}
      <StatCard 
        title="Today's Fee Collection" 
        punjabiTitle="ਅੱਜ ਦੀ ਫੀਸ ਵਸੂਲੀ"
        value={`₹${currencyFormatter.format(stats.todayFeeAmount)}`} 
        subtext="Daily Counter Receipts"
        punjabiSubtext="ਅੱਜ ਦੇ ਕਾਊਂਟਰ ਦਾਖ਼ਲੇ" 
        icon={ArrowDownRight} 
        color="bg-emerald-600 text-white" 
        trend={`${stats.todayFeeCount} Today`}
        footerLabel="Daily Settlement"
        footerValue="TODAY"
      />

      {/* 4. Cash & Bank Balance */}
      <StatCard 
        title="Bank & Cash Balance" 
        punjabiTitle="ਬੈਂਕ ਤੇ ਰੋਕੜ ਬਕਾਇਆ"
        value={`₹${currencyFormatter.format(stats.vaultBalance)}`} 
        subtext="Available Net Liquidity"
        punjabiSubtext="ਸਰਗਰਮ ਲਿਕੁਇਡਿਟੀ" 
        icon={Wallet} 
        color="bg-indigo-600 text-white" 
        footerLabel="Status"
        footerValue="STABLE"
      />

      {/* 5. Open Purchases Pending */}
      <StatCard 
        title="Open Purchases Pending" 
        punjabiTitle="ਬਕਾਇਆ ਖ਼ਰੀਦ ਆਰਡਰ"
        value={`₹${currencyFormatter.format(stats.poValue)}`} 
        subtext="Active Purchase Valuation"
        punjabiSubtext="ਆਰਡਰ ਕੀਮਤ" 
        icon={ShoppingCart} 
        color="bg-amber-500 text-white" 
        footerLabel="Procurement Status"
        footerValue="ACTIVE"
      />

      {/* 6. Total Verified Expenses */}
      <StatCard 
        title="Total Verified Expenses" 
        punjabiTitle="ਕੁੱਲ ਵੈਰੀਫਾਈਡ ਖ਼ਰਚੇ"
        value={`₹${currencyFormatter.format(stats.outflow)}`} 
        subtext="Audited Expenditure Sum"
        punjabiSubtext="ਪੜਤਾਲੀਆ ਖ਼ਰਚ" 
        icon={HandCoins} 
        color="bg-red-500 text-white" 
        footerLabel="Audit Wing"
        footerValue="VERIFIED"
      />

      {/* 7. Staff Salary Disbursed */}
      <StatCard 
        title="Staff Salary Disbursed" 
        punjabiTitle="ਸਟਾਫ਼ ਤਨਖਾਹ ਵੰਡ"
        value={`₹${currencyFormatter.format(stats.payrollNet)}`} 
        subtext="Approved Net Payroll Disbursed"
        punjabiSubtext="ਵੰਡੀ ਗਈ ਤਨਖਾਹ" 
        icon={Wallet} 
        color="bg-green-600 text-white" 
        footerLabel="Payroll Status"
        footerValue="COMMITTED"
      />

      {/* 8. Pending Advances Review */}
      <StatCard
        title="Pending Advances"
        punjabiTitle="ਬਕਾਇਆ ਐਡਵਾਂਸ ਪੜਤਾਲ"
        value={String(stats.pendingAdvances)}
        subtext="Advances Awaiting Decision"
        punjabiSubtext="ਮਨਜ਼ੂਰੀ ਅਧੀਨ"
        icon={Clock}
        color="bg-violet-600 text-white"
        footerLabel="Review Queue"
        footerValue="PENDING"
      />

      {/* 9. Pending Bills */}
      <StatCard
        title="Pending Bills"
        punjabiTitle="ਪੜਤਾਲ ਅਧੀਨ ਬਿੱਲ"
        value={String(stats.pendingExpenses)}
        subtext="Vendor Bills Awaiting Action"
        punjabiSubtext="ਅਦਾਇਗੀ ਅਧੀਨ"
        icon={FileText}
        color="bg-rose-600 text-white"
        footerLabel="Bills Queue"
        footerValue="OPEN"
      />

      {/* 10. Open Purchases Count */}
      <StatCard
        title="Open Purchase Orders"
        punjabiTitle="ਖੁੱਲ੍ਹੇ ਖ਼ਰੀਦ ਆਦੇਸ਼"
        value={String(stats.openPurchases)}
        subtext="Unclosed Purchase Orders"
        punjabiSubtext="ਚਾਲੂ ਪਰਚੇਜ਼"
        icon={ClipboardList}
        color="bg-cyan-700 text-white"
        footerLabel="Orders"
        footerValue="ACTIVE"
      />

      {/* 11. Pending Salary */}
      <StatCard
        title="Pending Salary Review"
        punjabiTitle="ਮਨਜ਼ੂਰੀ ਅਧੀਨ ਤਨਖਾਹਾਂ"
        value={String(stats.pendingPayroll)}
        subtext="Salaries Awaiting Audit Approval"
        punjabiSubtext="ਸਮੀਖਿਆ ਅਧੀਨ"
        icon={CalendarClock}
        color="bg-blue-700 text-white"
        footerLabel="Salary Wing"
        footerValue="REVIEW"
      />

      {/* 12. Staff Unadjusted Advances */}
      <StatCard 
        title="Unadjusted Staff Advances" 
        punjabiTitle="ਬਕਾਇਆ ਐਡਵਾਂਸ ਵਸੂਲੀ"
        value={`₹${currencyFormatter.format(stats.totalOutstanding)}`} 
        subtext="Advances with Staff to be Settled"
        punjabiSubtext="ਸਟਾਫ਼ ਪਾਸ ਬਕਾਇਆ ਰਕਮ" 
        icon={AlertTriangle} 
        color="bg-slate-700 text-white" 
        footerLabel="Adjustment"
        footerValue="PENDING"
      />

      {/* 13. Active Staff Members */}
      <StatCard 
        title="Active Staff Members" 
        punjabiTitle="ਕੁੱਲ ਸਰਗਰਮ ਸਟਾਫ਼"
        value={String(stats.activeStaffCount)} 
        subtext="Teaching & Non-Teaching Faculty"
        punjabiSubtext="ਅਧਿਆਪਕ ਤੇ ਮੁਲਾਜ਼ਮ" 
        icon={Users} 
        color="bg-teal-600 text-white" 
        footerLabel="HR Registry"
        footerValue="ACTIVE"
      />

      {/* 14. Enrolled Students */}
      <StatCard 
        title="Enrolled Students" 
        punjabiTitle="ਦਾਖ਼ਲ ਵਿਦਿਆਰਥੀ"
        value={String(stats.totalEnrolledStudents)} 
        subtext="Active Academic Roster"
        punjabiSubtext="ਸਕੂਲ ਰਜਿਸਟਰ" 
        icon={BookOpen} 
        color="bg-sky-600 text-white" 
        footerLabel="Student Strength"
        footerValue="REGISTERED"
      />

      {/* Trend composition pie — where institutional money flows */}
      <Card className="border-none shadow-xl hover:shadow-2xl transition-all duration-500 group rounded-[2rem] md:rounded-[2.5rem] overflow-hidden bg-white dark:bg-slate-900 border-2 border-transparent hover:border-primary/10">
        <CardHeader className="p-5 md:p-6">
          <CardTitle className="text-[11px] md:text-xs font-black uppercase tracking-wider text-slate-900 dark:text-slate-100">Fund Composition</CardTitle>
          <p className="text-[9px] md:text-[10px] text-muted-foreground mt-0.5">Fee inflow vs expenses vs salary share for the selected period.</p>
        </CardHeader>
        <CardContent className="p-5 md:p-6">
          <div className="h-48 md:h-60 w-full flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Tooltip />
                <Pie
                  data={pieData}
                  dataKey="value"
                  nameKey="name"
                  isAnimationActive={false}
                  innerRadius={70}
                  outerRadius={90}
                  paddingAngle={2}
                >
                  {[
                    { name: 'Fee Inflow', color: '#10b981' },
                    { name: 'Expenses', color: '#f43f5e' },
                    { name: 'Salary', color: '#3b82f6' },
                  ].map((entry, idx) => (
                    <Cell key={`pie-cell-${idx}`} fill={entry.color} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}