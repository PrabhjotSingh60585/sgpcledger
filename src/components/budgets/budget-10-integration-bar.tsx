'use client';

import * as React from 'react';
import Link from 'next/link';
import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import {
  computeBurnRateAlert,
  computeEncumbrance,
  formatBudgetAmount,
  type BudgetScaleUnit,
} from '@/lib/budget-10-engine';

interface Budget10IntegrationBarProps {
  approvedTotal: number;
  committedTotal: number;
  actualTotal: number;
  pendingTotal: number;
  scaleUnit: BudgetScaleUnit;
  onScaleUnitChange: (unit: BudgetScaleUnit) => void;
}

const SCALE_OPTIONS: Array<{ value: BudgetScaleUnit; label: string }> = [
  { value: 'INR', label: '₹ Exact' },
  { value: 'LAKH', label: 'Lakhs (L)' },
  { value: 'CRORE', label: 'Crores (Cr)' },
];

const ERP_LINKS = [
  { label: 'Accounting & Tally', href: '/dashboard/accounting-integration' },
  { label: 'Fees', href: '/dashboard/fee-management' },
  { label: 'Salary', href: '/dashboard/salary' },
  { label: 'Bills & POs', href: '/dashboard/bill-management' },
  { label: 'Advances', href: '/dashboard/advances' },
  { label: 'Grants', href: '/dashboard/grant' },
  { label: 'Inventory', href: '/dashboard/inventory' },
  { label: 'Transport', href: '/dashboard/fleet' },
  { label: 'Audit', href: '/dashboard/auditor' },
  { label: 'AI Insights', href: '/dashboard/ai-connect' },
];

export function Budget10IntegrationBar({
  approvedTotal,
  committedTotal,
  actualTotal,
  pendingTotal,
  scaleUnit,
  onScaleUnitChange,
}: Budget10IntegrationBarProps) {
  const encumbrance = computeEncumbrance({
    approved: approvedTotal,
    committed: committedTotal,
    actual: actualTotal,
    pending: pendingTotal,
  });
  const alertTier = computeBurnRateAlert(encumbrance);

  return (
    <div className="space-y-3 rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Budget 10.0 Encumbrance Control
          </span>
          {alertTier === 'hard_100' ? (
            <Badge variant="destructive" className="gap-1">
              <ShieldAlert className="h-3 w-3" /> Hard Block ({encumbrance.utilizationPct}%)
            </Badge>
          ) : alertTier === 'soft_85' ? (
            <Badge variant="outline" className="gap-1 border-amber-300 bg-amber-50 text-amber-800">
              <AlertTriangle className="h-3 w-3" /> Soft Warning ({encumbrance.utilizationPct}%)
            </Badge>
          ) : alertTier === 'watch_75' ? (
            <Badge variant="secondary" className="gap-1">
              Watch ({encumbrance.utilizationPct}%)
            </Badge>
          ) : (
            <Badge variant="outline" className="gap-1 border-emerald-300 bg-emerald-50 text-emerald-800">
              <CheckCircle2 className="h-3 w-3" /> Healthy ({encumbrance.utilizationPct}%)
            </Badge>
          )}
        </div>

        <div
          role="group"
          aria-label="Amount display scale"
          className="inline-flex items-center gap-1 rounded-md bg-muted p-1"
        >
          {SCALE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onScaleUnitChange(opt.value)}
              className={cn(
                'rounded-sm px-2.5 py-1 text-xs font-medium transition-[color,background-color,box-shadow]',
                scaleUnit === opt.value
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border bg-muted/30 px-3 py-2">
          <p className="text-[11px] font-medium text-muted-foreground">Approved Envelope</p>
          <p className="text-base font-semibold tabular-nums">{formatBudgetAmount(encumbrance.approved, scaleUnit)}</p>
        </div>
        <div className="rounded-lg border bg-muted/30 px-3 py-2">
          <p className="text-[11px] font-medium text-muted-foreground">Committed (PO / Held)</p>
          <p className="text-base font-semibold tabular-nums">{formatBudgetAmount(encumbrance.committed, scaleUnit)}</p>
        </div>
        <div className="rounded-lg border bg-muted/30 px-3 py-2">
          <p className="text-[11px] font-medium text-muted-foreground">Actual (Posted)</p>
          <p className="text-base font-semibold tabular-nums">{formatBudgetAmount(encumbrance.actual, scaleUnit)}</p>
        </div>
        <div className="rounded-lg border bg-muted/30 px-3 py-2">
          <p className="text-[11px] font-medium text-muted-foreground">Available Balance</p>
          <p className={cn('text-base font-semibold tabular-nums', encumbrance.available < 0 ? 'text-rose-600' : 'text-emerald-700')}>
            {formatBudgetAmount(encumbrance.available, scaleUnit)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        <span className="mr-1 text-[11px] font-medium text-muted-foreground">Connected ERP:</span>
        {ERP_LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="rounded-md border bg-background px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
          >
            {link.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
