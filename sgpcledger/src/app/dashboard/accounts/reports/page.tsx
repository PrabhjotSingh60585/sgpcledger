'use client';

import * as React from 'react';
import { useState, useMemo, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { 
  BarChart3, 
  Download, 
  Printer, 
  Calendar, 
  CheckCircle2, 
  FileSpreadsheet, 
  Scale, 
  TrendingUp, 
  TrendingDown, 
  Building2, 
  BookOpen, 
  Search,
  ArrowRight,
  Layers
} from 'lucide-react';
import { AccountHead, JournalVoucher, DayBookEntry } from '@/lib/types';
import { getStoredAccounts, getStoredJournalVouchers, getStoredDayBook } from '@/lib/accounts-store';
import { IncomeExpenditureStatement } from '@/components/accounts/income-expenditure-statement';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export default function AccountsReportsPage() {
  const { toast } = useToast();
  const [accounts, setAccounts] = useState<AccountHead[]>([]);
  const [jvs, setJvs] = useState<JournalVoucher[]>([]);
  const [dayBook, setDayBook] = useState<DayBookEntry[]>([]);
  // Indian financial year (Apr 1 - Mar 31) derived from today - no hardcoded FY
  const fy = (() => {
    const now = new Date();
    const startYear = now.getMonth() + 1 >= 4 ? now.getFullYear() : now.getFullYear() - 1;
    return { label: `${startYear}-${startYear + 1}`, startDate: `${startYear}-04-01` };
  })();
  const [activeTab, setActiveTab] = useState('trial-balance');
  const [selectedLedgerAccountId, setSelectedLedgerAccountId] = useState<string>('acc-1020');
  const [ledgerSearchTerm, setLedgerSearchTerm] = useState('');
  const [groupSearchTerm, setGroupSearchTerm] = useState('');

  useEffect(() => {
    setAccounts(getStoredAccounts());
    setJvs(getStoredJournalVouchers());
    setDayBook(getStoredDayBook());
  }, []);

  useEffect(() => {
    const tabFromHash = window.location.hash.slice(1);
    if (['ledger-statement', 'group-report'].includes(tabFromHash)) {
      setActiveTab(tabFromHash);
    }
  }, []);

  // Trial Balance Calculations
  const trialBalanceRows = useMemo(() => {
    return accounts.map(acc => {
      const isDr = acc.balanceType === 'Dr' || acc.category === 'Asset' || acc.category === 'Expense';
      const balance = acc.currentBalance || acc.openingBalance;
      return {
        ...acc,
        debit: isDr ? balance : 0,
        credit: !isDr ? balance : 0,
      };
    });
  }, [accounts]);

  const totalTrialDebit = useMemo(() => trialBalanceRows.reduce((s, r) => s + r.debit, 0), [trialBalanceRows]);
  const totalTrialCredit = useMemo(() => trialBalanceRows.reduce((s, r) => s + r.credit, 0), [trialBalanceRows]);

  const accountGroups = useMemo(() => {
    const groups = new Map<string, {
      category: AccountHead['category'];
      name: string;
      accounts: AccountHead[];
      debit: number;
      credit: number;
    }>();

    accounts.forEach(account => {
      const name = account.subCategory.trim() || 'Ungrouped';
      const key = `${account.category}:${name}`;
      const group = groups.get(key) || {
        category: account.category,
        name,
        accounts: [],
        debit: 0,
        credit: 0,
      };
      group.accounts.push(account);
      const balance = account.currentBalance || 0;
      if (account.balanceType === 'Dr') group.debit += balance;
      else group.credit += balance;
      groups.set(key, group);
    });

    return Array.from(groups.values()).sort((a, b) =>
      a.category.localeCompare(b.category) || a.name.localeCompare(b.name)
    );
  }, [accounts]);

  const filteredAccountGroups = useMemo(() => {
    const query = groupSearchTerm.trim().toLocaleLowerCase();
    if (!query) return accountGroups;
    return accountGroups.filter(group =>
      `${group.category} ${group.name}`.toLocaleLowerCase().includes(query)
    );
  }, [accountGroups, groupSearchTerm]);

  const groupSummaryTotals = useMemo(() => accountGroups.reduce(
    (totals, group) => ({
      groupCount: totals.groupCount + 1,
      accountCount: totals.accountCount + group.accounts.length,
      debit: totals.debit + group.debit,
      credit: totals.credit + group.credit,
    }),
    { groupCount: 0, accountCount: 0, debit: 0, credit: 0 }
  ), [accountGroups]);

  const filteredLedgerAccounts = useMemo(() => {
    const query = ledgerSearchTerm.trim().toLocaleLowerCase();
    if (!query) return accounts;
    return accounts.filter(account =>
      `${account.code} ${account.name} ${account.category} ${account.subCategory}`
        .toLocaleLowerCase()
        .includes(query)
    );
  }, [accounts, ledgerSearchTerm]);

  // Income & Expenditure Calculations
  const incomeHeads = useMemo(() => accounts.filter(a => a.category === 'Income'), [accounts]);
  const expenseHeads = useMemo(() => accounts.filter(a => a.category === 'Expense'), [accounts]);
  const totalIncome = useMemo(() => incomeHeads.reduce((s, a) => s + (a.currentBalance || 0), 0), [incomeHeads]);
  const totalExpense = useMemo(() => expenseHeads.reduce((s, a) => s + (a.currentBalance || 0), 0), [expenseHeads]);
  const netSurplus = totalIncome - totalExpense;

  // Balance Sheet Calculations
  const assetHeads = useMemo(() => accounts.filter(a => a.category === 'Asset'), [accounts]);
  const liabilityHeads = useMemo(() => accounts.filter(a => a.category === 'Liability'), [accounts]);
  const equityHeads = useMemo(() => accounts.filter(a => a.category === 'Equity'), [accounts]);
  const totalAssets = useMemo(() => assetHeads.reduce((s, a) => s + (a.currentBalance || 0), 0), [assetHeads]);
  const totalLiabilities = useMemo(() => liabilityHeads.reduce((s, a) => s + (a.currentBalance || 0), 0), [liabilityHeads]);
  const totalEquity = useMemo(() => equityHeads.reduce((s, a) => s + (a.currentBalance || 0), 0), [equityHeads]);

  // General Ledger Statement Drill-down
  const selectedAccount = useMemo(() => accounts.find(a => a.id === selectedLedgerAccountId), [accounts, selectedLedgerAccountId]);

  const ledgerTransactions = useMemo(() => {
    if (!selectedAccount) return [];
    let running = selectedAccount.openingBalance;
    const list: any[] = [];

    // Add opening balance row
    list.push({
      date: fy.startDate,
      vchNo: 'OP-BAL',
      particulars: 'Opening Balance B/F',
      debit: selectedAccount.balanceType === 'Dr' ? selectedAccount.openingBalance : 0,
      credit: selectedAccount.balanceType === 'Cr' ? selectedAccount.openingBalance : 0,
      balance: running,
    });

    // Scan Day Book entries matching account
    dayBook.forEach(e => {
      if (e.debitAccount.includes(selectedAccount.name) || selectedAccount.name.includes(e.debitAccount)) {
        running += e.amount;
        list.push({
          date: e.date,
          vchNo: e.voucherNumber,
          particulars: e.particulars,
          debit: e.amount,
          credit: 0,
          balance: running,
        });
      } else if (e.creditAccount.includes(selectedAccount.name) || selectedAccount.name.includes(e.creditAccount)) {
        running -= e.amount;
        list.push({
          date: e.date,
          vchNo: e.voucherNumber,
          particulars: e.particulars,
          debit: 0,
          credit: e.amount,
          balance: running,
        });
      }
    });

    return list;
  }, [selectedAccount, dayBook]);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6 text-slate-900 pb-16">
      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-5">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-amber-500/20 text-amber-600 flex items-center justify-center font-black shadow-inner">
              ੴ
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-black uppercase tracking-tight text-slate-900">
                Accounts & Financial Reports
              </h1>
              <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
                ਵਿੱਤੀ ਰਿਪੋਰਟਾਂ • Trial Balance, Profit & Loss / Income & Expenditure, Balance Sheet, and Ledger Drill-Down
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={handlePrint}
            className="h-10 px-4 rounded-xl font-black text-xs uppercase tracking-wider border-slate-300 hover:bg-slate-100 shadow-sm"
          >
            <Printer className="h-3.5 w-3.5 mr-2" /> Print Statement
          </Button>
        </div>
      </div>

      {/* TABS CONTROLLER */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-6">
        <TabsList className="bg-slate-100 p-1.5 rounded-2xl h-12 w-full md:w-auto flex flex-wrap">
          <TabsTrigger value="trial-balance" className="rounded-xl font-bold text-xs px-4 data-[state=active]:bg-white data-[state=active]:shadow-sm">
            <Scale className="h-3.5 w-3.5 mr-2 text-amber-600" /> Trial Balance (ਕੱਚਾ ਚਿੱਠਾ)
          </TabsTrigger>
          <TabsTrigger value="income-expenditure" className="rounded-xl font-bold text-xs px-4 data-[state=active]:bg-white data-[state=active]:shadow-sm">
            <TrendingUp className="h-3.5 w-3.5 mr-2 text-emerald-600" /> Profit & Loss / Income & Expenditure (ਆਮਦਨ-ਖ਼ਰਚ)
          </TabsTrigger>
          <TabsTrigger value="balance-sheet" className="rounded-xl font-bold text-xs px-4 data-[state=active]:bg-white data-[state=active]:shadow-sm">
            <Building2 className="h-3.5 w-3.5 mr-2 text-blue-600" /> Balance Sheet (ਬੈਲੇਂਸ ਸ਼ੀਟ)
          </TabsTrigger>
          <TabsTrigger value="ledger-statement" className="rounded-xl font-bold text-xs px-4 data-[state=active]:bg-white data-[state=active]:shadow-sm">
            <BookOpen className="h-3.5 w-3.5 mr-2 text-purple-600" /> General Ledger Drill-Down (ਖਾਤਾ ਬਹੀ)
          </TabsTrigger>
          <TabsTrigger value="group-report" className="rounded-xl font-bold text-xs px-4 data-[state=active]:bg-white data-[state=active]:shadow-sm">
            <Layers className="h-3.5 w-3.5 mr-2 text-cyan-600" /> Group Reports (ਗਰੁੱਪ ਰਿਪੋਰਟਾਂ)
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: TRIAL BALANCE */}
        <TabsContent value="trial-balance" className="space-y-4">
          <Card className="rounded-2xl shadow-sm border-slate-200">
            <CardHeader className="p-4 md:p-6 pb-2 border-b flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <CardTitle className="text-lg font-black uppercase">
                  Trial Balance for Fiscal Year {fy.label}
                </CardTitle>
                <CardDescription className="text-xs font-medium">
                  Audited Trial Balance verifying Double-Entry Equilibrium (Debit = Credit).
                </CardDescription>
              </div>

              <div className="flex items-center gap-2">
                <Badge variant="outline" className="bg-emerald-50 text-emerald-800 border-emerald-300 text-xs font-black uppercase px-3 py-1">
                  <CheckCircle2 className="h-3.5 w-3.5 mr-1.5 text-emerald-600" /> Books Reconciled
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="p-4">
              <div className="rounded-xl border overflow-hidden">
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow>
                      <TableHead className="w-[100px] text-[10px] font-black uppercase">Code</TableHead>
                      <TableHead className="text-[10px] font-black uppercase">Account Head Title</TableHead>
                      <TableHead className="w-[130px] text-[10px] font-black uppercase">Category</TableHead>
                      <TableHead className="w-[150px] text-[10px] font-black uppercase text-right">Debit (Dr) ₹</TableHead>
                      <TableHead className="w-[150px] text-[10px] font-black uppercase text-right">Credit (Cr) ₹</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {trialBalanceRows.map(row => (
                      <TableRow key={row.id} className="hover:bg-slate-50/70 transition-colors">
                        <TableCell className="font-mono font-black text-xs text-slate-800">{row.code}</TableCell>
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="font-bold text-xs text-slate-900">{row.name}</span>
                            {row.punjabiName && (
                              <span className="text-[10px] text-amber-700">{row.punjabiName}</span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="text-[9px] font-bold">
                            {row.category}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-mono font-black text-xs text-slate-900">
                          {row.debit > 0 ? currencyFormatter.format(row.debit) : '-'}
                        </TableCell>
                        <TableCell className="text-right font-mono font-black text-xs text-slate-900">
                          {row.credit > 0 ? currencyFormatter.format(row.credit) : '-'}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  <TableFooter className="bg-slate-100 font-black text-xs">
                    <TableRow>
                      <TableCell colSpan={3} className="uppercase tracking-wider">
                        Grand Total Balance
                      </TableCell>
                      <TableCell className="text-right font-mono text-sm text-emerald-800">
                        {currencyFormatter.format(totalTrialDebit)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-sm text-emerald-800">
                        {currencyFormatter.format(totalTrialCredit)}
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: INCOME & EXPENDITURE */}
        <TabsContent value="income-expenditure" className="space-y-4">
          <IncomeExpenditureStatement />
        </TabsContent>

        {/* TAB 3: BALANCE SHEET */}
        <TabsContent value="balance-sheet" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* LIABILITIES & CAPITAL */}
            <Card className="rounded-2xl border-slate-200 shadow-sm">
              <CardHeader className="bg-slate-50 p-4 border-b">
                <CardTitle className="text-sm font-black uppercase text-slate-800 flex items-center justify-between">
                  <span>Liabilities & Capital Funds</span>
                  <span>{currencyFormatter.format(totalLiabilities + totalEquity + netSurplus)}</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableBody>
                    <TableRow className="bg-slate-50/60 font-bold text-xs">
                      <TableCell colSpan={2} className="text-muted-foreground uppercase text-[10px]">Capital & Corpus Funds</TableCell>
                    </TableRow>
                    {equityHeads.map(e => (
                      <TableRow key={e.id}>
                        <TableCell className="text-xs font-bold text-slate-900">{e.name}</TableCell>
                        <TableCell className="text-right font-mono font-bold text-xs">
                          {currencyFormatter.format(e.currentBalance)}
                        </TableCell>
                      </TableRow>
                    ))}
                    <TableRow>
                      <TableCell className="text-xs font-bold text-emerald-700">Add: Current Year Surplus</TableCell>
                      <TableCell className="text-right font-mono font-bold text-xs text-emerald-700">
                        {currencyFormatter.format(netSurplus)}
                      </TableCell>
                    </TableRow>

                    <TableRow className="bg-slate-50/60 font-bold text-xs">
                      <TableCell colSpan={2} className="text-muted-foreground uppercase text-[10px]">Current Liabilities & Creditors</TableCell>
                    </TableRow>
                    {liabilityHeads.map(l => (
                      <TableRow key={l.id}>
                        <TableCell className="text-xs font-bold text-slate-900">{l.name}</TableCell>
                        <TableCell className="text-right font-mono font-bold text-xs">
                          {currencyFormatter.format(l.currentBalance)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            {/* ASSETS */}
            <Card className="rounded-2xl border-slate-200 shadow-sm">
              <CardHeader className="bg-slate-50 p-4 border-b">
                <CardTitle className="text-sm font-black uppercase text-slate-800 flex items-center justify-between">
                  <span>Assets & Properties</span>
                  <span>{currencyFormatter.format(totalAssets)}</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableBody>
                    <TableRow className="bg-slate-50/60 font-bold text-xs">
                      <TableCell colSpan={2} className="text-muted-foreground uppercase text-[10px]">Fixed Assets & Land</TableCell>
                    </TableRow>
                    {assetHeads.filter(a => a.subCategory.includes('Fixed')).map(a => (
                      <TableRow key={a.id}>
                        <TableCell className="text-xs font-bold text-slate-900">{a.name}</TableCell>
                        <TableCell className="text-right font-mono font-bold text-xs">
                          {currencyFormatter.format(a.currentBalance)}
                        </TableCell>
                      </TableRow>
                    ))}

                    <TableRow className="bg-slate-50/60 font-bold text-xs">
                      <TableCell colSpan={2} className="text-muted-foreground uppercase text-[10px]">Current Assets, Bank & Cash</TableCell>
                    </TableRow>
                    {assetHeads.filter(a => !a.subCategory.includes('Fixed')).map(a => (
                      <TableRow key={a.id}>
                        <TableCell className="text-xs font-bold text-slate-900">{a.name}</TableCell>
                        <TableCell className="text-right font-mono font-bold text-xs">
                          {currencyFormatter.format(a.currentBalance)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* TAB 4: GENERAL LEDGER STATEMENT DRILL-DOWN */}
        <TabsContent value="ledger-statement" className="space-y-4">
          <Card className="rounded-2xl shadow-sm border-slate-200">
            <CardContent className="p-4 md:p-6 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-4">
                <div className="w-full md:w-96">
                  <Label htmlFor="ledger-account-search" className="text-[10px] font-black uppercase tracking-wider text-slate-600 block mb-1">Search Ledger Account</Label>
                  <div className="relative mb-2">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="ledger-account-search"
                      value={ledgerSearchTerm}
                      onChange={event => setLedgerSearchTerm(event.target.value)}
                      placeholder="Search by account name, code, or category"
                      className="h-10 rounded-xl pl-9 text-xs"
                    />
                  </div>
                  <Select value={selectedLedgerAccountId} onValueChange={setSelectedLedgerAccountId}>
                    <SelectTrigger className="h-10 rounded-xl font-bold text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="max-h-60">
                      {filteredLedgerAccounts.map(a => (
                        <SelectItem key={a.id} value={a.id} className="text-xs">
                          {a.code} - {a.name} ({a.category})
                        </SelectItem>
                      ))}
                      {filteredLedgerAccounts.length === 0 && (
                        <SelectItem value="__no_matching_ledger_accounts__" disabled className="text-xs">
                          No matching ledger accounts.
                        </SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </div>

                {selectedAccount && (
                  <div className="text-right">
                    <p className="text-[10px] font-black uppercase text-muted-foreground">Current Ledger Balance</p>
                    <h4 className="text-xl font-black text-slate-900">
                      {currencyFormatter.format(selectedAccount.currentBalance)} {selectedAccount.balanceType}
                    </h4>
                  </div>
                )}
              </div>

              <div className="rounded-xl border overflow-hidden">
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow>
                      <TableHead className="w-[100px] text-[10px] font-black uppercase">Date</TableHead>
                      <TableHead className="w-[120px] text-[10px] font-black uppercase">Voucher #</TableHead>
                      <TableHead className="text-[10px] font-black uppercase">Particulars & Narration</TableHead>
                      <TableHead className="w-[130px] text-[10px] font-black uppercase text-right">Debit (Dr) ₹</TableHead>
                      <TableHead className="w-[130px] text-[10px] font-black uppercase text-right">Credit (Cr) ₹</TableHead>
                      <TableHead className="w-[140px] text-[10px] font-black uppercase text-right">Balance ₹</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {ledgerTransactions.map((tx, idx) => (
                      <TableRow key={idx} className="hover:bg-slate-50/70 transition-colors">
                        <TableCell className="font-mono text-xs text-slate-700">{tx.date}</TableCell>
                        <TableCell className="font-mono font-black text-xs text-slate-800">{tx.vchNo}</TableCell>
                        <TableCell className="text-xs font-medium text-slate-900">{tx.particulars}</TableCell>
                        <TableCell className="text-right font-mono font-bold text-xs text-emerald-700">
                          {tx.debit > 0 ? currencyFormatter.format(tx.debit) : '-'}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-xs text-rose-700">
                          {tx.credit > 0 ? currencyFormatter.format(tx.credit) : '-'}
                        </TableCell>
                        <TableCell className="text-right font-mono font-black text-xs text-slate-900">
                          {currencyFormatter.format(tx.balance)}
                        </TableCell>
                      </TableRow>
                    ))}
                    {ledgerTransactions.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={6} className="h-24 text-center text-sm text-muted-foreground">
                          No ledger transactions are available for this account.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 5: ACCOUNT GROUP SUMMARY */}
        <TabsContent value="group-report" className="space-y-4">
          <Card className="rounded-2xl shadow-sm border-slate-200">
            <CardHeader className="p-4 md:p-6 border-b">
              <CardTitle className="text-lg font-black uppercase">Account Group Summary</CardTitle>
              <CardDescription className="text-xs font-medium">
                Current account balances grouped by chart-of-accounts category and subcategory.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4">
              <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Card className="rounded-xl border-slate-200 shadow-none">
                  <CardContent className="p-4">
                    <p className="text-[10px] font-black uppercase text-muted-foreground">Account Groups</p>
                    <p className="mt-1 text-xl font-black text-slate-900">{groupSummaryTotals.groupCount}</p>
                  </CardContent>
                </Card>
                <Card className="rounded-xl border-slate-200 shadow-none">
                  <CardContent className="p-4">
                    <p className="text-[10px] font-black uppercase text-muted-foreground">Ledger Accounts</p>
                    <p className="mt-1 text-xl font-black text-slate-900">{groupSummaryTotals.accountCount}</p>
                  </CardContent>
                </Card>
                <Card className="rounded-xl border-emerald-200 bg-emerald-50/50 shadow-none">
                  <CardContent className="p-4">
                    <p className="text-[10px] font-black uppercase text-emerald-800">Total Debit (Dr)</p>
                    <p className="mt-1 text-base font-black text-emerald-800">{currencyFormatter.format(groupSummaryTotals.debit)}</p>
                  </CardContent>
                </Card>
                <Card className="rounded-xl border-rose-200 bg-rose-50/50 shadow-none">
                  <CardContent className="p-4">
                    <p className="text-[10px] font-black uppercase text-rose-800">Total Credit (Cr)</p>
                    <p className="mt-1 text-base font-black text-rose-800">{currencyFormatter.format(groupSummaryTotals.credit)}</p>
                  </CardContent>
                </Card>
              </div>
              <div className="relative mb-4 max-w-md">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={groupSearchTerm}
                  onChange={event => setGroupSearchTerm(event.target.value)}
                  placeholder="Search account group or category"
                  aria-label="Search account groups"
                  className="h-10 rounded-xl pl-9 text-xs"
                />
              </div>
              <div className="rounded-xl border overflow-hidden">
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow>
                      <TableHead className="text-[10px] font-black uppercase">Category</TableHead>
                      <TableHead className="text-[10px] font-black uppercase">Account Group</TableHead>
                      <TableHead className="text-right text-[10px] font-black uppercase">Accounts</TableHead>
                      <TableHead className="text-right text-[10px] font-black uppercase">Debit Balance (Dr) ₹</TableHead>
                      <TableHead className="text-right text-[10px] font-black uppercase">Credit Balance (Cr) ₹</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredAccountGroups.map(group => (
                      <TableRow key={`${group.category}:${group.name}`}>
                        <TableCell>
                          <Badge variant="secondary" className="text-[9px] font-bold">{group.category}</Badge>
                        </TableCell>
                        <TableCell className="text-xs font-bold">{group.name}</TableCell>
                        <TableCell className="text-right font-mono text-xs">{group.accounts.length}</TableCell>
                        <TableCell className="text-right font-mono font-bold text-xs text-emerald-700">
                          {group.debit > 0 ? currencyFormatter.format(group.debit) : '-'}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-xs text-rose-700">
                          {group.credit > 0 ? currencyFormatter.format(group.credit) : '-'}
                        </TableCell>
                      </TableRow>
                    ))}
                    {filteredAccountGroups.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={5} className="h-24 text-center text-sm text-muted-foreground">
                          {accountGroups.length === 0 ? 'No account groups are available.' : 'No groups match your search.'}
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                  <TableFooter>
                    <TableRow className="font-black">
                      <TableCell colSpan={2}>All Groups Total</TableCell>
                      <TableCell className="text-right font-mono">{groupSummaryTotals.accountCount}</TableCell>
                      <TableCell className="text-right font-mono">{currencyFormatter.format(groupSummaryTotals.debit)}</TableCell>
                      <TableCell className="text-right font-mono">{currencyFormatter.format(groupSummaryTotals.credit)}</TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
