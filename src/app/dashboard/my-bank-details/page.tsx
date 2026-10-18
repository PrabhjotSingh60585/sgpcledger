'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import type { BankDetail, UserProfile, Advance, Expense, BankSyncStatus } from '@/lib/types';
import { Button } from '@/components/ui/button';
import {
  Wallet,
  Edit,
  FileDown,
  PlusCircle,
  Trash2,
  HandCoins,
  AlertCircle,
  Filter,
  Star,
  X,
  RefreshCw,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  ShieldAlert,
  ArrowRight,
  Landmark,
  Scale,
  Sparkles,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { AddManualCreditDialog } from '@/components/bank/add-manual-credit-dialog';
import { EditBankDetailDialog } from '@/components/my-bank-details/edit-bank-detail-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { calculateInternalLedger, evaluateFreshness } from '@/lib/bank-sync-service';
import { format, parseISO } from 'date-fns';

const bankDetailFormSchema = z.object({
  bankName: z.string().min(1, 'Bank name is required.'),
  accountHolderName: z.string().min(1, 'Account holder name is required.'),
  accountNumber: z.string().min(1, 'Account number is required.'),
  ifscCode: z.string().min(1, 'IFSC code is required.'),
  openingBalance: z.coerce.number().optional(),
});

type BankDetailFormValues = z.infer<typeof bankDetailFormSchema>;

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function AddBankDetailDialog() {
  const { addBankDetail } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const form = useForm<BankDetailFormValues>({
    resolver: zodResolver(bankDetailFormSchema),
    defaultValues: {
      bankName: '',
      accountHolderName: '',
      accountNumber: '',
      ifscCode: '',
      openingBalance: 0,
    },
  });

  function onSubmit(data: BankDetailFormValues) {
    addBankDetail(data);
    toast({ title: 'Success', description: 'Bank account has been added.' });
    form.reset();
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" className="rounded-xl font-bold h-10 px-4">
          <PlusCircle className="mr-2 h-4 w-4" />
          Add New Account
        </Button>
      </DialogTrigger>
      <DialogContent className="rounded-[2rem]">
        <DialogHeader>
          <DialogTitle>Add Bank Account</DialogTitle>
          <DialogDescription>
            Enter the details of your institution bank account. This will be used for payments, audit trails, and reconciliation.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="accountHolderName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-bold uppercase">Account Holder Name</FormLabel>
                  <FormControl><Input {...field} className="rounded-xl font-medium" /></FormControl><FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="bankName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-bold uppercase">Bank Name</FormLabel>
                  <FormControl><Input {...field} placeholder="e.g. Axis Bank, HDFC Bank, SBI" className="rounded-xl font-medium" /></FormControl><FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="accountNumber"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-bold uppercase">Account Number</FormLabel>
                  <FormControl><Input {...field} className="rounded-xl font-medium font-mono" /></FormControl><FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="ifscCode"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-bold uppercase">IFSC Code</FormLabel>
                  <FormControl><Input {...field} placeholder="e.g. UTIB0000001" className="rounded-xl font-medium font-mono uppercase" /></FormControl><FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="openingBalance"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-bold uppercase">Validated Opening Balance (₹)</FormLabel>
                  <FormControl><Input type="number" step="0.01" {...field} className="rounded-xl font-medium" /></FormControl><FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)} className="rounded-xl">Cancel</Button>
              <Button type="submit" className="rounded-xl font-bold">Save Account</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function MyBankDetailsPage() {
  const {
    bankDetails,
    deleteBankDetail,
    currentUser,
    currentUserProfile,
    advances,
    expenses,
    currentUserRole,
    updateUserProfile,
    safeNonAdminUsers,
    selectedUserIdForAdmin,
    setSelectedUserIdForAdmin,
    updateBankDetail,
  } = useData();
  const { toast } = useToast();

  const isAdmin = currentUserRole === 'admin';
  const [syncingMap, setSyncingMap] = React.useState<Record<string, boolean>>({});
  const [selectedDiscrepancyAccount, setSelectedDiscrepancyAccount] = React.useState<BankDetail | null>(null);

  const userBankDetails = React.useMemo(() => {
    return (bankDetails || []).filter((bd) => bd.userId !== '8zH7VYp5CzOTFTowKJiwcPf9f023');
  }, [bankDetails]);

  // Recalculate internal ledger balance accurately using shared banking engine
  const calculateAccountBalances = React.useCallback(
    (detail: BankDetail) => {
      const internal = calculateInternalLedger({
        bankAccountId: detail.id,
        openingBalance: detail.openingBalance,
        advances: advances || [],
        expenses: expenses || [],
      });

      const freshness = evaluateFreshness(detail.bankDataTimestamp);
      const isConnected = detail.connectionStatus === 'Connected';
      const hasBankBalance = detail.bankReportedAvailableBalance !== null && detail.bankReportedAvailableBalance !== undefined;

      // Status indicator logic:
      // Show LIVE only if bank balance is present and fresh <= 15 minutes.
      // Otherwise show STALE, NOT_CONNECTED, or SYNC_FAILED.
      let effectiveStatus: BankSyncStatus = detail.syncStatus || 'NOT_CONNECTED';
      if (!isConnected) {
        effectiveStatus = 'NOT_CONNECTED';
      } else if (hasBankBalance) {
        effectiveStatus = freshness.isFresh ? 'LIVE' : 'STALE';
      }

      const diff = hasBankBalance
        ? Number(detail.bankReportedAvailableBalance) - internal.calculatedLedgerBalance
        : null;

      return {
        internal,
        freshness,
        effectiveStatus,
        unreconciledDifference: diff,
      };
    },
    [advances, expenses]
  );

  const handleSyncBank = async (detail: BankDetail, syncType: 'BALANCE_ONLY' | 'FULL_STATEMENT' = 'BALANCE_ONLY') => {
    setSyncingMap((prev) => ({ ...prev, [detail.id]: true }));
    try {
      const res = await fetch('/api/banking/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bankAccountId: detail.id,
          bankName: detail.bankName,
          accountNumber: detail.accountNumber,
          ifscCode: detail.ifscCode,
          branchId: detail.branchId || currentUserProfile?.branchId,
          syncType,
          openingBalance: detail.openingBalance || 0,
          advances: advances || [],
          expenses: expenses || [],
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Bank sync request failed');
      }

      if (json.syncResult?.success) {
        toast({
          title: 'Bank Balance Verified 🟢',
          description: `Authoritative balance of ₹${currencyFormatter.format(
            json.syncResult.bankReportedAvailableBalance
          )} fetched directly from ${detail.bankName}.`,
        });
      } else {
        toast({
          variant: 'default',
          title: 'Direct Bank API: Not Connected ℹ️',
          description:
            json.syncResult?.errorMessage ||
            'Showing verified internal ledger. To fetch live balances, configure corporate banking credentials for Axis or HDFC.',
        });
      }

      // Update client-side state
      if (updateBankDetail) {
        updateBankDetail(detail.id, {
          connectionStatus: json.syncResult?.connectionStatus || 'Not Connected',
          syncStatus: json.syncResult?.syncStatus || 'NOT_CONNECTED',
          bankReportedAvailableBalance: json.syncResult?.bankReportedAvailableBalance ?? null,
          bankReportedLedgerBalance: json.syncResult?.bankReportedLedgerBalance ?? null,
          bankDataTimestamp: json.syncResult?.bankDataTimestamp ?? null,
          lastSuccessfulSync: json.syncResult?.lastSuccessfulSync ?? null,
          syncErrorMessage: json.syncResult?.errorMessage || null,
          provider: json.syncResult?.provider || 'MANUAL',
          unreconciledDifference: json.unreconciledDifference,
          internalCalculatedBalance: json.internalCalc?.calculatedLedgerBalance,
        });
      }
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Sync Failed',
        description: e.message || 'Could not contact bank synchronization adapter.',
      });
    } finally {
      setSyncingMap((prev) => ({ ...prev, [detail.id]: false }));
    }
  };

  const handleSetDefault = async (bankAccountId: string) => {
    if (!currentUser) return;
    try {
      await updateUserProfile({ defaultBankAccountIdForSummary: bankAccountId });
      toast({ title: 'Default Account Set', description: 'This bank account will now be used for summary reports.' });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Error', description: 'Could not set default bank account.' });
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-16">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[10px] mb-1">
            <Building2 className="h-3.5 w-3.5 text-primary" />
            Verified Treasury Management
          </div>
          <h1 className="text-3xl font-black tracking-tight md:text-4xl text-slate-900">
            {isAdmin ? 'All Institutional Bank Accounts' : 'My Bank Accounts & Live Verifier'}
          </h1>
          <p className="text-muted-foreground font-medium text-xs md:text-sm">
            Institutional bank registry with dual verification: authoritative bank-reported balance and independently calculated internal ledger.
          </p>
        </div>

        {isAdmin ? (
          <div className="flex items-center gap-2 mt-4 sm:mt-0">
            <Filter className="h-4 w-4 text-muted-foreground" />
            <Select
              value={selectedUserIdForAdmin || 'all-users'}
              onValueChange={(val) => setSelectedUserIdForAdmin(val === 'all-users' ? null : val)}
            >
              <SelectTrigger id="user-filter" className="w-[220px] rounded-xl font-bold text-xs bg-white">
                <SelectValue placeholder="All Users" />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="all-users" className="font-bold">All Branches / Users</SelectItem>
                {safeNonAdminUsers.map((user) => (
                  <SelectItem key={user.uid} value={user.uid} className="font-medium">
                    {user.displayName || user.email}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selectedUserIdForAdmin && (
              <Button variant="ghost" size="icon" onClick={() => setSelectedUserIdForAdmin(null)} className="h-9 w-9 rounded-xl">
                <X className="h-4 w-4" />
                <span className="sr-only">Clear filter</span>
              </Button>
            )}
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap items-center gap-2.5 sm:mt-0">
            <AddManualCreditDialog
              trigger={
                <Button variant="outline" className="rounded-xl font-bold h-10 px-4 border-slate-200">
                  <HandCoins className="mr-2 h-4 w-4 text-primary" /> Add Opening Credit
                </Button>
              }
            />
            <AddBankDetailDialog />
          </div>
        )}
      </div>

      {/* Institutional Connectivity Warning / Notice */}
      <div className="rounded-2xl border border-blue-200/70 bg-gradient-to-r from-blue-50/80 via-slate-50 to-blue-50/80 p-4 text-xs text-slate-700 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 shadow-xs">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl bg-blue-100 text-blue-800 shrink-0 mt-0.5">
            <Landmark className="h-4 w-4" />
          </div>
          <div>
            <span className="font-bold text-slate-900 block text-xs">
              Direct Bank Corporate Connectivity (Axis Bank &amp; HDFC Bank)
            </span>
            <span className="text-slate-600">
              The bank itself is the sole source of truth for live balances. Accounts with approved corporate read-only inquiry credentials display verified <strong className="text-emerald-700 font-bold">LIVE</strong> balances. Accounts without active bank connectivity show <strong className="text-slate-700 font-bold">Not Connected</strong> and rely on your audited internal ledger.
            </span>
          </div>
        </div>

        <Button asChild variant="outline" size="sm" className="rounded-xl font-bold h-8 text-xs shrink-0 bg-white">
          <Link href="/dashboard/banking?tab=brs">
            Open BRS Hub <ExternalLink className="ml-1.5 h-3 w-3" />
          </Link>
        </Button>
      </div>

      {/* Account Cards */}
      <div className="space-y-4">
        {userBankDetails.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-[2rem] border-2 border-dashed border-muted-foreground/30 p-12 text-center bg-white">
            <Wallet className="h-12 w-12 text-muted-foreground/50" />
            <p className="mt-4 font-bold text-slate-700">No bank accounts registered.</p>
            <p className="text-xs text-slate-500 mt-1">Add your institutional bank account to begin tracking balances and reconciliation.</p>
          </div>
        ) : (
          userBankDetails.map((detail) => {
            const { internal, freshness, effectiveStatus, unreconciledDifference } = calculateAccountBalances(detail);
            const isDefault = currentUserProfile?.defaultBankAccountIdForSummary === detail.id;
            const isSyncing = !!syncingMap[detail.id];
            const hasBankVal = detail.bankReportedAvailableBalance !== null && detail.bankReportedAvailableBalance !== undefined;

            return (
              <Card key={detail.id} className="rounded-[2.2rem] border-slate-200/80 bg-white shadow-sm overflow-hidden hover:shadow-md transition-all">
                <CardHeader className="bg-slate-50/80 p-5 border-b flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-start md:items-center gap-3">
                    <div className="h-11 w-11 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0 font-black text-sm">
                      <Landmark className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-black text-slate-900 text-base">{detail.accountHolderName}</span>
                        {isDefault && (
                          <Badge className="bg-primary/10 text-primary border-primary/20 text-[9px] font-black uppercase">
                            <Star className="h-2.5 w-2.5 mr-1" /> Default
                          </Badge>
                        )}
                        {/* Live / Status Badge */}
                        {effectiveStatus === 'LIVE' ? (
                          <Badge className="bg-emerald-500 text-white font-black text-[9px] uppercase tracking-wider px-2 py-0.5">
                            ● LIVE VERIFIED
                          </Badge>
                        ) : effectiveStatus === 'STALE' ? (
                          <Badge className="bg-amber-100 text-amber-800 border-amber-300 font-bold text-[9px] uppercase tracking-wider px-2 py-0.5">
                            STALE ({freshness.minutesAgo}m ago)
                          </Badge>
                        ) : effectiveStatus === 'SYNC_FAILED' ? (
                          <Badge variant="destructive" className="font-bold text-[9px] uppercase tracking-wider px-2 py-0.5">
                            SYNC FAILED
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-slate-500 border-slate-300 bg-slate-100 font-bold text-[9px] uppercase tracking-wider px-2 py-0.5">
                            NOT CONNECTED
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 font-medium mt-0.5">
                        <span className="font-bold text-slate-700">{detail.bankName}</span> • A/C No: <span className="font-mono font-bold text-slate-800">{detail.accountNumber}</span> • IFSC: <span className="font-mono uppercase">{detail.ifscCode}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleSyncBank(detail, 'BALANCE_ONLY')}
                      disabled={isSyncing}
                      className="rounded-xl font-bold text-xs h-9 px-3 gap-1.5 border-primary/30 text-primary bg-primary/5 hover:bg-primary/10 active:scale-95"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                      <span>{isSyncing ? 'Querying Bank...' : 'Refresh Bank Balance'}</span>
                    </Button>

                    <Button variant="outline" size="sm" asChild className="rounded-xl font-bold text-xs h-9 px-3 gap-1.5">
                      <Link href={`/dashboard/bank-statement?id=${detail.id}`}>
                        <FileDown className="h-3.5 w-3.5 text-slate-600" />
                        <span>View Ledger</span>
                      </Link>
                    </Button>

                    {!isAdmin && (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleSetDefault(detail.id)}
                          disabled={isDefault}
                          className="rounded-xl font-bold text-xs h-9 px-2.5 text-slate-600"
                        >
                          <Star className="h-3.5 w-3.5" />
                        </Button>
                        <EditBankDetailDialog detail={detail} />
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-9 w-9 rounded-xl text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                          onClick={() => deleteBankDetail(detail.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="p-5">
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    {/* 1. Bank-Reported Available Balance */}
                    <div className="p-3.5 rounded-2xl bg-emerald-50/60 border border-emerald-200/80">
                      <div className="text-[10px] font-black uppercase text-emerald-800 tracking-wider flex items-center justify-between">
                        <span>Bank Available Balance</span>
                        {hasBankVal && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />}
                      </div>
                      <div className="text-xl font-black text-emerald-950 mt-1 font-mono">
                        {hasBankVal
                          ? `₹${currencyFormatter.format(Number(detail.bankReportedAvailableBalance))}`
                          : 'Not Connected'}
                      </div>
                      <div className="text-[10px] text-emerald-700 font-medium mt-1">
                        {hasBankVal && detail.bankDataTimestamp
                          ? `As of ${format(new Date(detail.bankDataTimestamp), 'dd MMM yyyy, HH:mm')}`
                          : 'Requires bank authorization'}
                      </div>
                    </div>

                    {/* 2. SGPC Ledger Calculated Balance */}
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                      <div className="text-[10px] font-black uppercase text-slate-600 tracking-wider">
                        SGPC Calculated Ledger
                      </div>
                      <div className="text-xl font-black text-slate-900 mt-1 font-mono">
                        ₹{currencyFormatter.format(internal.calculatedLedgerBalance)}
                      </div>
                      <div className="text-[10px] text-slate-500 font-medium mt-1">
                        Credits: ₹{Math.round(internal.totalCredits).toLocaleString('en-IN')} • Debits: ₹{Math.round(internal.totalDebits).toLocaleString('en-IN')}
                      </div>
                    </div>

                    {/* 3. Unreconciled Difference */}
                    <div
                      className={`p-3.5 rounded-2xl border ${
                        unreconciledDifference === 0
                          ? 'bg-emerald-50/40 border-emerald-200 text-emerald-900'
                          : unreconciledDifference !== null
                          ? 'bg-rose-50/60 border-rose-200 text-rose-900'
                          : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      <div className="text-[10px] font-black uppercase tracking-wider flex items-center justify-between">
                        <span>Unreconciled Difference</span>
                        {unreconciledDifference !== null && unreconciledDifference !== 0 && (
                          <ShieldAlert className="h-3.5 w-3.5 text-rose-600" />
                        )}
                      </div>
                      <div className="text-xl font-black mt-1 font-mono">
                        {unreconciledDifference === null ? (
                          '--'
                        ) : unreconciledDifference === 0 ? (
                          <span className="text-emerald-700">₹0.00 (Balanced)</span>
                        ) : (
                          <span className="text-rose-700">
                            ₹{currencyFormatter.format(Math.abs(unreconciledDifference))}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-medium mt-1">
                        {unreconciledDifference === null ? (
                          'Awaiting bank response'
                        ) : unreconciledDifference === 0 ? (
                          'Ledger matches bank statement'
                        ) : (
                          <button
                            type="button"
                            onClick={() => setSelectedDiscrepancyAccount(detail)}
                            className="text-rose-700 underline font-bold hover:text-rose-900"
                          >
                            Explain Discrepancy &rarr;
                          </button>
                        )}
                      </div>
                    </div>

                    {/* 4. Connection & Freshness Details */}
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between">
                      <div>
                        <div className="text-[10px] font-black uppercase text-slate-500 tracking-wider">
                          Provider &amp; Audit Trail
                        </div>
                        <div className="text-xs font-bold text-slate-800 mt-1">
                          {detail.provider === 'AXIS_CORPORATE'
                            ? 'Axis Bank Corporate API'
                            : detail.provider === 'HDFC_CORPORATE'
                            ? 'HDFC Bank Corporate API'
                            : 'Manual / Statement Import'}
                        </div>
                      </div>
                      <div className="text-[10px] text-slate-500 font-medium mt-2 pt-2 border-t border-slate-200">
                        {detail.lastSuccessfulSync
                          ? `Last sync: ${format(new Date(detail.lastSuccessfulSync), 'dd MMM, HH:mm')}`
                          : 'No sync recorded yet'}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>

      {/* Discrepancy Explanation Modal */}
      {selectedDiscrepancyAccount && (
        <Dialog open={!!selectedDiscrepancyAccount} onOpenChange={() => setSelectedDiscrepancyAccount(null)}>
          <DialogContent className="max-w-xl rounded-[2.5rem] p-6 text-slate-900">
            <DialogHeader>
              <div className="flex items-center gap-2 mb-1">
                <Badge className="bg-rose-100 text-rose-800 border-rose-300 text-[9px] font-black uppercase">
                  Reconciliation Audit
                </Badge>
              </div>
              <DialogTitle className="text-xl font-black text-slate-900">
                Bank vs. Ledger Discrepancy Analysis
              </DialogTitle>
              <DialogDescription className="text-xs">
                Account: {selectedDiscrepancyAccount.bankName} • {selectedDiscrepancyAccount.accountNumber}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 pt-2">
              <div className="p-4 rounded-2xl bg-slate-50 border space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Bank Reported Balance:</span>
                  <span className="font-mono font-black text-emerald-700">
                    ₹{currencyFormatter.format(Number(selectedDiscrepancyAccount.bankReportedAvailableBalance || 0))}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">SGPC Ledger Calculated:</span>
                  <span className="font-mono font-bold text-slate-800">
                    ₹{currencyFormatter.format(
                      calculateAccountBalances(selectedDiscrepancyAccount).internal.calculatedLedgerBalance
                    )}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t font-bold">
                  <span className="text-rose-800">Variance / Unreconciled:</span>
                  <span className="font-mono text-rose-700 font-black">
                    ₹{currencyFormatter.format(
                      Math.abs(Number(calculateAccountBalances(selectedDiscrepancyAccount).unreconciledDifference || 0))
                    )}
                  </span>
                </div>
              </div>

              <div className="space-y-2 text-xs text-slate-600">
                <span className="font-bold text-slate-800 block">Common causes for ledger variance:</span>
                <ul className="list-disc list-inside space-y-1 font-medium text-slate-600">
                  <li><strong>Cheques issued but not yet presented:</strong> Payments recorded in SGPC Ledger that the payee hasn&apos;t cashed.</li>
                  <li><strong>Direct bank credits / interest:</strong> Credits posted directly by the bank not yet entered in SGPC receipts.</li>
                  <li><strong>Bank charges / TDS:</strong> Small automated bank service deductions.</li>
                  <li><strong>Uncredited deposits:</strong> Cheques deposited near statement cut-off pending clearing.</li>
                </ul>
              </div>
            </div>

            <DialogFooter className="mt-4 flex sm:justify-between items-center gap-2">
              <Button asChild variant="outline" className="rounded-xl font-bold text-xs">
                <Link href="/dashboard/banking?tab=brs">
                  Open Bank Reconciliation (BRS) <ArrowRight className="ml-1 h-3.5 w-3.5" />
                </Link>
              </Button>
              <Button onClick={() => setSelectedDiscrepancyAccount(null)} className="rounded-xl font-bold text-xs">
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

export { MyBankDetailsPage as MyBankDetailsClient };
export default MyBankDetailsPage;