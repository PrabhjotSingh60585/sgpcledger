'use client';

/**
 * SGPC Ledger – Universal Transaction Control Panel
 * 
 * Reusable Financial Posting & Bank Settlement Control Panel across all 15 slides:
 * - Slide 01: Financial Overview (Transaction Control Desk)
 * - Slide 06: Bill Management (Vendor Obligations & Settlements)
 * - Slide 07: Advance Management (Disbursements, Bill Adjustments & Refunds)
 * - Slide 08: Purchase Management (PO Obligations & Realized Payments)
 * - Slide 09: Salary Management (Payroll Accruals & Net Bank Disbursements)
 * 
 * Enforces the Golden Rule:
 * Approval ≠ Movement. Money only moves when bank/cash evidence is verified.
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  Landmark,
  FileText,
  History,
  RotateCcw,
  ShieldCheck,
  Eye,
  Coins,
  ArrowRight,
  ExternalLink,
  Ban,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import {
  getSettlementSummary,
  executeVerifiedSettlement,
  SettlementSourceModule,
  SettlementEvidenceType,
  VerifiedSettlementRecord,
  VerifiedSettlementResult,
} from '@/lib/financial-settlement-service';
import {
  getMasterBankAccounts,
  getMasterCashAccounts,
  reverseUnifiedTransaction,
  getStoredUnifiedTransactions,
} from '@/lib/financial-master-service';
import { getStoredJournalVouchers } from '@/lib/accounts-store';
import { JournalVoucher } from '@/lib/types';
import Link from 'next/link';

export interface TransactionControlPanelProps {
  sourceId: string;
  sourceModule: SettlementSourceModule;
  title?: string;
  subtitle?: string;
  branchId: string;
  authorizedAmount: number;
  status?: string; // 'Draft' | 'Submitted' | 'Approved' | 'Paid' | 'Partially Paid'
  budgetHeadName?: string;
  bankAccountName?: string;
  paymentReference?: string;
  tallyVoucherReference?: string;
  accountingEventId?: string;
  approvalChain?: Array<{ role: string; user?: string; status: string; date?: string }>;
  sourceRecordUrl?: string;
  onSettlementSuccess?: (result: VerifiedSettlementResult) => void;
  onReversalSuccess?: (transactionId: string) => void;
  className?: string;
  compact?: boolean;
}

export function TransactionControlPanel({
  sourceId,
  sourceModule,
  title,
  subtitle,
  branchId,
  authorizedAmount,
  status = 'Approved',
  budgetHeadName,
  bankAccountName: propBankAccountName,
  paymentReference: propPaymentReference,
  tallyVoucherReference,
  accountingEventId,
  approvalChain = [],
  sourceRecordUrl,
  onSettlementSuccess,
  onReversalSuccess,
  className = '',
  compact = false,
}: TransactionControlPanelProps) {
  const { toast } = useToast();

  // Settlement Figures
  const [summary, setSummary] = useState(() =>
    getSettlementSummary(sourceModule, sourceId, authorizedAmount)
  );

  // Available master bank & cash accounts
  const bankAccounts = useMemo(() => getMasterBankAccounts(branchId), [branchId]);
  const cashAccounts = useMemo(() => getMasterCashAccounts(branchId), [branchId]);
  const liquidAccounts = useMemo(() => [...bankAccounts, ...cashAccounts], [bankAccounts, cashAccounts]);

  // Modal States
  const [isVerifyOpen, setIsVerifyOpen] = useState(false);
  const [isJournalOpen, setIsJournalOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isReversalOpen, setIsReversalOpen] = useState(false);

  // Verification Form State
  const [selectedBankId, setSelectedBankId] = useState(liquidAccounts[0]?.id || '');
  const [paymentMode, setPaymentMode] = useState<'BANK' | 'CHEQUE' | 'CASH'>('BANK');
  const [settledAmountInput, setSettledAmountInput] = useState('');
  const [evidenceType, setEvidenceType] = useState<SettlementEvidenceType>('utr_confirmed');
  const [enteredPaymentRef, setEnteredPaymentRef] = useState(propPaymentReference || '');
  const [evidenceNotes, setEvidenceNotes] = useState('');
  const [settlementDate, setSettlementDate] = useState(new Date().toISOString().slice(0, 10));
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Reversal Form State
  const [reversalReason, setReversalReason] = useState('');
  const [isReversing, setIsReversing] = useState(false);

  // Load summary and listen for cross-window settlement updates
  const reloadSummary = useCallback(() => {
    setSummary(getSettlementSummary(sourceModule, sourceId, authorizedAmount));
  }, [sourceModule, sourceId, authorizedAmount]);

  useEffect(() => {
    reloadSummary();
    const handleUpdate = () => reloadSummary();
    window.addEventListener('sgpc:settlement-recorded', handleUpdate);
    window.addEventListener('sgpc:transactions-updated', handleUpdate);
    return () => {
      window.removeEventListener('sgpc:settlement-recorded', handleUpdate);
      window.removeEventListener('sgpc:transactions-updated', handleUpdate);
    };
  }, [reloadSummary]);

  // Sync default bank account if not yet set
  useEffect(() => {
    if (!selectedBankId && liquidAccounts.length > 0) {
      setSelectedBankId(liquidAccounts[0].id);
    }
  }, [liquidAccounts, selectedBankId]);

  // Open verify modal pre-filled with remaining outstanding
  const handleOpenVerify = () => {
    setSettledAmountInput(String(summary.outstanding || authorizedAmount));
    setEnteredPaymentRef(propPaymentReference || '');
    setIsVerifyOpen(true);
  };

  // Execute Settlement
  const handleVerifySettlement = async () => {
    const amountNum = Number(settledAmountInput);
    if (!amountNum || amountNum <= 0) {
      toast({
        variant: 'destructive',
        title: 'Invalid Amount',
        description: 'Please enter a valid amount greater than ₹0.',
      });
      return;
    }
    if (amountNum > summary.outstanding + 0.001) {
      toast({
        variant: 'destructive',
        title: 'Amount Exceeds Outstanding',
        description: `Settled amount (₹${amountNum.toLocaleString('en-IN')}) cannot exceed remaining balance of ₹${summary.outstanding.toLocaleString('en-IN')}.`,
      });
      return;
    }
    if (!enteredPaymentRef || enteredPaymentRef.trim().length < 3) {
      toast({
        variant: 'destructive',
        title: 'Payment Reference Mandatory',
        description: 'A valid reference (UTR, Cheque number, or Bank transfer ID ≥ 3 chars) is required.',
      });
      return;
    }
    if (!selectedBankId) {
      toast({
        variant: 'destructive',
        title: 'Bank Account Required',
        description: 'Please select an authorized institutional bank or cash account.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await executeVerifiedSettlement({
        sourceId,
        sourceModule,
        branchId,
        authorizedAmount,
        settledAmount: amountNum,
        paymentMode,
        bankAccountId: selectedBankId,
        paymentReference: enteredPaymentRef.trim(),
        evidenceType,
        evidenceRef: evidenceNotes.trim() || undefined,
        transactionDate: settlementDate,
      });

      if (result.success) {
        toast({
          title: result.status === 'already_settled' ? 'Settlement Already Verified' : 'Payment Verified & Settled 🎉',
          description: result.message,
        });
        reloadSummary();
        setIsVerifyOpen(false);
        onSettlementSuccess?.(result);
      } else {
        toast({
          variant: 'destructive',
          title: 'Settlement Rejected',
          description: result.message,
        });
      }
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Settlement Error',
        description: (err instanceof Error ? err.message : String(err)) || 'An unexpected error occurred during payment verification.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Find linked journal voucher for this record
  const linkedJVs = useMemo(() => {
    const allJVs = getStoredJournalVouchers();
    return allJVs.filter(
      (jv) =>
        jv.referenceNumber === propPaymentReference ||
        jv.narration?.includes(sourceId) ||
        summary.records.some((r) => r.journalVoucherId === jv.id)
    );
  }, [propPaymentReference, sourceId, summary.records]);

  // Find linked unified transaction
  const linkedUnifiedTx = useMemo(() => {
    const allTxns = getStoredUnifiedTransactions();
    return allTxns.find(
      (t) =>
        t.metadata?.sourceId === sourceId ||
        t.referenceNumber === propPaymentReference ||
        summary.records.some((r) => r.unifiedTransactionId === t.transactionId)
    );
  }, [sourceId, propPaymentReference, summary.records]);

  // Reverse Transaction Handler
  const handleReverseTransaction = async () => {
    if (!linkedUnifiedTx) {
      toast({
        variant: 'destructive',
        title: 'No Transaction Found',
        description: 'No posted transaction found to reverse.',
      });
      return;
    }
    if (reversalReason.trim().length < 5) {
      toast({
        variant: 'destructive',
        title: 'Reason Required',
        description: 'A descriptive reversal reason (minimum 5 characters) is required for audit compliance.',
      });
      return;
    }

    setIsReversing(true);
    try {
      const res = await reverseUnifiedTransaction(
        linkedUnifiedTx.transactionId,
        reversalReason.trim(),
        'Audit Officer'
      );
      if (res.success) {
        toast({
          title: 'Transaction Reversed Successfully',
          description: `Offsetting entry created. Transaction #${linkedUnifiedTx.transactionId} marked reversed.`,
        });
        setIsReversalOpen(false);
        reloadSummary();
        onReversalSuccess?.(linkedUnifiedTx.transactionId);
      } else {
        toast({
          variant: 'destructive',
          title: 'Reversal Failed',
          description: res.message,
        });
      }
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Reversal Error',
        description: (err instanceof Error ? err.message : String(err)),
      });
    } finally {
      setIsReversing(false);
    }
  };

  // Display status badges
  const isApproved = status.toLowerCase().includes('approved');
  const isFullySettled = summary.isFullySettled;
  const isPartiallySettled = summary.totalSettled > 0 && !isFullySettled;

  const stageBadgeColor = isFullySettled
    ? 'bg-emerald-600 text-white'
    : isPartiallySettled
    ? 'bg-blue-600 text-white'
    : isApproved
    ? 'bg-amber-500 text-white'
    : 'bg-slate-400 text-white';

  const stageLabel = isFullySettled
    ? 'Approved · Bank Settled'
    : isPartiallySettled
    ? 'Approved · Partially Settled'
    : isApproved
    ? 'Approved · Unpaid'
    : status;

  return (
    <Card className={`rounded-2xl border-slate-200/90 shadow-sm overflow-hidden bg-white ${className}`}>
      {/* Header Banner */}
      <div className="p-4 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-xs uppercase text-slate-300 font-bold">
              {title || `${sourceModule.toUpperCase()} TRANSACTION CONTROL`}
            </span>
            <Badge className={`${stageBadgeColor} border-none font-black text-[10px] tracking-wide uppercase px-2 py-0.5`}>
              {stageLabel}
            </Badge>
            {tallyVoucherReference && (
              <Badge variant="outline" className="text-amber-300 border-amber-300/40 text-[10px] font-mono">
                Tally: {tallyVoucherReference}
              </Badge>
            )}
          </div>
          <p className="text-xs text-slate-400">
            {subtitle || `Record ID: #${sourceId} • Branch: ${branchId}`}
          </p>
        </div>

        {/* Action Buttons Header */}
        <div className="flex items-center gap-2 flex-wrap">
          {sourceRecordUrl && (
            <Link href={sourceRecordUrl}>
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs font-bold border-white/20 bg-white/10 hover:bg-white/20 text-white"
              >
                <ExternalLink className="h-3.5 w-3.5 mr-1" /> View Source
              </Button>
            </Link>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsJournalOpen(true)}
            className="h-8 text-xs font-bold border-white/20 bg-white/10 hover:bg-white/20 text-white"
          >
            <FileText className="h-3.5 w-3.5 mr-1" /> View Journal
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsHistoryOpen(true)}
            className="h-8 text-xs font-bold border-white/20 bg-white/10 hover:bg-white/20 text-white"
          >
            <History className="h-3.5 w-3.5 mr-1" /> History ({summary.records.length})
          </Button>

          {isApproved && !isFullySettled && (
            <Button
              size="sm"
              onClick={handleOpenVerify}
              className="h-8 text-xs font-black uppercase bg-emerald-600 hover:bg-emerald-500 text-white shadow-md"
            >
              <ShieldCheck className="h-4 w-4 mr-1 text-emerald-200" /> Verify Payment
            </Button>
          )}
        </div>
      </div>

      <CardContent className="p-4 space-y-4">
        {/* Metric Cards: Approved, Settled, Outstanding */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Approved Obligation</div>
            <div className="text-lg font-black text-slate-900 mt-1">
              ₹{Number(authorizedAmount || 0).toLocaleString('en-IN')}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">Sanctioned financial limit</div>
          </div>

          <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/80">
            <div className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider">Bank Settled</div>
            <div className="text-lg font-black text-emerald-700 mt-1">
              ₹{summary.totalSettled.toLocaleString('en-IN')}
            </div>
            <div className="text-[10px] text-emerald-600/90 mt-0.5">
              {summary.records.length > 0
                ? `${summary.records.length} confirmed installment(s)`
                : '₹0 moved • Awaiting evidence'}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/80">
            <div className="text-[11px] font-bold text-amber-800 uppercase tracking-wider">Outstanding Balance</div>
            <div className="text-lg font-black text-amber-900 mt-1">
              ₹{summary.outstanding.toLocaleString('en-IN')}
            </div>
            <div className="text-[10px] text-amber-700/90 mt-0.5">
              {isFullySettled ? 'Obligation cleared' : 'Remaining payable to discharge'}
            </div>
          </div>
        </div>

        {/* Triple Control Checkpoint */}
        <div className="p-3 rounded-xl bg-slate-50/90 border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
          {/* Checkpoint 1: Accounting Journal */}
          <div className="flex items-center gap-2">
            {linkedJVs.length > 0 || linkedUnifiedTx ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            ) : (
              <Clock className="h-4 w-4 text-amber-500 shrink-0" />
            )}
            <div>
              <span className="font-bold text-slate-700">Accounting Journal: </span>
              <span className={linkedJVs.length > 0 || linkedUnifiedTx ? 'font-black text-emerald-700' : 'font-bold text-amber-600'}>
                {linkedJVs.length > 0 || linkedUnifiedTx ? 'Posted (Double Entry)' : 'Accrual Pending'}
              </span>
            </div>
          </div>

          {/* Checkpoint 2: Bank Settlement */}
          <div className="flex items-center gap-2">
            {isFullySettled ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            ) : isPartiallySettled ? (
              <Clock className="h-4 w-4 text-blue-600 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
            )}
            <div>
              <span className="font-bold text-slate-700">Bank Movement: </span>
              <span className={isFullySettled ? 'font-black text-emerald-700' : isPartiallySettled ? 'font-black text-blue-700' : 'font-bold text-amber-600'}>
                {isFullySettled ? 'Verified & Settled' : isPartiallySettled ? 'Partially Discharged' : 'Awaiting Bank Evidence'}
              </span>
            </div>
          </div>

          {/* Checkpoint 3: Bank Reconciliation */}
          <div className="flex items-center gap-2">
            {linkedUnifiedTx?.paymentStatus === 'Reconciled' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            ) : (
              <Clock className="h-4 w-4 text-slate-400 shrink-0" />
            )}
            <div>
              <span className="font-bold text-slate-700">Bank Reconciliation: </span>
              <span className={linkedUnifiedTx?.paymentStatus === 'Reconciled' ? 'font-black text-emerald-700' : 'font-medium text-slate-500'}>
                {linkedUnifiedTx?.paymentStatus === 'Reconciled' ? 'Matched with Statement' : 'Pending BRS Match'}
              </span>
            </div>
          </div>
        </div>

        {/* Detailed Metadata Attributes */}
        {!compact && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] pt-1">
            {budgetHeadName && (
              <div>
                <span className="text-slate-400 block font-semibold">Budget Head:</span>
                <span className="font-medium text-slate-800">{budgetHeadName}</span>
              </div>
            )}
            <div>
              <span className="text-slate-400 block font-semibold">Bank Account:</span>
              <span className="font-medium text-slate-800">{propBankAccountName || summary.records[0]?.bankAccountName || 'Not Assigned'}</span>
            </div>
            <div>
              <span className="text-slate-400 block font-semibold">Payment Ref:</span>
              <span className="font-mono text-slate-800">{propPaymentReference || summary.records[0]?.paymentReference || 'None'}</span>
            </div>
            <div>
              <span className="text-slate-400 block font-semibold">Audit Event ID:</span>
              <span className="font-mono text-slate-800 truncate block">{accountingEventId || summary.records[0]?.settlementId || 'N/A'}</span>
            </div>
          </div>
        )}

        {/* Reversal / Correction Link for Posted Records */}
        {linkedUnifiedTx && !linkedUnifiedTx.isReversed && (
          <div className="flex items-center justify-between pt-2 border-t text-[11px]">
            <span className="text-slate-500">
              Need correction? Use audit reversal to preserve historical integrity.
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsReversalOpen(true)}
              className="h-6 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50"
            >
              <RotateCcw className="h-3 w-3 mr-1" /> Reverse Entry
            </Button>
          </div>
        )}
      </CardContent>

      {/* ── DIALOG 1: VERIFY PAYMENT MODAL ───────────────────────── */}
      <Dialog open={isVerifyOpen} onOpenChange={setIsVerifyOpen}>
        <DialogContent className="max-w-lg rounded-2xl p-6">
          <DialogHeader className="pb-3 border-b">
            <DialogTitle className="text-lg font-black text-slate-900 flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
              Verified Payment Settlement
            </DialogTitle>
            <p className="text-xs text-slate-500">
              Record verified bank/cash payment against authorized obligation #{sourceId}. Money will move into the master bank ledger with confirmed evidence.
            </p>
          </DialogHeader>

          <div className="space-y-4 py-2 text-sm">
            {/* Outstanding Reminder */}
            <div className="p-3 rounded-xl bg-slate-50 border flex items-center justify-between">
              <div>
                <span className="text-xs text-slate-500 block">Total Authorized</span>
                <span className="font-bold text-slate-900">₹{authorizedAmount.toLocaleString('en-IN')}</span>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400" />
              <div className="text-right">
                <span className="text-xs text-amber-700 block font-semibold">Remaining Outstanding</span>
                <span className="font-black text-amber-900">₹{summary.outstanding.toLocaleString('en-IN')}</span>
              </div>
            </div>

            {/* Bank/Cash Account Selector */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">Bank / Liquid Account *</Label>
              <Select value={selectedBankId} onValueChange={setSelectedBankId}>
                <SelectTrigger className="rounded-xl h-10 text-xs">
                  <SelectValue placeholder="Select institutional bank/cash account" />
                </SelectTrigger>
                <SelectContent>
                  {liquidAccounts.map((acc) => (
                    <SelectItem key={acc.id} value={acc.id} className="text-xs">
                      {acc.name} ({acc.code}) • Bal: ₹{(acc.currentBalance || 0).toLocaleString('en-IN')}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Mode & Amount */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Payment Mode *</Label>
                <Select value={paymentMode} onValueChange={(v: any) => setPaymentMode(v)}>
                  <SelectTrigger className="rounded-xl h-10 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="BANK" className="text-xs">Bank Transfer (NEFT/RTGS/IMPS)</SelectItem>
                    <SelectItem value="CHEQUE" className="text-xs">Cheque / Demand Draft</SelectItem>
                    <SelectItem value="CASH" className="text-xs">Institutional Cash</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Amount to Settle (₹) *</Label>
                <Input
                  type="number"
                  value={settledAmountInput}
                  onChange={(e) => setSettledAmountInput(e.target.value)}
                  max={summary.outstanding}
                  min={1}
                  className="rounded-xl h-10 text-xs font-mono font-bold"
                />
              </div>
            </div>

            {/* Evidence Type & Payment Reference */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Evidence Type *</Label>
                <Select value={evidenceType} onValueChange={(v: any) => setEvidenceType(v)}>
                  <SelectTrigger className="rounded-xl h-10 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="utr_confirmed" className="text-xs">UTR Confirmed Transfer</SelectItem>
                    <SelectItem value="bank_statement" className="text-xs">Verified Bank Statement</SelectItem>
                    <SelectItem value="cheque_cleared" className="text-xs">Cheque Cleared in Bank</SelectItem>
                    <SelectItem value="cash_custody" className="text-xs">Signed Cash Custody Voucher</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Reference / UTR / Cheque No *</Label>
                <Input
                  value={enteredPaymentRef}
                  onChange={(e) => setEnteredPaymentRef(e.target.value)}
                  placeholder="e.g. UTR109288301"
                  className="rounded-xl h-10 text-xs font-mono"
                />
              </div>
            </div>

            {/* Date & Evidence Reference */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Settlement Date *</Label>
                <Input
                  type="date"
                  value={settlementDate}
                  onChange={(e) => setSettlementDate(e.target.value)}
                  className="rounded-xl h-10 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Statement Line / Notes</Label>
                <Input
                  value={evidenceNotes}
                  onChange={(e) => setEvidenceNotes(e.target.value)}
                  placeholder="Statement entry or remarks"
                  className="rounded-xl h-10 text-xs"
                />
              </div>
            </div>
          </div>

          <DialogFooter className="pt-3 border-t">
            <Button variant="outline" onClick={() => setIsVerifyOpen(false)} className="rounded-xl text-xs">
              Cancel
            </Button>
            <Button
              onClick={handleVerifySettlement}
              disabled={isSubmitting}
              className="rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white"
            >
              {isSubmitting ? 'Recording Settlement...' : 'Confirm & Post Settlement'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── DIALOG 2: VIEW JOURNAL VOUCHER MODAL ────────────────── */}
      <Dialog open={isJournalOpen} onOpenChange={setIsJournalOpen}>
        <DialogContent className="max-w-xl rounded-2xl p-6">
          <DialogHeader className="pb-3 border-b">
            <DialogTitle className="text-lg font-black text-slate-900 flex items-center gap-2">
              <FileText className="h-5 w-5 text-indigo-600" />
              Double-Entry Journal Voucher
            </DialogTitle>
            <p className="text-xs text-slate-500">
              Balanced accounting entry associated with #{sourceId}.
            </p>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {linkedJVs.length === 0 && !linkedUnifiedTx ? (
              <Alert className="rounded-xl bg-slate-50 border-slate-200">
                <AlertDescription className="text-xs text-slate-600">
                  No posted journal voucher found yet. Use <strong>Verify Payment</strong> to post the double-entry settlement.
                </AlertDescription>
              </Alert>
            ) : (
              (linkedJVs.length > 0 ? linkedJVs : [linkedUnifiedTx]).map((item: any, idx) => (
                <div key={idx} className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-bold text-slate-800">
                      Voucher #{item.voucherNumber || item.transactionId}
                    </span>
                    <Badge variant="outline" className="text-emerald-700 bg-emerald-50 text-[10px]">
                      {item.status || 'Posted'}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-600 italic">{item.narration}</p>

                  {item.entries && Array.isArray(item.entries) ? (
                    <Table className="text-xs">
                      <TableHeader>
                        <TableRow>
                          <TableHead>Account Head</TableHead>
                          <TableHead className="text-right">Debit (₹)</TableHead>
                          <TableHead className="text-right">Credit (₹)</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {item.entries.map((e: any, eIdx: number) => (
                          <TableRow key={eIdx}>
                            <TableCell className="font-medium text-slate-800">
                              {e.accountName || e.accountId}
                            </TableCell>
                            <TableCell className="text-right font-mono">
                              {e.debit > 0 ? e.debit.toLocaleString('en-IN') : '-'}
                            </TableCell>
                            <TableCell className="text-right font-mono">
                              {e.credit > 0 ? e.credit.toLocaleString('en-IN') : '-'}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t">
                      <div>
                        <span className="text-slate-400 block font-semibold">Debit:</span>
                        <span className="font-bold text-slate-800">{item.debitAccountName || item.debitAccountId} (₹{item.debitAmount?.toLocaleString('en-IN')})</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block font-semibold">Credit:</span>
                        <span className="font-bold text-slate-800">{item.creditAccountName || item.creditAccountId} (₹{item.creditAmount?.toLocaleString('en-IN')})</span>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <DialogFooter className="pt-3 border-t">
            <Button variant="outline" onClick={() => setIsJournalOpen(false)} className="rounded-xl text-xs">
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── DIALOG 3: PAYMENT HISTORY MODAL ─────────────────────── */}
      <Dialog open={isHistoryOpen} onOpenChange={setIsHistoryOpen}>
        <DialogContent className="max-w-2xl rounded-2xl p-6">
          <DialogHeader className="pb-3 border-b">
            <DialogTitle className="text-lg font-black text-slate-900 flex items-center gap-2">
              <History className="h-5 w-5 text-blue-600" />
              Settlement &amp; Payment History
            </DialogTitle>
            <p className="text-xs text-slate-500">
              Audit log of all verified settlement installments and refunds for #{sourceId}.
            </p>
          </DialogHeader>

          <div className="space-y-3 py-2 max-h-[400px] overflow-y-auto">
            {summary.records.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-400">
                No bank movements have been recorded yet for this obligation.
              </div>
            ) : (
              <Table className="text-xs">
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Reference</TableHead>
                    <TableHead>Evidence</TableHead>
                    <TableHead>Bank Account</TableHead>
                    <TableHead className="text-right">Amount (₹)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {summary.records.map((r, idx) => (
                    <TableRow key={idx}>
                      <TableCell className="font-mono">{r.transactionDate}</TableCell>
                      <TableCell className="font-mono font-bold text-slate-800">{r.paymentReference}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[10px] font-mono">
                          {r.evidenceType}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-slate-600">{r.bankAccountName}</TableCell>
                      <TableCell className={`text-right font-mono font-bold ${r.isRefundOrReturn ? 'text-amber-600' : 'text-emerald-700'}`}>
                        {r.isRefundOrReturn ? `-₹${r.settledAmount.toLocaleString('en-IN')}` : `₹${r.settledAmount.toLocaleString('en-IN')}`}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>

          <DialogFooter className="pt-3 border-t">
            <Button variant="outline" onClick={() => setIsHistoryOpen(false)} className="rounded-xl text-xs">
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── DIALOG 4: AUDIT REVERSAL / CORRECTION MODAL ──────────── */}
      <Dialog open={isReversalOpen} onOpenChange={setIsReversalOpen}>
        <DialogContent className="max-w-md rounded-2xl p-6">
          <DialogHeader className="pb-3 border-b">
            <DialogTitle className="text-lg font-black text-rose-700 flex items-center gap-2">
              <RotateCcw className="h-5 w-5 text-rose-600" />
              Reverse Transaction #{linkedUnifiedTx?.transactionId}
            </DialogTitle>
            <p className="text-xs text-slate-500">
              Institutional double-entry compliance: Original transactions are NEVER deleted. An explicit offsetting reversal entry will be posted.
            </p>
          </DialogHeader>

          <div className="space-y-3 py-2 text-sm">
            <Alert className="rounded-xl bg-amber-50 border-amber-200">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              <AlertDescription className="text-xs text-amber-800">
                This will debit/credit back the original accounts, restoring liability and bank balances.
              </AlertDescription>
            </Alert>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">Audit Reversal Reason * (min 5 chars)</Label>
              <Input
                value={reversalReason}
                onChange={(e) => setReversalReason(e.target.value)}
                placeholder="e.g. Bank statement UTR mismatch or duplicate entry"
                className="rounded-xl h-10 text-xs"
              />
            </div>
          </div>

          <DialogFooter className="pt-3 border-t">
            <Button variant="outline" onClick={() => setIsReversalOpen(false)} className="rounded-xl text-xs">
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleReverseTransaction}
              disabled={isReversing || reversalReason.trim().length < 5}
              className="rounded-xl text-xs font-bold"
            >
              {isReversing ? 'Reversing...' : 'Confirm Audit Reversal'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
