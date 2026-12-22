'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import {
  Landmark,
  ArrowDownLeft,
  ArrowUpRight,
  ShieldCheck,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Filter,
  FileText,
  Search,
  ExternalLink,
  Wallet,
  Building,
  TrendingUp,
} from 'lucide-react';
import type { ParsedBankAlert } from '@/lib/gmail/gmail-types';
import type { BankReconciliationSummary } from '@/lib/gmail/bank-reconciliation-service';
import { inrRoundedFormatter as currencyFormatter } from '@/lib/indian-number-formatters';


export function BankEmailReconciliationDesk() {
  const { currentBranchId, currentUser, currentUserProfile, accounts = [] } = useData();
  const { toast } = useToast();

  const [alerts, setAlerts] = React.useState<ParsedBankAlert[]>([]);
  const [brs, setBrs] = React.useState<BankReconciliationSummary | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState('');
  const [isScanning, setIsScanning] = React.useState(false);
  const [filterTab, setFilterTab] = React.useState<string>('ALL');
  const [searchQuery, setSearchQuery] = React.useState('');
  const currentYear = new Date().getFullYear();
  const financialYearStart = new Date().getMonth() >= 3 ? currentYear : currentYear - 1;
  const [startDate, setStartDate] = React.useState(`${financialYearStart}-04-01`);
  const [endDate, setEndDate] = React.useState(`${financialYearStart + 1}-03-31`);

  // Approval modal state
  const [selectedAlertForPosting, setSelectedAlertForPosting] = React.useState<ParsedBankAlert | null>(null);
  const [debitAccount, setDebitAccount] = React.useState<string>('');
  const [creditAccount, setCreditAccount] = React.useState<string>('');
  const [voucherNarration, setVoucherNarration] = React.useState<string>('');
  const [isPosting, setIsPosting] = React.useState<boolean>(false);
  const [confirmingPaymentId, setConfirmingPaymentId] = React.useState<string | null>(null);

  const branchId = currentBranchId || currentUserProfile?.branchId || 'central';

  const getAuthHeaders = React.useCallback(async (forceRefresh = false) => {
    if (!currentUser) throw new Error('Sign in is required.');
    return { Authorization: 'Bearer ' + await currentUser.getIdToken(forceRefresh), 'Content-Type': 'application/json' };
  }, [currentUser]);

  const fetchWithAuth = React.useCallback(async (url: string, init: RequestInit = {}) => {
    const send = async (forceRefresh: boolean) => {
      const headers = new Headers(init.headers);
      const auth = await getAuthHeaders(forceRefresh);
      headers.set('Authorization', auth.Authorization);
      if (!headers.has('Content-Type')) headers.set('Content-Type', auth['Content-Type']);
      return fetch(url, { ...init, headers });
    };
    const res = await send(false);
    return res.status === 401 ? send(true) : res;
  }, [getAuthHeaders]);

  const fetchTransactions = React.useCallback(async () => {
    if (!currentUser) {
      setIsLoading(false);
      return;
    }
    try {
      setIsLoading(true);
      const params = new URLSearchParams({ branchId, startDate, endDate });
      const res = await fetchWithAuth(`/api/gmail/bank-transactions?${params.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || 'Unable to load bank emails.');
      setAlerts(data.alerts || []);
      setBrs(data.brsSummary || null);
      setLoadError('');
    } catch (err) {
      console.error('Failed to load bank alerts:', err);
      const message = err instanceof Error ? err.message : 'Unable to load bank emails.';
      setLoadError(message);
    } finally {
      setIsLoading(false);
    }
  }, [branchId, startDate, endDate, currentUser, fetchWithAuth]);

  React.useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  const handleScanEmails = async () => {
    try {
      setIsScanning(true);
      setLoadError('');
      const res = await fetchWithAuth('/api/gmail/bank-sync', {
        method: 'POST',
        body: JSON.stringify({ branchId, startDate, endDate }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        toast({
          title: data.newAlertsCount ? 'Bank email sync complete' : 'Bank email scan complete',
          description: data.message,
        });
        await fetchTransactions();
      } else {
        const rawMsg = data.message || data.error || 'Could not scan Gmail.';
        const is2FaAuthError = /2fa|two_factor|two-step|invalid_grant|unauthorized|app password/i.test(rawMsg);
        const fullMsg = is2FaAuthError
          ? `${rawMsg} • Notice: Google 2-Step Verification (2FA) accounts require reconnecting via Gmail OAuth or verifying 2FA session.`
          : rawMsg;
        setLoadError(fullMsg);
        toast({
          variant: 'destructive',
          title: is2FaAuthError ? 'Gmail 2FA / Authentication Alert' : 'Sync Warning',
          description: fullMsg,
        });
      }
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (err instanceof Error ? err.message : String(err)) });
    } finally {
      setIsScanning(false);
    }
  };

  const handleOpenPostingModal = (alert: ParsedBankAlert) => {
    setSelectedAlertForPosting(alert);
    setVoucherNarration(
      `Bank Settlement: ${alert.bankName} (${alert.accountSuffix}) Ref: ${alert.referenceNumber || 'N/A'}. ${alert.narration || ''}`
    );

    // Auto-suggest default chart of accounts mapping
    // If Credit alert: Debit Bank, Credit Fee Income (acc-4010)
    // If Debit alert: Debit Office Expense (acc-5020), Credit Bank
    if (alert.type === 'CREDIT') {
      setDebitAccount('acc-1020'); // SBI Main
      setCreditAccount('acc-4010'); // Student Fee Collection
    } else {
      setDebitAccount('acc-5020'); // Operational Expenses
      setCreditAccount('acc-1020'); // SBI Main
    }
  };

  const handleConfirmGatewayPayment = async (alert: ParsedBankAlert) => {
    if (!alert.matchedPaymentId || alert.paymentMatchStatus !== 'EXACT_UTR_AMOUNT_MATCH') return;
    const confirmed = window.confirm('Confirm only if you have independently checked the actual bank statement and verified this credit, UTR and amount. This action will issue an official student fee receipt and trigger accounting integration. Continue?');
    if (!confirmed) return;
    try {
      setConfirmingPaymentId(alert.id);
      const response = await fetch('/api/gmail/bank-transactions', {
        method: 'POST',
        headers: await getAuthHeaders(),
        body: JSON.stringify({ action: 'confirm-payment-match', alertId: alert.id, branchId, confirmedAgainstBankStatement: true }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Payment confirmation failed.');
      toast({ title: 'Student payment receipt confirmed', description: result.accountingStatus === 'posted' ? 'Receipt ' + result.receiptNo + ' created and posted through the accounting engine.' : 'Receipt ' + result.receiptNo + ' created. Accounting status: ' + (result.accountingStatus || 'already processed') + (result.accountingReason ? ' — ' + result.accountingReason : '') + '.' });
      await fetchTransactions();
    } catch (error: unknown) {
      toast({ title: 'Payment confirmation failed', description: (error instanceof Error ? error.message : String(error)), variant: 'destructive' });
    } finally { setConfirmingPaymentId(null); }
  };

  const handleConfirmPostJV = async () => {
    if (!selectedAlertForPosting) return;

    if (!debitAccount || !creditAccount) {
      toast({ variant: 'destructive', title: 'Validation Error', description: 'Debit and Credit ledger accounts are required.' });
      return;
    }

    try {
      setIsPosting(true);
      const res = await fetch('/api/gmail/bank-transactions', {
        method: 'POST',
        headers: await getAuthHeaders(),
        body: JSON.stringify({
          alertId: selectedAlertForPosting.id,
          branchId,
          approvedBy: currentUser?.email || currentUserProfile?.name || 'Authorized Accountant',
          debitAccount,
          creditAccount,
          narration: voucherNarration,
          financialYear: '2026-27',
        }),
      });

      const data = await res.json();
      if (data.success) {
        toast({
          title: 'Voucher Posted & Reconciled ✅',
          description: `Balanced Journal Voucher ${data.journalVoucherId} created with double-entry integrity.`,
        });
        setSelectedAlertForPosting(null);
        fetchTransactions();
      } else {
        toast({ variant: 'destructive', title: 'Posting Failed', description: data.error || 'Failed to post voucher.' });
      }
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (err instanceof Error ? err.message : String(err)) });
    } finally {
      setIsPosting(false);
    }
  };

  // Filtered alerts
  const filteredAlerts = React.useMemo(() => {
    return alerts.filter(a => {
      if (filterTab !== 'ALL' && a.reconciliationStatus !== filterTab) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        return (
          a.bankName.toLowerCase().includes(q) ||
          (a.referenceNumber || '').toLowerCase().includes(q) ||
          (a.narration || '').toLowerCase().includes(q) ||
          a.accountSuffix.includes(q) ||
          String(a.amount).includes(q)
        );
      }
      return true;
    });
  }, [alerts, filterTab, searchQuery]);

  return (
    <div className="space-y-6 w-full max-w-7xl mx-auto">
      {/* ── Top Header Ribbon ────────────────────────────────────────────────── */}
      <Card className="rounded-3xl border shadow-lg bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-white overflow-hidden relative">
        <div className="absolute right-0 top-0 p-8 opacity-10 pointer-events-none">
          <Landmark className="h-48 w-48 text-emerald-400" />
        </div>
        <CardHeader className="p-6 md:p-8 space-y-2 relative z-10">
          <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-emerald-400">
            <ShieldCheck className="h-4 w-4" /> Bank Email Connector &amp; Reconciliation Desk
          </div>
          <CardTitle className="text-2xl md:text-3xl font-black tracking-tight">
            Bank Transaction Inbox (FY 2026-27)
          </CardTitle>
          <CardDescription className="text-slate-300 text-sm max-w-2xl leading-relaxed">
            Real-time regex parsing of transaction alerts from official bank senders (SBI, PNB, HDFC, ICICI, Axis).
            Automated Day Book matching, duplicate prevention, and accountant-approved double-entry voucher generation.
          </CardDescription>
        </CardHeader>

        <CardContent className="px-6 md:px-8 pb-8 pt-0 flex flex-wrap items-center gap-4 relative z-10">
          <div className="flex flex-wrap items-end gap-3 rounded-xl border border-white/15 bg-white/5 p-3">
            <div className="space-y-1">
              <Label className="text-xs text-slate-300">From date</Label>
              <Input type="date" value={startDate} max={endDate} onChange={e => setStartDate(e.target.value)} className="h-9 w-40 bg-white text-slate-900" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-slate-300">To date</Label>
              <Input type="date" value={endDate} min={startDate} onChange={e => setEndDate(e.target.value)} className="h-9 w-40 bg-white text-slate-900" />
            </div>
          </div>
          <Button
            onClick={handleScanEmails}
            disabled={isScanning}
            className="rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-black text-xs h-11 px-6 shadow-lg shadow-emerald-500/25 gap-2"
          >
            <RefreshCw className={`h-4 w-4 ${isScanning ? 'animate-spin' : ''}`} />
            {isScanning ? 'Scanning Gmail…' : 'Scan Banking Emails Now'}
          </Button>

          <span className="text-xs text-slate-400 font-medium ml-auto">
            Strict Policy: <b>Never Auto-Post</b> · Requires Accountant Authorization
          </span>
        </CardContent>
      </Card>

      {/* ── BRS Live Metric Cards ────────────────────────────────────────────── */}
      {brs && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="rounded-2xl border shadow-sm p-5 bg-white dark:bg-slate-900">
            <span className="text-[10px] font-black uppercase text-muted-foreground tracking-wider block">
              Bank Balance (Alerts)
            </span>
            <p className="text-2xl font-black font-mono text-slate-900 dark:text-slate-100 mt-1">
              {currencyFormatter.format(brs.bankBalanceAsPerEmail)}
            </p>
            <span className="text-[11px] text-emerald-600 font-bold mt-1 block">
              Total Ingress: {currencyFormatter.format(brs.unreconciledInflow + (brs.bankBalanceAsPerLedger > 0 ? brs.bankBalanceAsPerLedger : 0))}
            </span>
          </Card>

          <Card className="rounded-2xl border shadow-sm p-5 bg-white dark:bg-slate-900">
            <span className="text-[10px] font-black uppercase text-muted-foreground tracking-wider block">
              Ledger Balance (Posted)
            </span>
            <p className="text-2xl font-black font-mono text-slate-900 dark:text-slate-100 mt-1">
              {currencyFormatter.format(brs.bankBalanceAsPerLedger)}
            </p>
            <span className="text-[11px] text-primary font-bold mt-1 block">
              Verified &amp; Posted Vouchers
            </span>
          </Card>

          <Card className="rounded-2xl border shadow-sm p-5 bg-white dark:bg-slate-900">
            <span className="text-[10px] font-black uppercase text-muted-foreground tracking-wider block">
              Unreconciled Difference
            </span>
            <p className="text-2xl font-black font-mono text-amber-600 mt-1">
              {currencyFormatter.format(brs.netVariance)}
            </p>
            <span className="text-[11px] text-muted-foreground font-semibold mt-1 block">
              {brs.pendingApprovalCount} Transaction(s) Awaiting Review
            </span>
          </Card>

          <Card className="rounded-2xl border shadow-sm p-5 bg-white dark:bg-slate-900">
            <span className="text-[10px] font-black uppercase text-muted-foreground tracking-wider block">
              Reconciliation Rate
            </span>
            <p className="text-2xl font-black font-mono text-indigo-600 mt-1">
              {brs.totalAlertsProcessed > 0
                ? `${Math.round((brs.verifiedCount / brs.totalAlertsProcessed) * 100)}%`
                : '100%'}
            </p>
            <span className="text-[11px] text-muted-foreground font-semibold mt-1 block">
              {brs.verifiedCount} of {brs.totalAlertsProcessed} Alerts Reconciled
            </span>
          </Card>
        </div>
      )}

      {/* ── Transaction Inbox Desk ───────────────────────────────────────────── */}
      <Card className="rounded-3xl border shadow-sm bg-white dark:bg-slate-900 overflow-hidden">
        <CardHeader className="p-5 md:p-6 border-b flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <CardTitle className="text-base font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Landmark className="h-4 w-4 text-primary" /> Bank Transaction Inbox
            </CardTitle>
            <CardDescription className="text-xs text-muted-foreground mt-0.5">
              Review transaction details, inspect provenance, and authorize balanced Journal Vouchers.
            </CardDescription>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Filter by ref, bank or amount…"
                className="pl-9 h-9 text-xs rounded-xl font-medium w-64"
              />
            </div>
          </div>
        </CardHeader>

        {/* Status Filter Tabs */}
        <div className="px-5 md:px-6 pt-4 border-b">
          <Tabs value={filterTab} onValueChange={setFilterTab}>
            <TabsList className="h-9 bg-slate-100 dark:bg-slate-800 rounded-xl p-1 gap-1">
              <TabsTrigger value="ALL" className="text-xs font-bold rounded-lg h-7 px-3">
                All ({alerts.length})
              </TabsTrigger>
              <TabsTrigger value="NEW" className="text-xs font-bold rounded-lg h-7 px-3">
                New ({alerts.filter(a => a.reconciliationStatus === 'NEW').length})
              </TabsTrigger>
              <TabsTrigger value="MATCHED" className="text-xs font-bold rounded-lg h-7 px-3">
                Matched ({alerts.filter(a => a.reconciliationStatus === 'MATCHED').length})
              </TabsTrigger>
              <TabsTrigger value="REQUIRES_VERIFICATION" className="text-xs font-bold rounded-lg h-7 px-3">
                Needs Verification ({alerts.filter(a => a.reconciliationStatus === 'REQUIRES_VERIFICATION').length})
              </TabsTrigger>
              <TabsTrigger value="VERIFIED" className="text-xs font-bold rounded-lg h-7 px-3">
                Verified / Posted ({alerts.filter(a => a.reconciliationStatus === 'VERIFIED').length})
              </TabsTrigger>
              <TabsTrigger value="DUPLICATE_ALERT" className="text-xs font-bold rounded-lg h-7 px-3">
                Duplicates ({alerts.filter(a => a.reconciliationStatus === 'DUPLICATE_ALERT').length})
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {/* Transaction Table */}
        <CardContent className="p-0">
          {loadError && !isLoading && (
            <div role="alert" className="m-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              Could not load bank transactions: {loadError}
            </div>
          )}
          {filteredAlerts.length === 0 && !isLoading && !loadError && (
            <div className="p-12 text-center text-xs text-muted-foreground font-medium">
              No transactions match the selected filter. Connect the institution Gmail account and scan banking emails.
            </div>
          )}

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredAlerts.map(alert => {
              const isCredit = alert.type === 'CREDIT';
              const isVerified = alert.reconciliationStatus === 'VERIFIED';

              return (
                <div
                  key={alert.id}
                  className="p-4 md:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`h-10 w-10 rounded-2xl flex items-center justify-center font-black text-white shrink-0 ${
                        isCredit ? 'bg-emerald-600' : 'bg-rose-600'
                      }`}
                    >
                      {isCredit ? <ArrowDownLeft className="h-5 w-5" /> : <ArrowUpRight className="h-5 w-5" />}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-black text-sm text-slate-900 dark:text-slate-100">
                          {alert.bankName} (A/C *{alert.accountSuffix})
                        </span>
                        <Badge
                          variant="outline"
                          className={
                            isCredit
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-300 font-bold text-[10px]'
                              : 'bg-rose-50 text-rose-800 border-rose-300 font-bold text-[10px]'
                          }
                        >
                          {alert.type}
                        </Badge>
                        <Badge
                          variant="secondary"
                          className="text-[10px] font-bold text-slate-700 dark:text-slate-300"
                        >
                          {alert.reconciliationStatus.replace(/_/g, ' ')}
                        </Badge>
                      </div>

                      <p className="text-xs text-muted-foreground font-medium line-clamp-1">
                        {alert.narration || 'No bank narration provided'}
                      </p>
                      {alert.originalEmailReference?.subject && <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 line-clamp-1">Email: {alert.originalEmailReference.subject}</div>}
                      {alert.snippet && <p className="text-xs text-muted-foreground line-clamp-2">{alert.snippet}</p>}

                      <div className="flex items-center gap-3 text-[11px] text-muted-foreground font-medium flex-wrap">
                        <span>Date: <b>{alert.date}</b></span>
                        {alert.referenceNumber && <span>Ref: <b className="font-mono">{alert.referenceNumber}</b></span>}
                        <span>Source: <b>{alert.originalEmailReference.sender}</b></span>
                        {!alert.isSimulated && alert.originalEmailReference?.messageId && <a className="inline-flex items-center gap-1 font-semibold text-primary hover:underline" href={`https://mail.google.com/mail/u/0/#all/${encodeURIComponent(alert.originalEmailReference.messageId)}`} target="_blank" rel="noreferrer">Open original email <ExternalLink className="h-3 w-3" /></a>}
                        {alert.isSimulated && <Badge variant="secondary">SIMULATION — NOT POSTABLE</Badge>}
                        {alert.matchedPaymentId && <Badge variant="outline" className="border-amber-400 text-amber-800">{alert.paymentMatchStatus?.replace(/_/g, ' ')}{alert.matchedPaymentName ? ' · ' + alert.matchedPaymentName : ''}{alert.matchedPaymentAdmissionNo ? ' (' + alert.matchedPaymentAdmissionNo + ')' : ''}</Badge>}
                        {alert.postedJournalId && (
                          <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                            Posted JV: <b>{alert.postedJournalId}</b>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between md:justify-end gap-4 shrink-0">
                    <div className="text-right">
                      <span className="text-xs font-bold text-muted-foreground block">Amount</span>
                      <span
                        className={`text-lg font-black font-mono tabular-nums ${
                          isCredit ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {isCredit ? '+' : '-'}{currencyFormatter.format(alert.amount)}
                      </span>
                    </div>

                    {!isVerified && alert.isSimulated ? (
                      <Badge variant="secondary">Simulation only</Badge>
                    ) : !isVerified && alert.matchedPaymentId && alert.paymentMatchStatus === 'EXACT_UTR_AMOUNT_MATCH' ? (
                      <Button size="sm" onClick={() => handleConfirmGatewayPayment(alert)} disabled={confirmingPaymentId === alert.id} className="rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-xs h-9 px-4 gap-1.5 shadow-sm">
                        {confirmingPaymentId === alert.id ? <RefreshCw className="h-3.5 w-3.5 animate-spin"/> : <CheckCircle2 className="h-3.5 w-3.5"/>}
                        Confirm Fee Receipt
                      </Button>
                    ) : !isVerified && alert.matchedPaymentId && alert.paymentMatchStatus === 'AMOUNT_ONLY_SUGGESTION' ? (
                      <Badge variant="outline" className="border-amber-400 text-amber-800">Possible fee match — verify UTR</Badge>
                    ) : !isVerified && alert.paymentMatchStatus === 'AMBIGUOUS_MATCH' ? (
                      <Badge variant="outline" className="border-red-400 text-red-800">Ambiguous fee match — manual review</Badge>
                    ) : !isVerified && alert.paymentMatchStatus === 'PAYMENT_STATUS_CONFLICT' ? (
                      <Badge variant="outline" className="border-red-400 text-red-800">Bank credit conflicts with gateway status</Badge>
                    ) : !isVerified && alert.matchedPaymentId && alert.paymentMatchStatus === 'ALREADY_VERIFIED' ? (
                      <Badge variant="outline" className="border-emerald-400 text-emerald-800">Fee payment already verified</Badge>
                    ) : !isVerified ? (
                      <Button size="sm" onClick={() => handleOpenPostingModal(alert)} className="rounded-xl bg-primary hover:bg-primary/90 text-white font-black text-xs h-9 px-4 gap-1.5 shadow-sm">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Approve &amp; Post JV
                      </Button>
                    ) : (
                      <Badge className="bg-emerald-100 text-emerald-900 border-emerald-300 font-bold text-xs px-3 py-1.5">Reconciled ✅</Badge>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* ── Double-Entry Balanced JV Modal ────────────────────────────────────── */}
      <Dialog open={Boolean(selectedAlertForPosting)} onOpenChange={open => !open && setSelectedAlertForPosting(null)}>
        <DialogContent className="sm:max-w-xl rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-black flex items-center gap-2">
              <Landmark className="h-4 w-4 text-emerald-600" />
              Approve Bank Transaction &amp; Post Balanced JV
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Review double-entry debits and credits. Both legs must be balanced before posting to General Ledger.
            </DialogDescription>
          </DialogHeader>

          {selectedAlertForPosting && (
            <div className="space-y-4 py-2">
              {/* Highlight summary */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    {selectedAlertForPosting.bankName} (A/C *{selectedAlertForPosting.accountSuffix})
                  </span>
                  <span className="text-sm font-black font-mono text-primary">
                    {currencyFormatter.format(selectedAlertForPosting.amount)}
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground font-mono">
                  Ref: {selectedAlertForPosting.referenceNumber || 'N/A'} · Date: {selectedAlertForPosting.date}
                </p>
              </div>

              {/* Double-entry voucher form */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">Debit Ledger Account (Dr):</Label>
                  <Select value={debitAccount} onValueChange={setDebitAccount}>
                    <SelectTrigger className="h-9 rounded-xl font-bold text-xs">
                      <SelectValue placeholder="Select Debit Account" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      <SelectItem value="acc-1020" className="text-xs font-bold">acc-1020: State Bank of India (Bank)</SelectItem>
                      <SelectItem value="acc-1040" className="text-xs font-bold">acc-1040: HDFC Bank Main (Bank)</SelectItem>
                      <SelectItem value="acc-1030" className="text-xs font-bold">acc-1030: Punjab National Bank (Bank)</SelectItem>
                      <SelectItem value="acc-5020" className="text-xs font-bold">acc-5020: Office &amp; Store Expenses</SelectItem>
                      <SelectItem value="acc-5010" className="text-xs font-bold">acc-5010: Staff Salary Disbursement</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">Credit Ledger Account (Cr):</Label>
                  <Select value={creditAccount} onValueChange={setCreditAccount}>
                    <SelectTrigger className="h-9 rounded-xl font-bold text-xs">
                      <SelectValue placeholder="Select Credit Account" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      <SelectItem value="acc-4010" className="text-xs font-bold">acc-4010: Student Fee Collection (Income)</SelectItem>
                      <SelectItem value="acc-4020" className="text-xs font-bold">acc-4020: Institutional Grants &amp; Aid</SelectItem>
                      <SelectItem value="acc-1020" className="text-xs font-bold">acc-1020: State Bank of India (Bank)</SelectItem>
                      <SelectItem value="acc-1040" className="text-xs font-bold">acc-1040: HDFC Bank Main (Bank)</SelectItem>
                      <SelectItem value="acc-1030" className="text-xs font-bold">acc-1030: Punjab National Bank (Bank)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Balanced preview validator */}
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between text-xs font-bold text-emerald-900 dark:text-emerald-200">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Double-Entry Balanced ($Dr = Cr$)
                </span>
                <span className="font-mono">
                  Dr ₹{selectedAlertForPosting.amount.toLocaleString('en-IN')} = Cr ₹{selectedAlertForPosting.amount.toLocaleString('en-IN')}
                </span>
              </div>

              <div>
                <Label className="text-xs font-bold">Voucher Narration / Audit Note:</Label>
                <Input
                  value={voucherNarration}
                  onChange={e => setVoucherNarration(e.target.value)}
                  className="mt-1 h-9 rounded-xl text-xs font-medium"
                />
              </div>
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="ghost" onClick={() => setSelectedAlertForPosting(null)} className="rounded-xl text-xs font-bold">
              Cancel
            </Button>
            <Button
              onClick={handleConfirmPostJV}
              disabled={isPosting}
              className="rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-black text-xs px-5 gap-1.5"
            >
              {isPosting ? 'Posting…' : <><CheckCircle2 className="h-3.5 w-3.5" /> Authorize &amp; Post JV</>}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

