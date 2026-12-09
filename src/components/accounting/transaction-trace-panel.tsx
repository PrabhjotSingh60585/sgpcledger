'use client';

import * as React from 'react';
import { AlertTriangle, CheckCircle2, Clock, Link2Off, MinusCircle, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  STAGE_STATE_LABELS,
  TRANSACTION_KIND_LABELS,
  formatTraceAmount,
  type TraceStageState,
  type TransactionTrace,
} from '@/lib/accounting/transaction-trace';
import { buildTraceForEvent, type TraceSourceEvent } from '@/lib/accounting/transaction-trace-event';

const STATE_STYLES: Record<TraceStageState, { chip: string; dot: string; icon: React.ReactNode }> = {
  complete: {
    chip: 'border-emerald-300 bg-emerald-50 text-emerald-800',
    dot: 'border-emerald-500 bg-emerald-500 text-white',
    icon: <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />,
  },
  pending: {
    chip: 'border-amber-300 bg-amber-50 text-amber-900',
    dot: 'border-amber-400 bg-white text-amber-600',
    icon: <Clock className="h-3.5 w-3.5" aria-hidden />,
  },
  failed: {
    chip: 'border-rose-300 bg-rose-50 text-rose-800',
    dot: 'border-rose-500 bg-rose-500 text-white',
    icon: <XCircle className="h-3.5 w-3.5" aria-hidden />,
  },
  not_linked: {
    chip: 'border-slate-300 bg-slate-100 text-slate-700',
    dot: 'border-slate-300 bg-white text-slate-500',
    icon: <Link2Off className="h-3.5 w-3.5" aria-hidden />,
  },
  not_applicable: {
    chip: 'border-slate-200 bg-white text-slate-500',
    dot: 'border-slate-200 bg-white text-slate-400',
    icon: <MinusCircle className="h-3.5 w-3.5" aria-hidden />,
  },
};

function summaryChip(trace: TransactionTrace) {
  if (trace.reconciled) return 'Reconciled';
  if (trace.exceptions.length > 0) return `${trace.exceptions.length} exception${trace.exceptions.length === 1 ? '' : 's'}`;
  return `${trace.openCount} stage${trace.openCount === 1 ? '' : 's'} open`;
}

function summaryStyle(trace: TransactionTrace) {
  if (trace.reconciled) return 'border-emerald-300 bg-emerald-50 text-emerald-800';
  if (trace.exceptions.length > 0) return 'border-rose-300 bg-rose-50 text-rose-800';
  return 'border-amber-300 bg-amber-50 text-amber-900';
}

export function TransactionTracePanel({ event }: { event: TraceSourceEvent }) {
  const trace = React.useMemo(() => buildTraceForEvent(event), [event]);

  return (
    <section aria-label="Transaction trace" className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">Transaction inspector</span>
          <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
            <span className="text-sm font-black text-slate-900">{TRANSACTION_KIND_LABELS[trace.kind]}</span>
            <span className="font-mono text-[11px] font-bold text-slate-600">{trace.reference}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-sm font-black text-slate-900">{formatTraceAmount(trace.amount)}</span>
          <span
            className={cn(
              'rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide',
              summaryStyle(trace),
            )}
          >
            {summaryChip(trace)}
          </span>
        </div>
      </div>

      <ol className="mt-3 space-y-1">
        {trace.stages.map((stage, index) => {
          const style = STATE_STYLES[stage.state];
          const isLast = index === trace.stages.length - 1;
          return (
            <li key={stage.key} className="relative flex gap-2.5 pb-1">
              <div className="flex flex-col items-center">
                <span className={cn('flex h-6 w-6 items-center justify-center rounded-full border text-[10px]', style.dot)}>
                  {style.icon}
                </span>
                {!isLast && <span className="mt-1 w-px flex-1 bg-slate-300" aria-hidden />}
              </div>
              <div className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-black text-slate-900">{stage.label}</span>
                  <span className={cn('rounded-full border px-1.5 py-0 text-[9px] font-bold uppercase tracking-wide', style.chip)}>
                    {STAGE_STATE_LABELS[stage.state]}
                  </span>
                  {stage.amount !== null && (
                    <span className="font-mono text-[10px] font-bold text-slate-700">{formatTraceAmount(stage.amount)}</span>
                  )}
                  {stage.recordId && (
                    <span className="truncate font-mono text-[10px] text-slate-500">{stage.recordId}</span>
                  )}
                </div>
                <p className="mt-0.5 text-[10px] leading-snug text-slate-500">{stage.requirement}</p>
                {stage.note && (
                  <p
                    className={cn(
                      'mt-0.5 text-[10px] leading-snug',
                      stage.state === 'failed' ? 'font-semibold text-rose-700' : 'text-slate-600',
                    )}
                  >
                    {stage.note}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-200 pt-2 text-[10px] text-slate-600">
        <span>
          <strong className="tabular-nums text-slate-900">{trace.completeCount}</strong> of{' '}
          <strong className="tabular-nums text-slate-900">{trace.stages.length}</strong> stages verified
        </span>
        <span className="text-slate-500">Amount tolerance {formatTraceAmount(0.01)}</span>
        {trace.exceptions.length > 0 && (
          <span className="flex items-center gap-1 font-semibold text-rose-700">
            <AlertTriangle className="h-3 w-3" aria-hidden /> Apply a correction through an audited reversal, not an edit.
          </span>
        )}
      </div>
    </section>
  );
}
