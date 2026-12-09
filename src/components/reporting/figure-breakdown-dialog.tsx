'use client';

import * as React from 'react';
import { AlertTriangle, CheckCircle2, Calculator } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { FigureBreakdown } from '@/lib/reporting/figure-breakdown';

const currency = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function FigureBreakdownDialog({
  open,
  onOpenChange,
  breakdown,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  breakdown: FigureBreakdown | null;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Calculator className="h-4 w-4" aria-hidden />
            Source rows for “{breakdown?.columnLabel ?? 'total'}”
          </DialogTitle>
          <DialogDescription className="text-xs">
            {breakdown?.title ?? 'Fee report'} — every value below is read from the same rows as the total.
          </DialogDescription>
        </DialogHeader>

        {breakdown && (
          <div className="space-y-3 text-xs">
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Formula</div>
              <p className="mt-0.5 font-medium text-slate-900">{breakdown.formula}</p>
              <p className="mt-1 font-mono text-sm font-black text-slate-900">{currency.format(breakdown.total)}</p>
            </div>

            <div
              className={`flex items-start gap-1.5 rounded-lg border px-3 py-2 ${
                breakdown.matchesTotal
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : 'border-rose-300 bg-rose-50 text-rose-800'
              }`}
            >
              {breakdown.matchesTotal ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              ) : (
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              )}
              <span className="font-semibold">
                {breakdown.matchesTotal
                  ? `Verified — the ${breakdown.countedRows} rows below add up to the displayed total.`
                  : `Mismatch — the rows add up to ${currency.format(
                      breakdown.total - breakdown.difference,
                    )}, a difference of ${currency.format(Math.abs(breakdown.difference))}.`}
              </span>
            </div>

            <div className="max-h-[320px] overflow-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-100 font-bold text-slate-700">
                  <tr>
                    <th className="px-2 py-1.5 text-right">Row</th>
                    <th className="px-2 py-1.5">Source record</th>
                    <th className="px-2 py-1.5 text-right">Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {breakdown.components.map((component) => (
                    <tr key={`${component.rowNumber}-${component.reference}`} className="hover:bg-slate-50">
                      <td className="px-2 py-1 text-right font-mono tabular-nums text-slate-500">{component.rowNumber}</td>
                      <td className="px-2 py-1 font-mono text-slate-800">{component.reference}</td>
                      <td className="px-2 py-1 text-right font-mono font-bold tabular-nums text-slate-900">
                        {currency.format(component.value)}
                      </td>
                    </tr>
                  ))}
                  {breakdown.components.length === 0 && (
                    <tr>
                      <td colSpan={3} className="px-2 py-4 text-center text-slate-500">
                        No row in this column carries a value.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <p className="text-[11px] text-slate-500">
              Change a filter and the total and this list change together. A mismatch means the row data and the total
              were built from different rows — report it, do not edit the figure.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
