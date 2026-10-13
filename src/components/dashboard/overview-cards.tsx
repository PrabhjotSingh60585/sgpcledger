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
    GraduationCap
} from 'lucide-react';
import { useData } from '@/context/data-context';
import { cn } from '@/lib/utils';
import { isWithinInterval, startOfDay, endOfDay, parseISO, startOfMonth, endOfMonth, isValid } from 'date-fns';
import { Badge } from '@/components/ui/badge';

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { CheckCircle2, ChevronRight, User, Calendar, Receipt, FileText } from 'lucide-react';
import type { Salary, Advance } from '@/lib/types';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const StatCard = React.memo(({
  title,
  value,
  subtext,
  icon: Icon,
  color,
  trend,
  footerLabel,
  footerValue,
  onClick,
  isClickable = false,
}: {
  title: string;
  value: string;
  subtext: string;
  icon: React.ElementType;
  color: string;
  trend?: string;
  footerLabel?: string;
  footerValue?: string;
  onClick?: () => void;
  isClickable?: boolean;
}) => (
    <Card
      onClick={onClick}
      className={cn(
        "border-none shadow-xl hover:shadow-2xl transition-all duration-500 group rounded-[2rem] md:rounded-[2.5rem] overflow-hidden bg-white dark:bg-slate-900 border-2 border-transparent",
        isClickable && "cursor-pointer hover:border-primary/30 hover:scale-[1.01] active:scale-[0.99]"
      )}
    >
        <CardHeader className="flex flex-row items-center justify-between space-y-0 p-6 md:p-8 pb-3 md:pb-4">
            <div className="flex items-center gap-1.5">
              <CardTitle className="text-[9px] md:text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground group-hover:text-primary transition-colors">{title}</CardTitle>
              {isClickable && <ChevronRight className="h-3 w-3 text-muted-foreground/40 group-hover:text-primary transition-colors" />}
            </div>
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
                <div className="mt-3 md:mt-4 pt-3 md:mt-4 border-t border-dashed flex items-center justify-between">
                    <span className="text-[8px] md:text-[9px] font-black uppercase text-muted-foreground tracking-tighter">{footerLabel}</span>
                    <span className="text-[10px] md:text-[11px] font-black text-primary font-mono tabular-nums">{footerValue}</span>
                </div>
            )}
        </CardContent>
    </Card>
));
StatCard.displayName = 'StatCard';

export function OverviewCards({ startDate, endDate }: { startDate: string, endDate: string }) {
  const { advances, expenses, parties, salaries, purchaseOrders, studentReceipts, employees } = useData();
  const [isSalaryDialogOpen, setIsSalaryDialogOpen] = React.useState(false);
  const [isAdvanceDialogOpen, setIsAdvanceDialogOpen] = React.useState(false);

  const interval = React.useMemo(() => {
    const s = parseISO(startDate);
    const e = parseISO(endDate);
    return {
        start: isValid(s) ? startOfDay(s) : startOfDay(new Date()),
        end: isValid(e) ? endOfDay(e) : endOfDay(new Date())
    };
  }, [startDate, endDate]);

  // Helper to check if salary is approved / audited
  const isApprovedSalary = React.useCallback((s: Salary) => {
    const st = String(s.status || '').toLowerCase().trim();
    return st === 'approved' || st === 'disbursed';
  }, []);

  // Filter approved salaries sorted latest first (with graceful fallback to any salary if none are approved yet)
  const approvedSalaries = React.useMemo(() => {
    const list = (salaries || []).filter(isApprovedSalary);
    const targetList = list.length > 0 ? list : (salaries || []);
    return [...targetList].sort((a, b) => {
      const yearA = Number(a.year) || 2026;
      const monthA = Number(a.month) || 1;
      const yearB = Number(b.year) || 2026;
      const monthB = Number(b.month) || 1;
      const dateA = new Date(yearA, monthA - 1, 1).getTime();
      const dateB = new Date(yearB, monthB - 1, 1).getTime();
      return dateB - dateA;
    });
  }, [salaries, isApprovedSalary]);

  // Last approved salary & its month/year
  const latestApprovedSalary = approvedSalaries[0] || null;

  // Active unadjusted advances given to staff (handles Approved / approved / open)
  const activeStaffAdvances = React.useMemo(() => {
    return (advances || [])
      .filter((a) => {
        const sanctioned = Number(a.approvedAmount || a.amount || 0);
        const settled = Number(a.adjustedAmount || 0);
        const st = String(a.status || '').toLowerCase().trim();
        const isApprovedOrActive = st === 'approved' || st === 'in_summary' || st === 'sanctioned';
        return (isApprovedOrActive || sanctioned > 0) && sanctioned - settled > 0;
      })
      .sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
  }, [advances]);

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
        const d = new Date(Number(s.year) || 2026, (Number(s.month) || 1) - 1);
        const st = String(s.status || '').toLowerCase().trim();
        const isApprovedOrDisbursed = st === 'approved' || st === 'disbursed';
        return isApprovedOrDisbursed && !isNaN(d.getTime()) && d >= startOfMonth(interval.start) && d <= endOfMonth(interval.end);
    });
    // If no approved salaries in strict interval, sum all approved salaries or period salaries
    const fallbackSalaries = appSalaries.length > 0 
      ? appSalaries 
      : (salaries || []).filter(s => {
          const st = String(s.status || '').toLowerCase().trim();
          return st === 'approved' || st === 'disbursed';
        });
    const payrollNet = (fallbackSalaries.length > 0 ? fallbackSalaries : (salaries || [])).reduce((sum, s) => sum + (Number(s.netPayable || s.netSalary) || 0), 0);

    // 5. Outstanding Liabilities (Cash with Staff)
    const totalOutstanding = (advances || [])
        .filter(a => a.status === 'Approved' && ((Number(a.approvedAmount || a.amount) || 0) - (Number(a.adjustedAmount) || 0) > 0))
        .reduce((sum, a) => sum + ((Number(a.approvedAmount || a.amount) || 0) - (Number(a.adjustedAmount) || 0)), 0);

    return {
        corpus,
        vaultBalance: totalCredits - totalOutflow,
        feeInflow,
        totalFeeCount,
        outflow: totalOutflow,
        poValue,
        payrollNet,
        totalOutstanding,
    };
  }, [advances, expenses, parties, salaries, interval, purchaseOrders, studentReceipts]);

  // Month names helper
  const monthNames = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  return (
    <>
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
          subtext="Click for Last Approved Breakdown" 
          icon={Wallet} 
          color="bg-green-600 text-white" 
          footerLabel="State"
          footerValue="VIEW BREAKDOWN"
          isClickable={true}
          onClick={() => setIsSalaryDialogOpen(true)}
        />
        <StatCard 
          title="Staff Outstandings" 
          value={`₹${currencyFormatter.format(stats.totalOutstanding)}`} 
          subtext="Click to View Advances Given" 
          icon={AlertTriangle} 
          color="bg-slate-700 text-white" 
          footerLabel="Risk"
          footerValue="VIEW DETAILS"
          isClickable={true}
          onClick={() => setIsAdvanceDialogOpen(true)}
        />
      </div>

      {/* 1. LAST APPROVED SALARY DETAILS & BREAKDOWN DIALOG */}
      <Dialog open={isSalaryDialogOpen} onOpenChange={setIsSalaryDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto rounded-3xl p-6 sm:p-8">
          <DialogHeader className="space-y-1">
            <div className="flex items-center gap-2">
              <Badge className="bg-emerald-600 text-white text-[10px] font-black uppercase tracking-wider">
                {latestApprovedSalary?.status ? `${latestApprovedSalary.status.toUpperCase()} SALARY AUDIT` : 'PAYROLL AUDIT'}
              </Badge>
              {latestApprovedSalary && (
                <span className="text-xs font-bold text-muted-foreground">
                  Cycle: {monthNames[latestApprovedSalary.month] || `Month ${latestApprovedSalary.month}`} {latestApprovedSalary.year}
                </span>
              )}
            </div>
            <DialogTitle className="text-2xl font-black tracking-tight">
              Salary Details &amp; Period Breakdown
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Comprehensive earning components, statutory deductions, recovery adjustments, and net payable disbursement ledger.
            </DialogDescription>
          </DialogHeader>

          {latestApprovedSalary ? (
            <div className="space-y-6 pt-2">
              {/* Top Banner with Latest Approved Salary Breakdown */}
              <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-500/10 via-emerald-500/5 to-transparent border border-emerald-500/20">
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-emerald-500/20">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      Most Recent Approved Record
                    </p>
                    <h3 className="text-xl font-black text-slate-900 dark:text-white">
                      {employees?.find((e) => e.id === latestApprovedSalary.employeeId)?.name || 'Staff Member'} ({latestApprovedSalary.employeeId})
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Cycle: <strong className="text-foreground">{monthNames[latestApprovedSalary.month] || latestApprovedSalary.month} {latestApprovedSalary.year}</strong> • Approved on {latestApprovedSalary.approvedAt ? new Date(latestApprovedSalary.approvedAt).toLocaleDateString('en-IN') : 'Recent Audit'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Net Disbursed</p>
                    <span className="text-2xl font-black text-emerald-600 font-mono">
                      ₹{Number(latestApprovedSalary.netPayable || latestApprovedSalary.netSalary || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                {/* Key Salary Components Breakdown */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4">
                  <div className="p-3 rounded-xl bg-white/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] font-bold text-muted-foreground uppercase block">Basic Salary</span>
                    <span className="text-sm font-black font-mono">₹{Number(latestApprovedSalary.basicSalary || 0).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="p-3 rounded-xl bg-white/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] font-bold text-muted-foreground uppercase block">Gross Earnings</span>
                    <span className="text-sm font-black text-sky-600 font-mono">
                      ₹{Number(
                        (latestApprovedSalary.basicSalary || 0) +
                        (latestApprovedSalary.daValue || 0) +
                        (latestApprovedSalary.hraValue || 0) +
                        (latestApprovedSalary.otherAllowances || 0) +
                        (latestApprovedSalary.earnings?.reduce((s, e) => s + (e.value || 0), 0) || 0)
                      ).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-white/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] font-bold text-muted-foreground uppercase block">Statutory (EPF/ESI/TDS)</span>
                    <span className="text-sm font-black text-rose-600 font-mono">
                      -₹{Number(
                        (latestApprovedSalary.epfDeduction || 0) +
                        (latestApprovedSalary.esiDeduction || 0) +
                        (latestApprovedSalary.tdsDeduction || 0)
                      ).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-white/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] font-bold text-muted-foreground uppercase block">Advance / Recovery</span>
                    <span className="text-sm font-black text-amber-600 font-mono">
                      -₹{Number(latestApprovedSalary.recovery || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Table of all approved salary records */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black uppercase tracking-wider text-muted-foreground">
                    All Approved Salary Disbursements ({approvedSalaries.length})
                  </h4>
                  <span className="text-[10px] text-muted-foreground font-medium">Sorted by latest month</span>
                </div>
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <Table>
                    <TableHeader className="bg-slate-50 dark:bg-slate-800/50">
                      <TableRow>
                        <TableHead className="text-[11px] font-black uppercase">Staff Member</TableHead>
                        <TableHead className="text-[11px] font-black uppercase">Month &amp; Year</TableHead>
                        <TableHead className="text-[11px] font-black uppercase">Status</TableHead>
                        <TableHead className="text-[11px] font-black uppercase text-right">Basic</TableHead>
                        <TableHead className="text-[11px] font-black uppercase text-right">Deductions</TableHead>
                        <TableHead className="text-[11px] font-black uppercase text-right">Advance Adj.</TableHead>
                        <TableHead className="text-[11px] font-black uppercase text-right">Net Paid</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {approvedSalaries.slice(0, 20).map((sal) => {
                        const totalDeductions = (sal.epfDeduction || 0) + (sal.esiDeduction || 0) + (sal.tdsDeduction || 0) + (sal.otherDeductions || 0);
                        const empName = employees?.find((e) => e.id === sal.employeeId)?.name || 'Staff Member';
                        const st = String(sal.status || 'draft').toLowerCase();
                        return (
                          <TableRow key={sal.id} className="text-xs font-medium">
                            <TableCell className="font-bold">
                              <div>{empName}</div>
                              <span className="text-[10px] text-muted-foreground font-mono">{sal.employeeId}</span>
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline" className="text-[10px] font-bold">
                                {monthNames[sal.month] || `M${sal.month}`} {sal.year}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Badge
                                className={`text-[9px] font-black uppercase ${
                                  st === 'approved' || st === 'disbursed'
                                    ? 'bg-emerald-600 text-white'
                                    : st === 'submitted'
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-amber-500 text-white'
                                }`}
                              >
                                {sal.status}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right font-mono">
                              ₹{Number(sal.basicSalary || 0).toLocaleString('en-IN')}
                            </TableCell>
                            <TableCell className="text-right font-mono text-rose-600">
                              -₹{Number(totalDeductions).toLocaleString('en-IN')}
                            </TableCell>
                            <TableCell className="text-right font-mono text-amber-600">
                              {sal.recovery ? `-₹${Number(sal.recovery).toLocaleString('en-IN')}` : '—'}
                            </TableCell>
                            <TableCell className="text-right font-mono font-black text-emerald-600">
                              ₹{Number(sal.netPayable || sal.netSalary || 0).toLocaleString('en-IN')}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-12 border-2 border-dashed rounded-3xl space-y-2">
              <Receipt className="h-10 w-10 text-muted-foreground/40 mx-auto" />
              <h4 className="text-sm font-black text-foreground">No Approved Salaries Found</h4>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                No salary disbursement has been marked as approved in this fiscal period.
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* 2. ADVANCE GIVEN TO STAFF DIALOG */}
      <Dialog open={isAdvanceDialogOpen} onOpenChange={setIsAdvanceDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto rounded-3xl p-6 sm:p-8">
          <DialogHeader className="space-y-1">
            <div className="flex items-center gap-2">
              <Badge className="bg-amber-600 text-white text-[10px] font-black uppercase tracking-wider">
                Active Staff Advances
              </Badge>
              <span className="text-xs font-bold text-muted-foreground">
                Total Unadjusted: ₹{currencyFormatter.format(stats.totalOutstanding)}
              </span>
            </div>
            <DialogTitle className="text-2xl font-black tracking-tight">
              Advances Given to Staff &amp; Unadjusted Balances
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Current outstanding advances sanctioned to staff members pending bill adjustment or salary recovery.
            </DialogDescription>
          </DialogHeader>

          {activeStaffAdvances.length > 0 ? (
            <div className="space-y-4 pt-2">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                <Table>
                  <TableHeader className="bg-slate-50 dark:bg-slate-800/50">
                    <TableRow>
                      <TableHead className="text-[11px] font-black uppercase">Staff / Requisitioner</TableHead>
                      <TableHead className="text-[11px] font-black uppercase">Sanction Date</TableHead>
                      <TableHead className="text-[11px] font-black uppercase">Purpose / Category</TableHead>
                      <TableHead className="text-[11px] font-black uppercase text-right">Sanctioned</TableHead>
                      <TableHead className="text-[11px] font-black uppercase text-right">Adjusted / Settled</TableHead>
                      <TableHead className="text-[11px] font-black uppercase text-right">Outstanding Due</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {activeStaffAdvances.map((adv) => {
                      const sanctioned = Number(adv.approvedAmount || adv.amount || 0);
                      const adjusted = Number(adv.adjustedAmount || 0);
                      const balance = Math.max(0, sanctioned - adjusted);
                      const empName = (adv as any).employeeName || (adv as any).partyName || 'Staff Member';

                      return (
                        <TableRow key={adv.id} className="text-xs font-medium">
                          <TableCell className="font-bold">
                            <div>{empName}</div>
                            <span className="text-[10px] text-muted-foreground font-mono">
                              {(adv as any).employeeId || adv.id.slice(0, 8)}
                            </span>
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {adv.date ? new Date(adv.date).toLocaleDateString('en-IN') : '—'}
                          </TableCell>
                          <TableCell>
                            <div className="font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[200px]">
                              {adv.purpose || adv.description || adv.budget || 'Institutional Advance'}
                            </div>
                            <span className="text-[10px] text-muted-foreground">{adv.budget || 'General Head'}</span>
                          </TableCell>
                          <TableCell className="text-right font-mono font-bold">
                            ₹{sanctioned.toLocaleString('en-IN')}
                          </TableCell>
                          <TableCell className="text-right font-mono text-emerald-600">
                            {adjusted > 0 ? `₹${adjusted.toLocaleString('en-IN')}` : '₹0'}
                          </TableCell>
                          <TableCell className="text-right font-mono font-black text-rose-600">
                            ₹{balance.toLocaleString('en-IN')}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </div>
          ) : (
            <div className="text-center py-12 border-2 border-dashed rounded-3xl space-y-2">
              <CheckCircle2 className="h-10 w-10 text-emerald-500 mx-auto" />
              <h4 className="text-sm font-black text-foreground">Zero Outstanding Advances</h4>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                All staff advances in the institution have been completely settled or adjusted against bills.
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
