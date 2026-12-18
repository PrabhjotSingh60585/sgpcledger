'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { getFinancialSourcesState } from '@/lib/financial-source-readiness';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import {
  Coins,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Unlock,
  FileCheck2,
  Landmark,
  FileText,
  Printer,
  Loader2,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  RefreshCw,
  Info,
} from 'lucide-react';
import type { DailyClosingRecord, CashDenominations } from '@/lib/types';
import {
  formatLocalDateKey,
  normalizeReceiptDateKey,
  isCashPaymentMode,
  summarizeFeeCounterReceipts,
} from '@/lib/fee-counter-receipt-summary';
import { isCentralOversightUser, resolveBranchKeys, matchesBranchKeys } from '@/lib/branch-alias-resolver';
import { buildInstitutionalDayClosingReadiness } from '@/lib/institutional-day-closing';

interface DailyClosingWizardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedDate?: string;
}

const INR = (amount: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount || 0);

export function DailyClosingWizard({ open, onOpenChange, selectedDate }: DailyClosingWizardProps) {
  const {
    currentBranchId,
    currentUser,
    currentUserProfile,
    currentUserRole,
    studentReceipts,
    expenses,
    advances,
    dailyClosings,
    saveDailyClosing,
    donations,
    golakCounts,
    cashBookEntries,
    branches,
    allUsers,
    branchRecordStatuses,
  } = useData();

  const closingSourceState = getFinancialSourcesState([
    branchRecordStatuses.studentReceipts,
    branchRecordStatuses.expenses,
    branchRecordStatuses.advances,
  ]);

  const { toast } = useToast();
  const closingDate = selectedDate || formatLocalDateKey();

  // Wizard state: 1: Cash, 2: Bank/Digital, 3: Vouchers, 4: Sign-off
  const [step, setStep] = React.useState<1 | 2 | 3 | 4>(1);
  const [isSaving, setIsSaving] = React.useState(false);

  // Existing record check
  const existingClosing = React.useMemo(() => {
    return (dailyClosings || []).find(
      (c) => c.closingDate === closingDate && (!currentBranchId || c.branchId === currentBranchId)
    );
  }, [dailyClosings, closingDate, currentBranchId]);

  const isLocked = existingClosing?.status === 'locked';

  // Step 1: Denominations state
  const [denominations, setDenominations] = React.useState<CashDenominations>({
    d500: 0,
    d200: 0,
    d100: 0,
    d50: 0,
    d20: 0,
    d10: 0,
    coins: 0,
  });

  const [openingCash, setOpeningCash] = React.useState<number>(0);
  const [notes, setNotes] = React.useState<string>('');
  const [reopenReason, setReopenReason] = React.useState<string>('');
  const [showReopenDialog, setShowReopenDialog] = React.useState(false);

  // Hydrate from existing record if present
  React.useEffect(() => {
    if (existingClosing) {
      setOpeningCash(existingClosing.openingCashBalance || 0);
      setDenominations(existingClosing.denominations || {});
      setNotes(existingClosing.notes || '');
    } else {
      // Find previous day's closing to suggest opening cash
      const sorted = [...(dailyClosings || [])]
        .filter((c) => c.closingDate < closingDate)
        .sort((a, b) => b.closingDate.localeCompare(a.closingDate));
      const prevClosing = sorted[0];
      if (prevClosing && prevClosing.actualPhysicalCash) {
        setOpeningCash(prevClosing.actualPhysicalCash);
      }
    }
  }, [existingClosing, closingDate, dailyClosings]);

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

  // Today's System Transaction Aggregates
  const feeSummary = React.useMemo(() => {
    return summarizeFeeCounterReceipts(studentReceipts || [], branchKeys, closingDate);
  }, [studentReceipts, branchKeys, closingDate]);

  const dayReceipts = feeSummary.receipts;

  const dayExpenses = React.useMemo(() => {
    return (expenses || []).filter((e: any) => {
      const st = String(e.status || '').toLowerCase();
      if (st === 'cancelled' || st === 'rejected' || st === 'reversed') return false;
      if (branchKeys !== 'all' && !matchesBranchKeys(e, branchKeys)) return false;
      const eDate = String(e.date || '').slice(0, 10);
      return eDate === closingDate;
    });
  }, [expenses, branchKeys, closingDate]);

  const dayAdvances = React.useMemo(() => {
    return (advances || []).filter((a: any) => {
      const st = String(a.status || '').toLowerCase();
      if (st === 'cancelled' || st === 'rejected' || st === 'reversed') return false;
      if (branchKeys !== 'all' && !matchesBranchKeys(a, branchKeys)) return false;
      const aDate = String(a.date || '').slice(0, 10);
      return aDate === closingDate;
    });
  }, [advances, branchKeys, closingDate]);

  // Cash Inflows & Outflows
  const cashDonationsToday = React.useMemo(() => {
    return (donations || [])
      .filter((d: any) => {
        if (d.status === 'Cancelled' || d.status === 'rejected') return false;
        if (branchKeys !== 'all' && !matchesBranchKeys(d, branchKeys)) return false;
        if (!isCashPaymentMode(d.paymentMode || d.mode)) return false;
        return normalizeReceiptDateKey(d.date || d.donationDate || d.createdAt) === closingDate;
      })
      .reduce((sum: number, d: any) => sum + (Number(d.amount) || 0), 0);
  }, [donations, branchKeys, closingDate]);

  const golakCashToday = React.useMemo(() => {
    return (golakCounts || [])
      .filter((g: any) => {
        if (branchKeys !== 'all' && !matchesBranchKeys(g, branchKeys)) return false;
        return normalizeReceiptDateKey(g.date || g.countDate || g.createdAt) === closingDate;
      })
      .reduce((sum: number, g: any) => sum + (Number(g.totalAmount ?? g.amount) || 0), 0);
  }, [golakCounts, branchKeys, closingDate]);

  const cashBookReceiptsToday = React.useMemo(() => {
    return (cashBookEntries || [])
      .filter((c: any) => {
        if (c.status === 'Cancelled' || c.status === 'rejected') return false;
        if (branchKeys !== 'all' && !matchesBranchKeys(c, branchKeys)) return false;
        const entryType = String(c.type || '').toLowerCase();
        if (entryType !== 'receipt' && entryType !== 'credit') return false;
        return normalizeReceiptDateKey(c.date || c.createdAt) === closingDate;
      })
      .reduce((sum: number, c: any) => sum + (Number(c.amount) || 0), 0);
  }, [cashBookEntries, branchKeys, closingDate]);

  const cashReceivedToday = React.useMemo(() => {
    return feeSummary.cashAmount + cashDonationsToday + golakCashToday + cashBookReceiptsToday;
  }, [feeSummary.cashAmount, cashDonationsToday, golakCashToday, cashBookReceiptsToday]);

  const cashPaidToday = React.useMemo(() => {
    const expCash = dayExpenses
      .filter((e) => !e.paymentMode || String(e.paymentMode).toLowerCase() === 'cash')
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const advCash = dayAdvances
      .filter((a) => !a.paymentMode || String(a.paymentMode).toLowerCase() === 'cash')
      .reduce((sum, a) => sum + (Number(a.amount) || 0), 0);
    return expCash + advCash;
  }, [dayExpenses, dayAdvances]);

  const expectedClosingCash = Number((openingCash + cashReceivedToday - cashPaidToday).toFixed(2));

  // Physical Cash Counted
  const actualPhysicalCash = React.useMemo(() => {
    const total500 = (denominations.d500 || 0) * 500;
    const total200 = (denominations.d200 || 0) * 200;
    const total100 = (denominations.d100 || 0) * 100;
    const total50 = (denominations.d50 || 0) * 50;
    const total20 = (denominations.d20 || 0) * 20;
    const total10 = (denominations.d10 || 0) * 10;
    const totalCoins = denominations.coins || 0;
    return total500 + total200 + total100 + total50 + total20 + total10 + totalCoins;
  }, [denominations]);

  const cashVariance = actualPhysicalCash - expectedClosingCash;

  // Digital & Bank Collections
  const bankReceiptsToday = React.useMemo(() => {
    return feeSummary.chequeAmount;
  }, [feeSummary.chequeAmount]);

  const digitalGatewayCollectionsToday = React.useMemo(() => {
    return feeSummary.onlineAmount;
  }, [feeSummary.onlineAmount]);

  const bankPaymentsToday = React.useMemo(() => {
    return dayExpenses
      .filter((e) => ['bank', 'cheque', 'neft', 'online'].includes(String(e.paymentMode || '').toLowerCase()))
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  }, [dayExpenses]);

  // Unverified online payments count
  const unverifiedOnlinePaymentsCount = React.useMemo(() => {
    return dayReceipts.filter(
      (r) =>
        r.onlinePaymentStatus === 'pending_verification' ||
        (r.source === 'online_upi' && r.onlinePaymentStatus !== 'verified')
    ).length;
  }, [dayReceipts]);

  // Document Completeness Check
  const vouchersGeneratedCount = dayReceipts.length + dayExpenses.length + dayAdvances.length;
  const missingSupportingDocsCount = React.useMemo(() => {
    return dayExpenses.filter((e) => !e.proofUrl && !e.receiptUrl && !(e as any).billProofUrl).length;
  }, [dayExpenses]);

  const handleDenominationChange = (key: keyof CashDenominations, val: string) => {
    const num = Math.max(0, parseInt(val, 10) || 0);
    setDenominations((prev) => ({ ...prev, [key]: num }));
  };

  const institutionalReadiness = buildInstitutionalDayClosingReadiness({
    feeCollectionVerified: unverifiedOnlinePaymentsCount === 0 && missingSupportingDocsCount === 0,
    feeCollectionCount: dayReceipts.length,
    feeCollectionVariance: Math.abs(cashVariance),
    cashCustodyVerified: Math.abs(cashVariance) === 0,
    cashCountVariance: cashVariance,
    bankDepositsMatched: unverifiedOnlinePaymentsCount === 0,
    bankDepositVariance: unverifiedOnlinePaymentsCount > 0 ? digitalGatewayCollectionsToday : 0,
    attendanceVerified: false,
    attendanceVerifiedCount: 0,
    attendanceExpectedCount: 0,
    purchasesReviewed: missingSupportingDocsCount === 0,
    pendingPurchaseCount: missingSupportingDocsCount,
    accountingVouchersReconciled: missingSupportingDocsCount === 0,
    accountingVariance: 0,
    openExceptionCount: unverifiedOnlinePaymentsCount + missingSupportingDocsCount,
    snapshotGenerated: false,
  });

  const handleSaveClosing = async (status: 'draft' | 'locked') => {
    if (closingSourceState !== 'ready') {
      toast({
        variant: 'destructive',
        title: 'Source Records Not Ready',
        description: 'Wait until receipts, expenses, and advances finish loading before saving daily closing.',
      });
      return;
    }
    if (!currentBranchId) {
      toast({ title: 'Error', description: 'Branch context not found.', variant: 'destructive' });
      return;
    }

    setIsSaving(true);
    try {
      const payload: Partial<DailyClosingRecord> = {
        branchId: currentBranchId,
        closingDate,
        openingCashBalance: openingCash,
        cashReceivedToday,
        cashPaidToday,
        expectedClosingCash,
        actualPhysicalCash,
        cashVariance,
        bankReceiptsToday,
        bankPaymentsToday,
        digitalGatewayCollectionsToday,
        unverifiedOnlinePaymentsCount,
        vouchersGeneratedCount,
        missingSupportingDocsCount,
        status,
        closedByUid: currentUser?.uid || '',
        closedByName: currentUserProfile?.displayName || currentUserProfile?.name || 'Branch Accountant',
        closedAt: new Date().toISOString(),
        notes,
        denominations,
      };
      (payload as any).institutionalReadiness = {
        feeCollectionVerified: unverifiedOnlinePaymentsCount === 0 && missingSupportingDocsCount === 0,
        feeCollectionCount: dayReceipts.length,
        feeCollectionVariance: Math.abs(cashVariance),
        cashCustodyVerified: Math.abs(cashVariance) === 0,
        cashCountVariance: cashVariance,
        bankDepositsMatched: unverifiedOnlinePaymentsCount === 0,
        bankDepositVariance: unverifiedOnlinePaymentsCount > 0 ? digitalGatewayCollectionsToday : 0,
        attendanceVerified: false,
        attendanceVerifiedCount: 0,
        attendanceExpectedCount: 0,
        purchasesReviewed: missingSupportingDocsCount === 0,
        pendingPurchaseCount: missingSupportingDocsCount,
        accountingVouchersReconciled: missingSupportingDocsCount === 0,
        accountingVariance: 0,
        openExceptionCount: unverifiedOnlinePaymentsCount + missingSupportingDocsCount,
        snapshotGenerated: status === 'locked',
      };

      const idempotencyKey = `close_${currentBranchId}_${closingDate}_${status}_${Date.now()}`;
      const token = currentUser ? await currentUser.getIdToken() : '';
      const response = await fetch('/api/branch/daily-closing', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ ...payload, idempotencyKey }),
      });
      const responseJson = await response.json().catch(() => ({}));
      if (!response.ok || responseJson?.error) {
        throw new Error(responseJson?.error || `Server rejected closing (HTTP ${response.status})`);
      }

      await saveDailyClosing(payload);

      toast({
        title: status === 'locked' ? 'Day Successfully Closed & Locked' : 'Daily Closing Draft Saved',
        description: `Closing for ${closingDate} recorded with physical cash total of ${INR(actualPhysicalCash)}.`,
      });

      if (status === 'locked') {
        onOpenChange(false);
      }
    } catch (err: unknown) {
      toast({ title: 'Failed to Save Closing', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleReopenClosing = async () => {
    if (!reopenReason || reopenReason.trim().length < 8) {
      toast({ title: 'Audit Reason Required', description: 'Please provide at least 8 characters.', variant: 'destructive' });
      return;
    }

    setIsSaving(true);
    try {
      const res = await fetch('/api/branch/daily-closing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          branchId: currentBranchId,
          closingDate,
          status: 'draft',
          reopenReason,
        }),
      });

      const data = await res.json();
      if (!data.success) throw new Error(data.error);

      await saveDailyClosing({
        id: `CLOSING_${currentBranchId}_${closingDate}`,
        closingDate,
        status: 'draft',
        reopenedByUid: currentUser?.uid,
        reopenedAt: new Date().toISOString(),
        reopenReason,
      });

      toast({ title: 'Day Reopened', description: `Closing for ${closingDate} is now editable for corrections.` });
      setShowReopenDialog(false);
      setStep(1);
    } catch (err: unknown) {
      toast({ title: 'Reopen Failed', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto rounded-3xl p-6 md:p-8 bg-slate-50 dark:bg-slate-950 border shadow-2xl">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center font-black">
                <FileCheck2 className="h-6 w-6" />
              </div>
              <div>
                <DialogTitle className="text-xl md:text-2xl font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  Daily Closing &amp; Verification Ceremony
                  {isLocked && (
                    <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 gap-1 text-[10px]">
                      <Lock className="h-3 w-3" /> Closed &amp; Locked
                    </Badge>
                  )}
                </DialogTitle>
                <DialogDescription className="text-xs md:text-sm font-medium text-muted-foreground">
                  Date: <span className="font-bold text-slate-900 dark:text-slate-100">{closingDate}</span> | Branch Verification Checklist
                </DialogDescription>
              </div>
            </div>

            {/* Stepper indicator */}
            <div className="hidden sm:flex items-center gap-1.5 bg-muted/60 p-1.5 rounded-2xl text-[10px] font-bold">
              {[1, 2, 3, 4].map((s) => (
                <button
                  key={s}
                  onClick={() => setStep(s as any)}
                  className={`px-3 py-1 rounded-xl transition-all ${
                    step === s ? 'bg-primary text-white shadow-md' : 'text-muted-foreground hover:bg-background'
                  }`}
                >
                  Step {s}
                </button>
              ))}
            </div>
          </div>
        </DialogHeader>

        {isLocked && (
          <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-2xl p-4 flex items-center justify-between">
            <div className="flex items-center gap-3 text-emerald-800 dark:text-emerald-300">
              <ShieldCheck className="h-5 w-5 shrink-0" />
              <p className="text-xs font-semibold">
                This day has been officially closed and locked by <strong>{existingClosing?.closedByName}</strong>.
              </p>
            </div>
            {['admin', 'principal', 'auditor', 'executive'].includes(currentUserRole) && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowReopenDialog(true)}
                className="rounded-xl font-bold text-xs gap-1.5 border-amber-300 text-amber-800 hover:bg-amber-100 dark:border-amber-700 dark:text-amber-300"
              >
                <Unlock className="h-3.5 w-3.5" /> Reopen for Correction
              </Button>
            )}
          </div>
        )}

        {/* STEP 1: PHYSICAL CASH & DENOMINATIONS */}
        {step === 1 && (
          <div className="space-y-6 pt-2">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card className="rounded-2xl border-none shadow-md bg-white dark:bg-slate-900">
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-black uppercase text-muted-foreground">Opening Cash</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-muted-foreground">₹</span>
                    <Input
                      type="number"
                      disabled={isLocked}
                      value={openingCash || ''}
                      onChange={(e) => setOpeningCash(Number(e.target.value) || 0)}
                      className="font-black text-lg h-10 rounded-xl"
                    />
                  </div>
                </CardContent>
              </Card>

              <Card className="rounded-2xl border-none shadow-md bg-white dark:bg-slate-900">
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-black uppercase text-muted-foreground">Today&apos;s Net Cash Movement</CardTitle>
                </CardHeader>
                <CardContent className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">Cash Inflow:</span>
                    <span className="font-bold text-emerald-600">+{INR(cashReceivedToday)}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">Cash Outflow:</span>
                    <span className="font-bold text-red-600">-{INR(cashPaidToday)}</span>
                  </div>
                </CardContent>
              </Card>

              <Card className="rounded-2xl border-none shadow-md bg-primary/5 border border-primary/20">
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-black uppercase text-primary">Expected Cash in Vault</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-black text-primary">{INR(expectedClosingCash)}</p>
                  <p className="text-[10px] text-muted-foreground font-medium">Opening + Cash In - Cash Out</p>
                </CardContent>
              </Card>
            </div>

            {/* Denomination Counter Matrix */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b pb-3">
                <h3 className="font-black text-sm uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <Coins className="h-4 w-4 text-amber-500" /> Physical Cash Denomination Counter
                </h3>
                <span className="text-xs font-bold text-muted-foreground">Enter count of notes &amp; coins in vault</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  { key: 'd500', label: '₹ 500 Notes', multiplier: 500 },
                  { key: 'd200', label: '₹ 200 Notes', multiplier: 200 },
                  { key: 'd100', label: '₹ 100 Notes', multiplier: 100 },
                  { key: 'd50', label: '₹ 50 Notes', multiplier: 50 },
                  { key: 'd20', label: '₹ 20 Notes', multiplier: 20 },
                  { key: 'd10', label: '₹ 10 Notes', multiplier: 10 },
                  { key: 'coins', label: 'Coins / Loose (₹)', multiplier: 1, isDirect: true },
                ].map((d) => (
                  <div key={d.key} className="bg-muted/40 p-3 rounded-2xl space-y-1">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">{d.label}</Label>
                    <Input
                      type="number"
                      min={0}
                      disabled={isLocked}
                      value={(denominations as any)[d.key] || ''}
                      onChange={(e) => handleDenominationChange(d.key as any, e.target.value)}
                      placeholder="0"
                      className="font-bold text-center text-sm h-9 rounded-xl bg-background"
                    />
                    <p className="text-[10px] text-right text-muted-foreground font-bold">
                      = {INR(d.isDirect ? denominations.coins || 0 : ((denominations as any)[d.key] || 0) * d.multiplier)}
                    </p>
                  </div>
                ))}
              </div>

              {/* Physical Cash vs Expected Summary */}
              <div className="pt-4 border-t flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-muted/20 p-4 rounded-2xl">
                <div>
                  <p className="text-xs font-bold text-muted-foreground uppercase">Actual Counted Cash Total</p>
                  <p className="text-3xl font-black text-slate-900 dark:text-slate-100">{INR(actualPhysicalCash)}</p>
                </div>

                <div className="text-right">
                  <p className="text-xs font-bold text-muted-foreground uppercase">Closing Cash Variance</p>
                  <div className="flex items-center gap-2 justify-end">
                    {cashVariance === 0 ? (
                      <Badge className="bg-emerald-500 text-white font-black text-sm px-3 py-1 rounded-xl">
                        ✓ Balanced (₹ 0)
                      </Badge>
                    ) : cashVariance > 0 ? (
                      <Badge className="bg-amber-500 text-white font-black text-sm px-3 py-1 rounded-xl">
                        Surplus (+{INR(cashVariance)})
                      </Badge>
                    ) : (
                      <Badge className="bg-red-500 text-white font-black text-sm px-3 py-1 rounded-xl">
                        Deficit ({INR(cashVariance)})
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: BANK & DIGITAL SETTLEMENT */}
        {step === 2 && (
          <div className="space-y-6 pt-2">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card className="rounded-2xl border-none shadow-md bg-white dark:bg-slate-900">
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-black uppercase text-muted-foreground">Digital / UPI Fees</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-black text-indigo-600">{INR(digitalGatewayCollectionsToday)}</p>
                  <p className="text-[10px] text-muted-foreground">Parent portal, Coupi &amp; Razorpay</p>
                </CardContent>
              </Card>

              <Card className="rounded-2xl border-none shadow-md bg-white dark:bg-slate-900">
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-black uppercase text-muted-foreground">Direct Bank Receipts</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-black text-emerald-600">{INR(bankReceiptsToday)}</p>
                  <p className="text-[10px] text-muted-foreground">NEFT, RTGS, &amp; Cheque deposits</p>
                </CardContent>
              </Card>

              <Card className="rounded-2xl border-none shadow-md bg-white dark:bg-slate-900">
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-black uppercase text-muted-foreground">Bank Disbursements</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-black text-red-600">{INR(bankPaymentsToday)}</p>
                  <p className="text-[10px] text-muted-foreground">Approved vendor &amp; salary transfers</p>
                </CardContent>
              </Card>
            </div>

            {/* Unverified Online Payments Alert */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border shadow-sm space-y-4">
              <h3 className="font-black text-sm uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <Landmark className="h-4 w-4 text-indigo-500" /> Digital Collection Settlement Status
              </h3>

              {unverifiedOnlinePaymentsCount > 0 ? (
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center gap-3">
                  <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0" />
                  <div>
                    <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                      {unverifiedOnlinePaymentsCount} online fee transaction(s) pending bank verification
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      Payments submitted by parents with UTR screenshots are not counted in the official ledger until verified.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center gap-3">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                  <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                    All digital and gateway receipts for today have been verified.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 3: VOUCHER & ATTACHMENT CHECKER */}
        {step === 3 && (
          <div className="space-y-6 pt-2">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card className="rounded-2xl border-none shadow-md bg-white dark:bg-slate-900">
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-black uppercase text-muted-foreground">Total Vouchers Today</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-3xl font-black text-slate-900 dark:text-slate-100">{vouchersGeneratedCount}</p>
                  <p className="text-[10px] text-muted-foreground">
                    {dayReceipts.length} receipts + {dayExpenses.length} bills + {dayAdvances.length} advances
                  </p>
                </CardContent>
              </Card>

              <Card className="rounded-2xl border-none shadow-md bg-white dark:bg-slate-900">
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-black uppercase text-muted-foreground">Supporting Docs Status</CardTitle>
                </CardHeader>
                <CardContent>
                  {missingSupportingDocsCount === 0 ? (
                    <Badge className="bg-emerald-500 text-white font-bold text-xs">
                      ✓ All Expenses Have Bills Attached
                    </Badge>
                  ) : (
                    <Badge className="bg-red-500 text-white font-bold text-xs">
                      ⚠ {missingSupportingDocsCount} Expenses Missing Invoices
                    </Badge>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Missing Attachment Details */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border shadow-sm space-y-4">
              <h3 className="font-black text-sm uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" /> Document &amp; Bill Audit Checklist
              </h3>

              {missingSupportingDocsCount > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">
                    S.G.P.C. financial audit rules require every expense voucher to carry an attached supplier bill or GST invoice:
                  </p>
                  <div className="divide-y rounded-2xl border bg-muted/20">
                    {dayExpenses
                      .filter((e) => !e.proofUrl && !e.receiptUrl && !(e as any).billProofUrl)
                      .map((e) => (
                        <div key={e.id} className="p-3 flex items-center justify-between text-xs">
                          <div>
                            <span className="font-bold text-slate-800 dark:text-slate-200">{e.category || 'Expense'}</span>
                            <span className="text-muted-foreground ml-2">({e.description || 'No description'})</span>
                          </div>
                          <span className="font-black text-red-600">{INR(Number(e.amount) || 0)}</span>
                        </div>
                      ))}
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-800 dark:text-emerald-300 font-semibold flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4" /> All expense transactions for today contain verified supporting documentation.
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 4: SIGN-OFF & LOCK */}
        {step === 4 && (
          <div className="space-y-6 pt-2">
            <Card className="rounded-3xl border shadow-sm bg-white dark:bg-slate-900 p-6 space-y-4">
              <h3 className="font-black text-base uppercase text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-500" /> Daily Closing Verification Summary
              </h3>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                <div className="p-3 rounded-2xl bg-muted/40">
                  <span className="text-muted-foreground font-medium">Date:</span>
                  <p className="font-black text-sm">{closingDate}</p>
                </div>
                <div className="p-3 rounded-2xl bg-muted/40">
                  <span className="text-muted-foreground font-medium">Physical Cash:</span>
                  <p className="font-black text-sm">{INR(actualPhysicalCash)}</p>
                </div>
                <div className="p-3 rounded-2xl bg-muted/40">
                  <span className="text-muted-foreground font-medium">Bank + Digital:</span>
                  <p className="font-black text-sm">{INR(bankReceiptsToday + digitalGatewayCollectionsToday)}</p>
                </div>
                <div className="p-3 rounded-2xl bg-muted/40">
                  <span className="text-muted-foreground font-medium">Cash Variance:</span>
                  <p className={`font-black text-sm ${cashVariance === 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                    {cashVariance === 0 ? 'Balanced (₹0)' : INR(cashVariance)}
                  </p>
                </div>
              </div>

              {/* Daily closing KPI pie charts: collection modes, cash movement
                  and document audit share, computed from today's records. */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <ClosingDonut
                  title="Fee Collection Mix"
                  total={feeSummary.cashAmount + feeSummary.chequeAmount + feeSummary.onlineAmount}
                  segments={[
                    { label: 'Cash', value: feeSummary.cashAmount, color: '#10b981' },
                    { label: 'Cheque / Bank', value: feeSummary.chequeAmount, color: '#3b82f6' },
                    { label: 'Online / UPI', value: feeSummary.onlineAmount, color: '#f59e0b' },
                  ]}
                />
                <ClosingDonut
                  title="Cash Movement"
                  total={openingCash + cashReceivedToday + cashPaidToday}
                  segments={[
                    { label: 'Opening Cash', value: openingCash, color: '#64748b' },
                    { label: 'Received Today', value: cashReceivedToday, color: '#10b981' },
                    { label: 'Paid Today', value: cashPaidToday, color: '#f43f5e' },
                  ]}
                />
                <ClosingDonut
                  title="Voucher & Document Audit"
                  total={Math.max(1, vouchersGeneratedCount)}
                  segments={[
                    { label: 'With Verified Proofs', value: Math.max(0, vouchersGeneratedCount - missingSupportingDocsCount), color: '#10b981' },
                    { label: 'Missing Documents', value: missingSupportingDocsCount, color: '#f43f5e' },
                  ]}
                />
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-black uppercase text-muted-foreground">Accountant / Cashier Notes &amp; Observations</Label>
                <Textarea
                  disabled={isLocked}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Enter any variance explanation, handover notes, or special audit remarks..."
                  className="rounded-2xl h-24 text-xs font-medium"
                />
              </div>
            </Card>
          </div>
        )}

        {/* DIALOG FOOTER / STEP NAVIGATION */}
        <DialogFooter className="pt-4 flex flex-row items-center justify-between border-t">
          <div>
            {step > 1 && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => setStep((s) => (s - 1) as any)}
                className="rounded-xl font-bold text-xs gap-1"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {!isLocked && (
              <Button
                type="button"
                variant="outline"
                disabled={isSaving}
                onClick={() => handleSaveClosing('draft')}
                className="rounded-xl font-bold text-xs"
              >
                Save Draft
              </Button>
            )}

            {step < 4 ? (
              <Button
                type="button"
                onClick={() => setStep((s) => (s + 1) as any)}
                className="rounded-xl font-bold text-xs gap-1"
              >
                Next <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            ) : (
              !isLocked && (
                <Button
                  type="button"
                  disabled={isSaving}
                  onClick={() => handleSaveClosing('locked')}
                  className="rounded-xl font-black text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg"
                >
                  {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Lock className="h-3.5 w-3.5" />}
                  Sign-off &amp; Lock Day&apos;s Books
                </Button>
              )
            )}
          </div>
        </DialogFooter>
      </DialogContent>

      {/* REOPEN CONFIRMATION DIALOG */}
      <Dialog open={showReopenDialog} onOpenChange={setShowReopenDialog}>
        <DialogContent className="max-w-md rounded-3xl p-6 bg-slate-50 dark:bg-slate-950 border shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-black text-amber-600 flex items-center gap-2">
              <Unlock className="h-5 w-5" /> Reopen Closed Day for Corrections
            </DialogTitle>
            <DialogDescription className="text-xs">
              Reopening a closed day is audited. S.G.P.C. internal auditors review all reopened closing sheets.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <Label className="text-xs font-black uppercase text-muted-foreground">Mandatory Audit Justification</Label>
            <Textarea
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="Explain why this day's closing must be unlocked (e.g. late vendor voucher adjustment)..."
              className="rounded-2xl text-xs h-24"
            />
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowReopenDialog(false)} className="rounded-xl font-bold text-xs">
              Cancel
            </Button>
            <Button
              onClick={handleReopenClosing}
              disabled={isSaving || reopenReason.trim().length < 8}
              className="rounded-xl font-black text-xs bg-amber-600 hover:bg-amber-700 text-white"
            >
              {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Confirm Reopening'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Dialog>
  );
}

/** Compact donut chart for the daily closing KPI strip (no extra dependency). */
function ClosingDonut({
  title,
  total,
  segments,
}: {
  title: string;
  total: number;
  segments: Array<{ label: string; value: number; color: string }>;
}) {
  const safeTotal = Math.max(1, total || 0);
  const stops: string[] = [];
  let cursor = 0;
  segments.forEach((segment) => {
    const share = (Math.max(0, segment.value || 0) / safeTotal) * 100;
    stops.push(`${segment.color} ${cursor}% ${cursor + share}%`);
    cursor += share;
  });
  if (cursor < 100) stops.push(`#e2e8f0 ${cursor}% 100%`);

  return (
    <Card className="rounded-2xl border-none shadow-md bg-white dark:bg-slate-900">
      <CardHeader className="pb-2">
        <CardTitle className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex items-center gap-4">
        <div
          className="relative h-24 w-24 shrink-0 rounded-full"
          style={{ background: `conic-gradient(${stops.join(', ')})` }}
          role="img"
          aria-label={`${title} composition`}
        >
          <div className="absolute inset-[24%] rounded-full bg-white dark:bg-slate-900" />
        </div>
        <ul className="space-y-1 text-[11px] font-semibold min-w-0">
          {segments.map((segment) => (
            <li key={segment.label} className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: segment.color }} />
              <span className="text-slate-600 dark:text-slate-300 truncate">{segment.label}</span>
              <span className="font-mono text-slate-900 dark:text-slate-100">{INR(segment.value || 0)}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
