'use client';

import * as React from 'react';
import { getAuth } from 'firebase/auth';
import {
  ShieldCheck,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Scale,
  Landmark,
  FileWarning,
  CopyCheck,
  TrendingUp,
  TrendingDown,
  Eye,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import type {
  FinancialControlCentreSummary,
  TrialBalanceAccountRow,
  DuplicateVoucherCandidate,
  ControlCentreDrillDown,
} from '@/lib/accounting/trial-balance-engine';
import type { ThreeWayReconciliationResult } from '@/lib/accounting/three-way-reconciliation';
import type {
  AuthoritativeStatements,
  ContinuousAuditSummary,
  CashFlowForecast,
} from '@/lib/accounting/statements-and-audit-engine';

interface ControlCentreResponse {
  success: boolean;
  error?: string;
  scope?: { branchId: string; from: string | null; to: string | null };
  summary?: FinancialControlCentreSummary;
  accounts?: TrialBalanceAccountRow[];
  duplicateCandidates?: DuplicateVoucherCandidate[];
  drillDowns?: Record<string, ControlCentreDrillDown>;
  threeWayReconciliation?: ThreeWayReconciliationResult;
  statements?: AuthoritativeStatements;
  continuousAudit?: ContinuousAuditSummary;
  cashFlowForecast?: CashFlowForecast;
  generatedAt?: string;
}

const formatInr = (value: number | null | undefined) => {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'Not imported';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(value);
};

export function FinancialControlCentreCard({ branchId }: { branchId?: string }) {
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [data, setData] = React.useState<ControlCentreResponse | null>(null);
  const [activeDrillKey, setActiveDrillKey] = React.useState<string | null>(null);
  const [showTrialBalance, setShowTrialBalance] = React.useState(false);

  const loadControlCentre = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getAuth().currentUser?.getIdToken();
      const query = branchId && branchId !== 'all' ? `?branchId=${encodeURIComponent(branchId)}` : '';
      const res = await fetch(`/api/accounting/control-centre${query}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        cache: 'no-store',
      });
      const json: ControlCentreResponse = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || 'Unable to load Financial Control Centre.');
      } else {
        setData(json);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Network error loading Financial Control Centre.');
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  React.useEffect(() => {
    void loadControlCentre();
  }, [loadControlCentre]);

  const summary = data?.summary;
  const activeDrill = activeDrillKey ? data?.drillDowns?.[activeDrillKey] : null;

  return (
    <Card className="border-slate-200/80 shadow-sm bg-white">
      <CardHeader className="pb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
            <CardTitle className="text-base font-semibold text-slate-900">
              Financial Control Centre (Accounting 2.0)
            </CardTitle>
            {summary?.isCompleteScan && (
              <Badge variant="outline" className="text-[11px] bg-emerald-50 text-emerald-700 border-emerald-200">
                Complete Posted Scan ({summary.postedJournalCount} journals)
              </Badge>
            )}
            {data?.threeWayReconciliation && (
              <Badge variant="outline" className="text-[11px] bg-blue-50 text-blue-700 border-blue-200">
                3-Way Matched: {data.threeWayReconciliation.summary.fullThreeWayMatchedCount} · Ambiguous:{' '}
                {data.threeWayReconciliation.summary.ambiguousCandidateCount}
              </Badge>
            )}
          </div>
          <CardDescription className="text-xs text-slate-500 mt-0.5">
            Derived strictly from posted double-entry journals. Click any KPI to inspect underlying vouchers and formulas.
          </CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setShowTrialBalance((v) => !v)} disabled={!data?.accounts}>
            <Scale className="h-3.5 w-3.5 mr-1.5" />
            {showTrialBalance ? 'Hide Trial Balance' : `Trial Balance (${data?.accounts?.length || 0})`}
          </Button>
          <Button variant="outline" size="sm" onClick={loadControlCentre} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {error && (
          <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => setActiveDrillKey('totalIncome')}
            className="text-left rounded-lg border border-slate-200 p-3 hover:border-emerald-300 hover:bg-emerald-50/30 transition-colors"
          >
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Total Income</span>
              <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
            </div>
            <div className="mt-1 text-lg font-bold text-slate-900">
              {summary ? formatInr(summary.totalIncome) : '—'}
            </div>
            <div className="mt-1 text-[11px] text-emerald-700 flex items-center gap-1">
              <Eye className="h-3 w-3" /> Click for posted income lineage
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveDrillKey('totalExpenditure')}
            className="text-left rounded-lg border border-slate-200 p-3 hover:border-rose-300 hover:bg-rose-50/30 transition-colors"
          >
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Total Expenditure</span>
              <TrendingDown className="h-3.5 w-3.5 text-rose-600" />
            </div>
            <div className="mt-1 text-lg font-bold text-slate-900">
              {summary ? formatInr(summary.totalExpenditure) : '—'}
            </div>
            <div className="mt-1 text-[11px] text-rose-700 flex items-center gap-1">
              <Eye className="h-3 w-3" /> Click for posted expense lineage
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveDrillKey('bookBankBalance')}
            className="text-left rounded-lg border border-slate-200 p-3 hover:border-blue-300 hover:bg-blue-50/30 transition-colors"
          >
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Book Bank Balance</span>
              <Landmark className="h-3.5 w-3.5 text-blue-600" />
            </div>
            <div className="mt-1 text-lg font-bold text-slate-900">
              {summary ? formatInr(summary.bookBankBalance) : '—'}
            </div>
            <div className="mt-1 text-[11px] text-blue-700 flex items-center gap-1">
              <Eye className="h-3 w-3" /> Statement: {summary ? formatInr(summary.statementBankBalance) : '—'}
            </div>
          </button>

          <div className="rounded-lg border border-slate-200 p-3 bg-slate-50/50">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Bank Reconciliation Difference</span>
              <Scale className="h-3.5 w-3.5 text-slate-500" />
            </div>
            <div className="mt-1 text-lg font-bold text-slate-900">
              {summary ? formatInr(summary.bankReconciliationDifference) : '—'}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">Book vs imported bank statement</div>
          </div>

          <div className="rounded-lg border border-slate-200 p-3 bg-slate-50/50">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Missing Accounting Entries</span>
              <FileWarning className="h-3.5 w-3.5 text-amber-600" />
            </div>
            <div className="mt-1 text-lg font-bold text-slate-900">
              {summary ? summary.missingAccountingEntries : '—'}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">Unposted source events & open exceptions</div>
          </div>

          <div className="rounded-lg border border-slate-200 p-3 bg-slate-50/50">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Unmapped Tally & Duplicate Candidates</span>
              <CopyCheck className="h-3.5 w-3.5 text-indigo-600" />
            </div>
            <div className="mt-1 text-lg font-bold text-slate-900">
              {summary
                ? `${summary.unmappedTallyLedgers} unmapped · ${summary.duplicateVoucherCandidatesCount} dup`
                : '—'}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 flex items-center gap-1">
              {summary && summary.trialBalanceDifference === 0 ? (
                <span className="text-emerald-700 flex items-center gap-1">
                  <CheckCircle2 className="h-3 w-3" /> Trial Balance Diff: ₹0.00
                </span>
              ) : (
                <span className="text-rose-700">
                  Trial Balance Diff: {summary ? formatInr(summary.trialBalanceDifference) : '—'}
                </span>
              )}
            </div>
          </div>
        </div>

        {data?.continuousAudit && (
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs">
              <div className="font-semibold text-slate-900 flex items-center gap-2">
                <span>Continuous Audit &amp; Closing Gate</span>
                <Badge
                  variant="outline"
                  className={
                    data.continuousAudit.canClosePeriod
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-rose-50 text-rose-700 border-rose-200'
                  }
                >
                  {data.continuousAudit.canClosePeriod ? 'Closing Ready' : 'Closing Blocked'} · Score{' '}
                  {data.continuousAudit.auditScore}/100
                </Badge>
              </div>
              <p className="text-slate-600 mt-0.5">
                {data.continuousAudit.findings.length === 0
                  ? 'Zero audit blockers or warnings across posted journals.'
                  : `${data.continuousAudit.blockerCount} blocker(s), ${data.continuousAudit.warningCount} warning(s): ${data.continuousAudit.findings
                      .map((f) => f.title)
                      .join(' · ')}`}
              </p>
            </div>
            {data.cashFlowForecast && (
              <div className="text-xs text-right shrink-0">
                <div className="text-slate-500">Projected Available Funds ({data.cashFlowForecast.liquidityStatus})</div>
                <div className="font-bold text-slate-900 font-mono">
                  {formatInr(data.cashFlowForecast.projectedAvailableFunds)}
                </div>
              </div>
            )}
          </div>
        )}

        {data?.statements && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg border border-slate-200 p-3">
              <div className="font-semibold text-slate-900 mb-1">Income &amp; Expenditure (Posted)</div>
              <div className="flex justify-between py-0.5 text-slate-600">
                <span>Total Income ({data.statements.incomeAndExpenditure.incomeLines.length} heads)</span>
                <span className="font-mono font-medium">{formatInr(data.statements.incomeAndExpenditure.totalIncome)}</span>
              </div>
              <div className="flex justify-between py-0.5 text-slate-600">
                <span>Total Expenditure ({data.statements.incomeAndExpenditure.expenditureLines.length} heads)</span>
                <span className="font-mono font-medium">{formatInr(data.statements.incomeAndExpenditure.totalExpenditure)}</span>
              </div>
              <div className="flex justify-between pt-1 mt-1 border-t border-slate-100 font-semibold text-slate-900">
                <span>Net Surplus / Deficit</span>
                <span className="font-mono">{formatInr(data.statements.incomeAndExpenditure.netSurplusOrDeficit)}</span>
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 p-3">
              <div className="font-semibold text-slate-900 mb-1">Balance Sheet Proof (Posted)</div>
              <div className="flex justify-between py-0.5 text-slate-600">
                <span>Total Assets ({data.statements.balanceSheet.assetLines.length} heads)</span>
                <span className="font-mono font-medium">{formatInr(data.statements.balanceSheet.totalAssets)}</span>
              </div>
              <div className="flex justify-between py-0.5 text-slate-600">
                <span>Total Liabilities &amp; Funds ({data.statements.balanceSheet.liabilityAndFundLines.length} heads)</span>
                <span className="font-mono font-medium">{formatInr(data.statements.balanceSheet.totalLiabilitiesAndFunds)}</span>
              </div>
              <div className="flex justify-between pt-1 mt-1 border-t border-slate-100 font-semibold text-slate-900">
                <span>Balance Sheet Difference</span>
                <span className="font-mono">{formatInr(data.statements.balanceSheet.balanceSheetDifference)}</span>
              </div>
            </div>
          </div>
        )}

        {showTrialBalance && data?.accounts && (
          <div className="rounded-lg border border-slate-200 overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-3 py-2 font-medium">Account</th>
                  <th className="text-left px-3 py-2 font-medium">Category</th>
                  <th className="text-right px-3 py-2 font-medium">Period Debit</th>
                  <th className="text-right px-3 py-2 font-medium">Period Credit</th>
                  <th className="text-right px-3 py-2 font-medium">Closing Debit</th>
                  <th className="text-right px-3 py-2 font-medium">Closing Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.accounts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-4 text-center text-slate-500">
                      No posted journal entries found in this scope.
                    </td>
                  </tr>
                ) : (
                  data.accounts.map((row) => (
                    <tr key={row.accountId} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-medium text-slate-900">{row.accountName}</td>
                      <td className="px-3 py-2 capitalize text-slate-600">{row.category}</td>
                      <td className="px-3 py-2 text-right font-mono">{formatInr(row.periodDebit)}</td>
                      <td className="px-3 py-2 text-right font-mono">{formatInr(row.periodCredit)}</td>
                      <td className="px-3 py-2 text-right font-mono">{formatInr(row.closingDebit)}</td>
                      <td className="px-3 py-2 text-right font-mono">{formatInr(row.closingCredit)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>

      <Dialog open={Boolean(activeDrill)} onOpenChange={(open) => !open && setActiveDrillKey(null)}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{activeDrill?.metric} — Audit Drill-Down</DialogTitle>
            <DialogDescription>
              Formula: <span className="font-mono text-xs">{activeDrill?.formula}</span> · Total:{' '}
              <strong>{formatInr(activeDrill?.totalAmount)}</strong> ({activeDrill?.recordCount} lines)
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-md border border-slate-200 overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b">
                <tr>
                  <th className="text-left px-3 py-2">Date</th>
                  <th className="text-left px-3 py-2">Journal ID</th>
                  <th className="text-left px-3 py-2">Module / Source</th>
                  <th className="text-left px-3 py-2">Narration</th>
                  <th className="text-right px-3 py-2">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {activeDrill?.records.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-4 text-center text-slate-500">
                      No contributing posted journal lines in this scope.
                    </td>
                  </tr>
                ) : (
                  activeDrill?.records.map((rec, idx) => (
                    <tr key={`${rec.journalId}-${idx}`}>
                      <td className="px-3 py-2 whitespace-nowrap">{rec.accountingDate}</td>
                      <td className="px-3 py-2 font-mono">{rec.journalId}</td>
                      <td className="px-3 py-2">
                        {rec.sourceModule} ({rec.sourceRecordId || '—'})
                      </td>
                      <td className="px-3 py-2">{rec.narration || '—'}</td>
                      <td className="px-3 py-2 text-right font-mono">{formatInr(rec.amount)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
