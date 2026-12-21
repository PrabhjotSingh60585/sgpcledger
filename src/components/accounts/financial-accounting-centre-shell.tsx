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
    accent: string;
  }> = [
    {
      key: 'bank_cash',
      title: 'Account balances',
      value: accountBalanceFormatted,
      subtitle: 'Live ledger summary',
      accent: 'border-emerald-200/80 bg-emerald-50/40 dark:border-emerald-900/50 dark:bg-emerald-950/20',
    },
    {
      key: 'vouchers',
      title: 'Unposted vouchers',
      value: String(unpostedVouchersCount),
      subtitle: 'Pending verification',
      accent: unpostedVouchersCount > 0
        ? 'border-amber-200/80 bg-amber-50/40 dark:border-amber-900/50 dark:bg-amber-950/20'
        : 'border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900/40',
    },
    {
      key: 'reconciliation',
      title: 'Reconciliation',
      value: String(reconciliationPendingCount),
      subtitle: 'Unmatched entries',
      accent: reconciliationPendingCount > 0
        ? 'border-rose-200/80 bg-rose-50/40 dark:border-rose-900/50 dark:bg-rose-950/20'
        : 'border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900/40',
    },
    {
      key: 'periods',
      title: 'Financial period',
      value: financialPeriodLabel,
      subtitle: periodBalanced ? 'Balanced · FY active' : 'Review trial balance',
      accent: 'border-indigo-200/80 bg-indigo-50/40 dark:border-indigo-900/50 dark:bg-indigo-950/20',
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => (
        <button
          key={card.key}
          type="button"
          onClick={() => onSelectSection?.(card.key)}
          className={cn(
            'rounded-2xl border p-4 text-left shadow-xs transition-all hover:shadow-md focus:outline-none focus:ring-2 focus:ring-primary/40',
            card.accent
          )}
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            {card.title}
          </p>
          <p className="mt-1.5 text-2xl font-black tracking-tight text-foreground">
            {card.value}
          </p>
          <p className="mt-0.5 text-xs font-medium text-muted-foreground">
            {card.subtitle}
          </p>
        </button>
      ))}
    </div>
  );
}
