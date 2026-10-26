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
  Activity,
  CheckCircle2,
  AlertTriangle,
  ClipboardList,
  ReceiptText
} from 'lucide-react';
import { getStoredAccounts, getStoredJournalVouchers, getStoredDayBook } from '@/lib/accounts-store';
import type { AccountHead, JournalVoucher, DayBookEntry } from '@/lib/types';

const MODULES = [
  {
    title: 'Profit & Loss (Income & Expenditure)',
    punjabi: 'ਆਮਦਨ ਅਤੇ ਖਰਚਾ ਲੇਖਾ',
    desc: 'Integrated flow: fee receipts to income, purchases and bills to expenditure, with period-wise profit/loss (surplus/deficit) and no duplicate entry.',
    href: '/dashboard/accounts/income-expenditure',
    icon: TrendingUp,
    badge: 'Live Integrated Flow',
    color: 'from-amber-600/20 to-orange-600/20 border-amber-500/40 text-amber-800',
  },
  {
    title: 'Bank Statement Import',
    punjabi: 'ਬੈਂਕ ਸਟੇਟਮੈਂਟ ਆਯਾਤ',
    desc: 'Import CSV/XLSX statements, detect the first and last entries, derive balances, and prepare linked Day Book, Cash Book, and draft voucher entries for review.',
    href: '/dashboard/brs',
    icon: FileSpreadsheet,
    badge: 'Statement → Ledger',
    color: 'from-blue-500/10 to-indigo-500/10 border-blue-500/30 text-blue-700',
  },
  {
    title: 'Chart of Accounts',
    punjabi: 'ਚਾਰਟ ਆਫ਼ ਅਕਾਊਂਟਸ',
    desc: 'Master hierarchical general ledger tree, account codes, asset & liability heads.',
    href: '/dashboard/accounts/chart-of-accounts',
    icon: Building2,
    badge: 'Core Ledger',
    color: 'from-amber-500/10 to-orange-500/10 border-amber-500/30 text-amber-700',
  },
  {
    title: 'Day Book',
    punjabi: 'ਰੋਜ਼ਨਾਮਚਾ / ਕੈਸ਼ ਬੁੱਕ',
    desc: 'Daily cash and bank inflows, outflows, receipts, payments, and day-end audit closing.',
    href: '/dashboard/accounts/day-book',
    icon: Calendar,
    badge: 'Daily Register',
    color: 'from-emerald-500/10 to-teal-500/10 border-emerald-500/30 text-emerald-700',
  },
  {
    title: 'Day Book (Old)',
    punjabi: 'ਪੁਰਾਣਾ ਰੋਜ਼ਨਾਮਚਾ ਆਰਕਾਈਵ',
    desc: 'Historical financial year archives, closed audit periods, and legacy Excel imports.',
    href: '/dashboard/accounts/day-book-old',
    icon: History,
    badge: 'Audit Archive',
    color: 'from-slate-500/10 to-zinc-500/10 border-slate-500/30 text-slate-700',
  },
  {
    title: 'Journal Vouchers',
    punjabi: 'ਜਰਨਲ ਵਾਊਚਰ ਰਜਿਸਟਰ',
    desc: 'Double-entry journal voucher generator with balanced Dr/Cr and printable slips.',
    href: '/dashboard/accounts/journal-vouchers',
    icon: FileCheck2,
    badge: 'Double Entry',
    color: 'from-blue-500/10 to-indigo-500/10 border-blue-500/30 text-blue-700',
  },
  {
    title: 'Reports',
    punjabi: 'ਵਿੱਤੀ ਰਿਪੋਰਟਾਂ',
    desc: 'Statutory Trial Balance, Profit & Loss / Income & Expenditure, Balance Sheet, and ledger statements.',
    href: '/dashboard/accounts/reports',
    icon: BarChart3,
    badge: 'Financial Statements',
    color: 'from-purple-500/10 to-pink-500/10 border-purple-500/30 text-purple-700',
  },
  {
    title: 'Ledger Report',
    punjabi: 'ਖਾਤਾ ਬਹੀ ਰਿਪੋਰਟ',
    desc: 'Open the general ledger drill-down and review account-wise voucher activity and balances.',
    href: '/dashboard/accounts/reports#ledger-statement',
    icon: BookOpen,
    badge: 'Account Activity',
    color: 'from-violet-500/10 to-indigo-500/10 border-violet-500/30 text-violet-700',
  },
  {
    title: 'Bill Payable',
    punjabi: 'ਭੁਗਤਾਨ ਯੋਗ ਬਿੱਲ',
    desc: 'Open the existing purchase disbursement workflow to review approved bills awaiting payment.',
    href: '/dashboard/bill-management?tab=payment',
    icon: Wallet,
    badge: 'Disbursement',
    color: 'from-rose-500/10 to-orange-500/10 border-rose-500/30 text-rose-700',
  },
  {
    title: 'TallyPrime Live Gateway',
    punjabi: 'ਟੈਲੀ ਪ੍ਰਾਈਮ ਲਾਈਵ ਗੇਟਵੇ',
    desc: 'Direct Port 9000 XML Server connection and compliant batch voucher export for TallyPrime Release 3.x / 4.x & Tally ERP 9.',
    href: '/dashboard/accounts/tally-integration',
    icon: FileSpreadsheet,
    badge: 'Live Sync & XML',
    color: 'from-orange-500/20 to-amber-500/20 border-orange-500/40 text-orange-800',
  },
];

export default function AccountsHubPage() {
  const [accounts, setAccounts] = useState<AccountHead[]>([]);
  const [vouchers, setVouchers] = useState<JournalVoucher[]>([]);
  const [dayBook, setDayBook] = useState<DayBookEntry[]>([]);
  useEffect(() => {
    setAccounts(getStoredAccounts());
    setVouchers(getStoredJournalVouchers());
    setDayBook(getStoredDayBook());
  }, []);
  const health = useMemo(() => {
    const totals = accounts.reduce((sum, account) => {
      const balance = Number.isFinite(account.currentBalance) ? account.currentBalance : account.openingBalance;
      if (account.balanceType === 'Cr') sum.credit += Number(balance || 0);
      else sum.debit += Number(balance || 0);
      return sum;
    }, { debit: 0, credit: 0 });
    const difference = Math.abs(totals.debit - totals.credit);
    return { ...totals, difference, balanced: accounts.length > 0 && difference < 0.05 };
  }, [accounts]);
  const inr = (value: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);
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
                Accounts Hub
              </h1>
              <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
                ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ • Central Institutional Financial Accounting Suite
              </p>
            </div>
          </div>
        </div>

        <Badge variant="outline" className="border-emerald-500/40 text-emerald-800 bg-emerald-50 text-xs font-black uppercase px-3 py-1">
          <ShieldCheck className="h-3.5 w-3.5 mr-1.5 text-emerald-600" /> Audit Standards Compliant
        </Badge>
      </div>

      {/* ACCOUNTANT DESK OVERVIEW */}
      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 bg-gradient-to-r from-slate-950 via-slate-900 to-slate-800 px-5 py-5 text-white md:flex-row md:items-center md:justify-between md:px-7">
          <div>
            <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.22em] text-amber-300"><Activity className="h-4 w-4" /> Accountant desk</div>
            <h2 className="mt-1 text-xl font-black tracking-tight md:text-2xl">General Ledger Control Centre</h2>
            <p className="mt-1 max-w-2xl text-xs text-slate-300">A practical working view for ledger integrity, daily books, vouchers and financial statements.</p>
          </div>
          <Link href="/dashboard/accounts/reports"><Button className="rounded-xl bg-amber-400 font-bold text-slate-950 hover:bg-amber-300">Open Financial Reports <ArrowRight className="ml-2 h-4 w-4" /></Button></Link>
        </div>
        <div className="grid grid-cols-1 gap-px bg-slate-200 sm:grid-cols-2 xl:grid-cols-4">
          <div className="bg-white p-5"><div className="flex items-center justify-between text-xs font-bold text-slate-500"><span>Ledger accounts</span><Building2 className="h-4 w-4 text-slate-400" /></div><div className="mt-2 text-2xl font-black tabular-nums text-slate-900">{accounts.length}</div><p className="mt-1 text-[11px] text-slate-500">Chart of Accounts records</p></div>
          <div className="bg-white p-5"><div className="flex items-center justify-between text-xs font-bold text-slate-500"><span>Journal vouchers</span><ClipboardList className="h-4 w-4 text-blue-600" /></div><div className="mt-2 text-2xl font-black tabular-nums text-slate-900">{vouchers.length}</div><p className="mt-1 text-[11px] text-slate-500">Local ledger snapshot</p></div>
          <div className="bg-white p-5"><div className="flex items-center justify-between text-xs font-bold text-slate-500"><span>Day book entries</span><ReceiptText className="h-4 w-4 text-emerald-600" /></div><div className="mt-2 text-2xl font-black tabular-nums text-slate-900">{dayBook.length}</div><p className="mt-1 text-[11px] text-slate-500">Cash and bank activity</p></div>
          <div className="bg-white p-5"><div className="flex items-center justify-between text-xs font-bold text-slate-500"><span>Ledger balance check</span>{health.balanced ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <AlertTriangle className="h-4 w-4 text-amber-600" />}</div><div className={\`mt-2 text-2xl font-black tabular-nums \${health.balanced ? 'text-emerald-700' : 'text-amber-700'}\`}>{health.balanced ? 'Balanced' : 'Review'}</div><p className="mt-1 text-[11px] text-slate-500">Dr {inr(health.debit)} · Cr {inr(health.credit)}</p></div>
        </div>
        <div className="flex flex-col gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 text-[11px] text-slate-600 md:flex-row md:items-center md:justify-between"><span>Balance difference: <strong className={health.difference < 0.05 ? 'text-emerald-700' : 'text-amber-700'}>{inr(health.difference)}</strong></span><span className="flex items-center gap-1"><AlertTriangle className="h-3.5 w-3.5" /> Local snapshot only — reconcile posted journals and bank statements before audit sign-off.</span></div>
      </section>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between"><div><h2 className="text-lg font-black tracking-tight text-slate-900">Accounting workbench</h2><p className="text-xs text-slate-500">Core masters first, daily posting next, then statements and integrations.</p></div><Badge variant="outline" className="w-fit border-slate-300 bg-white text-slate-600">Financial year {new Date().getMonth() >= 3 ? new Date().getFullYear() : new Date().getFullYear() - 1}-{new Date().getMonth() >= 3 ? new Date().getFullYear() + 1 : new Date().getFullYear()}</Badge></div>
      {/* MODULE TILES GRID */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {MODULES.slice().sort((a, b) => {
          const order = ['Chart of Accounts', 'Day Book', 'Journal Vouchers', 'Bank Statement Import', 'Reports', 'Ledger Report', 'Profit & Loss (Income & Expenditure)', 'Bill Payable', 'Day Book (Old)', 'TallyPrime Live Gateway'];
          return order.indexOf(a.title) - order.indexOf(b.title);
        }).map((mod, idx) => {
          const Icon = mod.icon;
          return (
            <Link key={idx} href={mod.href} className="group block">
              <Card className="rounded-2xl border transition-all duration-200 hover:shadow-lg hover:-translate-y-0.5 bg-white border-slate-200 overflow-hidden relative h-full flex flex-col justify-between">
                <CardHeader className="p-6 pb-4">
                  <div className="flex items-center justify-between mb-3">
                    <div className={`h-12 w-12 rounded-2xl bg-gradient-to-br ${mod.color} flex items-center justify-center shadow-sm`}>
                      <Icon className="h-6 w-6" />
                    </div>
                    <Badge variant="secondary" className="text-[10px] font-black uppercase tracking-wider">
                      {mod.badge}
                    </Badge>
                  </div>

                  <CardTitle className="text-lg font-black uppercase tracking-tight text-slate-900 group-hover:text-orange-600 transition-colors flex items-center justify-between">
                    <span>{mod.title}</span>
                    <ExternalLink className="h-4 w-4 text-[#f26522] opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
                  </CardTitle>

                  <p className="text-[11px] font-bold text-amber-700 tracking-wider">
                    {mod.punjabi}
                  </p>

                  <CardDescription className="text-xs font-medium text-slate-600 mt-2 line-clamp-2">
                    {mod.desc}
                  </CardDescription>
                </CardHeader>

                <CardContent className="p-6 pt-0">
                  <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-black text-slate-800 group-hover:text-orange-600 transition-colors">
                    <span>Open Module</span>
                    <ArrowRight className="h-4 w-4 transform group-hover:translate-x-1 transition-transform" />
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
