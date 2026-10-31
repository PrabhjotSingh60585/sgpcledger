'use client';

import * as React from 'react';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { 
  Building2, 
  ExternalLink, 
  BookOpen, 
  Calendar, 
  History, 
  FileCheck2, 
  BarChart3, 
  Layers, 
  ArrowRight,
  ShieldCheck,
  TrendingUp,
  FileSpreadsheet,
  Wallet,
  Activity,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  ClipboardList,
  ReceiptText,
  Search,
  Scale,
  RefreshCw,
  Clock,
  Sparkles,
  Database,
  ArrowUpRight,
  ArrowDownRight,
  HelpCircle,
  FileWarning,
  Eye,
  SlidersHorizontal,
  ChevronRight,
  PieChart,
  Landmark,
  Coins
} from 'lucide-react';
import { getStoredAccounts, getStoredJournalVouchers, getStoredDayBook } from '@/lib/accounts-store';
import { getStoredTallyBatches, TallyImportBatch } from '@/lib/tally-importer';
import type { AccountHead, JournalVoucher, DayBookEntry } from '@/lib/types';
import { useFirestore } from '@/firebase';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { useData } from '@/context/data-context';
import { CoupiBankAccountsManager } from '@/components/fees/coupi-bank-accounts-manager';
import { FinancialManagementCentre } from '@/components/finance-centre/financial-management-centre';

export const dynamic = 'force-dynamic';

interface ServerJournal {
  id: string;
  branchId: string;
  accountingDate: string;
  narration: string;
  sourceModule: string;
  sourceRecordId: string;
  totalDebit: number;
  totalCredit: number;
  postedAt?: string;
  lines: Array<{ accountId: string; debit: number; credit: number; narration?: string }>;
}

function getFiscalYearLabel(accountingDate: string): string | null {
  const match = accountingDate.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const startYear = month >= 4 ? year : year - 1;
  return `FY ${startYear}-${String(startYear + 1).slice(-2)}`;
}

const MODULES = [
  {
    title: 'Chart of Accounts',
    punjabi: 'ਚਾਰਟ ਆਫ਼ ਅਕਾਊਂਟਸ',
    desc: 'Master hierarchical general ledger tree, account codes, asset & liability heads.',
    href: '/dashboard/accounts/chart-of-accounts',
    icon: Building2,
    badge: 'Core Ledger',
    color: 'from-amber-500/20 to-orange-500/20 text-amber-700 border-amber-300',
    tag: 'Master Records',
  },
  {
    title: 'Day Book & Cash Book',
    punjabi: 'ਰੋਜ਼ਨਾਮਚਾ / ਕੈਸ਼ ਬੁੱਕ',
    desc: 'Daily cash and bank inflows, outflows, receipts, payments, and day-end audit closing.',
    href: '/dashboard/accounts/day-book',
    icon: Calendar,
    badge: 'Daily Register',
    color: 'from-emerald-500/20 to-teal-500/20 text-emerald-700 border-emerald-300',
    tag: 'Cash & Bank',
  },
  {
    title: 'Journal Vouchers',
    punjabi: 'ਜਰਨਲ ਵਾਊਚਰ ਰਜਿਸਟਰ',
    desc: 'Double-entry journal voucher generator with balanced Dr/Cr and printable slips.',
    href: '/dashboard/accounts/journal-vouchers',
    icon: FileCheck2,
    badge: 'Double Entry',
    color: 'from-blue-500/20 to-indigo-500/20 text-blue-700 border-blue-300',
    tag: 'Journal Entries',
  },
  {
    title: 'Profit & Loss (Income & Expenditure)',
    punjabi: 'ਆਮਦਨ ਅਤੇ ਖਰਚਾ ਲੇਖਾ',
    desc: 'Integrated flow: fee receipts to income, purchases and bills to expenditure, with surplus/deficit.',
    href: '/dashboard/accounts/income-expenditure',
    icon: TrendingUp,
    badge: 'Live Flow',
    color: 'from-rose-500/20 to-orange-500/20 text-rose-700 border-rose-300',
    tag: 'Financial Statements',
  },
  {
    title: 'Reports & Statements',
    punjabi: 'ਵਿੱਤੀ ਰਿਪੋਰਟਾਂ',
    desc: 'Statutory Trial Balance, Profit & Loss, Balance Sheet, and ledger statements.',
    href: '/dashboard/accounts/reports',
    icon: BarChart3,
    badge: 'Statutory Pack',
    color: 'from-purple-500/20 to-pink-500/20 text-purple-700 border-purple-300',
    tag: 'Statements',
  },
  {
    title: 'General Ledger Drill-Down',
    punjabi: 'ਖਾਤਾ ਬਹੀ ਰਿਪੋਰਟ',
    desc: 'Account-wise voucher activity, opening/closing balances and running transaction trail.',
    href: '/dashboard/accounts/reports#ledger-statement',
    icon: BookOpen,
    badge: 'Account Activity',
    color: 'from-violet-500/20 to-indigo-500/20 text-violet-700 border-violet-300',
    tag: 'Statements',
  },
  {
    title: 'TallyPrime Live Gateway',
    punjabi: 'ਟੈਲੀ ਪ੍ਰਾਈਮ ਲਾਈਵ ਗੇਟਵੇ',
    desc: 'All-Module Import: Day Book, Cash Book, Journal Vouchers & Chart of Accounts with live Port 9000 sync.',
    href: '/dashboard/accounts/tally-integration',
    icon: FileSpreadsheet,
    badge: 'All Modules Tally Import',
    color: 'from-orange-500/20 to-amber-500/20 text-orange-800 border-orange-300',
    tag: 'Sync & Import',
  },
  {
    title: 'Bank Statement Import & BRS',
    punjabi: 'ਬੈਂਕ ਸਟੇਟਮੈਂਟ ਆਯਾਤ',
    desc: 'Import CSV/XLSX statements, auto-detect entries and prepare linked Day Book & BRS.',
    href: '/dashboard/brs',
    icon: Landmark,
    badge: 'Statement → Ledger',
    color: 'from-cyan-500/20 to-blue-500/20 text-cyan-700 border-cyan-300',
    tag: 'Reconciliation',
  },
  {
    title: 'Bills Payable Disbursement',
    punjabi: 'ਭੁਗਤਾਨ ਯੋਗ ਬਿੱਲ',
    desc: 'Review approved vendor and institutional bills awaiting bank settlement.',
    href: '/dashboard/bill-management?tab=payment',
    icon: Wallet,
    badge: 'Disbursement',
    color: 'from-amber-600/20 to-yellow-600/20 text-amber-800 border-amber-300',
    tag: 'Payables',
  },
  {
    title: 'Day Book Historical Archive',
    punjabi: 'ਪੁਰਾਣਾ ਰੋਜ਼ਨਾਮਚਾ ਆਰਕਾਈਵ',
    desc: 'Closed audit periods, previous financial years, and legacy imported spreadsheets.',
    href: '/dashboard/accounts/day-book-old',
    icon: History,
    badge: 'Audit Archive',
    color: 'from-slate-500/20 to-zinc-500/20 text-slate-700 border-slate-300',
    tag: 'Archives',
  },
];

export default function AccountsHubPage() {
  const db = useFirestore();
  const { currentUserProfile, currentBranchId, branches = [] } = useData();

  const [accounts, setAccounts] = useState<AccountHead[]>([]);
  const [vouchers, setVouchers] = useState<JournalVoucher[]>([]);
  const [dayBook, setDayBook] = useState<DayBookEntry[]>([]);
  const [tallyBatches, setTallyBatches] = useState<TallyImportBatch[]>([]);
  const [serverJournals, setServerJournals] = useState<ServerJournal[]>([]);
  const [postingExceptions, setPostingExceptions] = useState<any[]>([]);
  const [selectedTag, setSelectedTag] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'financial_centre' | 'account_overview' | 'overview' | 'audit' | 'tally_reconciliation' | 'modules'>('financial_centre');
  const [journalStartDate, setJournalStartDate] = useState('');
  const [journalEndDate, setJournalEndDate] = useState('');
  const [journalSearch, setJournalSearch] = useState('');
  const [journalFinancialYear, setJournalFinancialYear] = useState('CURRENT');

  const inr = (value: number) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(value);

  // Load client stored records
  const loadLocalData = () => {
    setAccounts(getStoredAccounts());
    setVouchers(getStoredJournalVouchers());
    setDayBook(getStoredDayBook());
    setTallyBatches(getStoredTallyBatches());
  };

  useEffect(() => {
    loadLocalData();
  }, []);

  // Real-time server-side journals & posting exceptions
  useEffect(() => {
    if (!db) return;
    const role = String(currentUserProfile?.role || '').toLowerCase();
    const canReadAll = ['superadmin', 'super-admin', 'admin', 'auditor', 'executive', 'secretary_education', 'assistant_director'].includes(role);

    const journalQuery = canReadAll || !currentBranchId
      ? collection(db, 'accounting_journal_entries')
      : query(collection(db, 'accounting_journal_entries'), where('branchId', '==', currentBranchId));

    const unsubJournals = onSnapshot(journalQuery, (snapshot) => {
      const docs: ServerJournal[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as any),
      }));
      setServerJournals(docs);
    }, (err) => console.warn('[Accounts Hub] Firestore journal listener failed:', err));

    const exceptionQuery = canReadAll || !currentBranchId
      ? collection(db, 'accounting_posting_exceptions')
      : query(collection(db, 'accounting_posting_exceptions'), where('branchId', '==', currentBranchId));

    const unsubExceptions = onSnapshot(exceptionQuery, (snapshot) => {
      const docs = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as any),
      }));
      setPostingExceptions(docs);
    }, (err) => console.warn('[Accounts Hub] Firestore exceptions listener failed:', err));

    return () => {
      unsubJournals();
      unsubExceptions();
    };
  }, [db, currentUserProfile?.role, currentBranchId]);

  // General Ledger Health Calculation
  const health = useMemo(() => {
    const totals = accounts.reduce(
      (sum, account) => {
        const balance = Number.isFinite(account.currentBalance)
          ? account.currentBalance
          : account.openingBalance;
        if (account.balanceType === 'Cr') sum.credit += Number(balance || 0);
        else sum.debit += Number(balance || 0);
        return sum;
      },
      { debit: 0, credit: 0 }
    );

    // Incorporate server-side posted movements into balance audit
    const serverDebitTotal = serverJournals.reduce((acc, j) => acc + (j.totalDebit || 0), 0);
    const serverCreditTotal = serverJournals.reduce((acc, j) => acc + (j.totalCredit || 0), 0);
    const serverDifference = Math.abs(serverDebitTotal - serverCreditTotal);

    const difference = Math.abs(totals.debit - totals.credit);
    const isBalanced = accounts.length > 0 && difference < 0.05 && serverDifference < 0.05;

    return {
      ...totals,
      difference,
      serverDebitTotal,
      serverCreditTotal,
      serverDifference,
      balanced: isBalanced,
    };
  }, [accounts, serverJournals]);

  // Audit Discrepancies & Mismatch Detection
  const auditAnalysis = useMemo(() => {
    const issues: Array<{
      id: string;
      title: string;
      description: string;
      severity: 'high' | 'medium' | 'info';
      actionLabel: string;
      actionHref: string;
      category: 'imbalance' | 'mapping' | 'voucher' | 'tally';
    }> = [];

    // 1. Chart of Accounts Debit vs Credit Imbalance
    if (!health.balanced && health.difference >= 0.05) {
      issues.push({
        id: 'coa-imbalance',
        title: 'Trial Balance Dr/Cr Out of Balance',
        description: `Total Debits (${inr(health.debit)}) do not equal Total Credits (${inr(health.credit)}). Difference: ${inr(health.difference)}.`,
        severity: 'high',
        actionLabel: 'Audit Chart of Accounts',
        actionHref: '/dashboard/accounts/reports',
        category: 'imbalance',
      });
    }

    // 2. Unbalanced Local Journal Vouchers
    const unbalancedLocalJVs = vouchers.filter((jv) => {
      const dr = jv.entries?.reduce((s, e) => s + (Number(e.debit) || 0), 0) || 0;
      const cr = jv.entries?.reduce((s, e) => s + (Number(e.credit) || 0), 0) || 0;
      return Math.abs(dr - cr) > 0.01;
    });

    if (unbalancedLocalJVs.length > 0) {
      issues.push({
        id: 'unbalanced-jvs',
        title: `${unbalancedLocalJVs.length} Unbalanced Journal Voucher(s)`,
        description: `Found draft journal vouchers where debit lines do not equal credit lines. Requires rectification before posting.`,
        severity: 'high',
        actionLabel: 'Inspect Journal Vouchers',
        actionHref: '/dashboard/accounts/journal-vouchers',
        category: 'voucher',
      });
    }

    // 3. Server Posting Exceptions (Missing Account Mappings)
    const openExceptions = postingExceptions.filter((e) => e.status === 'open' || !e.status);
    if (openExceptions.length > 0) {
      issues.push({
        id: 'missing-mappings',
        title: `${openExceptions.length} Fee/Disbursement Mapping Exception(s)`,
        description: `Verified source events await ledger posting because branch bank or fee-head accounts are unmapped.`,
        severity: 'high',
        actionLabel: 'Configure Account Mappings',
        actionHref: '/dashboard/accounts/reports',
        category: 'mapping',
      });
    }

    // 4. Missing Voucher Numbers or Gaps in Day Book
    const missingVoucherNoCount = dayBook.filter((e) => !e.voucherNo || e.voucherNo.trim() === '').length;
    if (missingVoucherNoCount > 0) {
      issues.push({
        id: 'missing-voucher-no',
        title: `${missingVoucherNoCount} Day Book Entry(s) Missing Voucher Reference`,
        description: `Cash/bank entries are missing official receipt or payment voucher sequence numbers.`,
        severity: 'medium',
        actionLabel: 'Review Day Book',
        actionHref: '/dashboard/accounts/day-book',
        category: 'voucher',
      });
    }

    // 5. Tally vs SGPC Ledger Balance & Master Mismatches
    let unmappedTallyCount = 0;
    let totalTallyImportedVouchers = 0;
    tallyBatches.forEach((batch) => {
      totalTallyImportedVouchers += batch.vouchers?.length || 0;
      const unmapped = batch.ledgers?.filter((l) => !l.mappedAccountId) || [];
      unmappedTallyCount += unmapped.length;
    });

    if (unmappedTallyCount > 0) {
      issues.push({
        id: 'tally-unmapped',
        title: `${unmappedTallyCount} Unmapped Tally Ledgers`,
        description: `Imported Tally batches contain ledgers not yet linked to SGPC Chart of Accounts.`,
        severity: 'medium',
        actionLabel: 'Map Tally Ledgers',
        actionHref: '/dashboard/accounts/tally-integration',
        category: 'tally',
      });
    }

    return {
      issues,
      unbalancedLocalJVs,
      openExceptions,
      unmappedTallyCount,
      totalTallyImportedVouchers,
    };
  }, [health, vouchers, postingExceptions, dayBook, tallyBatches]);

  // Current financial year
  const currentFY = useMemo(() => {
    const today = new Date();
    const startYear = today.getMonth() >= 3 ? today.getFullYear() : today.getFullYear() - 1;
    return `FY ${startYear}-${String(startYear + 1).slice(-2)}`;
  }, []);

  // Filter modules
  const filteredModules = useMemo(() => {
    return MODULES.filter((m) => {
      const matchesTag = selectedTag === 'ALL' || m.tag === selectedTag;
      const matchesSearch =
        searchQuery === '' ||
        m.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.punjabi.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.desc.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesTag && matchesSearch;
    });
  }, [selectedTag, searchQuery]);

  const tags = ['ALL', 'Master Records', 'Daily Registers', 'Journal Entries', 'Financial Statements', 'Sync & Import', 'Reconciliation'];

  const journalFinancialYears = useMemo(() => {
    const years = new Set(serverJournals.map((journal) => getFiscalYearLabel(String(journal.accountingDate || ''))).filter((year): year is string => Boolean(year)));
    years.add(currentFY);
    return Array.from(years).sort((left, right) => right.localeCompare(left));
  }, [serverJournals, currentFY]);

  // Dashboard filters are applied to posted server journals only; local drafts are never presented as posted financial activity.
  const filteredServerJournals = useMemo(() => {
    const needle = journalSearch.trim().toLowerCase();
    const selectedFY = journalFinancialYear === 'CURRENT' ? currentFY : journalFinancialYear;
    const fyStartYear = selectedFY === 'ALL' ? null : Number(selectedFY.match(/\d{4}/)?.[0]);
    const fyStartDate = fyStartYear ? `${fyStartYear}-04-01` : '';
    const fyEndDate = fyStartYear ? `${fyStartYear + 1}-03-31` : '';
    return serverJournals
      .filter((journal) => {
        const date = String(journal.accountingDate || '').slice(0, 10);
        if (fyStartDate && (!date || date < fyStartDate || date > fyEndDate)) return false;
        if (journalStartDate && (!date || date < journalStartDate)) return false;
        if (journalEndDate && (!date || date > journalEndDate)) return false;
        if (needle && ![journal.id, journal.narration, journal.sourceModule, journal.sourceRecordId]
          .some((value) => String(value || '').toLowerCase().includes(needle))) return false;
        return true;
      })
      .sort((left, right) => String(right.accountingDate || '').localeCompare(String(left.accountingDate || '')));
  }, [serverJournals, journalFinancialYear, currentFY, journalStartDate, journalEndDate, journalSearch]);

  const filteredJournalTotals = useMemo(() => filteredServerJournals.reduce((totals, journal) => ({
    debit: totals.debit + (Number(journal.totalDebit) || 0),
    credit: totals.credit + (Number(journal.totalCredit) || 0),
  }), { debit: 0, credit: 0 }), [filteredServerJournals]);

  return (
    <div className="space-y-6 pb-20 text-slate-900">
      {/* 1. TOP HERO WORKBENCH HEADER */}
      <section className="relative overflow-hidden rounded-[2.5rem] border border-slate-200/80 bg-gradient-to-br from-slate-950 via-slate-900 to-amber-950 p-6 md:p-8 text-white shadow-2xl">
        <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-amber-500/10 blur-3xl" />
        <div className="absolute -left-16 -bottom-16 h-64 w-64 rounded-full bg-blue-500/10 blur-3xl" />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-tr from-amber-400 to-amber-200 font-serif text-2xl font-black text-slate-950 shadow-lg shadow-amber-500/20">
                ੴ
              </span>
              <div className="flex items-center gap-2">
                <Badge variant="secondary" className="border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-[11px] font-black uppercase tracking-widest text-amber-300 backdrop-blur-md">
                  CA-Grade Control Hub
                </Badge>
                <Badge variant="outline" className="border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-[11px] font-black uppercase tracking-widest text-emerald-300">
                  <ShieldCheck className="mr-1.5 h-3.5 w-3.5 text-emerald-400" /> Statutory Audit Ready
                </Badge>
              </div>
            </div>

            <div>
              <h1 className="text-2xl md:text-4xl font-black tracking-tight text-white">
                Account Management Centre
              </h1>
              <p className="mt-1 max-w-2xl text-xs md:text-sm text-slate-300">
                One professional workspace for account overview, posted journal activity, Tally reconciliation, financial reports and audit exceptions.
              </p>
            </div>
          </div>

          {/* Quick Actions in Header */}
          <div className="flex flex-wrap items-center gap-2.5">
            <Link href="/dashboard/accounts/journal-vouchers">
              <Button className="h-10 rounded-2xl bg-amber-400 font-black text-slate-950 shadow-lg shadow-amber-400/20 hover:bg-amber-300 hover:scale-[1.02] transition-all">
                <FileCheck2 className="mr-2 h-4 w-4" /> New Journal Voucher
              </Button>
            </Link>
            <Link href="/dashboard/accounts/reports">
              <Button variant="outline" className="h-10 rounded-2xl border-white/20 bg-white/10 text-white backdrop-blur-md hover:bg-white/20 hover:text-white transition-all">
                <BarChart3 className="mr-2 h-4 w-4" /> Reports & Trial Balance
              </Button>
            </Link>
            <Button
              variant="ghost"
              size="icon"
              onClick={loadLocalData}
              title="Refresh ledger state"
              className="h-10 w-10 rounded-2xl border border-white/10 bg-white/5 text-slate-300 hover:bg-white/15 hover:text-white"
            >
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* FINANCIAL SUMMARY METRIC STRIP */}
        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5 border-t border-white/10 pt-6">
          <div className="rounded-2xl bg-white/5 p-3.5 backdrop-blur-md border border-white/5">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Ledger Accounts</span>
            <div className="mt-1 text-xl md:text-2xl font-black tabular-nums text-white">{accounts.length}</div>
            <p className="mt-0.5 text-[10px] text-amber-300/80">Chart of Accounts</p>
          </div>

          <div className="rounded-2xl bg-white/5 p-3.5 backdrop-blur-md border border-white/5">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Vouchers</span>
            <div className="mt-1 text-xl md:text-2xl font-black tabular-nums text-white">
              {vouchers.length + serverJournals.length}
            </div>
            <p className="mt-0.5 text-[10px] text-blue-300/80">Local & Server Posted</p>
          </div>

          <div className="rounded-2xl bg-white/5 p-3.5 backdrop-blur-md border border-white/5">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Day Book Records</span>
            <div className="mt-1 text-xl md:text-2xl font-black tabular-nums text-white">{dayBook.length}</div>
            <p className="mt-0.5 text-[10px] text-emerald-300/80">Cash & Bank Lines</p>
          </div>

          <div className="rounded-2xl bg-white/5 p-3.5 backdrop-blur-md border border-white/5">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Trial Balance Status</span>
            <div className="mt-1 flex items-center gap-1.5 text-lg md:text-xl font-black">
              {health.balanced ? (
                <>
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                  <span className="text-emerald-300">Balanced</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="h-5 w-5 text-amber-400" />
                  <span className="text-amber-300">Diff {inr(health.difference)}</span>
                </>
              )}
            </div>
            <p className="mt-0.5 text-[10px] text-slate-400">Dr {inr(health.debit)} · Cr {inr(health.credit)}</p>
          </div>

          <div className="col-span-2 sm:col-span-4 lg:col-span-1 rounded-2xl bg-white/5 p-3.5 backdrop-blur-md border border-white/5">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Audit Discrepancies</span>
            <div className="mt-1 flex items-center gap-1.5 text-lg md:text-xl font-black">
              {auditAnalysis.issues.length === 0 ? (
                <span className="text-emerald-300">0 Flags</span>
              ) : (
                <span className="text-rose-400">{auditAnalysis.issues.length} Items Flagged</span>
              )}
            </div>
            <p className="mt-0.5 text-[10px] text-rose-300/80">Real-time mismatch detector</p>
          </div>
        </div>
      </section>

      {/* 2. REAL-TIME AUDIT DISCREPANCY & MISMATCH ALERT BANNER */}
      {auditAnalysis.issues.length > 0 && (
        <section className="rounded-3xl border border-rose-200 bg-rose-50/60 p-5 shadow-sm">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 rounded-xl bg-rose-500/10 p-2.5 text-rose-600">
                <FileWarning className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-black text-rose-950">Audit Discrepancy & Mismatch Alert</h3>
                  <Badge variant="destructive" className="text-[10px] font-bold">
                    {auditAnalysis.issues.length} ACTION REQUIRED
                  </Badge>
                </div>
                <p className="mt-0.5 text-xs text-rose-800">
                  The automated reconciliation engine identified potential discrepancies between journals, mappings, or Tally batches.
                </p>
              </div>
            </div>

            <Button
              size="sm"
              onClick={() => setActiveTab('audit')}
              className="w-fit rounded-xl bg-rose-600 text-xs font-bold text-white hover:bg-rose-700"
            >
              <Eye className="mr-1.5 h-3.5 w-3.5" /> View Audit Breakdown
            </Button>
          </div>

          {/* Issue Cards Carousel/Grid */}
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {auditAnalysis.issues.map((issue) => (
              <div
                key={issue.id}
                className="flex flex-col justify-between rounded-2xl border border-rose-200/80 bg-white p-4 shadow-sm"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-rose-700">
                      {issue.category.toUpperCase()}
                    </span>
                    <Badge variant={issue.severity === 'high' ? 'destructive' : 'secondary'} className="text-[9px]">
                      {issue.severity.toUpperCase()}
                    </Badge>
                  </div>
                  <h4 className="mt-1 text-xs font-bold text-slate-900">{issue.title}</h4>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-600">{issue.description}</p>
                </div>
                <div className="mt-3 pt-3 border-t border-slate-100">
                  <Link
                    href={issue.actionHref}
                    className="inline-flex items-center text-[11px] font-bold text-rose-600 hover:text-rose-700"
                  >
                    <span>{issue.actionLabel}</span>
                    <ArrowRight className="ml-1 h-3 w-3" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 3. WORKSPACE TABS */}
      <Tabs value={activeTab} onValueChange={(val: any) => setActiveTab(val)} className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b pb-4">
          <TabsList className="h-11 rounded-2xl bg-slate-100 p-1 overflow-x-auto">
            <TabsTrigger value="financial_centre" className="rounded-xl px-4 text-xs font-black data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm text-orange-700">
              <Sparkles className="mr-1.5 h-3.5 w-3.5 text-orange-600" /> Financial Management Centre (15 Slides)
            </TabsTrigger>
            <TabsTrigger value="account_overview" className="rounded-xl px-4 text-xs font-black data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm">
              <BarChart3 className="mr-1.5 h-3.5 w-3.5" /> Account Overview
            </TabsTrigger>
            <TabsTrigger value="overview" className="rounded-xl px-4 text-xs font-black data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm">
              <Layers className="mr-1.5 h-3.5 w-3.5" /> Accounting Modules
            </TabsTrigger>
            <TabsTrigger value="audit" className="rounded-xl px-4 text-xs font-black data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm">
              <Scale className="mr-1.5 h-3.5 w-3.5" /> Discrepancy & Health Matrix
              {auditAnalysis.issues.length > 0 && (
                <Badge variant="destructive" className="ml-2 h-4 px-1 text-[9px] font-bold">
                  {auditAnalysis.issues.length}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="tally_reconciliation" className="rounded-xl px-4 text-xs font-black data-[state=active]:bg-white data-[state=active]:text-slate-900 data-[state=active]:shadow-sm">
              <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" /> TallyPrime Reconciler
            </TabsTrigger>
          </TabsList>

          <div className="flex items-center gap-2">
            <Badge variant="outline" className="border-slate-300 bg-white text-xs font-black text-slate-700">
              {currentFY} Active Period
            </Badge>
          </div>
        </div>

        {/* TAB 0: FINANCIAL MANAGEMENT CENTRE (15 INTEGRATED SLIDES) */}
        <TabsContent value="financial_centre" className="space-y-6 focus:outline-none">
          <FinancialManagementCentre />
        </TabsContent>

        {/* TAB 1: ACCOUNT OVERVIEW */}
        <TabsContent value="account_overview" className="space-y-6 focus:outline-none">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <Card className="rounded-2xl border-slate-200 shadow-sm">
              <CardHeader className="pb-2"><CardDescription>Chart of Accounts</CardDescription><CardTitle className="text-2xl">{accounts.length}</CardTitle></CardHeader>
              <CardContent className="pt-0"><Link className="text-xs font-bold text-indigo-600 hover:underline" href="/dashboard/accounts/chart-of-accounts">Open account register →</Link></CardContent>
            </Card>
            <Card className="rounded-2xl border-slate-200 shadow-sm">
              <CardHeader className="pb-2"><CardDescription>Posted Journal Entries</CardDescription><CardTitle className="text-2xl">{filteredServerJournals.length}</CardTitle></CardHeader>
              <CardContent className="pt-0"><p className="text-xs text-slate-500">Server-posted records in selected period</p></CardContent>
            </Card>
            <Card className="rounded-2xl border-slate-200 shadow-sm">
              <CardHeader className="pb-2"><CardDescription>Posted Debit Total</CardDescription><CardTitle className="text-xl">{inr(filteredJournalTotals.debit)}</CardTitle></CardHeader>
              <CardContent className="pt-0"><p className="text-xs text-slate-500">{journalFinancialYear === 'ALL' ? 'All financial years' : journalFinancialYear === 'CURRENT' ? currentFY : journalFinancialYear}</p></CardContent>
            </Card>
            <Card className="rounded-2xl border-slate-200 shadow-sm">
              <CardHeader className="pb-2"><CardDescription>Posted Credit Total</CardDescription><CardTitle className="text-xl">{inr(filteredJournalTotals.credit)}</CardTitle></CardHeader>
              <CardContent className="pt-0"><p className="text-xs text-slate-500">Filtered journal activity</p></CardContent>
            </Card>
            <Card className="rounded-2xl border-slate-200 shadow-sm">
              <CardHeader className="pb-2"><CardDescription>Posting Exceptions</CardDescription><CardTitle className={`text-2xl ${auditAnalysis.openExceptions.length ? 'text-amber-600' : 'text-emerald-600'}`}>{auditAnalysis.openExceptions.length}</CardTitle></CardHeader>
              <CardContent className="pt-0"><Button variant="link" className="h-auto p-0 text-xs" onClick={() => setActiveTab('audit')}>Review audit exceptions →</Button></CardContent>
            </Card>
          </div>

          <Card className="overflow-hidden rounded-3xl border-slate-200 shadow-sm">
            <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-slate-50 via-white to-emerald-50/70 p-5 sm:p-6">
              <div className="flex items-start gap-3">
                <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 shadow-sm">
                  <Landmark className="h-5 w-5 animate-pulse" />
                  <span className="absolute -right-1 -top-1 h-3 w-3 animate-ping rounded-full bg-emerald-400/70" />
                  <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-white bg-emerald-500" />
                </div>
                <div>
                  <CardTitle className="text-base font-black">Bank & Fee Collection Accounts</CardTitle>
                  <CardDescription className="mt-1 max-w-3xl text-xs leading-relaxed">
                    Tally bank ledgers and balances, UPI setup for fee collection, and the active receiving account in one place. Bank statements remain available separately for reconciliation.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-4 sm:p-6">
              <CoupiBankAccountsManager branchId={currentBranchId || currentUserProfile?.branchId || undefined} />
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-slate-200 shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-2 text-base"><SlidersHorizontal className="h-4 w-4" /> Account Activity Filters</CardTitle>
              <CardDescription className="text-xs">View posted journal amounts by financial year, date range, or narration/source. These filters do not alter accounting records.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
                <div className="space-y-1"><label htmlFor="journal-financial-year" className="text-xs font-bold text-slate-600">Financial year</label><Select value={journalFinancialYear} onValueChange={setJournalFinancialYear}><SelectTrigger id="journal-financial-year" className="h-10 rounded-xl bg-white"><SelectValue placeholder="Select financial year" /></SelectTrigger><SelectContent><SelectItem value="CURRENT">Current ({currentFY})</SelectItem><SelectItem value="ALL">All financial years</SelectItem>{journalFinancialYears.filter((year) => year !== currentFY).map((year) => <SelectItem key={year} value={year}>{year}</SelectItem>)}</SelectContent></Select></div>
                <div className="space-y-1"><label htmlFor="journal-start-date" className="text-xs font-bold text-slate-600">From date</label><input id="journal-start-date" type="date" value={journalStartDate} onChange={(event) => setJournalStartDate(event.target.value)} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" /></div>
                <div className="space-y-1"><label htmlFor="journal-end-date" className="text-xs font-bold text-slate-600">To date</label><input id="journal-end-date" type="date" min={journalStartDate || undefined} value={journalEndDate} onChange={(event) => setJournalEndDate(event.target.value)} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" /></div>
                <div className="space-y-1 md:col-span-2"><label htmlFor="journal-search" className="text-xs font-bold text-slate-600">Search posted activity</label><input id="journal-search" type="search" placeholder="Narration, source module, voucher reference…" value={journalSearch} onChange={(event) => setJournalSearch(event.target.value)} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" /></div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                <p className="text-xs text-slate-500">Showing <strong>{filteredServerJournals.length}</strong> of {serverJournals.length} posted entries · Credit total: <strong>{inr(filteredJournalTotals.credit)}</strong></p>
                <Button variant="outline" size="sm" className="rounded-xl" onClick={() => { setJournalFinancialYear('CURRENT'); setJournalStartDate(''); setJournalEndDate(''); setJournalSearch(''); }}>Clear filters</Button>
              </div>
            </CardContent>
          </Card>

          <Card className="overflow-hidden rounded-2xl border-slate-200 shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between gap-3 border-b bg-slate-50/70">
              <div><CardTitle className="text-base">Posted Journal Activity</CardTitle><CardDescription className="mt-1 text-xs">Select a record to open the accounting report workspace for detailed ledger review.</CardDescription></div>
              <Link href="/dashboard/accounts/reports"><Button size="sm" variant="outline" className="rounded-xl">All financial reports <ArrowRight className="ml-1 h-3.5 w-3.5" /></Button></Link>
            </CardHeader>
            <CardContent className="p-0">
              {filteredServerJournals.length === 0 ? <div className="p-10 text-center text-sm text-slate-500">No posted journal entries match these filters. Clear filters or check the selected branch and accounting period.</div> : (
                <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Accounting date</th><th className="px-4 py-3">Narration / source</th><th className="px-4 py-3">Reference</th><th className="px-4 py-3 text-right">Debit</th><th className="px-4 py-3 text-right">Credit</th><th className="px-4 py-3 text-right">Drill down</th></tr></thead><tbody className="divide-y divide-slate-100">{filteredServerJournals.slice(0, 50).map((journal) => <tr key={journal.id} className="hover:bg-slate-50"><td className="whitespace-nowrap px-4 py-3 text-slate-600">{journal.accountingDate ? new Date(journal.accountingDate).toLocaleDateString('en-IN') : '—'}</td><td className="min-w-56 px-4 py-3"><div className="font-semibold text-slate-900">{journal.narration || journal.sourceModule || 'Journal entry'}</div><div className="mt-1 text-xs text-slate-500">{journal.sourceModule || 'Accounting'}{journal.lines?.length ? ` · ${journal.lines.length} lines` : ''}</div></td><td className="px-4 py-3 font-mono text-xs text-slate-600">{journal.sourceRecordId || journal.id}</td><td className="whitespace-nowrap px-4 py-3 text-right font-mono">{inr(Number(journal.totalDebit) || 0)}</td><td className="whitespace-nowrap px-4 py-3 text-right font-mono">{inr(Number(journal.totalCredit) || 0)}</td><td className="px-4 py-3 text-right"><Link href="/dashboard/accounts/reports#ledger-statement" className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:underline">View report <ArrowRight className="h-3 w-3" /></Link></td></tr>)}</tbody></table></div>
              )}
              {filteredServerJournals.length > 50 && <p className="border-t px-4 py-3 text-xs text-slate-500">Showing the latest 50 matching entries. Narrow the date range to inspect a smaller period.</p>}
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            <Link href="/dashboard/accounts/income-expenditure"><Card className="h-full rounded-2xl transition hover:border-indigo-300 hover:shadow-md"><CardContent className="flex items-center gap-3 p-5"><TrendingUp className="h-8 w-8 text-emerald-600" /><div><p className="font-bold">Income & Expenditure</p><p className="text-xs text-slate-500">Review institution income and spending</p></div><ArrowRight className="ml-auto h-4 w-4" /></CardContent></Card></Link>
            <Link href="/dashboard/accounts/reports"><Card className="h-full rounded-2xl transition hover:border-indigo-300 hover:shadow-md"><CardContent className="flex items-center gap-3 p-5"><Scale className="h-8 w-8 text-indigo-600" /><div><p className="font-bold">Trial Balance & Statements</p><p className="text-xs text-slate-500">Open statutory financial statements</p></div><ArrowRight className="ml-auto h-4 w-4" /></CardContent></Card></Link>
            <Link href="/dashboard/accounts/tally-integration"><Card className="h-full rounded-2xl transition hover:border-indigo-300 hover:shadow-md"><CardContent className="flex items-center gap-3 p-5"><FileSpreadsheet className="h-8 w-8 text-orange-600" /><div><p className="font-bold">Tally Import & Mapping</p><p className="text-xs text-slate-500">Review imports and account mapping</p></div><ArrowRight className="ml-auto h-4 w-4" /></CardContent></Card></Link>
          </div>
        </TabsContent>

        {/* TAB 2: MODULES DIRECTORY */}
        <TabsContent value="overview" className="space-y-6 focus:outline-none">
          {/* SEARCH & CATEGORY CHIPS */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {tags.map((tag) => (
                <Button
                  key={tag}
                  variant={selectedTag === tag ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setSelectedTag(tag)}
                  className={`h-8 rounded-xl text-[11px] font-bold ${
                    selectedTag === tag
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {tag}
                </Button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search accounting modules..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs placeholder:text-slate-400 focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400/20"
              />
            </div>
          </div>

          {/* MODERN MODULE CARDS GRID */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {filteredModules.map((mod, idx) => {
              const Icon = mod.icon;
              return (
                <Link key={idx} href={mod.href} className="group block focus:outline-none">
                  <Card className="h-full rounded-[2rem] border border-slate-200/80 bg-white p-6 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-amber-400/50 hover:shadow-xl relative overflow-hidden flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-4">
                        <div className={`h-12 w-12 rounded-2xl bg-gradient-to-br ${mod.color} flex items-center justify-center shadow-sm border group-hover:scale-110 transition-transform`}>
                          <Icon className="h-6 w-6" />
                        </div>
                        <Badge variant="secondary" className="text-[10px] font-black uppercase tracking-wider text-slate-700 bg-slate-100">
                          {mod.badge}
                        </Badge>
                      </div>

                      <CardTitle className="text-base font-black tracking-tight text-slate-900 group-hover:text-amber-600 transition-colors flex items-center justify-between">
                        <span>{mod.title}</span>
                        <ExternalLink className="h-4 w-4 text-amber-500 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
                      </CardTitle>

                      <p className="mt-1 text-[11px] font-bold text-amber-700 tracking-wider">
                        {mod.punjabi}
                      </p>

                      <p className="mt-2.5 text-xs font-medium leading-relaxed text-slate-600">
                        {mod.desc}
                      </p>
                    </div>

                    <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-slate-800 group-hover:text-amber-600 transition-colors">
                      <span className="flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500"></span>
                        {mod.tag}
                      </span>
                      <div className="flex items-center gap-1 text-[11px] font-black">
                        <span>Launch</span>
                        <ChevronRight className="h-3.5 w-3.5 group-hover:translate-x-1 transition-transform" />
                      </div>
                    </div>
                  </Card>
                </Link>
              );
            })}
          </div>
        </TabsContent>

        {/* TAB 2: AUDIT & HEALTH MATRIX */}
        <TabsContent value="audit" className="space-y-6 focus:outline-none">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Left: General Ledger Health Audit */}
            <Card className="rounded-3xl border-slate-200">
              <CardHeader className="p-6 pb-4 border-b">
                <CardTitle className="flex items-center gap-2 text-base font-black">
                  <Scale className="h-5 w-5 text-indigo-600" /> General Ledger Balance Status
                </CardTitle>
                <CardDescription className="text-xs">
                  Automated trial balance verification comparing Chart of Accounts balances and server-posted journals.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6 space-y-4">
                <div className="rounded-2xl border p-4 bg-slate-50/60 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-600">Local Chart of Accounts Debits</span>
                    <span className="font-mono text-xs font-black text-slate-900">{inr(health.debit)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-600">Local Chart of Accounts Credits</span>
                    <span className="font-mono text-xs font-black text-slate-900">{inr(health.credit)}</span>
                  </div>
                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">Local Net Difference</span>
                    <span className={`font-mono text-xs font-black ${health.difference < 0.05 ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {inr(health.difference)} {health.difference < 0.05 ? '(Balanced)' : '(Discrepancy)'}
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl border p-4 bg-slate-50/60 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-600">Server Posted Journal Debits</span>
                    <span className="font-mono text-xs font-black text-slate-900">{inr(health.serverDebitTotal)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-600">Server Posted Journal Credits</span>
                    <span className="font-mono text-xs font-black text-slate-900">{inr(health.serverCreditTotal)}</span>
                  </div>
                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">Server Posting Balance</span>
                    <span className={`font-mono text-xs font-black ${health.serverDifference < 0.05 ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {health.serverDifference < 0.05 ? 'Strictly Balanced (0.00)' : `Diff: ${inr(health.serverDifference)}`}
                    </span>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-900 flex items-start gap-2.5">
                  <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <p>
                    Under CA Audit rules, every journal voucher must have equal Debits and Credits before official posting. Any variance here must be corrected via an Adjustment Voucher or Opening Balance update.
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Right: Detected Mismatch Breakdown */}
            <Card className="rounded-3xl border-slate-200">
              <CardHeader className="p-6 pb-4 border-b">
                <CardTitle className="flex items-center gap-2 text-base font-black">
                  <FileWarning className="h-5 w-5 text-rose-600" /> Detected Audit Exceptions
                </CardTitle>
                <CardDescription className="text-xs">
                  Active flags requiring accountant or auditor review.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6 space-y-3">
                {auditAnalysis.issues.length === 0 ? (
                  <div className="py-12 text-center text-xs text-muted-foreground">
                    <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500 mb-2" />
                    <p className="font-bold text-slate-800">No Discrepancies Detected</p>
                    <p className="mt-1">All accounts, vouchers, and posting streams satisfy double-entry balance constraints.</p>
                  </div>
                ) : (
                  auditAnalysis.issues.map((issue) => (
                    <div key={issue.id} className="p-3.5 rounded-2xl border border-rose-200/80 bg-rose-50/30 flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-rose-950">{issue.title}</span>
                          <Badge variant="outline" className="text-[9px] uppercase border-rose-300 text-rose-700">
                            {issue.category}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-slate-600 leading-normal">{issue.description}</p>
                      </div>
                      <Link href={issue.actionHref}>
                        <Button size="sm" variant="outline" className="h-8 rounded-xl text-xs font-bold border-rose-300 text-rose-700 hover:bg-rose-100">
                          Rectify
                        </Button>
                      </Link>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* TAB 3: TALLYPRIME RECONCILIATION */}
        <TabsContent value="tally_reconciliation" className="space-y-6 focus:outline-none">
          <Card className="rounded-3xl border-slate-200">
            <CardHeader className="p-6 pb-4 border-b">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base font-black">
                    <FileSpreadsheet className="h-5 w-5 text-orange-600" /> TallyPrime vs SGPC Ledger Reconciliation Desk
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Inspect imported Tally batches, unmapped ledger heads, and synchronize XML voucher registers.
                  </CardDescription>
                </div>
                <Link href="/dashboard/accounts/tally-integration">
                  <Button size="sm" className="rounded-xl bg-orange-600 text-xs font-bold text-white hover:bg-orange-700">
                    Open Full Tally Live Gateway
                  </Button>
                </Link>
              </div>
            </CardHeader>
            <CardContent className="p-6 space-y-6">
              {/* Metric stats */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-2xl border border-slate-200 p-4 bg-slate-50/50">
                  <span className="text-xs font-bold text-slate-500 uppercase">Imported Tally Batches</span>
                  <div className="mt-1 text-2xl font-black text-slate-900">{tallyBatches.length}</div>
                  <p className="text-[11px] text-slate-500 mt-0.5">Stored local imports</p>
                </div>

                <div className="rounded-2xl border border-slate-200 p-4 bg-slate-50/50">
                  <span className="text-xs font-bold text-slate-500 uppercase">Tally Imported Vouchers</span>
                  <div className="mt-1 text-2xl font-black text-slate-900">{auditAnalysis.totalTallyImportedVouchers}</div>
                  <p className="text-[11px] text-slate-500 mt-0.5">Parsed transactions</p>
                </div>

                <div className="rounded-2xl border border-slate-200 p-4 bg-slate-50/50">
                  <span className="text-xs font-bold text-slate-500 uppercase">Unmapped Tally Heads</span>
                  <div className={`mt-1 text-2xl font-black ${auditAnalysis.unmappedTallyCount > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                    {auditAnalysis.unmappedTallyCount}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {auditAnalysis.unmappedTallyCount > 0 ? 'Requires account mapping' : 'Fully mapped'}
                  </p>
                </div>
              </div>

              {/* Tally Batches List */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">Recent Tally Batches</h4>
                {tallyBatches.length === 0 ? (
                  <div className="py-8 text-center text-xs text-muted-foreground border border-dashed rounded-2xl">
                    <p>No Tally batches imported yet on this device.</p>
                    <Link href="/dashboard/accounts/tally-integration" className="mt-2 inline-block font-bold text-orange-600 hover:underline">
                      Upload Tally XML or Excel Backup →
                    </Link>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b bg-slate-50 font-bold text-slate-700">
                        <tr>
                          <th className="p-3">Batch Name</th>
                          <th className="p-3">Format</th>
                          <th className="p-3">Import Date</th>
                          <th className="p-3">Ledgers</th>
                          <th className="p-3">Vouchers</th>
                          <th className="p-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {tallyBatches.map((batch) => (
                          <tr key={batch.id} className="hover:bg-slate-50/60">
                            <td className="p-3 font-bold text-slate-900">{batch.fileName || batch.id}</td>
                            <td className="p-3">
                              <Badge variant="outline" className="text-[10px] font-mono">
                                {batch.formatType}
                              </Badge>
                            </td>
                            <td className="p-3 text-slate-600">{new Date(batch.importedAt).toLocaleDateString()}</td>
                            <td className="p-3 font-mono">{batch.ledgers?.length || 0}</td>
                            <td className="p-3 font-mono">{batch.vouchers?.length || 0}</td>
                            <td className="p-3 text-right">
                              <Link href="/dashboard/accounts/tally-integration">
                                <Button variant="ghost" size="sm" className="h-7 text-xs font-bold text-orange-600 hover:text-orange-700">
                                  Manage Batch →
                                </Button>
                              </Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
