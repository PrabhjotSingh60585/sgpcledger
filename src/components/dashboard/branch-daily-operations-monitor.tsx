'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { format } from 'date-fns';
import {
  Wallet,
  Coins,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Lock,
  FileCheck2,
  FileText,
  Landmark,
  ShieldAlert,
  ChevronRight,
  Eye,
  ExternalLink,
  Sparkles,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DailyClosingWizard } from '@/components/dashboard/daily-closing-wizard';
import Link from 'next/link';
import { getBranchDashboardSlidePath } from './branch-dashboard-data';
import {
  formatLocalDateKey,
  normalizeReceiptDateKey,
  isCashPaymentMode,
  summarizeFeeCounterReceipts,
} from '@/lib/fee-counter-receipt-summary';
import { isCentralOversightUser, resolveBranchKeys, matchesBranchKeys } from '@/lib/branch-alias-resolver';

const INR = (amount: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount || 0);

export function BranchDailyOperationsMonitor() {
  const data = useData();
  const {
    currentBranchId,
    currentUser,
    currentUserProfile,
    studentReceipts,
    expenses,
    advances,
    dailyClosings,
    currentUserRole,
    donations,
    golakCounts,
    cashBookEntries,
    branches,
    allUsers,
  } = data;

  const todayStr = React.useMemo(() => formatLocalDateKey(), []);
  const isCentralView = isCentralOversightUser(currentUserRole, currentUserProfile, currentUser) && !currentBranchId;
  const branchKeys = React.useMemo(() => {
    if (isCentralView) return 'all' as const;
    return resolveBranchKeys(currentBranchId || currentUserProfile?.branchId, {
      allUsers,
      branches,
      currentUserProfile,
      currentUser,
    });
  }, [isCentralView, currentBranchId, currentUserProfile, allUsers, branches, currentUser]);
  const [closingWizardOpen, setClosingWizardOpen] = React.useState(false);
  const [closingDate, setClosingDate] = React.useState(todayStr);

  // Check today's closing status
  const todayClosing = React.useMemo(() => {
    return (dailyClosings || []).find(
      (c) => c.closingDate === todayStr && Boolean(currentBranchId && c.branchId === currentBranchId)
    );
  }, [dailyClosings, todayStr, currentBranchId]);

  const isDayClosed = todayClosing?.status === 'locked';

  // Today's Receipts
  const feeSummary = React.useMemo(() => {
    return summarizeFeeCounterReceipts(studentReceipts || [], branchKeys, todayStr);
  }, [studentReceipts, branchKeys, todayStr]);

  const todayReceipts = feeSummary.receipts;

  const todayOtherCashInflow = React.useMemo(() => {
    const don = (donations || [])
      .filter((d: any) => d.status !== 'Cancelled' && d.status !== 'rejected' && (branchKeys === 'all' || matchesBranchKeys(d, branchKeys)) && isCashPaymentMode(d.paymentMode || d.mode) && normalizeReceiptDateKey(d.date || d.donationDate || d.createdAt) === todayStr)
      .reduce((sum: number, d: any) => sum + (Number(d.amount) || 0), 0);
    const golak = (golakCounts || [])
      .filter((g: any) => (branchKeys === 'all' || matchesBranchKeys(g, branchKeys)) && normalizeReceiptDateKey(g.date || g.countDate || g.createdAt) === todayStr)
      .reduce((sum: number, g: any) => sum + (Number(g.totalAmount ?? g.amount) || 0), 0);
    const cb = (cashBookEntries || [])
      .filter((c: any) => c.status !== 'Cancelled' && c.status !== 'rejected' && (branchKeys === 'all' || matchesBranchKeys(c, branchKeys)) && ['receipt', 'credit'].includes(String(c.type || '').toLowerCase()) && normalizeReceiptDateKey(c.date || c.createdAt) === todayStr)
      .reduce((sum: number, c: any) => sum + (Number(c.amount) || 0), 0);
    return don + golak + cb;
  }, [donations, golakCounts, cashBookEntries, branchKeys, todayStr]);

  // Today's Inflows breakdown
  const todayCashInflow = React.useMemo(() => {
    return feeSummary.cashAmount + todayOtherCashInflow;
  }, [feeSummary.cashAmount, todayOtherCashInflow]);

  const todayDigitalInflow = React.useMemo(() => {
    return feeSummary.onlineAmount;
  }, [feeSummary.onlineAmount]);

  const todayBankInflow = React.useMemo(() => {
    return feeSummary.chequeAmount;
  }, [feeSummary.chequeAmount]);

  const totalInflowToday = todayCashInflow + todayDigitalInflow + todayBankInflow;

  // Today's Expenses
  const todayExpenses = React.useMemo(() => {
    return (expenses || []).filter((e) => {
      const d = String(e.date || '').slice(0, 10);
      return branchKeys !== 'all' && matchesBranchKeys(e, branchKeys) && d === todayStr && e.status === 'Approved';
    });
  }, [expenses, todayStr, branchKeys]);

  const todayCashExpense = React.useMemo(() => {
    return todayExpenses
      .filter((e) => !e.paymentMode || String(e.paymentMode).toLowerCase() === 'cash')
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  }, [todayExpenses]);

  const totalExpenseToday = todayExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  // Exception Radar: Unverified Online Fee Payments
  const unverifiedPayments = React.useMemo(() => {
    return (studentReceipts || []).filter(
      (r) => branchKeys !== 'all' && matchesBranchKeys(r, branchKeys) &&
        (r.onlinePaymentStatus === 'pending_verification' ||
        (r.source === 'online_upi' && r.onlinePaymentStatus !== 'verified'))
    );
  }, [studentReceipts, branchKeys]);

  // Exception Radar: Missing Invoice Attachments
  const missingAttachments = React.useMemo(() => {
    return todayExpenses.filter((e) => !e.proofUrl && !e.receiptUrl && !(e as any).billProofUrl);
  }, [todayExpenses]);

  // Exception Radar: Advances older than 15 days without settlement
  const overdueAdvances = React.useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 15);
    const cutoffStr = format(cutoff, 'yyyy-MM-dd');

    return (advances || []).filter((a) => {
      const aDate = String(a.date || '').slice(0, 10);
      const isApprovedOrCleared = ['Approved', 'Cleared'].includes(String(a.status || ''));
      const isNotSettled = !a.settled && Number(a.balanceRemaining ?? a.amount) > 0;
      return branchKeys !== 'all' && matchesBranchKeys(a, branchKeys) && isApprovedOrCleared && isNotSettled && aDate < cutoffStr;
    });
  }, [advances, branchKeys]);

  const totalAttentionCount =
    unverifiedPayments.length + missingAttachments.length + overdueAdvances.length;

  // Do not surface finance totals before the existing dashboard permission
  // boundary and collection readiness checks have passed.
  if (!currentBranchId || data.permissionSettingsStatus !== 'ready' ||
      !(['studentReceipts', 'expenses', 'advances'] as const).every(id => getBranchDashboardSlidePath(data, id) && data.branchRecordStatuses[id] === 'ready')) {
    return <p className="rounded-lg border bg-card p-3 text-sm text-muted-foreground">Daily operations require branch finance access and loaded records.</p>;
  }

  return (
    <div className="w-full space-y-4 animate-in fade-in duration-300">
      {/* Top Cockpit Header Card */}
      <Card className="rounded-3xl border shadow-xl bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white overflow-hidden relative">
        <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
          <Landmark className="h-44 w-44" />
        </div>

        <CardContent className="p-3 md:p-4 space-y-3 relative z-10">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-indigo-400 font-black uppercase tracking-[0.2em] text-[10px]">
                <Sparkles className="h-3.5 w-3.5" />
                Branch Daily Operations Monitor
              </div>
              <h2 className="text-lg md:text-xl font-semibold tracking-tight text-white flex flex-wrap items-center gap-3">
                Today at Branch
                <span className="text-xs font-bold text-slate-400 bg-white/10 px-3 py-1 rounded-xl">
                  {format(new Date(), 'EEEE, dd MMMM yyyy')}
                </span>
              </h2>
            </div>

            <div className="flex items-center gap-3">
              {isDayClosed ? (
                <div className="flex items-center gap-2 bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 px-4 py-2 rounded-2xl text-xs font-black">
                  <Lock className="h-3.5 w-3.5" />
                  Closing Record Locked
                </div>
              ) : (
                <div className="flex items-center gap-2 bg-amber-500/20 border border-amber-500/40 text-amber-300 px-4 py-2 rounded-2xl text-xs font-black">
                  <Clock className="h-3.5 w-3.5" />
                  Active Trading Day
                </div>
              )}

              <Button
                onClick={() => { setClosingDate(todayStr); setClosingWizardOpen(true); }}
                className="rounded-2xl font-black text-xs gap-2 bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg transition-all"
              >
                <FileCheck2 className="h-4 w-4" />
                {isDayClosed ? 'Inspect Daily Closing' : 'Open Daily Closing'}
              </Button>
            </div>
          </div>

          {/* KPI Summary Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-4 space-y-1 border border-white/5">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <ArrowDownRight className="h-3.5 w-3.5 text-emerald-400" />
                Recorded inflow preview
              </span>
              <p className="text-xl md:text-2xl font-black text-white">{INR(totalInflowToday)}</p>
              <div className="flex items-center gap-1.5 text-[9px] text-slate-400 font-bold">
                <span className="text-emerald-400">Cash: {INR(todayCashInflow)}</span> •{' '}
                <span className="text-indigo-400">UPI: {INR(todayDigitalInflow)}</span>
              </div>
            </div>

            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-4 space-y-1 border border-white/5">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <ArrowUpRight className="h-3.5 w-3.5 text-red-400" />
                Approved expense records
              </span>
              <p className="text-xl md:text-2xl font-black text-white">{INR(totalExpenseToday)}</p>
              <div className="text-[9px] text-slate-400 font-bold">
                Cash Paid: {INR(todayCashExpense)}
              </div>
            </div>

            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-4 space-y-1 border border-white/5">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Coins className="h-3.5 w-3.5 text-amber-400" />
                Cash movement preview
              </span>
              <p
                className={`text-xl md:text-2xl font-black ${
                  todayCashInflow >= todayCashExpense ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {INR(todayCashInflow - todayCashExpense)}
              </p>
              <div className="text-[9px] text-slate-400 font-bold">
                Recorded inflow less cash expense records; not a balance
              </div>
            </div>

            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-4 space-y-1 border border-white/5">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
                Exceptions &amp; Triage
              </span>
              <p className="text-xl md:text-2xl font-black text-amber-300">{totalAttentionCount}</p>
              <div className="text-[9px] text-slate-400 font-bold">
                Items requiring action today
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-lg p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Closing history &amp; date inspection</h3>
          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="closing-history-date">Business date</label>
            <input id="closing-history-date" type="date" max={todayStr} value={closingDate} onChange={event => setClosingDate(event.target.value)} className="rounded-md border bg-background px-2 py-1 text-sm" />
            <Button size="sm" variant="outline" disabled={!closingDate || closingDate > todayStr} onClick={() => setClosingWizardOpen(true)}>Inspect date</Button>
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
          {Array.from({ length: 7 }, (_, i) => {
            const date = new Date(todayStr + 'T12:00:00');
            date.setDate(date.getDate() - i);
            const key = formatLocalDateKey(date);
            const closing = (dailyClosings || []).find(row => row.branchId === currentBranchId && row.closingDate === key);
            return <button key={key} type="button" className="rounded-md border p-2 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring" onClick={() => { setClosingDate(key); setClosingWizardOpen(true); }}>
              <span className="block font-medium">{key}</span><span className="text-muted-foreground">{closing?.status ?? 'No record'}</span>
            </button>;
          })}
        </div>
      </Card>

      {/* Exception & Urgent Attention Queue */}
      {totalAttentionCount > 0 && (
        <Card className="rounded-3xl border shadow-md bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex items-center justify-between border-b pb-3">
            <h3 className="font-black text-sm uppercase tracking-wider text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" /> Urgent Attention &amp; Action Queue
            </h3>
            <Badge variant="outline" className="text-[10px] font-black bg-amber-50 text-amber-700 border-amber-200">
              {totalAttentionCount} Pending Item(s)
            </Badge>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Unverified Online Payments */}
            {unverifiedPayments.length > 0 && (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-amber-900 dark:text-amber-200">
                    Unverified Fee Payments
                  </span>
                  <Badge className="bg-amber-500 text-white font-black text-[10px]">
                    {unverifiedPayments.length}
                  </Badge>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Parent portal fee submissions awaiting cashier bank reconciliation.
                </p>
                <Link href="/dashboard/fee-management" className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-300 hover:underline">
                  Go to Fee Ledger <ChevronRight className="h-3 w-3" />
                </Link>
              </div>
            )}

            {/* Missing Invoices on Expenses */}
            {missingAttachments.length > 0 && (
              <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-red-900 dark:text-red-200">
                    Missing Bill Invoices
                  </span>
                  <Badge className="bg-red-500 text-white font-black text-[10px]">
                    {missingAttachments.length}
                  </Badge>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Expenses created today lack supporting GST bills or receipts.
                </p>
                <Link href="/dashboard/expenses" className="inline-flex items-center gap-1 text-[11px] font-bold text-red-700 dark:text-red-300 hover:underline">
                  Attach Invoices <ChevronRight className="h-3 w-3" />
                </Link>
              </div>
            )}

            {/* Overdue Unsettled Advances */}
            {overdueAdvances.length > 0 && (
              <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-indigo-900 dark:text-indigo-200">
                    Unsettled Advances (&gt;15 Days)
                  </span>
                  <Badge className="bg-indigo-500 text-white font-black text-[10px]">
                    {overdueAdvances.length}
                  </Badge>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Disbursed employee advances past settlement deadline.
                </p>
                <Link href="/dashboard/advances" className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:underline">
                  Review Advances <ChevronRight className="h-3 w-3" />
                </Link>
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Guided Closing Dialog Modal */}
      <DailyClosingWizard
        open={closingWizardOpen}
        onOpenChange={setClosingWizardOpen}
        selectedDate={closingDate}
      />
    </div>
  );
}
