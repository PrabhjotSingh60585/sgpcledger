'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Download, GitMerge, ArrowRightLeft, Ban, PlusCircle, ShieldCheck } from 'lucide-react';
import {
  applyPreflightDecisions,
  preflightTallyVouchers,
  type TallyPreflightDecision,
  type TallyPreflightDecisionAction,
  type TallyPreflightDisposition,
  type TallyPreflightExistingEntry,
} from '@/lib/accounting/tally-import-preflight';
import {
  buildTallyReconciliationReportRows,
  summarizeTallyReconciliation,
  tallyReconciliationReportCsv,
} from '@/lib/accounting/tally-reconciliation-report';
import { getStoredTallyImportFingerprints, type ParsedTallyLedger, type ParsedTallyVoucher } from '@/lib/tally-importer';

interface TallyPreflightReviewProps {
  vouchers: ParsedTallyVoucher[];
  ledgers: ParsedTallyLedger[];
  existingEntries: TallyPreflightExistingEntry[];
  onDecisionsChange: (decisions: TallyPreflightDecision[]) => void;
  userName?: string;
  dateToleranceDays?: number;
}

const ACTION_OPTIONS: Array<{ value: TallyPreflightDecisionAction; label: string }> = [
  { value: 'link', label: 'Link to existing (ERP date kept)' },
  { value: 'accept_tally_date', label: 'Adopt Tally date' },
  { value: 'post_new', label: 'Keep both (post as new)' },
  { value: 'ignore', label: 'Ignore Tally row' },
];

function StatusBadge({ disposition }: { disposition: TallyPreflightDisposition }) {
  if (disposition.status === 'exact_match') {
    return <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 text-[9px] font-black uppercase">Matched</Badge>;
  }
  if (disposition.status === 'date_shift_match') {
    return (
      <Badge className="bg-amber-100 text-amber-900 border-amber-300 text-[9px] font-black uppercase">
        Date shifted {disposition.dateDifferenceDays ? `· ${disposition.dateDifferenceDays}d` : ''}
      </Badge>
    );
  }
  if (disposition.status === 'already_imported') {
    return <Badge className="bg-slate-100 text-slate-700 border-slate-300 text-[9px] font-black uppercase">Already imported</Badge>;
  }
  if (disposition.status === 'ignored') {
    return <Badge className="bg-rose-100 text-rose-800 border-rose-300 text-[9px] font-black uppercase">Ignored</Badge>;
  }
  return <Badge className="bg-blue-100 text-blue-800 border-blue-300 text-[9px] font-black uppercase">New · will post</Badge>;
}

export function TallyPreflightReview({
  vouchers,
  ledgers,
  existingEntries,
  onDecisionsChange,
  userName,
  dateToleranceDays = 7,
}: TallyPreflightReviewProps) {
  const [decisions, setDecisions] = React.useState<TallyPreflightDecision[]>([]);

  const ledgerAccountKeys = React.useMemo(() => {
    const map = new Map<string, string[]>();
    for (const ledger of ledgers) {
      const keys = [ledger.mappedAccountId, ledger.mappedAccountName, ledger.mappedAccountCode, ledger.tallyName]
        .filter(Boolean)
        .map(value => String(value).trim().toLowerCase().replace(/[^a-z0-9]/g, ''));
      if (keys.length) map.set(ledger.tallyName.trim().toLowerCase().replace(/[^a-z0-9]/g, ''), keys);
    }
    return map;
  }, [ledgers]);

  const baseResult = React.useMemo(
    () =>
      preflightTallyVouchers({
        vouchers: vouchers.map(voucher => ({
          id: voucher.id,
          voucherNumber: voucher.voucherNumber,
          date: voucher.date,
          guid: voucher.guid,
          narration: voucher.narration,
          voucherType: voucher.voucherType,
          totalDebit: voucher.totalDebit,
          entries: (voucher.entries || []).map(line => ({
            ledgerName: line.ledgerName,
            amount: Number(line.amount) || 0,
            isDebit: !!line.isDebit,
            mappedAccountId: line.mappedAccountCode,
            mappedAccountName: line.mappedAccountName,
          })),
        })),
        existingEntries,
        importedFingerprints: getStoredTallyImportFingerprints(),
        dateToleranceDays,
        accountKeysByLedger: ledgerAccountKeys,
      }),
    [vouchers, existingEntries, dateToleranceDays, ledgerAccountKeys]
  );

  const result = React.useMemo(() => applyPreflightDecisions(baseResult, decisions), [baseResult, decisions]);
  const summary = React.useMemo(() => summarizeTallyReconciliation(result), [result]);

  const details = React.useMemo(() => {
    const map = new Map<string, { narration?: string; tallyAccounts?: string[] }>();
    for (const voucher of vouchers) {
      map.set(voucher.id, {
        narration: voucher.narration,
        tallyAccounts: (voucher.entries || []).map(line => line.ledgerName),
      });
    }
    return map;
  }, [vouchers]);

  const applyDecision = (disposition: TallyPreflightDisposition, action: TallyPreflightDecisionAction) => {
    setDecisions(previous => {
      const next = previous.filter(
        decision => decision.fingerprint !== disposition.fingerprint && decision.voucherId !== disposition.voucherId
      );
      if (action !== 'link') {
        next.push({
          voucherId: disposition.voucherId,
          fingerprint: disposition.fingerprint,
          action,
          decidedBy: userName || 'Accountant',
          decidedAt: new Date().toISOString(),
        });
      }
      onDecisionsChange(next);
      return next;
    });
  };

  const effectiveAction = (disposition: TallyPreflightDisposition): TallyPreflightDecisionAction => {
    const decision = decisions.find(
      item => item.fingerprint === disposition.fingerprint || item.voucherId === disposition.voucherId
    );
    if (decision) return decision.action;
    if (disposition.status === 'ignored') return 'ignore';
    return 'link';
  };

  const handleExport = () => {
    const rows = buildTallyReconciliationReportRows(result.dispositions, decisions, details);
    const blob = new Blob([tallyReconciliationReportCsv(rows)], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `SGPC_Tally_Transaction_Reconciliation_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (!vouchers.length) return null;

  return (
    <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden">
      <CardHeader className="p-5 bg-slate-50 border-b flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <CardTitle className="text-sm font-black uppercase text-slate-900 flex items-center gap-2">
            <GitMerge className="h-4 w-4 text-orange-600" />
            Transaction Preflight Reconciliation
          </CardTitle>
          <CardDescription className="text-xs font-medium mt-1">
            Every Tally voucher is compared with the ERP Day Book, journals, server ledger and expense records.
            Matched transactions are linked and never posted twice; ERP dates are kept unless you adopt the Tally date.
          </CardDescription>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={handleExport}
          className="h-9 px-3 rounded-xl text-[10px] font-black uppercase tracking-wider gap-2"
        >
          <Download className="h-3.5 w-3.5" />
          Transaction Report CSV
        </Button>
      </CardHeader>

      <CardContent className="p-0">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 p-4 border-b bg-white">
          <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-3">
            <p className="text-[9px] font-black uppercase tracking-wider text-blue-800">Will post</p>
            <p className="text-xl font-black text-blue-950 font-mono">{summary.willPost}</p>
            <p className="text-[9px] text-blue-700 font-semibold">₹{summary.amountWillPost.toLocaleString('en-IN')}</p>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3">
            <p className="text-[9px] font-black uppercase tracking-wider text-emerald-800">Matched once</p>
            <p className="text-xl font-black text-emerald-950 font-mono">{summary.matched}</p>
            <p className="text-[9px] text-emerald-700 font-semibold">₹{summary.amountMatched.toLocaleString('en-IN')} not duplicated</p>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3">
            <p className="text-[9px] font-black uppercase tracking-wider text-amber-800">Date shifted</p>
            <p className="text-xl font-black text-amber-950 font-mono">{summary.dateShifted}</p>
            <p className="text-[9px] text-amber-700 font-semibold">within ±{dateToleranceDays} days</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[9px] font-black uppercase tracking-wider text-slate-600">Already imported</p>
            <p className="text-xl font-black text-slate-900 font-mono">{summary.alreadyImported}</p>
            <p className="text-[9px] text-slate-500 font-semibold">fingerprints on file</p>
          </div>
          <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-3">
            <p className="text-[9px] font-black uppercase tracking-wider text-rose-800">Ignored</p>
            <p className="text-xl font-black text-rose-950 font-mono">{summary.ignored}</p>
            <p className="text-[9px] text-rose-700 font-semibold">quarantined, listed in report</p>
          </div>
        </div>

        <div className="max-h-[420px] overflow-y-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-100/70 sticky top-0 border-b text-[10px] font-black uppercase tracking-wider text-slate-600">
              <tr>
                <th className="p-3 pl-5">Voucher</th>
                <th className="p-3">Tally Date</th>
                <th className="p-3">Tally Ledgers (Dr/Cr)</th>
                <th className="p-3 text-right">Tally Amount</th>
                <th className="p-3">Status</th>
                <th className="p-3">Matched ERP Record</th>
                <th className="p-3">ERP Date &amp; Shift</th>
                <th className="p-3 text-right">Balance Diff</th>
                <th className="p-3 pr-5">Reconciliation Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {result.dispositions.map(disposition => {
                const isMatched = disposition.status === 'exact_match' || disposition.status === 'date_shift_match';
                const action = effectiveAction(disposition);
                const detail = details.get(disposition.voucherId);
                const matchedAmount = disposition.matchedEntry?.amount ?? disposition.amount;
                const balanceDiff = Math.abs(disposition.amount - matchedAmount);
                const dateDiff = disposition.dateDifferenceDays ?? 0;

                return (
                  <tr key={disposition.voucherId} className="hover:bg-slate-50/80 align-top">
                    <td className="p-3 pl-5 font-mono font-bold text-slate-900">{disposition.voucherNumber}</td>
                    <td className="p-3 font-mono text-slate-700">{disposition.date}</td>
                    <td className="p-3 max-w-[180px]">
                      <div className="text-[11px] font-semibold text-slate-800 space-y-0.5">
                        {(detail?.tallyAccounts || []).map((acc, i) => (
                          <div key={i} className="truncate" title={acc}>
                            • {acc}
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="p-3 text-right font-mono font-bold text-slate-900">
                      ₹{Number(disposition.amount).toLocaleString('en-IN')}
                    </td>
                    <td className="p-3">
                      <StatusBadge disposition={disposition} />
                      {disposition.keptDate === 'TALLY' && (
                        <p className="text-[9px] font-bold text-orange-700 mt-1 uppercase">Tally date adopted</p>
                      )}
                    </td>
                    <td className="p-3">
                      {disposition.matchedEntry ? (
                        <div>
                          <p className="font-semibold text-slate-800">
                            {disposition.matchedEntry.label || disposition.matchedEntry.voucherNumber || disposition.matchedEntry.key}
                          </p>
                          <p className="text-[10px] text-slate-500 font-mono">
                            {disposition.matchedEntry.source} · {disposition.matchedEntry.key}
                          </p>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="p-3 font-mono text-slate-700">
                      <div>{disposition.matchedEntry?.date || '—'}</div>
                      {isMatched && dateDiff > 0 && (
                        <div className="text-[9px] font-bold text-amber-700 mt-0.5">
                          {dateDiff} day{dateDiff > 1 ? 's' : ''} shift
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-right font-mono text-xs">
                      {balanceDiff > 0.005 ? (
                        <span className="font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200">
                          ₹{balanceDiff.toFixed(2)}
                        </span>
                      ) : (
                        <span className="font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                          ₹0.00 ✓
                        </span>
                      )}
                    </td>
                    <td className="p-3 pr-5">
                      {isMatched ? (
                        <select
                          value={action}
                          onChange={event => applyDecision(disposition, event.target.value as TallyPreflightDecisionAction)}
                          className="h-8 w-full min-w-[190px] rounded-lg border border-slate-300 bg-white px-2 text-[11px] font-semibold text-slate-800"
                        >
                          {ACTION_OPTIONS.map(option => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      ) : disposition.status === 'new' ? (
                        <button
                          type="button"
                          onClick={() => applyDecision(disposition, action === 'ignore' ? 'link' : 'ignore')}
                          className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-rose-700 hover:text-rose-900"
                        >
                          {action === 'ignore' ? <PlusCircle className="h-3 w-3" /> : <Ban className="h-3 w-3" />}
                          {action === 'ignore' ? 'Post instead' : 'Ignore row'}
                        </button>
                      ) : disposition.status === 'already_imported' ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500">
                          <ShieldCheck className="h-3 w-3" /> No action needed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700">
                          <Ban className="h-3 w-3" /> Not posted
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="p-3 px-5 border-t bg-slate-50 flex items-center gap-2 text-[10px] font-semibold text-slate-600">
          <ArrowRightLeft className="h-3.5 w-3.5 text-orange-600" />
          Decisions are stored with this batch and included in the exported reconciliation report.
        </div>
      </CardContent>
    </Card>
  );
}
