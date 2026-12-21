'use client';

import * as React from 'react';
import {
  Landmark,
  BookOpen,
  Layers,
  FileCheck2,
  Calendar,
  Scale,
  ShieldCheck,
  Lock,
  BarChart3,
  LayoutGrid,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  FINANCIAL_ACCOUNTING_SECTIONS_META,
  resolveLegacyAccountingIntegrationTarget,
  sectionToInternalTab,
  type FinancialAccountingSection,
} from '@/lib/financial-accounting-centre';

export {
  resolveLegacyAccountingIntegrationTarget,
  sectionToInternalTab,
  type FinancialAccountingSection,
};

export interface FinancialAccountingSectionDef {
  key: FinancialAccountingSection;
  label: string;
  punjabiLabel: string;
  icon: typeof LayoutGrid;
  /** Internal `AccountsActiveTab` value rendered inside `/dashboard/accounts`. */
  internalTab: string;
}

const SECTION_ICONS: Record<FinancialAccountingSection, typeof LayoutGrid> = {
  overview: LayoutGrid,
  coa: BookOpen,
  tally: Layers,
  vouchers: FileCheck2,
  ledgers: Calendar,
  bank_cash: Landmark,
  reconciliation: Scale,
  controls: ShieldCheck,
  periods: Lock,
  reports: BarChart3,
};

export const FINANCIAL_ACCOUNTING_SECTIONS: FinancialAccountingSectionDef[] =
  FINANCIAL_ACCOUNTING_SECTIONS_META.map((meta) => ({
    ...meta,
    icon: SECTION_ICONS[meta.key],
  }));

export interface FinancialAccountingKpiSummaryProps {
  accountBalanceFormatted: string;
  unpostedVouchersCount: number;
  reconciliationPendingCount: number;
  financialPeriodLabel: string;
  periodBalanced?: boolean;
  onSelectSection?: (section: FinancialAccountingSection) => void;
}

export function FinancialAccountingKpiSummary({
  accountBalanceFormatted,
  unpostedVouchersCount,
  reconciliationPendingCount,
  financialPeriodLabel,
  periodBalanced = true,
  onSelectSection,
}: FinancialAccountingKpiSummaryProps) {
  const cards: Array<{
    key: FinancialAccountingSection;
    title: string;
    value: string;
    subtitle: string;
    icon: typeof Landmark;
    topAccent: string;
    iconBox: string;
  }> = [
    {
      key: 'bank_cash',
      title: 'Account balances',
      value: accountBalanceFormatted,
      subtitle: 'Live ledger summary',
      icon: Landmark,
      topAccent: 'border-t-emerald-500',
      iconBox: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
    },
    {
      key: 'vouchers',
      title: 'Unposted vouchers',
      value: String(unpostedVouchersCount),
      subtitle: unpostedVouchersCount > 0 ? 'Pending verification' : 'All vouchers posted',
      icon: FileCheck2,
      topAccent: unpostedVouchersCount > 0 ? 'border-t-amber-500' : 'border-t-slate-300',
      iconBox:
        unpostedVouchersCount > 0
          ? 'bg-amber-50 text-amber-600 ring-amber-100'
          : 'bg-slate-100 text-slate-600 ring-slate-200/70',
    },
    {
      key: 'reconciliation',
      title: 'Reconciliation',
      value: String(reconciliationPendingCount),
      subtitle: reconciliationPendingCount > 0 ? 'Unmatched entries' : 'Fully reconciled',
      icon: Scale,
      topAccent: reconciliationPendingCount > 0 ? 'border-t-rose-500' : 'border-t-teal-500',
      iconBox:
        reconciliationPendingCount > 0
          ? 'bg-rose-50 text-rose-600 ring-rose-100'
          : 'bg-teal-50 text-teal-600 ring-teal-100',
    },
    {
      key: 'periods',
      title: 'Financial period',
      value: financialPeriodLabel,
      subtitle: periodBalanced ? 'Balanced · FY active' : 'Review trial balance',
      icon: Calendar,
      topAccent: periodBalanced ? 'border-t-indigo-500' : 'border-t-amber-500',
      iconBox: periodBalanced
        ? 'bg-indigo-50 text-indigo-600 ring-indigo-100'
        : 'bg-amber-50 text-amber-600 ring-amber-100',
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <button
            key={card.key}
            type="button"
            onClick={() => onSelectSection?.(card.key)}
            className={cn(
              'group flex items-start justify-between gap-3 rounded-2xl border border-slate-200/90 border-t-[3px] bg-white px-4 py-3.5 text-left shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-primary/30 dark:border-slate-800 dark:bg-slate-900',
              card.topAccent
            )}
          >
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {card.title}
              </p>
              <p className="mt-1 truncate text-xl font-black tracking-tight text-slate-950 tabular-nums dark:text-white">
                {card.value}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {card.subtitle}
              </p>
            </div>
            <span
              className={cn(
                'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 transition-transform group-hover:scale-105',
                card.iconBox
              )}
            >
              <Icon className="h-4 w-4" />
            </span>
          </button>
        );
      })}
    </div>
  );
}
