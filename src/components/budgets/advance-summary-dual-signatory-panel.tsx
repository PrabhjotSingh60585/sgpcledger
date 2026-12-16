'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  FileText,
  HandCoins,
  Lock,
  PlusCircle,
  Search,
  ShieldCheck,
  User,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import {
  InstitutionalAdvancePayment,
  getInstitutionalAdvancePayments,
  prepareAdvancePayment,
  signAdvancePaymentFirst,
  signAdvancePaymentSecond,
  finalizeAndPostAdvancePayment,
  EVENT_ADVANCE_PAYMENTS_UPDATED,
} from '@/lib/tally-budget-control-service';
import {
  getMasterBankAccounts,
  getMasterAdvanceControlLedgers,
  getMasterExpenseLedgers,
} from '@/lib/financial-master-service';
import { format } from 'date-fns';

const money = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

interface AdvanceSummaryDualSignatoryPanelProps {
  branchId?: string;
}

export function AdvanceSummaryDualSignatoryPanel({ branchId }: AdvanceSummaryDualSignatoryPanelProps) {
  const { toast } = useToast();
  const { currentUser, currentUserProfile, safeNonAdminUsers } = useData();

  const [payments, setPayments] = React.useState<InstitutionalAdvancePayment[]>([]);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('ALL');
  const [inspectingPayment, setInspectingPayment] = React.useState<InstitutionalAdvancePayment | null>(null);

  // New Preparation Dialog State
  const [prepareDialogOpen, setPrepareDialogOpen] = React.useState(false);
  const [summaryTitle, setSummaryTitle] = React.useState('General Institutional Advance');
  const [selectedRecipientId, setSelectedRecipientId] = React.useState('');
  const [recipientName, setRecipientName] = React.useState('');
  const [amount, setAmount] = React.useState('');
  const [selectedFundingBankId, setSelectedFundingBankId] = React.useState('');
  const [selectedAdvanceLedgerId, setSelectedAdvanceLedgerId] = React.useState('');
  const [selectedExpenseLedgerId, setSelectedExpenseLedgerId] = React.useState('');
  const [narration, setNarration] = React.useState('');

  // Available Bank & Ledger Options
  const masterBanks = React.useMemo(() => {
    return getMasterBankAccounts(branchId).filter(b => {
      const lower = b.name.toLowerCase();
      // Exclude FDR and fixed deposit by default
      return !lower.includes('fdr') && !lower.includes('fixed deposit');
    });
  }, [branchId]);

  const advanceLedgers = React.useMemo(() => {
    return getMasterAdvanceControlLedgers(branchId);
  }, [branchId]);

  const expenseLedgers = React.useMemo(() => {
    return getMasterExpenseLedgers(branchId);
  }, [branchId]);

  const loadData = React.useCallback(() => {
    const list = getInstitutionalAdvancePayments(branchId);
    setPayments(list);
  }, [branchId]);

  React.useEffect(() => {
    loadData();

    const handleUpdate = () => loadData();
    window.addEventListener(EVENT_ADVANCE_PAYMENTS_UPDATED, handleUpdate);
    return () => {
      window.removeEventListener(EVENT_ADVANCE_PAYMENTS_UPDATED, handleUpdate);
    };
  }, [loadData]);

  // Set default account selections on dialog open
  React.useEffect(() => {
    if (prepareDialogOpen) {
      if (masterBanks.length > 0 && !selectedFundingBankId) {
        setSelectedFundingBankId(masterBanks[0].id);
      }
      if (advanceLedgers.length > 0 && !selectedAdvanceLedgerId) {
        setSelectedAdvanceLedgerId(advanceLedgers[0].id);
      }
    }
  }, [prepareDialogOpen, masterBanks, advanceLedgers, selectedFundingBankId, selectedAdvanceLedgerId]);

  // Current Signatory User Identity
  const currentUserId = currentUser?.uid || 'user-default';
  const currentUserName = currentUserProfile?.name || currentUser?.displayName || 'Authorized Signatory';
  const currentUserRole = currentUserProfile?.role || 'Signatory Authority';

  const handleRecipientSelect = (uid: string) => {
    setSelectedRecipientId(uid);
    const u = safeNonAdminUsers.find(x => String(x.uid || (x as any).id) === uid);
    if (u) {
      setRecipientName(u.displayName || u.name || 'Staff Employee');
    }
  };

  const selectedBankObj = masterBanks.find(b => b.id === selectedFundingBankId);
  const numAmount = parseFloat(amount) || 0;
  const isInsufficient = selectedBankObj ? numAmount > Number(selectedBankObj.currentBalance || 0) : false;

  const handlePrepareSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientName.trim() || !selectedRecipientId || numAmount <= 0 || !selectedFundingBankId || !selectedAdvanceLedgerId) {
      toast({
        variant: 'destructive',
        title: 'Validation Error',
        description: 'Please select a verified recipient, valid advance amount, funding bank, and advance ledger.',
      });
      return;
    }

    const res = prepareAdvancePayment({
      advanceSummaryId: summaryTitle.trim() ? `SUMM-${branchId}-${new Date().toISOString().slice(0, 7)}` : `SUMM-${branchId}-${new Date().toISOString().slice(0, 7)}`,
      summaryTitle: summaryTitle.trim() || 'Institutional Advance Summary',
      recipientId: selectedRecipientId,
      recipientName: recipientName.trim(),
      amount: numAmount,
      fundingBankId: selectedFundingBankId,
      advanceLedgerId: selectedAdvanceLedgerId,
      expenseLedgerId: selectedExpenseLedgerId || undefined,
      preparedBy: {
        uid: currentUserId,
        name: currentUserName,
        role: currentUserRole,
      },
      branchId,
      narration: narration.trim() || undefined,
    });

    if (res.success) {
      toast({
        title: 'Advance Payment Prepared 🟢',
        description: `₹${numAmount.toLocaleString('en-IN')} prepared for ${recipientName}. Routed for dual-signatory authorization.`,
      });
      setPrepareDialogOpen(false);
      setAmount('');
      setRecipientName('');
      setNarration('');
      loadData();
    } else {
      toast({
        variant: 'destructive',
        title: 'Preparation Rejected',
        description: res.error,
      });
    }
  };

  const handleSignFirst = (paymentId: string) => {
    const res = signAdvancePaymentFirst(paymentId, {
      uid: currentUserId,
      name: currentUserName,
      role: currentUserRole,
    });

    if (res.success) {
      toast({
        title: 'First Signature Recorded ✍️',
        description: `Signed by ${currentUserName}. Now awaiting independent second signatory approval.`,
      });
      loadData();
    } else {
      toast({ variant: 'destructive', title: 'Signature Failed', description: res.error });
    }
  };

  const handleSignSecond = (paymentId: string) => {
    const res = signAdvancePaymentSecond(paymentId, {
      uid: currentUserId,
      name: currentUserName,
      role: currentUserRole,
    });

    if (res.success) {
      toast({
        title: 'Second Signature Recorded ✍️',
        description: `Dual-signatory approval complete. Voucher is authorized for final posting.`,
      });
      loadData();
    } else {
      toast({ variant: 'destructive', title: 'Dual-Signatory Rule Violation', description: res.error });
    }
  };

  const handleFinalizePosting = async (paymentId: string) => {
    const res = await finalizeAndPostAdvancePayment(paymentId, {
      uid: currentUserId,
      name: currentUserName,
      role: currentUserRole,
    });

    if (res.success) {
      toast({
        title: 'Voucher Posted (Pending Tally & Bank Verification)',
        description: `Voucher ${res.voucherNumber} posted to ledger. Tally & bank clearing remain pending until verified.`,
      });
      loadData();
    } else {
      toast({ variant: 'destructive', title: 'Posting Blocked', description: res.error });
    }
  };

  const filteredPayments = React.useMemo(() => {
    return payments.filter(p => {
      const matchStatus = statusFilter === 'ALL' || p.status === statusFilter;
      const q = searchQuery.toLowerCase().trim();
      const matchQuery = !q ||
        p.recipientName.toLowerCase().includes(q) ||
        p.summaryTitle.toLowerCase().includes(q) ||
        p.fundingBankName.toLowerCase().includes(q) ||
        (p.voucherNumber && p.voucherNumber.toLowerCase().includes(q));
      return matchStatus && matchQuery;
    });
  }, [payments, statusFilter, searchQuery]);

  return (
    <div className="space-y-6">
      {/* 1. SECTION HEADER WITH PREPARE ACTION */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-black uppercase tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-blue-600" />
            Advance Summary & Dual-Signatory Financial Control
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Advances funded from institution's own management bank accounts with mandatory two-person independent approval.
          </p>
        </div>

        <Dialog open={prepareDialogOpen} onOpenChange={setPrepareDialogOpen}>
          <DialogTrigger asChild>
            <Button className="h-10 px-4 rounded-xl font-black text-xs uppercase tracking-wider bg-primary hover:bg-primary/90 text-white shadow-md flex items-center gap-2">
              <PlusCircle className="h-4 w-4" />
              <span>Prepare Advance Payment</span>
            </Button>
          </DialogTrigger>

          <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl p-6">
            <DialogHeader className="pb-3 border-b">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 rounded-2xl bg-blue-100 text-blue-700">
                  <HandCoins className="h-5 w-5" />
                </div>
                <div>
                  <DialogTitle className="text-lg font-black uppercase tracking-tight">
                    Prepare Institutional Advance Disbursement
                  </DialogTitle>
                  <DialogDescription className="text-xs font-medium">
                    Select funding management account and recipient. Automatically prepares balanced double-entry voucher.
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            <form onSubmit={handlePrepareSubmit} className="space-y-4 pt-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase tracking-wider text-slate-700">
                  1. Advance Summary Title / Purpose
                </Label>
                <Input
                  value={summaryTitle}
                  onChange={e => setSummaryTitle(e.target.value)}
                  placeholder="e.g. October 2026 Faculty Advances"
                  className="h-10 rounded-xl font-bold text-xs"
                  required
                />
              </div>

              {/* RECIPIENT */}
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5 text-blue-600" />
                  2. Select Recipient (Staff Employee / Official)
                </Label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Select value={selectedRecipientId} onValueChange={handleRecipientSelect}>
                    <SelectTrigger className="h-10 rounded-xl text-xs font-bold bg-slate-50">
                      <SelectValue placeholder="Choose staff member..." />
                    </SelectTrigger>
                    <SelectContent className="max-h-56">
                      {safeNonAdminUsers.map(u => (
                        <SelectItem key={String(u.uid || (u as any).id)} value={String(u.uid || (u as any).id)}>
                          {u.displayName || u.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Input
                    value={recipientName}
                    onChange={e => setRecipientName(e.target.value)}
                    placeholder="Or enter recipient name directly..."
                    className="h-10 rounded-xl font-bold text-xs"
                    required
                  />
                </div>
              </div>

              {/* FUNDING BANK ACCOUNT (FDR EXCLUDED) */}
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-indigo-600" />
                  3. Institution's Own Funding Bank Account (Management Account)
                </Label>
                <Select value={selectedFundingBankId} onValueChange={setSelectedFundingBankId}>
                  <SelectTrigger className="h-10 rounded-xl text-xs font-bold bg-slate-50">
                    <SelectValue placeholder="Select Management Bank Account..." />
                  </SelectTrigger>
                  <SelectContent>
                    {masterBanks.map(b => (
                      <SelectItem key={b.id} value={b.id}>
                        <div className="flex items-center justify-between gap-4 w-full">
                          <span className="font-bold">{b.name}</span>
                          <span className="font-mono text-emerald-700 font-bold">
                            {money.format(Number(b.currentBalance || 0))} Available
                          </span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[10px] text-muted-foreground pl-1">
                  Note: Fixed Deposit (FDR) and Daily Expense accounts are restricted and cannot fund advances.
                </p>
              </div>

              {/* AMOUNT & ADVANCE CONTROL LEDGER */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <Wallet className="h-3.5 w-3.5 text-blue-600" />
                    4. Advance Amount (₹)
                  </Label>
                  <Input
                    type="number"
                    step="any"
                    min="1"
                    placeholder="0.00"
                    value={amount}
                    onChange={e => setAmount(e.target.value)}
                    className="h-10 rounded-xl font-mono text-sm font-black"
                    required
                  />
                  {isInsufficient && (
                    <p className="text-[10px] text-destructive font-bold flex items-center gap-1">
                      <AlertTriangle className="h-3 w-3" />
                      Amount exceeds available balance in selected bank account.
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5 text-slate-600" />
                    5. Advance Control Ledger (Dr.)
                  </Label>
                  <Select value={selectedAdvanceLedgerId} onValueChange={setSelectedAdvanceLedgerId}>
                    <SelectTrigger className="h-10 rounded-xl text-xs font-bold bg-slate-50">
                      <SelectValue placeholder="Select Advance Ledger..." />
                    </SelectTrigger>
                    <SelectContent>
                      {advanceLedgers.map(a => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* VOUCHER PREVIEW CARD */}
              <div className="rounded-2xl border p-3.5 bg-blue-50/70 border-blue-200 dark:bg-blue-950/40 space-y-2">
                <span className="text-[10px] font-black uppercase text-blue-900 tracking-wider">
                  Automatic Voucher Preview (Balanced Double-Entry)
                </span>
                <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                  <div className="p-2 bg-white dark:bg-slate-900 rounded-xl border">
                    <span className="text-[10px] text-muted-foreground uppercase font-bold">Debit Side</span>
                    <p className="font-bold text-slate-900">{advanceLedgers.find(a => a.id === selectedAdvanceLedgerId)?.name || 'Advance Ledger'}</p>
                    <p className="font-black text-blue-700">{money.format(numAmount)}</p>
                  </div>
                  <div className="p-2 bg-white dark:bg-slate-900 rounded-xl border">
                    <span className="text-[10px] text-muted-foreground uppercase font-bold">Credit Side</span>
                    <p className="font-bold text-slate-900">{selectedBankObj?.name || 'Selected Management Bank'}</p>
                    <p className="font-black text-emerald-700">{money.format(numAmount)}</p>
                  </div>
                </div>
              </div>

              <DialogFooter className="pt-2 border-t">
                <Button type="button" variant="outline" onClick={() => setPrepareDialogOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={numAmount <= 0 || !recipientName.trim() || isInsufficient}
                  className="rounded-xl font-black text-xs uppercase tracking-wider bg-primary hover:bg-primary/90 text-white shadow-md"
                >
                  Prepare for Dual Signatory
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* 2. SEARCH & STATUS FILTER */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search recipient, summary, funding bank or voucher ref..."
            className="pl-9 h-10 rounded-xl text-xs"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[200px] h-10 rounded-xl text-xs font-bold">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Statuses</SelectItem>
            <SelectItem value="Prepared">Prepared (Awaiting Sig 1)</SelectItem>
            <SelectItem value="Signed_First">Signed First (Awaiting Sig 2)</SelectItem>
            <SelectItem value="Approved">Approved (Ready to Post)</SelectItem>
            <SelectItem value="Finalized">Finalized & Posted</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* 3. TABLE OF ADVANCE PAYMENTS & DUAL SIGNATORY WORKFLOW */}
      <Card className="rounded-3xl border shadow-sm">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50 dark:bg-slate-800 text-xs font-bold">
                <TableRow>
                  <TableHead>Summary / Recipient</TableHead>
                  <TableHead>Funding Management Bank</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-center">First Signatory</TableHead>
                  <TableHead className="text-center">Second Signatory</TableHead>
                  <TableHead className="text-center">Approval State</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {filteredPayments.map(p => {
                  const canSignFirst = p.status === 'Prepared';
                  const canSignSecond = p.status === 'Signed_First' && p.firstSignatory?.uid !== currentUserId;
                  const canFinalize = p.status === 'Approved';

                  return (
                    <TableRow key={p.id} className="hover:bg-slate-50/70 text-xs">
                      <TableCell>
                        <div className="font-bold text-slate-900">{p.recipientName}</div>
                        <div className="text-[11px] text-muted-foreground">{p.summaryTitle}</div>
                        {p.voucherNumber && (
                          <span className="font-mono text-[10px] text-blue-600 font-bold">{p.voucherNumber}</span>
                        )}
                      </TableCell>

                      <TableCell>
                        <div className="font-bold">{p.fundingBankName}</div>
                        <div className="text-[10px] text-muted-foreground font-mono">Tally: {p.fundingBankTallyLedger}</div>
                      </TableCell>

                      <TableCell className="text-right font-mono font-black text-sm">
                        {money.format(p.amount)}
                      </TableCell>

                      {/* SIGNATORY 1 */}
                      <TableCell className="text-center">
                        {p.firstSignatory ? (
                          <div className="flex flex-col items-center">
                            <Badge variant="outline" className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border-emerald-200">
                              ✓ {p.firstSignatory.name}
                            </Badge>
                            <span className="text-[9px] text-muted-foreground">
                              {format(new Date(p.firstSignatory.signedAt), 'dd-MMM HH:mm')}
                            </span>
                          </div>
                        ) : (
                          <Button
                            size="sm"
                            onClick={() => handleSignFirst(p.id)}
                            disabled={!canSignFirst}
                            className="h-7 text-[10px] font-black rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
                          >
                            Sign 1st
                          </Button>
                        )}
                      </TableCell>

                      {/* SIGNATORY 2 */}
                      <TableCell className="text-center">
                        {p.secondSignatory ? (
                          <div className="flex flex-col items-center">
                            <Badge variant="outline" className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border-emerald-200">
                              ✓ {p.secondSignatory.name}
                            </Badge>
                            <span className="text-[9px] text-muted-foreground">
                              {format(new Date(p.secondSignatory.signedAt), 'dd-MMM HH:mm')}
                            </span>
                          </div>
                        ) : (
                          <Button
                            size="sm"
                            onClick={() => handleSignSecond(p.id)}
                            disabled={!canSignSecond}
                            className={`h-7 text-[10px] font-black rounded-lg ${p.status === 'Signed_First' && p.firstSignatory?.uid === currentUserId
                                ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                                : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                              }`}
                            title={
                              p.status === 'Signed_First' && p.firstSignatory?.uid === currentUserId
                                ? 'Independent signatory required: You cannot sign both signatures'
                                : undefined
                            }
                          >
                            Sign 2nd
                          </Button>
                        )}
                      </TableCell>

                      {/* STATUS */}
                      <TableCell className="text-center">
                        <Badge
                          variant={
                            p.status === 'Finalized'
                              ? 'default'
                              : p.status === 'Approved'
                                ? 'secondary'
                                : 'outline'
                          }
                          className="text-[10px] font-bold"
                        >
                          {p.status === 'Finalized'
                            ? 'Reconciled'
                            : p.status === 'Approved'
                              ? 'Dual Approved'
                              : p.status === 'Signed_First'
                                ? '1 of 2 Signed'
                                : 'Prepared'}
                        </Badge>
                      </TableCell>

                      {/* ACTIONS */}
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setInspectingPayment(p)}
                            className="h-7 w-7 p-0 rounded-lg text-slate-500 hover:text-blue-600"
                            title="Inspect Voucher Preview"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>

                          {canFinalize && (
                            <Button
                              size="sm"
                              onClick={() => handleFinalizePosting(p.id)}
                              className="h-7 text-[10px] font-black rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
                            >
                              Finalize & Post
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}

                {filteredPayments.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="py-10 text-center text-xs text-muted-foreground">
                      No advance disbursements found. Click <strong>"Prepare Advance Payment"</strong> to initiate a dual-signatory workflow.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* 4. INSPECT PAYMENT VOUCHER DIALOG */}
      {inspectingPayment && (
        <Dialog open={Boolean(inspectingPayment)} onOpenChange={() => setInspectingPayment(null)}>
          <DialogContent className="sm:max-w-lg rounded-3xl p-6">
            <DialogHeader className="pb-3 border-b">
              <DialogTitle className="flex items-center gap-2 text-base font-black">
                <FileCheck2 className="h-5 w-5 text-blue-600" />
                Voucher Preview: {inspectingPayment.recipientName}
              </DialogTitle>
              <DialogDescription className="text-xs">
                Ref: {inspectingPayment.voucherNumber || inspectingPayment.id} • Funding Bank: {inspectingPayment.fundingBankName}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 pt-3 text-xs">
              <div className="rounded-2xl border p-4 bg-slate-50 dark:bg-slate-900 space-y-3 font-mono">
                <div className="flex justify-between border-b pb-2">
                  <span className="text-muted-foreground uppercase text-[10px]">Debit (Dr.)</span>
                  <span className="font-bold text-slate-900">{inspectingPayment.voucherPreview.debitAccount}</span>
                  <span className="font-black text-blue-700">{money.format(inspectingPayment.voucherPreview.debitAmount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground uppercase text-[10px]">Credit (Cr.)</span>
                  <span className="font-bold text-slate-900">{inspectingPayment.voucherPreview.creditAccount}</span>
                  <span className="font-black text-emerald-700">{money.format(inspectingPayment.voucherPreview.creditAmount)}</span>
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-[11px] font-bold text-slate-700">Official Narration:</span>
                <p className="p-2.5 rounded-xl border bg-slate-50 text-[11px] text-slate-700 font-medium">
                  {inspectingPayment.voucherPreview.narration}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1 text-center text-[10px]">
                <div className="p-2 rounded-xl border bg-slate-50">
                  <span className="text-muted-foreground uppercase font-bold">First Signatory</span>
                  <p className="font-black text-slate-900 mt-0.5">{inspectingPayment.firstSignatory?.name || 'Pending'}</p>
                </div>
                <div className="p-2 rounded-xl border bg-slate-50">
                  <span className="text-muted-foreground uppercase font-bold">Second Signatory</span>
                  <p className="font-black text-slate-900 mt-0.5">{inspectingPayment.secondSignatory?.name || 'Pending'}</p>
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

