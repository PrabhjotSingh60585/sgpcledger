'use client';

import * as React from 'react';
import Link from 'next/link';
import { Landmark, RefreshCw, Wallet } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getPersistedAccounts } from '@/lib/accounts-store';
import type { AccountHead } from '@/lib/types';

function getBankLedgers() {
  return getPersistedAccounts()
    .filter((account) => account.isActive && account.category === 'Asset' &&
      (account.subCategory === 'Bank Accounts' || /bank/i.test(account.name)))
    .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
}

export default function MyBankDetailsPage() {
  const [bankLedgers, setBankLedgers] = React.useState<AccountHead[]>([]);
  const [refreshedAt, setRefreshedAt] = React.useState<Date | null>(null);

  const refresh = React.useCallback(() => {
    setBankLedgers(getBankLedgers());
    setRefreshedAt(new Date());
  }, []);

  React.useEffect(() => {
    refresh();
    window.addEventListener('sgpc:accounts-updated', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('sgpc:accounts-updated', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [refresh]);

  const totalBalance = bankLedgers.reduce((sum, account) => {
    const balance = Number(account.currentBalance) || 0;
    return sum + (account.balanceType === 'Cr' ? -balance : balance);
  }, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black tracking-tight">Tally Bank Accounts</h2>
          <p className="mt-1 text-sm text-muted-foreground">Account names and ledger balances come from the synced Chart of Accounts.</p>
        </div>
        <Button variant="outline" size="sm" onClick={refresh} className="gap-2 rounded-xl">
          <RefreshCw className="h-3.5 w-3.5" /> Refresh Tally balances
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Card><CardContent className="flex items-center justify-between p-4"><div><p className="text-xs text-muted-foreground">Synced bank ledgers</p><p className="text-2xl font-black">{bankLedgers.length}</p></div><Landmark className="h-5 w-5 text-primary" /></CardContent></Card>
        <Card><CardContent className="flex items-center justify-between p-4"><div><p className="text-xs text-muted-foreground">Net ledger balance</p><p className="text-2xl font-black tabular-nums">₹{totalBalance.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</p></div><Wallet className="h-5 w-5 text-emerald-600" /></CardContent></Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Bank Ledger Balances</CardTitle>
          <CardDescription>Read-only balances refresh when Tally data is imported or synced. Bank statements are used separately for BRS reconciliation and never create accounts.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {bankLedgers.length === 0 ? (
            <div className="rounded-xl border border-dashed p-8 text-center">
              <Landmark className="mx-auto h-9 w-9 text-muted-foreground/60" />
              <p className="mt-3 font-semibold">No Tally bank ledgers found.</p>
              <p className="mt-1 text-sm text-muted-foreground">Sync or import the Chart of Accounts from Tally to populate bank accounts and balances.</p>
              <Button asChild className="mt-4 rounded-xl"><Link href="/dashboard/accounting-integration?workspace=tally">Open Tally Integration</Link></Button>
            </div>
          ) : bankLedgers.map((account) => (
            <div key={account.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
              <div className="min-w-0">
                <p className="truncate font-bold">{account.name}</p>
                <p className="mt-1 text-xs text-muted-foreground">Ledger code: {account.code || '—'} · {account.subCategory}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline">Tally synced</Badge>
                <p className="min-w-32 text-right font-mono text-sm font-bold tabular-nums">₹{Number(account.currentBalance || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })} {account.balanceType}</p>
              </div>
            </div>
          ))}
          {refreshedAt && <p className="text-right text-[10px] text-muted-foreground">Updated from this device’s Tally ledger data at {refreshedAt.toLocaleTimeString('en-IN')}.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
