'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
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
import { resolvePortalId } from '@/lib/portal-registry';
import {
  formatLocalDateKey,
  normalizeReceiptDateKey,
  isCashPaymentMode,
  summarizeFeeCounterReceipts,
} from '@/lib/fee-counter-receipt-summary';
import { isCentralOversightUser, resolveBranchKeys, matchesBranchKeys } from '@/lib/branch-alias-resolver';
import { getFinancialSourcesState } from '@/lib/financial-source-readiness';
import {
  selectDailyClosingAdvances,
  selectDailyClosingCashBookReceipts,
  selectDailyClosingExpenses,
} from '@/lib/daily-closing-source-scope';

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

  const { toast } = useToast();
  const closingDate = selectedDate || formatLocalDateKey();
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

  // Wizard state: 1: Cash, 2: Bank/Digital, 3: Vouchers, 4: Sign-off
  const [step, setStep] = React.useState<1 | 2 | 3 | 4>(1);
  const [isSaving, setIsSaving] = React.useState(false);

  // Existing record check
  const existingClosing = React.useMemo(() => {
    return (dailyClosings || []).find(
      (c) => c.closingDate === closingDate &&
        (!currentBranchId || branchKeys === 'all' || matchesBranchKeys(c, branchKeys))
    );
  }, [dailyClosings, closingDate, currentBranchId, branchKeys]);

  const isLocked = existingClosing?.status === 'locked';
  const isSubmitted = existingClosing?.status === 'submitted';
  const portalId = resolvePortalId(currentUserRole, currentUserProfile?.role);
  const canApproveClosing = portalId === 'principal' || portalId === 'auditor';
  const canReopenClosing = canApproveClosing || portalId === 'secretary_education';
  const isReadOnly = isLocked || isSubmitted;
  const closingSourceState = getFinancialSourcesState([
    branchRecordStatuses.studentReceipts,
    branchRecordStatuses.expenses,
    branchRecordStatuses.advances,
  ]);

  React.useEffect(() => {
    if (isReadOnly) setStep(4);
    else if (existingClosing?.status === 'draft') setStep(1);
  }, [isReadOnly, existingClosing?.status]);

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
        .filter((c) => c.closingDate < closingDate &&
          (!currentBranchId || branchKeys === 'all' || matchesBranchKeys(c, branchKeys)))
        .sort((a, b) => b.closingDate.localeCompare(a.closingDate));
      const prevClosing = sorted[0];
      if (prevClosing && prevClosing.actualPhysicalCash) {
        setOpeningCash(prevClosing.actualPhysicalCash);
      }
    }
  }, [existingClosing, closingDate, dailyClosings, currentBranchId, branchKeys]);

  // Today's System Transaction Aggregates
  const feeSummary = React.useMemo(() => {
    return summarizeFeeCounterReceipts(studentReceipts || [], branchKeys, closingDate);
  }, [studentReceipts, branchKeys, closingDate]);

  const dayReceipts = feeSummary.receipts;

  const dayExpenses = React.useMemo(() => {
    return selectDailyClosingExpenses(
      expenses || [], branchKeys, closingDate, normalizeReceiptDateKey, matchesBranchKeys,
    );
  }, [expenses, closingDate, branchKeys]);

  const dayAdvances = React.useMemo(() => {
    return selectDailyClosingAdvances(
      advances || [], branchKeys, closingDate, normalizeReceiptDateKey, matchesBranchKeys,
    );
  }, [advances, closingDate, branchKeys]);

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
    return selectDailyClosingCashBookReceipts(
      cashBookEntries || [], branchKeys, closingDate, normalizeReceiptDateKey, matchesBranchKeys, isCashPaymentMode,
    )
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

  const expectedClosingCash = openingCash + cashReceivedToday - cashPaidToday;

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
  const submittedSnapshot = isSubmitted || isLocked ? existingClosing : null;
  const displayPhysicalCash = submittedSnapshot?.actualPhysicalCash ?? actualPhysicalCash;
  const displayBankAndDigital = submittedSnapshot
    ? submittedSnapshot.bankReceiptsToday + submittedSnapshot.digitalGatewayCollectionsToday
    : bankReceiptsToday + digitalGatewayCollectionsToday;
  const displayCashVariance = submittedSnapshot?.cashVariance ?? cashVariance;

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

  const handleSaveClosing = async (status: 'draft' | 'submitted' | 'locked') => {
    if (closingSourceState !== 'ready') {
      toast({ variant: 'destructive', title: 'Closing source data unavailable', description: 'Fee receipts, expenses, and advances must finish loading successfully before a closing can be saved or approved.' });
      return;
    }
    if (!currentBranchId) {
      toast({ title: 'Error', description: 'Branch context not found.', variant: 'destructive' });
      return;
    }

    setIsSaving(true);
    try {
      if (status === 'locked' && (!canApproveClosing || existingClosing?.status !== 'submitted')) {
        throw new Error('Only a Principal or Auditor can approve a submitted closing.');
      }
      if (status === 'submitted' && portalId !== 'branch') {
        throw new Error('Only the branch can submit a closing for approval.');
      }

      const payload: Partial<DailyClosingRecord> = status === 'locked' && existingClosing
        ? { ...existingClosing, status: 'locked' }
        : {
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

      await saveDailyClosing(payload);

      toast({
        title: status === 'locked'
          ? 'Closing Approved and Locked'
          : status === 'submitted'
            ? 'Closing Submitted for Approval'
            : 'Daily Closing Draft Saved',
        description: `Closing for ${closingDate} recorded with physical cash total of ${INR(displayPhysicalCash)}.`,
      });

      if (status !== 'draft') {
        onOpenChange(false);
      }
    } catch (err: any) {
      toast({ title: 'Failed to Save Closing', description: err.message, variant: 'destructive' });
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
      if (!currentUser) throw new Error('Sign in again before reopening this closing.');
      const token = await currentUser.getIdToken();
      const res = await fetch('/api/branch/daily-closing', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          branchId: currentBranchId,
          closingDate,
          status: 'draft',
          reopenReason,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Daily closing could not be reopened.');

      toast({ title: 'Day Reopened', description: `Closing for ${closingDate} is now editable for corrections.` });
      setShowReopenDialog(false);
      setStep(1);
    } catch (err: any) {
      toast({ title: 'Reopen Failed', description: err.message, variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  if (open && closingSourceState !== 'ready') {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-xl rounded-2xl">
          <DialogHeader>
            <DialogTitle>Daily closing source data {closingSourceState === 'loading' ? 'is loading' : 'is unavailable'}</DialogTitle>
            <DialogDescription>
              Fee receipts, expenses, and advances must be available before a closing can be edited, submitted, or approved.
            </DialogDescription>
          </DialogHeader>
          {existingClosing && (
            <div className="rounded-lg border bg-muted/30 p-3 text-sm">
              <p className="font-semibold">Saved record: {existingClosing.status} · {existingClosing.closingDate}</p>
              <p className="mt-1 text-muted-foreground">Stored expected cash {INR(existingClosing.expectedClosingCash)}; counted cash {INR(existingClosing.actualPhysicalCash)}. These are saved values, not live recalculations.</p>
            </div>
          )}
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
        </DialogContent>
      </Dialog>
    );
  }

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
            {!isReadOnly && <div className="hidden sm:flex items-center gap-1.5 bg-muted/60 p-1.5 rounded-2xl text-[10px] font-bold">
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
            </div>}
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
            {canReopenClosing && (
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

        {isSubmitted && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-200">
            Submitted by <strong>{existingClosing?.closedByName || 'Branch'}</strong>; awaiting Principal or Auditor approval.
          </div>
        )}

        {/* STEP 1: PHYSICAL CASH & DENOMINATIONS */}
        {!isReadOnly && step === 1 && (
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
                      disabled={isReadOnly}
                      value={openingCash || ''}
                      onChange={(e) => setOpeningCash(Number(e.target.value) || 0)}
                      className="font-black text-lg h-10 rounded-xl"
                    />
                  </div>
                </CardContent>
              </Card>

              <Card className="rounded-2xl border-none shadow-md bg-white dark:bg-slate-900">
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-black uppercase text-muted-foreground">Today's Net Cash Movement</CardTitle>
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
                      disabled={isReadOnly}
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
        {!isReadOnly && step === 2 && (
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
        {!isReadOnly && step === 3 && (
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
                  <p className="font-black text-sm">{INR(displayPhysicalCash)}</p>
                </div>
                <div className="p-3 rounded-2xl bg-muted/40">
                  <span className="text-muted-foreground font-medium">Bank + Digital:</span>
                  <p className="font-black text-sm">{INR(displayBankAndDigital)}</p>
                </div>
                <div className="p-3 rounded-2xl bg-muted/40">
                  <span className="text-muted-foreground font-medium">Cash Variance:</span>
                  <p className={`font-black text-sm ${displayCashVariance === 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                    {displayCashVariance === 0 ? 'Balanced (₹0)' : INR(displayCashVariance)}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-black uppercase text-muted-foreground">Accountant / Cashier Notes &amp; Observations</Label>
                <Textarea
                  disabled={isReadOnly}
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
            {!isReadOnly && step > 1 && (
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
            {!isReadOnly && portalId === 'branch' && (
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

            {!isReadOnly && step < 4 ? (
              <Button
                type="button"
                onClick={() => setStep((s) => (s + 1) as any)}
                className="rounded-xl font-bold text-xs gap-1"
              >
                Next <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            ) : !isReadOnly && portalId === 'branch' ? (
              <Button
                type="button"
                disabled={isSaving}
                onClick={() => handleSaveClosing('submitted')}
                className="rounded-xl font-black text-xs gap-1.5 bg-primary text-primary-foreground shadow-lg"
              >
                {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileCheck2 className="h-3.5 w-3.5" />}
                Submit for Approval
              </Button>
            ) : null}
            {isSubmitted && canApproveClosing && (
              <Button
                type="button"
                disabled={isSaving}
                onClick={() => handleSaveClosing('locked')}
                className="rounded-xl font-black text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg"
              >
                {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Lock className="h-3.5 w-3.5" />}
                Approve &amp; Lock Closing
              </Button>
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
