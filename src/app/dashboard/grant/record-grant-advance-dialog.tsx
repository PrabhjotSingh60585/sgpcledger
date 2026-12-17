'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  HandCoins,
  Building2,
  Wallet,
  ShieldCheck,
  AlertTriangle,
  Clock,
  CheckCircle2,
  TrendingUp,
  FileText,
  AlertCircle,
} from 'lucide-react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import {
  getManagementBankAccountsWithLiveBalances,
  ManagementBankAccountLive,
} from '@/lib/tally-advance-service';
import { recordUnifiedTransaction } from '@/lib/financial-master-service';
import { validateGrantAdvanceCeiling } from '@/lib/grant-financial-engine';
import { canRoleVerifyBankReceipt } from '@/lib/grant-management-service';
import { Party, Advance } from '@/lib/types';
import { format } from 'date-fns';
import { inrPaiseFormatter as money } from '@/lib/indian-number-formatters';


interface RecordGrantAdvanceDialogProps {
  grants: Party[];
  advances: Advance[];
  defaultGrantId?: string;
  initialAmount?: number;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onAdvanceRecorded?: () => void;
  trigger?: React.ReactNode;
}

export function RecordGrantAdvanceDialog({
  grants,
  advances,
  defaultGrantId,
  initialAmount,
  open: controlledOpen,
  onOpenChange,
  onAdvanceRecorded,
  trigger,
}: RecordGrantAdvanceDialogProps) {
  const { currentUser, currentUserProfile, currentBranchId, addAdvance, updateParty } = useData();
  const { toast } = useToast();

  const [internalOpen, setInternalOpen] = React.useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = (nextOpen: boolean) => {
    if (controlledOpen === undefined) setInternalOpen(nextOpen);
    onOpenChange?.(nextOpen);
  };
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  // Form State
  const [selectedGrantId, setSelectedGrantId] = React.useState<string>(defaultGrantId || '');
  const [selectedBankId, setSelectedBankId] = React.useState<string>('');
  const [amount, setAmount] = React.useState<string>('');
  const [disbursementDate, setDisbursementDate] = React.useState<string>(format(new Date(), 'yyyy-MM-dd'));
  const [referenceNumber, setReferenceNumber] = React.useState<string>('');
  const [utrNumber, setUtrNumber] = React.useState<string>('');
  const [bankEvidenceType, setBankEvidenceType] = React.useState<string>('Bank Statement');
  const [bankEvidenceRef, setBankEvidenceRef] = React.useState<string>('');
  const [recognitionType, setRecognitionType] = React.useState<'Advance Liability' | 'Recognised Income'>('Advance Liability');
  const [verifyBankImmediately, setVerifyBankImmediately] = React.useState<boolean>(false);
  const [purpose, setPurpose] = React.useState<string>('');
  const [remarks, setRemarks] = React.useState<string>('');

  const canVerifyReceipt = canRoleVerifyBankReceipt(currentUserProfile?.role);

  // Live Bank Accounts
  const [bankAccounts, setBankAccounts] = React.useState<ManagementBankAccountLive[]>([]);

  // Filter valid grants
  const activeGrants = React.useMemo(() => {
    return (grants || []).filter(g => g.type === 'Grant' && g.isActive !== false);
  }, [grants]);

  const selectedGrant = React.useMemo(() => {
    // A newly created grant may not yet be present in the Firestore listener.
    // Never silently switch its receipt to a different grant.
    return selectedGrantId ? activeGrants.find(g => g.id === selectedGrantId) : activeGrants[0];
  }, [activeGrants, selectedGrantId]);

  React.useEffect(() => {
    if (open && defaultGrantId) setSelectedGrantId(defaultGrantId);
  }, [open, defaultGrantId]);

  React.useEffect(() => {
    if (open && initialAmount !== undefined && Number.isFinite(initialAmount)) {
      setAmount(String(initialAmount));
    }
  }, [open, initialAmount]);

  // Load Bank Accounts & Default Voucher Ref
  React.useEffect(() => {
    if (open) {
      const liveBanks = getManagementBankAccountsWithLiveBalances(currentBranchId || undefined);
      setBankAccounts(liveBanks);
      if (liveBanks.length > 0 && !selectedBankId) {
        setSelectedBankId(liveBanks[0].account.id);
      }
      if (!selectedGrantId && activeGrants.length > 0) {
        setSelectedGrantId(activeGrants[0].id);
      }
      if (!referenceNumber) {
        setReferenceNumber(`GRNT-ADV-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`);
      }
    }
  }, [open, currentBranchId, activeGrants, selectedGrantId, selectedBankId, referenceNumber]);

  // Ceiling calculations for selected grant
  const ceilingData = React.useMemo(() => {
    if (!selectedGrant) {
      return {
        sanctionedAmount: 0,
        existingAdvancesTotal: 0,
        availableHeadroom: 0,
        percentReceived: 0,
      };
    }

    const sanctioned = Number(selectedGrant.sanctionedAmount ?? selectedGrant.preapprovedAmount ?? 0);
    const grantAdvances = (advances || []).filter(a =>
      !['Draft', 'Rejected'].includes(a.status) &&
      ((a as any).grantId === selectedGrant.id ||
        a.budgetHeadId === selectedGrant.id ||
        a.partyId === selectedGrant.id ||
        (a.isGrantAdvance && (a.budget === selectedGrant.name || a.description?.toLowerCase().includes(selectedGrant.name.toLowerCase()))))
    );

    const existingAdvancesTotal = grantAdvances.reduce(
      (sum, a) => sum + (Number(a.approvedAmount ?? a.amount) || 0),
      0
    );
    const availableHeadroom = Math.max(0, sanctioned - existingAdvancesTotal);
    const percentReceived = sanctioned > 0 ? Math.min(100, Math.round((existingAdvancesTotal / sanctioned) * 100)) : 0;

    return {
      sanctionedAmount: sanctioned,
      existingAdvancesTotal,
      availableHeadroom,
      percentReceived,
    };
  }, [selectedGrant, advances]);

  const numAmount = parseFloat(amount) || 0;
  const isOverCeiling = numAmount > ceilingData.availableHeadroom;
  const isCeilingZero = ceilingData.sanctionedAmount <= 0;

  const activeBank = React.useMemo(() => {
    return bankAccounts.find(b => b.account.id === selectedBankId);
  }, [bankAccounts, selectedBankId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedGrant) {
      toast({
        variant: 'destructive',
        title: 'Validation Error',
        description: 'Please select an authorized grant.',
      });
      return;
    }

    if (!activeBank) {
      toast({
        variant: 'destructive',
        title: 'Bank Account Required',
        description: 'Select a verified management bank account to record the grant receipt.',
      });
      return;
    }

    if (numAmount <= 0) {
      toast({
        variant: 'destructive',
        title: 'Validation Error',
        description: 'Advance amount must be greater than zero.',
      });
      return;
    }

    // Enforce Institutional Ceiling Invariant
    const validation = validateGrantAdvanceCeiling(selectedGrant, advances || [], numAmount);
    if (!validation.valid) {
      toast({
        variant: 'destructive',
        title: 'Over-Advance Prevented',
        description: validation.error || 'Requested advance exceeds actual sanctioned grant amount.',
      });
      return;
    }

    if (verifyBankImmediately && !canVerifyReceipt) {
      toast({
        variant: 'destructive',
        title: 'Verification Authority Required',
        description: 'Your role can record a pending grant receipt, but bank verification requires Authorized Accountant / Principal / Auditor / Secretary.',
      });
      return;
    }

    if (verifyBankImmediately && !utrNumber.trim()) {
      toast({
        variant: 'destructive',
        title: 'Bank Evidence Required',
        description: 'Enter the UTR / Bank Credit Reference before marking this receipt Bank-Verified.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const advanceRequestId = referenceNumber.trim() || `GRNT-ADV-${Date.now().toString(36).toUpperCase()}`;
      const advancePurpose = purpose.trim() || `Official Grant Receipt for ${selectedGrant.name}`;
      const permanentBankAccountId = activeBank?.account.id || selectedBankId;
      const bankAccountName = activeBank?.account.name || 'Management Bank Account';
      const existingForGrant = (advances || []).filter(
        a => a.grantId === selectedGrant.id || a.partyId === selectedGrant.id || a.budgetHeadId === selectedGrant.id
      );
      const instalmentNumber = existingForGrant.length + 1;
      const isVerified = verifyBankImmediately && canVerifyReceipt && Boolean(utrNumber.trim());

      // 1. Record Grant Receipt in DataContext / Firestore with permanent bankAccountId & separate verification state
      await addAdvance({
        requestId: advanceRequestId,
        partyId: selectedGrant.id,
        date: disbursementDate,
        purpose: advancePurpose,
        description: `Instalment #${instalmentNumber} (${isVerified ? 'Verified Bank Receipt' : 'Pending Bank Verification'}) against sanctioned grant: ${selectedGrant.name}. Sanction ref: ${selectedGrant.sanctionRef || 'N/A'}. Voucher: ${advanceRequestId}`,
        amount: numAmount,
        approvedAmount: numAmount,
        budget: selectedGrant.name,
        budgetHeadId: selectedGrant.id,
        bankAccountId: permanentBankAccountId,
        bankAccountName,
        isGrantAdvance: true,
        grantId: selectedGrant.id,
        instalmentNumber,
        utrNumber: utrNumber.trim() || undefined,
        bankEvidenceType,
        bankEvidenceRef: bankEvidenceRef.trim() || undefined,
        bankVerificationStatus: isVerified ? 'Verified' : 'Pending Verification',
        bankVerifiedBy: isVerified ? (currentUserProfile?.name || currentUser?.displayName || 'Authorized Verifier') : undefined,
        bankVerifiedAt: isVerified ? new Date().toISOString() : undefined,
        recognitionType,
        userId: currentUser?.uid || 'system_accountant',
        remarks: remarks.trim() || undefined,
        paymentMode: 'Bank',
        status: isVerified ? 'Approved' : 'Pending',
        adjustedAmount: 0,
      } as any);

      // 2. Only update Grant receivedAmount & post double-entry cash recognition voucher once Bank Verification is confirmed!
      if (isVerified) {
        const currentReceived = Number(selectedGrant.receivedAmount ?? 0);
        const newReceivedTotal = currentReceived + numAmount;
        await updateParty(selectedGrant.id, selectedGrant.userId, {
          receivedAmount: newReceivedTotal,
        });

        if (activeBank) {
          try {
            await recordUnifiedTransaction({
              sourceModule: 'advance_disbursement',
              debitAccountId: activeBank.account.id,
              creditAccountId: selectedGrant.id,
              amount: numAmount,
              transactionDate: disbursementDate,
              referenceNumber: utrNumber.trim() || advanceRequestId,
              narration: `Verified grant instalment #${instalmentNumber} for ${selectedGrant.name} into ${bankAccountName} (UTR: ${utrNumber.trim()})`,
              branchId: currentBranchId || 'main-campus',
              user: currentUserProfile?.name || currentUser?.displayName || 'Authorized Accountant',
              metadata: {
                grantId: selectedGrant.id,
                grantName: selectedGrant.name,
                sanctionRef: selectedGrant.sanctionRef,
                sanctionedAmount: ceilingData.sanctionedAmount,
                advanceRequestId,
                instalmentNumber,
                utrNumber: utrNumber.trim(),
                recognitionType,
              },
            });
          } catch (ledgerErr) {
            console.warn('[Grant Advance Unified Ledger Notice]:', ledgerErr);
          }
        }
      }

      toast({
        title: isVerified ? 'Bank-Verified Grant Receipt Recorded 🟢' : 'Pending Grant Receipt Logged 🟡',
        description: isVerified
          ? `Instalment #${instalmentNumber} (₹${numAmount.toLocaleString('en-IN')}) verified in ${bankAccountName} and recognised.`
          : `Instalment #${instalmentNumber} (₹${numAmount.toLocaleString('en-IN')}) recorded as Pending Bank Verification. Cash balance updates upon bank verification.`,
      });

      setOpen(false);
      setAmount('');
      setPurpose('');
      setRemarks('');
      setUtrNumber('');
      setBankEvidenceRef('');
      setVerifyBankImmediately(false);
      onAdvanceRecorded?.();
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'System Error',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not record grant advance.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {(controlledOpen === undefined || trigger) && (
        <DialogTrigger asChild>
          {trigger || (
            <Button className="h-10 px-4 rounded-xl font-bold text-xs uppercase tracking-wider bg-blue-600 hover:bg-blue-700 text-white shadow-md flex items-center gap-2">
              <HandCoins className="h-4 w-4" />
              <span>Record Grant Advance</span>
            </Button>
          )}
        </DialogTrigger>
      )}

      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl p-6 border-slate-200">
        <DialogHeader className="pb-3 border-b">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-2xl bg-blue-100 text-blue-700">
              <HandCoins className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-black uppercase tracking-tight text-slate-900">
                Record Grant Advance Received
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500 font-medium">
                Receive grant advance with live ceiling enforcement, automatic voucher linkage, and double-entry posting.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5 pt-3">
          {/* 1. GRANT SELECTION */}
          {defaultGrantId && !selectedGrant && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800">
              The newly created grant is loading. Advance confirmation will become available when the grant record is synchronized.
            </div>
          )}
          <div className="space-y-1.5">
            <Label className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5 text-blue-600" />
              1. Select Sanctioned Grant
            </Label>
            <Select value={selectedGrantId} onValueChange={setSelectedGrantId}>
              <SelectTrigger className="h-11 rounded-2xl font-bold text-xs bg-slate-50/70 border-slate-300">
                <SelectValue placeholder="Choose a sanctioned grant..." />
              </SelectTrigger>
              <SelectContent>
                {activeGrants.map(g => (
                  <SelectItem key={g.id} value={g.id}>
                    <div className="flex items-center justify-between gap-4 w-full">
                      <span className="font-bold text-slate-900">{g.name}</span>
                      <span className="font-mono text-xs text-slate-500">
                        Sanctioned: {money.format(Number(g.sanctionedAmount ?? g.preapprovedAmount ?? 0))}
                      </span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* 2. CEILING SAFEGUARD CARD */}
          {selectedGrant && (
            <div className="rounded-2xl border p-4 bg-slate-50/80 dark:bg-slate-900/60 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  <span className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    Grant Ceiling Safeguard
                  </span>
                </div>
                <Badge variant={ceilingData.availableHeadroom > 0 ? 'secondary' : 'destructive'} className="text-[10px] font-bold">
                  {ceilingData.percentReceived}% Received
                </Badge>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                <div className="rounded-xl bg-white dark:bg-slate-800 p-2 border">
                  <span className="text-[10px] text-muted-foreground uppercase font-semibold">Sanctioned Limit</span>
                  <p className="font-mono font-black text-sm text-slate-900 dark:text-slate-100">
                    {money.format(ceilingData.sanctionedAmount)}
                  </p>
                </div>
                <div className="rounded-xl bg-white dark:bg-slate-800 p-2 border">
                  <span className="text-[10px] text-muted-foreground uppercase font-semibold">Advances Received</span>
                  <p className="font-mono font-black text-sm text-blue-700 dark:text-blue-400">
                    {money.format(ceilingData.existingAdvancesTotal)}
                  </p>
                </div>
                <div className="rounded-xl bg-white dark:bg-slate-800 p-2 border">
                  <span className="text-[10px] text-muted-foreground uppercase font-semibold">Remaining Headroom</span>
                  <p className="font-mono font-black text-sm text-emerald-700 dark:text-emerald-400">
                    {money.format(ceilingData.availableHeadroom)}
                  </p>
                </div>
              </div>

              {/* Progress bar */}
              <div className="w-full bg-slate-200 dark:bg-slate-700 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-blue-600 h-full transition-all duration-300"
                  style={{ width: `${Math.min(100, ceilingData.percentReceived)}%` }}
                />
              </div>

              {isOverCeiling && (
                <div className="flex items-center gap-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    <strong>Over-Advance Guard Active:</strong> Advance amount ({money.format(numAmount)}) exceeds the remaining sanctioned grant headroom of {money.format(ceilingData.availableHeadroom)}.
                  </span>
                </div>
              )}

              {isCeilingZero && (
                <div className="flex items-center gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 text-xs font-medium">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>This grant has no sanctioned amount set. Advances cannot be received without an official sanctioned grant ceiling.</span>
                </div>
              )}
            </div>
          )}

          {/* 3. ADVANCE AMOUNT & DATE */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <Wallet className="h-3.5 w-3.5 text-blue-600" />
                2. Advance Amount (₹)
              </Label>
              <Input
                type="number"
                step="any"
                min="1"
                placeholder="0.00"
                value={amount}
                onChange={e => setAmount(e.target.value)}
                className={`h-11 rounded-2xl font-mono text-sm font-black ${isOverCeiling ? 'border-rose-500 focus-visible:ring-rose-500' : ''}`}
                required
              />
              {numAmount > 0 && !isOverCeiling && (
                <p className="text-[11px] text-emerald-600 font-medium">
                  ✓ Valid advance within sanctioned headroom ({money.format(numAmount)})
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-blue-600" />
                3. Receipt / Disbursement Date
              </Label>
              <Input
                type="date"
                value={disbursementDate}
                onChange={e => setDisbursementDate(e.target.value)}
                className="h-11 rounded-2xl font-medium text-xs"
                required
              />
            </div>
          </div>

          {/* 4. BANK ACCOUNT SELECTION */}
          <div className="space-y-1.5">
            <Label className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5 text-indigo-600" />
              4. Management Bank Account (Deposit / Receiving Bank)
            </Label>
            <Select value={selectedBankId} onValueChange={setSelectedBankId}>
              <SelectTrigger className="h-11 rounded-2xl font-bold text-xs bg-slate-50/70 border-slate-300">
                <SelectValue placeholder="Select Management Bank Account..." />
              </SelectTrigger>
              <SelectContent>
                {bankAccounts.map(b => (
                  <SelectItem key={b.account.id} value={b.account.id}>
                    <div className="flex items-center justify-between gap-4 w-full">
                      <span className="font-bold text-slate-900">{b.account.name}</span>
                      <span className="font-mono text-emerald-700 font-bold">
                        {money.format(b.reconciledAvailableBalance)}
                      </span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* 5. VOUCHER REFERENCE, UTR & EVIDENCE */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 text-slate-600" />
                5. Voucher / Transaction Ref
              </Label>
              <Input
                type="text"
                placeholder="GRNT-ADV-..."
                value={referenceNumber}
                onChange={e => setReferenceNumber(e.target.value)}
                className="h-11 rounded-2xl font-mono text-xs font-bold"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <TrendingUp className="h-3.5 w-3.5 text-slate-600" />
                6. Purpose / Budget Head
              </Label>
              <Input
                type="text"
                placeholder="e.g. Lab equipment advance, civil works"
                value={purpose}
                onChange={e => setPurpose(e.target.value)}
                className="h-11 rounded-2xl text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="space-y-1">
              <Label className="text-[11px] font-bold text-slate-700">UTR / Bank Ref No.</Label>
              <Input
                type="text"
                placeholder="e.g. HDFC2604019921"
                value={utrNumber}
                onChange={e => setUtrNumber(e.target.value)}
                className="h-9 rounded-xl font-mono text-xs bg-white"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold text-slate-700">Bank Evidence Source</Label>
              <Select value={bankEvidenceType} onValueChange={setBankEvidenceType}>
                <SelectTrigger className="h-9 rounded-xl text-xs bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Bank Statement">Bank Statement</SelectItem>
                  <SelectItem value="Stamped Receipt">Stamped Receipt</SelectItem>
                  <SelectItem value="Official Bank Email">Official Bank Email</SelectItem>
                  <SelectItem value="Imported Bank Entry">Imported Bank Entry</SelectItem>
                  <SelectItem value="Bank API">Bank API</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-bold text-slate-700">Accounting Treatment</Label>
              <Select value={recognitionType} onValueChange={v => setRecognitionType(v as 'Advance Liability' | 'Recognised Income')}>
                <SelectTrigger className="h-9 rounded-xl text-xs bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Advance Liability">Grant Advance Liability (UC Req.)</SelectItem>
                  <SelectItem value="Recognised Income">Recognised Grant Income</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 border-t border-slate-200">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={verifyBankImmediately}
                  disabled={!canVerifyReceipt}
                  onChange={e => setVerifyBankImmediately(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                />
                <span>Verify against Bank Evidence &amp; Post Cash Voucher now</span>
              </label>
              <Input
                type="text"
                placeholder="Statement line / receipt ref (optional)"
                value={bankEvidenceRef}
                onChange={e => setBankEvidenceRef(e.target.value)}
                className="h-8 sm:w-56 rounded-lg text-[11px] bg-white"
              />
            </div>
          </div>

          {/* REMARKS */}
          <div className="space-y-1.5">
            <Label className="text-xs font-black uppercase tracking-wider text-slate-700">
              Remarks / Sanction Approval Note (Optional)
            </Label>
            <Textarea
              placeholder="Enter sanction reference letter number, committee approval dates, or special conditions..."
              value={remarks}
              onChange={e => setRemarks(e.target.value)}
              className="rounded-2xl text-xs resize-none"
              rows={2}
            />
          </div>

          <DialogFooter className="pt-2 border-t flex items-center justify-between gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              className="rounded-xl text-xs font-bold"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || !selectedGrant || !activeBank || isOverCeiling || isCeilingZero || numAmount <= 0}
              className="rounded-xl text-xs font-black uppercase tracking-wider bg-blue-600 hover:bg-blue-700 text-white shadow-md flex items-center gap-2"
            >
              {isSubmitting ? (
                <span>Recording...</span>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Confirm & Record Grant Advance</span>
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
