'use client';

import * as React from 'react';
import Link from 'next/link';
import { Landmark, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export type AccountingIntegrationTabKey =
  | 'readiness'
  | 'tally'
  | 'mapping'
  | 'opening'
  | 'reconciliation'
  | 'audit';

const INTEGRATION_TABS: Array<{
  key: AccountingIntegrationTabKey;
  label: string;
  href: string;
}> = [
  { key: 'readiness', label: 'Readiness', href: '/dashboard/accounting-integration' },
  {
    key: 'tally',
    label: 'Tally Import & Sync',
    href: '/dashboard/accounting-integration?workspace=tally&tab=history-export',
  },
  {
    key: 'mapping',
    label: 'COA & Mapping',
    href: '/dashboard/accounting-integration?view=mapping',
  },
  {
    key: 'opening',
    label: 'Opening Balances',
    href: '/dashboard/reports/opening-balances',
  },
  {
    key: 'reconciliation',
    label: 'Reconciliation',
    href: '/dashboard/accounting-integration?workspace=tally&tab=three-way-recon',
  },
  {
    key: 'audit',
    label: 'Audit & Exceptions',
    href: '/dashboard/accounting-integration?view=exceptions',
  },
];

interface AccountingIntegrationShellProps {
  activeTab: AccountingIntegrationTabKey;
  children: React.ReactNode;
}

export function AccountingIntegrationShell({
  activeTab,
  children,
}: AccountingIntegrationShellProps) {
  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-4 pb-16">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card p-4 shadow-sm sm:p-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <Landmark className="h-4 w-4 text-primary" /> Finance &amp; Accounting
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-card-foreground sm:text-2xl">
            Accounting Integration
          </h1>
          <p className="text-sm text-muted-foreground">
            Unified workspace for Tally sync, Chart of Accounts mapping, opening balances, and three-way reconciliation.
          </p>
        </div>
        <Badge variant="outline" className="gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> Single Accounting Engine
        </Badge>
      </header>

      <div className="overflow-x-auto pb-1">
        <nav
          aria-label="Accounting Integration sections"
          className="sgpc-desktop-tabs-list inline-flex h-auto min-w-full items-center justify-start gap-1 rounded-md bg-muted p-1 text-muted-foreground"
        >
          {INTEGRATION_TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <Link
                key={tab.key}
                href={tab.href}
                scroll={false}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'sgpc-desktop-tabs-trigger inline-flex items-center whitespace-nowrap rounded-sm px-3 py-1.5 text-sm font-medium transition-[color,background-color,box-shadow]',
                  isActive
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="min-w-0">{children}</div>
    </div>
  );
}
