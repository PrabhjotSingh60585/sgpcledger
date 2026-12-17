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
  ArrowRight,
  ShieldCheck,
  AlertTriangle,
  Clock,
  Layers,
  User,
  CheckCircle2,
  FileText,
  DollarSign,
  TrendingUp,
} from 'lucide-react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import {
  getManagementBankAccountsWithLiveBalances,
  getAdvanceLedgersWithLiveBalances,
  recordAdvanceDisbursement,
  ManagementBankAccountLive,
  AdvanceLedgerLive,
} from '@/lib/tally-advance-service';
import { getMasterExpenseLedgers } from '@/lib/financial-master-service';
import { AccountHead } from '@/lib/types';
import { format } from 'date-fns';
import { safeFormat } from '@/lib/date-utils';
import { validateGrantAdvanceCeiling } from '@/lib/grant-financial-engine';

interface RecordAdvanceDisbursementDialogProps {
  onDisbursementComplete?: () => void;
  triggerButton?: React.ReactNode;
  trigger?: React.ReactNode;
}

export function RecordAdvanceDisbursementDialog({
  onDisbursementComplete,
  triggerButton,
  trigger,
}: RecordAdvanceDisbursementDialogProps) {
  const { currentUser, currentUserProfile, currentBranchId, safeNonAdminUsers, parties, advances } = useData();
  const { toast } = useToast();

  const [open, setOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  // Live Accounts State
  const [bankAccounts, setBankAccounts] = React.useState<ManagementBankAccountLive[]>([]);
  const [advanceLedgers, setAdvanceLedgers] = React.useState<AdvanceLedgerLive[]>([]);
  const [expenseLedgers, setExpenseLedgers] = React.useState<AccountHead[]>([]);

  // Form State
  const [selectedBankId, setSelectedBankId] = React.useState<string>('');
  const [selectedAdvanceLedgerId, setSelectedAdvanceLedgerId] = React.useState<string>('');
  const [selectedExpenseLedgerId, setSelectedExpenseLedgerId] = React.useState<string>('');
  const [selectedRecipientId, setSelectedRecipientId] = React.useState<string>('');
  const [recipientName, setRecipientName] = React.useState<string>('');
  const [amount, setAmount] = React.useState<string>('');
  const [disbursementDate, setDisbursementDate] = React.useState<string>(format(new Date(), 'yyyy-MM-dd'));
  const [purpose, setPurpose] = React.useState<string>('');
  const [supportingDoc, setSupportingDoc] = React.useState<string>('');

  // Load live accounts from Tally & Master service
  const refreshAccounts = React.useCallback(() => {
    const liveBanks = getManagementBankAccountsWithLiveBalances(currentBranchId || undefined);
    const liveAdvances = getAdvanceLedgersWithLiveBalances(currentBranchId || undefined);
    const expLedgers = getMasterExpenseLedgers(currentBranchId || undefined);

    setBankAccounts(liveBanks);
    setAdvanceLedgers(liveAdvances);
    setExpenseLedgers(expLedgers);

    if (liveBanks.length > 0 && !selectedBankId) {
      setSelectedBankId(liveBanks[0].account.id);
    }
    if (liveAdvances.length > 0 && !selectedAdvanceLedgerId) {
      setSelectedAdvanceLedgerId(liveAdvances[0].account.id);
    }
  }, [currentBranchId, selectedBankId, selectedAdvanceLedgerId]);

  React.useEffect(() => {
    if (open) {
      refreshAccounts();
    }
  }, [open, refreshAccounts]);

  // Selected Bank Object & Live Metrics
  const activeBank = React.useMemo(() => {
    return bankAccounts.find((b) => b.account.id === selectedBankId);
  }, [bankAccounts, selectedBankId]);

  // Selected Advance Ledger Object & Live Metrics
  const activeAdvanceLedger = React.useMemo(() => {
    return advanceLedgers.find((a) => a.account.id === selectedAdvanceLedgerId);
  }, [advanceLedgers, selectedAdvanceLedgerId]);

  // Selected Expense Ledger
  const activeExpenseLedger = React.useMemo(() => {
    return expenseLedgers.find((e) => e.id === selectedExpenseLedgerId);
  }, [expenseLedgers, selectedExpenseLedgerId]);

  // Recipient options list
  const recipientOptions = React.useMemo(() => {
    const staffList = (safeNonAdminUsers || []).map((u) => ({
      id: String(u.uid || (u as any).id || ''),
      name: u.displayName || u.name || u.email || 'Staff Member',
      role: u.role || 'Staff',
      type: 'Staff Employee',
    }));

    const partyList = (parties || [])
      .filter((p) => p.type !== 'Budget Head')
      .map((p) => ({
        id: p.id,
        name: p.name,
        role: p.type || 'Party',
        type: 'External Party / Vendor',
      }));

    return [...staffList, ...partyList];
  }, [safeNonAdminUsers, parties]);

  const numAmount = parseFloat(amount) || 0;
  const isInsufficientBankBalance = activeBank ? numAmount > activeBank.reconciledAvailableBalance : false;

  // Check if selected recipient is a Grant
  const selectedGrantRecipient = React.useMemo(() => {
    return (parties || []).find((p) => p.id === selectedRecipientId && p.type === 'Grant');
  }, [parties, selectedRecipientId]);

  const grantCeilingInfo = React.useMemo(() => {
    if (!selectedGrantRecipient) return null;
    const sanctioned = Number(selectedGrantRecipient.sanctionedAmount ?? selectedGrantRecipient.preapprovedAmount ?? 0);
    const grantAdvances = (advances || []).filter(a =>
      !['Draft', 'Rejected'].includes(a.status) &&
      ((a as any).grantId === selectedGrantRecipient.id || a.budgetHeadId === selectedGrantRecipient.id || a.partyId === selectedGrantRecipient.id)
    );
    const received = grantAdvances.reduce((sum, a) => sum + (Number(a.approvedAmount ?? a.amount) || 0), 0);
    const headroom = Math.max(0, sanctioned - received);
    return { sanctioned, received, headroom };
  }, [selectedGrantRecipient, advances]);

  const isOverGrantHeadroom = grantCeilingInfo ? numAmount > grantCeilingInfo.headroom : false;


  const handleRecipientSelect = (id: string) => {
    setSelectedRecipientId(id);
    const found = recipientOptions.find((r) => r.id === id);
    if (found) {
      setRecipientName(found.name);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBankId || !selectedAdvanceLedgerId || !recipientName.trim() || numAmount <= 0) {
      toast({
        variant: 'destructive',
        title: 'Validation Failed',
        description: 'Please select a management bank, advance ledger, recipient, and valid disbursement amount.',
      });
      return;
    }

    
    if (selectedGrantRecipient) {
      const ceilingCheck = validateGrantAdvanceCeiling(selectedGrantRecipient, advances || [], numAmount);
      if (!ceilingCheck.valid) {
        toast({
          variant: 'destructive',
          title: 'Grant Ceiling Violation',
          description: ceilingCheck.error || 'Advance cannot exceed actual sanctioned grant amount.',
        });
        return;
      }
    }

    if (isInsufficientBankBalance) {
      toast({
        variant: 'destructive',
        title: 'Insufficient Funds',
        description: `Requested amount exceeds available balance in ${activeBank?.account.name}.`,
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await recordAdvanceDisbursement({
        managementAccountId: selectedBankId,
        advanceLedgerId: selectedAdvanceLedgerId,
        expenseLedgerId: selectedExpenseLedgerId || undefined,
        recipientId: selectedRecipientId || 'recipient-direct',
        recipientName: recipientName.trim(),
        amount: numAmount,
        date: disbursementDate,
        purpose: purpose.trim() || 'Official Advance Disbursement',
        supportingDocumentUrl: supportingDoc.trim() || undefined,
        branchId: currentBranchId || 'main-campus',
        user: {
          id: currentUser?.uid || 'user',
          name: currentUserProfile?.name || currentUser?.displayName || 'Authorized Accountant',
          role: currentUserProfile?.role,
        },
      });

      if (result.success) {
        toast({
          title: 'Advance Disbursed Successfully 🟢',
          description: result.message,
        });
        setOpen(false);
        // Reset form
        setAmount('');
        setPurpose('');
        setSupportingDoc('');
        onDisbursementComplete?.();
      } else {
        toast({
          variant: 'destructive',
          title: 'Disbursement Rejected',
          description: result.message,
        });
      }
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'System Error',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not record advance disbursement.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || triggerButton || (
          <Button className="h-10 px-5 rounded-xl font-black text-xs uppercase tracking-wider bg-orange-600 hover:bg-orange-500 text-white shadow-md flex items-center gap-2">
            <HandCoins className="h-4 w-4" />
            <span>New Advance / Record Disbursement</span>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl p-6 border-slate-200">
        <DialogHeader className="pb-3 border-b">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-2xl bg-orange-100 text-orange-700">
              <HandCoins className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-black uppercase tracking-tight text-slate-900">
                New Advance Disbursement
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500 font-medium">
                Live direct account selection with authoritative Tally balances and double-entry posting.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6 pt-2">
          {/* 1. MANAGEMENT BANK ACCOUNT SELECTION */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 text-blue-600" />
                1. Select Management Bank Account (Funding Source)
              </Label>
              {activeBank?.lastSyncedAt && (
                <span className="text-[10px] font-mono text-slate-500 flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  Synced: {safeFormat(activeBank.lastSyncedAt, 'dd MMM yyyy HH:mm', '—')}
                </span>
              )}
            </div>

            <Select value={selectedBankId} onValueChange={setSelectedBankId}>
              <SelectTrigger className="h-11 rounded-2xl font-bold text-xs bg-slate-50/70 border-slate-300">
                <SelectValue placeholder="Select Management Bank Account..." />
              </SelectTrigger>
              <SelectContent>
                {bankAccounts.map((b) => (
                  <SelectItem key={b.account.id} value={b.account.id}>
                    <div className="flex items-center justify-between gap-4 w-full">
                      <span className="font-bold text-slate-900">{b.account.name}</span>
                      <span className="font-mono text-emerald-700 font-black">
                        ₹{b.reconciledAvailableBalance.toLocaleString('en-IN')} Available
                      </span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Selected Management Account Live Banner */}
            {activeBank && (
              <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white shadow-md">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-blue-200">
                      Selected Management Bank Account
                    </span>
                    <h4 className="font-black text-sm tracking-wide mt-0.5">{activeBank.account.name}</h4>
                    <p className="text-[10px] text-blue-200 font-mono mt-0.5">
                      Mapped Tally Ledger: {activeBank.tallyLedgerName}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-[10px] uppercase font-bold text-emerald-300 tracking-wider">
                      Available Bank Balance
                    </span>
                    <p className="text-2xl font-black font-mono text-emerald-400">
                      ₹{activeBank.reconciledAvailableBalance.toLocaleString('en-IN')}
                    </p>
                    <p className="text-[9px] text-slate-300 font-mono">
                      Opening: ₹{activeBank.openingBalance.toLocaleString('en-IN')} • Tally Closing: ₹
                      {activeBank.tallyClosingBalance.toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 2. ADVANCE LEDGER & SETTLEMENT EXPENSE MAPPING */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Advance Control Ledger */}
            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-orange-600" />
                2. Select Advance Ledger (Dr.)
              </Label>
              <Select value={selectedAdvanceLedgerId} onValueChange={setSelectedAdvanceLedgerId}>
                <SelectTrigger className="h-10 rounded-xl font-bold text-xs bg-slate-50 border-slate-300">
                  <SelectValue placeholder="Select Advance Control Ledger..." />
                </SelectTrigger>
                <SelectContent>
                  {advanceLedgers.map((a) => (
                    <SelectItem key={a.account.id} value={a.account.id}>
                      <div className="flex items-center justify-between gap-2">
                        <span>{a.account.name}</span>
                        <span className="text-[10px] font-mono text-slate-500">
                          (₹{a.reconciledOutstanding.toLocaleString('en-IN')})
                        </span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {activeAdvanceLedger && (
                <p className="text-[10px] text-slate-500 font-mono pl-1">
                  Current Outstanding: ₹{activeAdvanceLedger.reconciledOutstanding.toLocaleString('en-IN')}
                </p>
              )}
            </div>

            {/* Expense Ledger for Eventual Settlement */}
            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 text-indigo-600" />
                Settlement Expense Mapping (Future Dr.)
              </Label>
              <Select value={selectedExpenseLedgerId} onValueChange={setSelectedExpenseLedgerId}>
                <SelectTrigger className="h-10 rounded-xl font-bold text-xs bg-slate-50 border-slate-300">
                  <SelectValue placeholder="Select Expense Ledger for Settlement..." />
                </SelectTrigger>
                <SelectContent>
                  {expenseLedgers.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[9px] text-slate-500 pl-1 leading-tight">
                Not debited today; mapped for eventual settlement against bills.
              </p>
            </div>
          </div>

          {/* 3. RECIPIENT SELECTION */}
          <div className="space-y-2">
            <Label className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
              <User className="h-3.5 w-3.5 text-blue-600" />
              3. Select Recipient (Employee / Authorized Official)
            </Label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select value={selectedRecipientId} onValueChange={handleRecipientSelect}>
                <SelectTrigger className="h-10 rounded-xl font-bold text-xs bg-slate-50 border-slate-300">
                  <SelectValue placeholder="Choose from staff directory..." />
                </SelectTrigger>
                <SelectContent className="max-h-56">
                  {recipientOptions.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      <span className="font-bold">{r.name}</span>{' '}
                      <span className="text-[10px] text-muted-foreground">({r.type})</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Input
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="Or enter recipient name directly..."
                className="h-10 rounded-xl font-bold text-xs bg-slate-50 border-slate-300"
              />
            </div>

          {selectedGrantRecipient && grantCeilingInfo && (
            <div className="rounded-2xl border p-3.5 bg-blue-50/80 border-blue-200 text-xs space-y-1.5">
              <div className="flex items-center justify-between font-black text-blue-900">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-blue-600" />
                  Grant Ceiling Safeguard: {selectedGrantRecipient.name}
                </span>
                <Badge variant={grantCeilingInfo.headroom > 0 ? 'secondary' : 'destructive'} className="font-mono text-[10px]">
                  Headroom: ₹{grantCeilingInfo.headroom.toLocaleString('en-IN')}
                </Badge>
              </div>
              <p className="text-[11px] text-blue-800">
                Sanctioned Ceiling: ₹{grantCeilingInfo.sanctioned.toLocaleString('en-IN')} • Advances to date: ₹{grantCeilingInfo.received.toLocaleString('en-IN')}
              </p>
              {isOverGrantHeadroom && (
                <div className="flex items-center gap-1.5 text-rose-700 font-bold text-[11px] pt-1">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>Cannot disburse ₹{numAmount.toLocaleString('en-IN')}: exceeds remaining grant headroom of ₹{grantCeilingInfo.headroom.toLocaleString('en-IN')}.</span>
                </div>
              )}
            </div>
          )}
          </div>

          {/* 4. FINANCIAL DETAILS: AMOUNT, DATE, PURPOSE */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase tracking-wider text-slate-700">
                Disbursement Amount (₹) *
              </Label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 font-bold text-slate-500 text-sm">₹</span>
                <Input
                  type="number"
                  step="0.01"
                  min="1"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className={`h-10 pl-7 rounded-xl font-mono font-black text-sm bg-slate-50 border-slate-300 ${
                    isInsufficientBankBalance ? 'border-rose-500 focus-visible:ring-rose-500' : ''
                  }`}
                  required
                />
              </div>
              {isInsufficientBankBalance && (
                <p className="text-[10px] font-bold text-rose-600 flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3" /> Exceeds available balance!
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase tracking-wider text-slate-700">
                Disbursement Date *
              </Label>
              <Input
                type="date"
                value={disbursementDate}
                onChange={(e) => setDisbursementDate(e.target.value)}
                className="h-10 rounded-xl font-bold text-xs bg-slate-50 border-slate-300"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase tracking-wider text-slate-700">
                Supporting Bill / Sanction Ref
              </Label>
              <Input
                value={supportingDoc}
                onChange={(e) => setSupportingDoc(e.target.value)}
                placeholder="Sanction order #..."
                className="h-10 rounded-xl font-bold text-xs bg-slate-50 border-slate-300"
              />
            </div>
          </div>

          {/* Purpose / Narration */}
          <div className="space-y-1.5">
            <Label className="text-xs font-black uppercase tracking-wider text-slate-700">
              Advance Purpose / Narration *
            </Label>
            <Textarea
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="State the official purpose for this advance (e.g. Gurdwara event provisions, official tour, maintenance supplies)..."
              rows={2}
              className="rounded-xl text-xs font-medium bg-slate-50 border-slate-300 resize-none"
              required
            />
          </div>

          {/* 5. SIDE-BY-SIDE SAFEGUARD: MANAGEMENT ACCOUNT VS ADVANCE OUTSTANDING */}
          <div className="p-4 rounded-2xl bg-slate-100/80 border border-slate-200 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-slate-800">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>Financial Pre-Flight Safeguard (Side-by-Side Verification)</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Left: Funding Bank */}
              <div className="p-3 rounded-xl bg-white border border-slate-200/80 space-y-1">
                <span className="text-[10px] font-black uppercase text-slate-500">
                  Funding Management Bank Balance
                </span>
                <p className="text-base font-black text-slate-900 truncate">
                  {activeBank?.account.name || 'No Bank Selected'}
                </p>
                <div className="flex items-baseline justify-between pt-1">
                  <span className="text-xs text-slate-500 font-mono">Available:</span>
                  <span className="text-sm font-black font-mono text-emerald-700">
                    ₹{activeBank?.reconciledAvailableBalance.toLocaleString('en-IN') || '0'}
                  </span>
                </div>
                <div className="flex items-baseline justify-between text-[11px] pt-0.5 border-t border-slate-100">
                  <span className="text-slate-500 font-mono">After Disbursement:</span>
                  <span
                    className={`font-mono font-bold ${
                      isInsufficientBankBalance ? 'text-rose-600' : 'text-slate-800'
                    }`}
                  >
                    ₹
                    {Math.max(
                      0,
                      (activeBank?.reconciledAvailableBalance || 0) - numAmount
                    ).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              {/* Right: Advance Ledger */}
              <div className="p-3 rounded-xl bg-white border border-slate-200/80 space-y-1">
                <span className="text-[10px] font-black uppercase text-slate-500">
                  Target Advance Control Ledger
                </span>
                <p className="text-base font-black text-slate-900 truncate">
                  {activeAdvanceLedger?.account.name || 'No Advance Ledger Selected'}
                </p>
                <div className="flex items-baseline justify-between pt-1">
                  <span className="text-xs text-slate-500 font-mono">Current Outstanding:</span>
                  <span className="text-sm font-black font-mono text-orange-700">
                    ₹{activeAdvanceLedger?.reconciledOutstanding.toLocaleString('en-IN') || '0'}
                  </span>
                </div>
                <div className="flex items-baseline justify-between text-[11px] pt-0.5 border-t border-slate-100">
                  <span className="text-slate-500 font-mono">New Outstanding:</span>
                  <span className="font-mono font-bold text-orange-800">
                    ₹
                    {(
                      (activeAdvanceLedger?.reconciledOutstanding || 0) + numAmount
                    ).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>

            {/* Double-entry posting preview */}
            <div className="text-[11px] font-mono text-slate-600 bg-white/70 p-2.5 rounded-lg border border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>Debit:</strong> {activeAdvanceLedger?.account.name || 'Staff Advance'} (₹
                {numAmount.toLocaleString('en-IN')})
              </span>
              <span>
                <strong>Credit:</strong> {activeBank?.account.name || 'Management Bank'} (₹
                {numAmount.toLocaleString('en-IN')})
              </span>
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              className="rounded-xl font-bold text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || isInsufficientBankBalance || numAmount <= 0}
              className="h-11 px-7 rounded-xl font-black text-xs uppercase tracking-wider bg-orange-600 hover:bg-orange-500 text-white shadow-md disabled:opacity-50"
            >
              {isSubmitting ? 'Posting Double-Entry...' : `Confirm & Disburse ₹${numAmount.toLocaleString('en-IN')}`}
              <ArrowRight className="h-4 w-4 ml-2" />
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
