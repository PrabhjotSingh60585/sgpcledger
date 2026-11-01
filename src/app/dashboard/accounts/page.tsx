'use client';

import * as React from 'react';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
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
  Scale,
  RefreshCw,
  Search,
  Landmark,
  Coins,
  CheckCircle2
} from 'lucide-react';
import { getStoredAccounts, getStoredJournalVouchers, getStoredDayBook } from '@/lib/accounts-store';
import { getStoredTallyBatches, TallyImportBatch } from '@/lib/tally-importer';
import type { AccountHead, JournalVoucher, DayBookEntry } from '@/lib/types';
import { useFirestore } from '@/firebase';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { useData } from '@/context/data-context';
import { CoupiBankAccountsManager, isEligibleFeeBankAccount } from '@/components/fees/coupi-bank-accounts-manager';
import { FinancialManagementCentre } from '@/components/finance-centre/financial-management-centre';
import { BRSClient } from '@/app/dashboard/brs/brs-client';
import { ChequeRegisterClient } from '@/app/dashboard/cheque-register/cheque-register-client';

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

const MODULES = [
  {
    title: 'Bank & Cash Desk',
    punjabi: 'ਬੈਂਕ ਅਤੇ ਰੋਕੜ ਡੈਸਕ',
    desc: 'Operational institutional bank accounts, statement verification, UPI QR IDs & live cash in hand balances.',
    href: '#bank-accounts-desk',
    icon: Landmark,
    badge: 'Bank Desk',
    color: 'from-emerald-500/20 to-teal-500/20 text-emerald-800 border-emerald-300',
    tag: 'Cash & Bank',
    isBankDesk: true,
  },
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
    desc: 'Daily cash and bank inflows, outflows, date-to-date filtering, voucher receipts & PDF download.',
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
  const { currentUserProfile, currentBranchId } = useData();

  const [accounts, setAccounts] = useState<AccountHead[]>([]);
  const [, setVouchers] = useState<JournalVoucher[]>([]);
  const [dayBook, setDayBook] = useState<DayBookEntry[]>([]);
  const [tallyBatches, setTallyBatches] = useState<TallyImportBatch[]>([]);
  const [serverJournals, setServerJournals] = useState<ServerJournal[]>([]);
  const [, setPostingExceptions] = useState<any[]>([]);
  const [selectedTag, setSelectedTag] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  
  // Tabs: financial_centre | bank_accounts | day_book_quick | modules | account_overview | tally_reconciliation | audit
  const [activeTab, setActiveTab] = useState<'financial_centre' | 'bank_accounts' | 'day_book_quick' | 'modules' | 'account_overview' | 'tally_reconciliation' | 'audit' | 'brs' | 'cheques'>('financial_centre');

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

  // Operational Bank & Cash Statistics
  const bankAndCashStats = useMemo(() => {
    const eligibleBankAccounts = accounts.filter(isEligibleFeeBankAccount);
    const totalBankBalance = eligibleBankAccounts.reduce((sum, a) => {
      const bal = Number(a.currentBalance || a.openingBalance || 0);
      return sum + (a.balanceType === 'Cr' ? -bal : bal);
    }, 0);

    const cashAccount = accounts.find(a => a.name.toLowerCase().includes('cash in hand') || a.name.toLowerCase().includes('counter cash'));
    const cashBalance = cashAccount ? (cashAccount.currentBalance || cashAccount.openingBalance || 0) : 0;

    const todayDate = new Date().toISOString().split('T')[0];
    const todayEntries = dayBook.filter(e => e.date === todayDate);

    return {
      eligibleBankAccounts,
      totalBankBalance,
      bankCount: eligibleBankAccounts.length,
      cashBalance,
      todayVouchersCount: todayEntries.length,
      totalDayBookCount: dayBook.length,
    };
  }, [accounts, dayBook]);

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

  const tags = ['ALL', 'Cash & Bank', 'Master Records', 'Daily Registers', 'Journal Entries', 'Financial Statements', 'Sync & Import', 'Reconciliation'];

  // Top Tabs Config (Modern Fee Hub Pill Navigation)
  const topNavTabs = [
    { id: 'financial_centre', label: 'Financial Centre', icon: Landmark, count: '12 Slides' },
    { id: 'account_overview', label: 'Chart of Accounts', icon: BookOpen, count: accounts.length > 0 ? `${accounts.length} Heads` : null },
    { id: 'bank_accounts', label: 'Bank Accounts', icon: Building2, count: bankAndCashStats.bankCount > 0 ? `${bankAndCashStats.bankCount} Banks` : null, isHighlight: true },
    { id: 'brs', label: 'Bank Reconciliation', icon: Scale, count: null },
    { id: 'cheques', label: 'Cheque Register', icon: FileCheck2, count: null },
    { id: 'tally_reconciliation', label: 'Tally Gateway', icon: FileSpreadsheet, count: tallyBatches.length > 0 ? `${tallyBatches.length} Batches` : null },
    { id: 'modules', label: 'Accounting Modules', icon: Layers, count: null },
    { id: 'day_book_quick', label: 'Day Book Register', icon: Calendar, count: dayBook.length > 0 ? `${dayBook.length}` : null },
    { id: 'audit', label: 'Double-Entry Audit', icon: ShieldCheck, count: health.balanced ? 'Verified 🟢' : 'Audit Check ⚖️' },
  ];

  return (
    <div className="space-y-6 pb-20 text-slate-900">
      {/* 1. TOP HERO EXECUTIVE BANNER (FEE HUB MODERN UI) */}
      <section className="relative overflow-hidden rounded-[2.5rem] border border-slate-200/80 bg-gradient-to-r from-slate-900 via-[#0f2744] to-slate-900 p-6 md:p-8 text-white shadow-2xl">
        <div className="absolute top-0 right-0 w-96 h-96 bg-orange-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between z-10">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-tr from-amber-400 to-amber-200 font-serif text-2xl font-black text-slate-950 shadow-lg shadow-amber-500/20">
                ੴ
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant="secondary" className="border border-orange-400/30 bg-orange-400/15 px-3 py-1 text-[11px] font-black uppercase tracking-widest text-orange-300 backdrop-blur-md">
                  SGPC Institutional Financial Registry
                </Badge>
                <Badge variant="outline" className="border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-[11px] font-black uppercase tracking-widest text-emerald-300">
                  <ShieldCheck className="mr-1.5 h-3.5 w-3.5 text-emerald-400" /> Statutory Audit Ready
                </Badge>
              </div>
            </div>

            <div>
              <h1 className="text-2xl md:text-4xl font-black tracking-tight text-white">
                Accounts Management Bureau
              </h1>
              <p className="text-xs md:text-sm font-bold text-amber-300 uppercase tracking-widest mt-0.5">
                ਵਿੱਤੀ ਪ੍ਰਬੰਧਨ ਅਤੇ ਲੇਖਾ ਕੇਂਦਰ • Full Double-Entry Accounting Architecture
              </p>
              <p className="mt-1 max-w-2xl text-xs md:text-sm text-slate-300 leading-relaxed font-medium">
                Unified master financial database connecting bank accounts, cash counter, daily vouchers, Tally-reconciled ledgers, and institutional reports.
              </p>
            </div>
          </div>

          {/* QUICK ACTION BUTTONS IN HERO INCLUDING THE PROMINENT BANK BUTTON */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* 🏦 PROMINENT BANK BUTTON */}
            <Button
              onClick={() => setActiveTab('bank_accounts')}
              className="h-11 px-5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider shadow-lg shadow-emerald-500/25 hover:scale-[1.02] transition-all flex items-center gap-2 border border-emerald-400"
            >
              <Landmark className="h-4 w-4 text-slate-950" />
              <span>🏦 Bank & Cash Accounts</span>
              <Badge className="ml-1 bg-slate-950 text-emerald-300 text-[10px] font-black px-1.5 py-0.2">
                {bankAndCashStats.bankCount}
              </Badge>
            </Button>

            <Link href="/dashboard/accounts/day-book">
              <Button className="h-11 px-4 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs uppercase tracking-wider shadow-md hover:scale-[1.02] transition-all flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-slate-950" />
                <span>Day Book & Cash Book</span>
              </Button>
            </Link>

            <Link href="/dashboard/accounts/journal-vouchers">
              <Button variant="outline" className="h-11 px-4 rounded-2xl border-white/25 bg-white/10 text-white backdrop-blur-md hover:bg-white/20 hover:text-white text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5">
                <FileCheck2 className="h-4 w-4" />
                <span>New Voucher</span>
              </Button>
            </Link>

            <Button
              variant="ghost"
              size="icon"
              onClick={loadLocalData}
              title="Refresh ledger state"
              className="h-11 w-11 rounded-2xl border border-white/15 bg-white/5 text-slate-300 hover:bg-white/20 hover:text-white"
            >
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </section>

      {/* 2. FEE HUB STYLE KPI SUMMARY STRIP */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        {/* Card 1: Bank Balances */}
        <Card 
          onClick={() => setActiveTab('bank_accounts')}
          className="rounded-3xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/70 to-white shadow-sm hover:shadow-md transition-all cursor-pointer group"
        >
          <CardContent className="p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800">
                Operational Banks
              </span>
              <div className="h-7 w-7 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Landmark className="h-3.5 w-3.5" />
              </div>
            </div>
            <h3 className="text-xl md:text-2xl font-black text-emerald-950 font-mono">
              {inr(bankAndCashStats.totalBankBalance)}
            </h3>
            <p className="text-[10px] font-bold text-emerald-700 flex items-center gap-1">
              <span>{bankAndCashStats.bankCount} Verified Accounts</span>
              <span className="text-emerald-500 font-black">→ Open Desk</span>
            </p>
          </CardContent>
        </Card>

        {/* Card 2: Cash in Hand */}
        <Card className="rounded-3xl border border-amber-200/80 bg-gradient-to-br from-amber-50/70 to-white shadow-sm">
          <CardContent className="p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-800">
                Cash in Hand (ਰੋਕੜ)
              </span>
              <div className="h-7 w-7 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                <Coins className="h-3.5 w-3.5" />
              </div>
            </div>
            <h3 className="text-xl md:text-2xl font-black text-slate-900 font-mono">
              {inr(bankAndCashStats.cashBalance)}
            </h3>
            <p className="text-[10px] font-bold text-amber-700">
              Counter Cash Balance
            </p>
          </CardContent>
        </Card>

        {/* Card 3: Day Book Volume */}
        <Card 
          onClick={() => setActiveTab('day_book_quick')}
          className="rounded-3xl border border-blue-200/80 bg-gradient-to-br from-blue-50/70 to-white shadow-sm hover:shadow-md transition-all cursor-pointer group"
        >
          <CardContent className="p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-blue-800">
                Day Book Turnover
              </span>
              <div className="h-7 w-7 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Calendar className="h-3.5 w-3.5" />
              </div>
            </div>
            <h3 className="text-xl md:text-2xl font-black text-slate-900 font-mono">
              {bankAndCashStats.totalDayBookCount} Vouchers
            </h3>
            <p className="text-[10px] font-bold text-blue-700">
              Date-to-Date Registers
            </p>
          </CardContent>
        </Card>

        {/* Card 4: Double-Entry Equilibrium */}
        <Card className="rounded-3xl border border-purple-200/80 bg-gradient-to-br from-purple-50/70 to-white shadow-sm">
          <CardContent className="p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-purple-800">
                Double-Entry Trail
              </span>
              <div className="h-7 w-7 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
                <Scale className="h-3.5 w-3.5" />
              </div>
            </div>
            <h3 className="text-xl md:text-2xl font-black text-slate-900 font-mono">
              {health.balanced ? 'Balanced 🟢' : 'Audit Check'}
            </h3>
            <p className="text-[10px] font-bold text-purple-700">
              Dr: {inr(health.debit)}
            </p>
          </CardContent>
        </Card>

        {/* Card 5: Chart of Accounts Heads */}
        <Card 
          onClick={() => setActiveTab('account_overview')}
          className="rounded-3xl border border-slate-200/80 bg-gradient-to-br from-slate-50 to-white shadow-sm hover:shadow-md transition-all cursor-pointer group col-span-2 lg:col-span-1"
        >
          <CardContent className="p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-700">
                Master Accounts
              </span>
              <div className="h-7 w-7 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Building2 className="h-3.5 w-3.5" />
              </div>
            </div>
            <h3 className="text-xl md:text-2xl font-black text-slate-900 font-mono">
              {accounts.length} Heads
            </h3>
            <p className="text-[10px] font-bold text-slate-600">
              Chart of Accounts Tree
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 3. MODERN STICKY PILL NAVIGATION TABS */}
      <div className="bg-white border border-slate-200/90 p-2 rounded-3xl shadow-sm overflow-x-auto sticky top-4 z-40">
        <div className="flex items-center gap-1 min-w-max">
          {topNavTabs.map((tab) => {
            const isActive = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl font-black text-xs uppercase tracking-wider transition-all shrink-0 ${
                  isActive
                    ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/25'
                    : tab.isHighlight
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
                {tab.count && (
                  <span
                    className={`ml-1 px-2 py-0.5 rounded-full text-[10px] font-black ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : tab.isHighlight
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 text-slate-800'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. TAB CONTENTS */}

      {/* TAB 1: FINANCIAL MANAGEMENT CENTRE SLIDES (DEFAULT) */}
      {activeTab === 'financial_centre' && (
        <div className="animate-in fade-in zoom-in-95 duration-300">
          <FinancialManagementCentre />
        </div>
      )}

      {/* TAB 2: BANK & CASH ACCOUNTS DESK (PROMINENT BANK BUTTON DESTINATION) */}
      {activeTab === 'bank_accounts' && (
        <div className="space-y-6 animate-in fade-in zoom-in-95 duration-300" id="bank-accounts-desk">
          {/* Bank Desk Header Card */}
          <Card className="rounded-3xl border-emerald-200 bg-gradient-to-r from-emerald-50/60 via-teal-50/40 to-white shadow-sm overflow-hidden">
            <CardHeader className="py-4 px-6 border-b border-emerald-200/60 bg-emerald-100/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center font-black shadow-md">
                  <Landmark className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-base font-black text-slate-900">
                      Institutional Bank & Fee Collection Accounts Desk
                    </CardTitle>
                    <Badge className="bg-emerald-600 text-white text-[10px] font-black uppercase">
                      Live Gateway
                    </Badge>
                  </div>
                  <CardDescription className="text-xs text-slate-600 mt-0.5">
                    Configure institutional operational bank accounts, upload bank statements to auto-fetch account & IFSC details, and enter UPI ID for zero-fee fee collections.
                  </CardDescription>
                </div>
              </div>

              {/* Quick links to BRS and Day Book */}
              <div className="flex items-center gap-2">
                <Link href="/dashboard/brs">
                  <Button variant="outline" size="sm" className="h-9 px-3 rounded-xl text-xs font-bold border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-900 shadow-sm flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Open BRS</span>
                  </Button>
                </Link>
                <Link href="/dashboard/accounts/day-book">
                  <Button size="sm" className="h-9 px-3 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5" />
                    <span>Contra Transfers</span>
                  </Button>
                </Link>
              </div>
            </CardHeader>
          </Card>

          {/* Embed the Authoritative CoupiBankAccountsManager */}
          <CoupiBankAccountsManager branchId={currentBranchId || currentUserProfile?.branchId} />
        </div>
      )}

      {/* Banking workflows are consolidated inside Accounts. */}
      {activeTab === 'brs' && <div className="space-y-4 animate-in fade-in zoom-in-95 duration-300"><Card className="rounded-3xl border-slate-200 bg-white shadow-sm"><CardHeader><CardTitle className="flex items-center gap-2"><Scale className="h-5 w-5 text-cyan-600" /> Bank Reconciliation (BRS)</CardTitle><CardDescription>Reconcile imported bank statements against Tally ledger transactions. Statement imports do not overwrite Tally balances.</CardDescription></CardHeader><CardContent><BRSClient /></CardContent></Card></div>}
      {activeTab === 'cheques' && <div className="space-y-4 animate-in fade-in zoom-in-95 duration-300"><Card className="rounded-3xl border-slate-200 bg-white shadow-sm"><CardHeader><CardTitle className="flex items-center gap-2"><FileCheck2 className="h-5 w-5 text-rose-600" /> Cheque Register</CardTitle><CardDescription>Manage cheque issue, receipt and clearance records within Accounts.</CardDescription></CardHeader><CardContent><ChequeRegisterClient /></CardContent></Card></div>}

      {/* TAB 3: DAY BOOK & CASH REGISTER QUICK SUMMARY */}
      {activeTab === 'day_book_quick' && (
        <div className="space-y-6 animate-in fade-in zoom-in-95 duration-300">
          <Card className="rounded-3xl border-slate-200 bg-white shadow-sm overflow-hidden">
            <CardHeader className="py-4 px-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50">
              <div>
                <CardTitle className="text-base font-black text-slate-900 flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-orange-600" />
                  <span>Day Book & Cash Book Register Quick View</span>
                </CardTitle>
                <CardDescription className="text-xs text-slate-600 mt-0.5">
                  Latest recorded daily transactions with debit/credit balance trail and instant link to full register.
                </CardDescription>
              </div>

              <Link href="/dashboard/accounts/day-book">
                <Button className="h-9 px-4 rounded-xl text-xs font-black uppercase tracking-wider bg-orange-600 hover:bg-orange-500 text-white shadow-md flex items-center gap-1.5">
                  <span>Open Full Day Book (Date-to-Date & PDF)</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </CardHeader>

            <CardContent className="p-4">
              <div className="rounded-2xl border border-slate-200 overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-100 font-black uppercase text-[10px] text-slate-700">
                    <tr>
                      <th className="p-3 text-left">Date / Time</th>
                      <th className="p-3 text-left">Voucher #</th>
                      <th className="p-3 text-left">Type</th>
                      <th className="p-3 text-left">Particulars</th>
                      <th className="p-3 text-center">Mode</th>
                      <th className="p-3 text-right">Amount (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {dayBook.slice(0, 10).map((entry) => (
                      <tr key={entry.id} className="hover:bg-slate-50">
                        <td className="p-3 font-mono text-slate-600">{entry.date}</td>
                        <td className="p-3 font-mono font-bold text-slate-900">{entry.voucherNumber}</td>
                        <td className="p-3">
                          <Badge variant="outline" className="text-[10px] font-bold">
                            {entry.voucherType}
                          </Badge>
                        </td>
                        <td className="p-3 font-medium text-slate-800 truncate max-w-xs">{entry.particulars}</td>
                        <td className="p-3 text-center">
                          <Badge variant="secondary" className="text-[10px]">
                            {entry.paymentMode}
                          </Badge>
                        </td>
                        <td className="p-3 text-right font-mono font-black text-slate-900">
                          {inr(entry.amount)}
                        </td>
                      </tr>
                    ))}
                    {dayBook.length === 0 && (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-muted-foreground font-bold">
                          No Day Book entries recorded yet. Open Day Book to post transactions.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 4: ACCOUNTING MODULES DIRECTORY */}
      {activeTab === 'modules' && (
        <div className="space-y-6 animate-in fade-in zoom-in-95 duration-300">
          {/* Search & Tag Filter Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200 shadow-sm">
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search financial modules..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs font-medium rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div className="flex items-center gap-1 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
              {tags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSelectedTag(tag)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all shrink-0 ${
                    selectedTag === tag
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          {/* Module Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredModules.map((m) => {
              const Icon = m.icon;
              return (
                <Card 
                  key={m.title}
                  onClick={() => {
                    if (m.isBankDesk) {
                      setActiveTab('bank_accounts');
                    }
                  }}
                  className="rounded-3xl border border-slate-200 bg-white hover:border-orange-300 hover:shadow-lg transition-all group overflow-hidden flex flex-col justify-between"
                >
                  <CardHeader className="p-5 pb-3">
                    <div className="flex items-center justify-between">
                      <div className={`h-10 w-10 rounded-2xl bg-gradient-to-br ${m.color} flex items-center justify-center font-black shadow-sm group-hover:scale-105 transition-transform`}>
                        <Icon className="h-5 w-5" />
                      </div>
                      <Badge variant="outline" className="text-[10px] font-bold border-slate-200 bg-slate-50">
                        {m.badge}
                      </Badge>
                    </div>

                    <CardTitle className="text-base font-black text-slate-900 pt-3">
                      {m.title}
                    </CardTitle>
                    <p className="text-[11px] font-bold text-amber-700">
                      {m.punjabi}
                    </p>
                    <CardDescription className="text-xs text-slate-600 line-clamp-2 mt-1">
                      {m.desc}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="p-5 pt-0">
                    {m.isBankDesk ? (
                      <Button 
                        onClick={() => setActiveTab('bank_accounts')}
                        className="w-full h-9 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs uppercase tracking-wider shadow-sm flex items-center justify-center gap-1.5"
                      >
                        <span>Open Bank Desk</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    ) : (
                      <Link href={m.href} className="w-full block">
                        <Button 
                          variant="outline"
                          className="w-full h-9 rounded-xl font-bold text-xs uppercase tracking-wider border-slate-200 hover:border-orange-500 hover:text-orange-700 flex items-center justify-center gap-1.5 group-hover:bg-orange-50/50"
                        >
                          <span>Open Module</span>
                          <ArrowRight className="h-3.5 w-3.5 text-muted-foreground group-hover:text-orange-600 group-hover:translate-x-0.5 transition-all" />
                        </Button>
                      </Link>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 5: CHART OF ACCOUNTS SUMMARY */}
      {activeTab === 'account_overview' && (
        <div className="space-y-6 animate-in fade-in zoom-in-95 duration-300">
          <Card className="rounded-3xl border-slate-200 bg-white shadow-sm overflow-hidden">
            <CardHeader className="py-4 px-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50">
              <div>
                <CardTitle className="text-base font-black text-slate-900 flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-amber-600" />
                  <span>Chart of Accounts Master Hierarchy</span>
                </CardTitle>
                <CardDescription className="text-xs text-slate-600 mt-0.5">
                  Complete list of general ledger heads, account codes, and Dr/Cr balances.
                </CardDescription>
              </div>

              <Link href="/dashboard/accounts/chart-of-accounts">
                <Button className="h-9 px-4 rounded-xl text-xs font-black uppercase tracking-wider bg-orange-600 hover:bg-orange-500 text-white shadow-md flex items-center gap-1.5">
                  <span>Open Full Chart of Accounts</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </CardHeader>

            <CardContent className="p-4">
              <div className="rounded-2xl border border-slate-200 overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-100 font-black uppercase text-[10px] text-slate-700">
                    <tr>
                      <th className="p-3 text-left">Code</th>
                      <th className="p-3 text-left">Account Head</th>
                      <th className="p-3 text-left">Category</th>
                      <th className="p-3 text-left">Sub-Category</th>
                      <th className="p-3 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {accounts.slice(0, 15).map((a) => (
                      <tr key={a.id} className="hover:bg-slate-50">
                        <td className="p-3 font-mono font-bold text-slate-700">{a.code}</td>
                        <td className="p-3 font-bold text-slate-900">{a.name}</td>
                        <td className="p-3">
                          <Badge variant="outline" className="text-[10px]">
                            {a.category}
                          </Badge>
                        </td>
                        <td className="p-3 text-slate-600">{a.subCategory || '-'}</td>
                        <td className="p-3 text-right font-mono font-black text-slate-900">
                          {inr(a.currentBalance || a.openingBalance || 0)} {a.balanceType}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 6: TALLY GATEWAY RECONCILIATION */}
      {activeTab === 'tally_reconciliation' && (
        <div className="space-y-6 animate-in fade-in zoom-in-95 duration-300">
          <Card className="rounded-3xl border-orange-200 bg-white shadow-sm overflow-hidden">
            <CardHeader className="py-4 px-6 border-b border-orange-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-orange-50/50">
              <div>
                <CardTitle className="text-base font-black text-slate-900 flex items-center gap-2">
                  <FileSpreadsheet className="h-4 w-4 text-orange-600" />
                  <span>TallyPrime Live Gateway & Batch History</span>
                </CardTitle>
                <CardDescription className="text-xs text-slate-600 mt-0.5">
                  Synchronize XML and Excel files directly from TallyPrime or Tally.ERP 9.
                </CardDescription>
              </div>

              <Link href="/dashboard/accounts/tally-integration">
                <Button className="h-9 px-4 rounded-xl text-xs font-black uppercase tracking-wider bg-orange-600 hover:bg-orange-500 text-white shadow-md flex items-center gap-1.5">
                  <span>Launch Tally Importer</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </CardHeader>

            <CardContent className="p-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-center">
                  <span className="text-[10px] font-black uppercase text-muted-foreground">Import Batches</span>
                  <p className="text-2xl font-black text-slate-900 font-mono mt-1">{tallyBatches.length}</p>
                </div>
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-center">
                  <span className="text-[10px] font-black uppercase text-muted-foreground">Imported Vouchers</span>
                  <p className="text-2xl font-black text-emerald-700 font-mono mt-1">
                    {tallyBatches.reduce((s, b) => s + (b.vouchers?.length || 0), 0)}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-center">
                  <span className="text-[10px] font-black uppercase text-muted-foreground">Gateway Port</span>
                  <p className="text-2xl font-black text-orange-700 font-mono mt-1">9000 (HTTP)</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 7: DOUBLE-ENTRY AUDIT & EXCEPTIONS */}
      {activeTab === 'audit' && (
        <div className="space-y-6 animate-in fade-in zoom-in-95 duration-300">
          <Card className="rounded-3xl border-slate-200 bg-white shadow-sm overflow-hidden">
            <CardHeader className="py-4 px-6 border-b border-slate-200 bg-slate-50">
              <CardTitle className="text-base font-black text-slate-900 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                <span>Double-Entry Equilibrium & Audit Logs</span>
              </CardTitle>
              <CardDescription className="text-xs text-slate-600 mt-0.5">
                Statutory audit verification across posted server journals and posting exceptions.
              </CardDescription>
            </CardHeader>

            <CardContent className="p-4 space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-center">
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-black uppercase text-muted-foreground">Total Debits</span>
                  <p className="text-lg font-black text-emerald-700 font-mono mt-0.5">{inr(health.debit)}</p>
                </div>
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-black uppercase text-muted-foreground">Total Credits</span>
                  <p className="text-lg font-black text-rose-700 font-mono mt-0.5">{inr(health.credit)}</p>
                </div>
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-black uppercase text-muted-foreground">Dr/Cr Variance</span>
                  <p className="text-lg font-black text-slate-900 font-mono mt-0.5">{inr(health.difference)}</p>
                </div>
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-black uppercase text-muted-foreground">Status</span>
                  <p className="text-lg font-black text-emerald-600 mt-0.5">
                    {health.balanced ? 'Equilibrium 🟢' : 'Imbalance ⚠️'}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
