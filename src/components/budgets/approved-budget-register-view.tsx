'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  ShieldCheck,
  FileSpreadsheet,
  FileDown,
  Printer,
  History,
  Search,
  CheckCircle2,
  Calendar,
  Building2,
  Layers,
  ArrowRight,
  TrendingUp,
  Trash2,
  QrCode,
  GitCompare,
  Lock
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { BudgetDocument, BudgetRegistryEntry } from '@/types/budget-builder';
import { exportBudgetToExcelFile, generateBudgetSummaryPdf } from '@/lib/budget-storage';
import { generateQrDataUrl } from '@/lib/qr-code';
import { useToast } from '@/hooks/use-toast';

interface ApprovedBudgetRegisterViewProps {
  budgets: BudgetDocument[];
  registryEntries: BudgetRegistryEntry[];
  selectedBudgetId: string;
  onSelectBudget: (budgetId: string) => void;
  onNavigateToReport: () => void;
  onNavigateToActuals: () => void;
  canVoidBudget?: boolean;
  canCloseYear?: boolean;
  onVoidBudget?: (budget: BudgetDocument, reason: string) => Promise<void>;
  onCloseFinancialYear?: (budget: BudgetDocument) => Promise<void>;
}

export function ApprovedBudgetRegisterView({
  budgets,
  registryEntries,
  selectedBudgetId,
  onSelectBudget,
  onNavigateToReport,
  onNavigateToActuals,
  canVoidBudget = false,
  canCloseYear = false,
  onVoidBudget,
  onCloseFinancialYear,
}: ApprovedBudgetRegisterViewProps) {
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = React.useState('');
  const [voidTarget, setVoidTarget] = React.useState<BudgetDocument | null>(null);
  const [voidReason, setVoidReason] = React.useState('');
  const [voiding, setVoiding] = React.useState(false);
  const [qrBudget, setQrBudget] = React.useState<BudgetDocument | null>(null);
  const [qrDataUrl, setQrDataUrl] = React.useState<string>('');
  const [compareBudgets, setCompareBudgets] = React.useState<[BudgetDocument, BudgetDocument] | null>(null);

  React.useEffect(() => {
    if (!qrBudget) {
      setQrDataUrl('');
      return;
    }
    const payload = `https://www.sgpcledger.org/verify?type=BUDGET_SANCTION&id=${qrBudget.budgetId}&fy=${qrBudget.financialYear}&v=${qrBudget.version}`;
    generateQrDataUrl(payload, 200).then(setQrDataUrl).catch(() => setQrDataUrl(''));
  }, [qrBudget]);

  const inr = (val: number) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(val || 0);

  // Filter approved or active budgets
  const approvedBudgets = React.useMemo(() => {
    return budgets
      .filter(b => ['APPROVED', 'REGISTERED', 'ACTIVE', 'SUPERSEDED', 'CLOSED', 'VOIDED'].includes(b.status))
      .sort((a, b) => (b.approvedAt || b.updatedAt || '').localeCompare(a.approvedAt || a.updatedAt || ''));
  }, [budgets]);

  const filtered = React.useMemo(() => {
    if (!searchQuery.trim()) return approvedBudgets;
    const q = searchQuery.toLowerCase();
    return approvedBudgets.filter(b =>
      b.budgetName.toLowerCase().includes(q) ||
      b.financialYear.toLowerCase().includes(q) ||
      b.budgetId.toLowerCase().includes(q) ||
      (b.institutionName && b.institutionName.toLowerCase().includes(q))
    );
  }, [approvedBudgets, searchQuery]);

  return (
    <Card className="rounded-3xl border-slate-200 bg-white shadow-sm overflow-hidden">
      <CardHeader className="py-4 px-6 border-b border-slate-200 bg-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <CardTitle className="text-base font-black flex items-center gap-2 text-slate-900">
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
              Approved Budget Register &amp; Historical Directives
            </CardTitle>
            <Badge className="bg-emerald-600 text-white text-[10px] font-black uppercase">Slide 01</Badge>
          </div>
          <CardDescription className="text-xs text-slate-600 mt-1">
            Authoritative institutional registry of all final sanctioned budgets, executive approval resolutions, and historical versions. Approved figures remain read-only.
          </CardDescription>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <Input
            placeholder="Search approved records..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="pl-8 h-8 text-xs rounded-xl"
          />
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-6 space-y-4">
        {filtered.length === 0 ? (
          <div className="py-12 text-center text-slate-500 rounded-2xl border border-dashed border-slate-200 p-8">
            <ShieldCheck className="mx-auto h-8 w-8 text-slate-400 mb-2" />
            <p className="font-bold text-slate-700">No Approved Budget Records Found</p>
            <p className="text-xs text-slate-500 mt-1">Submit and approve a budget proposal to populate this register.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Consolidated Sanctioned Summary Table */}
            <div className="rounded-2xl border border-slate-200 overflow-x-auto">
              <Table className="text-xs">
                <TableHeader className="bg-slate-100/80">
                  <TableRow>
                    <TableHead className="font-black">Financial Year</TableHead>
                    <TableHead className="font-black">Version</TableHead>
                    <TableHead className="font-black">Resolution / Directive</TableHead>
                    <TableHead className="font-black">Approving Authority</TableHead>
                    <TableHead className="text-right font-black">Sanctioned Amount</TableHead>
                    <TableHead className="font-black">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((b) => {
                    const reg = registryEntries.find((r) => r.budgetId === b.budgetId || r.documentId === b.id);
                    return (
                      <TableRow
                        key={`tbl-${b.id}`}
                        onClick={() => onSelectBudget(b.budgetId)}
                        className={b.budgetId === selectedBudgetId ? 'bg-emerald-50/50 cursor-pointer' : 'cursor-pointer hover:bg-slate-50'}
                      >
                        <TableCell className="font-mono font-bold">{b.financialYear}</TableCell>
                        <TableCell className="font-mono">V{b.version}</TableCell>
                        <TableCell className="font-mono text-[11px]">{reg?.instructionId || b.instructionId || '—'}</TableCell>
                        <TableCell>{b.approvedBy || 'Secretary Education, SGPC Ledger'}</TableCell>
                        <TableCell className="text-right font-mono font-black text-slate-900">{inr(b.approvedTotal || b.proposedTotal)}</TableCell>
                        <TableCell>
                          <Badge className={b.status === 'VOIDED' ? 'bg-slate-600 text-white text-[10px]' : b.status === 'CLOSED' ? 'bg-slate-800 text-white text-[10px]' : 'bg-emerald-600 text-white text-[10px]'}>
                            {b.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            {filtered.map((budget, idx) => {
              const isSelected = budget.budgetId === selectedBudgetId;
              const matchingRegistry = registryEntries.find(r => r.budgetId === budget.budgetId || r.documentId === budget.id);
              const compareCandidate = filtered.find((other) => other.budgetId !== budget.budgetId) || filtered[idx === 0 ? 1 : 0];

              return (
                <div
                  key={budget.id}
                  className={`flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 rounded-2xl border transition-all ${
                    isSelected
                      ? 'border-emerald-300 bg-emerald-50/20 ring-1 ring-emerald-400 shadow-xs'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-extrabold text-sm text-slate-900">{budget.budgetName}</span>
                      <Badge className={budget.status === 'VOIDED' ? 'bg-slate-600 text-white text-[10px] font-black' : budget.status === 'CLOSED' ? 'bg-slate-800 text-white text-[10px] font-black' : 'bg-emerald-600 text-white text-[10px] font-black'}>
                        {budget.status} • v{budget.version}
                      </Badge>
                      <Badge variant="outline" className="font-mono text-[10px] text-slate-700">
                        {budget.financialYear}
                      </Badge>
                      {(matchingRegistry?.instructionId || budget.instructionId) && (
                        <Badge variant="secondary" className="font-mono text-[10px] text-indigo-800 bg-indigo-50 border border-indigo-200">
                          Directive #{matchingRegistry?.instructionId || budget.instructionId}
                        </Badge>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-xs text-slate-600 flex-wrap">
                      <span>{budget.institutionName}</span>
                      <span>•</span>
                      <span className="font-mono">ID: {budget.budgetId}</span>
                      <span>•</span>
                      <span className="font-bold text-slate-900">
                        Sanctioned Amount: {inr(budget.approvedTotal || budget.proposedTotal)}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-500 flex items-center gap-2 flex-wrap pt-0.5">
                      <span>Sanctioned By: <strong className="text-slate-700">{budget.approvedBy || 'Secretary, Directorate of Education, SGPC Ledger'}</strong></span>
                      {budget.approvedAt && <span>• Approved: {new Date(budget.approvedAt).toLocaleDateString('en-IN')}</span>}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setQrBudget(budget)}
                      className="h-8 text-xs font-bold border-slate-300 gap-1"
                    >
                      <QrCode className="h-3.5 w-3.5 text-indigo-600" />
                      <span>QR Verify</span>
                    </Button>

                    {compareCandidate && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setCompareBudgets([budget, compareCandidate])}
                        className="h-8 text-xs font-bold border-slate-300 gap-1"
                      >
                        <GitCompare className="h-3.5 w-3.5 text-amber-600" />
                        <span>Compare</span>
                      </Button>
                    )}

                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        onSelectBudget(budget.budgetId);
                        onNavigateToActuals();
                      }}
                      className="h-8 text-xs font-bold border-blue-200 text-blue-700 hover:bg-blue-50 gap-1"
                    >
                      <TrendingUp className="h-3.5 w-3.5" />
                      <span>Utilisation</span>
                    </Button>

                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        onSelectBudget(budget.budgetId);
                        onNavigateToReport();
                      }}
                      className="h-8 text-xs font-bold border-purple-200 text-purple-700 hover:bg-purple-50 gap-1"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>Preview PDF</span>
                    </Button>

                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const bytes = exportBudgetToExcelFile(budget);
                        const blob = new Blob([new Uint8Array(bytes)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `${budget.budgetId}-approved-budget.xlsx`;
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                      className="h-8 text-xs font-bold border-slate-300 gap-1"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Excel</span>
                    </Button>

                    {canCloseYear && onCloseFinancialYear && budget.status !== 'CLOSED' && budget.status !== 'VOIDED' && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs font-bold text-slate-800 border-slate-300 gap-1"
                        onClick={() => onCloseFinancialYear(budget)}
                      >
                        <Lock className="h-3.5 w-3.5" />
                        <span>Close FY</span>
                      </Button>
                    )}

                    {canVoidBudget && onVoidBudget && budget.status !== "VOIDED" && (
                      <Button size="sm" variant="outline" className="h-8 text-xs font-bold text-rose-700 border-rose-200" onClick={() => { setVoidTarget(budget); setVoidReason(""); }}>
                        <Trash2 className="h-3.5 w-3.5 mr-1" /> Delete &amp; Replace
                      </Button>
                    )}
                    <Button
                      size="sm"
                      onClick={async () => {
                        const doc = await generateBudgetSummaryPdf(budget);
                        doc.save(`${budget.budgetId}-approved-budget.pdf`);
                      }}
                      className="h-8 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white gap-1 shadow-xs"
                    >
                      <FileDown className="h-3.5 w-3.5 text-rose-400" />
                      <span>PDF</span>
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>

      {/* QR VERIFICATION MODAL */}
      <Dialog open={Boolean(qrBudget)} onOpenChange={(o) => !o && setQrBudget(null)}>
        <DialogContent className="max-w-sm text-center">
          <DialogHeader>
            <DialogTitle className="text-base font-black flex items-center justify-center gap-2">
              <QrCode className="h-4 w-4 text-indigo-600" /> Sanction QR Verification
            </DialogTitle>
            <DialogDescription className="text-xs">
              Immutable SGPC Ledger sanction certificate metadata
            </DialogDescription>
          </DialogHeader>
          {qrBudget && (
            <div className="space-y-3 py-2">
              {qrDataUrl && (
                <img src={qrDataUrl} alt="Budget Sanction QR Code" className="mx-auto h-40 w-40 rounded-xl border p-2 bg-white shadow-xs" />
              )}
              <div className="rounded-xl border bg-slate-50 p-3 text-left text-xs space-y-1">
                <div><strong>Budget ID:</strong> <span className="font-mono">{qrBudget.budgetId}</span></div>
                <div><strong>FY / Version:</strong> <span className="font-mono">{qrBudget.financialYear} (v{qrBudget.version})</span></div>
                <div><strong>Sanctioned Total:</strong> <span className="font-mono font-black">{inr(qrBudget.approvedTotal || qrBudget.proposedTotal)}</span></div>
                <div><strong>Authority:</strong> {qrBudget.approvedBy || 'Directorate of Education, SGPC Ledger'}</div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* VERSION COMPARISON MODAL */}
      <Dialog open={Boolean(compareBudgets)} onOpenChange={(o) => !o && setCompareBudgets(null)}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-black flex items-center gap-2">
              <GitCompare className="h-4 w-4 text-amber-600" />
              Budget Version Comparison
            </DialogTitle>
            <DialogDescription className="text-xs">
              Head-wise comparison between {compareBudgets?.[0]?.budgetName} (v{compareBudgets?.[0]?.version}) and {compareBudgets?.[1]?.budgetName} (v{compareBudgets?.[1]?.version})
            </DialogDescription>
          </DialogHeader>
          {compareBudgets && (
            <Table className="text-xs">
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Head</TableHead>
                  <TableHead className="text-right">v{compareBudgets[0].version} ({compareBudgets[0].financialYear})</TableHead>
                  <TableHead className="text-right">v{compareBudgets[1].version} ({compareBudgets[1].financialYear})</TableHead>
                  <TableHead className="text-right">Difference</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {compareBudgets[0].heads
                  .filter((h) => Number(h.approvedAmount) > 0)
                  .slice(0, 35)
                  .map((h) => {
                    const match = compareBudgets[1].heads.find((b) => b.headCode === h.headCode || b.headId === h.headId);
                    const a1 = Number(h.approvedAmount || h.proposedAmount || 0);
                    const a2 = Number(match?.approvedAmount || match?.proposedAmount || 0);
                    const diff = a1 - a2;
                    return (
                      <TableRow key={h.headId}>
                        <TableCell className="font-mono">{h.headCode}</TableCell>
                        <TableCell className="font-semibold">{h.punjabiName}</TableCell>
                        <TableCell className="text-right font-mono">{inr(a1)}</TableCell>
                        <TableCell className="text-right font-mono">{inr(a2)}</TableCell>
                        <TableCell className={`text-right font-mono font-bold ${diff > 0 ? 'text-rose-600' : diff < 0 ? 'text-emerald-700' : 'text-slate-400'}`}>
                          {diff === 0 ? '—' : inr(diff)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
              </TableBody>
            </Table>
          )}
        </DialogContent>
      </Dialog>
      {voidTarget && (
        <div className="border-t border-rose-200 bg-rose-50 p-5 space-y-3" role="region" aria-label="Void approved budget">
          <p className="text-sm font-bold text-rose-900">Archive incorrect approved budget: {voidTarget.budgetName}</p>
          <p className="text-xs text-rose-800">Original approval history remains available as VOIDED. Accounting transactions are not deleted. Upload the replacement separately.</p>
          <Input value={voidReason} onChange={e => setVoidReason(e.target.value)} placeholder="Mandatory reason (at least 10 characters)" aria-label="Reason for voiding budget" />
          <div className="flex flex-wrap gap-2">
            <Button variant="destructive" size="sm" disabled={voiding || voidReason.trim().length < 10} onClick={async () => { if (!onVoidBudget || !voidTarget) return; setVoiding(true); try { await onVoidBudget(voidTarget, voidReason.trim()); setVoidTarget(null); setVoidReason(''); } catch (error) { console.error('Unable to archive approved budget', error); } finally { setVoiding(false); } }}>Confirm archive & replace</Button>
            <Button variant="outline" size="sm" disabled={voiding} onClick={() => setVoidTarget(null)}>Cancel</Button>
          </div>
        </div>
      )}
    </Card>
  );
}
