'use client';

import * as React from 'react';
import { AlertCircle, CheckCircle2, Landmark, RefreshCw, Save } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { useAuth, useUser } from '@/firebase/provider';
import { useData } from '@/context/data-context';
import { ACCOUNTS_STORAGE_KEY, getPersistedAccounts, getStoredDayBook, getStoredJournalVouchers } from '@/lib/accounts-store';
import type { CoupiReceivingAccount } from '@/lib/coupi-server';
import type { AccountHead } from '@/lib/types';

interface CoupiBankAccountsManagerProps {
  branchId?: string;
}

export function CoupiBankAccountsManager({ branchId }: CoupiBankAccountsManagerProps) {
  const { toast } = useToast();
  const { user: providerUser, isUserLoading: authLoading } = useUser();
  const auth = useAuth();
  // The provider state can briefly lag Firebase Auth during session restoration.
  const authUser = providerUser || auth.currentUser;
  const { currentUserProfile, currentUserRole, studentReceipts } = useData();
  const authReady = !authLoading;
  const effectiveBranchId = React.useMemo(() => {
    const role = String(currentUserProfile?.role || currentUserRole || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    const isBranchScoped = ['branch', 'branch_manager', 'branch_head', 'branch_admin', 'principal'].includes(role);
    return isBranchScoped
      ? currentUserProfile?.branchId || currentUserProfile?.branchCode || authUser?.uid || branchId
      : branchId;
  }, [authUser?.uid, branchId, currentUserProfile?.branchCode, currentUserProfile?.branchId, currentUserProfile?.role, currentUserRole]);
  const [accounts, setAccounts] = React.useState<CoupiReceivingAccount[]>([]);
  const [eligibleAccountIds, setEligibleAccountIds] = React.useState<Set<string>>(new Set());
  const [upiValues, setUpiValues] = React.useState<Record<string, string>>({});
  const [savingId, setSavingId] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState('');
  const requestInFlightRef = React.useRef(false);

  const getAuthToken = React.useCallback(async () => {
    if (!authUser) throw new Error('Your sign-in session is not ready. Refresh the page and sign in again.');
    if (authUser.providerId === 'offline') {
      throw new Error('Connect to the internet and sign in again to sync bank accounts. Offline sessions cannot access the account service.');
    }
    // Refresh claims before privileged account requests; a cached token may not
    // yet contain the current two-factor verification claim.
    const token = await authUser.getIdToken(true);
    if (!token || token === 'offline-token') {
      throw new Error('Your sign-in token is unavailable. Connect to the internet and sign in again.');
    }
    return token;
  }, [authUser]);

  const loadData = React.useCallback(async () => {
    if (!authReady) return;
    if (!authUser) {
      // Firebase can briefly publish a null provider user while a session is
      // being restored. Do not turn that transient state into an API error.
      setAccounts([]);
      setLoadError('');
      setIsLoading(false);
      return;
    }
    if (requestInFlightRef.current) {
      // A previous request may have started during auth restoration. Retry
      // after it settles so the now-current user is not left with stale state.
      window.setTimeout(() => void loadData(), 0);
      return;
    }
    requestInFlightRef.current = true;
    setIsLoading(true);
    setLoadError('');
    try {
      const token = await getAuthToken();
      const tallyAccounts = getPersistedAccounts()
        .filter((account: AccountHead) => account.isActive &&
          String(account.category).trim().toLowerCase() === 'asset' &&
          String(account.subCategory).trim().toLowerCase() === 'bank accounts' &&
          (!effectiveBranchId || !account.branchId || String(account.branchId).trim().toLowerCase() === effectiveBranchId.trim().toLowerCase()))
        .map((account) => ({
          id: account.id,
          code: account.code,
          name: account.name,
          category: account.category,
          subCategory: account.subCategory,
          currentBalance: Number(account.currentBalance) || 0,
          balanceType: account.balanceType,
        }));

      if (tallyAccounts.length) {
        const syncResponse = await fetch('/api/coupi/accounts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ action: 'syncTallyAccounts', branchId: effectiveBranchId, tallyAccounts }),
        });
        const syncData = await syncResponse.json();
        if (!syncResponse.ok || !syncData.success) {
          throw new Error(syncData.error || 'Could not sync Tally bank accounts.');
        }
      }

      const response = await fetch(`/api/coupi/accounts?branchId=${encodeURIComponent(effectiveBranchId || '')}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'Could not load Fee Hub accounts.');

      const loadedAccounts: CoupiReceivingAccount[] = (data.accounts || []).filter((account: CoupiReceivingAccount & { source?: string }) =>
        Boolean(account.tallyAccountId || account.source === 'tally_chart_of_accounts')
      );
      // Resolve bank ledgers from accounting evidence, not only the optional
      // bankAccountId field on student_receipts. Tally-imported receipts commonly
      // exist as a two-sided bank-vs-fee ledger entry without that receipt link.
      const feeLedgerPattern = /\b(fee|fees|tuition|admission|transport fee|exam fee|development fee|school fee)\b/i;
      const feeVoucherBankIds = new Set<string>();

      (studentReceipts || [])
        .filter((receipt) => receipt.status !== 'Cancelled' && Number(receipt.amount) > 0 && Boolean(receipt.bankAccountId))
        .forEach((receipt) => feeVoucherBankIds.add(String(receipt.bankAccountId).trim()));

      const normalized = (value: unknown) => String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
      const bankLedgerKeys = (account: CoupiReceivingAccount) => [
        account.id,
        account.tallyAccountId,
        account.payeeName,
        account.bankName,
        account.tallyAccountCode,
      ].filter(Boolean).map(normalized);

      const dayBookEntries = getStoredDayBook();
      for (const entry of dayBookEntries) {
        const isBankReceipt = ['bank', 'online', 'cheque'].includes(normalized(entry.paymentMode)) &&
          (normalized(entry.voucherType || entry.type) === 'receipt' || normalized(entry.sourceType) === 'fee');
        if (!isBankReceipt) continue;
        const debitName = normalized(entry.debitAccount);
        const creditName = normalized(entry.creditAccount);
        const feeSide = [entry.debitAccount, entry.creditAccount, entry.accountHead]
          .some((value) => feeLedgerPattern.test(String(value || '')));
        if (!feeSide) continue;
        loadedAccounts.forEach((account) => {
          const keys = bankLedgerKeys(account);
          if (keys.some((key) => key && (key === debitName || key === creditName))) {
            feeVoucherBankIds.add(account.id);
            if (account.tallyAccountId) feeVoucherBankIds.add(account.tallyAccountId);
          }
        });
      }

      for (const voucher of getStoredJournalVouchers()) {
        if (voucher.status === 'Voided' || voucher.status === 'Draft') continue;
        const lines = Array.isArray(voucher.entries) ? voucher.entries : [];
        const hasFeeCredit = lines.some((line) => feeLedgerPattern.test(`${String(line.accountName || '')} ${String(line.particulars || '')}`) && Number(line.credit) > 0);
        if (!hasFeeCredit) continue;
        lines.filter((line) => Number(line.debit) > 0).forEach((bankLine) => {
          loadedAccounts.forEach((account) => {
            const keys = bankLedgerKeys(account);
            const lineKeys = [bankLine.accountId, bankLine.accountName, bankLine.accountCode].filter(Boolean).map(normalized);
            if (lineKeys.some((key) => keys.includes(key))) {
              feeVoucherBankIds.add(account.id);
              if (account.tallyAccountId) feeVoucherBankIds.add(account.tallyAccountId);
            }
          });
        });
      }

      const accountsWithFeeVouchers = loadedAccounts.filter((account) =>
        feeVoucherBankIds.has(account.id) || Boolean(account.tallyAccountId && feeVoucherBankIds.has(account.tallyAccountId))
      );
      setAccounts(loadedAccounts);
      setEligibleAccountIds(new Set(accountsWithFeeVouchers.map((account) => account.id)));
      setUpiValues(Object.fromEntries(loadedAccounts.map((account) => [account.id, account.upiId || ''])));
    } catch (error: any) {
      setLoadError(error?.message || 'Unable to load Fee Hub bank accounts.');
      toast({ variant: 'destructive', title: 'Fee Hub account sync failed', description: error?.message || 'Unable to load accounts.' });
    } finally {
      requestInFlightRef.current = false;
      setIsLoading(false);
    }
  }, [authReady, effectiveBranchId, getAuthToken, studentReceipts, toast]);

  React.useEffect(() => {
    if (!authReady) return;
    const handleStorage = (event: StorageEvent) => {
      if (event.key === ACCOUNTS_STORAGE_KEY) void loadData();
    };
    void loadData();
    window.addEventListener('sgpc:accounts-updated', loadData);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('sgpc:accounts-updated', loadData);
      window.removeEventListener('storage', handleStorage);
    };
  }, [authReady, loadData]);

  const saveUpiId = async (account: CoupiReceivingAccount) => {
    const upiId = (upiValues[account.id] || '').trim();
    if (upiId && !/^[^\s@]+@[^\s@]+$/.test(upiId)) {
      toast({ variant: 'destructive', title: 'Check the UPI ID', description: 'Enter a valid UPI ID such as school@bank.' });
      return;
    }
    setSavingId(account.id);
    try {
      const token = await getAuthToken();
      const response = await fetch('/api/coupi/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: 'update', accountId: account.id, branchId: effectiveBranchId, accountData: { upiId } }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'Could not save UPI ID.');
      toast({ title: 'UPI ID saved', description: `Updated UPI ID for ${account.payeeName}.` });
      await loadData();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Could not save UPI ID', description: error?.message || 'Please try again.' });
    } finally {
      setSavingId(null);
    }
  };

  return (
    <Card className="rounded-2xl border-slate-200">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base"><Landmark className="h-4 w-4 text-emerald-600" /> Fee Collection Bank Accounts</CardTitle>
            <CardDescription className="mt-1 text-xs">All active Tally bank ledgers are listed. Fee receipts, Day Book and posted journal vouchers are checked for fee activity; only matching banks can be set up for fee collection.</CardDescription>
          </div>
          <Button size="sm" variant="outline" onClick={() => void loadData()} disabled={isLoading} className="gap-2 rounded-xl">
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} /> Sync Tally
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {loadError && <div className="flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800"><AlertCircle className="h-4 w-4 shrink-0" />{loadError}</div>}
        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground"><RefreshCw className="h-4 w-4 animate-spin" />Syncing Tally bank ledgers…</div>
        ) : accounts.length === 0 ? (
          <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            No active Tally bank accounts found. Sync the Chart of Accounts from Tally, then refresh this list.
          </div>
        ) : accounts.map((account) => {
          const isFeeEligible = eligibleAccountIds.has(account.id);
          const isDirty = (upiValues[account.id] || '') !== (account.upiId || '');
          return (
            <div key={account.id} className="grid gap-3 rounded-xl border p-3 md:grid-cols-[minmax(0,1fr)_minmax(220px,0.8fr)_auto] md:items-center">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-bold">{account.payeeName}</p>
                  <Badge className={isFeeEligible ? 'bg-emerald-600' : 'bg-slate-500'}>{isFeeEligible ? (account.isActive ? 'Eligible · Default fee account' : 'Eligible for fee collection') : 'No fee entries found'}</Badge>
                  {account.tallyAccountCode && <Badge variant="outline">Tally {account.tallyAccountCode}</Badge>}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{account.bankName || 'Bank ledger'} · Tally balance: ₹{Number(account.ledgerBalance || 0).toLocaleString('en-IN')} {account.ledgerBalanceType || ''}</p>
              </div>
              {isFeeEligible ? <>
                <label className="space-y-1 text-[11px] font-semibold text-muted-foreground">
                  UPI ID / VPA
                  <Input value={upiValues[account.id] || ''} onChange={(event) => setUpiValues((current) => ({ ...current, [account.id]: event.target.value }))} placeholder="school@bank" className="h-9 font-mono text-xs" />
                </label>
                <Button size="sm" onClick={() => void saveUpiId(account)} disabled={!isDirty || savingId === account.id} className="gap-2 rounded-xl">
                  {savingId === account.id ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  Save UPI ID
                </Button>
              </> : <p className="text-xs text-muted-foreground md:col-span-2">UPI setup unlocks when a fee collection entry is matched to this bank ledger.</p>}
            </div>
          );
        })}
        {!isLoading && accounts.length > 0 && <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Account names and balances are read-only and follow the synced Tally bank ledgers.</p>}
      </CardContent>
    </Card>
  );
}
