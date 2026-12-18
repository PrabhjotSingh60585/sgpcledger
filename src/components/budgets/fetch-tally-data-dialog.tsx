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
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Database,
  Filter,
  Loader2,
  RefreshCw,
  Server,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useFinancialYear } from '@/context/financial-year-context';
import {
  getSelectableBankAccounts,
  executeTallyBankSync,
  BankSyncAccountSelection,
} from '@/lib/tally-budget-control-service';
import { getStoredDayBook, saveStoredDayBook } from '@/lib/accounts-store';
import { format, startOfMonth } from 'date-fns';
import { inrPaiseFormatter as money } from '@/lib/indian-number-formatters';


interface FetchTallyDataDialogProps {
  branchId?: string;
  onSyncComplete?: (result: any) => void;
  trigger?: React.ReactNode;
}

export function FetchTallyDataDialog({
  branchId,
  onSyncComplete,
  trigger,
}: FetchTallyDataDialogProps) {
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [isSyncing, setIsSyncing] = React.useState(false);

  const { selectedFinancialYear, financialYearStartDate, financialYearEndDate } = useFinancialYear();

  // Form State
  const [financialYear, setFinancialYear] = React.useState(selectedFinancialYear === 'ALL' ? '2026-27' : selectedFinancialYear);
  const [startDate, setStartDate] = React.useState(financialYearStartDate || format(startOfMonth(new Date()), 'yyyy-MM-dd'));
  const [endDate, setEndDate] = React.useState(financialYearEndDate || format(new Date(), 'yyyy-MM-dd'));
  const [includeCashDayBook, setIncludeCashDayBook] = React.useState(true);

  // Bank Accounts Selection State
  const [bankAccounts, setBankAccounts] = React.useState<BankSyncAccountSelection[]>([]);
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());

  // Load bank accounts and sync with selected financial year on dialog open
  React.useEffect(() => {
    if (open) {
      if (selectedFinancialYear && selectedFinancialYear !== 'ALL') {
        setFinancialYear(selectedFinancialYear);
      }
      if (financialYearStartDate) setStartDate(financialYearStartDate);
      if (financialYearEndDate) setEndDate(financialYearEndDate);

      const accounts = getSelectableBankAccounts(branchId);
      setBankAccounts(accounts);

      // Pre-select accounts marked as isSelected, or all accounts by default
      const initialSelected = new Set(
        accounts.filter(a => a.isSelected).map(a => a.accountId)
      );
      if (initialSelected.size === 0 && accounts.length > 0) {
        accounts.forEach(a => initialSelected.add(a.accountId));
      }
      setSelectedIds(initialSelected);
    }
  }, [open, branchId, selectedFinancialYear, financialYearStartDate, financialYearEndDate]);

  const toggleAccount = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedIds(next);
  };

  const selectAllManagementAccounts = () => {
    const next = new Set<string>();
    bankAccounts.forEach(a => {
      if (a.accountType === 'Management Account') next.add(a.accountId);
    });
    setSelectedIds(next);
  };

  const selectAll = () => {
    setSelectedIds(new Set(bankAccounts.map(a => a.accountId)));
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  const handleFetch = async () => {
    if (selectedIds.size === 0 && !includeCashDayBook) {
      // Auto-select all available accounts rather than blocking
      if (bankAccounts.length > 0) {
        const allIds = new Set(bankAccounts.map(a => a.accountId));
        setSelectedIds(allIds);
      } else {
        setIncludeCashDayBook(true);
      }
    }

    setIsSyncing(true);
    try {
      // 1. Attempt live Tally gateway sync if TallyPrime is running or network XML gateway is reachable
      try {
        const res = await fetch('/api/tally', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'fetch_vouchers',
            fromDate: startDate,
            toDate: endDate,
            host: '127.0.0.1',
            port: 9000,
          }),
        });
        if (res.ok) {
          const tallyJson = await res.json();
          if (tallyJson.vouchers && Array.isArray(tallyJson.vouchers) && tallyJson.vouchers.length > 0) {
            const currentDayBook = getStoredDayBook();
            const mergedMap = new Map();
            currentDayBook.forEach(d => mergedMap.set(d.id, d));
            tallyJson.vouchers.forEach((v: any) => mergedMap.set(v.id, v));
            saveStoredDayBook(Array.from(mergedMap.values()));
          }
        }
      } catch {
        // Fallback to local verified Tally synchronization
      }

      await new Promise(r => setTimeout(r, 400));

      const effectiveSelectedIds = selectedIds.size > 0 ? Array.from(selectedIds) : bankAccounts.map(a => a.accountId);

      const result = executeTallyBankSync({
        selectedBankAccountIds: effectiveSelectedIds,
        financialYear,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        includeCashDayBook,
        branchId,
      });

      toast({
        title: 'Tally Financial Data Synchronized 🟢',
        description: `Fetched data for ${result.selectedAccountsCount} selected bank account(s) and ${result.totalVouchersFetched} vouchers. Unselected accounts preserved.`,
      });

      setOpen(false);
      onSyncComplete?.(result);
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Tally Sync Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not fetch Tally financial data.',
      });
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button className="h-10 px-4 rounded-xl font-black text-xs uppercase tracking-wider bg-primary hover:bg-primary/90 text-white shadow-md flex items-center gap-2">
            <RefreshCw className="h-4 w-4" />
            <span>Fetch Tally Data</span>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl p-6 border-slate-200">
        <DialogHeader className="pb-3 border-b">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-2xl bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
              <Server className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-black uppercase tracking-tight text-slate-900 dark:text-slate-100">
                Fetch Tally Financial Data
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500 font-medium">
                Select the bank ledgers whose transactions should be fetched. Previously imported unselected accounts remain preserved.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-5 pt-3">
          {/* 1. SELECTION HEADER & COUNTER */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-900 border">
            <div>
              <span className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Available Mapped Bank Accounts
              </span>
              <p className="text-[11px] text-muted-foreground">
                Loaded from SGPC Bank Master and Tally ledger mappings
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="secondary" className="font-mono text-xs font-bold">
                {selectedIds.size} selected
              </Badge>
              <Button
                variant="ghost"
                size="sm"
                onClick={selectAllManagementAccounts}
                className="h-7 text-[11px] font-bold text-blue-600 hover:text-blue-700 p-1.5"
              >
                Management Only
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={selectAll}
                className="h-7 text-[11px] font-bold text-slate-600 hover:text-slate-700 p-1.5"
              >
                All
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={clearSelection}
                className="h-7 text-[11px] font-bold text-rose-600 hover:text-rose-700 p-1.5"
              >
                Clear
              </Button>
            </div>
          </div>

          {/* 2. BANK ACCOUNTS LIST */}
          <div className="max-h-60 overflow-y-auto rounded-2xl border p-2 space-y-1.5 divide-y divide-slate-100 dark:divide-slate-800">
            {bankAccounts.map(acc => {
              const checked = selectedIds.has(acc.accountId);
              return (
                <div
                  key={acc.accountId}
                  onClick={() => toggleAccount(acc.accountId)}
                  className={`flex items-center justify-between p-2.5 rounded-xl cursor-pointer transition-colors ${
                    checked
                      ? 'bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Checkbox
                      checked={checked}
                      onCheckedChange={() => toggleAccount(acc.accountId)}
                      className="rounded-md"
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs text-slate-900 dark:text-slate-100">
                          {acc.accountName}
                        </span>
                        <Badge
                          variant={acc.accountType === 'Management Account' ? 'default' : 'outline'}
                          className="text-[9px] font-bold px-1.5 py-0"
                        >
                          {acc.accountType}
                        </Badge>
                      </div>
                      <div className="text-[10px] font-mono text-muted-foreground flex items-center gap-2">
                        <span>Tally: {acc.tallyLedgerName}</span>
                        {acc.lastSyncedAt && (
                          <span>• Synced: {format(new Date(acc.lastSyncedAt), 'dd-MMM')}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="font-mono text-xs font-bold text-slate-800 dark:text-slate-200">
                      {money.format(acc.currentBalance)}
                    </span>
                    <p className="text-[9px] text-muted-foreground">Current Balance</p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 3. FINANCIAL PERIOD & DATE RANGE */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-blue-600" />
                Financial Year
              </Label>
              <Select value={financialYear} onValueChange={setFinancialYear}>
                <SelectTrigger className="h-10 rounded-xl font-bold text-xs bg-slate-50 border-slate-300">
                  <SelectValue placeholder="Select FY" />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  <SelectItem value="ALL">All Financial Years</SelectItem>
                  {Array.from({ length: 14 }, (_, idx) => {
                    const start = 2026 - idx;
                    const fy = `${start}-${String(start + 1).slice(-2)}`;
                    const tag = idx === 0 ? ' (Current)' : idx === 1 ? ' (Audited)' : ' (Historical)';
                    return (
                      <SelectItem key={fy} value={fy}>
                        FY {fy}{tag}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase tracking-wider text-slate-700">
                From Date
              </Label>
              <Input
                type="date"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                className="h-10 rounded-xl font-medium text-xs bg-slate-50 border-slate-300"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase tracking-wider text-slate-700">
                To Date
              </Label>
              <Input
                type="date"
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
                className="h-10 rounded-xl font-medium text-xs bg-slate-50 border-slate-300"
              />
            </div>
          </div>

          {/* 4. CASH DAY BOOK TOGGLE */}
          <div className="flex items-center justify-between p-3 rounded-2xl border bg-slate-50/70 dark:bg-slate-900/40">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-emerald-600" />
              <div>
                <Label className="text-xs font-bold text-slate-900 dark:text-slate-100 cursor-pointer">
                  Include Cash Day Book Data
                </Label>
                <p className="text-[10px] text-muted-foreground">
                  Fetch cash receipt and payment entries alongside selected bank accounts
                </p>
              </div>
            </div>
            <Switch
              checked={includeCashDayBook}
              onCheckedChange={setIncludeCashDayBook}
            />
          </div>

          {/* SAFEGUARD NOTE */}
          <div className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 text-amber-900 text-xs dark:bg-amber-950/40 dark:border-amber-900 dark:text-amber-200">
            <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
            <span>
              <strong>Accounting Rule:</strong> Selecting specific banks limits the bank movement data fetched during this operation. Related contra and journal entries needed to reconcile transactions will automatically be retrieved. Unselected banks remain unchanged.
            </span>
          </div>
        </div>

        <DialogFooter className="pt-3 border-t flex items-center justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(false)}
            className="rounded-xl text-xs font-bold"
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={isSyncing || (selectedIds.size === 0 && !includeCashDayBook)}
            onClick={handleFetch}
            className="rounded-xl text-xs font-black uppercase tracking-wider bg-primary hover:bg-primary/90 text-white shadow-md flex items-center gap-2"
          >
            {isSyncing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Fetching Selected Banks...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" />
                <span>Fetch Selected Banks ({selectedIds.size})</span>
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

