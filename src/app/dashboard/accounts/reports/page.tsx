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
} from 'lucide-react';
import { AccountHead, JournalVoucher, DayBookEntry } from '@/lib/types';
import { getStoredAccounts, getStoredJournalVouchers, saveStoredJournalVouchers, getStoredDayBook } from '@/lib/accounts-store';
import { IncomeExpenditureStatement } from '@/components/accounts/income-expenditure-statement';
import { isDayBookEntryIncludedInFinancialReports } from '@/lib/day-book-report-eligibility';
import * as XLSX from 'xlsx';
import { v4 as uuidv4 } from 'uuid';
import Link from 'next/link';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { useFirestore } from '@/firebase';
import { useData } from '@/context/data-context';
import { useFinancialYear } from '@/context/financial-year-context';
import { resolveAuthenticatedBranchName, useReportContext } from '@/lib/reporting';
import type { UniversalReportPayload, ReportColumn, ReportKpi } from '@/lib/reporting';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export default function AccountsReportsPage() {
  const { toast } = useToast();
  const { exportPdf, exportExcel } = useReportContext();
  const db = useFirestore();
  const { currentUserProfile, currentBranchId, branches } = useData();
  const { selectedFinancialYear, setSelectedFinancialYear } = useFinancialYear();
  type ServerJournalLine = { accountId: string; debit: number; credit: number; narration?: string };
  type ServerJournal = { id: string; branchId: string; accountingDate: string; narration: string; sourceModule: string; sourceRecordId: string; status: string; lines: ServerJournalLine[]; totalDebit: number; totalCredit: number };
  const [serverJournalEntries, setServerJournalEntries] = useState<ServerJournal[]>([]);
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
  const reportFiscalYear = selectedFinancialYear;
  const [reportMonth, setReportMonth] = useState('ALL');
  const [reportFromDate, setReportFromDate] = useState('');
  const [reportToDate, setReportToDate] = useState('');
  const [showZeroBalance, setShowZeroBalance] = useState(false);
  const [trialBalanceSearchTerm, setTrialBalanceSearchTerm] = useState('');
  const [trialBalanceCategory, setTrialBalanceCategory] = useState('ALL');
  const [balanceSheetCategory, setBalanceSheetCategory] = useState('ALL');
  const [selectedLedgerAccountId, setSelectedLedgerAccountId] = useState<string>('acc-1020');
  const [ledgerSearchTerm, setLedgerSearchTerm] = useState('');
  const [ledgerCategory, setLedgerCategory] = useState('ALL');
  const [groupSearchTerm, setGroupSearchTerm] = useState('');
  const ledgerStatementFileRef = React.useRef<HTMLInputElement>(null);
  const [parsedLedgerRows, setParsedLedgerRows] = useState<Array<{ date: string; voucherNo: string; particulars: string; debit: number; credit: number; reference?: string }>>([]);
  const [ledgerImportFileName, setLedgerImportFileName] = useState('');

  const reportFiscalYearOptions = useMemo(() => {
    const currentStartYear = Number(fy.label.slice(0, 4));
    return [
      { value: 'ALL', label: 'All financial years' },
      ...Array.from({ length: 12 }, (_, index) => {
        const startYear = currentStartYear - index;
        return { value: `${startYear}-${startYear + 1}`, label: `FY ${startYear}-${String(startYear + 1).slice(-2)}` };
      }),
    ];
  }, [fy.label]);
  const reportPeriod = useMemo(() => {
    const formatLocalDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const today = formatLocalDate(new Date());
    const selectedStartYear = Number(reportFiscalYear.slice(0, 4));
    let startDate = reportFiscalYear === 'ALL' ? '0001-01-01' : `${selectedStartYear}-04-01`;
    let endDate = reportFiscalYear === 'ALL' ? today : `${selectedStartYear + 1}-03-31`;
    if (reportFiscalYear !== 'ALL' && reportMonth !== 'ALL') {
      const [yearText, monthText] = reportMonth.split('-');
      const year = Number(yearText);
      const month = Number(monthText);
      startDate = `${yearText}-${monthText}-01`;
      const monthEnd = formatLocalDate(new Date(year, month, 0));
      endDate = monthEnd > today ? today : monthEnd;
    } else if (endDate > today) {
      endDate = today;
    }
    return {
      startDate: reportFromDate || startDate,
      endDate: reportToDate || endDate,
      label: reportMonth !== 'ALL' ? reportMonth : reportFiscalYear,
    };
  }, [reportFiscalYear, reportMonth, reportFromDate, reportToDate]);
  const reportMonthOptions = useMemo(() => {
    if (reportFiscalYear === 'ALL') return [];
    const startYear = Number(reportFiscalYear.slice(0, 4));
    return Array.from({ length: 12 }, (_, index) => {
      const month = (index + 3) % 12 + 1;
      const year = month >= 4 ? startYear : startYear + 1;
      const value = `${year}-${String(month).padStart(2, '0')}`;
      return { value, label: new Date(year, month - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) };
    });
  }, [reportFiscalYear]);

  useEffect(() => {
    setAccounts(getStoredAccounts());
    setJvs(getStoredJournalVouchers());
    setDayBook(getStoredDayBook());
  }, []);

  // Pull server-posted journals into the same reports as legacy local vouchers.
  // Branch users are always scoped to their active branch; central audit roles
  // may review institution-wide posted entries.
  useEffect(() => {
    if (!db) {
      setServerJournalEntries([]);
      return;
    }
    const role = String(currentUserProfile?.role || '').toLowerCase();
    const canReadAllBranches = ['superadmin', 'super-admin', 'admin', 'auditor', 'executive', 'secretary_education', 'assistant_director'].includes(role);
    if (!canReadAllBranches && !currentBranchId) {
      setServerJournalEntries([]);
      return;
    }
    const journalsQuery = canReadAllBranches
      ? collection(db, 'accounting_journal_entries')
      : query(collection(db, 'accounting_journal_entries'), where('branchId', '==', currentBranchId));
    return onSnapshot(journalsQuery, (snapshot) => {
      const rows: ServerJournal[] = snapshot.docs.map((entryDoc) => {
        const value = entryDoc.data() as Record<string, any>;
        const lines = Array.isArray(value.lines) ? value.lines.map((line: any) => ({
          accountId: String(line.accountId || ''),
          debit: Number(line.debit || 0),
          credit: Number(line.credit || 0),
          narration: String(line.narration || ''),
        })) : [];
        return {
          id: entryDoc.id,
          status: String(value.status || ''),
          branchId: String(value.branchId || ''),
          accountingDate: String(value.accountingDate || ''),
          narration: String(value.narration || ''),
          sourceModule: String(value.sourceModule || ''),
          sourceRecordId: String(value.sourceRecordId || ''),
          lines,
          totalDebit: Number(value.totalDebit || 0),
          totalCredit: Number(value.totalCredit || 0),
        };
      }).filter((entry) => entry.status === 'posted' && entry.lines.length > 0 && entry.totalDebit > 0 && Math.abs(entry.totalDebit - entry.totalCredit) < 0.005);
      setServerJournalEntries(rows);
    }, (error) => {
      console.error('[Accounts reports] Could not load server-posted journals', error);
      setServerJournalEntries([]);
      toast({ title: 'Accounting sync unavailable', description: 'Server-posted journals could not be loaded. Local report data is still available.', variant: 'destructive' });
    });
  }, [db, currentUserProfile?.role, currentBranchId, toast]);

  useEffect(() => {
    const tabFromHash = window.location.hash.slice(1);
    if (tabFromHash === 'ledger-statement') {
      setActiveTab(tabFromHash);
    }
  }, []);

  // Trial Balance Calculations
  const trialBalanceRows = useMemo(() => {
    return accounts.map(acc => {
      const openingSide = acc.openingBalanceType || acc.balanceType;
      let signedBalance = (openingSide === 'Dr' ? 1 : -1) * Math.abs(acc.openingBalance || 0);
      jvs.filter(voucher => (voucher.status === 'Posted' || voucher.status === 'Approved') && voucher.date <= reportPeriod.endDate)
        .forEach(voucher => voucher.entries.filter(entry => entry.accountId === acc.id).forEach(entry => {
          signedBalance += entry.debit - entry.credit;
        }));
      serverJournalEntries.filter(journal => journal.accountingDate <= reportPeriod.endDate).forEach(journal => {
        journal.lines.filter(line => line.accountId === acc.id).forEach(line => {
          signedBalance += line.debit - line.credit;
        });
      });
      dayBook.filter(entry => isDayBookEntryIncludedInFinancialReports(entry) && entry.date <= reportPeriod.endDate).forEach(entry => {
        const isDebit = entry.debitAccount.trim().toLowerCase() === acc.name.trim().toLowerCase();
        const isCredit = entry.creditAccount.trim().toLowerCase() === acc.name.trim().toLowerCase();
        if (isDebit) signedBalance += entry.amount;
        if (isCredit) signedBalance -= entry.amount;
      });
      return {
        ...acc,
        debit: Math.max(0, Number(signedBalance.toFixed(2))),
        credit: Math.max(0, Number((-signedBalance).toFixed(2))),
      };
    });
  }, [accounts, dayBook, jvs, serverJournalEntries, reportPeriod.endDate]);

  const filteredTrialBalanceRows = useMemo(() => {
    const needle = trialBalanceSearchTerm.trim().toLocaleLowerCase();
    return trialBalanceRows.filter((row) => {
      const matchesSearch = !needle || `${row.code} ${row.name} ${row.punjabiName || ''} ${row.category}`.toLocaleLowerCase().includes(needle);
      const matchesCategory = trialBalanceCategory === 'ALL' || row.category === trialBalanceCategory ||
        (trialBalanceCategory === 'BANK_ACCOUNTS' && row.category === 'Asset' && row.subCategory.trim().toLowerCase() === 'bank accounts');
      const isZero = Math.abs(row.debit) < 0.005 && Math.abs(row.credit) < 0.005;
      return matchesSearch && matchesCategory && (showZeroBalance || !isZero);
    });
  }, [trialBalanceRows, trialBalanceSearchTerm, trialBalanceCategory, showZeroBalance]);

  const filteredTrialDebit = useMemo(() => filteredTrialBalanceRows.reduce((sum, row) => sum + row.debit, 0), [filteredTrialBalanceRows]);
  const filteredTrialCredit = useMemo(() => filteredTrialBalanceRows.reduce((sum, row) => sum + row.credit, 0), [filteredTrialBalanceRows]);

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
    return accounts.filter(account =>
      (ledgerCategory === 'ALL' || account.category === ledgerCategory ||
        (ledgerCategory === 'BANK_ACCOUNTS' && account.category === 'Asset' && account.subCategory.trim().toLowerCase() === 'bank accounts')) &&
      (!query || `${account.code} ${account.name} ${account.category} ${account.subCategory}`
        .toLocaleLowerCase()
        .includes(query))
    );
  }, [accounts, ledgerSearchTerm, ledgerCategory]);

  // Income & Expenditure Calculations
  const incomeHeads = useMemo(() => accounts.filter(a => a.category === 'Income'), [accounts]);
  const expenseHeads = useMemo(() => accounts.filter(a => a.category === 'Expense'), [accounts]);
  const totalIncome = useMemo(() => incomeHeads.reduce((s, a) => s + (a.currentBalance || 0), 0), [incomeHeads]);
  const totalExpense = useMemo(() => expenseHeads.reduce((s, a) => s + (a.currentBalance || 0), 0), [expenseHeads]);
  const netSurplus = totalIncome - totalExpense;

  // Balance Sheet Calculations
  const periodAccounts = useMemo(() => trialBalanceRows.map((account) => ({
    ...account,
    currentBalance: Math.abs(account.debit - account.credit),
    balanceType: account.debit >= account.credit ? 'Dr' as const : 'Cr' as const,
  })), [trialBalanceRows]);
  const assetHeads = useMemo(() => periodAccounts.filter(a => a.category === 'Asset'), [periodAccounts]);
  const liabilityHeads = useMemo(() => periodAccounts.filter(a => a.category === 'Liability'), [periodAccounts]);
  const equityHeads = useMemo(() => periodAccounts.filter(a => a.category === 'Equity'), [periodAccounts]);
  const filteredAssetHeads = useMemo(() => assetHeads.filter((account) =>
    (balanceSheetCategory === 'ALL' || balanceSheetCategory === 'Asset' || balanceSheetCategory === 'BANK_ACCOUNTS') &&
    (balanceSheetCategory !== 'BANK_ACCOUNTS' || account.subCategory.trim().toLowerCase() === 'bank accounts')
  ), [assetHeads, balanceSheetCategory]);
  const filteredLiabilityHeads = useMemo(() => balanceSheetCategory === 'ALL' || balanceSheetCategory === 'Liability' ? liabilityHeads : [], [liabilityHeads, balanceSheetCategory]);
  const filteredEquityHeads = useMemo(() => balanceSheetCategory === 'ALL' || balanceSheetCategory === 'Equity' ? equityHeads : [], [equityHeads, balanceSheetCategory]);
  const filteredAssetsTotal = useMemo(() => filteredAssetHeads.reduce((sum, account) => sum + (account.currentBalance || 0), 0), [filteredAssetHeads]);
  const filteredLiabilitiesTotal = useMemo(() => filteredLiabilityHeads.reduce((sum, account) => sum + (account.currentBalance || 0), 0), [filteredLiabilityHeads]);
  const filteredEquityTotal = useMemo(() => filteredEquityHeads.reduce((sum, account) => sum + (account.currentBalance || 0), 0), [filteredEquityHeads]);

  // General Ledger Statement Drill-down
  const selectedAccount = useMemo(() => accounts.find(a => a.id === selectedLedgerAccountId), [accounts, selectedLedgerAccountId]);

  const ledgerTransactions = useMemo(() => {
    if (!selectedAccount) return [];
    const debitNormal = selectedAccount.category === 'Asset' || selectedAccount.category === 'Expense';
    const normalSide: 'Dr' | 'Cr' = debitNormal ? 'Dr' : 'Cr';
    const openingSide = selectedAccount.openingBalanceType || selectedAccount.balanceType;
    const signedOpening = openingSide === normalSide ? selectedAccount.openingBalance : -selectedAccount.openingBalance;
    const list: Array<{ date: string; vchNo: string; particulars: string; debit: number; credit: number; balance: number; order: number }> = [];

    // General Ledger is built from posted journal lines and legacy Day Book entries.
    // Only match Day Book names exactly to avoid accidental partial-name collisions.
    jvs.filter(jv => (jv.status === 'Posted' || jv.status === 'Approved') && jv.date <= reportPeriod.endDate).forEach(jv => {
      jv.entries.filter(entry => entry.accountId === selectedAccount.id).forEach(entry => {
        const signed = debitNormal ? entry.debit - entry.credit : entry.credit - entry.debit;
        list.push({
          date: jv.date,
          vchNo: jv.voucherNumber,
          particulars: [jv.narration, entry.particulars].filter(Boolean).join(' — '),
          debit: entry.debit,
          credit: entry.credit,
          balance: 0,
          order: 0,
        });
        list[list.length - 1].balance = signed;
      });
    });

    serverJournalEntries.filter(entry => entry.accountingDate <= reportPeriod.endDate).forEach(journal => {
      journal.lines.filter(line => line.accountId === selectedAccount.id).forEach(line => {
        list.push({
          date: journal.accountingDate,
          vchNo: `AUTO-${journal.id}`,
          particulars: [journal.narration, line.narration, `Source: ${journal.sourceModule} / ${journal.sourceRecordId}`, `Branch: ${journal.branchId}`].filter(Boolean).join(' — '),
          debit: line.debit,
          credit: line.credit,
          balance: debitNormal ? line.debit - line.credit : line.credit - line.debit,
          order: 1,
        });
      });
    });

    dayBook.filter(entry => isDayBookEntryIncludedInFinancialReports(entry) && entry.date <= reportPeriod.endDate).forEach(entry => {
      const isDebit = entry.debitAccount.trim().toLowerCase() === selectedAccount.name.trim().toLowerCase();
      const isCredit = entry.creditAccount.trim().toLowerCase() === selectedAccount.name.trim().toLowerCase();
      if (!isDebit && !isCredit) return;
      const debit = isDebit ? entry.amount : 0;
      const credit = isCredit ? entry.amount : 0;
      list.push({
        date: entry.date,
        vchNo: entry.voucherNumber,
        particulars: entry.particulars,
        debit,
        credit,
        balance: debitNormal ? debit - credit : credit - debit,
        order: 0,
      });
    });

    list.sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order || a.vchNo.localeCompare(b.vchNo));
    let running = signedOpening;
    const periodTransactions: Array<(typeof list)[number] & { balanceSide: 'Dr' | 'Cr' }> = [];
    list.forEach((tx) => {
      if (tx.date < reportPeriod.startDate) {
        running += tx.balance;
        return;
      }
      if (tx.date > reportPeriod.endDate) return;
      running += tx.balance;
      periodTransactions.push({
        ...tx,
        balance: Math.abs(running),
        balanceSide: running >= 0 ? normalSide : (normalSide === 'Dr' ? 'Cr' : 'Dr'),
      });
    });
    const openingRow = {
      date: reportPeriod.startDate,
      vchNo: 'OP-BAL',
      particulars: 'Opening Balance B/F',
      debit: running >= 0 ? Math.abs(running) : 0,
      credit: running < 0 ? Math.abs(running) : 0,
      balance: Math.abs(running),
      balanceSide: running >= 0 ? normalSide : (normalSide === 'Dr' ? 'Cr' : 'Dr'),
      order: -1,
    };
    return [openingRow, ...periodTransactions];
  }, [selectedAccount, dayBook, jvs, serverJournalEntries, reportPeriod.startDate, reportPeriod.endDate]);

  const parseLedgerStatement = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rawRows: Record<string, any>[] = XLSX.utils.sheet_to_json(sheet, { defval: '' });
      if (!rawRows.length) throw new Error('The selected file has no data rows.');
      const normalize = (value: unknown) => String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
      const read = (row: Record<string, any>, aliases: string[]) => {
        const key = Object.keys(row).find((candidate) => aliases.includes(normalize(candidate)));
        return key ? row[key] : '';
      };
      const amount = (value: unknown) => {
        if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
        const raw = String(value ?? '').replace(/[₹,$\s]/g, '').replace(/\((.*)\)/, '-$1');
        const parsed = Number(raw);
        return Number.isFinite(parsed) ? parsed : 0;
      };
      const date = (value: unknown) => {
        if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10);
        if (typeof value === 'number') {
          const serial = XLSX.SSF.parse_date_code(value);
          return serial ? `${serial.y}-${String(serial.m).padStart(2, '0')}-${String(serial.d).padStart(2, '0')}` : '';
        }
        const text = String(value ?? '').trim();
        const match = text.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/);
        if (match) {
          const year = Number(match[3].length === 2 ? `20${match[3]}` : match[3]);
          return `${year}-${String(Number(match[2])).padStart(2, '0')}-${String(Number(match[1])).padStart(2, '0')}`;
        }
        const parsed = new Date(text);
        return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString().slice(0, 10);
      };
      const rows = rawRows.map((row, index) => {
        const debit = Math.abs(amount(read(row, ['debit', 'debitamount', 'dr', 'dramount'])));
        const credit = Math.abs(amount(read(row, ['credit', 'creditamount', 'cr', 'cramount'])));
        const rawAmount = Math.abs(amount(read(row, ['amount', 'transactionamount', 'value'])));
        const side = normalize(read(row, ['type', 'entrytype', 'drcr', 'debitcredit']));
        const resolvedDebit = debit || (rawAmount && ['dr', 'debit'].includes(side) ? rawAmount : 0);
        const resolvedCredit = credit || (rawAmount && ['cr', 'credit'].includes(side) ? rawAmount : 0);
        return {
          date: date(read(row, ['date', 'transactiondate', 'voucherdate', 'postingdate'])),
          voucherNo: String(read(row, ['voucherno', 'vouchernumber', 'voucher', 'refno', 'referenceno']) || `GL-IMPORT-${index + 1}`).trim(),
          particulars: String(read(row, ['particulars', 'narration', 'description', 'details', 'accounthead', 'ledgername']) || 'Imported ledger statement row').trim(),
          debit: resolvedDebit,
          credit: resolvedCredit,
          reference: String(read(row, ['reference', 'referenceno', 'chequeno', 'transactionid']) || '').trim(),
        };
      }).filter((row) => row.date && row.debit + row.credit > 0);
      if (!rows.length) throw new Error('No transaction rows detected. Include Date, Particulars/Narration, and Debit/Credit columns (or Amount plus Dr/Cr).');
      rows.sort((a, b) => a.date.localeCompare(b.date));
      setParsedLedgerRows(rows);
      setLedgerImportFileName(file.name);
      toast({ title: 'Ledger Statement Parsed', description: `${rows.length} rows are ready for review. They will be saved as draft vouchers, not posted automatically.` });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Statement Parse Failed', description: error?.message || 'Could not parse this ledger statement.' });
    } finally {
      event.target.value = '';
    }
  };

  const importLedgerRowsAsDraftVouchers = () => {
    if (!selectedAccount || parsedLedgerRows.length === 0) {
      toast({ variant: 'destructive', title: 'Select Ledger Account', description: 'Select the ledger account represented by this statement before importing.' });
      return;
    }
    const newVouchers: JournalVoucher[] = parsedLedgerRows.map((row, index) => {
      const amount = Math.max(row.debit, row.credit);
      const selectedIsDebit = row.debit > 0;
      const counterpart = accounts.find((account) =>
        account.name.toLowerCase() === row.particulars.toLowerCase() ||
        account.code.toLowerCase() === row.particulars.toLowerCase()
      );
      const selectedLine = {
        id: uuidv4(), accountId: selectedAccount.id, accountName: selectedAccount.name, accountCode: selectedAccount.code,
        debit: selectedIsDebit ? amount : 0, credit: selectedIsDebit ? 0 : amount, particulars: row.particulars,
      };
      const counterpartLine = {
        id: uuidv4(), accountId: counterpart?.id || 'import-review-counterpart',
        accountName: counterpart?.name || 'Unmapped Statement Counterpart — Review Required',
        accountCode: counterpart?.code || 'REVIEW', debit: selectedIsDebit ? 0 : amount, credit: selectedIsDebit ? amount : 0,
        particulars: row.particulars,
      };
      return {
        id: uuidv4(), voucherNumber: `GLIMP-${row.date.replace(/-/g, '')}-${String(index + 1).padStart(4, '0')}`,
        date: row.date, referenceNumber: row.reference || row.voucherNo,
        narration: `General Ledger Statement Import (${ledgerImportFileName}): ${row.particulars}`,
        entries: [selectedLine, counterpartLine], totalDebit: amount, totalCredit: amount,
        status: 'Draft', preparedBy: 'General Ledger Statement Import', createdAt: new Date().toISOString(),
      } as JournalVoucher;
    });
    const updated = [...newVouchers, ...jvs];
    saveStoredJournalVouchers(updated);
    setJvs(updated);
    setParsedLedgerRows([]);
    setLedgerImportFileName('');
    toast({ title: 'Draft Vouchers Created', description: `${newVouchers.length} balanced draft vouchers created. Review and map counterpart accounts before posting.` });
  };

  const resolvedBranch = useMemo(() => {
    return resolveAuthenticatedBranchName(currentUserProfile, branches, currentBranchId);
  }, [currentUserProfile, branches, currentBranchId]);

  const resolvedBranchName = resolvedBranch.name;

  const handleExportExcel = async () => {
    try {
      if (activeTab === 'trial-balance') {
        const columns: ReportColumn[] = [
          { id: 'code', header: 'Account Code', align: 'center' },
          { id: 'name', header: 'Account Head Name', align: 'left' },
          { id: 'category', header: 'Category', align: 'left' },
          { id: 'subCategory', header: 'Sub-Category / Group', align: 'left' },
          { id: 'debit', header: 'Debit Balance (INR)', align: 'right', type: 'currency' },
          { id: 'credit', header: 'Credit Balance (INR)', align: 'right', type: 'currency' },
        ];

        const rows = filteredTrialBalanceRows.map(r => ({
          code: r.code,
          name: r.name,
          category: r.category,
          subCategory: r.subCategory || 'Ungrouped',
          debit: r.debit || 0,
          credit: r.credit || 0,
        }));

        const isBalanced = Math.abs(filteredTrialDebit - filteredTrialCredit) < 0.01;

        const payload: UniversalReportPayload = {
          metadata: {
            title: 'TRIAL BALANCE',
            reportTemplateId: 'accounting_trial_balance',
            isTallyLayout: true,
            subtitle: `Institutional General Ledger Balance Summary | ${reportPeriod.startDate} to ${reportPeriod.endDate}`,
            category: 'Financial Accounting & Audit',
            branchName: resolvedBranchName,
            sessionOrPeriod: reportPeriod.label,
            dateRange: `${reportPeriod.startDate} to ${reportPeriod.endDate}`,
            generatedDate: new Date().toLocaleDateString('en-IN'),
            includeQrCode: true,
            qrPayload: `https://sgpc-ledger.web.app/verify?type=TB_AUDIT&branch=${encodeURIComponent(resolvedBranchName)}&period=${reportPeriod.label}&debit=${filteredTrialDebit}&credit=${filteredTrialCredit}`,
            kpis: [
              { label: 'Total Accounts', value: filteredTrialBalanceRows.length, color: 'blue' },
              { label: 'Total Debit', value: filteredTrialDebit, color: 'blue', rawNumber: filteredTrialDebit },
              { label: 'Total Credit', value: filteredTrialCredit, color: 'amber', rawNumber: filteredTrialCredit },
              { label: 'Filtered Selection Check', value: isBalanced ? 'Selected rows balance' : 'Filtered subset', color: isBalanced ? 'emerald' : 'blue' },
            ],
            signatories: [
              { title: 'Bursar / Cashier', designation: 'General Accounts' },
              { title: 'Accountant / Superintendent', designation: 'Audit Section' },
              { title: 'Principal / Director', designation: 'Head of Institution' },
            ],
          },
          tableData: {
            columns,
            rows,
            totalsRow: {
              code: '',
              name: 'GRAND TOTAL',
              category: '',
              subCategory: '',
              debit: filteredTrialDebit,
              credit: filteredTrialCredit,
            },
          },
          filename: `Trial_Balance_${reportPeriod.startDate.replace(/-/g, '')}_${reportPeriod.endDate.replace(/-/g, '')}`,
          orientation: 'portrait',
        };

        await exportExcel(payload);
        toast({ title: 'Excel Downloaded', description: 'Trial Balance exported to formatted Excel.' });
      } else if (activeTab === 'balance-sheet') {
        const columns: ReportColumn[] = [
          { id: 'type', header: 'Classification', align: 'left' },
          { id: 'code', header: 'Account Code', align: 'center' },
          { id: 'name', header: 'Account Head Name', align: 'left' },
          { id: 'subCategory', header: 'Group / Sub-Category', align: 'left' },
          { id: 'amount', header: 'Closing Balance (INR)', align: 'right', type: 'currency' },
        ];

        const rows = [
          ...filteredAssetHeads.map(a => ['ASSET', a.code, a.name, a.subCategory || 'Ungrouped', a.currentBalance || 0]),
          ...(filteredAssetHeads.length ? [['SUBTOTAL', '', balanceSheetCategory === 'BANK_ACCOUNTS' ? 'Total Bank Accounts' : 'Total Assets', '', filteredAssetsTotal]] : []),
          ...filteredLiabilityHeads.map(l => ['LIABILITY', l.code, l.name, l.subCategory || 'Ungrouped', l.currentBalance || 0]),
          ...(filteredLiabilityHeads.length ? [['SUBTOTAL', '', 'Total Liabilities', '', filteredLiabilitiesTotal]] : []),
          ...filteredEquityHeads.map(e => ['EQUITY', e.code, e.name, e.subCategory || 'Ungrouped', e.currentBalance || 0]),
          ...(filteredEquityHeads.length ? [['SUBTOTAL', '', 'Total Capital & Reserves', '', filteredEquityTotal]] : []),
        ];

        const payload: UniversalReportPayload = {
          metadata: {
            title: 'BALANCE SHEET',
            reportTemplateId: 'accounting_balance_sheet',
            isTallyLayout: true,
            subtitle: `Statement of Financial Position | As of ${reportPeriod.endDate}`,
            category: 'Financial Accounting & Audit',
            branchName: resolvedBranchName,
            sessionOrPeriod: reportPeriod.label,
            dateRange: `As of ${reportPeriod.endDate}`,
            generatedDate: new Date().toLocaleDateString('en-IN'),
            includeQrCode: true,
            qrPayload: `https://sgpc-ledger.web.app/verify?type=BS_AUDIT&branch=${encodeURIComponent(resolvedBranchName)}&assets=${filteredAssetsTotal}&liabilities=${filteredLiabilitiesTotal}`,
            kpis: [
              { label: 'Total Assets', value: filteredAssetsTotal, color: 'blue', rawNumber: filteredAssetsTotal },
              { label: 'Total Liabilities', value: filteredLiabilitiesTotal, color: 'amber', rawNumber: filteredLiabilitiesTotal },
              { label: 'Total Capital & Equity', value: filteredEquityTotal, color: 'emerald', rawNumber: filteredEquityTotal },
            ],
            signatories: [
              { title: 'Bursar / Cashier', designation: 'General Accounts' },
              { title: 'Superintendent', designation: 'Audit Section' },
              { title: 'Principal / Director', designation: 'Head of Institution' },
            ],
          },
          tableData: {
            columns,
            rows,
          },
          filename: `Balance_Sheet_${reportPeriod.endDate.replace(/-/g, '')}`,
          orientation: 'portrait',
        };

        await exportExcel(payload);
        toast({ title: 'Excel Downloaded', description: 'Balance Sheet exported to formatted Excel.' });
      } else if (activeTab === 'ledger-statement' && selectedAccount) {
        const columns: ReportColumn[] = [
          { id: 'date', header: 'Date', align: 'center', type: 'date' },
          { id: 'vchNo', header: 'Voucher / Ref No', align: 'center' },
          { id: 'particulars', header: 'Particulars & Narration', align: 'left' },
          { id: 'debit', header: 'Debit (INR)', align: 'right', type: 'currency' },
          { id: 'credit', header: 'Credit (INR)', align: 'right', type: 'currency' },
          { id: 'balance', header: 'Running Balance (INR)', align: 'right', type: 'currency' },
          { id: 'balanceSide', header: 'Side', align: 'center' },
        ];

        const totalDebit = ledgerTransactions.reduce((s, t) => s + (t.debit || 0), 0);
        const totalCredit = ledgerTransactions.reduce((s, t) => s + (t.credit || 0), 0);
        const closingBal = ledgerTransactions[ledgerTransactions.length - 1]?.balance || 0;
        const closingSide = ledgerTransactions[ledgerTransactions.length - 1]?.balanceSide || '';

        const payload: UniversalReportPayload = {
          metadata: {
            title: `LEDGER: ${selectedAccount.name.toUpperCase()}`,
            reportTemplateId: 'accounting_general_ledger',
            isTallyLayout: true,
            subtitle: `Account Code: ${selectedAccount.code} | Category: ${selectedAccount.category} / ${selectedAccount.subCategory || 'General'}`,
            category: 'Account Ledger Statement',
            branchName: resolvedBranchName,
            sessionOrPeriod: reportPeriod.label,
            dateRange: `${reportPeriod.startDate} to ${reportPeriod.endDate}`,
            generatedDate: new Date().toLocaleDateString('en-IN'),
            includeQrCode: true,
            qrPayload: `https://sgpc-ledger.web.app/verify?type=GL_AUDIT&branch=${encodeURIComponent(resolvedBranchName)}&acc=${encodeURIComponent(selectedAccount.code)}&bal=${closingBal}`,
            kpis: [
              { label: 'Opening Balance', value: selectedAccount.openingBalance, color: 'blue', rawNumber: selectedAccount.openingBalance },
              { label: 'Total Debits', value: totalDebit, color: 'blue', rawNumber: totalDebit },
              { label: 'Total Credits', value: totalCredit, color: 'amber', rawNumber: totalCredit },
              { label: 'Closing Balance', value: `₹${closingBal.toLocaleString('en-IN')} (${closingSide})`, color: 'emerald' },
            ],
            signatories: [
              { title: 'Prepared by: Cashier / Bursar', designation: 'Accounts Directorate' },
              { title: 'Checked by: Superintendent', designation: 'Audit Section' },
              { title: 'Approved by: Principal / Director', designation: 'Head of Institution' },
            ],
          },
          tableData: {
            columns,
            rows: ledgerTransactions.map(t => [
              t.date,
              t.vchNo,
              t.particulars,
              t.debit || 0,
              t.credit || 0,
              t.balance || 0,
              t.balanceSide || '',
            ]),
            totalsRow: ['', 'CLOSING BALANCE', '', totalDebit, totalCredit, closingBal, closingSide],
          },
          filename: `Ledger_${selectedAccount.code}_${selectedAccount.name.replace(/[^a-zA-Z0-9]/g, '_')}`,
          orientation: 'landscape',
        };

        await exportExcel(payload);
        toast({ title: 'Excel Downloaded', description: `General Ledger for ${selectedAccount.name} exported.` });
      }
    } catch (err: any) {
      toast({ title: 'Export Failed', description: err.message || 'Could not export Excel.', variant: 'destructive' });
    }
  };

  const handleExportPdf = async () => {
    try {
      if (activeTab === 'trial-balance') {
        const columns: ReportColumn[] = [
          { id: 'code', header: 'Code', align: 'center', width: 12 },
          { id: 'name', header: 'Particulars', align: 'left', width: 45 },
          { id: 'subCategory', header: 'Group Head', align: 'left', width: 26 },
          { id: 'debit', header: 'Debit (Rs.)', align: 'right', type: 'currency', width: 25 },
          { id: 'credit', header: 'Credit (Rs.)', align: 'right', type: 'currency', width: 25 },
        ];

        const rows = filteredTrialBalanceRows.map(r => ({
          code: r.code,
          name: r.name,
          category: r.category,
          subCategory: r.subCategory || 'Ungrouped',
          debit: r.debit || 0,
          credit: r.credit || 0,
        }));

        const isBalanced = Math.abs(filteredTrialDebit - filteredTrialCredit) < 0.01;

        const payload: UniversalReportPayload = {
          metadata: {
            title: 'TRIAL BALANCE',
            reportTemplateId: 'accounting_trial_balance',
            isTallyLayout: true,
            subtitle: `Institutional General Ledger Balance Summary | ${reportPeriod.startDate} to ${reportPeriod.endDate}`,
            category: 'Financial Accounting & Audit',
            branchName: resolvedBranchName,
            sessionOrPeriod: reportPeriod.label,
            dateRange: `${reportPeriod.startDate} to ${reportPeriod.endDate}`,
            generatedDate: new Date().toLocaleDateString('en-IN'),
            includeQrCode: true,
            qrPayload: `https://sgpc-ledger.web.app/verify?type=TB_AUDIT&branch=${encodeURIComponent(resolvedBranchName)}&period=${reportPeriod.label}&debit=${filteredTrialDebit}&credit=${filteredTrialCredit}`,
            kpis: [
              { label: 'Total Heads', value: filteredTrialBalanceRows.length, color: 'blue' },
              { label: 'Total Debit', value: filteredTrialDebit, color: 'blue', rawNumber: filteredTrialDebit },
              { label: 'Total Credit', value: filteredTrialCredit, color: 'amber', rawNumber: filteredTrialCredit },
              { label: 'Filtered Selection Check', value: isBalanced ? 'Selected rows balance' : 'Filtered subset', color: isBalanced ? 'emerald' : 'blue' },
            ],
            signatories: [
              { title: 'Bursar / Cashier', designation: 'General Accounts' },
              { title: 'Accountant / Superintendent', designation: 'Audit Section' },
              { title: 'Principal / Director', designation: 'Head of Institution' },
            ],
          },
          tableData: {
            columns,
            rows,
            totalsRow: {
              code: '',
              name: 'GRAND TOTAL',
              category: '',
              subCategory: '',
              debit: filteredTrialDebit,
              credit: filteredTrialCredit,
            },
          },
          filename: `Trial_Balance_${reportPeriod.startDate.replace(/-/g, '')}_${reportPeriod.endDate.replace(/-/g, '')}`,
          orientation: 'portrait',
        };

        await exportPdf(payload);
        toast({ title: 'PDF Downloaded', description: 'Trial Balance exported to official PDF.' });
      } else if (activeTab === 'balance-sheet') {
        const columns: ReportColumn[] = [
          { id: 'type', header: 'Classification', align: 'left', width: 22 },
          { id: 'code', header: 'Code', align: 'center', width: 15 },
          { id: 'name', header: 'Account Head Name', align: 'left', width: 45 },
          { id: 'subCategory', header: 'Group / Sub-Category', align: 'left', width: 25 },
          { id: 'amount', header: 'Closing Balance (INR)', align: 'right', type: 'currency', width: 25 },
        ];

        const rows = [
          ...filteredAssetHeads.map(a => ['ASSET', a.code, a.name, a.subCategory || 'Ungrouped', a.currentBalance || 0]),
          ...(filteredAssetHeads.length ? [['SUBTOTAL', '', balanceSheetCategory === 'BANK_ACCOUNTS' ? 'Total Bank Accounts' : 'Total Assets', '', filteredAssetsTotal]] : []),
          ...filteredLiabilityHeads.map(l => ['LIABILITY', l.code, l.name, l.subCategory || 'Ungrouped', l.currentBalance || 0]),
          ...(filteredLiabilityHeads.length ? [['SUBTOTAL', '', 'Total Liabilities', '', filteredLiabilitiesTotal]] : []),
          ...filteredEquityHeads.map(e => ['EQUITY', e.code, e.name, e.subCategory || 'Ungrouped', e.currentBalance || 0]),
          ...(filteredEquityHeads.length ? [['SUBTOTAL', '', 'Total Capital & Reserves', '', filteredEquityTotal]] : []),
        ];

        const payload: UniversalReportPayload = {
          metadata: {
            title: 'BALANCE SHEET',
            reportTemplateId: 'accounting_balance_sheet',
            isTallyLayout: true,
            subtitle: `Statement of Financial Position | As of ${reportPeriod.endDate}`,
            category: 'Financial Accounting & Audit',
            branchName: resolvedBranchName,
            sessionOrPeriod: reportPeriod.label,
            dateRange: `As of ${reportPeriod.endDate}`,
            generatedDate: new Date().toLocaleDateString('en-IN'),
            includeQrCode: true,
            qrPayload: `https://sgpc-ledger.web.app/verify?type=BS_AUDIT&branch=${encodeURIComponent(resolvedBranchName)}&assets=${filteredAssetsTotal}&liabilities=${filteredLiabilitiesTotal}`,
            kpis: [
              { label: 'Total Assets', value: filteredAssetsTotal, color: 'blue', rawNumber: filteredAssetsTotal },
              { label: 'Total Liabilities', value: filteredLiabilitiesTotal, color: 'amber', rawNumber: filteredLiabilitiesTotal },
              { label: 'Capital & Equity', value: filteredEquityTotal, color: 'emerald', rawNumber: filteredEquityTotal },
            ],
            signatories: [
              { title: 'Bursar / Cashier', designation: 'General Accounts' },
              { title: 'Superintendent', designation: 'Audit Section' },
              { title: 'Principal / Director', designation: 'Head of Institution' },
            ],
          },
          tableData: {
            columns,
            rows,
          },
          filename: `Balance_Sheet_${reportPeriod.endDate.replace(/-/g, '')}`,
          orientation: 'portrait',
        };

        await exportPdf(payload);
        toast({ title: 'PDF Downloaded', description: 'Balance Sheet exported to official PDF.' });
      } else if (activeTab === 'ledger-statement' && selectedAccount) {
        const columns: ReportColumn[] = [
          { id: 'date', header: 'Date', align: 'center', type: 'date', width: 22 },
          { id: 'vchNo', header: 'Voucher / Ref', align: 'center', width: 22 },
          { id: 'particulars', header: 'Particulars & Narration', align: 'left', width: 55 },
          { id: 'debit', header: 'Debit (INR)', align: 'right', type: 'currency', width: 22 },
          { id: 'credit', header: 'Credit (INR)', align: 'right', type: 'currency', width: 22 },
          { id: 'balance', header: 'Running Bal', align: 'right', type: 'currency', width: 22 },
          { id: 'balanceSide', header: 'Side', align: 'center', width: 12 },
        ];

        const totalDebit = ledgerTransactions.reduce((s, t) => s + (t.debit || 0), 0);
        const totalCredit = ledgerTransactions.reduce((s, t) => s + (t.credit || 0), 0);
        const closingBal = ledgerTransactions[ledgerTransactions.length - 1]?.balance || 0;
        const closingSide = ledgerTransactions[ledgerTransactions.length - 1]?.balanceSide || '';

        const payload: UniversalReportPayload = {
          metadata: {
            title: `LEDGER: ${selectedAccount.name.toUpperCase()}`,
            reportTemplateId: 'accounting_general_ledger',
            isTallyLayout: true,
            subtitle: `Account Code: ${selectedAccount.code} | Category: ${selectedAccount.category} / ${selectedAccount.subCategory || 'General'}`,
            category: 'Account Ledger Statement',
            branchName: resolvedBranchName,
            sessionOrPeriod: reportPeriod.label,
            dateRange: `${reportPeriod.startDate} to ${reportPeriod.endDate}`,
            generatedDate: new Date().toLocaleDateString('en-IN'),
            includeQrCode: true,
            qrPayload: `https://sgpc-ledger.web.app/verify?type=GL_AUDIT&branch=${encodeURIComponent(resolvedBranchName)}&acc=${encodeURIComponent(selectedAccount.code)}&bal=${closingBal}`,
            kpis: [
              { label: 'Opening Balance', value: selectedAccount.openingBalance, color: 'blue', rawNumber: selectedAccount.openingBalance },
              { label: 'Total Debits', value: totalDebit, color: 'blue', rawNumber: totalDebit },
              { label: 'Total Credits', value: totalCredit, color: 'amber', rawNumber: totalCredit },
              { label: 'Closing Balance', value: `₹${closingBal.toLocaleString('en-IN')} (${closingSide})`, color: 'emerald' },
            ],
            signatories: [
              { title: 'Prepared by: Cashier / Bursar', designation: 'Accounts Directorate' },
              { title: 'Checked by: Superintendent', designation: 'Audit Section' },
              { title: 'Approved by: Principal / Director', designation: 'Head of Institution' },
            ],
          },
          tableData: {
            columns,
            rows: ledgerTransactions.map(t => [
              t.date,
              t.vchNo,
              t.particulars,
              t.debit || 0,
              t.credit || 0,
              t.balance || 0,
              t.balanceSide || '',
            ]),
            totalsRow: ['', 'CLOSING BALANCE', '', totalDebit, totalCredit, closingBal, closingSide],
          },
          filename: `Ledger_${selectedAccount.code}_${selectedAccount.name.replace(/[^a-zA-Z0-9]/g, '_')}`,
          orientation: 'landscape',
        };

        await exportPdf(payload);
        toast({ title: 'PDF Downloaded', description: `General Ledger for ${selectedAccount.name} exported.` });
      }
    } catch (err: any) {
      toast({ title: 'Export Failed', description: err.message || 'Could not export PDF.', variant: 'destructive' });
    }
  };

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
          <Button asChild variant="outline" size="sm" className="h-10 px-4 rounded-xl font-black text-xs uppercase tracking-wider border-slate-300 hover:bg-slate-100 shadow-sm">
            <Link href="/dashboard/accounts"><Building2 className="h-3.5 w-3.5 mr-2" /> Accounts Management</Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="h-10 px-4 rounded-xl font-black text-xs uppercase tracking-wider border-slate-300 hover:bg-slate-100 shadow-sm">
            <Link href="/dashboard/banking?tab=accounts"><Building2 className="h-3.5 w-3.5 mr-2 text-blue-600" /> Bank Accounts</Link>
          </Button>
          {activeTab !== 'income-expenditure' && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportExcel}
                className="h-10 px-4 rounded-xl font-black text-xs uppercase tracking-wider border-slate-300 hover:bg-slate-100 shadow-sm"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 mr-2 text-emerald-600" /> Export Excel
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportPdf}
                className="h-10 px-4 rounded-xl font-black text-xs uppercase tracking-wider border-slate-300 hover:bg-slate-100 shadow-sm"
              >
                <Download className="h-3.5 w-3.5 mr-2 text-rose-600" /> Export PDF
              </Button>
            </>
          )}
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

      <div className="flex flex-wrap items-end gap-3 rounded-2xl border bg-white p-4 shadow-sm">
        <div className="space-y-1">
          <Label className="text-[10px] font-bold uppercase">Financial Year</Label>
          <Select value={reportFiscalYear} onValueChange={(value) => { setSelectedFinancialYear(value); setReportMonth('ALL'); }}>
            <SelectTrigger className="h-9 w-[175px] rounded-xl text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>{reportFiscalYearOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-[10px] font-bold uppercase">Month</Label>
          <Select value={reportMonth} onValueChange={setReportMonth} disabled={reportFiscalYear === 'ALL'}>
            <SelectTrigger className="h-9 w-[175px] rounded-xl text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All months</SelectItem>
              {reportMonthOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="accounts-report-from" className="text-[10px] font-bold uppercase">From Date</Label>
          <Input id="accounts-report-from" type="date" value={reportFromDate} onChange={(event) => setReportFromDate(event.target.value)} className="h-9 w-[160px] rounded-xl text-xs" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="accounts-report-to" className="text-[10px] font-bold uppercase">To Date</Label>
          <Input id="accounts-report-to" type="date" value={reportToDate} onChange={(event) => setReportToDate(event.target.value)} className="h-9 w-[160px] rounded-xl text-xs" />
        </div>
        {(reportFromDate || reportToDate) && <Button size="sm" variant="ghost" className="h-9 rounded-xl" onClick={() => { setReportFromDate(''); setReportToDate(''); }}>Clear Dates</Button>}
        <Badge variant="outline" className="ml-auto h-8 rounded-lg px-3 text-xs">Period: {reportPeriod.startDate} to {reportPeriod.endDate}</Badge>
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

        </TabsList>

        {/* TAB 1: TRIAL BALANCE */}
        <TabsContent value="trial-balance" className="space-y-4">
          <Card className="rounded-2xl shadow-sm border-slate-200">
            <CardHeader className="p-4 md:p-6 pb-2 border-b flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <CardTitle className="text-lg font-black uppercase">
                  Trial Balance as of {reportPeriod.endDate}
                </CardTitle>
                <CardDescription className="text-xs font-medium">
                  Audited Trial Balance verifying Double-Entry Equilibrium (Debit = Credit).
                </CardDescription>
              </div>

              <div className="flex items-center gap-2">
                <Badge
                  variant="outline"
                  className={Math.abs(filteredTrialDebit - filteredTrialCredit) < 0.05
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300 text-xs font-black uppercase px-3 py-1'
                    : 'bg-rose-50 text-rose-800 border-rose-300 text-xs font-black uppercase px-3 py-1'}
                >
                  {Math.abs(filteredTrialDebit - filteredTrialCredit) < 0.05
                    ? <><CheckCircle2 className="h-3.5 w-3.5 mr-1.5 text-emerald-600" /> Filtered totals balance</>
                    : <>Filtered Dr/Cr difference: {currencyFormatter.format(Math.abs(filteredTrialDebit - filteredTrialCredit))}</>}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="p-4">
              <div className="rounded-xl border border-dashed bg-slate-50/70 p-4 space-y-3">
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div>
                    <h3 className="font-black text-sm">Import General Ledger Statement</h3>
                    <p className="text-xs text-muted-foreground">Parse CSV/XLSX like voucher import. Review the detected rows, then create balanced draft journal vouchers for the selected ledger.</p>
                  </div>
                  <input ref={ledgerStatementFileRef} type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={parseLedgerStatement} />
                  <Button variant="outline" className="rounded-xl" onClick={() => ledgerStatementFileRef.current?.click()}><FileSpreadsheet className="mr-2 h-4 w-4" /> Choose Statement</Button>
                </div>
                {parsedLedgerRows.length > 0 && <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2"><Badge variant="secondary">{ledgerImportFileName} · {parsedLedgerRows.length} rows parsed</Badge><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => { setParsedLedgerRows([]); setLedgerImportFileName(''); }}>Discard</Button><Button size="sm" onClick={importLedgerRowsAsDraftVouchers} disabled={!selectedAccount}>Create Draft Vouchers</Button></div></div>
                  <div className="max-h-64 overflow-auto rounded-xl border bg-white">
                    <Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Voucher / Ref</TableHead><TableHead>Particulars</TableHead><TableHead className="text-right">Debit</TableHead><TableHead className="text-right">Credit</TableHead></TableRow></TableHeader><TableBody>
                      {parsedLedgerRows.slice(0, 100).map((row, index) => <TableRow key={`${row.date}-${row.voucherNo}-${index}`}><TableCell className="whitespace-nowrap">{row.date}</TableCell><TableCell>{row.voucherNo}</TableCell><TableCell>{row.particulars}</TableCell><TableCell className="text-right">{row.debit ? currencyFormatter.format(row.debit) : '—'}</TableCell><TableCell className="text-right">{row.credit ? currencyFormatter.format(row.credit) : '—'}</TableCell></TableRow>)}
                    </TableBody></Table>
                    {parsedLedgerRows.length > 100 && <p className="p-2 text-xs text-muted-foreground">Showing first 100 of {parsedLedgerRows.length} rows in preview.</p>}
                  </div>
                  <p className="text-xs text-amber-700">Unmatched counterpart accounts are marked “Review Required.” Imported vouchers remain Draft and must be checked before posting.</p>
                </div>}
              </div>
              <div className="mb-3 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="relative w-full md:max-w-md">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input aria-label="Search trial balance accounts" value={trialBalanceSearchTerm} onChange={(event) => setTrialBalanceSearchTerm(event.target.value)} placeholder="Filter by account name, code, or category…" className="h-10 rounded-xl pl-9 text-xs" />
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Select value={trialBalanceCategory} onValueChange={setTrialBalanceCategory}>
                    <SelectTrigger className="h-9 w-[155px] rounded-xl text-xs" aria-label="Filter trial balance by account category">
                      <SelectValue placeholder="All categories" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All categories</SelectItem>
                      <SelectItem value="Asset">Assets</SelectItem>
                      <SelectItem value="BANK_ACCOUNTS">Bank Accounts</SelectItem>
                      <SelectItem value="Liability">Liabilities</SelectItem>
                      <SelectItem value="Income">Income</SelectItem>
                      <SelectItem value="Expense">Expenses</SelectItem>
                      <SelectItem value="Equity">Equity</SelectItem>
                    </SelectContent>
                  </Select>
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border bg-white px-3 py-2 text-xs font-semibold">
                    <input type="checkbox" checked={showZeroBalance} onChange={(event) => setShowZeroBalance(event.target.checked)} className="h-4 w-4 accent-slate-900" /> Show zero-balance accounts
                  </label>
                  <Badge variant="outline" className="text-xs">Showing {filteredTrialBalanceRows.length} / {trialBalanceRows.length}</Badge>
                </div>
              </div>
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
                    {filteredTrialBalanceRows.map(row => (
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
                        {currencyFormatter.format(filteredTrialDebit)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-sm text-emerald-800">
                        {currencyFormatter.format(filteredTrialCredit)}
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
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-3">
            <div className="text-xs font-bold text-muted-foreground">Filter balance sheet accounts</div>
            <Select value={balanceSheetCategory} onValueChange={setBalanceSheetCategory}>
              <SelectTrigger className="h-9 w-[190px] rounded-xl text-xs" aria-label="Filter balance sheet by account category">
                <SelectValue placeholder="All categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All categories</SelectItem>
                <SelectItem value="Asset">Assets</SelectItem>
                <SelectItem value="BANK_ACCOUNTS">Bank Accounts</SelectItem>
                <SelectItem value="Liability">Liabilities</SelectItem>
                <SelectItem value="Equity">Equity</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* LIABILITIES & CAPITAL */}
            <Card className="rounded-2xl border-slate-200 shadow-sm">
              <CardHeader className="bg-slate-50 p-4 border-b">
                <CardTitle className="text-sm font-black uppercase text-slate-800 flex items-center justify-between">
                  <span>Liabilities & Capital Funds</span>
                  <span>{currencyFormatter.format(filteredLiabilitiesTotal + filteredEquityTotal + ((balanceSheetCategory === 'ALL' || balanceSheetCategory === 'Equity') ? netSurplus : 0))}</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableBody>
                    <TableRow className="bg-slate-50/60 font-bold text-xs">
                      <TableCell colSpan={2} className="text-muted-foreground uppercase text-[10px]">Capital & Corpus Funds</TableCell>
                    </TableRow>
                    {filteredEquityHeads.map(e => (
                      <TableRow key={e.id}>
                        <TableCell className="text-xs font-bold text-slate-900">{e.name}</TableCell>
                        <TableCell className="text-right font-mono font-bold text-xs">
                          {currencyFormatter.format(e.currentBalance)}
                        </TableCell>
                      </TableRow>
                    ))}
                    {(balanceSheetCategory === 'ALL' || balanceSheetCategory === 'Equity') && <TableRow>
                      <TableCell className="text-xs font-bold text-emerald-700">Add: Current Year Surplus</TableCell>
                      <TableCell className="text-right font-mono font-bold text-xs text-emerald-700">
                        {currencyFormatter.format(netSurplus)}
                      </TableCell>
                    </TableRow>}

                    <TableRow className="bg-slate-50/60 font-bold text-xs">
                      <TableCell colSpan={2} className="text-muted-foreground uppercase text-[10px]">Current Liabilities & Creditors</TableCell>
                    </TableRow>
                    {filteredLiabilityHeads.map(l => (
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
                  <span>{currencyFormatter.format(filteredAssetsTotal)}</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableBody>
                    <TableRow className="bg-slate-50/60 font-bold text-xs">
                      <TableCell colSpan={2} className="text-muted-foreground uppercase text-[10px]">Fixed Assets & Land</TableCell>
                    </TableRow>
                    {filteredAssetHeads.filter(a => a.subCategory.includes('Fixed')).map(a => (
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
                    {filteredAssetHeads.filter(a => !a.subCategory.includes('Fixed')).map(a => (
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
                  <Select value={ledgerCategory} onValueChange={(category) => {
                    setLedgerCategory(category);
                    const nextAccount = accounts.find((account) => category === 'ALL' || account.category === category ||
                      (category === 'BANK_ACCOUNTS' && account.category === 'Asset' && account.subCategory.trim().toLowerCase() === 'bank accounts'));
                    if (nextAccount) setSelectedLedgerAccountId(nextAccount.id);
                  }}>
                    <SelectTrigger className="mb-2 h-9 rounded-xl text-xs" aria-label="Filter ledger accounts by category">
                      <SelectValue placeholder="All account categories" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All account categories</SelectItem>
                      <SelectItem value="Asset">Assets</SelectItem>
                      <SelectItem value="BANK_ACCOUNTS">Bank Accounts</SelectItem>
                      <SelectItem value="Liability">Liabilities</SelectItem>
                      <SelectItem value="Income">Income</SelectItem>
                      <SelectItem value="Expense">Expenses</SelectItem>
                      <SelectItem value="Equity">Equity</SelectItem>
                    </SelectContent>
                  </Select>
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
                          {currencyFormatter.format(tx.balance)} {tx.balanceSide}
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

      </Tabs>
    </div>
  );
}
